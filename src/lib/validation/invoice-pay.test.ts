import { describe, expect, it } from "vitest";

import { createInvoiceSchema, payInvoiceSchema } from "./clinic";

const line = { description: "Consulta general", quantity: 1, unitPriceCents: 5000 };

describe("createInvoiceSchema — estado de emisión", () => {
  it("por defecto cobra en el acto", () => {
    const result = createInvoiceSchema.parse({ lines: [line] });
    expect(result.status).toBe("paid");
  });

  it("acepta emitir como pendiente", () => {
    const result = createInvoiceSchema.parse({ lines: [line], status: "draft" });
    expect(result.status).toBe("draft");
  });

  it("rechaza estados inventados", () => {
    // 'pending' no existe en la base: la cabecera usa 'draft'.
    expect(createInvoiceSchema.safeParse({ lines: [line], status: "pending" }).success).toBe(
      false,
    );
  });

  it("permite no elegir medio de pago al emitir un pendiente", () => {
    // Un pendiente no se ha pagado: exigir el medio obligaría a inventarlo.
    const result = createInvoiceSchema.parse({ lines: [line], status: "draft" });
    expect(result.paymentMethod).toBeUndefined();
  });
});

describe("payInvoiceSchema", () => {
  it("acepta los medios válidos", () => {
    for (const method of ["efectivo", "tarjeta", "yape", "plin", "transferencia"]) {
      expect(payInvoiceSchema.safeParse({ paymentMethod: method }).success).toBe(true);
    }
  });

  it("exige un medio de pago para cobrar", () => {
    // Sin medio de pago no se sabe si el dinero entró al cajón.
    expect(payInvoiceSchema.safeParse({}).success).toBe(false);
  });

  it("rechaza medios inválidos", () => {
    expect(payInvoiceSchema.safeParse({ paymentMethod: "bitcoin" }).success).toBe(false);
  });
});
