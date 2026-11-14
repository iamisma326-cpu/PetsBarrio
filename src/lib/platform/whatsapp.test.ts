import { describe, expect, it } from "vitest";

import {
  WHATSAPP_COMERCIAL,
  mensajeSolicitudClinica,
  whatsappUrl,
} from "./whatsapp";

describe("WHATSAPP_COMERCIAL", () => {
  it("tiene solo dígitos y código de país", () => {
    expect(WHATSAPP_COMERCIAL).toMatch(/^\d+$/);
    expect(WHATSAPP_COMERCIAL.startsWith("51")).toBe(true);
    expect(WHATSAPP_COMERCIAL).toBe("51917752584");
  });
});

describe("mensajeSolicitudClinica", () => {
  const base = {
    clinicName: "Veterinaria San Martín",
    contactName: "Ana Ramírez",
    email: "ana@vet.pe",
    phone: "999888777",
  };

  it("incluye los datos mínimos con su etiqueta", () => {
    const texto = mensajeSolicitudClinica(base);
    expect(texto).toContain("Clínica: Veterinaria San Martín");
    expect(texto).toContain("Contacto: Ana Ramírez");
    expect(texto).toContain("Correo: ana@vet.pe");
    expect(texto).toContain("Teléfono: 999888777");
  });

  it("no añade líneas de campos vacíos", () => {
    const texto = mensajeSolicitudClinica({ ...base, city: "  ", message: null });
    expect(texto).not.toContain("Ciudad:");
    expect(texto).not.toContain("Veterinarios:");
    expect(texto).not.toContain("Plan de interés:");
  });

  it("añade los campos opcionales cuando vienen", () => {
    const texto = mensajeSolicitudClinica({
      ...base,
      city: "Arequipa",
      staffCount: 4,
      planInterest: "Clínica",
      message: "Somos dos sedes.",
    });
    expect(texto).toContain("Ciudad: Arequipa");
    expect(texto).toContain("Veterinarios: 4");
    expect(texto).toContain("Plan de interés: Clínica");
    expect(texto).toContain("Somos dos sedes.");
  });

  it("acepta cero veterinarios sin tratarlo como vacío", () => {
    expect(mensajeSolicitudClinica({ ...base, staffCount: 0 })).toContain("Veterinarios: 0");
  });
});

describe("whatsappUrl", () => {
  it("apunta a wa.me con el número y el texto codificado", () => {
    const url = whatsappUrl("Hola ñ & más", "51917752584");
    expect(url.startsWith("https://wa.me/51917752584?text=")).toBe(true);
    // Los caracteres problemáticos tienen que ir codificados o el enlace se
    // corta justo donde empieza el mensaje.
    expect(url).not.toContain(" ");
    expect(url).not.toContain("&más");
    expect(decodeURIComponent(url.split("text=")[1])).toBe("Hola ñ & más");
  });

  it("limpia el formato del número", () => {
    expect(whatsappUrl("x", "+51 917 752 584")).toContain("wa.me/51917752584");
  });

  it("usa el número comercial por defecto", () => {
    expect(whatsappUrl("x")).toContain(`wa.me/${WHATSAPP_COMERCIAL}`);
  });
});
