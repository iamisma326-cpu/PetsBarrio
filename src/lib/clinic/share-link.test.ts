import { describe, expect, it } from "vitest";

import {
  generateShareToken,
  hashShareToken,
  isValidShareTokenShape,
  SHARE_LINK_DAYS,
  shareExpiryFrom,
  shareLinkState,
} from "./share-link";
import { buildShareMessage } from "./share-message";

describe("generateShareToken", () => {
  it("produce un token seguro para URL", () => {
    // base64url evita + / = que romperían el enlace en un chat.
    const token = generateShareToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("no repite tokens", () => {
    // Si dos boletas compartieran token, un tutor vería la de otro.
    const tokens = new Set(Array.from({ length: 50 }, () => generateShareToken()));
    expect(tokens.size).toBe(50);
  });

  it("tiene entropía suficiente para no ser adivinable", () => {
    // 32 bytes en base64url dan 43 caracteres. Un UUID tendría 36 con
    // estructura predecible; aquí no hay estructura que explotar.
    expect(generateShareToken().length).toBeGreaterThanOrEqual(43);
  });
});

describe("hashShareToken", () => {
  it("es estable para el mismo token", () => {
    const token = "abc123";
    expect(hashShareToken(token)).toBe(hashShareToken(token));
  });

  it("produce un SHA-256 hexadecimal de 64 caracteres", () => {
    expect(hashShareToken("abc123")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("cambia con un solo carácter distinto", () => {
    // Dos tokens parecidos no deben compartir hash.
    expect(hashShareToken("abc123")).not.toBe(hashShareToken("abc124"));
  });
});

describe("isValidShareTokenShape", () => {
  it("acepta un token generado por nosotros", () => {
    expect(isValidShareTokenShape(generateShareToken())).toBe(true);
  });

  it("rechaza un token demasiado corto", () => {
    expect(isValidShareTokenShape("abc")).toBe(false);
  });

  it("rechaza un uuid, que es enumerable", () => {
    // Un id adivinable no sirve como secreto de acceso.
    expect(isValidShareTokenShape("c0000000-0000-4000-8000-000000000001")).toBe(false);
  });

  it("rechaza caracteres fuera de base64url", () => {
    expect(isValidShareTokenShape("a".repeat(20) + "+/=")).toBe(false);
  });

  it("rechaza cadena vacía", () => {
    expect(isValidShareTokenShape("")).toBe(false);
  });
});

describe("shareExpiryFrom", () => {
  it("suma los días configurados", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const expiry = shareExpiryFrom(now);
    expect(expiry.getUTCDate()).toBe(1 + SHARE_LINK_DAYS);
  });

  it("no modifica la fecha original", () => {
    // Un mutación accidental aquí haría que la fecha de emisión cambiara.
    const now = new Date("2026-01-01T00:00:00Z");
    shareExpiryFrom(now);
    expect(now.toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });

  it("cruza el cambio de mes", () => {
    const expiry = shareExpiryFrom(new Date("2026-01-20T00:00:00Z"));
    expect(expiry.getUTCMonth()).toBe(1); // febrero
  });
});

describe("shareLinkState", () => {
  it("un enlace futuro está vigente", () => {
    const state = shareLinkState(new Date("2026-06-01T00:00:00Z"), new Date("2026-05-01T00:00:00Z"));
    expect(state).toBe("valid");
  });

  it("un enlace pasado está caducado", () => {
    const state = shareLinkState(new Date("2026-05-01T00:00:00Z"), new Date("2026-06-01T00:00:00Z"));
    expect(state).toBe("expired");
  });

  it("una fecha inválida se trata como caducada", () => {
    // Ante la duda, cerrar el acceso es lo seguro.
    expect(shareLinkState("no-es-fecha")).toBe("expired");
  });
});

describe("buildShareMessage", () => {
  it("incluye clínica, paciente, total y enlace", () => {
    const message = buildShareMessage({
      clinicName: "Veterinaria Huellitas",
      patientName: "Rocky",
      url: "https://x.pe/b/abc",
      totalLabel: "S/ 60.00",
    });
    expect(message).toContain("Veterinaria Huellitas");
    expect(message).toContain("Rocky");
    expect(message).toContain("S/ 60.00");
    expect(message).toContain("https://x.pe/b/abc");
  });

  it("omite el paciente cuando la boleta no lo tiene", () => {
    const message = buildShareMessage({
      clinicName: "Vet",
      patientName: null,
      url: "https://x.pe/b/abc",
      totalLabel: "S/ 10.00",
    });
    expect(message).toContain("la boleta de Vet");
    expect(message).not.toContain("null");
  });
});
