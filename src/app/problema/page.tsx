import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Files, HeartPulse, Search } from "lucide-react";

import { AnimalPhotoFeature } from "@/components/animal-photo";
import { LandingFooter, LandingHeader } from "@/components/landing-chrome";

export const metadata: Metadata = {
  title: "El problema que aborda VetBarrio",
  description:
    "VetBarrio organiza la información de salud de las mascotas para hacerla más fácil de consultar y compartir.",
};

const challenges = [
  {
    icon: Files,
    title: "Datos dispersos",
    description: "Cartillas, fotos y fechas quedan guardadas en distintos lugares.",
  },
  {
    icon: Search,
    title: "Difíciles de encontrar",
    description: "En una consulta nueva o una urgencia, reconstruir el historial toma tiempo.",
  },
  {
    icon: HeartPulse,
    title: "Menos contexto",
    description: "Sin un registro a mano, es más difícil explicar sus antecedentes.",
  },
];

export default function ProblemPage() {
  return (
    <main className="landing">
      <LandingHeader />
      <section className="landing-subpage">
        <div className="landing-shell">
          <p className="landing-section-kicker">El problema que abordamos</p>
          <h1 className="landing-subpage-title">
            Su historial no debería depender <span>de la memoria.</span>
          </h1>
          <p className="landing-subpage-lede">
            Cuando la información de salud queda repartida entre papeles y
            conversaciones, compartirla en el momento oportuno se vuelve más
            complicado.
          </p>

          <div className="landing-photo-row landing-photo-row-reverse">
            <p>
              En el Perú, el cuidado de perros y gatos suele pasar por distintas
              familias, barrios y centros veterinarios. Tener sus antecedentes
              accesibles puede ayudar a compartir mejor el contexto.
            </p>
            <AnimalPhotoFeature
              animal="dog"
              alt="Perro sentado en un patio, acompañado por su familia"
              eyebrow="Una historia compartida"
              caption="Sus datos viajan con quien lo cuida."
            />
          </div>

          <div className="landing-challenge-grid">
            {challenges.map(({ icon: Icon, title, description }) => (
              <article className="landing-challenge" key={title}>
                <span className="landing-step-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <h2>{title}</h2>
                <p>{description}</p>
              </article>
            ))}
          </div>

          <div className="landing-solution-note">
            <strong>La propuesta de VetBarrio</strong>
            <p>
              Un pasaporte digital portátil para reunir vacunas y cuidados, y
              compartirlos con una veterinaria con permiso temporal. No
              diagnostica ni reemplaza la atención profesional.
            </p>
          </div>

          <Link href="/como-funciona" className="landing-inline-cta">
            Ver cómo funciona <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <LandingFooter />
    </main>
  );
}
