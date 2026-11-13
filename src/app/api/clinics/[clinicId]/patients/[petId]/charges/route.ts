import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess, getClinicPatientPet } from "@/lib/clinic/access";
import {
  addCharges,
  listChargeCatalog,
  listPendingCharges,
} from "@/lib/clinic/consultation-charges-server";

export const runtime = "nodejs";

const chargeSchema = z.object({
  description: z.string().trim().min(1).max(200),
  quantity: z.number().int().min(1).max(999),
  unitPriceCents: z.number().int().min(0),
  productId: z.string().uuid().nullable().optional(),
  serviceId: z.string().uuid().nullable().optional(),
});

const bodySchema = z.object({
  appointmentId: z.string().uuid().nullable().optional(),
  lines: z.array(chargeSchema).min(1).max(50),
});

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/patients/[petId]/charges">,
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

  return NextResponse.json({
    charges: await listPendingCharges(clinicId, petId),
    catalog: await listChargeCatalog(clinicId),
  });
}

/** Agrega cargos a la consulta en curso. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/patients/[petId]/charges">,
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
      { error: "Tu rol no permite cargar servicios a la consulta." },
      { status: 403 },
    );
  }

  const pet = await getClinicPatientPet(clinicId, petId);
  if (!pet) {
    return NextResponse.json({ error: "Esa mascota no es paciente de la clínica." }, { status: 404 });
  }

  const input = bodySchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los cargos." },
      { status: 400 },
    );
  }

  const result = await addCharges({
    clinicId,
    petId,
    memberId: access.memberId,
    appointmentId: input.data.appointmentId ?? null,
    lines: input.data.lines,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ ids: result.ids }, { status: 201 });
}
