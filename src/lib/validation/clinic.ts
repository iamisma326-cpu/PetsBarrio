import { z } from "zod";

const trimmed = (max: number) => z.string().trim().max(max);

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

export const createClinicalEntrySchema = z.object({
  entryType: z.enum([
    "consulta",
    "vacunacion",
    "desparasitacion",
    "cirugia",
    "estetica",
    "nota",
    "laboratorio",
  ]),
  title: trimmed(160).min(3, "Escribe un título para la atención."),
  body: trimmed(4000).min(10, "Describe la atención con un poco más de detalle."),
  weightKg: z.number().positive().max(200).optional(),
  temperatureC: z.number().min(20).max(50).optional(),
  heartRateBpm: z.number().int().min(20).max(400).optional(),
  diagnosis: trimmed(1000).optional(),
  treatment: trimmed(1000).optional(),
  followUpOn: z.union([z.literal(""), z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional(),
  appointmentId: z.string().uuid().optional(),
});

export const registerPatientSchema = z.object({
  petId: z.string().uuid("Selecciona una mascota."),
  fileNumber: trimmed(24).optional(),
  chronicNotes: trimmed(1000).optional(),
  primaryVetMemberId: z.string().uuid().optional(),
});

export const createInvoiceLineSchema = z.object({
  description: trimmed(200).min(2, "Describe el cobro."),
  quantity: z.number().int().min(1).max(100),
  unitPriceCents: z.number().int().min(0).max(100_000_00),
  appointmentId: z.string().uuid().optional(),
  petId: z.string().uuid().optional(),
  serviceId: z.string().uuid().optional(),
});

export type CreateClinicInput = z.infer<typeof createClinicSchema>;
export type RequestAppointmentInput = z.infer<typeof requestAppointmentSchema>;
export type CreateClinicalEntryInput = z.infer<typeof createClinicalEntrySchema>;
