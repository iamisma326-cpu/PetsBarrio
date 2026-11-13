"use client";

import { Building2, Plus, Stethoscope } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { PersonNameInput } from "./person-name-input";
import { FormEvent, useState } from "react";

type Clinic = {
  clinicId: string;
  clinicName: string;
  clinicSlug: string;
  role: string;
  displayName: string;
};

const ROLE_LABELS: Record<string, string> = {
  owner: "Dueño",
  vet: "Veterinario",
  assistant: "Asistente",
  reception: "Recepción",
};

export function ClinicOnboarding({ clinics }: { clinics: Clinic[] }) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(clinics.length === 0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [slug, setSlug] = useState("");

  function suggestSlug(value: string) {
    setSlug(
      value
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40),
    );
  }

  async function createClinic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/clinics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(form.get("name") ?? ""),
          slug: String(form.get("slug") ?? ""),
          phone: String(form.get("phone") ?? ""),
          email: String(form.get("email") ?? ""),
          district: String(form.get("district") ?? ""),
          address: String(form.get("address") ?? ""),
          ownerTitle: String(form.get("ownerTitle") ?? ""),
          ownerGivenNames: String(form.get("ownerGivenNames") ?? ""),
          ownerPaternalSurname: String(form.get("ownerPaternalSurname") ?? ""),
          ownerMaternalSurname: String(form.get("ownerMaternalSurname") ?? ""),
          licenseNumber: String(form.get("licenseNumber") ?? ""),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos crear la clínica.");
        return;
      }
      router.push(`/clinica/${result.id}`);
      router.refresh();
    } catch {
      setError("No pudimos crear la clínica. Revisa tu conexión.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-8 grid gap-6">
      {clinics.length > 0 ? (
        <section aria-labelledby="mis-clinicas">
          <h2 id="mis-clinicas" className="text-lg font-semibold">Tus clínicas</h2>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {clinics.map((clinic) => (
              <li key={clinic.clinicId}>
                <Link
                  href={`/clinica/${clinic.clinicId}`}
                  className="form-card flex items-center gap-4 transition hover:border-[#2ecc71]"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#e8f8ee] text-[#1e8449]">
                    <Building2 size={20} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{clinic.clinicName}</span>
                    <span className="block text-xs text-muted">
                      {ROLE_LABELS[clinic.role] ?? clinic.role} · {clinic.displayName}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!showForm ? (
        <button
          type="button"
          className="button button-secondary w-fit"
          onClick={() => setShowForm(true)}
        >
          <Plus size={16} aria-hidden="true" />
          Registrar otra clínica
        </button>
      ) : (
        <section className="form-card" aria-labelledby="crear-clinica">
          <div className="flex items-center gap-2">
            <Stethoscope size={19} className="text-green" aria-hidden="true" />
            <h2 id="crear-clinica" className="font-semibold">Registrar una clínica</h2>
          </div>
          <p className="mt-2 text-sm text-muted">
            Necesitamos los datos básicos para que puedas empezar a atender pacientes.
          </p>

          <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={createClinic}>
            <label className="block">
              <span className="field-label">Nombre de la clínica</span>
              <input
                name="name"
                required
                maxLength={120}
                className="field-control"
                placeholder="Veterinaria San Martín"
                onChange={(event) => suggestSlug(event.currentTarget.value)}
              />
            </label>

            <label className="block">
              <span className="field-label">Identificador público</span>
              <input
                name="slug"
                required
                maxLength={80}
                className="field-control"
                placeholder="veterinaria-san-martin"
                value={slug}
                onChange={(event) => setSlug(event.currentTarget.value)}
              />
              <span className="mt-1.5 block text-xs text-muted">Aparecerá en tu enlace público.</span>
            </label>

            <PersonNameInput
              titleKey="ownerTitle"
              givenNamesKey="ownerGivenNames"
              paternalSurnameKey="ownerPaternalSurname"
              maternalSurnameKey="ownerMaternalSurname"
              hint="Usaremos tu nombre y apellidos en las recetas y documentos de la clínica."
            />

            <label className="block">
              <span className="field-label">Colegiatura (opcional)</span>
              <input name="licenseNumber" maxLength={40} className="field-control" placeholder="CMVP 12345" />
            </label>

            <label className="block">
              <span className="field-label">Teléfono</span>
              <input name="phone" maxLength={30} className="field-control" placeholder="+51 999 888 777" />
            </label>

            <label className="block">
              <span className="field-label">Correo</span>
              <input name="email" type="email" maxLength={160} className="field-control" placeholder="hola@vet.pe" />
            </label>

            <label className="block">
              <span className="field-label">Distrito</span>
              <input name="district" maxLength={100} className="field-control" placeholder="Surquillo" />
            </label>

            <label className="block">
              <span className="field-label">Dirección</span>
              <input name="address" maxLength={240} className="field-control" placeholder="Av. Principal 123" />
            </label>

            {error ? (
              <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 sm:col-span-2" role="alert">
                {error}
              </p>
            ) : null}

            <div className="flex items-center gap-3 sm:col-span-2">
              <button type="submit" className="button button-primary" disabled={pending}>
                {pending ? "Creando…" : "Crear clínica"}
              </button>
              {clinics.length > 0 ? (
                <button type="button" className="button button-quiet" onClick={() => setShowForm(false)}>
                  Cancelar
                </button>
              ) : null}
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
