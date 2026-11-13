import { describe, expect, it } from "vitest";

import {
  digitsOnly,
  formatPhone,
  inferPhoneKind,
  normalizePhone,
  phoneToTelHref,
  phoneToWhatsAppHref,
} from "./phone";

describe("digitsOnly", () => {
  it("elimina todo lo que no sea dígito", () => {
    expect(digitsOnly("+51 987-654-321")).toBe("51987654321");
    expect(digitsOnly("(01) 456 7890")).toBe("014567890");
  });
});

describe("inferPhoneKind", () => {
  it("reconoce un celular peruano", () => {
    expect(inferPhoneKind("987654321")).toBe("mobile");
  });

  it("reconoce un fijo peruano", () => {
    expect(inferPhoneKind("4567890")).toBe("landline");
  });

  it("rechaza un número peruano de longitud incorrecta", () => {
    expect(inferPhoneKind("12345")).toBeNull();
  });

  it("acepta longitudes razonables para otros países", () => {
    expect(inferPhoneKind("912345678", "56")).toBe("mobile");
  });
});

describe("normalizePhone", () => {
  it("separa el código de país de un celular con +51", () => {
    expect(normalizePhone("+51 987 654 321")).toEqual({
      countryCode: "51",
      national: "987654321",
      kind: "mobile",
    });
  });

  it("asume Perú cuando no hay código de país", () => {
    expect(normalizePhone("987654321")).toEqual({
      countryCode: "51",
      national: "987654321",
      kind: "mobile",
    });
  });

  it("conserva el cero inicial de un fijo de Lima", () => {
    const result = normalizePhone("(01) 456 7890");
    expect(result?.national).toBe("014567890");
    expect(result?.kind).toBe("landline");
  });

  it("devuelve null si es demasiado corto", () => {
    expect(normalizePhone("123")).toBeNull();
  });

  it("devuelve null si no es un número peruano válido", () => {
    expect(normalizePhone("12345")).toBeNull();
  });
});

describe("formatPhone", () => {
  it("formatea un celular", () => {
    expect(formatPhone("51", "987654321", "mobile")).toBe("+51 987 654 321");
  });

  it("formatea un fijo de Lima con código de área", () => {
    expect(formatPhone("51", "014567890", "landline")).toBe("(01) 456 7890");
  });

  it("devuelve cadena vacía sin número", () => {
    expect(formatPhone("51", null)).toBe("");
  });
});

describe("enlaces de teléfono", () => {
  it("compone un tel: listo para marcar", () => {
    expect(phoneToTelHref("51", "987654321")).toBe("tel:+51987654321");
  });

  it("compone un enlace de WhatsApp", () => {
    expect(phoneToWhatsAppHref("51", "987 654 321")).toBe("https://wa.me/51987654321");
  });

  it("devuelve vacío si no hay número", () => {
    expect(phoneToTelHref("51", null)).toBe("");
    expect(phoneToWhatsAppHref("51", undefined)).toBe("");
  });
});
