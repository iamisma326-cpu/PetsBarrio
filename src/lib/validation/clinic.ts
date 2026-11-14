import { z } from "zod";

import { normalizePhone } from "../identity/phone";

const trimmed = (max: number) => z.string().trim().max(max);

/**
 * Nombre obligatorio: además de la longitud, exige al menos una letra.
 * Sin esto, "123" pasaría como nombre de una persona.
 */
const personNameField = (max: number, message: string) =>
  z
    .string()
    .trim()
    .min(2, message)
    .max(max, `Usa como máximo ${max} caracteres.`)
    .refine((value) => /\p{L}/u.test(value), "El nombre debe contener letras.");

export const clinicSlugSchema = z
  .string()
  .trim()
  .min(3, "El identificador debe tener al menos 3 caracteres.")
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Usa minúsculas, números y guiones.");

export const createClinicSchema = z.object({
  name: trimmed(120).min(2, "Escribe el nombre de la clínica."),
  slug: clinicSlugSchema,
  phone: trimmed(30).optional(),
  email: z.union([z.literal(""), z.string().trim().email("Revisa el correo.")]).optional(),
  address: trimmed(240).optional(),
  district: trimmed(100).optional(),
  city: trimmed(100).optional(),
  description: trimmed(600).optional(),
  // El nombre del dueño ya no es un campo libre: nombres y dos apellidos.
  ownerTitle: trimmed(12).optional(),
  ownerGivenNames: trimmed(120).min(2, "Escribe tus nombres."),
  ownerPaternalSurname: trimmed(60).min(2, "Escribe tu apellido paterno."),
  ownerMaternalSurname: trimmed(60).min(2, "Escribe tu apellido materno."),
  licenseNumber: trimmed(40).optional(),
});

export const updateClinicSchema = z.object({
  name: trimmed(120).min(2).optional(),
  phone: trimmed(30).optional(),
  email: z.union([z.literal(""), z.string().trim().email("Revisa el correo.")]).optional(),
  address: trimmed(240).optional(),
  district: trimmed(100).optional(),
  city: trimmed(100).optional(),
  description: trimmed(600).optional(),
  isPublished: z.boolean().optional(),
  acceptedWalkIns: z.boolean().optional(),
  // 0 = sin configurar (no se avisa de excesos). Se pone un tope alto para
  // que un 0 de más no genere un número absurdo de jaulas.
  hotelCages: z.number().int().min(0, "El número de jaulas no puede ser negativo.").max(200).optional(),
});

export const clinicRoleSchema = z.enum(["owner", "vet", "assistant", "reception"]);

/**
 * Invitación de personal. El nombre ya NO es un campo libre: se compone de
 * nombres y apellidos separados, con dos apellidos obligatorios.
 */
export const inviteMemberSchema = z.object({
  userId: z.string().trim().min(1, "Indica el identificador de la cuenta.").max(200),
  role: clinicRoleSchema,
  title: trimmed(12).optional(),
  givenNames: trimmed(120).min(2, "Escribe los nombres del miembro."),
  paternalSurname: trimmed(60).min(2, "Escribe el apellido paterno."),
  maternalSurname: trimmed(60).min(2, "Escribe el apellido materno."),
  licenseNumber: trimmed(40).optional(),
});

export const updateMemberSchema = z.object({
  role: clinicRoleSchema.optional(),
  title: trimmed(12).optional(),
  givenNames: trimmed(120).min(2).optional(),
  paternalSurname: trimmed(60).min(2).optional(),
  maternalSurname: trimmed(60).min(2).optional(),
  licenseNumber: trimmed(40).optional(),
  isActive: z.boolean().optional(),
});

export const serviceCategorySchema = z.enum([
  "consulta",
  "vacunacion",
  "desparasitacion",
  "cirugia",
  "estetica",
  "laboratorio",
  "otro",
]);

export const createServiceSchema = z.object({
  name: trimmed(120).min(2, "Escribe el nombre del servicio."),
  category: serviceCategorySchema,
  priceCents: z.number().int().min(0, "El precio no puede ser negativo.").max(100_000_00),
  durationMinutes: z.number().int().min(10).max(240),
});

export const updateServiceSchema = z.object({
  name: trimmed(120).min(2).optional(),
  category: serviceCategorySchema.optional(),
  priceCents: z.number().int().min(0).max(100_000_00).optional(),
  durationMinutes: z.number().int().min(10).max(240).optional(),
  isActive: z.boolean().optional(),
});

export const appointmentServiceTypeSchema = z.enum([
  "consulta",
  "vacunacion",
  "desparasitacion",
  "cirugia",
  "estetica",
  "control",
  "otro",
]);

/** El tutor solicita una cita en una clínica pública. */
export const requestAppointmentSchema = z.object({
  clinicId: z.string().uuid("Clínica no válida."),
  petId: z.string().uuid("Selecciona una mascota.").optional(),
  serviceType: appointmentServiceTypeSchema,
  reason: trimmed(400).min(5, "Cuéntanos brevemente el motivo."),
  ownerNotes: trimmed(600).optional(),
  scheduledFor: z
    .string()
    .trim()
    .refine((value) => !Number.isNaN(Date.parse(value)), "Indica una fecha y hora válidas."),
});

/** La clínica cambia el estado de una cita. */
export const updateAppointmentSchema = z.object({
  status: z.enum(["confirmed", "completed", "cancelled", "no_show"]),
  assignedMemberId: z.string().uuid().optional(),
  clinicNotes: trimmed(600).optional(),
  cancelReason: trimmed(300).optional(),
});

/**
 * Una línea del plan de tratamiento.
 *
 * Solo `item` es obligatorio: en la consulta real el veterinario escribe
 * "Meloxicam" y agrega dosis y frecuencia si le da tiempo. Exigir los cuatro
 * campos haría que el plan se abandonara a la segunda línea.
 */
export const clinicalPlanLineSchema = z.object({
  item: trimmed(160).min(2, "Escribe qué se administra."),
  dose: trimmed(80).optional(),
  frequency: trimmed(80).optional(),
  durationDays: z.number().int().min(1).max(365).optional(),
  instructions: trimmed(400).optional(),
});

export const createClinicalEntrySchema = z.object({
  entryType: z.enum([
    "consulta",
    "control",
    "vacunacion",
    "desparasitacion",
    "cirugia",
    "estetica",
    "nota",
    "laboratorio",
  ]),
  title: trimmed(160).min(3, "Escribe un título para la atención."),
  /**
   * Nota libre. Deja de ser obligatoria para las consultas: ahí el contenido
   * va en el SOAP, y exigir las dos cosas obligaría al veterinario a escribir
   * lo mismo dos veces.
   */
  body: trimmed(4000).optional(),
  /**
   * SOAP de la consulta.
   *
   * Los cuatro son opcionales por separado: hay consultas que solo tienen
   * objetivo (un control de peso) y otras que solo tienen plan (repetir un
   * tratamiento). Exigir los cuatro llenaría la ficha de texto de relleno.
   * Lo que sí se exige es que haya algo: eso lo comprueba `hasClinicalContent`
   * abajo, porque Zod no ve los cuatro campos a la vez en un objeto parcial.
   */
  subjective: trimmed(2000).optional(),
  objective: trimmed(2000).optional(),
  assessment: trimmed(2000).optional(),
  /**
   * Apartado P del SOAP: qué se va a hacer.
   *
   * Se llama `planNotes` y no `plan` porque `plan` ya es la lista
   * estructurada de líneas de tratamiento (fármaco, dosis, frecuencia). Son
   * dos cosas distintas: el apartado es el razonamiento escrito, las líneas
   * son lo que se imprime y se cruza con la receta.
   */
  planNotes: trimmed(2000).optional(),
  weightKg: z.number().positive().max(200).optional(),
  temperatureC: z.number().min(20).max(50).optional(),
  heartRateBpm: z.number().int().min(20).max(400).optional(),
  respiratoryRateRpm: z.number().int().min(4).max(240).optional(),
  diagnosis: trimmed(1000).optional(),
  treatment: trimmed(1000).optional(),
  /**
   * Campos propios de un control: distinguen una revisión posterior de una
   * consulta nueva. Solo tienen sentido con `entryType: "control"`, pero no se
   * exige la condición aquí para no romper ediciones parciales.
   */
  controlReason: trimmed(300).optional(),
  detailedAnamnesis: trimmed(2000).optional(),
  examsRequested: trimmed(1000).optional(),
  previousEntryId: z.string().uuid().optional(),
  /**
   * Plan de tratamiento como líneas.
   *
   * `treatment` sigue existiendo para el texto libre, pero el plan
   * estructurado es lo que después se imprime y se cruza con la receta.
   */
  plan: z.array(clinicalPlanLineSchema).max(30, "Un plan no puede tener más de 30 líneas.").optional(),
  followUpOn: z.union([z.literal(""), z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional(),
  appointmentId: z.string().uuid().optional(),
});

/**
 * ¿La atención tiene contenido clínico en algún sitio?
 *
 * Es la condición que antes cumplía `body` con su mínimo de caracteres. Ahora
 * el contenido puede estar repartido entre el SOAP y la nota, así que la
 * comprobación se hace sobre el conjunto y no sobre un campo.
 */
export function hasClinicalContent(entry: {
  body?: string;
  subjective?: string;
  objective?: string;
  assessment?: string;
  planNotes?: string;
  diagnosis?: string;
  treatment?: string;
}): boolean {
  return Boolean(
    entry.body?.trim() ||
      entry.subjective?.trim() ||
      entry.objective?.trim() ||
      entry.assessment?.trim() ||
      entry.planNotes?.trim() ||
      entry.diagnosis?.trim() ||
      entry.treatment?.trim(),
  );
}

/** Cómo llega el paciente a la clínica. */
export const PATIENT_ORIGINS = ["linked", "walk_in"] as const;

/**
 * Registro de un tutor que todavía no tiene cuenta en VetBarrio.
 * Nombres y apellidos van separados; el teléfono se guarda descompuesto.
 */
export const createClinicOwnerSchema = z.object({
  title: trimmed(12).optional(),
  givenNames: personNameField(120, "Escribe los nombres del tutor."),
  paternalSurname: personNameField(60, "Escribe el apellido paterno del tutor."),
  maternalSurname: personNameField(60, "Escribe el apellido materno del tutor."),
  // Se valida el formato peruano: 9 dígitos para celular, 6-8 para fijo.
  phone: trimmed(20).refine(
    (value) => normalizePhone(value) !== null,
    "El teléfono no parece válido. Usa un celular de 9 dígitos o un fijo con código de área.",
  ),
  email: z.union([z.literal(""), z.string().trim().email("Revisa el correo.")]).optional(),
  address: trimmed(240).optional(),
  district: trimmed(100).optional(),
  notes: trimmed(600).optional(),
});

/**
 * Edición de un tutor existente.
 *
 * Reutiliza las reglas del alta para no tener dos definiciones de "teléfono
 * válido" que se desincronicen.
 */
export const updateClinicOwnerSchema = createClinicOwnerSchema;

/** Datos de la mascota cuando se crea desde la clínica. */
export const createClinicPetSchema = z.object({
  name: trimmed(80).min(2, "Escribe el nombre de la mascota."),
  speciesCode: trimmed(24).min(2, "Selecciona la especie."),
  breedCode: trimmed(48).optional(),
  birthDate: z
    .string()
    .trim()
    .optional()
    .refine(
      (value) => !value || (!Number.isNaN(Date.parse(value)) && value <= new Date().toISOString().slice(0, 10)),
      "La fecha de nacimiento no puede ser futura.",
    ),
  birthYear: z.number().int().min(1990).max(2100).optional(),
  weightKg: z.number().min(0).max(200).optional(),
  allergies: trimmed(600).optional(),
  medicalConditions: trimmed(600).optional(),
});

/**
 * Registro de paciente en la clínica. Dos caminos:
 *
 *  1. `linked`  — el tutor ya tiene cuenta y su mascota existe: se vincula por
 *     `petId`. Es el flujo que ya existía.
 *  2. `walk_in` — el tutor NO tiene cuenta: se crean tutor y mascota en una
 *     sola operación. Es el caso más común en el mostrador.
 *
 * `ownerMode` decide si se reutiliza un tutor existente de la clínica
 * (`existingOwnerId`) o se crea uno nuevo (`owner`).
 */
export const registerPatientSchema = z
  .object({
    origin: z.enum(PATIENT_ORIGINS).default("linked"),
    // Camino `linked`
    petId: z.string().uuid().optional(),
    // Camino `walk_in`
    ownerMode: z.enum(["existing", "new"]).optional(),
    existingOwnerId: z.string().uuid().optional(),
    owner: createClinicOwnerSchema.optional(),
    pet: createClinicPetSchema.optional(),
    // Comunes
    fileNumber: trimmed(24).optional(),
    chronicNotes: trimmed(1000).optional(),
    primaryVetMemberId: z.string().uuid().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.origin === "linked") {
      if (!value.petId) {
        ctx.addIssue({
          code: "custom",
          path: ["petId"],
          message: "Selecciona la mascota del tutor.",
        });
      }
      return;
    }

    // walk_in: hay que saber a quién pertenece la mascota.
    if (value.ownerMode === "existing" && !value.existingOwnerId) {
      ctx.addIssue({
        code: "custom",
        path: ["existingOwnerId"],
        message: "Selecciona al tutor.",
      });
    }

    if (value.ownerMode !== "existing" && !value.owner) {
      ctx.addIssue({
        code: "custom",
        path: ["owner"],
        message: "Escribe los datos del tutor.",
      });
    }

    if (!value.pet) {
      ctx.addIssue({
        code: "custom",
        path: ["pet"],
        message: "Escribe los datos de la mascota.",
      });
    }
  });

/** Vincula un tutor de clínica con una cuenta de VetBarrio. */
export const linkClinicOwnerSchema = z.object({
  linkedUserId: z.string().trim().min(1, "Indica la cuenta.").max(200),
});

export const createInvoiceLineSchema = z.object({
  description: trimmed(200).min(2, "Describe el cobro."),
  quantity: z.number().int().min(1).max(100),
  unitPriceCents: z.number().int().min(0).max(100_000_00),
  appointmentId: z.string().uuid().optional(),
  petId: z.string().uuid().optional(),
  serviceId: z.string().uuid().optional(),
});

// ---------------------------------------------------------------------------
// Egresos de caja
// ---------------------------------------------------------------------------

/**
 * Un egreso de caja.
 *
 * El monto llega en céntimos para no arrastrar errores de coma flotante, y
 * se exige positivo: un egreso de cero no es un egreso, y uno negativo sería
 * un cobro disfrazado.
 */
export const recordExpenseSchema = z.object({
  amountCents: z.number().int().min(1, "El monto debe ser mayor a cero.").max(10_000_000),
  paymentMethod: z.enum(["efectivo", "tarjeta", "yape", "plin", "transferencia"]),
  reason: z.enum(["proveedor", "insumo", "servicio", "planilla", "deposito", "otro"]),
  description: trimmed(240).min(3, "Describe en qué se gastó."),
  notes: trimmed(600).optional(),
});

/**
 * Un lote de producto.
 *
 * El código es obligatorio porque es lo que permite rastrear una vacuna hasta
 * el fabricante si aparece un problema. La fecha puede faltar (algunos
 * insumos no vencen), pero si viene debe ser una fecha real.
 */
export const createBatchSchema = z.object({
  lotCode: trimmed(60).min(1, "Escribe el código del lote."),
  expiresOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa una fecha válida.")
    .nullish(),
  notes: trimmed(240).optional(),
});

export type CreateClinicInput = z.infer<typeof createClinicSchema>;
export type RequestAppointmentInput = z.infer<typeof requestAppointmentSchema>;
export type CreateClinicalEntryInput = z.infer<typeof createClinicalEntrySchema>;

// ---------------------------------------------------------------------------
// Recetas
// ---------------------------------------------------------------------------

/** Un medicamento de la receta. */
export const prescriptionItemSchema = z.object({
  medicationName: personNameField(160, "Escribe el nombre del medicamento."),
  presentation: trimmed(120).optional(),
  dose: trimmed(80).min(1, "Escribe la dosis (por ejemplo: 1 tableta)."),
  frequency: trimmed(80).min(1, "Escribe la frecuencia (por ejemplo: cada 8 horas)."),
  durationDays: z.number().int().min(1).max(365).optional(),
  quantity: trimmed(40).optional(),
  notes: trimmed(400).optional(),
});

/**
 * Receta completa.
 *
 * Exige al menos un medicamento: una receta vacía no tiene sentido clínico y
 * es lo que un veterinario imprimiría por error.
 *
 * `clinicalEntryId` es obligatorio porque la receta debe quedar atada a la
 * atención que la originó; si no, no hay forma de auditar quién la emitió ni
 * por qué.
 */
export const createPrescriptionSchema = z.object({
  clinicalEntryId: z.string().uuid("Selecciona la atención que origina la receta."),
  instructions: trimmed(1000).optional(),
  validUntil: z
    .string()
    .trim()
    .optional()
    .refine(
      (value) => !value || !Number.isNaN(Date.parse(value)),
      "Revisa la fecha de vigencia.",
    ),
  items: z
    .array(prescriptionItemSchema)
    .min(1, "Agrega al menos un medicamento.")
    .max(20, "Una receta no puede tener más de 20 medicamentos."),
});

export const COMMON_FREQUENCIES = [
  "cada 8 horas",
  "cada 12 horas",
  "cada 24 horas",
  "cada 48 horas",
  "cada 6 horas",
  "una vez al día",
  "dos veces al día",
  "tres veces al día",
] as const;

export type CreatePrescriptionInput = z.infer<typeof createPrescriptionSchema>;
export type PrescriptionItemInput = z.infer<typeof prescriptionItemSchema>;

// ---------------------------------------------------------------------------
// Caja
// ---------------------------------------------------------------------------

/** Una línea del comprobante: servicio cobrado. */
export const PAYMENT_METHOD_VALUES = [
  "efectivo",
  "tarjeta",
  "yape",
  "plin",
  "transferencia",
] as const;

/** Una línea del comprobante: servicio cobrado o producto del inventario. */
export const invoiceLineInputSchema = z.object({
  description: personNameField(200, "Describe qué se está cobrando."),
  quantity: z.number().int().min(1, "La cantidad mínima es 1.").max(999),
  unitPriceCents: z.number().int().min(0, "El precio no puede ser negativo.").max(100_000_00),
  // Si la línea es un producto del inventario, se descuenta stock al cobrar.
  productId: z.string().uuid().optional(),
  /**
   * Servicio del catálogo que origina la línea. No se usa para cobrar nada
   * (el precio viene en `unitPriceCents`), sino para saber si la línea es un
   * servicio y poder aplicar un descuento de "solo servicios".
   */
  serviceId: z.string().uuid().optional(),
});

/**
 * Cobro completo.
 *
 * El cliente envía líneas y descuento, nunca el total: el servidor lo
 * calcula. La base además exige que el total cuadre, así que aunque hubiera
 * un error en el cálculo no se guardaría un comprobante incoherente.
 */
export const createInvoiceSchema = z.object({
  petId: z.string().uuid().optional(),
  clinicOwnerId: z.string().uuid().optional(),
  appointmentId: z.string().uuid().optional(),
  lines: z
    .array(invoiceLineInputSchema)
    .min(1, "Agrega al menos un servicio al cobro.")
    .max(50, "Un comprobante no puede tener más de 50 líneas."),
  discountCents: z.number().int().min(0).max(100_000_00).default(0),
  /**
   * Código de descuento. Si viene, el servidor calcula el monto a partir de la
   * regla guardada y sustituye `discountCents`: el cajero no puede escribirlo a
   * mano, porque entonces el tope de usos y la vigencia no se respetarían.
   */
  discountCode: z.string().trim().max(40).optional(),
  paymentMethod: z.enum(PAYMENT_METHOD_VALUES).optional(),
  /**
   * `draft` emite el comprobante sin cobrarlo (para que el cliente lo pague
   * después); es el "Pendiente" que ya conoce la interfaz. `paid` lo cobra en
   * el acto, que es el caso normal.
   */
  status: z.enum(["draft", "paid"]).default("paid"),
});

export const payInvoiceSchema = z.object({
  paymentMethod: z.enum(PAYMENT_METHOD_VALUES),
});

export const voidInvoiceSchema = z.object({
  reason: trimmed(240).min(4, "Explica por qué anulas el comprobante."),
});

export const openCashSessionSchema = z.object({
  openingCents: z.number().int().min(0).max(10_000_00).default(0),
  notes: trimmed(600).optional(),
});

export const closeCashSessionSchema = z.object({
  countedCents: z.number().int().min(0, "Lo contado no puede ser negativo.").max(10_000_00),
  notes: trimmed(600).optional(),
});

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type InvoiceLineInput = z.infer<typeof invoiceLineInputSchema>;

// --- Inventario -------------------------------------------------------------

const PRODUCT_CATEGORIES = ["vacuna", "medicamento", "alimento", "insumo"] as const;

export const createProductSchema = z.object({
  name: personNameField(160, "Escribe el nombre del producto."),
  sku: z.string().trim().max(40).optional(),
  category: z.enum(PRODUCT_CATEGORIES, {
    message: "Elige una categoría válida.",
  }),
  unit: z.string().trim().min(1).max(20).default("unidad"),
  priceCents: z.number().int().min(0, "El precio no puede ser negativo.").default(0),
  costCents: z.number().int().min(0, "El costo no puede ser negativo.").default(0),
  stockMin: z.number().int().min(0, "El mínimo no puede ser negativo.").default(0),
  expiresOn: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato AAAA-MM-DD.")
    .optional()
    .or(z.literal("")),
  // Stock inicial: entra como movimiento de compra, no como número suelto.
  initialStock: z.number().int().min(0, "El stock inicial no puede ser negativo.").default(0),
});

export const updateProductSchema = createProductSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const adjustStockSchema = z.object({
  productId: z.string().uuid("Elige un producto."),
  reason: z.enum(["compra", "ajuste", "vencimiento", "devolucion"], {
    message: "Elige un motivo válido.",
  }),
  // Se acepta positivo o negativo; la firma se valida según el motivo.
  delta: z
    .number()
    .int("La cantidad debe ser un número entero.")
    .refine((value) => value !== 0, "La cantidad no puede ser cero."),
  note: z.string().trim().max(400).optional(),
  // Lote del que entra o sale la mercadería. Opcional: un ajuste de
  // corrección puede no corresponder a ningún lote concreto.
  batchId: z.string().uuid().optional(),
  // Datos del lote cuando la compra trae uno nuevo.
  lotCode: z.string().trim().min(1).max(60).optional(),
  expiresOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa una fecha válida.")
    .nullish(),
});
