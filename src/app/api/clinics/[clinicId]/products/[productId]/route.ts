import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicProducts } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { updateProductSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/**
 * Edita un producto.
 *
 * No acepta `stockCurrent`: el stock solo cambia con movimientos. Permitir
 * escribirlo aquí haría que el inventario dejara de cuadrar con su historial.
 */
export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/products/[productId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, productId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canManageCash(access.role)) {
    return NextResponse.json(
      { error: "Solo el dueño de la clínica puede editar el inventario." },
      { status: 403 },
    );
  }

  const input = updateProductSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos." },
      { status: 400 },
    );
  }

  const [existing] = await db
    .select({ id: clinicProducts.id })
    .from(clinicProducts)
    .where(and(eq(clinicProducts.id, productId), eq(clinicProducts.clinicId, clinicId)))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "No encontramos ese producto." }, { status: 404 });
  }

  // `initialStock` se descarta: el stock solo cambia con movimientos.
  const fields = { ...input.data };
  delete (fields as { initialStock?: number }).initialStock;

  await db
    .update(clinicProducts)
    .set({
      ...(fields.name !== undefined ? { name: fields.name } : {}),
      ...(fields.sku !== undefined ? { sku: fields.sku || null } : {}),
      ...(fields.category !== undefined ? { category: fields.category } : {}),
      ...(fields.unit !== undefined ? { unit: fields.unit } : {}),
      ...(fields.priceCents !== undefined ? { priceCents: fields.priceCents } : {}),
      ...(fields.costCents !== undefined ? { costCents: fields.costCents } : {}),
      ...(fields.stockMin !== undefined ? { stockMin: fields.stockMin } : {}),
      ...(fields.expiresOn !== undefined ? { expiresOn: fields.expiresOn || null } : {}),
      ...(fields.isActive !== undefined ? { isActive: fields.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(clinicProducts.id, productId), eq(clinicProducts.clinicId, clinicId)));

  return NextResponse.json({ ok: true });
}
