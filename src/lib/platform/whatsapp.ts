/**
 * Mensaje de WhatsApp para una solicitud de clínica.
 *
 * Sin `server-only` a propósito: lo usa el formulario del navegador y también
 * los tests. El número vive aquí, en una sola constante, para que cambiarlo
 * no deje dos botones apuntando a teléfonos distintos.
 */

/** WhatsApp comercial de VetBarrio, en formato `wa.me` (código país + dígitos). */
export const WHATSAPP_COMERCIAL = "51917752584";

/** Número legible, para mostrar en la página. */
export const WHATSAPP_COMERCIAL_VISIBLE = "+51 917 752 584";

export type MensajeSolicitudInput = {
  clinicName: string;
  contactName: string;
  email: string;
  phone: string;
  city?: string | null;
  staffCount?: number | null;
  planInterest?: string | null;
  message?: string | null;
};

/**
 * Arma el texto que se abre en WhatsApp.
 *
 * Se escriben las etiquetas y no solo los valores porque el mensaje llega a un
 * chat donde el número aparece sin contexto: sin "Clínica:" delante, el
 * receptor no sabe qué está leyendo.
 */
export function mensajeSolicitudClinica(input: MensajeSolicitudInput): string {
  const lineas = [
    `Hola, quiero el sistema para mi clínica veterinaria.`,
    ``,
    `Clínica: ${input.clinicName}`,
    `Contacto: ${input.contactName}`,
    `Correo: ${input.email}`,
    `Teléfono: ${input.phone}`,
  ];

  if (input.city?.trim()) lineas.push(`Ciudad: ${input.city.trim()}`);
  if (typeof input.staffCount === "number") {
    lineas.push(`Veterinarios: ${input.staffCount}`);
  }
  if (input.planInterest?.trim()) {
    lineas.push(`Plan de interés: ${input.planInterest.trim()}`);
  }
  if (input.message?.trim()) {
    lineas.push(``, input.message.trim());
  }

  return lineas.join("\n");
}

/** URL de `wa.me` con el mensaje ya codificado. */
export function whatsappUrl(texto: string, numero = WHATSAPP_COMERCIAL): string {
  return `https://wa.me/${numero.replace(/\D/g, "")}?text=${encodeURIComponent(texto)}`;
}

/** Atajo para el botón de la página: arma el mensaje y devuelve la URL. */
export function whatsappSolicitud(input: MensajeSolicitudInput): string {
  return whatsappUrl(mensajeSolicitudClinica(input));
}
