import { describe, expect, it } from "vitest";

import {
  canSellFromBatch,
  daysBetween,
  describeExpiry,
  expiredBatchesWithStock,
  expiryState,
  EXPIRY_WARNING_DAYS,
  formatDate,
  pickBatchesFefo,
  sellableQuantity,
  type BatchStock,
} from "./batch-format";

const TODAY = "2026-06-15";

describe("expiryState", () => {
  it("sin fecha no tiene estado de vencimiento", () => {
    expect(expiryState(null, TODAY)).toBe("none");
  });

  it("una fecha pasada está vencida", () => {
    expect(expiryState("2026-06-14", TODAY)).toBe("expired");
    expect(expiryState("2026-01-01", TODAY)).toBe("expired");
  });

  it("vence hoy todavía no está vencido", () => {
    // Lo que vence hoy se puede usar hoy: marcarlo vencido a medianoche
    // desperdiciaría un día completo de mercadería.
    expect(expiryState("2026-06-15", TODAY)).toBe("soon");
  });

  it("lo que vence dentro del aviso está por vencer", () => {
    expect(expiryState("2026-06-20", TODAY)).toBe("soon");
    expect(expiryState("2026-07-15", TODAY)).toBe("soon");
  });

  it("lo que vence justo en el límite del aviso está por vencer", () => {
    const limit = new Date(Date.parse(`${TODAY}T00:00:00Z`) + EXPIRY_WARNING_DAYS * 86_400_000);
    const date = limit.toISOString().slice(0, 10);
    expect(expiryState(date, TODAY)).toBe("soon");
  });

  it("lo que vence después del aviso está bien", () => {
    expect(expiryState("2026-09-01", TODAY)).toBe("ok");
  });
});

describe("daysBetween", () => {
  it("calcula días hacia adelante y hacia atrás", () => {
    expect(daysBetween("2026-06-15", "2026-06-20")).toBe(5);
    expect(daysBetween("2026-06-15", "2026-06-10")).toBe(-5);
    expect(daysBetween("2026-06-15", "2026-06-15")).toBe(0);
  });

  it("cruza meses y años correctamente", () => {
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysBetween("2026-02-28", "2026-03-01")).toBe(1);
  });

  it("con una fecha inválida devuelve 0 en vez de reventar", () => {
    expect(daysBetween("no-es-fecha", TODAY)).toBe(0);
  });
});

describe("describeExpiry", () => {
  it("usa frases que se entienden sin pensar", () => {
    expect(describeExpiry(null, TODAY)).toBe("Sin vencimiento");
    expect(describeExpiry("2026-06-15", TODAY)).toBe("Vence hoy");
    expect(describeExpiry("2026-06-16", TODAY)).toBe("Vence mañana");
    expect(describeExpiry("2026-06-14", TODAY)).toBe("Vencido ayer");
    expect(describeExpiry("2026-06-10", TODAY)).toBe("Vencido hace 5 días");
    expect(describeExpiry("2026-06-20", TODAY)).toBe("Vence en 5 días");
  });

  it("con fecha lejana muestra la fecha exacta", () => {
    expect(describeExpiry("2027-03-15", TODAY)).toBe("Vence el 15/03/2027");
  });
});

describe("formatDate", () => {
  it("convierte a formato peruano", () => {
    expect(formatDate("2026-03-15")).toBe("15/03/2026");
  });

  it("con basura devuelve la entrada", () => {
    expect(formatDate("xyz")).toBe("xyz");
  });
});

describe("canSellFromBatch", () => {
  it("un lote vencido no se vende", () => {
    expect(canSellFromBatch("expired")).toBe(false);
  });

  it("los demás sí", () => {
    expect(canSellFromBatch("ok")).toBe(true);
    expect(canSellFromBatch("soon")).toBe(true);
    expect(canSellFromBatch("none")).toBe(true);
  });
});

const batch = (
  batchId: string,
  expiresOn: string | null,
  quantity: number,
): BatchStock => ({ batchId, productId: "p1", lotCode: batchId, expiresOn, quantity });

describe("pickBatchesFefo", () => {
  it("saca primero del lote que antes vence, no del que llegó primero", () => {
    // Es el punto central: en una veterinaria importa despachar la vacuna
    // que vence en marzo antes que la de agosto.
    // Ojo: ambas fechas deben estar en el futuro respecto de TODAY. Un lote
    // de marzo ya estaría vencido en junio y FEFO lo descarta.
    const batches = [batch("agosto", "2026-08-01", 10), batch("julio", "2026-07-01", 10)];

    expect(pickBatchesFefo(batches, 5, TODAY)).toEqual([{ batchId: "julio", take: 5 }]);
  });

  it("reparte entre lotes cuando uno no alcanza", () => {
    const batches = [batch("primero", "2026-07-01", 3), batch("segundo", "2026-08-01", 10)];

    expect(pickBatchesFefo(batches, 5, TODAY)).toEqual([
      { batchId: "primero", take: 3 },
      { batchId: "segundo", take: 2 },
    ]);
  });

  it("nunca toma de un lote vencido", () => {
    const batches = [batch("vencido", "2026-01-01", 50), batch("bueno", "2026-12-01", 10)];

    expect(pickBatchesFefo(batches, 4, TODAY)).toEqual([{ batchId: "bueno", take: 4 }]);
  });

  it("un lote que vence hoy sí se puede usar", () => {
    const batches = [batch("hoy", "2026-06-15", 10)];
    expect(pickBatchesFefo(batches, 2, TODAY)).toEqual([{ batchId: "hoy", take: 2 }]);
  });

  it("los lotes sin fecha van al final", () => {
    const batches = [batch("sinfecha", null, 10), batch("conFecha", "2026-08-01", 10)];
    expect(pickBatchesFefo(batches, 3, TODAY)).toEqual([{ batchId: "conFecha", take: 3 }]);
  });

  it("ignora lotes sin existencias", () => {
    const batches = [batch("vacio", "2026-07-01", 0), batch("lleno", "2026-08-01", 10)];
    expect(pickBatchesFefo(batches, 2, TODAY)).toEqual([{ batchId: "lleno", take: 2 }]);
  });

  it("si no alcanza, devuelve lo que hay", () => {
    const batches = [batch("a", "2026-07-01", 2)];
    expect(pickBatchesFefo(batches, 10, TODAY)).toEqual([{ batchId: "a", take: 2 }]);
  });

  it("sin lotes no toma nada", () => {
    expect(pickBatchesFefo([], 5, TODAY)).toEqual([]);
  });

  it("si todos están vencidos no vende ninguno", () => {
    const batches = [batch("v1", "2026-01-01", 10), batch("v2", "2026-02-01", 10)];
    expect(pickBatchesFefo(batches, 5, TODAY)).toEqual([]);
  });
});

describe("sellableQuantity", () => {
  it("solo cuenta lo que se puede vender", () => {
    const batches = [
      batch("vencido", "2026-01-01", 100),
      batch("bueno", "2026-12-01", 5),
      batch("vacio", "2026-12-01", 0),
    ];

    expect(sellableQuantity(batches, TODAY)).toBe(5);
  });
});

describe("expiredBatchesWithStock", () => {
  it("lista solo los vencidos que todavía tienen mercadería", () => {
    const batches = [
      batch("vencido-con-stock", "2026-01-01", 7),
      batch("vencido-vacio", "2026-01-01", 0),
      batch("bueno", "2026-12-01", 10),
    ];

    const result = expiredBatchesWithStock(batches, TODAY);
    expect(result).toHaveLength(1);
    expect(result[0]?.batchId).toBe("vencido-con-stock");
  });
});
