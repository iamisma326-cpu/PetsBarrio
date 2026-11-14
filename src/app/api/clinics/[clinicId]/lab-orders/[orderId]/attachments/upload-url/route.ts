import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/db/client";
import { labOrderLines, labOrders } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess } from "@/lib/clinic/access";
import {
  buildObjectKey,
  isAllowedMimeType,
  MAX_ATTACHMENT_BYTES,
} from "@/lib/clinic/attachments-format";
import { storageBucket, storageClient } from "@/lib/storage";

export const runtime = "nodejs";

const bodySchema = z.object({
  lineId: z.string().uuid(),
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(1).max(120),
  sizeBytes: z
    .number()
    .int()
    .min(1, "El archivo está vacío.")
    .max(MAX_ATTACHMENT_BYTES, "El archivo no puede superar los 10 MB."),
});

/**
 * URL prefirmada para subir el archivo del resultado de un examen.
 *
 * Se firma contra la carpeta de la mascota del pedido, no contra una carpeta
 * genérica: así el registro posterior puede comprobar el prefijo y nadie
 * engancha a un examen el archivo de otro paciente.
 */
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/lab-orders/[orderId]/attachments">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, orderId } = await ctx.params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json({ error: "Tu rol no permite subir resultados." }, { status: 403 });
  }

  const input = bodySchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json({ error: input.error.issues[0]?.message ?? "Revisa el archivo." }, { status: 400 });
  }

  if (!isAllowedMimeType(input.data.mimeType)) {
    return NextResponse.json({ error: "Solo se aceptan JPG, PNG, WebP o PDF." }, { status: 400 });
  }

  const [line] = await db
    .select({ petId: labOrders.petId })
    .from(labOrderLines)
    .innerJoin(labOrders, eq(labOrders.id, labOrderLines.orderId))
    .where(
      and(
        eq(labOrderLines.id, input.data.lineId),
        eq(labOrders.id, orderId),
        eq(labOrders.clinicId, clinicId),
      ),
    )
    .limit(1);

  if (!line) {
    return NextResponse.json({ error: "Ese examen no es de este pedido." }, { status: 404 });
  }

  const objectKey = buildObjectKey({
    clinicId,
    petId: line.petId,
    fileName: input.data.fileName,
    uniqueId: crypto.randomUUID(),
  });

  const uploadUrl = await getSignedUrl(
    storageClient,
    new PutObjectCommand({
      Bucket: storageBucket,
      Key: objectKey,
      ContentType: input.data.mimeType,
      ContentLength: input.data.sizeBytes,
    }),
    { expiresIn: 300 },
  );

  return NextResponse.json({ uploadUrl, objectKey });
}
