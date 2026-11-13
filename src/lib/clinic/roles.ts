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

/** Roles clínicos: historia, recetas y adjuntos. */
export function canWriteClinicalRecords(role: string): boolean {
  return CLINICAL_ROLES.includes(role as ClinicRole);
}
