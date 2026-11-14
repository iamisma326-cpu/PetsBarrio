import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/db/client";
import { clinicalAttachments, labOrderLines, labOrders } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess } from "@/lib/clinic/access";
import { isAllowedMimeType, MAX_ATTACHMENT_BYTES } from "@/lib/clinic/attachments-format";
import { and, eq } from "drizzle-orm";

export const runtime = "nodejs";

const bodySchema = z.object({
  lineId: z.string().uuid("Ese examen no es válido."),
  objectKey: z.string().trim().min(1).max(400),
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(1).max(120),
  sizeBytes: z
    .number()
    .int()
    .min(1, "El archivo está vacío.")
    .max(MAX_ATTACHMENT_BYTES, "El archivo no puede superar los 10 MB."),
});

/**
 * Registra el PDF (o la foto) del resultado de un examen.
 *
 * Es una ruta aparte de `.../attachments` porque aquella exige una atención,
 * y un pedido de laboratorio puede no tenerla. El vínculo que importa aquí es
 * la línea del pedido: `lab_order_lines.attachment_id`.
 *
 * El archivo ya se subió al almacenamiento con una URL prefirmada; esto solo
 * crea la fila y engancha el examen.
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
    return NextResponse.json(
      { error: "Tu rol no permite subir resultados." },
      { status: 403 },
    );
  }

  const input = bodySchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa el archivo." },
      { status: 400 },
    );
  }

  if (!isAllowedMimeType(input.data.mimeType)) {
    return NextResponse.json({ error: "Solo se aceptan JPG, PNG, WebP o PDF." }, { status: 400 });
  }

  // La línea se busca junto con su pedido: así se comprueba de una vez que el
  // examen pertenece a este pedido y que el pedido es de esta clínica.
  const [line] = await db
    .select({ id: labOrderLines.id, petId: labOrders.petId })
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

  // La llave debe estar en la carpeta de esta clínica y mascota: sin esto se
  // podría enganchar el archivo de otro paciente.
  const expectedPrefix = `clinics/${clinicId}/patients/${line.petId}/`;
  if (!input.data.objectKey.startsWith(expectedPrefix)) {
    return NextResponse.json({ error: "El archivo no pertenece a este paciente." }, { status: 400 });
  }

  try {
    const attachmentId = await db.transaction(async (tx) => {
      const [attachment] = await tx
        .insert(clinicalAttachments)
        .values({
          clinicId,
          petId: line.petId,
          // Sin atención: este adjunto cuelga del pedido, no de una consulta.
          clinicalEntryId: null,
          objectKey: input.data.objectKey,
          fileName: input.data.fileName,
          mimeType: input.data.mimeType,
          sizeBytes: input.data.sizeBytes,
          kind: "analisis",
          uploadedByMemberId: access.memberId,
        })
        .returning({ id: clinicalAttachments.id });

      await tx
        .update(labOrderLines)
        .set({ attachmentId: attachment.id })
        .where(eq(labOrderLines.id, line.id));

      return attachment.id;
    });

    return NextResponse.json({ id: attachmentId }, { status: 201 });
  } catch (error) {
    console.error("[lab-orders] fallo al registrar el adjunto:", error);
    return NextResponse.json({ error: "No pudimos guardar el archivo." }, { status: 500 });
  }
}
