import { describe, expect, it } from "vitest";

import {
  digitosTelefono,
  mapearEspecie,
  mapearTipoDocumento,
  mapearTipoTelefono,
  normalizarEncabezado,
  parsearFecha,
  parsearPeso,
  parsearSexo,
  parsearSiNo,
  sinAcentos,
  texto,
} from "./import-format";

describe("normalizarEncabezado", () => {
  it("ignora acentos, mayúsculas y espacios dobles", () => {
    expect(normalizarEncabezado("  Teléfono   del  Tutor ")).toBe("telefono del tutor");
  });

  it("celda vacía devuelve cadena vacía", () => {
    expect(normalizarEncabezado(null)).toBe("");
    expect(normalizarEncabezado("")).toBe("");
  });
});

describe("parsearFecha", () => {
  it("acepta dd/mm/yyyy y yyyy-mm-dd", () => {
    expect(parsearFecha("12/03/2021").fecha).toBe("2021-03-12");
    expect(parsearFecha("2021-03-12").fecha).toBe("2021-03-12");
    expect(parsearFecha("1/2/21").fecha).toBe("2021-02-01");
  });

  it("acepta celda de fecha de Excel", () => {
    const fecha = parsearFecha(new Date(2021, 2, 12));
    expect(fecha.fecha).toBe("2021-03-12");
  });

  it("rechaza fechas imposibles", () => {
    expect(parsearFecha("31/02/2021").error).toBeDefined();
    expect(parsearFecha("13/13/2021").error).toBeDefined();
    expect(parsearFecha("ayer").error).toBeDefined();
  });

  it("celda vacía no es error", () => {
    expect(parsearFecha(null).fecha).toBeNull();
    expect(parsearFecha("").error).toBeUndefined();
  });
});

describe("parsearSexo", () => {
  // En Perú se anota M/H en las historias de papel.
  it("acepta M/H, macho/hembra y desconocido", () => {
    expect(parsearSexo("M").sexo).toBe("male");
    expect(parsearSexo("H").sexo).toBe("female");
    expect(parsearSexo("macho").sexo).toBe("male");
    expect(parsearSexo("Hembra").sexo).toBe("female");
    expect(parsearSexo("desconocido").sexo).toBe("unknown");
  });

  it("rechaza lo que no entiende", () => {
    expect(parsearSexo("quizás").error).toBeDefined();
  });
});

describe("parsearSiNo", () => {
  it("acepta sí/si/1/x como verdadero", () => {
    expect(parsearSiNo("sí").valor).toBe(true);
    expect(parsearSiNo("si").valor).toBe(true);
    expect(parsearSiNo("X").valor).toBe(true);
    expect(parsearSiNo(1).valor).toBe(true);
  });

  it("acepta no/0 como falso", () => {
    expect(parsearSiNo("no").valor).toBe(false);
    expect(parsearSiNo(0).valor).toBe(false);
  });

  it("rechaza respuestas ambiguas", () => {
    expect(parsearSiNo("tal vez").error).toBeDefined();
  });
});

describe("parsearPeso", () => {
  it("acepta coma decimal y punto", () => {
    expect(parsearPeso("4,5").peso).toBe(4.5);
    expect(parsearPeso("4.5").peso).toBe(4.5);
  });

  it("rechaza pesos imposibles", () => {
    expect(parsearPeso("0").error).toBeDefined();
    expect(parsearPeso("300").error).toBeDefined();
    expect(parsearPeso("mucho").error).toBeDefined();
  });
});

describe("mapearEspecie", () => {
  it("mapea perro/gato y manda lo demás a 'other'", () => {
    expect(mapearEspecie("Perro").especie).toBe("dog");
    expect(mapearEspecie("GATO").especie).toBe("cat");
    expect(mapearEspecie("Conejo").especie).toBe("other");
  });

  it("exige especie", () => {
    expect(mapearEspecie("").error).toBeDefined();
    expect(mapearEspecie(null).error).toBeDefined();
  });
});

describe("mapearTipoDocumento", () => {
  it("reconoce dni, ce, pasaporte y ruc", () => {
    expect(mapearTipoDocumento("DNI").tipo).toBe("dni");
    expect(mapearTipoDocumento("CE").tipo).toBe("ce");
    expect(mapearTipoDocumento("carné de extranjería").tipo).toBe("ce");
    expect(mapearTipoDocumento("pasaporte").tipo).toBe("pasaporte");
    expect(mapearTipoDocumento("RUC").tipo).toBe("ruc");
  });

  it("rechaza tipos inventados", () => {
    expect(mapearTipoDocumento("licencia").error).toBeDefined();
  });
});

describe("mapearTipoTelefono", () => {
  it("reconoce celular, fijo y whatsapp", () => {
    expect(mapearTipoTelefono("celular").tipo).toBe("mobile");
    expect(mapearTipoTelefono("Fijo").tipo).toBe("landline");
    expect(mapearTipoTelefono("whatsapp").tipo).toBe("whatsapp");
  });
});

describe("texto y teléfonos", () => {
  it("los números salen como texto plano, sin notación científica", () => {
    expect(texto(987654321)).toBe("987654321");
    expect(texto(12.5)).toBe("12.5");
  });

  it("digitosTelefono deja solo dígitos", () => {
    expect(digitosTelefono("+51 987 654 321")).toBe("51987654321");
    expect(digitosTelefono(null)).toBe("");
  });
});

describe("sinAcentos", () => {
  it("quita tildes y diéresis", () => {
    expect(sinAcentos("María Pérez-Guzmán")).toBe("Maria Perez-Guzman");
  });
});
