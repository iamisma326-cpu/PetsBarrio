import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import {
  canWriteClinicalRecords,
  getClinicAccess,
  getClinicPatientPet,
  getPetOwnerName,
  getPetOwnerPhone,
} from "@/lib/clinic/access";
import { createLabOrder, listLabOrders } from "@/lib/clinic/lab-orders";
import { COMMON_LAB_EXAMS, LAB_STATUS_VALUES } from "@/lib/clinic/lab-status";

export const runtime = "nodejs";

const createSchema = z.object({
  petId: z.string().uuid(),
  clinicalEntryId: z.string().uuid().nullable().optional(),
  labName: z.string().trim().max(160).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  exams: z
    .array(
      z.object({
        examName: z.string().trim().min(2, "Escribe el nombre del examen.").max(160),
        instructions: z.string().trim().max(400).nullable().optional(),
      }),
    )
    .min(1, "Agrega al menos un examen.")
    .max(30, "Un pedido no puede tener más de 30 exámenes."),
});

export async function GET(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/lab-orders">,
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
  const petId = url.searchParams.get("petId") ?? undefined;
  const rawStatus = url.searchParams.get("status");
  const status =
    rawStatus && (LAB_STATUS_VALUES as readonly string[]).includes(rawStatus) ? rawStatus : undefined;

  const orders = await listLabOrders(clinicId, { petId, status });

  return NextResponse.json({ orders, commonExams: COMMON_LAB_EXAMS });
}

/** Registra un pedido de laboratorio con sus exámenes. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/lab-orders">,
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
    return NextResponse.json(
      { error: "Tu rol no permite pedir exámenes." },
      { status: 403 },
    );
  }

  const input = createSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa el pedido." },
      { status: 400 },
    );
  }

  // Solo se puede pedir para un paciente de esta clínica: sin esta
  // comprobación, un id de mascota ajeno serviría para escribir en otro
  // historial.
  const pet = await getClinicPatientPet(clinicId, input.data.petId);
  if (!pet) {
    return NextResponse.json(
      { error: "Esa mascota no es paciente de la clínica." },
      { status: 404 },
    );
  }

  const result = await createLabOrder({
    clinicId,
    petId: input.data.petId,
    clinicalEntryId: input.data.clinicalEntryId ?? null,
    memberId: access.memberId,
    labName: input.data.labName || null,
    notes: input.data.notes || null,
    exams: input.data.exams.map((exam) => ({
      examName: exam.examName,
      instructions: exam.instructions ?? null,
    })),
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  // El teléfono se devuelve junto al id para que la pantalla pueda ofrecer el
  // aviso por WhatsApp sin una segunda llamada.
  const [ownerName, ownerPhone] = await Promise.all([
    getPetOwnerName(clinicId, input.data.petId),
    getPetOwnerPhone(clinicId, input.data.petId),
  ]);

  return NextResponse.json({ id: result.id, ownerName, ownerPhone }, { status: 201 });
}
