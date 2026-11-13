import "server-only";

import { and, desc, eq, gte, lte, sql } from "drizzle-orm";

import { db } from "@/db/client";
import {
  appointments,
  clinicPatients,
  clinicProducts,
  invoiceLines,
  invoices,
  pets,
} from "@/db/schema";

import { todayInLima } from "./batch-format";
import {
  averageTicket,
  attendanceRate,
  isValidRange,
  lastTwelveMonths,
  marginPercent,
  monthRange,
  profitCents,
  startOfMonth,
  variation,
  type DateRange,
} from "./report-format";

/** Filtro de fecha en hora de Lima, sin corrimientos por UTC. */
function issuedBetween(range: DateRange) {
  return [
    gte(invoices.issuedAt, new Date(`${range.from}T00:00:00-05:00`)),
    lte(invoices.issuedAt, new Date(`${range.to}T23:59:59-05:00`)),
  ];
}

/**
 * Resumen del negocio para un rango.
 *
 * Es lo primero que mira el dueño de la clínica al llegar: cuánto entró,
 * cuántos comprobantes, cuál fue el ticket promedio y cómo se compara con el
 * mes anterior.
 */
export async function getBusinessSummary(clinicId: string, range: DateRange) {
  if (!isValidRange(range)) {
    return { ok: false as const, error: "El rango de fechas no es válido." };
  }

  const rows = await db
    .select({
      status: invoices.status,
      totalCents: invoices.totalCents,
      paymentMethod: invoices.paymentMethod,
      discountCents: invoices.discountCents,
    })
    .from(invoices)
    .where(and(eq(invoices.clinicId, clinicId), ...issuedBetween(range)));

  let paidCents = 0;
  let paidCount = 0;
  let pendingCents = 0;
  let pendingCount = 0;
  let voidedCents = 0;
  let voidedCount = 0;
  let discountCents = 0;
  const byMethod: Record<string, number> = {};

  for (const row of rows) {
    if (row.status === "paid") {
      paidCents += row.totalCents;
      paidCount += 1;
      discountCents += row.discountCents;
      const method = row.paymentMethod ?? "sin_metodo";
      byMethod[method] = (byMethod[method] ?? 0) + row.totalCents;
    } else if (row.status === "draft") {
      pendingCents += row.totalCents;
      pendingCount += 1;
    } else if (row.status === "void") {
      voidedCents += row.totalCents;
      voidedCount += 1;
    }
  }

  // Comparación con el periodo inmediatamente anterior de la misma duración.
  const days = Math.max(
    1,
    Math.round(
      (Date.parse(`${range.to}T00:00:00Z`) - Date.parse(`${range.from}T00:00:00Z`)) / 86_400_000,
    ) + 1,
  );
  const previousTo = new Date(Date.parse(`${range.from}T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);
  const previousFrom = new Date(Date.parse(`${previousTo}T00:00:00Z`) - (days - 1) * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const [previous] = await db
    .select({ total: sql<number>`coalesce(sum(${invoices.totalCents}), 0)::int` })
    .from(invoices)
    .where(
      and(
        eq(invoices.clinicId, clinicId),
        eq(invoices.status, "paid"),
        ...issuedBetween({ from: previousFrom, to: previousTo }),
      ),
    );

  return {
    ok: true as const,
    range,
    paidCents,
    paidCount,
    pendingCents,
    pendingCount,
    voidedCents,
    voidedCount,
    discountCents,
    byMethod,
    averageTicketCents: averageTicket(paidCents, paidCount),
    previousPaidCents: previous?.total ?? 0,
    variation: variation(paidCents, previous?.total ?? 0),
  };
}

/**
 * Servicios y productos más vendidos.
 *
 * Los productos llevan costo para poder calcular margen; los servicios no
 * porque su costo es mano de obra y no está registrado.
 */
export async function getTopItems(clinicId: string, range: DateRange, limit = 8) {
  if (!isValidRange(range)) return [];

  const rows = await db
    .select({
      description: invoiceLines.description,
      productId: invoiceLines.productId,
      serviceId: invoiceLines.serviceId,
      quantity: sql<number>`sum(${invoiceLines.quantity})::int`,
      revenueCents: sql<number>`sum(${invoiceLines.quantity} * ${invoiceLines.unitPriceCents})::int`,
      costCents: sql<number>`coalesce(sum(${invoiceLines.quantity} * coalesce(${clinicProducts.costCents}, 0)), 0)::int`,
    })
    .from(invoiceLines)
    .innerJoin(invoices, eq(invoices.id, invoiceLines.invoiceId))
    .leftJoin(clinicProducts, eq(clinicProducts.id, invoiceLines.productId))
    .where(
      and(
        eq(invoiceLines.clinicId, clinicId),
        eq(invoices.status, "paid"),
        ...issuedBetween(range),
      ),
    )
    .groupBy(invoiceLines.description, invoiceLines.productId, invoiceLines.serviceId)
    .orderBy(desc(sql`sum(${invoiceLines.quantity} * ${invoiceLines.unitPriceCents})`))
    .limit(limit);

  return rows.map((row) => ({
    description: row.description,
    quantity: row.quantity,
    revenueCents: row.revenueCents,
    costCents: row.costCents,
    profitCents: profitCents(row.revenueCents, row.costCents),
    marginPercent: marginPercent(row.revenueCents, row.costCents),
    kind: row.productId ? ("producto" as const) : ("servicio" as const),
  }));
}

/**
 * Ingresos de los últimos 12 meses.
 *
 * Se agregra en SQL por mes. Agrupar en JavaScript exigiría traer todas las
 * facturas del año a memoria.
 */
export async function getMonthlyRevenue(clinicId: string, today = todayInLima()) {
  const months = lastTwelveMonths(today);
  const from = `${months[0]?.key ?? startOfMonth(today).slice(0, 7)}-01`;

  const rows = await db
    .select({
      month: sql<string>`to_char(${invoices.issuedAt} AT TIME ZONE 'America/Lima', 'YYYY-MM')`,
      total: sql<number>`coalesce(sum(${invoices.totalCents}), 0)::int`,
      count: sql<number>`count(*)::int`,
    })
    .from(invoices)
    .where(
      and(
        eq(invoices.clinicId, clinicId),
        eq(invoices.status, "paid"),
        gte(invoices.issuedAt, new Date(`${from}T00:00:00-05:00`)),
      ),
    )
    .groupBy(sql`to_char(${invoices.issuedAt} AT TIME ZONE 'America/Lima', 'YYYY-MM')`);

  const byMonth = new Map(rows.map((row) => [row.month, row]));

  return months.map((month) => ({
    month: month.key,
    label: month.label,
    totalCents: byMonth.get(month.key)?.total ?? 0,
    invoiceCount: byMonth.get(month.key)?.count ?? 0,
  }));
}

/** Pacientes y tutores nuevos por mes, para ver si la clínica crece. */
export async function getNewPatientsByMonth(clinicId: string, today = todayInLima()) {
  const months = lastTwelveMonths(today);
  const from = `${months[0]?.key ?? startOfMonth(today).slice(0, 7)}-01`;

  // Se cuentan por `clinic_patients`: la fecha en que la clínica registró al
  // paciente, no la fecha en que el tutor creó el pasaporte. Un paciente que
  // llega con su pasaporte ya hecho es nuevo para la clínica igual.
  const rows = await db
    .select({
      month: sql<string>`to_char(${clinicPatients.createdAt} AT TIME ZONE 'America/Lima', 'YYYY-MM')`,
      count: sql<number>`count(*)::int`,
    })
    .from(clinicPatients)
    .where(
      and(
        eq(clinicPatients.clinicId, clinicId),
        gte(clinicPatients.createdAt, new Date(`${from}T00:00:00-05:00`)),
      ),
    )
    .groupBy(sql`to_char(${clinicPatients.createdAt} AT TIME ZONE 'America/Lima', 'YYYY-MM')`);

  const byMonth = new Map(rows.map((row) => [row.month, row.count]));

  return months.map((month) => ({
    month: month.key,
    label: month.label,
    count: byMonth.get(month.key) ?? 0,
  }));
}

/** Asistencia a citas: cuántas se completaron de las que estaban agendadas. */
export async function getAppointmentAttendance(clinicId: string, range: DateRange) {
  if (!isValidRange(range)) {
    return { attended: 0, noShow: 0, cancelled: 0, total: 0, rate: null };
  }

  const rows = await db
    .select({
      status: appointments.status,
      count: sql<number>`count(*)::int`,
    })
    .from(appointments)
    .where(
      and(
        eq(appointments.clinicId, clinicId),
        gte(appointments.scheduledFor, new Date(`${range.from}T00:00:00-05:00`)),
        lte(appointments.scheduledFor, new Date(`${range.to}T23:59:59-05:00`)),
      ),
    )
    .groupBy(appointments.status);

  const byStatus = new Map(rows.map((row) => [row.status, row.count]));
  const attended = byStatus.get("completed") ?? 0;
  const noShow = byStatus.get("no_show") ?? 0;
  const cancelled = byStatus.get("cancelled") ?? 0;
  const total = attended + noShow + cancelled;

  return { attended, noShow, cancelled, total, rate: attendanceRate(attended, total) };
}

/** Pacientes por especie, para saber a qué se dedica la clínica. */
export async function getSpeciesBreakdown(clinicId: string) {
  const rows = await db
    .select({
      species: pets.speciesCode,
      count: sql<number>`count(*)::int`,
    })
    .from(pets)
    .innerJoin(clinicPatients, eq(clinicPatients.petId, pets.id))
    .where(eq(clinicPatients.clinicId, clinicId))
    .groupBy(pets.speciesCode)
    .orderBy(desc(sql`count(*)`));

  const total = rows.reduce((sum, row) => sum + row.count, 0);

  return rows.map((row) => ({
    species: row.species ?? "sin_especie",
    count: row.count,
    percent: total > 0 ? Math.round((row.count / total) * 100) : 0,
  }));
}

/** Todo lo que necesita la pantalla de reportes, en una sola llamada. */
export async function getReportsBundle(clinicId: string, today = todayInLima()) {
  const range = monthRange(today);

  const [summary, topItems, monthlyRevenue, newPatients, attendance, species] = await Promise.all([
    getBusinessSummary(clinicId, range),
    getTopItems(clinicId, range),
    getMonthlyRevenue(clinicId, today),
    getNewPatientsByMonth(clinicId, today),
    getAppointmentAttendance(clinicId, range),
    getSpeciesBreakdown(clinicId),
  ]);

  return { today, range, summary, topItems, monthlyRevenue, newPatients, attendance, species };
}
