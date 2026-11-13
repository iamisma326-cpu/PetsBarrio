import { describe, expect, it } from "vitest";

import { createAttachmentSchema } from "./attachments";

const valid = {
  clinicalEntryId: "11111111-1111-4111-8111-111111111111",
  objectKey: "clinics/c/patients/p/a.png",
  fileName: "radiografia.png",
  mimeType: "image/png",
  sizeBytes: 2048,
  kind: "radiografia" as const,
};

describe("createAttachmentSchema", () => {
  it("acepta un adjunto correcto", () => {
    expect(createAttachmentSchema.safeParse(valid).success).toBe(true);
  });

  it("exige indicar la atención a la que pertenece", () => {
    const result = createAttachmentSchema.safeParse({ ...valid, clinicalEntryId: "no-uuid" });
    expect(result.success).toBe(false);
  });

  it("rechaza tipos que no son imagen ni PDF", () => {
    const result = createAttachmentSchema.safeParse({ ...valid, mimeType: "application/x-msdownload" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain("JPG");
  });

  it("rechaza archivos de más de 10 MB con mensaje en español", () => {
    const result = createAttachmentSchema.safeParse({ ...valid, sizeBytes: 20 * 1024 * 1024 });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain("10 MB");
  });

  it("rechaza un archivo vacío", () => {
    expect(createAttachmentSchema.safeParse({ ...valid, sizeBytes: 0 }).success).toBe(false);
  });

  it("rechaza un tipo de adjunto desconocido", () => {
    expect(createAttachmentSchema.safeParse({ ...valid, kind: "malware" }).success).toBe(false);
  });

  it("acepta una leyenda opcional y la recorta", () => {
    const result = createAttachmentSchema.safeParse({ ...valid, caption: "  tórax lateral  " });
    expect(result.success).toBe(true);
    expect(result.data?.caption).toBe("tórax lateral");
  });
});
