import { redirect } from "next/navigation";

import { DashboardHeader } from "@/components/dashboard-header";
import { ClinicOnboarding } from "@/components/clinic/clinic-onboarding";
import { auth } from "@/lib/auth/server";
import { listUserClinics } from "@/lib/clinic/access";

export const dynamic = "force-dynamic";

export default async function ClinicHomePage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const clinics = await listUserClinics(session.user.id);

  // Si ya trabaja en una sola clínica, entra directo a ella.
  if (clinics.length === 1) {
    redirect(`/clinica/${clinics[0].clinicId}`);
  }

  return (
    <main className="min-h-screen">
      <DashboardHeader name={session.user.name || session.user.email || "Veterinario"} />
      <section className="page-shell pb-16 pt-5 sm:pt-10">
        <div>
          <p className="eyebrow"><span className="eyebrow-dot" /> Modo clínica</p>
          <h1 className="section-title mt-3">Tu veterinaria, en orden.</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted sm:text-base">
            Gestiona pacientes, citas, historia clínica y caja. El pasaporte del tutor sigue siendo suyo:
            la clínica lo lee y le agrega atenciones, nunca lo reemplaza.
          </p>
        </div>

        <ClinicOnboarding clinics={clinics} />
      </section>
    </main>
  );
}
