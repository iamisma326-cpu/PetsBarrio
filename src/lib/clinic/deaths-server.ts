import "server-only";

import { and, desc, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { clinicMembers, petDeaths, pets } from "@/db/schema";

import { getPetOwnerName } from "./access";
import {
  fechaCoherente,
  pendientesDefuncion,
  type AuthorizationStatus,
  type DeathPlace,
} from "./death";

export type Defuncion = {
  id: string;
  petId: string;
  petName: string;
  ownerName: string | null;
  occurredAt: string;
  place: DeathPlace;
  placeDetail: string | null;
  cause: string | null;
  veterinarianMemberId: string | null;
  veterinarianName: string | null;
  witnessName: string | null;
  authorizationStatus: AuthorizationStatus;
  authorizationUrl: string | null;
  authorizationAt: string | null;
  comments: string | null;
  pendientes: string[];
};

export async function listDeaths(clinicId: string): Promise<Defuncion[]> {
  const rows = await db
    .select({
      id: petDeaths.id,
      petId: petDeaths.petId,
      petName: pets.name,
      occurredAt: petDeaths.occurredAt,
      place: petDeaths.place,
      placeDetail: petDeaths.placeDetail,
      cause: petDeaths.cause,
      veterinarianMemberId: petDeaths.veterinarianMemberId,
      veterinarianName: clinicMembers.displayName,
      witnessName: petDeaths.witnessName,
      authorizationStatus: petDeaths.authorizationStatus,
      authorizationUrl: petDeaths.authorizationUrl,
      authorizationAt: petDeaths.authorizationAt,
      comments: petDeaths.comments,
    })
    .from(petDeaths)
    .innerJoin(pets, eq(pets.id, petDeaths.petId))
    .leftJoin(clinicMembers, eq(clinicMembers.id, petDeaths.veterinarianMemberId))
    .where(eq(petDeaths.clinicId, clinicId))
    .orderBy(desc(petDeaths.occurredAt))
    .limit(200);

  const cache = new Map<string, string | null>();
  const resultado: Defuncion[] = [];

  for (const row of rows) {
    if (!cache.has(row.petId)) {
      cache.set(row.petId, await getPetOwnerName(clinicId, row.petId));
    }
    resultado.push({
      id: row.id,
      petId: row.petId,
      petName: row.petName,
      ownerName: cache.get(row.petId) ?? null,
      occurredAt: row.occurredAt.toISOString(),
      place: row.place as DeathPlace,
      placeDetail: row.placeDetail,
      cause: row.cause,
      veterinarianMemberId: row.veterinarianMemberId,
      veterinarianName: row.veterinarianName,
      witnessName: row.witnessName,
      authorizationStatus: row.authorizationStatus as AuthorizationStatus,
      authorizationUrl: row.authorizationUrl,
      authorizationAt: row.authorizationAt ? row.authorizationAt.toISOString() : null,
      comments: row.comments,
      pendientes: pendientesDefuncion({
        occurredAt: row.occurredAt.toISOString(),
        place: row.place,
        veterinarianMemberId: row.veterinarianMemberId,
        authorizationStatus: row.authorizationStatus,
        authorizationAt: row.authorizationAt ? row.authorizationAt.toISOString() : null,
      }),
    });
  }

  return resultado;
}

export async function getDeath(clinicId: string, petId: string): Promise<Defuncion | null> {
  const defunciones = await listDeaths(clinicId);
  return defunciones.find((item) => item.petId === petId) ?? null;
}

export type NuevaDefuncion = {
  clinicId: string;
  petId: string;
  memberId: string | null;
  occurredAt: string;
  place: DeathPlace;
  placeDetail: string | null;
  cause: string | null;
  veterinarianMemberId: string | null;
  witnessName: string | null;
  authorizationStatus: AuthorizationStatus;
  authorizationUrl: string | null;
  comments: string | null;
};

/**
 * Registra la defunción y marca la mascota como fallecida.
 *
 * Las dos escrituras van en una transacción: si se marcara primero la mascota
 * y fallara el insert, quedaría una mascota fallecida sin ninguna constancia
 * de qué pasó, que es exactamente el estado que se quiere evitar.
 */
export async function createDeath(
  input: NuevaDefuncion,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const [mascota] = await db
    .select({ id: pets.id })
    .from(pets)
    .where(eq(pets.id, input.petId))
    .limit(1);

  if (!mascota) {
    return { ok: false, error: "Esa mascota no existe." };
  }

  if (!fechaCoherente(input.occurredAt, new Date().toISOString())) {
    return { ok: false, error: "La fecha de fallecimiento no puede ser futura." };
  }

  // Un registro por mascota: dos constancias del mismo deceso se contradicen
  // y no hay forma de saber cuál vale.
  const [existente] = await db
    .select({ id: petDeaths.id })
    .from(petDeaths)
    .where(eq(petDeaths.petId, input.petId))
    .limit(1);

  if (existente) {
    return { ok: false, error: "Esa mascota ya tiene una defunción registrada." };
  }

  const authorizationAt = input.authorizationStatus === "firmada" ? new Date() : null;

  try {
    const id = await db.transaction(async (tx) => {
      const [creado] = await tx
        .insert(petDeaths)
        .values({
          clinicId: input.clinicId,
          petId: input.petId,
          occurredAt: new Date(input.occurredAt),
          place: input.place,
          placeDetail: input.placeDetail,
          cause: input.cause,
          veterinarianMemberId: input.veterinarianMemberId,
          witnessName: input.witnessName,
          authorizationStatus: input.authorizationStatus,
          authorizationUrl: input.authorizationUrl,
          authorizationAt,
          comments: input.comments,
          createdByMemberId: input.memberId,
        })
        .returning({ id: petDeaths.id });

      await tx
        .update(pets)
        .set({ lifeStatus: "deceased", updatedAt: new Date() })
        .where(eq(pets.id, input.petId));

      return creado.id;
    });

    return { ok: true, id };
  } catch (error) {
    // El índice único es la última barrera: entre la comprobación y el insert
    // otra petición pudo crear el mismo registro.
    const mensaje = error instanceof Error ? error.message : "";
    if (mensaje.includes("pet_deaths_unique_per_pet")) {
      return { ok: false, error: "Esa mascota ya tiene una defunción registrada." };
    }
    throw error;
  }
}

/** Actualiza la autorización de retiro o cremación. */
export async function setAuthorization(input: {
  clinicId: string;
  id: string;
  status: AuthorizationStatus;
  url: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const [existente] = await db
    .select({ id: petDeaths.id })
    .from(petDeaths)
    .where(and(eq(petDeaths.id, input.id), eq(petDeaths.clinicId, input.clinicId)))
    .limit(1);

  if (!existente) {
    return { ok: false, error: "Esa defunción no pertenece a esta clínica." };
  }

  await db
    .update(petDeaths)
    .set({
      authorizationStatus: input.status,
      authorizationUrl: input.url,
      // Al firmar se marca la fecha; al volver a pendiente se limpia, porque
      // una fecha de firma con estado pendiente se contradice.
      authorizationAt: input.status === "firmada" ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(petDeaths.id, input.id));

  return { ok: true };
}
