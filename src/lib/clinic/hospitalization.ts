/**
 * Hospitalización: catálogos y cálculos clínicos, sin base de datos.
 *
 * Estas reglas se separan para poder probarlas con valores fijos. Un error de
 * cálculo aquí no es un detalle de interfaz: la presión arterial media mal
 * calculada o una deshidratación mal estimada cambian cuánto suero se le pone
 * al paciente.
 */

export const INTERNAMIENTO_ESTADO_VALUES = ["activo", "alta", "fallecido", "cancelado"] as const;
export type InternamientoEstado = (typeof INTERNAMIENTO_ESTADO_VALUES)[number];

export const INTERNAMIENTO_ESTADO_LABEL: Record<InternamientoEstado, string> = {
  activo: "Internado",
  alta: "Alta",
  fallecido: "Fallecido",
  cancelado: "Cancelado",
};

export const TIPO_FLUIDO_VALUES = ["cristaloide", "coloide", "mantenimiento", "otro"] as const;
export type TipoFluido = (typeof TIPO_FLUIDO_VALUES)[number];

export const TIPO_FLUIDO_LABEL: Record<TipoFluido, string> = {
  cristaloide: "Cristaloide",
  coloide: "Coloide",
  mantenimiento: "Mantenimiento",
  otro: "Otro",
};

export const VIA_FLUIDO_VALUES = ["iv_periferica", "iv_central", "intraosea", "oral"] as const;
export type ViaFluido = (typeof VIA_FLUIDO_VALUES)[number];

export const VIA_FLUIDO_LABEL: Record<ViaFluido, string> = {
  iv_periferica: "IV periférica",
  iv_central: "IV central",
  intraosea: "Intraósea",
  oral: "Oral",
};

export const MUCOSAS_VALUES = [
  "rosadas",
  "rosadas_palidas",
  "palidas",
  "cianoticas",
  "ictericas",
  "congestionadas",
  "hemorragicas",
] as const;
export type Mucosas = (typeof MUCOSAS_VALUES)[number];

export const MUCOSAS_LABEL: Record<Mucosas, string> = {
  rosadas: "Rosadas",
  rosadas_palidas: "Rosadas pálidas",
  palidas: "Pálidas",
  cianoticas: "Cianóticas",
  ictericas: "Ictéricas",
  congestionadas: "Congestionadas",
  hemorragicas: "Hemorrágicas",
};

export const HECES_VALUES = [
  "normal",
  "pastosa",
  "diarrea",
  "hemorragica",
  "melena",
  "ausente",
] as const;
export type Heces = (typeof HECES_VALUES)[number];

export const HECES_LABEL: Record<Heces, string> = {
  normal: "Normal",
  pastosa: "Pastosa",
  diarrea: "Diarrea",
  hemorragica: "Hemorrágica",
  melena: "Melena",
  ausente: "Sin deposición",
};

export const CONSUMO_VALUES = ["ausente", "poco", "normal", "abundante"] as const;
export type Consumo = (typeof CONSUMO_VALUES)[number];

export const CONSUMO_LABEL: Record<Consumo, string> = {
  ausente: "Ausente",
  poco: "Poco",
  normal: "Normal",
  abundante: "Abundante",
};

/** Soluciones que se usan a diario en una clínica veterinaria. */
export const SOLUCIONES_FRECUENTES = [
  "Cloruro de sodio 0.9%",
  "Ringer lactato",
  "Solución fisiológica",
  "Glucosa 5%",
  "Glucosa 10%",
  "Solución polielectrolítica",
  "Plasma",
  "Albúmina",
] as const;

/**
 * Presión arterial media.
 *
 * Fórmula estándar: PAM = (PAS + 2·PAD) / 3. La diastólica pesa doble porque
 * el corazón pasa más tiempo en diástole. Se calcula y no se guarda: si se
 * almacenara, un cambio en la sistólica dejaría la media mintiendo.
 *
 * Devuelve null si falta cualquiera de las dos, porque con una sola no se
 * puede estimar.
 */
export function presionArterialMedia(pas: number | null, pad: number | null): number | null {
  if (pas === null || pad === null) return null;
  if (pas <= 0 || pad <= 0) return null;
  // En una lectura invertida la diastólica no puede superar a la sistólica.
  if (pad > pas) return null;
  return Math.round((pas + 2 * pad) / 3);
}

/**
 * Peso en ml de fluidoterapia de mantenimiento.
 *
 * Regla práctica en veterinaria: 50 ml/kg/día para un adulto. No se aplica a
 * cachorros ni a pacientes con cardiopatía, por eso se devuelve el cálculo
 * pero la interfaz lo muestra como sugerencia, nunca lo aplica sola.
 */
export const MANTENIMIENTO_ML_KG_DIA = 50;

export function mantenimientoMlDia(pesoKg: number | null): number | null {
  if (pesoKg === null || pesoKg <= 0) return null;
  return Math.round(pesoKg * MANTENIMIENTO_ML_KG_DIA);
}

/**
 * Goteo en gotas por minuto para pasar un volumen en un tiempo dado.
 *
 * Es la cuenta que se hace a mano al colgar una bolsa y donde más se equivoca
 * uno con las prisas. Se asume equipo de 20 gotas/ml, que es el estándar.
 */
export const GOTAS_POR_ML = 20;

export function goteoGttMin(volumenMl: number | null, horas: number | null): number | null {
  if (volumenMl === null || horas === null) return null;
  if (volumenMl <= 0 || horas <= 0) return null;
  const minutos = horas * 60;
  return Math.round((volumenMl * GOTAS_POR_ML) / minutos);
}

/**
 * Días internado.
 *
 * Cuenta días calendario, no horas: una estancia que empezó ayer a las 22:00
 * y termina hoy a las 08:00 es "1 día" para efectos de facturación, lo mismo
 * que hace una clínica al cobrar la noche.
 */
export function diasInternado(ingresadoAt: string, hasta: string): number {
  const start = new Date(ingresadoAt).getTime();
  const end = new Date(hasta).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;
  return Math.max(1, Math.ceil((end - start) / 86_400_000));
}

/**
 * Valores fuera de rango que conviene resaltar.
 *
 * Los rangos son amplios a propósito: no son valores de referencia de
 * laboratorio, sino los que indican que algo va mal y hay que mirar. Marcar
 * un valor normal como alarma enseña al personal a ignorar las alarmas.
 */
export type RangoVital = {
  min: number;
  max: number;
  label: string;
  /** Valor por debajo y por encima del cual se avisa. */
  alertaMin: number;
  alertaMax: number;
};

export const RANGOS_VITALES: Record<string, RangoVital> = {
  temperaturaC: { min: 37.5, max: 39.2, label: "Temperatura", alertaMin: 36, alertaMax: 41 },
  fcLpm: { min: 60, max: 180, label: "Frec. cardíaca", alertaMin: 40, alertaMax: 240 },
  frRpm: { min: 15, max: 45, label: "Frec. respiratoria", alertaMin: 8, alertaMax: 90 },
  pas: { min: 90, max: 160, label: "Presión sistólica", alertaMin: 70, alertaMax: 200 },
  tllcSegundos: { min: 0, max: 2, label: "TLLC", alertaMin: 0, alertaMax: 3 },
};

/**
 * Si un valor está fuera del rango que se vigila.
 *
 * Devuelve `null` cuando el valor no existe, para no confundir "no se midió"
 * con "está bien".
 */
export function fueraDeRango(
  campo: keyof typeof RANGOS_VITALES,
  valor: number | null,
): boolean | null {
  if (valor === null || Number.isNaN(valor)) return null;
  const rango = RANGOS_VITALES[campo];
  if (!rango) return null;
  return valor < rango.alertaMin || valor > rango.alertaMax;
}

/** Etiqueta de Bristol: describe la consistencia sin adjetivos ambiguos. */
export const BRISTOL_LABEL: Record<number, string> = {
  1: "Bolitas duras",
  2: "Grumosa",
  3: "Con grietas",
  4: "Normal",
  5: "Pastosa",
  6: "Blanda",
  7: "Líquida",
};

/** Un paciente sin registro de constantes en este tiempo se está desatendiendo. */
export const HORAS_SIN_CONSTANTES = 8;

export function horasDesde(desde: string, hasta: string): number {
  const start = new Date(desde).getTime();
  const end = new Date(hasta).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.max(0, (end - start) / 3_600_000);
}

export function sinConstantesRecientes(
  ultimaAt: string | null,
  ahora: string,
  ingresadoAt: string,
): boolean {
  // Si todavía no hay ninguna toma, se cuenta desde el ingreso: un paciente
  // internado hace seis horas sin una sola constante ya es un aviso.
  return horasDesde(ultimaAt ?? ingresadoAt, ahora) >= HORAS_SIN_CONSTANTES;
}
