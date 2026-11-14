import { describe, expect, it } from "vitest";

import {
  PLANES,
  clinicaOperativa,
  cuentasAbandonadas,
  porcentajeConPerfil,
  porcentajeConversion,
  esAdminDePlataforma,
  money,
  normalizarEmail,
  planPorCodigo,
} from "./admin";

const ADMINS = ["iamisma326@gmail.com", "carlos.campose@istpargentina.edu.pe"];

describe("normalizarEmail", () => {
  it("pasa a minúsculas y quita espacios", () => {
    expect(normalizarEmail("  Ana@VetBarrio.PE  ")).toBe("ana@vetbarrio.pe");
  });

  it("trata null y undefined como cadena vacía", () => {
    expect(normalizarEmail(null)).toBe("");
    expect(normalizarEmail(undefined)).toBe("");
  });
});

describe("esAdminDePlataforma", () => {
  it("acepta un email de la lista", () => {
    expect(esAdminDePlataforma("iamisma326@gmail.com", ADMINS)).toBe(true);
  });

  it("acepta aunque el email venga con mayúsculas o espacios", () => {
    expect(esAdminDePlataforma("  Carlos.Campose@ISTPArgentina.edu.pe ", ADMINS)).toBe(true);
  });

  it("rechaza a quien no está en la lista", () => {
    expect(esAdminDePlataforma("intruso@example.com", ADMINS)).toBe(false);
  });

  it("rechaza una sesión sin email", () => {
    expect(esAdminDePlataforma(null, ADMINS)).toBe(false);
    expect(esAdminDePlataforma("", ADMINS)).toBe(false);
    expect(esAdminDePlataforma(undefined, ADMINS)).toBe(false);
  });

  it("rechaza a todos si la lista está vacía", () => {
    expect(esAdminDePlataforma("iamisma326@gmail.com", [])).toBe(false);
  });

  it("no deja pasar un email que solo contiene al admin como subcadena", () => {
    // Un `includes` mal hecho daría true aquí: es el error clásico al comparar
    // direcciones de correo.
    expect(esAdminDePlataforma("iamisma326@gmail.com.evil.com", ADMINS)).toBe(false);
    expect(esAdminDePlataforma("xiamisma326@gmail.com", ADMINS)).toBe(false);
  });
});

describe("clinicaOperativa", () => {
  it("solo activa permite operar", () => {
    expect(clinicaOperativa("active")).toBe(true);
    expect(clinicaOperativa("pending")).toBe(false);
    expect(clinicaOperativa("suspended")).toBe(false);
  });

  it("un estado desconocido no habilita la clínica", () => {
    expect(clinicaOperativa("")).toBe(false);
    expect(clinicaOperativa("ACTIVE")).toBe(false);
  });
});

describe("PLANES", () => {
  it("el anual equivale a diez mensualidades", () => {
    for (const plan of PLANES) {
      expect(plan.precioAnual).toBe(plan.precioMensual * 10);
    }
  });

  it("los precios suben con el plan", () => {
    const [consultorio, clinica, red] = PLANES;
    expect(consultorio.precioAnual).toBeLessThan(clinica.precioAnual);
    expect(clinica.precioAnual).toBeLessThan(red.precioAnual);
  });

  it("el plan Clínica es el destacado", () => {
    const destacados = PLANES.filter((p) => "destacado" in p && p.destacado);
    expect(destacados).toHaveLength(1);
    expect(destacados[0].code).toBe("clinica");
  });

  it("hay exactamente un plan destacado y códigos únicos", () => {
    const codigos = PLANES.map((p) => p.code);
    expect(new Set(codigos).size).toBe(codigos.length);
  });
});

describe("planPorCodigo", () => {
  it("encuentra un plan existente", () => {
    expect(planPorCodigo("clinica")?.nombre).toBe("Clínica");
  });

  it("devuelve null para códigos desconocidos o vacíos", () => {
    expect(planPorCodigo("oro")).toBeNull();
    expect(planPorCodigo(null)).toBeNull();
    expect(planPorCodigo(undefined)).toBeNull();
  });
});

describe("money", () => {
  it("formatea soles sin decimales", () => {
    // Intl mete un espacio no separable entre S/ y la cifra según la versión
    // de ICU; se normaliza para que la prueba no dependa de eso.
    const texto = money(1690).replace(/\u00a0/g, " ");
    expect(texto).toContain("1");
    expect(texto).toContain("690");
    expect(texto).not.toContain(",00");
  });
});

describe("cuentasAbandonadas", () => {
  it("resta los perfiles de las cuentas", () => {
    expect(cuentasAbandonadas(10, 5)).toBe(5);
  });

  it("no da negativo si un perfil aparece sin su cuenta", () => {
    // Puede pasar entre migraciones o si se borra una cuenta y queda el perfil.
    expect(cuentasAbandonadas(3, 5)).toBe(0);
  });

  it("es 0 cuando todos completaron sus datos", () => {
    expect(cuentasAbandonadas(7, 7)).toBe(0);
  });
});

describe("porcentajeConPerfil", () => {
  it("redondea al entero", () => {
    expect(porcentajeConPerfil(10, 5)).toBe(50);
    expect(porcentajeConPerfil(3, 2)).toBe(67);
  });

  it("es 0 sin cuentas, no NaN ni 100", () => {
    expect(porcentajeConPerfil(0, 0)).toBe(0);
    expect(porcentajeConPerfil(-1, 0)).toBe(0);
  });

  it("es 100 cuando todas completaron", () => {
    expect(porcentajeConPerfil(4, 4)).toBe(100);
  });
});

describe("porcentajeConversion", () => {
  it("da null sin solicitudes, para poder mostrar otro texto", () => {
    expect(porcentajeConversion(0, 0)).toBeNull();
  });

  it("calcula el porcentaje de aprobadas", () => {
    expect(porcentajeConversion(4, 1)).toBe(25);
    expect(porcentajeConversion(2, 2)).toBe(100);
  });
});
