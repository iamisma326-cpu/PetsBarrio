import { describe, expect, it } from "vitest";

import { classifyShareRead, isShareFilter, matchesShareFilter } from "./share-read";

const opened = { lastAccessAt: new Date("2026-06-15T18:00:00Z") };
const neverOpened = { lastAccessAt: null };

describe("classifyShareRead", () => {
  it("una boleta sin enlace no entra en 'sin abrir'", () => {
    // Nunca se compartió, así que no se puede afirmar que nadie lo abrió.
    expect(classifyShareRead({ status: "paid", share: null })).toBeNull();
    expect(classifyShareRead({ status: "paid", share: undefined })).toBeNull();
  });

  it("un enlace generado y nunca abierto cuenta como 'sin abrir'", () => {
    expect(classifyShareRead({ status: "paid", share: neverOpened })).toBe("unread");
  });

  it("un enlace abierto cuenta como 'read'", () => {
    expect(classifyShareRead({ status: "paid", share: opened })).toBe("read");
  });

  it("una boleta anulada queda fuera de las dos listas", () => {
    // No hay nada que reenviar ni nada que celebrar.
    expect(classifyShareRead({ status: "void", share: neverOpened })).toBeNull();
    expect(classifyShareRead({ status: "void", share: opened })).toBeNull();
  });

  it("el estado de lectura viaja igual venga como Date o como texto", () => {
    // La API devuelve JSON; la consulta devuelve Date.
    expect(classifyShareRead({ status: "paid", share: { lastAccessAt: opened.lastAccessAt.toISOString() } })).toBe(
      "read",
    );
  });
});

describe("matchesShareFilter", () => {
  it("'all' no descarta nada", () => {
    expect(matchesShareFilter({ status: "void", share: null }, "all")).toBe(true);
    expect(matchesShareFilter({ status: "paid", share: neverOpened }, "all")).toBe(true);
  });

  it("'unread' deja pasar solo lo compartido y sin abrir", () => {
    expect(matchesShareFilter({ status: "paid", share: neverOpened }, "unread")).toBe(true);
    expect(matchesShareFilter({ status: "paid", share: opened }, "unread")).toBe(false);
    expect(matchesShareFilter({ status: "paid", share: null }, "unread")).toBe(false);
  });

  it("'read' deja pasar solo lo que el tutor abrió", () => {
    expect(matchesShareFilter({ status: "paid", share: opened }, "read")).toBe(true);
    expect(matchesShareFilter({ status: "paid", share: neverOpened }, "read")).toBe(false);
    expect(matchesShareFilter({ status: "paid", share: null }, "read")).toBe(false);
  });
});

describe("isShareFilter", () => {
  it("acepta los tres valores válidos", () => {
    expect(isShareFilter("all")).toBe(true);
    expect(isShareFilter("unread")).toBe(true);
    expect(isShareFilter("read")).toBe(true);
  });

  it("rechaza cualquier otra cosa para no romper la pantalla", () => {
    expect(isShareFilter(null)).toBe(false);
    expect(isShareFilter("")).toBe(false);
    expect(isShareFilter("unreadd")).toBe(false);
  });
});
