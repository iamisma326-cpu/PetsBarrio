import { redirect } from "next/navigation";

import { ClinicHeader } from "@/components/clinic/clinic-header";
import { ClinicOwners } from "@/components/clinic/clinic-owners";
import { auth } from "@/lib/auth/server";
import { getClinicAccess, listUserClinics } from "@/lib/clinic/access";
import { countOwners, countPetsWithoutOwner } from "@/lib/clinic/owners";

export const dynamic = "force-dynamic";

export default async function ClinicOwnersPage({ params }: PageProps<"/clinica/[clinicId]/propietarios">) {
  const { clinicId } = await params;
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) redirect("/clinica");

  const userClinics = await listUserClinics(session.user.id);
  const [totalOwners, sinTutor] = await Promise.all([
    countOwners(clinicId),
    countPetsWithoutOwner(clinicId),
  ]);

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
          <p className="eyebrow"><span className="eyebrow-dot" /> Contacto y facturación</p>
          <h1 className="section-title mt-3">Propietarios</h1>
          <p className="mt-2 text-sm text-muted sm:text-base">
            Los tutores se editan una sola vez: si cambian de teléfono, el cambio alcanza a todas
            sus mascotas y a los avisos por WhatsApp.
          </p>
          <p className="mt-3 text-sm">
            <a
              href={`/clinica/${clinicId}/importar`}
              className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:text-emerald-800"
            >
              ¿Tienes tus tutores en una hoja de cálculo? Impórtalos desde Excel →
            </a>
          </p>
        </div>

        {sinTutor > 0 ? (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {sinTutor} mascota{sinTutor === 1 ? "" : "s"} sin tutor asignado. Esas fichas no pueden
            avisar por WhatsApp.
          </p>
        ) : null}

        <p className="mt-4 text-sm text-muted">
          {totalOwners} tutor{totalOwners === 1 ? "" : "es"} registrado
          {totalOwners === 1 ? "" : "s"}.
        </p>

        <ClinicOwners
          clinicId={clinicId}
          canWrite={access.role === "owner" || access.role === "vet"}
        />
      </section>
    </main>
  );
}
