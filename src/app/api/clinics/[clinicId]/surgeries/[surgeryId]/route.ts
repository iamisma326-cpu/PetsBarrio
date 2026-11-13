import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess } from "@/lib/clinic/access";
import { getSurgery, setSurgeryStatus, updateSurgery } from "@/lib/clinic/surgeries-server";
import { ANESTHESIA_VALUES, SURGERY_STATUS_VALUES } from "@/lib/clinic/surgeries";

export const runtime = "nodejs";

const patchSchema = z.object({
  status: z.enum(SURGERY_STATUS_VALUES).optional(),
  procedureName: z.string().trim().min(3).max(200).optional(),
  scheduledAt: z.string().min(1).optional(),
  anesthesiaType: z.enum(ANESTHESIA_VALUES).optional(),
  preparation: z.string().trim().max(600).nullable().optional(),
  findings: z.string().trim().max(2000).nullable().optional(),
  observations: z.string().trim().max(2000).nullable().optional(),
});

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/surgeries/[surgeryId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, surgeryId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const surgery = await getSurgery(clinicId, surgeryId);
  if (!surgery) {
    return NextResponse.json({ error: "No encontramos esa cirugía." }, { status: 404 });
  }

  return NextResponse.json({ surgery });
}

/** Cambia el estado y/o edita los datos clínicos. */
export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/surgeries/[surgeryId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, surgeryId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json(
      { error: "Tu rol no permite modificar cirugías." },
      { status: 403 },
    );
  }

  const input = patchSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos." },
      { status: 400 },
    );
  }

  const { status, ...resto } = input.data;

  // El estado se aplica primero: si la transición no es válida, no tiene
  // sentido haber guardado antes los demás campos.
  if (status) {
    const result = await setSurgeryStatus({
      clinicId,
      id: surgeryId,
      status,
      findings: resto.findings,
      observations: resto.observations,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
  }

  const tieneOtrosCampos = Object.values(resto).some((value) => value !== undefined);
  if (tieneOtrosCampos) {
    const result = await updateSurgery({ clinicId, id: surgeryId, ...resto });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
  }

  const surgery = await getSurgery(clinicId, surgeryId);
  return NextResponse.json({ surgery });
}
