import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { canManageCampaigns, getClinicAccess } from "@/lib/clinic/access";
import { markRecipient } from "@/lib/clinic/operations-server";

const bodySchema = z.object({
  status: z.enum(["enviado", "fallido"]),
  error: z.string().max(300).nullable().optional(),
});

/**
 * Registra que a un destinatario se le escribió (o no).
 *
 * El mensaje no sale de aquí: la pantalla abre `wa.me` y luego avisa. Mandar
 * desde el servidor requeriría la API de WhatsApp y automatizar el envío masivo
 * con la cuenta de la clínica es la vía rápida a que le bloqueen el número.
 */
export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/campaigns/[campaignId]/recipients/[recipientId]">,
) {
  const { clinicId, campaignId, recipientId } = await ctx.params;
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canManageCampaigns(access.role)) {
    return NextResponse.json({ error: "No tienes permiso para registrar envíos." }, { status: 403 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Marca enviado o fallido." }, { status: 400 });
  }

  const result = await markRecipient({
    clinicId,
    campaignId,
    recipientId,
    status: parsed.data.status,
    error: parsed.data.error ?? null,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json(result);
}
