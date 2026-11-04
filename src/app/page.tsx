import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Clock3, ShieldCheck } from "lucide-react";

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

          <figure className="landing-home-photo">
            <Image
              src="/images/dog-portrait.jpg"
              alt="Perro con una flor en el hocico, mirando a cámara"
              width={1400}
              height={2245}
              priority
              sizes="(max-width: 700px) 100vw, 42vw"
            />
            <figcaption className="landing-home-photo-caption">
              <span>Un registro para acompañar cada consulta</span>
              <strong>Su cuidado, siempre cerca.</strong>
            </figcaption>
            <div className="landing-photo-badge">
              <span><Clock3 size={16} aria-hidden="true" /></span>
              <span><strong>Acceso temporal</strong><small>Lo controlas tú</small></span>
            </div>
          </figure>
        </div>
      </section>
      <LandingFooter />
    </main>
  );
}
