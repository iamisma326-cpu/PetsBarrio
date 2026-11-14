import { ShieldCheck, UserRound, Users } from "lucide-react";

import { RegistrosChart } from "@/components/platform/registros-chart";
import { UsuariosTable } from "@/components/platform/usuarios-table";
import {
  estadisticasPlataforma,
  listUsuariosAdmin,
  registrosPorMes,
} from "@/lib/platform/admin-server";

export const dynamic = "force-dynamic";

export default async function AdminUsuariosPage() {
  const [usuarios, stats, porMes] = await Promise.all([
    listUsuariosAdmin(),
    estadisticasPlataforma(),
    registrosPorMes(),
  ]);

  const personal = usuarios.filter((u) => u.esPersonalDeClinica);

  return (
    <>
      <div className="ad-head">
        <h1 className="ad-title">Usuarios</h1>
        <p className="ad-sub">Todas las cuentas creadas, tengan o no sus datos completos.</p>
      </div>

      <div className="ad-kpis">
        <div className="ad-kpi">
          <div className="ad-kpi-label">
            <span className="ad-kpi-ico"><Users size={13} aria-hidden="true" /></span> Cuentas creadas
          </div>
          <div className="ad-kpi-value">{stats.cuentas}</div>
          <div className="ad-kpi-note">Incluye registros sin completar</div>
        </div>

        <div className="ad-kpi">
          <div className="ad-kpi-label">
            <span className="ad-kpi-ico"><UserRound size={13} aria-hidden="true" /></span> Con datos completos
          </div>
          <div className="ad-kpi-value">{stats.usuarios}</div>
          <div className="ad-kpi-note">Guardaron su perfil</div>
        </div>

        <div className={`ad-kpi${stats.abandonados > 0 ? " ad-kpi-warn" : ""}`}>
          <div className="ad-kpi-label">
            <span className="ad-kpi-ico"><UserRound size={13} aria-hidden="true" /></span> Sin completar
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
            <span className="ad-kpi-ico"><ShieldCheck size={13} aria-hidden="true" /></span> Personal de clínica
          </div>
          <div className="ad-kpi-value">{personal.length}</div>
          <div className="ad-kpi-note">{stats.miembros} miembros en total</div>
        </div>
      </div>

      <section className="ad-card">
        <h2 className="ad-card-title">Registros por mes</h2>
        <p className="ad-card-sub">
          Cuántas cuentas se crearon cada mes y cuántas terminaron de llenar sus datos. La
          distancia entre las dos barras es gente que se quedó a medio camino.
        </p>
        <RegistrosChart datos={porMes} />
      </section>

      <section className="ad-card">
        <h2 className="ad-card-title">Todas las cuentas</h2>
        <p className="ad-card-sub">
          Busca por correo, nombre o clínica, y filtra por tipo de cuenta.
        </p>
        <UsuariosTable usuarios={usuarios} />
      </section>
    </>
  );
}
