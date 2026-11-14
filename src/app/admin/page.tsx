import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  Clock,
  Inbox,
  Stethoscope,
  Users,
  Wand2,
} from "lucide-react";

import { RegistrosChart } from "@/components/platform/registros-chart";
import { PLANES, money, porcentajeConversion, porcentajeConPerfil } from "@/lib/platform/admin";
import {
  estadisticasPlataforma,
  listSolicitudes,
  registrosPorMes,
  usoPorClinica,
} from "@/lib/platform/admin-server";

export const dynamic = "force-dynamic";

const fecha = new Intl.DateTimeFormat("es-PE", {
  day: "2-digit",
  month: "short",
  timeZone: "America/Lima",
});

export default async function AdminHomePage() {
  const [stats, solicitudes, uso, porMes] = await Promise.all([
    estadisticasPlataforma(),
    listSolicitudes(),
    usoPorClinica(),
    registrosPorMes(),
  ]);

  const nuevas = solicitudes.filter((s) => s.status === "nueva").slice(0, 5);

  // Ingreso anual contratado: lo que de verdad entra si todos los activos
  // pagan su plan. Las clínicas sin plan no suman, y eso es un dato útil:
  // son clientes activos sin cobro asignado.
  const ingresoAnual = stats.planes.reduce((sum, p) => {
    const plan = PLANES.find((x) => x.code === p.plan);
    return sum + (plan ? plan.precioAnual * p.total : 0);
  }, 0);

  const sinPlan = stats.planes.filter((p) => !p.plan).reduce((s, p) => s + p.total, 0);

  // Conversión comercial: de cada solicitud que llegó, cuántas son clínica.
  const conversion = porcentajeConversion(stats.solicitudesTotal, stats.solicitudesAprobadas);

  const consultasTotales = uso.reduce((s, c) => s + c.consultas, 0);
  const citasTotales = uso.reduce((s, c) => s + c.citas, 0);
  const pacientesTotales = uso.reduce((s, c) => s + c.pacientes, 0);

  // El porcentaje de cuentas que terminaron el registro. Si baja, el alta
  // está perdiendo gente.
  const pctConDatos = porcentajeConPerfil(stats.cuentas, stats.usuarios);

  return (
    <>
      <div className="ad-head">
        <h1 className="ad-title">Resumen</h1>
        <p className="ad-sub">Cómo va VetBarrio hoy.</p>
      </div>

      <div className="ad-kpis">
        <div className={`ad-kpi${stats.solicitudesNuevas > 0 ? " ad-kpi-accent" : ""}`}>
          <div className="ad-kpi-label">
            <span className="ad-kpi-ico"><Inbox size={13} aria-hidden="true" /></span> Solicitudes nuevas
          </div>
          <div className="ad-kpi-value">{stats.solicitudesNuevas}</div>
          <div className="ad-kpi-note">
            {stats.solicitudesNuevas > 0 ? "Esperan respuesta" : "Todo al día"}
          </div>
        </div>

        <div className="ad-kpi">
          <div className="ad-kpi-label">
            <span className="ad-kpi-ico"><Building2 size={13} aria-hidden="true" /></span> Clínicas usando el sistema
          </div>
          <div className="ad-kpi-value">{stats.clinicasActivas}</div>
          <div className="ad-kpi-note">
            de {stats.clinicasTotal} en total
            {sinPlan > 0 ? ` · ${sinPlan} sin plan asignado` : ""}
          </div>
        </div>

        <div className="ad-kpi">
          <div className="ad-kpi-label">
            <span className="ad-kpi-ico"><Clock size={13} aria-hidden="true" /></span> Sin acceso
          </div>
          <div className="ad-kpi-value">{stats.clinicasPendientes + stats.clinicasSuspendidas}</div>
          <div className="ad-kpi-note">
            {stats.clinicasPendientes} en revisión · {stats.clinicasSuspendidas} suspendidas
          </div>
        </div>

        <div className="ad-kpi">
          <div className="ad-kpi-label">
            <span className="ad-kpi-ico"><Users size={13} aria-hidden="true" /></span> Cuentas creadas
          </div>
          <div className="ad-kpi-value">{stats.cuentas}</div>
          <div className="ad-kpi-note">
            {stats.usuarios} con datos completos · {stats.abandonados} a medias
          </div>
        </div>

        <div className="ad-kpi ad-kpi-accent">
          <div className="ad-kpi-label">
            <span className="ad-kpi-ico"><CheckCircle2 size={13} aria-hidden="true" /></span> Ingreso anual contratado
          </div>
          <div className="ad-kpi-value">{money(ingresoAnual)}</div>
          <div className="ad-kpi-note">Suma de planes activos, sin IGV</div>
        </div>
      </div>

      {/* ── Embudo de registro ───────────────────────────────────── */}
      <section className="ad-card">
        <h2 className="ad-card-title">Embudo de registro</h2>
        <p className="ad-card-sub">
          Cuántas de las cuentas creadas llegan a tener datos completos. Una cuenta sin
          perfil no puede usar el sistema.
        </p>

        <div className="ad-split" role="img" aria-label={`${pctConDatos}% con datos completos`}>
          <div className="ad-split-fill" style={{ width: `${pctConDatos}%` }} />
          <div className="ad-split-rest" style={{ width: `${100 - pctConDatos}%` }} />
        </div>
        <div className="ad-split-legend">
          <span className="lg-ok">
            {stats.usuarios} con datos completos ({pctConDatos}%)
          </span>
          <span className="lg-warn">
            {stats.abandonados} se registraron y no completaron (
            {100 - pctConDatos}%)
          </span>
        </div>

        <p className="ad-kpi-note" style={{ marginTop: 12 }}>
          <Link href="/admin/usuarios">Ver el detalle de usuarios</Link>
        </p>
      </section>

      {/* ── Registros por mes ────────────────────────────────────── */}
      <section className="ad-card">
        <h2 className="ad-card-title">Registros por mes</h2>
        <p className="ad-card-sub">
          Altas de los últimos doce meses. Los meses sin movimiento también aparecen: si se
          saltaran, dos puntos separados por un hueco parecerían consecutivos.
        </p>
        <RegistrosChart datos={porMes} />
      </section>

      {/* ── Uso real del sistema ─────────────────────────────────── */}
      <section className="ad-card">
        <h2 className="ad-card-title">
          <span className="ad-kpi-ico"><Stethoscope size={15} aria-hidden="true" /></span> Uso
          real del sistema
        </h2>
        <p className="ad-card-sub">
          Lo que hay registrado dentro de las clínicas. Un plan activo sin consultas es una
          cuenta que se está pagando y no se está usando.
        </p>

        <div className="ad-inline-stats">
          <div>
            <strong>{consultasTotales}</strong>
            <span>consultas registradas</span>
          </div>
          <div>
            <strong>{citasTotales}</strong>
            <span>citas agendadas</span>
          </div>
          <div>
            <strong>{pacientesTotales}</strong>
            <span>mascotas en clínicas</span>
          </div>
        </div>

        {uso.length === 0 ? (
          <div className="ad-empty">Todavía no hay clínicas.</div>
        ) : (
          <div className="ad-table-scroll">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Clínica</th>
                  <th>Estado</th>
                  <th>Personal</th>
                  <th>Mascotas</th>
                  <th>Consultas</th>
                  <th>Citas</th>
                  <th>Última consulta</th>
                </tr>
              </thead>
              <tbody>
                {uso.map((c) => (
                  <tr key={c.id}>
                    <td className="ad-request-main">{c.name}</td>
                    <td>
                      <span
                        className={`ad-tag${c.status === "active" ? "" : " ad-tag-muted"}`}
                      >
                        {c.status === "active"
                          ? "Activa"
                          : c.status === "pending"
                            ? "En revisión"
                            : "Suspendida"}
                      </span>
                    </td>
                    <td>{c.miembros}</td>
                    <td>{c.pacientes}</td>
                    <td>{c.consultas}</td>
                    <td>{c.citas}</td>
                    <td>
                      {c.ultimaConsulta ? fecha.format(new Date(c.ultimaConsulta)) : "Nunca"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── Conversión comercial ─────────────────────────────────── */}
      <section className="ad-card">
        <h2 className="ad-card-title">
          <span className="ad-kpi-ico"><Wand2 size={15} aria-hidden="true" /></span> Conversión
          de solicitudes
        </h2>
        <p className="ad-card-sub">
          {stats.solicitudesTotal === 0
            ? "Todavía no llegó ninguna solicitud desde /para-clinicas."
            : `${stats.solicitudesTotal} solicitudes recibidas · ${stats.solicitudesAprobadas} aprobadas · ${stats.solicitudesRechazadas} rechazadas.`}
        </p>

        {conversion !== null ? (
          <>
            <div className="ad-split" role="img" aria-label={`${conversion}% aprobadas`}>
              <div className="ad-split-fill" style={{ width: `${conversion}%` }} />
              <div className="ad-split-rest" style={{ width: `${100 - conversion}%` }} />
            </div>
            <div className="ad-split-legend">
              <span className="lg-ok">{conversion}% se convirtió en clínica</span>
            </div>
          </>
        ) : null}
      </section>

      <section className="ad-card">
        <h2 className="ad-card-title">Solicitudes por atender</h2>
        <p className="ad-card-sub">
          Lo último que llegó desde <Link href="/para-clinicas">/para-clinicas</Link> o por
          WhatsApp.
        </p>

        {nuevas.length === 0 ? (
          <div className="ad-empty">
            No hay solicitudes nuevas. Cuando alguien pida acceso, aparece aquí.
          </div>
        ) : (
          <div className="ad-table-scroll">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Clínica</th>
                  <th>Contacto</th>
                  <th>Ciudad</th>
                  <th>Recibida</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {nuevas.map((s) => (
                  <tr key={s.id}>
                    <td className="ad-request-main">{s.clinicName}</td>
                    <td>
                      {s.contactName}
                      <div className="ad-request-meta">{s.phone}</div>
                    </td>
                    <td>{s.city ?? "—"}</td>
                    <td>{fecha.format(new Date(s.createdAt))}</td>
                    <td>
                      <Link className="ad-btn ad-btn-neutral" href="/admin/solicitudes">
                        Revisar
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="ad-card">
        <h2 className="ad-card-title">Distribución por plan</h2>
        <p className="ad-card-sub">
          Clínicas activas. Las que aparecen sin plan están usando el sistema sin cobro
          asignado: conviene revisarlas.
        </p>

        <div className="ad-table-scroll">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Plan</th>
                <th>Clínicas</th>
                <th>Precio anual</th>
                <th>Ingreso anual</th>
              </tr>
            </thead>
            <tbody>
              {PLANES.map((plan) => {
                const total = stats.planes
                  .filter((p) => p.plan === plan.code)
                  .reduce((s, p) => s + p.total, 0);
                return (
                  <tr key={plan.code}>
                    <td className="ad-request-main">{plan.nombre}</td>
                    <td>{total}</td>
                    <td>{money(plan.precioAnual)}</td>
                    <td>{money(plan.precioAnual * total)}</td>
                  </tr>
                );
              })}
              {sinPlan > 0 ? (
                <tr>
                  <td className="ad-request-main">Sin plan</td>
                  <td>{sinPlan}</td>
                  <td>—</td>
                  <td>{money(0)}</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
