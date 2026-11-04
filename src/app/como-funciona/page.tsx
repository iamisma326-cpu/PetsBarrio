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
    <main className="landing">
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

          <div className="landing-photo-row">
            <AnimalPhotoFeature
              animal="cat"
              alt="Gato naranja mirando con curiosidad"
              eyebrow="Información a mano"
              caption="Más tiempo para enfocarse en su bienestar."
            />
            <p>
              La ficha digital te ayuda a llegar a consulta con sus datos
              organizados. El profesional veterinario sigue siendo quien evalúa
              y orienta su cuidado.
            </p>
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

          <Link href="/auth/sign-up" className="landing-inline-cta">
            Crear un pasaporte <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <LandingFooter />
    </main>
  );
}
