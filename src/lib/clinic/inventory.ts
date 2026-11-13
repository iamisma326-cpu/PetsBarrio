import "server-only";

import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { clinicProducts, invoiceLines, productBatches, stockMovements } from "@/db/schema";

import {
  daysBetween,
  EXPIRY_WARNING_DAYS,
  pickBatchesFefo,
  todayInLima,
} from "./batch-format";
import { isValidMovementSign, stockLevel, type StockLevel } from "./inventory-format";

export type ProductRow = {
  id: string;
  name: string;
  sku: string | null;
  category: string;
  unit: string;
  priceCents: number;
  costCents: number;
  stockCurrent: number;
  stockMin: number;
  expiresOn: string | null;
  isActive: boolean;
  level: StockLevel;
};

/**
 * Productos de la clínica con su nivel de stock.
 *
 * El nivel se calcula aquí y no en la UI para que la tabla, las alertas y el
 * contador del panel digan siempre lo mismo.
 */
export async function listProducts(
  clinicId: string,
  options: { search?: string; onlyActive?: boolean; lowStockOnly?: boolean } = {},
): Promise<ProductRow[]> {
  const filters = [eq(clinicProducts.clinicId, clinicId)];

  if (options.onlyActive !== false) {
    filters.push(eq(clinicProducts.isActive, true));
  }
  if (options.search) {
    const term = `%${options.search}%`;
    filters.push(
      or(ilike(clinicProducts.name, term), ilike(clinicProducts.sku, term))!,
    );
  }
  if (options.lowStockOnly) {
    filters.push(sql`${clinicProducts.stockCurrent} <= ${clinicProducts.stockMin}`);
  }

  const rows = await db
    .select()
    .from(clinicProducts)
    .where(and(...filters))
    .orderBy(asc(clinicProducts.name))
    .limit(300);

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    sku: row.sku,
    category: row.category,
    unit: row.unit,
    priceCents: row.priceCents,
    costCents: row.costCents,
    stockCurrent: row.stockCurrent,
    stockMin: row.stockMin,
    expiresOn: row.expiresOn,
    isActive: row.isActive,
    level: stockLevel(row.stockCurrent, row.stockMin),
  }));
}

/** Resumen para el panel: cuántos productos están bajos o vencidos. */
export async function getInventorySummary(clinicId: string) {
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      low: sql<number>`count(*) FILTER (WHERE ${clinicProducts.stockCurrent} <= ${clinicProducts.stockMin})::int`,
      out: sql<number>`count(*) FILTER (WHERE ${clinicProducts.stockCurrent} <= 0)::int`,
    })
    .from(clinicProducts)
    .where(and(eq(clinicProducts.clinicId, clinicId), eq(clinicProducts.isActive, true)));

  return row ?? { total: 0, low: 0, out: 0 };
}

export type MovementRow = {
  id: string;
  delta: number;
  reason: string;
  note: string | null;
  createdAt: Date;
  authorName: string | null;
};

/** Historial de movimientos de un producto. */
export async function listMovements(productId: string, clinicId: string): Promise<MovementRow[]> {
  return db
    .select({
      id: stockMovements.id,
      delta: stockMovements.delta,
      reason: stockMovements.reason,
      note: stockMovements.note,
      createdAt: stockMovements.createdAt,
      authorName: sql<string | null>`null`,
    })
    .from(stockMovements)
    .where(and(eq(stockMovements.productId, productId), eq(stockMovements.clinicId, clinicId)))
    .orderBy(desc(stockMovements.createdAt))
    .limit(100);
}

/**
 * Registra un movimiento de stock.
 *
 * La firma se valida antes de insertar para dar un mensaje entendible; la base
 * la vuelve a imponer con restricciones por si algo se salta esta capa.
 */
export async function recordStockMovement(input: {
  clinicId: string;
  productId: string;
  delta: number;
  reason: string;
  note?: string;
  memberId?: string;
  invoiceLineId?: string;
  batchId?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isValidMovementSign(input.reason, input.delta)) {
    const expected =
      input.reason === "compra"
        ? "Una compra debe sumar unidades."
        : input.reason === "venta" || input.reason === "vencimiento"
          ? "Este movimiento debe restar unidades."
          : "La cantidad no puede ser cero.";
    return { ok: false, error: expected };
  }

  const [product] = await db
    .select({ id: clinicProducts.id })
    .from(clinicProducts)
    .where(and(eq(clinicProducts.id, input.productId), eq(clinicProducts.clinicId, input.clinicId)))
    .limit(1);

  if (!product) {
    return { ok: false, error: "No encontramos ese producto." };
  }

  await db.insert(stockMovements).values({
    clinicId: input.clinicId,
    productId: input.productId,
    delta: input.delta,
    reason: input.reason,
    note: input.note ?? null,
    batchId: input.batchId ?? null,
    createdByMemberId: input.memberId ?? null,
    invoiceLineId: input.invoiceLineId ?? null,
  });

  return { ok: true };
}

/**
 * Descuenta el stock de los productos de un comprobante.
 *
 * Se ejecuta después de cobrar: si el cobro falla no se descuenta nada. Debe
 * correr dentro de la misma transacción que la factura para que no quede un
 * cobro sin su movimiento de stock.
 */
export async function discountStockForInvoice(
  tx: Pick<typeof db, "select" | "insert">,
  input: {
    clinicId: string;
    memberId: string;
    lines: { lineId: string; productId: string | null; quantity: number }[];
  },
): Promise<void> {
  const productLines = input.lines.filter(
    (line): line is { lineId: string; productId: string; quantity: number } =>
      line.productId !== null,
  );
  if (productLines.length === 0) return;

  // De qué lote sale cada unidad.
  //
  // La venta descuenta por FEFO (primero lo que antes vence), no por orden de
  // llegada: en una veterinaria importa despachar la vacuna que vence en
  // marzo antes que la de agosto. Si un producto no tiene lotes, el
  // movimiento va sin lote y el stock igual baja.
  const movements: {
    clinicId: string;
    productId: string;
    delta: number;
    reason: string;
    batchId: string | null;
    invoiceLineId: string;
    createdByMemberId: string;
  }[] = [];

  for (const line of productLines) {
    const batches = await tx
      .select({
        batchId: productBatches.id,
        expiresOn: productBatches.expiresOn,
        quantity: sql<number>`coalesce(sum(${stockMovements.delta}), 0)::int`,
      })
      .from(productBatches)
      .leftJoin(stockMovements, eq(stockMovements.batchId, productBatches.id))
      .where(eq(productBatches.productId, line.productId))
      .groupBy(productBatches.id, productBatches.expiresOn);

    const picked = pickBatchesFefo(
      batches.map((batch) => ({
        batchId: batch.batchId,
        productId: line.productId,
        lotCode: "",
        expiresOn: batch.expiresOn,
        quantity: batch.quantity,
      })),
      line.quantity,
      todayInLima(),
    );

    if (picked.length === 0) {
      // Sin lotes registrados: se descuenta igual, sin lote asociado.
      movements.push({
        clinicId: input.clinicId,
        productId: line.productId,
        delta: -Math.abs(line.quantity),
        reason: "venta",
        batchId: null,
        invoiceLineId: line.lineId,
        createdByMemberId: input.memberId,
      });
      continue;
    }

    for (const pick of picked) {
      movements.push({
        clinicId: input.clinicId,
        productId: line.productId,
        delta: -pick.take,
        reason: "venta",
        batchId: pick.batchId,
        invoiceLineId: line.lineId,
        createdByMemberId: input.memberId,
      });
    }
  }

  if (movements.length > 0) {
    await tx.insert(stockMovements).values(movements);
  }
}

/**
 * Producto elegido para una línea de comprobante.
 *
 * Devuelve null si el id no pertenece a la clínica: así no se puede cobrar un
 * producto de otra clínica ni inyectar un id ajeno.
 */
export async function findProductForClinic(clinicId: string, productId: string) {
  const [product] = await db
    .select({
      id: clinicProducts.id,
      name: clinicProducts.name,
      priceCents: clinicProducts.priceCents,
      stockCurrent: clinicProducts.stockCurrent,
    })
    .from(clinicProducts)
    .where(and(eq(clinicProducts.id, productId), eq(clinicProducts.clinicId, clinicId)))
    .limit(1);

  return product ?? null;
}

/** Cantidad vendida de un producto en los últimos días, para el reporte. */
export async function soldQuantity(clinicId: string, productId: string, days = 30) {
  const [row] = await db
    .select({ total: sql<number>`COALESCE(SUM(-${stockMovements.delta}), 0)::int` })
    .from(stockMovements)
    .where(
      and(
        eq(stockMovements.clinicId, clinicId),
        eq(stockMovements.productId, productId),
        eq(stockMovements.reason, "venta"),
        sql`${stockMovements.createdAt} > now() - (${days} || ' days')::interval`,
      ),
    );

  return row?.total ?? 0;
}

export { invoiceLines };

// ---------------------------------------------------------------------------
// Lotes y vencimientos
// ---------------------------------------------------------------------------

export type BatchRow = {
  id: string;
  lotCode: string;
  expiresOn: string | null;
  quantity: number;
  notes: string | null;
};

/** Lotes de un producto con su stock vigente. */
export async function listProductBatches(
  clinicId: string,
  productId: string,
): Promise<BatchRow[]> {
  const rows = await db
    .select({
      id: productBatches.id,
      lotCode: productBatches.lotCode,
      expiresOn: productBatches.expiresOn,
      notes: productBatches.notes,
      quantity: sql<number>`coalesce(sum(${stockMovements.delta}), 0)::int`,
    })
    .from(productBatches)
    .leftJoin(stockMovements, eq(stockMovements.batchId, productBatches.id))
    .where(and(eq(productBatches.clinicId, clinicId), eq(productBatches.productId, productId)))
    .groupBy(productBatches.id, productBatches.lotCode, productBatches.expiresOn, productBatches.notes)
    .orderBy(asc(productBatches.expiresOn));

  return rows;
}

/**
 * Crea o recupera un lote.
 *
 * Si ya existe uno con el mismo código para ese producto, se devuelve ese:
 * registrar dos veces el mismo lote es un error de tipeo del usuario, no un
 * lote nuevo, y crear duplicados rompería la trazabilidad.
 */
export async function ensureBatch(input: {
  clinicId: string;
  productId: string;
  lotCode: string;
  expiresOn: string | null;
  notes?: string | null;
}): Promise<{ ok: true; batchId: string } | { ok: false; error: string }> {
  const code = input.lotCode.trim();
  if (!code) return { ok: false, error: "Escribe el código del lote." };

  const [existing] = await db
    .select({ id: productBatches.id })
    .from(productBatches)
    .where(
      and(eq(productBatches.productId, input.productId), eq(productBatches.lotCode, code)),
    )
    .limit(1);

  if (existing) return { ok: true, batchId: existing.id };

  const [created] = await db
    .insert(productBatches)
    .values({
      clinicId: input.clinicId,
      productId: input.productId,
      lotCode: code,
      expiresOn: input.expiresOn,
      notes: input.notes ?? null,
    })
    .returning({ id: productBatches.id });

  if (!created) return { ok: false, error: "No se pudo crear el lote." };
  return { ok: true, batchId: created.id };
}

/**
 * Alertas de vencimiento de toda la clínica.
 *
 * Se separan en vencidos y por vencer. Un lote vencido con existencias no es
 * solo un aviso: es mercadería que ya no se puede usar y hay que retirar.
 */
export async function getExpiryAlerts(clinicId: string) {
  const today = todayInLima();

  const rows = await db
    .select({
      batchId: productBatches.id,
      productId: productBatches.productId,
      productName: clinicProducts.name,
      sku: clinicProducts.sku,
      category: clinicProducts.category,
      unit: clinicProducts.unit,
      lotCode: productBatches.lotCode,
      expiresOn: productBatches.expiresOn,
      quantity: sql<number>`coalesce(sum(${stockMovements.delta}), 0)::int`,
    })
    .from(productBatches)
    .innerJoin(clinicProducts, eq(clinicProducts.id, productBatches.productId))
    .leftJoin(stockMovements, eq(stockMovements.batchId, productBatches.id))
    .where(and(eq(productBatches.clinicId, clinicId), eq(clinicProducts.isActive, true)))
    .groupBy(
      productBatches.id,
      productBatches.productId,
      clinicProducts.name,
      clinicProducts.sku,
      clinicProducts.category,
      clinicProducts.unit,
      productBatches.lotCode,
      productBatches.expiresOn,
    );

  const withStock = rows.filter((row) => row.quantity > 0);
  const expired = withStock.filter(
    (row) => row.expiresOn !== null && row.expiresOn < today,
  );
  const expiringSoon = withStock.filter(
    (row) => row.expiresOn !== null && row.expiresOn >= today && daysBetween(today, row.expiresOn) <= EXPIRY_WARNING_DAYS,
  );

  return {
    today,
    expired: expired.sort((a, b) => (a.expiresOn ?? "").localeCompare(b.expiresOn ?? "")),
    expiringSoon: expiringSoon.sort((a, b) => (a.expiresOn ?? "").localeCompare(b.expiresOn ?? "")),
    expiredCount: expired.length,
    expiringSoonCount: expiringSoon.length,
  };
}
