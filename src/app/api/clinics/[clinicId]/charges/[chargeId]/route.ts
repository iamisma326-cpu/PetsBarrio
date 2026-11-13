import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess } from "@/lib/clinic/access";
import { removeCharge } from "@/lib/clinic/consultation-charges-server";

export const runtime = "nodejs";

/** Quita un cargo que todavía no se cobró. */
export async function DELETE(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/charges/[chargeId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, chargeId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json({ error: "Tu rol no permite quitar cargos." }, { status: 403 });
  }

  const result = await removeCharge(clinicId, chargeId);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
