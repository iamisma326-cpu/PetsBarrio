import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicMembers, clinics } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canAdministerClinic, getClinicAccess } from "@/lib/clinic/access";
import { updateClinicSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: RouteContext<"/api/clinics/[clinicId]">) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const [clinic] = await db.select().from(clinics).where(eq(clinics.id, clinicId)).limit(1);
  if (!clinic) {
    return NextResponse.json({ error: "No encontramos esa clínica." }, { status: 404 });
  }

  const members = await db
    .select({
      id: clinicMembers.id,
      userId: clinicMembers.userId,
      role: clinicMembers.role,
      displayName: clinicMembers.displayName,
      licenseNumber: clinicMembers.licenseNumber,
      isActive: clinicMembers.isActive,
    })
    .from(clinicMembers)
    .where(and(eq(clinicMembers.clinicId, clinicId), eq(clinicMembers.isActive, true)))
    .orderBy(clinicMembers.displayName);

  return NextResponse.json({ clinic, access, members });
}

export async function PATCH(request: Request, { params }: RouteContext<"/api/clinics/[clinicId]">) {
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
    return NextResponse.json({ error: "Solo el dueño puede editar la clínica." }, { status: 403 });
  }

  const input = updateClinicSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos de la clínica." },
      { status: 400 },
    );
  }

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  const data = input.data;
  if (data.name !== undefined) patch.name = data.name;
  if (data.phone !== undefined) patch.phone = data.phone || null;
  if (data.email !== undefined) patch.email = data.email || null;
  if (data.address !== undefined) patch.address = data.address || null;
  if (data.district !== undefined) patch.district = data.district || null;
  if (data.city !== undefined) patch.city = data.city || "Lima";
  if (data.description !== undefined) patch.description = data.description || null;
  if (data.isPublished !== undefined) patch.isPublished = data.isPublished;
  if (data.acceptedWalkIns !== undefined) patch.acceptedWalkIns = data.acceptedWalkIns;

  await db.update(clinics).set(patch).where(eq(clinics.id, clinicId));

  return NextResponse.json({ ok: true });
}
