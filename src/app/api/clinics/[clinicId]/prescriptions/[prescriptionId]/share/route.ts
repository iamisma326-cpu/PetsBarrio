import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess } from "@/lib/clinic/access";
import {
  createPrescriptionShareLink,
  prescriptionExistsInClinic,
} from "@/lib/clinic/prescription-share";

export const runtime = "nodejs";

/**
 * Genera el enlace público para enviar una receta por WhatsApp.
 *
 * Lo puede pedir cualquier rol clínico, no solo el administrador: el
 * veterinario que atendió es quien manda la receta, y el documento no lleva
 * importes del negocio. La boleta sí exige administración, la receta no.
 *
 * El token solo viaja en esta respuesta; en la base queda su hash. Volver a
 * llamar emite un enlace nuevo sin invalidar el anterior, igual que en la
 * boleta.
 */
export async function POST(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/prescriptions/[prescriptionId]/share">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, prescriptionId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json(
      { error: "Solo el personal clínico puede compartir recetas." },
      { status: 403 },
    );
  }

  // Se comprueba contra la tabla de recetas y no contra la de enlaces: una
  // receta recién emitida todavía no tiene enlaces y debe poder compartirse.
  const exists = await prescriptionExistsInClinic(clinicId, prescriptionId);
  if (!exists) {
    return NextResponse.json({ error: "No encontramos la receta." }, { status: 404 });
  }

  const { token, expiresAt } = await createPrescriptionShareLink({
    clinicId,
    prescriptionId,
    memberId: access.memberId,
  });

  return NextResponse.json({
    url: `/r/${token}`,
    expiresAt: expiresAt.toISOString(),
  });
}
