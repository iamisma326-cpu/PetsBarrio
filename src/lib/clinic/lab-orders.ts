import "server-only";

import { and, desc, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/db/client";
import {
  clinicMembers,
  clinicOwners,
  clinicPatients,
  labOrderLines,
  labOrders,
  people,
  pets,
} from "@/db/schema";
import { todayInLima } from "@/lib/clinic/batch-format";

import { deriveLabStatus, pendingExamCount, type LabStatus } from "./lab-status";

export type LabOrderSummary = {
  id: string;
  petId: string;
  petName: string;
  ownerName: string | null;
  /** Teléfono del tutor listo para `wa.me`, o null si no tiene. */
  ownerPhone: string | null;
  labName: string | null;
  status: LabStatus;
  requestedOn: string;
  requestedBy: string | null;
  notes: string | null;
  exams: {
    id: string;
    examName: string;
    instructions: string | null;
    resultText: string | null;
    attachmentId: string | null;
    resultedOn: string | null;
  }[];
  pendingCount: number;
};

/**
 * Pedidos de laboratorio de una clínica.
 *
 * Se listan con todas sus líneas en una sola consulta y luego se agrupan en
 * memoria. Pedir las líneas por pedido convertiría una lista de 50 pedidos en
 * 50 viajes a la base, que es lo que hace que una pantalla "tarde".
 */
export async function listLabOrders(
  clinicId: string,
  options: { petId?: string; status?: string; limit?: number } = {},
): Promise<LabOrderSummary[]> {
  const filters = [eq(labOrders.clinicId, clinicId)];
  if (options.petId) filters.push(eq(labOrders.petId, options.petId));

  const author = sql<string | null>`coalesce(
    nullif(concat_ws(' ', ${people.givenNames}, ${people.paternalSurname}), ''),
    ${clinicMembers.displayName}
  )`;

  const orders = await db
    .select({
      id: labOrders.id,
      petId: labOrders.petId,
      petName: pets.name,
      labName: labOrders.labName,
      status: labOrders.status,
      requestedOn: labOrders.requestedOn,
      notes: labOrders.notes,
      requestedBy: author,
      // El teléfono se trae en la misma consulta, por el camino del tutor de la
      // clínica (`clinic_patients.clinic_owner_id`). Pedirlo por pedido sería
      // un viaje a la base por cada fila de la lista.
      ownerPhoneCountry: clinicOwners.phoneCountryCode,
      ownerPhoneNational: clinicOwners.phoneNational,
    })
    .from(labOrders)
    .innerJoin(pets, eq(pets.id, labOrders.petId))
    .leftJoin(clinicMembers, eq(clinicMembers.id, labOrders.requestedByMemberId))
    .leftJoin(people, eq(people.id, clinicMembers.personId))
    .leftJoin(
      clinicPatients,
      and(
        eq(clinicPatients.petId, labOrders.petId),
        eq(clinicPatients.clinicId, labOrders.clinicId),
      ),
    )
    .leftJoin(
      clinicOwners,
      and(
        eq(clinicOwners.id, clinicPatients.clinicOwnerId),
        eq(clinicOwners.clinicId, labOrders.clinicId),
      ),
    )
    .where(and(...filters))
    .orderBy(desc(labOrders.requestedOn), desc(labOrders.createdAt))
    .limit(options.limit ?? 100);

  if (orders.length === 0) return [];

  const lines = await db
    .select({
      id: labOrderLines.id,
      orderId: labOrderLines.orderId,
      examName: labOrderLines.examName,
      instructions: labOrderLines.instructions,
      resultText: labOrderLines.resultText,
      attachmentId: labOrderLines.attachmentId,
      resultedOn: labOrderLines.resultedOn,
    })
    .from(labOrderLines)
    .where(
      inArray(
        labOrderLines.orderId,
        orders.map((order) => order.id),
      ),
    )
    .orderBy(labOrderLines.position);

  const byOrder = new Map<string, typeof lines>();
  for (const line of lines) {
    const list = byOrder.get(line.orderId) ?? [];
    list.push(line);
    byOrder.set(line.orderId, list);
  }

  const result: LabOrderSummary[] = orders.map((order) => {
    const exams = (byOrder.get(order.id) ?? []).map((line) => ({
      id: line.id,
      examName: line.examName,
      instructions: line.instructions,
      resultText: line.resultText,
      attachmentId: line.attachmentId,
      resultedOn: line.resultedOn,
    }));
    const national = order.ownerPhoneNational?.replace(/\D/g, "");
    return {
      ...order,
      status: deriveLabStatus(order, exams),
      exams,
      pendingCount: pendingExamCount(exams),
      ownerName: null,
      ownerPhone: national ? `${order.ownerPhoneCountry ?? "51"}${national}` : null,
    };
  });

  // El filtro por estado se aplica después de derivarlo, porque el estado
  // guardado no siempre coincide con el real.
  return options.status ? result.filter((order) => order.status === options.status) : result;
}

/** Crea un pedido con sus exámenes. */
export async function createLabOrder(input: {
  clinicId: string;
  petId: string;
  clinicalEntryId: string | null;
  memberId: string | null;
  labName: string | null;
  notes: string | null;
  exams: { examName: string; instructions?: string | null }[];
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (input.exams.length === 0) {
    return { ok: false, error: "Agrega al menos un examen." };
  }

  // El pedido se marca como creado hoy en hora de Lima: si se usara UTC, un
  // pedido de las 20:00 apareceria con fecha del día siguiente.
  const requestedOn = todayInLima();

  return db.transaction(async (tx) => {
    const [order] = await tx
      .insert(labOrders)
      .values({
        clinicId: input.clinicId,
        petId: input.petId,
        clinicalEntryId: input.clinicalEntryId,
        requestedByMemberId: input.memberId,
        labName: input.labName,
        notes: input.notes,
        requestedOn,
        status: "pendiente",
      })
      .returning({ id: labOrders.id });

    await tx.insert(labOrderLines).values(
      input.exams.map((exam, index) => ({
        orderId: order.id,
        position: index,
        examName: exam.examName,
        instructions: exam.instructions ?? null,
      })),
    );

    return { ok: true as const, id: order.id };
  });
}

/**
 * Guarda el resultado de un examen.
 *
 * Un pedido puede recibir resultados de a uno: llega el hemograma el lunes y
 * la bioquímica el miércoles. Por eso se actualiza por línea y no por pedido.
 */
export async function saveLabResult(input: {
  clinicId: string;
  lineId: string;
  resultText: string | null;
  attachmentId: string | null;
  resultedOn: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  // La línea se busca a través del pedido para comprobar que es de esta
  // clínica; sin ese filtro, un id ajeno permitiría escribir en otra clínica.
  const [line] = await db
    .select({ id: labOrderLines.id })
    .from(labOrderLines)
    .innerJoin(labOrders, eq(labOrders.id, labOrderLines.orderId))
    .where(and(eq(labOrderLines.id, input.lineId), eq(labOrders.clinicId, input.clinicId)))
    .limit(1);

  if (!line) return { ok: false, error: "Ese examen no pertenece a esta clínica." };

  await db
    .update(labOrderLines)
    .set({
      resultText: input.resultText,
      attachmentId: input.attachmentId,
      resultedOn: input.resultedOn,
    })
    .where(eq(labOrderLines.id, input.lineId));

  return { ok: true };
}

/** Cambia el estado de un pedido (cancelar, marcar entregado). */
export async function setLabOrderStatus(
  clinicId: string,
  orderId: string,
  status: LabStatus,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const [updated] = await db
    .update(labOrders)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(labOrders.id, orderId), eq(labOrders.clinicId, clinicId)))
    .returning({ id: labOrders.id });

  if (!updated) return { ok: false, error: "Ese pedido no pertenece a esta clínica." };
  return { ok: true };
}
