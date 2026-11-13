import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicMembers } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canAdministerClinic, getClinicAccess } from "@/lib/clinic/access";
import { createPerson } from "@/lib/identity/people";
import { composeDisplayName, normalizePersonName } from "@/lib/identity/names";
import { inviteMemberSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: RouteContext<"/api/clinics/[clinicId]/members">) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canAdministerClinic(access.role)) {
    return NextResponse.json({ error: "Solo el dueño puede agregar personal." }, { status: 403 });
  }

  const input = inviteMemberSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos del miembro." },
      { status: 400 },
    );
  }

  if (input.data.userId === session.user.id) {
    return NextResponse.json({ error: "Ya formas parte de esta clínica." }, { status: 409 });
  }

  const [existing] = await db
    .select({ id: clinicMembers.id })
    .from(clinicMembers)
    .where(and(eq(clinicMembers.clinicId, clinicId), eq(clinicMembers.userId, input.data.userId)))
    .limit(1);

  if (existing) {
    return NextResponse.json({ error: "Esa cuenta ya pertenece al equipo." }, { status: 409 });
  }

  // El nombre vive en `people`; `display_name` se rellena derivado para no
  // romper la restricción NOT NULL mientras termina la migración.
  const name = normalizePersonName({
    title: input.data.title,
    givenNames: input.data.givenNames,
    paternalSurname: input.data.paternalSurname,
    maternalSurname: input.data.maternalSurname,
  });
  const person = await createPerson(name);

  const [member] = await db
    .insert(clinicMembers)
    .values({
      clinicId,
      userId: input.data.userId,
      role: input.data.role,
      personId: person.id,
      displayName: composeDisplayName(name),
      licenseNumber: input.data.licenseNumber || null,
    })
    .returning({ id: clinicMembers.id });

  return NextResponse.json({ id: member.id }, { status: 201 });
}
