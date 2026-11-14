"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";

const pages = [
  { href: "/#inicio", label: "Inicio" },
  { href: "/#servicios", label: "Servicios" },
  { href: "/#nosotros", label: "Nosotros" },
  // La oferta para veterinarias va en el menú principal: es una línea de
  // negocio distinta y no puede quedar escondida al pie de la landing.
  { href: "/para-clinicas", label: "Para clínicas" },
  { href: "/mascotas-perdidas", label: "Mascotas perdidas" },
  { href: "/contacto", label: "Contacto" },
];

export function LandingNav({ solid = false }: { solid?: boolean }) {
  const [scrolled, setScrolled] = useState(solid);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (solid) return;
    const onScroll = () => setScrolled(window.scrollY > 60);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [solid]);

  return (
    <header className={`ph-header${scrolled ? " ph-scrolled" : ""}`}>
      <nav className="ph-container ph-nav">
        <Link href="/" className="ph-nav-logo" aria-label="VetBarrio, inicio">
          <svg viewBox="0 0 100 100" className="ph-logo-paw" aria-hidden="true">
            <ellipse cx="50" cy="65" rx="22" ry="18" />
            <ellipse cx="28" cy="40" rx="10" ry="12" />
            <ellipse cx="45" cy="30" rx="10" ry="13" />
            <ellipse cx="65" cy="30" rx="10" ry="13" />
            <ellipse cx="78" cy="40" rx="10" ry="12" />
          </svg>
          <span>VetBarrio</span>
        </Link>

        <ul
          className={`ph-nav-menu${open ? " ph-menu-open" : ""}`}
          id="ph-nav-menu"
        >
          {pages.map(({ href, label }) => (
            <li key={href}>
              <Link href={href} className="ph-nav-link" onClick={() => setOpen(false)}>
                {label}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/auth/sign-in" className="ph-btn ph-btn-primary ph-nav-cta" onClick={() => setOpen(false)}>
              Ingresar <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </li>
        </ul>

        <button
          type="button"
          className={`ph-nav-toggle${open ? " ph-open" : ""}`}
          aria-label="Menú"
          aria-expanded={open}
          aria-controls="ph-nav-menu"
          onClick={() => setOpen((value) => !value)}
        >
          <span className="ph-hamburger" />
        </button>
      </nav>
    </header>
  );
}
