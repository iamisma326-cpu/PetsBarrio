import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { invoiceLines, invoices } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { getOpenSession } from "@/lib/clinic/cash";
import { discountStockForInvoice, findProductForClinic } from "@/lib/clinic/inventory";
import { payInvoiceSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/**
 * Cobra un comprobante pendiente.
 *
 * Es el paso que faltaba: hasta ahora un comprobante solo podía nacer ya
 * cobrado, así que los pendientes solo existían en los reportes.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/invoices/[invoiceId]/pay">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, invoiceId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canManageCash(access.role)) {
    return NextResponse.json(
      { error: "Solo el administrador de la clínica puede registrar cobros." },
      { status: 403 },
    );
  }

  const input = payInvoiceSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Elige el medio de pago." },
      { status: 400 },
    );
  }

  const [invoice] = await db
    .select({
      id: invoices.id,
      status: invoices.status,
      totalCents: invoices.totalCents,
    })
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.clinicId, clinicId)))
    .limit(1);

  if (!invoice) {
    return NextResponse.json({ error: "No encontramos ese comprobante." }, { status: 404 });
  }
  if (invoice.status === "paid") {
    return NextResponse.json({ error: "Ese comprobante ya está cobrado." }, { status: 409 });
  }
  if (invoice.status === "void") {
    return NextResponse.json(
      { error: "Ese comprobante está anulado y no se puede cobrar." },
      { status: 409 },
    );
  }

  const openSession = await getOpenSession(clinicId);
  if (!openSession) {
    return NextResponse.json(
      { error: "Abre la caja antes de cobrar, para que el arqueo del día cuadre." },
      { status: 409 },
    );
  }

  // Los productos del comprobante se validan contra el stock **de ahora**, no
  // del momento en que se emitió: entre emitir y cobrar el stock pudo bajar.
  const lines = await db
    .select({
      id: invoiceLines.id,
      productId: invoiceLines.productId,
      quantity: invoiceLines.quantity,
      description: invoiceLines.description,
    })
    .from(invoiceLines)
    .where(and(eq(invoiceLines.invoiceId, invoiceId), eq(invoiceLines.clinicId, clinicId)));

  for (const line of lines) {
    if (!line.productId) continue;

    const product = await findProductForClinic(clinicId, line.productId);
    if (!product) {
      return NextResponse.json(
        { error: `El producto "${line.description}" ya no está en el inventario.` },
        { status: 400 },
      );
    }
    if (product.stockCurrent < line.quantity) {
      return NextResponse.json(
        {
          error: `No hay stock suficiente de "${product.name}": quedan ${product.stockCurrent} y el comprobante pide ${line.quantity}.`,
        },
        { status: 409 },
      );
    }
  }

  const paidAt = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(invoices)
      .set({
        status: "paid",
        paidAt,
        paymentMethod: input.data.paymentMethod,
        cashSessionId: openSession.id,
        updatedAt: paidAt,
      })
      .where(eq(invoices.id, invoiceId));

    await tx
      .update(invoiceLines)
      .set({ status: "paid", paidAt })
      .where(eq(invoiceLines.invoiceId, invoiceId));

    // El stock se descuenta aquí, en la misma transacción que el cobro: si el
    // descuento falla, el comprobante no queda marcado como pagado.
    await discountStockForInvoice(tx, {
      clinicId,
      memberId: access.memberId,
      lines: lines.map((line) => ({
        lineId: line.id,
        productId: line.productId,
        quantity: line.quantity,
      })),
    });
  });

  return NextResponse.json({ ok: true, totalCents: invoice.totalCents });
}
