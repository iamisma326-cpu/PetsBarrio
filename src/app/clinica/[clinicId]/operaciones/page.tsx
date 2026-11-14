import { redirect } from "next/navigation";

import { ClinicHeader } from "@/components/clinic/clinic-header";
import { ClinicOperations } from "@/components/clinic/clinic-operations";
import { auth } from "@/lib/auth/server";
import { canManageCampaigns, getClinicAccess, listUserClinics } from "@/lib/clinic/access";

export const dynamic = "force-dynamic";

export const metadata = { title: "Cotizaciones, grooming, hotel y campañas" };

export default async function OperacionesPage({
  params,
}: PageProps<"/clinica/[clinicId]/operaciones">) {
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
            <span className="eyebrow-dot" /> Operaciones
          </p>
          <h1 className="section-title mt-3">Operaciones del día</h1>
          <p className="mt-2 text-sm text-muted sm:text-base">
            Cotizaciones antes de cobrar, grooming y hotel, descuentos con código, y campañas de
            WhatsApp para los tutores.
          </p>
        </div>
        {/* El rol se decide en el servidor: la pantalla no debe ofrecer
            acciones que la API va a rechazar. */}
        <ClinicOperations clinicId={clinicId} canWrite={canManageCampaigns(access.role)} />
      </section>
    </main>
  );
}
