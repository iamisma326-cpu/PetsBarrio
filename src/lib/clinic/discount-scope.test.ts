import { describe, expect, it } from "vitest";

import { baseDelDescuento, clasificarLinea, type LineaDeCobro } from "./discount-scope";

const linea = (kind: LineaDeCobro["kind"], precio: number, cantidad = 1): LineaDeCobro => ({
  kind,
  quantity: cantidad,
  unitPriceCents: precio,
});

describe("baseDelDescuento", () => {
  it("un descuento de servicios no toca los productos del carrito mixto", () => {
    // Es el bug que este módulo corrige: el cupón de consultas descontaba
    // también la vacuna vendida con ella.
    const base = baseDelDescuento(
      [linea("servicio", 10000), linea("producto", 5000)],
      "servicios",
    );
    expect(base.subtotalCents).toBe(15000);
    expect(base.baseAplicableCents).toBe(10000);
    expect(base.alcance).toBe("mixto");
    expect(base.lineasAplicables).toBe(1);
  });

  it("un descuento de productos no toca los servicios", () => {
    const base = baseDelDescuento(
      [linea("servicio", 8000), linea("producto", 2000)],
      "productos",
    );
    expect(base.baseAplicableCents).toBe(2000);
    expect(base.alcance).toBe("mixto");
  });

  it("un descuento de todo se aplica al total", () => {
    const base = baseDelDescuento(
      [linea("servicio", 8000), linea("producto", 2000)],
      "todo",
    );
    expect(base.baseAplicableCents).toBe(10000);
  });

  it("las líneas manuales no entran en un descuento de servicios", () => {
    // Un flete o un ajuste no es un servicio: descontarlo sería regalar
    // dinero fuera de la promo.
    const base = baseDelDescuento([linea("servicio", 5000), linea("otro", 3000)], "servicios");
    expect(base.baseAplicableCents).toBe(5000);
  });

  it("una línea de cantidad y precio cero no entra en la base", () => {
    const base = baseDelDescuento([linea("servicio", 0), linea("servicio", 5000)], "servicios");
    expect(base.baseAplicableCents).toBe(5000);
    expect(base.lineasAplicables).toBe(1);
  });

  it("multiplica cantidad por precio", () => {
    const base = baseDelDescuento([linea("servicio", 2500, 4)], "servicios");
    expect(base.baseAplicableCents).toBe(10000);
  });

  it("un carrito solo de servicios se informa como servicios", () => {
    expect(baseDelDescuento([linea("servicio", 1000)], "todo").alcance).toBe("servicios");
  });

  it("un carrito solo de productos se informa como productos", () => {
    expect(baseDelDescuento([linea("producto", 1000)], "todo").alcance).toBe("productos");
  });

  it("sin líneas aplicables la base es cero", () => {
    const base = baseDelDescuento([linea("producto", 5000)], "servicios");
    expect(base.baseAplicableCents).toBe(0);
    expect(base.lineasAplicables).toBe(0);
  });
});

describe("clasificarLinea", () => {
  it("con producto es producto", () => {
    expect(clasificarLinea({ productId: "p1" })).toBe("producto");
  });

  it("con servicio es servicio", () => {
    expect(clasificarLinea({ serviceId: "s1" })).toBe("servicio");
  });

  it("sin ninguno es manual", () => {
    expect(clasificarLinea({})).toBe("otro");
  });
});
