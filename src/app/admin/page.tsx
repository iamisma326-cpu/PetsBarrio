import Link from "next/link";
import { Building2, CheckCircle2, Clock, Inbox, PawPrint, Users } from "lucide-react";

import { PLANES, money } from "@/lib/platform/admin";
import { estadisticasPlataforma, listSolicitudes } from "@/lib/platform/admin-server";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const [stats, solicitudes] = await Promise.all([estadisticasPlataforma(), listSolicitudes()]);
  const nuevas = solicitudes.filter((s) => s.status === "nueva").slice(0, 5);

  // Ingreso anual contratado: lo que de verdad entra si todos los activos
  // pagan su plan. Las clínicas sin plan no suman, y eso es un dato útil:
  // son clientes activos sin cobro asignado.
  const ingresoAnual = stats.planes.reduce((sum, p) => {
    const plan = PLANES.find((x) => x.code === p.plan);
    return sum + (plan ? plan.precioAnual * p.total : 0);
  }, 0);

  const sinPlan = stats.planes.filter((p) => !p.plan).reduce((s, p) => s + p.total, 0);

  return (
    <>
      <div className="ad-head">
        <h1 className="ad-title">Resumen</h1>
        <p className="ad-sub">Cómo va VetBarrio hoy.</p>
      </div>

      <div className="ad-kpis">
        <div className={`ad-kpi${stats.solicitudesNuevas > 0 ? " ad-kpi-accent" : ""}`}>
          <div className="ad-kpi-label">
            <Inbox size={14} aria-hidden="true" /> Solicitudes nuevas
          </div>
          <div className="ad-kpi-value">{stats.solicitudesNuevas}</div>
          <div className="ad-kpi-note">
            {stats.solicitudesNuevas > 0 ? "Esperan respuesta" : "Todo al día"}
          </div>
        </div>

        <div className="ad-kpi">
          <div className="ad-kpi-label">
            <Building2 size={14} aria-hidden="true" /> Clínicas activas
          </div>
          <div className="ad-kpi-value">{stats.clinicasActivas}</div>
          <div className="ad-kpi-note">
            de {stats.clinicasTotal} en total
            {sinPlan > 0 ? ` · ${sinPlan} sin plan asignado` : ""}
          </div>
        </div>

        <div className="ad-kpi">
          <div className="ad-kpi-label">
            <Clock size={14} aria-hidden="true" /> En revisión
          </div>
          <div className="ad-kpi-value">{stats.clinicasPendientes}</div>
          <div className="ad-kpi-note">Sin acceso al sistema</div>
        </div>

        <div className="ad-kpi">
          <div className="ad-kpi-label">
            <Users size={14} aria-hidden="true" /> Usuarios registrados
          </div>
          <div className="ad-kpi-value">{stats.usuarios}</div>
          <div className="ad-kpi-note">{stats.miembros} con acceso a una clínica</div>
        </div>

        <div className="ad-kpi ad-kpi-accent">
          <div className="ad-kpi-label">
            <CheckCircle2 size={14} aria-hidden="true" /> Ingreso anual contratado
          </div>
          <div className="ad-kpi-value">{money(ingresoAnual)}</div>
          <div className="ad-kpi-note">Suma de planes activos, sin IGV</div>
        </div>
      </div>

      <section className="ad-card">
        <h2 className="ad-card-title">Solicitudes por atender</h2>
        <p className="ad-card-sub">
          Lo último que llegó desde la landing. Se crean con el formulario de{" "}
          <Link href="/para-clinicas">/para-clinicas</Link> o por WhatsApp, cuando el
          interesado lo cuenta en el chat.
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
                    <td>
                      {new Intl.DateTimeFormat("es-PE", {
                        day: "2-digit",
                        month: "short",
                        timeZone: "America/Lima",
                      }).format(new Date(s.createdAt))}
                    </td>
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

      <section className="ad-card">
        <h2 className="ad-card-title">
          <PawPrint size={16} aria-hidden="true" style={{ verticalAlign: "-3px" }} /> Actividad
          de cuentas
        </h2>
        <p className="ad-card-sub">
          {stats.usuarios} personas guardaron su perfil. {stats.miembros} están vinculadas a
          una clínica como personal.
        </p>
        <p className="ad-kpi-note">
          Una cuenta sin perfil es alguien que se registró y no completó sus datos: no puede
          usar el sistema.
        </p>
      </section>
    </>
  );
}
