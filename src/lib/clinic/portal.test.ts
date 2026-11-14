import { describe, expect, it } from "vitest";

import {
  PORTAL_LINK_DAYS,
  buildPortalMessage,
  diasRestantes,
  edadLegible,
  enlaceVencido,
  etiquetaEntrada,
  filasDelPdf,
  ordenarHistorial,
  type HistorialPortal,
} from "./portal";

const HOY = "2026-03-10T12:00:00.000Z";

const HISTORIAL: HistorialPortal = {
  clinicName: "Veterinaria Huellitas",
  petName: "Rocky",
  species: "Perro",
  breed: "Mestizo",
  ownerName: "Luis Torres",
  recordCode: "HC-000001",
  includeBilling: false,
  vaccines: [],
  entries: [
    { kind: "vacunacion", occurredAt: "2026-01-05T10:00:00.000Z", title: "Vacuna antirrábica", detail: null },
    { kind: "consulta", occurredAt: "2026-03-01T10:00:00.000Z", title: "Consulta", detail: "Otitis" },
    { kind: "control", occurredAt: "2026-02-10T10:00:00.000Z", title: "Control", detail: null },
  ],
};

describe("etiquetaEntrada", () => {
  it("traduce los tipos conocidos", () => {
    expect(etiquetaEntrada("consulta")).toBe("Consulta");
    expect(etiquetaEntrada("control")).toBe("Consulta de control");
    expect(etiquetaEntrada("cirugia")).toBe("Cirugía");
  });

  it("usa un genérico para lo desconocido en vez de mostrar el código", () => {
    expect(etiquetaEntrada("tipo_raro")).toBe("Registro");
  });
});

describe("ordenarHistorial", () => {
  it("ordena de más reciente a más antiguo", () => {
    const ordenado = ordenarHistorial(HISTORIAL.entries);
    expect(ordenado[0].title).toBe("Consulta");
    expect(ordenado[1].title).toBe("Control");
    expect(ordenado[2].title).toBe("Vacuna antirrábica");
  });

  it("no muta la lista original", () => {
    const copia = [...HISTORIAL.entries];
    ordenarHistorial(HISTORIAL.entries);
    expect(HISTORIAL.entries).toEqual(copia);
  });

  it("no rompe con fechas inválidas", () => {
    const raro = [{ kind: "consulta", occurredAt: "xxx", title: "A", detail: null }];
    expect(ordenarHistorial(raro)).toHaveLength(1);
  });
});

describe("edadLegible", () => {
  it("cuenta años cumplidos", () => {
    expect(edadLegible("2022-03-10", HOY)).toBe("4 años");
  });

  it("cuenta meses cuando no llega al año", () => {
    expect(edadLegible("2025-11-10", HOY)).toBe("4 meses");
  });

  it("combina años y meses", () => {
    expect(edadLegible("2024-01-01", HOY)).toBe("2 años y 2 meses");
  });

  it("singular en uno", () => {
    expect(edadLegible("2026-02-10", HOY)).toBe("1 mes");
    expect(edadLegible("2025-03-10", HOY)).toBe("1 año");
  });

  it("el día aún no cumplido resta un mes", () => {
    // Nació el 20 y hoy es 10: todavía no ha cumplido el mes.
    expect(edadLegible("2026-02-20", HOY)).toBe("0 meses");
  });

  it("devuelve null sin fecha, inválida o futura", () => {
    expect(edadLegible(null, HOY)).toBeNull();
    expect(edadLegible("xxx", HOY)).toBeNull();
    expect(edadLegible("2030-01-01", HOY)).toBeNull();
  });
});

describe("buildPortalMessage", () => {
  it("lleva el enlace pero no datos clínicos", () => {
    const texto = buildPortalMessage({
      petName: "Rocky",
      clinicName: "Veterinaria Huellitas",
      url: "https://petsbarrio.vercel.app/h/abc",
    });
    expect(texto).toContain("Rocky");
    expect(texto).toContain("https://petsbarrio.vercel.app/h/abc");
    expect(texto.toLowerCase()).not.toContain("otitis");
    expect(texto.toLowerCase()).not.toContain("diagnóstico");
  });
});

describe("filasDelPdf", () => {
  it("convierte las entradas en filas legibles", () => {
    const filas = filasDelPdf({ ...HISTORIAL, entries: ordenarHistorial(HISTORIAL.entries) });
    expect(filas[0].tipo).toBe("Consulta");
    expect(filas[0].detalle).toBe("Otitis");
    expect(filas[0].fecha).toMatch(/\d{2}\/\d{2}\/\d{4}/);
  });

  it("una entrada sin detalle deja la celda vacía, no 'null'", () => {
    const filas = filasDelPdf({
      ...HISTORIAL,
      entries: [{ kind: "control", occurredAt: HOY, title: "Control", detail: null }],
    });
    expect(filas[0].detalle).toBe("");
  });
});

describe("diasRestantes y enlaceVencido", () => {
  it("cuenta los días que faltan", () => {
    expect(diasRestantes("2026-03-20T12:00:00.000Z", HOY)).toBe(10);
    expect(PORTAL_LINK_DAYS).toBe(90);
  });

  it("nunca da negativo", () => {
    expect(diasRestantes("2026-03-01T12:00:00.000Z", HOY)).toBe(0);
  });

  it("reconoce un enlace vencido", () => {
    expect(enlaceVencido("2026-03-01T12:00:00.000Z", HOY)).toBe(true);
    expect(enlaceVencido("2026-04-01T12:00:00.000Z", HOY)).toBe(false);
  });

  it("un enlace que vence hoy todavía se puede usar", () => {
    // El tutor abre el link el último día por la tarde.
    expect(enlaceVencido(HOY, HOY)).toBe(false);
  });
});
