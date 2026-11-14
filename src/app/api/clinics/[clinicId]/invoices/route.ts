import { NextResponse } from "next/server";

import { and, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { discounts, invoiceLines, invoices } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import {
  countUnreadShared,
  getOpenSession,
  listInvoices,
  listUnbilledCharges,
  nextInvoiceNumber,
} from "@/lib/clinic/cash";
import { isShareFilter, type ShareFilter } from "@/lib/clinic/share-read";
import { discountStockForInvoice, findProductForClinic } from "@/lib/clinic/inventory";
import { baseDelDescuento, clasificarLinea } from "@/lib/clinic/discount-scope";
import { consumirDescuento, resolverDescuento } from "@/lib/clinic/operations-server";
import { todayInLima } from "@/lib/clinic/batch-format";
import { createInvoiceSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/** Busca el nombre de una restricción en un error y en sus causas anidadas. */
function mentionsConstraint(error: unknown, name: string, depth = 0): boolean {
  if (!error || depth > 5) return false;
  if (typeof error === "object") {
    const candidate = error as { message?: unknown; constraint?: unknown; cause?: unknown };
    if (String(candidate.constraint ?? "").includes(name)) return true;
    if (String(candidate.message ?? "").includes(name)) return true;
    return mentionsConstraint(candidate.cause, name, depth + 1);
  }
  return false;
}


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

  const url = new URL(request.url);
  const { from, to } = resolveRange(url);

  // Un filtro inválido no rompe la pantalla: se cae en "todas", que es lo
  // que la caja mostraba antes de que existiera el selector.
  const rawFilter = url.searchParams.get("filter");
  const filter: ShareFilter = isShareFilter(rawFilter) ? rawFilter : "all";

  const [list, openSession, unreadCount, unbilled] = await Promise.all([
    listInvoices(clinicId, from, to, filter),
    getOpenSession(clinicId),
    // El contador sale de la base, no de la lista: la lista tiene un límite
    // de filas y el día que cambie, el número mentiría sin avisar.
    countUnreadShared(clinicId, from, to),
    // Cargos anotados en consulta que aún no están en ninguna boleta. No
    // dependen del rango de fechas: son deuda viva hasta que se cobran.
    listUnbilledCharges(clinicId),
  ]);

  return NextResponse.json({
    invoices: list,
    range: { from, to },
    openSession,
    unreadCount,
    filter,
    unbilled,
  });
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
  // El descuento lo decide el servidor. Si viene un código, manda la regla
  // guardada y `discountCents` se ignora: si se aceptara el número del
  // navegador, bastaría con cambiarlo para vaciar la caja.
  let discountCents = input.data.discountCents;
  let discountId: string | null = null;

  if (input.data.discountCode) {
    // El descuento se calcula sobre la parte del carrito que le corresponde,
    // no sobre el total: un cupón de consultas no debe descontar la vacuna que
    // se vendió con ella. La base y el alcance salen de las líneas reales.
    const preparado = input.data.lines.map((line) => ({
      kind: clasificarLinea(line),
      quantity: line.quantity,
      unitPriceCents: line.unitPriceCents,
    }));

    const [fila] = await db
      .select({ scope: discounts.scope })
      .from(discounts)
      .where(
        and(
          eq(discounts.clinicId, clinicId),
          eq(discounts.code, input.data.discountCode.trim().toUpperCase()),
        ),
      )
      .limit(1);

    // Si el código no existe se deja que `resolverDescuento` responda con su
    // mensaje, que es el que el cajero necesita leer.
    const base = baseDelDescuento(
      preparado,
      (fila?.scope as "todo" | "servicios" | "productos" | undefined) ?? "todo",
    );

    const resuelto = await resolverDescuento({
      clinicId,
      code: input.data.discountCode,
      subtotalCents: base.baseAplicableCents,
      alcance: base.alcance,
      hoy: todayInLima(),
    });

    if (!resuelto.ok) {
      return NextResponse.json({ error: resuelto.error }, { status: 400 });
    }

    if (base.baseAplicableCents === 0) {
      return NextResponse.json(
        { error: "Ese descuento no aplica a lo que se está cobrando." },
        { status: 400 },
      );
    }

    discountCents = resuelto.montoCents;
    discountId = resuelto.discountId;
  }

  if (discountCents > subtotalCents) {
    return NextResponse.json(
      { error: "El descuento no puede ser mayor que el subtotal del cobro." },
      { status: 400 },
    );
  }

  // Los productos cobrados deben existir en esta clínica y tener stock.
  // Se valida antes de abrir la transacción para no dejar una factura emitida
  // sin inventario que la respalde.
  const productLines: { productId: string; quantity: number }[] = [];
  for (const line of input.data.lines) {
    if (!line.productId) continue;

    const product = await findProductForClinic(clinicId, line.productId);
    if (!product) {
      return NextResponse.json(
        { error: `El producto "${line.description}" no está en el inventario de la clínica.` },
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

    productLines.push({ productId: line.productId, quantity: line.quantity });
  }

  const willPayNow = input.data.status === "paid";

  // Abrir la caja solo hace falta si se cobra en el acto. Emitir un
  // comprobante pendiente no mueve dinero, así que puede hacerse con la caja
  // cerrada; exigirlo obligaría a abrir un turno por un papel.
  const openSession = willPayNow ? await getOpenSession(clinicId) : null;
  if (willPayNow && !openSession) {
    return NextResponse.json(
      { error: "Abre la caja antes de cobrar, para que el arqueo del día cuadre." },
      { status: 409 },
    );
  }

  if (willPayNow && !input.data.paymentMethod) {
    return NextResponse.json(
      { error: "Elige cómo se pagó el comprobante." },
      { status: 400 },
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
          cashSessionId: openSession?.id ?? null,
          subtotalCents,
          discountCents,
          taxCents: 0,
          totalCents,
          paymentMethod: willPayNow ? (input.data.paymentMethod ?? null) : null,
          status: willPayNow ? "paid" : "draft",
          paidAt: willPayNow ? new Date() : null,
          createdByMemberId: access.memberId,
        })
        .returning({ id: invoices.id, number: invoices.number, series: invoices.series });

      const insertedLines = await tx
        .insert(invoiceLines)
        .values(
          input.data.lines.map((line) => ({
            clinicId,
            invoiceId: invoice.id,
            description: line.description,
            quantity: line.quantity,
            unitPriceCents: line.unitPriceCents,
            // Se guarda el servicio de origen: es lo que permite reconstruir
            // después qué línea era un servicio, aunque el catálogo cambie.
            serviceId: line.serviceId ?? null,
            productId: line.productId ?? null,
            // Se guarda el origen en vez de deducirlo al leer: el catálogo
            // puede cambiar después y la boleta ya emitida no debe cambiar de
            // significado.
            lineKind: clasificarLinea(line),
            status: willPayNow ? ("paid" as const) : ("draft" as const),
            issuedOn: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(
              new Date(),
            ),
            paidAt: willPayNow ? new Date() : null,
            createdByMemberId: access.memberId,
          })),
        )
        .returning({ id: invoiceLines.id, productId: invoiceLines.productId });

      // El stock se descuenta solo al cobrar. Un comprobante pendiente puede
      // anularse o no pagarse nunca; descontar inventario por algo que no se
      // vendió dejaría el almacén corto para otras ventas.
      // Un descuento solo se consume cuando el cobro se completa: emitir un
      // comprobante pendiente y anularlo no debe gastar un uso de la promo.
      if (willPayNow && discountId) await consumirDescuento(tx, discountId);

      if (willPayNow) await discountStockForInvoice(tx, {
        clinicId,
        memberId: access.memberId,
        lines: insertedLines.map((line) => ({
          lineId: line.id,
          productId: line.productId,
          quantity:
            input.data.lines.find((l) => l.productId === line.productId)?.quantity ?? 1,
        })),
      });

      return { id: invoice.id, number: invoice.number, series: invoice.series, totalCents };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    // Violación del índice único: dos cajas pidieron el mismo correlativo.
    if (mentionsConstraint(error, "invoices_clinic_series_number_unique")) {
      return NextResponse.json(
        { error: "Otro cobro tomó ese número. Vuelve a intentar." },
        { status: 409 },
      );
    }
    console.error("[invoices] fallo al cobrar:", error);
    return NextResponse.json({ error: "No pudimos registrar el cobro." }, { status: 500 });
  }
}
