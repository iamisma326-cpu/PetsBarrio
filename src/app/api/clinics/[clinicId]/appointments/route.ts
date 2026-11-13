import { and, eq, gte } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { appointments, clinicMembers, clinicPatients, people, pets } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { composeDisplayName } from "@/lib/identity/names";

export const runtime = "nodejs";

/** Bandeja de citas de la clínica: solicitudes pendientes y agenda próxima. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/appointments">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const scope = new URL(request.url).searchParams.get("scope") ?? "all";

  const baseFilters = [eq(appointments.clinicId, clinicId)];
  if (scope === "pending") {
    baseFilters.push(eq(appointments.status, "requested"));
  } else if (scope === "upcoming") {
    baseFilters.push(gte(appointments.scheduledFor, new Date()));
  } else if (scope === "today") {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    baseFilters.push(gte(appointments.scheduledFor, start));
  }

  const rows = await db
    .select({
      id: appointments.id,
      petId: appointments.petId,
      clientUserId: appointments.clientUserId,
      serviceType: appointments.serviceType,
      reason: appointments.reason,
      ownerNotes: appointments.ownerNotes,
      clinicNotes: appointments.clinicNotes,
      scheduledFor: appointments.scheduledFor,
      durationMinutes: appointments.durationMinutes,
      status: appointments.status,
      assignedMemberId: appointments.assignedMemberId,
      petName: pets.name,
      speciesCode: pets.speciesCode,
      assignedTitle: people.title,
      assignedGivenNames: people.givenNames,
      assignedPaternalSurname: people.paternalSurname,
      assignedMaternalSurname: people.maternalSurname,
      assignedLegacyName: clinicMembers.displayName,
      isPatient: clinicPatients.id,
    })
    .from(appointments)
    .leftJoin(pets, eq(pets.id, appointments.petId))
    .leftJoin(clinicMembers, eq(clinicMembers.id, appointments.assignedMemberId))
    .leftJoin(people, eq(people.id, clinicMembers.personId))
    .leftJoin(
      clinicPatients,
      and(eq(clinicPatients.clinicId, appointments.clinicId), eq(clinicPatients.petId, appointments.petId)),
    )
    .where(and(...baseFilters))
    .orderBy(appointments.scheduledFor)
    .limit(200);

  const appointmentsWithNames = rows.map(
    ({ assignedTitle, assignedGivenNames, assignedPaternalSurname, assignedMaternalSurname, assignedLegacyName, ...row }) => ({
      ...row,
      assignedName:
        composeDisplayName({
          title: assignedTitle,
          givenNames: assignedGivenNames ?? "",
          paternalSurname: assignedPaternalSurname ?? "",
          maternalSurname: assignedMaternalSurname ?? "",
        }) || assignedLegacyName,
    }),
  );

  return NextResponse.json({ appointments: appointmentsWithNames, access });
}
