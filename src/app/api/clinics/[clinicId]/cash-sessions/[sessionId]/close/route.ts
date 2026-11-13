import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { closeCashSession } from "@/lib/clinic/cash";
import { closeCashSessionSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/**
 * Cierra el turno con arqueo.
 *
 * El esperado lo calcula el servidor a partir del fondo y de los cobros en
 * efectivo del turno. El cajero solo dice cuánto contó; la diferencia sale de
 * ahí y es lo que el administrador revisa.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/cash-sessions/[sessionId]/close">,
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
    return NextResponse.json(
      { error: "Solo el administrador puede cerrar la caja." },
      { status: 403 },
    );
  }

  const input = closeCashSessionSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa el monto contado." },
      { status: 400 },
    );
  }

  const result = await closeCashSession({
    clinicId,
    memberId: access.memberId,
    sessionId,
    countedCents: input.data.countedCents,
    notes: input.data.notes || null,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 409 });
  }

  return NextResponse.json(result);
}
