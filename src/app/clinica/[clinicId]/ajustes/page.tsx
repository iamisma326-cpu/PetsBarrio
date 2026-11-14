import { redirect } from "next/navigation";

import { ClinicHeader } from "@/components/clinic/clinic-header";
import { ClinicSettings } from "@/components/clinic/clinic-settings";
import { auth } from "@/lib/auth/server";
import { canAdministerClinic, getClinicAccess, listUserClinics } from "@/lib/clinic/access";

export const dynamic = "force-dynamic";

export default async function ClinicSettingsPage({ params }: PageProps<"/clinica/[clinicId]/ajustes">) {
  const { clinicId } = await params;
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const access = await getClinicAccess(session.user.id, clinicId, { permitirInactiva: true });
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
          <p className="eyebrow"><span className="eyebrow-dot" /> Configuración</p>
          <h1 className="section-title mt-3">Ajustes</h1>
          <p className="mt-2 text-sm text-muted sm:text-base">
            Datos públicos de la clínica, catálogo de servicios y equipo.
          </p>
        </div>
        <ClinicSettings
          clinicId={clinicId}
          canAdminister={canAdministerClinic(access.role)}
          person={access.person}
        />
      </section>
    </main>
  );
}
