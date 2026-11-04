import { describe, expect, it } from "vitest";

import { lostFoundMessageSchema, lostFoundReportSchema } from "./lost-found";

describe("lostFoundReportSchema", () => {
  const report = {
    reportType: "lost",
    speciesCode: "dog",
    petName: "Mora",
    description: "Perra mediana, pelaje marrón y collar rojo.",
    region: "Lima",
    district: "Jesús María",
    lastSeenOn: "2026-11-02",
  };

  it("accepts a complete report and trims free-text fields", () => {
    expect(lostFoundReportSchema.safeParse({ ...report, district: " Jesús María " })).toMatchObject({
      success: true,
      data: { district: "Jesús María" },
    });
  });

  it("rejects incomplete descriptions and invalid report types, and accepts valid ISO dates", () => {
    expect(lostFoundReportSchema.safeParse({ ...report, description: "Ayuda" }).success).toBe(false);
    expect(lostFoundReportSchema.safeParse({ ...report, reportType: "adoption" }).success).toBe(false);
    expect(lostFoundReportSchema.safeParse({ ...report, lastSeenOn: "2026-11-04" }).success).toBe(true);
  });
});

describe("lostFoundMessageSchema", () => {
  it("requires a non-empty private message and caps its length", () => {
    expect(lostFoundMessageSchema.safeParse({ body: "Vi una mascota parecida." }).success).toBe(true);
    expect(lostFoundMessageSchema.safeParse({ body: " " }).success).toBe(false);
    expect(lostFoundMessageSchema.safeParse({ body: "m".repeat(1001) }).success).toBe(false);
  });
});
