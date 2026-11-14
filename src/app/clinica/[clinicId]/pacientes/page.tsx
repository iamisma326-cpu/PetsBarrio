import { redirect } from "next/navigation";

import { ClinicHeader } from "@/components/clinic/clinic-header";
import { ClinicPatients } from "@/components/clinic/clinic-patients";
import { auth } from "@/lib/auth/server";
import { getClinicAccess, listUserClinics } from "@/lib/clinic/access";

export const dynamic = "force-dynamic";

export default async function ClinicPatientsPage({ params }: PageProps<"/clinica/[clinicId]/pacientes">) {
  const { clinicId } = await params;
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) redirect("/clinica");

  const userClinics = await listUserClinics(session.user.id);

  return (
    <main className="min-h-screen">
      <ClinicHeader
        clinicId={clinicId}
        clinicName={access.clinicName}
        role={access.role}
        clinics={userClinics}
      />
      <section className="page-shell pb-16 pt-5 sm:pt-10">
        <div>
          <p className="eyebrow"><span className="eyebrow-dot" /> Historias clínicas</p>
          <h1 className="section-title mt-3">Pacientes</h1>
          <p className="mt-2 text-sm text-muted sm:text-base">
            Cada mascota conserva su pasaporte. Aquí ves las atenciones que registró tu clínica.
          </p>
          <p className="mt-3 text-sm">
            <a
              href={`/clinica/${clinicId}/importar`}
              className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:text-emerald-800"
            >
              ¿Vienes de historias en papel o de una hoja de cálculo? Impórtalos desde Excel →
            </a>
          </p>
        </div>
        <ClinicPatients clinicId={clinicId} canWrite={access.role === "owner" || access.role === "vet"} />
      </section>
    </main>
  );
}
