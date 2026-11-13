import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { ensureBatch, listProductBatches } from "@/lib/clinic/inventory";
import { createBatchSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/** Lotes de un producto con su stock vigente. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/products/[productId]/batches">,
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

  const batches = await listProductBatches(clinicId, productId);
  return NextResponse.json({ batches });
}

/**
 * Registra un lote.
 *
 * Si el código ya existe para ese producto se devuelve el existente en vez de
 * duplicarlo: registrar dos veces el mismo lote es un error de tipeo, no un
 * lote nuevo.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/products/[productId]/batches">,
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

  const body = await request.json().catch(() => null);
  const parsed = createBatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Revisa los datos del lote." },
      { status: 400 },
    );
  }

  const result = await ensureBatch({
    clinicId,
    productId,
    lotCode: parsed.data.lotCode,
    expiresOn: parsed.data.expiresOn ?? null,
    notes: parsed.data.notes ?? null,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const batches = await listProductBatches(clinicId, productId);
  return NextResponse.json({ batchId: result.batchId, batches }, { status: 201 });
}
