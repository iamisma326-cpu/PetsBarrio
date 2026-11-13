import "server-only";

import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { db } from "@/db/client";
import { clinicMembers, people, pets, surgeries } from "@/db/schema";
import { composeDisplayName } from "@/lib/identity/names";

import { canTransition, type SurgeryStatus } from "./surgeries";

const cirujano = alias(clinicMembers, "cirujano");
const cirujanoPersona = alias(people, "cirujano_persona");

export type SurgerySummary = {
  id: string;
  petId: string;
  petName: string;
  speciesCode: string;
  procedureName: string;
  scheduledAt: string;
  anesthesiaType: string;
  status: SurgeryStatus;
  preparation: string | null;
  findings: string | null;
  observations: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  surgeonName: string | null;
};

const columnas = {
  id: surgeries.id,
  petId: surgeries.petId,
  petName: pets.name,
  speciesCode: pets.speciesCode,
  procedureName: surgeries.procedureName,
  scheduledAt: surgeries.scheduledAt,
  anesthesiaType: surgeries.anesthesiaType,
  status: surgeries.status,
  preparation: surgeries.preparation,
  findings: surgeries.findings,
  observations: surgeries.observations,
  startedAt: surgeries.startedAt,
  finishedAt: surgeries.finishedAt,
  givenNames: cirujanoPersona.givenNames,
  paternalSurname: cirujanoPersona.paternalSurname,
  maternalSurname: cirujanoPersona.maternalSurname,
  memberName: cirujano.displayName,
};

function mapRow(row: {
  id: string;
  petId: string;
  petName: string;
  speciesCode: string;
  procedureName: string;
  scheduledAt: Date;
  anesthesiaType: string;
  status: string;
  preparation: string | null;
  findings: string | null;
  observations: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  givenNames: string | null;
  paternalSurname: string | null;
  maternalSurname: string | null;
  memberName: string | null;
}): SurgerySummary {
  return {
    id: row.id,
    petId: row.petId,
    petName: row.petName,
    speciesCode: row.speciesCode,
    procedureName: row.procedureName,
    scheduledAt: row.scheduledAt.toISOString(),
    anesthesiaType: row.anesthesiaType,
    status: row.status as SurgeryStatus,
    preparation: row.preparation,
    findings: row.findings,
    observations: row.observations,
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
    surgeonName:
      composeDisplayName({
        givenNames: row.givenNames ?? "",
        paternalSurname: row.paternalSurname ?? "",
        maternalSurname: row.maternalSurname ?? "",
      }) ||
      row.memberName ||
      null,
  };
}

/**
 * Cirugías de una clínica.
 *
 * El filtro por rango de fechas se hace en SQL porque la agenda quirúrgica se
 * consulta casi siempre por día o por semana: traer todo y filtrar en memoria
 * funcionaría hoy y dejaría de funcionar cuando haya historial.
 */
export async function listSurgeries(
  clinicId: string,
  options: { petId?: string; status?: string; desde?: string; hasta?: string; limit?: number } = {},
): Promise<SurgerySummary[]> {
  const filters = [eq(surgeries.clinicId, clinicId)];
  if (options.petId) filters.push(eq(surgeries.petId, options.petId));
  if (options.status) filters.push(eq(surgeries.status, options.status));
  if (options.desde) filters.push(gte(surgeries.scheduledAt, new Date(options.desde)));
  if (options.hasta) filters.push(lte(surgeries.scheduledAt, new Date(options.hasta)));

  const rows = await db
    .select(columnas)
    .from(surgeries)
    .innerJoin(pets, eq(pets.id, surgeries.petId))
    .leftJoin(cirujano, eq(cirujano.id, surgeries.surgeonMemberId))
    .leftJoin(cirujanoPersona, eq(cirujanoPersona.id, cirujano.personId))
    .where(and(...filters))
    .orderBy(desc(surgeries.scheduledAt))
    .limit(options.limit ?? 200);

  return rows.map(mapRow);
}

export async function getSurgery(clinicId: string, id: string): Promise<SurgerySummary | null> {
  const [row] = await db
    .select(columnas)
    .from(surgeries)
    .innerJoin(pets, eq(pets.id, surgeries.petId))
    .leftJoin(cirujano, eq(cirujano.id, surgeries.surgeonMemberId))
    .leftJoin(cirujanoPersona, eq(cirujanoPersona.id, cirujano.personId))
    .where(and(eq(surgeries.id, id), eq(surgeries.clinicId, clinicId)))
    .limit(1);

  return row ? mapRow(row) : null;
}

/** Programa una cirugía. */
export async function createSurgery(input: {
  clinicId: string;
  petId: string;
  clinicalEntryId: string | null;
  surgeonMemberId: string | null;
  procedureName: string;
  scheduledAt: string;
  anesthesiaType: string;
  preparation: string | null;
  observations: string | null;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const [created] = await db
    .insert(surgeries)
    .values({
      clinicId: input.clinicId,
      petId: input.petId,
      clinicalEntryId: input.clinicalEntryId,
      surgeonMemberId: input.surgeonMemberId,
      procedureName: input.procedureName,
      scheduledAt: new Date(input.scheduledAt),
      anesthesiaType: input.anesthesiaType,
      preparation: input.preparation,
      observations: input.observations,
      status: "programada",
    })
    .returning({ id: surgeries.id });

  return { ok: true, id: created.id };
}

/**
 * Cambia el estado de una cirugía.
 *
 * La transición se valida contra las reglas de `surgeries.ts` antes de
 * escribir: sin esto, un doble clic en "Completar" dejaría la cirugía cerrada
 * sin hora de fin y la restricción de la base la rechazaría con un error que
 * el usuario no sabría interpretar.
 */
export async function setSurgeryStatus(input: {
  clinicId: string;
  id: string;
  status: SurgeryStatus;
  findings?: string | null;
  observations?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const [actual] = await db
    .select({ status: surgeries.status, startedAt: surgeries.startedAt })
    .from(surgeries)
    .where(and(eq(surgeries.id, input.id), eq(surgeries.clinicId, input.clinicId)))
    .limit(1);

  if (!actual) {
    return { ok: false, error: "Esa cirugía no pertenece a esta clínica." };
  }

  const desde = actual.status as SurgeryStatus;
  if (!canTransition(desde, input.status)) {
    return {
      ok: false,
      error: `No se puede pasar de "${desde}" a "${input.status}".`,
    };
  }

  const now = new Date();
  await db
    .update(surgeries)
    .set({
      status: input.status,
      // La hora de inicio se marca sola al entrar a quirófano: pedirla a mano
      // es un dato que se olvida y luego no hay forma de calcular la duración.
      ...(input.status === "en_curso" && !actual.startedAt ? { startedAt: now } : {}),
      // Ídem con el fin, y la restricción de la base exige que exista.
      ...(input.status === "completada" ? { finishedAt: now } : {}),
      ...(input.findings !== undefined ? { findings: input.findings } : {}),
      ...(input.observations !== undefined ? { observations: input.observations } : {}),
      updatedAt: now,
    })
    .where(and(eq(surgeries.id, input.id), eq(surgeries.clinicId, input.clinicId)));

  return { ok: true };
}

/** Edita los datos clínicos de una cirugía ya registrada. */
export async function updateSurgery(input: {
  clinicId: string;
  id: string;
  procedureName?: string;
  scheduledAt?: string;
  anesthesiaType?: string;
  preparation?: string | null;
  findings?: string | null;
  observations?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const [actual] = await db
    .select({ id: surgeries.id, status: surgeries.status })
    .from(surgeries)
    .where(and(eq(surgeries.id, input.id), eq(surgeries.clinicId, input.clinicId)))
    .limit(1);

  if (!actual) {
    return { ok: false, error: "Esa cirugía no pertenece a esta clínica." };
  }

  // El estado no se toca aquí: para eso está setSurgeryStatus, que valida la
  // transición. Editar los datos de una cirugía cerrada sí se permite, porque
  // los hallazgos a veces se escriben después de salir de quirófano.
  await db
    .update(surgeries)
    .set({
      ...(input.procedureName !== undefined ? { procedureName: input.procedureName } : {}),
      ...(input.scheduledAt !== undefined ? { scheduledAt: new Date(input.scheduledAt) } : {}),
      ...(input.anesthesiaType !== undefined ? { anesthesiaType: input.anesthesiaType } : {}),
      ...(input.preparation !== undefined ? { preparation: input.preparation } : {}),
      ...(input.findings !== undefined ? { findings: input.findings } : {}),
      ...(input.observations !== undefined ? { observations: input.observations } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(surgeries.id, input.id), eq(surgeries.clinicId, input.clinicId)));

  return { ok: true };
}

/** Cirugías del día, para la agenda quirúrgica. */
export async function listSurgeriesForDay(
  clinicId: string,
  desde: string,
  hasta: string,
): Promise<SurgerySummary[]> {
  const rows = await db
    .select(columnas)
    .from(surgeries)
    .innerJoin(pets, eq(pets.id, surgeries.petId))
    .leftJoin(cirujano, eq(cirujano.id, surgeries.surgeonMemberId))
    .leftJoin(cirujanoPersona, eq(cirujanoPersona.id, cirujano.personId))
    .where(
      and(
        eq(surgeries.clinicId, clinicId),
        gte(surgeries.scheduledAt, new Date(desde)),
        lte(surgeries.scheduledAt, new Date(hasta)),
      ),
    )
    .orderBy(asc(surgeries.scheduledAt))
    .limit(100);

  return rows.map(mapRow);
}
