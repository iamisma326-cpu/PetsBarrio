import { describe, expect, it } from "vitest";

import {
  daysUntilExpiry,
  expiryStatus,
  formatStock,
  isValidMovementSign,
  stockLevel,
  stockLevelLabel,
} from "./inventory-format";

describe("stockLevel", () => {
  it("marca sin stock cuando no queda nada", () => {
    expect(stockLevel(0, 5)).toBe("sin_stock");
    expect(stockLevel(-2, 5)).toBe("sin_stock");
  });

  it("marca stock bajo hasta el mínimo, incluido el mínimo", () => {
    // Con 5 unidades y mínimo 5 ya hay que reponer: el próximo cobro lo deja en cero.
    expect(stockLevel(1, 5)).toBe("bajo");
    expect(stockLevel(5, 5)).toBe("bajo");
  });

  it("marca disponible por encima del mínimo", () => {
    expect(stockLevel(6, 5)).toBe("ok");
  });

  it("sin stock mínimo configurado, cualquier unidad está bien", () => {
    expect(stockLevel(1, 0)).toBe("ok");
  });

  it("da etiquetas entendibles", () => {
    expect(stockLevelLabel("sin_stock")).toBe("Sin stock");
    expect(stockLevelLabel("bajo")).toBe("Stock bajo");
    expect(stockLevelLabel("ok")).toBe("Disponible");
  });
});

describe("daysUntilExpiry", () => {
  const today = new Date(2026, 4, 20); // 20 de mayo de 2026

  it("cuenta los días que faltan", () => {
    expect(daysUntilExpiry("2026-05-30", today)).toBe(10);
  });

  it("devuelve negativo si ya venció", () => {
    expect(daysUntilExpiry("2026-05-10", today)).toBe(-10);
  });

  it("devuelve cero el mismo día", () => {
    expect(daysUntilExpiry("2026-05-20", today)).toBe(0);
  });

  it("devuelve null sin fecha o con fecha inválida", () => {
    expect(daysUntilExpiry(null, today)).toBeNull();
    expect(daysUntilExpiry("no-es-fecha", today)).toBeNull();
  });

  it("no se desfasa por la hora del día", () => {
    // Con horas distintas del mismo día el resultado debe ser el mismo.
    const night = new Date(2026, 4, 20, 23, 59);
    expect(daysUntilExpiry("2026-05-21", night)).toBe(1);
  });
});

describe("expiryStatus", () => {
  const today = new Date(2026, 4, 20);

  it("detecta vencido", () => {
    expect(expiryStatus("2026-05-19", today)).toBe("vencido");
  });

  it("avisa con 30 días o menos", () => {
    expect(expiryStatus("2026-05-20", today)).toBe("por_vencer");
    expect(expiryStatus("2026-06-19", today)).toBe("por_vencer");
  });

  it("no avisa si falta más de 30 días", () => {
    expect(expiryStatus("2026-06-20", today)).toBe("ok");
  });

  it("sin fecha no alerta", () => {
    expect(expiryStatus(null, today)).toBe("sin_fecha");
  });
});

describe("isValidMovementSign", () => {
  it("una compra suma", () => {
    expect(isValidMovementSign("compra", 10)).toBe(true);
    expect(isValidMovementSign("compra", -10)).toBe(false);
  });

  it("una venta resta", () => {
    expect(isValidMovementSign("venta", -3)).toBe(true);
    expect(isValidMovementSign("venta", 3)).toBe(false);
  });

  it("un vencimiento resta", () => {
    expect(isValidMovementSign("vencimiento", -5)).toBe(true);
    expect(isValidMovementSign("vencimiento", 5)).toBe(false);
  });

  it("un ajuste puede ir en cualquier dirección", () => {
    // Al contar el estante puede sobrar o faltar mercadería.
    expect(isValidMovementSign("ajuste", 4)).toBe(true);
    expect(isValidMovementSign("ajuste", -4)).toBe(true);
  });

  it("rechaza cantidad cero en cualquier motivo", () => {
    expect(isValidMovementSign("ajuste", 0)).toBe(false);
    expect(isValidMovementSign("compra", 0)).toBe(false);
  });
});

describe("formatStock", () => {
  it("concuerda singular y plural", () => {
    expect(formatStock(1, "dosis")).toBe("1 dosis");
    expect(formatStock(5, "dosis")).toBe("5 dosis");
    expect(formatStock(1, "unidad")).toBe("1 unidad");
    expect(formatStock(3, "unidad")).toBe("3 unidads");
  });
});
