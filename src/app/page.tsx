import Link from "next/link";
import { ArrowRight, HeartHandshake, LockKeyhole, QrCode, ShieldCheck } from "lucide-react";

const benefits = [
  {
    icon: QrCode,
    title: "Comparte con control",
    description: "Envía a una veterinaria solo la información que necesita y revoca el acceso cuando quieras.",
  },
  {
    icon: ShieldCheck,
    title: "Tu historial, contigo",
    description: "Ten vacunas y cuidados importantes organizados en un pasaporte digital.",
  },
  {
    icon: HeartHandshake,
    title: "Más cuidado, menos papeles",
    description: "Una ficha sencilla para acompañar a tu mascota en cada consulta.",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden">
      <header className="page-shell flex items-center justify-between py-5">
        <Link href="/" className="brand-lockup" aria-label="VetBarrio, inicio">
          <span className="brand-mark">V</span>
          <span>VetBarrio</span>
        </Link>
        <nav className="flex items-center gap-2 sm:gap-3" aria-label="Navegación principal">
          <Link className="button button-quiet px-3 sm:px-5" href="/auth/sign-in">
            Iniciar sesión
          </Link>
          <Link className="button button-primary px-3 sm:px-5" href="/auth/sign-up">
            <span className="hidden sm:inline">Crear cuenta</span>
            <span className="sm:hidden">Registrarme</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </nav>
      </header>

      <section className="page-shell grid items-center gap-12 pb-16 pt-12 md:grid-cols-[1.05fr_.95fr] md:pb-24 md:pt-20">
        <div className="relative z-10">
          <p className="eyebrow"><span className="eyebrow-dot" /> Cuidado que te acompaña</p>
          <h1 className="hero-title mt-5 max-w-3xl">
            La salud de tu mascota, <span className="text-green">siempre contigo.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
            Un pasaporte digital para compartir vacunas y cuidados con su veterinaria.
            Tú eliges qué mostrar y por cuánto tiempo.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/auth/sign-up" className="button button-primary min-h-12 justify-center px-6">
              Crear pasaporte gratis <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <a href="#como-funciona" className="button button-secondary min-h-12 justify-center px-6">
              Conoce cómo funciona
            </a>
          </div>
          <div className="mt-7 flex items-center gap-2 text-sm text-muted">
            <LockKeyhole size={15} className="text-green" aria-hidden="true" />
            <span>Tu información no se comparte sin tu permiso.</span>
          </div>
        </div>

        <div className="hero-card-wrap" aria-label="Vista de ejemplo de un pasaporte veterinario">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <article className="pet-passport">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">Pasaporte de salud</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight">Mora</h2>
                <p className="mt-1 text-sm text-muted">Gatita · 3 años</p>
              </div>
              <div className="pet-avatar" aria-hidden="true">M</div>
            </div>
            <div className="mt-7 rounded-2xl bg-sand p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Vacunas al día</p>
                  <p className="mt-1 text-xs text-muted">Último registro · 12 ago 2026</p>
                </div>
                <span className="status-pill">Verificado</span>
              </div>
              <div className="passport-progress mt-4"><span /></div>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
              <div>
                <p className="text-xs text-muted">Compartir con veterinaria</p>
                <p className="mt-1 text-sm font-medium">Acceso temporal</p>
              </div>
              <div className="qr-mini" aria-hidden="true"><QrCode size={25} /></div>
            </div>
          </article>
          <div className="floating-note">
            <span className="floating-check"><ShieldCheck size={17} aria-hidden="true" /></span>
            <span><strong>Privado por diseño</strong><small>Revoca el acceso cuando quieras</small></span>
          </div>
          <div className="floating-paw" aria-hidden="true">✦</div>
        </div>
      </section>

      <section id="como-funciona" className="page-shell pb-20 pt-6 sm:pb-28">
        <div className="section-heading">
          <p className="eyebrow">Simple para ti y útil para su veterinaria</p>
          <h2 className="section-title mt-3">Un cuidado más conectado.</h2>
        </div>
        <div className="mt-9 grid gap-4 md:grid-cols-3">
          {benefits.map(({ icon: Icon, title, description }, index) => (
            <article className="benefit-card" key={title}>
              <span className="benefit-icon"><Icon size={21} aria-hidden="true" /></span>
              <p className="mt-6 text-xs font-semibold uppercase tracking-[.15em] text-muted">0{index + 1}</p>
              <h3 className="mt-2 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{description}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="page-shell flex flex-col gap-3 border-t border-line py-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <span>VetBarrio · Proyecto universitario de innovación</span>
        <span>Tu veterinario sigue siendo quien mejor cuida de su salud.</span>
      </footer>
    </main>
  );
}
