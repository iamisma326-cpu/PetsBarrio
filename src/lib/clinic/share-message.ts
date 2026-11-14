/**
 * Texto del mensaje de WhatsApp.
 *
 * Vive en su propio archivo, sin `node:crypto`, porque lo usan el servidor y
 * el componente de caja: el mismo texto tiene que salir desde los dos lados.
 */
export function buildShareMessage(input: {
  clinicName: string;
  patientName: string | null;
  url: string;
  totalLabel: string;
}): string {
  const pet = input.patientName ? ` de ${input.patientName}` : "";
  return (
    `Hola, te compartimos la boleta${pet} de ${input.clinicName} por ${input.totalLabel}. ` +
    `Puedes verla o descargarla aquí: ${input.url}`
  );
}

/**
 * Texto del mensaje al enviar una receta.
 *
 * No menciona importes ni diagnóstico: el mensaje pasa por WhatsApp y puede
 * leerlo cualquiera que mire el teléfono. Solo dice de qué mascota es y de
 * qué clínica viene.
 */
export function buildPrescriptionShareMessage(input: {
  clinicName: string;
  patientName: string | null;
  medicationSummary: string | null;
  url: string;
}): string {
  const pet = input.patientName ? ` de ${input.patientName}` : "";
  const meds = input.medicationSummary ? ` (${input.medicationSummary})` : "";
  return (
    `Hola, te compartimos la receta${pet} de ${input.clinicName}${meds}. ` +
    `Puedes verla o descargarla aquí: ${input.url}`
  );
}

/**
 * Mensaje para enviar resultados de laboratorio.
 *
 * No se manda el resultado en el cuerpo del WhatsApp: un hemograma con veinte
 * valores en un chat se lee mal y el tutor pierde el PDF. Se le avisa que ya
 * están listos y se le da el enlace.
 */
export function buildLabResultMessage(input: {
  clinicName: string;
  patientName: string | null;
  examSummary: string;
}): string {
  const pet = input.patientName ? ` de ${input.patientName}` : "";
  return (
    `Hola, los resultados de laboratorio${pet} ya están listos en ${input.clinicName}. ` +
    `Exámenes: ${input.examSummary}. Escríbenos para coordinar la entrega.`
  );
}

/** Avisos al tutor sobre una estancia de grooming o hotel. */
export const STAY_NOTICE_KINDS = [
  "confirmada",
  "en_proceso",
  "lista",
  "cancelada",
] as const;

export type StayNoticeKind = (typeof STAY_NOTICE_KINDS)[number];

/**
 * Mensaje que se envía al tutor según el momento de la estancia.
 *
 * Se redacta por momento y no por estado a propósito: "en_proceso" significa
 * cosas distintas en grooming ("ya empezamos el baño") y en hotel ("la mascota
 * ya está con nosotros"), y el tutor debe leer lo que corresponde a su caso.
 */
export function buildStayMessage(input: {
  clinicName: string;
  petName: string;
  kind: "grooming" | "hotel";
  notice: StayNoticeKind;
}): string {
  const servicio = input.kind === "grooming" ? "el grooming" : "la estadía";

  switch (input.notice) {
    case "confirmada":
      return `Hola, confirmamos ${servicio} de ${input.petName} en ${input.clinicName}. Cualquier cambio, escríbenos por aquí.`;
    case "en_proceso":
      return input.kind === "grooming"
        ? `Hola, ${input.petName} ya está en proceso de grooming en ${input.clinicName}. Te avisamos cuando esté listo.`
        : `Hola, ${input.petName} ya está con nosotros en ${input.clinicName}. Te avisamos cualquier novedad.`;
    case "lista":
      return input.kind === "grooming"
        ? `Hola, ${input.petName} ya está listo en ${input.clinicName}. Puedes pasar a recogerlo cuando gustes.`
        : `Hola, ${input.petName} ya puede ser recogido en ${input.clinicName}. Te esperamos.`;
    case "cancelada":
      return `Hola, ${servicio} de ${input.petName} en ${input.clinicName} quedó cancelado. Escríbenos para reprogramar.`;
  }
}
