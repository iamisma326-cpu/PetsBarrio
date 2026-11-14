import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { createSupplier, listSuppliers } from "@/lib/clinic/operations-server";

const bodySchema = z.object({
  name: z.string().min(2).max(160),
  ruc: z.string().max(11).nullable().optional(),
  phone: z.string().max(30).nullable().optional(),
  email: z.string().max(160).nullable().optional(),
});

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/suppliers">,
) {
  const { clinicId } = await ctx.params;
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  return NextResponse.json({ suppliers: await listSuppliers(clinicId) });
}

export async function POST(
  request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/suppliers">,
) {
  const { clinicId } = await ctx.params;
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
    return NextResponse.json({ error: "Revisa los datos del proveedor." }, { status: 400 });
  }

  const result = await createSupplier({
    clinicId,
    name: parsed.data.name,
    ruc: parsed.data.ruc || null,
    phone: parsed.data.phone || null,
    email: parsed.data.email || null,
  });

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ id: result.id }, { status: 201 });
}
