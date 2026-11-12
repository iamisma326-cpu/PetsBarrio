import Link from "next/link";
import {
  Clock,
  Heart,
  Mail,
  MapPin,
  QrCode,
  Sparkles,
} from "lucide-react";

import { LandingNav } from "@/components/landing-nav";

export function LandingHeader() {
  // En las subpáginas no hay hero verde de fondo: nav siempre sólida.
  return <LandingNav solid />;
}

export function LandingFooter() {
  return (
    <footer className="ph-footer">
      <div className="ph-footer-wave" aria-hidden="true">
        <svg viewBox="0 0 1440 120" preserveAspectRatio="none">
          <path d="M0,64 C480,0 960,120 1440,64 L1440,0 L0,0 Z" fill="currentColor" />
        </svg>
      </div>
      <div className="ph-container">
        <div className="ph-footer-grid">
          <div>
            <Link href="/" className="ph-footer-logo">
              <svg viewBox="0 0 100 100" className="ph-logo-paw" aria-hidden="true">
                <ellipse cx="50" cy="65" rx="22" ry="18" />
                <ellipse cx="28" cy="40" rx="10" ry="12" />
                <ellipse cx="45" cy="30" rx="10" ry="13" />
                <ellipse cx="65" cy="30" rx="10" ry="13" />
                <ellipse cx="78" cy="40" rx="10" ry="12" />
              </svg>
              <span>VetBarrio</span>
            </Link>
            <p className="ph-footer-description">
              El pasaporte digital de salud de tu mascota. La información de
              tu compañero, siempre contigo y bajo tu control.
            </p>
            <div className="ph-footer-social">
              <a href="#" className="ph-social-link" aria-label="Facebook">
                <Heart size={18} aria-hidden="true" />
              </a>
              <a href="#" className="ph-social-link" aria-label="Instagram">
                <Sparkles size={18} aria-hidden="true" />
              </a>
              <a href="#" className="ph-social-link" aria-label="Comunidad">
                <QrCode size={18} aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="ph-footer-links">
            <h4>Enlaces rápidos</h4>
            <ul>
              <li><Link href="/#inicio">Inicio</Link></li>
              <li><Link href="/#servicios">Servicios</Link></li>
              <li><Link href="/#nosotros">Nosotros</Link></li>
              <li><Link href="/#contacto">Contacto</Link></li>
            </ul>
          </div>

          <div className="ph-footer-links">
            <h4>Herramientas</h4>
            <ul>
              <li><Link href="/como-funciona">Cómo funciona</Link></li>
              <li><Link href="/mascotas-perdidas">Mascotas perdidas</Link></li>
              <li><Link href="/clinica">Panel de clínica</Link></li>
              <li><Link href="/demo">Probar el demo</Link></li>
              <li><Link href="/auth/sign-in">Ingresar</Link></li>
            </ul>
          </div>

          <div className="ph-footer-contact">
            <h4>Contacto</h4>
            <ul>
              <li><MapPin size={16} aria-hidden="true" /> Lima, Perú</li>
              <li><Mail size={16} aria-hidden="true" /> hola@vetbarrio.pe</li>
              <li><Clock size={16} aria-hidden="true" /> Lun - Sáb: 8:00 - 20:00</li>
            </ul>
          </div>
        </div>

        <div className="ph-footer-bottom">
          <p>&copy; {new Date().getFullYear()} VetBarrio. Un proyecto universitario peruano.</p>
          <p>
            Hecho con <Heart size={13} fill="currentColor" aria-hidden="true" /> para las mascotas
          </p>
        </div>
      </div>
    </footer>
  );
}
