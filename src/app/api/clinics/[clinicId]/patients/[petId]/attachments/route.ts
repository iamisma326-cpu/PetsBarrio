import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicalAttachments } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess } from "@/lib/clinic/access";
import { findEntryForPet, listPetAttachments } from "@/lib/clinic/attachments";
import { createAttachmentSchema } from "@/lib/validation/attachments";

export const runtime = "nodejs";

/** Busca el nombre de una restricción en un error y en sus causas anidadas. */
function mentionsConstraint(error: unknown, name: string, depth = 0): boolean {
  if (!error || depth > 5) return false;
  if (typeof error === "object") {
    const candidate = error as { message?: unknown; constraint?: unknown; cause?: unknown };
    if (String(candidate.constraint ?? "").includes(name)) return true;
    if (String(candidate.message ?? "").includes(name)) return true;
    return mentionsConstraint(candidate.cause, name, depth + 1);
  }
  return false;
}


/** Adjuntos de la historia clínica de una mascota. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/patients/[petId]/attachments">,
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

  const attachments = await listPetAttachments(clinicId, petId);
  return NextResponse.json({ attachments });
}

/**
 * Registra un adjunto ya subido a almacenamiento.
 *
 * La atención referida se valida contra la clínica y la mascota: sin esto, se
 * podría colgar una radiografía de la historia de otro paciente.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/patients/[petId]/attachments">,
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

  const input = createAttachmentSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa el archivo." },
      { status: 400 },
    );
  }

  const entry = await findEntryForPet(clinicId, petId, input.data.clinicalEntryId);
  if (!entry) {
    return NextResponse.json(
      { error: "No encontramos esa atención en la historia del paciente." },
      { status: 404 },
    );
  }

  // La llave debe estar dentro de la carpeta de esta clínica y mascota: si no,
  // alguien podría registrar un archivo de otro paciente.
  const expectedPrefix = `clinics/${clinicId}/patients/${petId}/`;
  if (!input.data.objectKey.startsWith(expectedPrefix)) {
    return NextResponse.json({ error: "El archivo no pertenece a este paciente." }, { status: 400 });
  }

  try {
    const [attachment] = await db
      .insert(clinicalAttachments)
      .values({
        clinicId,
        petId,
        clinicalEntryId: entry.id,
        objectKey: input.data.objectKey,
        fileName: input.data.fileName,
        mimeType: input.data.mimeType,
        sizeBytes: input.data.sizeBytes,
        kind: input.data.kind,
        caption: input.data.caption || null,
        uploadedByMemberId: access.memberId,
      })
      .returning({ id: clinicalAttachments.id });

    return NextResponse.json({ id: attachment.id }, { status: 201 });
  } catch (error) {
    if (mentionsConstraint(error, "clinical_attachments_object_key_unique")) {
      return NextResponse.json({ error: "Ese archivo ya está registrado." }, { status: 409 });
    }
    console.error("[attachments] fallo al registrar:", error);
    return NextResponse.json({ error: "No pudimos guardar el adjunto." }, { status: 500 });
  }
}
