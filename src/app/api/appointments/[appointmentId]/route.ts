import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { appointments } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { updateAppointmentSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/appointments/[appointmentId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { appointmentId } = await params;
  const input = updateAppointmentSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos de la cita." },
      { status: 400 },
    );
  }

  const [appointment] = await db
    .select({ id: appointments.id, clinicId: appointments.clinicId, clientUserId: appointments.clientUserId })
    .from(appointments)
    .where(eq(appointments.id, appointmentId))
    .limit(1);

  if (!appointment) {
    return NextResponse.json({ error: "No encontramos esa cita." }, { status: 404 });
  }

  const isOwner = appointment.clientUserId === session.user.id;
  const access = await getClinicAccess(session.user.id, appointment.clinicId);

  if (!isOwner && !access) {
    return NextResponse.json({ error: "No puedes modificar esta cita." }, { status: 403 });
  }

  // El tutor solo puede cancelar. El estado clínico lo cambia la clínica.
  if (isOwner && !access && input.data.status !== "cancelled") {
    return NextResponse.json(
      { error: "Solo la clínica puede confirmar o completar la cita." },
      { status: 403 },
    );
  }

  const patch: Record<string, unknown> = { status: input.data.status, updatedAt: new Date() };
  if (input.data.clinicNotes !== undefined) patch.clinicNotes = input.data.clinicNotes || null;
  if (input.data.cancelReason !== undefined) patch.cancelReason = input.data.cancelReason || null;
  if (input.data.assignedMemberId !== undefined) patch.assignedMemberId = input.data.assignedMemberId;

  if (input.data.status === "confirmed") patch.confirmedAt = new Date();
  if (input.data.status === "completed") patch.completedAt = new Date();
  if (input.data.status === "cancelled") patch.cancelledAt = new Date();

  await db.update(appointments).set(patch).where(eq(appointments.id, appointmentId));

  return NextResponse.json({ ok: true });
}

/** El tutor cancela su propia cita. */
export async function DELETE(
  _request: Request,
  { params }: RouteContext<"/api/appointments/[appointmentId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { appointmentId } = await params;
  const [appointment] = await db
    .select({ id: appointments.id, clientUserId: appointments.clientUserId, status: appointments.status })
    .from(appointments)
    .where(and(eq(appointments.id, appointmentId), eq(appointments.requestedByUserId, session.user.id)))
    .limit(1);

  if (!appointment) {
    return NextResponse.json({ error: "No encontramos esa cita." }, { status: 404 });
  }

  await db
    .update(appointments)
    .set({ status: "cancelled", cancelledAt: new Date(), updatedAt: new Date() })
    .where(eq(appointments.id, appointmentId));

  return NextResponse.json({ ok: true });
}
