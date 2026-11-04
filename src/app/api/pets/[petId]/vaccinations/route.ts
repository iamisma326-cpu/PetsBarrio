import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { pets, vaccineCatalog, vaccinationRecords } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { createVaccinationSchema } from "@/lib/validation/pets";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/pets/[petId]/vaccinations">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { petId } = await params;
  const input = createVaccinationSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json({ error: "Revisa los datos de la vacuna." }, { status: 400 });
  }

  const [pet] = await db
    .select({ id: pets.id })
    .from(pets)
    .where(and(eq(pets.id, petId), eq(pets.ownerId, session.user.id), isNull(pets.archivedAt)))
    .limit(1);

  if (!pet) {
    return NextResponse.json({ error: "No encontramos esa mascota." }, { status: 404 });
  }

  const [vaccine] = await db
    .select({ code: vaccineCatalog.code })
    .from(vaccineCatalog)
    .where(and(eq(vaccineCatalog.code, input.data.vaccineCode), eq(vaccineCatalog.isActive, true)))
    .limit(1);

  if (!vaccine) {
    return NextResponse.json({ error: "Selecciona una vacuna válida." }, { status: 400 });
  }

  if (input.data.nextDueOn && input.data.nextDueOn < input.data.administeredOn) {
    return NextResponse.json({ error: "La próxima fecha debe ser posterior a la aplicación." }, { status: 400 });
  }

  const [record] = await db
    .insert(vaccinationRecords)
    .values({
      petId,
      vaccineCode: vaccine.code,
      administeredOn: input.data.administeredOn,
      nextDueOn: input.data.nextDueOn || null,
      notes: input.data.notes || null,
      recordedByUserId: session.user.id,
    })
    .returning({ id: vaccinationRecords.id });

  return NextResponse.json({ id: record.id }, { status: 201 });
}
