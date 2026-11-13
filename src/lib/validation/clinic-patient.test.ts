import { describe, expect, it } from "vitest";

import {
  closeCashSessionSchema,
  createClinicOwnerSchema,
  createClinicPetSchema,
  createInvoiceSchema,
  createPrescriptionSchema,
  registerPatientSchema,
  voidInvoiceSchema,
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

describe("createPrescriptionSchema", () => {
  const item = { medicationName: "Amoxicilina", dose: "1 ml", frequency: "cada 12 horas" };

  it("acepta una receta con un medicamento", () => {
    expect(
      createPrescriptionSchema.safeParse({
        clinicalEntryId: "3f0d8f1e-8b6a-4f4e-9a3d-2c1b0a9f8e7d",
        items: [item],
      }).success,
    ).toBe(true);
  });

  it("rechaza una receta sin medicamentos", () => {
    // Una receta vacía es lo que el veterinario imprimiría por error.
    expect(
      createPrescriptionSchema.safeParse({
        clinicalEntryId: "3f0d8f1e-8b6a-4f4e-9a3d-2c1b0a9f8e7d",
        items: [],
      }).success,
    ).toBe(false);
  });

  it("exige la atención que origina la receta", () => {
    expect(createPrescriptionSchema.safeParse({ items: [item] }).success).toBe(false);
  });

  it("exige dosis y frecuencia", () => {
    expect(
      createPrescriptionSchema.safeParse({
        clinicalEntryId: "3f0d8f1e-8b6a-4f4e-9a3d-2c1b0a9f8e7d",
        items: [{ ...item, dose: "" }],
      }).success,
    ).toBe(false);
    expect(
      createPrescriptionSchema.safeParse({
        clinicalEntryId: "3f0d8f1e-8b6a-4f4e-9a3d-2c1b0a9f8e7d",
        items: [{ ...item, frequency: "" }],
      }).success,
    ).toBe(false);
  });

  it("rechaza un medicamento sin nombre", () => {
    expect(
      createPrescriptionSchema.safeParse({
        clinicalEntryId: "3f0d8f1e-8b6a-4f4e-9a3d-2c1b0a9f8e7d",
        items: [{ ...item, medicationName: "" }],
      }).success,
    ).toBe(false);
  });

  it("rechaza más de 20 medicamentos", () => {
    expect(
      createPrescriptionSchema.safeParse({
        clinicalEntryId: "3f0d8f1e-8b6a-4f4e-9a3d-2c1b0a9f8e7d",
        items: Array.from({ length: 21 }, () => item),
      }).success,
    ).toBe(false);
  });

  it("rechaza una duración fuera de rango", () => {
    const id = "3f0d8f1e-8b6a-4f4e-9a3d-2c1b0a9f8e7d";
    expect(
      createPrescriptionSchema.safeParse({
        clinicalEntryId: id,
        items: [{ ...item, durationDays: 0 }],
      }).success,
    ).toBe(false);
    expect(
      createPrescriptionSchema.safeParse({
        clinicalEntryId: id,
        items: [{ ...item, durationDays: 400 }],
      }).success,
    ).toBe(false);
  });
});

describe("createInvoiceSchema", () => {
  const line = { description: "Consulta general", quantity: 1, unitPriceCents: 5000 };

  it("acepta un cobro en efectivo", () => {
    expect(
      createInvoiceSchema.safeParse({ lines: [line], paymentMethod: "efectivo" }).success,
    ).toBe(true);
  });

  it("rechaza un cobro sin líneas", () => {
    expect(
      createInvoiceSchema.safeParse({ lines: [], paymentMethod: "efectivo" }).success,
    ).toBe(false);
  });

  it("rechaza un método de pago inventado", () => {
    expect(
      createInvoiceSchema.safeParse({ lines: [line], paymentMethod: "bitcoin" }).success,
    ).toBe(false);
  });

  it("rechaza cantidad cero o precio negativo", () => {
    expect(
      createInvoiceSchema.safeParse({
        lines: [{ ...line, quantity: 0 }],
        paymentMethod: "efectivo",
      }).success,
    ).toBe(false);
    expect(
      createInvoiceSchema.safeParse({
        lines: [{ ...line, unitPriceCents: -100 }],
        paymentMethod: "efectivo",
      }).success,
    ).toBe(false);
  });
});

describe("closeCashSessionSchema", () => {
  it("acepta un monto contado", () => {
    expect(closeCashSessionSchema.safeParse({ countedCents: 12000 }).success).toBe(true);
  });

  it("rechaza un monto negativo", () => {
    expect(closeCashSessionSchema.safeParse({ countedCents: -1 }).success).toBe(false);
  });
});

describe("voidInvoiceSchema", () => {
  it("exige un motivo de anulación", () => {
    expect(voidInvoiceSchema.safeParse({ reason: "" }).success).toBe(false);
    expect(voidInvoiceSchema.safeParse({ reason: "ok" }).success).toBe(false);
    expect(voidInvoiceSchema.safeParse({ reason: "Cobro duplicado" }).success).toBe(true);
  });
});
