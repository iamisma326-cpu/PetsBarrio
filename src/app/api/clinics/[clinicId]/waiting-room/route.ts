import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { getWaitingRoom, setWaitingStep } from "@/lib/clinic/waiting-room-server";

export const runtime = "nodejs";

const STEPS = ["check_in", "start", "complete", "no_show"] as const;
type Step = (typeof STEPS)[number];

function isStep(value: unknown): value is Step {
  return typeof value === "string" && (STEPS as readonly string[]).includes(value);
}

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/waiting-room">,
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

  return NextResponse.json({ appointments: await getWaitingRoom(clinicId) });
}

/** Avanza una cita en la sala: llegó, empezó, terminó o no vino. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/waiting-room">,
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

  const body = await request.json().catch(() => null);
  const appointmentId = (body as { appointmentId?: string } | null)?.appointmentId;
  const step = (body as { step?: unknown } | null)?.step;

  if (!appointmentId || !isStep(step)) {
    return NextResponse.json({ error: "Falta la cita o el paso." }, { status: 400 });
  }

  const result = await setWaitingStep(clinicId, appointmentId, step);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
