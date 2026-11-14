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
