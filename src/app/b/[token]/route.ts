import { NextResponse } from "next/server";

import { getReceiptDocument } from "@/lib/clinic/cash";
import { renderPdf } from "@/lib/clinic/pdf";
import { renderReceiptHtml } from "@/lib/clinic/receipt-html";
import { receiptNumber } from "@/lib/clinic/receipt-format";
import { resolveShareLink } from "@/lib/clinic/cash";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Descarga pública de una boleta por enlace.
 *
 * No pide sesión: el tutor abre este link desde WhatsApp y puede que no tenga
 * cuenta o no recuerde la contraseña. La autorización es el propio token, que
 * es largo, aleatorio y caduca; por eso no se puede enumerar.
 *
 * Se devuelve `attachment` y no `inline` a propósito: el pedido era que al
 * tocar el link el archivo se descargue, sin pasar por un visor que en el
 * móvil suele quedarse en una pestaña en blanco.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/b/[token]">,
) {
  const { token } = await params;

  const lookup = await resolveShareLink(token);

  if (lookup.kind === "missing") {
    // Mismo mensaje para token inválido y para inexistente: no se le dice a
    // quien prueba URLs cuál de las dos cosas falló.
    return new NextResponse(expiredPage("Este enlace no es válido."), {
      status: 404,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  if (lookup.kind === "expired") {
    return new NextResponse(
      expiredPage("Este enlace caducó. Pídele a la clínica que te envíe uno nuevo."),
      { status: 410, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }

  const receipt = await getReceiptDocument(lookup.clinicId, lookup.invoiceId);
  if (!receipt) {
    return new NextResponse(expiredPage("No encontramos esta boleta."), {
      status: 404,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  const pdf = await renderPdf({ html: renderReceiptHtml(receipt) });
  const filename = `boleta-${receiptNumber(receipt.series, receipt.number)}.pdf`;

  return new NextResponse(new Uint8Array(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      // Es un documento privado detrás de un token: no debe quedar en cachés
      // compartidas ni en el historial del navegador de un tercero.
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

/** Página mínima para un enlace roto, en vez de un error crudo del servidor. */
function expiredPage(message: string): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Boleta no disponible</title>
<style>
  body {
    margin: 0;
    min-height: 100vh;
    display: grid;
    place-items: center;
    background: #f6faf7;
    color: #203428;
    font-family: "Poppins", system-ui, -apple-system, sans-serif;
    padding: 24px;
  }
  .card {
    max-width: 380px;
    text-align: center;
    background: #ffffff;
    border-radius: 16px;
    padding: 36px 28px;
    box-shadow: 0 12px 32px rgba(20, 50, 35, 0.10);
  }
  h1 { margin: 0 0 8px; font-size: 18px; }
  p { margin: 0; font-size: 14px; line-height: 1.6; color: #6c7a89; }
  .dot {
    width: 44px; height: 44px; margin: 0 auto 16px;
    border-radius: 999px; background: #e8f8ee;
    display: grid; place-items: center;
    font-size: 20px;
  }
</style>
</head>
<body>
  <div class="card">
    <div class="dot">🐾</div>
    <h1>Boleta no disponible</h1>
    <p>${message}</p>
  </div>
</body>
</html>`;
}
