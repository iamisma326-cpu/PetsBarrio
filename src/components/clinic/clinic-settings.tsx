"use client";

import { Loader2, Plus, Save, UserRound, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";

import { PersonNameInput, isIncompleteName } from "./person-name-input";

type Clinic = {
  id: string;
  name: string;
  slug: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  district: string | null;
  city: string;
  description: string | null;
  isPublished: boolean;
  acceptedWalkIns: boolean;
  hotelCages: number;
};

type Member = {
  id: string;
  userId: string;
  role: string;
  displayName: string;
  licenseNumber: string | null;
  isActive: boolean;
};

type Service = {
  id: string;
  name: string;
  category: string;
  priceCents: number;
  durationMinutes: number;
  isActive: boolean;
};

const CATEGORIES = [
  { value: "consulta", label: "Consulta" },
  { value: "vacunacion", label: "Vacunación" },
  { value: "desparasitacion", label: "Desparasitación" },
  { value: "cirugia", label: "Cirugía" },
  { value: "estetica", label: "Estética" },
  { value: "laboratorio", label: "Laboratorio" },
  { value: "otro", label: "Otro" },
];

const ROLE_LABELS: Record<string, string> = {
  owner: "Dueño",
  vet: "Veterinario",
  assistant: "Asistente",
  reception: "Recepción",
};

const money = (cents: number) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(cents / 100);

type ClinicSettingsProps = {
  clinicId: string;
  canAdminister: boolean;
  /** Persona del usuario en sesión: permite corregir nombres y apellidos. */
  person: {
    id: string | null;
    title?: string | null;
    givenNames: string;
    paternalSurname: string;
    maternalSurname: string;
    needsReview: boolean;
  } | null;
};

export function ClinicSettings({ clinicId, canAdminister, person }: ClinicSettingsProps) {
  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState("");
  const router = useRouter();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [clinicRes, servicesRes] = await Promise.all([
        fetch(`/api/clinics/${clinicId}`, { cache: "no-store" }),
        fetch(`/api/clinics/${clinicId}/services`, { cache: "no-store" }),
      ]);
      const clinicData = await clinicRes.json();
      const servicesData = await servicesRes.json();

      if (!clinicRes.ok) {
        setError(clinicData.error ?? "No pudimos cargar la clínica.");
        return;
      }
      setClinic(clinicData.clinic);
      setMembers(clinicData.members ?? []);
      setServices(servicesData.services ?? []);
    } catch {
      setError("No pudimos cargar la configuración. Revisa tu conexión.");
    } finally {
      setLoading(false);
    }
  }, [clinicId]);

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

  async function saveClinic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("clinic");
    setError("");
    setSaved("");
    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch(`/api/clinics/${clinicId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(form.get("name") ?? ""),
          phone: String(form.get("phone") ?? ""),
          email: String(form.get("email") ?? ""),
          address: String(form.get("address") ?? ""),
          district: String(form.get("district") ?? ""),
          city: String(form.get("city") ?? ""),
          description: String(form.get("description") ?? ""),
          isPublished: form.get("isPublished") === "on",
          acceptedWalkIns: form.get("acceptedWalkIns") === "on",
          // El input llega como texto; el schema lo exige entero. Un campo
          // vacío vale 0, que significa "sin cupo configurado".
          hotelCages: Math.max(0, Math.trunc(Number(form.get("hotelCages") ?? 0)) || 0),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos guardar los cambios.");
        return;
      }
      setSaved("Datos de la clínica actualizados.");
      await load();
    } catch {
      setError("No pudimos guardar los cambios. Revisa tu conexión.");
    } finally {
      setBusy("");
    }
  }

  async function addService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("service");
    setError("");
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const price = Number(String(form.get("price") ?? "0").replace(",", "."));

    try {
      const response = await fetch(`/api/clinics/${clinicId}/services`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(form.get("name") ?? ""),
          category: String(form.get("category") ?? "consulta"),
          priceCents: Math.round(price * 100),
          durationMinutes: Number(form.get("durationMinutes") ?? 30),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos guardar el servicio.");
        return;
      }
      setSaved("Servicio agregado.");
      formEl.reset();
      await load();
    } catch {
      setError("No pudimos guardar el servicio. Revisa tu conexión.");
    } finally {
      setBusy("");
    }
  }

  async function saveMyName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("name");
    setError("");
    setSaved("");
    const formEl = event.currentTarget;
    const form = new FormData(formEl);

    try {
      const response = await fetch("/api/profile/name", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: String(form.get("myTitle") ?? ""),
          givenNames: String(form.get("myGivenNames") ?? ""),
          paternalSurname: String(form.get("myPaternalSurname") ?? ""),
          maternalSurname: String(form.get("myMaternalSurname") ?? ""),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos guardar tu nombre.");
        return;
      }
      setSaved("Nombre actualizado.");
      formEl.blur();
      await load();
      router.refresh();
    } catch {
      setError("No pudimos guardar tu nombre. Revisa tu conexión.");
    } finally {
      setBusy("");
    }
  }

  if (loading) {
    return (
      <div className="form-card mt-6">
        <div className="clinic-empty">
          <Loader2 size={20} className="mx-auto animate-spin text-[#2ecc71]" aria-hidden="true" />
          <p className="mt-2">Cargando configuración…</p>
        </div>
      </div>
    );
  }

  if (!clinic) {
    return (
      <p className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
        {error || "No pudimos cargar la clínica."}
      </p>
    );
  }

  return (
    <div className="mt-6 grid gap-5">
      {error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{error}</p>
      ) : null}
      {saved ? (
        <p className="rounded-xl bg-[#e8f8ee] px-4 py-3 text-sm text-[#1e8449]" role="status">{saved}</p>
      ) : null}

      <form className="form-card grid gap-4" onSubmit={saveClinic}>
        <h2 className="font-semibold">Datos de la clínica</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="field-label">Nombre</span>
            <input name="name" defaultValue={clinic.name} required maxLength={120} className="field-control" disabled={!canAdminister} />
          </label>
          <label className="block">
            <span className="field-label">Teléfono</span>
            <input name="phone" defaultValue={clinic.phone ?? ""} maxLength={30} className="field-control" disabled={!canAdminister} />
          </label>
          <label className="block">
            <span className="field-label">Correo</span>
            <input name="email" type="email" defaultValue={clinic.email ?? ""} className="field-control" disabled={!canAdminister} />
          </label>
          <label className="block">
            <span className="field-label">Distrito</span>
            <input name="district" defaultValue={clinic.district ?? ""} maxLength={100} className="field-control" disabled={!canAdminister} />
          </label>
          <label className="block">
            <span className="field-label">Dirección</span>
            <input name="address" defaultValue={clinic.address ?? ""} maxLength={240} className="field-control" disabled={!canAdminister} />
          </label>
          <label className="block">
            <span className="field-label">Ciudad</span>
            <input name="city" defaultValue={clinic.city} maxLength={100} className="field-control" disabled={!canAdminister} />
          </label>
        </div>

        <label className="block">
          <span className="field-label">Descripción pública</span>
          <textarea
            name="description"
            defaultValue={clinic.description ?? ""}
            maxLength={600}
            rows={3}
            className="field-control"
            disabled={!canAdminister}
          />
        </label>

        <div className="flex flex-wrap gap-5">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="isPublished" defaultChecked={clinic.isPublished} disabled={!canAdminister} />
            Mostrar en el directorio público
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="acceptedWalkIns" defaultChecked={clinic.acceptedWalkIns} disabled={!canAdminister} />
            Aceptamos pacientes sin cita
          </label>
        </div>

        <label className="block">
          <span className="field-label">Jaulas de hotel</span>
          <input
            name="hotelCages"
            type="number"
            min={0}
            max={200}
            step={1}
            defaultValue={clinic.hotelCages ?? 0}
            className="field-control"
            disabled={!canAdminister}
          />
          <span className="mt-1 block text-xs text-muted">
            Cuántas mascotas pueden quedarse a la vez. Deja 0 si no quieres que el
            sistema avise cuando el hotel se llene.
          </span>
        </label>

        {canAdminister ? (
          <button type="submit" className="button button-primary w-fit" disabled={busy === "clinic"}>
            <Save size={15} aria-hidden="true" />
            {busy === "clinic" ? "Guardando…" : "Guardar cambios"}
          </button>
        ) : (
          <p className="text-xs text-muted">Solo el dueño puede editar los datos de la clínica.</p>
        )}
      </form>

      <section className="form-card">
        <div className="flex items-center gap-2">
          <UserRound size={17} className="text-[#2ecc71]" aria-hidden="true" />
          <h2 className="font-semibold">Mi nombre</h2>
        </div>

        {isIncompleteName(person ?? {}) ? (
          <p className="mt-2 rounded-xl bg-[#fff7e6] px-3 py-2 text-xs text-[#8a5a00]">
            Tus apellidos están incompletos. Complétalos para que aparezcan en las recetas y
            documentos que emitas.
          </p>
        ) : (
          <p className="mt-1 text-xs text-muted">
            Este nombre aparece en la historia clínica y en los documentos de la clínica.
          </p>
        )}

        <form className="mt-4 grid gap-4" onSubmit={saveMyName}>
          <PersonNameInput
            titleKey="myTitle"
            givenNamesKey="myGivenNames"
            paternalSurnameKey="myPaternalSurname"
            maternalSurnameKey="myMaternalSurname"
            defaults={{
              title: person?.title ?? "",
              givenNames: person?.givenNames ?? "",
              paternalSurname:
                person?.paternalSurname === "NO REGISTRA" ? "" : person?.paternalSurname ?? "",
              maternalSurname:
                person?.maternalSurname === "NO REGISTRA" ? "" : person?.maternalSurname ?? "",
            }}
          />
          <button type="submit" className="button button-primary w-fit" disabled={busy === "name"}>
            {busy === "name" ? "Guardando…" : "Guardar mi nombre"}
          </button>
        </form>
      </section>

      <section className="form-card">
        <h2 className="font-semibold">Servicios</h2>
        {services.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Todavía no registraste servicios.</p>
        ) : (
          <ul className="mt-3 grid gap-2">
            {services.map((service) => (
              <li
                key={service.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#eef8f2] px-3 py-2 text-sm"
              >
                <span>
                  <span className="font-medium">{service.name}</span>
                  <span className="ml-2 text-xs text-muted">
                    {CATEGORIES.find((c) => c.value === service.category)?.label ?? service.category} ·{" "}
                    {service.durationMinutes} min
                  </span>
                </span>
                <span className="font-semibold">{money(service.priceCents)}</span>
              </li>
            ))}
          </ul>
        )}

        {canAdminister ? (
          <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_150px_120px_110px_auto]" onSubmit={addService}>
            <input name="name" required maxLength={120} className="field-control" placeholder="Consulta general" />
            <select name="category" className="field-control" defaultValue="consulta">
              {CATEGORIES.map((category) => (
                <option key={category.value} value={category.value}>{category.label}</option>
              ))}
            </select>
            <input name="price" type="number" step="0.01" min="0" required className="field-control" placeholder="S/ 60" />
            <input name="durationMinutes" type="number" min="10" max="240" defaultValue="30" className="field-control" />
            <button type="submit" className="button button-primary" disabled={busy === "service"}>
              <Plus size={15} aria-hidden="true" />
              Agregar
            </button>
          </form>
        ) : null}
      </section>

      <section className="form-card">
        <div className="flex items-center gap-2">
          <Users size={17} className="text-[#2ecc71]" aria-hidden="true" />
          <h2 className="font-semibold">Equipo</h2>
        </div>
        <ul className="mt-3 grid gap-2">
          {members.map((member) => (
            <li
              key={member.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-[#eef8f2] px-3 py-2 text-sm"
            >
              <span>
                <span className="font-medium">{member.displayName}</span>
                {member.licenseNumber ? (
                  <span className="ml-2 text-xs text-muted">{member.licenseNumber}</span>
                ) : null}
              </span>
              <span className="clinic-badge clinic-badge-confirmed">
                {ROLE_LABELS[member.role] ?? member.role}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
