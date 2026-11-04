import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  CalendarDays,
  Clock3,
  HeartPulse,
  QrCode,
  ShieldCheck,
} from "lucide-react";

import { AnimalPhotoFeature } from "@/components/animal-photo";
import { LandingFooter, LandingHeader } from "@/components/landing-chrome";

const benefits = [
  {
    icon: CalendarDays,
    title: "Su información, reunida",
    description:
      "Perfil y vacunas organizados en un pasaporte digital que puedes consultar.",
  },
  {
    icon: QrCode,
    title: "Lista para compartir",
    description:
      "Crea un enlace y un QR de solo lectura para una consulta veterinaria.",
  },
  {
    icon: ShieldCheck,
    title: "Permiso en tus manos",
    description:
      "Elige qué incluir, define cuándo vence y revócalo cuando quieras.",
  },
];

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

      <section className="landing-home-overview">
        <div className="landing-shell">
          <div className="landing-home-section-heading">
            <div>
              <p className="landing-section-kicker">Cuidado que se organiza</p>
              <h2>Menos datos dispersos. Más contexto para su cuidado.</h2>
            </div>
            <p>
              VetBarrio acompaña al tutor antes, durante y después de una
              consulta, sin reemplazar el criterio de su veterinaria.
            </p>
          </div>

          <div className="landing-home-benefits">
            {benefits.map(({ icon: Icon, title, description }) => (
              <article className="landing-home-benefit" key={title}>
                <span className="landing-home-benefit-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-home-story">
        <div className="landing-shell landing-home-story-grid">
          <AnimalPhotoFeature
            animal="together"
            alt="Dos perros paseando juntos por un camino"
            eyebrow="En cada etapa"
            caption="Su historia de cuidado va con ustedes."
          />
          <div>
            <p className="landing-section-kicker">Un registro que te acompaña</p>
            <h2>En una nueva consulta, empieza por lo importante.</h2>
            <p>
              Cuando cambias de veterinaria, viajas o necesitas compartir sus
              antecedentes, tener su información reunida puede hacer la
              conversación más clara.
            </p>
            <Link href="/problema" className="landing-inline-cta">
              Conoce el problema que resolvemos <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="landing-home-next">
        <div className="landing-shell landing-home-next-inner">
          <span className="landing-home-next-icon">
            <HeartPulse size={22} aria-hidden="true" />
          </span>
          <div>
            <p className="landing-section-kicker">Pensado desde el Perú</p>
            <h2>Una herramienta sencilla para una necesidad cotidiana.</h2>
            <p>
              Proyecto universitario que pone el cuidado responsable y la
              privacidad de las familias en el centro.
            </p>
          </div>
          <Link href="/proyecto" className="landing-home-next-link">
            Conoce VetBarrio <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <LandingFooter />
    </main>
  );
}
