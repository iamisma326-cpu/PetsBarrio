import { describe, expect, it } from "vitest";

import { getPetAgeLabel } from "./age";

describe("getPetAgeLabel", () => {
  const today = new Date(2026, 10, 3);

  it("calculates an age from an exact birth date", () => {
    expect(getPetAgeLabel({ birthDate: "2022-10-20" }, today)).toBe("4 años");
    expect(getPetAgeLabel({ birthDate: "2026-06-03" }, today)).toBe("5 meses");
  });

  it("marks an age derived from a birth year as approximate", () => {
    expect(getPetAgeLabel({ birthYear: 2023 }, today)).toBe("≈ 3 años");
    expect(getPetAgeLabel({ birthYear: 2026 }, today)).toBe("Menos de 1 año (aprox.)");
  });
});
