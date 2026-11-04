import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { pets } from "@/db/schema";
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

  if (input.data.birthDate && input.data.birthDate > new Date().toISOString().slice(0, 10)) {
    return NextResponse.json({ error: "La fecha de nacimiento no puede ser futura." }, { status: 400 });
  }

  const [pet] = await db
    .insert(pets)
    .values({
      ownerId: session.user.id,
      name: input.data.name,
      speciesCode: input.data.speciesCode,
      birthDate: input.data.birthDate || null,
    })
    .returning({ id: pets.id });

  return NextResponse.json({ id: pet.id }, { status: 201 });
}
