/**
 * Formato de la boleta de venta imprimible.
 *
 * Separado de `cash.ts` a propósito: estas funciones no tocan la base ni
 * dependen del servidor, así que se pueden probar sueltas. La página de
 * impresión solo recibe datos ya resueltos y decide cómo se ven.
 */

export type ReceiptLine = {
  description: string;
  quantity: number;
  unitPriceCents: number;
};

/** Estados en los que la boleta todavía puede cambiar. */
const MUTABLE_STATUS = new Set(["draft"]);

export const RECEIPT_STATUS_LABELS: Record<string, string> = {
  draft: "PENDIENTE DE PAGO",
  paid: "PAGADO",
  void: "ANULADA",
};

/**
 * Marca de agua de la boleta.
 *
 * Una boleta pendiente o anulada no puede parecer cobrada: si el cliente se
 * lleva el papel, el documento tiene que decir por sí solo que no vale como
 * constancia de pago. `null` significa que la boleta está en regla.
 */
export function receiptWatermark(status: string): string | null {
  if (status === "void") return "ANULADA";
  if (status === "draft") return "PENDIENTE";
  return null;
}

/**
 * Una boleta solo sirve como comprobante de pago si está cobrada.
 *
 * Se usa para no imprimir "pagado" sobre un documento que aún no lo está.
 */
export function isReceiptIssued(status: string): boolean {
  return !MUTABLE_STATUS.has(status) && status !== "void";
}

/**
 * Calcula los totales a partir de las líneas, en vez de confiar en lo que
 * diga la cabecera. Si alguien editó una línea después de emitir, el papel
 * debe cuadrar con lo que el cliente puede leer arriba, no con un número
 * guardado que ya no corresponde.
 */
export function receiptTotals(lines: readonly ReceiptLine[], discountCents = 0) {
  const subtotalCents = lines.reduce(
    (sum, line) => sum + Math.round(line.unitPriceCents * line.quantity),
    0,
  );
  const safeDiscount = Math.min(Math.max(discountCents, 0), subtotalCents);

  return {
    subtotalCents,
    discountCents: safeDiscount,
    totalCents: subtotalCents - safeDiscount,
  };
}

/**
 * Etiqueta del folio. Se arma aquí y no en la página para que el formato
 * sea el mismo en la lista, la boleta y cualquier reporte futuro.
 */
export function receiptNumber(series: string, number: number): string {
  return `${series}-${String(number).padStart(6, "0")}`;
}

/**
 * Fecha y hora de emisión en hora de Lima.
 *
 * `toISOString()` daría la hora UTC y una boleta emitida a las 20:00
 * aparecería como del día siguiente. Todas las fechas del sistema se
 * formatean con la zona explícita.
 */
const dateTimeFormatter = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function receiptDateTime(value: Date | string | null): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return dateTimeFormatter.format(date);
}

/** Cantidad con decimales solo cuando hacen falta (2 y no 2.00). */
export function receiptQuantity(quantity: number): string {
  return Number.isInteger(quantity) ? String(quantity) : quantity.toFixed(2);
}
