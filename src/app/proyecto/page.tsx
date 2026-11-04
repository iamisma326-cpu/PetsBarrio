import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, HeartHandshake, LockKeyhole, MapPin } from "lucide-react";

import { AnimalPhotoPair } from "@/components/animal-photo";
import { LandingFooter, LandingHeader } from "@/components/landing-chrome";

export const metadata: Metadata = {
  title: "Sobre el proyecto peruano VetBarrio",
  description:
    "VetBarrio es un proyecto universitario peruano para organizar y compartir el pasaporte digital de salud de una mascota.",
};

const principles = [
  {
    icon: HeartHandshake,
    title: "Hecho para la vida diaria",
    description: "Una herramienta simple para tutores y consultas veterinarias.",
  },
  {
    icon: LockKeyhole,
    title: "Privacidad desde el diseño",
    description: "El tutor decide qué comparte, por cuánto tiempo y cuándo revocarlo.",
  },
  {
    icon: MapPin,
    title: "Pensado desde el Perú",
    description: "Una propuesta cercana a las necesidades de cuidado de nuestra comunidad.",
  },
];

export default function ProjectPage() {
  return (
    <main className="landing">
      <LandingHeader />
      <section className="landing-subpage">
        <div className="landing-shell">
          <p className="landing-section-kicker">Sobre VetBarrio</p>
          <h1 className="landing-subpage-title">
            Tecnología cercana para <span>cuidar en comunidad.</span>
          </h1>
          <p className="landing-subpage-lede">
            VetBarrio es un proyecto universitario peruano: un pasaporte digital
            de salud que ayuda a mantener la información de una mascota
            organizada y compartirla de forma controlada.
          </p>

          <AnimalPhotoPair />

          <div className="landing-principle-list">
            {principles.map(({ icon: Icon, title, description }) => (
              <article className="landing-principle" key={title}>
                <span className="landing-step-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <div>
                  <h2>{title}</h2>
                  <p>{description}</p>
                </div>
              </article>
            ))}
          </div>

          <div className="landing-solution-note">
            <strong>Un proyecto en desarrollo</strong>
            <p>
              El registro es informativo y depende de los datos ingresados por
              el tutor. La validación clínica corresponde a profesionales
              veterinarios.
            </p>
          </div>

          <Link href="/auth/sign-up" className="landing-inline-cta">
            Conocer el pasaporte <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <LandingFooter />
    </main>
  );
}
