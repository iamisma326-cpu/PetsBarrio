import { describe, expect, it } from "vitest";

import { esRutaActiva } from "./admin-nav";

describe("esRutaActiva", () => {
  it("marca Resumen activo solo en /admin exacto", () => {
    expect(esRutaActiva("/admin", "/admin")).toBe(true);
  });

  it("no marca Resumen activo dentro de una subsección", () => {
    // /admin/usuarios es otra sección: si Resumen quedara activo ahí, el
    // nav señalaría dos secciones a la vez.
    expect(esRutaActiva("/admin/usuarios", "/admin")).toBe(false);
  });

  it("marca cada subsección con su propio ítem", () => {
    expect(esRutaActiva("/admin/usuarios", "/admin/usuarios")).toBe(true);
    expect(esRutaActiva("/admin/solicitudes", "/admin/solicitudes")).toBe(true);
    expect(esRutaActiva("/admin/clinicas", "/admin/clinicas")).toBe(true);
  });

  it("no marca nada sin ruta (primer render)", () => {
    expect(esRutaActiva(null, "/admin")).toBe(false);
  });
});
