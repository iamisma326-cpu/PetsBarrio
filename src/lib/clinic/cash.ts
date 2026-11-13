import "server-only";

import { and, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";

import { db } from "@/db/client";
import {
  cashSessions,
  clinicMembers,
  clinicOwners,
  invoiceLines,
  invoices,
  people,
  pets,
} from "@/db/schema";
import { composeDisplayName } from "@/lib/identity/names";

import { countsForCashDrawer } from "./cash-format";

export { countsForCashDrawer, formatSoles, PAYMENT_LABELS, PAYMENT_METHODS } from "./cash-format";
export type { PaymentMethod } from "./cash-format";

export type OpenSessionResult =
  | { ok: true; sessionId: string }
  | { ok: false; error: string };

/**
 * Abre un turno de caja.
 *
 * El índice único parcial `cash_sessions_one_open_per_clinic` es quien
 * garantiza que no haya dos cajas abiertas; aquí se comprueba antes para
 * devolver un mensaje entendible en vez de un error de base.
 */
export async function openCashSession(input: {
  clinicId: string;
  memberId: string;
  openingCents: number;
  notes: string | null;
}): Promise<OpenSessionResult> {
  const [open] = await db
    .select({ id: cashSessions.id, openedAt: cashSessions.openedAt })
    .from(cashSessions)
    .where(and(eq(cashSessions.clinicId, input.clinicId), isNull(cashSessions.closedAt)))
    .limit(1);

  if (open) {
    return {
      ok: false,
      error: `Ya hay una caja abierta desde ${open.openedAt.toLocaleString("es-PE")}. Ciérrala antes de abrir otra.`,
    };
  }

  const [session] = await db
    .insert(cashSessions)
    .values({
      clinicId: input.clinicId,
      openedByMemberId: input.memberId,
      openingCents: input.openingCents,
      notes: input.notes,
    })
    .returning({ id: cashSessions.id });

  return { ok: true, sessionId: session.id };
}

/** Turno abierto de la clínica, si hay uno. */
export async function getOpenSession(clinicId: string) {
  const [session] = await db
    .select({
      id: cashSessions.id,
      openingCents: cashSessions.openingCents,
      openedAt: cashSessions.openedAt,
      notes: cashSessions.notes,
      openedByName: people.givenNames,
      openedByPaternal: people.paternalSurname,
    })
    .from(cashSessions)
    .leftJoin(clinicMembers, eq(clinicMembers.id, cashSessions.openedByMemberId))
    .leftJoin(people, eq(people.id, clinicMembers.personId))
    .where(and(eq(cashSessions.clinicId, clinicId), isNull(cashSessions.closedAt)))
    .limit(1);

  if (!session) return null;

  const cash = await sumSessionCash(clinicId, session.id);

  return {
    ...session,
    cashCents: cash,
    expectedCents: session.openingCents + cash,
  };
}

/** Suma de cobros en efectivo de un turno. */
async function sumSessionCash(clinicId: string, sessionId: string): Promise<number> {
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum(${invoices.totalCents}), 0)::int`,
    })
    .from(invoices)
    .where(
      and(
        eq(invoices.clinicId, clinicId),
        eq(invoices.cashSessionId, sessionId),
        eq(invoices.status, "paid"),
        eq(invoices.paymentMethod, "efectivo"),
      ),
    );

  return row?.total ?? 0;
}

export type CloseSessionResult =
  | { ok: true; differenceCents: number; expectedCents: number; countedCents: number }
  | { ok: false; error: string };

/**
 * Cierra el turno con arqueo.
 *
 * `expected` lo calcula el servidor (fondo + cobros en efectivo), nunca el
 * cliente: si el cajero pudiera mandar el esperado, el descuadre no
 * significaría nada.
 */
export async function closeCashSession(input: {
  clinicId: string;
  memberId: string;
  sessionId: string;
  countedCents: number;
  notes: string | null;
}): Promise<CloseSessionResult> {
  const [session] = await db
    .select({
      id: cashSessions.id,
      openingCents: cashSessions.openingCents,
      closedAt: cashSessions.closedAt,
    })
    .from(cashSessions)
    .where(and(eq(cashSessions.id, input.sessionId), eq(cashSessions.clinicId, input.clinicId)))
    .limit(1);

  if (!session) return { ok: false, error: "No encontramos ese turno de caja." };
  if (session.closedAt) return { ok: false, error: "Ese turno ya está cerrado." };

  const cash = await sumSessionCash(input.clinicId, session.id);
  const expectedCents = session.openingCents + cash;
  const differenceCents = input.countedCents - expectedCents;

  await db
    .update(cashSessions)
    .set({
      closedAt: new Date(),
      closedByMemberId: input.memberId,
      countedCents: input.countedCents,
      expectedCents,
      differenceCents,
      notes: input.notes ?? undefined,
    })
    .where(eq(cashSessions.id, session.id));

  return { ok: true, differenceCents, expectedCents, countedCents: input.countedCents };
}

/**
 * Siguiente correlativo de una clínica.
 *
 * Se ejecuta dentro de la transacción de cobro y bloquea la fila de la
 * clínica, de modo que dos cajas cobrando a la vez no obtengan el mismo
 * número. El índice único es la red de seguridad final.
 */
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Siguiente correlativo, protegido con un advisory lock de Postgres.
 *
 * `MAX(number) + 1` por sí solo no basta: dos cajas que cobran a la vez leen
 * el mismo máximo y chocan contra el índice único, y el segundo cobro se
 * pierde. El lock se toma por clínica, de modo que los cobros de una misma
 * clínica se serializan solo en este punto (no bloquea otras clínicas).
 *
 * `pg_advisory_xact_lock` se libera automáticamente al terminar la
 * transacción, incluso si hay error.
 */
export async function nextInvoiceNumber(tx: Tx | typeof db, clinicId: string): Promise<number> {
  // Clave del lock derivada del uuid de la clínica: estable y sin colisiones
  // prácticas entre clínicas distintas.
  const lockKey = sql`hashtext(${clinicId})`;
  await tx.execute(sql`select pg_advisory_xact_lock(${lockKey})`);

  const [row] = await tx
    .select({ max: sql<number>`coalesce(max(${invoices.number}), 0)::int` })
    .from(invoices)
    .where(eq(invoices.clinicId, clinicId));

  return (row?.max ?? 0) + 1;
}

export type CashReport = {
  range: { from: string; to: string };
  totals: {
    invoiceCount: number;
    paidCents: number;
    pendingCents: number;
    voidedCents: number;
    byMethod: Record<string, number>;
    cashCents: number;
  };
  sessions: {
    id: string;
    openedAt: Date;
    closedAt: Date | null;
    openingCents: number;
    expectedCents: number | null;
    countedCents: number | null;
    differenceCents: number | null;
  }[];
};

/** Reporte de caja: cobros por método y turnos del rango. */
export async function getCashReport(
  clinicId: string,
  from: string,
  to: string,
): Promise<CashReport> {
  const dateFilters = [
    eq(invoices.clinicId, clinicId),
    gte(invoices.issuedAt, new Date(`${from}T00:00:00-05:00`)),
    lte(invoices.issuedAt, new Date(`${to}T23:59:59-05:00`)),
  ];

  const rows = await db
    .select({
      status: invoices.status,
      paymentMethod: invoices.paymentMethod,
      totalCents: invoices.totalCents,
    })
    .from(invoices)
    .where(and(...dateFilters));

  const byMethod: Record<string, number> = {};
  let paidCents = 0;
  let pendingCents = 0;
  let voidedCents = 0;
  let cashCents = 0;

  for (const row of rows) {
    if (row.status === "paid") {
      paidCents += row.totalCents;
      const method = row.paymentMethod ?? "sin_metodo";
      byMethod[method] = (byMethod[method] ?? 0) + row.totalCents;
      if (countsForCashDrawer(row.paymentMethod)) cashCents += row.totalCents;
    } else if (row.status === "draft") {
      pendingCents += row.totalCents;
    } else if (row.status === "void") {
      voidedCents += row.totalCents;
    }
  }

  const sessions = await db
    .select({
      id: cashSessions.id,
      openedAt: cashSessions.openedAt,
      closedAt: cashSessions.closedAt,
      openingCents: cashSessions.openingCents,
      expectedCents: cashSessions.expectedCents,
      countedCents: cashSessions.countedCents,
      differenceCents: cashSessions.differenceCents,
    })
    .from(cashSessions)
    .where(
      and(
        eq(cashSessions.clinicId, clinicId),
        gte(cashSessions.openedAt, new Date(`${from}T00:00:00-05:00`)),
        lte(cashSessions.openedAt, new Date(`${to}T23:59:59-05:00`)),
      ),
    )
    .orderBy(desc(cashSessions.openedAt));

  return {
    range: { from, to },
    totals: {
      invoiceCount: rows.length,
      paidCents,
      pendingCents,
      voidedCents,
      byMethod,
      cashCents,
    },
    sessions,
  };
}

/** Comprobantes de un rango, con paciente y tutor para poder listarlos. */
export async function listInvoices(clinicId: string, from: string, to: string) {
  const ownerPerson = people;

  const rows = await db
    .select({
      id: invoices.id,
      series: invoices.series,
      number: invoices.number,
      status: invoices.status,
      paymentMethod: invoices.paymentMethod,
      subtotalCents: invoices.subtotalCents,
      discountCents: invoices.discountCents,
      taxCents: invoices.taxCents,
      totalCents: invoices.totalCents,
      issuedAt: invoices.issuedAt,
      paidAt: invoices.paidAt,
      voidReason: invoices.voidReason,
      petName: pets.name,
      ownerGivenNames: ownerPerson.givenNames,
      ownerPaternalSurname: ownerPerson.paternalSurname,
      ownerMaternalSurname: ownerPerson.maternalSurname,
    })
    .from(invoices)
    .leftJoin(pets, eq(pets.id, invoices.petId))
    .leftJoin(clinicOwners, eq(clinicOwners.id, invoices.clinicOwnerId))
    .leftJoin(ownerPerson, eq(ownerPerson.id, clinicOwners.personId))
    .where(
      and(
        eq(invoices.clinicId, clinicId),
        gte(invoices.issuedAt, new Date(`${from}T00:00:00-05:00`)),
        lte(invoices.issuedAt, new Date(`${to}T23:59:59-05:00`)),
      ),
    )
    .orderBy(desc(invoices.issuedAt))
    .limit(200);

  return rows.map((row) => ({
    ...row,
    ownerName:
      composeDisplayName({
        givenNames: row.ownerGivenNames ?? "",
        paternalSurname: row.ownerPaternalSurname ?? "",
        maternalSurname: row.ownerMaternalSurname ?? "",
      }) || null,
  }));
}

/** Líneas de un comprobante. */
export async function listInvoiceLines(clinicId: string, invoiceId: string) {
  return db
    .select({
      id: invoiceLines.id,
      description: invoiceLines.description,
      quantity: invoiceLines.quantity,
      unitPriceCents: invoiceLines.unitPriceCents,
    })
    .from(invoiceLines)
    .where(and(eq(invoiceLines.clinicId, clinicId), eq(invoiceLines.invoiceId, invoiceId)));
}
