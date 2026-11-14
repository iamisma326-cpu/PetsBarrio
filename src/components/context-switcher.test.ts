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

  it("muestra el menú a un administrador aunque no tenga clínicas", () => {
    // Sin esto el admin caía en la invitación y el acceso a /admin no
    // aparecía en ningún sitio.
    expect(resolveSwitcherVariant("tutor", [], true)).toBe("menu");
  });

  it("muestra el menú a un administrador dentro del modo clínica", () => {
    expect(resolveSwitcherVariant("clinic", [sanBorja], true)).toBe("menu");
  });

  it("no cambia nada para quien no es administrador", () => {
    expect(resolveSwitcherVariant("tutor", [], false)).toBe("invite");
  });
});
