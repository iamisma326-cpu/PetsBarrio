/**
 * Cirugías: catálogos y reglas de estado, sin base de datos.
 *
 * Estas reglas se separan para poder probarlas. Una transición de estado mal
 * permitida deja una cirugía "completada" sin hora de fin o una cirugía
 * cancelada que sigue ocupando quirófano en la agenda.
 */

export const SURGERY_STATUS_VALUES = [
  "programada",
  "en_curso",
  "completada",
  "cancelada",
  "suspendida",
] as const;
export type SurgeryStatus = (typeof SURGERY_STATUS_VALUES)[number];

export const SURGERY_STATUS_LABEL: Record<SurgeryStatus, string> = {
  programada: "Programada",
  en_curso: "En curso",
  completada: "Completada",
  cancelada: "Cancelada",
  suspendida: "Suspendida",
};

export const ANESTHESIA_VALUES = [
  "general",
  "local",
  "sedacion",
  "epidural",
  "regional",
] as const;
export type AnesthesiaType = (typeof ANESTHESIA_VALUES)[number];

export const ANESTHESIA_LABEL: Record<AnesthesiaType, string> = {
  general: "General",
  local: "Local",
  sedacion: "Sedación",
  epidural: "Epidural",
  regional: "Regional",
};

/** Procedimientos que se repiten todas las semanas en una clínica pequeña. */
export const COMMON_PROCEDURES = [
  "Esterilización (hembra)",
  "Castración (macho)",
  "Limpieza dental",
  "Extracción dental",
  "Cesárea",
  "Piometra",
  "Extirpación de tumor cutáneo",
  "Sutura de herida",
  "Cistotomía",
  "Enterotomía",
  "Amputación de cola",
  "Corrección de hernia",
  "Ovariohisterectomía",
  "Biopsia",
] as const;

/**
 * Transiciones de estado permitidas.
 *
 * El ciclo real de un quirófano va en una dirección: se programa, se empieza,
 * se termina. Volver de "completada" a "programada" solo pasa cuando alguien
 * se equivocó de fila, y permitirlo esconde el error.
 *
 * "Suspendida" es distinta de "cancelada": la suspendida se va a hacer más
 * adelante (el paciente llegó con fiebre), la cancelada no.
 */
const TRANSITIONS: Record<SurgeryStatus, SurgeryStatus[]> = {
  programada: ["en_curso", "cancelada", "suspendida"],
  suspendida: ["programada", "cancelada"],
  en_curso: ["completada", "cancelada"],
  completada: [],
  cancelada: [],
};

export function canTransition(from: SurgeryStatus, to: SurgeryStatus): boolean {
  if (from === to) return false;
  return TRANSITIONS[from]?.includes(to) ?? false;
}

/** Estados en los que la cirugía todavía ocupa quirófano en la agenda. */
export const ESTADOS_ABIERTOS: SurgeryStatus[] = ["programada", "en_curso", "suspendida"];

export function esAbierta(status: SurgeryStatus): boolean {
  return ESTADOS_ABIERTOS.includes(status);
}

/**
 * Ayuno prequirúrgico sugerido en horas.
 *
 * La regla clásica eran 12 h, pero la evidencia actual en pequeños animales
 * prefiere ayunos más cortos: ayunos largos bajan la glucemia y retrasan la
 * recuperación. Se devuelve una sugerencia editable, nunca se aplica sola.
 */
export function ayunoSugeridoHoras(speciesCode: string | null): number {
  // Los gatos y perros de talla pequeña toleran peor el ayuno prolongado.
  if (speciesCode === "cat") return 6;
  return 8;
}

/**
 * Texto de preparación sugerido.
 *
 * Se genera para que el formulario no arranque vacío: la preparación es lo
 * que más se olvida de escribir y lo que más problemas causa el día de la
 * cirugía.
 */
export function preparacionSugerida(horasAyuno: number): string {
  return `Ayuno de ${horasAyuno} h. Agua libre hasta 2 h antes. Confirmar peso y ayuno al ingreso.`;
}

/** Minutos hasta la cirugía. Negativo significa que ya pasó la hora. */
export function minutosHasta(scheduledAt: string, ahora: string): number {
  const start = new Date(scheduledAt).getTime();
  const end = new Date(ahora).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.round((start - end) / 60_000);
}

/**
 * Si la cirugía está sin cerrar pasado su horario.
 *
 * Es la señal que importa en recepción: una cirugía de las 10:00 que a las
 * 13:00 sigue "programada" es que nadie registró el resultado.
 */
export function sinCerrar(status: SurgeryStatus, scheduledAt: string, ahora: string): boolean {
  if (!esAbierta(status)) return false;
  return minutosHasta(scheduledAt, ahora) < 0;
}
