import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { canWriteClinicalRecords } from "@/lib/clinic/roles";
import { createTriaje, listTriages } from "@/lib/clinic/triage-server";

export const runtime = "nodejs";

const hallazgos = z.array(z.string()).optional();

const createSchema = z.object({
  petId: z.string().uuid(),
  clinicalEntryId: z.string().uuid().nullable().optional(),
  appointmentId: z.string().uuid().nullable().optional(),
  weightKg: z.number().positive().max(200).nullable().optional(),
  temperatureC: z.number().min(30).max(45).nullable().optional(),
  fcLpm: z.number().int().min(20).max(400).nullable().optional(),
  frRpm: z.number().int().min(4).max(200).nullable().optional(),
  tllcSegundos: z.number().int().min(1).max(10).nullable().optional(),
  hydration: z.enum(["normal", "leve", "moderada", "severa"]).nullable().optional(),
  painScore: z.number().int().min(0).max(10).nullable().optional(),
  exam: z
    .object({
      eyes: hallazgos,
      ears: hallazgos,
      skin: hallazgos,
      mouth: hallazgos,
      coat: hallazgos,
    })
    .optional(),
  recommendations: z.array(z.string()).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

/** GET: triajes de la clínica, opcionalmente por mascota o rango de fechas. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/triages">,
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
  const triajes = await listTriages(clinicId, {
    petId: url.searchParams.get("petId") ?? undefined,
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
  });

  return NextResponse.json({ triages: triajes });
}

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/triages">,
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
    return NextResponse.json({ error: "No puedes registrar atenciones." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const result = await createTriaje({
    clinicId,
    petId: data.petId,
    memberId: access.memberId,
    clinicalEntryId: data.clinicalEntryId ?? null,
    appointmentId: data.appointmentId ?? null,
    weightKg: data.weightKg ?? null,
    temperatureC: data.temperatureC ?? null,
    fcLpm: data.fcLpm ?? null,
    frRpm: data.frRpm ?? null,
    tllcSegundos: data.tllcSegundos ?? null,
    hydration: data.hydration ?? null,
    painScore: data.painScore ?? null,
    exam: data.exam ?? {},
    recommendations: data.recommendations ?? [],
    notes: data.notes ?? null,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ id: result.id }, { status: 201 });
}
