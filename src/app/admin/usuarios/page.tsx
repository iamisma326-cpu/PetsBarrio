import { ShieldCheck, UserRound, Users } from "lucide-react";

import { listUsuariosAdmin, estadisticasPlataforma } from "@/lib/platform/admin-server";

export const dynamic = "force-dynamic";

const fecha = new Intl.DateTimeFormat("es-PE", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "America/Lima",
});

export default async function AdminUsuariosPage() {
  const [usuarios, stats] = await Promise.all([listUsuariosAdmin(), estadisticasPlataforma()]);

  const conPerfil = usuarios.filter((u) => u.tienePerfil);
  const sinPerfil = usuarios.filter((u) => !u.tienePerfil);
  const personal = usuarios.filter((u) => u.esPersonalDeClinica);

  return (
    <>
      <div className="ad-head">
        <h1 className="ad-title">Usuarios</h1>
        <p className="ad-sub">
          Todas las cuentas creadas, tengan o no sus datos completos.
        </p>
      </div>

      <div className="ad-kpis">
        <div className="ad-kpi">
          <div className="ad-kpi-label">
            <Users size={14} aria-hidden="true" /> Cuentas creadas
          </div>
          <div className="ad-kpi-value">{stats.cuentas}</div>
          <div className="ad-kpi-note">Incluye registros sin completar</div>
        </div>

        <div className="ad-kpi">
          <div className="ad-kpi-label">
            <UserRound size={14} aria-hidden="true" /> Con datos completos
          </div>
          <div className="ad-kpi-value">{stats.usuarios}</div>
          <div className="ad-kpi-note">Guardaron su perfil</div>
        </div>

        <div className={`ad-kpi${stats.abandonados > 0 ? " ad-kpi-warn" : ""}`}>
          <div className="ad-kpi-label">
            <UserRound size={14} aria-hidden="true" /> Sin completar
          </div>
          <div className="ad-kpi-value">{stats.abandonados}</div>
          <div className="ad-kpi-note">
            {stats.abandonados > 0
              ? "Se registraron y no guardaron sus datos"
              : "Nadie quedó a medias"}
          </div>
        </div>

        <div className="ad-kpi">
          <div className="ad-kpi-label">
            <ShieldCheck size={14} aria-hidden="true" /> Personal de clínica
          </div>
          <div className="ad-kpi-value">{personal.length}</div>
          <div className="ad-kpi-note">{stats.miembros} miembros en total</div>
        </div>
      </div>

      <section className="ad-card">
        <h2 className="ad-card-title">Cuentas con datos completos</h2>
        <p className="ad-card-sub">
          Pueden usar el sistema. {conPerfil.length} de {usuarios.length} cuentas.
        </p>

        {conPerfil.length === 0 ? (
          <div className="ad-empty">Todavía no hay cuentas con perfil completo.</div>
        ) : (
          <div className="ad-table-scroll">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Correo</th>
                  <th>Nombre</th>
                  <th>Clínica</th>
                  <th>Rol</th>
                  <th>Creada</th>
                </tr>
              </thead>
              <tbody>
                {conPerfil.map((u) => (
                  <tr key={u.userId}>
                    <td className="ad-request-main">{u.email}</td>
                    <td>{u.nombre ?? "—"}</td>
                    <td>{u.clinicas.length > 0 ? u.clinicas.join(", ") : "—"}</td>
                    <td>
                      {u.esAdmin ? (
                        <span className="ad-tag ad-tag-admin">Administrador</span>
                      ) : u.esPersonalDeClinica ? (
                        <span className="ad-tag">Personal</span>
                      ) : (
                        <span className="ad-tag ad-tag-muted">Tutor</span>
                      )}
                    </td>
                    <td>{u.createdAt ? fecha.format(u.createdAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="ad-card">
        <h2 className="ad-card-title">Registros sin completar</h2>
        <p className="ad-card-sub">
          Crearon una cuenta pero nunca guardaron sus datos, así que no pueden entrar al
          sistema. Si reconoces un correo, avísale.
        </p>

        {sinPerfil.length === 0 ? (
          <div className="ad-empty">Todas las cuentas completaron sus datos.</div>
        ) : (
          <div className="ad-table-scroll">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Correo</th>
                  <th>Clínica</th>
                  <th>Creada</th>
                </tr>
              </thead>
              <tbody>
                {sinPerfil.map((u) => (
                  <tr key={u.userId}>
                    <td className="ad-request-main">{u.email}</td>
                    <td>{u.clinicas.length > 0 ? u.clinicas.join(", ") : "—"}</td>
                    <td>{u.createdAt ? fecha.format(u.createdAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
