import { redirect } from "next/navigation";

import { ClinicHeader } from "@/components/clinic/clinic-header";
import { ClinicCash } from "@/components/clinic/clinic-cash";
import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess, listUserClinics } from "@/lib/clinic/access";

export const dynamic = "force-dynamic";

export default async function ClinicCashPage({ params }: PageProps<"/clinica/[clinicId]/caja">) {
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
          <p className="eyebrow"><span className="eyebrow-dot" /> Finanzas</p>
          <h1 className="section-title mt-3">Caja</h1>
          <p className="mt-2 text-sm text-muted sm:text-base">
            Registra los cobros del día y revisa lo que queda pendiente.
          </p>
        </div>
        <ClinicCash
          clinicId={clinicId}
          clinicName={access.clinicName}
          canManage={canManageCash(access.role)}
        />
      </section>
    </main>
  );
}
