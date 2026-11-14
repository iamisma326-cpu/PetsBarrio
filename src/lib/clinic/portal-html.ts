import type { HistorialPortal } from "./portal";
import { edadLegible, etiquetaEntrada, filasDelPdf } from "./portal";

/**
 * HTML del historial clínico para el PDF y para el portal público.
 *
 * No reutiliza las clases de `globals.css` a propósito: el PDF se abre fuera
 * del sitio y el portal lo ve alguien que no tiene sesión. Con estilos propios
 * el documento sale igual en cualquier visor y no depende del tema de la app.
 *
 * Todo lo que viene de la base se escapa: el nombre de la mascota, el detalle
 * de una consulta y el nombre de la clínica son texto que alguien escribió.
 */

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fechaCorta(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function renderHistorialHtml(
  historial: HistorialPortal,
  opciones: { hoy?: string; incluirVolver?: boolean } = {},
): string {
  const hoy = opciones.hoy ?? new Date().toISOString().slice(0, 10);
  const edad = edadLegible(null, hoy);

  const filas = filasDelPdf(historial)
    .map(
      (fila) => `<tr>
        <td class="fecha">${esc(fila.fecha)}</td>
        <td class="tipo">${esc(fila.tipo)}</td>
        <td class="detalle">${esc(fila.detalle) || "<span class='mudo'>—</span>"}</td>
      </tr>`,
    )
    .join("");

  const vacunas = historial.vaccines
    .map(
      (v) => `<tr>
        <td>${esc(v.name)}</td>
        <td>${esc(fechaCorta(v.appliedAt))}</td>
        <td class="${v.overdue ? "vencida" : ""}">${esc(fechaCorta(v.nextDueAt))}${
          v.overdue ? " · vencida" : ""
        }</td>
      </tr>`,
    )
    .join("");

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="robots" content="noindex, nofollow" />
<title>Historial clínico · ${esc(historial.petName)}</title>
<style>
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #0f172a;
    margin: 0;
    padding: 28px;
    font-size: 12px;
    line-height: 1.5;
  }
  header { border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 18px; }
  h1 { font-size: 18px; margin: 0 0 2px; letter-spacing: -0.01em; }
  .sub { color: #64748b; font-size: 11px; margin: 0; }
  h2 {
    font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em;
    color: #475569; margin: 22px 0 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px;
  }
  .datos { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px 24px; }
  .dato { display: flex; gap: 6px; }
  .dato b { color: #475569; font-weight: 600; min-width: 92px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 5px 6px; border-bottom: 1px solid #eef2f7; vertical-align: top; }
  th { font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; }
  td.fecha { white-space: nowrap; color: #475569; width: 84px; }
  td.tipo { width: 34%; font-weight: 500; }
  .mudo { color: #cbd5e1; }
  .vencida { color: #b91c1c; font-weight: 600; }
  .vacio { color: #64748b; font-style: italic; padding: 10px 0; }
  footer { margin-top: 26px; padding-top: 10px; border-top: 1px solid #e2e8f0; color: #94a3b8; font-size: 10px; }
  @page { size: A4; margin: 12mm; }
</style>
</head>
<body>
<header>
  <h1>Historial clínico</h1>
  <p class="sub">${esc(historial.clinicName)}${
    historial.recordCode ? ` · ${esc(historial.recordCode)}` : ""
  }</p>
</header>

<div class="datos">
  <div class="dato"><b>Paciente</b><span>${esc(historial.petName)}</span></div>
  <div class="dato"><b>Tutor</b><span>${esc(historial.ownerName ?? "—")}</span></div>
  <div class="dato"><b>Especie</b><span>${esc(historial.species ?? "—")}</span></div>
  <div class="dato"><b>Raza</b><span>${esc(historial.breed ?? "—")}</span></div>
</div>

<h2>Vacunas</h2>
${
  historial.vaccines.length === 0
    ? `<p class="vacio">Sin vacunas registradas.</p>`
    : `<table>
        <thead><tr><th>Vacuna</th><th>Aplicada</th><th>Próxima dosis</th></tr></thead>
        <tbody>${vacunas}</tbody>
      </table>`
}

<h2>Atenciones</h2>
${
  historial.entries.length === 0
    ? `<p class="vacio">Sin atenciones registradas.</p>`
    : `<table>
        <thead><tr><th>Fecha</th><th>Motivo</th><th>Detalle</th></tr></thead>
        <tbody>${filas}</tbody>
      </table>`
}

<footer>
  Documento generado el ${esc(fechaCorta(hoy))} desde ${esc(historial.clinicName)}.
  ${edad ? "" : ""}
  Este historial recoge lo registrado por la clínica y no sustituye una evaluación presencial.
</footer>
</body>
</html>`;
}

/** Etiqueta legible del tipo de entrada, para usar en pantallas del portal. */
export { etiquetaEntrada };
