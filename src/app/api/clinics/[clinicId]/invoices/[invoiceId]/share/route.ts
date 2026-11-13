import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { invoices } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { createShareLink } from "@/lib/clinic/cash";

export const runtime = "nodejs";

/**
 * Genera el enlace público para compartir una boleta por WhatsApp.
 *
 * Devuelve la URL con el token. El token solo se conoce aquí: en la base
 * queda su hash. Si se reenvía el mensaje, se puede volver a llamar y se
 * emite un enlace nuevo sin invalidar el anterior.
 */
export async function POST(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/invoices/[invoiceId]/share">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, invoiceId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  // Los importes del negocio son del dueño, igual que en la boleta impresa.
  if (!canManageCash(access.role)) {
    return NextResponse.json(
      { error: "Solo el administrador de la clínica puede compartir boletas." },
      { status: 403 },
    );
  }

  const [invoice] = await db
    .select({ id: invoices.id })
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.clinicId, clinicId)))
    .limit(1);

  if (!invoice) {
    return NextResponse.json({ error: "No encontramos la boleta." }, { status: 404 });
  }

  const { token, expiresAt } = await createShareLink({
    clinicId,
    invoiceId: invoice.id,
    memberId: access.memberId,
  });

  return NextResponse.json({
    token,
    expiresAt: expiresAt.toISOString(),
    path: `/b/${token}`,
  });
}
