import "server-only";

import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { prescriptionShareLinks, prescriptions } from "@/db/schema";

import {
  generateShareToken,
  hashShareToken,
  isValidShareTokenShape,
  shareExpiryFrom,
  shareLinkState,
} from "./share-link";

/**
 * Enlaces públicos de recetas.
 *
 * Reutiliza el mecanismo de la boleta (token aleatorio, solo se guarda el
 * hash, caducidad de 30 días) pero mantiene su propia tabla y su propia
 * regla de autorización: una receta no es un documento contable.
 *
 * A diferencia de la boleta, compartirla no exige ser administrador. El
 * veterinario que atendió puede mandarla; los importes no están aquí, solo
 * la indicación médica que él mismo escribió.
 */

export type PrescriptionShareLink = {
  token: string;
  expiresAt: Date;
};

export async function createPrescriptionShareLink(input: {
  clinicId: string;
  prescriptionId: string;
  memberId: string | null;
  now?: Date;
}): Promise<PrescriptionShareLink> {
  const now = input.now ?? new Date();
  const token = generateShareToken();
  const expiresAt = shareExpiryFrom(now);

  await db.insert(prescriptionShareLinks).values({
    clinicId: input.clinicId,
    prescriptionId: input.prescriptionId,
    tokenHash: hashShareToken(token),
    expiresAt,
    createdByMemberId: input.memberId,
  });

  return { token, expiresAt };
}

export type PrescriptionShareLookup =
  | { kind: "ok"; prescriptionId: string; clinicId: string }
  | { kind: "expired" }
  | { kind: "missing" };

function prescriptionShareState(expiresAt: Date, now: Date) {
  return shareLinkState(expiresAt, now);
}

/**
 * Resuelve un token a su receta y anota la apertura.
 *
 * Un token malformado y uno inexistente devuelven lo mismo: quien prueba
 * URLs no debe poder distinguir un caso del otro.
 */
export async function resolvePrescriptionShareLink(
  token: string,
  now: Date = new Date(),
): Promise<PrescriptionShareLookup> {
  if (!isValidShareTokenShape(token)) return { kind: "missing" };

  const [row] = await db
    .select({
      id: prescriptionShareLinks.id,
      prescriptionId: prescriptionShareLinks.prescriptionId,
      clinicId: prescriptionShareLinks.clinicId,
      expiresAt: prescriptionShareLinks.expiresAt,
    })
    .from(prescriptionShareLinks)
    .where(eq(prescriptionShareLinks.tokenHash, hashShareToken(token)))
    .limit(1);

  if (!row) return { kind: "missing" };
  if (prescriptionShareState(row.expiresAt, now) === "expired") return { kind: "expired" };

  // La apertura se anota sin bloquear la descarga: si el update falla, el
  // tutor igual debe poder leer su receta.
  await db
    .update(prescriptionShareLinks)
    .set({
      accessCount: sql`${prescriptionShareLinks.accessCount} + 1`,
      lastAccessAt: new Date(),
    })
    .where(eq(prescriptionShareLinks.id, row.id))
    .catch(() => undefined);

  return { kind: "ok", prescriptionId: row.prescriptionId, clinicId: row.clinicId };
}

/** Comprueba que la receta existe dentro de la clínica antes de compartirla. */
export async function prescriptionExistsInClinic(
  clinicId: string,
  prescriptionId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: prescriptions.id })
    .from(prescriptions)
    .where(and(eq(prescriptions.clinicId, clinicId), eq(prescriptions.id, prescriptionId)))
    .limit(1);

  return Boolean(row);
}
