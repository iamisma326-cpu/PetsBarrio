/**
 * Planes preventivos: antipulgas y desparasitación, sin base de datos.
 *
 * No son solo un registro clínico: son una venta recurrente. Cada aplicación
 * tiene un producto, una cadencia y una próxima fecha, y de esa próxima fecha
 * sale el aviso al tutor. Si el cálculo de la cadencia se equivoca, el aviso
 * llega tarde y el tutor se va a otra clínica.
 */

export const PREVENTIVE_KIND_VALUES = ["antipulgas", "desparasitacion"] as const;
export type PreventiveKind = (typeof PREVENTIVE_KIND_VALUES)[number];

export const PREVENTIVE_KIND_LABEL: Record<PreventiveKind, string> = {
  antipulgas: "Antipulgas",
  desparasitacion: "Desparasitación",
};

export const APPETITE_VALUES = ["ausente", "disminuido", "normal", "aumentado"] as const;
export type Appetite = (typeof APPETITE_VALUES)[number];

export const APPETITE_LABEL: Record<Appetite, string> = {
  ausente: "Ausente",
  disminuido: "Disminuido",
  normal: "Normal",
  aumentado: "Aumentado",
};

/**
 * Cadencias habituales, en días.
 *
 * Los antipulgas de pipeta duran un mes; los collares y las pastillas de
 * liberación prolongada, tres. La desparasitación interna se repite cada tres
 * o seis meses en adultos. Son valores de partida editables, no dogma.
 */
export const FRECUENCIAS_SUGERIDAS: Record<PreventiveKind, number[]> = {
  antipulgas: [30, 90, 180],
  desparasitacion: [30, 90, 180, 365],
};

export const FRECUENCIA_LABEL: Record<number, string> = {
  30: "Cada 30 días",
  90: "Cada 3 meses",
  180: "Cada 6 meses",
  365: "Cada año",
};

export function etiquetaFrecuencia(dias: number | null): string {
  if (dias === null) return "Sin plan";
  return FRECUENCIA_LABEL[dias] ?? `Cada ${dias} días`;
}

/**
 * Siguiente fecha de aplicación.
 *
 * Se calcula sumando días, no meses: "cada 3 meses" aplicado el 31 de enero
 * caería el 31 de abril, que no existe. Sumar 90 días siempre da una fecha
 * real, y clínicamente es lo mismo.
 */
export function proximaAplicacion(appliedAt: string, frequencyDays: number | null): string | null {
  if (frequencyDays === null || frequencyDays <= 0) return null;
  const date = new Date(appliedAt);
  if (Number.isNaN(date.getTime())) return null;
  const next = new Date(date.getTime() + frequencyDays * 86_400_000);
  return next.toISOString();
}

/** Días que faltan para la próxima aplicación. Negativo = ya pasó. */
export function diasHasta(nextDueAt: string | null, ahora: string): number | null {
  if (!nextDueAt) return null;
  const due = new Date(nextDueAt).getTime();
  const now = new Date(ahora).getTime();
  if (Number.isNaN(due) || Number.isNaN(now)) return null;
  return Math.floor((due - now) / 86_400_000);
}

/**
 * Si toca avisar al tutor.
 *
 * Se avisa con una semana de margen: llegar el mismo día de la dosis no le da
 * tiempo a comprar el producto, y avisar con un mes de antelación se lee como
 * publicidad y se ignora.
 */
export const DIAS_DE_AVISO = 7;

export function tocaAvisar(nextDueAt: string | null, ahora: string): boolean {
  const dias = diasHasta(nextDueAt, ahora);
  if (dias === null) return false;
  return dias <= DIAS_DE_AVISO;
}

/** Ya venció: el tutor lo dejó pasar. */
export function estaVencido(nextDueAt: string | null, ahora: string): boolean {
  const dias = diasHasta(nextDueAt, ahora);
  if (dias === null) return false;
  return dias < 0;
}

/**
 * Estado de un plan para mostrar en una lista.
 *
 * Se devuelve un estado cerrado en vez de tres booleanos sueltos para que la
 * interfaz no tenga que reconstruir la lógica y equivocarse.
 */
export type EstadoPlan = "sin_plan" | "al_dia" | "por_vencer" | "vencido";

export const ESTADO_PLAN_LABEL: Record<EstadoPlan, string> = {
  sin_plan: "Sin plan",
  al_dia: "Al día",
  por_vencer: "Por vencer",
  vencido: "Vencido",
};

export function estadoPlan(nextDueAt: string | null, ahora: string): EstadoPlan {
  if (!nextDueAt) return "sin_plan";
  if (estaVencido(nextDueAt, ahora)) return "vencido";
  if (tocaAvisar(nextDueAt, ahora)) return "por_vencer";
  return "al_dia";
}

/**
 * La aplicación vigente de cada tipo para una mascota.
 *
 * Se toma la más reciente de cada tipo: si mañana se le pone otra pipeta, la
 * anterior ya no importa y el aviso tiene que salir de la nueva.
 */
export type AplicacionResumen = {
  id: string;
  kind: string;
  appliedAt: string;
  nextDueAt: string | null;
  productName: string;
};

export function ultimaPorTipo<T extends { kind: string; appliedAt: string; nextDueAt: string | null }>(
  aplicaciones: T[],
): Record<string, T | undefined> {
  const resultado: Record<string, T | undefined> = {};
  for (const item of aplicaciones) {
    const actual = resultado[item.kind];
    if (!actual) {
      resultado[item.kind] = item;
      continue;
    }
    // Si una no tiene próxima fecha y la otra sí, gana la que sí la tiene:
    // es la que define cuándo toca volver.
    if (!item.nextDueAt && actual.nextDueAt) continue;
    if (item.nextDueAt && !actual.nextDueAt) {
      resultado[item.kind] = item;
      continue;
    }
    if (new Date(item.appliedAt).getTime() > new Date(actual.appliedAt).getTime()) {
      resultado[item.kind] = item;
    }
  }
  return resultado;
}

/**
 * Texto de aviso para el tutor.
 *
 * No se manda el nombre del producto si el tutor no lo eligió: se le dice
 * cuándo toca y que coordine. Copiar la marca en el mensaje convierte el
 * aviso en una venta y el tutor deja de responder.
 */
export function buildPreventiveMessage(input: {
  petName: string;
  kind: PreventiveKind;
  nextDueAt: string | null;
  clinicName: string;
}): string {
  const tipo = PREVENTIVE_KIND_LABEL[input.kind].toLowerCase();
  if (!input.nextDueAt) {
    return `Hola, le escribimos de ${input.clinicName} por ${input.petName}. Le toca su ${tipo}. Coordinemos el día.`;
  }
  const fecha = new Date(input.nextDueAt);
  const texto = Number.isNaN(fecha.getTime())
    ? "en los próximos días"
    : fecha.toLocaleDateString("es-PE", { day: "2-digit", month: "long" });
  return `Hola, le escribimos de ${input.clinicName} por ${input.petName}. Le toca su ${tipo} el ${texto}. ¿Coordinamos una cita?`;
}
