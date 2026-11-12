import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/db/client";
import { clinicMembers, clinicPatients, clinics, pets } from "@/db/schema";

export type ClinicRole = "owner" | "vet" | "assistant" | "reception";

/** Roles que pueden registrar historia clínica. */
const CLINICAL_ROLES: ClinicRole[] = ["owner", "vet"];

/** Roles que pueden administrar la clínica, personal y precios. */
const ADMIN_ROLES: ClinicRole[] = ["owner"];

export type ClinicAccess = {
  clinicId: string;
  memberId: string;
  role: ClinicRole;
  displayName: string;
  clinicName: string;
  clinicSlug: string;
};

/** Devuelve el acceso de un usuario a una clínica concreta. */
export async function getClinicAccess(userId: string, clinicId: string): Promise<ClinicAccess | null> {
  const [row] = await db
    .select({
      clinicId: clinics.id,
      clinicName: clinics.name,
      clinicSlug: clinics.slug,
      memberId: clinicMembers.id,
      role: clinicMembers.role,
      displayName: clinicMembers.displayName,
    })
    .from(clinicMembers)
    .innerJoin(clinics, eq(clinics.id, clinicMembers.clinicId))
    .where(
      and(eq(clinicMembers.userId, userId), eq(clinicMembers.clinicId, clinicId), eq(clinicMembers.isActive, true)),
    )
    .limit(1);

  if (!row) return null;
  return { ...row, role: row.role as ClinicRole };
}

/** Todas las clínicas donde el usuario es miembro activo. */
export async function listUserClinics(userId: string): Promise<ClinicAccess[]> {
  const rows = await db
    .select({
      clinicId: clinics.id,
      clinicName: clinics.name,
      clinicSlug: clinics.slug,
      memberId: clinicMembers.id,
      role: clinicMembers.role,
      displayName: clinicMembers.displayName,
    })
    .from(clinicMembers)
    .innerJoin(clinics, eq(clinics.id, clinicMembers.clinicId))
    .where(and(eq(clinicMembers.userId, userId), eq(clinicMembers.isActive, true)))
    .orderBy(clinics.name);

  return rows.map((row) => ({ ...row, role: row.role as ClinicRole }));
}

export function canWriteClinicalRecords(role: ClinicRole): boolean {
  return CLINICAL_ROLES.includes(role);
}

export function canAdministerClinic(role: ClinicRole): boolean {
  return ADMIN_ROLES.includes(role);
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
