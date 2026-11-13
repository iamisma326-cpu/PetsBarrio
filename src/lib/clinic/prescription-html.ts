import type { PrescriptionDocument } from "./prescriptions";

/**
 * HTML autónomo de la receta para el PDF descargable.
 *
 * No reutiliza las clases de `globals.css` (`.prescription-print`) a
 * propósito: ese CSS vive en la app y oculta la navegación para Ctrl+P, pero
 * aquí se genera un archivo suelto que se abre fuera del sitio. Con estilos
 * propios el PDF sale igual en cualquier visor.
 *
 * Todo lo que viene de la base se escapa: el nombre de la clínica, la
 * indicación y hasta el medicamento son texto que alguien escribió.
 */

const SPECIES_LABELS: Record<string, string> = {
  dog: "Canino",
  cat: "Felino",
  bird: "Ave",
  rabbit: "Conejo",
  "guinea-pig": "Cuy",
  hamster: "Hámster",
  fish: "Pez",
  reptile: "Reptil",
  other: "Otra especie",
};

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDate(value: Date | string | null): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(`${value}T00:00:00`) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("es-PE", { day: "2-digit", month: "long", year: "numeric" });
}

export function renderPrescriptionHtml(doc: PrescriptionDocument): string {
  const species = SPECIES_LABELS[doc.pet.speciesCode] ?? doc.pet.speciesCode;

  const rows = doc.items
    .map(
      (item, index) => `
        <tr>
          <td class="num">${index + 1}</td>
          <td>
            <strong>${esc(item.medicationName)}</strong>${item.presentation ? ` <span class="muted">— ${esc(item.presentation)}</span>` : ""}
            ${item.notes ? `<div class="note">${esc(item.notes)}</div>` : ""}
          </td>
          <td>${esc(item.dose)}</td>
          <td>${esc(item.frequency)}</td>
          <td>${item.durationDays ? `${item.durationDays} días` : "—"}</td>
          <td>${esc(item.quantity ?? "—")}</td>
        </tr>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Receta — ${esc(doc.pet.name)}</title>
<style>
  @page { size: A4; margin: 16mm; }
  * { box-sizing: border-box; }
  body {
    font-family: "Helvetica Neue", Arial, sans-serif;
    color: #1f2a24;
    font-size: 11px;
    line-height: 1.5;
    margin: 0;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    border-bottom: 2px solid #2e9e5d;
    padding-bottom: 12px;
  }
  .clinic-name { font-size: 17px; font-weight: 700; margin: 0 0 4px; }
  .clinic-meta { margin: 0; color: #5c6b63; font-size: 10px; }
  .title-block { text-align: right; }
  .title { margin: 0; font-size: 12px; letter-spacing: 1.5px; font-weight: 700; color: #2e9e5d; }
  .code { margin: 4px 0 0; font-size: 10px; color: #5c6b63; }
  .patient {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    margin: 14px 0;
    padding: 12px;
    background: #f4f8f5;
    border-radius: 8px;
  }
  .label {
    margin: 0;
    font-size: 8px;
    text-transform: uppercase;
    letter-spacing: 0.8px;
    color: #6b7a72;
  }
  .value { margin: 2px 0 0; font-weight: 600; font-size: 11px; }
  .full { grid-column: 1 / -1; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th {
    text-align: left;
    font-size: 8px;
    text-transform: uppercase;
    letter-spacing: 0.7px;
    color: #6b7a72;
    border-bottom: 1px solid #d7e5dc;
    padding: 6px 6px;
  }
  td { padding: 7px 6px; border-bottom: 1px solid #eef4f0; vertical-align: top; }
  td.num { width: 22px; color: #8a978f; }
  .muted { color: #5c6b63; font-weight: 400; }
  .note { font-size: 9px; color: #5c6b63; margin-top: 2px; font-style: italic; }
  .instructions {
    margin-top: 14px;
    padding: 10px 12px;
    border-left: 3px solid #2e9e5d;
    background: #f7fbf8;
    font-size: 10px;
  }
  .footer {
    margin-top: 26px;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 20px;
  }
  .signature { border-top: 1px solid #9fb3a8; padding-top: 5px; min-width: 190px; text-align: center; }
  .signature strong { display: block; font-size: 10px; }
  .signature span { font-size: 9px; color: #5c6b63; }
  .legal { margin-top: 16px; font-size: 8px; color: #8a978f; text-align: center; }
</style>
</head>
<body>
  <header class="header">
    <div>
      <p class="clinic-name">${esc(doc.clinic.name)}</p>
      ${doc.clinic.legalName ? `<p class="clinic-meta">${esc(doc.clinic.legalName)}</p>` : ""}
      <p class="clinic-meta">${esc([doc.clinic.address, doc.clinic.district, doc.clinic.city].filter(Boolean).join(" · "))}</p>
      <p class="clinic-meta">${esc(
        [
          doc.clinic.ruc ? `RUC ${doc.clinic.ruc}` : null,
          doc.clinic.phone,
          doc.clinic.email,
        ]
          .filter(Boolean)
          .join(" · "),
      )}</p>
    </div>
    <div class="title-block">
      <p class="title">RECETA VETERINARIA</p>
      <p class="code">N.º ${esc(doc.id.slice(0, 8).toUpperCase())}</p>
      <p class="code">${esc(formatDate(doc.createdAt))}</p>
    </div>
  </header>

  <section class="patient">
    <div>
      <p class="label">Paciente</p>
      <p class="value">${esc(doc.pet.name)}</p>
    </div>
    <div>
      <p class="label">Especie</p>
      <p class="value">${esc(species)}</p>
    </div>
    <div>
      <p class="label">Tutor</p>
      <p class="value">${esc(doc.tutor.name ?? "—")}</p>
    </div>
    <div>
      <p class="label">Teléfono</p>
      <p class="value">${esc(doc.tutor.phone ?? "—")}</p>
    </div>
    ${
      doc.diagnosis
        ? `<div class="full">
      <p class="label">Diagnóstico</p>
      <p class="value">${esc(doc.diagnosis)}</p>
    </div>`
        : ""
    }
  </section>

  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Medicamento</th>
        <th>Dosis</th>
        <th>Frecuencia</th>
        <th>Duración</th>
        <th>Cantidad</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  ${doc.instructions ? `<div class="instructions"><strong>Indicaciones:</strong> ${esc(doc.instructions)}</div>` : ""}
  ${doc.validUntil ? `<p class="clinic-meta" style="margin-top:10px">Válida hasta ${esc(formatDate(doc.validUntil))}</p>` : ""}

  <footer class="footer">
    <div class="signature">
      <strong>${esc(doc.prescribedByName)}</strong>
      <span>${doc.licenseNumber ? `C.M.V.P. ${esc(doc.licenseNumber)}` : "Médico Veterinario"}</span>
    </div>
  </footer>

  <p class="legal">Documento generado por ${esc(doc.clinic.name)}. Prescripción válida solo para el paciente indicado.</p>
</body>
</html>`;
}
