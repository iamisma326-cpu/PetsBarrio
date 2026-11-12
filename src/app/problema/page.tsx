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
    <main className="ph-root">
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

          <div className="landing-photo-row landing-problem-intro">
            <AnimalPhotoFeature
              animal="beach"
              alt="Perro disfrutando junto al mar"
              eyebrow="Una realidad cotidiana"
              caption="Los cuidados ocurren en muchos momentos."
            />
            <div className="landing-problem-intro-copy">
              <h2>Los datos importantes suelen quedar en más de un lugar.</h2>
              <p>
                Una cartilla guardada en casa, una fecha en el celular y un
                recuerdo de la última visita: al cambiar de clínica o atender
                una urgencia, reconstruir esa historia puede tomar tiempo.
              </p>
              <p>
                VetBarrio propone reunir el perfil y las vacunas para que el
                tutor los tenga disponibles y decida si los comparte.
              </p>
            </div>
          </div>

          <div className="landing-problem-section-title">
            <p className="landing-section-kicker">Lo que puede pasar</p>
            <h2>Momentos en los que tener sus datos a mano ayuda.</h2>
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

          <div className="landing-scenarios">
            <article>
              <span>01</span>
              <h3>Primera visita</h3>
              <p>Compartir antecedentes con un centro veterinario nuevo.</p>
            </article>
            <article>
              <span>02</span>
              <h3>Una mudanza</h3>
              <p>Seguir llevando su información aunque cambie la rutina.</p>
            </article>
            <article>
              <span>03</span>
              <h3>Una consulta imprevista</h3>
              <p>Consultar rápidamente los registros disponibles del tutor.</p>
            </article>
          </div>

          <div className="landing-solution-note">
            <strong>Qué resuelve —y qué no— VetBarrio</strong>
            <p>
              Ayuda a organizar y compartir información ingresada por el tutor.
              No verifica por sí solo los registros, no diagnostica ni reemplaza
              la evaluación de un profesional veterinario.
            </p>
          </div>

          <Link href="/como-funciona" className="landing-inline-cta">
            Ver cómo funciona <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <div className="ph-page-end" aria-hidden="true" />
      <LandingFooter />
    </main>
  );
}
