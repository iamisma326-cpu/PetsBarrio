import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { getExpiryAlerts } from "@/lib/clinic/inventory";

export const runtime = "nodejs";

/**
 * Alertas de vencimiento de la clínica.
 *
 * Separa lo vencido de lo que está por vencer: un lote vencido con
 * existencias no es un aviso, es mercadería que ya no se puede usar.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/inventory-alerts">,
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

  const alerts = await getExpiryAlerts(clinicId);
  return NextResponse.json(alerts);
}
