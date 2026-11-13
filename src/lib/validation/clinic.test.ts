import { describe, expect, it } from "vitest";

import {
  createClinicSchema,
  createClinicalEntrySchema,
  createServiceSchema,
  requestAppointmentSchema,
  updateAppointmentSchema,
} from "./clinic";

describe("createClinicSchema", () => {
  const base = {
    name: "Veterinaria San Martín",
    slug: "veterinaria-san-martin",
    ownerTitle: "Dra.",
    ownerGivenNames: "Ana María",
    ownerPaternalSurname: "Quispe",
    ownerMaternalSurname: "Ramos",
  };

  it("acepta una clínica válida y recorta espacios", () => {
    expect(
      createClinicSchema.safeParse({ ...base, name: "  Veterinaria San Martín  " }),
    ).toMatchObject({ success: true, data: { name: "Veterinaria San Martín" } });
  });

  it("rechaza un identificador con mayúsculas o espacios", () => {
    expect(createClinicSchema.safeParse({ ...base, slug: "Veterinaria San Martin" }).success).toBe(false);
    expect(createClinicSchema.safeParse({ ...base, slug: "vet_clinic" }).success).toBe(false);
  });

  it("rechaza un correo inválido pero acepta cadena vacía", () => {
    expect(createClinicSchema.safeParse({ ...base, email: "no-es-correo" }).success).toBe(false);
    expect(createClinicSchema.safeParse({ ...base, email: "" }).success).toBe(true);
  });

  it("exige apellido paterno y materno por separado", () => {
    expect(createClinicSchema.safeParse({ ...base, ownerPaternalSurname: "" }).success).toBe(false);
    expect(createClinicSchema.safeParse({ ...base, ownerMaternalSurname: "" }).success).toBe(false);
  });

  it("rechaza el nombre completo metido en los nombres", () => {
    // El segundo apellido sigue siendo obligatorio aunque los nombres traigan todo.
    expect(
      createClinicSchema.safeParse({
        ...base,
        ownerGivenNames: "Dra. Ana Quispe",
        ownerMaternalSurname: "",
      }).success,
    ).toBe(false);
  });
});

describe("requestAppointmentSchema", () => {
  const clinicId = "3f0d8f1e-8b6a-4f4e-9a3d-2c1b0a9f8e7d";
  const base = {
    clinicId,
    serviceType: "consulta" as const,
    reason: "Control anual de vacunas",
    scheduledFor: "2026-12-01T10:00:00-05:00",
  };

  it("acepta una solicitud completa", () => {
    expect(requestAppointmentSchema.safeParse(base).success).toBe(true);
  });

  it("rechaza un motivo demasiado corto", () => {
    expect(requestAppointmentSchema.safeParse({ ...base, reason: "ok" }).success).toBe(false);
  });

  it("rechaza una fecha no interpretable", () => {
    expect(requestAppointmentSchema.safeParse({ ...base, scheduledFor: "mañana" }).success).toBe(false);
  });

  it("rechaza un servicio fuera del catálogo", () => {
    expect(requestAppointmentSchema.safeParse({ ...base, serviceType: "baño" }).success).toBe(false);
  });
});

describe("updateAppointmentSchema", () => {
  it("no permite volver una cita a 'requested'", () => {
    expect(updateAppointmentSchema.safeParse({ status: "requested" }).success).toBe(false);
  });

  it("acepta los estados que maneja la clínica", () => {
    for (const status of ["confirmed", "completed", "cancelled", "no_show"]) {
      expect(updateAppointmentSchema.safeParse({ status }).success).toBe(true);
    }
  });
});

describe("createClinicalEntrySchema", () => {
  const base = {
    entryType: "consulta" as const,
    title: "Control anual",
    body: "Paciente estable, se recomienda volver en seis meses.",
  };

  it("acepta una atención con constantes opcionales", () => {
    expect(
      createClinicalEntrySchema.safeParse({ ...base, weightKg: 12.5, temperatureC: 38.4, heartRateBpm: 96 }),
    ).toMatchObject({ success: true });
  });

  it("rechaza un peso fuera de rango", () => {
    expect(createClinicalEntrySchema.safeParse({ ...base, weightKg: 500 }).success).toBe(false);
    expect(createClinicalEntrySchema.safeParse({ ...base, weightKg: 0 }).success).toBe(false);
  });

  it("rechaza una temperatura fisiológicamente imposible", () => {
    expect(createClinicalEntrySchema.safeParse({ ...base, temperatureC: 60 }).success).toBe(false);
  });

  it("exige un cuerpo con detalle suficiente", () => {
    expect(createClinicalEntrySchema.safeParse({ ...base, body: "bien" }).success).toBe(false);
  });
});

describe("createServiceSchema", () => {
  const base = { name: "Consulta general", category: "consulta" as const, priceCents: 6000, durationMinutes: 30 };

  it("acepta un servicio válido", () => {
    expect(createServiceSchema.safeParse(base).success).toBe(true);
  });

  it("rechaza precios negativos y precios no enteros", () => {
    expect(createServiceSchema.safeParse({ ...base, priceCents: -1 }).success).toBe(false);
    expect(createServiceSchema.safeParse({ ...base, priceCents: 10.5 }).success).toBe(false);
  });

  it("rechaza duraciones fuera del rango de agenda", () => {
    expect(createServiceSchema.safeParse({ ...base, durationMinutes: 5 }).success).toBe(false);
    expect(createServiceSchema.safeParse({ ...base, durationMinutes: 300 }).success).toBe(false);
  });
});
