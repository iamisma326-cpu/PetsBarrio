import { describe, expect, it } from "vitest";

import { createPetSchema, createVaccinationSchema } from "./pets";

describe("createPetSchema", () => {
  it("accepts a pet with optional birth date and health details", () => {
    expect(createPetSchema.safeParse({
      name: "Mora",
      speciesCode: "cat",
      breedCode: "cat-mixed",
      birthDate: "",
    }).success).toBe(true);
    expect(createPetSchema.safeParse({
      name: "Mora",
      speciesCode: "cat",
      breedCode: "cat-mixed",
      birthYear: 2022,
      weightKg: 4.25,
      allergies: "Al pollo",
      medicalConditions: "Ninguna",
      notes: "",
    }).success).toBe(true);
    expect(createPetSchema.safeParse({
      name: "Nube",
      speciesCode: "rabbit",
      breedCode: "rabbit-mixed",
      weightKg: 1.8,
    }).success).toBe(true);
  });

  it("rejects unsupported species, impossible weights and malformed dates", () => {
    expect(createPetSchema.safeParse({ name: "Mora", speciesCode: "dinosaur" }).success).toBe(false);
    expect(createPetSchema.safeParse({ name: "Mora", speciesCode: "cat", birthDate: "2020-02-31" }).success).toBe(false);
    expect(createPetSchema.safeParse({
      name: "Mora",
      speciesCode: "cat",
      birthDate: "2020-02-01",
      birthYear: 2020,
    }).success).toBe(false);
    expect(createPetSchema.safeParse({
      name: "Mora",
      speciesCode: "cat",
      breedCode: "cat-mixed",
      weightKg: 0,
    }).success).toBe(false);
    expect(createPetSchema.safeParse({
      name: "Mora",
      speciesCode: "cat",
      breedCode: "cat-mixed",
      weightKg: 250,
    }).success).toBe(false);
  });
});

describe("createVaccinationSchema", () => {
  it("requires a real calendar date and a vaccine catalog code", () => {
    expect(createVaccinationSchema.safeParse({ vaccineCode: "rabies", administeredOn: "2026-02-28" }).success).toBe(true);
    expect(createVaccinationSchema.safeParse({ vaccineCode: "", administeredOn: "not-a-date" }).success).toBe(false);
  });
});
