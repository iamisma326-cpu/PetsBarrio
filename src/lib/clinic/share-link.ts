import { createHash, randomBytes } from "node:crypto";

/**
 * Enlaces públicos de boletas.
 *
 * El tutor recibe el link por WhatsApp y lo abre sin cuenta. Eso obliga a
 * tratarlo como un secreto: quien tenga la URL ve los importes del cliente.
 * De ahí las dos decisiones de este módulo.
 *
 * 1. Se guarda el **hash** del token, nunca el token. Si alguien lee la tabla
 *    no puede reconstruir los enlaces que ya circulan por los chats.
 * 2. El token es largo y aleatorio, no un identificador predecible. Un UUID
 *    se adivina por fuerza bruta razonable; 32 bytes de `randomBytes` no.
 */

/** Días que vive un enlace antes de dejar de servir. */
export const SHARE_LINK_DAYS = 30;

/** Bytes de entropía del token. 32 bytes → 43 caracteres en base64url. */
const TOKEN_BYTES = 32;

export function generateShareToken(): string {
  // base64url evita los caracteres que rompen una URL (+ / =).
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

/**
 * Hash del token para guardar y buscar.
 *
 * SHA-256 basta aquí, a diferencia de una contraseña: el token ya tiene 256
 * bits de entropía real, así que no hay diccionario que lo rompa y no hace
 * falta el coste de bcrypt en cada descarga.
 */
export function hashShareToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * Valida la forma del token antes de tocar la base.
 *
 * Un token con caracteres fuera de base64url no puede ser nuestro (o llegó
 * cortado por el chat), así que se rechaza sin consultar. Evita que un bot
 * que prueba basura genere consultas.
 */
export function isValidShareTokenShape(token: string): boolean {
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) return false;
  // Un UUID también pasa el patrón de arriba (los guiones son válidos en
  // base64url), pero es un identificador enumerable y jamás se emite como
  // token. Se rechaza para que un id pegado por error no abra una boleta.
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) {
    return false;
  }
  return true;
}

export function shareExpiryFrom(now: Date = new Date()): Date {
  const expiry = new Date(now);
  expiry.setUTCDate(expiry.getUTCDate() + SHARE_LINK_DAYS);
  return expiry;
}

export type ShareLinkState = "valid" | "expired";

/**
 * Estado de un enlace a partir de su caducidad.
 *
 * Un enlace caducado no se borra: la clínica puede volver a generar uno y el
 * anterior sigue en la tabla como registro de que existió.
 */
export function shareLinkState(expiresAt: Date | string, now: Date = new Date()): ShareLinkState {
  const expiry = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  if (Number.isNaN(expiry.getTime())) return "expired";
  return expiry.getTime() > now.getTime() ? "valid" : "expired";
}

export { buildShareMessage } from "./share-message";
