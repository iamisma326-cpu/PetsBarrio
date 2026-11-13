import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { getCashReport, getOpenSession, openCashSession } from "@/lib/clinic/cash";
import { openCashSessionSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/** Estado de la caja: turno abierto y reporte del rango. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/cash-sessions">,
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

  const url = new URL(request.url);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());
  const valid = (value: string | null) =>
    value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
  const from = valid(url.searchParams.get("from")) ?? today;
  const to = valid(url.searchParams.get("to")) ?? today;

  const [openSession, report] = await Promise.all([
    getOpenSession(clinicId),
    getCashReport(clinicId, from, to),
  ]);

  return NextResponse.json({ openSession, report });
}

/** Abre el turno de caja. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/cash-sessions">,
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
      { error: "Solo el administrador puede abrir la caja." },
      { status: 403 },
    );
  }

  const input = openCashSessionSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa el monto de apertura." },
      { status: 400 },
    );
  }

  const result = await openCashSession({
    clinicId,
    memberId: access.memberId,
    openingCents: input.data.openingCents,
    notes: input.data.notes || null,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 409 });
  }

  return NextResponse.json({ id: result.sessionId }, { status: 201 });
}
