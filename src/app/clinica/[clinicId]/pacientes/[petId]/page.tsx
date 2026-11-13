import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ClinicHeader } from "@/components/clinic/clinic-header";
import { ClinicPatientDetail } from "@/components/clinic/clinic-patient-detail";
import { auth } from "@/lib/auth/server";
import { getClinicAccess, getClinicPatientPet, getPetOwnerPhone, listUserClinics } from "@/lib/clinic/access";
import { vaccinationsView } from "@/lib/clinic/queries";

export const dynamic = "force-dynamic";

export default async function ClinicPatientPage({
  params,
}: PageProps<"/clinica/[clinicId]/pacientes/[petId]">) {
  const { clinicId, petId } = await params;
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) redirect("/clinica");

  const userClinics = await listUserClinics(session.user.id);

  const pet = await getClinicPatientPet(clinicId, petId);
  if (!pet) notFound();

  const vaccinations = await vaccinationsView(petId);
  const ownerPhone = await getPetOwnerPhone(clinicId, petId);

  return (
    <main className="min-h-screen">
      <ClinicHeader
        clinicId={clinicId}
        clinicName={access.clinicName}
        role={access.role}
        clinics={userClinics}
      />
      <section className="page-shell pb-16 pt-5 sm:pt-10">
        <Link
          href={`/clinica/${clinicId}/pacientes`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-[#1e8449]"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Volver a pacientes
        </Link>

        <div className="mt-4">
          <p className="eyebrow"><span className="eyebrow-dot" /> Historia clínica</p>
          <h1 className="section-title mt-3">{pet.name}</h1>
          <p className="mt-2 text-sm text-muted sm:text-base">
            Las vacunas vienen del pasaporte del tutor; las atenciones son de tu clínica.
          </p>
        </div>

        <ClinicPatientDetail
          clinicId={clinicId}
          clinicName={access.clinicName}
          petId={petId}
          pet={pet}
          vaccinations={vaccinations}
          ownerPhone={ownerPhone}
          canWrite={access.role === "owner" || access.role === "vet"}
        />
      </section>
    </main>
  );
}
