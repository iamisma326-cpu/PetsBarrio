"use client";

import { useState } from "react";

export type PersonNameFields = {
  title: string;
  givenNames: string;
  paternalSurname: string;
  maternalSurname: string;
};

export const EMPTY_NAME_FIELDS: PersonNameFields = {
  title: "",
  givenNames: "",
  paternalSurname: "",
  maternalSurname: "",
};

const TITLES = ["", "Dr.", "Dra.", "Lic.", "Mg.", "Ing.", "Prof."];

type PersonNameInputProps = {
  /** Prefijo para los `name` de los inputs: "owner" → ownerGivenNames. */
  prefix?: string;
  titleKey?: string;
  givenNamesKey?: string;
  paternalSurnameKey?: string;
  maternalSurnameKey?: string;
  defaults?: Partial<PersonNameFields>;
  disabled?: boolean;
  /** Texto de ayuda bajo el bloque. */
  hint?: string;
};

/**
 * Bloque de nombre de persona con nombres y apellidos separados.
 * Se reutiliza en onboarding, alta de personal y corrección de nombres.
 *
 * Los dos apellidos son obligatorios: `required` lo aplica el navegador y
 * los esquemas Zod lo vuelven a validar en el servidor.
 */
export function PersonNameInput({
  prefix = "person",
  titleKey,
  givenNamesKey,
  paternalSurnameKey,
  maternalSurnameKey,
  defaults,
  disabled = false,
  hint,
}: PersonNameInputProps) {
  const keys = {
    title: titleKey ?? `${prefix}Title`,
    givenNames: givenNamesKey ?? `${prefix}GivenNames`,
    paternalSurname: paternalSurnameKey ?? `${prefix}PaternalSurname`,
    maternalSurname: maternalSurnameKey ?? `${prefix}MaternalSurname`,
  };

  const [title, setTitle] = useState(defaults?.title ?? "");

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className="field-label">Tratamiento</span>
          <select
            name={keys.title}
            className="field-control"
            value={title}
            onChange={(event) => setTitle(event.currentTarget.value)}
            disabled={disabled}
          >
            {TITLES.map((value) => (
              <option key={value || "none"} value={value}>
                {value || "Sin tratamiento"}
              </option>
            ))}
          </select>
        </label>
        <label className="block sm:col-span-2">
          <span className="field-label">Nombres</span>
          <input
            name={keys.givenNames}
            required
            maxLength={120}
            className="field-control"
            placeholder="Ana María"
            autoComplete="given-name"
            defaultValue={defaults?.givenNames ?? ""}
            disabled={disabled}
          />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">Apellido paterno</span>
          <input
            name={keys.paternalSurname}
            required
            maxLength={60}
            className="field-control"
            placeholder="Quispe"
            autoComplete="family-name"
            defaultValue={defaults?.paternalSurname ?? ""}
            disabled={disabled}
          />
        </label>
        <label className="block">
          <span className="field-label">Apellido materno</span>
          <input
            name={keys.maternalSurname}
            required
            maxLength={60}
            className="field-control"
            placeholder="Ramos"
            defaultValue={defaults?.maternalSurname ?? ""}
            disabled={disabled}
          />
        </label>
      </div>

      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </>
  );
}

/** Lee los cuatro campos del formulario con los nombres dados. */
export function readPersonNameFields(
  form: FormData,
  prefix = "person",
): PersonNameFields {
  return {
    title: String(form.get(`${prefix}Title`) ?? ""),
    givenNames: String(form.get(`${prefix}GivenNames`) ?? ""),
    paternalSurname: String(form.get(`${prefix}PaternalSurname`) ?? ""),
    maternalSurname: String(form.get(`${prefix}MaternalSurname`) ?? ""),
  };
}

/** ¿Faltan apellidos reales? Muestra el aviso de "corrige tu nombre". */
export function isIncompleteName(
  fields: Partial<Record<"paternalSurname" | "maternalSurname", string | null | undefined>>,
): boolean {
  const placeholder = "NO REGISTRA";
  const paternal = fields.paternalSurname?.trim() ?? "";
  const maternal = fields.maternalSurname?.trim() ?? "";
  return (
    !paternal ||
    !maternal ||
    paternal.toUpperCase() === placeholder ||
    maternal.toUpperCase() === placeholder
  );
}
