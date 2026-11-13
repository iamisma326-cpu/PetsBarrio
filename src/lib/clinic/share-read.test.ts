import { describe, expect, it } from "vitest";

import { describeOpenCount, describeShareRead } from "./share-read";

const NOW = new Date("2026-06-15T18:00:00Z");

describe("describeShareRead", () => {
  it("sin fecha, el enlace no se abrió", () => {
    const state = describeShareRead(null, NOW);
    expect(state.opened).toBe(false);
    expect(state.label).toBeNull();
  });

  it("una fecha inválida no cuenta como apertura", () => {
    // Mostrar "visto" sobre una fecha corrupta sería mentirle a la clínica.
    const state = describeShareRead("no-es-fecha", NOW);
    expect(state.opened).toBe(false);
  });

  it("menos de un minuto se lee como 'hace un momento'", () => {
    const state = describeShareRead(new Date(NOW.getTime() - 30_000), NOW);
    expect(state.opened).toBe(true);
    expect(state.label).toBe("hace un momento");
  });

  it("cuenta los minutos dentro de la primera hora", () => {
    const state = describeShareRead(new Date(NOW.getTime() - 5 * 60_000), NOW);
    expect(state.label).toBe("hace 5 minutos");
  });

  it("cuenta las horas dentro del primer día", () => {
    const state = describeShareRead(new Date(NOW.getTime() - 3 * 3_600_000), NOW);
    expect(state.label).toBe("hace 3 horas");
  });

  it("cuenta los días dentro de la semana", () => {
    // `Intl` con `numeric: "auto"` dice "anteayer" en vez de "hace 2 días":
    // se acepta porque es la forma natural en español, no un error.
    const state = describeShareRead(new Date(NOW.getTime() - 2 * 86_400_000), NOW);
    expect(["anteayer", "hace 2 días"]).toContain(state.label);
  });

  it("pasada la semana muestra la fecha, no el número de días", () => {
    // "hace 43 días" no le dice nada a nadie; la fecha sí.
    const accessed = new Date(NOW.getTime() - 43 * 86_400_000);
    const state = describeShareRead(accessed, NOW);
    expect(state.opened).toBe(true);
    expect(state.label).toMatch(/\d{2}\/\d{2}\/\d{4}/);
  });

  it("una fecha futura no produce 'en 3 minutos'", () => {
    // Un reloj desajustado no debe generar un texto absurdo en la interfaz.
    const state = describeShareRead(new Date(NOW.getTime() + 180_000), NOW);
    expect(state.opened).toBe(true);
    expect(state.label).toBe("hace un momento");
  });

  it("acepta una fecha ISO en texto", () => {
    // Lo que llega por JSON del servidor es un string, no un Date.
    const state = describeShareRead("2026-06-15T17:00:00Z", NOW);
    expect(state.label).toBe("hace 1 hora");
  });
});

describe("describeOpenCount", () => {
  it("no muestra nada con cero aperturas", () => {
    expect(describeOpenCount(0)).toBeNull();
  });

  it("no repite el dato con una sola apertura", () => {
    // La fecha de al lado ya dice que se abrió una vez.
    expect(describeOpenCount(1)).toBeNull();
  });

  it("cuenta a partir de la segunda apertura", () => {
    expect(describeOpenCount(2)).toBe("2 aperturas");
  });

  it("ignora valores inválidos", () => {
    expect(describeOpenCount(Number.NaN)).toBeNull();
  });
});
