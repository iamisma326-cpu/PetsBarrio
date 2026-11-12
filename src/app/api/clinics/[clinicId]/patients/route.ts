import { and, desc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicPatients, pets } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { registerPatientSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: RouteContext<"/api/clinics/[clinicId]/patients">) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const rows = await db
    .select({
      id: clinicPatients.id,
      petId: clinicPatients.petId,
      fileNumber: clinicPatients.fileNumber,
      chronicNotes: clinicPatients.chronicNotes,
      status: clinicPatients.status,
      petName: pets.name,
      speciesCode: pets.speciesCode,
      breedCode: pets.breedCode,
      birthDate: pets.birthDate,
      birthYear: pets.birthYear,
      weightKg: pets.weightKg,
    })
    .from(clinicPatients)
    .innerJoin(pets, eq(pets.id, clinicPatients.petId))
    .where(and(eq(clinicPatients.clinicId, clinicId), isNull(pets.archivedAt)))
    .orderBy(desc(clinicPatients.createdAt))
    .limit(200);

  return NextResponse.json({ patients: rows });
}

export async function POST(request: Request, { params }: RouteContext<"/api/clinics/[clinicId]/patients">) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const input = registerPatientSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos del paciente." },
      { status: 400 },
    );
  }

  const [pet] = await db
    .select({ id: pets.id, ownerId: pets.ownerId })
    .from(pets)
    .where(and(eq(pets.id, input.data.petId), isNull(pets.archivedAt)))
    .limit(1);

  if (!pet) {
    return NextResponse.json({ error: "No encontramos esa mascota." }, { status: 404 });
  }

  const [existing] = await db
    .select({ id: clinicPatients.id })
    .from(clinicPatients)
    .where(and(eq(clinicPatients.clinicId, clinicId), eq(clinicPatients.petId, pet.id)))
    .limit(1);

  if (existing) {
    return NextResponse.json({ error: "Esa mascota ya es paciente de la clínica." }, { status: 409 });
  }

  const [patient] = await db
    .insert(clinicPatients)
    .values({
      clinicId,
      petId: pet.id,
      fileNumber: input.data.fileNumber || null,
      chronicNotes: input.data.chronicNotes || null,
      primaryVetMemberId: input.data.primaryVetMemberId || null,
    })
    .returning({ id: clinicPatients.id });

  return NextResponse.json({ id: patient.id }, { status: 201 });
}
