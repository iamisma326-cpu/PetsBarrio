/**
 * Código de historia clínica.
 *
 * Es lo que se pide en el mostrador ("HC-000123") y hoy no existe: hay que
 * buscar al paciente por nombre, y con dos "Rocky" eso termina en la ficha
 * equivocada.
 */

const PREFIJO = "HC-";

/**
 * Formatea un número en código.
 *
 * Seis dígitos con ceros a la izquierda: el código se dicta por teléfono y por
 * eso no lleva año ni letras. Un contador global monótono es más simple que
 * uno por sede, y con seis dígitos hay sitio para un millón de pacientes.
 */
export function formatRecordCode(numero: number): string | null {
  if (!Number.isInteger(numero) || numero <= 0 || numero > 999_999) return null;
  return `${PREFIJO}${String(numero).padStart(6, "0")}`;
}

/** Extrae el número de un código, o null si no lo es. */
export function parseRecordCode(code: string): number | null {
  const limpio = code.trim().toUpperCase();
  if (!limpio.startsWith(PREFIJO)) return null;
  const resto = limpio.slice(PREFIJO.length);
  if (!/^\d{1,6}$/.test(resto)) return null;
  const numero = Number(resto);
  return numero > 0 ? numero : null;
}

/**
 * Siguiente número a partir del último código usado.
 *
 * Se toma el máximo y no el conteo: si se borra una mascota, el conteo se
 * repetiría y dos pacientes quedarían con el mismo código, que es el mismo
 * problema que el código venía a resolver.
 */
export function siguienteNumero(codigos: string[]): number {
  let maximo = 0;
  for (const codigo of codigos) {
    const numero = parseRecordCode(codigo);
    if (numero !== null && numero > maximo) maximo = numero;
  }
  return maximo + 1;
}

export function etiquetaRecordCode(code: string | null): string {
  return code ?? "Sin código";
}
