/**
 * Estado de un pedido de laboratorio, sin base de datos.
 *
 * El estado guardado en la tabla puede quedar desfasado: se marca "pendiente"
 * y las líneas se llenan después una por una. Aquí se deriva lo que el
 * veterinario necesita ver —¿ya está todo?, ¿queda algo por llegar?— a partir
 * de las líneas reales, no del campo.
 */

export const LAB_STATUS_VALUES = [
  "pendiente",
  "en_proceso",
  "listo",
  "entregado",
  "cancelado",
] as const;

export type LabStatus = (typeof LAB_STATUS_VALUES)[number];

export const LAB_STATUS_LABEL: Record<LabStatus, string> = {
  pendiente: "Pendiente",
  en_proceso: "En proceso",
  listo: "Listo",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

/** Exámenes que se piden juntos en la práctica veterinaria. */
export const COMMON_LAB_EXAMS = [
  "Hemograma completo",
  "Perfil bioquímico",
  "Perfil hepático",
  "Perfil renal",
  "Glucosa",
  "Creatinina",
  "Urea",
  "ALT",
  "Fosfatasa alcalina",
  "Electrolitos",
  "Urianálisis",
  "Coprológico",
  "Cultivo y antibiograma",
  "Citología",
  "Radiografía",
  "Ecografía",
  "Test rápido de parvovirus",
  "Test rápido de leucemia/VILEF",
] as const;

export type LabLineLike = {
  examName: string;
  resultText: string | null;
  attachmentId: string | null;
  resultedOn: string | null;
};

/** Una línea se considera con resultado si tiene texto, archivo o fecha. */
export function lineHasResult(line: LabLineLike): boolean {
  return Boolean(line.resultText?.trim() || line.attachmentId || line.resultedOn);
}

/**
 * Estado real del pedido.
 *
 * Un pedido cancelado o ya entregado no se recalcula: son decisiones que tomó
 * una persona y que las líneas no pueden contradecir.
 */
export function deriveLabStatus(order: { status: string }, lines: LabLineLike[]): LabStatus {
  if (order.status === "cancelado") return "cancelado";
  if (order.status === "entregado") return "entregado";

  if (lines.length === 0) return "pendiente";

  const withResult = lines.filter(lineHasResult).length;
  if (withResult === 0) {
    // Si el estado guardado ya decía "en_proceso", se respeta: significa que
    // alguien confirmó que la muestra salió, aunque no haya resultado todavía.
    return order.status === "en_proceso" ? "en_proceso" : "pendiente";
  }
  if (withResult === lines.length) return "listo";

  // Con algunos resultados y otros no, el pedido está a medias.
  return "en_proceso";
}

/** Cuántos exámenes faltan por llegar. */
export function pendingExamCount(lines: LabLineLike[]): number {
  return lines.filter((line) => !lineHasResult(line)).length;
}

/**
 * Días transcurridos desde el pedido.
 *
 * Sirve para avisar de un pedido que lleva demasiado tiempo sin resultado: un
 * hemograma pedido hace diez días y nunca reclamado es un paciente que quedó
 * sin diagnóstico.
 */
export function daysSince(requestedOn: string, today: string): number {
  const start = new Date(`${requestedOn}T00:00:00Z`).getTime();
  const end = new Date(`${today}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.max(0, Math.round((end - start) / 86_400_000));
}

/** Un pedido que lleva más de esta cantidad de días sin resultado se reclama. */
export const OVERDUE_DAYS = 5;

export function isOverdue(
  order: { status: string; requestedOn: string },
  lines: LabLineLike[],
  today: string,
): boolean {
  const status = deriveLabStatus(order, lines);
  if (status === "listo" || status === "entregado" || status === "cancelado") return false;
  return daysSince(order.requestedOn, today) >= OVERDUE_DAYS;
}
