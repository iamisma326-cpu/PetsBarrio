import { describe, expect, it } from "vitest";

import { buildTimeline, overdueVaccinations } from "./timeline";

const BASE = {
  clinicId: "c1",
  petId: "p1",
};

const entry = (over: Partial<Parameters<typeof buildTimeline>[0]["entries"][number]> = {}) => ({
  id: "e1",
  entryType: "consulta",
  title: "Control anual",
  body: "Sin novedades",
  diagnosis: null as string | null,
  treatment: null as string | null,
  weightKg: null as string | null,
  createdAt: "2026-06-15T15:00:00.000Z",
  authorName: "Dra. Camila",
  ...over,
});

const vaccination = (
  over: Partial<Parameters<typeof buildTimeline>[0]["vaccinations"][number]> = {},
) => ({
  id: "v1",
  vaccineName: "Antirrábica",
  administeredOn: "2026-03-04",
  nextDueOn: null as string | null,
  ...over,
});

const prescription = (
  over: Partial<Parameters<typeof buildTimeline>[0]["prescriptions"][number]> = {},
) => ({
  id: "r1",
  createdAt: "2026-06-15T15:05:00.000Z",
  prescribedByName: "Dra. Camila",
  items: [{ medicationName: "Meloxicam", dose: "0.1 mg/kg" }],
  ...over,
});

describe("buildTimeline", () => {
  it("mezcla atenciones, vacunas y recetas en una sola línea", () => {
    const events = buildTimeline({
      ...BASE,
      entries: [entry()],
      vaccinations: [vaccination()],
      prescriptions: [prescription()],
    });

    expect(events.map((event) => event.kind)).toContain("consulta");
    expect(events.map((event) => event.kind)).toContain("vacuna");
    expect(events.map((event) => event.kind)).toContain("receta");
    expect(events).toHaveLength(3);
  });

  it("ordena de lo más reciente a lo más antiguo", () => {
    const events = buildTimeline({
      ...BASE,
      entries: [entry({ createdAt: "2026-06-15T15:00:00.000Z" })],
      vaccinations: [vaccination({ administeredOn: "2026-03-04" })],
      prescriptions: [prescription({ createdAt: "2026-07-01T10:00:00.000Z" })],
    });

    expect(events[0].kind).toBe("receta");
    expect(events[1].kind).toBe("consulta");
    expect(events[2].kind).toBe("vacuna");
  });

  it("una vacuna sin hora se ubica al mediodía de Lima, no a medianoche UTC", () => {
    // Compararla a medianoche UTC la adelantaría 5 horas y podría colocarla
    // antes de una consulta del día anterior.
    const events = buildTimeline({
      ...BASE,
      entries: [entry({ createdAt: "2026-03-04T02:00:00.000Z" })],
      vaccinations: [vaccination({ administeredOn: "2026-03-04" })],
      prescriptions: [],
    });

    // La vacuna (12:00 en Lima = 17:00 UTC) va después de la consulta (02:00 UTC).
    expect(events[0].kind).toBe("vacuna");
  });

  it("empates de fecha salen siempre en el mismo orden", () => {
    const at = "2026-06-15T15:00:00.000Z";
    const first = buildTimeline({
      ...BASE,
      entries: [entry({ id: "b", createdAt: at })],
      vaccinations: [],
      prescriptions: [],
    });
    const withTwo = buildTimeline({
      ...BASE,
      entries: [entry({ id: "b", createdAt: at }), entry({ id: "a", createdAt: at })],
      vaccinations: [],
      prescriptions: [],
    });

    expect(withTwo.map((event) => event.id)).toEqual(["entry-a", "entry-b"]);
    expect(first.map((event) => event.id)).toEqual(["entry-b"]);
  });

  it("la receta enlaza a su pantalla de impresión", () => {
    const [event] = buildTimeline({
      ...BASE,
      entries: [],
      vaccinations: [],
      prescriptions: [prescription()],
    });

    expect(event.href).toBe("/clinica/c1/recetas/r1");
    expect(event.title).toBe("Meloxicam");
  });

  it("una receta con varios medicamentos lo resume en el detalle", () => {
    const [event] = buildTimeline({
      ...BASE,
      entries: [],
      vaccinations: [],
      prescriptions: [
        prescription({
          items: [
            { medicationName: "Meloxicam", dose: "1" },
            { medicationName: "Amoxicilina", dose: "2" },
          ],
        }),
      ],
    });

    expect(event.title).toBe("Meloxicam, Amoxicilina");
    expect(event.detail).toBe("2 medicamentos");
  });

  it("sin datos no inventa eventos", () => {
    expect(buildTimeline({ ...BASE, entries: [], vaccinations: [], prescriptions: [] })).toEqual([]);
  });
});

describe("overdueVaccinations", () => {
  const NOW = new Date("2026-06-15T18:00:00Z");

  it("detecta la vacuna cuya próxima dosis ya pasó", () => {
    const overdue = overdueVaccinations(
      [{ id: "v1", vaccineName: "Antirrábica", nextDueOn: "2026-05-01" }],
      NOW,
    );

    expect(overdue).toHaveLength(1);
    expect(overdue[0].vaccineName).toBe("Antirrábica");
    expect(overdue[0].daysLate).toBe(45);
  });

  it("no marca la que vence hoy ni la futura", () => {
    const overdue = overdueVaccinations(
      [
        { id: "v1", vaccineName: "Hoy", nextDueOn: "2026-06-15" },
        { id: "v2", vaccineName: "Futura", nextDueOn: "2026-12-01" },
      ],
      NOW,
    );

    expect(overdue).toHaveLength(0);
  });

  it("ignora las vacunas sin fecha de refuerzo", () => {
    expect(
      overdueVaccinations([{ id: "v1", vaccineName: "Única", nextDueOn: null }], NOW),
    ).toEqual([]);
  });

  it("ordena la más atrasada primero", () => {
    const overdue = overdueVaccinations(
      [
        { id: "v1", vaccineName: "Reciente", nextDueOn: "2026-06-01" },
        { id: "v2", vaccineName: "Antigua", nextDueOn: "2026-01-01" },
      ],
      NOW,
    );

    expect(overdue.map((v) => v.vaccineName)).toEqual(["Antigua", "Reciente"]);
  });
});
