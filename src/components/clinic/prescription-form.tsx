"use client";

import { FileText, Loader2, MessageCircle, Plus, Printer, Trash2, X } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";

import { phoneToWhatsAppHref } from "@/lib/identity/phone";
import { buildPrescriptionShareMessage } from "@/lib/clinic/share-message";

type Entry = { id: string; title: string; createdAt: string };

type ItemDraft = {
  key: string;
  medicationName: string;
  presentation: string;
  dose: string;
  frequency: string;
  durationDays: string;
  quantity: string;
  notes: string;
};

const EMPTY_ITEM = (): ItemDraft => ({
  key: Math.random().toString(36).slice(2),
  medicationName: "",
  presentation: "",
  dose: "",
  frequency: "cada 12 horas",
  durationDays: "",
  quantity: "",
  notes: "",
});

const FREQUENCIES = [
  "cada 8 horas",
  "cada 12 horas",
  "cada 24 horas",
  "cada 48 horas",
  "cada 6 horas",
  "una vez al día",
  "dos veces al día",
  "tres veces al día",
];

/**
 * Emisión de una receta.
 *
 * Cada receta cuelga de una atención concreta, así que las atenciones del
 * paciente se pasan como prop. Sin atención no se puede recetar: es lo que
 * permite auditar quién recetó, cuándo y con qué diagnóstico.
 */
export function PrescriptionForm({
  clinicId,
  petId,
  entries,
  onCreated,
  onCancel,
}: {
  clinicId: string;
  petId: string;
  entries: Entry[];
  onCreated: () => void;
  onCancel: () => void;
}) {
  const [items, setItems] = useState<ItemDraft[]>([EMPTY_ITEM()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function updateItem(key: string, field: keyof ItemDraft, value: string) {
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, [field]: value } : item)),
    );
  }

  function addItem() {
    setItems((current) => [...current, EMPTY_ITEM()]);
  }

  function removeItem(key: string) {
    setItems((current) => (current.length === 1 ? current : current.filter((i) => i.key !== key)));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch(`/api/clinics/${clinicId}/patients/${petId}/prescriptions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clinicalEntryId: String(form.get("clinicalEntryId") ?? ""),
          instructions: String(form.get("instructions") ?? ""),
          validUntil: String(form.get("validUntil") ?? ""),
          items: items.map((item) => ({
            medicationName: item.medicationName,
            presentation: item.presentation,
            dose: item.dose,
            frequency: item.frequency,
            durationDays: item.durationDays ? Number(item.durationDays) : undefined,
            quantity: item.quantity,
            notes: item.notes,
          })),
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos guardar la receta.");
        return;
      }

      onCreated();
    } catch {
      setError("No pudimos guardar la receta. Revisa tu conexión.");
    } finally {
      setBusy(false);
    }
  }

  if (entries.length === 0) {
    return (
      <div className="form-card mt-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-semibold">Emitir receta</h2>
          <button type="button" onClick={onCancel} className="text-muted hover:text-ink" aria-label="Cerrar">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <p className="mt-3 rounded-xl bg-[#fff7e6] px-4 py-3 text-sm text-[#8a5a00]">
          Para recetar primero hay que registrar una atención en la historia clínica del paciente.
          La receta queda asociada a esa consulta.
        </p>
      </div>
    );
  }

  return (
    <div className="form-card mt-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Emitir receta</h2>
          <p className="mt-1 text-xs text-muted">
            La receta se asocia a la atención que la origina.
          </p>
        </div>
        <button type="button" onClick={onCancel} className="text-muted hover:text-ink" aria-label="Cerrar">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {error ? (
        <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <form className="mt-4 grid gap-4" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="field-label">Atención que origina la receta</span>
            <select name="clinicalEntryId" required className="field-control">
              {entries.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.title} · {new Date(entry.createdAt).toLocaleDateString("es-PE")}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="field-label">Válida hasta (opcional)</span>
            <input name="validUntil" type="date" className="field-control" />
          </label>
        </div>

        <div className="grid gap-3">
          <div className="flex items-center justify-between">
            <span className="field-label">Medicamentos</span>
            <button
              type="button"
              onClick={addItem}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1e8449] hover:underline"
            >
              <Plus size={14} aria-hidden="true" />
              Agregar medicamento
            </button>
          </div>

          {items.map((item, index) => (
            <fieldset
              key={item.key}
              className="grid gap-3 rounded-xl border border-[#eef8f2] p-3"
            >
              <div className="flex items-center justify-between">
                <legend className="text-xs font-semibold text-muted">
                  Medicamento {index + 1}
                </legend>
                {items.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => removeItem(item.key)}
                    className="text-muted hover:text-red-600"
                    aria-label={`Quitar medicamento ${index + 1}`}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="field-label">Nombre</span>
                  <input
                    required
                    maxLength={160}
                    className="field-control"
                    placeholder="Amoxicilina"
                    value={item.medicationName}
                    onChange={(event) =>
                      updateItem(item.key, "medicationName", event.currentTarget.value)
                    }
                  />
                </label>
                <label className="block">
                  <span className="field-label">Presentación (opcional)</span>
                  <input
                    maxLength={120}
                    className="field-control"
                    placeholder="Jarabe 120 ml"
                    value={item.presentation}
                    onChange={(event) =>
                      updateItem(item.key, "presentation", event.currentTarget.value)
                    }
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <label className="block">
                  <span className="field-label">Dosis</span>
                  <input
                    required
                    maxLength={80}
                    className="field-control"
                    placeholder="1 ml"
                    value={item.dose}
                    onChange={(event) => updateItem(item.key, "dose", event.currentTarget.value)}
                  />
                </label>
                <label className="block">
                  <span className="field-label">Frecuencia</span>
                  <select
                    className="field-control"
                    value={item.frequency}
                    onChange={(event) =>
                      updateItem(item.key, "frequency", event.currentTarget.value)
                    }
                  >
                    {FREQUENCIES.map((frequency) => (
                      <option key={frequency} value={frequency}>
                        {frequency}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="field-label">Días</span>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    className="field-control"
                    placeholder="7"
                    value={item.durationDays}
                    onChange={(event) =>
                      updateItem(item.key, "durationDays", event.currentTarget.value)
                    }
                  />
                </label>
                <label className="block">
                  <span className="field-label">Cantidad</span>
                  <input
                    maxLength={40}
                    className="field-control"
                    placeholder="1 frasco"
                    value={item.quantity}
                    onChange={(event) => updateItem(item.key, "quantity", event.currentTarget.value)}
                  />
                </label>
              </div>

              <label className="block">
                <span className="field-label">Nota para el tutor (opcional)</span>
                <input
                  maxLength={400}
                  className="field-control"
                  placeholder="Administrar con alimentos"
                  value={item.notes}
                  onChange={(event) => updateItem(item.key, "notes", event.currentTarget.value)}
                />
              </label>
            </fieldset>
          ))}
        </div>

        <label className="block">
          <span className="field-label">Indicaciones generales (opcional)</span>
          <textarea
            name="instructions"
            rows={3}
            maxLength={1000}
            className="field-control"
            placeholder="Mantener reposo, volver a control en 7 días."
          />
        </label>

        <button type="submit" className="button button-primary w-fit" disabled={busy}>
          {busy ? (
            <>
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              Guardando…
            </>
          ) : (
            <>
              <FileText size={15} aria-hidden="true" />
              Emitir receta
            </>
          )}
        </button>
      </form>
    </div>
  );
}

/** Lista de recetas emitidas, con enlace a la versión imprimible. */
export function PrescriptionList({
  clinicId,
  clinicName,
  ownerPhone,
  patientName,
  prescriptions,
}: {
  clinicId: string;
  /** Para el mensaje de WhatsApp: el tutor debe saber quién le escribe. */
  clinicName: string;
  /** Teléfono del tutor si lo hay; sin él, WhatsApp deja elegir contacto. */
  ownerPhone: string | null;
  patientName: string | null;
  prescriptions: {
    id: string;
    createdAt: string;
    prescribedByName: string;
    items: { id: string; medicationName: string; dose: string; frequency: string }[];
  }[];
}) {
  const [sharing, setSharing] = useState<string | null>(null);
  const [error, setError] = useState("");

  /**
   * Genera el enlace público de la receta y abre WhatsApp con el mensaje
   * escrito.
   *
   * Se abre la pestaña antes de esperar la respuesta: si se abriera después
   * del `await`, el bloqueador de ventanas emergentes del navegador la
   * cerraría por no venir de un gesto del usuario.
   */
  async function sharePrescription(prescription: (typeof prescriptions)[number]) {
    setSharing(prescription.id);
    setError("");

    const tab = window.open("", "_blank");

    try {
      const response = await fetch(
        `/api/clinics/${clinicId}/prescriptions/${prescription.id}/share`,
        { method: "POST" },
      );
      const result = await response.json();

      if (!response.ok) {
        tab?.close();
        setError(result.error ?? "No pudimos generar el enlace.");
        return;
      }

      const url = `${window.location.origin}${result.url}`;
      const message = buildPrescriptionShareMessage({
        clinicName,
        patientName,
        medicationSummary: prescription.items.map((item) => item.medicationName).join(", "),
        url,
      });

      const href = ownerPhone
        ? `${phoneToWhatsAppHref(null, ownerPhone)}?text=${encodeURIComponent(message)}`
        : `https://wa.me/?text=${encodeURIComponent(message)}`;

      if (tab) tab.location.href = href;
      else window.open(href, "_blank");
    } catch {
      tab?.close();
      setError("No pudimos compartir la receta. Revisa tu conexión.");
    } finally {
      setSharing(null);
    }
  }

  if (prescriptions.length === 0) {
    return <p className="mt-2 text-sm text-muted">Todavía no se emitieron recetas.</p>;
  }

  return (
    <>
      {error ? (
        <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      <ul className="mt-3 grid gap-2">
        {prescriptions.map((prescription) => (
          <li
            key={prescription.id}
            className="flex items-start justify-between gap-3 rounded-xl border border-[#eef8f2] px-3 py-2 text-sm"
          >
            <div>
              <p className="font-medium">
                {prescription.items.map((item) => item.medicationName).join(", ")}
              </p>
              <p className="text-xs text-muted">
                {new Date(prescription.createdAt).toLocaleDateString("es-PE")} ·{" "}
                {prescription.prescribedByName}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <Link
                href={`/clinica/${clinicId}/recetas/${prescription.id}`}
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#1e8449] hover:underline"
              >
                <Printer size={14} aria-hidden="true" />
                Imprimir
              </Link>
              <button
                type="button"
                onClick={() => void sharePrescription(prescription)}
                disabled={sharing === prescription.id}
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#1e8449] hover:underline disabled:opacity-60"
              >
                {sharing === prescription.id ? (
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                ) : (
                  <MessageCircle size={14} aria-hidden="true" />
                )}
                WhatsApp
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
