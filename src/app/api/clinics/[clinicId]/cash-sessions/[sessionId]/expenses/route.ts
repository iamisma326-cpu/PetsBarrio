import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { getSessionExpenseSummary, recordExpense } from "@/lib/clinic/cash";
import { recordExpenseSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/** Egresos vigentes del turno. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/cash-sessions/[sessionId]/expenses">,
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

  const summary = await getSessionExpenseSummary(clinicId, sessionId);
  return NextResponse.json(summary);
}

/**
 * Registra un egreso.
 *
 * Solo quien maneja la caja: un egreso saca dinero del negocio, no es una
 * tarea clínica.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/cash-sessions/[sessionId]/expenses">,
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
    return NextResponse.json({ error: "Solo la administración maneja la caja." }, { status: 403 });
  }
  if (!access.memberId) {
    return NextResponse.json({ error: "No encontramos tu ficha en la clínica." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = recordExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Revisa los datos del egreso." },
      { status: 400 },
    );
  }

  const result = await recordExpense({
    clinicId,
    memberId: access.memberId,
    sessionId,
    amountCents: parsed.data.amountCents,
    paymentMethod: parsed.data.paymentMethod,
    reason: parsed.data.reason,
    description: parsed.data.description,
    notes: parsed.data.notes ?? null,
  });

  if (!result.ok) {
    // Turno cerrado: conflicto con el estado, no un error del cliente.
    return NextResponse.json({ error: result.error }, { status: 409 });
  }

  const summary = await getSessionExpenseSummary(clinicId, sessionId);
  return NextResponse.json({ expenseId: result.expenseId, ...summary }, { status: 201 });
}
