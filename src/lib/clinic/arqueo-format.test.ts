import { describe, expect, it } from "vitest";

import {
  ARQUEO_TOLERANCE_CENTS,
  arqueoExpectedCents,
  arqueoState,
  groupExpenses,
  limaLongDate,
  limaShortDate,
  limaTime,
  summarizeMovements,
  type ArqueoMovement,
} from "./arqueo-format";

describe("arqueoExpectedCents", () => {
  it("suma el fondo y los cobros, resta los egresos", () => {
    expect(
      arqueoExpectedCents({
        openingCents: 5000,
        cashIncomeCents: 10000,
        cashExpenseCents: 3000,
      }),
    ).toBe(12000);
  });

  it("sin movimientos espera solo el fondo", () => {
    expect(
      arqueoExpectedCents({ openingCents: 5000, cashIncomeCents: 0, cashExpenseCents: 0 }),
    ).toBe(5000);
  });

  it("puede quedar negativo si se gastó más de lo que había", () => {
    // Es un problema real y debe verse, no ocultarse en cero.
    expect(
      arqueoExpectedCents({ openingCents: 1000, cashIncomeCents: 0, cashExpenseCents: 5000 }),
    ).toBe(-4000);
  });
});

describe("arqueoState", () => {
  it("cero es cuadrado", () => {
    expect(arqueoState(0)).toBe("cuadrado");
  });

  it("menos de un sol es redondeo", () => {
    expect(arqueoState(50)).toBe("redondeo");
    expect(arqueoState(-99)).toBe("redondeo");
  });

  it("justo en la tolerancia ya no es redondeo", () => {
    expect(arqueoState(ARQUEO_TOLERANCE_CENTS)).toBe("sobra");
    expect(arqueoState(-ARQUEO_TOLERANCE_CENTS)).toBe("falta");
  });

  it("positivo es sobra y negativo falta", () => {
    expect(arqueoState(500)).toBe("sobra");
    expect(arqueoState(-500)).toBe("falta");
  });

  it("sin cerrar cuando no se contó", () => {
    expect(arqueoState(null)).toBe("sin_cerrar");
  });
});

describe("summarizeMovements", () => {
  const movements: ArqueoMovement[] = [
    { kind: "cobro", time: "09:00", reference: "B001-1", description: "Consulta", amountCents: 8000, paymentMethod: "efectivo" },
    { kind: "cobro", time: "10:00", reference: "B001-2", description: "Vacuna", amountCents: 5000, paymentMethod: "tarjeta" },
    { kind: "cobro", time: "11:00", reference: "B001-3", description: "Baño", amountCents: 3000, paymentMethod: "yape" },
    { kind: "egreso", time: "12:00", reference: "Proveedor", description: "Compra de vacunas", amountCents: 2000, paymentMethod: "efectivo", fromDrawer: true },
    { kind: "egreso", time: "13:00", reference: "Insumo", description: "Gasas", amountCents: 1500, paymentMethod: "transferencia", fromDrawer: false },
  ];

  it("separa lo que toca el cajón", () => {
    const totals = summarizeMovements(movements);
    // Solo el cobro en efectivo entra al cajón, y solo el egreso en efectivo sale.
    expect(totals.cashIncomeCents).toBe(8000);
    expect(totals.cashExpenseCents).toBe(2000);
  });

  it("los egresos que no son efectivo no salen del cajón", () => {
    const totals = summarizeMovements(movements);
    expect(totals.otherExpenseCents).toBe(1500);
  });

  it("agrupa los cobros por método", () => {
    const totals = summarizeMovements(movements);
    expect(totals.byMethod).toEqual({ efectivo: 8000, tarjeta: 5000, yape: 3000 });
  });

  it("lista vacía devuelve todo en cero", () => {
    const totals = summarizeMovements([]);
    expect(totals.cashIncomeCents).toBe(0);
    expect(totals.byMethod).toEqual({});
  });
});

describe("groupExpenses", () => {
  it("agrupa por motivo y suma", () => {
    const groups = groupExpenses([
      { reason: "proveedor", amountCents: 2000, paymentMethod: "efectivo" },
      { reason: "proveedor", amountCents: 1000, paymentMethod: "efectivo" },
      { reason: "insumo", amountCents: 500, paymentMethod: "efectivo" },
    ]);

    expect(groups).toHaveLength(2);
    expect(groups[0]).toEqual({
      reason: "proveedor",
      label: expect.any(String),
      totalCents: 3000,
      count: 2,
    });
  });

  it("ordena de mayor a menor gasto", () => {
    const groups = groupExpenses([
      { reason: "insumo", amountCents: 500, paymentMethod: "efectivo" },
      { reason: "planilla", amountCents: 9000, paymentMethod: "efectivo" },
    ]);
    expect(groups[0]?.reason).toBe("planilla");
  });

  it("ignora los egresos anulados", () => {
    // Un egreso anulado no es un gasto y no debe aparecer en el papel.
    const groups = groupExpenses([
      { reason: "proveedor", amountCents: 2000, paymentMethod: "efectivo" },
      { reason: "proveedor", amountCents: 5000, paymentMethod: "efectivo", voidedAt: new Date() },
    ]);
    expect(groups[0]?.totalCents).toBe(2000);
    expect(groups[0]?.count).toBe(1);
  });
});

describe("fechas en hora de Lima", () => {
  it("la hora no se corre a UTC", () => {
    // 15:30 UTC son las 10:30 en Lima (UTC-5).
    expect(limaTime("2026-11-13T15:30:00Z")).toBe("10:30");
  });

  it("la medianoche UTC es el día anterior en Lima", () => {
    // Sin zona horaria, un cobro de las 20:00 del 12 parecería del 13.
    expect(limaShortDate("2026-11-13T02:00:00Z")).toBe("12/11/2026");
  });

  it("fecha larga en español", () => {
    expect(limaLongDate("2026-11-13T15:00:00Z")).toBe("13 de noviembre de 2026");
  });
});
