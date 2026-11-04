import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { petBreeds, pets } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { createPetSchema } from "@/lib/validation/pets";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const input = createPetSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json({ error: "Revisa los datos de tu mascota." }, { status: 400 });
  }

  const currentYear = Number(
    new Intl.DateTimeFormat("en", { timeZone: "America/Lima", year: "numeric" }).format(new Date()),
  );
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());
  if (input.data.birthDate && input.data.birthDate > today) {
    return NextResponse.json({ error: "La fecha de nacimiento no puede ser futura." }, { status: 400 });
  }

  if (input.data.birthYear && input.data.birthYear > currentYear) {
    return NextResponse.json({ error: "El año de nacimiento no puede ser futuro." }, { status: 400 });
  }

  const breedCode = input.data.breedCode;
  const [breed] = await db
    .select({ code: petBreeds.code })
    .from(petBreeds)
    .where(and(eq(petBreeds.code, breedCode), eq(petBreeds.speciesCode, input.data.speciesCode)))
    .limit(1);
  if (!breed) {
    return NextResponse.json({ error: "La raza no corresponde al tipo de mascota seleccionado." }, { status: 400 });
  }

  const [pet] = await db
    .insert(pets)
    .values({
      ownerId: session.user.id,
      name: input.data.name,
      speciesCode: input.data.speciesCode,
      breedCode,
      birthDate: input.data.birthDate || null,
      birthYear: input.data.birthYear ?? null,
      weightKg: input.data.weightKg != null ? input.data.weightKg.toFixed(2) : null,
      allergies: input.data.allergies || null,
      medicalConditions: input.data.medicalConditions || null,
      notes: input.data.notes || null,
    })
    .returning({ id: pets.id });

  return NextResponse.json({ id: pet.id }, { status: 201 });
}
