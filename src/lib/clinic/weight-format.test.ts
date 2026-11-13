import { describe, expect, it } from "vitest";

import { buildWeightSeries, shortDate, weightPlot, weightTrend } from "./weight-format";

describe("buildWeightSeries", () => {
  it("extrae los pesos y los ordena por fecha", () => {
    const series = buildWeightSeries([
      { createdAt: "2026-03-10T15:00:00Z", weightKg: "4.30", title: "Control" },
      { createdAt: "2026-01-05T10:00:00Z", weightKg: "4.00", title: "Primera" },
      { createdAt: "2026-02-01T10:00:00Z", weightKg: "4.10", title: "Seguimiento" },
    ]);

    expect(series.map((point) => point.weightKg)).toEqual([4, 4.1, 4.3]);
    expect(series[0]?.date).toBe("2026-01-05");
  });

  it("descarta atenciones sin peso", () => {
    // Un hueco o un cero rompería la línea y sugeriría una caída falsa.
    const series = buildWeightSeries([
      { createdAt: "2026-01-05", weightKg: null },
      { createdAt: "2026-02-05", weightKg: "5.00" },
    ]);
    expect(series).toHaveLength(1);
  });

  it("descarta pesos en cero o negativos", () => {
    const series = buildWeightSeries([
      { createdAt: "2026-01-05", weightKg: 0 },
      { createdAt: "2026-02-05", weightKg: "-2" },
      { createdAt: "2026-03-05", weightKg: "3.50" },
    ]);
    expect(series).toHaveLength(1);
  });

  it("acepta Date además de texto", () => {
    const series = buildWeightSeries([
      { createdAt: new Date("2026-04-01T12:00:00Z"), weightKg: 6 },
    ]);
    expect(series[0]?.date).toBe("2026-04-01");
  });

  it("usa el tipo de atención como etiqueta si no hay título", () => {
    const series = buildWeightSeries([
      { createdAt: "2026-01-05", weightKg: 4, entryType: "vacunacion" },
    ]);
    expect(series[0]?.label).toBe("vacunacion");
  });

  it("lista vacía devuelve lista vacía", () => {
    expect(buildWeightSeries([])).toEqual([]);
  });
});

describe("weightTrend", () => {
  it("detecta subida", () => {
    const trend = weightTrend([
      { date: "2026-01-01", weightKg: 4, label: "a" },
      { date: "2026-03-01", weightKg: 5, label: "b" },
    ]);
    expect(trend?.direction).toBe("subio");
    expect(trend?.deltaKg).toBe(1);
    expect(trend?.percent).toBe(25);
  });

  it("detecta bajada", () => {
    const trend = weightTrend([
      { date: "2026-01-01", weightKg: 5, label: "a" },
      { date: "2026-03-01", weightKg: 4, label: "b" },
    ]);
    expect(trend?.direction).toBe("bajo");
    expect(trend?.deltaKg).toBe(-1);
  });

  it("un cambio menor a 100 g es estable", () => {
    // Las básculas de clínica varían por pelo, collar o calibración.
    const trend = weightTrend([
      { date: "2026-01-01", weightKg: 4, label: "a" },
      { date: "2026-03-01", weightKg: 4.05, label: "b" },
    ]);
    expect(trend?.direction).toBe("estable");
  });

  it("con una sola medición no hay tendencia", () => {
    expect(weightTrend([{ date: "2026-01-01", weightKg: 4, label: "a" }])).toBeNull();
  });

  it("sin mediciones no hay tendencia", () => {
    expect(weightTrend([])).toBeNull();
  });
});

describe("weightPlot", () => {
  it("pone el peso más alto arriba", () => {
    const plot = weightPlot([
      { date: "2026-01-01", weightKg: 4, label: "a" },
      { date: "2026-02-01", weightKg: 6, label: "b" },
    ]);
    // top pequeño = arriba en la pantalla
    expect(plot[1]!.top).toBeLessThan(plot[0]!.top);
  });

  it("centra una serie de un solo valor", () => {
    const plot = weightPlot([{ date: "2026-01-01", weightKg: 4, label: "a" }]);
    expect(plot[0]?.top).toBe(50);
  });

  it("centra una serie plana", () => {
    const plot = weightPlot([
      { date: "2026-01-01", weightKg: 4, label: "a" },
      { date: "2026-02-01", weightKg: 4, label: "b" },
    ]);
    expect(plot.every((point) => point.top === 50)).toBe(true);
  });

  it("mantiene los puntos dentro del área visible", () => {
    const plot = weightPlot([
      { date: "2026-01-01", weightKg: 1, label: "a" },
      { date: "2026-02-01", weightKg: 30, label: "b" },
    ]);
    for (const point of plot) {
      expect(point.top).toBeGreaterThanOrEqual(0);
      expect(point.top).toBeLessThanOrEqual(100);
    }
  });
});

describe("shortDate", () => {
  it("formatea día y mes", () => {
    expect(shortDate("2026-03-15")).toBe("15 mar");
    expect(shortDate("2026-12-01")).toBe("1 dic");
  });
});
