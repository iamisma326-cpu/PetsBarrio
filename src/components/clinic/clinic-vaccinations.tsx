"use client";

import { AlertTriangle, Loader2, MessageCircle, Syringe } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { phoneToWhatsAppHref } from "@/lib/identity/phone";
import { STATUS_LABEL, vaccinationStatus } from "@/lib/clinic/vaccination-status";

type Vaccination = {
  id: string;
  petId: string;
  petName: string;
  ownerName: string | null;
  vaccineName: string;
  administeredOn: string;
  nextDueOn: string | null;
  notes: string | null;
};

type CatalogItem = { code: string; name: string; speciesCode: string | null };

type Patient = { petId: string; petName: string; ownerName: string | null; ownerPhone: string | null };

const dateFormatter = new Intl.DateTimeFormat("es-PE", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(`${value}T12:00:00-05:00`);
  return Number.isNaN(date.getTime()) ? value : dateFormatter.format(date);
}

const STATUS_CLASS: Record<string, string> = {
  vencida: "clinic-badge clinic-badge-void",
  por_vencer: "clinic-badge clinic-badge-draft",
  al_dia: "clinic-badge clinic-badge-confirmed",
  sin_refuerzo: "clinic-badge clinic-badge-draft",
};

/**
 * Vacunas de la clínica.
 *
 * Dos vistas en una: lo que ya se aplicó y lo que está pendiente. El
 * veterinario entra a "pendientes" por la mañana para saber a quién llamar,
 * y a la lista completa cuando el tutor pregunta qué se le puso y cuándo.
 */
export function ClinicVaccinations({
  clinicId,
  canWrite,
}: {
  clinicId: string;
  canWrite: boolean;
}) {
  const [vaccinations, setVaccinations] = useState<Vaccination[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<"pendientes" | "todas">("pendientes");
  const [showForm, setShowForm] = useState(false);
  const [pending, setPending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/clinics/${clinicId}/vaccinations`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos cargar las vacunas.");
        return;
      }
      setVaccinations(result.vaccinations ?? []);
      setCatalog(result.catalog ?? []);
    } catch {
      setError("No pudimos cargar las vacunas. Revisa tu conexión.");
    } finally {
      setLoading(false);
    }
  }, [clinicId]);

  useEffect(() => {
    // Se difiere con `setTimeout` como en el resto de las pantallas: llamar a
    // `load` directo dentro del efecto dispara el lint de setState en render.
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  // Los pacientes solo se necesitan al abrir el formulario; no se piden antes
  // para no cargar 200 fichas en cada visita a la pantalla.
  useEffect(() => {
    if (!showForm || patients.length > 0) return;

    void (async () => {
      try {
        const response = await fetch(`/api/clinics/${clinicId}/patients`, { cache: "no-store" });
        const result = await response.json();
        if (response.ok) {
          setPatients(
            (result.patients ?? []).map(
              (patient: { petId: string; petName: string; ownerName: string | null; ownerPhone: string | null }) => ({
                petId: patient.petId,
                petName: patient.petName,
                ownerName: patient.ownerName,
                ownerPhone: patient.ownerPhone,
              }),
            ),
          );
        }
      } catch {
        // Sin pacientes simplemente no se puede registrar; el botón queda
        // deshabilitado y el mensaje del formulario lo explica.
      }
    })();
  }, [showForm, patients.length, clinicId]);

  const now = useMemo(() => new Date(), []);

  const pendingList = useMemo(
    () =>
      vaccinations
        .filter((vaccination) => vaccination.nextDueOn !== null)
        .map((vaccination) => ({
          ...vaccination,
          status: vaccinationStatus(vaccination.nextDueOn, now),
          // Negativo = ya venció hace N días.
          daysLeft: Math.round(
            (new Date(`${vaccination.nextDueOn}T12:00:00-05:00`).getTime() -
              new Date(`${now.toISOString().slice(0, 10)}T12:00:00-05:00`).getTime()) /
              86_400_000,
          ),
        }))
        .sort((a, b) => a.daysLeft - b.daysLeft),
    [vaccinations, now],
  );

  const rows = tab === "pendientes" ? pendingList : vaccinations.map((v) => ({
    ...v,
    status: vaccinationStatus(v.nextDueOn, now),
    daysLeft: 0,
  }));

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");

    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch(`/api/clinics/${clinicId}/vaccinations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          petId: form.get("petId"),
          vaccineCode: form.get("vaccineCode"),
          administeredOn: form.get("administeredOn"),
          nextDueOn: form.get("nextDueOn") || "",
          notes: form.get("notes") || undefined,
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error ?? "No pudimos registrar la vacuna.");
        return;
      }

      setMessage("Vacuna registrada.");
      setShowForm(false);
      (event.target as HTMLFormElement).reset();
      await load();
    } catch {
      setError("No pudimos registrar la vacuna. Revisa tu conexión.");
    } finally {
      setPending(false);
    }
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2" role="group" aria-label="Ver vacunas">
          <button
            type="button"
            onClick={() => setTab("pendientes")}
            aria-pressed={tab === "pendientes"}
            className={tab === "pendientes" ? "clinic-pill clinic-pill-active" : "clinic-pill"}
          >
            Refuerzos ({pendingList.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("todas")}
            aria-pressed={tab === "todas"}
            className={tab === "todas" ? "clinic-pill clinic-pill-active" : "clinic-pill"}
          >
            Todas ({vaccinations.length})
          </button>
        </div>

        {canWrite ? (
          <button
            type="button"
            onClick={() => setShowForm((open) => !open)}
            className="btn btn-primary inline-flex items-center gap-2"
          >
            <Syringe size={16} aria-hidden="true" />
            {showForm ? "Cancelar" : "Registrar vacuna"}
          </button>
        ) : null}
      </div>

      {error ? (
        <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mt-3 rounded-xl bg-[#eafaf0] px-3 py-2 text-sm text-[#1e8449]" role="status">
          {message}
        </p>
      ) : null}

      {showForm ? (
        <form onSubmit={submit} className="form-card mt-4 grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              <span className="font-medium">Mascota</span>
              <select name="petId" required className="input" defaultValue="">
                <option value="" disabled>
                  Elige una mascota
                </option>
                {patients.map((patient) => (
                  <option key={patient.petId} value={patient.petId}>
                    {patient.petName}
                    {patient.ownerName ? ` — ${patient.ownerName}` : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1 text-sm">
              <span className="font-medium">Vacuna</span>
              <select name="vaccineCode" required className="input" defaultValue="">
                <option value="" disabled>
                  Elige la vacuna
                </option>
                {catalog.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1 text-sm">
              <span className="font-medium">Fecha de aplicación</span>
              <input
                type="date"
                name="administeredOn"
                required
                defaultValue={today}
                max={today}
                className="input"
              />
            </label>

            <label className="grid gap-1 text-sm">
              <span className="font-medium">Próxima dosis (opcional)</span>
              <input type="date" name="nextDueOn" className="input" />
            </label>
          </div>

          <label className="grid gap-1 text-sm">
            <span className="font-medium">Notas (opcional)</span>
            <input name="notes" maxLength={500} className="input" placeholder="Lote, laboratorio…" />
          </label>

          <div className="flex justify-end">
            <button type="submit" disabled={pending} className="btn btn-primary">
              {pending ? "Guardando…" : "Guardar vacuna"}
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <div className="clinic-table-wrap mt-4">
          <div className="clinic-empty">
            <Loader2 size={20} className="mx-auto animate-spin text-[#2ecc71]" aria-hidden="true" />
            <p className="mt-2">Cargando vacunas…</p>
          </div>
        </div>
      ) : rows.length === 0 ? (
        <div className="clinic-table-wrap mt-4">
          <div className="clinic-empty">
            <p>
              {tab === "pendientes"
                ? "Ninguna vacuna tiene refuerzo pendiente."
                : "Todavía no se registraron vacunas en esta clínica."}
            </p>
          </div>
        </div>
      ) : (
        <div className="clinic-table-wrap mt-4 overflow-x-auto">
          <table className="clinic-table">
            <thead>
              <tr>
                <th>Mascota</th>
                <th>Tutor</th>
                <th>Vacuna</th>
                <th>Aplicada</th>
                <th>{tab === "pendientes" ? "Refuerzo" : "Próxima"}</th>
                <th>Estado</th>
                {tab === "pendientes" ? <th>Avisar</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="font-medium">{row.petName}</td>
                  <td className="text-sm text-muted">{row.ownerName ?? "—"}</td>
                  <td>{row.vaccineName}</td>
                  <td className="text-sm text-muted">{formatDate(row.administeredOn)}</td>
                  <td className="text-sm text-muted">{formatDate(row.nextDueOn)}</td>
                  <td>
                    <span className={STATUS_CLASS[row.status] ?? "clinic-badge"}>
                      {row.status === "vencida" && row.daysLeft < 0
                        ? `Vencida hace ${Math.abs(row.daysLeft)} d`
                        : STATUS_LABEL[row.status]}
                    </span>
                  </td>
                  {tab === "pendientes" ? (
                    <td>
                      <WhatsAppReminder
                        petName={row.petName}
                        vaccineName={row.vaccineName}
                        dueLabel={formatDate(row.nextDueOn)}
                        overdue={row.daysLeft < 0}
                        phone={
                          patients.find((patient) => patient.petId === row.petId)?.ownerPhone ?? null
                        }
                      />
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "pendientes" && pendingList.some((row) => row.daysLeft < 0) ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-[#92400e]">
          <AlertTriangle size={15} aria-hidden="true" />
          Las vacunas vencidas no se borran: quedan como aviso hasta que el tutor vuelva.
        </p>
      ) : null}
    </div>
  );
}

/**
 * Recordatorio por WhatsApp.
 *
 * Sin teléfono el botón igual funciona: abre WhatsApp para que la recepción
 * elija el contacto a mano. Esconderlo obligaría a buscar el número primero.
 */
function WhatsAppReminder({
  petName,
  vaccineName,
  dueLabel,
  overdue,
  phone,
}: {
  petName: string;
  vaccineName: string;
  dueLabel: string;
  overdue: boolean;
  phone: string | null;
}) {
  const text = overdue
    ? `Hola, te escribimos de la clínica. La vacuna ${vaccineName} de ${petName} venció (le tocaba el ${dueLabel}). ¿Agendamos el refuerzo?`
    : `Hola, te escribimos de la clínica. A ${petName} le toca la vacuna ${vaccineName} el ${dueLabel}. ¿Agendamos?`;

  const href = phone
    ? `${phoneToWhatsAppHref(null, phone)}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-sm font-semibold text-[#1e8449] hover:underline"
    >
      <MessageCircle size={14} aria-hidden="true" />
      Recordar
    </a>
  );
}
