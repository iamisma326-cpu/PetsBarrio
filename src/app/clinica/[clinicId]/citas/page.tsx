import { redirect } from "next/navigation";

import { ClinicHeader } from "@/components/clinic/clinic-header";
import { ClinicAppointments } from "@/components/clinic/clinic-appointments";
import { auth } from "@/lib/auth/server";
import { getClinicAccess, listUserClinics } from "@/lib/clinic/access";

export const dynamic = "force-dynamic";

export default async function ClinicAppointmentsPage({
  params,
  searchParams,
}: PageProps<"/clinica/[clinicId]/citas">) {
  const { clinicId } = await params;
  const query = await searchParams;
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) redirect("/clinica");

  const userClinics = await listUserClinics(session.user.id);

  const scope = typeof query.scope === "string" ? query.scope : "all";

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
          <p className="eyebrow"><span className="eyebrow-dot" /> Agenda</p>
          <h1 className="section-title mt-3">Citas</h1>
          <p className="mt-2 text-sm text-muted sm:text-base">
            Confirma las solicitudes de los tutores y registra la atención al terminar.
          </p>
        </div>
        <ClinicAppointments clinicId={clinicId} initialScope={scope} />
      </section>
    </main>
  );
}
