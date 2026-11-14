import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { buildHistorial, resolvePortalToken } from "@/lib/clinic/portal-server";
import { renderHistorialHtml } from "@/lib/clinic/portal-html";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Historial clínico",
  // Un enlace con datos clínicos nunca debe indexarse.
  robots: { index: false, follow: false },
};

/**
 * Portal del tutor: historial clínico por enlace.
 *
 * Se renderiza en el servidor y no como componente cliente: el token resuelve
 * en el servidor, así que el historial no viaja por una API pública y no queda
 * en el historial del navegador más allá de la propia URL.
 */
export default async function PortalPage({ params }: PageProps<"/h/[token]">) {
  const { token } = await params;

  const resuelto = await resolvePortalToken(token);
  // Mismo `notFound` para un token inválido y uno inexistente: distinguirlos
  // permitiría averiguar qué enlaces existen.
  if (!resuelto.ok) notFound();

  const historial = await buildHistorial(
    resuelto.clinicId,
    resuelto.petId,
    resuelto.includeBilling,
  );
  if (!historial) notFound();

  const html = renderHistorialHtml(historial);

  return (
    <main>
      {/*
        El HTML lo genera `renderHistorialHtml`, que escapa todo lo que viene de
        la base. Se inyecta con `dangerouslySetInnerHTML` a propósito: es el
        mismo documento que se imprime en PDF, y así el tutor ve exactamente lo
        que se archiva.
      */}
      <div dangerouslySetInnerHTML={{ __html: extraerCuerpo(html) }} />
    </main>
  );
}

/** Se queda con el `<body>` del documento y sus estilos, sin el `<html>`. */
function extraerCuerpo(html: string): string {
  const estilos = html.match(/<style>[\s\S]*?<\/style>/)?.[0] ?? "";
  const cuerpo = html.match(/<body>([\s\S]*)<\/body>/)?.[1] ?? "";
  return estilos + cuerpo;
}
