import { NextResponse } from "next/server";

import { renderPdf } from "@/lib/clinic/pdf";
import { renderPrescriptionHtml } from "@/lib/clinic/prescription-html";
import { resolvePrescriptionShareLink } from "@/lib/clinic/prescription-share";
import { getPrescriptionDocument } from "@/lib/clinic/prescriptions";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Descarga pública de una receta por enlace.
 *
 * Sin sesión: el tutor la abre desde WhatsApp y puede no tener cuenta. La
 * autorización es el token, largo, aleatorio y con caducidad, así que no se
 * puede enumerar.
 *
 * Se entrega como `attachment` por la misma razón que la boleta: en el móvil
 * un visor en línea suele quedarse en una pestaña en blanco, y el PDF
 * descargado sí se puede reenviar al médico o guardar.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/r/[token]">,
) {
  const { token } = await params;

  const lookup = await resolvePrescriptionShareLink(token);

  if (lookup.kind === "missing") {
    // Mismo texto para token inválido e inexistente: no se le dice a quien
    // prueba URLs cuál de los dos falló.
    return new NextResponse(notAvailablePage("Este enlace no es válido."), {
      status: 404,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  if (lookup.kind === "expired") {
    return new NextResponse(
      notAvailablePage("Este enlace caducó. Pídele a la clínica que te envíe uno nuevo."),
      { status: 410, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }

  const doc = await getPrescriptionDocument(lookup.clinicId, lookup.prescriptionId);
  if (!doc) {
    return new NextResponse(notAvailablePage("No encontramos esta receta."), {
      status: 404,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  const pdf = await renderPdf({ html: renderPrescriptionHtml(doc) });
  const filename = `receta-${doc.pet.name.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase() || "paciente"}.pdf`;

  return new NextResponse(new Uint8Array(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      // Documento clínico privado detrás de un token: no debe quedar en cachés
      // compartidas ni indexarse.
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

/** Página mínima para un enlace roto, en vez de un error crudo del servidor. */
function notAvailablePage(message: string): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Receta no disponible</title>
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
    <div class="dot">💊</div>
    <h1>Receta no disponible</h1>
    <p>${message}</p>
  </div>
</body>
</html>`;
}
