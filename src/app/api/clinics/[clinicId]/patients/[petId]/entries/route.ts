import { and, asc, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicalEntries, clinicalPlanLines, clinicMembers, people } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess, getClinicPatientPet } from "@/lib/clinic/access";
import { composeDisplayName } from "@/lib/identity/names";
import { createClinicalEntrySchema, hasClinicalContent } from "@/lib/validation/clinic";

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
      subjective: clinicalEntries.subjective,
      objective: clinicalEntries.objective,
      assessment: clinicalEntries.assessment,
      planNotes: clinicalEntries.planNotes,
      weightKg: clinicalEntries.weightKg,
      temperatureC: clinicalEntries.temperatureC,
      heartRateBpm: clinicalEntries.heartRateBpm,
      respiratoryRateRpm: clinicalEntries.respiratoryRateRpm,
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

  // El plan se carga en una sola consulta para todas las atenciones: pedirlo
  // por atención convertiría una lista de 200 registros en 200 viajes.
  const plans = await db
    .select({
      entryId: clinicalPlanLines.entryId,
      item: clinicalPlanLines.item,
      dose: clinicalPlanLines.dose,
      frequency: clinicalPlanLines.frequency,
      durationDays: clinicalPlanLines.durationDays,
      instructions: clinicalPlanLines.instructions,
    })
    .from(clinicalPlanLines)
    .innerJoin(clinicalEntries, eq(clinicalEntries.id, clinicalPlanLines.entryId))
    .where(and(eq(clinicalEntries.clinicId, clinicId), eq(clinicalEntries.petId, petId)))
    .orderBy(asc(clinicalPlanLines.position));

  const planByEntry = new Map<string, typeof plans>();
  for (const line of plans) {
    const list = planByEntry.get(line.entryId) ?? [];
    list.push(line);
    planByEntry.set(line.entryId, list);
  }

  return NextResponse.json({
    pet,
    entries: entriesWithAuthors.map((entry) => ({
      ...entry,
      plan: planByEntry.get(entry.id) ?? [],
    })),
  });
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

  // El contenido puede venir repartido entre el SOAP y la nota. Lo que no
  // puede pasar es guardar una atención vacía: quedaría en la ficha sin
  // decir nada y sin forma de saber si se perdió lo escrito.
  if (!hasClinicalContent(data)) {
    return NextResponse.json(
      { error: "Escribe al menos un apartado de la consulta (subjetivo, objetivo, análisis o plan)." },
      { status: 400 },
    );
  }

  const [entry] = await db
    .insert(clinicalEntries)
    .values({
      clinicId,
      petId,
      appointmentId: data.appointmentId || null,
      authorMemberId: access.memberId,
      entryType: data.entryType,
      title: data.title,
      // `body` es NOT NULL en la tabla. Las atenciones que no son consulta
      // (notas, estética) siguen usándolo como texto principal; en una
      // consulta con SOAP se guarda vacío y la ficha lee los apartados.
      body: data.body?.trim() || "",
      subjective: data.subjective?.trim() || null,
      objective: data.objective?.trim() || null,
      assessment: data.assessment?.trim() || null,
      planNotes: data.planNotes?.trim() || null,
      weightKg: data.weightKg != null ? data.weightKg.toFixed(2) : null,
      temperatureC: data.temperatureC != null ? data.temperatureC.toFixed(1) : null,
      heartRateBpm: data.heartRateBpm ?? null,
      respiratoryRateRpm: data.respiratoryRateRpm ?? null,
      diagnosis: data.diagnosis || null,
      treatment: data.treatment || null,
      followUpOn: data.followUpOn || null,
      controlReason: data.controlReason || null,
      detailedAnamnesis: data.detailedAnamnesis || null,
      examsRequested: data.examsRequested || null,
      previousEntryId: data.previousEntryId || null,
    })
    .returning({ id: clinicalEntries.id });

  // El plan va en su propia tabla y cuelga de la atención: si se guardara en
  // el mismo insert no habría forma de saber a qué línea pertenece cada
  // medicamento.
  if (data.plan && data.plan.length > 0) {
    await db.insert(clinicalPlanLines).values(
      data.plan.map((line, index) => ({
        entryId: entry.id,
        position: index,
        item: line.item,
        dose: line.dose || null,
        frequency: line.frequency || null,
        durationDays: line.durationDays ?? null,
        instructions: line.instructions || null,
      })),
    );
  }

  return NextResponse.json({ id: entry.id }, { status: 201 });
}
