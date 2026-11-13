import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ClinicStamp, SignatureScribble } from "@/components/clinic/clinic-stamp";
import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { getPrescriptionDocument } from "@/lib/clinic/prescriptions";

export const dynamic = "force-dynamic";

const SPECIES_LABELS: Record<string, string> = {
  dog: "Canino",
  cat: "Felino",
  bird: "Ave",
  rabbit: "Conejo",
  "guinea-pig": "Cuy",
  hamster: "Hámster",
  fish: "Pez",
  reptile: "Reptil",
  other: "Otra especie",
};

function formatDate(value: Date | string | null): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(`${value}T00:00:00`) : value;
  return date.toLocaleDateString("es-PE", { day: "2-digit", month: "long", year: "numeric" });
}

/**
 * Receta imprimible.
 *
 * El CSS de impresión vive en `globals.css` bajo `.prescription-print`:
 * oculta la navegación y deja solo el documento en la hoja.
 */
export default async function PrescriptionPrintPage({
  params,
}: PageProps<"/clinica/[clinicId]/recetas/[prescriptionId]">) {
  const { clinicId, prescriptionId } = await params;
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) redirect("/clinica");

  const doc = await getPrescriptionDocument(clinicId, prescriptionId);
  if (!doc) notFound();

  const specialty = SPECIES_LABELS[doc.pet.speciesCode] ?? doc.pet.speciesCode;

  return (
    <main className="prescription-page">
      <div className="prescription-toolbar">
        <Link href={`/clinica/${clinicId}/pacientes/${doc.pet.id}`} className="prescription-back">
          ← Volver a la ficha
        </Link>
        <span className="prescription-hint">Usa Ctrl/Cmd + P para imprimir</span>
      </div>

      <article className="prescription-print" id="receta">
        <header className="prescription-header">
          <div>
            <h1 className="prescription-clinic">{doc.clinic.name}</h1>
            {doc.clinic.legalName ? (
              <p className="prescription-legal">{doc.clinic.legalName}</p>
            ) : null}
            <p className="prescription-clinic-meta">
              {[doc.clinic.address, doc.clinic.district, doc.clinic.city]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="prescription-clinic-meta">
              {[
                doc.clinic.ruc ? `RUC ${doc.clinic.ruc}` : null,
                doc.clinic.phone,
                doc.clinic.email,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className="prescription-title-block">
            <p className="prescription-title">RECETA VETERINARIA</p>
            <p className="prescription-number">N.º {doc.id.slice(0, 8).toUpperCase()}</p>
            <p className="prescription-date">{formatDate(doc.createdAt)}</p>
          </div>
        </header>

        <section className="prescription-patient">
          <div>
            <p className="prescription-label">Paciente</p>
            <p className="prescription-value">{doc.pet.name}</p>
          </div>
          <div>
            <p className="prescription-label">Especie</p>
            <p className="prescription-value">{specialty}</p>
          </div>
          <div>
            <p className="prescription-label">Tutor</p>
            <p className="prescription-value">{doc.tutor.name ?? "—"}</p>
          </div>
          <div>
            <p className="prescription-label">Teléfono</p>
            <p className="prescription-value">{doc.tutor.phone ?? "—"}</p>
          </div>
          {doc.diagnosis ? (
            <div className="prescription-full">
              <p className="prescription-label">Diagnóstico</p>
              <p className="prescription-value">{doc.diagnosis}</p>
            </div>
          ) : null}
        </section>

        <section className="prescription-body">
          <table className="prescription-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Medicamento</th>
                <th scope="col">Dosis</th>
                <th scope="col">Frecuencia</th>
                <th scope="col">Duración</th>
                <th scope="col">Cantidad</th>
              </tr>
            </thead>
            <tbody>
              {doc.items.map((item, index) => (
                <tr key={item.id}>
                  <td>{index + 1}</td>
                  <td>
                    <strong>{item.medicationName}</strong>
                    {item.presentation ? (
                      <span className="prescription-presentation"> — {item.presentation}</span>
                    ) : null}
                    {item.notes ? <p className="prescription-item-note">{item.notes}</p> : null}
                  </td>
                  <td>{item.dose}</td>
                  <td>{item.frequency}</td>
                  <td>{item.durationDays ? `${item.durationDays} días` : "—"}</td>
                  <td>{item.quantity ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {doc.instructions ? (
          <section className="prescription-instructions">
            <p className="prescription-label">Indicaciones</p>
            <p>{doc.instructions}</p>
          </section>
        ) : null}

        {doc.validUntil ? (
          <p className="prescription-validity">
            Receta válida hasta el {formatDate(doc.validUntil)}
          </p>
        ) : null}

        <footer className="prescription-footer">
          <div className="prescription-signature">
            {/* La rúbrica va sobre la línea: es una guía para firmar a mano,
                no una firma digital con validez legal. */}
            <SignatureScribble name={doc.prescribedByName} />
            <div className="prescription-signature-line" />
            <p className="prescription-value">{doc.prescribedByName}</p>
            <p className="prescription-label">
              Médico Veterinario{doc.licenseNumber ? ` · ${doc.licenseNumber}` : ""}
            </p>
          </div>

          <div className="prescription-stamp-block">
            <ClinicStamp
              clinicName={doc.clinic.name}
              city={doc.clinic.city}
              licenseNumber={doc.licenseNumber}
              createdAt={doc.createdAt}
            />
          </div>

          <p className="prescription-disclaimer">
            Esta receta fue emitida tras una evaluación clínica. No modifique la dosis sin
            consultar a su médico veterinario. Válida con la firma del profesional.
          </p>
        </footer>
      </article>
    </main>
  );
}
