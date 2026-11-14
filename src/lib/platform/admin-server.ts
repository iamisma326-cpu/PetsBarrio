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

/**
 * KPIs del panel: lo que un dueño de SaaS necesita ver de un vistazo.
 *
 * Hay dos recuentos de personas a proposito: `cuentas` son filas en
 * `neon_auth.user` (alguien creo un login) y `usuarios` son filas en
 * `user_profiles` (alguien completo sus datos). La diferencia es abandono en el
 * registro y por eso se muestra aparte en vez de mezclarla.
 */
export async function estadisticasPlataforma() {
  const [clinicas, solicitudes, miembros, usuarios, cuentas] = await Promise.all([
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
    db.execute(sql`select count(*)::int as total from neon_auth."user"`),
  ]);

  const porEstado = (estado: string) =>
    clinicas.filter((c) => c.status === estado).reduce((sum, c) => sum + c.total, 0);

  const porEstadoSolicitud = (estado: string) =>
    solicitudes.find((s) => s.status === estado)?.total ?? 0;

  const totalCuentas = Number(
    (cuentas as unknown as Array<{ total: number }>)[0]?.total ?? 0,
  );
  const totalPerfiles = usuarios[0]?.total ?? 0;

  return {
    clinicasTotal: clinicas.reduce((sum, c) => sum + c.total, 0),
    clinicasActivas: porEstado("active"),
    clinicasPendientes: porEstado("pending"),
    clinicasSuspendidas: porEstado("suspended"),
    solicitudesNuevas: porEstadoSolicitud("nueva"),
    solicitudesAprobadas: porEstadoSolicitud("aprobada"),
    solicitudesRechazadas: porEstadoSolicitud("rechazada"),
    solicitudesTotal: solicitudes.reduce((sum, s) => sum + s.total, 0),
    cuentas: totalCuentas,
    usuarios: totalPerfiles,
    /** Cuentas creadas cuyo perfil nunca se guardó. */
    abandonados: Math.max(0, totalCuentas - totalPerfiles),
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

/** Una fila de actividad por clínica: qué está pasando de verdad dentro. */
export type UsoClinica = {
  id: string;
  name: string;
  slug: string;
  status: string;
  plan: string | null;
  createdAt: Date;
  approvedAt: Date | null;
  pacientes: number;
  miembros: number;
  consultas: number;
  citas: number;
  /** Fecha de la última consulta registrada, en ISO, o null si nunca hubo. */
  ultimaConsulta: string | null;
};

/**
 * Uso real de cada clínica.
 *
 * Tres subconsultas correlacionadas en vez de un join con GROUP BY: con joins
 * encadenados hay que contar `distinct` y las filas se multiplican entre si,
 * que es la forma habitual de que un panel mienta.
 */
export async function usoPorClinica(): Promise<UsoClinica[]> {
  const filas = await db
    .select({
      id: clinics.id,
      name: clinics.name,
      slug: clinics.slug,
      status: clinics.status,
      plan: clinics.plan,
      createdAt: clinics.createdAt,
      approvedAt: clinics.approvedAt,
      pacientes: sql<number>`(select count(*)::int from clinic_patients cp where cp.clinic_id = ${clinics.id})`,
      miembros: sql<number>`(select count(*)::int from clinic_members cm where cm.clinic_id = ${clinics.id})`,
      consultas: sql<number>`(select count(*)::int from clinical_entries ce where ce.clinic_id = ${clinics.id})`,
      citas: sql<number>`(select count(*)::int from appointments ap where ap.clinic_id = ${clinics.id})`,
      ultimaConsulta: sql<string | null>`(select max(ce.created_at)::text from clinical_entries ce where ce.clinic_id = ${clinics.id})`,
    })
    .from(clinics)
    .orderBy(desc(clinics.createdAt));

  return filas.map((f) => ({
    ...f,
    pacientes: Number(f.pacientes),
    miembros: Number(f.miembros),
    consultas: Number(f.consultas),
    citas: Number(f.citas),
    ultimaConsulta: f.ultimaConsulta ?? null,
  }));
}

export type UsuarioAdmin = {
  userId: string;
  email: string;
  nombre: string | null;
  /** Tiene fila en `user_profiles`: completó el registro. */
  tienePerfil: boolean;
  esAdmin: boolean;
  esPersonalDeClinica: boolean;
  clinicas: string[];
  createdAt: Date | null;
};

/**
 * Todas las cuentas, con o sin perfil.
 *
 * Se lee de `neon_auth.user` y no de `user_profiles` a propósito: quien se
 * registró y no completó sus datos también existe y hay que poder verlo, o el
 * panel diría que hay menos gente de la que se registró.
 */
export async function listUsuariosAdmin(): Promise<UsuarioAdmin[]> {
  // `db.execute()` con node-postgres devuelve un `QueryResult`, no un array:
  // las filas viven en `.rows`. Desestructurarlo sin `.rows` compila (el cast
  // lo permite) pero revienta en runtime con "filas.map is not a function".
  const { rows: filas } = await db.execute(sql`
    select
      u.id::text as user_id,
      u.email,
      u."createdAt" as created_at,
      (up.user_id is not null) as tiene_perfil,
      coalesce(up.is_platform_admin, false) as es_admin,
      coalesce((up.given_names || ' ' || up.surnames), null) as nombre,
      coalesce(ca.nombres, array[]::text[]) as clinicas
    from neon_auth."user" u
    left join user_profiles up on up.user_id = u.id::text
    left join lateral (
      select array_agg(c.name order by c.name) as nombres
      from clinic_members cm
      join clinics c on c.id = cm.clinic_id
      where cm.user_id::text = u.id::text
    ) ca on true
    order by u."createdAt" desc
    limit 500
  `);

  return (filas as Array<Record<string, unknown>>).map((f) => {
    const clinicas = (f.clinicas as string[] | null) ?? [];
    return {
      userId: String(f.user_id),
      email: String(f.email),
      nombre: (f.nombre as string | null) ?? null,
      tienePerfil: Boolean(f.tiene_perfil),
      esAdmin: Boolean(f.es_admin),
      esPersonalDeClinica: clinicas.length > 0,
      clinicas,
      createdAt: f.created_at ? new Date(f.created_at as string) : null,
    };
  });
}

export type MesRegistros = {
  /** Clave ordenable `YYYY-MM`. */
  mes: string;
  /** Etiqueta corta para el eje, ya en español. */
  etiqueta: string;
  cuentas: number;
  perfiles: number;
};

/**
 * Altas por mes de los últimos `meses` meses.
 *
 * Se rellenan los meses vacíos a propósito: si solo se pintan los meses con
 * altas, dos puntos separados por un hueco parecen consecutivos y la gráfica
 * insinúa un crecimiento que no existió.
 */
export async function registrosPorMes(meses = 12): Promise<MesRegistros[]> {
  const { rows: filas } = await db.execute(sql`
    with rango as (
      select generate_series(
        date_trunc('month', now()) - (${meses - 1} || ' months')::interval,
        date_trunc('month', now()),
        '1 month'::interval
      ) as mes
    ),
    cuentas as (
      select date_trunc('month', u."createdAt") as mes, count(*)::int as total
      from neon_auth."user" u group by 1
    ),
    perfiles as (
      select date_trunc('month', up.created_at) as mes, count(*)::int as total
      from user_profiles up group by 1
    )
    select
      to_char(r.mes, 'YYYY-MM') as mes,
      coalesce(c.total, 0) as cuentas,
      coalesce(p.total, 0) as perfiles
    from rango r
    left join cuentas c on c.mes = r.mes
    left join perfiles p on p.mes = r.mes
    order by r.mes
  `);

  const formato = new Intl.DateTimeFormat("es-PE", { month: "short" });

  return (filas as Array<{ mes: string; cuentas: number; perfiles: number }>).map((f) => {
    // `mes` viene como YYYY-MM; el día 2 evita saltos de zona horaria al
    // construir la fecha en UTC.
    const [anio, mes] = f.mes.split("-").map(Number);
    const etiqueta = formato.format(new Date(Date.UTC(anio, mes - 1, 2)));
    return {
      mes: f.mes,
      etiqueta: `${etiqueta.replace(".", "")} ${String(anio).slice(2)}`,
      cuentas: Number(f.cuentas),
      perfiles: Number(f.perfiles),
    };
  });
}
