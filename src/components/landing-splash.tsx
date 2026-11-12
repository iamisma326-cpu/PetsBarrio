"use client";

import { useEffect, useRef } from "react";

const letters = "VetBarrio".split("");
const MIN_DISPLAY_MS = 2500;
const MAX_DISPLAY_MS = 4000;

// Estado a nivel de módulo: la animación corre solo en la primera carga del
// sitio. Si el usuario navega internamente (p. ej. de Contacto a Inicio),
// el componente se vuelve a montar pero el splash no se repite.
let splashYaMostrado = false;

export function LandingSplash() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || splashYaMostrado) return;
    splashYaMostrado = true;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Réplica del splash.js de PetsHope: scroll bloqueado, tiempo mínimo de
    // visualización y ocultado con fade cuando la página cargó.
    document.body.style.overflow = "hidden";

    let pageLoaded = false;
    let minTimeElapsed = false;

    const hideSplash = () => {
      if (!pageLoaded || !minTimeElapsed) return;
      el.classList.add("ph-splash-hidden");
      document.body.style.overflow = "";
    };

    const minTimer = window.setTimeout(() => {
      minTimeElapsed = true;
      hideSplash();
    }, MIN_DISPLAY_MS);

    const maxTimer = window.setTimeout(() => {
      pageLoaded = true;
      minTimeElapsed = true;
      hideSplash();
    }, MAX_DISPLAY_MS);

    const onLoad = () => {
      pageLoaded = true;
      hideSplash();
    };
    window.addEventListener("load", onLoad);

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
      window.removeEventListener("load", onLoad);
      document.body.style.overflow = "";
    };
  }, []);

  return (
    <div ref={ref} className="ph-splash ph-splash-hidden" aria-hidden="true">
      <div className="ph-splash-content">
        <div className="ph-splash-paw">
          <svg viewBox="0 0 100 100">
            <ellipse cx="50" cy="65" rx="22" ry="18" className="ph-splash-pad ph-splash-main" />
            <ellipse cx="28" cy="40" rx="10" ry="12" className="ph-splash-pad ph-splash-toe" style={{ ["--delay" as string]: "0.1s" }} />
            <ellipse cx="45" cy="30" rx="10" ry="13" className="ph-splash-pad ph-splash-toe" style={{ ["--delay" as string]: "0.2s" }} />
            <ellipse cx="65" cy="30" rx="10" ry="13" className="ph-splash-pad ph-splash-toe" style={{ ["--delay" as string]: "0.3s" }} />
            <ellipse cx="78" cy="40" rx="10" ry="12" className="ph-splash-pad ph-splash-toe" style={{ ["--delay" as string]: "0.4s" }} />
          </svg>
        </div>
        <h1 className="ph-splash-title">
          {letters.map((letter, index) => (
            <span key={`${letter}-${index}`} style={{ ["--i" as string]: index }}>
              {letter}
            </span>
          ))}
        </h1>
        <p className="ph-splash-tagline">La salud de tu mascota, siempre contigo</p>
        <div className="ph-splash-bar">
          <div className="ph-splash-bar-fill" />
        </div>
      </div>
    </div>
  );
}
