import { z } from "zod";

import {
  ATTACHMENT_KINDS,
  isAllowedMimeType,
  MAX_ATTACHMENT_BYTES,
} from "../clinic/attachments-format";

/**
 * Registro de un adjunto ya subido.
 *
 * El archivo se sube primero a almacenamiento y recién después se registra
 * aquí: si el registro falla, queda un archivo huérfano (recuperable), pero
 * nunca una fila apuntando a un archivo que no existe.
 */
export const createAttachmentSchema = z.object({
  clinicalEntryId: z.string().uuid("Selecciona la atención a la que pertenece el archivo."),
  objectKey: z.string().trim().min(1).max(400),
  fileName: z
    .string()
    .trim()
    .min(1, "El archivo necesita un nombre.")
    .max(200, "El nombre del archivo es demasiado largo."),
  mimeType: z
    .string()
    .trim()
    .refine(isAllowedMimeType, "Solo se aceptan JPG, PNG, WebP o PDF."),
  sizeBytes: z
    .number()
    .int("El tamaño del archivo no es válido.")
    .min(1, "El archivo está vacío.")
    .max(MAX_ATTACHMENT_BYTES, "El archivo no puede superar los 10 MB."),
  kind: z.enum(ATTACHMENT_KINDS),
  caption: z.string().trim().max(400).optional(),
});

export type CreateAttachmentInput = z.infer<typeof createAttachmentSchema>;
