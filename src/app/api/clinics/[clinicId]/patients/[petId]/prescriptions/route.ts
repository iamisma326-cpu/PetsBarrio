import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicPatients, clinicalEntries, prescriptionItems, prescriptions } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess } from "@/lib/clinic/access";
import { listPetPrescriptions } from "@/lib/clinic/prescriptions";
import { createPrescriptionSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/** Recetas de una mascota. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/patients/[petId]/prescriptions">,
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

  // La mascota debe ser paciente de esta clínica.
  const [patient] = await db
    .select({ id: clinicPatients.id })
    .from(clinicPatients)
    .where(and(eq(clinicPatients.clinicId, clinicId), eq(clinicPatients.petId, petId)))
    .limit(1);

  if (!patient) {
    return NextResponse.json({ error: "Esa mascota no es paciente de la clínica." }, { status: 404 });
  }

  const list = await listPetPrescriptions(clinicId, petId);
  return NextResponse.json({ prescriptions: list });
}

/**
 * Emite una receta.
 *
 * Se guarda la receta y sus medicamentos en una transacción: una receta sin
 * medicamentos no debe quedar grabada a medias.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/patients/[petId]/prescriptions">,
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
      { error: "Solo el veterinario puede emitir recetas." },
      { status: 403 },
    );
  }

  const input = createPrescriptionSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa la receta." },
      { status: 400 },
    );
  }

  // La atención referida debe existir, ser de esta clínica y de esta mascota.
  const [entry] = await db
    .select({ id: clinicalEntries.id })
    .from(clinicalEntries)
    .where(
      and(
        eq(clinicalEntries.id, input.data.clinicalEntryId),
        eq(clinicalEntries.clinicId, clinicId),
        eq(clinicalEntries.petId, petId),
      ),
    )
    .limit(1);

  if (!entry) {
    return NextResponse.json(
      { error: "No encontramos esa atención en la historia clínica del paciente." },
      { status: 404 },
    );
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [prescription] = await tx
        .insert(prescriptions)
        .values({
          clinicId,
          petId,
          clinicalEntryId: entry.id,
          prescribedByMemberId: access.memberId,
          instructions: input.data.instructions || null,
          validUntil: input.data.validUntil || null,
        })
        .returning({ id: prescriptions.id });

      await tx.insert(prescriptionItems).values(
        input.data.items.map((item, index) => ({
          prescriptionId: prescription.id,
          position: index,
          medicationName: item.medicationName,
          presentation: item.presentation || null,
          dose: item.dose,
          frequency: item.frequency,
          durationDays: item.durationDays ?? null,
          quantity: item.quantity || null,
          notes: item.notes || null,
        })),
      );

      return { id: prescription.id };
    });

    return NextResponse.json(result, { status: 201 });
  } catch {
    return NextResponse.json({ error: "No pudimos guardar la receta." }, { status: 500 });
  }
}
