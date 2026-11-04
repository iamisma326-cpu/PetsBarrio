import { notFound } from "next/navigation";
import Image from "next/image";

import { AuthForm } from "@/components/auth-form";
import { LandingHeader } from "@/components/landing-chrome";

export default async function AuthenticationPage({
  params,
}: PageProps<"/auth/[path]">) {
  const { path } = await params;
  if (path !== "sign-in" && path !== "sign-up") notFound();

  const isSignUp = path === "sign-up";

  return (
    <main className="landing auth-page min-h-screen">
      <LandingHeader />
      <section className="landing-shell auth-layout">
        <aside className="auth-photo-panel">
          <Image
            src="/images/dog-welcome.jpg"
            alt="Perro pequeño de compañía mirando a cámara"
            fill
            priority
            sizes="(max-width: 760px) 100vw, 50vw"
          />
          <div className="auth-photo-overlay" />
          <div className="auth-photo-copy">
            <p className="auth-photo-eyebrow">VetBarrio · Perú</p>
            <h1>
              Cada historia de cuidado
              <span> merece estar cerca.</span>
            </h1>
            <p>
              Organiza su información de salud y compártela con quien la cuida.
            </p>
            <span className="auth-photo-note">Para perros, gatos y sus familias.</span>
          </div>
        </aside>
        <div className="auth-content">
          <div className="auth-intro">
            <p className="eyebrow"><span className="eyebrow-dot" /> Tu cuenta, tu control</p>
            <h2 className="section-title mt-4">
              {isSignUp ? "Empieza el pasaporte de tu mascota." : "Qué bueno verte de nuevo."}
            </h2>
            <p className="mt-4 max-w-md leading-7 text-muted">
              {isSignUp
                ? "Crea una cuenta para organizar la información importante y compartirla de forma segura con su veterinaria."
                : "Inicia sesión para ver las mascotas y los accesos temporales que administras."}
            </p>
          </div>
          <div className="auth-form-wrap">
            <h3 className="mb-4 text-xl font-semibold">
              {isSignUp ? "Crear cuenta" : "Iniciar sesión"}
            </h3>
            <AuthForm mode={path} />
            <p className="mt-4 text-center text-xs leading-5 text-muted">
              Al continuar, tus datos se usan para ofrecer las funciones de VetBarrio.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
