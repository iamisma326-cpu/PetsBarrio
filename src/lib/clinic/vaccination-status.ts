/**
 * Reglas de vacunación, sin base de datos.
 *
 * Viven aparte de `vaccinations.ts` (que es `server-only`) para que la
 * pantalla y las pruebas puedan usarlas sin arrastrar la conexión. El
 * semáforo de refuerzos es justo el tipo de regla que conviene probar con
 * una fecha fija.
 */

export type ClinicVaccinationStatus = "vencida" | "por_vencer" | "al_dia" | "sin_refuerzo";

/** Días de anticipación con los que se avisa al tutor. */
export const DUE_SOON_DAYS = 30;

/**
 * Estado de una vacuna según su fecha de refuerzo.
 *
 * "Por vencer" son 30 días: es la ventana en la que todavía se puede avisar
 * al tutor sin que suene a reclamo tardío.
 */
export function vaccinationStatus(
  nextDueOn: string | null,
  now: Date = new Date(),
): ClinicVaccinationStatus {
  if (!nextDueOn) return "sin_refuerzo";

  const today = now.toISOString().slice(0, 10);
  if (nextDueOn < today) return "vencida";

  const soon = new Date(now.getTime() + DUE_SOON_DAYS * 86_400_000).toISOString().slice(0, 10);
  return nextDueOn <= soon ? "por_vencer" : "al_dia";
}

/** Etiqueta y color del semáforo, para la tabla de la pantalla. */
export const STATUS_LABEL: Record<ClinicVaccinationStatus, string> = {
  vencida: "Vencida",
  por_vencer: "Por vencer",
  al_dia: "Al día",
  sin_refuerzo: "Sin refuerzo",
};
