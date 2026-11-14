import { redirect } from "next/navigation";

import { ClinicHeader } from "@/components/clinic/clinic-header";
import { ClinicPreventive } from "@/components/clinic/clinic-preventive";
import { auth } from "@/lib/auth/server";
import { getClinicAccess, listUserClinics } from "@/lib/clinic/access";
import { canWriteClinicalRecords } from "@/lib/clinic/roles";

export const dynamic = "force-dynamic";

export default async function ClinicPreventivePage({
  params,
}: PageProps<"/clinica/[clinicId]/preventivos">) {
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
          <p className="eyebrow">
            <span className="eyebrow-dot" /> Prevención
          </p>
          <h1 className="section-title mt-3">Planes preventivos</h1>
          <p className="mt-2 text-sm text-muted sm:text-base">
            Antipulgas y desparasitación: qué se aplicó, cuándo toca la siguiente y a quién avisar.
          </p>
        </div>

        <ClinicPreventive
          clinicId={clinicId}
          canWrite={canWriteClinicalRecords(access.role)}
        />
      </section>
    </main>
  );
}
