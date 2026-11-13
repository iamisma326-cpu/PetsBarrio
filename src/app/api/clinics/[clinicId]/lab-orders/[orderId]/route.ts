import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess } from "@/lib/clinic/access";
import { saveLabResult, setLabOrderStatus } from "@/lib/clinic/lab-orders";
import { LAB_STATUS_VALUES } from "@/lib/clinic/lab-status";

export const runtime = "nodejs";

const bodySchema = z.object({
  /** Resultado de un examen concreto. */
  result: z
    .object({
      lineId: z.string().uuid(),
      resultText: z.string().trim().max(2000).nullable().optional(),
      attachmentId: z.string().uuid().nullable().optional(),
      resultedOn: z
        .string()
        .trim()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable()
        .optional(),
    })
    .optional(),
  /** Cambio de estado del pedido completo. */
  status: z.enum(LAB_STATUS_VALUES).optional(),
});

/** Guarda un resultado o cambia el estado del pedido. */
export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/lab-orders/[orderId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, orderId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json({ error: "Tu rol no permite editar resultados." }, { status: 403 });
  }

  const input = bodySchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos." },
      { status: 400 },
    );
  }

  if (!input.data.result && !input.data.status) {
    return NextResponse.json({ error: "No hay nada que guardar." }, { status: 400 });
  }

  if (input.data.result) {
    const saved = await saveLabResult({
      clinicId,
      lineId: input.data.result.lineId,
      resultText: input.data.result.resultText || null,
      attachmentId: input.data.result.attachmentId ?? null,
      resultedOn: input.data.result.resultedOn ?? null,
    });
    if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: 400 });
  }

  if (input.data.status) {
    const changed = await setLabOrderStatus(clinicId, orderId, input.data.status);
    if (!changed.ok) return NextResponse.json({ error: changed.error }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
