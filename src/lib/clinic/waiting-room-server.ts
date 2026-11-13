import "server-only";

import { and, eq, gte, lt } from "drizzle-orm";

import { db } from "@/db/client";
import { authUser } from "@/db/schema/auth";
import {
  appointments,
  clinicOwners,
  clinicPatients,
  people,
  pets,
  userProfiles,
} from "@/db/schema";
import { composeDisplayName } from "@/lib/identity/names";
import { sql } from "drizzle-orm";

import { buildWaitingRoom, type WaitingRow } from "./waiting-room";

/**
 * Citas de hoy y su estado en la sala de espera.
 *
 * El día se corta en hora de Lima, no en UTC: a las 20:00 de Lima en UTC ya
 * es el día siguiente, y sin el desfase la sala se vaciaría a media tarde.
 */
const LIMA_OFFSET_HOURS = -5;

export function limaDayRange(now: Date = new Date()): { from: Date; to: Date } {
  const lima = new Date(now.getTime() + LIMA_OFFSET_HOURS * 3_600_000);
  const year = lima.getUTCFullYear();
  const month = lima.getUTCMonth();
  const day = lima.getUTCDate();

  // Medianoche de Lima = 05:00 UTC del mismo día.
  const from = new Date(Date.UTC(year, month, day, -LIMA_OFFSET_HOURS, 0, 0));
  const to = new Date(from.getTime() + 86_400_000);

  return { from, to };
}

export type WaitingRoomEntry = WaitingRow & {
  petName: string | null;
  ownerName: string | null;
  ownerPhone: string | null;
  serviceType: string;
  reason: string | null;
  scheduledFor: string;
};

export async function getWaitingRoom(
  clinicId: string,
  now: Date = new Date(),
): Promise<WaitingRoomEntry[]> {
  const { from, to } = limaDayRange(now);

  const rows = await db
    .select({
      id: appointments.id,
      scheduledFor: appointments.scheduledFor,
      durationMinutes: appointments.durationMinutes,
      status: appointments.status,
      checkedInAt: appointments.checkedInAt,
      startedAt: appointments.startedAt,
      completedAt: appointments.completedAt,
      serviceType: appointments.serviceType,
      reason: appointments.reason,
      petName: pets.name,
      givenNames: people.givenNames,
      paternalSurname: people.paternalSurname,
      maternalSurname: people.maternalSurname,
      phoneCountryCode: clinicOwners.phoneCountryCode,
      phoneNational: clinicOwners.phoneNational,
      accountGivenNames: userProfiles.givenNames,
      accountSurnames: userProfiles.surnames,
      accountUserName: authUser.name,
    })
    .from(appointments)
    .leftJoin(pets, eq(pets.id, appointments.petId))
    // El tutor cuelga de `clinic_patients`, que es donde la clínica guarda a
    // su responsable; `pets.clinic_owner_id` suele venir vacío en la ficha.
    .leftJoin(
      clinicPatients,
      and(eq(clinicPatients.petId, appointments.petId), eq(clinicPatients.clinicId, clinicId)),
    )
    .leftJoin(clinicOwners, eq(clinicOwners.id, clinicPatients.clinicOwnerId))
    .leftJoin(people, eq(people.id, clinicOwners.personId))
    // Respaldo para las mascotas que pertenecen a una cuenta de VetBarrio:
    // sin esto la columna Tutor sale vacía en casi todas las citas.
    .leftJoin(userProfiles, eq(userProfiles.userId, pets.ownerId))
    // Último recurso: el nombre de la cuenta. Muchas cuentas antiguas (y las
    // de demostración) no tienen perfil, y sin esto la recepción veía la
    // columna Tutor en blanco.
    .leftJoin(authUser, sql`${authUser.id}::text = ${pets.ownerId}`)
    .where(
      and(
        eq(appointments.clinicId, clinicId),
        gte(appointments.scheduledFor, from),
        lt(appointments.scheduledFor, to),
      ),
    )
    .orderBy(appointments.scheduledFor)
    .limit(200);

  const states = buildWaitingRoom(
    rows.map((row) => ({
      id: row.id,
      scheduledFor: row.scheduledFor.toISOString(),
      durationMinutes: row.durationMinutes,
      status: row.status,
      checkedInAt: row.checkedInAt ? row.checkedInAt.toISOString() : null,
      startedAt: row.startedAt ? row.startedAt.toISOString() : null,
      completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    })),
    now,
  );

  const byId = new Map(rows.map((row) => [row.id, row]));

  return states.map((state) => {
    const row = byId.get(state.id)!;
    return {
      ...state,
      petName: row.petName ?? null,
      ownerName: row.givenNames
        ? composeDisplayName({
            givenNames: row.givenNames,
            paternalSurname: row.paternalSurname ?? "",
            maternalSurname: row.maternalSurname ?? "",
          })
        : (row.accountGivenNames ?? row.accountSurnames ?? row.accountUserName ?? null),
      ownerPhone: row.phoneNational
        ? `${row.phoneCountryCode ?? "+51"}${row.phoneNational.replace(/\D/g, "")}`
        : null,
      serviceType: row.serviceType,
      reason: row.reason,
      scheduledFor: row.scheduledFor.toISOString(),
    };
  });
}

/**
 * Marca la llegada o el inicio de la atención.
 *
 * Cada paso sella su propia hora y no borra la anterior: con ambas fechas se
 * puede medir cuánto esperó realmente el paciente, que es el dato que la
 * clínica termina revisando.
 */
export async function setWaitingStep(
  clinicId: string,
  appointmentId: string,
  step: "check_in" | "start" | "complete" | "no_show",
): Promise<{ ok: true } | { ok: false; error: string }> {
  const now = new Date();

  const patch =
    step === "check_in"
      ? { checkedInAt: now, status: "confirmed", updatedAt: now }
      : step === "start"
        ? { startedAt: now, checkedInAt: now, status: "confirmed", updatedAt: now }
        : step === "complete"
          ? { completedAt: now, status: "completed", updatedAt: now }
          : { status: "no_show", updatedAt: now };

  const [updated] = await db
    .update(appointments)
    .set(patch)
    .where(and(eq(appointments.id, appointmentId), eq(appointments.clinicId, clinicId)))
    .returning({ id: appointments.id });

  if (!updated) return { ok: false, error: "No encontramos esa cita en tu clínica." };
  return { ok: true };
}
