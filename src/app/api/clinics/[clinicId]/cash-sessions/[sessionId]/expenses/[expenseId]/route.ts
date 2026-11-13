import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { voidExpense } from "@/lib/clinic/cash";

export const runtime = "nodejs";

/**
 * Anula un egreso.
 *
 * No lo borra: el egreso se queda marcado para que el arqueo de un turno ya
 * cerrado siga siendo explicable.
 */
export async function DELETE(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/cash-sessions/[sessionId]/expenses/[expenseId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, expenseId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canManageCash(access.role)) {
    return NextResponse.json({ error: "Solo la administración maneja la caja." }, { status: 403 });
  }
  if (!access.memberId) {
    return NextResponse.json({ error: "No encontramos tu ficha en la clínica." }, { status: 403 });
  }

  const result = await voidExpense({
    clinicId,
    memberId: access.memberId,
    expenseId,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 409 });
  }

  return NextResponse.json({ ok: true });
}
