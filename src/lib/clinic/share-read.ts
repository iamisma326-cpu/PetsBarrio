/**
 * Estado de lectura de una boleta compartida.
 *
 * La clínica quiere saber si el tutor llegó a abrir el enlace: mandar una
 * boleta y no saber si llegó es lo mismo que no haberla mandado.
 *
 * Se separa de la consulta porque es puro cálculo de tiempo y ahí es donde
 * se cuelan los errores — una fecha futura, una zona horaria, un "hace 0
 * minutos" que se lee mal.
 */

export type ShareReadState = {
  /** Nunca se abrió el enlace. */
  opened: boolean;
  /** Texto corto para la interfaz; `null` si nunca se abrió. */
  label: string | null;
};

/**
 * Texto relativo de una lectura.
 *
 * Se usa `Intl.RelativeTimeFormat` para que el idioma y las formas ("hace 2
 * horas", "ayer") salgan bien sin mantener una tabla a mano.
 */
const relative = new Intl.RelativeTimeFormat("es-PE", { numeric: "auto" });

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Describe cuándo se abrió el enlace.
 *
 * `now` se recibe por parámetro para poder probarlo: una función que lee el
 * reloj por dentro no se puede testear sin esperar.
 */
export function describeShareRead(
  lastAccessAt: Date | string | null | undefined,
  now: Date = new Date(),
): ShareReadState {
  if (!lastAccessAt) return { opened: false, label: null };

  const accessed = lastAccessAt instanceof Date ? lastAccessAt : new Date(lastAccessAt);
  if (Number.isNaN(accessed.getTime())) return { opened: false, label: null };

  const elapsed = now.getTime() - accessed.getTime();

  // Un reloj adelantado (o una fecha guardada mal) daría "en 3 minutos",
  // que confunde más que no decir nada. Se trata como recién abierto.
  if (elapsed < 0) return { opened: true, label: "hace un momento" };

  if (elapsed < MINUTE) return { opened: true, label: "hace un momento" };
  if (elapsed < HOUR) {
    return { opened: true, label: relative.format(-Math.floor(elapsed / MINUTE), "minute") };
  }
  if (elapsed < DAY) {
    return { opened: true, label: relative.format(-Math.floor(elapsed / HOUR), "hour") };
  }
  // Pasada la semana, el número exacto de días deja de aportar y una fecha
  // concreta se lee mejor.
  const days = Math.floor(elapsed / DAY);
  if (days <= 7) return { opened: true, label: relative.format(-days, "day") };

  return { opened: true, label: formatShortDate(accessed) };
}

/** Fecha corta en hora de Lima, consistente con el resto del sistema. */
const shortDate = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

function formatShortDate(date: Date): string {
  return shortDate.format(date);
}

/**
 * Cuántas veces se abrió, en texto.
 *
 * A partir de la tercera apertura el número deja de ser interesante: lo que
 * importa es que el tutor lo vio. Se evita mostrar "1 vez" al lado de la
 * fecha, que ya dice lo mismo.
 */
export function describeOpenCount(accessCount: number): string | null {
  if (!Number.isFinite(accessCount) || accessCount < 2) return null;
  return `${accessCount} aperturas`;
}
