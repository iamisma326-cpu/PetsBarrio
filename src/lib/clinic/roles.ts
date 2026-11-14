/**
 * Reglas de rol sin dependencias de servidor.
 *
 * `access.ts` importa `server-only` porque consulta la base, así que no puede
 * usarse desde un componente cliente. Pero el cliente también necesita saber
 * si mostrar una pestaña, y duplicar la regla en dos sitios es la forma más
 * segura de que se desincronicen y una pestaña aparezca para quien no debe.
 */

export type ClinicRole = "owner" | "vet" | "assistant" | "reception";

export const CLINICAL_ROLES: ClinicRole[] = ["owner", "vet"];
export const ADMIN_ROLES: ClinicRole[] = ["owner"];

/** Administración: cobros, caja, inventario y reportes. */
export function canManageCash(role: string): boolean {
  return ADMIN_ROLES.includes(role as ClinicRole);
}

/**
 * Campañas de WhatsApp: dueño y veterinario.
 *
 * Recepción queda fuera a propósito: lanzar mensajes masivos a todos los tutores
 * con el número de la clínica no es una decisión de mostrador, y un envío
 * equivocado no se puede deshacer.
 */
export function canManageCampaigns(role: string): boolean {
  return CLINICAL_ROLES.includes(role as ClinicRole);
}

/** Roles clínicos: historia, recetas y adjuntos. */
export function canWriteClinicalRecords(role: string): boolean {
  return CLINICAL_ROLES.includes(role as ClinicRole);
}
