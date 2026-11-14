import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { createDiscount, listDiscounts } from "@/lib/clinic/operations-server";

const bodySchema = z.object({
  code: z.string().min(2).max(40),
  label: z.string().min(2).max(160),
  kind: z.enum(["porcentaje", "monto"]),
  value: z.number().int().positive(),
  scope: z.enum(["todo", "servicios", "productos"]),
  validFrom: z.string().max(10).nullable().optional(),
  validUntil: z.string().max(10).nullable().optional(),
  maxUses: z.number().int().positive().nullable().optional(),
});

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/discounts">,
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

  return NextResponse.json({ discounts: await listDiscounts(clinicId) });
}

export async function POST(
  request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/discounts">,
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
    return NextResponse.json({ error: "Revisa los datos del descuento." }, { status: 400 });
  }

  // Un porcentaje mayor a 100% devolvería dinero: se avisa antes de llegar a
  // la base, cuyo mensaje de CHECK el usuario no puede interpretar.
  if (parsed.data.kind === "porcentaje" && parsed.data.value > 10000) {
    return NextResponse.json({ error: "El porcentaje no puede superar 100%." }, { status: 400 });
  }

  const result = await createDiscount({
    clinicId,
    code: parsed.data.code,
    label: parsed.data.label,
    kind: parsed.data.kind,
    value: parsed.data.value,
    scope: parsed.data.scope,
    validFrom: parsed.data.validFrom ?? null,
    validUntil: parsed.data.validUntil ?? null,
    maxUses: parsed.data.maxUses ?? null,
  });

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ id: result.id }, { status: 201 });
}
