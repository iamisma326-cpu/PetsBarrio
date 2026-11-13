import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess, getClinicPatientPet } from "@/lib/clinic/access";
import { createSurgery, listSurgeries } from "@/lib/clinic/surgeries-server";
import { ANESTHESIA_VALUES, COMMON_PROCEDURES } from "@/lib/clinic/surgeries";

export const runtime = "nodejs";

const createSchema = z.object({
  petId: z.string().uuid(),
  clinicalEntryId: z.string().uuid().nullable().optional(),
  surgeonMemberId: z.string().uuid().nullable().optional(),
  procedureName: z.string().trim().min(3, "Escribe el procedimiento.").max(200),
  scheduledAt: z.string().min(1, "Indica la fecha y hora."),
  anesthesiaType: z.enum(ANESTHESIA_VALUES),
  preparation: z.string().trim().max(600).nullable().optional(),
  observations: z.string().trim().max(2000).nullable().optional(),
});

export async function GET(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/surgeries">,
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

  const url = new URL(request.url);
  const surgeries = await listSurgeries(clinicId, {
    petId: url.searchParams.get("petId") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
    desde: url.searchParams.get("desde") ?? undefined,
    hasta: url.searchParams.get("hasta") ?? undefined,
  });

  return NextResponse.json({ surgeries, commonProcedures: COMMON_PROCEDURES });
}

/** Programa una cirugía. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/surgeries">,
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
  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json(
      { error: "Tu rol no permite programar cirugías." },
      { status: 403 },
    );
  }

  const input = createSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa la cirugía." },
      { status: 400 },
    );
  }

  // Sin esta comprobación, un id de mascota ajeno serviría para programar una
  // cirugía sobre un paciente de otra clínica.
  const pet = await getClinicPatientPet(clinicId, input.data.petId);
  if (!pet) {
    return NextResponse.json(
      { error: "Esa mascota no es paciente de la clínica." },
      { status: 404 },
    );
  }

  const result = await createSurgery({
    clinicId,
    petId: input.data.petId,
    clinicalEntryId: input.data.clinicalEntryId ?? null,
    surgeonMemberId: input.data.surgeonMemberId ?? access.memberId,
    procedureName: input.data.procedureName,
    scheduledAt: input.data.scheduledAt,
    anesthesiaType: input.data.anesthesiaType,
    preparation: input.data.preparation || null,
    observations: input.data.observations || null,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ id: result.id });
}
