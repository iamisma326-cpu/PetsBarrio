import "server-only";

import { desc, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { vaccinationRecords, vaccineCatalog } from "@/db/schema";

export type VaccinationView = {
  id: string;
  vaccineName: string;
  administeredOn: string;
  nextDueOn: string | null;
  verifiedAt: string | null;
};

/**
 * Vacunas que el tutor compartió en el pasaporte.
 * La clínica solo lee: el registro lo administra el tutor.
 */
export async function vaccinationsView(petId: string): Promise<VaccinationView[]> {
  const rows = await db
    .select({
      id: vaccinationRecords.id,
      vaccineName: vaccineCatalog.name,
      administeredOn: vaccinationRecords.administeredOn,
      nextDueOn: vaccinationRecords.nextDueOn,
      verifiedAt: vaccinationRecords.verifiedAt,
    })
    .from(vaccinationRecords)
    .innerJoin(vaccineCatalog, eq(vaccineCatalog.code, vaccinationRecords.vaccineCode))
    .where(eq(vaccinationRecords.petId, petId))
    .orderBy(desc(vaccinationRecords.administeredOn))
    .limit(50);

  return rows.map((row) => ({
    id: row.id,
    vaccineName: row.vaccineName,
    administeredOn: row.administeredOn,
    nextDueOn: row.nextDueOn,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
  }));
}
