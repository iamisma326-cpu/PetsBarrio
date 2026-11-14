/**
 * Lectura del SOAP de una atención.
 *
 * La historia clínica pasó de ser un `body` de texto libre a cuatro apartados
 * (subjetivo, objetivo, análisis, plan). Pero las fichas antiguas siguen ahí
 * con el contenido en `body`, `diagnosis` y `treatment`, y la migración no
 * siempre pudo repartirlo.
 *
 * Esta capa resuelve la lectura: dada una atención, devuelve qué apartados
 * tienen contenido y con qué texto. Con eso la ficha pinta solo lo que existe
 * y el PDF no imprime títulos de apartados vacíos.
 *
 * Es puro a propósito: el respaldo (`assessment` vacío → `diagnosis`) es
 * exactamente el tipo de regla que se rompe en silencio y hay que poder
 * comprobar sin base de datos.
 */

export type SoapKey = "subjective" | "objective" | "assessment" | "plan";

export type SoapEntry = {
  subjective?: string | null;
  objective?: string | null;
  assessment?: string | null;
  planNotes?: string | null;
  /** Campos anteriores al SOAP: solo se usan como respaldo. */
  diagnosis?: string | null;
  treatment?: string | null;
};

export type SoapSection = {
  key: SoapKey;
  /** Etiqueta para pantalla e impresión. */
  label: string;
  value: string;
  /**
   * El texto no estaba en su apartado y viene del campo antiguo.
   *
   * Se marca para que la ficha pueda mostrarlo como "heredado" y no hacer
   * creer que el veterinario lo escribió en el sitio correcto.
   */
  legacy: boolean;
};

/** Nombre de cada apartado. En el orden en que se lee una consulta. */
export const SOAP_LABELS: Record<SoapKey, string> = {
  subjective: "Subjetivo",
  objective: "Objetivo",
  assessment: "Análisis",
  plan: "Plan",
};

function clean(value: string | null | undefined): string {
  return value?.trim() ?? "";
}

/**
 * Apartados que tienen algo que mostrar, en orden SOAP.
 *
 * Un apartado con solo espacios no cuenta como relleno: se escribió un espacio
 * y se borró el texto, y pintarlo daría la impresión de una consulta completa.
 */
export function soapSections(entry: SoapEntry): SoapSection[] {
  const sections: SoapSection[] = [];

  const push = (key: SoapKey, value: string, legacy: boolean) => {
    if (value) sections.push({ key, label: SOAP_LABELS[key], value, legacy });
  };

  push("subjective", clean(entry.subjective), false);
  push("objective", clean(entry.objective), false);

  // Análisis: si el apartado nuevo está vacío se lee el diagnóstico antiguo.
  // Nunca los dos: repetir el mismo texto dos veces se lee como dos hallazgos.
  const assessment = clean(entry.assessment);
  if (assessment) {
    push("assessment", assessment, false);
  } else {
    push("assessment", clean(entry.diagnosis), true);
  }

  const plan = clean(entry.planNotes);
  if (plan) {
    push("plan", plan, false);
  } else {
    push("plan", clean(entry.treatment), true);
  }

  return sections;
}

/**
 * ¿La atención tiene SOAP propio, escrito en los apartados nuevos?
 *
 * Sirve para distinguir una ficha moderna de una heredada sin que la ficha
 * tenga que comparar cuatro campos a mano.
 */
export function hasSoap(entry: SoapEntry): boolean {
  return Boolean(
    clean(entry.subjective) || clean(entry.objective) || clean(entry.assessment) || clean(entry.planNotes),
  );
}
