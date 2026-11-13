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
