import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { canManageCampaigns, getClinicAccess } from "@/lib/clinic/access";
import { getCampaign, updateCampaignStatus } from "@/lib/clinic/operations-server";

const bodySchema = z.object({
  action: z.enum(["enviar", "pausar", "reanudar", "cancelar"]),
});

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/campaigns/[campaignId]">,
) {
  const { clinicId, campaignId } = await ctx.params;
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const campaign = await getCampaign(clinicId, campaignId);
  if (!campaign) return NextResponse.json({ error: "Esa campaña no existe." }, { status: 404 });
  return NextResponse.json({ campaign });
}

export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/campaigns/[campaignId]">,
) {
  const { clinicId, campaignId } = await ctx.params;
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canManageCampaigns(access.role)) {
    return NextResponse.json({ error: "No tienes permiso para cambiar campañas." }, { status: 403 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Acción no reconocida." }, { status: 400 });
  }

  const result = await updateCampaignStatus({
    clinicId,
    campaignId,
    action: parsed.data.action,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json(result);
}
