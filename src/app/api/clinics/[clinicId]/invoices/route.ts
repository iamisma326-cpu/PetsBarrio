import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { invoiceLines, invoices } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { getOpenSession, listInvoices, nextInvoiceNumber } from "@/lib/clinic/cash";
import { createInvoiceSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

function resolveRange(url: URL) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const valid = (value: string | null) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
  return { from: valid(from) ?? today, to: valid(to) ?? today };
}

/** Comprobantes del rango pedido (por defecto, hoy). */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/invoices">,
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

  const { from, to } = resolveRange(new URL(request.url));
  const [list, openSession] = await Promise.all([
    listInvoices(clinicId, from, to),
    getOpenSession(clinicId),
  ]);

  return NextResponse.json({ invoices: list, range: { from, to }, openSession });
}

/**
 * Emite un comprobante y lo cobra.
 *
 * El total se calcula aquí, no se acepta del cliente. Si el descuento supera
 * el subtotal, la base lo rechaza con `invoices_discount_within_subtotal`.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/invoices">,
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
  // Cobrar es una operación con dinero: solo administración.
  if (!canManageCash(access.role)) {
    return NextResponse.json(
      { error: "Solo el administrador de la clínica puede registrar cobros." },
      { status: 403 },
    );
  }

  const input = createInvoiceSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa el cobro." },
      { status: 400 },
    );
  }

  const subtotalCents = input.data.lines.reduce(
    (total, line) => total + line.quantity * line.unitPriceCents,
    0,
  );
  const discountCents = input.data.discountCents;
  if (discountCents > subtotalCents) {
    return NextResponse.json(
      { error: "El descuento no puede ser mayor que el subtotal del cobro." },
      { status: 400 },
    );
  }

  const openSession = await getOpenSession(clinicId);
  if (!openSession) {
    return NextResponse.json(
      { error: "Abre la caja antes de cobrar, para que el arqueo del día cuadre." },
      { status: 409 },
    );
  }

  try {
    const result = await db.transaction(async (tx) => {
      const number = await nextInvoiceNumber(tx, clinicId);
      const totalCents = subtotalCents - discountCents;

      const [invoice] = await tx
        .insert(invoices)
        .values({
          clinicId,
          number,
          petId: input.data.petId ?? null,
          clinicOwnerId: input.data.clinicOwnerId ?? null,
          appointmentId: input.data.appointmentId ?? null,
          cashSessionId: openSession.id,
          subtotalCents,
          discountCents,
          taxCents: 0,
          totalCents,
          paymentMethod: input.data.paymentMethod,
          status: "paid",
          paidAt: new Date(),
          createdByMemberId: access.memberId,
        })
        .returning({ id: invoices.id, number: invoices.number, series: invoices.series });

      await tx.insert(invoiceLines).values(
        input.data.lines.map((line) => ({
          clinicId,
          invoiceId: invoice.id,
          description: line.description,
          quantity: line.quantity,
          unitPriceCents: line.unitPriceCents,
          status: "paid" as const,
          issuedOn: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(
            new Date(),
          ),
          paidAt: new Date(),
          createdByMemberId: access.memberId,
        })),
      );

      return { id: invoice.id, number: invoice.number, series: invoice.series, totalCents };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    // Violación del índice único: dos cajas pidieron el mismo correlativo.
    const message = error instanceof Error ? error.message : "";
    if (message.includes("invoices_clinic_series_number_unique")) {
      return NextResponse.json(
        { error: "Otro cobro tomó ese número. Vuelve a intentar." },
        { status: 409 },
      );
    }
    console.error("[invoices] fallo al cobrar:", error);
    return NextResponse.json({ error: "No pudimos registrar el cobro." }, { status: 500 });
  }
}
