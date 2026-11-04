"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useState } from "react";

import { getPetAgeLabel } from "@/lib/pets/age";

type SpeciesOption = {
  code: string;
  name: string;
};

type BreedOption = {
  code: string;
  speciesCode: string;
  name: string;
};

export type PetFormValues = {
  id?: string;
  name: string;
  speciesCode: string;
  breedCode: string;
  birthDate: string;
  birthYear: string;
  weightKg: string;
  allergies: string;
  medicalConditions: string;
  notes: string;
};

const EMPTY_VALUES: PetFormValues = {
  name: "",
  speciesCode: "dog",
  breedCode: "",
  birthDate: "",
  birthYear: "",
  weightKg: "",
  allergies: "",
  medicalConditions: "",
  notes: "",
};

export function PetForm({
  species,
  breeds,
  initialValues,
}: {
  species: SpeciesOption[];
  breeds: BreedOption[];
  initialValues?: PetFormValues;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [values, setValues] = useState<PetFormValues>(() => ({
    ...EMPTY_VALUES,
    speciesCode:
      initialValues?.speciesCode ??
      (species.some((option) => option.code === "dog") ? "dog" : species[0]?.code ?? "dog"),
    ...initialValues,
  }));

  const availableBreeds = useMemo(
    () => breeds.filter((breed) => breed.speciesCode === values.speciesCode),
    [breeds, values.speciesCode],
  );
  const ageLabel = getPetAgeLabel({
    birthDate: values.birthDate || null,
    birthYear: values.birthYear ? Number(values.birthYear) : null,
  });
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());
  const isEditing = Boolean(values.id);

  function update<K extends keyof PetFormValues>(key: K, value: PetFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const weightText = values.weightKg.trim().replace(",", ".");
    const weightKg = weightText ? Number(weightText) : null;
    if (weightKg !== null && (!Number.isFinite(weightKg) || weightKg <= 0)) {
      setError("El peso debe ser un número mayor que cero.");
      return;
    }

    setPending(true);
    try {
      const response = await fetch(isEditing ? `/api/pets/${values.id}` : "/api/pets", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          speciesCode: values.speciesCode,
          breedCode: values.breedCode,
          birthDate: values.birthDate || "",
          birthYear: values.birthYear ? Number(values.birthYear) : null,
          weightKg,
          allergies: values.allergies,
          medicalConditions: values.medicalConditions,
          notes: values.notes,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No se pudo guardar la mascota.");
        return;
      }

      router.push(`/dashboard/pets/${result.id ?? values.id}`);
      router.refresh();
    } catch {
      setError("No pudimos conectar con el servidor. Intenta de nuevo.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="form-card space-y-6" onSubmit={submit}>
      <fieldset className="space-y-4">
        <legend className="field-label">Datos básicos</legend>
        <div>
          <label className="field-label" htmlFor="pet-name">Nombre</label>
          <input
            className="field-control"
            id="pet-name"
            name="name"
            autoComplete="off"
            maxLength={80}
            placeholder="Ej. Mora"
            required
            value={values.name}
            onChange={(event) => update("name", event.target.value)}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="species">Especie / tipo de mascota</label>
          <select
            className="field-control"
            id="species"
            name="speciesCode"
            onChange={(event) => {
              update("speciesCode", event.target.value);
              update("breedCode", "");
            }}
            required
            value={values.speciesCode}
          >
            {species.map((option) => (
              <option key={option.code} value={option.code}>{option.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="pet-breed">Raza o tipo</label>
          <select
            className="field-control"
            id="pet-breed"
            name="breedCode"
            onChange={(event) => update("breedCode", event.target.value)}
            required
            value={values.breedCode}
          >
            <option value="">Selecciona una opción</option>
            {availableBreeds.map((breed) => (
              <option key={breed.code} value={breed.code}>{breed.name}</option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-muted">
            Si no conoces su raza, elige la opción “Mestizo / sin raza definida” o “Otra raza no listada”.
          </p>
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="field-label">
          Edad o nacimiento <span className="font-normal text-muted">(opcional)</span>
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="birth-date">Fecha de nacimiento exacta</label>
            <input
              className="field-control"
              id="birth-date"
              name="birthDate"
              max={today}
              onChange={(event) => {
                update("birthDate", event.target.value);
                if (event.target.value) update("birthYear", "");
              }}
              type="date"
              value={values.birthDate}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="birth-year">O solo el año de nacimiento</label>
            <input
              className="field-control"
              id="birth-year"
              name="birthYear"
              type="number"
              inputMode="numeric"
              min={1900}
              max={Number(today.slice(0, 4))}
              placeholder="Ej. 2022"
              onChange={(event) => {
                update("birthYear", event.target.value);
                if (event.target.value) update("birthDate", "");
              }}
              value={values.birthYear}
            />
          </div>
        </div>
        <p className="text-xs leading-5 text-muted">
          Ingresa la fecha exacta o el año aproximado. La edad se calcula automáticamente.
          {ageLabel ? <span className="block font-medium text-[#477753]">Edad: {ageLabel}</span> : null}
        </p>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="field-label">
          Salud <span className="font-normal text-muted">(opcional, pero recomendado)</span>
        </legend>
        <div>
          <label className="field-label" htmlFor="weight">Peso actual (kg)</label>
          <input
            className="field-control"
            id="weight"
            name="weightKg"
            type="number"
            inputMode="decimal"
            min="0.01"
            max="200"
            step="0.01"
            placeholder="Ej. 4.5"
            value={values.weightKg}
            onChange={(event) => update("weightKg", event.target.value)}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="allergies">Alergias</label>
          <textarea
            className="field-control"
            id="allergies"
            name="allergies"
            rows={2}
            maxLength={500}
            placeholder="Ej. Alergia al pollo y a las pulgas"
            value={values.allergies}
            onChange={(event) => update("allergies", event.target.value)}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="conditions">Enfermedades o condiciones</label>
          <textarea
            className="field-control"
            id="conditions"
            name="medicalConditions"
            rows={2}
            maxLength={500}
            placeholder="Ej. Epilepsia, diabetes, problemas renales"
            value={values.medicalConditions}
            onChange={(event) => update("medicalConditions", event.target.value)}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="notes">Observaciones adicionales</label>
          <textarea
            className="field-control"
            id="notes"
            name="notes"
            rows={2}
            maxLength={500}
            placeholder="Ej. Esterilizada, medicación habitual, cuidados especiales"
            value={values.notes}
            onChange={(event) => update("notes", event.target.value)}
          />
        </div>
      </fieldset>

      {error && <p className="error-message" role="alert">{error}</p>}
      <button className="button button-primary min-h-12 w-full justify-center" disabled={pending}>
        {pending ? "Guardando…" : isEditing ? "Guardar cambios" : "Guardar mascota"}
      </button>
    </form>
  );
}
