import { describe, expect, it } from "vitest";

import {
  accionesDisponibles,
  debeTerminar,
  mensajeParaCopiar,
  motivoNoEnviable,
  normalizarTelefono,
  renderMensaje,
  resumenCampania,
  siguienteEstado,
  siguientePendiente,
  urlWhatsapp,
  type DestinatarioCampania,
} from "./campaigns";

const d = (extra: Partial<DestinatarioCampania> = {}): DestinatarioCampania => ({
  id: "d1",
  petName: "Rocky",
  recipientName: "Luis",
  phone: "51987654321",
  status: "pendiente",
  sentAt: null,
  error: null,
  ...extra,
});

describe("normalizarTelefono", () => {
  it("deja solo los dígitos", () => {
    expect(normalizarTelefono("+51 987 654 321")).toBe("51987654321");
    expect(normalizarTelefono("(01) 234-5678")).toBe("012345678");
  });

  it("rechaza lo que wa.me no puede abrir", () => {
    expect(normalizarTelefono("123")).toBeNull();
    expect(normalizarTelefono("")).toBeNull();
    expect(normalizarTelefono(null)).toBeNull();
    expect(normalizarTelefono(undefined)).toBeNull();
    // Más de 15 dígitos no es un teléfono, es un error de tipeo.
    expect(normalizarTelefono("1".repeat(16))).toBeNull();
  });
});

describe("renderMensaje", () => {
  const plantilla = "Hola {{nombre}}, {{mascota}} tiene su vacuna pendiente. — {{clinica}}";

  it("sustituye las tres variables", () => {
    expect(
      renderMensaje(plantilla, { recipientName: "Luis", petName: "Rocky", clinicName: "Huellitas" }),
    ).toBe("Hola Luis, Rocky tiene su vacuna pendiente. — Huellitas");
  });

  it("tolera espacios y mayúsculas dentro de las llaves", () => {
    expect(renderMensaje("Hola {{ NOMBRE }}", { recipientName: "Ana" })).toBe("Hola Ana");
    expect(renderMensaje("Hola {{  nombre  }}", { recipientName: "Ana" })).toBe("Hola Ana");
  });

  it("usa un texto neutro cuando falta el dato", () => {
    // Mandar "Hola , tu mascota..." delata que el mensaje es automático y que
    // el sistema no sabe con quién habla.
    expect(renderMensaje("Hola {{nombre}}, {{mascota}}", {})).toBe("Hola tutor, tu mascota");
    expect(renderMensaje("Hola {{nombre}}", { recipientName: "   " })).toBe("Hola tutor");
  });

  it("no sustituye si la variable no está en la plantilla", () => {
    expect(renderMensaje("Sin variables", { recipientName: "Luis" })).toBe("Sin variables");
  });
});

describe("resumenCampania", () => {
  it("cuenta cada estado por separado", () => {
    const r = resumenCampania([
      d({ id: "1", status: "enviado" }),
      d({ id: "2", status: "enviado" }),
      d({ id: "3", status: "pendiente" }),
      d({ id: "4", status: "fallido" }),
      d({ id: "5", status: "omitido" }),
    ]);
    expect(r).toMatchObject({ total: 5, enviados: 2, pendientes: 1, fallidos: 1, omitidos: 1 });
  });

  it("calcula el porcentaje sin contar los omitidos", () => {
    // 2 enviados de 3 enviables (el omitido no cuenta) = 67%
    const r = resumenCampania([
      d({ id: "1", status: "enviado" }),
      d({ id: "2", status: "enviado" }),
      d({ id: "3", status: "pendiente" }),
      d({ id: "4", status: "omitido" }),
    ]);
    expect(r.porcentaje).toBe(67);
  });

  it("llega al 100% cuando todos los enviables están enviados", () => {
    // Este es el caso que importa: con omitidos, la campaña debe poder verse
    // completa aunque no se haya escrito a todo el mundo.
    const r = resumenCampania([
      d({ id: "1", status: "enviado" }),
      d({ id: "2", status: "omitido" }),
    ]);
    expect(r.porcentaje).toBe(100);
  });

  it("no divide entre cero", () => {
    expect(resumenCampania([]).porcentaje).toBe(0);
    expect(resumenCampania([d({ status: "omitido" })]).porcentaje).toBe(0);
  });
});

describe("accionesDisponibles", () => {
  it("en borrador con pendientes se puede enviar", () => {
    expect(accionesDisponibles("borrador", { pendientes: 3 })).toEqual(["enviar", "cancelar"]);
  });

  it("en borrador sin pendientes solo se puede cancelar", () => {
    expect(accionesDisponibles("borrador", { pendientes: 0 })).toEqual(["cancelar"]);
  });

  it("en curso se pausa o se cancela", () => {
    expect(accionesDisponibles("en_curso", { pendientes: 5 })).toEqual(["pausar", "cancelar"]);
  });

  it("una pausada sin pendientes no se reanuda", () => {
    // Reanudar sin nada que enviar deja la campaña en "en curso" para siempre.
    expect(accionesDisponibles("pausada", { pendientes: 0 })).toEqual(["cancelar"]);
    expect(accionesDisponibles("pausada", { pendientes: 2 })).toEqual(["reanudar", "cancelar"]);
  });

  it("ni terminada ni cancelada se reabren", () => {
    expect(accionesDisponibles("terminada", { pendientes: 10 })).toEqual([]);
    expect(accionesDisponibles("cancelada", { pendientes: 10 })).toEqual([]);
  });
});

describe("siguienteEstado", () => {
  it("traduce cada acción al estado que le toca", () => {
    expect(siguienteEstado("borrador", "enviar", { pendientes: 1 })).toBe("en_curso");
    expect(siguienteEstado("en_curso", "pausar", { pendientes: 1 })).toBe("pausada");
    expect(siguienteEstado("pausada", "reanudar", { pendientes: 1 })).toBe("en_curso");
    expect(siguienteEstado("en_curso", "cancelar", { pendientes: 1 })).toBe("cancelada");
  });

  it("devuelve null en vez de dejar pasar una transición inválida", () => {
    // La base tiene un CHECK con estos estados: devolver el estado antes de
    // tocar la base evita que el usuario vea un error crudo de Postgres.
    expect(siguienteEstado("terminada", "enviar", { pendientes: 1 })).toBeNull();
    expect(siguienteEstado("cancelada", "reanudar", { pendientes: 1 })).toBeNull();
    expect(siguienteEstado("borrador", "pausar", { pendientes: 1 })).toBeNull();
    expect(siguienteEstado("pausada", "reanudar", { pendientes: 0 })).toBeNull();
  });
});

describe("debeTerminar", () => {
  it("termina cuando no queda nada pendiente ni fallido", () => {
    expect(debeTerminar({ pendientes: 0, fallidos: 0 })).toBe(true);
  });

  it("no termina si algo quedó a medias", () => {
    expect(debeTerminar({ pendientes: 1, fallidos: 0 })).toBe(false);
    // Un fallido hay que reintentarlo: cerrar la campaña lo dejaría invisible.
    expect(debeTerminar({ pendientes: 0, fallidos: 1 })).toBe(false);
  });
});

describe("urlWhatsapp", () => {
  it("arma el enlace con el mensaje codificado", () => {
    const url = urlWhatsapp("51987654321", "Hola Luis, ¿cómo está Rocky?");
    expect(url).toContain("https://wa.me/51987654321?text=");
    // Los saltos de línea y los signos tienen que ir codificados o el enlace
    // se corta en el primer `&`.
    expect(url).toContain("%C2%BF"); // ¿
    expect(url).not.toContain(" ");
  });

  it("devuelve null sin teléfono válido", () => {
    expect(urlWhatsapp(null, "hola")).toBeNull();
    expect(urlWhatsapp("123", "hola")).toBeNull();
  });
});

describe("motivoNoEnviable", () => {
  it("explica por qué no se puede escribir", () => {
    expect(motivoNoEnviable(d({ status: "enviado" }))).toBe("Ya se le escribió.");
    expect(motivoNoEnviable(d({ status: "omitido", phone: null }))).toBe(
      "No tiene teléfono registrado.",
    );
    expect(motivoNoEnviable(d({ phone: "12" }))).toBe("El teléfono no parece válido.");
  });

  it("deja pasar al pendiente con teléfono", () => {
    expect(motivoNoEnviable(d())).toBeNull();
  });

  it("muestra el error guardado de un fallido", () => {
    expect(motivoNoEnviable(d({ status: "fallido", error: "Número bloqueado" }))).toBe(
      "Número bloqueado",
    );
  });
});

describe("siguientePendiente", () => {
  it("salta los enviados y los que no tienen teléfono", () => {
    const lista = [
      d({ id: "1", status: "enviado" }),
      d({ id: "2", phone: null }),
      d({ id: "3", status: "pendiente" }),
    ];
    expect(siguientePendiente(lista)?.id).toBe("3");
  });

  it("devuelve null cuando ya no queda nadie", () => {
    expect(siguientePendiente([d({ status: "enviado" })])).toBeNull();
    expect(siguientePendiente([])).toBeNull();
  });
});

describe("mensajeParaCopiar", () => {
  it("recorta los espacios de los extremos", () => {
    expect(mensajeParaCopiar("  hola  ")).toBe("hola");
  });
});
