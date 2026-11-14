/**
 * Lógica pura de las campañas de WhatsApp.
 *
 * Separada de `operations-server.ts` a propósito: así se puede probar sin
 * `server-only` ni base de datos, que es donde se escapaban los errores de
 * estado (enviar dos veces, pausar una campaña terminada, contar mal el avance).
 *
 * Una campaña no manda mensajes sola. WhatsApp no se automatiza desde el
 * servidor: la clínica abre el enlace de cada destinatario y confirma que lo
 * envió. Esto es deliberado — mandar mensajes masivos sin que nadie los mire es
 * la forma más rápida de que WhatsApp banee el número de la clínica.
 */

export type EstadoCampania = "borrador" | "en_curso" | "pausada" | "terminada" | "cancelada";
export type EstadoDestinatario = "pendiente" | "enviado" | "fallido" | "omitido";

export type DestinatarioCampania = {
  id: string;
  petName: string | null;
  recipientName: string | null;
  phone: string | null;
  status: EstadoDestinatario;
  sentAt: string | Date | null;
  error: string | null;
};

/** Acciones que la pantalla puede ofrecer para una campaña, según su estado. */
export type AccionCampania = "enviar" | "pausar" | "reanudar" | "cancelar";

/**
 * Deja el teléfono en el formato que entiende `wa.me`: solo dígitos.
 *
 * Se acepta lo que la gente escribe de verdad —"+51 987 654 321", "(01) 234-5678"—
 * porque pedirle al recepcionista que normalice a mano es pedirle que se
 * equivoque.
 */
export function normalizarTelefono(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digitos = raw.replace(/\D/g, "");
  // Un número de WhatsApp tiene al menos 8 dígitos; con menos es un teléfono
  // fijo local o un error de tipeo, y wa.me abre una pestaña rota.
  if (digitos.length < 8 || digitos.length > 15) return null;
  return digitos;
}

/**
 * Sustituye las variables del mensaje.
 *
 * Las variables se escriben con llaves dobles y sin acentos en el nombre
 * (`{{nombre}}`, `{{mascota}}`) a propósito: quien escribe la plantilla no
 * debería tener que acordarse de si lleva tilde.
 */
export function renderMensaje(
  plantilla: string,
  datos: { recipientName?: string | null; petName?: string | null; clinicName?: string | null },
): string {
  return plantilla
    .replace(/\{\{\s*nombre\s*\}\}/gi, datos.recipientName?.trim() || "tutor")
    .replace(/\{\{\s*mascota\s*\}\}/gi, datos.petName?.trim() || "tu mascota")
    .replace(/\{\{\s*clinica\s*\}\}/gi, datos.clinicName?.trim() || "la clínica");
}

/** Cuenta el avance real. `omitido` no cuenta como enviado ni como pendiente. */
export function resumenCampania(destinatarios: DestinatarioCampania[]): {
  total: number;
  enviados: number;
  pendientes: number;
  fallidos: number;
  omitidos: number;
  porcentaje: number;
} {
  const total = destinatarios.length;
  const enviados = destinatarios.filter((d) => d.status === "enviado").length;
  const pendientes = destinatarios.filter((d) => d.status === "pendiente").length;
  const fallidos = destinatarios.filter((d) => d.status === "fallido").length;
  const omitidos = destinatarios.filter((d) => d.status === "omitido").length;

  // El porcentaje se calcula sobre los que de verdad se pueden enviar: contar
  // los omitidos haría que una campaña nunca llegue al 100% aunque se haya
  // escrito a todo el mundo.
  const enviables = total - omitidos;
  const porcentaje = enviables === 0 ? 0 : Math.round((enviados / enviables) * 100);

  return { total, enviados, pendientes, fallidos, omitidos, porcentaje };
}

/**
 * Qué se puede hacer con una campaña en su estado actual.
 *
 * Se devuelve la lista y no un booleano por acción porque la pantalla necesita
 * pintar los botones que existen, no preguntar uno por uno.
 */
export function accionesDisponibles(estado: EstadoCampania, resumen: { pendientes: number }): AccionCampania[] {
  switch (estado) {
    case "borrador":
      return resumen.pendientes > 0 ? ["enviar", "cancelar"] : ["cancelar"];
    case "en_curso":
      return ["pausar", "cancelar"];
    case "pausada":
      // Reanudar solo tiene sentido si queda alguien por escribir.
      return resumen.pendientes > 0 ? ["reanudar", "cancelar"] : ["cancelar"];
    case "terminada":
    case "cancelada":
      // Ni terminada ni cancelada se reabren: reabrir una campaña ya enviada
      // reescribiría a gente que ya recibió el mensaje.
      return [];
    default:
      return [];
  }
}

/**
 * Estado al que se pasa tras una acción, o `null` si la acción no aplica.
 *
 * La base tiene un CHECK con estos estados; devolver `null` en vez de dejar
 * pasar el cambio evita que el usuario vea una excepción de Postgres.
 */
export function siguienteEstado(
  estado: EstadoCampania,
  accion: AccionCampania,
  resumen: { pendientes: number },
): EstadoCampania | null {
  const permitidas = accionesDisponibles(estado, resumen);
  if (!permitidas.includes(accion)) return null;

  switch (accion) {
    case "enviar":
    case "reanudar":
      return "en_curso";
    case "pausar":
      return "pausada";
    case "cancelar":
      return "cancelada";
    default:
      return null;
  }
}

/**
 * ¿La campaña ya se terminó sola?
 *
 * Una campaña en curso sin pendientes ni fallidos ya no tiene nada que hacer:
 * dejarla en `en_curso` haría que el panel la mostrara como activa para
 * siempre.
 */
export function debeTerminar(resumen: { pendientes: number; fallidos: number }): boolean {
  return resumen.pendientes === 0 && resumen.fallidos === 0;
}

/** URL de WhatsApp para un destinatario, o `null` si no tiene teléfono válido. */
export function urlWhatsapp(phone: string | null, mensaje: string): string | null {
  const numero = normalizarTelefono(phone);
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

/**
 * Por qué un destinatario no se puede enviar, en palabras del recepcionista.
 *
 * Se devuelve el motivo y no `false` porque el panel tiene que explicar por qué
 * el botón está deshabilitado; un botón gris sin explicación se lee como error.
 */
export function motivoNoEnviable(destinatario: DestinatarioCampania): string | null {
  if (destinatario.status === "enviado") return "Ya se le escribió.";
  if (destinatario.status === "omitido") return "No tiene teléfono registrado.";
  if (destinatario.status === "fallido" && destinatario.error) return destinatario.error;
  if (!normalizarTelefono(destinatario.phone)) return "El teléfono no parece válido.";
  return null;
}

/** Primer destinatario pendiente con teléfono válido: el "siguiente" del panel. */
export function siguientePendiente(destinatarios: DestinatarioCampania[]): DestinatarioCampania | null {
  return (
    destinatarios.find((d) => d.status === "pendiente" && normalizarTelefono(d.phone) !== null) ?? null
  );
}

/** Texto que se copia al portapapeles para mandar la campaña por WhatsApp Web. */
export function mensajeParaCopiar(mensaje: string): string {
  return mensaje.trim();
}
