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
