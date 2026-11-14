/**
 * Reparto de un descuento entre servicios y productos.
 *
 * El problema que resuelve: un descuento de "solo servicios" no debe tocar los
 * productos del carrito, pero hasta ahora el cobro pasaba el alcance como
 * "mixto" siempre y el descuento caía sobre el total. Un cupón de consultas
 * terminaba descontando también la vacuna que se vendió con ella.
 *
 * La regla es simple cuando el carrito es homogéneo y tiene una decisión que
 * tomar cuando es mixto. Esa decisión es la que se documenta aquí.
 */

export type LineKind = "servicio" | "producto" | "otro";

export type LineaDeCobro = {
  kind: LineKind;
  quantity: number;
  unitPriceCents: number;
};

export type AlcanceDescuento = "todo" | "servicios" | "productos";

export type BaseDescuento = {
  /** Alcance efectivo del código. */
  scope: AlcanceDescuento;
  /** sobre qué parte del carrito se calcula el monto. */
  baseAplicableCents: number;
  /** alcance que se le informa al validador. */
  alcance: "servicios" | "productos" | "mixto";
  /** subtotal total del carrito. */
  subtotalCents: number;
  /** cuántas líneas entran en la base. */
  lineasAplicables: number;
};

const centimos = (line: LineaDeCobro) =>
  Math.round(Math.max(0, line.quantity) * Math.max(0, line.unitPriceCents));

/**
 * Calcula sobre qué importe se aplica el descuento.
 *
 * Las líneas de tipo `otro` (ajustes, fletes) **no** entran en un descuento de
 * servicios ni de productos: no son ninguna de las dos cosas, y descontarlas
 * sería regalar dinero fuera de la promo.
 */
export function baseDelDescuento(
  lines: LineaDeCobro[],
  scope: AlcanceDescuento,
): BaseDescuento {
  const subtotalCents = lines.reduce((total, line) => total + centimos(line), 0);

  const hayServicios = lines.some((l) => l.kind === "servicio" && centimos(l) > 0);
  const hayProductos = lines.some((l) => l.kind === "producto" && centimos(l) > 0);

  const alcance: "servicios" | "productos" | "mixto" =
    hayServicios && hayProductos ? "mixto" : hayProductos ? "productos" : "servicios";

  if (scope === "todo") {
    return {
      scope,
      subtotalCents,
      baseAplicableCents: subtotalCents,
      alcance,
      lineasAplicables: lines.length,
    };
  }

  const tipo: LineKind = scope === "servicios" ? "servicio" : "producto";
  const aplicables = lines.filter((l) => l.kind === tipo && centimos(l) > 0);

  return {
    scope,
    subtotalCents,
    baseAplicableCents: aplicables.reduce((total, line) => total + centimos(line), 0),
    alcance,
    lineasAplicables: aplicables.length,
  };
}

/**
 * Marca el tipo de cada línea nueva.
 *
 * Se deduce del contenido: si trae producto es producto, si trae servicio es
 * servicio, y si no trae ninguno de los dos es una línea manual. Se guarda en
 * vez de recalcularlo al leer porque el catálogo puede cambiar después y la
 * boleta ya emitida no debe cambiar de significado.
 */
export function clasificarLinea(line: {
  productId?: string | null;
  serviceId?: string | null;
}): LineKind {
  if (line.productId) return "producto";
  if (line.serviceId) return "servicio";
  return "otro";
}
