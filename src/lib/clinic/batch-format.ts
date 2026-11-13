/**
 * Utilidades puras de lotes y vencimientos.
 *
 * Separadas de `inventory.ts` para poder probarlas sin base de datos.
 *
 * El vencimiento es el dato más crítico del inventario veterinario: una
 * vacuna vencida aplicada a un paciente es un problema clínico, no de
 * almacén. Por eso el semáforo es explícito y conservador.
 */

/** Días de aviso antes del vencimiento. */
export const EXPIRY_WARNING_DAYS = 30;

export type ExpiryState = "none" | "ok" | "soon" | "expired";

/**
 * Estado de vencimiento de un lote.
 *
 * `today` se pasa como fecha ya calculada en la zona de la clínica. Calcular
 * "hoy" aquí con `new Date()` haría que un producto que vence hoy apareciera
 * vencido a partir de las 19:00 en Lima, porque UTC ya es el día siguiente.
 */
export function expiryState(expiresOn: string | null, today: string): ExpiryState {
  if (!expiresOn) return "none";

  // Comparación de cadenas YYYY-MM-DD: no hace falta convertir a Date y así
  // se evita cualquier corrimiento por zona horaria.
  if (expiresOn < today) return "expired";
  if (expiresOn === today) return "soon";

  const days = daysBetween(today, expiresOn);
  return days <= EXPIRY_WARNING_DAYS ? "soon" : "ok";
}

/** Diferencia en días entre dos fechas YYYY-MM-DD. */
export function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.round((end - start) / 86_400_000);
}

/** Texto legible del vencimiento: "vence hoy", "vencido hace 3 días"... */
export function describeExpiry(expiresOn: string | null, today: string): string {
  if (!expiresOn) return "Sin vencimiento";

  const days = daysBetween(today, expiresOn);

  if (days < 0) {
    const overdue = Math.abs(days);
    return overdue === 1 ? "Vencido ayer" : `Vencido hace ${overdue} días`;
  }
  if (days === 0) return "Vence hoy";
  if (days === 1) return "Vence mañana";
  if (days <= EXPIRY_WARNING_DAYS) return `Vence en ${days} días`;
  return `Vence el ${formatDate(expiresOn)}`;
}

/** 2026-03-15 → 15/03/2026 */
export function formatDate(value: string): string {
  const [year, month, day] = value.split("-");
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

/**
 * Un lote vencido no se puede vender ni usar.
 *
 * Se permite la devolución al proveedor, porque es justamente lo que se hace
 * con un lote vencido, y el ajuste, porque el descarte también es un ajuste.
 */
export function canSellFromBatch(state: ExpiryState): boolean {
  return state !== "expired";
}

export type BatchStock = {
  batchId: string;
  productId: string;
  lotCode: string;
  expiresOn: string | null;
  quantity: number;
};

/**
 * Elige de qué lote descontar al vender.
 *
 * Primero lo que antes vence (FEFO, "first expired first out"), no lo que
 * entró primero. En una veterinaria importa que se venda la vacuna que
 * vence en marzo antes que la que vence en agosto, aunque la de agosto haya
 * llegado primero.
 *
 * Los lotes vencidos se excluyen y los que no tienen fecha van al final,
 * porque no urgen. Si no alcanza el stock, se reparte entre varios lotes.
 */
export function pickBatchesFefo(
  batches: BatchStock[],
  quantity: number,
  today: string,
): { batchId: string; take: number }[] {
  const usable = batches
    .filter((batch) => batch.quantity > 0 && canSellFromBatch(expiryState(batch.expiresOn, today)))
    .sort((a, b) => {
      // Sin fecha al final.
      if (!a.expiresOn && !b.expiresOn) return 0;
      if (!a.expiresOn) return 1;
      if (!b.expiresOn) return -1;
      return a.expiresOn.localeCompare(b.expiresOn);
    });

  const picked: { batchId: string; take: number }[] = [];
  let remaining = quantity;

  for (const batch of usable) {
    if (remaining <= 0) break;
    const take = Math.min(batch.quantity, remaining);
    picked.push({ batchId: batch.batchId, take });
    remaining -= take;
  }

  return picked;
}

/** Cuánto stock disponible hay sumando solo los lotes vendibles. */
export function sellableQuantity(batches: BatchStock[], today: string): number {
  return batches
    .filter((batch) => batch.quantity > 0 && canSellFromBatch(expiryState(batch.expiresOn, today)))
    .reduce((sum, batch) => sum + batch.quantity, 0);
}

/** Lotes vencidos con existencias: hay que retirarlos, no venderlos. */
export function expiredBatchesWithStock(
  batches: BatchStock[],
  today: string,
): BatchStock[] {
  return batches.filter(
    (batch) => batch.quantity > 0 && expiryState(batch.expiresOn, today) === "expired",
  );
}

/**
 * Fecha de hoy en Lima.
 *
 * Nunca `toISOString()`: a las 20:00 en Lima UTC ya es el día siguiente y un
 * lote que vence hoy aparecería vencido.
 */
export function todayInLima(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());
}
