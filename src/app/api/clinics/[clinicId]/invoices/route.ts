import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { invoiceLines } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { createInvoiceLineSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/** Caja del día: cobros emitidos, pagados y pendientes. */
export async function GET(request: Request, { params }: RouteContext<"/api/clinics/[clinicId]/invoices">) {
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
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());
  const start = from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : today;
  const end = to && /^\d{4}-\d{2}-\d{2}$/.test(to) ? to : today;

  const filters = [
    eq(invoiceLines.clinicId, clinicId),
    gte(invoiceLines.issuedOn, start),
    lte(invoiceLines.issuedOn, end),
  ];

  const lines = await db
    .select()
    .from(invoiceLines)
    .where(and(...filters))
    .orderBy(desc(invoiceLines.createdAt))
    .limit(300);

  const [totals] = await db
    .select({
      lineCount: sql<number>`count(*)::int`,
      grossCents: sql<number>`coalesce(sum(${invoiceLines.quantity} * ${invoiceLines.unitPriceCents}), 0)::int`,
      paidCents: sql<number>`coalesce(sum(case when ${invoiceLines.status} = 'paid' then ${invoiceLines.quantity} * ${invoiceLines.unitPriceCents} else 0 end), 0)::int`,
      pendingCents: sql<number>`coalesce(sum(case when ${invoiceLines.status} = 'pending' then ${invoiceLines.quantity} * ${invoiceLines.unitPriceCents} else 0 end), 0)::int`,
    })
    .from(invoiceLines)
    .where(and(...filters));

  return NextResponse.json({ lines, totals, range: { from: start, to: end } });
}

/** Registra un cobro. */
export async function POST(request: Request, { params }: RouteContext<"/api/clinics/[clinicId]/invoices">) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const input = createInvoiceLineSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos del cobro." },
      { status: 400 },
    );
  }

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());

  const [line] = await db
    .insert(invoiceLines)
    .values({
      clinicId,
      description: input.data.description,
      quantity: input.data.quantity,
      unitPriceCents: input.data.unitPriceCents,
      appointmentId: input.data.appointmentId || null,
      petId: input.data.petId || null,
      serviceId: input.data.serviceId || null,
      issuedOn: today,
      createdByMemberId: access.memberId,
    })
    .returning({ id: invoiceLines.id });

  return NextResponse.json({ id: line.id }, { status: 201 });
}
