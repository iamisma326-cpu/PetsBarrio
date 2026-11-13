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
