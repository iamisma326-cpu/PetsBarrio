import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { createPortalLink, getPortalLinkState, revokePortalLink } from "@/lib/clinic/portal-server";

const bodySchema = z.object({
  includeBilling: z.boolean().default(false),
  days: z.number().int().min(1).max(365).optional(),
});

/** Estado del enlace vigente de la mascota. */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/patients/[petId]/portal">,
) {
  const { clinicId, petId } = await ctx.params;
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  return NextResponse.json({ link: await getPortalLinkState(clinicId, petId) });
}

/** Crea (y reemplaza) el enlace del portal. */
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/patients/[petId]/portal">,
) {
  const { clinicId, petId } = await ctx.params;
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Revisa los datos del enlace." }, { status: 400 });
  }

  const result = await createPortalLink({
    clinicId,
    petId,
    memberId: access.memberId,
    includeBilling: parsed.data.includeBilling,
    days: parsed.data.days,
  });

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json(result, { status: 201 });
}

/** Revoca el enlace vigente. */
export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/patients/[petId]/portal">,
) {
  const { clinicId, petId } = await ctx.params;
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const result = await revokePortalLink({ clinicId, petId });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 404 });
  return NextResponse.json({ ok: true });
}
