import { redirect } from "next/navigation";

import { ClinicHeader } from "@/components/clinic/clinic-header";
import { ClinicInventory } from "@/components/clinic/clinic-inventory";
import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess, listUserClinics } from "@/lib/clinic/access";

export const dynamic = "force-dynamic";

export default async function ClinicInventoryPage({
  params,
}: PageProps<"/clinica/[clinicId]/inventario">) {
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
            <span className="eyebrow-dot" /> Almacén
          </p>
          <h1 className="section-title mt-3">Inventario</h1>
          <p className="mt-2 text-sm text-muted sm:text-base">
            Vacunas, medicamentos y alimento. El stock se mueve con cada compra y cada venta.
          </p>
        </div>
        <ClinicInventory clinicId={clinicId} canManage={canManageCash(access.role)} />
      </section>
    </main>
  );
}
