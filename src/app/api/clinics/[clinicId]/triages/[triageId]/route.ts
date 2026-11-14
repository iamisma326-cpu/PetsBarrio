import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { canWriteClinicalRecords } from "@/lib/clinic/roles";
import { TRIAJE_STATUS_VALUES } from "@/lib/clinic/triage";
import { getTriaje, setTriajeStatus } from "@/lib/clinic/triage-server";

export const runtime = "nodejs";

const patchSchema = z.object({
  status: z.enum(TRIAJE_STATUS_VALUES),
  clinicalEntryId: z.string().uuid().nullable().optional(),
});

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/triages/[triageId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, triageId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const triaje = await getTriaje(clinicId, triageId);
  if (!triaje) {
    return NextResponse.json({ error: "Ese triaje no existe." }, { status: 404 });
  }

  return NextResponse.json({ triage: triaje });
}

export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/triages/[triageId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, triageId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json({ error: "No puedes modificar atenciones." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos." },
      { status: 400 },
    );
  }

  const result = await setTriajeStatus({
    clinicId,
    id: triageId,
    status: parsed.data.status,
    ...(parsed.data.clinicalEntryId !== undefined
      ? { clinicalEntryId: parsed.data.clinicalEntryId }
      : {}),
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
