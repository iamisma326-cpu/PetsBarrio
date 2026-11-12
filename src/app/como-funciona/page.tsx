import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Clock3, PawPrint, QrCode, ShieldCheck } from "lucide-react";

import { AnimalPhotoFeature } from "@/components/animal-photo";
import { LandingFooter, LandingHeader } from "@/components/landing-chrome";

export const metadata: Metadata = {
  title: "Cómo funciona el pasaporte digital",
  description:
    "Conoce cómo crear un pasaporte de salud para tu mascota y compartirlo con un QR temporal.",
};

const steps = [
  {
    icon: PawPrint,
    title: "Registra a tu mascota",
    description: "Crea su perfil y organiza sus vacunas en un solo lugar.",
  },
  {
    icon: QrCode,
    title: "Comparte su pasaporte",
    description: "Genera un QR y elige qué información mostrar en consulta.",
  },
  {
    icon: Clock3,
    title: "Conserva el control",
    description: "El acceso vence y puedes revocarlo cuando quieras.",
  },
];

export default function HowItWorksPage() {
  return (
    <main className="ph-root">
      <LandingHeader />
      <section className="landing-subpage">
        <div className="landing-shell">
          <p className="landing-section-kicker">Cómo funciona</p>
          <h1 className="landing-subpage-title">
            De sus datos a una consulta <span>mejor preparada.</span>
          </h1>
          <p className="landing-subpage-lede">
            VetBarrio convierte la información que ya tienes en un pasaporte
            digital sencillo de consultar y compartir.
          </p>

          <div className="landing-photo-row landing-how-intro">
            <AnimalPhotoFeature
              animal="cat"
              alt="Gato naranja mirando con curiosidad"
              eyebrow="De la casa a la consulta"
              caption="Una ficha útil, lista en tu celular."
            />
            <div className="landing-how-intro-copy">
              <h2>Un flujo simple, con permisos claros.</h2>
              <p>
                El tutor registra la información y crea un acceso de consulta
                cuando lo necesita. No hace falta entregar la cuenta ni dejar
                acceso permanente al historial.
              </p>
              <div className="landing-how-facts">
                <span><ShieldCheck size={16} aria-hidden="true" /> Solo lectura</span>
                <span><Clock3 size={16} aria-hidden="true" /> 1, 24 o 72 horas</span>
                <span><QrCode size={16} aria-hidden="true" /> Enlace y QR reales</span>
              </div>
            </div>
          </div>

          <div className="landing-how-section-title">
            <p className="landing-section-kicker">Así se usa</p>
            <h2>Tres pasos para compartir con confianza.</h2>
          </div>
          <div className="landing-steps landing-subpage-steps">
            {steps.map(({ icon: Icon, title, description }, index) => (
              <article className="landing-step" key={title}>
                <div className="landing-step-top">
                  <span className="landing-step-icon">
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <span className="landing-step-number">0{index + 1}</span>
                </div>
                <h2>{title}</h2>
                <p>{description}</p>
              </article>
            ))}
          </div>

          <div className="landing-privacy-strip">
            <ShieldCheck size={19} aria-hidden="true" />
            <p>
              <strong>Tu información, tus decisiones.</strong> El QR abre un
              enlace de solo lectura con permisos limitados y temporales.
            </p>
          </div>

          <div className="landing-how-share-detail">
            <div className="landing-how-share-heading">
              <span><ShieldCheck size={20} aria-hidden="true" /></span>
              <div>
                <p className="landing-section-kicker">Tú decides qué mostrar</p>
                <h2>La veterinaria ve solo lo que incluyes.</h2>
              </div>
            </div>
            <div className="landing-how-share-options">
              <span><strong>Datos básicos</strong><small>Nombre y perfil de tu mascota</small></span>
              <span><strong>Historial de vacunas</strong><small>Registros añadidos por el tutor</small></span>
              <span><strong>Vencimiento</strong><small>1, 24 o 72 horas; revocable antes</small></span>
            </div>
          </div>

          <Link href="/auth/sign-up" className="landing-inline-cta">
            Crear un pasaporte <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <div className="ph-page-end" aria-hidden="true" />
      <LandingFooter />
    </main>
  );
}
