import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { invoiceLines, invoices } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { voidInvoiceSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/**
 * Anula un comprobante.
 *
 * No se borra: se marca como anulado con motivo y fecha. Un cobro que
 * desaparece sin rastro es justo lo que una auditoría busca, y el arqueo del
 * turno dejaría de cuadrar sin explicación.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/invoices/[invoiceId]/void">,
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
      { error: "Solo el administrador puede anular un comprobante." },
      { status: 403 },
    );
  }

  const input = voidInvoiceSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Escribe el motivo de la anulación." },
      { status: 400 },
    );
  }

  const [invoice] = await db
    .select({ id: invoices.id, status: invoices.status })
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.clinicId, clinicId)))
    .limit(1);

  if (!invoice) {
    return NextResponse.json({ error: "No encontramos ese comprobante." }, { status: 404 });
  }
  if (invoice.status === "void") {
    return NextResponse.json({ error: "Ese comprobante ya está anulado." }, { status: 409 });
  }

  await db.transaction(async (tx) => {
    await tx
      .update(invoices)
      .set({
        status: "void",
        voidedAt: new Date(),
        voidReason: input.data.reason,
        updatedAt: new Date(),
      })
      .where(eq(invoices.id, invoiceId));

    // Las líneas se marcan igual: si no, seguirían contando en reportes viejos.
    await tx
      .update(invoiceLines)
      .set({ status: "void" })
      .where(eq(invoiceLines.invoiceId, invoiceId));
  });

  return NextResponse.json({ ok: true });
}
