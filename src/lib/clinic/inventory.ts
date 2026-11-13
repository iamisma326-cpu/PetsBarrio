import "server-only";

import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { clinicProducts, invoiceLines, stockMovements } from "@/db/schema";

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

  await tx.insert(stockMovements).values(
    productLines.map((line) => ({
      clinicId: input.clinicId,
      productId: line.productId,
      // Vender resta siempre.
      delta: -Math.abs(line.quantity),
      reason: "venta",
      invoiceLineId: line.lineId,
      createdByMemberId: input.memberId,
    })),
  );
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
