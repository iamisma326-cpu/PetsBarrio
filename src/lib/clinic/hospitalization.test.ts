import { describe, expect, it } from "vitest";

import {
  diasInternado,
  fueraDeRango,
  goteoGttMin,
  horasDesde,
  mantenimientoMlDia,
  presionArterialMedia,
  sinConstantesRecientes,
  HORAS_SIN_CONSTANTES,
} from "./hospitalization";

describe("presionArterialMedia", () => {
  it("aplica la fórmula estándar (PAS + 2·PAD) / 3", () => {
    // (120 + 2·80) / 3 = 280 / 3 = 93.33 → 93
    expect(presionArterialMedia(120, 80)).toBe(93);
  });

  it("una diastólica alta sube la media", () => {
    expect(presionArterialMedia(120, 100)).toBe(107);
  });

  it("sin una de las dos no se puede calcular", () => {
    expect(presionArterialMedia(120, null)).toBeNull();
    expect(presionArterialMedia(null, 80)).toBeNull();
  });

  it("rechaza la lectura invertida", () => {
    // Si la diastólica supera a la sistólica, el dato está mal tecleado.
    expect(presionArterialMedia(80, 120)).toBeNull();
  });

  it("rechaza ceros y negativos", () => {
    expect(presionArterialMedia(0, 0)).toBeNull();
    expect(presionArterialMedia(-10, 50)).toBeNull();
  });
});

describe("mantenimientoMlDia", () => {
  it("calcula 50 ml por kilo al día", () => {
    expect(mantenimientoMlDia(10)).toBe(500);
    expect(mantenimientoMlDia(4.5)).toBe(225);
  });

  it("sin peso no hay sugerencia", () => {
    expect(mantenimientoMlDia(null)).toBeNull();
    expect(mantenimientoMlDia(0)).toBeNull();
  });
});

describe("goteoGttMin", () => {
  it("calcula gotas por minuto con equipo de 20 gotas", () => {
    // 500 ml en 8 h = 10000 gotas / 480 min ≈ 21 gtt/min
    expect(goteoGttMin(500, 8)).toBe(21);
  });

  it("a más tiempo, menos gotas", () => {
    expect(goteoGttMin(500, 4)).toBeGreaterThan(goteoGttMin(500, 8) as number);
  });

  it("no calcula con volumen o tiempo inválidos", () => {
    expect(goteoGttMin(null, 8)).toBeNull();
    expect(goteoGttMin(500, null)).toBeNull();
    expect(goteoGttMin(500, 0)).toBeNull();
  });
});

describe("diasInternado", () => {
  it("cuenta el mismo día como mínimo un día", () => {
    expect(diasInternado("2026-03-01T09:00:00Z", "2026-03-01T18:00:00Z")).toBe(1);
  });

  it("una noche son dos días calendario", () => {
    expect(diasInternado("2026-03-01T22:00:00Z", "2026-03-02T08:00:00Z")).toBe(1);
  });

  it("tres días completos", () => {
    expect(diasInternado("2026-03-01T10:00:00Z", "2026-03-04T10:00:00Z")).toBe(3);
  });

  it("una fecha anterior no da negativo", () => {
    expect(diasInternado("2026-03-05T10:00:00Z", "2026-03-01T10:00:00Z")).toBe(0);
  });
});

describe("fueraDeRango", () => {
  it("una temperatura normal no alarma", () => {
    expect(fueraDeRango("temperaturaC", 38.5)).toBe(false);
  });

  it("una fiebre alta sí alarma", () => {
    expect(fueraDeRango("temperaturaC", 41.5)).toBe(true);
  });

  it("una hipotermia alarma", () => {
    expect(fueraDeRango("temperaturaC", 35.5)).toBe(true);
  });

  it("no medido no es lo mismo que estar bien", () => {
    expect(fueraDeRango("fcLpm", null)).toBeNull();
  });

  it("vigila la presión sistólica", () => {
    expect(fueraDeRango("pas", 60)).toBe(true);
    expect(fueraDeRango("pas", 120)).toBe(false);
  });
});

describe("horasDesde", () => {
  it("cuenta horas entre dos marcas", () => {
    expect(horasDesde("2026-03-01T08:00:00Z", "2026-03-01T20:00:00Z")).toBe(12);
  });

  it("una fecha futura no da negativo", () => {
    expect(horasDesde("2026-03-02T08:00:00Z", "2026-03-01T08:00:00Z")).toBe(0);
  });
});

describe("sinConstantesRecientes", () => {
  it("avisa cuando pasaron demasiadas horas sin tomar constantes", () => {
    expect(
      sinConstantesRecientes("2026-03-01T00:00:00Z", "2026-03-01T12:00:00Z", "2026-02-28T00:00:00Z"),
    ).toBe(true);
  });

  it("no avisa si se tomaron hace poco", () => {
    expect(
      sinConstantesRecientes("2026-03-01T09:00:00Z", "2026-03-01T12:00:00Z", "2026-02-28T00:00:00Z"),
    ).toBe(false);
  });

  it("sin ninguna toma, cuenta desde el ingreso", () => {
    // Internado hace 10 horas y sin una sola constante: hay que avisar.
    expect(sinConstantesRecientes(null, "2026-03-01T10:00:00Z", "2026-03-01T00:00:00Z")).toBe(
      true,
    );
  });

  it("recién ingresado no avisa todavía", () => {
    expect(sinConstantesRecientes(null, "2026-03-01T03:00:00Z", "2026-03-01T00:00:00Z")).toBe(
      false,
    );
  });

  it("el umbral son las horas declaradas", () => {
    const justo = `2026-03-01T0${HORAS_SIN_CONSTANTES - 1}:00:00Z`;
    expect(sinConstantesRecientes(justo, "2026-03-01T12:00:00Z", "2026-02-28T00:00:00Z")).toBe(
      false,
    );
  });
});
