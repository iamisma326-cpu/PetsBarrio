import { describe, expect, it } from "vitest";

import {
  buildObjectKey,
  formatFileSize,
  isAllowedMimeType,
  isImageAttachment,
  MAX_ATTACHMENT_BYTES,
  safeFileExtension,
} from "./attachments-format";

describe("isAllowedMimeType", () => {
  it("acepta imágenes y PDF", () => {
    expect(isAllowedMimeType("image/jpeg")).toBe(true);
    expect(isAllowedMimeType("image/png")).toBe(true);
    expect(isAllowedMimeType("image/webp")).toBe(true);
    expect(isAllowedMimeType("application/pdf")).toBe(true);
  });

  it("rechaza ejecutables y tipos que el navegador puede ejecutar", () => {
    // El `accept` del input es solo una sugerencia: cualquiera puede saltarlo.
    expect(isAllowedMimeType("application/x-msdownload")).toBe(false);
    expect(isAllowedMimeType("text/html")).toBe(false);
    expect(isAllowedMimeType("image/svg+xml")).toBe(false);
    expect(isAllowedMimeType("")).toBe(false);
  });
});

describe("formatFileSize", () => {
  it("usa la unidad adecuada", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2 KB");
    expect(formatFileSize(5 * 1024 * 1024)).toBe("5.0 MB");
  });
});

describe("isImageAttachment", () => {
  it("distingue imagen de PDF", () => {
    expect(isImageAttachment("image/png")).toBe(true);
    expect(isImageAttachment("application/pdf")).toBe(false);
  });
});

describe("safeFileExtension", () => {
  it("extrae la extensión en minúsculas", () => {
    expect(safeFileExtension("Radiografia.PNG")).toBe("png");
    expect(safeFileExtension("analisis.pdf")).toBe("pdf");
  });

  it("cae en 'bin' cuando no hay extensión", () => {
    expect(safeFileExtension("archivo")).toBe("bin");
    expect(safeFileExtension("raro.")).toBe("bin");
  });

  it("no deja pasar intentos de salir de la carpeta", () => {
    // Un nombre como "../../otra.png" no debe aportar la ruta.
    expect(safeFileExtension("../../etc/passwd")).toBe("bin");
    expect(safeFileExtension("../../foto.png")).toBe("png");
  });
});

describe("buildObjectKey", () => {
  it("agrupa la llave por clínica y mascota", () => {
    const key = buildObjectKey({
      clinicId: "clinic-1",
      petId: "pet-9",
      fileName: "radiografia.png",
      uniqueId: "abc",
    });
    expect(key).toBe("clinics/clinic-1/patients/pet-9/abc.png");
  });

  it("ignora cualquier ruta escrita en el nombre del archivo", () => {
    const key = buildObjectKey({
      clinicId: "clinica-1",
      petId: "pet-9",
      fileName: "../../../secreto.pdf",
      uniqueId: "abc",
    });
    // La llave siempre queda dentro de la carpeta del paciente.
    expect(key.startsWith("clinics/clinica-1/patients/pet-9/")).toBe(true);
    expect(key.includes("..")).toBe(false);
  });

  it("no reutiliza llaves para archivos distintos", () => {
    const base = { clinicId: "c", petId: "p", fileName: "a.png" };
    expect(buildObjectKey({ ...base, uniqueId: "1" })).not.toBe(
      buildObjectKey({ ...base, uniqueId: "2" }),
    );
  });
});

describe("MAX_ATTACHMENT_BYTES", () => {
  it("son 10 MB", () => {
    expect(MAX_ATTACHMENT_BYTES).toBe(10485760);
  });
});
