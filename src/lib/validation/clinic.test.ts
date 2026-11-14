import { describe, expect, it } from "vitest";

import {
  adjustStockSchema,
  createClinicSchema,
  createProductSchema,
  createClinicalEntrySchema,
  createServiceSchema,
  hasClinicalContent,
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

  it("acepta una consulta escrita solo en apartados del SOAP", () => {
    // El cuerpo dejó de ser obligatorio: el contenido de una consulta vive en
    // el SOAP y exigir las dos cosas obligaría a escribirlo dos veces.
    const { body: _body, ...sinCuerpo } = base;
    expect(
      createClinicalEntrySchema.safeParse({
        ...sinCuerpo,
        subjective: "Vómitos de dos días.",
        assessment: "Gastroenteritis.",
      }).success,
    ).toBe(true);
  });

  it("acepta una atención sin SOAP cuando hay nota libre", () => {
    const { body: _body, ...sinCuerpo } = base;
    expect(createClinicalEntrySchema.safeParse({ ...sinCuerpo, body: "Baño medicado." }).success).toBe(true);
  });

  it("rechaza una atención sin ningún contenido", () => {
    // Zod no puede comprobarlo porque cada apartado es opcional por separado;
    // la regla vive en `hasClinicalContent` y la aplica la ruta.
    const { body: _body, ...sinCuerpo } = base;
    expect(hasClinicalContent(createClinicalEntrySchema.parse(sinCuerpo))).toBe(false);
  });

  it("considera contenido clínico cualquier apartado del SOAP", () => {
    expect(hasClinicalContent({ objective: "Peso 12,4 kg." })).toBe(true);
    expect(hasClinicalContent({ planNotes: "Repetir en un mes." })).toBe(true);
    expect(hasClinicalContent({ body: "Observación." })).toBe(true);
    expect(hasClinicalContent({ subjective: "   " })).toBe(false);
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

describe("createProductSchema", () => {
  const valid = {
    name: "Vacuna antirrábica",
    category: "vacuna" as const,
    unit: "dosis",
    priceCents: 3500,
    costCents: 1800,
    stockMin: 5,
    initialStock: 10,
  };

  it("acepta un producto correcto", () => {
    expect(createProductSchema.safeParse(valid).success).toBe(true);
  });

  it("exige un nombre con letras", () => {
    expect(createProductSchema.safeParse({ ...valid, name: "12" }).success).toBe(false);
    expect(createProductSchema.safeParse({ ...valid, name: "" }).success).toBe(false);
  });

  it("rechaza categorías fuera del catálogo", () => {
    expect(createProductSchema.safeParse({ ...valid, category: "droga" }).success).toBe(false);
  });

  it("no admite precios ni costos negativos", () => {
    expect(createProductSchema.safeParse({ ...valid, priceCents: -100 }).success).toBe(false);
    expect(createProductSchema.safeParse({ ...valid, costCents: -100 }).success).toBe(false);
  });

  it("no admite stock negativo", () => {
    expect(createProductSchema.safeParse({ ...valid, stockMin: -1 }).success).toBe(false);
    expect(createProductSchema.safeParse({ ...valid, initialStock: -1 }).success).toBe(false);
  });

  it("valida el formato de la fecha de vencimiento", () => {
    expect(createProductSchema.safeParse({ ...valid, expiresOn: "2027-01-31" }).success).toBe(true);
    expect(createProductSchema.safeParse({ ...valid, expiresOn: "31/01/2027" }).success).toBe(false);
  });
});

describe("adjustStockSchema", () => {
  const valid = {
    productId: "11111111-1111-4111-8111-111111111111",
    reason: "compra" as const,
    delta: 10,
  };

  it("acepta un ajuste correcto", () => {
    expect(adjustStockSchema.safeParse(valid).success).toBe(true);
  });

  it("rechaza cantidad cero", () => {
    const result = adjustStockSchema.safeParse({ ...valid, delta: 0 });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain("cero");
  });

  it("rechaza cantidades decimales", () => {
    expect(adjustStockSchema.safeParse({ ...valid, delta: 1.5 }).success).toBe(false);
  });

  it("no permite usar 'venta' como motivo de ajuste manual", () => {
    // La venta solo la genera el cobro, nunca un ajuste a mano.
    expect(adjustStockSchema.safeParse({ ...valid, reason: "venta" }).success).toBe(false);
  });

  it("exige un producto válido", () => {
    expect(adjustStockSchema.safeParse({ ...valid, productId: "no-uuid" }).success).toBe(false);
  });
});
