import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess } from "@/lib/clinic/access";
import {
  buildObjectKey,
  isAllowedMimeType,
  MAX_ATTACHMENT_BYTES,
} from "@/lib/clinic/attachments-format";
import { storageBucket, storageClient } from "@/lib/storage";

export const runtime = "nodejs";

const uploadRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(1).max(120),
  sizeBytes: z
    .number()
    .int("El tamaño del archivo no es válido.")
    .min(1, "El archivo está vacío.")
    .max(MAX_ATTACHMENT_BYTES, "El archivo no puede superar los 10 MB."),
});

/**
 * Devuelve una URL prefirmada para subir el archivo directo al almacenamiento.
 *
 * El archivo no pasa por el servidor de Next: se sube del navegador a S3. Eso
 * evita el límite de tamaño de las funciones serverless y no consume memoria
 * del servidor con una radiografía de 10 MB.
 *
 * El tipo y el tamaño se validan aquí además de en el navegador, porque el
 * `accept` del input es solo una sugerencia.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/patients/[petId]/attachments/upload-url">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, petId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json(
      { error: "Solo el veterinario puede subir archivos clínicos." },
      { status: 403 },
    );
  }

  const input = uploadRequestSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa el archivo." },
      { status: 400 },
    );
  }

  if (!isAllowedMimeType(input.data.mimeType)) {
    return NextResponse.json(
      { error: "Solo se aceptan JPG, PNG, WebP o PDF." },
      { status: 400 },
    );
  }

  const objectKey = buildObjectKey({
    clinicId,
    petId,
    fileName: input.data.fileName,
    uniqueId: crypto.randomUUID(),
  });

  const uploadUrl = await getSignedUrl(
    storageClient,
    new PutObjectCommand({
      Bucket: storageBucket,
      Key: objectKey,
      ContentType: input.data.mimeType,
      // Fija el tamaño máximo: aunque manipulen la petición, el objeto no
      // puede superar el límite declarado.
      ContentLength: input.data.sizeBytes,
    }),
    { expiresIn: 300 },
  );

  return NextResponse.json({ uploadUrl, objectKey });
}
