import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { formatSoles, PAYMENT_LABELS } from "@/lib/clinic/cash-format";
import { getReceiptDocument } from "@/lib/clinic/cash";
import {
  RECEIPT_STATUS_LABELS,
  receiptDateTime,
  receiptNumber,
  receiptQuantity,
  receiptTotals,
  receiptWatermark,
} from "@/lib/clinic/receipt-format";

export const dynamic = "force-dynamic";

/**
 * Boleta de venta imprimible.
 *
 * Es el documento que el cliente se lleva. Como va a existir fuera del
 * sistema, tiene que decir por sí solo en qué estado está: una boleta
 * pendiente o anulada no puede parecer cobrada. De ahí la marca de agua.
 */
export default async function ReceiptPage({
  params,
}: PageProps<"/clinica/[clinicId]/boletas/[invoiceId]">) {
  const { clinicId, invoiceId } = await params;
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) redirect("/clinica");
  // Los importes del negocio son del dueño; la recepción no imprime boletas.
  if (!canManageCash(access.role)) redirect(`/clinica/${clinicId}/caja`);

  const receipt = await getReceiptDocument(clinicId, invoiceId);
  if (!receipt) notFound();

  // Los totales se recalculan desde las líneas para que el papel cuadre con
  // lo que el cliente puede leer, aunque la cabecera se haya desincronizado.
  const totals = receiptTotals(receipt.lines, receipt.discountCents);
  const watermark = receiptWatermark(receipt.status);

  const statusColor =
    receipt.status === "paid" ? "#1e8449" : receipt.status === "void" ? "#c0392b" : "#b9770e";
  const statusBg =
    receipt.status === "paid" ? "#e8f8ee" : receipt.status === "void" ? "#fdecea" : "#fef5e7";

  const clinicLine = [receipt.clinic.address, receipt.clinic.district, receipt.clinic.city]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="prescription-page">
      <div className="prescription-toolbar">
        <Link className="prescription-back" href={`/clinica/${clinicId}/caja`}>
          <ArrowLeft aria-hidden="true" size={15} style={{ display: "inline", verticalAlign: "-2px" }} />{" "}
          Volver a la caja
        </Link>
        <span className="prescription-hint">Guarda como PDF o imprime con Ctrl/Cmd + P.</span>
        <PrintHint />
      </div>

      <article className="prescription-print" style={{ position: "relative", overflow: "hidden" }}>
        {watermark ? (
          // Va detrás del contenido y no se repite: una sola marca grande se
          // lee como estado del documento; repetida parece un error de impresión.
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              transform: "rotate(-28deg)",
              fontSize: "96px",
              fontWeight: 800,
              letterSpacing: "0.08em",
              color: receipt.status === "void" ? "rgba(192,57,43,0.10)" : "rgba(185,119,14,0.10)",
              pointerEvents: "none",
              userSelect: "none",
              zIndex: 0,
            }}
          >
            {watermark}
          </div>
        ) : null}

        <div style={{ position: "relative", zIndex: 1 }}>
          <header className="prescription-header">
            <div>
              <h1 style={{ margin: 0, fontSize: "17px", fontWeight: 700 }}>
                {receipt.clinic.name}
              </h1>
              {receipt.clinic.legalName ? (
                <p style={{ margin: "2px 0 0", fontSize: "11px", color: "#6c7a89" }}>
                  {receipt.clinic.legalName}
                </p>
              ) : null}
              {clinicLine ? (
                <p style={{ margin: "4px 0 0", fontSize: "11px", color: "#6c7a89" }}>{clinicLine}</p>
              ) : null}
              <p style={{ margin: "2px 0 0", fontSize: "11px", color: "#6c7a89" }}>
                {receipt.clinic.ruc ? `RUC ${receipt.clinic.ruc}` : null}
                {receipt.clinic.ruc && receipt.clinic.phone ? " · " : null}
                {receipt.clinic.phone ?? null}
              </p>
            </div>

            <div style={{ textAlign: "right", minWidth: "190px" }}>
              <p
                style={{
                  margin: 0,
                  fontSize: "11px",
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: "#6c7a89",
                }}
              >
                Boleta de venta
              </p>
              <p style={{ margin: "2px 0 0", fontSize: "17px", fontWeight: 700 }}>
                {receiptNumber(receipt.series, receipt.number)}
              </p>
              <p
                style={{
                  margin: "6px 0 0",
                  display: "inline-block",
                  padding: "2px 9px",
                  borderRadius: "999px",
                  fontSize: "10px",
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  color: statusColor,
                  background: statusBg,
                }}
              >
                {RECEIPT_STATUS_LABELS[receipt.status] ?? receipt.status.toUpperCase()}
              </p>
              <p style={{ margin: "6px 0 0", fontSize: "10.5px", color: "#6c7a89" }}>
                Emitida: {receiptDateTime(receipt.issuedAt)}
              </p>
              {receipt.paidAt ? (
                <p style={{ margin: "1px 0 0", fontSize: "10.5px", color: "#6c7a89" }}>
                  Pagada: {receiptDateTime(receipt.paidAt)}
                </p>
              ) : null}
            </div>
          </header>

          <section
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "10px 24px",
              margin: "14px 0 16px",
              fontSize: "11.5px",
            }}
          >
            <div>
              <p style={{ margin: 0, fontSize: "9.5px", letterSpacing: "0.1em", textTransform: "uppercase", color: "#6c7a89" }}>
                Señor(a)
              </p>
              <p style={{ margin: "1px 0 0", fontWeight: 600 }}>{receipt.ownerName ?? "—"}</p>
              {receipt.ownerPhone ? (
                <p style={{ margin: "1px 0 0", color: "#6c7a89" }}>{receipt.ownerPhone}</p>
              ) : null}
            </div>
            <div>
              <p style={{ margin: 0, fontSize: "9.5px", letterSpacing: "0.1em", textTransform: "uppercase", color: "#6c7a89" }}>
                Paciente
              </p>
              <p style={{ margin: "1px 0 0", fontWeight: 600 }}>{receipt.petName ?? "—"}</p>
            </div>
          </section>

          <table className="prescription-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "11.5px" }}>
            <thead>
              <tr style={{ background: "#f2f8f4" }}>
                <th style={{ textAlign: "left", padding: "7px 9px", borderBottom: "1px solid #cfe3d6" }}>
                  Descripción
                </th>
                <th style={{ textAlign: "center", padding: "7px 9px", borderBottom: "1px solid #cfe3d6", width: "60px" }}>
                  Cant.
                </th>
                <th style={{ textAlign: "right", padding: "7px 9px", borderBottom: "1px solid #cfe3d6", width: "90px" }}>
                  P. unit.
                </th>
                <th style={{ textAlign: "right", padding: "7px 9px", borderBottom: "1px solid #cfe3d6", width: "90px" }}>
                  Importe
                </th>
              </tr>
            </thead>
            <tbody>
              {receipt.lines.map((line) => (
                <tr key={line.id}>
                  <td style={{ padding: "6px 9px", borderBottom: "1px solid #eef3f0" }}>
                    {line.description}
                  </td>
                  <td style={{ padding: "6px 9px", borderBottom: "1px solid #eef3f0", textAlign: "center" }}>
                    {receiptQuantity(line.quantity)}
                  </td>
                  <td style={{ padding: "6px 9px", borderBottom: "1px solid #eef3f0", textAlign: "right" }}>
                    {formatSoles(line.unitPriceCents)}
                  </td>
                  <td style={{ padding: "6px 9px", borderBottom: "1px solid #eef3f0", textAlign: "right" }}>
                    {formatSoles(Math.round(line.unitPriceCents * line.quantity))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "12px" }}>
            <table style={{ fontSize: "11.5px", borderCollapse: "collapse", minWidth: "230px" }}>
              <tbody>
                <tr>
                  <td style={{ padding: "3px 9px", color: "#6c7a89" }}>Subtotal</td>
                  <td style={{ padding: "3px 9px", textAlign: "right" }}>{formatSoles(totals.subtotalCents)}</td>
                </tr>
                {totals.discountCents > 0 ? (
                  <tr>
                    <td style={{ padding: "3px 9px", color: "#6c7a89" }}>Descuento</td>
                    <td style={{ padding: "3px 9px", textAlign: "right" }}>
                      − {formatSoles(totals.discountCents)}
                    </td>
                  </tr>
                ) : null}
                <tr>
                  <td
                    style={{
                      padding: "7px 9px",
                      borderTop: "2px solid #2ecc71",
                      fontWeight: 700,
                      fontSize: "13px",
                    }}
                  >
                    Total
                  </td>
                  <td
                    style={{
                      padding: "7px 9px",
                      borderTop: "2px solid #2ecc71",
                      textAlign: "right",
                      fontWeight: 700,
                      fontSize: "13px",
                    }}
                  >
                    {formatSoles(totals.totalCents)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p style={{ margin: "10px 0 0", fontSize: "11px", color: "#6c7a89" }}>
            Medio de pago:{" "}
            <strong style={{ color: "#203428" }}>
              {receipt.paymentMethod
                ? (PAYMENT_LABELS[receipt.paymentMethod as keyof typeof PAYMENT_LABELS] ??
                  receipt.paymentMethod)
                : "—"}
            </strong>
          </p>

          {receipt.status === "void" ? (
            <p
              style={{
                margin: "10px 0 0",
                padding: "7px 10px",
                borderRadius: "7px",
                background: "#fdecea",
                color: "#c0392b",
                fontSize: "11px",
              }}
            >
              <strong>Comprobante anulado.</strong>{" "}
              {receipt.voidReason ? `Motivo: ${receipt.voidReason}` : "No válido como constancia de pago."}
            </p>
          ) : null}

          {receipt.status === "draft" ? (
            <p
              style={{
                margin: "10px 0 0",
                padding: "7px 10px",
                borderRadius: "7px",
                background: "#fef5e7",
                color: "#b9770e",
                fontSize: "11px",
              }}
            >
              <strong>Pendiente de pago.</strong> Este documento no acredita el pago hasta que se
              cobre en caja.
            </p>
          ) : null}

          <footer
            style={{
              marginTop: "22px",
              paddingTop: "10px",
              borderTop: "1px solid #e3ece7",
              display: "flex",
              justifyContent: "space-between",
              gap: "20px",
              fontSize: "10px",
              color: "#6c7a89",
            }}
          >
            <div>
              {receipt.issuedByName ? <p style={{ margin: 0 }}>Atendido por: {receipt.issuedByName}</p> : null}
              <p style={{ margin: "2px 0 0" }}>
                Documento interno sin valor tributario electrónico.
              </p>
            </div>
            <div style={{ textAlign: "right" }}>
              {receipt.clinic.email ? <p style={{ margin: 0 }}>{receipt.clinic.email}</p> : null}
              <p style={{ margin: "2px 0 0" }}>VetBarrio</p>
            </div>
          </footer>
        </div>
      </article>
    </div>
  );
}

/** Botón de impresión: es una acción del navegador, por eso va en cliente. */
function PrintHint() {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#1e8449", fontWeight: 600 }}>
      <Printer aria-hidden="true" size={15} />
      Listo para imprimir
    </span>
  );
}
