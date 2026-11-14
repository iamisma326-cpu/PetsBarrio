import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { createDeath, listDeaths, setAuthorization } from "@/lib/clinic/deaths-server";
import { AUTHORIZATION_VALUES, DEATH_PLACE_VALUES } from "@/lib/clinic/death";
import { canWriteClinicalRecords } from "@/lib/clinic/roles";

export const runtime = "nodejs";

const createSchema = z.object({
  petId: z.string().uuid(),
  occurredAt: z.string().min(1),
  place: z.enum(DEATH_PLACE_VALUES),
  placeDetail: z.string().trim().max(200).nullable().optional(),
  cause: z.string().trim().max(300).nullable().optional(),
  veterinarianMemberId: z.string().uuid().nullable().optional(),
  witnessName: z.string().trim().max(160).nullable().optional(),
  authorizationStatus: z.enum(AUTHORIZATION_VALUES).optional(),
  authorizationUrl: z.string().trim().max(600).nullable().optional(),
  comments: z.string().trim().max(1000).nullable().optional(),
});

const patchSchema = z.object({
  id: z.string().uuid(),
  authorizationStatus: z.enum(AUTHORIZATION_VALUES),
  authorizationUrl: z.string().trim().max(600).nullable().optional(),
});

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/deaths">,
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

  return NextResponse.json({ deaths: await listDeaths(clinicId) });
}

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/deaths">,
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

  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json({ error: "No puedes registrar defunciones." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const result = await createDeath({
    clinicId,
    petId: data.petId,
    memberId: access.memberId,
    occurredAt: data.occurredAt,
    place: data.place,
    placeDetail: data.placeDetail ?? null,
    cause: data.cause ?? null,
    veterinarianMemberId: data.veterinarianMemberId ?? null,
    witnessName: data.witnessName ?? null,
    authorizationStatus: data.authorizationStatus ?? "pendiente",
    authorizationUrl: data.authorizationUrl ?? null,
    comments: data.comments ?? null,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ id: result.id }, { status: 201 });
}

/** PATCH: actualiza la autorización de retiro o cremación. */
export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/deaths">,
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

  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json({ error: "No puedes modificar defunciones." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos." },
      { status: 400 },
    );
  }

  const result = await setAuthorization({
    clinicId,
    id: parsed.data.id,
    status: parsed.data.authorizationStatus,
    url: parsed.data.authorizationUrl ?? null,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
