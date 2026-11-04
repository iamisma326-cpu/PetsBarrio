import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { petBreeds, pets } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { updatePetSchema } from "@/lib/validation/pets";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/pets/[petId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { petId } = await params;
  const input = updatePetSchema.safeParse(await request.json().catch(() => null));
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

  const [breed] = await db
    .select({ code: petBreeds.code })
    .from(petBreeds)
    .where(and(eq(petBreeds.code, input.data.breedCode), eq(petBreeds.speciesCode, input.data.speciesCode)))
    .limit(1);
  if (!breed) {
    return NextResponse.json({ error: "La raza no corresponde al tipo de mascota seleccionado." }, { status: 400 });
  }

  const [pet] = await db
    .update(pets)
    .set({
      name: input.data.name,
      speciesCode: input.data.speciesCode,
      breedCode: input.data.breedCode,
      birthDate: input.data.birthDate || null,
      birthYear: input.data.birthYear ?? null,
      weightKg: input.data.weightKg != null ? input.data.weightKg.toFixed(2) : null,
      allergies: input.data.allergies || null,
      medicalConditions: input.data.medicalConditions || null,
      notes: input.data.notes || null,
      updatedAt: new Date(),
    })
    .where(and(eq(pets.id, petId), eq(pets.ownerId, session.user.id), isNull(pets.archivedAt)))
    .returning({ id: pets.id });

  if (!pet) {
    return NextResponse.json({ error: "No encontramos esa mascota entre las tuyas." }, { status: 404 });
  }

  return NextResponse.json({ id: pet.id });
}
