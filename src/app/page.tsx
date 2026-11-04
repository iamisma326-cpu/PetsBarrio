import Link from "next/link";
import { ArrowRight, Clock3, QrCode, ShieldCheck } from "lucide-react";

import { LandingFooter, LandingHeader } from "@/components/landing-chrome";

export default function Home() {
  return (
    <main className="landing">
      <LandingHeader />
      <section className="landing-home-hero">
        <div className="landing-shell landing-home-grid">
          <div className="landing-home-copy">
            <p className="landing-kicker">
              <span className="landing-kicker-pin">PE</span>
              Proyecto universitario peruano
            </p>
            <h1>
              La historia de salud de tu mascota,
              <span> siempre a mano.</span>
            </h1>
            <p className="landing-lede">
              Vacunas y cuidados organizados en un pasaporte digital. Compártelo
              con su veterinaria mediante un QR temporal, solo cuando tú lo
              decidas.
            </p>
            <div className="landing-hero-actions">
              <Link href="/auth/sign-up" className="landing-button-primary">
                Crear pasaporte gratis <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link href="/como-funciona" className="landing-text-link">
                Conocer el proyecto <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <p className="landing-home-promise">
              <ShieldCheck size={17} aria-hidden="true" />
              Tú eliges qué compartir y puedes revocar el acceso.
            </p>
          </div>

          <aside className="landing-home-card" aria-label="Resumen de VetBarrio">
            <div className="landing-home-card-heading">
              <span className="landing-home-card-icon">
                <QrCode size={21} aria-hidden="true" />
              </span>
              <span className="landing-home-card-label">PASAPORTE DIGITAL</span>
            </div>
            <h2>Una ficha clara para cada consulta.</h2>
            <p>
              Lo importante de su salud, disponible cuando lo necesitas y bajo
              tu control.
            </p>
            <div className="landing-home-card-rule" />
            <div className="landing-home-card-points">
              <span><ShieldCheck size={16} aria-hidden="true" /> Comparte solo lo necesario</span>
              <span><Clock3 size={16} aria-hidden="true" /> Acceso temporal y revocable</span>
            </div>
            <Link href="/problema" className="landing-home-card-link">
              Por qué lo hicimos <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </aside>
        </div>
      </section>
      <LandingFooter />
    </main>
  );
}
