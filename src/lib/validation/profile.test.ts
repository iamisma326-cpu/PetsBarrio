import { describe, expect, it } from "vitest";

import { saveProfileSchema } from "./profile";

describe("saveProfileSchema", () => {
  it("accepts separate given names and surnames", () => {
    expect(
      saveProfileSchema.safeParse({
        givenNames: "  Ismael Carlos ",
        surnames: "Pérez García",
      }),
    ).toMatchObject({
      success: true,
      data: { givenNames: "Ismael Carlos", surnames: "Pérez García" },
    });
  });

  it("requires both fields and enforces their maximum length", () => {
    expect(saveProfileSchema.safeParse({ givenNames: "", surnames: "Pérez" }).success).toBe(false);
    expect(saveProfileSchema.safeParse({ givenNames: "Ismael", surnames: "" }).success).toBe(false);
    expect(saveProfileSchema.safeParse({ givenNames: "I".repeat(121), surnames: "Pérez" }).success).toBe(false);
  });
});
