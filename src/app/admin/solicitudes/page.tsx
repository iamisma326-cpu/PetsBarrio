import { Inbox } from "lucide-react";

import { RequestRow } from "@/components/platform/request-row";
import { REQUEST_STATUS_LABEL, type RequestStatus } from "@/lib/platform/admin";
import { listSolicitudes } from "@/lib/platform/admin-server";

export const dynamic = "force-dynamic";

const ORDEN: RequestStatus[] = ["nueva", "aprobada", "rechazada"];

export default async function AdminSolicitudesPage() {
  const solicitudes = await listSolicitudes();
  const nuevas = solicitudes.filter((s) => s.status === "nueva");
  const revisadas = solicitudes.filter((s) => s.status !== "nueva");

  return (
    <>
      <div className="ad-head">
        <h1 className="ad-title">Solicitudes</h1>
        <p className="ad-sub">
          {solicitudes.length === 0
            ? "Todavía no hay solicitudes."
            : `${solicitudes.length} en total · ${nuevas.length} sin revisar.`}
        </p>
      </div>

      <section className="ad-card">
        <h2 className="ad-card-title">
          <span className="ad-kpi-ico"><Inbox size={15} aria-hidden="true" /></span> Por revisar
        </h2>
        <p className="ad-card-sub">
          Aprobar crea la clínica con acceso inmediato. Rechazar no borra la solicitud: queda
          registrada para no repetir la conversación con la misma persona.
        </p>

        {nuevas.length === 0 ? (
          <div className="ad-empty">Nada pendiente. Todo revisado.</div>
        ) : (
          <div className="ad-table-scroll">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Clínica</th>
                  <th>Contacto</th>
                  <th>Vets</th>
                  <th>Recibida</th>
                  <th>Estado</th>
                  <th>Decisión</th>
                </tr>
              </thead>
              <tbody>
                {nuevas.map((s) => (
                  <RequestRow key={s.id} solicitud={s} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="ad-card">
        <h2 className="ad-card-title">Historial</h2>
        <p className="ad-card-sub">
          Solicitudes ya revisadas, de la más reciente a la más antigua.
        </p>

        {revisadas.length === 0 ? (
          <div className="ad-empty">Aún no has revisado ninguna solicitud.</div>
        ) : (
          <div className="ad-table-scroll">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Clínica</th>
                  <th>Contacto</th>
                  <th>Vets</th>
                  <th>Recibida</th>
                  <th>Estado</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {revisadas.map((s) => (
                  <RequestRow key={s.id} solicitud={s} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="ad-kpi-note">
        Estados posibles: {ORDEN.map((e) => REQUEST_STATUS_LABEL[e]).join(" · ")}.
      </p>
    </>
  );
}