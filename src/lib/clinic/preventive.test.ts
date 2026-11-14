import { describe, expect, it } from "vitest";

import {
  DIAS_DE_AVISO,
  buildPreventiveMessage,
  diasHasta,
  estaVencido,
  estadoPlan,
  etiquetaFrecuencia,
  proximaAplicacion,
  tocaAvisar,
  ultimaPorTipo,
} from "./preventive";

const HOY = "2026-03-10T12:00:00.000Z";

describe("proximaAplicacion", () => {
  it("suma los días de la cadencia", () => {
    expect(proximaAplicacion("2026-03-10T12:00:00.000Z", 30)).toBe("2026-04-09T12:00:00.000Z");
  });

  it("devuelve null sin plan", () => {
    expect(proximaAplicacion(HOY, null)).toBeNull();
  });

  it("devuelve null con cadencia inválida en vez de una fecha absurda", () => {
    expect(proximaAplicacion(HOY, 0)).toBeNull();
    expect(proximaAplicacion(HOY, -30)).toBeNull();
  });

  it("suma días y no meses, para que el 31 de enero no caiga en un día inexistente", () => {
    // Sumar 3 meses al 31-01 daría el 31 de abril; +90 días da una fecha real.
    const next = proximaAplicacion("2026-01-31T12:00:00.000Z", 90);
    expect(next).not.toBeNull();
    expect(new Date(next as string).getMonth()).toBe(4);
  });

  it("ignora una fecha de aplicación inválida", () => {
    expect(proximaAplicacion("no-es-fecha", 30)).toBeNull();
  });
});

describe("diasHasta", () => {
  it("cuenta días hacia adelante", () => {
    expect(diasHasta("2026-03-20T12:00:00.000Z", HOY)).toBe(10);
  });

  it("da negativo cuando ya pasó", () => {
    expect(diasHasta("2026-03-01T12:00:00.000Z", HOY)).toBe(-9);
  });

  it("devuelve null sin fecha o con fecha inválida", () => {
    expect(diasHasta(null, HOY)).toBeNull();
    expect(diasHasta("xxx", HOY)).toBeNull();
  });
});

describe("tocaAvisar", () => {
  it("avisa dentro del margen", () => {
    expect(tocaAvisar("2026-03-15T12:00:00.000Z", HOY)).toBe(true);
  });

  it("no avisa con mucha antelación, para que el mensaje no se lea como publicidad", () => {
    expect(tocaAvisar("2026-05-10T12:00:00.000Z", HOY)).toBe(false);
  });

  it("avisa cuando ya venció", () => {
    expect(tocaAvisar("2026-02-01T12:00:00.000Z", HOY)).toBe(true);
  });

  it("el margen es de una semana", () => {
    expect(DIAS_DE_AVISO).toBe(7);
  });

  it("no avisa sin plan", () => {
    expect(tocaAvisar(null, HOY)).toBe(false);
  });
});

describe("estaVencido", () => {
  it("vence pasado el día", () => {
    expect(estaVencido("2026-03-01T12:00:00.000Z", HOY)).toBe(true);
  });

  it("no vence el mismo día: todavía se puede aplicar", () => {
    expect(estaVencido(HOY, HOY)).toBe(false);
  });
});

describe("estadoPlan", () => {
  it("distingue los cuatro estados", () => {
    expect(estadoPlan(null, HOY)).toBe("sin_plan");
    expect(estadoPlan("2026-06-01T12:00:00.000Z", HOY)).toBe("al_dia");
    expect(estadoPlan("2026-03-14T12:00:00.000Z", HOY)).toBe("por_vencer");
    expect(estadoPlan("2026-01-01T12:00:00.000Z", HOY)).toBe("vencido");
  });
});

describe("ultimaPorTipo", () => {
  it("toma la aplicación más reciente de cada tipo", () => {
    const res = ultimaPorTipo([
      { kind: "antipulgas", appliedAt: "2026-01-01T00:00:00.000Z", nextDueAt: "2026-02-01T00:00:00.000Z" },
      { kind: "antipulgas", appliedAt: "2026-02-01T00:00:00.000Z", nextDueAt: "2026-03-01T00:00:00.000Z" },
      { kind: "desparasitacion", appliedAt: "2026-01-15T00:00:00.000Z", nextDueAt: null },
    ]);
    expect(res.antipulgas?.nextDueAt).toBe("2026-03-01T00:00:00.000Z");
    expect(res.desparasitacion?.appliedAt).toBe("2026-01-15T00:00:00.000Z");
  });

  it("prefiere la que tiene próxima fecha sobre una más nueva sin fecha", () => {
    // Una aplicación nueva sin plan no cancela el plan anterior: si no, el
    // aviso desaparecería justo cuando más falta hace.
    const res = ultimaPorTipo([
      { kind: "antipulgas", appliedAt: "2026-02-01T00:00:00.000Z", nextDueAt: "2026-03-03T00:00:00.000Z" },
      { kind: "antipulgas", appliedAt: "2026-03-01T00:00:00.000Z", nextDueAt: null },
    ]);
    expect(res.antipulgas?.nextDueAt).toBe("2026-03-03T00:00:00.000Z");
  });

  it("devuelve vacío sin aplicaciones", () => {
    expect(ultimaPorTipo([])).toEqual({});
  });
});

describe("etiquetaFrecuencia", () => {
  it("traduce las cadencias conocidas", () => {
    expect(etiquetaFrecuencia(30)).toBe("Cada 30 días");
    expect(etiquetaFrecuencia(365)).toBe("Cada año");
  });

  it("describe una cadencia fuera de catálogo", () => {
    expect(etiquetaFrecuencia(45)).toBe("Cada 45 días");
    expect(etiquetaFrecuencia(null)).toBe("Sin plan");
  });
});

describe("buildPreventiveMessage", () => {
  it("incluye mascota y clínica con fecha", () => {
    const texto = buildPreventiveMessage({
      petName: "Rocky",
      kind: "antipulgas",
      nextDueAt: "2026-04-09T12:00:00.000Z",
      clinicName: "Veterinaria Huellitas",
    });
    expect(texto).toContain("Rocky");
    expect(texto).toContain("Veterinaria Huellitas");
    expect(texto).toContain("antipulgas");
  });

  it("no menciona la marca del producto: eso convierte el aviso en una venta", () => {
    const texto = buildPreventiveMessage({
      petName: "Rocky",
      kind: "desparasitacion",
      nextDueAt: "2026-04-09T12:00:00.000Z",
      clinicName: "X",
    });
    expect(texto.toLowerCase()).not.toContain("bravecto");
  });

  it("funciona sin fecha de plan", () => {
    const texto = buildPreventiveMessage({
      petName: "Luna",
      kind: "antipulgas",
      nextDueAt: null,
      clinicName: "X",
    });
    expect(texto).toContain("Luna");
  });
});
