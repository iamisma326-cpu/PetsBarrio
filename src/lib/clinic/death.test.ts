import { describe, expect, it } from "vitest";

import {
  buildConstancia,
  casoCompleto,
  estadoCaso,
  fechaCoherente,
  pendientesDefuncion,
} from "./death";

const COMPLETO = {
  occurredAt: "2026-03-10T15:00:00.000Z",
  place: "clinica",
  veterinarianMemberId: "m-1",
  authorizationStatus: "firmada",
  authorizationAt: "2026-03-10T16:00:00.000Z",
};

describe("pendientesDefuncion", () => {
  it("no devuelve nada cuando está completo", () => {
    expect(pendientesDefuncion(COMPLETO)).toEqual([]);
  });

  it("detecta cada campo que falta", () => {
    expect(pendientesDefuncion({ ...COMPLETO, occurredAt: null })).toContain("fecha");
    expect(pendientesDefuncion({ ...COMPLETO, place: null })).toContain("lugar");
    expect(pendientesDefuncion({ ...COMPLETO, veterinarianMemberId: null })).toContain(
      "veterinario",
    );
  });

  it("cuenta la autorización pendiente como falta", () => {
    expect(pendientesDefuncion({ ...COMPLETO, authorizationStatus: "pendiente" })).toContain(
      "autorizacion",
    );
  });

  it("una firmada sin fecha también es un pendiente", () => {
    // Sin fecha no se puede reconstruir cuándo se firmó, que es justo lo que
    // se pide en un reclamo.
    const pendientes = pendientesDefuncion({ ...COMPLETO, authorizationAt: null });
    expect(pendientes).toContain("fecha_autorizacion");
  });

  it("no exige fecha de autorización si fue rechazada", () => {
    const pendientes = pendientesDefuncion({
      ...COMPLETO,
      authorizationStatus: "rechazada",
      authorizationAt: null,
    });
    expect(pendientes).not.toContain("fecha_autorizacion");
  });

  it("no acepta una fecha inválida como fecha presente", () => {
    expect(pendientesDefuncion({ ...COMPLETO, occurredAt: "no-es-fecha" })).toContain("fecha");
  });
});

describe("casoCompleto", () => {
  it("es true solo sin pendientes", () => {
    expect(casoCompleto(COMPLETO)).toBe(true);
    expect(casoCompleto({ ...COMPLETO, place: null })).toBe(false);
  });
});

describe("fechaCoherente", () => {
  const HOY = "2026-03-10T12:00:00.000Z";

  it("acepta el pasado", () => {
    expect(fechaCoherente("2026-03-09T12:00:00.000Z", HOY)).toBe(true);
  });

  it("acepta el presente", () => {
    expect(fechaCoherente(HOY, HOY)).toBe(true);
  });

  it("tolera una hora de desfase de reloj, no más", () => {
    // El navegador y el servidor no tienen el mismo reloj; rechazar por 30
    // segundos sería un error.
    expect(fechaCoherente("2026-03-10T12:30:00.000Z", HOY)).toBe(true);
    expect(fechaCoherente("2026-03-10T15:00:00.000Z", HOY)).toBe(false);
  });

  it("rechaza fechas inválidas", () => {
    expect(fechaCoherente("xxx", HOY)).toBe(false);
  });
});

describe("buildConstancia", () => {
  it("incluye los datos clave", () => {
    const texto = buildConstancia({
      petName: "Rocky",
      ownerName: "Luis Torres",
      occurredAt: "2026-03-10T15:00:00.000Z",
      place: "clinica",
      placeDetail: "Sala de hospitalización",
      cause: "Falla renal crónica",
      veterinarianName: "Dra. Camila Rojas",
      witnessName: "Luis Torres",
      clinicName: "Veterinaria Huellitas",
    });
    expect(texto).toContain("Rocky");
    expect(texto).toContain("Luis Torres");
    expect(texto).toContain("Veterinaria Huellitas");
    expect(texto).toContain("Falla renal crónica");
    expect(texto).toContain("Dra. Camila Rojas");
  });

  it("marca explícitamente lo que falta en vez de dejar un hueco", () => {
    const texto = buildConstancia({
      petName: "Rocky",
      ownerName: null,
      occurredAt: "2026-03-10T15:00:00.000Z",
      place: "domicilio",
      placeDetail: null,
      cause: null,
      veterinarianName: null,
      witnessName: null,
      clinicName: "X",
    });
    expect(texto).toContain("pendiente de firma");
    expect(texto).toContain("no registrado");
  });

  it("omite las líneas sin dato en vez de imprimir null", () => {
    const texto = buildConstancia({
      petName: "Rocky",
      ownerName: null,
      occurredAt: "2026-03-10T15:00:00.000Z",
      place: "otro",
      placeDetail: null,
      cause: null,
      veterinarianName: null,
      witnessName: null,
      clinicName: "X",
    });
    expect(texto).not.toContain("null");
    expect(texto).not.toContain("undefined");
  });
});

describe("estadoCaso", () => {
  it("completo cuando no falta nada", () => {
    expect(estadoCaso(COMPLETO)).toBe("completo");
  });

  it("pendiente_autorizacion cuando solo falta eso", () => {
    expect(estadoCaso({ ...COMPLETO, authorizationStatus: "pendiente", authorizationAt: null })).toBe(
      "pendiente_autorizacion",
    );
  });

  it("incompleto cuando falta algo más", () => {
    expect(
      estadoCaso({ ...COMPLETO, place: null, authorizationStatus: "pendiente" }),
    ).toBe("incompleto");
  });
});
