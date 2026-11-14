"use client";

import { useEffect } from "react";

/**
 * Reportero de errores del navegador.
 *
 * En producción un fallo al hidratar deja la página en blanco y el error
 * solo se ve en la consola del navegador. Esto envía el error al servidor
 * (console.error → logs de Vercel) para poder diagnosticarlo sin pedirle
 * capturas al usuario. Temporal mientras se persigue el fallo del panel.
 */
export function ClientErrorReporter() {
  useEffect(() => {
    function enviar(tipo: string, error: unknown) {
      const detalle = error instanceof Error
        ? { message: error.message, stack: (error.stack ?? "").slice(0, 2000) }
        : { message: String(error).slice(0, 500), stack: "" };
      const cuerpo = JSON.stringify({
        tipo,
        url: location.href,
        ...detalle,
        ua: navigator.userAgent.slice(0, 200),
      });
      try {
        navigator.sendBeacon("/api/client-errors", new Blob([cuerpo], { type: "application/json" }));
      } catch {
        fetch("/api/client-errors", { method: "POST", body: cuerpo, keepalive: true }).catch(() => {});
      }
    }

    function onError(evento: ErrorEvent) {
      enviar("error", evento.error ?? evento.message);
    }
    function onReject(evento: PromiseRejectionEvent) {
      enviar("unhandledrejection", evento.reason);
    }

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onReject);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onReject);
    };
  }, []);

  return null;
}
