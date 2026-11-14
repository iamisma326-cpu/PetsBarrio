import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import {
  createPreventive,
  listPreventiveDue,
  listPreventiveForPet,
  listPreventiveServices,
} from "@/lib/clinic/preventive-server";
import { canWriteClinicalRecords } from "@/lib/clinic/roles";

export const runtime = "nodejs";

const createSchema = z.object({
  petId: z.string().uuid(),
  kind: z.enum(["antipulgas", "desparasitacion"]),
  productName: z.string().trim().min(2, "Escribe el producto aplicado.").max(160),
  productId: z.string().uuid().nullable().optional(),
  complementaryName: z.string().trim().max(160).nullable().optional(),
  complementaryProductId: z.string().uuid().nullable().optional(),
  frequencyDays: z.number().int().min(1).max(1095).nullable().optional(),
  appliedAt: z.string().min(1),
  nextProductName: z.string().trim().max(160).nullable().optional(),
  weightKg: z.number().positive().max(200).nullable().optional(),
  anamnesis: z.string().trim().max(1000).nullable().optional(),
  feces: z.string().trim().max(40).nullable().optional(),
  appetite: z.enum(["ausente", "disminuido", "normal", "aumentado"]).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  // Cuando el formulario pide cobrar la aplicación, se crea el cargo aquí
  // junto con el registro: si se hiciera en dos llamadas, un fallo de red
  // dejaría la aplicación sin cobrar y nadie lo notaría.
  charge: z
    .object({
      description: z.string().trim().min(2).max(200),
      unitPriceCents: z.number().int().min(0),
      serviceId: z.string().uuid().nullable().optional(),
    })
    .nullable()
    .optional(),
});

/** GET: historial por mascota, o planes por vencer de toda la clínica. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/preventive">,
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
  const petId = url.searchParams.get("petId");
  const scope = url.searchParams.get("scope");

  if (scope === "due") {
    return NextResponse.json({ due: await listPreventiveDue(clinicId) });
  }

  if (petId) {
    return NextResponse.json({
      treatments: await listPreventiveForPet(clinicId, petId),
    });
  }

  return NextResponse.json({
    due: await listPreventiveDue(clinicId),
    services: await listPreventiveServices(clinicId),
  });
}

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/preventive">,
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
    return NextResponse.json({ error: "No puedes registrar atenciones." }, { status: 403 });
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
  const result = await createPreventive({
    clinicId,
    petId: data.petId,
    memberId: access.memberId,
    kind: data.kind,
    productName: data.productName,
    productId: data.productId ?? null,
    complementaryName: data.complementaryName ?? null,
    complementaryProductId: data.complementaryProductId ?? null,
    frequencyDays: data.frequencyDays ?? null,
    appliedAt: data.appliedAt,
    nextProductName: data.nextProductName ?? null,
    weightKg: data.weightKg ?? null,
    anamnesis: data.anamnesis ?? null,
    feces: data.feces ?? null,
    appetite: data.appetite ?? null,
    notes: data.notes ?? null,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  // El cargo va después del registro: si se creara antes y el registro
  // fallara, quedaría un cobro por algo que no está en la ficha.
  if (data.charge) {
    const { db } = await import("@/db/client");
    const { invoiceLines } = await import("@/db/schema");
    const { todayInLima } = await import("@/lib/clinic/batch-format");
    await db.insert(invoiceLines).values({
      clinicId,
      petId: data.petId,
      description: data.charge.description,
      quantity: 1,
      unitPriceCents: data.charge.unitPriceCents,
      serviceId: data.charge.serviceId ?? null,
      status: "draft",
      // `issued_on` es obligatoria y sin ella el insert falla: la fecha se
      // toma en hora de Lima, no en UTC, para que un cobro de las 20:00 no
      // aparezca con la fecha del día siguiente.
      issuedOn: todayInLima(),
      createdByMemberId: access.memberId,
    });
  }

  return NextResponse.json({ id: result.id }, { status: 201 });
}
