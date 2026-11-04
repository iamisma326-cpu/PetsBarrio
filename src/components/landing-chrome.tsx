import Link from "next/link";
import { ArrowRight, PawPrint } from "lucide-react";

const pages = [
  { href: "/", label: "Inicio" },
  { href: "/como-funciona", label: "Cómo funciona" },
  { href: "/problema", label: "El problema" },
  { href: "/proyecto", label: "El proyecto" },
  { href: "/mascotas-perdidas", label: "Mascotas perdidas" },
];

export function LandingHeader() {
  return (
    <header className="landing-header">
      <div className="landing-shell landing-nav">
        <Link href="/" className="landing-brand" aria-label="VetBarrio, inicio">
          <span className="landing-brand-mark">
            <PawPrint size={19} strokeWidth={2.3} aria-hidden="true" />
          </span>
          <span>VetBarrio</span>
        </Link>

        <nav className="landing-nav-links" aria-label="Navegación principal">
          {pages.map(({ href, label }) => (
            <Link href={href} key={href}>
              {label}
            </Link>
          ))}
          <Link href="/auth/sign-in" className="landing-login">
            Ingresar
          </Link>
          <Link href="/auth/sign-up" className="landing-nav-cta">
            Crear cuenta <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </nav>

        <details className="landing-mobile-menu">
          <summary aria-label="Abrir menú de navegación">Menú</summary>
          <nav aria-label="Navegación móvil">
            {pages.map(({ href, label }) => (
              <Link href={href} key={href}>
                {label}
              </Link>
            ))}
            <Link href="/auth/sign-in">Iniciar sesión</Link>
            <Link href="/auth/sign-up">Crear cuenta</Link>
          </nav>
        </details>
      </div>
    </header>
  );
}

export function LandingFooter() {
  return (
    <footer className="landing-footer">
      <div className="landing-shell landing-footer-inner">
        <Link href="/" className="landing-brand landing-footer-brand">
          <span className="landing-brand-mark">
            <PawPrint size={18} aria-hidden="true" />
          </span>
          <span>VetBarrio</span>
        </Link>
        <p>Un proyecto universitario peruano para cuidar mejor.</p>
        <p className="landing-footer-note">
          No brinda diagnósticos ni reemplaza la atención veterinaria.
        </p>
      </div>
    </footer>
  );
}
