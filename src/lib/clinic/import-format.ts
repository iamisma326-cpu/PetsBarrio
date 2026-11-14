/**
 * Formato de la plantilla de importación de pacientes y tutores.
 *
 * Funciones puras: nada de base de datos ni de `xlsx` aquí. Así el mapeo de
 * encabezados, fechas y valores se puede probar sin un archivo real y el
 * módulo de servidor solo orquesta.
 *
 * El libro tiene dos hojas:
 *   - "Tutores": una fila por tutor.
 *   - "Pacientes": una fila por mascota, enlazada a su tutor por teléfono.
 *
 * Los encabezados se reconocen sin acentos, en minúsculas y tolerando
 * variantes ("telefono", "teléfono", "celular"): las clínicas no van a
 * reescribir su archivo para nosotros.
 */

export type Celda = string | number | boolean | Date | null | undefined;

export type ErrorFila = {
  /** Número de fila en la hoja, contando desde 2 (la 1 son encabezados). */
  fila: number;
  columna: string;
  mensaje: string;
};

export const HOJA_TUTORES = "Tutores";
export const HOJA_PACIENTES = "Pacientes";

/** Máximo de filas por hoja: una clínica real no pasa de esto y un límite evita que un archivo gigante tumbe el request. */
export const MAX_FILAS = 2000;

/** Encabezados canónicos de la hoja Tutores (en orden de columnas). */
export const ENCABEZADOS_TUTORES = [
  "Nombres",
  "Apellido paterno",
  "Apellido materno",
  "Trato",
  "Tipo de documento",
  "Número de documento",
  "Teléfono",
  "Tipo de teléfono",
  "Correo",
  "Dirección",
  "Distrito",
  "Ciudad",
  "Notas",
] as const;

/** Encabezados canónicos de la hoja Pacientes (en orden de columnas). */
export const ENCABEZADOS_PACIENTES = [
  "Nombre de la mascota",
  "Especie",
  "Raza",
  "Fecha de nacimiento",
  "Año de nacimiento",
  "Peso (kg)",
  "Sexo",
  "Esterilizado",
  "Microchip",
  "Color",
  "Alergias",
  "Condiciones médicas",
  "Notas",
  "Teléfono del tutor",
  "Número de historia",
] as const;

/** Quita tildes y diéresis, sin tocar el resto. */
export function sinAcentos(valor: string): string {
  return valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Normaliza un encabezado para reconocerlo: sin acentos, minúsculas, un espacio. */
export function normalizarEncabezado(valor: Celda): string {
  if (valor == null) return "";
  return sinAcentos(String(valor)).trim().toLowerCase().replace(/\s+/g, " ");
}

/** Texto de una celda: los números no deben salir en notación científica. */
export function texto(valor: Celda): string {
  if (valor == null) return "";
  if (typeof valor === "number") return Number.isInteger(valor) ? String(valor) : String(valor);
  if (typeof valor === "boolean") return valor ? "sí" : "no";
  if (valor instanceof Date) return "";
  return String(valor).trim();
}

/**
 * Convierte una celda de fecha a `YYYY-MM-DD`.
 *
 * Acepta: celda de fecha de Excel (Date o número serial), "12/03/2021",
 * "12-03-2021", "2021-03-12". Devuelve `null` si está vacía y `error` si no
 * se entiende: una fecha mal leída es una historia clínica con edad falsa.
 */
export function parsearFecha(valor: Celda): { fecha: string | null; error?: string } {
  if (valor == null || valor === "") return { fecha: null };

  if (valor instanceof Date) {
    // xlsx crea las fechas a medianoche local; leer las partes locales evita
    // que una fecha "12/03" amanezca como "11/03" por la zona horaria.
    const y = valor.getFullYear();
    const m = valor.getMonth() + 1;
    const d = valor.getDate();
    if (y < 1900 || y > 2100) return { fecha: null, error: "El año debe estar entre 1900 y 2100." };
    return { fecha: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` };
  }

  if (typeof valor === "number" && Number.isFinite(valor)) {
    // Serial de Excel: días desde el 30/12/1899 (con el hueco de 1900 incluido).
    const ms = Math.round((valor - 25569) * 86400 * 1000);
    const fecha = new Date(ms);
    const y = fecha.getUTCFullYear();
    if (y < 1900 || y > 2100) return { fecha: null, error: "El año debe estar entre 1900 y 2100." };
    return {
      fecha: `${y}-${String(fecha.getUTCMonth() + 1).padStart(2, "0")}-${String(fecha.getUTCDate()).padStart(2, "0")}`,
    };
  }

  const s = String(valor).trim();
  if (!s) return { fecha: null };

  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) return validarPartes(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmy) {
    let y = Number(dmy[3]);
    if (y < 100) y += y < 70 ? 2000 : 1900; // "12/3/21" → 2021
    return validarPartes(y, Number(dmy[2]), Number(dmy[1]));
  }

  return { fecha: null, error: "No entendimos la fecha. Usa 12/03/2021 o 2021-03-12." };
}

function validarPartes(y: number, m: number, d: number): { fecha: string | null; error?: string } {
  if (y < 1900 || y > 2100) return { fecha: null, error: "El año debe estar entre 1900 y 2100." };
  if (m < 1 || m > 12) return { fecha: null, error: "El mes debe estar entre 1 y 12." };
  if (d < 1 || d > 31) return { fecha: null, error: "El día debe estar entre 1 y 31." };
  const fecha = new Date(Date.UTC(y, m - 1, d));
  if (fecha.getUTCMonth() !== m - 1 || fecha.getUTCDate() !== d) {
    return { fecha: null, error: "Esa fecha no existe (revisa el día del mes)." };
  }
  return { fecha: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` };
}

/** Sexo: acepta las palabras que una clínica escribiría. */
export function parsearSexo(valor: Celda): { sexo: "male" | "female" | "unknown" | null; error?: string } {
  const s = normalizarEncabezado(valor);
  if (!s) return { sexo: null };
  if (["macho", "m", "male", "masculino"].includes(s)) return { sexo: "male" };
  if (["hembra", "h", "f", "female", "femenino"].includes(s)) return { sexo: "female" };
  if (["desconocido", "no sabe", "ns", "indeterminado"].includes(s)) return { sexo: "unknown" };
  return { sexo: null, error: "Sexo no reconocido. Usa macho, hembra o desconocido." };
}

/** Sí/no: "sí", "si", "s", "1", "true", "x" → true; "no", "n", "0", "false" → false. */
export function parsearSiNo(valor: Celda): { valor: boolean | null; error?: string } {
  const s = normalizarEncabezado(valor);
  if (!s) return { valor: null };
  if (["si", "s", "1", "true", "x", "yes", "y"].includes(s)) return { valor: true };
  if (["no", "n", "0", "false"].includes(s)) return { valor: false };
  return { valor: null, error: "Responde sí o no." };
}

/** Peso en kg: acepta "4,5" (coma decimal) además de "4.5". */
export function parsearPeso(valor: Celda): { peso: number | null; error?: string } {
  if (valor == null || valor === "") return { peso: null };
  const s = String(valor).trim().replace(",", ".");
  const n = Number(s);
  if (!Number.isFinite(n)) return { peso: null, error: "El peso debe ser un número." };
  if (n <= 0 || n > 200) return { peso: null, error: "El peso debe estar entre 0 y 200 kg." };
  return { peso: Math.round(n * 100) / 100 };
}

/**
 * Especie: el catálogo del sistema tiene dog / cat / other. En el archivo la
 * clínica escribe "perro", "gato", "conejo"...; lo que no sea perro o gato
 * entra como "otra especie" en lugar de rechazar la fila.
 */
export function mapearEspecie(valor: Celda): { especie: "dog" | "cat" | "other" | null; error?: string } {
  const s = normalizarEncabezado(valor);
  if (!s) return { especie: null, error: "La especie es obligatoria." };
  if (["perro", "perros", "canino", "canina", "can", "dog"].includes(s)) return { especie: "dog" };
  if (["gato", "gatos", "felino", "felina", "cat"].includes(s)) return { especie: "cat" };
  if (["otra", "otro", "otra especie", "otro especie", "other", "conejo", "ave", "hamster", "cuy", "reptil"].includes(s)) {
    return { especie: "other" };
  }
  // Especie que no reconocemos: entra como "otra" y queda registrada; el
  // veterinario la corrige en la ficha si hace falta.
  return { especie: "other" };
}

/** Tipo de documento: dni, ce (carné de extranjería), pasaporte, ruc. */
export function mapearTipoDocumento(valor: Celda): { tipo: "dni" | "ce" | "pasaporte" | "ruc" | null; error?: string } {
  const s = normalizarEncabezado(valor);
  if (!s) return { tipo: null };
  if (["dni", "d.n.i"].includes(s)) return { tipo: "dni" };
  if (["ce", "carné de extranjería", "carne de extranjeria", "carnet de extranjeria", "extranjeria"].includes(s)) {
    return { tipo: "ce" };
  }
  if (["pasaporte", "passport"].includes(s)) return { tipo: "pasaporte" };
  if (["ruc", "r.u.c"].includes(s)) return { tipo: "ruc" };
  return { tipo: null, error: "Tipo de documento no reconocido. Usa dni, ce, pasaporte o ruc." };
}

/** Tipo de teléfono: celular, fijo o whatsapp. */
export function mapearTipoTelefono(valor: Celda): { tipo: "mobile" | "landline" | "whatsapp" | null; error?: string } {
  const s = normalizarEncabezado(valor);
  if (!s) return { tipo: null };
  if (["celular", "movil", "móvil", "mobile", "m"].includes(s)) return { tipo: "mobile" };
  if (["fijo", "telefono fijo", "landline", "casa"].includes(s)) return { tipo: "landline" };
  if (["whatsapp", "whats", "wsp", "w"].includes(s)) return { tipo: "whatsapp" };
  return { tipo: null, error: "Tipo de teléfono no reconocido. Usa celular, fijo o whatsapp." };
}

/** Solo dígitos de un teléfono, para emparejar tutores entre hojas y contra la base. */
export function digitosTelefono(valor: Celda): string {
  return String(valor ?? "").replace(/\D/g, "");
}
