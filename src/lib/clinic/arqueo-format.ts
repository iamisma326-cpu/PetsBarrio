/**
 * Cálculos del arqueo de caja.
 *
 * El arqueo es el documento que el cajero firma al cerrar el turno. Tiene que
 * cuadrar solo: si el papel y el sistema dicen cosas distintas, el papel es
 * el que se guarda en la carpeta.
 */

import type { ExpenseReason } from "./cash-format";
import { EXPENSE_REASON_LABELS, expenseAffectsDrawer } from "./cash-format";

export type ArqueoMovement = {
  kind: "cobro" | "egreso";
  /** Hora local de Lima, HH:mm. */
  time: string;
  /** Número de comprobante (cobros) o motivo (egresos). */
  reference: string;
  description: string;
  amountCents: number;
  /** efectivo, tarjeta, yape… */
  paymentMethod: string;
  /** Solo egresos: si salió del cajón. */
  fromDrawer?: boolean;
};

export type ArqueoSummary = {
  openingCents: number;
  cashIncomeCents: number;
  /** Egresos pagados en efectivo (los que sí salen del cajón). */
  cashExpenseCents: number;
  /** Egresos con tarjeta, yape, etc.: se registran pero no tocan el cajón. */
  otherExpenseCents: number;
  expectedCents: number;
  countedCents: number | null;
  differenceCents: number | null;
  /** Cobros que no son efectivo: informativos para el arqueo. */
  byMethod: Record<string, number>;
  cobroCount: number;
  egresoCount: number;
};

/**
 * Monto esperado en el cajón.
 *
 * Solo el efectivo entra y sale del cajón. Un cobro con tarjeta no pone
 * billetes y un gasto con transferencia no los saca; sumarlos haría que el
 * cajero cerrara con un faltante que nunca existió.
 */
export function arqueoExpectedCents(input: {
  openingCents: number;
  cashIncomeCents: number;
  cashExpenseCents: number;
}): number {
  return input.openingCents + input.cashIncomeCents - input.cashExpenseCents;
}

export type ArqueoState = "cuadrado" | "redondeo" | "sobra" | "falta" | "sin_cerrar";

/** Tolerancia de redondeo: menos de un sol no es un problema real. */
export const ARQUEO_TOLERANCE_CENTS = 100;

/**
 * Cómo quedó el arqueo.
 *
 * Un descuadre de menos de un sol es redondeo de vueltos, no un descuadre:
 * marcarlo en rojo haría que el cajero dejara de mirar el semáforo.
 */
export function arqueoState(differenceCents: number | null): ArqueoState {
  if (differenceCents === null) return "sin_cerrar";
  if (differenceCents === 0) return "cuadrado";
  if (Math.abs(differenceCents) < ARQUEO_TOLERANCE_CENTS) return "redondeo";
  return differenceCents > 0 ? "sobra" : "falta";
}

export const ARQUEO_STATE_LABELS: Record<ArqueoState, string> = {
  cuadrado: "Cuadrado",
  redondeo: "Diferencia por redondeo",
  sobra: "Sobra dinero",
  falta: "Falta dinero",
  sin_cerrar: "Turno abierto",
};

/** Hora local de Lima en formato HH:mm. */
export function limaTime(date: Date | string): string {
  const value = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(value.getTime())) return "";
  return new Intl.DateTimeFormat("es-PE", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "America/Lima",
  }).format(value);
}

/** Fecha local de Lima en formato "13 de noviembre de 2026". */
export function limaLongDate(date: Date | string): string {
  const value = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(value.getTime())) return "";
  return new Intl.DateTimeFormat("es-PE", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Lima",
  }).format(value);
}

/** Fecha corta numérica: 13/11/2026 */
export function limaShortDate(date: Date | string): string {
  const value = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(value.getTime())) return "";
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Lima",
  }).format(value);
}

/**
 * Agrupa los egresos por motivo para el resumen del papel.
 *
 * El arqueo no lista uno por uno cuando hay muchos: el dueño quiere ver
 * "S/ 340 en proveedores", no veinte líneas.
 */
export function groupExpenses(
  expenses: {
    reason: string;
    amountCents: number;
    paymentMethod: string;
    voidedAt?: unknown;
  }[],
): { reason: string; label: string; totalCents: number; count: number }[] {
  const map = new Map<string, { totalCents: number; count: number }>();

  for (const expense of expenses) {
    // Un egreso anulado no es un gasto: no debe aparecer en el papel.
    if (expense.voidedAt) continue;

    const entry = map.get(expense.reason) ?? { totalCents: 0, count: 0 };
    entry.totalCents += expense.amountCents;
    entry.count += 1;
    map.set(expense.reason, entry);
  }

  return [...map.entries()]
    .map(([reason, entry]) => ({
      reason,
      label: EXPENSE_REASON_LABELS[reason as ExpenseReason] ?? reason,
      ...entry,
    }))
    .sort((a, b) => b.totalCents - a.totalCents);
}

/** Totales de una lista de movimientos, separando lo que toca el cajón. */
export function summarizeMovements(movements: ArqueoMovement[]) {
  let cashIncomeCents = 0;
  let cashExpenseCents = 0;
  let otherExpenseCents = 0;
  const byMethod: Record<string, number> = {};

  for (const movement of movements) {
    if (movement.kind === "cobro") {
      byMethod[movement.paymentMethod] = (byMethod[movement.paymentMethod] ?? 0) + movement.amountCents;
      if (movement.paymentMethod === "efectivo") cashIncomeCents += movement.amountCents;
    } else if (movement.fromDrawer ?? expenseAffectsDrawer(movement.paymentMethod)) {
      cashExpenseCents += movement.amountCents;
    } else {
      otherExpenseCents += movement.amountCents;
    }
  }

  return { cashIncomeCents, cashExpenseCents, otherExpenseCents, byMethod };
}
