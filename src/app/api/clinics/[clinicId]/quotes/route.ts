import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { createQuote, listQuotes } from "@/lib/clinic/operations-server";

const lineSchema = z.object({
  description: z.string().min(2).max(200),
  quantity: z.number().positive(),
  unitPriceCents: z.number().int().min(0),
  serviceId: z.uuid().nullable().optional(),
});

const bodySchema = z.object({
  petId: z.uuid().nullable().optional(),
  ownerName: z.string().max(160).nullable().optional(),
  ownerPhone: z.string().max(30).nullable().optional(),
  title: z.string().min(2).max(200),
  validUntil: z.string().max(10).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  lines: z.array(lineSchema).min(1).max(60),
});

const statusSchema = z.object({
  id: z.uuid(),
  status: z.enum(["borrador", "enviada", "aceptada", "rechazada", "vencida", "convertida"]),
});

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/quotes">,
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

  return NextResponse.json({ quotes: await listQuotes(clinicId) });
}

export async function POST(
  request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/quotes">,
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
    return NextResponse.json({ error: "Revisa los datos de la cotización." }, { status: 400 });
  }

  const result = await createQuote({
    clinicId,
    memberId: access.memberId,
    petId: parsed.data.petId ?? null,
    ownerName: parsed.data.ownerName ?? null,
    ownerPhone: parsed.data.ownerPhone ?? null,
    title: parsed.data.title,
    validUntil: parsed.data.validUntil ?? null,
    notes: parsed.data.notes ?? null,
    lines: parsed.data.lines,
  });

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ id: result.id }, { status: 201 });
}

export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/quotes">,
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

  const parsed = statusSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Estado de cotización inválido." }, { status: 400 });
  }

  const { setQuoteStatus } = await import("@/lib/clinic/operations-server");
  const result = await setQuoteStatus({ clinicId, id: parsed.data.id, status: parsed.data.status });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
