import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { people } from "@/db/schema";
import type { CreatePersonInput } from "@/lib/validation/identity";

export type Person = {
  id: string;
  title: string | null;
  givenNames: string;
  paternalSurname: string;
  maternalSurname: string;
  documentType: string | null;
  documentNumber: string | null;
  birthDate: string | null;
  needsReview: boolean;
};

const personColumns = {
  id: people.id,
  title: people.title,
  givenNames: people.givenNames,
  paternalSurname: people.paternalSurname,
  maternalSurname: people.maternalSurname,
  documentType: people.documentType,
  documentNumber: people.documentNumber,
  birthDate: people.birthDate,
  needsReview: people.needsReview,
} as const;

/**
 * Crea una persona. Los nombres llegan ya validados y normalizados por
 * `createPersonSchema`, de modo que aquí no hay lógica de formato.
 */
export async function createPerson(input: CreatePersonInput): Promise<Person> {
  const [row] = await db
    .insert(people)
    .values({
      title: input.title ?? null,
      givenNames: input.givenNames,
      paternalSurname: input.paternalSurname,
      maternalSurname: input.maternalSurname,
      documentType: input.documentType || null,
      documentNumber: input.documentNumber
        ? input.documentNumber.replace(/[\s-]/g, "").toUpperCase()
        : null,
      birthDate: input.birthDate || null,
    })
    .returning(personColumns);

  return row;
}

export async function findPersonById(id: string): Promise<Person | null> {
  const [row] = await db.select(personColumns).from(people).where(eq(people.id, id)).limit(1);
  return row ?? null;
}

/**
 * Actualiza los datos de nombre de una persona. Al corregir un registro
 * marcado para revisión, se limpia la marca: el usuario ya confirmó los
 * apellidos reales.
 */
export async function updatePersonName(
  id: string,
  input: {
    title?: string | null;
    givenNames: string;
    paternalSurname: string;
    maternalSurname: string;
  },
): Promise<Person | null> {
  const [row] = await db
    .update(people)
    .set({
      title: input.title ?? null,
      givenNames: input.givenNames,
      paternalSurname: input.paternalSurname,
      maternalSurname: input.maternalSurname,
      needsReview: false,
      updatedAt: new Date(),
    })
    .where(eq(people.id, id))
    .returning(personColumns);

  return row ?? null;
}
