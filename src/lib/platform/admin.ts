/**
 * Reglas del panel de administración de la plataforma.
 *
 * Vive sin acceso a datos para poder probarse: lo que puede salir mal aquí es
 * dejar entrar a quien no debe o bloquear al dueño, y ninguna de esas dos
 * cosas se detecta mirando la pantalla.
 */

/** Normaliza un email para comparar: minúsculas y sin espacios. */
export function normalizarEmail(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

/**
 * ¿Esta sesión puede administrar la plataforma?
 *
 * Se comprueba contra la lista de `platform_admins` por email y no contra un
 * flag del token: el email de la sesión lo emite Neon Auth y la lista la
 * controla el dueño del SaaS, así que revocar acceso es borrar una fila.
 */
export function esAdminDePlataforma(
  emailDeSesion: string | null | undefined,
  emailsAutorizados: string[],
): boolean {
  const actual = normalizarEmail(emailDeSesion);
  if (!actual) return false;
  return emailsAutorizados.some((autorizado) => normalizarEmail(autorizado) === actual);
}

export const CLINIC_STATUS_VALUES = ["pending", "active", "suspended"] as const;
export type ClinicStatus = (typeof CLINIC_STATUS_VALUES)[number];

export const CLINIC_STATUS_LABEL: Record<ClinicStatus, string> = {
  pending: "En revisión",
  active: "Activa",
  suspended: "Suspendida",
};

/** ¿La clínica puede operar? Solo `active` atiende pacientes. */
export function clinicaOperativa(status: string): boolean {
  return status === "active";
}

export const REQUEST_STATUS_VALUES = ["nueva", "aprobada", "rechazada"] as const;
export type RequestStatus = (typeof REQUEST_STATUS_VALUES)[number];

export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  nueva: "Nueva",
  aprobada: "Aprobada",
  rechazada: "Rechazada",
};

/**
 * Precio anual de cada plan, en soles, sin IGV.
 *
 * Se define aquí y no en la base porque la landing y el panel tienen que
 * mostrar exactamente la misma cifra; si viviera en dos sitios, un cambio
 * dejaría la web mintiendo sobre lo que se cobra.
 */
export const PLANES = [
  {
    code: "consultorio",
    nombre: "Consultorio",
    precioAnual: 890,
    precioMensual: 89,
    para: "Un veterinario que quiere dejar el papel atrás.",
    limite: "Hasta 300 mascotas",
    incluye: [
      "Historia clínica con SOAP completo",
      "Citas, triaje y sala de espera",
      "Recetas y certificados imprimibles",
      "Inventario con lotes y vencimientos",
      "Caja diaria con arqueo",
      "1 usuario",
    ],
  },
  {
    code: "clinica",
    nombre: "Clínica",
    precioAnual: 1690,
    precioMensual: 169,
    para: "El plan de la mayoría de clínicas de barrio.",
    limite: "Mascotas ilimitadas · hasta 6 usuarios",
    destacado: true,
    incluye: [
      "Todo lo del plan Consultorio",
      "Hospitalización y cirugías",
      "Laboratorio con adjuntos",
      "Grooming y hotel con avisos por WhatsApp",
      "Portal del tutor y enlaces compartibles",
      "Reportes de ingresos",
    ],
  },
  {
    code: "red",
    nombre: "Red",
    precioAnual: 2990,
    precioMensual: 299,
    para: "Varias sedes o equipos grandes.",
    limite: "Mascotas y usuarios ilimitados",
    incluye: [
      "Todo lo del plan Clínica",
      "Sedes múltiples",
      "Usuarios ilimitados",
      "Campañas y fidelización",
      "Soporte prioritario",
      "Acompañamiento en la migración de datos",
    ],
  },
] as const;

export type PlanCode = (typeof PLANES)[number]["code"];

export function planPorCodigo(code: string | null | undefined) {
  return PLANES.find((p) => p.code === code) ?? null;
}

/** Códigos válidos como texto, para validar lo que llega del formulario. */
export const PLAN_CODES = PLANES.map((p) => p.code);

export const money = (soles: number) =>
  new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN",
    maximumFractionDigits: 0,
  }).format(soles);

/**
 * Cuentas que se registraron y nunca guardaron su perfil.
 *
 * Se calcula aparte y no con un `count(*) filter` porque las dos cifras vienen
 * de tablas distintas con dueños distintos (Neon Auth y la nuestra), y aquí
 * interesa que la resta nunca dé negativo si una migración deja las tablas
 * temporalmente desalineadas.
 */
export function cuentasAbandonadas(cuentas: number, perfiles: number): number {
  return Math.max(0, cuentas - perfiles);
}

/** Porcentaje entero de cuentas con perfil completo. 0 si no hay cuentas. */
export function porcentajeConPerfil(cuentas: number, perfiles: number): number {
  if (cuentas <= 0) return 0;
  return Math.round((perfiles / cuentas) * 100);
}

/** Porcentaje entero de solicitudes aprobadas. null si no llegó ninguna. */
export function porcentajeConversion(
  total: number,
  aprobadas: number,
): number | null {
  if (total <= 0) return null;
  return Math.round((aprobadas / total) * 100);
}
