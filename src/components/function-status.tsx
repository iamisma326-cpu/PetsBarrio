"use client";

import { useEffect, useState } from "react";

export function FunctionStatus() {
  const [state, setState] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/neon-function", { signal: controller.signal, cache: "no-store" })
      .then((response) => setState(response.ok ? "ready" : "unavailable"))
      .catch(() => {
        if (!controller.signal.aborted) setState("unavailable");
      });
    return () => controller.abort();
  }, []);

  const label =
    state === "loading" ? "Verificando servicios…" :
    state === "ready" ? "Servicios Neon conectados" :
    "Función Neon no disponible";

  return (
    <p className="mt-4 flex items-center gap-2 text-xs text-muted" role="status">
      <span className={`h-2 w-2 rounded-full ${state === "ready" ? "bg-[#65a16c]" : state === "unavailable" ? "bg-[#c67c60]" : "bg-[#c1b878]"}`} />
      {label}
    </p>
  );
}
