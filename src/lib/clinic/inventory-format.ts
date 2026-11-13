/**
 * Reglas de inventario, sin dependencias de servidor.
 *
 * Viven aparte para poder probarlas en Vitest: la capa real importa
 * `server-only` y la base.
 */

export const PRODUCT_CATEGORIES = ["vacuna", "medicamento", "alimento", "insumo"] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const PRODUCT_CATEGORY_LABELS: Record<ProductCategory, string> = {
  vacuna: "Vacuna",
  medicamento: "Medicamento",
  alimento: "Alimento",
  insumo: "Insumo",
};

export const MOVEMENT_REASONS = ["compra", "ajuste", "vencimiento", "devolucion"] as const;
export type MovementReason = (typeof MOVEMENT_REASONS)[number];

export const MOVEMENT_REASON_LABELS: Record<string, string> = {
  compra: "Compra",
  venta: "Venta",
  ajuste: "Ajuste",
  vencimiento: "Vencimiento",
  devolucion: "Devolución",
};

export type StockLevel = "sin_stock" | "bajo" | "ok";

/**
 * Estado del stock frente al mínimo de la clínica.
 *
 * "sin_stock" y "bajo" se separan porque la acción es distinta: sin stock no
 * se puede vender, con stock bajo todavía sí pero hay que reponer.
 */
export function stockLevel(current: number, minimum: number): StockLevel {
  if (current <= 0) return "sin_stock";
  if (current <= minimum) return "bajo";
  return "ok";
}

export function stockLevelLabel(level: StockLevel): string {
  if (level === "sin_stock") return "Sin stock";
  if (level === "bajo") return "Stock bajo";
  return "Disponible";
}

/**
 * Días que faltan para el vencimiento del lote.
 *
 * Devuelve null si no hay fecha. Un número negativo significa vencido.
 */
export function daysUntilExpiry(expiresOn: string | Date | null, today: Date): number | null {
  if (!expiresOn) return null;
  const target = typeof expiresOn === "string" ? new Date(`${expiresOn}T00:00:00`) : expiresOn;
  if (Number.isNaN(target.getTime())) return null;

  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const end = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

/** Se avisa con 30 días de anticipación: alcanza para usarlo o reponerlo. */
export const EXPIRY_WARNING_DAYS = 30;

export function expiryStatus(
  expiresOn: string | Date | null,
  today: Date,
): "vencido" | "por_vencer" | "ok" | "sin_fecha" {
  const days = daysUntilExpiry(expiresOn, today);
  if (days === null) return "sin_fecha";
  if (days < 0) return "vencido";
  if (days <= EXPIRY_WARNING_DAYS) return "por_vencer";
  return "ok";
}

/**
 * Firmas del movimiento según su motivo.
 *
 * La base ya lo impone con restricciones; aquí se adelanta el error para dar un
 * mensaje entendible en vez de un fallo de constraint.
 */
export function isValidMovementSign(reason: string, delta: number): boolean {
  if (delta === 0) return false;
  if (reason === "venta" || reason === "vencimiento") return delta < 0;
  if (reason === "compra") return delta > 0;
  return true;
}

/**
 * Cantidad con su unidad.
 *
 * Las palabras llanas terminadas en -s no cambian en plural ("dosis", "meses"
 * es otra regla), así que no basta con añadir una "s" al final.
 */
export function formatStock(current: number, unit: string): string {
  const invariable = /s$/i.test(unit);
  const plural = current === 1 || invariable ? unit : `${unit}s`;
  return `${current} ${plural}`;
}
