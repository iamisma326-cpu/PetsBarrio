import { describe, expect, it } from "vitest";

import {
  createClinicOwnerSchema,
  createClinicPetSchema,
  registerPatientSchema,
} from "./clinic";

const owner = {
  givenNames: "Juan Carlos",
  paternalSurname: "Pérez",
  maternalSurname: "Gutiérrez",
  phone: "987111222",
};

const pet = { name: "Firulais", speciesCode: "dog" };

describe("createClinicOwnerSchema", () => {
  it("acepta un tutor con nombres y dos apellidos", () => {
    expect(createClinicOwnerSchema.safeParse(owner).success).toBe(true);
  });

  it("exige los dos apellidos", () => {
    expect(createClinicOwnerSchema.safeParse({ ...owner, paternalSurname: "" }).success).toBe(false);
    expect(createClinicOwnerSchema.safeParse({ ...owner, maternalSurname: "" }).success).toBe(false);
  });

  it("rechaza nombres sin letras", () => {
    expect(createClinicOwnerSchema.safeParse({ ...owner, givenNames: "123" }).success).toBe(false);
  });

  it("valida el formato del teléfono peruano", () => {
    expect(createClinicOwnerSchema.safeParse({ ...owner, phone: "123" }).success).toBe(false);
    expect(createClinicOwnerSchema.safeParse({ ...owner, phone: "01-4567890" }).success).toBe(true);
    expect(createClinicOwnerSchema.safeParse({ ...owner, phone: "+51 987 654 321" }).success).toBe(true);
  });
});

describe("createClinicPetSchema", () => {
  it("acepta una mascota mínima", () => {
    expect(createClinicPetSchema.safeParse(pet).success).toBe(true);
  });

  it("rechaza una fecha de nacimiento futura", () => {
    const future = new Date();
    future.setFullYear(future.getFullYear() + 1);
    expect(
      createClinicPetSchema.safeParse({ ...pet, birthDate: future.toISOString().slice(0, 10) })
        .success,
    ).toBe(false);
  });

  it("rechaza un peso negativo", () => {
    expect(createClinicPetSchema.safeParse({ ...pet, weightKg: -1 }).success).toBe(false);
  });
});

describe("registerPatientSchema", () => {
  it("acepta el camino de tutor ya registrado con petId", () => {
    expect(
      registerPatientSchema.safeParse({
        origin: "linked",
        petId: "3f0d8f1e-8b6a-4f4e-9a3d-2c1b0a9f8e7d",
      }).success,
    ).toBe(true);
  });

  it("rechaza el camino linked sin petId", () => {
    expect(registerPatientSchema.safeParse({ origin: "linked" }).success).toBe(false);
  });

  it("acepta crear tutor y mascota juntos", () => {
    expect(
      registerPatientSchema.safeParse({
        origin: "walk_in",
        ownerMode: "new",
        owner,
        pet,
      }).success,
    ).toBe(true);
  });

  it("rechaza walk_in sin datos del tutor", () => {
    expect(
      registerPatientSchema.safeParse({ origin: "walk_in", ownerMode: "new", pet }).success,
    ).toBe(false);
  });

  it("rechaza walk_in sin datos de la mascota", () => {
    expect(
      registerPatientSchema.safeParse({ origin: "walk_in", ownerMode: "new", owner }).success,
    ).toBe(false);
  });

  it("acepta reutilizar un tutor existente sin datos nuevos", () => {
    expect(
      registerPatientSchema.safeParse({
        origin: "walk_in",
        ownerMode: "existing",
        existingOwnerId: "3f0d8f1e-8b6a-4f4e-9a3d-2c1b0a9f8e7d",
        pet,
      }).success,
    ).toBe(true);
  });

  it("rechaza reutilizar un tutor sin indicar cuál", () => {
    expect(
      registerPatientSchema.safeParse({ origin: "walk_in", ownerMode: "existing", pet }).success,
    ).toBe(false);
  });
});
