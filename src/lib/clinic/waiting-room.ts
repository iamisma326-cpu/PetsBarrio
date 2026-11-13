/**
 * Sala de espera: quién está sentado, quién espera hace más rato y quién
 * llegó tarde.
 *
 * La lógica vive aquí, sin base ni React, porque el orden de la cola es
 * justo lo que no se puede verificar a ojo: el tutor que lleva 40 minutos
 * esperando tiene que salir antes que el que llegó hace 2, aunque su cita
 * fuera más tarde.
 */

export type WaitingStatus = "esperando" | "en_consulta" | "atendido" | "no_vino" | "por_llegar";

export type WaitingAppointment = {
  id: string;
  scheduledFor: string;
  durationMinutes: number;
  status: string;
  checkedInAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
};

export type WaitingRow = {
  id: string;
  state: WaitingStatus;
  /** Minutos desde que llegó. `null` si todavía no llegó. */
  waitingMinutes: number | null;
  /** Minutos de retraso respecto de la hora agendada. Negativo = aún falta. */
  lateMinutes: number;
  /** Aviso para la recepción: llegó tarde o espera demasiado. */
  alert: "tarde" | "espera_larga" | null;
};

/** A partir de estos minutos, la espera deja de ser normal. */
export const LONG_WAIT_MINUTES = 30;
/** A partir de estos minutos de retraso se avisa al veterinario. */
export const LATE_MINUTES = 15;

function minutesBetween(fromIso: string, to: Date): number {
  return Math.round((to.getTime() - new Date(fromIso).getTime()) / 60_000);
}

/**
 * Estado de cada cita del día.
 *
 * Se prefiere `checkedInAt`/`startedAt` sobre `status` cuando existen: una
 * cita puede seguir marcada como "confirmed" mientras el paciente ya está
 * adentro del consultorio, y la sala debe mostrar la realidad.
 */
export function buildWaitingRoom(
  appointments: WaitingAppointment[],
  now: Date = new Date(),
): WaitingRow[] {
  return appointments
    .map((appointment): WaitingRow => {
      const lateMinutes = minutesBetween(appointment.scheduledFor, now);

      let state: WaitingStatus;
      if (appointment.completedAt) state = "atendido";
      else if (appointment.status === "cancelled") state = "atendido";
      else if (appointment.status === "no_show") state = "no_vino";
      else if (appointment.startedAt) state = "en_consulta";
      else if (appointment.checkedInAt) state = "esperando";
      else state = "por_llegar";

      const waitingMinutes = appointment.checkedInAt
        ? minutesBetween(appointment.checkedInAt, now)
        : null;

      // El aviso se calcula solo para quien está en la sala: marcar como
      // "tarde" a alguien que ya fue atendido no le sirve a nadie.
      let alert: WaitingRow["alert"] = null;
      if (state === "esperando") {
        if (waitingMinutes !== null && waitingMinutes >= LONG_WAIT_MINUTES) alert = "espera_larga";
        else if (lateMinutes >= LATE_MINUTES) alert = "tarde";
      } else if (state === "por_llegar" && lateMinutes >= LATE_MINUTES) {
        alert = "tarde";
      }

      return { id: appointment.id, state, waitingMinutes, lateMinutes, alert };
    })
    .sort((a, b) => {
      // Primero los que están en la sala, del que más espera al que menos.
      const rank = (state: WaitingStatus) =>
        state === "en_consulta" ? 0 : state === "esperando" ? 1 : state === "por_llegar" ? 2 : 3;

      if (rank(a.state) !== rank(b.state)) return rank(a.state) - rank(b.state);

      if (a.state === "esperando" && b.state === "esperando") {
        return (b.waitingMinutes ?? 0) - (a.waitingMinutes ?? 0);
      }

      // En el resto, el que tenía la cita más temprana va primero.
      return a.lateMinutes === b.lateMinutes ? 0 : b.lateMinutes > a.lateMinutes ? 1 : -1;
    });
}

/** Cuántos pacientes están sentados ahora mismo. */
export function countWaiting(rows: WaitingRow[]): number {
  return rows.filter((row) => row.state === "esperando").length;
}

/** Texto humano de la espera, para la tabla. */
export function describeWait(waitingMinutes: number | null): string {
  if (waitingMinutes === null) return "—";
  if (waitingMinutes < 1) return "recién llegó";
  if (waitingMinutes < 60) return `${waitingMinutes} min`;

  const hours = Math.floor(waitingMinutes / 60);
  const minutes = waitingMinutes % 60;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}
