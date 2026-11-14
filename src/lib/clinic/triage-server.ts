import "server-only";

import { and, desc, eq, gte, lte } from "drizzle-orm";

import { db } from "@/db/client";
import { pets, triages } from "@/db/schema";

import { getPetOwnerName } from "./access";
import {
  normalizarHallazgos,
  normalizarRecomendaciones,
  type SistemaExamen,
  type TriajeStatus,
} from "./triage";

export type TriajeRegistro = {
  id: string;
  petId: string;
  petName: string;
  ownerName: string | null;
  attendedAt: string;
  status: TriajeStatus;
  weightKg: number | null;
  temperatureC: number | null;
  fcLpm: number | null;
  frRpm: number | null;
  tllcSegundos: number | null;
  hydration: string | null;
  painScore: number | null;
  exam: Record<SistemaExamen, string[]>;
  recommendations: string[];
  notes: string | null;
};

const SISTEMAS: SistemaExamen[] = ["eyes", "ears", "skin", "mouth", "coat"];

function mapRow(row: {
  id: string;
  petId: string;
  petName: string | null;
  attendedAt: Date;
  status: string;
  weightKg: string | null;
  temperatureC: string | null;
  fcLpm: number | null;
  frRpm: number | null;
  tllcSegundos: number | null;
  hydration: string | null;
  painScore: number | null;
  eyes: unknown;
  ears: unknown;
  skin: unknown;
  mouth: unknown;
  coat: unknown;
  recommendations: unknown;
  notes: string | null;
}): Omit<TriajeRegistro, "ownerName"> {
  const exam = {} as Record<SistemaExamen, string[]>;
  const crudos: Record<string, unknown> = {
    eyes: row.eyes,
    ears: row.ears,
    skin: row.skin,
    mouth: row.mouth,
    coat: row.coat,
  };
  for (const sistema of SISTEMAS) {
    exam[sistema] = normalizarHallazgos(sistema, crudos[sistema]);
  }

  return {
    id: row.id,
    petId: row.petId,
    petName: row.petName ?? "—",
    attendedAt: row.attendedAt.toISOString(),
    status: row.status as TriajeStatus,
    weightKg: row.weightKg === null ? null : Number(row.weightKg),
    temperatureC: row.temperatureC === null ? null : Number(row.temperatureC),
    fcLpm: row.fcLpm,
    frRpm: row.frRpm,
    tllcSegundos: row.tllcSegundos,
    hydration: row.hydration,
    painScore: row.painScore,
    exam,
    recommendations: normalizarRecomendaciones(row.recommendations),
    notes: row.notes,
  };
}

const selection = {
  id: triages.id,
  petId: triages.petId,
  petName: pets.name,
  attendedAt: triages.attendedAt,
  status: triages.status,
  weightKg: triages.weightKg,
  temperatureC: triages.temperatureC,
  fcLpm: triages.fcLpm,
  frRpm: triages.frRpm,
  tllcSegundos: triages.tllcSegundos,
  hydration: triages.hydration,
  painScore: triages.painScore,
  eyes: triages.eyes,
  ears: triages.ears,
  skin: triages.skin,
  mouth: triages.mouth,
  coat: triages.coat,
  recommendations: triages.recommendations,
  notes: triages.notes,
};

/**
 * Asigna el nombre del tutor a una lista de triajes.
 *
 * Se agrupa por mascota y se resuelve una vez por cada una: la cadena de
 * resolución del tutor hace varios joins y repetirla por fila multiplica el
 * coste sin aportar nada.
 */
async function conTutor(
  clinicId: string,
  rows: TriajeRegistro[],
): Promise<TriajeRegistro[]> {
  const cache = new Map<string, string | null>();
  for (const row of rows) {
    if (!cache.has(row.petId)) {
      cache.set(row.petId, await getPetOwnerName(clinicId, row.petId));
    }
  }
  return rows.map((row) => ({ ...row, ownerName: cache.get(row.petId) ?? null }));
}

/** Triajes de hoy (o del rango pedido), lo más reciente primero. */
export async function listTriages(
  clinicId: string,
  options: { from?: string; to?: string; petId?: string; limit?: number } = {},
): Promise<TriajeRegistro[]> {
  const filtros = [eq(triages.clinicId, clinicId)];

  if (options.petId) {
    filtros.push(eq(triages.petId, options.petId));
  }
  if (options.from) {
    filtros.push(gte(triages.attendedAt, new Date(options.from)));
  }
  if (options.to) {
    filtros.push(lte(triages.attendedAt, new Date(options.to)));
  }

  const rows = await db
    .select(selection)
    .from(triages)
    .innerJoin(pets, eq(pets.id, triages.petId))
    .where(and(...filtros))
    .orderBy(desc(triages.attendedAt))
    .limit(options.limit ?? 100);

  return conTutor(clinicId, rows.map(mapRow) as TriajeRegistro[]);
}

export async function getTriaje(clinicId: string, id: string): Promise<TriajeRegistro | null> {
  const [row] = await db
    .select(selection)
    .from(triages)
    .innerJoin(pets, eq(pets.id, triages.petId))
    .where(and(eq(triages.id, id), eq(triages.clinicId, clinicId)))
    .limit(1);

  if (!row) return null;
  const [completo] = await conTutor(clinicId, [mapRow(row) as TriajeRegistro]);
  return completo ?? null;
}

export type NuevoTriaje = {
  clinicId: string;
  petId: string;
  memberId: string | null;
  clinicalEntryId: string | null;
  appointmentId: string | null;
  weightKg: number | null;
  temperatureC: number | null;
  fcLpm: number | null;
  frRpm: number | null;
  tllcSegundos: number | null;
  hydration: string | null;
  painScore: number | null;
  exam: Partial<Record<SistemaExamen, unknown>>;
  recommendations: unknown;
  notes: string | null;
};

export async function createTriaje(
  input: NuevoTriaje,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const [mascota] = await db
    .select({ id: pets.id })
    .from(pets)
    .where(eq(pets.id, input.petId))
    .limit(1);

  if (!mascota) {
    return { ok: false, error: "Esa mascota no existe." };
  }

  // Los hallazgos se normalizan antes de guardar: la columna es jsonb libre y
  // sin esto un cliente antiguo podría meter códigos que ya no existen.
  const exam: Record<string, string[]> = {};
  for (const sistema of SISTEMAS) {
    const limpio = normalizarHallazgos(sistema, input.exam[sistema]);
    // Se guarda la lista vacía en vez de omitir la clave, para que el examen
    // quede completo: "revisado y sin hallazgos" no es lo mismo que "no se
    // revisó".
    exam[sistema] = limpio;
  }

  const [creado] = await db
    .insert(triages)
    .values({
      clinicId: input.clinicId,
      petId: input.petId,
      clinicalEntryId: input.clinicalEntryId,
      appointmentId: input.appointmentId,
      attendedByMemberId: input.memberId,
      weightKg: input.weightKg === null ? null : String(input.weightKg),
      temperatureC: input.temperatureC === null ? null : String(input.temperatureC),
      fcLpm: input.fcLpm,
      frRpm: input.frRpm,
      tllcSegundos: input.tllcSegundos,
      hydration: input.hydration,
      painScore: input.painScore,
      eyes: exam.eyes,
      ears: exam.ears,
      skin: exam.skin,
      mouth: exam.mouth,
      coat: exam.coat,
      recommendations: normalizarRecomendaciones(input.recommendations),
      notes: input.notes,
    })
    .returning({ id: triages.id });

  return { ok: true, id: creado.id };
}

/**
 * Cambia el estado de un triaje.
 *
 * `atendido` se marca cuando el veterinario ya lo leyó; `descartado` cuando el
 * paciente se fue sin consulta. No se borra: que alguien se vaya sin ser
 * atendido es información clínica y de gestión.
 */
export async function setTriajeStatus(input: {
  clinicId: string;
  id: string;
  status: TriajeStatus;
  clinicalEntryId?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const [existente] = await db
    .select({ id: triages.id })
    .from(triages)
    .where(and(eq(triages.id, input.id), eq(triages.clinicId, input.clinicId)))
    .limit(1);

  if (!existente) {
    return { ok: false, error: "Ese triaje no pertenece a esta clínica." };
  }

  await db
    .update(triages)
    .set({
      status: input.status,
      ...(input.clinicalEntryId !== undefined ? { clinicalEntryId: input.clinicalEntryId } : {}),
      updatedAt: new Date(),
    })
    .where(eq(triages.id, input.id));

  return { ok: true };
}
