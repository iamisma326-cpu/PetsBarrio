import { ClinicOperations } from "@/components/clinic/clinic-operations";

export const metadata = { title: "Cotizaciones, grooming y hotel" };

export default async function OperacionesPage({
  params,
}: PageProps<"/clinica/[clinicId]/operaciones">) {
  const { clinicId } = await params;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Operaciones del día</h1>
        <p className="text-sm text-slate-600">
          Cotizaciones antes de cobrar, servicios de grooming y estancias de hotel, y los
          descuentos con código y vigencia que se pueden aplicar en caja.
        </p>
      </div>
      <ClinicOperations clinicId={clinicId} />
    </div>
  );
}
