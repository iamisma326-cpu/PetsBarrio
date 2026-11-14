import type { MesRegistros } from "@/lib/platform/admin-server";

/**
 * Barras de altas por mes, dibujadas con divs y no con una librería.
 *
 * Son doce barras: una dependencia de gráficas pesaría más que el panel entero
 * y obligaría a que el componente sea de cliente. Así se renderiza en el
 * servidor y no añade JavaScript al navegador.
 *
 * El máximo se calcula sobre las dos series juntas para que las barras de
 * "cuentas" y "perfiles" sean comparables entre sí.
 */
export function RegistrosChart({ datos }: { datos: MesRegistros[] }) {
  const maximo = Math.max(1, ...datos.map((d) => Math.max(d.cuentas, d.perfiles)));

  if (datos.every((d) => d.cuentas === 0)) {
    return (
      <div className="ad-empty">
        Todavía no hay registros. Cuando alguien cree una cuenta, aparecerá aquí.
      </div>
    );
  }

  return (
    <div className="ad-chart">
      <div className="ad-chart-legend">
        <span className="lg-ok">Cuentas creadas</span>
        <span className="lg-alt">Perfiles completos</span>
      </div>

      <div className="ad-chart-plot" role="img" aria-label="Registros por mes">
        {datos.map((d) => (
          <div className="ad-chart-col" key={d.mes}>
            <div className="ad-chart-bars">
              <div
                className="ad-chart-bar ad-chart-bar-cuentas"
                style={{ height: `${(d.cuentas / maximo) * 100}%` }}
                title={`${d.etiqueta}: ${d.cuentas} cuenta${d.cuentas === 1 ? "" : "s"}`}
              >
                {d.cuentas > 0 ? <span>{d.cuentas}</span> : null}
              </div>
              <div
                className="ad-chart-bar ad-chart-bar-perfiles"
                style={{ height: `${(d.perfiles / maximo) * 100}%` }}
                title={`${d.etiqueta}: ${d.perfiles} perfil${d.perfiles === 1 ? "" : "es"}`}
              >
                {d.perfiles > 0 ? <span>{d.perfiles}</span> : null}
              </div>
            </div>
            <div className="ad-chart-label">{d.etiqueta}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
