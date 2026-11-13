import { describe, expect, it } from "vitest";

import {
  addDays,
  addMonths,
  attendanceRate,
  averageTicket,
  endOfMonth,
  isValidRange,
  lastTwelveMonths,
  marginPercent,
  monthLabel,
  monthRange,
  previousMonthRange,
  profitCents,
  startOfMonth,
  variation,
} from "./report-format";

describe("startOfMonth y endOfMonth", () => {
  it("devuelve el primer y último día del mes", () => {
    expect(startOfMonth("2026-03-15")).toBe("2026-03-01");
    expect(endOfMonth("2026-03-15")).toBe("2026-03-31");
  });

  it("abril tiene 30 días", () => {
    expect(endOfMonth("2026-04-10")).toBe("2026-04-30");
  });

  it("febrero de año bisiesto tiene 29", () => {
    expect(endOfMonth("2024-02-10")).toBe("2024-02-29");
  });

  it("febrero de año normal tiene 28", () => {
    expect(endOfMonth("2026-02-10")).toBe("2026-02-28");
  });

  it("diciembre termina en 31", () => {
    expect(endOfMonth("2026-12-05")).toBe("2026-12-31");
  });
});

describe("addDays", () => {
  it("suma y resta días", () => {
    expect(addDays("2026-03-15", 5)).toBe("2026-03-20");
    expect(addDays("2026-03-15", -5)).toBe("2026-03-10");
  });

  it("cruza fin de mes", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
  });

  it("cruza fin de año", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("addMonths", () => {
  it("suma meses", () => {
    expect(addMonths("2026-01-15", 1)).toBe("2026-02-15");
  });

  it("31 de enero menos un mes cae en el último día de diciembre", () => {
    // Restar un mes a enero daría "2025-12-31"; sin ajustar el día se
    // obtendría una fecha inexistente como 2025-12-31 o un desborde a enero.
    expect(addMonths("2026-01-31", -1)).toBe("2025-12-31");
  });

  it("31 de marzo menos un mes cae en el 28 o 29 de febrero", () => {
    expect(addMonths("2026-03-31", -1)).toBe("2026-02-28");
    expect(addMonths("2024-03-31", -1)).toBe("2024-02-29");
  });

  it("cruza años", () => {
    expect(addMonths("2026-01-01", -1)).toBe("2025-12-01");
  });
});

describe("lastTwelveMonths", () => {
  it("devuelve 12 meses terminando en el mes dado", () => {
    const months = lastTwelveMonths("2026-06-15");
    expect(months).toHaveLength(12);
    expect(months[11]?.key).toBe("2026-06");
    expect(months[0]?.key).toBe("2025-07");
  });

  it("cada mes viene con su etiqueta corta", () => {
    const months = lastTwelveMonths("2026-06-15");
    expect(months[11]?.label).toBe("jun");
  });
});

describe("monthLabel", () => {
  it("traduce el número de mes", () => {
    expect(monthLabel("2026-01-01")).toBe("ene");
    expect(monthLabel("2026-12-01")).toBe("dic");
  });
});

describe("variation", () => {
  it("calcula el aumento", () => {
    const result = variation(1500, 1000);
    expect(result.percent).toBe(50);
    expect(result.direction).toBe("up");
    expect(result.label).toBe("+50% vs. mes anterior");
  });

  it("calcula la caída", () => {
    const result = variation(500, 1000);
    expect(result.percent).toBe(-50);
    expect(result.direction).toBe("down");
    expect(result.label).toBe("−50% vs. mes anterior");
  });

  it("sin cambios", () => {
    expect(variation(1000, 1000).direction).toBe("flat");
  });

  it("no inventa porcentaje cuando antes era cero", () => {
    // Dividir por cero daría infinito. Mostrar "+100%" sería inventar.
    const result = variation(5000, 0);
    expect(result.percent).toBeNull();
    expect(result.label).toBe("Sin mes anterior para comparar");
  });

  it("sin movimientos en ninguno de los dos", () => {
    expect(variation(0, 0).label).toBe("Sin movimientos");
  });
});

describe("marginPercent", () => {
  it("calcula el margen", () => {
    expect(marginPercent(10000, 6000)).toBe(40);
  });

  it("sin ingresos el margen es indefinido, no cero", () => {
    // Mostrar 0% haría pensar que el producto no deja nada, cuando en
    // realidad no se vendió.
    expect(marginPercent(0, 1000)).toBeNull();
  });

  it("puede ser negativo si se vende bajo costo", () => {
    expect(marginPercent(1000, 1500)).toBe(-50);
  });
});

describe("profitCents", () => {
  it("resta el costo", () => {
    expect(profitCents(10000, 6000)).toBe(4000);
    expect(profitCents(1000, 1500)).toBe(-500);
  });
});

describe("averageTicket", () => {
  it("divide entre el número de comprobantes", () => {
    expect(averageTicket(30000, 3)).toBe(10000);
  });

  it("sin comprobantes es cero, no infinito", () => {
    expect(averageTicket(0, 0)).toBe(0);
  });

  it("redondea céntimos", () => {
    expect(averageTicket(10000, 3)).toBe(3333);
  });
});

describe("attendanceRate", () => {
  it("calcula el porcentaje de asistencia", () => {
    expect(attendanceRate(8, 10)).toBe(80);
  });

  it("sin citas no hay tasa", () => {
    expect(attendanceRate(0, 0)).toBeNull();
  });
});

describe("monthRange y previousMonthRange", () => {
  it("devuelve el mes completo", () => {
    expect(monthRange("2026-03-15")).toEqual({ from: "2026-03-01", to: "2026-03-31" });
  });

  it("el mes anterior es correcto", () => {
    expect(previousMonthRange("2026-03-15")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });

  it("enero mira a diciembre del año anterior", () => {
    expect(previousMonthRange("2026-01-15")).toEqual({ from: "2025-12-01", to: "2025-12-31" });
  });
});

describe("isValidRange", () => {
  it("acepta un rango coherente", () => {
    expect(isValidRange({ from: "2026-03-01", to: "2026-03-31" })).toBe(true);
  });

  it("acepta el mismo día", () => {
    expect(isValidRange({ from: "2026-03-01", to: "2026-03-01" })).toBe(true);
  });

  it("rechaza un rango invertido", () => {
    // Sin esto la consulta devolvería cero resultados sin explicar por qué.
    expect(isValidRange({ from: "2026-03-31", to: "2026-03-01" })).toBe(false);
  });

  it("rechaza formatos inválidos", () => {
    expect(isValidRange({ from: "2026-3-1", to: "2026-03-31" })).toBe(false);
    expect(isValidRange({ from: "ayer", to: "hoy" })).toBe(false);
  });
});
