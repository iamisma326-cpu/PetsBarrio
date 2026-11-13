/**
 * Reglas de adjuntos clínicos, sin dependencias de servidor.
 *
 * Viven aparte para poder probarlas en Vitest: la subida real importa
 * `server-only` y el cliente de almacenamiento.
 */

export const ATTACHMENT_KINDS = ["radiografia", "analisis", "foto", "otro"] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

export const ATTACHMENT_KIND_LABELS: Record<AttachmentKind, string> = {
  radiografia: "Radiografía",
  analisis: "Análisis de laboratorio",
  foto: "Fotografía",
  otro: "Otro documento",
};

/**
 * Tipos permitidos. Se valida en servidor porque el `accept` del input es
 * solo una sugerencia del navegador: cualquiera puede enviar otro archivo.
 */
export const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;
export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

/** 10 MB: cabe una radiografía comprimida y evita llenar el almacenamiento. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export function isAllowedMimeType(mime: string): mime is AllowedMimeType {
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(mime);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isImageAttachment(mime: string): boolean {
  return mime.startsWith("image/");
}

/**
 * Nombre seguro para guardar la llave en el almacenamiento.
 *
 * Se quita cualquier ruta (`../`, barras) para que un nombre manipulado no
 * escriba fuera de la carpeta de la clínica.
 */
export function safeFileExtension(fileName: string): string {
  const match = /\.([a-zA-Z0-9]{1,8})$/.exec(fileName);
  return match ? match[1].toLowerCase() : "bin";
}

export function buildObjectKey(input: {
  clinicId: string;
  petId: string;
  fileName: string;
  uniqueId: string;
}): string {
  const ext = safeFileExtension(input.fileName);
  return `clinics/${input.clinicId}/patients/${input.petId}/${input.uniqueId}.${ext}`;
}
