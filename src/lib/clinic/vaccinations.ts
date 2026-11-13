import "server-only";

import { and, asc, desc, eq, gte, isNull, lte } from "drizzle-orm";

import { db } from "@/db/client";
import {
  clinicOwners,
  clinicPatients,
  pets,
  people,
  vaccinationRecords,
  vaccineCatalog,
} from "@/db/schema";
import { composeDisplayName } from "@/lib/identity/names";

import { vaccinationStatus, type ClinicVaccinationStatus } from "./vaccination-status";

// El semáforo se prueba aparte, sin `server-only` de por medio.
export { vaccinationStatus, STATUS_LABEL, type ClinicVaccinationStatus } from "./vaccination-status";

/**
 * Vacunas de la clínica.
 *
 * El tutor ya podía anotar vacunas en su pasaporte, pero una clínica
 * necesitaba lo contrario: registrar la dosis que acaba de aplicar, con su
 * lote y su refuerzo, y saber a quién le toca la próxima sin abrir ficha por
 * ficha. Eso es lo que vive aquí.
 */

export type ClinicVaccinationRow = {  id: string;
  petId: string;
  petName: string;
  ownerName: string | null;
  vaccineName: string;
  administeredOn: string;
  nextDueOn: string | null;
  notes: string | null;
};

/**
 * Próximo refuerzo de cada vacuna, por mascota.
 *
 * Una mascota puede tener varias dosis de la misma vacuna; la que manda es la
 * última aplicada, porque es la que fija el refuerzo vigente.
 */
export async function listClinicVaccinations(
  clinicId: string,
  options: { from?: string; to?: string } = {},
): Promise<ClinicVaccinationRow[]> {
  const conditions = [eq(vaccinationRecords.clinicId, clinicId)];

  if (options.from) conditions.push(gte(vaccinationRecords.administeredOn, options.from));
  if (options.to) conditions.push(lte(vaccinationRecords.administeredOn, options.to));

  const ownerPerson = people;

  const rows = await db
    .select({
      id: vaccinationRecords.id,
      petId: vaccinationRecords.petId,
      petName: pets.name,
      givenNames: ownerPerson.givenNames,
      paternalSurname: ownerPerson.paternalSurname,
      maternalSurname: ownerPerson.maternalSurname,
      vaccineName: vaccineCatalog.name,
      administeredOn: vaccinationRecords.administeredOn,
      nextDueOn: vaccinationRecords.nextDueOn,
      notes: vaccinationRecords.notes,
    })
    .from(vaccinationRecords)
    .innerJoin(pets, eq(pets.id, vaccinationRecords.petId))
    .innerJoin(vaccineCatalog, eq(vaccineCatalog.code, vaccinationRecords.vaccineCode))
    // El tutor sale de la ficha de la clínica, no del dueño del pet: en la
    // clínica manda el responsable que se registró ahí.
    .leftJoin(clinicOwners, eq(clinicOwners.id, pets.clinicOwnerId))
    .leftJoin(ownerPerson, eq(ownerPerson.id, clinicOwners.personId))
    .where(and(...conditions))
    .orderBy(desc(vaccinationRecords.administeredOn), asc(pets.name))
    .limit(300);

  return rows.map((row) => ({
    id: row.id,
    petId: row.petId,
    petName: row.petName,
    ownerName:
      row.givenNames && row.paternalSurname && row.maternalSurname
        ? composeDisplayName({
            givenNames: row.givenNames,
            paternalSurname: row.paternalSurname,
            maternalSurname: row.maternalSurname,
          })
        : null,
    vaccineName: row.vaccineName,
    administeredOn: row.administeredOn,
    nextDueOn: row.nextDueOn,
    notes: row.notes,
  }));
}

/**
 * Vacunas con refuerzo pendiente, de todas las mascotas de la clínica.
 *
 * Es la lista de trabajo diaria: a quién hay que llamar esta semana.
 */
export async function listPendingVaccinations(
  clinicId: string,
  now: Date = new Date(),
): Promise<(ClinicVaccinationRow & { status: ClinicVaccinationStatus; daysLeft: number })[]> {
  const rows = await listClinicVaccinations(clinicId);
  const today = now.toISOString().slice(0, 10);

  return rows
    .filter((row) => row.nextDueOn !== null)
    .map((row) => {
      const due = new Date(`${row.nextDueOn}T12:00:00-05:00`);
      const daysLeft = Math.round((due.getTime() - new Date(`${today}T12:00:00-05:00`).getTime()) / 86_400_000);
      return { ...row, status: vaccinationStatus(row.nextDueOn, now), daysLeft };
    })
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

/** Registra una dosis aplicada en la clínica. */
export async function recordClinicVaccination(input: {
  clinicId: string;
  memberId: string | null;
  userId: string;
  petId: string;
  vaccineCode: string;
  administeredOn: string;
  nextDueOn: string | null;
  notes: string | null;
}) {
  // La mascota tiene que estar en la clínica: sin esto, cualquier id de
  // mascota del sistema serviría para escribir una vacuna ajena.
  const [link] = await db
    .select({ id: clinicPatients.id })
    .from(clinicPatients)
    .innerJoin(pets, eq(pets.id, clinicPatients.petId))
    .where(
      and(
        eq(clinicPatients.clinicId, input.clinicId),
        eq(clinicPatients.petId, input.petId),
        isNull(pets.archivedAt),
      ),
    )
    .limit(1);

  if (!link) return { ok: false as const, error: "Esa mascota no está en tu clínica." };

  const [vaccine] = await db
    .select({ code: vaccineCatalog.code })
    .from(vaccineCatalog)
    .where(and(eq(vaccineCatalog.code, input.vaccineCode), eq(vaccineCatalog.isActive, true)))
    .limit(1);

  if (!vaccine) return { ok: false as const, error: "Selecciona una vacuna válida." };

  if (input.nextDueOn && input.nextDueOn < input.administeredOn) {
    return {
      ok: false as const,
      error: "La próxima dosis no puede ser anterior a la aplicación.",
    };
  }

  const [record] = await db
    .insert(vaccinationRecords)
    .values({
      petId: input.petId,
      clinicId: input.clinicId,
      recordedByMemberId: input.memberId,
      vaccineCode: vaccine.code,
      administeredOn: input.administeredOn,
      nextDueOn: input.nextDueOn,
      notes: input.notes,
      recordedByUserId: input.userId,
    })
    .returning({ id: vaccinationRecords.id });

  return { ok: true as const, id: record.id };
}