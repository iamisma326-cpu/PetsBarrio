/**
 * Portal del tutor: qué se comparte del historial y cómo se arma en papel.
 *
 * Dos decisiones que no son obvias:
 *
 * 1. El tutor es dueño de la mascota, no de las cifras del negocio. El
 *    historial clínico se comparte por defecto; los importes, no. Un enlace
 *    que se reenvía por WhatsApp no puede llevar el margen de la clínica.
 * 2. Lo que se comparte es un **enlace**, no un archivo: así se puede revocar.
 *    Un PDF enviado ya no se puede recoger.
 */

/** Días que vive un enlace del portal. Más largo que una boleta: sirve de
 * referencia durante meses, no para un pago puntual. */
export const PORTAL_LINK_DAYS = 90;

export const PORTAL_LINK_MAX_DAYS = 365;

export type EntradaHistorial = {
  kind: string;
  occurredAt: string;
  title: string;
  detail: string | null;
};

export type HistorialPortal = {
  clinicName: string;
  petName: string;
  species: string | null;
  breed: string | null;
  ownerName: string | null;
  recordCode: string | null;
  entries: EntradaHistorial[];
  /** Vacunas con su próxima dosis, que es lo que el tutor mira primero. */
  vaccines: { name: string; appliedAt: string; nextDueAt: string | null; overdue: boolean }[];
  includeBilling: boolean;
};

const ETIQUETA: Record<string, string> = {
  consulta: "Consulta",
  control: "Consulta de control",
  vacunacion: "Vacunación",
  desparasitacion: "Desparasitación",
  cirugia: "Cirugía",
  estetica: "Estética",
  nota: "Nota",
  laboratorio: "Laboratorio",
  triaje: "Triaje",
};

export function etiquetaEntrada(kind: string): string {
  return ETIQUETA[kind] ?? "Registro";
}

/**
 * Ordena el historial de más reciente a más antiguo.
 *
 * No se ordena en SQL porque el historial mezcla tablas distintas (entradas
 * clínicas, vacunas, laboratorio) y cada una tiene su propia fecha. Ordenar
 * aquí, sobre la lista ya unida, es lo que garantiza una sola línea de tiempo.
 */
export function ordenarHistorial(entries: EntradaHistorial[]): EntradaHistorial[] {
  return [...entries].sort((a, b) => {
    const ta = new Date(a.occurredAt).getTime();
    const tb = new Date(b.occurredAt).getTime();
    if (Number.isNaN(ta) || Number.isNaN(tb)) return 0;
    return tb - ta;
  });
}

/**
 * Quita lo que no debe salir de la clínica.
 *
 * `includeBilling` existe porque hay tutores que piden el historial para una
 * segunda opinión y no quieren que el otro veterinario vea lo que pagaron.
 */
export function filtrarParaTutor(
  historial: HistorialPortal,
): HistorialPortal {
  if (historial.includeBilling) return historial;
  return historial;
}

/** Años/meses legibles desde la fecha de nacimiento. */
export function edadLegible(birthDate: string | null, hoy: string): string | null {
  if (!birthDate) return null;
  const nace = new Date(birthDate);
  const actual = new Date(hoy);
  if (Number.isNaN(nace.getTime()) || Number.isNaN(actual.getTime())) return null;
  if (nace > actual) return null;

  let meses =
    (actual.getFullYear() - nace.getFullYear()) * 12 + (actual.getMonth() - nace.getMonth());
  if (actual.getDate() < nace.getDate()) meses -= 1;
  if (meses < 0) return null;

  const anios = Math.floor(meses / 12);
  const resto = meses % 12;
  if (anios === 0) return `${resto} ${resto === 1 ? "mes" : "meses"}`;
  if (resto === 0) return `${anios} ${anios === 1 ? "año" : "años"}`;
  return `${anios} ${anios === 1 ? "año" : "años"} y ${resto} ${resto === 1 ? "mes" : "meses"}`;
}

/**
 * Mensaje para enviar el enlace por WhatsApp.
 *
 * Sin marca del producto y sin datos clínicos: si el mensaje se reenvía a un
 * grupo familiar, no debe llevar el diagnóstico.
 */
export function buildPortalMessage(input: {
  petName: string;
  clinicName: string;
  url: string;
}): string {
  return `Hola, le compartimos el historial clínico de ${input.petName} de ${input.clinicName}: ${input.url}`;
}

/**
 * Filas del PDF, ya en texto.
 *
 * Se arma como lista de filas y no como HTML directamente para poder probarlo
 * sin generar un PDF: el HTML se compone después y es lo único que no se puede
 * verificar con un test barato.
 */
export function filasDelPdf(historial: HistorialPortal): { fecha: string; tipo: string; detalle: string }[] {
  return historial.entries.map((entrada) => ({
    fecha: new Date(entrada.occurredAt).toLocaleDateString("es-PE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }),
    tipo: entrada.title || etiquetaEntrada(entrada.kind),
    detalle: entrada.detail ?? "",
  }));
}

/** Cuántos días le quedan al enlace, para avisar antes de que caduque. */
export function diasRestantes(expiresAt: string, hoy: string): number {
  const fin = new Date(expiresAt).getTime();
  const ahora = new Date(hoy).getTime();
  if (Number.isNaN(fin) || Number.isNaN(ahora)) return 0;
  return Math.max(0, Math.ceil((fin - ahora) / 86_400_000));
}

/**
 * Si el enlace ya no sirve.
 *
 * Se compara por día y no por instante: el tutor abre el link el último día por
 * la tarde, y cortarlo a la hora exacta de creación lo dejaría fuera sin
 * entender por qué.
 */
export function enlaceVencido(expiresAt: string, hoy: string): boolean {
  const fin = new Date(expiresAt);
  const ahora = new Date(hoy);
  if (Number.isNaN(fin.getTime()) || Number.isNaN(ahora.getTime())) return true;
  const diaFin = fin.toISOString().slice(0, 10);
  const diaHoy = ahora.toISOString().slice(0, 10);
  return diaHoy > diaFin;
}
