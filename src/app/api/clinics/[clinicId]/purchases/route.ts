import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { createPurchase, listPurchases } from "@/lib/clinic/operations-server";

const bodySchema = z.object({
  supplierId: z.uuid().nullable().optional(),
  documentType: z.enum(["boleta", "factura", "nota_venta", "otro"]),
  documentNumber: z.string().max(40).nullable().optional(),
  purchasedOn: z.string().max(10).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
  lines: z
    .array(
      z.object({
        description: z.string().min(2).max(200),
        quantity: z.number().positive(),
        unitCostCents: z.number().int().min(0),
        productId: z.uuid().nullable().optional(),
      }),
    )
    .min(1)
    .max(80),
});

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/purchases">,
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

  return NextResponse.json({ purchases: await listPurchases(clinicId) });
}

export async function POST(
  request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/purchases">,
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
    return NextResponse.json({ error: "Revisa los datos de la compra." }, { status: 400 });
  }

  const result = await createPurchase({
    clinicId,
    memberId: access.memberId,
    supplierId: parsed.data.supplierId ?? null,
    documentType: parsed.data.documentType,
    documentNumber: parsed.data.documentNumber ?? null,
    purchasedOn: parsed.data.purchasedOn ?? null,
    notes: parsed.data.notes ?? null,
    lines: parsed.data.lines,
  });

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ id: result.id }, { status: 201 });
}
