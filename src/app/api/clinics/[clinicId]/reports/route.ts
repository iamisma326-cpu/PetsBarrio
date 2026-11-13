import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { getReportsBundle } from "@/lib/clinic/reports";

export const runtime = "nodejs";

/**
 * Reportes del negocio.
 *
 * Solo administración: son las cifras del negocio, no información clínica.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/reports">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canManageCash(access.role)) {
    return NextResponse.json(
      { error: "Los reportes del negocio los ve solo la administración." },
      { status: 403 },
    );
  }

  const bundle = await getReportsBundle(clinicId);
  return NextResponse.json(bundle);
}
