import { and, eq, gte, sql } from "drizzle-orm";
import { CalendarDays, ClipboardList, PawPrint, Receipt, Settings, Users } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { db } from "@/db/client";
import { appointments, clinicPatients, clinicalEntries, invoiceLines } from "@/db/schema";
import { ClinicHeader } from "@/components/clinic/clinic-header";
import { ClinicStatusGate } from "@/components/clinic/clinic-status-gate";
import { auth } from "@/lib/auth/server";
import { getClinicAccess, listUserClinics } from "@/lib/clinic/access";
import { esAdminActual } from "@/lib/platform/admin-server";

export const dynamic = "force-dynamic";

export default async function ClinicPage({ params }: PageProps<"/clinica/[clinicId]">) {
  const { clinicId } = await params;
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  // Se pide `permitirInactiva` porque esta pantalla es justamente la que
  // muestra el aviso; con el corte normal devolvería `null` y daría 404.
  const access = await getClinicAccess(session.user.id, clinicId, { permitirInactiva: true });
  if (!access) notFound();

  // Una clínica que no está activa no opera. Se corta aquí, antes de leer
  // datos clínicos, para que no haya forma de saltarse el estado escribiendo
  // la URL de un módulo directamente en el navegador.
  if (access.clinicStatus !== "active") {
    return <ClinicStatusGate clinicName={access.clinicName} status={access.clinicStatus} />;
  }

  const userClinics = await listUserClinics(session.user.id);
  // Igual que en `/dashboard`: el dueño de la plataforma también puede ser
  // veterinario, y necesita una vía de vuelta a `/admin` desde el panel de la
  // clínica sin cerrar sesión ni recordar la URL.
  const { ok: esAdmin } = await esAdminActual();

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());
  const startOfDay = new Date(`${today}T00:00:00-05:00`);

  const [pendingAppointments] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(appointments)
    .where(and(eq(appointments.clinicId, clinicId), eq(appointments.status, "requested")));

  const [todayAppointments] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(appointments)
    .where(and(eq(appointments.clinicId, clinicId), gte(appointments.scheduledFor, startOfDay)));

  const [patientCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(clinicPatients)
    .where(and(eq(clinicPatients.clinicId, clinicId), eq(clinicPatients.status, "active")));

  const [entryCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(clinicalEntries)
    .where(eq(clinicalEntries.clinicId, clinicId));

  const [todayRevenue] = await db
    .select({
      paid: sql<number>`coalesce(sum(case when ${invoiceLines.status} = 'paid' then ${invoiceLines.quantity} * ${invoiceLines.unitPriceCents} else 0 end), 0)::int`,
      pending: sql<number>`coalesce(sum(case when ${invoiceLines.status} = 'pending' then ${invoiceLines.quantity} * ${invoiceLines.unitPriceCents} else 0 end), 0)::int`,
    })
    .from(invoiceLines)
    .where(and(eq(invoiceLines.clinicId, clinicId), eq(invoiceLines.issuedOn, today)));

  const money = (cents: number) =>
    new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(cents / 100);

  const stats = [
    {
      label: "Solicitudes por confirmar",
      value: String(pendingAppointments.count),
      icon: CalendarDays,
      href: `/clinica/${clinicId}/citas?scope=pending`,
      highlight: pendingAppointments.count > 0,
    },
    {
      label: "Citas de hoy",
      value: String(todayAppointments.count),
      icon: ClipboardList,
      href: `/clinica/${clinicId}/citas`,
    },
    {
      label: "Pacientes activos",
      value: String(patientCount.count),
      icon: PawPrint,
      href: `/clinica/${clinicId}/pacientes`,
    },
    {
      label: "Atenciones registradas",
      value: String(entryCount.count),
      icon: Users,
      href: `/clinica/${clinicId}/pacientes`,
    },
  ];

  const shortcuts = [
    { href: `/clinica/${clinicId}/citas`, label: "Agenda y solicitudes", icon: CalendarDays },
    { href: `/clinica/${clinicId}/pacientes`, label: "Pacientes", icon: PawPrint },
    { href: `/clinica/${clinicId}/caja`, label: "Caja del día", icon: Receipt },
    { href: `/clinica/${clinicId}/ajustes`, label: "Servicios y equipo", icon: Settings },
  ];

  return (
    <main className="min-h-screen">
      <ClinicHeader
        clinicId={clinicId}
        clinicName={access.clinicName}
        role={access.role}
        clinics={userClinics}
        esAdmin={esAdmin}
      />
      <section className="page-shell pb-16 pt-5 sm:pt-10">
        <div>
          <p className="eyebrow"><span className="eyebrow-dot" /> Panel de la clínica</p>
          <h1 className="section-title mt-3">{access.clinicName}</h1>
          <p className="mt-2 text-sm text-muted sm:text-base">
            Hola, {access.displayName}. Este es el resumen de hoy.
          </p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <Link key={stat.label} href={stat.href} className="form-card transition hover:border-[#2ecc71]">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium uppercase tracking-wide text-muted">{stat.label}</span>
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                      stat.highlight ? "bg-[#2ecc71] text-white" : "bg-[#e8f8ee] text-[#1e8449]"
                    }`}
                  >
                    <Icon size={17} aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-bold">{stat.value}</p>
              </Link>
            );
          })}
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <article className="form-card">
            <h2 className="font-semibold">Caja de hoy</h2>
            <dl className="mt-4 grid gap-3">
              <div className="flex items-center justify-between">
                <dt className="text-sm text-muted">Cobrado</dt>
                <dd className="text-lg font-semibold text-[#1e8449]">{money(todayRevenue.paid)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-sm text-muted">Por cobrar</dt>
                <dd className="text-lg font-semibold">{money(todayRevenue.pending)}</dd>
              </div>
            </dl>
            <Link href={`/clinica/${clinicId}/caja`} className="button button-quiet mt-4 w-fit">
              Ver caja
            </Link>
          </article>

          <article className="form-card">
            <h2 className="font-semibold">Accesos rápidos</h2>
            <ul className="mt-4 grid gap-2">
              {shortcuts.map((shortcut) => {
                const Icon = shortcut.icon;
                return (
                  <li key={shortcut.href}>
                    <Link
                      href={shortcut.href}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition hover:bg-[#f0fff4]"
                    >
                      <Icon size={16} className="text-[#2ecc71]" aria-hidden="true" />
                      {shortcut.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </article>
        </div>
      </section>
    </main>
  );
}
