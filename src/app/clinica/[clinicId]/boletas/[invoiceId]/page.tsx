import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { getReceiptDocument } from "@/lib/clinic/cash";
import { renderReceiptHtml } from "@/lib/clinic/receipt-html";
import { receiptNumber } from "@/lib/clinic/receipt-format";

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

  const html = renderReceiptHtml(receipt);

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

      {/* El documento vive en `receipt-html.ts` y se reutiliza para el PDF
          que se manda por WhatsApp. Un iframe con `srcdoc` evita duplicar el
          marcado: aquí solo se muestra, no se redefine. */}
      <iframe
        className="prescription-print"
        srcDoc={html}
        title={`Boleta ${receiptNumber(receipt.series, receipt.number)}`}
        style={{ width: "100%", minHeight: "297mm", border: 0, padding: 0 }}
      />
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
