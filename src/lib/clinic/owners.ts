import "server-only";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { clinicOwners, clinicPatients, people, pets } from "@/db/schema";
import { composeDisplayName } from "@/lib/identity/names";

export type OwnerPet = {
  id: string;
  name: string;
  speciesCode: string;
  archived: boolean;
};

export type OwnerSummary = {
  id: string;
  displayName: string;
  title: string | null;
  givenNames: string;
  paternalSurname: string;
  maternalSurname: string | null;
  phoneCountryCode: string;
  phoneNational: string | null;
  phoneKind: string | null;
  /** Teléfono listo para `wa.me`, o null si la ficha no lo tiene. */
  phoneE164: string | null;
  email: string | null;
  address: string | null;
  district: string | null;
  notes: string | null;
  /** Mascotas vinculadas a través de `clinic_patients`. */
  pets: OwnerPet[];
};

/** Teléfono en formato `wa.me` (`51` + dígitos) o null. */
export function ownerPhoneE164(
  countryCode: string | null,
  national: string | null,
): string | null {
  const digits = (national ?? "").replace(/\D/g, "");
  if (!digits) return null;
  return `${countryCode || "51"}${digits}`;
}

/**
 * Tutores de la clínica con sus mascotas.
 *
 * Las mascotas se traen en una sola consulta y se agrupan en memoria: pedirlas
 * por tutor convertiría un listado de 50 tutores en 50 viajes a la base.
 *
 * El vínculo se busca por `clinic_patients.clinic_owner_id`, que es el tutor
 * real de la clínica. `pets.clinic_owner_id` solo lo usan las mascotas que el
 * propio tutor registró desde su cuenta, así que no sirve para listar aquí.
 */
export async function listOwners(
  clinicId: string,
  options: { query?: string; limit?: number } = {},
): Promise<OwnerSummary[]> {
  const query = options.query?.trim() ?? "";

  const filters = [eq(clinicOwners.clinicId, clinicId)];
  if (query.length >= 2) {
    const normalized = query.toLowerCase();
    const phoneDigits = query.replace(/\D/g, "");
    const conditions = [sql`${people.fullNameNormalized} LIKE ${`%${normalized}%`}`];
    if (phoneDigits.length >= 3) {
      conditions.push(sql`${clinicOwners.phoneNational} LIKE ${`%${phoneDigits}%`}`);
    }
    filters.push(sql`(${sql.join(conditions, sql` OR `)})`);
  }

  const rows = await db
    .select({
      id: clinicOwners.id,
      title: people.title,
      givenNames: people.givenNames,
      paternalSurname: people.paternalSurname,
      maternalSurname: people.maternalSurname,
      phoneCountryCode: clinicOwners.phoneCountryCode,
      phoneNational: clinicOwners.phoneNational,
      phoneKind: clinicOwners.phoneKind,
      email: clinicOwners.email,
      address: clinicOwners.address,
      district: clinicOwners.district,
      notes: clinicOwners.notes,
    })
    .from(clinicOwners)
    .innerJoin(people, eq(people.id, clinicOwners.personId))
    .where(and(...filters))
    .orderBy(people.paternalSurname, people.maternalSurname, people.givenNames)
    .limit(options.limit ?? 200);

  if (rows.length === 0) return [];

  const ownerIds = rows.map((row) => row.id);

  const petRows = await db
    .select({
      ownerId: clinicPatients.clinicOwnerId,
      id: pets.id,
      name: pets.name,
      speciesCode: pets.speciesCode,
      archivedAt: pets.archivedAt,
    })
    .from(clinicPatients)
    .innerJoin(pets, eq(pets.id, clinicPatients.petId))
    .where(
      and(
        eq(clinicPatients.clinicId, clinicId),
        inArray(clinicPatients.clinicOwnerId, ownerIds),
      ),
    )
    .orderBy(pets.name);

  const petsByOwner = new Map<string, OwnerPet[]>();
  for (const pet of petRows) {
    if (!pet.ownerId) continue;
    const list = petsByOwner.get(pet.ownerId) ?? [];
    list.push({
      id: pet.id,
      name: pet.name,
      speciesCode: pet.speciesCode,
      archived: pet.archivedAt !== null,
    });
    petsByOwner.set(pet.ownerId, list);
  }

  return rows.map((row) => {
    const displayName =
      composeDisplayName({
        title: row.title,
        givenNames: row.givenNames,
        paternalSurname: row.paternalSurname,
        maternalSurname: row.maternalSurname,
      }) || "Tutor sin nombre";
    return {
      ...row,
      displayName,
      phoneE164: ownerPhoneE164(row.phoneCountryCode, row.phoneNational),
      pets: petsByOwner.get(row.id) ?? [],
    };
  });
}

/** Cuántos tutores activos tiene la clínica, sin traerlos todos. */
export async function countOwners(clinicId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(clinicOwners)
    .where(eq(clinicOwners.clinicId, clinicId));
  return row?.total ?? 0;
}

/** Mascotas sin tutor asignado: son las que aparecen huérfanas en el listado. */
export async function countPetsWithoutOwner(clinicId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(clinicPatients)
    .innerJoin(pets, eq(pets.id, clinicPatients.petId))
    .where(
      and(
        eq(clinicPatients.clinicId, clinicId),
        isNull(clinicPatients.clinicOwnerId),
        isNull(pets.archivedAt),
      ),
    );
  return row?.total ?? 0;
}
