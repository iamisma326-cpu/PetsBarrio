"use client";

import { CalendarPlus, Loader2, MapPin, Phone, Search, Stethoscope } from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";

type Service = { name: string; category: string; priceCents: number };

type Clinic = {
  id: string;
  slug: string;
  name: string;
  district: string | null;
  city: string;
  address: string | null;
  phone: string | null;
  description: string | null;
  acceptedWalkIns: boolean;
  services: Service[];
};

type Pet = { id: string; name: string };

const SERVICE_TYPES = [
  { value: "consulta", label: "Consulta" },
  { value: "vacunacion", label: "Vacunación" },
  { value: "desparasitacion", label: "Desparasitación" },
  { value: "control", label: "Control" },
  { value: "estetica", label: "Estética" },
  { value: "otro", label: "Otro" },
];

const money = (cents: number) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(cents / 100);

export function ClinicDirectory({ myPets }: { myPets: Pet[] }) {
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Clinic | null>(null);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  const load = useCallback(async (term: string) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (term) params.set("q", term);
      const response = await fetch(`/api/clinics/directory?${params.toString()}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "No pudimos cargar el directorio.");
        return;
      }
      setClinics(data.clinics ?? []);
    } catch {
      setError("No pudimos cargar el directorio. Revisa tu conexión.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void load("");
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [load]);

  async function requestAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setPending(true);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const datePart = String(form.get("date") ?? "");
    const timePart = String(form.get("time") ?? "");

    try {
      const response = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clinicId: selected.id,
          petId: String(form.get("petId") ?? "") || undefined,
          serviceType: String(form.get("serviceType") ?? "consulta"),
          reason: String(form.get("reason") ?? ""),
          ownerNotes: String(form.get("ownerNotes") ?? ""),
          scheduledFor: `${datePart}T${timePart || "09:00"}:00-05:00`,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos solicitar la cita.");
        return;
      }
      setMessage(`Solicitud enviada a ${selected.name}. La clínica la confirmará.`);
      setSelected(null);
    } catch {
      setError("No pudimos solicitar la cita. Revisa tu conexión.");
    } finally {
      setPending(false);
    }
  }

  // Fecha en hora de Lima: con UTC, de noche ya es el día siguiente.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());

  return (
    <div className="mt-6">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void load(query);
        }}
      >
        <label className="relative block min-w-[240px] flex-1">
          <span className="sr-only">Buscar clínica</span>
          <Search
            size={16}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            className="field-control field-control-search"
            placeholder="Buscar por nombre o distrito…"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
        </label>
        <button type="submit" className="button button-primary">Buscar</button>
      </form>

      {message ? (
        <p className="mt-4 rounded-xl bg-[#e8f8ee] px-4 py-3 text-sm text-[#1e8449]" role="status">{message}</p>
      ) : null}
      {error ? (
        <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{error}</p>
      ) : null}

      {selected ? (
        <form className="form-card mt-5 grid gap-4" onSubmit={requestAppointment}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Solicitar cita en {selected.name}</h2>
            <button type="button" className="button button-quiet" onClick={() => setSelected(null)}>
              Cancelar
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="field-label">Mascota</span>
              <select name="petId" className="field-control" defaultValue={myPets[0]?.id ?? ""}>
                <option value="">Sin asignar</option>
                {myPets.map((pet) => (
                  <option key={pet.id} value={pet.id}>{pet.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="field-label">Servicio</span>
              <select name="serviceType" className="field-control" defaultValue="consulta">
                {SERVICE_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>{type.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="field-label">Fecha</span>
              <input name="date" type="date" required min={today} className="field-control" />
            </label>
            <label className="block">
              <span className="field-label">Hora</span>
              <input name="time" type="time" required defaultValue="09:00" className="field-control" />
            </label>
          </div>

          <label className="block">
            <span className="field-label">Motivo</span>
            <input
              name="reason"
              required
              maxLength={400}
              className="field-control"
              placeholder="Control de vacunas"
            />
          </label>

          <label className="block">
            <span className="field-label">Notas para la clínica (opcional)</span>
            <textarea name="ownerNotes" maxLength={600} rows={2} className="field-control" />
          </label>

          <button type="submit" className="button button-primary w-fit" disabled={pending}>
            {pending ? "Enviando…" : "Enviar solicitud"}
          </button>
        </form>
      ) : null}

      {loading ? (
        <div className="form-card mt-5">
          <div className="clinic-empty">
            <Loader2 size={20} className="mx-auto animate-spin text-[#2ecc71]" aria-hidden="true" />
            <p className="mt-2">Buscando clínicas…</p>
          </div>
        </div>
      ) : clinics.length === 0 ? (
        <div className="form-card mt-5">
          <div className="clinic-empty">
            <Stethoscope size={22} className="mx-auto text-[#b8c7c0]" aria-hidden="true" />
            <p className="mt-2">Todavía no hay clínicas publicadas en el directorio.</p>
          </div>
        </div>
      ) : (
        <ul className="mt-5 grid gap-4 md:grid-cols-2">
          {clinics.map((clinic) => (
            <li key={clinic.id} className="form-card flex flex-col gap-3">
              <div>
                <h2 className="text-lg font-semibold">{clinic.name}</h2>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={12} aria-hidden="true" />
                    {[clinic.district, clinic.city].filter(Boolean).join(", ")}
                  </span>
                  {clinic.phone ? (
                    <span className="inline-flex items-center gap-1">
                      <Phone size={12} aria-hidden="true" />
                      {clinic.phone}
                    </span>
                  ) : null}
                  {clinic.acceptedWalkIns ? (
                    <span className="clinic-badge clinic-badge-confirmed">Sin cita previa</span>
                  ) : null}
                </p>
              </div>

              {clinic.description ? (
                <p className="text-sm leading-6 text-muted">{clinic.description}</p>
              ) : null}

              {clinic.services.length > 0 ? (
                <ul className="flex flex-wrap gap-2">
                  {clinic.services.slice(0, 5).map((service) => (
                    <li
                      key={`${clinic.id}-${service.name}`}
                      className="rounded-full bg-[#f0fff4] px-3 py-1 text-xs font-medium text-[#1e8449]"
                    >
                      {service.name} · {money(service.priceCents)}
                    </li>
                  ))}
                </ul>
              ) : null}

              <button
                type="button"
                className="button button-primary mt-auto w-fit"
                onClick={() => {
                  setSelected(clinic);
                  setMessage("");
                  setError("");
                }}
              >
                <CalendarPlus size={15} aria-hidden="true" />
                Solicitar cita
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
