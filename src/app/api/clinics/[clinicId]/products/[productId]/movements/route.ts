import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { listMovements } from "@/lib/clinic/inventory";

export const runtime = "nodejs";

/** Historial de movimientos de un producto. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/products/[productId]/movements">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, productId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const movements = await listMovements(productId, clinicId);
  return NextResponse.json({ movements });
}
