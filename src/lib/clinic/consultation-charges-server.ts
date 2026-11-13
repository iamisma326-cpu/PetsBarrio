import "server-only";

import { and, asc, eq, isNull } from "drizzle-orm";

import { db } from "@/db/client";
import { clinicProducts, clinicServices, invoiceLines } from "@/db/schema";
import { todayInLima } from "@/lib/clinic/batch-format";

import { chargeKey, mergeLines, validateCharge, type ChargeLine } from "./consultation-charges";

/**
 * Cargos pendientes de una consulta.
 *
 * Se guardan como `invoice_lines` con `invoice_id` nulo, que ya era la forma
 * que usa la caja para lo que todavía no se ha emitido. Así el cargo aparece
 * en caja sin copiarlo y, cuando se emite la boleta, solo se rellena la
 * cabecera.
 *
 * Se cuelgan de la mascota y del miembro que atendió, no de la atención: una
 * sesión de consulta puede seguir cargando cosas después de guardada, y atar
 * el cobro al registro clínico obligaría a tener la atención creada antes de
 * poder cobrar.
 */

export type PendingCharge = {
  id: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  productId: string | null;
  serviceId: string | null;
  createdAt: string;
};

/** Cargos sin boleta de una mascota, del más antiguo al más nuevo. */
export async function listPendingCharges(
  clinicId: string,
  petId: string,
): Promise<PendingCharge[]> {
  const rows = await db
    .select({
      id: invoiceLines.id,
      description: invoiceLines.description,
      quantity: invoiceLines.quantity,
      unitPriceCents: invoiceLines.unitPriceCents,
      productId: invoiceLines.productId,
      serviceId: invoiceLines.serviceId,
      createdAt: invoiceLines.createdAt,
    })
    .from(invoiceLines)
    .where(
      and(
        eq(invoiceLines.clinicId, clinicId),
        eq(invoiceLines.petId, petId),
        isNull(invoiceLines.invoiceId),
        eq(invoiceLines.status, "draft"),
      ),
    )
    .orderBy(asc(invoiceLines.createdAt))
    .limit(100);

  return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
}

/**
 * Agrega cargos a una mascota.
 *
 * Antes de guardar se valida cada línea y se agrupan las repetidas: si el
 * veterinario agrega dos veces la misma vacuna, al tutor le llega una sola
 * línea con cantidad 2 en vez de dos renglones iguales.
 */
export async function addCharges(input: {
  clinicId: string;
  petId: string;
  memberId: string | null;
  appointmentId: string | null;
  lines: ChargeLine[];
}): Promise<{ ok: true; ids: string[] } | { ok: false; error: string }> {
  if (input.lines.length === 0) {
    return { ok: false, error: "Agrega al menos un cargo." };
  }

  for (const line of input.lines) {
    const problem = validateCharge(line);
    if (problem) return { ok: false, error: problem };
  }

  // Un producto que cobra sin existir en el inventario rompe el descuento de
  // stock al emitir la boleta, así que se comprueba aquí.
  for (const line of input.lines) {
    if (!line.productId) continue;

    const [product] = await db
      .select({ id: clinicProducts.id })
      .from(clinicProducts)
      .where(
        and(
          eq(clinicProducts.id, line.productId),
          eq(clinicProducts.clinicId, input.clinicId),
          eq(clinicProducts.isActive, true),
        ),
      )
      .limit(1);

    if (!product) {
      return { ok: false, error: `El producto "${line.description}" no está en el inventario.` };
    }
  }

  const merged = mergeLines(input.lines);
  const issuedOn = todayInLima();

  // Se compara con lo que ya está pendiente en esta mascota. Sin esto, dos
  // tandas seguidas dejan el mismo producto en dos renglones, y al tutor le
  // llega la boleta con "Alimento ×1" y "Alimento ×2" en vez de "×3".
  const pending = await listPendingCharges(input.clinicId, input.petId);
  const alreadyThere = new Map(pending.map((charge) => [chargeKey(charge), charge]));

  const toInsert: ChargeLine[] = [];

  for (const line of merged) {
    const existing = alreadyThere.get(chargeKey(line));
    if (existing) {
      // Se suma sobre la línea ya guardada en vez de crear otra.
      await db
        .update(invoiceLines)
        .set({ quantity: existing.quantity + line.quantity })
        .where(and(eq(invoiceLines.id, existing.id), isNull(invoiceLines.invoiceId)));
      continue;
    }

    toInsert.push(line);
  }

  if (toInsert.length === 0) return { ok: true, ids: [] };

  const inserted = await db
    .insert(invoiceLines)
    .values(
      toInsert.map((line) => ({
        clinicId: input.clinicId,
        appointmentId: input.appointmentId,
        petId: input.petId,
        productId: line.productId ?? null,
        serviceId: line.serviceId ?? null,
        description: line.description,
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
        status: "draft" as const,
        issuedOn,
        createdByMemberId: input.memberId,
      })),
    )
    .returning({ id: invoiceLines.id });

  return { ok: true, ids: inserted.map((row) => row.id) };
}

/** Quita un cargo todavía no cobrado. */
export async function removeCharge(
  clinicId: string,
  chargeId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const [deleted] = await db
    .delete(invoiceLines)
    .where(
      and(
        eq(invoiceLines.id, chargeId),
        eq(invoiceLines.clinicId, clinicId),
        // Solo se borra lo que aún no está en una boleta: una línea ya emitida
        // solo se anula por la vía del comprobante, que deja rastro.
        isNull(invoiceLines.invoiceId),
        eq(invoiceLines.status, "draft"),
      ),
    )
    .returning({ id: invoiceLines.id });

  if (!deleted) {
    return { ok: false, error: "Ese cargo ya fue cobrado o no existe." };
  }
  return { ok: true };
}

/** Catálogo para el selector de cargos: servicios activos y productos con precio. */
export async function listChargeCatalog(clinicId: string) {
  const services = await db
    .select({
      id: clinicServices.id,
      name: clinicServices.name,
      category: clinicServices.category,
      priceCents: clinicServices.priceCents,
    })
    .from(clinicServices)
    .where(and(eq(clinicServices.clinicId, clinicId), eq(clinicServices.isActive, true)))
    .orderBy(clinicServices.name)
    .limit(200);

  const products = await db
    .select({
      id: clinicProducts.id,
      name: clinicProducts.name,
      category: clinicProducts.category,
      priceCents: clinicProducts.priceCents,
      stockCurrent: clinicProducts.stockCurrent,
    })
    .from(clinicProducts)
    .where(and(eq(clinicProducts.clinicId, clinicId), eq(clinicProducts.isActive, true)))
    .orderBy(clinicProducts.name)
    .limit(300);

  return { services, products };
}
