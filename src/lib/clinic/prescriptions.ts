import "server-only";

import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { db } from "@/db/client";
import { authUser } from "@/db/schema/auth";
import {
  clinicMembers,
  clinicOwners,
  clinicalEntries,
  clinics as clinicsTable,
  people,
  pets,
  prescriptionItems,
  prescriptions,
  userProfiles,
} from "@/db/schema";
import { composeDisplayName } from "@/lib/identity/names";
import { formatPhone, type PhoneKind } from "@/lib/identity/phone";

export type PrescriptionItem = {
  id: string;
  medicationName: string;
  presentation: string | null;
  dose: string;
  frequency: string;
  durationDays: number | null;
  quantity: string | null;
  notes: string | null;
};

export type PrescriptionSummary = {
  id: string;
  createdAt: Date;
  instructions: string | null;
  validUntil: string | null;
  clinicalEntryId: string;
  prescribedByName: string;
  licenseNumber: string | null;
  items: PrescriptionItem[];
};

export type PrescriptionDocument = PrescriptionSummary & {
  clinic: {
    name: string;
    legalName: string | null;
    ruc: string | null;
    address: string | null;
    district: string | null;
    city: string;
    phone: string | null;
    email: string | null;
  };
  pet: {
    id: string;
    name: string;
    speciesCode: string;
    breedCode: string | null;
  };
  tutor: {
    name: string | null;
    phone: string | null;
  };
  diagnosis: string | null;
};

/** Alias de `people` para el tutor de clínica (no chocar con el del veterinario). */
const clinicOwnerPerson = alias(people, "clinic_owner_person");
/** Alias de `people` para el tutor que tiene cuenta en VetBarrio. */
const accountPerson = alias(people, "account_person");

const itemColumns = {
  id: prescriptionItems.id,
  medicationName: prescriptionItems.medicationName,
  presentation: prescriptionItems.presentation,
  dose: prescriptionItems.dose,
  frequency: prescriptionItems.frequency,
  durationDays: prescriptionItems.durationDays,
  quantity: prescriptionItems.quantity,
  notes: prescriptionItems.notes,
} as const;

/**
 * Carga los ítems de varias recetas en una sola consulta.
 * Evita el N+1 al listar la historia clínica.
 */
async function loadItems(prescriptionIds: string[]): Promise<Map<string, PrescriptionItem[]>> {
  const grouped = new Map<string, PrescriptionItem[]>();
  if (prescriptionIds.length === 0) return grouped;

  const rows = await db
    .select({ prescriptionId: prescriptionItems.prescriptionId, ...itemColumns })
    .from(prescriptionItems)
    .where(inArray(prescriptionItems.prescriptionId, prescriptionIds))
    .orderBy(prescriptionItems.position);

  for (const { prescriptionId, ...item } of rows) {
    const list = grouped.get(prescriptionId) ?? [];
    list.push(item);
    grouped.set(prescriptionId, list);
  }

  return grouped;
}

/** Recetas de una mascota en una clínica, de la más reciente a la más antigua. */
export async function listPetPrescriptions(
  clinicId: string,
  petId: string,
): Promise<PrescriptionSummary[]> {
  const rows = await db
    .select({
      id: prescriptions.id,
      createdAt: prescriptions.createdAt,
      instructions: prescriptions.instructions,
      validUntil: prescriptions.validUntil,
      clinicalEntryId: prescriptions.clinicalEntryId,
      licenseNumber: clinicMembers.licenseNumber,
      personTitle: people.title,
      personGivenNames: people.givenNames,
      personPaternalSurname: people.paternalSurname,
      personMaternalSurname: people.maternalSurname,
    })
    .from(prescriptions)
    .innerJoin(clinicMembers, eq(clinicMembers.id, prescriptions.prescribedByMemberId))
    .leftJoin(people, eq(people.id, clinicMembers.personId))
    .where(and(eq(prescriptions.clinicId, clinicId), eq(prescriptions.petId, petId)))
    .orderBy(desc(prescriptions.createdAt))
    .limit(100);

  const itemsByPrescription = await loadItems(rows.map((row) => row.id));

  return rows.map(
    ({
      personTitle,
      personGivenNames,
      personPaternalSurname,
      personMaternalSurname,
      ...row
    }) => ({
      ...row,
      prescribedByName: composeDisplayName({
        title: personTitle,
        givenNames: personGivenNames ?? "",
        paternalSurname: personPaternalSurname ?? "",
        maternalSurname: personMaternalSurname ?? "",
      }),
      items: itemsByPrescription.get(row.id) ?? [],
    }),
  );
}

/**
 * Receta completa con los datos necesarios para imprimirla: clínica,
 * paciente, tutor, diagnóstico y profesional.
 */
export async function getPrescriptionDocument(
  clinicId: string,
  prescriptionId: string,
): Promise<PrescriptionDocument | null> {
  const [row] = await db
    .select({
      id: prescriptions.id,
      createdAt: prescriptions.createdAt,
      instructions: prescriptions.instructions,
      validUntil: prescriptions.validUntil,
      clinicalEntryId: prescriptions.clinicalEntryId,
      licenseNumber: clinicMembers.licenseNumber,
      personTitle: people.title,
      personGivenNames: people.givenNames,
      personPaternalSurname: people.paternalSurname,
      personMaternalSurname: people.maternalSurname,
      diagnosis: clinicalEntries.diagnosis,
      // En una consulta nueva el diagnóstico vive en el apartado de análisis.
      assessment: clinicalEntries.assessment,
      petId: pets.id,
      petName: pets.name,
      speciesCode: pets.speciesCode,
      breedCode: pets.breedCode,
    })
    .from(prescriptions)
    .innerJoin(clinicMembers, eq(clinicMembers.id, prescriptions.prescribedByMemberId))
    .innerJoin(clinicalEntries, eq(clinicalEntries.id, prescriptions.clinicalEntryId))
    .innerJoin(pets, eq(pets.id, prescriptions.petId))
    .leftJoin(people, eq(people.id, clinicMembers.personId))
    .where(and(eq(prescriptions.id, prescriptionId), eq(prescriptions.clinicId, clinicId)))
    .limit(1);

  if (!row) return null;

  // Datos de la clínica para el membrete.
  const [clinic] = await db
    .select({
      name: clinicsTable.name,
      legalName: clinicsTable.legalName,
      ruc: clinicsTable.ruc,
      address: clinicsTable.address,
      district: clinicsTable.district,
      city: clinicsTable.city,
      phone: clinicsTable.phone,
      email: clinicsTable.email,
    })
    .from(clinicsTable)
    .where(eq(clinicsTable.id, clinicId))
    .limit(1);

  // Tutor: la mascota puede pertenecer a una cuenta de VetBarrio (`owner_id`)
  // o a un tutor registrado solo en la clínica (`clinic_owner_id`).
  //
  // Para la cuenta, el nombre se toma de `people` vía `user_profiles.person_id`,
  // que es la fuente única de identidad. Algunas cuentas viejas no tienen
  // perfil, así que se mantiene un respaldo con los campos de `user_profiles`.
  const [owner] = await db
    .select({
      clinicOwnerTitle: clinicOwnerPerson.title,
      clinicOwnerGivenNames: clinicOwnerPerson.givenNames,
      clinicOwnerPaternalSurname: clinicOwnerPerson.paternalSurname,
      clinicOwnerMaternalSurname: clinicOwnerPerson.maternalSurname,
      phoneCountryCode: clinicOwners.phoneCountryCode,
      phoneNational: clinicOwners.phoneNational,
      phoneKind: clinicOwners.phoneKind,
      accountTitle: accountPerson.title,
      accountGivenNames: accountPerson.givenNames,
      accountPaternalSurname: accountPerson.paternalSurname,
      accountMaternalSurname: accountPerson.maternalSurname,
      legacyGivenNames: userProfiles.givenNames,
      legacySurnames: userProfiles.surnames,
      accountUser: authUser.name,
    })
    .from(pets)
    .leftJoin(clinicOwners, eq(clinicOwners.id, pets.clinicOwnerId))
    .leftJoin(clinicOwnerPerson, eq(clinicOwnerPerson.id, clinicOwners.personId))
    // Cuenta del tutor: user → user_profiles → people
    .leftJoin(userProfiles, eq(userProfiles.userId, pets.ownerId))
    .leftJoin(accountPerson, eq(accountPerson.id, userProfiles.personId))
    // `neon_auth.user.id` es uuid y `pets.owner_id` es text: se castea el uuid.
    .leftJoin(authUser, sql`${authUser.id}::text = ${pets.ownerId}`)
    .where(eq(pets.id, row.petId))
    .limit(1);

  const items = (await loadItems([row.id])).get(row.id) ?? [];

  return {
    id: row.id,
    createdAt: row.createdAt,
    instructions: row.instructions,
    validUntil: row.validUntil,
    clinicalEntryId: row.clinicalEntryId,
    prescribedByName: composeDisplayName({
      title: row.personTitle,
      givenNames: row.personGivenNames ?? "",
      paternalSurname: row.personPaternalSurname ?? "",
      maternalSurname: row.personMaternalSurname ?? "",
    }),
    licenseNumber: row.licenseNumber,
    items,
    clinic: clinic ?? {
      name: "",
      legalName: null,
      ruc: null,
      address: null,
      district: null,
      city: "Lima",
      phone: null,
      email: null,
    },
    pet: {
      id: row.petId,
      name: row.petName,
      speciesCode: row.speciesCode,
      breedCode: row.breedCode,
    },
    tutor: {
      // Preferimos los nombres separados del tutor de clínica; si la mascota
      // pertenece a una cuenta, caemos al nombre que esa cuenta declaró.
      // Se intenta, en orden: tutor de clínica, cuenta normalizada (people) y
      // por último los campos antiguos de user_profiles.
      name:
        composeDisplayName({
          title: owner?.clinicOwnerTitle,
          givenNames: owner?.clinicOwnerGivenNames ?? "",
          paternalSurname: owner?.clinicOwnerPaternalSurname ?? "",
          maternalSurname: owner?.clinicOwnerMaternalSurname ?? "",
        }) ||
        composeDisplayName({
          title: owner?.accountTitle,
          givenNames: owner?.accountGivenNames ?? "",
          paternalSurname: owner?.accountPaternalSurname ?? "",
          maternalSurname: owner?.accountMaternalSurname ?? "",
        }) ||
        `${owner?.legacyGivenNames ?? ""} ${owner?.legacySurnames ?? ""}`.trim() ||
        // Último recurso: el nombre que la cuenta declaró al registrarse.
        owner?.accountUser ||
        null,
      phone: owner
        ? formatPhone(
            owner.phoneCountryCode,
            owner.phoneNational,
            (owner.phoneKind as PhoneKind | null) ?? null,
          ) || null
        : null,
    },
    diagnosis: row.assessment?.trim() || row.diagnosis,
  };
}
