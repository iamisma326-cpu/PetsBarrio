import "server-only";

import { and, desc, eq, gte, inArray, isNull, lte, ne, sql } from "drizzle-orm";

import { db } from "@/db/client";
import {
  cashExpenses,
  cashSessions,
  clinicMembers,
  clinicOwners,
  clinics as clinicsTable,
  invoiceLines,
  invoiceShareLinks,
  invoices,
  people,
  pets,
  userProfiles,
} from "@/db/schema";
import { authUser } from "@/db/schema/auth";
import { composeDisplayName } from "@/lib/identity/names";

import {
  arqueoExpectedCents,
  groupExpenses,
  limaTime,
  summarizeMovements,
  type ArqueoMovement,
  type ArqueoSummary,
} from "./arqueo-format";
import {
  generateShareToken,
  hashShareToken,
  isValidShareTokenShape,
  shareExpiryFrom,
  shareLinkState,
} from "./share-link";
import {
  EXPENSE_REASON_LABELS,
  countsForCashDrawer,
  expenseAffectsDrawer,
  expectedDrawerCents,
  type ExpenseReason,
} from "./cash-format";
import { matchesShareFilter, type ShareFilter } from "./share-read";

export {
  countsForCashDrawer,
  describeDifference,
  EXPENSE_REASON_LABELS,
  EXPENSE_REASONS,
  expenseAffectsDrawer,
  expectedDrawerCents,
  formatSoles,
  groupExpensesByReason,
  PAYMENT_LABELS,
  PAYMENT_METHODS,
} from "./cash-format";
export type { CashBreakdown, ExpenseReason, PaymentMethod } from "./cash-format";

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
  const spent = await sumSessionExpenses(clinicId, session.id);

  return {
    ...session,
    cashCents: cash,
    expenseCents: spent,
    // El cajón espera el fondo más los cobros, menos lo que se pagó.
    expectedCents: expectedDrawerCents({
      openingCents: session.openingCents,
      incomeCents: cash,
      expenseCents: spent,
    }),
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
  | {
      ok: true;
      differenceCents: number;
      expectedCents: number;
      countedCents: number;
      expenseCents: number;
    }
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
  const spent = await sumSessionExpenses(input.clinicId, session.id);

  // Los egresos en efectivo salen del cajón: sin restarlos, pagar al
  // proveedor con el dinero de la caja aparecería como faltante.
  const expectedCents = expectedDrawerCents({
    openingCents: session.openingCents,
    incomeCents: cash,
    expenseCents: spent,
  });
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

  return {
    ok: true,
    differenceCents,
    expectedCents,
    countedCents: input.countedCents,
    expenseCents: spent,
  };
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
export async function listInvoices(
  clinicId: string,
  from: string,
  to: string,
  shareFilter: ShareFilter = "all",
) {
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
      // El teléfono se usa para abrir WhatsApp con el enlace ya escrito.
      ownerPhoneCountry: clinicOwners.phoneCountryCode,
      ownerPhoneNational: clinicOwners.phoneNational,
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

  // Estado de lectura de cada enlace compartido. Se agrega aparte y no con un
  // join en la consulta de arriba: una boleta puede tener varios enlaces
  // (se reenvía, uno caduca, se genera otro) y un join multiplicaría las
  // filas de facturas.
  const invoiceIds = rows.map((row) => row.id);
  const readByInvoice = new Map<string, { lastAccessAt: Date | null; accessCount: number }>();

  if (invoiceIds.length > 0) {
    const links = await db
      .select({
        invoiceId: invoiceShareLinks.invoiceId,
        lastAccessAt: invoiceShareLinks.lastAccessAt,
        accessCount: invoiceShareLinks.accessCount,
      })
      .from(invoiceShareLinks)
      .where(inArray(invoiceShareLinks.invoiceId, invoiceIds));

    for (const link of links) {
      const current = readByInvoice.get(link.invoiceId);
      // Interesa el enlace que el tutor sí abrió, no el último generado.
      const isNewer =
        !current ||
        (link.lastAccessAt !== null &&
          (!current.lastAccessAt || link.lastAccessAt > current.lastAccessAt));

      if (isNewer) {
        readByInvoice.set(link.invoiceId, {
          lastAccessAt: link.lastAccessAt,
          accessCount: Math.max(link.accessCount, current?.accessCount ?? 0),
        });
      }
    }
  }

  const list = rows.map((row) => ({
    ...row,
    shareRead: readByInvoice.get(row.id) ?? null,
    ownerPhone: row.ownerPhoneNational
      ? `${row.ownerPhoneCountry ?? "+51"}${row.ownerPhoneNational.replace(/\D/g, "")}`
      : null,
    ownerName:
      composeDisplayName({
        givenNames: row.ownerGivenNames ?? "",
        paternalSurname: row.ownerPaternalSurname ?? "",
        maternalSurname: row.ownerMaternalSurname ?? "",
      }) || null,
  }));

  // El filtro se aplica sobre las filas ya traídas y con su estado de lectura
  // resuelto: filtrar en SQL obligaría a repetir aquí la regla de "algún
  // enlace abierto" y las dos copias se separarían con el tiempo.
  if (shareFilter === "all") return list;
  return list.filter((invoice) =>
    matchesShareFilter({ status: invoice.status, share: invoice.shareRead }, shareFilter),
  );
}

/**
 * Cuántas boletas del día se compartieron y siguen sin abrirse.
 *
 * No se deriva de `listInvoices`: esa consulta trae como máximo 200 filas y un
 * contador que ignora lo que quedó fuera del límite mentiría en silencio. Se
 * cuenta en la base, con la misma regla que el filtro: la boleta tiene al
 * menos un enlace, ninguno se abrió y no está anulada.
 */
export async function countUnreadShared(clinicId: string, from: string, to: string) {
  const [row] = await db
    .select({ total: sql<number>`count(distinct ${invoices.id})` })
    .from(invoices)
    .innerJoin(invoiceShareLinks, eq(invoiceShareLinks.invoiceId, invoices.id))
    .where(
      and(
        eq(invoices.clinicId, clinicId),
        eq(invoiceShareLinks.clinicId, clinicId),
        ne(invoices.status, "void"),
        gte(invoices.issuedAt, new Date(`${from}T00:00:00-05:00`)),
        lte(invoices.issuedAt, new Date(`${to}T23:59:59-05:00`)),
        sql`not exists (
          select 1 from invoice_share_links l
          where l.invoice_id = ${invoices.id} and l.last_access_at is not null
        )`,
      ),
    );

  return Number(row?.total ?? 0);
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

// ---------------------------------------------------------------------------
// Egresos de caja
// ---------------------------------------------------------------------------

/**
 * Suma de egresos que salieron del cajón en un turno.
 *
 * Solo efectivo: lo pagado con tarjeta nunca estuvo físicamente en la caja,
 * así que restarlo del esperado inventaría un faltante inexistente.
 */
async function sumSessionExpenses(clinicId: string, sessionId: string): Promise<number> {
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum(${cashExpenses.amountCents}), 0)::int`,
    })
    .from(cashExpenses)
    .where(
      and(
        eq(cashExpenses.clinicId, clinicId),
        eq(cashExpenses.cashSessionId, sessionId),
        eq(cashExpenses.paymentMethod, "efectivo"),
        isNull(cashExpenses.voidedAt),
      ),
    );

  return row?.total ?? 0;
}

export type ExpenseRow = {
  id: string;
  amountCents: number;
  paymentMethod: string;
  reason: string;
  description: string;
  notes: string | null;
  createdAt: Date;
  voidedAt: Date | null;
  createdByName: string | null;
};

/** Egresos de un turno, incluidos los anulados (para que quede la huella). */
export async function listSessionExpenses(
  clinicId: string,
  sessionId: string,
): Promise<ExpenseRow[]> {
  const rows = await db
    .select({
      id: cashExpenses.id,
      amountCents: cashExpenses.amountCents,
      paymentMethod: cashExpenses.paymentMethod,
      reason: cashExpenses.reason,
      description: cashExpenses.description,
      notes: cashExpenses.notes,
      createdAt: cashExpenses.createdAt,
      voidedAt: cashExpenses.voidedAt,
      givenNames: people.givenNames,
      paternalSurname: people.paternalSurname,
    })
    .from(cashExpenses)
    .leftJoin(clinicMembers, eq(clinicMembers.id, cashExpenses.createdByMemberId))
    .leftJoin(people, eq(people.id, clinicMembers.personId))
    .where(and(eq(cashExpenses.clinicId, clinicId), eq(cashExpenses.cashSessionId, sessionId)))
    .orderBy(desc(cashExpenses.createdAt));

  return rows.map((row) => ({
    id: row.id,
    amountCents: row.amountCents,
    paymentMethod: row.paymentMethod,
    reason: row.reason,
    description: row.description,
    notes: row.notes,
    createdAt: row.createdAt,
    voidedAt: row.voidedAt,
    createdByName: row.givenNames
      ? composeDisplayName({
          givenNames: row.givenNames,
          paternalSurname: row.paternalSurname ?? undefined,
        })
      : null,
  }));
}

export type RecordExpenseResult =
  | { ok: true; expenseId: string }
  | { ok: false; error: string };

/**
 * Registra un egreso dentro de un turno abierto.
 *
 * No se permite egresar de un turno cerrado: ese arqueo ya se firmó y
 * cambiarlo después dejaría un cierre imposible de auditar.
 */
export async function recordExpense(input: {
  clinicId: string;
  memberId: string;
  sessionId: string;
  amountCents: number;
  paymentMethod: string;
  reason: string;
  description: string;
  notes: string | null;
}): Promise<RecordExpenseResult> {
  const [session] = await db
    .select({ id: cashSessions.id, closedAt: cashSessions.closedAt })
    .from(cashSessions)
    .where(and(eq(cashSessions.id, input.sessionId), eq(cashSessions.clinicId, input.clinicId)))
    .limit(1);

  if (!session) return { ok: false, error: "No encontramos ese turno de caja." };
  if (session.closedAt) {
    return { ok: false, error: "El turno ya está cerrado. Reábrelo para registrar egresos." };
  }

  const [created] = await db
    .insert(cashExpenses)
    .values({
      clinicId: input.clinicId,
      cashSessionId: input.sessionId,
      amountCents: input.amountCents,
      paymentMethod: input.paymentMethod,
      reason: input.reason,
      description: input.description,
      notes: input.notes,
      createdByMemberId: input.memberId,
    })
    .returning({ id: cashExpenses.id });

  if (!created) return { ok: false, error: "No se pudo registrar el egreso." };
  return { ok: true, expenseId: created.id };
}

/**
 * Anula un egreso.
 *
 * Borrado lógico: la fila se queda con su marca. Si se borrara de verdad, un
 * arqueo ya cerrado no podría explicarse y el dinero desaparecería sin
 * rastro.
 */
export async function voidExpense(input: {
  clinicId: string;
  memberId: string;
  expenseId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const [expense] = await db
    .select({
      id: cashExpenses.id,
      voidedAt: cashExpenses.voidedAt,
      closedAt: cashSessions.closedAt,
    })
    .from(cashExpenses)
    .leftJoin(cashSessions, eq(cashSessions.id, cashExpenses.cashSessionId))
    .where(and(eq(cashExpenses.id, input.expenseId), eq(cashExpenses.clinicId, input.clinicId)))
    .limit(1);

  if (!expense) return { ok: false, error: "No encontramos ese egreso." };
  if (expense.voidedAt) return { ok: false, error: "Ese egreso ya está anulado." };
  if (expense.closedAt) {
    return { ok: false, error: "El turno está cerrado. Reábrelo para anular egresos." };
  }

  await db
    .update(cashExpenses)
    .set({ voidedAt: new Date(), voidedByMemberId: input.memberId })
    .where(eq(cashExpenses.id, expense.id));

  return { ok: true };
}

/** Total de egresos vigentes de un turno, agrupado por motivo. */
export async function getSessionExpenseSummary(clinicId: string, sessionId: string) {
  const expenses = await listSessionExpenses(clinicId, sessionId);
  const active = expenses.filter((expense) => !expense.voidedAt);

  return {
    totalCents: active.reduce((sum, expense) => sum + expense.amountCents, 0),
    drawerCents: active
      .filter((expense) => expenseAffectsDrawer(expense.paymentMethod))
      .reduce((sum, expense) => sum + expense.amountCents, 0),
    count: active.length,
    expenses,
  };
}

// ---------------------------------------------------------------------------
// Arqueo imprimible
// ---------------------------------------------------------------------------

export type ArqueoData = {
  session: {
    id: string;
    openedAt: Date;
    closedAt: Date | null;
    openingCents: number;
    countedCents: number | null;
    expectedCents: number | null;
    differenceCents: number | null;
    notes: string | null;
    openedByName: string | null;
    closedByName: string | null;
  };
  movements: ArqueoMovement[];
  summary: ArqueoSummary;
  expenseGroups: { reason: string; label: string; totalCents: number; count: number }[];
};

/**
 * Arma todo lo que va impreso en el arqueo de un turno.
 *
 * Se traen cobros y egresos por separado y se ordenan por hora para que el
 * papel siga el mismo orden en que pasaron las cosas: es así como el cajero
 * revisa contra su memoria.
 */
export async function getArqueoData(
  clinicId: string,
  sessionId: string,
): Promise<ArqueoData | null> {
  const [session] = await db
    .select({
      id: cashSessions.id,
      openedAt: cashSessions.openedAt,
      closedAt: cashSessions.closedAt,
      openingCents: cashSessions.openingCents,
      countedCents: cashSessions.countedCents,
      expectedCents: cashSessions.expectedCents,
      differenceCents: cashSessions.differenceCents,
      notes: cashSessions.notes,
      openedByMemberId: cashSessions.openedByMemberId,
      closedByMemberId: cashSessions.closedByMemberId,
    })
    .from(cashSessions)
    .where(and(eq(cashSessions.id, sessionId), eq(cashSessions.clinicId, clinicId)))
    .limit(1);

  if (!session) return null;

  // Nombres de quién abrió y cerró: el papel lo firma una persona.
  const memberIds = [session.openedByMemberId, session.closedByMemberId].filter(
    (id): id is string => Boolean(id),
  );

  const members =
    memberIds.length > 0
      ? await db
          .select({
            id: clinicMembers.id,
            displayName: clinicMembers.displayName,
            title: people.title,
            givenNames: people.givenNames,
            paternalSurname: people.paternalSurname,
            maternalSurname: people.maternalSurname,
          })
          .from(clinicMembers)
          .leftJoin(people, eq(people.id, clinicMembers.personId))
          .where(eq(clinicMembers.clinicId, clinicId))
      : [];

  // El nombre compuesto manda; si el miembro aún no tiene persona vinculada
  // (caso de los miembros de demo), se usa el nombre de la ficha del miembro.
  const nameById = new Map(
    members.map((member) => [
      member.id,
      member.givenNames
        ? composeDisplayName({
            title: member.title,
            givenNames: member.givenNames,
            paternalSurname: member.paternalSurname ?? "",
            maternalSurname: member.maternalSurname ?? "",
          })
        : member.displayName,
    ]),
  );

  // Cobros del turno.
  const invoiceRows = await db
    .select({
      number: invoices.number,
      series: invoices.series,
      totalCents: invoices.totalCents,
      paymentMethod: invoices.paymentMethod,
      paidAt: invoices.paidAt,
      issuedAt: invoices.issuedAt,
      status: invoices.status,
      petName: pets.name,
    })
    .from(invoices)
    .leftJoin(pets, eq(pets.id, invoices.petId))
    .where(and(eq(invoices.clinicId, clinicId), eq(invoices.cashSessionId, sessionId)))
    .orderBy(invoices.paidAt, invoices.number);

  const expenseRows = await listSessionExpenses(clinicId, sessionId);

  const movements: ArqueoMovement[] = [];

  for (const invoice of invoiceRows) {
    // Solo los pagados son plata; los pendientes y anulados quedan fuera del
    // arqueo para que el cajón cuadre con la realidad.
    if (invoice.status !== "paid") continue;

    const when = invoice.paidAt ?? invoice.issuedAt;
    const description = invoice.petName
      ? `Atención a ${invoice.petName}`
      : "Servicios de la clínica";

    movements.push({
      kind: "cobro",
      time: limaTime(when),
      reference: `${invoice.series}-${invoice.number}`,
      description,
      amountCents: invoice.totalCents,
      paymentMethod: invoice.paymentMethod ?? "efectivo",
    });
  }

  for (const expense of expenseRows) {
    if (expense.voidedAt) continue;

    movements.push({
      kind: "egreso",
      time: limaTime(expense.createdAt),
      reference: EXPENSE_REASON_LABELS[expense.reason as ExpenseReason] ?? expense.reason,
      description: expense.description,
      amountCents: expense.amountCents,
      paymentMethod: expense.paymentMethod,
      fromDrawer: expenseAffectsDrawer(expense.paymentMethod),
    });
  }

  movements.sort((a, b) => a.time.localeCompare(b.time));

  const totals = summarizeMovements(movements);
  const expectedCents = arqueoExpectedCents({
    openingCents: session.openingCents,
    cashIncomeCents: totals.cashIncomeCents,
    cashExpenseCents: totals.cashExpenseCents,
  });

  return {
    session: {
      id: session.id,
      openedAt: session.openedAt,
      closedAt: session.closedAt,
      openingCents: session.openingCents,
      countedCents: session.countedCents,
      // El esperado impreso se recalcula, no se confía en el guardado: si un
      // egreso se anuló después del cierre, el papel debe reflejarlo.
      expectedCents,
      differenceCents:
        session.countedCents === null ? null : session.countedCents - expectedCents,
      notes: session.notes,
      openedByName: session.openedByMemberId
        ? (nameById.get(session.openedByMemberId) ?? null)
        : null,
      closedByName: session.closedByMemberId
        ? (nameById.get(session.closedByMemberId) ?? null)
        : null,
    },
    movements,
    summary: {
      openingCents: session.openingCents,
      ...totals,
      expectedCents,
      countedCents: session.countedCents,
      differenceCents:
        session.countedCents === null ? null : session.countedCents - expectedCents,
      cobroCount: movements.filter((m) => m.kind === "cobro").length,
      egresoCount: movements.filter((m) => m.kind === "egreso").length,
    },
    expenseGroups: groupExpenses(expenseRows),
  };
}

export type ReceiptDocument = {
  id: string;
  series: string;
  number: number;
  status: string;
  paymentMethod: string | null;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  issuedAt: Date;
  paidAt: Date | null;
  voidReason: string | null;
  lines: { id: string; description: string; quantity: number; unitPriceCents: number }[];
  petName: string | null;
  petSpeciesCode: string | null;
  ownerName: string | null;
  ownerPhone: string | null;
  clinic: {
    name: string;
    legalName: string | null;
    ruc: string | null;
    address: string | null;
    district: string | null;
    city: string | null;
    phone: string | null;
    email: string | null;
  };
  issuedByName: string | null;
};

/**
 * Datos completos de una boleta para imprimir.
 *
 * Se resuelve el tutor con la misma cadena de respaldo que la receta
 * (cuenta de VetBarrio → tutor de clínica → nombre heredado de `user_profiles`)
 * para que la boleta y la receta del mismo paciente no se contradigan.
 */
export async function getReceiptDocument(
  clinicId: string,
  invoiceId: string,
): Promise<ReceiptDocument | null> {
  const [row] = await db
    .select({
      id: invoices.id,
      series: invoices.series,
      number: invoices.number,
      status: invoices.status,
      paymentMethod: invoices.paymentMethod,
      subtotalCents: invoices.subtotalCents,
      discountCents: invoices.discountCents,
      totalCents: invoices.totalCents,
      issuedAt: invoices.issuedAt,
      paidAt: invoices.paidAt,
      voidReason: invoices.voidReason,
      petId: pets.id,
      petName: pets.name,
      speciesCode: pets.speciesCode,
      petClinicOwnerId: pets.clinicOwnerId,
      petOwnerId: pets.ownerId,
      invoiceClinicOwnerId: invoices.clinicOwnerId,
      invoiceClientUserId: invoices.clientUserId,
    })
    .from(invoices)
    .leftJoin(pets, eq(pets.id, invoices.petId))
    .where(and(eq(invoices.id, invoiceId), eq(invoices.clinicId, clinicId)))
    .limit(1);

  if (!row) return null;

  const [clinic] = await db
    .select({
      name: clinicsTable.name,
      legalName: clinicsTable.legalName,
      ruc: clinicsTable.ruc,
      address: clinicsTable.address,
      district: clinicsTable.district,
      city: clinicsTable.city,
      phone: clinicsTable.phone,
      email: clinicsTable.email,
    })
    .from(clinicsTable)
    .where(eq(clinicsTable.id, clinicId))
    .limit(1);

  const lines = await db
    .select({
      id: invoiceLines.id,
      description: invoiceLines.description,
      quantity: invoiceLines.quantity,
      unitPriceCents: invoiceLines.unitPriceCents,
    })
    .from(invoiceLines)
    .where(eq(invoiceLines.invoiceId, invoiceId))
    .orderBy(invoiceLines.createdAt);

  // El tutor puede venir de la clínica (`clinic_owner_id`) o de la cuenta
  // (`owner_id` / `client_user_id`). Se prueba primero el de la boleta.
  const clinicOwnerId = row.invoiceClinicOwnerId ?? row.petClinicOwnerId;
  const accountUserId = row.petOwnerId ?? row.invoiceClientUserId;

  let ownerName: string | null = null;
  let ownerPhone: string | null = null;

  if (clinicOwnerId) {
    const [owner] = await db
      .select({
        title: people.title,
        givenNames: people.givenNames,
        paternalSurname: people.paternalSurname,
        maternalSurname: people.maternalSurname,
        phoneCountryCode: clinicOwners.phoneCountryCode,
        phoneNational: clinicOwners.phoneNational,
      })
      .from(clinicOwners)
      .leftJoin(people, eq(people.id, clinicOwners.personId))
      .where(eq(clinicOwners.id, clinicOwnerId))
      .limit(1);

    if (owner) {
      ownerName =
        composeDisplayName({
          title: owner.title,
          givenNames: owner.givenNames ?? "",
          paternalSurname: owner.paternalSurname ?? "",
          maternalSurname: owner.maternalSurname ?? "",
        }) || null;
      ownerPhone = owner.phoneNational
        ? `${owner.phoneCountryCode ?? "+51"} ${owner.phoneNational}`
        : null;
    }
  }

  if (!ownerName && accountUserId) {
    const [account] = await db
      .select({
        title: people.title,
        givenNames: people.givenNames,
        paternalSurname: people.paternalSurname,
        maternalSurname: people.maternalSurname,
        legacyGivenNames: userProfiles.givenNames,
        legacySurnames: userProfiles.surnames,
        // Cuentas creadas sin perfil (o antes de `people`) solo tienen el
        // nombre de la cuenta de auth. Sin este respaldo la boleta salía sin
        // el nombre del tutor.
        accountName: authUser.name,
      })
      // Se parte de la cuenta de auth y no de `user_profiles`: hay cuentas
      // sin perfil (el tutor del demo es una), y empezar por el perfil las
      // dejaría fuera sin nombre.
      .from(authUser)
      .leftJoin(userProfiles, sql`${userProfiles.userId} = ${authUser.id}::text`)
      .leftJoin(people, eq(people.id, userProfiles.personId))
      .where(sql`${authUser.id}::text = ${accountUserId}`)
      .limit(1);

    if (account) {
      ownerName =
        composeDisplayName({
          title: account.title,
          givenNames: account.givenNames ?? "",
          paternalSurname: account.paternalSurname ?? "",
          maternalSurname: account.maternalSurname ?? "",
        }) ||
        // Cuentas viejas sin `people`: se usa el nombre heredado.
        [account.legacyGivenNames, account.legacySurnames]
          .filter(Boolean)
          .join(" ")
          .trim() ||
        account.accountName ||
        null;
    }
  }

  // Quién emitió: el miembro que abrió el turno de caja donde entró la boleta.
  let issuedByName: string | null = null;
  const [turn] = await db
    .select({ openedByMemberId: cashSessions.openedByMemberId })
    .from(invoices)
    .innerJoin(cashSessions, eq(cashSessions.id, invoices.cashSessionId))
    .where(eq(invoices.id, invoiceId))
    .limit(1);

  if (turn?.openedByMemberId) {
    const [member] = await db
      .select({
        displayName: clinicMembers.displayName,
        title: people.title,
        givenNames: people.givenNames,
        paternalSurname: people.paternalSurname,
        maternalSurname: people.maternalSurname,
      })
      .from(clinicMembers)
      .leftJoin(people, eq(people.id, clinicMembers.personId))
      .where(eq(clinicMembers.id, turn.openedByMemberId))
      .limit(1);

    if (member) {
      issuedByName =
        composeDisplayName({
          title: member.title,
          givenNames: member.givenNames ?? "",
          paternalSurname: member.paternalSurname ?? "",
          maternalSurname: member.maternalSurname ?? "",
        }) ||
        member.displayName ||
        null;
    }
  }

  return {
    id: row.id,
    series: row.series,
    number: row.number,
    status: row.status,
    paymentMethod: row.paymentMethod,
    subtotalCents: row.subtotalCents,
    discountCents: row.discountCents,
    totalCents: row.totalCents,
    issuedAt: row.issuedAt,
    paidAt: row.paidAt,
    voidReason: row.voidReason,
    lines,
    petName: row.petName,
    petSpeciesCode: row.speciesCode,
    ownerName,
    ownerPhone,
    clinic: clinic ?? {
      name: "Clínica veterinaria",
      legalName: null,
      ruc: null,
      address: null,
      district: null,
      city: null,
      phone: null,
      email: null,
    },
    issuedByName,
  };
}

/**
 * Crea (o reutiliza) el enlace público de una boleta.
 *
 * Si ya existe uno vigente se devuelve el mismo: reenviar el mensaje no debe
 * invalidar el enlace que el tutor ya tiene abierto en el chat.
 */
export async function createShareLink(input: {
  clinicId: string;
  invoiceId: string;
  memberId: string | null;
  now?: Date;
}): Promise<{ token: string; expiresAt: Date }> {
  const now = input.now ?? new Date();

  // Un enlace vigente se reutiliza. No se puede leer el token de vuelta
  // porque solo se guardó el hash, así que se emite uno nuevo y se marca
  // como vigente; los anteriores siguen sirviendo hasta caducar.
  const token = generateShareToken();
  const expiresAt = shareExpiryFrom(now);

  await db.insert(invoiceShareLinks).values({
    clinicId: input.clinicId,
    invoiceId: input.invoiceId,
    tokenHash: hashShareToken(token),
    expiresAt,
    createdByMemberId: input.memberId,
  });

  return { token, expiresAt };
}

export type ShareLinkLookup =
  | { kind: "ok"; invoiceId: string; clinicId: string }
  | { kind: "expired" }
  | { kind: "missing" };

/**
 * Resuelve un token de enlace a su boleta.
 *
 * No distingue entre "no existe" y "token malformado": ambos son un intento
 * fallido y no conviene dar pistas a quien esté probando URLs.
 */
export async function resolveShareLink(
  token: string,
  now: Date = new Date(),
): Promise<ShareLinkLookup> {
  if (!isValidShareTokenShape(token)) return { kind: "missing" };

  const [row] = await db
    .select({
      id: invoiceShareLinks.id,
      invoiceId: invoiceShareLinks.invoiceId,
      clinicId: invoiceShareLinks.clinicId,
      expiresAt: invoiceShareLinks.expiresAt,
    })
    .from(invoiceShareLinks)
    .where(eq(invoiceShareLinks.tokenHash, hashShareToken(token)))
    .limit(1);

  if (!row) return { kind: "missing" };
  if (shareLinkState(row.expiresAt, now) === "expired") return { kind: "expired" };

  // Se cuenta la apertura sin bloquear la descarga: si el update falla, el
  // cliente igual debe recibir su boleta.
  await db
    .update(invoiceShareLinks)
    .set({
      accessCount: sql`${invoiceShareLinks.accessCount} + 1`,
      lastAccessAt: new Date(),
    })
    .where(eq(invoiceShareLinks.id, row.id))
    .catch(() => undefined);

  return { kind: "ok", invoiceId: row.invoiceId, clinicId: row.clinicId };
}

/**
 * Cargos anotados en consulta que todavía no están en ninguna boleta.
 *
 * Son `invoice_lines` con `invoice_id` nulo. La caja los necesita a la vista
 * porque son dinero ya aplicado al paciente: si no aparecen aquí, el veterinario
 * los anota y nadie los cobra.
 */
export async function listUnbilledCharges(clinicId: string, limit = 60) {
  const rows = await db
    .select({
      id: invoiceLines.id,
      description: invoiceLines.description,
      quantity: invoiceLines.quantity,
      unitPriceCents: invoiceLines.unitPriceCents,
      petId: invoiceLines.petId,
      petName: pets.name,
      createdAt: invoiceLines.createdAt,
    })
    .from(invoiceLines)
    .leftJoin(pets, eq(pets.id, invoiceLines.petId))
    .where(
      and(
        eq(invoiceLines.clinicId, clinicId),
        isNull(invoiceLines.invoiceId),
        eq(invoiceLines.status, "draft"),
      ),
    )
    .orderBy(desc(invoiceLines.createdAt))
    .limit(limit);

  const totalCents = rows.reduce((total, row) => total + row.quantity * row.unitPriceCents, 0);

  return {
    items: rows.map((row) => ({
      id: row.id,
      description: row.description,
      quantity: row.quantity,
      unitPriceCents: row.unitPriceCents,
      petId: row.petId,
      petName: row.petName,
      createdAt: row.createdAt.toISOString(),
    })),
    totalCents,
  };
}
