import { describe, expect, it } from "vitest";

import {
  applyDiscountPercent,
  chargeKey,
  formatSoles,
  mergeLines,
  subtotalOf,
  totalOf,
  validateCharge,
  type ChargeLine,
} from "./consultation-charges";

const line = (over: Partial<ChargeLine> = {}): ChargeLine => ({
  description: "Consulta general",
  quantity: 1,
  unitPriceCents: 5000,
  ...over,
});

describe("subtotalOf", () => {
  it("multiplica cantidad por precio y suma", () => {
    expect(
      subtotalOf([
        line({ quantity: 2, unitPriceCents: 1500 }),
        line({ quantity: 1, unitPriceCents: 5000 }),
      ]),
    ).toBe(8000);
  });

  it("sin líneas es cero", () => {
    expect(subtotalOf([])).toBe(0);
  });
});

describe("totalOf", () => {
  it("resta el descuento del subtotal", () => {
    expect(totalOf([line({ unitPriceCents: 10000 })], 2500)).toBe(7500);
  });

  it("nunca deja el total en negativo", () => {
    // Un total negativo no es un descuento: es un error de captura.
    expect(totalOf([line({ unitPriceCents: 1000 })], 5000)).toBe(0);
  });

  it("ignora un descuento negativo", () => {
    expect(totalOf([line({ unitPriceCents: 1000 })], -500)).toBe(1000);
  });
});

describe("applyDiscountPercent", () => {
  it("calcula el porcentaje sobre el subtotal", () => {
    expect(applyDiscountPercent(10000, 10)).toBe(1000);
    expect(applyDiscountPercent(3333, 15)).toBe(500);
  });

  it("no pasa del 100% aunque pidan más", () => {
    expect(applyDiscountPercent(5000, 150)).toBe(5000);
  });

  it("sin descuento es cero", () => {
    expect(applyDiscountPercent(5000, 0)).toBe(0);
  });
});

describe("mergeLines", () => {
  it("suma cantidades del mismo producto", () => {
    const merged = mergeLines([
      line({ description: "Vacuna", quantity: 1, unitPriceCents: 3000, productId: "p1" }),
      line({ description: "Vacuna", quantity: 2, unitPriceCents: 3000, productId: "p1" }),
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0].quantity).toBe(3);
  });

  it("no mezcla dos productos distintos con el mismo nombre", () => {
    // Mismo nombre, distinto producto del inventario: son cosas distintas.
    const merged = mergeLines([
      line({ description: "Suero", productId: "p1", unitPriceCents: 2000 }),
      line({ description: "Suero", productId: "p2", unitPriceCents: 8000 }),
    ]);

    expect(merged).toHaveLength(2);
  });

  it("mezcla líneas libres con el mismo texto y precio", () => {
    const merged = mergeLines([
      line({ description: "Curaciones", quantity: 1, unitPriceCents: 2000 }),
      line({ description: " curaciones ", quantity: 1, unitPriceCents: 2000 }),
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0].quantity).toBe(2);
  });

  it("no mezcla líneas libres con precios distintos", () => {
    const merged = mergeLines([
      line({ description: "Curaciones", unitPriceCents: 2000 }),
      line({ description: "Curaciones", unitPriceCents: 3000 }),
    ]);

    expect(merged).toHaveLength(2);
  });
});

describe("chargeKey", () => {
  it("el producto manda sobre el texto", () => {
    expect(chargeKey({ description: "X", unitPriceCents: 1, productId: "p1" })).toBe("p:p1");
  });

  it("el servicio manda sobre el texto si no hay producto", () => {
    expect(chargeKey({ description: "X", unitPriceCents: 1, serviceId: "s1" })).toBe("s:s1");
  });

  it("una línea libre usa texto normalizado y precio", () => {
    expect(chargeKey({ description: "  Curaciones ", unitPriceCents: 2000 })).toBe(
      "d:curaciones|2000",
    );
  });
});

describe("formatSoles", () => {
  it("muestra dos decimales aunque sean cero", () => {
    expect(formatSoles(5000)).toBe("S/ 50.00");
    expect(formatSoles(5005)).toBe("S/ 50.05");
    expect(formatSoles(50)).toBe("S/ 0.50");
    expect(formatSoles(0)).toBe("S/ 0.00");
  });
});

describe("validateCharge", () => {
  it("acepta un cargo normal", () => {
    expect(validateCharge({ description: "Consulta", quantity: 1, unitPriceCents: 5000 })).toBeNull();
  });

  it("rechaza descripción vacía", () => {
    expect(validateCharge({ description: "  ", quantity: 1, unitPriceCents: 1 })).not.toBeNull();
  });

  it("rechaza cantidad cero o fraccionaria", () => {
    expect(validateCharge({ description: "X", quantity: 0, unitPriceCents: 1 })).not.toBeNull();
    expect(validateCharge({ description: "X", quantity: 1.5, unitPriceCents: 1 })).not.toBeNull();
  });

  it("rechaza precio negativo", () => {
    expect(validateCharge({ description: "X", quantity: 1, unitPriceCents: -1 })).not.toBeNull();
  });
});
