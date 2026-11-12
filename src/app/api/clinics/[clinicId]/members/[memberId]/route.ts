import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicMembers } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canAdministerClinic, getClinicAccess } from "@/lib/clinic/access";
import { updateMemberSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/members/[memberId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, memberId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canAdministerClinic(access.role)) {
    return NextResponse.json({ error: "Solo el dueño puede editar al equipo." }, { status: 403 });
  }

  const input = updateMemberSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos del miembro." },
      { status: 400 },
    );
  }

  const [target] = await db
    .select({ id: clinicMembers.id, role: clinicMembers.role })
    .from(clinicMembers)
    .where(and(eq(clinicMembers.id, memberId), eq(clinicMembers.clinicId, clinicId)))
    .limit(1);

  if (!target) {
    return NextResponse.json({ error: "No encontramos a ese miembro del equipo." }, { status: 404 });
  }

  // El dueño no puede quitarse a sí mismo la administración de la clínica.
  if (target.role === "owner" && (input.data.isActive === false || input.data.role)) {
    return NextResponse.json({ error: "No puedes cambiar el rol del dueño de la clínica." }, { status: 409 });
  }

  const patch: Record<string, unknown> = {};
  if (input.data.role !== undefined) patch.role = input.data.role;
  if (input.data.displayName !== undefined) patch.displayName = input.data.displayName;
  if (input.data.licenseNumber !== undefined) patch.licenseNumber = input.data.licenseNumber || null;
  if (input.data.isActive !== undefined) patch.isActive = input.data.isActive;

  await db.update(clinicMembers).set(patch).where(eq(clinicMembers.id, memberId));

  return NextResponse.json({ ok: true });
}
