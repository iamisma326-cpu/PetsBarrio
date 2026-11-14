/**
 * Cotizaciones, descuentos y estancias (grooming/hotel), sin base de datos.
 *
 * Lo que se calcula aquí es dinero y fechas: si se equivoca, se cobra mal o se
 * le promete al tutor una fecha que no es.
 */

import type { StayNoticeKind } from "./share-message";

// ── Cotizaciones ──────────────────────────────────────────────────────────

export const QUOTE_STATUS_VALUES = [
  "borrador",
  "enviada",
  "aceptada",
  "rechazada",
  "vencida",
  "convertida",
] as const;
export type QuoteStatus = (typeof QUOTE_STATUS_VALUES)[number];

export const QUOTE_STATUS_LABEL: Record<QuoteStatus, string> = {
  borrador: "Borrador",
  enviada: "Enviada",
  aceptada: "Aceptada",
  rechazada: "Rechazada",
  vencida: "Vencida",
  convertida: "Convertida en boleta",
};

export type QuoteLineInput = {
  description: string;
  quantity: number;
  unitPriceCents: number;
};

export type QuoteTotals = {
  subtotalCents: number;
  totalCents: number;
  itemCount: number;
};

/**
 * Totales de una cotización.
 *
 * Se redondea a céntimos por línea y no al final: en una boleta impresa el
 * tutor suma las líneas que ve, y si el total no coincide con esa suma parece
 * un error del sistema aunque venga de redondear al final.
 */
export function quoteTotals(lines: QuoteLineInput[]): QuoteTotals {
  let subtotal = 0;
  let itemCount = 0;

  for (const line of lines) {
    const cantidad = Number.isFinite(line.quantity) ? line.quantity : 0;
    const precio = Number.isFinite(line.unitPriceCents) ? line.unitPriceCents : 0;
    if (cantidad <= 0 || precio < 0) continue;
    subtotal += Math.round(cantidad * precio);
    itemCount += 1;
  }

  return { subtotalCents: subtotal, totalCents: subtotal, itemCount };
}

/** Días de validez por defecto de una cotización. */
export const VALIDEZ_DIAS = 15;

export function fechaValidez(desde: string, dias = VALIDEZ_DIAS): string | null {
  const base = new Date(desde);
  if (Number.isNaN(base.getTime())) return null;
  return new Date(base.getTime() + dias * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Si la cotización ya caducó.
 *
 * Se compara por día y no por hora: una cotización válida "hasta el 15" sigue
 * siendo válida a las 18:00 del 15, que es cuando el tutor viene a aceptarla.
 */
export function cotizacionVencida(validUntil: string | null, hoy: string): boolean {
  if (!validUntil) return false;
  const limite = validUntil.slice(0, 10);
  const actual = hoy.slice(0, 10);
  return actual > limite;
}

/**
 * Estado real, considerando caducidad.
 *
 * El estado guardado no puede saber que pasa el tiempo, así que una "enviada"
 * de hace un mes se muestra como vencida sin que nadie tenga que actualizarla:
 * si dependiera de un proceso programado, una cotización sin proceso se
 * quedaría "enviada" para siempre.
 */
export function estadoEfectivo(
  status: QuoteStatus,
  validUntil: string | null,
  hoy: string,
): QuoteStatus {
  if (status === "borrador" || status === "convertida" || status === "rechazada") {
    return status;
  }
  if (cotizacionVencida(validUntil, hoy)) return "vencida";
  return status;
}

/** Transiciones permitidas. Una convertida ya es boleta y no se toca. */
const QUOTE_TRANSITIONS: Record<QuoteStatus, QuoteStatus[]> = {
  borrador: ["enviada", "aceptada", "rechazada"],
  enviada: ["aceptada", "rechazada", "vencida"],
  aceptada: ["convertida", "rechazada"],
  rechazada: ["borrador"],
  vencida: ["borrador", "enviada"],
  convertida: [],
};

export function canQuoteTransition(from: QuoteStatus, to: QuoteStatus): boolean {
  return QUOTE_TRANSITIONS[from].includes(to);
}

// ── Descuentos ────────────────────────────────────────────────────────────

export const DISCOUNT_KIND_VALUES = ["porcentaje", "monto"] as const;
export type DiscountKind = (typeof DISCOUNT_KIND_VALUES)[number];

export const DISCOUNT_SCOPE_VALUES = ["todo", "servicios", "productos"] as const;
export type DiscountScope = (typeof DISCOUNT_SCOPE_VALUES)[number];

export type DescuentoAplicable = {
  code: string;
  label: string;
  kind: DiscountKind;
  value: number;
  scope: DiscountScope;
  validFrom: string | null;
  validUntil: string | null;
  maxUses: number | null;
  usedCount: number;
  isActive: boolean;
};

/**
 * Por qué no se puede aplicar un descuento.
 *
 * Se devuelve el motivo en vez de un booleano porque en caja hay que decirle
 * al cliente por qué el código no funciona; "no válido" a secas genera una
 * discusión en el mostrador.
 */
export type MotivoRechazo =
  | "inactivo"
  | "no_iniciado"
  | "vencido"
  | "agotado"
  | "fuera_de_alcance";

export const MOTIVO_LABEL: Record<MotivoRechazo, string> = {
  inactivo: "Ese descuento está desactivado.",
  no_iniciado: "Ese descuento todavía no empieza.",
  vencido: "Ese descuento ya venció.",
  agotado: "Ese descuento ya llegó a su límite de usos.",
  fuera_de_alcance: "Ese descuento no aplica a lo que se está cobrando.",
};

export function validarDescuento(
  descuento: DescuentoAplicable,
  hoy: string,
  alcance: "servicios" | "productos" | "mixto",
): { ok: true } | { ok: false; motivo: MotivoRechazo } {
  if (!descuento.isActive) return { ok: false, motivo: "inactivo" };

  const actual = hoy.slice(0, 10);
  if (descuento.validFrom && actual < descuento.validFrom.slice(0, 10)) {
    return { ok: false, motivo: "no_iniciado" };
  }
  if (descuento.validUntil && actual > descuento.validUntil.slice(0, 10)) {
    return { ok: false, motivo: "vencido" };
  }
  if (descuento.maxUses !== null && descuento.usedCount >= descuento.maxUses) {
    return { ok: false, motivo: "agotado" };
  }

  // Un descuento de servicios no se aplica a un carrito que es solo producto,
  // y viceversa. En un carrito mixto se deja pasar y el cálculo de abajo
  // decide a qué parte se aplica.
  if (descuento.scope !== "todo") {
    if (descuento.scope === "servicios" && alcance === "productos") {
      return { ok: false, motivo: "fuera_de_alcance" };
    }
    if (descuento.scope === "productos" && alcance === "servicios") {
      return { ok: false, motivo: "fuera_de_alcance" };
    }
  }

  return { ok: true };
}

/**
 * Monto del descuento en céntimos.
 *
 * El descuento nunca puede superar el subtotal: devolver dinero no es un
 * descuento, y en caja generaría un vuelto que no se puede justificar.
 */
export function montoDescuento(
  descuento: DescuentoAplicable,
  subtotalCents: number,
): number {
  if (subtotalCents <= 0) return 0;
  const bruto =
    descuento.kind === "porcentaje"
      ? Math.round((subtotalCents * descuento.value) / 10000)
      : descuento.value;
  return Math.max(0, Math.min(bruto, subtotalCents));
}

// ── Estancias (grooming y hotel) ──────────────────────────────────────────

export const STAY_KIND_VALUES = ["grooming", "hotel"] as const;
export type StayKind = (typeof STAY_KIND_VALUES)[number];

export const STAY_KIND_LABEL: Record<StayKind, string> = {
  grooming: "Grooming",
  hotel: "Hotel",
};

export const STAY_STATUS_VALUES = ["pendiente", "en_proceso", "completado", "cancelado"] as const;
export type StayStatus = (typeof STAY_STATUS_VALUES)[number];

export const STAY_STATUS_LABEL: Record<StayStatus, string> = {
  pendiente: "Pendiente",
  en_proceso: "En proceso",
  completado: "Completado",
  cancelado: "Cancelado",
};

const STAY_TRANSITIONS: Record<StayStatus, StayStatus[]> = {
  pendiente: ["en_proceso", "cancelado"],
  en_proceso: ["completado", "cancelado"],
  completado: [],
  cancelado: [],
};

export function canStayTransition(from: StayStatus, to: StayStatus): boolean {
  return STAY_TRANSITIONS[from].includes(to);
}

/**
 * Duración estimada por tipo de servicio.
 *
 * No se guarda como dato del servicio porque el catálogo de estética cambia
 * de nombre en cada clínica; aquí solo sirve para avisar cuándo estará listo.
 */
export const DURACION_MINUTOS: Record<StayKind, number> = {
  grooming: 90,
  hotel: 1440,
};

export function finEstimado(inicio: string, kind: StayKind): string | null {
  const base = new Date(inicio);
  if (Number.isNaN(base.getTime())) return null;
  return new Date(base.getTime() + DURACION_MINUTOS[kind] * 60_000).toISOString();
}

/** Noches de hotel, contando por noches y no por días naturales. */
export function nochesHotel(inicio: string, fin: string): number {
  const a = new Date(inicio).getTime();
  const b = new Date(fin).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return 0;
  return Math.ceil((b - a) / 86_400_000);
}

/**
 * Qué aviso corresponde según el estado de la estancia.
 *
 * Se deriva del estado en vez de guardarse: el aviso no es un dato propio, es
 * la consecuencia de dónde está el servicio. Guardarlo obligaría a
 * mantenerlo sincronizado con el estado, y una estancia "completada" con un
 * aviso "en proceso" en la base no significa nada.
 *
 * `pendiente` no tiene aviso: el tutor ya sabe que reservó. Lo que necesita
 * es que le confirmen, y eso se ofrece aparte.
 */
export function stayNoticeFor(kind: StayKind, status: StayStatus): StayNoticeKind | null {
  if (status === "en_proceso") return "en_proceso";
  if (status === "completado") return "lista";
  if (status === "cancelado") return "cancelada";
  return null;
}

/** Etiqueta del botón de aviso, según el momento. */
export const STAY_NOTICE_LABEL: Record<StayNoticeKind, string> = {
  confirmada: "Confirmar reserva",
  en_proceso: "Avisar que empezó",
  lista: "Avisar que está listo",
  cancelada: "Avisar cancelación",
};

// ── Calendario de grooming y hotel ────────────────────────────────────────

/**
 * Turnos con los que se agenda en el mostrador.
 *
 * La clínica agenda por hora dentro de dos bloques: mañana y tarde. Se
 * declaran aquí —y no se leen de la base— porque son la forma en que se
 * pregunta "¿tengo cupo el sábado a las 10?" en recepción, y una clínica con
 * un horario raro sigue funcionando con el bloque más cercano.
 */
export const TURNOS = {
  manana: { label: "Mañana", desde: 8, hasta: 13 },
  tarde: { label: "Tarde", desde: 15, hasta: 19 },
} as const;

export type Turno = keyof typeof TURNOS;

/** Horas en punto del día que se pueden ofrecer, con su turno. */
export function horasDelDia(): { hora: number; turno: Turno }[] {
  const horas: { hora: number; turno: Turno }[] = [];
  for (const [turno, rango] of Object.entries(TURNOS) as [Turno, { desde: number; hasta: number }][]) {
    for (let h = rango.desde; h < rango.hasta; h += 1) horas.push({ hora: h, turno });
  }
  return horas;
}

/** A qué turno pertenece una hora del día, o null si cae fuera de ambos. */
export function turnoDeHora(hora: number): Turno | null {
  for (const [turno, rango] of Object.entries(TURNOS) as [Turno, { desde: number; hasta: number }][]) {
    if (hora >= rango.desde && hora < rango.hasta) return turno;
  }
  return null;
}

/**
 * Lunes a domingo de la semana que contiene `fecha`.
 *
 * Se devuelven fechas `YYYY-MM-DD` y no objetos `Date` para que la comparación
 * en el render no dependa de la zona horaria del servidor.
 */
export function semanaDe(fecha: string): string[] {
  const base = new Date(`${fecha.slice(0, 10)}T12:00:00.000Z`);
  if (Number.isNaN(base.getTime())) return [];
  // getUTCDay: 0 es domingo. Se retrocede al lunes de esa semana.
  const dia = base.getUTCDay();
  const offsetLunes = dia === 0 ? 6 : dia - 1;
  const lunes = new Date(base.getTime() - offsetLunes * 86_400_000);
  return Array.from({ length: 7 }, (_, i) =>
    new Date(lunes.getTime() + i * 86_400_000).toISOString().slice(0, 10),
  );
}

/** Estancia mínima para detectar choques: lo que se necesita de cada fila. */
export type EstanciaParaChoque = {
  id: string;
  petName: string;
  kind: string;
  status: string;
  startsAt: string;
  endsAt: string | null;
};

/** Rango ocupado por una estancia de grooming, con duración estimada si no hay fin. */
function rangoOcupado(estancia: EstanciaParaChoque): { desde: number; hasta: number } | null {
  const desde = new Date(estancia.startsAt).getTime();
  if (Number.isNaN(desde)) return null;
  const finExplicito = estancia.endsAt ? new Date(estancia.endsAt).getTime() : NaN;
  if (!Number.isNaN(finExplicito) && finExplicito > desde) {
    return { desde, hasta: finExplicito };
  }
  const estimado = finEstimado(
    estancia.startsAt,
    estancia.kind === "hotel" ? "hotel" : "grooming",
  );
  if (!estimado) return null;
  return { desde, hasta: new Date(estimado).getTime() };
}

/**
 * Estancias de grooming que se solapan en el tiempo.
 *
 * Se calcula sobre TODAS las estancias del rango pedido, no sobre la lista
 * recortada que pinta la pantalla: un choque contra una estancia que quedó
 * fuera del recorte sería un aviso falso, y al revés, uno se perdería.
 *
 * Un choque NO bloquea: se avisa y se deja guardar. En el mostrador conviene
 * poder anotar dos servicios aunque se solapen (hay dos peluqueros, o uno de
 * ellos llega tarde) más que impedir el registro y perder la reserva.
 *
 * Se omiten las canceladas: sus horas quedaron libres.
 */
export function choquesGrooming(
  estancias: EstanciaParaChoque[],
): { id: string; petName: string; con: { id: string; petName: string; desde: string }[] }[] {
  const activas = estancias.filter(
    (e) => e.kind === "grooming" && e.status !== "cancelado" && e.status !== "completado",
  );
  const rangos = activas
    .map((e) => ({ estancia: e, rango: rangoOcupado(e) }))
    .filter((x): x is { estancia: EstanciaParaChoque; rango: { desde: number; hasta: number } } =>
      x.rango !== null,
    );

  return rangos.map(({ estancia, rango }) => ({
    id: estancia.id,
    petName: estancia.petName,
    con: rangos
      .filter(
        (otro) =>
          otro.estancia.id !== estancia.id &&
          otro.rango.desde < rango.hasta &&
          otro.rango.hasta > rango.desde,
      )
      .sort((a, b) => a.rango.desde - b.rango.desde)
      .map((otro) => ({
        id: otro.estancia.id,
        petName: otro.estancia.petName,
        desde: otro.estancia.startsAt,
      })),
  }));
}

/**
 * Máximo de estancias de hotel simultáneas en un rango de fechas.
 *
 * El cupo no se guarda por reserva sino que se cuenta el pico: con 3 jaulas,
 * dos perros que entran el lunes y salen el miércoles ocupan 2, y el tercero
 * que entra el martes ocupa la última. Comparar entradas sueltas diría que
 * sobra sitio cuando no lo hay.
 */
export function picoHotel(
  estancias: EstanciaParaChoque[],
  desde: string,
  hasta: string,
): { pico: number; diaPico: string | null } {
  const inicio = new Date(`${desde.slice(0, 10)}T00:00:00.000Z`).getTime();
  const fin = new Date(`${hasta.slice(0, 10)}T00:00:00.000Z`).getTime();
  if (Number.isNaN(inicio) || Number.isNaN(fin) || fin < inicio) {
    return { pico: 0, diaPico: null };
  }

  const rangos = estancias
    .filter((e) => e.kind === "hotel" && e.status !== "cancelado")
    .map((e) => rangoOcupado(e))
    .filter((r): r is { desde: number; hasta: number } => r !== null);

  let pico = 0;
  let diaPico: string | null = null;
  for (let t = inicio; t <= fin; t += 86_400_000) {
    // Una noche cuenta si abarca ese día; la salida al mediodía sigue
    // ocupando la jaula esa mañana, por eso el fin no se excluye.
    const ocupadas = rangos.filter((r) => r.desde <= t && r.hasta >= t).length;
    if (ocupadas > pico) {
      pico = ocupadas;
      diaPico = new Date(t).toISOString().slice(0, 10);
    }
  }
  return { pico, diaPico };
}

/**
 * ¿Se pasa del cupo de jaulas?
 *
 * `cupo` 0 significa "no configurado": no se avisa de nada, porque una
 * clínica que no dijo cuántas jaulas tiene no debe ver errores inventados.
 */
export function hotelPasadoDeCupo(
  estancias: EstanciaParaChoque[],
  cupo: number,
  desde: string,
  hasta: string,
): { excedido: boolean; pico: number; diaPico: string | null; cupo: number } {
  const { pico, diaPico } = picoHotel(estancias, desde, hasta);
  return {
    excedido: cupo > 0 && pico > cupo,
    pico,
    diaPico,
    cupo,
  };
}

/** Cuántas jaulas quedan libres como mínimo en el rango. */
export function jaulasLibres(
  estancias: EstanciaParaChoque[],
  cupo: number,
  desde: string,
  hasta: string,
): number {
  if (cupo <= 0) return 0;
  return Math.max(0, cupo - picoHotel(estancias, desde, hasta).pico);
}
