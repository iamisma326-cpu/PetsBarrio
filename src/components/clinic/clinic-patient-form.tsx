"use client";

import { Loader2, Plus, Search, UserPlus, X } from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";

import { PersonNameInput } from "./person-name-input";

type Owner = {
  id: string;
  displayName: string;
  phoneNational: string | null;
  phoneKind: string | null;
  linkedUserId: string | null;
};

type Species = { code: string; name: string };
type Breed = { code: string; name: string; speciesCode: string };

const MIN_OWNER_QUERY = 2;

/**
 * Alta de paciente en el mostrador.
 *
 * Resuelve el caso que antes no existía: llega una persona con su mascota y
 * ninguna de las dos existe en VetBarrio. En un solo flujo se registra al
 * tutor (nombres y apellidos separados, teléfono validado) y a la mascota.
 *
 * Si el teléfono ya pertenece a un tutor de la clínica, se ofrece reutilizarlo
 * en vez de crear un duplicado.
 */
export function ClinicPatientForm({
  clinicId,
  onCreated,
  onCancel,
}: {
  clinicId: string;
  onCreated: () => void;
  onCancel: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Paso 1: tutor
  const [ownerQuery, setOwnerQuery] = useState("");
  const [ownerResults, setOwnerResults] = useState<Owner[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedOwner, setSelectedOwner] = useState<Owner | null>(null);
  const [createNewOwner, setCreateNewOwner] = useState(true);
  const [duplicateOwner, setDuplicateOwner] = useState<Owner | null>(null);

  // Paso 2: mascota
  const [species, setSpecies] = useState<Species[]>([]);
  const [breeds, setBreeds] = useState<Breed[]>([]);
  const [speciesCode, setSpeciesCode] = useState("");
  const [breedCode, setBreedCode] = useState("");

  // Catálogos de especie y raza
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/catalogs/pets", { cache: "force-cache" });
        if (!response.ok) return;
        const data = await response.json();
        if (!active) return;
        setSpecies(data.species ?? []);
        setBreeds(data.breeds ?? []);
      } catch {
        /* el formulario sigue funcionando sin catálogo */
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const searchOwners = useCallback(
    async (term: string) => {
      if (term.trim().length < MIN_OWNER_QUERY) {
        setOwnerResults([]);
        return;
      }
      setSearching(true);
      try {
        const response = await fetch(
          `/api/clinics/${clinicId}/owners?q=${encodeURIComponent(term.trim())}`,
          { cache: "no-store" },
        );
        if (!response.ok) return;
        const data = await response.json();
        setOwnerResults(data.owners ?? []);
      } catch {
        /* búsqueda silenciosa: no bloquea el alta */
      } finally {
        setSearching(false);
      }
    },
    [clinicId],
  );

  function chooseOwner(owner: Owner) {
    setSelectedOwner(owner);
    setCreateNewOwner(false);
    setDuplicateOwner(null);
    setStep(2);
  }

  function startNewOwner() {
    setSelectedOwner(null);
    setCreateNewOwner(true);
    setStep(2);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    const formEl = event.currentTarget;
    const form = new FormData(formEl);

    try {
      const payload: Record<string, unknown> = {
        origin: "walk_in",
        ownerMode: createNewOwner ? "new" : "existing",
        existingOwnerId: selectedOwner?.id,
        owner: createNewOwner
          ? {
              title: String(form.get("ownerTitle") ?? ""),
              givenNames: String(form.get("ownerGivenNames") ?? ""),
              paternalSurname: String(form.get("ownerPaternalSurname") ?? ""),
              maternalSurname: String(form.get("ownerMaternalSurname") ?? ""),
              phone: String(form.get("ownerPhone") ?? ""),
              email: String(form.get("ownerEmail") ?? ""),
              district: String(form.get("ownerDistrict") ?? ""),
            }
          : undefined,
        pet: {
          name: String(form.get("petName") ?? ""),
          speciesCode,
          breedCode: breedCode || undefined,
          birthYear: form.get("petBirthYear") ? Number(form.get("petBirthYear")) : undefined,
          weightKg: form.get("petWeight") ? Number(String(form.get("petWeight")).replace(",", ".")) : undefined,
          allergies: String(form.get("petAllergies") ?? ""),
          medicalConditions: String(form.get("petConditions") ?? ""),
        },
      };

      const response = await fetch(`/api/clinics/${clinicId}/patients`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();

      if (!response.ok) {
        // El backend avisa si el teléfono ya existe: se ofrece reutilizarlo.
        if (response.status === 409 && result.error?.includes("teléfono")) {
          await searchOwners(String(form.get("ownerPhone") ?? ""));
          setDuplicateOwner(ownerResults[0] ?? null);
        }
        setError(result.error ?? "No pudimos registrar al paciente.");
        return;
      }

      formEl.reset();
      onCreated();
    } catch {
      setError("No pudimos registrar al paciente. Revisa tu conexión.");
    } finally {
      setBusy(false);
    }
  }

  const availableBreeds = breeds.filter((breed) => breed.speciesCode === speciesCode);

  return (
    <div className="form-card mt-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Nuevo paciente</h2>
          <p className="mt-1 text-xs text-muted">
            {step === 1
              ? "Paso 1 de 2 · ¿Quién es el tutor?"
              : "Paso 2 de 2 · Datos de la mascota"}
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

      {duplicateOwner ? (
        <div className="mt-3 rounded-xl bg-[#fff7e6] px-4 py-3 text-sm text-[#8a5a00]">
          <p>Ese teléfono ya pertenece a {duplicateOwner.displayName}.</p>
          <button
            type="button"
            onClick={() => {
              chooseOwner(duplicateOwner);
              setDuplicateOwner(null);
            }}
            className="mt-2 font-semibold underline"
          >
            Usar a ese tutor
          </button>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="mt-4 grid gap-4">
          <label className="relative block">
            <span className="field-label">Buscar tutor por nombre, teléfono o documento</span>
            <Search
              size={16}
              className="pointer-events-none absolute left-4 top-[2.6rem] text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              className="field-control field-control-search"
              placeholder="Ej. Juan Pérez o 987654321"
              value={ownerQuery}
              onChange={(event) => {
                const term = event.currentTarget.value;
                setOwnerQuery(term);
                void searchOwners(term);
              }}
            />
          </label>

          {searching ? (
            <p className="flex items-center gap-2 text-xs text-muted">
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              Buscando…
            </p>
          ) : null}

          {ownerResults.length > 0 ? (
            <ul className="grid gap-2">
              {ownerResults.map((owner) => (
                <li key={owner.id}>
                  <button
                    type="button"
                    onClick={() => chooseOwner(owner)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#eef8f2] px-3 py-2 text-left text-sm hover:border-[#2ecc71]"
                  >
                    <span>
                      <span className="font-medium">{owner.displayName}</span>
                      {owner.phoneNational ? (
                        <span className="ml-2 text-xs text-muted">{owner.phoneNational}</span>
                      ) : null}
                    </span>
                    <span className="text-xs text-[#1e8449]">
                      {owner.linkedUserId ? "Tiene cuenta" : "Sin cuenta"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="border-t border-[#eef8f2] pt-4">
            <button
              type="button"
              onClick={startNewOwner}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#1e8449] hover:underline"
            >
              <UserPlus size={15} aria-hidden="true" />
              Registrar un tutor nuevo
            </button>
          </div>
        </div>
      ) : (
        <form className="mt-4 grid gap-4" onSubmit={submit}>
          {selectedOwner ? (
            <div className="rounded-xl bg-[#eef8f2] px-4 py-3 text-sm">
              <p className="font-medium">{selectedOwner.displayName}</p>
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setSelectedOwner(null);
                }}
                className="mt-1 text-xs text-[#1e8449] underline"
              >
                Cambiar de tutor
              </button>
            </div>
          ) : (
            <fieldset className="grid gap-4">
              <legend className="field-label">Datos del tutor</legend>
              <PersonNameInput prefix="owner" hint="Los dos apellidos son obligatorios." />
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="field-label">Teléfono</span>
                  <input
                    name="ownerPhone"
                    required
                    maxLength={20}
                    className="field-control"
                    placeholder="987 654 321"
                    inputMode="tel"
                  />
                </label>
                <label className="block">
                  <span className="field-label">Correo (opcional)</span>
                  <input
                    name="ownerEmail"
                    type="email"
                    maxLength={160}
                    className="field-control"
                    placeholder="juan@correo.pe"
                  />
                </label>
              </div>
              <label className="block">
                <span className="field-label">Distrito (opcional)</span>
                <input name="ownerDistrict" maxLength={100} className="field-control" placeholder="San Juan de Lurigancho" />
              </label>
            </fieldset>
          )}

          <fieldset className="grid gap-4 border-t border-[#eef8f2] pt-4">
            <legend className="field-label">Datos de la mascota</legend>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">Nombre</span>
                <input
                  name="petName"
                  required
                  maxLength={80}
                  className="field-control"
                  placeholder="Rocky"
                />
              </label>
              <label className="block">
                <span className="field-label">Especie</span>
                <select
                  name="petSpeciesCode"
                  className="field-control"
                  required
                  value={speciesCode}
                  onChange={(event) => {
                    setSpeciesCode(event.currentTarget.value);
                    setBreedCode("");
                  }}
                >
                  <option value="">Selecciona</option>
                  {species.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {availableBreeds.length > 0 ? (
              <label className="block">
                <span className="field-label">Raza (opcional)</span>
                <select
                  name="petBreedCode"
                  className="field-control"
                  value={breedCode}
                  onChange={(event) => setBreedCode(event.currentTarget.value)}
                >
                  <option value="">Sin especificar</option>
                  {availableBreeds.map((breed) => (
                    <option key={breed.code} value={breed.code}>
                      {breed.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">Año de nacimiento (opcional)</span>
                <input
                  name="petBirthYear"
                  type="number"
                  min="1990"
                  max="2100"
                  className="field-control"
                  placeholder="2021"
                />
              </label>
              <label className="block">
                <span className="field-label">Peso en kg (opcional)</span>
                <input
                  name="petWeight"
                  type="number"
                  step="0.1"
                  min="0"
                  max="200"
                  className="field-control"
                  placeholder="12.5"
                />
              </label>
            </div>

            <label className="block">
              <span className="field-label">Alergias (opcional)</span>
              <input name="petAllergies" maxLength={600} className="field-control" placeholder="Ninguna conocida" />
            </label>
            <label className="block">
              <span className="field-label">Condiciones médicas (opcional)</span>
              <input name="petConditions" maxLength={600} className="field-control" placeholder="Displasia de cadera" />
            </label>
          </fieldset>

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="button button-primary" disabled={busy}>
              {busy ? (
                <>
                  <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                  Registrando…
                </>
              ) : (
                <>
                  <Plus size={15} aria-hidden="true" />
                  Registrar paciente
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="text-sm text-muted hover:text-ink"
            >
              Volver
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
