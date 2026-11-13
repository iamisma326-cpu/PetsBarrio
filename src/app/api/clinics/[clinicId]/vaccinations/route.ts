import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { vaccineCatalog } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { canWriteClinicalRecords } from "@/lib/clinic/roles";
import { listClinicVaccinations, recordClinicVaccination } from "@/lib/clinic/vaccinations";
import { createVaccinationSchema } from "@/lib/validation/pets";

export const runtime = "nodejs";

/** GET: vacunas aplicadas por esta clínica, con filtro opcional por fecha. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/vaccinations">,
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

  const url = new URL(request.url);
  const from = url.searchParams.get("from") ?? undefined;
  const to = url.searchParams.get("to") ?? undefined;

  const vaccinations = await listClinicVaccinations(clinicId, { from, to });

  // El catálogo viaja con la lista: la pantalla necesita los nombres para el
  // formulario y así se evita un segundo viaje al servidor al abrirla.
  const catalog = await db
    .select({
      code: vaccineCatalog.code,
      name: vaccineCatalog.name,
      speciesCode: vaccineCatalog.speciesCode,
    })
    .from(vaccineCatalog)
    .where(eq(vaccineCatalog.isActive, true))
    .orderBy(vaccineCatalog.name);

  return NextResponse.json({ vaccinations, catalog });
}

/** POST: registra una dosis aplicada en la clínica. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/vaccinations">,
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

  // Aplicar una vacuna es un acto clínico: la recepción cobra, no vacuna.
  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json(
      { error: "Tu rol no permite registrar vacunas." },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => null);
  const input = createVaccinationSchema.safeParse(body);
  if (!input.success) {
    return NextResponse.json({ error: "Revisa los datos de la vacuna." }, { status: 400 });
  }

  const petId = (body as { petId?: string } | null)?.petId;
  if (!petId) {
    return NextResponse.json({ error: "Indica la mascota." }, { status: 400 });
  }

  const result = await recordClinicVaccination({
    clinicId,
    memberId: access.memberId,
    userId: session.user.id,
    petId,
    vaccineCode: input.data.vaccineCode,
    administeredOn: input.data.administeredOn,
    nextDueOn: input.data.nextDueOn || null,
    notes: input.data.notes || null,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ id: result.id }, { status: 201 });
}
