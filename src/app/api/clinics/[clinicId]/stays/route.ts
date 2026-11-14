import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import {
  addStayEntry,
  createStay,
  listStays,
  getHotelCages,
  setStayStatus,
} from "@/lib/clinic/operations-server";

const createSchema = z.object({
  petId: z.uuid(),
  kind: z.enum(["grooming", "hotel"]),
  serviceId: z.uuid().nullable().optional(),
  startsAt: z.string().min(10),
  endsAt: z.string().min(10).nullable().optional(),
  priceCents: z.number().int().min(0),
  specifications: z.string().max(1000).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("status"),
    id: z.uuid(),
    status: z.enum(["pendiente", "en_proceso", "completado", "cancelado"]),
  }),
  z.object({
    action: z.literal("entry"),
    id: z.uuid(),
    body: z.string().min(2).max(1000),
    photoUrl: z.string().max(600).nullable().optional(),
  }),
]);

export async function GET(
  request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/stays">,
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

  const kind = new URL(request.url).searchParams.get("kind") ?? undefined;
  // El cupo viaja con la lista para que la pantalla no tenga que pedirlo en
  // otra llamada ni duplicar la consulta de estancias.
  const [stays, hotelCages] = await Promise.all([
    listStays(clinicId, kind ?? undefined),
    getHotelCages(clinicId),
  ]);
  return NextResponse.json({ stays, hotelCages });
}

export async function POST(
  request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/stays">,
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

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Revisa los datos de la estancia." }, { status: 400 });
  }

  const result = await createStay({
    clinicId,
    memberId: access.memberId,
    petId: parsed.data.petId,
    kind: parsed.data.kind,
    serviceId: parsed.data.serviceId ?? null,
    startsAt: parsed.data.startsAt,
    endsAt: parsed.data.endsAt ?? null,
    priceCents: parsed.data.priceCents,
    specifications: parsed.data.specifications ?? null,
    notes: parsed.data.notes ?? null,
  });

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ id: result.id }, { status: 201 });
}

export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/stays">,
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

  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos de estancia inválidos." }, { status: 400 });
  }

  if (parsed.data.action === "status") {
    const result = await setStayStatus({ clinicId, id: parsed.data.id, status: parsed.data.status });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  const result = await addStayEntry({
    clinicId,
    stayId: parsed.data.id,
    memberId: access.memberId,
    body: parsed.data.body,
    photoUrl: parsed.data.photoUrl ?? null,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ id: result.id }, { status: 201 });
}
