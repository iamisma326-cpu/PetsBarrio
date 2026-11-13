import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { getArqueoData } from "@/lib/clinic/cash";

export const runtime = "nodejs";

/** Arqueo de un turno de caja. Solo administración: mueve dinero. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/cash-sessions/[sessionId]/arqueo">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, sessionId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canManageCash(access.role)) {
    return NextResponse.json({ error: "El arqueo lo ve solo la administración." }, { status: 403 });
  }

  const data = await getArqueoData(clinicId, sessionId);
  if (!data) {
    return NextResponse.json({ error: "No encontramos ese turno de caja." }, { status: 404 });
  }

  return NextResponse.json(data);
}
