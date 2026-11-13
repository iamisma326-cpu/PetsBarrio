/**
 * Cargos de una consulta, sin base de datos.
 *
 * En la clínica el veterinario cobra mientras atiende: aplica una vacuna, pone
 * un suero, manda un hemograma. Si eso se anota en un papel y se teclea otra
 * vez en caja, se pierde tiempo y se pierden líneas —y una línea perdida es
 * dinero que no se cobra.
 *
 * Estas reglas viven aparte para poder probarlas con precios y cantidades
 * fijas: el total de una factura es justo donde no se admite "creo que sale".
 */

export type ChargeLine = {
  description: string;
  quantity: number;
  unitPriceCents: number;
  productId?: string | null;
  serviceId?: string | null;
};

/** Redondeo de un porcentaje sobre un monto en céntimos. */
export function applyDiscountPercent(subtotalCents: number, percent: number): number {
  if (percent <= 0) return 0;
  const clamped = Math.min(percent, 100);
  return Math.round((subtotalCents * clamped) / 100);
}

export function subtotalOf(lines: ChargeLine[]): number {
  return lines.reduce((total, line) => total + line.quantity * line.unitPriceCents, 0);
}

/**
 * Total a cobrar.
 *
 * El descuento se resta del subtotal y nunca lo deja por debajo de cero: un
 * comprobante con total negativo no es un descuento, es un error que la base
 * rechazaría y que el usuario leería como un fallo de la aplicación.
 */
export function totalOf(lines: ChargeLine[], discountCents = 0): number {
  return Math.max(0, subtotalOf(lines) - Math.max(0, discountCents));
}

/**
 * Clave de agrupación de un cargo.
 *
 * El producto manda sobre el texto: el mismo nombre puede ser dos cosas
 * distintas del inventario con precios distintos.
 */
export function chargeKey(line: {
  description: string;
  unitPriceCents: number;
  productId?: string | null;
  serviceId?: string | null;
}): string {
  if (line.productId) return `p:${line.productId}`;
  if (line.serviceId) return `s:${line.serviceId}`;
  return `d:${line.description.trim().toLowerCase()}|${line.unitPriceCents}`;
}

/**
 * Agrupa líneas repetidas.
 *
 * Si el veterinario agrega dos veces el mismo producto, se suma la cantidad en
 * una sola línea con su precio. Cobrar "Vacuna" dos veces en líneas separadas
 * confunde al tutor al leer la boleta.
 */
export function mergeLines(lines: ChargeLine[]): ChargeLine[] {
  const byKey = new Map<string, ChargeLine>();

  for (const line of lines) {
    const key = chargeKey(line);

    const existing = byKey.get(key);
    if (existing) {
      byKey.set(key, { ...existing, quantity: existing.quantity + line.quantity });
    } else {
      byKey.set(key, { ...line });
    }
  }

  return [...byKey.values()];
}

/** Etiqueta del importe para mostrar en pantalla y en el mensaje al tutor. */
export function formatSoles(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(cents);
  const soles = Math.floor(absolute / 100);
  const centimos = absolute % 100;
  return `${sign}S/ ${soles}.${String(centimos).padStart(2, "0")}`;
}

/**
 * Valida un cargo antes de guardarlo.
 *
 * Devuelve `null` si está bien, o el motivo por el que no se puede cargar.
 * Se hace aquí y no en la ruta porque el formulario muestra el mismo mensaje
 * sin esperar al servidor.
 */
export function validateCharge(line: {
  description: string;
  quantity: number;
  unitPriceCents: number;
}): string | null {
  if (!line.description.trim()) return "Describe qué se está cobrando.";
  if (!Number.isInteger(line.quantity) || line.quantity < 1) {
    return "La cantidad debe ser al menos 1.";
  }
  if (line.quantity > 999) return "La cantidad máxima es 999.";
  if (!Number.isInteger(line.unitPriceCents) || line.unitPriceCents < 0) {
    return "El precio no puede ser negativo.";
  }
  return null;
}
