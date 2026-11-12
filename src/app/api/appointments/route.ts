import { and, eq, gte, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { appointments, clinicPatients, pets } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { requestAppointmentSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/** El tutor solicita una cita. La clínica la confirma después. */
export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const input = requestAppointmentSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos de la cita." },
      { status: 400 },
    );
  }

  const scheduledFor = new Date(input.data.scheduledFor);
  if (Number.isNaN(scheduledFor.getTime())) {
    return NextResponse.json({ error: "Indica una fecha y hora válidas." }, { status: 400 });
  }
  if (scheduledFor.getTime() < Date.now() - 60_000) {
    return NextResponse.json({ error: "La cita debe ser en el futuro." }, { status: 400 });
  }

  // Si el tutor elige una mascota, debe ser suya.
  let petId: string | null = null;
  if (input.data.petId) {
    const [pet] = await db
      .select({ id: pets.id })
      .from(pets)
      .where(and(eq(pets.id, input.data.petId), eq(pets.ownerId, session.user.id), isNull(pets.archivedAt)))
      .limit(1);

    if (!pet) {
      return NextResponse.json({ error: "No encontramos esa mascota en tu cuenta." }, { status: 404 });
    }
    petId = pet.id;
  }

  // Evita duplicados del mismo tutor en la misma clínica y horario.
  const [duplicate] = await db
    .select({ id: appointments.id })
    .from(appointments)
    .where(
      and(
        eq(appointments.clinicId, input.data.clinicId),
        eq(appointments.requestedByUserId, session.user.id),
        eq(appointments.scheduledFor, scheduledFor),
        gte(appointments.scheduledFor, new Date()),
      ),
    )
    .limit(1);

  if (duplicate) {
    return NextResponse.json({ error: "Ya tienes una solicitud para ese horario." }, { status: 409 });
  }

  const duration =
    input.data.serviceType === "consulta" ? 30 : input.data.serviceType === "cirugia" ? 90 : 30;

  const [appointment] = await db
    .insert(appointments)
    .values({
      clinicId: input.data.clinicId,
      petId,
      clientUserId: session.user.id,
      serviceType: input.data.serviceType,
      reason: input.data.reason,
      ownerNotes: input.data.ownerNotes || null,
      scheduledFor,
      durationMinutes: duration,
      status: "requested",
      requestedByUserId: session.user.id,
    })
    .returning({ id: appointments.id });

  // Si la mascota no estaba registrada como paciente, la registramos al solicitar.
  if (petId) {
    const [exists] = await db
      .select({ id: clinicPatients.id })
      .from(clinicPatients)
      .where(and(eq(clinicPatients.clinicId, input.data.clinicId), eq(clinicPatients.petId, petId)))
      .limit(1);

    if (!exists) {
      await db.insert(clinicPatients).values({ clinicId: input.data.clinicId, petId });
    }
  }

  return NextResponse.json({ id: appointment.id }, { status: 201 });
}

/** Citas del tutor autenticado. */
export async function GET() {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const rows = await db
    .select({
      id: appointments.id,
      clinicId: appointments.clinicId,
      petId: appointments.petId,
      serviceType: appointments.serviceType,
      reason: appointments.reason,
      scheduledFor: appointments.scheduledFor,
      status: appointments.status,
      clinicNotes: appointments.clinicNotes,
      petName: pets.name,
    })
    .from(appointments)
    .leftJoin(pets, eq(pets.id, appointments.petId))
    .where(eq(appointments.requestedByUserId, session.user.id))
    .orderBy(appointments.scheduledFor);

  return NextResponse.json({ appointments: rows });
}
