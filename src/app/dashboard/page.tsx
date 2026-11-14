import { CalendarPlus, PawPrint, Stethoscope } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { DashboardHeader } from "@/components/dashboard-header";
import { FunctionStatus } from "@/components/function-status";
import { LivePets } from "@/components/live-pets";
import { NewPetLink } from "@/components/new-pet-link";
import { auth } from "@/lib/auth/server";
import { listUserClinics } from "@/lib/clinic/access";
import { esAdminActual } from "@/lib/platform/admin-server";
import { loadLivePets } from "@/lib/realtime/pets";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const userClinics = await listUserClinics(session.user.id);
  // Se consulta para que un administrador de la plataforma tenga por dónde
  // llegar a `/admin`: sin este flag su portal de tutor no ofrecía ninguna
  // entrada y el panel quedaba inalcanzable salvo escribiendo la URL.
  const { ok: esAdmin } = await esAdminActual();

  const { initialData, sealedQuery } = await loadLivePets(session.user.id);
  const realtimeUrl = process.env.NEON_REALTIME_URL;
  if (!realtimeUrl) throw new Error("NEON_REALTIME_URL is required for the live pet list.");

  return (
    <main className="min-h-screen">
      <DashboardHeader
        name={session.user.name || session.user.email || "Tutor"}
        clinics={userClinics}
        esAdmin={esAdmin}
      />
      <section className="page-shell pb-16 pt-5 sm:pt-10">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow"><span className="eyebrow-dot" /> Tu espacio</p>
            <h1 className="section-title mt-3">Hola, {session.user.name?.split(" ")[0] || "tutor"}.</h1>
            <p className="mt-2 text-sm text-muted sm:text-base">Aquí comienza el cuidado que los acompaña.</p>
          </div>
          <div className="hidden sm:block"><NewPetLink /></div>
        </div>

        <section className="mt-8" aria-labelledby="pets-heading">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <PawPrint size={19} className="text-green" aria-hidden="true" />
              <h2 id="pets-heading" className="text-lg font-semibold">Mis mascotas</h2>
            </div>
            <div className="sm:hidden"><NewPetLink /></div>
          </div>
          <LivePets url={realtimeUrl} sealedQuery={sealedQuery} initialData={initialData} />
        </section>

        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <article className="surface-card">
            <h2 className="font-semibold">Tu pasaporte, bajo tu control</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Comparte solo las vacunas que elijas con un enlace temporal. Puedes revocarlo cuando termine la consulta.
            </p>
          </article>
          <article className="surface-card">
            <h2 className="font-semibold">¿Trabajas en una veterinaria?</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Lleva citas, historia clínica y caja desde el módulo de clínica. El pasaporte de tus
              pacientes sigue siendo suyo.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/clinicas" className="button button-quiet">
                <CalendarPlus size={15} aria-hidden="true" />
                Buscar clínica
              </Link>
              <Link href="/clinica" className="button button-quiet">
                <Stethoscope size={15} aria-hidden="true" />
                Modo clínica
              </Link>
            </div>
          </article>
          <article className="surface-card">
            <h2 className="font-semibold">Conectividad del proyecto</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Neon Auth protege tu cuenta; Postgres almacena el pasaporte y Realtime mantiene la lista actualizada.
            </p>
            <FunctionStatus />
          </article>
        </div>
      </section>
    </main>
  );
}
