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

/**
 * Filtro de la caja por estado de lectura de la boleta compartida.
 *
 * `all` es el comportamiento de siempre (todo lo del día).
 */
export const SHARE_FILTERS = ["all", "unread", "read"] as const;

export type ShareFilter = (typeof SHARE_FILTERS)[number];

export function isShareFilter(value: unknown): value is ShareFilter {
  return typeof value === "string" && (SHARE_FILTERS as readonly string[]).includes(value);
}

/**
 * Clasifica una boleta según si el tutor abrió alguno de sus enlaces.
 *
 * Devuelve `null` cuando la boleta no tiene nada que decir sobre lectura:
 * no se compartió nunca (no hay enlaces) o está anulada (ya no hay nada que
 * reenviar). Sin enlaces no se puede afirmar que "nadie lo abrió": la boleta
 * simplemente nunca se mandó.
 *
 * La regla es "algún enlace abierto", no "el último enlace generado". Una
 * boleta que ya se abrió sigue estando abierta aunque después se genere otro
 * enlace: volver a mandar el mismo documento no lo convierte en no leído.
 */
export function classifyShareRead(input: {
  status: string;
  share: { lastAccessAt: Date | string | null } | null | undefined;
}): Exclude<ShareFilter, "all"> | null {
  if (input.status === "void") return null;
  if (!input.share) return null;
  return input.share.lastAccessAt ? "read" : "unread";
}

/** ¿Esta boleta entra en el filtro pedido? */
export function matchesShareFilter(
  input: {
    status: string;
    share: { lastAccessAt: Date | string | null } | null | undefined;
  },
  filter: ShareFilter,
): boolean {
  if (filter === "all") return true;
  return classifyShareRead(input) === filter;
}
