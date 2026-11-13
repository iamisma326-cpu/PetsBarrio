/**
 * Utilidades puras de reportes.
 *
 * Separadas de la consulta a base para poder probarlas: los cálculos de
 * variación, margen y rango de fechas son donde de verdad se cometen errores
 * (división por cero, meses de distinta duración, zona horaria).
 */

/** Rango de fechas en formato YYYY-MM-DD, ambos inclusive. */
export type DateRange = { from: string; to: string };

/** Primer día del mes de una fecha YYYY-MM-DD. */
export function startOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** Último día del mes de una fecha YYYY-MM-DD. */
export function endOfMonth(date: string): string {
  const [year, month] = date.split("-").map(Number);
  if (!year || !month) return date;
  // Día 0 del mes siguiente es el último del mes actual.
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${date.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`;
}

/** Suma (o resta) días a una fecha YYYY-MM-DD. */
export function addDays(date: string, days: number): string {
  const base = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return date;
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

/** Suma meses a una fecha YYYY-MM-DD, ajustando al último día si hace falta. */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) return date;

  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();

  return `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, "0")}-${String(
    Math.min(day, lastDay),
  ).padStart(2, "0")}`;
}

/** Los 12 meses que terminan en el mes de `date`, del más viejo al más nuevo. */
export function lastTwelveMonths(date: string): { key: string; label: string }[] {
  const months: { key: string; label: string }[] = [];
  const start = startOfMonth(addMonths(date, -11));

  for (let index = 0; index < 12; index += 1) {
    const key = startOfMonth(addMonths(start, index));
    months.push({ key: key.slice(0, 7), label: monthLabel(key) });
  }

  return months;
}

const MONTH_NAMES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

/** 2026-03-01 → "mar" */
export function monthLabel(date: string): string {
  const month = Number(date.slice(5, 7));
  return MONTH_NAMES[month - 1] ?? "";
}

/** 2026-03-15 → "mar 2026" */
export function monthLabelLong(date: string): string {
  const year = date.slice(0, 4);
  return `${monthLabel(date)} ${year}`;
}

export type Variation = {
  /** Porcentaje de cambio, redondeado. Null si no hay base de comparación. */
  percent: number | null;
  /** "up" | "down" | "flat" */
  direction: "up" | "down" | "flat";
  label: string;
};

/**
 * Variación porcentual entre dos periodos.
 *
 * Cuando el periodo anterior fue cero no existe porcentaje: dividir por cero
 * daría infinito, y mostrarlo como "+∞%" o "+100%" sería inventar una cifra.
 * En ese caso se dice que no hay comparación posible.
 */
export function variation(current: number, previous: number): Variation {
  if (previous === 0) {
    if (current === 0) return { percent: 0, direction: "flat", label: "Sin movimientos" };
    return { percent: null, direction: "up", label: "Sin mes anterior para comparar" };
  }

  const percent = Math.round(((current - previous) / previous) * 100);

  if (percent === 0) return { percent: 0, direction: "flat", label: "Igual que el mes anterior" };

  const abs = Math.abs(percent);
  return {
    percent,
    direction: percent > 0 ? "up" : "down",
    label: percent > 0 ? `+${abs}% vs. mes anterior` : `−${abs}% vs. mes anterior`,
  };
}

/**
 * Margen sobre un producto o servicio.
 *
 * `null` cuando no hay ingresos: un margen sobre cero no es 0%, es
 * indefinido, y mostrarlo como 0% haría pensar que el producto no deja nada.
 */
export function marginPercent(revenueCents: number, costCents: number): number | null {
  if (revenueCents <= 0) return null;
  return Math.round(((revenueCents - costCents) / revenueCents) * 100);
}

/** Ganancia = ingresos − costo. */
export function profitCents(revenueCents: number, costCents: number): number {
  return revenueCents - costCents;
}

/**
 * Ticket promedio.
 *
 * Se calcula solo sobre comprobantes pagados: incluir los pendientes o los
 * anulados inflaría o desinflaría el promedio sin sentido.
 */
export function averageTicket(paidCents: number, invoiceCount: number): number {
  if (invoiceCount <= 0) return 0;
  return Math.round(paidCents / invoiceCount);
}

/** Porcentaje de asistencia a citas. */
export function attendanceRate(attended: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.round((attended / total) * 100);
}

/** Rango de un mes completo a partir de una fecha. */
export function monthRange(date: string): DateRange {
  return { from: startOfMonth(date), to: endOfMonth(date) };
}

/** Rango del mismo mes del año anterior. */
export function previousMonthRange(date: string): DateRange {
  return monthRange(addMonths(startOfMonth(date), -1));
}

/**
 * ¿El rango pedido es válido?
 *
 * Un `from` posterior a `to` devolvería cero resultados sin explicar por qué;
 * es mejor detectarlo y avisar.
 */
export function isValidRange(range: DateRange): boolean {
  const pattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!pattern.test(range.from) || !pattern.test(range.to)) return false;
  return range.from <= range.to;
}
