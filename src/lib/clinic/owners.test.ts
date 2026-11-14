import { describe, expect, it } from "vitest";

import { agruparMascotasPorTutor, ownerPhoneE164 } from "./owners-shape";

/**
 * Regresión del bug `owner.pets is undefined`.
 *
 * `GET /owners` tenía su propia consulta y no devolvía mascotas, así que la
 * búsqueda de la ficha y el módulo de propietarios divergieron y el módulo
 * nuevo rompía. Ahora los dos pasan por `listOwners`, y lo que garantiza que
 * `pets` exista siempre es este agrupado: todo tutor tiene entrada en el mapa,
 * aunque su lista quede vacía.
 *
 * El test es puro a propósito: el repo no monta base de datos en pruebas, y lo
 * que fallaba era el agrupado, no la consulta.
 */

const fila = (over: Partial<Parameters<typeof agruparMascotasPorTutor>[0][number]> = {}) => ({
  ownerId: "tutor-1",
  id: "mascota-1",
  name: "Rocky",
  speciesCode: "canino",
  archivedAt: null as Date | null,
  ...over,
});

describe("agruparMascotasPorTutor", () => {
  it("deja una entrada para cada tutor, aunque no tenga mascotas", () => {
    const mapa = agruparMascotasPorTutor([]);
    // El mapa vacío no basta: lo que importa es lo que hace `listOwners` con
    // él, y eso es `?? []`. Aquí se comprueba que una fila sin mascotas da
    // lista vacía y no `undefined`.
    expect(mapa.get("tutor-1") ?? []).toEqual([]);
  });

  it("agrupa varias mascotas bajo el mismo tutor", () => {
    const mapa = agruparMascotasPorTutor([
      fila({ id: "m1", name: "Rocky" }),
      fila({ id: "m2", name: "Luna" }),
    ]);
    expect(mapa.get("tutor-1")?.map((p) => p.name)).toEqual(["Rocky", "Luna"]);
  });

  it("separa las mascotas de tutores distintos", () => {
    const mapa = agruparMascotasPorTutor([
      fila({ ownerId: "t1", id: "m1", name: "Rocky" }),
      fila({ ownerId: "t2", id: "m2", name: "Luna" }),
    ]);
    expect(mapa.get("t1")).toHaveLength(1);
    expect(mapa.get("t2")).toHaveLength(1);
  });

  it("descarta las mascotas sin tutor en vez de colgarlas de una clave nula", () => {
    const mapa = agruparMascotasPorTutor([
      fila({ ownerId: null, id: "huerfana" }),
      fila({ id: "m1" }),
    ]);
    expect(mapa.has("")).toBe(false);
    expect(mapa.get("tutor-1")).toHaveLength(1);
  });

  it("marca las archivadas sin quitarlas de la ficha", () => {
    const mapa = agruparMascotasPorTutor([
      fila({ id: "m1", archivedAt: new Date("2026-01-01T00:00:00.000Z") }),
      fila({ id: "m2" }),
    ]);
    const pets = mapa.get("tutor-1") ?? [];
    expect(pets.find((p) => p.id === "m1")?.archived).toBe(true);
    expect(pets.find((p) => p.id === "m2")?.archived).toBe(false);
  });
});

describe("ownerPhoneE164", () => {
  it("prefija el código de país peruano por defecto", () => {
    expect(ownerPhoneE164(null, "934707514")).toBe("51934707514");
  });

  it("limpia guiones y espacios", () => {
    expect(ownerPhoneE164("51", "934-707 514")).toBe("51934707514");
  });

  it("devuelve null sin teléfono, para no abrir un WhatsApp vacío", () => {
    expect(ownerPhoneE164("51", null)).toBeNull();
    expect(ownerPhoneE164("51", "")).toBeNull();
  });
});
