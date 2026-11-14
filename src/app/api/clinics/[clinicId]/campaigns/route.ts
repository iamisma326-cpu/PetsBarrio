import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { createCampaign, listCampaigns } from "@/lib/clinic/operations-server";

const bodySchema = z.object({
  name: z.string().min(2).max(160),
  message: z.string().min(5).max(1000),
  recipients: z
    .array(
      z.object({
        petName: z.string().max(80).nullable().optional(),
        recipientName: z.string().max(160).nullable().optional(),
        phone: z.string().max(30).nullable().optional(),
      }),
    )
    .max(2000)
    .default([]),
});

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/campaigns">,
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

  return NextResponse.json({ campaigns: await listCampaigns(clinicId) });
}

export async function POST(
  request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/campaigns">,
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
    return NextResponse.json({ error: "Revisa los datos de la campaña." }, { status: 400 });
  }

  const result = await createCampaign({
    clinicId,
    memberId: access.memberId,
    name: parsed.data.name,
    message: parsed.data.message,
    recipients: parsed.data.recipients.map((r) => ({
      petName: r.petName ?? null,
      recipientName: r.recipientName ?? null,
      phone: r.phone ?? null,
    })),
  });

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ id: result.id }, { status: 201 });
}
