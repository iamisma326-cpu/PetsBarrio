import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess, getClinicPatientPet } from "@/lib/clinic/access";
import { listInternamientos, createInternamiento } from "@/lib/clinic/hospitalization-server";

export const runtime = "nodejs";

const createSchema = z.object({
  petId: z.string().uuid(),
  clinicalEntryId: z.string().uuid().nullable().optional(),
  motivoIngreso: z.string().trim().min(3, "Escribe el motivo del ingreso.").max(400),
  diagnosticoIngreso: z.string().trim().max(600).nullable().optional(),
  ubicacion: z.string().trim().max(120).nullable().optional(),
  notas: z.string().trim().max(2000).nullable().optional(),
  ingresadoAt: z.string().min(1).optional(),
});

export async function GET(request: Request, { params }: RouteContext<"/api/clinics/[clinicId]/hospitalization">) {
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
  const petId = url.searchParams.get("petId") ?? undefined;
  const estado = url.searchParams.get("estado") ?? undefined;

  const internamientos = await listInternamientos(clinicId, { petId, estado });
  return NextResponse.json({ internamientos });
}

/** Interna a un paciente. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/hospitalization">,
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
      { error: "Tu rol no permite internar pacientes." },
      { status: 403 },
    );
  }

  const input = createSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa el ingreso." },
      { status: 400 },
    );
  }

  // Sin esta comprobación, un id de mascota ajeno serviría para internar a un
  // paciente de otra clínica.
  const pet = await getClinicPatientPet(clinicId, input.data.petId);
  if (!pet) {
    return NextResponse.json(
      { error: "Esa mascota no es paciente de la clínica." },
      { status: 404 },
    );
  }

  const result = await createInternamiento({
    clinicId,
    petId: input.data.petId,
    clinicalEntryId: input.data.clinicalEntryId ?? null,
    memberId: access.memberId,
    motivoIngreso: input.data.motivoIngreso,
    diagnosticoIngreso: input.data.diagnosticoIngreso || null,
    ubicacion: input.data.ubicacion || null,
    notas: input.data.notas || null,
    ingresadoAt: input.data.ingresadoAt ?? new Date().toISOString(),
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ id: result.id });
}
