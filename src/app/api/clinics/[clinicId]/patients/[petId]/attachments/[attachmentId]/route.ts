import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess } from "@/lib/clinic/access";
import { softDeleteAttachment } from "@/lib/clinic/attachments";

export const runtime = "nodejs";

/** Elimina (lógicamente) un adjunto. */
export async function DELETE(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/patients/[petId]/attachments/[attachmentId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, petId, attachmentId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json(
      { error: "Solo el veterinario puede eliminar archivos clínicos." },
      { status: 403 },
    );
  }

  const result = await softDeleteAttachment({
    clinicId,
    petId,
    attachmentId,
    memberId: access.memberId,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
