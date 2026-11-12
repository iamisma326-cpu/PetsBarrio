import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicServices } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canAdministerClinic, getClinicAccess } from "@/lib/clinic/access";
import { createServiceSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: RouteContext<"/api/clinics/[clinicId]/services">) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const services = await db
    .select()
    .from(clinicServices)
    .where(eq(clinicServices.clinicId, clinicId))
    .orderBy(clinicServices.category, clinicServices.name);

  return NextResponse.json({ services });
}

export async function POST(request: Request, { params }: RouteContext<"/api/clinics/[clinicId]/services">) {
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
    return NextResponse.json({ error: "Solo el dueño puede registrar servicios." }, { status: 403 });
  }

  const input = createServiceSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos del servicio." },
      { status: 400 },
    );
  }

  const [existing] = await db
    .select({ id: clinicServices.id })
    .from(clinicServices)
    .where(and(eq(clinicServices.clinicId, clinicId), eq(clinicServices.name, input.data.name)))
    .limit(1);

  if (existing) {
    return NextResponse.json({ error: "Ya tienes un servicio con ese nombre." }, { status: 409 });
  }

  const [service] = await db
    .insert(clinicServices)
    .values({
      clinicId,
      name: input.data.name,
      category: input.data.category,
      priceCents: input.data.priceCents,
      durationMinutes: input.data.durationMinutes,
    })
    .returning({ id: clinicServices.id });

  return NextResponse.json({ id: service.id }, { status: 201 });
}
