/**
 * Validaciones de identidad.
 *
 * Todas las escrituras de personas pasan por aquí: nombres y apellidos
 * separados, dos apellidos obligatorios, documento validado por tipo.
 */

import { z } from "zod";

import {
  hasValidRucCheckDigit,
  isValidCarnetExtranjeria,
  isValidDni,
  isValidRuc,
  normalizeTitle,
} from "../identity/names";

/** Texto obligatorio recortado. */
const personName = (max: number, message: string) =>
  z
    .string()
    .trim()
    .min(2, message)
    .max(max, `Usa como máximo ${max} caracteres.`)
    .refine((value) => /\p{L}/u.test(value), "El nombre debe contener letras.");

const DOCUMENT_TYPES = ["dni", "ce", "pasaporte", "ruc"] as const;

export const documentTypeSchema = z.enum(DOCUMENT_TYPES);

/**
 * Documento de identidad con validación por tipo.
 * Se acepta cadena vacía para "sin documento" y se normaliza a null.
 */
export const documentSchema = z
  .object({
    documentType: z.union([documentTypeSchema, z.literal("")]).optional(),
    documentNumber: z
      .string()
      .trim()
      .max(16, "El documento no puede superar 16 caracteres.")
      .optional(),
  })
  .superRefine((value, ctx) => {
    const type = value.documentType || null;
    const number = value.documentNumber ? value.documentNumber.replace(/[\s-]/g, "") : null;

    // Ambos vacíos: no hay documento, es válido (documento opcional).
    if (!type && !number) return;

    if (type && !number) {
      ctx.addIssue({
        code: "custom",
        path: ["documentNumber"],
        message: "Escribe el número de documento.",
      });
      return;
    }

    if (!type && number) {
      ctx.addIssue({
        code: "custom",
        path: ["documentType"],
        message: "Selecciona el tipo de documento.",
      });
      return;
    }

    if (type === "dni" && !isValidDni(number!)) {
      ctx.addIssue({
        code: "custom",
        path: ["documentNumber"],
        message: "El DNI debe tener 8 dígitos.",
      });
    }

    if (type === "ruc") {
      if (!isValidRuc(number!)) {
        ctx.addIssue({
          code: "custom",
          path: ["documentNumber"],
          message: "El RUC debe tener 11 dígitos y un prefijo válido.",
        });
      } else if (!hasValidRucCheckDigit(number!)) {
        ctx.addIssue({
          code: "custom",
          path: ["documentNumber"],
          message: "El dígito verificador del RUC no es correcto.",
        });
      }
    }

    if (type === "ce" && !isValidCarnetExtranjeria(number!)) {
      ctx.addIssue({
        code: "custom",
        path: ["documentNumber"],
        message: "El carné de extranjería debe tener entre 9 y 12 caracteres.",
      });
    }

    if (type === "pasaporte" && number!.length < 6) {
      ctx.addIssue({
        code: "custom",
        path: ["documentNumber"],
        message: "El pasaporte debe tener al menos 6 caracteres.",
      });
    }
  });

/**
 * Datos de nombre de una persona.
 *
 * Segundo apellido OBLIGATORIO por decisión de producto (convención peruana).
 * El tratamiento es opcional y se valida contra una lista conocida.
 */
export const personNameSchema = z.object({
  title: z
    .string()
    .trim()
    .max(12)
    .optional()
    .transform((value) => (value ? normalizeTitle(value) : null)),
  givenNames: personName(120, "Escribe los nombres."),
  paternalSurname: personName(60, "Escribe el apellido paterno."),
  maternalSurname: personName(60, "Escribe el apellido materno."),
});

export const createPersonSchema = personNameSchema.merge(documentSchema).extend({
  birthDate: z
    .string()
    .trim()
    .optional()
    .refine(
      (value) => !value || (!Number.isNaN(Date.parse(value)) && value <= new Date().toISOString().slice(0, 10)),
      "La fecha de nacimiento no puede ser futura.",
    ),
});

export type CreatePersonInput = z.infer<typeof createPersonSchema>;
