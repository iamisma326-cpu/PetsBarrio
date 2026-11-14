import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  FileHeart,
  Heart,
  Mail,
  MapPin,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Syringe,
} from "lucide-react";

import { LandingContactForm } from "@/components/landing-contact-form";
import { LandingFooter } from "@/components/landing-chrome";
import { LandingNav } from "@/components/landing-nav";
import { LandingSplash } from "@/components/landing-splash";
import { LandingStats } from "@/components/landing-stats";
import { ScrollReveal } from "@/components/scroll-reveal";

const services = [
  {
    icon: FileHeart,
    title: "Pasaporte digital",
    description:
      "Reúne el perfil, las vacunas y los cuidados de tu mascota en un solo lugar, siempre a tu alcance.",
  },
  {
    icon: Syringe,
    title: "Vacunas al día",
    description:
      "Registra cada dosis con su fecha y nunca olvides cuándo toca el próximo refuerzo.",
  },
  {
    icon: QrCode,
    title: "QR temporal",
    description:
      "Genera un código y un enlace temporal para compartir su información durante una consulta.",
  },
  {
    icon: ShieldCheck,
    title: "Privacidad primero",
    description:
      "Tú decides qué mostrar, por cuánto tiempo y puedes revocar el acceso cuando quieras.",
  },
  {
    icon: Search,
    title: "Mascotas perdidas",
    description:
      "Publica y difunde reportes para ayudar a que cada mascota perdida vuelva a casa.",
    emergency: true,
  },
  {
    icon: CalendarCheck,
    title: "Lista para la consulta",
    description:
      "Llega a la veterinaria con la información ordenada desde tu celular, sin papeles perdidos.",
  },
];

const features = [
  "Gratuito y pensado para el barrio",
  "Funciona desde cualquier celular",
  "Comparte solo lo que hace falta",
  "Hecho por estudiantes peruanos",
];

const stats = [
  { value: 200, label: "Mascotas con pasaporte" },
  { value: 500, label: "Vacunas registradas" },
  { value: 3, label: "Pasos para empezar" },
];

export default function Home() {
  return (
    <main className="ph-root">
      <LandingSplash />
      <LandingNav />

      {/* ==================== HERO ==================== */}
      <section className="ph-hero" id="inicio">
        <div className="ph-hero-shape ph-shape-1" aria-hidden="true" />
        <div className="ph-hero-shape ph-shape-2" aria-hidden="true" />
        <div className="ph-hero-shape ph-shape-3" aria-hidden="true" />
        <div className="ph-container ph-hero-container">
          <div className="ph-hero-content">
            <span className="ph-hero-badge reveal-on-scroll">
              <Heart size={15} fill="currentColor" aria-hidden="true" /> Un proyecto peruano para cuidar mejor
            </span>
            <h1 className="ph-hero-title reveal-on-scroll reveal-delay-1">
              Tu mascota merece su historia de salud <span className="ph-text-gradient">siempre a mano</span>
            </h1>
            <p className="ph-hero-description reveal-on-scroll reveal-delay-2">
              VetBarrio reúne vacunas, cuidados y datos importantes en un
              pasaporte digital para tu mascota. Compártelo con su veterinaria
              solo cuando tú lo decidas.
            </p>
            <div className="ph-hero-buttons reveal-on-scroll reveal-delay-2">
              <Link href="/auth/sign-up" className="ph-btn ph-btn-primary ph-btn-lg">
                Crear pasaporte gratis <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link href="/como-funciona" className="ph-btn ph-btn-outline ph-btn-lg">
                Cómo funciona
              </Link>
            </div>
            <p className="ph-hero-vet-link reveal-on-scroll reveal-delay-3">
              ¿Trabajas en una veterinaria?{" "}
              <Link href="/auth/sign-in" className="ph-hero-vet-anchor">
                Entra al panel de clínica <ArrowRight size={13} aria-hidden="true" />
              </Link>
              {" · "}
              <Link href="/demo" className="ph-hero-vet-anchor">
                Probar el demo
              </Link>
            </p>
            <div className="reveal-on-scroll reveal-delay-3">
              <LandingStats items={stats} />
            </div>
          </div>
          <div className="ph-hero-image reveal-on-scroll reveal-delay-2">
            <div className="ph-hero-image-wrapper">
              <div className="ph-hero-image-bg" aria-hidden="true" />
              <div className="ph-hero-pets">
                <div className="ph-pet-circle ph-pet-1">
                  <Image
                    src="/images/dog-portrait.jpg"
                    alt="Perro mirando a cámara"
                    width={300}
                    height={300}
                    priority
                  />
                </div>
                <div className="ph-pet-circle ph-pet-2">
                  <Image
                    src="/images/cat-portrait.jpg"
                    alt="Gato atento mirando a cámara"
                    width={300}
                    height={300}
                  />
                </div>
                <div className="ph-pet-circle ph-pet-3">
                  <Image
                    src="/images/dog-pug-hoodie.jpg"
                    alt="Pug con buzo"
                    width={300}
                    height={300}
                  />
                </div>
              </div>
              <div className="ph-float-elements" aria-hidden="true">
                <div className="ph-float-element ph-float-paw">
                  <Heart size={20} fill="currentColor" />
                </div>
                <div className="ph-float-element ph-float-star">
                  <Sparkles size={20} />
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="ph-hero-wave" aria-hidden="true">
          <svg viewBox="0 0 1440 120" preserveAspectRatio="none">
            <path d="M0,64 C480,150 960,-20 1440,64 L1440,120 L0,120 Z" fill="currentColor" />
          </svg>
        </div>
      </section>

      {/* ==================== SERVICIOS ==================== */}
      <section className="ph-section ph-services" id="servicios">
        <div className="ph-container">
          <div className="ph-section-header reveal-on-scroll">
            <span className="ph-section-badge">Qué hace VetBarrio</span>
            <h2 className="ph-section-title">Todo lo de tu mascota, organizado</h2>
            <p className="ph-section-description">
              Herramientas simples para que su información de salud esté
              completa, ordenada y lista cuando la necesites.
            </p>
          </div>

          <div className="ph-services-grid">
            {services.map(({ icon: Icon, title, description, emergency }, index) => (
              <article
                className="ph-service-card reveal-on-scroll"
                style={{ ["--delay" as string]: `${index * 0.1}s` }}
                key={title}
              >
                <div className={`ph-service-icon${emergency ? " ph-emergency" : ""}`}>
                  <Icon size={32} aria-hidden="true" />
                </div>
                <h3 className="ph-service-title">{title}</h3>
                <p className="ph-service-description">{description}</p>
                <Link href="/como-funciona" className="ph-service-link">
                  Más información <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== NOSOTROS ==================== */}
      <section className="ph-section ph-about" id="nosotros">
        <div className="ph-about-shape ph-about-shape-1" aria-hidden="true" />
        <div className="ph-about-shape ph-about-shape-2" aria-hidden="true" />
        <div className="ph-container">
          <div className="ph-about-grid">
            <div className="ph-about-image-wrapper reveal-on-scroll">
              <Image
                src="/images/dogs-together.jpg"
                alt="Dos perros juntos en el parque"
                width={700}
                height={468}
                className="ph-about-photo"
              />
              <div className="ph-about-badge ph-about-badge-1">
                <ShieldCheck size={24} aria-hidden="true" />
                <span>Privacidad primero</span>
              </div>
              <div className="ph-about-badge ph-about-badge-2">
                <Heart size={24} fill="currentColor" aria-hidden="true" />
                <span>+200 mascotas</span>
              </div>
            </div>

            <div className="ph-about-content">
              <span className="ph-section-badge reveal-on-scroll">Sobre nosotros</span>
              <h2 className="ph-section-title reveal-on-scroll reveal-delay-1">
                Pasión por el bienestar de tu mascota
              </h2>
              <p className="ph-about-text reveal-on-scroll reveal-delay-1">
                En <strong>VetBarrio</strong> creemos que la información de salud
                de tu mascota no debería estar dispersa en papeles, chats y
                recuerdos. Somos un proyecto universitario peruano que busca
                que cada familia tenga el historial de su compañero ordenado y
                siempre disponible.
              </p>
              <p className="ph-about-text reveal-on-scroll reveal-delay-2">
                Desde tu celular creas su pasaporte digital, registras sus
                vacunas y compartes lo necesario con su veterinaria mediante un
                QR temporal. Simple, gratuito y bajo tu control.
              </p>

              <div className="ph-about-features reveal-on-scroll reveal-delay-2">
                {features.map((feature) => (
                  <div className="ph-feature-item" key={feature}>
                    <ShieldCheck size={20} aria-hidden="true" />
                    <span>{feature}</span>
                  </div>
                ))}
              </div>

              <Link href="/proyecto" className="ph-btn ph-btn-primary reveal-on-scroll reveal-delay-3">
                Conoce el proyecto <ArrowRight size={17} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== MASCOTAS PERDIDAS ==================== */}
      <section className="ph-section ph-perdidas">
        <div className="ph-container">
          <div className="ph-section-header reveal-on-scroll">
            <span className="ph-section-badge">
              <Search size={14} aria-hidden="true" /> Ayúdanos a encontrarlos
            </span>
            <h2 className="ph-section-title">Mascotas perdidas</h2>
            <p className="ph-section-description">
              Si reconoces alguna de estas mascotas, contacta a su familia.
              ¡Cada reencuentro cuenta!
            </p>
          </div>

          <div className="ph-perdidas-card reveal-on-scroll">
            <div className="ph-perdidas-photo">
              <Image
                src="/images/cat-community.jpg"
                alt="Gato curioseando en el barrio"
                width={1000}
                height={688}
                sizes="(max-width: 900px) 100vw, 40vw"
              />
            </div>
            <div className="ph-perdidas-body">
              <h3>¿Viste a alguna de ellas?</h3>
              <p>
                En el tablero comunitario puedes ver los reportes activos de
                mascotas perdidas y encontradas cerca de ti, o publicar el tuyo
                en un minuto para que el barrio te ayude a buscarla.
              </p>
              <Link href="/mascotas-perdidas" className="ph-btn ph-btn-primary">
                Ver el tablero <ArrowRight size={17} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== PARA CLÍNICAS ==================== */}
      <section className="ph-section ph-clinics">
        <div className="ph-container">
          <div className="ph-section-header reveal-on-scroll">
            <span className="ph-section-badge">
              <Stethoscope size={14} aria-hidden="true" /> Para veterinarias
            </span>
            <h2 className="ph-section-title">¿Tienes una clínica veterinaria?</h2>
            <p className="ph-section-description">
              VetBarrio también es el sistema con el que tu clínica lleva historia
              clínica, hospitalización, cirugías, caja e inventario. Desde
              S/ 890 al año, sin instalar nada.
            </p>
          </div>

          <div className="ph-clinics-actions reveal-on-scroll">
            <Link href="/para-clinicas" className="ph-btn ph-btn-primary">
              Ver planes y solicitar acceso <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link href="/demo" className="ph-btn ph-btn-outline">
              Probar la demo
            </Link>
          </div>
        </div>
      </section>

      {/* ==================== CONTACTO ==================== */}
      <section className="ph-section ph-contact" id="contacto">
        <div className="ph-container">
          <div className="ph-section-header reveal-on-scroll">
            <span className="ph-section-badge">Contacto</span>
            <h2 className="ph-section-title">¿Tienes alguna pregunta?</h2>
            <p className="ph-section-description">
              Escríbenos y cuéntanos cómo podemos ayudarte con el pasaporte de
              tu mascota.
            </p>
          </div>

          <div className="ph-contact-grid">
            <div className="ph-contact-info reveal-on-scroll">
              <div className="ph-contact-card">
                <div className="ph-contact-icon"><MapPin size={24} aria-hidden="true" /></div>
                <div className="ph-contact-details">
                  <h4>Ubicación</h4>
                  <p>Lima, Perú</p>
                </div>
              </div>
              <div className="ph-contact-card">
                <div className="ph-contact-icon"><Mail size={24} aria-hidden="true" /></div>
                <div className="ph-contact-details">
                  <h4>Email</h4>
                  <p>hola@vetbarrio.pe</p>
                </div>
              </div>
              <div className="ph-contact-card">
                <div className="ph-contact-icon"><Clock size={24} aria-hidden="true" /></div>
                <div className="ph-contact-details">
                  <h4>Horario de respuesta</h4>
                  <p>Lun - Sáb: 8:00 - 20:00</p>
                </div>
              </div>
              <div className="ph-contact-social">
                <h4>Síguenos</h4>
                <div className="ph-social-links">
                  <a href="#" className="ph-social-link" aria-label="Facebook">
                    <Heart size={18} aria-hidden="true" />
                  </a>
                  <a href="#" className="ph-social-link" aria-label="Instagram">
                    <Sparkles size={18} aria-hidden="true" />
                  </a>
                  <a href="#" className="ph-social-link" aria-label="Comunidad">
                    <QrCode size={18} aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>

            <div className="ph-contact-form-wrapper reveal-on-scroll reveal-delay-1">
              <LandingContactForm />
            </div>
          </div>

          <div className="ph-contact-map reveal-on-scroll">
            <iframe
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3901.980720582058!2d-77.0428137!3d-12.0560437!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x9105c8b5d35b1111%3A0x1234567890abcdef!2sLima%2C%20Per%C3%BA!5e0!3m2!1ses!2spe!4v1701234567890"
              height="400"
              title="Mapa de Lima, Perú"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        </div>
      </section>

      {/* ==================== FOOTER ==================== */}
      <LandingFooter />

      <ScrollReveal />
    </main>
  );
}
