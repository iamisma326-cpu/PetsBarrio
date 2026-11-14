import "server-only";

import { and, desc, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { clinicMembers, clinicRequests, clinics, platformAdmins, userProfiles } from "@/db/schema";
import { auth } from "@/lib/auth/server";

import { esAdminDePlataforma, normalizarEmail, type RequestStatus } from "./admin";

function sqlCount() {
  return sql<number>`count(*)::int`;
}

/** Todos los emails autorizados como administradores. */
export async function listAdminEmails(): Promise<string[]> {
  const rows = await db.select({ email: platformAdmins.email }).from(platformAdmins);
  return rows.map((r) => r.email);
}

/**
 * ¿La sesión actual administra la plataforma?
 *
 * Se resuelve contra la tabla y no contra un flag del token porque así revocar
 * acceso es borrar una fila y surte efecto en la siguiente petición.
 */
export async function esAdminActual(): Promise<{
  ok: boolean;
  email: string | null;
  userId: string | null;
}> {
  const { data: session } = await auth.getSession();
  const email = session?.user?.email ?? null;
  if (!email) return { ok: false, email: null, userId: null };
  const autorizados = await listAdminEmails();
  return {
    ok: esAdminDePlataforma(email, autorizados),
    email,
    userId: session?.user?.id ?? null,
  };
}

/**
 * Marca el perfil como admin si su email está en `platform_admins`.
 *
 * Se llama al guardar el perfil, que es el primer momento en que existe la
 * fila de `user_profiles`. Así se puede pre-autorizar un correo antes de que
 * la persona se registre, que es el caso de los dos administradores iniciales.
 */
export async function reclamarAdminSiCorresponde(
  userId: string,
  email: string | null | undefined,
): Promise<boolean> {
  const normalizado = normalizarEmail(email);
  if (!normalizado) return false;

  const [fila] = await db
    .select({ id: platformAdmins.id })
    .from(platformAdmins)
    .where(eq(platformAdmins.email, normalizado))
    .limit(1);

  if (!fila) return false;

  await db
    .update(platformAdmins)
    .set({ claimedUserId: userId, claimedAt: new Date() })
    .where(eq(platformAdmins.id, fila.id));

  await db
    .update(userProfiles)
    .set({ isPlatformAdmin: true, updatedAt: new Date() })
    .where(eq(userProfiles.userId, userId));

  return true;
}

/** KPIs del panel: lo que un dueño de SaaS necesita ver de un vistazo. */
export async function estadisticasPlataforma() {
  const [clinicas, solicitudes, miembros, usuarios] = await Promise.all([
    db
      .select({ status: clinics.status, plan: clinics.plan, total: sqlCount() })
      .from(clinics)
      .groupBy(clinics.status, clinics.plan),
    db
      .select({ status: clinicRequests.status, total: sqlCount() })
      .from(clinicRequests)
      .groupBy(clinicRequests.status),
    db.select({ total: sqlCount() }).from(clinicMembers),
    db.select({ total: sqlCount() }).from(userProfiles),
  ]);

  const porEstado = (estado: string) =>
    clinicas.filter((c) => c.status === estado).reduce((sum, c) => sum + c.total, 0);

  const porEstadoSolicitud = (estado: string) =>
    solicitudes.find((s) => s.status === estado)?.total ?? 0;

  return {
    clinicasTotal: clinicas.reduce((sum, c) => sum + c.total, 0),
    clinicasActivas: porEstado("active"),
    clinicasPendientes: porEstado("pending"),
    clinicasSuspendidas: porEstado("suspended"),
    solicitudesNuevas: porEstadoSolicitud("nueva"),
    solicitudesAprobadas: porEstadoSolicitud("aprobada"),
    solicitudesRechazadas: porEstadoSolicitud("rechazada"),
    usuarios: usuarios[0]?.total ?? 0,
    miembros: miembros[0]?.total ?? 0,
    planes: clinicas
      .filter((c) => c.status === "active")
      .map((c) => ({ plan: c.plan, total: c.total })),
  };
}

export type SolicitudConEstado = {
  id: string;
  clinicName: string;
  contactName: string;
  email: string;
  phone: string;
  ruc: string | null;
  city: string | null;
  staffCount: number | null;
  planInterest: string | null;
  message: string | null;
  status: RequestStatus;
  createdAt: string;
  reviewedAt: string | null;
};

export async function listSolicitudes(): Promise<SolicitudConEstado[]> {
  const rows = await db
    .select()
    .from(clinicRequests)
    .orderBy(desc(clinicRequests.createdAt))
    .limit(200);

  return rows.map((r) => ({
    id: r.id,
    clinicName: r.clinicName,
    contactName: r.contactName,
    email: r.email,
    phone: r.phone,
    ruc: r.ruc,
    city: r.city,
    staffCount: r.staffCount,
    planInterest: r.planInterest,
    message: r.message,
    status: r.status as RequestStatus,
    createdAt: r.createdAt.toISOString(),
    reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
  }));
}

/** Clínicas con su estado, para el listado del panel. */
export async function listClinicasAdmin() {
  return db
    .select({
      id: clinics.id,
      slug: clinics.slug,
      name: clinics.name,
      status: clinics.status,
      plan: clinics.plan,
      createdAt: clinics.createdAt,
      approvedAt: clinics.approvedAt,
    })
    .from(clinics)
    .orderBy(desc(clinics.createdAt))
    .limit(200);
}

/** Solicitudes nuevas, para el contador de la cabecera. */
export async function contarSolicitudesNuevas(): Promise<number> {
  const [row] = await db
    .select({ total: sqlCount() })
    .from(clinicRequests)
    .where(and(eq(clinicRequests.status, "nueva"), isNull(clinicRequests.createdClinicId)));
  return row?.total ?? 0;
}
