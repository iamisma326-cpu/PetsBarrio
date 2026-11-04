import { describe, expect, it } from "vitest";

import { createPetSchema, createVaccinationSchema } from "./pets";

describe("createPetSchema", () => {
  it("accepts a pet with optional birth date", () => {
    expect(createPetSchema.safeParse({ name: "Mora", speciesCode: "cat", birthDate: "" }).success).toBe(true);
  });

  it("rejects unsupported species and malformed dates", () => {
    expect(createPetSchema.safeParse({ name: "Mora", speciesCode: "rabbit" }).success).toBe(false);
    expect(createPetSchema.safeParse({ name: "Mora", speciesCode: "cat", birthDate: "2020-02-31" }).success).toBe(false);
  });
});

describe("createVaccinationSchema", () => {
  it("requires a real calendar date and a vaccine catalog code", () => {
    expect(createVaccinationSchema.safeParse({ vaccineCode: "rabies", administeredOn: "2026-02-28" }).success).toBe(true);
    expect(createVaccinationSchema.safeParse({ vaccineCode: "", administeredOn: "not-a-date" }).success).toBe(false);
  });
});
