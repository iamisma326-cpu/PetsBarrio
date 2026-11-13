/**
 * Teléfonos.
 *
 * Un teléfono guardado como texto libre no se puede validar ni consultar.
 * Se descompone en tres campos:
 *   - phoneCountryCode ("51")
 *   - phoneNational    ("987654321", solo dígitos)
 *   - phoneKind        (mobile | landline | whatsapp)
 *
 * Reglas de Perú:
 *   - Celular: 9 dígitos, empieza por 9
 *   - Fijo: 6 a 8 dígitos con código de área (Lima es 1)
 */

export const PHONE_COUNTRY_CODES = ["51", "54", "56", "57", "591", "593"] as const;

export type PhoneKind = "mobile" | "landline" | "whatsapp";

export const PHONE_KIND_LABELS: Record<PhoneKind, string> = {
  mobile: "Celular",
  landline: "Fijo",
  whatsapp: "WhatsApp",
};

/** Deja solo dígitos. */
export function digitsOnly(raw: string): string {
  return raw.replace(/\D/g, "");
}

/**
 * Normaliza un teléfono a sus partes.
 *
 * Acepta las formas habituales en Perú:
 *   "+51 987 654 321"  → countryCode 51, national 987654321
 *   "987654321"        → countryCode 51, national 987654321 (asume Perú)
 *   "01-4567890"       → countryCode 51, national 014567890
 *
 * Devuelve `null` si no parece un teléfono válido.
 */
export function normalizePhone(
  raw: string,
  defaultCountryCode = "51",
): { countryCode: string; national: string; kind: PhoneKind } | null {
  const digits = digitsOnly(raw);
  if (digits.length < 6) return null;

  let countryCode = defaultCountryCode;
  let national = digits;

  // Si empieza con el código de país y el resto tiene pinta de número nacional,
  // se separa. "51" + 9 dígitos (celular) es el caso dominante.
  for (const code of PHONE_COUNTRY_CODES) {
    if (digits.startsWith(code) && digits.length - code.length >= 6) {
      // Evita cortar un celular que casualmente empieza por 51 y tiene 9 dígitos.
      const rest = digits.slice(code.length);
      if (digits.length > 9 || rest.startsWith("9") === false || digits.length - code.length > 9) {
        countryCode = code;
        national = rest;
        break;
      }
    }
  }

  const kind = inferPhoneKind(national, countryCode);
  if (!kind) return null;

  return { countryCode, national, kind };
}

/**
 * Deduce el tipo de teléfono a partir de su forma.
 * Devuelve `null` si el número no es válido para el país.
 */
export function inferPhoneKind(national: string, countryCode = "51"): PhoneKind | null {
  const value = digitsOnly(national);

  if (countryCode === "51") {
    // Celular peruano: 9 dígitos empezando por 9.
    if (/^9\d{8}$/.test(value)) return "mobile";
    // Fijo de Lima: 0 + código de área (1) + número → 9 dígitos empezando por 0.
    if (/^0\d{8}$/.test(value)) return "landline";
    // Fijo de provincia: código de área de 2-3 dígitos + número (6 a 8 total).
    if (/^\d{6,8}$/.test(value)) return "landline";
    return null;
  }

  // Fuera de Perú solo exigimos una longitud razonable.
  if (/^\d{6,12}$/.test(value)) return "mobile";
  return null;
}

/**
 * Compone un teléfono para mostrar: "+51 987 654 321".
 * Los fijos de Lima se muestran como "(01) 456 7890".
 */
export function formatPhone(
  countryCode: string | null | undefined,
  national: string | null | undefined,
  kind?: PhoneKind | null,
): string {
  if (!national) return "";
  const code = countryCode || "51";
  const value = digitsOnly(national);
  if (!value) return "";

  if (kind === "landline" && value.length === 9 && value.startsWith("0")) {
    // Lima: 0 + 1 (área) + 7 dígitos → (01) 456 7890
    return `(0${value.slice(1, 2)}) ${value.slice(2, 5)} ${value.slice(5)}`;
  }

  if (value.length === 9) {
    return `+${code} ${value.slice(0, 3)} ${value.slice(3, 6)} ${value.slice(6)}`;
  }

  return `+${code} ${value}`;
}

/**
 * Valor para un enlace tel: listo para marcar.
 */
export function phoneToTelHref(
  countryCode: string | null | undefined,
  national: string | null | undefined,
): string {
  if (!national) return "";
  return `tel:+${countryCode || "51"}${digitsOnly(national)}`;
}

/**
 * Enlace de WhatsApp (wa.me) sin signos ni espacios.
 */
export function phoneToWhatsAppHref(
  countryCode: string | null | undefined,
  national: string | null | undefined,
): string {
  if (!national) return "";
  return `https://wa.me/${countryCode || "51"}${digitsOnly(national)}`;
}
