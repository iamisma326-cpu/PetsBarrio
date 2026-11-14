import "server-only";

import { and, desc, eq, gte, isNotNull, lte } from "drizzle-orm";

import { db } from "@/db/client";
import { clinicProducts, clinicServices, pets, preventiveTreatments } from "@/db/schema";

import { getPetOwnerName } from "./access";

import {
  proximaAplicacion,
  tocaAvisar,
  ultimaPorTipo,
  type PreventiveKind,
} from "./preventive";

export type PreventiveAplicacion = {
  id: string;
  kind: PreventiveKind;
  petId: string;
  petName: string;
  productName: string;
  complementaryName: string | null;
  frequencyDays: number | null;
  appliedAt: string;
  nextDueAt: string | null;
  nextProductName: string | null;
  weightKg: number | null;
  anamnesis: string | null;
  feces: string | null;
  appetite: string | null;
  notes: string | null;
};

function mapRow(row: {
  id: string;
  kind: string;
  petId: string;
  petName: string | null;
  productName: string;
  complementaryName: string | null;
  frequencyDays: number | null;
  appliedAt: Date;
  nextDueAt: Date | null;
  nextProductName: string | null;
  weightKg: string | null;
  anamnesis: string | null;
  feces: string | null;
  appetite: string | null;
  notes: string | null;
}): Omit<PreventiveAplicacion, "ownerName" | "ownerPhone" | "memberName"> {
  return {
    id: row.id,
    kind: row.kind as PreventiveKind,
    petId: row.petId,
    petName: row.petName ?? "—",
    productName: row.productName,
    complementaryName: row.complementaryName,
    frequencyDays: row.frequencyDays,
    appliedAt: row.appliedAt.toISOString(),
    nextDueAt: row.nextDueAt ? row.nextDueAt.toISOString() : null,
    nextProductName: row.nextProductName,
    weightKg: row.weightKg === null ? null : Number(row.weightKg),
    anamnesis: row.anamnesis,
    feces: row.feces,
    appetite: row.appetite,
    notes: row.notes,
  };
}

const selection = {
  id: preventiveTreatments.id,
  kind: preventiveTreatments.kind,
  petId: preventiveTreatments.petId,
  petName: pets.name,
  productName: preventiveTreatments.productName,
  complementaryName: preventiveTreatments.complementaryName,
  frequencyDays: preventiveTreatments.frequencyDays,
  appliedAt: preventiveTreatments.appliedAt,
  nextDueAt: preventiveTreatments.nextDueAt,
  nextProductName: preventiveTreatments.nextProductName,
  weightKg: preventiveTreatments.weightKg,
  anamnesis: preventiveTreatments.anamnesis,
  feces: preventiveTreatments.feces,
  appetite: preventiveTreatments.appetite,
  notes: preventiveTreatments.notes,
};

/**
 * Historial de una mascota, lo más reciente primero.
 *
 * Es lo que se ve en su ficha: qué se le aplicó y cuándo.
 */
export async function listPreventiveForPet(
  clinicId: string,
  petId: string,
): Promise<PreventiveAplicacion[]> {
  const rows = await db
    .select(selection)
    .from(preventiveTreatments)
    .innerJoin(pets, eq(pets.id, preventiveTreatments.petId))
    .where(and(eq(preventiveTreatments.clinicId, clinicId), eq(preventiveTreatments.petId, petId)))
    .orderBy(desc(preventiveTreatments.appliedAt))
    .limit(200);

  // El nombre del tutor se resuelve con la misma cadena que usa el resto de la
  // clínica: hay tutores en `people`, en `user_profiles` y solo en Neon Auth,
  // y reconstruirla aquí terminaría mostrando filas sin nombre.
  const ownerName = await getPetOwnerName(clinicId, petId);
  const base = rows.map(mapRow);
  return base.map((item) => ({ ...item, ownerName, ownerPhone: null, memberName: null }));
}

/**
 * Planes por vencer o vencidos de toda la clínica.
 *
 * Solo cuenta la aplicación vigente de cada tipo por mascota: si ya se le puso
 * la pipeta del mes, el aviso del mes pasado ya no sirve y llenaría la lista.
 */
export async function listPreventiveDue(clinicId: string, ahora = new Date()): Promise<
  { petId: string; petName: string; ownerName: string | null; kind: PreventiveKind; nextDueAt: string; nextProductName: string | null }[]
> {
  // Se filtra por fecha en SQL para no traer el histórico entero: solo
  // interesan las que vencen dentro del margen de aviso.
  const limite = new Date(ahora.getTime() + 7 * 86_400_000);

  const rows = await db
    .select(selection)
    .from(preventiveTreatments)
    .innerJoin(pets, eq(pets.id, preventiveTreatments.petId))
    .where(
      and(
        eq(preventiveTreatments.clinicId, clinicId),
        isNotNull(preventiveTreatments.nextDueAt),
        lte(preventiveTreatments.nextDueAt, limite),
        gte(preventiveTreatments.appliedAt, new Date(ahora.getTime() - 3 * 365 * 86_400_000)),
      ),
    )
    .orderBy(preventiveTreatments.nextDueAt)
    .limit(400);

  const mapped = rows.map(mapRow);
  const vigentes = ultimaPorTipo(mapped);
  const pendientes = Object.values(vigentes)
    .filter((item): item is (typeof mapped)[number] => Boolean(item))
    .filter((item) => item.nextDueAt !== null && tocaAvisar(item.nextDueAt, ahora.toISOString()))
    .sort((a, b) => (a.nextDueAt as string).localeCompare(b.nextDueAt as string));

  // El nombre del tutor se pide una vez por mascota y no por fila.
  const nombres = new Map<string, string | null>();
  for (const item of pendientes) {
    if (!nombres.has(item.petId)) {
      nombres.set(item.petId, await getPetOwnerName(clinicId, item.petId));
    }
  }

  return pendientes.map((item) => ({
    petId: item.petId,
    petName: item.petName,
    ownerName: nombres.get(item.petId) ?? null,
    kind: item.kind,
    nextDueAt: item.nextDueAt as string,
    nextProductName: item.nextProductName,
  }));
}

export type NuevaAplicacion = {
  clinicId: string;
  petId: string;
  memberId: string | null;
  kind: PreventiveKind;
  productName: string;
  productId: string | null;
  complementaryName: string | null;
  complementaryProductId: string | null;
  frequencyDays: number | null;
  appliedAt: string;
  nextProductName: string | null;
  weightKg: number | null;
  anamnesis: string | null;
  feces: string | null;
  appetite: string | null;
  notes: string | null;
};

export async function createPreventive(
  input: NuevaAplicacion,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  // La mascota tiene que existir: sin esta comprobación un id ajeno dejaría el
  // registro en una ficha que el usuario no puede ver.
  const [mascota] = await db
    .select({ id: pets.id })
    .from(pets)
    .where(eq(pets.id, input.petId))
    .limit(1);

  if (!mascota) {
    return { ok: false, error: "Esa mascota no existe." };
  }

  if (input.productName.trim().length < 2) {
    return { ok: false, error: "Escribe el producto aplicado." };
  }

  if (input.productId) {
    const [producto] = await db
      .select({ id: clinicProducts.id })
      .from(clinicProducts)
      .where(and(eq(clinicProducts.id, input.productId), eq(clinicProducts.clinicId, input.clinicId)))
      .limit(1);
    if (!producto) {
      return { ok: false, error: "Ese producto no pertenece a esta clínica." };
    }
  }

  const nextDueAt = proximaAplicacion(input.appliedAt, input.frequencyDays);

  const [creado] = await db
    .insert(preventiveTreatments)
    .values({
      clinicId: input.clinicId,
      petId: input.petId,
      kind: input.kind,
      productId: input.productId,
      productName: input.productName.trim(),
      complementaryProductId: input.complementaryProductId,
      complementaryName: input.complementaryName?.trim() || null,
      frequencyDays: input.frequencyDays,
      appliedAt: new Date(input.appliedAt),
      nextDueAt: nextDueAt ? new Date(nextDueAt) : null,
      nextProductName: input.nextProductName?.trim() || null,
      weightKg: input.weightKg === null ? null : String(input.weightKg),
      anamnesis: input.anamnesis?.trim() || null,
      feces: input.feces?.trim() || null,
      appetite: input.appetite,
      notes: input.notes?.trim() || null,
      memberId: input.memberId,
    })
    .returning({ id: preventiveTreatments.id });

  return { ok: true, id: creado.id };
}

/**
 * Servicios del catálogo que sirven para cobrar una aplicación.
 *
 * Se buscan por categoría `desparasitacion` porque es la que ya existe en el
 * catálogo de la clínica; los antipulgas suelen estar ahí mismo.
 */
export async function listPreventiveServices(clinicId: string) {
  return db
    .select({ id: clinicServices.id, name: clinicServices.name, priceCents: clinicServices.priceCents })
    .from(clinicServices)
    .where(
      and(
        eq(clinicServices.clinicId, clinicId),
        eq(clinicServices.category, "desparasitacion"),
        eq(clinicServices.isActive, true),
      ),
    )
    .orderBy(clinicServices.name);
}
