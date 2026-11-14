/**
 * Defunción: certificación y autorización de retiro.
 *
 * `pets.life_status = 'deceased'` solo dice que murió. Esta lógica maneja lo
 * que hace falta para responderle a un tutor que reclama: cuándo, dónde, por
 * qué y quién lo autorizó.
 */

export const DEATH_PLACE_VALUES = ["clinica", "domicilio", "calle", "otro"] as const;
export type DeathPlace = (typeof DEATH_PLACE_VALUES)[number];

export const DEATH_PLACE_LABEL: Record<DeathPlace, string> = {
  clinica: "En la clínica",
  domicilio: "En el domicilio",
  calle: "En la calle",
  otro: "Otro lugar",
};

export const AUTHORIZATION_VALUES = ["pendiente", "firmada", "rechazada"] as const;
export type AuthorizationStatus = (typeof AUTHORIZATION_VALUES)[number];

export const AUTHORIZATION_LABEL: Record<AuthorizationStatus, string> = {
  pendiente: "Pendiente de firma",
  firmada: "Firmada",
  rechazada: "Rechazada",
};

/**
 * Qué falta para poder cerrar el caso.
 *
 * Se devuelven los pendientes en vez de un booleano porque la pantalla tiene
 * que decir cuál falta, no solo que falta algo. Ordenados por lo que bloquea
 * más: sin fecha no hay certificado, sin autorización no se puede disponer
 * del cuerpo.
 */
export type PendienteDefuncion =
  | "fecha"
  | "lugar"
  | "veterinario"
  | "autorizacion"
  | "fecha_autorizacion";

export const PENDIENTE_LABEL: Record<PendienteDefuncion, string> = {
  fecha: "Falta la fecha de fallecimiento",
  lugar: "Falta el lugar",
  veterinario: "Falta el veterinario que certifica",
  autorizacion: "Falta la autorización de retiro o cremación",
  fecha_autorizacion: "La autorización está firmada pero sin fecha",
};

export function pendientesDefuncion(input: {
  occurredAt: string | null;
  place: string | null;
  veterinarianMemberId: string | null;
  authorizationStatus: string | null;
  authorizationAt: string | null;
}): PendienteDefuncion[] {
  const pendientes: PendienteDefuncion[] = [];

  if (!input.occurredAt || Number.isNaN(new Date(input.occurredAt).getTime())) {
    pendientes.push("fecha");
  }
  if (!input.place) {
    pendientes.push("lugar");
  }
  if (!input.veterinarianMemberId) {
    pendientes.push("veterinario");
  }
  if (!input.authorizationStatus || input.authorizationStatus === "pendiente") {
    pendientes.push("autorizacion");
  }
  // Una autorización firmada sin fecha no permite reconstruir cuándo se firmó,
  // que es justo lo que se pide en un reclamo.
  if (input.authorizationStatus === "firmada" && !input.authorizationAt) {
    pendientes.push("fecha_autorizacion");
  }

  return pendientes;
}

export function casoCompleto(input: {
  occurredAt: string | null;
  place: string | null;
  veterinarianMemberId: string | null;
  authorizationStatus: string | null;
  authorizationAt: string | null;
}): boolean {
  return pendientesDefuncion(input).length === 0;
}

/**
 * Una fecha de fallecimiento no puede ser futura.
 *
 * Se permite un margen de una hora por desfase de relojes entre el navegador y
 * el servidor: rechazar por 30 segundos de diferencia sería un error.
 */
const MARGEN_MS = 3_600_000;

export function fechaCoherente(occurredAt: string, ahora: string): boolean {
  const fecha = new Date(occurredAt).getTime();
  const hoy = new Date(ahora).getTime();
  if (Number.isNaN(fecha) || Number.isNaN(hoy)) return false;
  return fecha <= hoy + MARGEN_MS;
}

/**
 * Texto de la constancia de defunción.
 *
 * Es deliberadamente escueto: un documento así se lee en un momento doloroso
 * y lo que el tutor necesita es la información clara, no adjetivos.
 */
export function buildConstancia(input: {
  petName: string;
  ownerName: string | null;
  occurredAt: string;
  place: DeathPlace;
  placeDetail: string | null;
  cause: string | null;
  veterinarianName: string | null;
  witnessName: string | null;
  clinicName: string;
}): string {
  const fecha = new Date(input.occurredAt);
  const fechaTexto = Number.isNaN(fecha.getTime())
    ? "fecha no registrada"
    : fecha.toLocaleString("es-PE", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });

  const lineas = [
    `CONSTANCIA DE FALLECIMIENTO`,
    ``,
    `Clínica: ${input.clinicName}`,
    `Paciente: ${input.petName}`,
    input.ownerName ? `Tutor: ${input.ownerName}` : null,
    `Fecha y hora: ${fechaTexto}`,
    `Lugar: ${DEATH_PLACE_LABEL[input.place]}${
      input.placeDetail ? ` — ${input.placeDetail}` : ""
    }`,
    input.cause ? `Causa: ${input.cause}` : null,
    ``,
    input.veterinarianName
      ? `Certifica: ${input.veterinarianName}`
      : `Certifica: (pendiente de firma)`,
    input.witnessName ? `Testigo: ${input.witnessName}` : `Testigo: (no registrado)`,
    ``,
    `Documento emitido para los fines que el tutor considere necesarios.`,
  ];

  return lineas.filter((linea) => linea !== null).join("\n");
}

/**
 * Estado del caso para listarlo sin abrir cada ficha.
 */
export type EstadoCaso = "completo" | "pendiente_autorizacion" | "incompleto";

export const ESTADO_CASO_LABEL: Record<EstadoCaso, string> = {
  completo: "Completo",
  pendiente_autorizacion: "Falta autorización",
  incompleto: "Incompleto",
};

export function estadoCaso(input: {
  occurredAt: string | null;
  place: string | null;
  veterinarianMemberId: string | null;
  authorizationStatus: string | null;
  authorizationAt: string | null;
}): EstadoCaso {
  const pendientes = pendientesDefuncion(input);
  if (pendientes.length === 0) return "completo";
  // Solo falta la autorización: es el caso más habitual (el tutor se la lleva
  // a firmar y tarda días), y merece su propio estado para no confundirlo con
  // un caso al que todavía le falta la fecha.
  if (pendientes.every((p) => p === "autorizacion" || p === "fecha_autorizacion")) {
    return "pendiente_autorizacion";
  }
  return "incompleto";
}
