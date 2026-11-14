import "server-only";

import { and, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { clinicMembers, clinicOwners, clinicPatients, clinics, people, pets, userProfiles } from "@/db/schema";
import { authUser } from "@/db/schema/auth";
import type { PersonNameInput } from "@/lib/identity/names";
import { composeDisplayName } from "@/lib/identity/names";

export type ClinicRole = "owner" | "vet" | "assistant" | "reception";

/** Roles que pueden registrar historia clínica. */
// Las reglas viven en `roles.ts` para que el cliente pueda usarlas sin
// cargar `server-only`. Aquí solo se reexportan.
import { canManageCash } from "./roles";

export {
  ADMIN_ROLES,
  canManageCampaigns,
  canManageCash,
  canWriteClinicalRecords,
  CLINICAL_ROLES,
} from "./roles";

/** Roles que pueden administrar la clínica, personal y precios. */


export type ClinicAccess = {
  clinicId: string;
  memberId: string;
  role: ClinicRole;
  /** Nombre armado desde `people` (tratamiento + nombres + apellidos). */
  displayName: string;
  /** Partes del nombre, para formularios de edicion. */
  person: (PersonNameInput & { id: string | null; needsReview: boolean }) | null;
  clinicName: string;
  clinicSlug: string;
  /**
   * Estado comercial de la clínica (`pending`, `active`, `suspended`).
   *
   * Solo `active` opera. Las demás se muestran con una pantalla de aviso en
   * lugar de dejar pasar a los módulos: una clínica en revisión no debe poder
   * usar el sistema gratis mientras espera aprobación.
   */
  clinicStatus: string;
};

/**
 * Columnas y join compartidos para leer al miembro junto con su persona.
 * LEFT JOIN porque `person_id` puede ser null si la fila se creo antes de la
 * migracion; en ese caso se recurre a `display_name` como respaldo.
 */
const memberPersonSelection = {
  personId: people.id,
  personTitle: people.title,
  personGivenNames: people.givenNames,
  personPaternalSurname: people.paternalSurname,
  personMaternalSurname: people.maternalSurname,
  personNeedsReview: people.needsReview,
  legacyDisplayName: clinicMembers.displayName,
} as const;

type MemberPersonRow = {
  personId: string | null;
  personTitle: string | null;
  personGivenNames: string | null;
  personPaternalSurname: string | null;
  personMaternalSurname: string | null;
  personNeedsReview: boolean | null;
  legacyDisplayName: string;
};

/** Arma el nombre y las partes desde la fila unida. */
function toPerson(row: MemberPersonRow): ClinicAccess["person"] {
  if (!row.personId) return null;
  return {
    id: row.personId,
    title: row.personTitle,
    givenNames: row.personGivenNames ?? "",
    paternalSurname: row.personPaternalSurname ?? "",
    maternalSurname: row.personMaternalSurname ?? "",
    needsReview: row.personNeedsReview ?? false,
  };
}

/**
 * Nombre para mostrar. `people` es la fuente de verdad; `display_name` solo
 * actua como respaldo si la persona no esta vinculada todavia.
 */
function resolveDisplayName(row: MemberPersonRow): string {
  const person = toPerson(row);
  if (!person) return row.legacyDisplayName;
  const composed = composeDisplayName(person);
  return composed || row.legacyDisplayName;
}

/** Devuelve el acceso de un usuario a una clínica concreta. */
export async function getClinicAccess(
  userId: string,
  clinicId: string,
  options: {
    /**
     * Devuelve el acceso aunque la clínica no esté activa.
     *
     * Solo para las pantallas que tienen que mostrar algo a una clínica
     * bloqueada (la de aviso y la de ajustes para completar sus datos). El
     * resto de los módulos necesita el corte.
     */
    permitirInactiva?: boolean;
  } = {},
): Promise<ClinicAccess | null> {
  const [row] = await db
    .select({
      clinicId: clinics.id,
      clinicName: clinics.name,
      clinicSlug: clinics.slug,
      clinicStatus: clinics.status,
      memberId: clinicMembers.id,
      role: clinicMembers.role,
      ...memberPersonSelection,
    })
    .from(clinicMembers)
    .innerJoin(clinics, eq(clinics.id, clinicMembers.clinicId))
    .leftJoin(people, eq(people.id, clinicMembers.personId))
    .where(
      and(eq(clinicMembers.userId, userId), eq(clinicMembers.clinicId, clinicId), eq(clinicMembers.isActive, true)),
    )
    .limit(1);

  if (!row) return null;

  // Corte central de la puerta comercial: una clínica en revisión o suspendida
  // no entra a ningún módulo. Va aquí y no en cada página porque hay más de
  // cuarenta y basta olvidar una para dejar la puerta abierta.
  if (row.clinicStatus !== "active" && !options.permitirInactiva) return null;

  return {
    clinicId: row.clinicId,
    clinicName: row.clinicName,
    clinicSlug: row.clinicSlug,
    clinicStatus: row.clinicStatus,
    memberId: row.memberId,
    role: row.role as ClinicRole,
    displayName: resolveDisplayName(row),
    person: toPerson(row),
  };
}

/** Todas las clínicas donde el usuario es miembro activo. */
export async function listUserClinics(userId: string): Promise<ClinicAccess[]> {
  const rows = await db
    .select({
      clinicId: clinics.id,
      clinicName: clinics.name,
      clinicSlug: clinics.slug,
      clinicStatus: clinics.status,
      memberId: clinicMembers.id,
      role: clinicMembers.role,
      ...memberPersonSelection,
    })
    .from(clinicMembers)
    .innerJoin(clinics, eq(clinics.id, clinicMembers.clinicId))
    .leftJoin(people, eq(people.id, clinicMembers.personId))
    .where(and(eq(clinicMembers.userId, userId), eq(clinicMembers.isActive, true)))
    .orderBy(clinics.name);

  // Se ocultan las clínicas que no operan para que el selector no lleve a una
  // pantalla bloqueada. La pantalla de aviso se alcanza por su URL directa.
  return rows
    .filter((row) => row.clinicStatus === "active")
    .map((row) => ({
    clinicId: row.clinicId,
    clinicName: row.clinicName,
    clinicSlug: row.clinicSlug,
    clinicStatus: row.clinicStatus,
    memberId: row.memberId,
    role: row.role as ClinicRole,
    displayName: resolveDisplayName(row),
    person: toPerson(row),
  }));
}

/** Cobrar y abrir/cerrar caja mueve dinero: solo administración. */
export function canAdministerClinic(role: ClinicRole): boolean {
  return canManageCash(role);
}

/**
 * Una clínica solo puede ver la ficha de una mascota si esa mascota está
 * registrada como paciente suyo. El pasaporte pertenece al tutor: la clínica
 * nunca lo edita, solo agrega historia clínica.
 */
export async function getClinicPatientPet(clinicId: string, petId: string) {
  const [pet] = await db
    .select({
      id: pets.id,
      name: pets.name,
      ownerId: pets.ownerId,
      speciesCode: pets.speciesCode,
      breedCode: pets.breedCode,
      birthDate: pets.birthDate,
      birthYear: pets.birthYear,
      weightKg: pets.weightKg,
      allergies: pets.allergies,
      medicalConditions: pets.medicalConditions,
      notes: pets.notes,
    })
    .from(pets)
    .where(and(eq(pets.id, petId), isNull(pets.archivedAt)))
    .limit(1);

  if (!pet) return null;

  const [link] = await db
    .select({ id: clinicPatients.id })
    .from(clinicPatients)
    .where(and(eq(clinicPatients.clinicId, clinicId), eq(clinicPatients.petId, petId)))
    .limit(1);

  return link ? pet : null;
}

/**
 * Teléfono del tutor de una mascota de la clínica, ya listo para WhatsApp.
 *
 * Se resuelve aparte de `getClinicPatientPet` porque compartir una receta es
 * opcional: la ficha no debe pagar el join extra si nadie va a mandarla.
 * Devuelve `null` cuando el tutor no tiene teléfono, y entonces el enlace de
 * WhatsApp abre el selector de contactos del propio móvil.
 */
export async function getPetOwnerPhone(clinicId: string, petId: string) {
  // El tutor de la clínica cuelga de `clinic_patients.clinic_owner_id`, no de
  // `pets.clinic_owner_id`: ese último solo lo usan los pacientes que el
  // propio tutor registró y en la ficha de la clínica suele venir vacío.
  const [row] = await db
    .select({
      countryCode: clinicOwners.phoneCountryCode,
      national: clinicOwners.phoneNational,
    })
    .from(pets)
    .innerJoin(clinicPatients, eq(clinicPatients.petId, pets.id))
    .innerJoin(clinicOwners, eq(clinicOwners.id, clinicPatients.clinicOwnerId))
    .where(
      and(
        eq(pets.id, petId),
        eq(clinicPatients.clinicId, clinicId),
        eq(clinicOwners.clinicId, clinicId),
        isNull(pets.archivedAt),
      ),
    )
    .limit(1);

  if (!row?.national) return null;
  return `${row.countryCode ?? "+51"}${row.national.replace(/\D/g, "")}`;
}

/**
 * Nombre del tutor de un paciente de la clínica.
 *
 * Sigue la misma cadena que `getPetOwnerPhone` (paciente → titular → persona)
 * con dos caídas más: el tutor que se autoregistró y no tiene titular en la
 * clínica aparece en `user_profiles`, y el que nunca completó su perfil solo
 * existe en la cuenta de Neon Auth.
 */
export async function getPetOwnerName(clinicId: string, petId: string): Promise<string | null> {
  const [row] = await db
    .select({
      givenNames: people.givenNames,
      paternalSurname: people.paternalSurname,
      maternalSurname: people.maternalSurname,
      profileGiven: userProfiles.givenNames,
      profileSurnames: userProfiles.surnames,
      authName: authUser.name,
    })
    .from(pets)
    .leftJoin(clinicPatients, eq(clinicPatients.petId, pets.id))
    .leftJoin(clinicOwners, eq(clinicOwners.id, clinicPatients.clinicOwnerId))
    .leftJoin(people, eq(people.id, clinicOwners.personId))
    .leftJoin(userProfiles, eq(userProfiles.userId, pets.ownerId))
    // `neon_auth.user.id` es uuid y `pets.owner_id` es text: sin el cast el
    // join falla en la base aunque los tipos de TypeScript encajen.
    .leftJoin(authUser, sql`${authUser.id}::text = ${pets.ownerId}`)
    .where(and(eq(pets.id, petId), eq(clinicPatients.clinicId, clinicId)))
    .limit(1);

  if (!row) return null;

  const fromPeople = composeDisplayName({
    givenNames: row.givenNames ?? "",
    paternalSurname: row.paternalSurname ?? "",
    maternalSurname: row.maternalSurname ?? "",
  });
  if (fromPeople) return fromPeople;

  const fromProfile = [row.profileGiven, row.profileSurnames].filter(Boolean).join(" ").trim();
  return fromProfile || row.authName || null;
}
