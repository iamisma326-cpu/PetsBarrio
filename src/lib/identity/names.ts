/**
 * Identidad de personas físicas.
 *
 * Regla del sistema: los nombres completos NUNCA se guardan en una sola
 * columna. Se guardan `givenNames`, `paternalSurname` y `maternalSurname`
 * por separado, y el nombre para mostrar se compone aquí.
 *
 * Convención peruana: dos apellidos (paterno y materno), ambos obligatorios.
 */

export const SURNAME_PLACEHOLDER = "NO REGISTRA";

export type PersonNameInput = {
  title?: string | null;
  givenNames: string;
  paternalSurname: string;
  maternalSurname: string;
};

/** Tratamientos admitidos, normalizados a su forma canónica. */
const TITLE_ALIASES: Record<string, string> = {
  dr: "Dr.",
  dra: "Dra.",
  doctor: "Dr.",
  doctora: "Dra.",
  lic: "Lic.",
  licenciado: "Lic.",
  licenciada: "Lic.",
  mg: "Mg.",
  magister: "Mg.",
  ing: "Ing.",
  ingeniero: "Ing.",
  ingeniera: "Ing.",
  prof: "Prof.",
};

/**
 * Normaliza el tratamiento. Devuelve `null` si viene vacío o no se reconoce.
 * El tratamiento es presentación, no identidad: nunca se guarda pegado al nombre.
 */
export function normalizeTitle(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const key = raw
    .trim()
    .toLowerCase()
    .replace(/[.\s]/g, "");
  if (!key) return null;
  return TITLE_ALIASES[key] ?? null;
}

/** Colapsa espacios repetidos y recorta los extremos. */
function tidy(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/**
 * Normaliza cada parte del nombre. No valida: solo limpia formato.
 * La validación de obligatoriedad vive en el esquema Zod.
 */
export function normalizePersonName(input: PersonNameInput): {
  title: string | null;
  givenNames: string;
  paternalSurname: string;
  maternalSurname: string;
} {
  return {
    title: normalizeTitle(input.title),
    givenNames: tidy(input.givenNames),
    paternalSurname: tidy(input.paternalSurname),
    maternalSurname: tidy(input.maternalSurname),
  };
}

/**
 * Compone el nombre para mostrar. Es el único lugar donde se forma el texto
 * completo, de modo que toda la aplicación muestre el mismo formato.
 *
 *   composeDisplayName({ givenNames: "Camila", paternalSurname: "Rojas",
 *                        maternalSurname: "Pérez", title: "Dra." })
 *   → "Dra. Camila Rojas Pérez"
 */
export function composeDisplayName(input: Partial<PersonNameInput>): string {
  // El marcador de posición NUNCA se muestra: un usuario no debe leer
  // "Luis Torres NO REGISTRA NO REGISTRA". El aviso de datos incompletos
  // se comunica por separado (needsReview), no dentro del nombre.
  const surname = (value: string | null | undefined): string | null => {
    const trimmed = value?.trim();
    if (!trimmed) return null;
    if (trimmed.toUpperCase() === SURNAME_PLACEHOLDER) return null;
    return trimmed;
  };

  const parts = [
    normalizeTitle(input.title) ?? null,
    input.givenNames?.trim() || null,
    surname(input.paternalSurname),
    surname(input.maternalSurname),
  ].filter((part): part is string => Boolean(part && part.length > 0));

  return parts.join(" ");
}

/**
 * Compone el nombre en formato de listado alfabético:
 * "Rojas Pérez, Camila". Útil en tablas ordenadas por apellido.
 */
export function composeSortedName(input: Partial<PersonNameInput>): string {
  const surnames = [input.paternalSurname, input.maternalSurname]
    .map((value) => value?.trim())
    .filter(
      (value): value is string =>
        Boolean(value) && value!.toUpperCase() !== SURNAME_PLACEHOLDER,
    )
    .join(" ");

  const given = input.givenNames?.trim();

  if (!surnames) return given ?? "";
  if (!given) return surnames;
  return `${surnames}, ${given}`;
}

/**
 * Iniciales para un avatar: "CR" de "Camila Rojas".
 * Usa nombres y apellidos por separado, no el texto compuesto, para no
 * arrastrar el tratamiento ("Dra." daría "DC").
 */
export function composeInitials(input: Partial<PersonNameInput>): string {
  const first = (value: string | undefined | null): string =>
    value?.trim().charAt(0).toUpperCase() ?? "";

  const initials = first(input.givenNames) + first(input.paternalSurname);
  return initials || "?";
}

/**
 * Indica si el nombre necesita revisión manual. Se marca cuando la persona
 * se migró desde un dato ambiguo y los apellidos se rellenaron con el
 * marcador de posición.
 */
export function needsNameReview(input: Partial<PersonNameInput>): boolean {
  return input.maternalSurname?.trim().toUpperCase() === SURNAME_PLACEHOLDER;
}

/**
 * Valida un DNI peruano: exactamente 8 dígitos.
 * No valida el dígito verificador porque el DNI no lo expone al público.
 */
export function isValidDni(value: string): boolean {
  return /^\d{8}$/.test(value.trim());
}

/**
 * Valida el formato de un RUC peruano: 11 dígitos que empiezan por un
 * prefijo válido (10, 15, 17, 20).
 */
export function isValidRuc(value: string): boolean {
  const ruc = value.trim();
  if (!/^\d{11}$/.test(ruc)) return false;
  return ["10", "15", "17", "20"].includes(ruc.slice(0, 2));
}

/**
 * Valida el dígito verificador de un RUC (módulo 11, pesos SUNAT).
 * Un RUC con formato correcto puede tener el dígito equivocado; esto lo detecta.
 */
export function hasValidRucCheckDigit(value: string): boolean {
  const ruc = value.trim();
  if (!isValidRuc(ruc)) return false;

  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 10; i += 1) {
    sum += Number(ruc[i]) * weights[i];
  }

  const remainder = sum % 11;
  // Cálculo SUNAT: 11 - (suma % 11); 10 se convierte en 0 y 11 en 1.
  const raw = 11 - remainder;
  const checkDigit = raw === 10 ? 0 : raw === 11 ? 1 : raw;
  return checkDigit === Number(ruc[10]);
}

/**
 * Valida un carné de extranjería: 9 a 12 caracteres alfanuméricos.
 */
export function isValidCarnetExtranjeria(value: string): boolean {
  return /^[0-9A-Za-z]{9,12}$/.test(value.trim());
}
