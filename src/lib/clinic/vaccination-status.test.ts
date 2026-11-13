import { describe, expect, it } from "vitest";

import { vaccinationStatus } from "./vaccination-status";

describe("vaccinationStatus", () => {
  const NOW = new Date("2026-06-15T18:00:00Z");

  it("una vacuna sin fecha de refuerzo no se considera vencida", () => {
    expect(vaccinationStatus(null, NOW)).toBe("sin_refuerzo");
  });

  it("marca vencida la fecha que ya pasó", () => {
    expect(vaccinationStatus("2026-06-14", NOW)).toBe("vencida");
  });

  it("el mismo día del refuerzo todavía está a tiempo", () => {
    expect(vaccinationStatus("2026-06-15", NOW)).toBe("por_vencer");
  });

  it("avisa cuando el refuerzo cae dentro de 30 días", () => {
    expect(vaccinationStatus("2026-07-10", NOW)).toBe("por_vencer");
    expect(vaccinationStatus("2026-07-15", NOW)).toBe("por_vencer");
  });

  it("más allá de 30 días está al día", () => {
    expect(vaccinationStatus("2026-07-16", NOW)).toBe("al_dia");
    expect(vaccinationStatus("2027-01-01", NOW)).toBe("al_dia");
  });
});
