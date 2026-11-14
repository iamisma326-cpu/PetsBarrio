import { describe, expect, it } from "vitest";

import {
  HALLAZGOS,
  RANGOS_TRIAJE,
  etiquetaHallazgo,
  etiquetaRecomendacion,
  evaluarConstantes,
  normalizarHallazgos,
  normalizarRecomendaciones,
  prioridad,
  resumenExamen,
  type ConstantesTriaje,
} from "./triage";

const NORMALES: ConstantesTriaje = {
  temperatureC: 38.5,
  fcLpm: 110,
  frRpm: 28,
  tllcSegundos: 1.5,
  hydration: "normal",
  painScore: 0,
};

describe("normalizarHallazgos", () => {
  it("deja solo los códigos del catálogo", () => {
    expect(normalizarHallazgos("skin", ["pulgas", "inventado", "costras"])).toEqual([
      "pulgas",
      "costras",
    ]);
  });

  it("deduplica", () => {
    expect(normalizarHallazgos("skin", ["pulgas", "pulgas"])).toEqual(["pulgas"]);
  });

  it("no acepta hallazgos de otro sistema", () => {
    // "sarro" es de boca; en piel no significa nada y no debe colarse.
    expect(normalizarHallazgos("skin", ["sarro"])).toEqual([]);
  });

  it("tolera valores que no son listas", () => {
    expect(normalizarHallazgos("eyes", null)).toEqual([]);
    expect(normalizarHallazgos("eyes", "lagrimeo")).toEqual([]);
  });
});

describe("normalizarRecomendaciones", () => {
  it("filtra y deduplica", () => {
    expect(normalizarRecomendaciones(["control_anual", "control_anual", "xxx"])).toEqual([
      "control_anual",
    ]);
  });

  it("tolera nulos", () => {
    expect(normalizarRecomendaciones(undefined)).toEqual([]);
  });
});

describe("etiquetas", () => {
  it("traduce hallazgos", () => {
    expect(etiquetaHallazgo("mouth", "gingivitis")).toBe("Gingivitis");
  });

  it("devuelve el código si no lo conoce, en vez de undefined", () => {
    expect(etiquetaHallazgo("mouth", "raro")).toBe("raro");
    expect(etiquetaRecomendacion("raro")).toBe("raro");
  });

  it("traduce recomendaciones", () => {
    expect(etiquetaRecomendacion("bano_medicado")).toBe("Baño medicado");
  });
});

describe("resumenExamen", () => {
  it("junta los sistemas con hallazgos", () => {
    const texto = resumenExamen({ skin: ["pulgas", "costras"], eyes: ["lagrimeo"] });
    expect(texto).toContain("Piel: Pulgas, Costras");
    expect(texto).toContain("Ojos: Lagrimeo");
  });

  it("dice explícitamente cuando no hay hallazgos", () => {
    // Un resumen vacío se lee como "no se examinó", que es distinto de
    // "se examinó y estaba normal".
    expect(resumenExamen({})).toContain("Sin hallazgos");
  });

  it("ignora hallazgos inválidos sin romperse", () => {
    expect(resumenExamen({ skin: ["zzz"] })).toContain("Sin hallazgos");
  });
});

describe("evaluarConstantes", () => {
  it("no alerta con constantes normales", () => {
    expect(evaluarConstantes(NORMALES)).toEqual([]);
  });

  it("alerta fiebre", () => {
    const alertas = evaluarConstantes({ ...NORMALES, temperatureC: 40.5 });
    expect(alertas[0]?.mensaje).toContain("alta");
  });

  it("alerta hipotermia", () => {
    const alertas = evaluarConstantes({ ...NORMALES, temperatureC: 36 });
    expect(alertas[0]?.mensaje).toContain("baja");
  });

  it("no alerta por 39.2 en un gato: las alarmas amplias no se ignoran después", () => {
    expect(evaluarConstantes({ ...NORMALES, temperatureC: 39.2 })).toEqual([]);
  });

  it("alerta deshidratación severa", () => {
    const alertas = evaluarConstantes({ ...NORMALES, hydration: "severa" });
    expect(alertas.some((a) => a.campo === "hydration")).toBe(true);
  });

  it("no alerta deshidratación leve", () => {
    expect(evaluarConstantes({ ...NORMALES, hydration: "leve" })).toEqual([]);
  });

  it("alerta dolor alto pero no moderado", () => {
    expect(evaluarConstantes({ ...NORMALES, painScore: 8 }).some((a) => a.campo === "painScore")).toBe(true);
    expect(evaluarConstantes({ ...NORMALES, painScore: 5 })).toEqual([]);
  });

  it("ignora los campos sin medir", () => {
    expect(
      evaluarConstantes({
        temperatureC: null,
        fcLpm: null,
        frRpm: null,
        tllcSegundos: null,
        hydration: null,
        painScore: null,
      }),
    ).toEqual([]);
  });

  it("los rangos cubren valores de perro y gato", () => {
    expect(RANGOS_TRIAJE.temperatureC.min).toBeLessThan(38);
    expect(RANGOS_TRIAJE.temperatureC.max).toBeGreaterThan(39);
  });
});

describe("prioridad", () => {
  it("marca urgente con deshidratación severa", () => {
    expect(prioridad({ ...NORMALES, hydration: "severa" })).toBe(1);
  });

  it("marca urgente con dolor 7 o más", () => {
    expect(prioridad({ ...NORMALES, painScore: 7 })).toBe(1);
  });

  it("marca observación con una constante fuera de rango", () => {
    expect(prioridad({ ...NORMALES, temperatureC: 40.2 })).toBe(2);
  });

  it("marca normal cuando todo está en rango", () => {
    expect(prioridad(NORMALES)).toBe(3);
  });
});

describe("catálogo de hallazgos", () => {
  it("no repite códigos dentro de un sistema", () => {
    for (const [sistema, lista] of Object.entries(HALLAZGOS)) {
      const codigos = lista.map((h) => h.code);
      expect(new Set(codigos).size, `${sistema} tiene códigos repetidos`).toBe(codigos.length);
    }
  });

  it("cubre los sistemas que pide el flujo", () => {
    expect(Object.keys(HALLAZGOS).sort()).toEqual(["coat", "ears", "eyes", "mouth", "skin"]);
  });
});
