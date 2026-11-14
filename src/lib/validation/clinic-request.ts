import { z } from "zod";

import { PLAN_CODES } from "@/lib/platform/admin";

const trimmed = (max: number) => z.string().trim().max(max);

/**
 * Solicitud de acceso de una clínica desde la landing.
 *
 * Pide lo mínimo para poder responder y decidir un plan: quién es, cómo se le
 * contacta y cuántos veterinarios son. Un formulario más largo deja de
 * enviarse a mitad de camino, y el resto se pregunta en la conversación de
 * WhatsApp que se abre al enviar.
 */
export const createClinicRequestSchema = z.object({
  clinicName: trimmed(160).min(2, "Escribe el nombre de la clínica."),
  contactName: trimmed(160).min(2, "Escribe tu nombre."),
  email: z.string().trim().email("Revisa el correo.").max(200),
  // Teléfono peruano: al menos 6 dígitos, se limpia el formato antes.
  phone: trimmed(30).refine(
    (value) => value.replace(/\D/g, "").length >= 6,
    "Escribe un teléfono al que podamos llamarte.",
  ),
  ruc: trimmed(11)
    .refine((value) => !value || /^\d{11}$/.test(value), "El RUC tiene 11 dígitos.")
    .optional(),
  city: trimmed(100).optional(),
  staffCount: z.number().int().min(0).max(500).optional(),
  planInterest: z.enum(PLAN_CODES as unknown as [string, ...string[]]).optional(),
  message: trimmed(1000).optional(),
  /**
   * Campo trampa: va oculto en el formulario y una persona nunca lo llena.
   * Un bot que rellena todos los inputs sí, y con esto se descarta sin
   * molestar a nadie con un captcha.
   */
  /**
   * Campo trampa: va oculto en el formulario y una persona nunca lo llena.
   * Un bot que rellena todos los inputs sí, y con esto se descarta sin
   * molestar a nadie con un captcha.
   *
   * Sin `max(0)` a propósito: si Zod lo rechazara, la respuesta sería un 400
   * y el bot sabría que lo detectaron. Se acepta cualquier texto aquí y el
   * filtro ocurre después, devolviendo el mismo 201 que un envío real.
   */
  website: z.string().max(500).optional(),
});

export type CreateClinicRequestInput = z.infer<typeof createClinicRequestSchema>;

/** El administrador aprueba o rechaza una solicitud. */
export const reviewRequestSchema = z.object({
  id: z.string().uuid("Solicitud no válida."),
  action: z.enum(["aprobar", "rechazar"]),
  /** Slug elegido por el admin: la landing no lo pide porque chocaría con otro. */
  slug: trimmed(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Usa minúsculas, números y guiones.")
    .optional(),
  plan: z.enum(PLAN_CODES as unknown as [string, ...string[]]).optional(),
  notes: trimmed(600).optional(),
});

/** El administrador cambia el estado de una clínica (suspender, reactivar). */
export const updateClinicStatusSchema = z.object({
  id: z.string().uuid("Clínica no válida."),
  status: z.enum(["pending", "active", "suspended"]),
  plan: z.enum(PLAN_CODES as unknown as [string, ...string[]]).nullable().optional(),
});
