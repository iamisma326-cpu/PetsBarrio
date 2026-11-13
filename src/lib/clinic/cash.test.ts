import { describe, expect, it } from "vitest";

import { countsForCashDrawer, formatSoles, PAYMENT_METHODS } from "./cash-format";

describe("formatSoles", () => {
  it("formatea céntimos como soles", () => {
    expect(formatSoles(5000)).toBe("S/ 50.00");
    expect(formatSoles(12550)).toBe("S/ 125.50");
    expect(formatSoles(0)).toBe("S/ 0.00");
  });

  it("muestra las diferencias negativas (faltante de caja)", () => {
    expect(formatSoles(-200)).toBe("-S/ 2.00");
  });
});

describe("countsForCashDrawer", () => {
  it("solo el efectivo entra al arqueo", () => {
    // Si la tarjeta contara como cajón, el arqueo nunca cuadraría.
    expect(countsForCashDrawer("efectivo")).toBe(true);
    expect(countsForCashDrawer("tarjeta")).toBe(false);
    expect(countsForCashDrawer("yape")).toBe(false);
    expect(countsForCashDrawer("plin")).toBe(false);
    expect(countsForCashDrawer("transferencia")).toBe(false);
    expect(countsForCashDrawer(null)).toBe(false);
  });
});

describe("PAYMENT_METHODS", () => {
  it("cubre los métodos de pago peruanos", () => {
    expect(PAYMENT_METHODS).toContain("efectivo");
    expect(PAYMENT_METHODS).toContain("yape");
    expect(PAYMENT_METHODS).toContain("plin");
  });
});
