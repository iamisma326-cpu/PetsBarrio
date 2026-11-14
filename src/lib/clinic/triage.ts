/**
 * Triaje: examen por sistema con vocabulario cerrado.
 *
 * En texto libre cada técnico escribe distinto ("ojo lloroso", "lagrimeo",
 * "epífora") y el dato no se puede contar ni comparar entre visitas. Con un
 * vocabulario cerrado el veterinario lee rápido y el sistema puede decir
 * "este paciente ya tuvo pulgas las dos últimas veces".
 */

export type SistemaExamen = "eyes" | "ears" | "skin" | "mouth" | "coat";

/**
 * Hallazgos por sistema.
 *
 * Se listan en positivo (lo que se encontró), no como pares
 * normal/anormal: un campo vacío ya significa "normal", y pedir una marca
 * para lo normal obliga a llenar cinco casillas para no decir nada.
 */
export const HALLAZGOS: Record<SistemaExamen, { code: string; label: string }[]> = {
  eyes: [
    { code: "lagrimeo", label: "Lagrimeo" },
    { code: "leganas", label: "Legañas" },
    { code: "enrojecimiento", label: "Enrojecimiento" },
    { code: "secrecion", label: "Secreción" },
  ],
  ears: [
    { code: "cerumen", label: "Cerumen" },
    { code: "mal_olor", label: "Mal olor" },
    { code: "inflamados", label: "Inflamados" },
    { code: "secrecion", label: "Secreción" },
  ],
  skin: [
    { code: "alopecia", label: "Alopecia" },
    { code: "costras", label: "Costras" },
    { code: "caspa", label: "Caspa" },
    { code: "eccemas", label: "Eczemas" },
    { code: "pulgas", label: "Pulgas" },
    { code: "garrapatas", label: "Garrapatas" },
    { code: "masa", label: "Masa" },
    { code: "heridas", label: "Heridas" },
    { code: "enrojecimiento", label: "Enrojecimiento" },
  ],
  mouth: [
    { code: "sarro", label: "Sarro" },
    { code: "gingivitis", label: "Gingivitis" },
    { code: "mal_aliento", label: "Mal aliento" },
    { code: "dientes_flojos", label: "Dientes flojos" },
    { code: "sangrado", label: "Sangrado" },
  ],
  coat: [
    { code: "opaco", label: "Opaco" },
    { code: "brilloso", label: "Brilloso" },
    { code: "motoso", label: "Motoso" },
    { code: "alopecia", label: "Alopecia" },
  ],
};

export const SISTEMA_LABEL: Record<SistemaExamen, string> = {
  eyes: "Ojos",
  ears: "Oídos",
  skin: "Piel",
  mouth: "Boca",
  coat: "Pelaje",
};

export const HIDRATACION_VALUES = ["normal", "leve", "moderada", "severa"] as const;
export type Hidratacion = (typeof HIDRATACION_VALUES)[number];

export const HIDRATACION_LABEL: Record<Hidratacion, string> = {
  normal: "Normal",
  leve: "Leve (≤5%)",
  moderada: "Moderada (5–8%)",
  severa: "Severa (>8%)",
};

/** Recomendaciones del técnico: es trabajo pendiente, no diagnóstico. */
export const RECOMENDACIONES = [
  { code: "aplicar_vacuna", label: "Aplicar vacuna" },
  { code: "desparasitacion", label: "Desparasitar" },
  { code: "antipulgas", label: "Antipulgas" },
  { code: "bano_medicado", label: "Baño medicado" },
  { code: "control_anual", label: "Control anual" },
  { code: "subir_peso", label: "Subir de peso" },
  { code: "bajar_peso", label: "Bajar de peso" },
  { code: "profilaxis", label: "Profilaxis dental" },
  { code: "consulta_medica", label: "Consulta médica" },
  { code: "examenes", label: "Exámenes de laboratorio" },
] as const;

export type RecomendacionCode = (typeof RECOMENDACIONES)[number]["code"];

export const RECOMENDACIONES_CODES = RECOMENDACIONES.map((item) => item.code);

const HALLAZGOS_VALIDOS: Record<SistemaExamen, Set<string>> = {
  eyes: new Set(HALLAZGOS.eyes.map((h) => h.code)),
  ears: new Set(HALLAZGOS.ears.map((h) => h.code)),
  skin: new Set(HALLAZGOS.skin.map((h) => h.code)),
  mouth: new Set(HALLAZGOS.mouth.map((h) => h.code)),
  coat: new Set(HALLAZGOS.coat.map((h) => h.code)),
};

/**
 * Deja solo los hallazgos que existen en el catálogo.
 *
 * La base guarda JSON libre, así que sin este filtro un cliente antiguo podría
 * meter códigos que ya no existen y la interfaz los mostraría como "undefined".
 */
export function normalizarHallazgos(sistema: SistemaExamen, valores: unknown): string[] {
  if (!Array.isArray(valores)) return [];
  const validos = HALLAZGOS_VALIDOS[sistema];
  const limpios = valores.filter(
    (valor): valor is string => typeof valor === "string" && validos.has(valor),
  );
  // Se deduplica: el mismo hallazgo marcado dos veces no aporta y ensucia el
  // conteo de "cuántos pacientes con pulgas hubo".
  return Array.from(new Set(limpios));
}

export function normalizarRecomendaciones(valores: unknown): string[] {
  if (!Array.isArray(valores)) return [];
  const validos = new Set<string>(RECOMENDACIONES_CODES);
  return Array.from(
    new Set(valores.filter((valor): valor is string => typeof valor === "string" && validos.has(valor))),
  );
}

export function etiquetaHallazgo(sistema: SistemaExamen, code: string): string {
  return HALLAZGOS[sistema].find((h) => h.code === code)?.label ?? code;
}

export function etiquetaRecomendacion(code: string): string {
  return RECOMENDACIONES.find((r) => r.code === code)?.label ?? code;
}

/** Resumen legible de un examen, para la historia clínica. */
export function resumenExamen(examen: Record<string, unknown>): string {
  const partes: string[] = [];
  for (const sistema of Object.keys(HALLAZGOS) as SistemaExamen[]) {
    const hallazgos = normalizarHallazgos(sistema, examen[sistema]);
    if (hallazgos.length > 0) {
      partes.push(
        `${SISTEMA_LABEL[sistema]}: ${hallazgos.map((code) => etiquetaHallazgo(sistema, code)).join(", ")}`,
      );
    }
  }
  return partes.length === 0 ? "Sin hallazgos en el examen por sistemas." : partes.join(" · ");
}

/**
 * Valoración rápida de las constantes.
 *
 * Los rangos son amplios a propósito: marcar como alarma una temperatura de
 * 39.2 en un gato entrenaría al personal a ignorar las alarmas. Aquí solo se
 * señalan valores incompatibles con un paciente estable.
 */
export const RANGOS_TRIAJE = {
  temperatureC: { min: 37.5, max: 39.5, label: "Temperatura" },
  fcLpm: { min: 60, max: 220, label: "Frecuencia cardíaca" },
  frRpm: { min: 10, max: 60, label: "Frecuencia respiratoria" },
  tllcSegundos: { min: 1, max: 2, label: "TLLC" },
} as const;

export type ConstantesTriaje = {
  temperatureC: number | null;
  fcLpm: number | null;
  frRpm: number | null;
  tllcSegundos: number | null;
  hydration: string | null;
  painScore: number | null;
};

export type Alerta = { campo: string; mensaje: string };

export function evaluarConstantes(constantes: ConstantesTriaje): Alerta[] {
  const alertas: Alerta[] = [];

  const revisar = (
    campo: keyof typeof RANGOS_TRIAJE,
    valor: number | null,
  ) => {
    if (valor === null) return;
    const rango = RANGOS_TRIAJE[campo];
    if (valor < rango.min) {
      alertas.push({ campo, mensaje: `${rango.label} baja: ${valor}` });
    } else if (valor > rango.max) {
      alertas.push({ campo, mensaje: `${rango.label} alta: ${valor}` });
    }
  };

  revisar("temperatureC", constantes.temperatureC);
  revisar("fcLpm", constantes.fcLpm);
  revisar("frRpm", constantes.frRpm);
  revisar("tllcSegundos", constantes.tllcSegundos);

  if (constantes.hydration === "severa") {
    alertas.push({ campo: "hydration", mensaje: "Deshidratación severa: avisar al veterinario." });
  }

  // 7 de 10 es el punto donde el dolor ya cambia la conducta del paciente y
  // conviene que lo vea el veterinario antes de que pase a la consulta.
  if (constantes.painScore !== null && constantes.painScore >= 7) {
    alertas.push({ campo: "painScore", mensaje: `Dolor ${constantes.painScore}/10: prioridad.` });
  }

  return alertas;
}

/**
 * Prioridad en la cola de espera.
 *
 * Un paciente con dolor alto, deshidratación severa o temperatura fuera de
 * rango no debería esperar detrás de tres revisiones de uñas.
 */
export function prioridad(constantes: ConstantesTriaje): number {
  const alertas = evaluarConstantes(constantes);
  if (constantes.hydration === "severa") return 1;
  if (constantes.painScore !== null && constantes.painScore >= 7) return 1;
  if (alertas.length > 0) return 2;
  return 3;
}

export const PRIORIDAD_LABEL: Record<number, string> = {
  1: "Urgente",
  2: "Observación",
  3: "Normal",
};

export const TRIAJE_STATUS_VALUES = ["pendiente", "atendido", "descartado"] as const;
export type TriajeStatus = (typeof TRIAJE_STATUS_VALUES)[number];

export const TRIAJE_STATUS_LABEL: Record<TriajeStatus, string> = {
  pendiente: "Pendiente",
  atendido: "Atendido",
  descartado: "Descartado",
};
