import { describe, expect, it } from "vitest";

import {
  daysSince,
  deriveLabStatus,
  isOverdue,
  lineHasResult,
  pendingExamCount,
  OVERDUE_DAYS,
  type LabLineLike,
} from "./lab-status";

const line = (over: Partial<LabLineLike> = {}): LabLineLike => ({
  examName: "Hemograma",
  resultText: null,
  attachmentId: null,
  resultedOn: null,
  ...over,
});

describe("lineHasResult", () => {
  it("sin nada no hay resultado", () => {
    expect(lineHasResult(line())).toBe(false);
  });

  it("con texto sí", () => {
    expect(lineHasResult(line({ resultText: "Leucocitos 12.0" }))).toBe(true);
  });

  it("con archivo sí", () => {
    expect(lineHasResult(line({ attachmentId: "abc" }))).toBe(true);
  });

  it("con fecha sí, aunque falte el texto", () => {
    expect(lineHasResult(line({ resultedOn: "2026-03-01" }))).toBe(true);
  });

  it("texto en blanco no cuenta como resultado", () => {
    expect(lineHasResult(line({ resultText: "   " }))).toBe(false);
  });
});

describe("deriveLabStatus", () => {
  it("sin líneas está pendiente", () => {
    expect(deriveLabStatus({ status: "pendiente" }, [])).toBe("pendiente");
  });

  it("todas sin resultado sigue pendiente", () => {
    expect(deriveLabStatus({ status: "pendiente" }, [line(), line()])).toBe("pendiente");
  });

  it("todas con resultado pasa a listo", () => {
    expect(
      deriveLabStatus({ status: "pendiente" }, [
        line({ resultText: "ok" }),
        line({ attachmentId: "a1" }),
      ]),
    ).toBe("listo");
  });

  it("algunas con resultado queda en proceso", () => {
    expect(
      deriveLabStatus({ status: "pendiente" }, [line({ resultText: "ok" }), line()]),
    ).toBe("en_proceso");
  });

  it("respeta en_proceso confirmado aunque no haya resultados", () => {
    // Alguien confirmó que la muestra salió; las líneas no lo contradicen.
    expect(deriveLabStatus({ status: "en_proceso" }, [line()])).toBe("en_proceso");
  });

  it("cancelado no se recalcula", () => {
    expect(
      deriveLabStatus({ status: "cancelado" }, [line({ resultText: "ok" })]),
    ).toBe("cancelado");
  });

  it("entregado no se recalcula", () => {
    expect(deriveLabStatus({ status: "entregado" }, [line()])).toBe("entregado");
  });
});

describe("pendingExamCount", () => {
  it("cuenta solo las líneas sin resultado", () => {
    expect(
      pendingExamCount([line({ resultText: "ok" }), line(), line({ attachmentId: "a" })]),
    ).toBe(1);
  });

  it("sin líneas no hay pendientes", () => {
    expect(pendingExamCount([])).toBe(0);
  });
});

describe("daysSince", () => {
  it("cuenta días entre fechas", () => {
    expect(daysSince("2026-03-01", "2026-03-06")).toBe(5);
  });

  it("el mismo día es cero", () => {
    expect(daysSince("2026-03-01", "2026-03-01")).toBe(0);
  });

  it("una fecha futura no da negativo", () => {
    expect(daysSince("2026-03-10", "2026-03-01")).toBe(0);
  });

  it("cruza fin de mes", () => {
    expect(daysSince("2026-02-26", "2026-03-03")).toBe(5);
  });
});

describe("isOverdue", () => {
  it("un pedido viejo sin resultado está vencido", () => {
    expect(
      isOverdue(
        { status: "pendiente", requestedOn: "2026-03-01" },
        [line()],
        "2026-03-10",
      ),
    ).toBe(true);
  });

  it("un pedido reciente no está vencido", () => {
    expect(
      isOverdue(
        { status: "pendiente", requestedOn: "2026-03-09" },
        [line()],
        "2026-03-10",
      ),
    ).toBe(false);
  });

  it("un pedido listo no se reclama aunque sea viejo", () => {
    expect(
      isOverdue(
        { status: "pendiente", requestedOn: "2026-01-01" },
        [line({ resultText: "ok" })],
        "2026-03-10",
      ),
    ).toBe(false);
  });

  it("justo en el límite ya se reclama", () => {
    expect(
      isOverdue(
        { status: "pendiente", requestedOn: "2026-03-01" },
        [line()],
        `2026-03-0${OVERDUE_DAYS + 1}`,
      ),
    ).toBe(true);
  });
});
