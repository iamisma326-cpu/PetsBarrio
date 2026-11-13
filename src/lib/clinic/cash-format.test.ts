import { describe, expect, it } from "vitest";

import {
  describeDifference,
  expenseAffectsDrawer,
  expectedDrawerCents,
  EXPENSE_REASON_LABELS,
  groupExpensesByReason,
  formatSoles,
  countsForCashDrawer,
} from "./cash-format";

describe("expectedDrawerCents", () => {
  it("suma el fondo y los cobros cuando no hay egresos", () => {
    expect(expectedDrawerCents({ openingCents: 5000, incomeCents: 20000, expenseCents: 0 })).toBe(
      25000,
    );
  });

  it("resta los egresos del esperado", () => {
    // Es el punto central: sin restarlos, pagar al proveedor con el dinero
    // del cajón aparecería como faltante.
    expect(expectedDrawerCents({ openingCents: 5000, incomeCents: 20000, expenseCents: 12000 })).toBe(
      13000,
    );
  });

  it("puede quedar en negativo si se gastó más de lo que había", () => {
    expect(expectedDrawerCents({ openingCents: 0, incomeCents: 1000, expenseCents: 5000 })).toBe(
      -4000,
    );
  });

  it("con todo en cero, el cajón espera cero", () => {
    expect(expectedDrawerCents({ openingCents: 0, incomeCents: 0, expenseCents: 0 })).toBe(0);
  });
});

describe("expenseAffectsDrawer", () => {
  it("el efectivo sale del cajón", () => {
    expect(expenseAffectsDrawer("efectivo")).toBe(true);
  });

  it("la tarjeta no toca el cajón", () => {
    expect(expenseAffectsDrawer("tarjeta")).toBe(false);
  });

  it("las billeteras tampoco", () => {
    expect(expenseAffectsDrawer("yape")).toBe(false);
    expect(expenseAffectsDrawer("plin")).toBe(false);
    expect(expenseAffectsDrawer("transferencia")).toBe(false);
  });
});

describe("describeDifference", () => {
  it("cero es cuadrado exacto", () => {
    expect(describeDifference(0)).toEqual({ label: "Cuadra exacto", tone: "ok" });
  });

  it("un descuadre de céntimos es redondeo, no robo", () => {
    expect(describeDifference(-50).tone).toBe("warn");
    expect(describeDifference(100).tone).toBe("warn");
  });

  it("un faltante grande se marca como peligro", () => {
    expect(describeDifference(-5000)).toEqual({
      label: "Falta dinero en caja",
      tone: "danger",
    });
  });

  it("un sobrante grande se advierte", () => {
    expect(describeDifference(5000)).toEqual({
      label: "Sobra dinero en caja",
      tone: "warn",
    });
  });
});

describe("groupExpensesByReason", () => {
  it("agrupa por motivo y ordena de mayor a menor", () => {
    const grouped = groupExpensesByReason([
      { reason: "insumo", amountCents: 1000 },
      { reason: "proveedor", amountCents: 5000 },
      { reason: "insumo", amountCents: 2000 },
    ]);

    expect(grouped[0]).toEqual({
      reason: "proveedor",
      label: EXPENSE_REASON_LABELS.proveedor,
      totalCents: 5000,
      count: 1,
    });
    expect(grouped[1]).toEqual({
      reason: "insumo",
      label: EXPENSE_REASON_LABELS.insumo,
      totalCents: 3000,
      count: 2,
    });
  });

  it("sin egresos devuelve lista vacía", () => {
    expect(groupExpensesByReason([])).toEqual([]);
  });

  it("un motivo desconocido no revienta", () => {
    const [row] = groupExpensesByReason([{ reason: "inventado", amountCents: 100 }]);
    expect(row?.label).toBe("inventado");
  });
});

describe("formatSoles y countsForCashDrawer", () => {
  it("formatea soles y negativos", () => {
    expect(formatSoles(12345)).toBe("S/ 123.45");
    expect(formatSoles(-500)).toBe("-S/ 5.00");
  });

  it("solo el efectivo cuenta para el cajón", () => {
    expect(countsForCashDrawer("efectivo")).toBe(true);
    expect(countsForCashDrawer("tarjeta")).toBe(false);
    expect(countsForCashDrawer(null)).toBe(false);
  });
});
