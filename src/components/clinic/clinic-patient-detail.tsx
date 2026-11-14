"use client";

import { FilePlus2, FileText, Loader2, ShieldCheck } from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";

import { ClinicAttachments } from "./clinic-attachments";
import { ClinicLab } from "./clinic-lab";
import { ConsultationCharges } from "./consultation-charges";
import { ClinicTimeline } from "./clinic-timeline";
import { ClinicWeightChart } from "./clinic-weight-chart";
import { PatientPortal } from "./patient-portal";
import { PrescriptionForm, PrescriptionList } from "./prescription-form";
import { soapSections } from "@/lib/clinic/soap";

type Pet = {
  id: string;
  name: string;
  speciesCode: string;
  breedCode: string | null;
  birthDate: string | null;
  birthYear: number | null;
  weightKg: string | null;
  allergies: string | null;
  medicalConditions: string | null;
  notes: string | null;
};

type Vaccination = {
  id: string;
  vaccineName: string;
  administeredOn: string;
  nextDueOn: string | null;
};

type Entry = {
  id: string;
  entryType: string;
  title: string;
  body: string;
  subjective: string | null;
  objective: string | null;
  assessment: string | null;
  /** Apartado P del SOAP: el razonamiento escrito. */
  planNotes: string | null;
  weightKg: string | null;
  temperatureC: string | null;
  heartRateBpm: number | null;
  respiratoryRateRpm: number | null;
  plan?: {
    item: string;
    dose: string | null;
    frequency: string | null;
    durationDays: number | null;
  }[];
  diagnosis: string | null;
  treatment: string | null;
  followUpOn: string | null;
  createdAt: string;
  authorName: string;
};

type Prescription = {
  id: string;
  createdAt: string;
  prescribedByName: string;
  items: { id: string; medicationName: string; dose: string; frequency: string }[];
};

const ENTRY_TYPES = [
  { value: "consulta", label: "Consulta" },
  { value: "vacunacion", label: "Vacunación" },
  { value: "desparasitacion", label: "Desparasitación" },
  { value: "cirugia", label: "Cirugía" },
  { value: "estetica", label: "Estética" },
  { value: "laboratorio", label: "Laboratorio" },
  { value: "nota", label: "Nota" },
];

const TYPE_LABELS: Record<string, string> = Object.fromEntries(
  ENTRY_TYPES.map((type) => [type.value, type.label]),
);

export function ClinicPatientDetail({
  clinicId,
  clinicName,
  petId,
  pet,
  vaccinations,
  ownerPhone,
  canWrite,
}: {
  clinicId: string;
  /** Va en el mensaje de WhatsApp al compartir una receta. */
  clinicName: string;
  petId: string;
  pet: Pet;
  vaccinations: Vaccination[];
  /** Teléfono del tutor, ya en formato internacional; `null` si no hay. */
  ownerPhone: string | null;
  canWrite: boolean;
}) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showPrescriptionForm, setShowPrescriptionForm] = useState(false);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/clinics/${clinicId}/patients/${petId}/entries`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos cargar la historia.");
        return;
      }
      setEntries(result.entries ?? []);

      const rxResponse = await fetch(
        `/api/clinics/${clinicId}/patients/${petId}/prescriptions`,
        { cache: "no-store" },
      );
      if (rxResponse.ok) {
        const rxResult = await rxResponse.json();
        setPrescriptions(rxResult.prescriptions ?? []);
      }
    } catch {
      setError("No pudimos cargar la historia. Revisa tu conexión.");
    } finally {
      setLoading(false);
    }
  }, [clinicId, petId]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void load();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [load]);

  async function saveEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    const formEl = event.currentTarget;
    const form = new FormData(formEl);

    const numeric = (name: string) => {
      const raw = String(form.get(name) ?? "").trim();
      return raw === "" ? undefined : Number(raw);
    };

    try {
      const response = await fetch(`/api/clinics/${clinicId}/patients/${petId}/entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryType: String(form.get("entryType") ?? "consulta"),
          title: String(form.get("title") ?? ""),
          body: String(form.get("body") ?? ""),
          subjective: String(form.get("subjective") ?? ""),
          objective: String(form.get("objective") ?? ""),
          assessment: String(form.get("assessment") ?? ""),
          planNotes: String(form.get("planNotes") ?? ""),
          weightKg: numeric("weightKg"),
          temperatureC: numeric("temperatureC"),
          heartRateBpm: numeric("heartRateBpm"),
          respiratoryRateRpm: numeric("respiratoryRateRpm"),
          diagnosis: String(form.get("diagnosis") ?? ""),
          treatment: String(form.get("treatment") ?? ""),
          followUpOn: String(form.get("followUpOn") ?? ""),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos guardar la atención.");
        return;
      }
      setMessage("Atención registrada.");
      setShowForm(false);
      formEl.reset();
      await load();
    } catch {
      setError("No pudimos guardar la atención. Revisa tu conexión.");
    } finally {
      setPending(false);
    }
  }

  const dateFormatter = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="mt-6 grid gap-5 lg:grid-cols-[320px_1fr]">
      <aside className="grid gap-4 content-start">
        <article className="form-card">
          <h2 className="font-semibold">Datos del paciente</h2>
          <dl className="mt-3 grid gap-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Especie</dt>
              <dd className="font-medium">{pet.speciesCode}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Peso</dt>
              <dd className="font-medium">{pet.weightKg ? `${Number(pet.weightKg).toFixed(1)} kg` : "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Nacimiento</dt>
              <dd className="font-medium">{pet.birthDate ?? pet.birthYear ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Alergias</dt>
              <dd className="max-w-[57%] text-right font-medium">{pet.allergies ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Condiciones</dt>
              <dd className="max-w-[57%] text-right font-medium">{pet.medicalConditions ?? "—"}</dd>
            </div>
          </dl>
        </article>

        <article className="form-card">
          <div className="flex items-center gap-2">
            <ShieldCheck size={17} className="text-[#2ecc71]" aria-hidden="true" />
            <h2 className="font-semibold">Vacunas del pasaporte</h2>
          </div>
          {vaccinations.length === 0 ? (
            <p className="mt-3 text-sm text-muted">El tutor aún no registró vacunas.</p>
          ) : (
            <ul className="mt-3 grid gap-2 text-sm">
              {vaccinations.map((vaccination) => (
                <li key={vaccination.id} className="rounded-xl border border-[#eef8f2] px-3 py-2">
                  <span className="block font-medium">{vaccination.vaccineName}</span>
                  <span className="block text-xs text-muted">
                    {vaccination.administeredOn}
                    {vaccination.nextDueOn ? ` · próxima ${vaccination.nextDueOn}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </article>
      </aside>

      <div>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Atenciones</h2>
          {canWrite ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="button button-primary"
                onClick={() => setShowForm((value) => !value)}
              >
                <FilePlus2 size={15} aria-hidden="true" />
                {showForm ? "Cerrar" : "Registrar atención"}
              </button>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setShowPrescriptionForm((value) => !value)}
              >
                <FileText size={15} aria-hidden="true" />
                {showPrescriptionForm ? "Cerrar" : "Emitir receta"}
              </button>
            </div>
          ) : null}
        </div>

        <PatientPortal clinicId={clinicId} petId={pet.id} ownerPhone={ownerPhone} />

        {prescriptions.length > 0 ? (
          <section className="form-card mt-4">
            <h3 className="font-semibold">Recetas emitidas</h3>
            <PrescriptionList
              clinicId={clinicId}
              clinicName={clinicName}
              ownerPhone={ownerPhone}
              patientName={pet.name}
              prescriptions={prescriptions}
            />
          </section>
        ) : null}

        <ClinicAttachments clinicId={clinicId} petId={petId} canWrite={canWrite} />

        {showPrescriptionForm ? (
          <PrescriptionForm
            clinicId={clinicId}
            petId={petId}
            entries={entries.map((entry) => ({
              id: entry.id,
              title: entry.title,
              createdAt: entry.createdAt,
            }))}
            onCancel={() => setShowPrescriptionForm(false)}
            onCreated={() => {
              setShowPrescriptionForm(false);
              setMessage("Receta emitida.");
              void load();
            }}
          />
        ) : null}

        {message ? (
          <p className="mt-3 rounded-xl bg-[#e8f8ee] px-4 py-3 text-sm text-[#1e8449]" role="status">
            {message}
          </p>
        ) : null}
        {error ? (
          <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}

        {showForm ? (
          <form className="form-card mt-4 grid gap-4" onSubmit={saveEntry}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">Tipo de atención</span>
                <select name="entryType" className="field-control" defaultValue="consulta">
                  {ENTRY_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="field-label">Título</span>
                <input
                  name="title"
                  required
                  maxLength={160}
                  className="field-control"
                  placeholder="Control anual"
                />
              </label>
            </div>

            {/* Los cuatro apartados del SOAP, en el orden en que se piensa
                una consulta: qué cuenta el tutor, qué se halla al examinar,
                qué se concluye y qué se va a hacer. */}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">Subjetivo</span>
                <textarea
                  name="subjective"
                  maxLength={2000}
                  rows={3}
                  className="field-control"
                  placeholder="Lo que cuenta el tutor: motivo, anamnesis, evolución…"
                />
              </label>
              <label className="block">
                <span className="field-label">Objetivo</span>
                <textarea
                  name="objective"
                  maxLength={2000}
                  rows={3}
                  className="field-control"
                  placeholder="Hallazgos del examen físico…"
                />
              </label>
              <label className="block">
                <span className="field-label">Análisis</span>
                <textarea
                  name="assessment"
                  maxLength={2000}
                  rows={3}
                  className="field-control"
                  placeholder="Diagnósticos diferenciales y diagnóstico…"
                />
              </label>
              <label className="block">
                <span className="field-label">Plan</span>
                <textarea
                  name="planNotes"
                  maxLength={2000}
                  rows={3}
                  className="field-control"
                  placeholder="Tratamiento, exámenes pedidos y seguimiento…"
                />
              </label>
            </div>

            <label className="block">
              <span className="field-label">Nota libre (opcional)</span>
              <textarea
                name="body"
                maxLength={4000}
                rows={2}
                className="field-control"
                placeholder="Cualquier cosa que no encaje en los apartados anteriores…"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block">
                <span className="field-label">Peso (kg)</span>
                <input name="weightKg" type="number" step="0.01" min="0.1" max="200" className="field-control" />
              </label>
              <label className="block">
                <span className="field-label">Temperatura (°C)</span>
                <input name="temperatureC" type="number" step="0.1" min="20" max="50" className="field-control" />
              </label>
              <label className="block">
                <span className="field-label">Frec. cardíaca</span>
                <input name="heartRateBpm" type="number" min="20" max="400" className="field-control" />
              </label>
              {/* La frecuencia respiratoria importa tanto como la cardíaca:
                  es la que delata una dificultad respiratoria. */}
              <label className="block">
                <span className="field-label">Frec. respiratoria</span>
                <input name="respiratoryRateRpm" type="number" min="4" max="240" className="field-control" />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">Diagnóstico</span>
                <input name="diagnosis" maxLength={1000} className="field-control" />
              </label>
              <label className="block">
                <span className="field-label">Tratamiento</span>
                <input name="treatment" maxLength={1000} className="field-control" />
              </label>
            </div>

            <label className="block max-w-[220px]">
              <span className="field-label">Próximo control</span>
              <input name="followUpOn" type="date" className="field-control" />
            </label>

            <button type="submit" className="button button-primary w-fit" disabled={pending}>
              {pending ? "Guardando…" : "Guardar atención"}
            </button>
          </form>
        ) : null}

        {/* Los cargos van fuera del formulario de la atención: se guardan al
            instante para que lo aplicado sea cobrable aunque la consulta se
            abandone a medias. */}
        <ConsultationCharges clinicId={clinicId} petId={petId} canWrite={canWrite} />

        {/* Los pedidos de laboratorio van en la ficha y no solo en la página
            del módulo: cuando el veterinario vuelve a ver al paciente, lo
            primero que necesita saber es qué examen quedó pendiente. */}
        <ClinicLab clinicId={clinicId} petId={petId} canWrite={canWrite} />

        {loading ? (
          <div className="clinic-table-wrap mt-4">
            <div className="clinic-empty">
              <Loader2 size={20} className="mx-auto animate-spin text-[#2ecc71]" aria-hidden="true" />
              <p className="mt-2">Cargando historia…</p>
            </div>
          </div>
        ) : (
          <>
            {/* La línea de tiempo mezcla atenciones, vacunas y recetas: es la
                vista que responde "qué le pasó a este paciente y en qué
                orden", sin saltar entre secciones. */}
            <section className="mt-6">
              <h3 className="font-semibold">Línea de tiempo</h3>
              <ClinicTimeline
                entries={entries}
                vaccinations={vaccinations}
                prescriptions={prescriptions}
                clinicId={clinicId}
                petId={petId}
              />
            </section>

            {entries.length > 0 ? (
              <section className="mt-6">
                <h3 className="font-semibold">Atenciones en detalle</h3>
                <ClinicWeightChart entries={entries} />
                <ol className="mt-4 grid gap-3">
                  {entries.map((entry) => (
                    <li key={entry.id} className="form-card">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="clinic-badge clinic-badge-confirmed">
                            {TYPE_LABELS[entry.entryType] ?? entry.entryType}
                          </span>
                          <h3 className="font-semibold">{entry.title}</h3>
                        </div>
                        <span className="text-xs text-muted">
                          {dateFormatter.format(new Date(entry.createdAt))}
                        </span>
                      </div>
                      {/* SOAP. Se muestra únicamente lo que el veterinario
                          rellenó: una ficha con cuatro apartados vacíos dice
                          menos que una con dos llenos. */}
                      {soapSections(entry).length > 0 ? (
                        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                          {soapSections(entry).map((section) => (
                            <div key={`${entry.id}-soap-${section.key}`}>
                              <dt className="text-xs uppercase tracking-wide text-muted">{section.label}</dt>
                              <dd className="mt-0.5 whitespace-pre-line leading-6">{section.value}</dd>
                            </div>
                          ))}
                        </dl>
                      ) : null}
                      {/* Nota libre. Va después del SOAP y solo si aporta algo
                          distinto: en las fichas migradas `body` y `objective`
                          son el mismo texto, y pintarlo dos veces se lee como
                          dos hallazgos cuando es uno. */}
                      {entry.body?.trim() && entry.body.trim() !== entry.objective?.trim() ? (
                        <p className="mt-3 whitespace-pre-line border-t border-[#e6efe9] pt-2 text-sm leading-6">
                          {entry.body}
                        </p>
                      ) : null}
                      {/* Plan estructurado: cada línea con su dosis y duración.
                          Se distingue del texto libre para poder leerlo como
                          indicaciones, no como un párrafo. */}
                      {entry.plan && entry.plan.length > 0 ? (
                        <div className="mt-3 rounded-xl bg-[#f7fdf9] p-3">
                          <p className="text-xs uppercase tracking-wide text-muted">Plan de tratamiento</p>
                          <ol className="mt-1 grid gap-1 text-sm">
                            {entry.plan.map((line, index) => (
                              <li key={`${entry.id}-plan-${index}`} className="flex flex-wrap gap-x-2">
                                <span className="font-medium">{line.item}</span>
                                {line.dose ? <span className="text-muted">{line.dose}</span> : null}
                                {line.frequency ? <span className="text-muted">{line.frequency}</span> : null}
                                {line.durationDays ? (
                                  <span className="text-muted">por {line.durationDays} días</span>
                                ) : null}
                              </li>
                            ))}
                          </ol>
                        </div>
                      ) : null}
                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                        {entry.weightKg ? <span>Peso {Number(entry.weightKg).toFixed(1)} kg</span> : null}
                        {entry.temperatureC ? (
                          <span>Temp. {Number(entry.temperatureC).toFixed(1)} °C</span>
                        ) : null}
                        {entry.heartRateBpm ? <span>FC {entry.heartRateBpm} lpm</span> : null}
                        {entry.respiratoryRateRpm ? (
                          <span>FR {entry.respiratoryRateRpm} rpm</span>
                        ) : null}
                        {entry.followUpOn ? <span>Control {entry.followUpOn}</span> : null}
                        <span>Registró {entry.authorName}</span>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
