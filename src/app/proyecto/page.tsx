import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  Database,
  HeartHandshake,
  LockKeyhole,
  MapPin,
  Smartphone,
} from "lucide-react";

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

const projectFeatures = [
  {
    icon: Database,
    title: "Información organizada",
    description:
      "Perfiles de mascotas y registros de vacunas en una base de datos relacional.",
  },
  {
    icon: LockKeyhole,
    title: "Acceso bajo control",
    description:
      "Enlaces con alcance definido, fecha de vencimiento y opción de revocación.",
  },
  {
    icon: Smartphone,
    title: "Listo para el día a día",
    description:
      "Experiencia web responsive para tutores desde celular, tablet o computadora.",
  },
];

export default function ProjectPage() {
  return (
    <main className="ph-root">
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

          <div className="landing-project-intro">
            <div>
              <p className="landing-section-kicker">La idea</p>
              <h2>Un pasaporte portátil, no otra clínica veterinaria.</h2>
            </div>
            <p>
              VetBarrio es una herramienta para que las familias mantengan y
              compartan los datos de sus perros y gatos. La atención, la
              interpretación clínica y la validación de registros siguen en
              manos de profesionales veterinarios.
            </p>
          </div>

          <div className="landing-project-features">
            {projectFeatures.map(({ icon: Icon, title, description }) => (
              <article className="landing-project-feature" key={title}>
                <span className="landing-step-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>

          <div className="landing-project-method">
            <div>
              <p className="landing-section-kicker">Diseñado con cuidado</p>
              <h2>Privacidad y claridad desde el inicio.</h2>
            </div>
            <ul>
              <li>El tutor conserva el control del enlace compartido.</li>
              <li>El acceso de consulta es de solo lectura y tiene vencimiento.</li>
              <li>Los datos del tutor se presentan como registros, no como diagnósticos.</li>
            </ul>
          </div>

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
            <strong>Un prototipo universitario en desarrollo</strong>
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
      <div className="ph-page-end" aria-hidden="true" />
      <LandingFooter />
    </main>
  );
}
