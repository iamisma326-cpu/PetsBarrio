import Link from "next/link";
import Image from "next/image";
import {
  ArrowDown,
  ArrowRight,
  CalendarDays,
  Check,
  FileHeart,
  Heart,
  HeartPulse,
  LockKeyhole,
  MapPin,
  QrCode,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { AnimalPhotoFeature } from "@/components/animal-photo";
import { LandingFooter, LandingHeader } from "@/components/landing-chrome";
import { ScrollReveal } from "@/components/scroll-reveal";

const benefits = [
  {
    icon: FileHeart,
    title: "Su historia, en un solo lugar",
    description:
      "Reúne su perfil, vacunas y cuidados para tenerlos a mano cuando los necesites.",
    label: "Pasaporte digital",
  },
  {
    icon: QrCode,
    title: "Lista para compartir",
    description:
      "Genera un QR y un enlace temporal para compartir información durante una consulta.",
    label: "QR temporal",
  },
  {
    icon: ShieldCheck,
    title: "Tú tienes el control",
    description:
      "Decide qué mostrar, por cuánto tiempo y revoca el acceso cuando quieras.",
    label: "Privacidad primero",
  },
];

const steps = [
  {
    number: "01",
    title: "Crea su perfil",
    description: "Registra los datos básicos de tu perro o gato.",
    icon: Heart,
  },
  {
    number: "02",
    title: "Organiza sus cuidados",
    description: "Añade vacunas e información importante para su atención.",
    icon: CalendarDays,
  },
  {
    number: "03",
    title: "Comparte con permiso",
    description: "Activa un QR temporal cuando necesites compartirlo.",
    icon: QrCode,
  },
];

export default function Home() {
  return (
    <main className="landing landing-home">
      <LandingHeader />
      <section className="landing-home-hero" aria-labelledby="home-title">
        <div className="landing-hero-shape landing-hero-shape-one" aria-hidden="true" />
        <div className="landing-hero-shape landing-hero-shape-two" aria-hidden="true" />
        <div className="landing-shell landing-home-grid">
          <div className="landing-home-copy">
            <p className="landing-kicker reveal-on-scroll">
              <span className="landing-kicker-pin"><MapPin size={13} aria-hidden="true" /></span>
              Una idea peruana para cuidar mejor
            </p>
            <h1 className="reveal-on-scroll reveal-delay-1" id="home-title">
              Su historia de salud,
              <span> siempre a tu alcance.</span>
            </h1>
            <p className="landing-lede reveal-on-scroll reveal-delay-2">
              Vacunas, cuidados y datos importantes reunidos en un pasaporte
              digital para tu mascota. Compártelo con su veterinaria solo
              cuando tú lo decidas.
            </p>
            <div className="landing-hero-actions reveal-on-scroll reveal-delay-3">
              <Link href="/auth/sign-up" className="landing-button-primary">
                Crear pasaporte gratis <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link href="/como-funciona" className="landing-button-light">
                Descubre cómo funciona
              </Link>
            </div>
            <div className="landing-home-trust reveal-on-scroll reveal-delay-3">
              <span className="landing-home-trust-icon"><LockKeyhole size={15} aria-hidden="true" /></span>
              <p><strong>Tu información, bajo tu control.</strong><br />Tú eliges qué compartir y cuándo.</p>
            </div>
          </div>

          <div className="landing-home-visual reveal-on-scroll reveal-delay-2">
            <div className="landing-home-photo-frame">
              <Image
                src="/images/dog-portrait.jpg"
                alt="Perro con una flor en el hocico, mirando a cámara"
                width={1400}
                height={2245}
                priority
                sizes="(max-width: 700px) 86vw, 42vw"
              />
              <div className="landing-home-photo-shade" />
              <div className="landing-home-photo-caption">
                <span>Una nueva forma de acompañar su cuidado</span>
                <strong>Siempre cerca, en cada consulta.</strong>
              </div>
            </div>
            <div className="landing-home-float-card landing-home-float-top">
              <span className="landing-float-icon"><QrCode size={19} aria-hidden="true" /></span>
              <span><strong>Comparte con confianza</strong><small>Acceso temporal y seguro</small></span>
            </div>
            <div className="landing-home-float-card landing-home-float-bottom">
              <span className="landing-float-check"><Check size={16} aria-hidden="true" /></span>
              <span><strong>Listo para su visita</strong><small>Su información, organizada</small></span>
            </div>
            <Sparkles className="landing-home-sparkle" size={27} aria-hidden="true" />
          </div>
        </div>
        <a className="landing-home-scroll" href="#beneficios" aria-label="Desliza para conocer VetBarrio">
          <span>Conoce VetBarrio</span><ArrowDown size={16} aria-hidden="true" />
        </a>
        <div className="landing-home-wave" aria-hidden="true">
          <svg viewBox="0 0 1440 100" preserveAspectRatio="none">
            <path d="M0,54 C280,110 560,10 820,43 C1080,76 1230,104 1440,38 L1440,100 L0,100 Z" />
          </svg>
        </div>
      </section>

      <section className="landing-home-overview" id="beneficios">
        <div className="landing-shell">
          <div className="landing-home-section-heading reveal-on-scroll">
            <div>
              <p className="landing-section-kicker"><span className="landing-heading-mark"><HeartPulse size={15} aria-hidden="true" /></span> Cuidado que se organiza</p>
              <h2>Menos datos dispersos.<br /><span>Más contexto para su cuidado.</span></h2>
            </div>
            <p>
              Cuando llega el momento de una consulta, tener a mano su
              información ayuda a empezar por lo importante.
            </p>
          </div>

          <div className="landing-home-benefits">
            {benefits.map(({ icon: Icon, title, description, label }, index) => (
              <article
                className={`landing-home-benefit reveal-on-scroll reveal-delay-${index + 1}`}
                key={title}
              >
                <div className="landing-home-benefit-top">
                  <span className="landing-home-benefit-icon"><Icon size={22} aria-hidden="true" /></span>
                  <span className="landing-home-benefit-label">{label}</span>
                </div>
                <h3>{title}</h3>
                <p>{description}</p>
                <span className="landing-home-benefit-arrow" aria-hidden="true"><ArrowRight size={17} /></span>
              </article>
            ))}
          </div>
          <p className="landing-home-note reveal-on-scroll">
            <ShieldCheck size={16} aria-hidden="true" />
            VetBarrio organiza la información; no reemplaza el diagnóstico ni la atención de profesionales veterinarios.
          </p>
        </div>
      </section>

      <section className="landing-home-story">
        <div className="landing-shell landing-home-story-grid">
          <div className="landing-home-story-photo reveal-on-scroll">
            <AnimalPhotoFeature
              animal="together"
              alt="Dos perros paseando juntos por un camino"
              eyebrow="En cada etapa"
              caption="Su historia de cuidado va con ustedes."
            />
            <span className="landing-story-stamp"><Heart size={16} fill="currentColor" aria-hidden="true" /> Hecho para acompañarlos</span>
          </div>
          <div className="landing-home-story-copy reveal-on-scroll reveal-delay-1">
            <p className="landing-section-kicker"><span className="landing-heading-mark"><Sparkles size={15} aria-hidden="true" /></span> Para la vida real</p>
            <h2>Si cambia de veterinaria, su información va contigo.</h2>
            <p>
              Una mudanza, un viaje o una consulta inesperada pueden hacer
              difícil encontrar vacunas y antecedentes. VetBarrio te ayuda a
              llegar con la información ordenada, desde tu celular.
            </p>
            <div className="landing-home-story-points">
              <span><Check size={16} aria-hidden="true" /> Acceso desde cualquier dispositivo</span>
              <span><Check size={16} aria-hidden="true" /> Comparte solo lo que hace falta</span>
            </div>
            <Link href="/problema" className="landing-inline-cta">
              Conoce el problema que resolvemos <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="landing-home-steps">
        <div className="landing-shell">
          <div className="landing-home-steps-heading reveal-on-scroll">
            <p className="landing-section-kicker"><span className="landing-heading-mark"><QrCode size={15} aria-hidden="true" /></span> Así de sencillo</p>
            <h2>De su perfil a la consulta,<br /><span>en tres pasos.</span></h2>
          </div>
          <div className="landing-home-steps-grid">
            {steps.map(({ number, title, description, icon: Icon }, index) => (
              <article className={`landing-home-step reveal-on-scroll reveal-delay-${index + 1}`} key={number}>
                <div className="landing-home-step-top">
                  <span className="landing-home-step-icon"><Icon size={21} aria-hidden="true" /></span>
                  <span className="landing-home-step-number">{number}</span>
                </div>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
          <div className="landing-home-steps-link reveal-on-scroll">
            <Link href="/como-funciona" className="landing-inline-cta">
              Ver cómo funciona en detalle <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="landing-home-final">
        <div className="landing-home-final-orbit landing-home-final-orbit-one" aria-hidden="true" />
        <div className="landing-home-final-orbit landing-home-final-orbit-two" aria-hidden="true" />
        <div className="landing-shell landing-home-final-inner reveal-on-scroll">
          <span className="landing-home-final-icon"><HeartPulse size={23} aria-hidden="true" /></span>
          <p className="landing-section-kicker">Un proyecto universitario peruano</p>
          <h2>Su cuidado merece estar<br /><span>siempre a mano.</span></h2>
          <p>Empieza hoy el pasaporte digital de tu compañero.</p>
          <Link href="/auth/sign-up" className="landing-button-primary">
            Crear pasaporte gratis <ArrowRight size={17} aria-hidden="true" />
          </Link>
          <Link href="/proyecto" className="landing-home-project-link">
            Conoce el proyecto y su propósito
          </Link>
        </div>
      </section>
      <LandingFooter />
      <ScrollReveal />
    </main>
  );
}
