"use client";

import { ChevronRight, Loader2, PawPrint, Plus, Search, UserRound } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { ClinicPatientForm } from "./clinic-patient-form";

type Patient = {
  id: string;
  petId: string;
  fileNumber: string | null;
  chronicNotes: string | null;
  status: string;
  petName: string;
  speciesCode: string;
  breedCode: string | null;
  birthDate: string | null;
  birthYear: number | null;
  weightKg: string | null;
  ownerName: string | null;
  hasAccount: boolean;
};

const SPECIES_LABELS: Record<string, string> = {
  dog: "Perro",
  cat: "Gato",
  bird: "Ave",
  rabbit: "Conejo",
  other: "Otro",
};

function ageLabel(patient: Patient): string {
  if (patient.birthDate) {
    const birth = new Date(patient.birthDate);
    const now = new Date();
    const months = (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth());
    if (months < 0) return "—";
    if (months < 12) return `${months} ${months === 1 ? "mes" : "meses"}`;
    const years = Math.floor(months / 12);
    return `${years} ${years === 1 ? "año" : "años"}`;
  }
  if (patient.birthYear) {
    const years = new Date().getFullYear() - patient.birthYear;
    return years > 0 ? `${years} ${years === 1 ? "año" : "años"}` : "—";
  }
  return "—";
}

export function ClinicPatients({ clinicId, canWrite }: { clinicId: string; canWrite: boolean }) {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/clinics/${clinicId}/patients`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos cargar los pacientes.");
        return;
      }
      setPatients(result.patients ?? []);
    } catch {
      setError("No pudimos cargar los pacientes. Revisa tu conexión.");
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

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return patients;
    return patients.filter(
      (patient) =>
        patient.petName.toLowerCase().includes(term) ||
        (patient.fileNumber ?? "").toLowerCase().includes(term) ||
        (patient.ownerName ?? "").toLowerCase().includes(term),
    );
  }, [patients, query]);

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative block flex-1 min-w-[16rem] max-w-md">
        <span className="sr-only">Buscar paciente</span>
        <Search
          size={16}
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          className="field-control field-control-search"
          placeholder="Buscar por mascota, tutor o ficha…"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
        </label>

        {canWrite ? (
          <button
            type="button"
            onClick={() => setShowForm((open) => !open)}
            className="button button-primary w-fit"
          >
            <Plus size={15} aria-hidden="true" />
            Nuevo paciente
          </button>
        ) : null}
      </div>

      {showForm ? (
        <ClinicPatientForm
          clinicId={clinicId}
          onCancel={() => setShowForm(false)}
          onCreated={() => {
            setShowForm(false);
            void load();
          }}
        />
      ) : null}

      {error ? (
        <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <div className="clinic-table-wrap mt-4">
        {loading ? (
          <div className="clinic-empty">
            <Loader2 size={20} className="mx-auto animate-spin text-[#2ecc71]" aria-hidden="true" />
            <p className="mt-2">Cargando pacientes…</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="clinic-empty">
            <PawPrint size={22} className="mx-auto text-[#b8c7c0]" aria-hidden="true" />
            <p className="mt-2">
              {patients.length === 0
                ? "Todavía no hay pacientes. Usa «Nuevo paciente» para registrar al primero."
                : "Ningún paciente coincide con tu búsqueda."}
            </p>
          </div>
        ) : (
          <table className="clinic-table">
            <thead>
              <tr>
                <th scope="col">Paciente</th>
                <th scope="col">Tutor</th>
                <th scope="col">Especie</th>
                <th scope="col">Edad</th>
                <th scope="col">Peso</th>
                <th scope="col">Ficha</th>
                <th scope="col"><span className="sr-only">Abrir</span></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((patient) => (
                <tr key={patient.id}>
                  <td className="font-medium">{patient.petName}</td>
                  <td>
                    {patient.ownerName ? (
                      <span className="inline-flex items-center gap-1.5">
                        {patient.ownerName}
                        {patient.hasAccount ? null : (
                          <span
                            className="text-[#b8c7c0]"
                            title="Tutor sin cuenta en VetBarrio"
                            aria-label="Tutor sin cuenta en VetBarrio"
                          >
                            <UserRound size={12} aria-hidden="true" />
                          </span>
                        )}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{SPECIES_LABELS[patient.speciesCode] ?? patient.speciesCode}</td>
                  <td>{ageLabel(patient)}</td>
                  <td>{patient.weightKg ? `${Number(patient.weightKg).toFixed(1)} kg` : "—"}</td>
                  <td>{patient.fileNumber ?? "—"}</td>
                  <td className="text-right">
                    <Link
                      href={`/clinica/${clinicId}/pacientes/${patient.petId}`}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-[#1e8449] hover:underline"
                    >
                      Ver historia
                      <ChevronRight size={14} aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {!canWrite ? (
        <p className="mt-4 text-xs text-muted">
          Tu rol permite consultar historias clínicas, pero no registrar atenciones.
        </p>
      ) : null}
    </div>
  );
}
