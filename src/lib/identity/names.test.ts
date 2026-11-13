import { describe, expect, it } from "vitest";

import {
  composeDisplayName,
  composeInitials,
  composeSortedName,
  hasValidRucCheckDigit,
  isValidCarnetExtranjeria,
  isValidDni,
  isValidRuc,
  needsNameReview,
  normalizePersonName,
  normalizeTitle,
} from "./names";

const camila = {
  title: "Dra.",
  givenNames: "Camila Alejandra",
  paternalSurname: "Rojas",
  maternalSurname: "Pérez",
};

describe("normalizeTitle", () => {
  it("normaliza a la forma canónica", () => {
    expect(normalizeTitle("dra")).toBe("Dra.");
    expect(normalizeTitle("Dra.")).toBe("Dra.");
    expect(normalizeTitle("  DR  ")).toBe("Dr.");
    expect(normalizeTitle("licenciada")).toBe("Lic.");
  });

  it("devuelve null si viene vacío o no se reconoce", () => {
    expect(normalizeTitle("")).toBeNull();
    expect(normalizeTitle(null)).toBeNull();
    expect(normalizeTitle("Arquitecto")).toBeNull();
  });
});

describe("normalizePersonName", () => {
  it("recorta y colapsa espacios internos", () => {
    const result = normalizePersonName({
      givenNames: "  Camila   Alejandra ",
      paternalSurname: " Rojas  ",
      maternalSurname: "Pérez",
    });
    expect(result.givenNames).toBe("Camila Alejandra");
    expect(result.paternalSurname).toBe("Rojas");
    expect(result.maternalSurname).toBe("Pérez");
  });

  it("separa el tratamiento del nombre", () => {
    const result = normalizePersonName(camila);
    expect(result.title).toBe("Dra.");
    expect(result.givenNames).toBe("Camila Alejandra");
  });
});

describe("composeDisplayName", () => {
  it("compone tratamiento, nombres y dos apellidos", () => {
    expect(composeDisplayName(camila)).toBe("Dra. Camila Alejandra Rojas Pérez");
  });

  it("omite el tratamiento cuando no existe", () => {
    expect(composeDisplayName({ ...camila, title: null })).toBe(
      "Camila Alejandra Rojas Pérez",
    );
  });

  it("no deja espacios dobles con partes vacías", () => {
    expect(
      composeDisplayName({
        givenNames: "Luis",
        paternalSurname: "Torres",
        maternalSurname: "Vega",
      }),
    ).toBe("Luis Torres Vega");
  });

  it("funciona con datos parciales sin lanzar", () => {
    expect(composeDisplayName({ givenNames: "Ana" })).toBe("Ana");
    expect(composeDisplayName({})).toBe("");
  });
});

describe("composeSortedName", () => {
  it("pone los apellidos primero, en formato de listado", () => {
    expect(composeSortedName(camila)).toBe("Rojas Pérez, Camila Alejandra");
  });

  it("devuelve solo apellidos si no hay nombres", () => {
    expect(composeSortedName({ paternalSurname: "Rojas", maternalSurname: "Pérez" })).toBe(
      "Rojas Pérez",
    );
  });
});

describe("composeInitials", () => {
  it("usa nombres y apellido paterno, ignorando el tratamiento", () => {
    expect(composeInitials(camila)).toBe("CR");
  });

  it("devuelve un marcador si no hay datos", () => {
    expect(composeInitials({})).toBe("?");
  });
});

describe("needsNameReview", () => {
  it("marca las filas migradas con apellido de relleno", () => {
    expect(needsNameReview({ maternalSurname: "NO REGISTRA" })).toBe(true);
  });

  it("no marca nombres completos", () => {
    expect(needsNameReview(camila)).toBe(false);
  });
});

describe("isValidDni", () => {
  it("acepta 8 dígitos", () => {
    expect(isValidDni("12345678")).toBe(true);
  });

  it("rechaza longitudes distintas", () => {
    expect(isValidDni("1234567")).toBe(false);
    expect(isValidDni("123456789")).toBe(false);
  });

  it("rechaza letras", () => {
    expect(isValidDni("1234567a")).toBe(false);
  });
});

describe("isValidRuc", () => {
  it("acepta 11 dígitos con prefijo válido", () => {
    expect(isValidRuc("20123456789")).toBe(true);
    expect(isValidRuc("10123456789")).toBe(true);
  });

  it("rechaza prefijos no válidos", () => {
    expect(isValidRuc("99123456789")).toBe(false);
  });

  it("rechaza longitudes distintas", () => {
    expect(isValidRuc("2012345678")).toBe(false);
  });
});

describe("hasValidRucCheckDigit", () => {
  it("valida un RUC real con dígito correcto", () => {
    // 20100070970 es un RUC de SUNAT con dígito verificador válido.
    expect(hasValidRucCheckDigit("20100070970")).toBe(true);
  });

  it("rechaza un RUC con el dígito cambiado", () => {
    expect(hasValidRucCheckDigit("20100070971")).toBe(false);
  });

  it("rechaza si el formato ya es inválido", () => {
    expect(hasValidRucCheckDigit("123")).toBe(false);
  });
});

describe("isValidCarnetExtranjeria", () => {
  it("acepta alfanumérico de 9 a 12", () => {
    expect(isValidCarnetExtranjeria("001234567")).toBe(true);
    expect(isValidCarnetExtranjeria("ABC1234567")).toBe(true);
  });

  it("rechaza fuera de rango", () => {
    expect(isValidCarnetExtranjeria("12345678")).toBe(false);
    expect(isValidCarnetExtranjeria("1234567890123")).toBe(false);
  });
});

describe("composeDisplayName con marcador de posición", () => {
  it("nunca muestra NO REGISTRA al usuario", () => {
    const display = composeDisplayName({
      givenNames: "Luis Torres",
      paternalSurname: "NO REGISTRA",
      maternalSurname: "NO REGISTRA",
    });
    expect(display).toBe("Luis Torres");
    expect(display).not.toContain("NO REGISTRA");
  });

  it("oculta solo el apellido faltante y conserva el real", () => {
    expect(
      composeDisplayName({
        givenNames: "aribel",
        paternalSurname: "castrio",
        maternalSurname: "NO REGISTRA",
      }),
    ).toBe("aribel castrio");
  });

  it("también limpia el marcador en el formato de listado", () => {
    expect(
      composeSortedName({
        givenNames: "Luis Torres",
        paternalSurname: "NO REGISTRA",
        maternalSurname: "NO REGISTRA",
      }),
    ).toBe("Luis Torres");
  });
});
