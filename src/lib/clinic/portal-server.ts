import "server-only";

import { and, desc, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/db/client";
import {
  clinicalEntries,
  clinics,
  pets,
  recordPortalLinks,
  vaccinationRecords,
  vaccineCatalog,
} from "@/db/schema";
import { todayInLima } from "@/lib/clinic/batch-format";
import { generateShareToken, hashShareToken } from "@/lib/clinic/share-link";
import { getPetOwnerName } from "@/lib/clinic/access";

import {
  PORTAL_LINK_DAYS,
  PORTAL_LINK_MAX_DAYS,
  buildPortalMessage,
  filasDelPdf,
  ordenarHistorial,
  type EntradaHistorial,
  type HistorialPortal,
} from "./portal";

/**
 * Crea un enlace al historial del tutor.
 *
 * Revoca el anterior antes de crear uno nuevo: la tabla tiene un índice único
 * de enlaces vigentes por paciente, así que dos vivos harían fallar el INSERT.
 * Además, revocar el viejo es lo correcto: si se compartió por error, el
 * enlace viejo no debe seguir sirviendo.
 */
export async function createPortalLink(input: {
  clinicId: string;
  petId: string;
  memberId: string | null;
  includeBilling: boolean;
  days?: number;
}): Promise<
  { ok: true; url: string; token: string; expiresAt: string; message: string } | { ok: false; error: string }
> {
  const [mascota] = await db
    .select({ id: pets.id, name: pets.name })
    .from(pets)
    .where(eq(pets.id, input.petId))
    .limit(1);

  if (!mascota) return { ok: false, error: "Esa mascota no existe." };

  const [clinica] = await db
    .select({ name: clinics.name })
    .from(clinics)
    .where(eq(clinics.id, input.clinicId))
    .limit(1);

  if (!clinica) return { ok: false, error: "Esa clínica no existe." };

  const dias = Math.min(Math.max(1, input.days ?? PORTAL_LINK_DAYS), PORTAL_LINK_MAX_DAYS);
  const token = generateShareToken();
  const expiresAt = new Date(Date.now() + dias * 86_400_000);

  await db.transaction(async (tx) => {
    await tx
      .update(recordPortalLinks)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(recordPortalLinks.clinicId, input.clinicId),
          eq(recordPortalLinks.petId, input.petId),
          isNull(recordPortalLinks.revokedAt),
        ),
      );

    await tx.insert(recordPortalLinks).values({
      clinicId: input.clinicId,
      petId: input.petId,
      tokenHash: hashShareToken(token),
      expiresAt,
      includeBilling: input.includeBilling,
      createdByMemberId: input.memberId,
    });
  });

  // Misma variable que el resto de enlaces compartidos (`APP_URL`). Antes
  // leía `NEXT_PUBLIC_APP_URL`, que nadie define: el enlace salía siempre
  // apuntando a producción incluso en local, así que al probar se mandaba al
  // tutor a la web real con un token de la base de desarrollo.
  const base = process.env.APP_URL ?? "https://petsbarrio.vercel.app";
  const url = `${base.replace(/\/$/, "")}/h/${token}`;

  return {
    ok: true,
    token,
    url,
    expiresAt: expiresAt.toISOString(),
    message: buildPortalMessage({ petName: mascota.name, clinicName: clinica.name, url }),
  };
}

/** Revoca el enlace vigente de una mascota, si lo hay. */
export async function revokePortalLink(input: {
  clinicId: string;
  petId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const revocados = await db
    .update(recordPortalLinks)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(recordPortalLinks.clinicId, input.clinicId),
        eq(recordPortalLinks.petId, input.petId),
        isNull(recordPortalLinks.revokedAt),
      ),
    )
    .returning({ id: recordPortalLinks.id });

  if (revocados.length === 0) return { ok: false, error: "Esa mascota no tiene un enlace vigente." };
  return { ok: true };
}

/** Estado del enlace de una mascota, para mostrarlo en la ficha. */
export async function getPortalLinkState(clinicId: string, petId: string) {
  const [fila] = await db
    .select({
      id: recordPortalLinks.id,
      expiresAt: recordPortalLinks.expiresAt,
      includeBilling: recordPortalLinks.includeBilling,
      accessCount: recordPortalLinks.accessCount,
      lastAccessAt: recordPortalLinks.lastAccessAt,
      createdAt: recordPortalLinks.createdAt,
    })
    .from(recordPortalLinks)
    .where(
      and(
        eq(recordPortalLinks.clinicId, clinicId),
        eq(recordPortalLinks.petId, petId),
        isNull(recordPortalLinks.revokedAt),
      ),
    )
    .limit(1);

  if (!fila) return null;

  return {
    ...fila,
    expiresAt: fila.expiresAt.toISOString(),
    createdAt: fila.createdAt.toISOString(),
    lastAccessAt: fila.lastAccessAt ? fila.lastAccessAt.toISOString() : null,
  };
}

/**
 * Resuelve un token del portal.
 *
 * Devuelve lo mismo para un token inválido y uno que no existe: si el mensaje
 * cambiara, un atacante podría distinguir "existe pero caducó" de "no existe" y
 * eso no le sirve de nada al tutor auténtico.
 */
export async function resolvePortalToken(token: string): Promise<
  | { ok: true; clinicId: string; petId: string; includeBilling: boolean }
  | { ok: false }
> {
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) return { ok: false };

  const hash = hashShareToken(token);
  const [fila] = await db
    .select({
      id: recordPortalLinks.id,
      clinicId: recordPortalLinks.clinicId,
      petId: recordPortalLinks.petId,
      includeBilling: recordPortalLinks.includeBilling,
      expiresAt: recordPortalLinks.expiresAt,
    })
    .from(recordPortalLinks)
    .where(and(eq(recordPortalLinks.tokenHash, hash), isNull(recordPortalLinks.revokedAt)))
    .limit(1);

  if (!fila) return { ok: false };

  // Caducado: no se borra, pero deja de servir.
  if (fila.expiresAt.getTime() < Date.now() - 86_400_000) return { ok: false };

  await db
    .update(recordPortalLinks)
    .set({ accessCount: sql`${recordPortalLinks.accessCount} + 1`, lastAccessAt: new Date() })
    .where(eq(recordPortalLinks.id, fila.id));

  return {
    ok: true,
    clinicId: fila.clinicId,
    petId: fila.petId,
    includeBilling: fila.includeBilling,
  };
}

/** Historial completo de una mascota, listo para el portal o el PDF. */
export async function buildHistorial(
  clinicId: string,
  petId: string,
  includeBilling: boolean,
): Promise<HistorialPortal | null> {
  const [mascota] = await db
    .select({
      id: pets.id,
      name: pets.name,
      recordCode: pets.recordCode,
      birthDate: pets.birthDate,
      speciesCode: pets.speciesCode,
      breedCode: pets.breedCode,
      clinicName: clinics.name,
    })
    .from(pets)
    .innerJoin(clinics, eq(clinics.id, clinicId))
    .where(eq(pets.id, petId))
    .limit(1);

  if (!mascota) return null;

  const entradas: EntradaHistorial[] = [];
  const registros = await db
    .select({
      id: clinicalEntries.id,
      kind: clinicalEntries.entryType,
      occurredAt: clinicalEntries.createdAt,
      title: clinicalEntries.title,
      detail: clinicalEntries.body,
      // El SOAP es el contenido real de una consulta nueva. `body` queda como
      // respaldo de las fichas antiguas.
      subjective: clinicalEntries.subjective,
      objective: clinicalEntries.objective,
      assessment: clinicalEntries.assessment,
      planNotes: clinicalEntries.planNotes,
    })
    .from(clinicalEntries)
    .where(and(eq(clinicalEntries.petId, petId), eq(clinicalEntries.clinicId, clinicId)))
    .orderBy(desc(clinicalEntries.createdAt))
    .limit(500);

  for (const r of registros) {
    // Se prefiere el SOAP; si la ficha es anterior a la migración, el texto
    // está en `body` y se usa ese.
    const detalle =
      [r.subjective, r.objective, r.assessment, r.planNotes].filter(Boolean).join("\n") || r.detail;

    entradas.push({
      kind: r.kind,
      occurredAt: r.occurredAt.toISOString(),
      title: r.title,
      detail: detalle,
    });
  }

  const hoy = todayInLima();
  const vacunas = await db
    .select({
      name: vaccineCatalog.name,
      appliedAt: vaccinationRecords.administeredOn,
      nextDueAt: vaccinationRecords.nextDueOn,
      code: vaccinationRecords.vaccineCode,
    })
    .from(vaccinationRecords)
    .leftJoin(vaccineCatalog, eq(vaccineCatalog.code, vaccinationRecords.vaccineCode))
    .where(and(eq(vaccinationRecords.petId, petId), eq(vaccinationRecords.clinicId, clinicId)))
    .orderBy(desc(vaccinationRecords.administeredOn))
    .limit(200);

  const ownerName = await getPetOwnerName(clinicId, petId);

  return {
    clinicName: mascota.clinicName,
    petName: mascota.name,
    species: mascota.speciesCode ?? null,
    breed: mascota.breedCode ?? null,
    ownerName,
    recordCode: mascota.recordCode,
    includeBilling,
    entries: ordenarHistorial(entradas),
    vaccines: vacunas.map((v) => {
      const proxima = v.nextDueAt ? String(v.nextDueAt).slice(0, 10) : null;
      return {
        name: v.name ?? v.code ?? "Vacuna",
        appliedAt: String(v.appliedAt).slice(0, 10),
        nextDueAt: proxima,
        // Vencida = la fecha de refuerzo ya pasó respecto de hoy en Lima.
        overdue: proxima !== null && proxima < hoy,
      };
    }),
  };
}

/** Filas del PDF, para que la ruta no tenga que decidir el formato. */
export function prepararPdf(historial: HistorialPortal) {
  return { filas: filasDelPdf(historial), historial };
}
