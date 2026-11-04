import { notFound } from "next/navigation";

import { AuthForm } from "@/components/auth-form";
import { SiteHeader } from "@/components/site-header";

export default async function AuthenticationPage({
  params,
}: PageProps<"/auth/[path]">) {
  const { path } = await params;
  if (path !== "sign-in" && path !== "sign-up") notFound();

  const isSignUp = path === "sign-up";

  return (
    <main className="min-h-screen">
      <SiteHeader />
      <section className="page-shell grid min-h-[calc(100vh-5rem)] items-center gap-10 py-8 md:grid-cols-2 md:py-14">
        <div className="max-w-lg">
          <p className="eyebrow"><span className="eyebrow-dot" /> Tu cuenta, tu control</p>
          <h1 className="section-title mt-4">
            {isSignUp ? "Empieza el pasaporte de tu mascota." : "Qué bueno verte de nuevo."}
          </h1>
          <p className="mt-4 max-w-md leading-7 text-muted">
            {isSignUp
              ? "Crea una cuenta para organizar la información importante y compartirla de forma segura con su veterinaria."
              : "Inicia sesión para ver las mascotas y los accesos temporales que administras."}
          </p>
        </div>
        <div className="mx-auto w-full max-w-md">
          <h2 className="mb-4 text-xl font-semibold">
            {isSignUp ? "Crear cuenta" : "Iniciar sesión"}
          </h2>
          <AuthForm mode={path} />
          <p className="mt-4 text-center text-xs leading-5 text-muted">
            Al continuar, tus datos se usan para ofrecer las funciones de VetBarrio.
          </p>
        </div>
      </section>
    </main>
  );
}
