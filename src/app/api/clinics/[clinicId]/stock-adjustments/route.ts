import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { ensureBatch, recordStockMovement } from "@/lib/clinic/inventory";
import { adjustStockSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/**
 * Ajuste de inventario.
 *
 * Es la única forma de mover el stock a mano: compra, ajuste por conteo,
 * vencimiento o devolución. El stock no se sobrescribe, se mueve.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/stock-adjustments">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canManageCash(access.role)) {
    return NextResponse.json(
      { error: "Solo el dueño de la clínica puede mover el inventario." },
      { status: 403 },
    );
  }

  const input = adjustStockSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos." },
      { status: 400 },
    );
  }

  // Si el movimiento trae un código de lote, se crea (o se recupera) y el
  // movimiento queda asociado. Así la compra de 10 vacunas del lote
  // "A-2026-03" sabe de qué lote vino.
  let batchId = input.data.batchId ?? null;
  if (!batchId && input.data.lotCode) {
    const batch = await ensureBatch({
      clinicId,
      productId: input.data.productId,
      lotCode: input.data.lotCode,
      expiresOn: input.data.expiresOn ?? null,
    });
    if (!batch.ok) {
      return NextResponse.json({ error: batch.error }, { status: 400 });
    }
    batchId = batch.batchId;
  }

  const result = await recordStockMovement({
    clinicId,
    productId: input.data.productId,
    delta: input.data.delta,
    reason: input.data.reason,
    note: input.data.note,
    memberId: access.memberId,
    batchId,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
