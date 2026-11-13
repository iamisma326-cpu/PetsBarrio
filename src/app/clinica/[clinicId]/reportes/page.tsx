import { redirect } from "next/navigation";

import { ClinicHeader } from "@/components/clinic/clinic-header";
import { ClinicReports } from "@/components/clinic/clinic-reports";
import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess, listUserClinics } from "@/lib/clinic/access";

export const dynamic = "force-dynamic";

export default async function ClinicReportsPage({
  params,
}: PageProps<"/clinica/[clinicId]/reportes">) {
  const { clinicId } = await params;
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) redirect("/clinica");

  // Los reportes son las cifras del negocio, no información clínica: solo los
  // ve la administración.
  if (!canManageCash(access.role)) redirect(`/clinica/${clinicId}`);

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
          <p className="eyebrow">
            <span className="eyebrow-dot" /> Negocio
          </p>
          <h1 className="section-title mt-3">Reportes</h1>
          <p className="mt-2 text-sm text-muted sm:text-base">
            Cómo va la clínica este mes: ingresos, lo que más se vende y qué pacientes llegan.
          </p>
        </div>
        <ClinicReports clinicId={clinicId} />
      </section>
    </main>
  );
}
