import { describe, expect, it } from "vitest";

import { resolveSwitcherVariant, type ClinicOption } from "./context-switcher";

const sanBorja: ClinicOption = {
  clinicId: "c1",
  clinicName: "Veterinaria San Borja",
  role: "owner",
};
const surco: ClinicOption = { clinicId: "c2", clinicName: "Clínica Surco", role: "vet" };

describe("resolveSwitcherVariant", () => {
  it("invita cuando el tutor no pertenece a ninguna clínica", () => {
    expect(resolveSwitcherVariant("tutor", [])).toBe("invite");
  });

  it("muestra el menú cuando el tutor también es veterinario", () => {
    expect(resolveSwitcherVariant("tutor", [sanBorja])).toBe("menu");
  });

  it("muestra el menú con varias clínicas", () => {
    expect(resolveSwitcherVariant("tutor", [sanBorja, surco])).toBe("menu");
  });

  it("siempre muestra el menú dentro del modo clínica", () => {
    expect(resolveSwitcherVariant("clinic", [sanBorja])).toBe("menu");
  });

  it("no rompe si el modo clínica llega sin clínicas cargadas", () => {
    expect(resolveSwitcherVariant("clinic", [])).toBe("menu");
  });
});
