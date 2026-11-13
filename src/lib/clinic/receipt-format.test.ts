import { describe, expect, it } from "vitest";

import {
  isReceiptIssued,
  receiptDateTime,
  receiptNumber,
  receiptQuantity,
  receiptTotals,
  receiptWatermark,
} from "./receipt-format";

describe("receiptWatermark", () => {
  it("marca una boleta pendiente", () => {
    // Sin marca, el cliente se llevaría un papel que parece cobrado.
    expect(receiptWatermark("draft")).toBe("PENDIENTE");
  });

  it("marca una boleta anulada", () => {
    expect(receiptWatermark("void")).toBe("ANULADA");
  });

  it("no marca una boleta pagada", () => {
    expect(receiptWatermark("paid")).toBeNull();
  });
});

describe("isReceiptIssued", () => {
  it("una boleta pagada ya es constancia de pago", () => {
    expect(isReceiptIssued("paid")).toBe(true);
  });

  it("una pendiente todavía no lo es", () => {
    expect(isReceiptIssued("draft")).toBe(false);
  });

  it("una anulada nunca lo es", () => {
    expect(isReceiptIssued("void")).toBe(false);
  });
});

describe("receiptTotals", () => {
  it("suma cantidad por precio unitario", () => {
    const totals = receiptTotals([
      { description: "Consulta", quantity: 1, unitPriceCents: 5000 },
      { description: "Vacuna", quantity: 2, unitPriceCents: 4500 },
    ]);
    expect(totals.subtotalCents).toBe(14000);
    expect(totals.totalCents).toBe(14000);
  });

  it("resta el descuento", () => {
    const totals = receiptTotals([{ description: "Consulta", quantity: 1, unitPriceCents: 5000 }], 500);
    expect(totals.discountCents).toBe(500);
    expect(totals.totalCents).toBe(4500);
  });

  it("no deja el total en negativo si el descuento es mayor", () => {
    // Un total negativo en una boleta no significa nada para el cliente.
    const totals = receiptTotals([{ description: "Consulta", quantity: 1, unitPriceCents: 5000 }], 9000);
    expect(totals.discountCents).toBe(5000);
    expect(totals.totalCents).toBe(0);
  });

  it("ignora un descuento negativo", () => {
    const totals = receiptTotals([{ description: "Consulta", quantity: 1, unitPriceCents: 5000 }], -300);
    expect(totals.discountCents).toBe(0);
    expect(totals.totalCents).toBe(5000);
  });

  it("una boleta sin líneas da cero", () => {
    expect(receiptTotals([]).totalCents).toBe(0);
  });
});

describe("receiptNumber", () => {
  it("rellena el correlativo a seis dígitos", () => {
    expect(receiptNumber("B001", 7)).toBe("B001-000007");
  });

  it("respeta correlativos largos", () => {
    expect(receiptNumber("B001", 1234567)).toBe("B001-1234567");
  });
});

describe("receiptDateTime", () => {
  it("usa la hora de Lima, no UTC", () => {
    // 2026-03-10T02:30Z son las 21:30 del día 9 en Lima. Con toISOString()
    // la boleta saldría fechada un día después del que se cobró.
    const result = receiptDateTime(new Date("2026-03-10T02:30:00Z"));
    expect(result).toContain("09/03/2026");
    expect(result).toContain("21:30");
  });

  it("devuelve un guion cuando no hay fecha", () => {
    expect(receiptDateTime(null)).toBe("—");
  });

  it("no revienta con una fecha inválida", () => {
    expect(receiptDateTime("no-es-fecha")).toBe("—");
  });
});

describe("receiptQuantity", () => {
  it("no muestra decimales en cantidades enteras", () => {
    expect(receiptQuantity(2)).toBe("2");
  });

  it("conserva los decimales cuando los hay", () => {
    // Un producto que se vende por peso necesita su decimal.
    expect(receiptQuantity(1.5)).toBe("1.50");
  });
});
