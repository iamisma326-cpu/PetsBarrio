import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { pets } from "@/db/schema";
import { auth } from "@/lib/auth/server";

export async function getAuthenticatedUser() {
  const { data } = await auth.getSession();
  return data?.user ?? null;
}

export async function getOwnedPet(petId: string, ownerId: string) {
  const [pet] = await db
    .select()
    .from(pets)
    .where(eq(pets.id, petId))
    .limit(1);

  return pet?.ownerId === ownerId && !pet.archivedAt ? pet : null;
}
