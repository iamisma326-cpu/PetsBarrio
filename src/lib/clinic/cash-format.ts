/**
 * Utilidades puras de caja.
 *
 * Viven fuera de `cash.ts` para poder probarlas sin cargar la base de datos:
 * `cash.ts` importa `server-only` y el cliente de Neon, que no existen en
 * Vitest.
 */

export const PAYMENT_METHODS = ["efectivo", "tarjeta", "yape", "plin", "transferencia"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  yape: "Yape",
  plin: "Plin",
  transferencia: "Transferencia",
};

/**
 * Solo el efectivo entra al arqueo.
 *
 * La tarjeta y las billeteras no están en el cajón: si contaran, el arqueo
 * nunca cuadraría con el dinero que el cajero tiene en la mano.
 */
export function countsForCashDrawer(method: string | null): boolean {
  return method === "efectivo";
}

/** Formatea céntimos como soles peruanos. */
export function formatSoles(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}S/ ${(abs / 100).toFixed(2)}`;
}

// ---------------------------------------------------------------------------
// Egresos de caja
// ---------------------------------------------------------------------------

export const EXPENSE_REASONS = [
  "proveedor",
  "insumo",
  "servicio",
  "planilla",
  "deposito",
  "otro",
] as const;
export type ExpenseReason = (typeof EXPENSE_REASONS)[number];

export const EXPENSE_REASON_LABELS: Record<ExpenseReason, string> = {
  proveedor: "Pago a proveedor",
  insumo: "Compra de insumo",
  servicio: "Servicio (luz, agua, internet)",
  planilla: "Planilla y adelantos",
  deposito: "Depósito al banco",
  otro: "Otro",
};

/**
 * Un egreso en efectivo reduce el dinero que debería haber en el cajón.
 *
 * Si se pagó con tarjeta o transferencia, el dinero nunca estuvo en el
 * cajón: el egreso se registra para el reporte del día, pero no descuadra
 * el arqueo. Tratarlo igual haría que el cajero pareciera tener un faltante
 * que en realidad no existe.
 */
export function expenseAffectsDrawer(method: string): boolean {
  return method === "efectivo";
}

export type CashBreakdown = {
  openingCents: number;
  incomeCents: number;
  expenseCents: number;
  expectedCents: number;
};

/**
 * Lo que debería haber en el cajón al cerrar.
 *
 * fondo + cobros en efectivo − egresos en efectivo
 *
 * Sin restar los egresos, cualquier gasto legítimo aparece como faltante y
 * el arqueo se vuelve inútil.
 */
export function expectedDrawerCents(input: {
  openingCents: number;
  incomeCents: number;
  expenseCents: number;
}): number {
  return input.openingCents + input.incomeCents - input.expenseCents;
}

/**
 * Lectura de la diferencia de arqueo.
 *
 * Un descuadre de unos pocos céntimos casi siempre es redondeo al dar
 * vuelto, no un robo. Marcarlo igual que un faltante grande entrena a
 * ignorar la alerta.
 */
export function describeDifference(differenceCents: number): {
  label: string;
  tone: "ok" | "warn" | "danger";
} {
  if (differenceCents === 0) return { label: "Cuadra exacto", tone: "ok" };
  if (Math.abs(differenceCents) <= 100) return { label: "Diferencia por redondeo", tone: "warn" };
  return differenceCents > 0
    ? { label: "Sobra dinero en caja", tone: "warn" }
    : { label: "Falta dinero en caja", tone: "danger" };
}

/** Agrupa egresos por motivo, de mayor a menor, para el reporte. */
export function groupExpensesByReason(
  expenses: { reason: string; amountCents: number }[],
): { reason: string; label: string; totalCents: number; count: number }[] {
  const acc = new Map<string, { totalCents: number; count: number }>();

  for (const expense of expenses) {
    const current = acc.get(expense.reason) ?? { totalCents: 0, count: 0 };
    current.totalCents += expense.amountCents;
    current.count += 1;
    acc.set(expense.reason, current);
  }

  return [...acc.entries()]
    .map(([reason, value]) => ({
      reason,
      label: EXPENSE_REASON_LABELS[reason as ExpenseReason] ?? reason,
      ...value,
    }))
    .sort((a, b) => b.totalCents - a.totalCents);
}
