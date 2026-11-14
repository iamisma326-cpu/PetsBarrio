import { Building2 } from "lucide-react";

import { ClinicRow } from "@/components/platform/clinic-row";
import type { ClinicStatus } from "@/lib/platform/admin";
import { listClinicasAdmin } from "@/lib/platform/admin-server";

export const dynamic = "force-dynamic";

export default async function AdminClinicasPage() {
  const clinicas = await listClinicasAdmin();

  return (
    <>
      <div className="ad-head">
        <h1 className="ad-title">Clínicas</h1>
        <p className="ad-sub">
          {clinicas.length === 0
            ? "Todavía no hay clínicas en la plataforma."
            : `${clinicas.length} clínica${clinicas.length === 1 ? "" : "s"} registrada${clinicas.length === 1 ? "" : "s"}.`}
        </p>
      </div>

      <section className="ad-card">
        <h2 className="ad-card-title">
          <span className="ad-kpi-ico"><Building2 size={15} aria-hidden="true" /></span> Todos los
          clientes
        </h2>
        <p className="ad-card-sub">
          Suspender corta el acceso pero conserva todos los datos: al reactivar, la clínica
          vuelve tal como estaba. La demo también aparece aquí.
        </p>

        {clinicas.length === 0 ? (
          <div className="ad-empty">
            Cuando apruebes una solicitud, la clínica aparecerá en esta lista.
          </div>
        ) : (
          <div className="ad-table-scroll">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Clínica</th>
                  <th>Estado</th>
                  <th>Plan</th>
                  <th>Alta</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {clinicas.map((c) => (
                  <ClinicRow
                    key={c.id}
                    clinica={{
                      id: c.id,
                      slug: c.slug,
                      name: c.name,
                      status: c.status as ClinicStatus,
                      plan: c.plan,
                      createdAt: c.createdAt.toISOString(),
                    }}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
