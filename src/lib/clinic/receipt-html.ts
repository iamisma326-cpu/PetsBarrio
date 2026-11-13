import type { ReceiptDocument } from "./cash";
import { formatSoles, PAYMENT_LABELS } from "./cash-format";
import {
  RECEIPT_STATUS_LABELS,
  receiptDateTime,
  receiptNumber,
  receiptQuantity,
  receiptTotals,
  receiptWatermark,
} from "./receipt-format";

/**
 * HTML del documento de boleta.
 *
 * Vive aquí y no en la página porque el mismo documento se sirve de dos
 * formas: la vista imprimible y el PDF que se manda por WhatsApp. Tener dos
 * copias del marcado garantiza que un día se vean distintas.
 *
 * Se usan estilos en línea y no clases de Tailwind: el PDF se genera en un
 * Chromium aparte que no carga la hoja de estilos de la app.
 */

const esc = (value: string | null | undefined): string =>
  (value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * Marca de agua de fondo.
 *
 * Una sola, grande y diagonal. Repetida parecería un error de impresión en
 * vez de un estado del documento.
 */
function watermarkMarkup(status: string): string {
  const watermark = receiptWatermark(status);
  if (!watermark) return "";
  const color = status === "void" ? "rgba(192,57,43,0.10)" : "rgba(185,119,14,0.10)";
  return `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;transform:rotate(-28deg);font-size:96px;font-weight:800;letter-spacing:0.08em;color:${color};pointer-events:none;user-select:none;z-index:0;">${watermark}</div>`;
}

export function renderReceiptHtml(receipt: ReceiptDocument): string {
  // Los totales se recalculan desde las líneas para que el papel cuadre con
  // lo que el cliente puede leer, aunque la cabecera se haya desincronizado.
  const totals = receiptTotals(receipt.lines, receipt.discountCents);
  const statusColor =
    receipt.status === "paid" ? "#1e8449" : receipt.status === "void" ? "#c0392b" : "#b9770e";
  const statusBg =
    receipt.status === "paid" ? "#e8f8ee" : receipt.status === "void" ? "#fdecea" : "#fef5e7";

  const clinicLine = [receipt.clinic.address, receipt.clinic.district, receipt.clinic.city]
    .filter(Boolean)
    .join(", ");

  const rows = receipt.lines
    .map(
      (line) => `<tr>
        <td style="padding:6px 9px;border-bottom:1px solid #eef3f0;">${esc(line.description)}</td>
        <td style="padding:6px 9px;border-bottom:1px solid #eef3f0;text-align:center;">${receiptQuantity(line.quantity)}</td>
        <td style="padding:6px 9px;border-bottom:1px solid #eef3f0;text-align:right;">${formatSoles(line.unitPriceCents)}</td>
        <td style="padding:6px 9px;border-bottom:1px solid #eef3f0;text-align:right;">${formatSoles(Math.round(line.unitPriceCents * line.quantity))}</td>
      </tr>`,
    )
    .join("");

  const discountRow =
    totals.discountCents > 0
      ? `<tr>
          <td style="padding:3px 9px;color:#6c7a89;">Descuento</td>
          <td style="padding:3px 9px;text-align:right;">− ${formatSoles(totals.discountCents)}</td>
        </tr>`
      : "";

  const voidNotice =
    receipt.status === "void"
      ? `<p style="margin:10px 0 0;padding:7px 10px;border-radius:7px;background:#fdecea;color:#c0392b;font-size:11px;">
          <strong>Comprobante anulado.</strong> ${esc(receipt.voidReason ?? "No válido como constancia de pago.")}
        </p>`
      : "";

  const pendingNotice =
    receipt.status === "draft"
      ? `<p style="margin:10px 0 0;padding:7px 10px;border-radius:7px;background:#fef5e7;color:#b9770e;font-size:11px;">
          <strong>Pendiente de pago.</strong> Este documento no acredita el pago hasta que se cobre en caja.
        </p>`
      : "";

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Boleta ${receiptNumber(receipt.series, receipt.number)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    color: #203428;
    font-family: "Poppins", "Open Sans", system-ui, -apple-system, sans-serif;
    font-size: 11.5px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
</style>
</head>
<body>
<div style="position:relative;overflow:hidden;">
  ${watermarkMarkup(receipt.status)}
  <div style="position:relative;z-index:1;">
    <header style="display:flex;justify-content:space-between;gap:2rem;padding-bottom:12px;border-bottom:2px solid #2ecc71;">
      <div>
        <h1 style="margin:0;font-size:17px;font-weight:700;">${esc(receipt.clinic.name)}</h1>
        ${receipt.clinic.legalName ? `<p style="margin:2px 0 0;font-size:11px;color:#6c7a89;">${esc(receipt.clinic.legalName)}</p>` : ""}
        ${clinicLine ? `<p style="margin:4px 0 0;font-size:11px;color:#6c7a89;">${esc(clinicLine)}</p>` : ""}
        <p style="margin:2px 0 0;font-size:11px;color:#6c7a89;">
          ${receipt.clinic.ruc ? `RUC ${esc(receipt.clinic.ruc)}` : ""}${receipt.clinic.ruc && receipt.clinic.phone ? " · " : ""}${esc(receipt.clinic.phone ?? "")}
        </p>
      </div>
      <div style="text-align:right;min-width:190px;">
        <p style="margin:0;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#6c7a89;">Boleta de venta</p>
        <p style="margin:2px 0 0;font-size:17px;font-weight:700;">${receiptNumber(receipt.series, receipt.number)}</p>
        <p style="margin:6px 0 0;display:inline-block;padding:2px 9px;border-radius:999px;font-size:10px;font-weight:700;letter-spacing:0.06em;color:${statusColor};background:${statusBg};">
          ${esc(RECEIPT_STATUS_LABELS[receipt.status] ?? receipt.status.toUpperCase())}
        </p>
        <p style="margin:6px 0 0;font-size:10.5px;color:#6c7a89;">Emitida: ${receiptDateTime(receipt.issuedAt)}</p>
        ${receipt.paidAt ? `<p style="margin:1px 0 0;font-size:10.5px;color:#6c7a89;">Pagada: ${receiptDateTime(receipt.paidAt)}</p>` : ""}
      </div>
    </header>

    <section style="display:flex;gap:24px;margin:14px 0 16px;font-size:11.5px;">
      <div style="flex:1;">
        <p style="margin:0;font-size:9.5px;letter-spacing:0.1em;text-transform:uppercase;color:#6c7a89;">Señor(a)</p>
        <p style="margin:1px 0 0;font-weight:600;">${esc(receipt.ownerName ?? "—")}</p>
        ${receipt.ownerPhone ? `<p style="margin:1px 0 0;color:#6c7a89;">${esc(receipt.ownerPhone)}</p>` : ""}
      </div>
      <div style="flex:1;">
        <p style="margin:0;font-size:9.5px;letter-spacing:0.1em;text-transform:uppercase;color:#6c7a89;">Paciente</p>
        <p style="margin:1px 0 0;font-weight:600;">${esc(receipt.petName ?? "—")}</p>
      </div>
    </section>

    <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
      <thead>
        <tr style="background:#f2f8f4;">
          <th style="text-align:left;padding:7px 9px;border-bottom:1px solid #cfe3d6;">Descripción</th>
          <th style="text-align:center;padding:7px 9px;border-bottom:1px solid #cfe3d6;width:60px;">Cant.</th>
          <th style="text-align:right;padding:7px 9px;border-bottom:1px solid #cfe3d6;width:90px;">P. unit.</th>
          <th style="text-align:right;padding:7px 9px;border-bottom:1px solid #cfe3d6;width:90px;">Importe</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>

    <div style="display:flex;justify-content:flex-end;margin-top:12px;">
      <table style="font-size:11.5px;border-collapse:collapse;min-width:230px;">
        <tbody>
          <tr>
            <td style="padding:3px 9px;color:#6c7a89;">Subtotal</td>
            <td style="padding:3px 9px;text-align:right;">${formatSoles(totals.subtotalCents)}</td>
          </tr>
          ${discountRow}
          <tr>
            <td style="padding:7px 9px;border-top:2px solid #2ecc71;font-weight:700;font-size:13px;">Total</td>
            <td style="padding:7px 9px;border-top:2px solid #2ecc71;text-align:right;font-weight:700;font-size:13px;">${formatSoles(totals.totalCents)}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <p style="margin:10px 0 0;font-size:11px;color:#6c7a89;">
      Medio de pago: <strong style="color:#203428;">${
        receipt.paymentMethod
          ? esc(PAYMENT_LABELS[receipt.paymentMethod as keyof typeof PAYMENT_LABELS] ?? receipt.paymentMethod)
          : "—"
      }</strong>
    </p>

    ${voidNotice}
    ${pendingNotice}

    <footer style="margin-top:22px;padding-top:10px;border-top:1px solid #e3ece7;display:flex;justify-content:space-between;gap:20px;font-size:10px;color:#6c7a89;">
      <div>
        ${receipt.issuedByName ? `<p style="margin:0;">Atendido por: ${esc(receipt.issuedByName)}</p>` : ""}
        <p style="margin:2px 0 0;">Documento interno sin valor tributario electrónico.</p>
      </div>
      <div style="text-align:right;">
        ${receipt.clinic.email ? `<p style="margin:0;">${esc(receipt.clinic.email)}</p>` : ""}
        <p style="margin:2px 0 0;">VetBarrio</p>
      </div>
    </footer>
  </div>
</div>
</body>
</html>`;
}
