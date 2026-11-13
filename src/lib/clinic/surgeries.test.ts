import { describe, expect, it } from "vitest";

import {
  ayunoSugeridoHoras,
  canTransition,
  esAbierta,
  minutosHasta,
  preparacionSugerida,
  procedimientoEnCatalogo,
  serviciosDeCirugia,
  sinCerrar,
  type SurgeryStatus,
} from "./surgeries";

describe("canTransition", () => {
  it("permite el ciclo normal del quirófano", () => {
    expect(canTransition("programada", "en_curso")).toBe(true);
    expect(canTransition("en_curso", "completada")).toBe(true);
  });

  it("permite cancelar desde cualquier estado abierto", () => {
    expect(canTransition("programada", "cancelada")).toBe(true);
    expect(canTransition("suspendida", "cancelada")).toBe(true);
    expect(canTransition("en_curso", "cancelada")).toBe(true);
  });

  it("una suspendida se puede reprogramar", () => {
    expect(canTransition("suspendida", "programada")).toBe(true);
  });

  it("no deja retroceder desde completada", () => {
    expect(canTransition("completada", "programada")).toBe(false);
    expect(canTransition("completada", "en_curso")).toBe(false);
  });

  it("no deja revivir una cancelada", () => {
    expect(canTransition("cancelada", "programada")).toBe(false);
    expect(canTransition("cancelada", "en_curso")).toBe(false);
  });

  it("no permite quedarse en el mismo estado", () => {
    expect(canTransition("programada", "programada")).toBe(false);
  });

  it("no salta de programada a completada sin pasar por quirófano", () => {
    expect(canTransition("programada", "completada")).toBe(false);
  });
});

describe("esAbierta", () => {
  it("las que ocupan quirófano están abiertas", () => {
    expect(esAbierta("programada")).toBe(true);
    expect(esAbierta("en_curso")).toBe(true);
    expect(esAbierta("suspendida")).toBe(true);
  });

  it("las cerradas no", () => {
    expect(esAbierta("completada")).toBe(false);
    expect(esAbierta("cancelada")).toBe(false);
  });
});

describe("ayunoSugeridoHoras", () => {
  it("los gatos ayunan menos", () => {
    expect(ayunoSugeridoHoras("cat")).toBe(6);
  });

  it("los perros ayunan 8 horas", () => {
    expect(ayunoSugeridoHoras("dog")).toBe(8);
  });

  it("sin especie asume el rango canino", () => {
    expect(ayunoSugeridoHoras(null)).toBe(8);
  });
});

describe("preparacionSugerida", () => {
  it("menciona el ayuno y el agua", () => {
    const texto = preparacionSugerida(8);
    expect(texto).toContain("8 h");
    expect(texto).toContain("Agua libre");
  });

  it("nunca deja el agua a más de 2 horas", () => {
    expect(preparacionSugerida(12)).toContain("2 h antes");
  });
});

describe("minutosHasta", () => {
  it("cuenta los minutos que faltan", () => {
    expect(minutosHasta("2026-03-01T10:00:00Z", "2026-03-01T09:30:00Z")).toBe(30);
  });

  it("negativo cuando ya pasó la hora", () => {
    expect(minutosHasta("2026-03-01T10:00:00Z", "2026-03-01T11:00:00Z")).toBe(-60);
  });
});

describe("sinCerrar", () => {
  it("una programada cuya hora pasó está sin cerrar", () => {
    expect(sinCerrar("programada", "2026-03-01T10:00:00Z", "2026-03-01T13:00:00Z")).toBe(true);
  });

  it("una programada futura no", () => {
    expect(sinCerrar("programada", "2026-03-01T16:00:00Z", "2026-03-01T13:00:00Z")).toBe(false);
  });

  it("una completada nunca está sin cerrar", () => {
    expect(sinCerrar("completada" as SurgeryStatus, "2026-03-01T10:00:00Z", "2026-03-02T10:00:00Z")).toBe(
      false,
    );
  });

  it("una cancelada tampoco", () => {
    expect(sinCerrar("cancelada", "2026-03-01T10:00:00Z", "2026-03-02T10:00:00Z")).toBe(false);
  });
});

describe("serviciosDeCirugia", () => {
  const servicios = [
    { id: "1", name: "Quirófano", category: "cirugia", priceCents: 15000 },
    { id: "2", name: "Anestesia general", category: "cirugia", priceCents: 8000 },
    { id: "3", name: "Consulta general", category: "consulta", priceCents: 6000 },
    { id: "4", name: "Vacuna", category: "vacunacion", priceCents: 4500 },
  ];

  it("deja solo los servicios de cirugía", () => {
    const resultado = serviciosDeCirugia(servicios);
    expect(resultado).toHaveLength(2);
    expect(resultado.map((s) => s.name)).toEqual(["Quirófano", "Anestesia general"]);
  });

  it("sin servicios de cirugía devuelve vacío", () => {
    expect(serviciosDeCirugia([servicios[2]])).toEqual([]);
  });
});

describe("procedimientoEnCatalogo", () => {
  const servicios = [
    { id: "1", name: "Limpieza dental", category: "cirugia", priceCents: 18000 },
    { id: "2", name: "Esterilización", category: "cirugia", priceCents: 25000 },
  ];

  it("encuentra el servicio aunque cambien mayúsculas", () => {
    expect(procedimientoEnCatalogo("LIMPIEZA DENTAL", servicios)?.id).toBe("1");
  });

  it("encuentra aunque el veterinario no ponga tildes", () => {
    expect(procedimientoEnCatalogo("esterilizacion", servicios)?.id).toBe("2");
  });

  it("ignora los signos de puntuación de más", () => {
    expect(procedimientoEnCatalogo("Limpieza  dental.", servicios)?.id).toBe("1");
  });

  it("no inventa coincidencias parciales", () => {
    expect(procedimientoEnCatalogo("Limpieza", servicios)).toBeNull();
  });

  it("sin nombre no hay coincidencia", () => {
    expect(procedimientoEnCatalogo("", servicios)).toBeNull();
  });
});
