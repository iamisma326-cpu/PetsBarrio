import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicalEntries, clinicMembers, people } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess, getClinicPatientPet } from "@/lib/clinic/access";
import { composeDisplayName } from "@/lib/identity/names";
import { createClinicalEntrySchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/patients/[petId]/entries">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, petId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const pet = await getClinicPatientPet(clinicId, petId);
  if (!pet) {
    return NextResponse.json({ error: "Esa mascota no es paciente de la clínica." }, { status: 404 });
  }

  const entries = await db
    .select({
      id: clinicalEntries.id,
      entryType: clinicalEntries.entryType,
      title: clinicalEntries.title,
      body: clinicalEntries.body,
      weightKg: clinicalEntries.weightKg,
      temperatureC: clinicalEntries.temperatureC,
      heartRateBpm: clinicalEntries.heartRateBpm,
      diagnosis: clinicalEntries.diagnosis,
      treatment: clinicalEntries.treatment,
      followUpOn: clinicalEntries.followUpOn,
      createdAt: clinicalEntries.createdAt,
      authorTitle: people.title,
      authorGivenNames: people.givenNames,
      authorPaternalSurname: people.paternalSurname,
      authorMaternalSurname: people.maternalSurname,
      authorLegacyName: clinicMembers.displayName,
    })
    .from(clinicalEntries)
    .innerJoin(clinicMembers, eq(clinicMembers.id, clinicalEntries.authorMemberId))
    .leftJoin(people, eq(people.id, clinicMembers.personId))
    .where(and(eq(clinicalEntries.clinicId, clinicId), eq(clinicalEntries.petId, petId)))
    .orderBy(desc(clinicalEntries.createdAt))
    .limit(200);

  const entriesWithAuthors = entries.map(
    ({ authorTitle, authorGivenNames, authorPaternalSurname, authorMaternalSurname, authorLegacyName, ...entry }) => ({
      ...entry,
      authorName:
        composeDisplayName({
          title: authorTitle,
          givenNames: authorGivenNames ?? "",
          paternalSurname: authorPaternalSurname ?? "",
          maternalSurname: authorMaternalSurname ?? "",
        }) || authorLegacyName,
    }),
  );

  return NextResponse.json({ pet, entries: entriesWithAuthors });
}

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/patients/[petId]/entries">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, petId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json(
      { error: "Solo el veterinario o el dueño pueden registrar atenciones." },
      { status: 403 },
    );
  }

  const pet = await getClinicPatientPet(clinicId, petId);
  if (!pet) {
    return NextResponse.json({ error: "Esa mascota no es paciente de la clínica." }, { status: 404 });
  }

  const input = createClinicalEntrySchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos de la atención." },
      { status: 400 },
    );
  }

  const data = input.data;
  const [entry] = await db
    .insert(clinicalEntries)
    .values({
      clinicId,
      petId,
      appointmentId: data.appointmentId || null,
      authorMemberId: access.memberId,
      entryType: data.entryType,
      title: data.title,
      body: data.body,
      weightKg: data.weightKg != null ? data.weightKg.toFixed(2) : null,
      temperatureC: data.temperatureC != null ? data.temperatureC.toFixed(1) : null,
      heartRateBpm: data.heartRateBpm ?? null,
      diagnosis: data.diagnosis || null,
      treatment: data.treatment || null,
      followUpOn: data.followUpOn || null,
    })
    .returning({ id: clinicalEntries.id });

  return NextResponse.json({ id: entry.id }, { status: 201 });
}
