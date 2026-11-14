import { redirect } from "next/navigation";

import { ClinicHeader } from "@/components/clinic/clinic-header";
import { ImportadorExcel } from "@/components/clinic/importador-excel";
import { auth } from "@/lib/auth/server";
import { getClinicAccess, listUserClinics } from "@/lib/clinic/access";

export const dynamic = "force-dynamic";

/**
 * Apartado de importación: la promesa del landing es que si la clínica tiene
 * sus pacientes y tutores en una hoja de cálculo, los ayudamos a meterlos al
 * sistema sin costo durante la puesta en marcha. Esta página es ese "sin
 * costo": la hace la propia clínica, con la plantilla y sin soporte humano.
 */
export default async function ClinicImportarPage({ params }: PageProps<"/clinica/[clinicId]/importar">) {
  const { clinicId } = await params;
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) redirect("/clinica");

  const userClinics = await listUserClinics(session.user.id);
  const puedeEscribir = access.role === "owner" || access.role === "vet";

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
          <p className="eyebrow"><span className="eyebrow-dot" /> Puesta en marcha</p>
          <h1 className="section-title mt-3">Importar desde Excel</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted sm:text-base">
            ¿Tienes tus pacientes y tutores en una hoja de cálculo o en historias de papel? Sube tu
            archivo aquí: revisamos cada fila, te mostramos qué se va a crear y nada se toca hasta que
            confirmes. Sin costo, como prometimos.
          </p>
        </div>

        <div className="mt-6">
          <ImportadorExcel clinicId={clinicId} puedeEscribir={puedeEscribir} />
        </div>

        <div className="mt-8 max-w-2xl rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-600">
          <p className="font-semibold text-stone-800">Cómo se llena la plantilla</p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5">
            <li><strong>Hoja Tutores:</strong> una fila por tutor. Nombres y los dos apellidos son obligatorios (igual que en el alta manual).</li>
            <li><strong>Hoja Pacientes:</strong> una fila por mascota. Especie acepta perro, gato u otra.</li>
            <li>Cada mascota se enlaza a su tutor con el <strong>teléfono del tutor</strong>: debe coincidir con un teléfono de la hoja Tutores o de un tutor ya registrado.</li>
            <li>Las fechas pueden ser 12/03/2021 o 2021-03-12. Si solo sabes el año, usa la columna Año de nacimiento.</li>
            <li>Si una mascota ya existe (mismo microchip o mismo tutor y nombre), se omite y te avisamos: no se duplica nada.</li>
          </ul>
        </div>
      </section>
    </main>
  );
}
