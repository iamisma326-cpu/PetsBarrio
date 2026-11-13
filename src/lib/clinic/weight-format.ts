/**
 * Serie de peso de un paciente.
 *
 * El peso es el dato clínico más útil en el tiempo: una caída sostenida en un
 * gato mayor pesa más que cualquier otro signo. Por eso se dibuja como
 * evolución y no como un número suelto en cada atención.
 */

export type WeightPoint = {
  /** Fecha YYYY-MM-DD de la atención. */
  date: string;
  weightKg: number;
  /** Texto que identifica la atención en el tooltip. */
  label: string;
};

type EntryLike = {
  createdAt: string | Date;
  weightKg: string | number | null;
  title?: string;
  entryType?: string;
};

/**
 * Extrae la serie de peso, ordenada de la más vieja a la más reciente.
 *
 * Las atenciones sin peso se descartan: un cero o un hueco rompería la línea
 * y sugeriría una caída que no ocurrió.
 */
export function buildWeightSeries(entries: EntryLike[]): WeightPoint[] {
  const points: WeightPoint[] = [];

  for (const entry of entries) {
    if (entry.weightKg === null || entry.weightKg === undefined) continue;

    const weight = Number(entry.weightKg);
    if (!Number.isFinite(weight) || weight <= 0) continue;

    const raw = entry.createdAt;
    const date =
      typeof raw === "string"
        ? raw.slice(0, 10)
        : raw.toISOString().slice(0, 10);

    points.push({
      date,
      weightKg: Math.round(weight * 100) / 100,
      label: entry.title?.trim() || entry.entryType || "Atención",
    });
  }

  return points.sort((a, b) => a.date.localeCompare(b.date));
}

export type WeightTrend = {
  /** Diferencia en kg entre la primera y la última medición. */
  deltaKg: number;
  /** "subio" | "bajo" | "estable" */
  direction: "subio" | "bajo" | "estable";
  /** Variación porcentual respecto a la primera medición. */
  percent: number | null;
  firstKg: number;
  lastKg: number;
};

/**
 * Calcula la tendencia.
 *
 * Un cambio menor a 100 g se considera estable: los pesos en básculas de
 * clínica varían por pelo, collar o calibración, y marcarlo como pérdida
 * alarmaría al tutor sin motivo.
 */
export function weightTrend(points: WeightPoint[]): WeightTrend | null {
  if (points.length < 2) return null;

  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return null;

  const deltaKg = Math.round((last.weightKg - first.weightKg) * 100) / 100;
  const direction = Math.abs(deltaKg) < 0.1 ? "estable" : deltaKg > 0 ? "subio" : "bajo";
  const percent =
    first.weightKg > 0 ? Math.round((deltaKg / first.weightKg) * 100) : null;

  return { deltaKg, direction, percent, firstKg: first.weightKg, lastKg: last.weightKg };
}

/**
 * Posición vertical de cada punto dentro del gráfico, en porcentaje.
 *
 * Se toma el mínimo y el máximo de la serie con un margen del 10% para que el
 * punto más alto no toque el borde. Una serie con un solo valor se centra.
 */
export function weightPlot(points: WeightPoint[]): { top: number; weightKg: number; point: WeightPoint }[] {
  if (points.length === 0) return [];

  const values = points.map((point) => point.weightKg);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;

  return points.map((point) => {
    if (span === 0) return { top: 50, weightKg: point.weightKg, point };
    // Invertido: el peso alto va arriba (top pequeño).
    const ratio = (point.weightKg - min) / span;
    return { top: 90 - ratio * 80, weightKg: point.weightKg, point };
  });
}

/** Formato corto de fecha: 2026-03-15 → "15 mar" */
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function shortDate(date: string): string {
  const day = Number(date.slice(8, 10));
  const month = Number(date.slice(5, 7));
  if (!day || !month) return date;
  return `${day} ${MONTHS[month - 1] ?? ""}`;
}
