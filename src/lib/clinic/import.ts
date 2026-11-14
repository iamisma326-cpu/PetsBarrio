/**
 * Importación de pacientes y tutores desde un archivo de Excel.
 *
 * El flujo es de dos pasos porque importar a ciegas es como operar sin ver:
 *   1. `prepararImportacion` — lee el archivo, valida fila por fila, detecta
 *      duplicados contra la clínica y devuelve un reporte. No escribe nada.
 *   2. `ejecutarImportacion` — con el reporte aprobado por el usuario,
 *      inserta en una sola transacción.
 *
 * El mapeo de celdas vive en `import-format.ts` (puro, con pruebas); aquí
 * vive lo que toca la base de datos.
 */

import * as XLSX from "xlsx";
import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/db/client";
import { clinicOwners, clinicPatients, people, petBreeds, pets, species } from "@/db/schema";
import { normalizePersonName } from "@/lib/identity/names";
import { normalizePhone } from "@/lib/identity/phone";
import {
  digitosTelefono,
  ENCABEZADOS_PACIENTES,
  ENCABEZADOS_TUTORES,
  HOJA_PACIENTES,
  HOJA_TUTORES,
  MAX_FILAS,
  mapearEspecie,
  mapearTipoDocumento,
  mapearTipoTelefono,
  normalizarEncabezado,
  parsearFecha,
  parsearPeso,
  parsearSexo,
  parsearSiNo,
  sinAcentos,
  texto,
  type Celda,
  type ErrorFila,
} from "./import-format";

export const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

// ---------------------------------------------------------------------------
// Filas crudas
// ---------------------------------------------------------------------------

type FilasCrudas = Record<string, Celda>[];

/** Lee el libro y devuelve las filas de cada hoja como objetos encabezado→celda. */
function leerHoja(libro: XLSX.WorkBook, hoja: string): FilasCrudas {
  const ref = libro.SheetNames.find((n) => normalizarEncabezado(n) === normalizarEncabezado(hoja));
  if (!ref) return [];
  return XLSX.utils.sheet_to_json<Record<string, Celda>>(libro.Sheets[ref], {
    defval: null,
    raw: true,
  });
}

export function leerLibro(
  buffer: Buffer,
): { tutores: FilasCrudas; pacientes: FilasCrudas; hojaFaltante: string | null } {
  const libro = XLSX.read(buffer, { cellDates: true });
  const tutores = leerHoja(libro, HOJA_TUTORES);
  const pacientes = leerHoja(libro, HOJA_PACIENTES);
  const tiene = (n: string) => libro.SheetNames.some((x) => normalizarEncabezado(x) === normalizarEncabezado(n));
  const hojaFaltante = !tiene(HOJA_TUTORES) ? HOJA_TUTORES : !tiene(HOJA_PACIENTES) ? HOJA_PACIENTES : null;
  return { tutores, pacientes, hojaFaltante };
}

// ---------------------------------------------------------------------------
// Validación de tutores
// ---------------------------------------------------------------------------

export type TutorImportado = {
  fila: number;
  trato: string | null;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  tipoDocumento: string | null;
  numeroDocumento: string | null;
  telefono: string | null; // nacional, solo dígitos
  tipoTelefono: string | null;
  email: string | null;
  direccion: string | null;
  distrito: string | null;
  ciudad: string | null;
  notas: string | null;
};

/**
 * Valida las filas de la hoja Tutores.
 *
 * `telefono` es opcional a propósito: una clínica puede tener al paciente de
 * un tutor sin celular en su Excel, y rechazar la fila entera por eso sería
 * perder la historia. Si viene, tiene que ser un teléfono válido.
 */
export function validarTutores(filas: FilasCrudas): { tutores: TutorImportado[]; errores: ErrorFila[] } {
  const tutores: TutorImportado[] = [];
  const errores: ErrorFila[] = [];

  if (filas.length > MAX_FILAS) {
    errores.push({ fila: 0, columna: "", mensaje: `La hoja tiene ${filas.length} filas; el máximo es ${MAX_FILAS}.` });
    return { tutores, errores };
  }

  filas.forEach((cruda, i) => {
    const fila = i + 2; // la fila 1 son encabezados
    const celda = (claves: string[]): Celda => {
      const normalizados = Object.fromEntries(Object.entries(cruda).map(([k, v]) => [normalizarEncabezado(k), v]));
      for (const clave of claves) {
        const v = normalizados[clave];
        if (v != null && v !== "") return v;
      }
      return null;
    };

    const nombres = texto(celda(["nombres", "nombres completos", "nombres y apellidos", "nombre"]));
    const paterno = texto(celda(["apellido paterno", "ap paterno"]));
    const materno = texto(celda(["apellido materno", "ap materno"]));
    if (!nombres || !paterno || !materno) {
      errores.push({
        fila,
        columna: "Nombres / Apellidos",
        mensaje: "Faltan los nombres o alguno de los dos apellidos del tutor.",
      });
      return;
    }
    if (nombres.length > 120 || paterno.length > 60) {
      errores.push({ fila, columna: "Nombres", mensaje: "El nombre es demasiado largo." });
      return;
    }

    const tipoDocCrudo = celda(["tipo de documento", "tipo documento", "tipo de doc", "documento tipo"]);
    let tipoDocumento: string | null = null;
    let numeroDocumento: string | null = null;
    if (tipoDocCrudo != null) {
      const mapeo = mapearTipoDocumento(tipoDocCrudo);
      if (mapeo.error) {
        errores.push({ fila, columna: "Tipo de documento", mensaje: mapeo.error });
        return;
      }
      tipoDocumento = mapeo.tipo;
      numeroDocumento = texto(celda(["numero de documento", "número de documento", "numero documento", "n documento", "documento", "dni"])) || null;
      if (numeroDocumento && numeroDocumento.length > 16) {
        errores.push({ fila, columna: "Número de documento", mensaje: "El número de documento es demasiado largo (máximo 16)." });
        return;
      }
      if (tipoDocumento && !numeroDocumento) {
        errores.push({ fila, columna: "Número de documento", mensaje: "Indicaste el tipo de documento pero no el número." });
        return;
      }
    }

    let telefono: string | null = null;
    let kindAutomatico: string | null = null;
    const telefonoCrudo = celda(["telefono", "teléfono", "celular", "telefono celular", "telefono de contacto"]);
    if (telefonoCrudo != null) {
      const parseado = normalizePhone(texto(telefonoCrudo));
      if (!parseado) {
        errores.push({
          fila,
          columna: "Teléfono",
          mensaje: "El teléfono no parece válido. Usa un celular de 9 dígitos (ej. 987654321).",
        });
        return;
      }
      telefono = parseado.national;
      // La base exige phone_kind cuando hay teléfono (clinic_owners_phone_pair_consistent);
      // el alta manual usa el que deduce normalizePhone. Mismo default aquí.
      kindAutomatico = parseado.kind;
    }

    let tipoTelefono: string | null = null;
    const tipoTelCrudo = celda(["tipo de telefono", "tipo telefono"]);
    if (tipoTelCrudo != null) {
      const mapeo = mapearTipoTelefono(tipoTelCrudo);
      if (mapeo.error) {
        errores.push({ fila, columna: "Tipo de teléfono", mensaje: mapeo.error });
        return;
      }
      tipoTelefono = mapeo.tipo;
    }

    const email = texto(celda(["correo", "email", "e-mail", "correo electronico"]));
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errores.push({ fila, columna: "Correo", mensaje: "El correo no parece válido." });
      return;
    }

    tutores.push({
      fila,
      trato: texto(celda(["trato", "titulo", "título"])) || null,
      nombres,
      apellidoPaterno: paterno,
      apellidoMaterno: materno,
      tipoDocumento,
      numeroDocumento,
      telefono,
      tipoTelefono: tipoTelefono ?? kindAutomatico,
      email: email || null,
      direccion: texto(celda(["direccion", "dirección"])) || null,
      distrito: texto(celda(["distrito"])) || null,
      ciudad: texto(celda(["ciudad"])) || null,
      notas: texto(celda(["notas", "observaciones"])) || null,
    });
  });

  return { tutores, errores };
}

// ---------------------------------------------------------------------------
// Validación de pacientes
// ---------------------------------------------------------------------------

export type PacienteImportado = {
  fila: number;
  nombre: string;
  especie: "dog" | "cat" | "other";
  raza: string | null;
  birthDate: string | null;
  birthYear: number | null;
  peso: number | null;
  sexo: "male" | "female" | "unknown" | null;
  esterilizado: boolean | null;
  microchip: string | null;
  color: string | null;
  alergias: string | null;
  condiciones: string | null;
  notas: string | null;
  /** Teléfono del tutor (solo dígitos): cómo se enlaza con la hoja Tutores. */
  telefonoTutor: string | null;
  numeroHistoria: string | null;
};

/**
 * Valida las filas de la hoja Pacientes.
 *
 * Cada mascota se enlaza a su tutor por el teléfono del tutor: es el campo
 * que la clínica siempre tiene a mano y el que ya es único dentro de la
 * clínica. El teléfono puede apuntar a un tutor de esta misma importación o
 * a uno que ya exista en la clínica.
 */
export function validarPacientes(
  filas: FilasCrudas,
  tutoresValidos: TutorImportado[],
  especiesValidas: Set<string>,
  razasPorEspecie: Map<string, Map<string, string>>,
): { pacientes: PacienteImportado[]; errores: ErrorFila[] } {
  const pacientes: PacienteImportado[] = [];
  const errores: ErrorFila[] = [];

  if (filas.length > MAX_FILAS) {
    errores.push({ fila: 0, columna: "", mensaje: `La hoja tiene ${filas.length} filas; el máximo es ${MAX_FILAS}.` });
    return { pacientes, errores };
  }

  // Teléfonos conocidos: los de esta importación + los de tutores ya creados.
  const telefonosImport = new Set(tutoresValidos.map((t) => t.telefono).filter((t): t is string => !!t));

  filas.forEach((cruda, i) => {
    const fila = i + 2;
    const celda = (claves: string[]): Celda => {
      const normalizados = Object.fromEntries(Object.entries(cruda).map(([k, v]) => [normalizarEncabezado(k), v]));
      for (const clave of claves) {
        const v = normalizados[clave];
        if (v != null && v !== "") return v;
      }
      return null;
    };

    const nombre = texto(celda(["nombre de la mascota", "nombre mascota", "nombre de mascota", "nombre"]));
    if (!nombre || nombre.length < 2 || nombre.length > 80) {
      errores.push({ fila, columna: "Nombre de la mascota", mensaje: "El nombre de la mascota es obligatorio (2 a 80 letras)." });
      return;
    }

    const especieMapeo = mapearEspecie(celda(["especie"]));
    if (especieMapeo.error) {
      errores.push({ fila, columna: "Especie", mensaje: especieMapeo.error });
      return;
    }
    if (!especiesValidas.has(especieMapeo.especie!)) {
      errores.push({ fila, columna: "Especie", mensaje: "Especie no disponible en el catálogo de la clínica." });
      return;
    }
    const especie = especieMapeo.especie!;

    // Raza: se busca por nombre (sin acentos) dentro de la especie y se
    // guarda el CÓDIGO del catálogo (la columna breed_code referencia códigos,
    // no nombres). Se acepta el prefijo antes de " / " porque el catálogo usa
    // nombres compuestos ("Mestizo / sin raza definida") y la clínica escribe
    // "Mestizo". Si no hay coincidencia, se deja vacía en lugar de rechazar
    // la fila: una raza mal escrita no debe costar la importación.
    let raza: string | null = null;
    const razaTexto = texto(celda(["raza"]));
    if (razaTexto) {
      const catalogo = razasPorEspecie.get(especie);
      const objetivo = sinAcentos(razaTexto).toLowerCase();
      if (catalogo) {
        raza =
          catalogo.get(objetivo) ??
          [...catalogo.entries()].find(([nombre]) => nombre.split(" /")[0].trim() === objetivo)?.[1] ??
          null;
      }
    }

    // Fecha y año de nacimiento son excluyentes en la base: si vienen los dos
    // gana la fecha completa y se ignora el año.
    let birthDate: string | null = null;
    let birthYear: number | null = null;
    const fechaParseo = parsearFecha(celda(["fecha de nacimiento", "fecha nacimiento", "fecha de nac", "nacimiento"]));
    if (fechaParseo.error) {
      errores.push({ fila, columna: "Fecha de nacimiento", mensaje: fechaParseo.error });
      return;
    }
    if (fechaParseo.fecha) {
      birthDate = fechaParseo.fecha;
    } else {
      const anioCrudo = celda(["año de nacimiento", "ano de nacimiento", "año", "ano", "año nacimiento"]);
      if (anioCrudo != null) {
        const anio = Number(texto(anioCrudo));
        if (!Number.isInteger(anio) || anio < 1990 || anio > 2100) {
          errores.push({ fila, columna: "Año de nacimiento", mensaje: "El año debe estar entre 1990 y 2100." });
          return;
        }
        birthYear = anio;
      }
    }

    const pesoParseo = parsearPeso(celda(["peso (kg)", "peso kg", "peso"]));
    if (pesoParseo.error) {
      errores.push({ fila, columna: "Peso (kg)", mensaje: pesoParseo.error });
      return;
    }

    const sexoParseo = parsearSexo(celda(["sexo", "genero", "género"]));
    if (sexoParseo.error) {
      errores.push({ fila, columna: "Sexo", mensaje: sexoParseo.error });
      return;
    }

    const esterilizadoParseo = parsearSiNo(celda(["esterilizado", "esterilizada", "esterilizacion", "esterilización"]));
    if (esterilizadoParseo.error) {
      errores.push({ fila, columna: "Esterilizado", mensaje: esterilizadoParseo.error });
      return;
    }

    const microchip = texto(celda(["microchip", "microchip numero", "número de microchip"]));
    if (microchip && microchip.length > 40) {
      errores.push({ fila, columna: "Microchip", mensaje: "El microchip es demasiado largo (máximo 40)." });
      return;
    }

    // Enlace con el tutor: por teléfono. Si no hay teléfono en la fila, la
    // mascota queda sin tutor asignado (la clínica puede asignarlo después);
    // si hay teléfono y no coincide con nadie, es un error: enlazar a ciegas
    // crearía historias huérfanas.
    const telCrudo = celda(["telefono del tutor", "telefono tutor", "telefono del dueño", "telefono dueño", "telefono"]);
    const telefonoTutor = telCrudo != null ? digitosTelefono(telCrudo) : null;
    if (telefonoTutor && !telefonosImport.has(telefonoTutor)) {
      errores.push({
        fila,
        columna: "Teléfono del tutor",
        mensaje: "No encontramos ese teléfono en la hoja Tutores. Corrígelo o deja la celda vacía.",
      });
      return;
    }

    const numeroHistoria = texto(celda(["numero de historia", "número de historia", "historia clinica", "n historia"]));
    if (numeroHistoria && numeroHistoria.length > 24) {
      errores.push({ fila, columna: "Número de historia", mensaje: "El número de historia es demasiado largo (máximo 24)." });
      return;
    }

    pacientes.push({
      fila,
      nombre,
      especie,
      raza,
      birthDate,
      birthYear,
      peso: pesoParseo.peso,
      sexo: sexoParseo.sexo,
      esterilizado: esterilizadoParseo.valor,
      microchip: microchip || null,
      color: texto(celda(["color"])) || null,
      alergias: texto(celda(["alergias"])) || null,
      condiciones: texto(celda(["condiciones medicas", "condiciones médicas"])) || null,
      notas: texto(celda(["notas", "observaciones"])) || null,
      telefonoTutor: telefonoTutor || null,
      numeroHistoria: numeroHistoria || null,
    });
  });

  return { pacientes, errores };
}

// ---------------------------------------------------------------------------
// Dedup contra la clínica
// ---------------------------------------------------------------------------

export type TutorExistente = {
  id: string;
  telefono: string | null;
  tipoDocumento: string | null;
  numeroDocumento: string | null;
  nombreNormalizado: string;
};

export async function cargarTutoresExistentes(clinicId: string): Promise<TutorExistente[]> {
  const filas = await db
    .select({
      id: clinicOwners.id,
      telefono: clinicOwners.phoneNational,
      tipoDocumento: people.documentType,
      numeroDocumento: people.documentNumber,
      nombre: people.fullNameNormalized,
    })
    .from(clinicOwners)
    .innerJoin(people, eq(people.id, clinicOwners.personId))
    .where(eq(clinicOwners.clinicId, clinicId));

  return filas.map((f) => ({
    id: f.id,
    telefono: f.telefono,
    tipoDocumento: f.tipoDocumento,
    numeroDocumento: f.numeroDocumento,
    nombreNormalizado: f.nombre,
  }));
}

/**
 * Decide si un tutor importado ya existe en la clínica.
 *
 * Orden de confianza: teléfono (único por clínica) → documento → nombre
 * completo normalizado. El nombre solo empareja si coincide el nombre y los
 * dos apellidos: "Ana Pérez" y "Ana Pérez Torres" son personas distintas.
 */
export function encontrarTutorExistente(
  tutor: TutorImportado,
  existentes: TutorExistente[],
): TutorExistente | null {
  if (tutor.telefono) {
    const porTelefono = existentes.find((e) => e.telefono === tutor.telefono);
    if (porTelefono) return porTelefono;
  }
  if (tutor.tipoDocumento && tutor.numeroDocumento) {
    const porDoc = existentes.find(
      (e) => e.tipoDocumento === tutor.tipoDocumento && e.numeroDocumento === tutor.numeroDocumento,
    );
    if (porDoc) return porDoc;
  }
  const nombre = nombreNormalizadoTutor(tutor);
  return existentes.find((e) => e.nombreNormalizado === nombre) ?? null;
}

export function nombreNormalizadoTutor(tutor: TutorImportado): string {
  // Réplica en JS de la columna generada `people.full_name_normalized`:
  // lower(unaccent(btrim(given_names || ' ' || paternal || ' ' || maternal))).
  // Si se desincroniza con la base, el dedup por nombre deja de funcionar.
  return sinAcentos(`${tutor.nombres} ${tutor.apellidoPaterno} ${tutor.apellidoMaterno ?? ""}`)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

// ---------------------------------------------------------------------------
// Reporte y ejecución
// ---------------------------------------------------------------------------

export type ReporteImportacion = {
  tutores: TutorImportado[];
  pacientes: PacienteImportado[];
  errores: ErrorFila[];
  /** Filas válidas que no se van a crear porque ya existen. */
  tutoresYaExistentes: { fila: number; motivo: string }[];
  pacientesYaExistentes: { fila: number; motivo: string }[];
  /** Tutores de la clínica reutilizados en lugar de creados. */
  tutoresReutilizados: { fila: number; motivo: string }[];
};

export async function prepararImportacion(
  clinicId: string,
  buffer: Buffer,
): Promise<{ ok: true; reporte: ReporteImportacion } | { ok: false; error: string }> {
  const { tutores: filasTutores, pacientes: filasPacientes, hojaFaltante } = leerLibro(buffer);
  if (hojaFaltante) {
    return { ok: false, error: `El archivo no tiene la hoja "${hojaFaltante}". Usa la plantilla de ejemplo.` };
  }

  const especies = await db.select({ code: species.code }).from(species);
  const especiesValidas = new Set(especies.map((e) => e.code));
  const razas = await db.select({ code: petBreeds.code, name: petBreeds.name, speciesCode: petBreeds.speciesCode }).from(petBreeds);
  const razasPorEspecie = new Map<string, Map<string, string>>();
  for (const r of razas) {
    if (!razasPorEspecie.has(r.speciesCode)) razasPorEspecie.set(r.speciesCode, new Map());
    // Clave: nombre normalizado (sin acentos, minúsculas). El valor: el código
    // que espera pets.breed_code.
    razasPorEspecie.get(r.speciesCode)!.set(sinAcentos(r.name).toLowerCase(), r.code);
  }

  const { tutores, errores: erroresTutores } = validarTutores(filasTutores);
  const { pacientes, errores: erroresPacientes } = validarPacientes(filasPacientes, tutores, especiesValidas, razasPorEspecie);
  const errores = [...erroresTutores, ...erroresPacientes];

  const existentes = await cargarTutoresExistentes(clinicId);

  // Dedup dentro del propio archivo: dos filas con el mismo teléfono son el
  // mismo tutor tecleado dos veces.
  const vistos = new Map<string, TutorImportado>();
  const tutoresYaExistentes: { fila: number; motivo: string }[] = [];
  const tutoresReutilizados: { fila: number; motivo: string }[] = [];
  const tutoresNuevos: TutorImportado[] = [];

  for (const tutor of tutores) {
    const existente = encontrarTutorExistente(tutor, existentes);
    if (existente) {
      tutoresReutilizados.push({
        fila: tutor.fila,
        motivo: existente.telefono && existente.telefono === tutor.telefono
          ? `Ya hay un tutor con el teléfono ${existente.telefono}: se usará ese.`
          : "Ya existe un tutor con el mismo documento o nombre: se usará ese.",
      });
      continue;
    }
    const clave = tutor.telefono ?? nombreNormalizadoTutor(tutor);
    if (vistos.has(clave)) {
      tutoresYaExistentes.push({ fila: tutor.fila, motivo: "Duplicado dentro del archivo: otra fila tiene el mismo tutor." });
      continue;
    }
    vistos.set(clave, tutor);
    tutoresNuevos.push(tutor);
  }

  // Mascotas duplicadas: microchip repetido (único en todo el sistema) o la
  // misma mascota del mismo tutor ya registrada en la clínica.
  const microchipsImport = new Set<string>();
  const mascotasImport = new Set<string>();
  const pacientesYaExistentes: { fila: number; motivo: string }[] = [];
  const pacientesNuevos: PacienteImportado[] = [];

  const microchipsFila = pacientes.map((p) => p.microchip).filter((m): m is string => !!m);
  const microchipsBD = microchipsFila.length
    ? new Set(
        (
          await db
            .select({ microchip: pets.microchip })
            .from(pets)
            .where(and(inArray(pets.microchip, microchipsFila), eq(pets.lifeStatus, "active")))
        ).map((r) => r.microchip!),
      )
    : new Set<string>();

  const nombresBD = new Set(
    (
      await db
        .select({ nombre: pets.name, clinicOwnerId: clinicPatients.clinicOwnerId })
        .from(clinicPatients)
        .innerJoin(pets, eq(pets.id, clinicPatients.petId))
        .where(and(eq(clinicPatients.clinicId, clinicId), eq(pets.lifeStatus, "active")))
    ).map((r) => `${r.clinicOwnerId ?? "-"}|${sinAcentos(r.nombre).toLowerCase()}`),
  );

  for (const p of pacientes) {
    if (p.microchip && microchipsBD.has(p.microchip)) {
      pacientesYaExistentes.push({ fila: p.fila, motivo: `El microchip ${p.microchip} ya está registrado en el sistema.` });
      continue;
    }
    if (p.microchip && microchipsImport.has(p.microchip)) {
      pacientesYaExistentes.push({ fila: p.fila, motivo: `Duplicado dentro del archivo: el microchip ${p.microchip} ya apareció en otra fila.` });
      continue;
    }
    const tutorDeFila = p.telefonoTutor
      ? tutoresNuevos.find((t) => t.telefono === p.telefonoTutor) ??
        tutores.find((t) => t.telefono === p.telefonoTutor)
      : undefined;
    const claveMascota = tutorDeFila
      ? `nuevo|${sinAcentos(tutorDeFila.nombres + tutorDeFila.apellidoPaterno).toLowerCase()}|${sinAcentos(p.nombre).toLowerCase()}`
      : `nuevo|-|${sinAcentos(p.nombre).toLowerCase()}`;
    if (mascotasImport.has(claveMascota)) {
      pacientesYaExistentes.push({ fila: p.fila, motivo: "Duplicado dentro del archivo: otra fila tiene la misma mascota del mismo tutor." });
      continue;
    }
    mascotasImport.add(claveMascota);

    // Contra la base: misma mascota del mismo tutor de la clínica.
    const tutorExistente = p.telefonoTutor ? existentes.find((e) => e.telefono === p.telefonoTutor) : undefined;
    const claveBD = `${tutorExistente?.id ?? "-"}|${sinAcentos(p.nombre).toLowerCase()}`;
    if (nombresBD.has(claveBD)) {
      pacientesYaExistentes.push({ fila: p.fila, motivo: "Esa mascota ya es paciente de la clínica." });
      continue;
    }

    pacientesNuevos.push(p);
    if (p.microchip) microchipsImport.add(p.microchip);
  }

  return {
    ok: true,
    reporte: { tutores: tutoresNuevos, pacientes: pacientesNuevos, errores, tutoresYaExistentes, pacientesYaExistentes, tutoresReutilizados },
  };
}

/**
 * Ejecuta la importación. Repite la validación (el archivo pudo cambiar entre
 * preview y confirmación) y dedup en caliente dentro de la transacción.
 */
export async function ejecutarImportacion(
  clinicId: string,
  buffer: Buffer,
): Promise<{ ok: true; tutoresCreados: number; mascotasCreadas: number; omitidas: number } | { ok: false; error: string }> {
  const preparacion = await prepararImportacion(clinicId, buffer);
  if (!preparacion.ok) return preparacion;
  const { tutores, pacientes, errores } = preparacion.reporte;
  if (errores.length > 0) {
    return { ok: false, error: `El archivo tiene ${errores.length} error(es). Corrígelos antes de importar.` };
  }

  try {
    const resultado = await db.transaction(async (tx) => {
      // Tutores nuevos. El dedup por teléfono se repite dentro de la
      // transacción por si alguien importó en otra pestaña mientras tanto.
      const existentesTx = await tx
        .select({ id: clinicOwners.id, telefono: clinicOwners.phoneNational, nombre: people.fullNameNormalized })
        .from(clinicOwners)
        .innerJoin(people, eq(people.id, clinicOwners.personId))
        .where(eq(clinicOwners.clinicId, clinicId));

      const idPorTelefono = new Map<string, string>();
      const idPorNombre = new Map<string, string>();
      for (const e of existentesTx) {
        if (e.telefono) idPorTelefono.set(e.telefono, e.id);
        idPorNombre.set(e.nombre, e.id);
      }

      let tutoresCreados = 0;
      for (const tutor of tutores) {
        let clinicOwnerId = tutor.telefono ? idPorTelefono.get(tutor.telefono) : undefined;
        const nombre = nombreNormalizadoTutor(tutor);
        if (!clinicOwnerId) clinicOwnerId = idPorNombre.get(nombre);

        if (!clinicOwnerId) {
          const nombrePersona = normalizePersonName({
            title: tutor.trato,
            givenNames: tutor.nombres,
            paternalSurname: tutor.apellidoPaterno,
            maternalSurname: tutor.apellidoMaterno,
          });
          const [persona] = await tx
            .insert(people)
            .values({
              title: nombrePersona.title,
              givenNames: tutor.nombres,
              paternalSurname: tutor.apellidoPaterno,
              maternalSurname: tutor.apellidoMaterno,
              documentType: tutor.tipoDocumento,
              documentNumber: tutor.numeroDocumento,
            })
            .returning({ id: people.id });

          const [creado] = await tx
            .insert(clinicOwners)
            .values({
              clinicId,
              personId: persona.id,
              phoneNational: tutor.telefono,
              phoneKind: tutor.tipoTelefono,
              email: tutor.email,
              address: tutor.direccion,
              district: tutor.distrito,
              city: tutor.ciudad,
              notes: tutor.notas,
            })
            .returning({ id: clinicOwners.id });

          clinicOwnerId = creado.id;
          tutoresCreados += 1;
          if (tutor.telefono) idPorTelefono.set(tutor.telefono, creado.id);
          idPorNombre.set(nombre, creado.id);
        }
      }

      // Mascotas: cada fila se enlaza al tutor por teléfono (de esta
      // importación o de la clínica).
      let mascotasCreadas = 0;
      for (const p of pacientes) {
        let clinicOwnerId: string | undefined;
        if (p.telefonoTutor) {
          clinicOwnerId = idPorTelefono.get(p.telefonoTutor) ?? existentesTx.find((e) => e.telefono === p.telefonoTutor)?.id;
        }

        const [mascota] = await tx
          .insert(pets)
          .values({
            ownerId: null,
            clinicOwnerId: clinicOwnerId ?? null,
            name: p.nombre,
            speciesCode: p.especie,
            breedCode: p.raza,
            birthDate: p.birthDate,
            birthYear: p.birthYear,
            weightKg: p.peso != null ? String(p.peso) : null,
            sexCode: p.sexo,
            neutered: p.esterilizado,
            microchip: p.microchip,
            color: p.color,
            allergies: p.alergias,
            medicalConditions: p.condiciones,
            notes: p.notas,
          })
          .returning({ id: pets.id });

        await tx.insert(clinicPatients).values({
          clinicId,
          petId: mascota.id,
          clinicOwnerId: clinicOwnerId ?? null,
          fileNumber: p.numeroHistoria,
        });

        mascotasCreadas += 1;
      }

      return { tutoresCreados, mascotasCreadas, omitidas: preparacion.reporte.tutoresYaExistentes.length + preparacion.reporte.pacientesYaExistentes.length };
    });

    return { ok: true, ...resultado };
  } catch (error) {
    // Sin este log, un fallo de transacción es un misterio en producción.
    console.error("[import] transacción falló:", error, "causa:", (error as { cause?: unknown })?.cause);
    // Un microchip repetido entre dos importaciones simultáneas termina aquí:
    // la transacción entera se revierte y el usuario ve un mensaje claro.
    if (String(error).includes("pets_microchip_unique")) {
      return { ok: false, error: "Un microchip del archivo ya está registrado en el sistema. Revisa la vista previa." };
    }
    return { ok: false, error: "No pudimos importar los datos. Inténtalo otra vez." };
  }
}

// ---------------------------------------------------------------------------
// Plantilla
// ---------------------------------------------------------------------------

/** Genera el .xlsx de la plantilla con encabezados y dos filas de ejemplo. */
export function generarPlantilla(): Buffer {
  const hojaTutores = XLSX.utils.aoa_to_sheet([
    Array.from(ENCABEZADOS_TUTORES),
    ["María", "Quispe", "Rojas", "Sra.", "dni", "12345678", "987654321", "celular", "maria@ejemplo.pe", "Av. Los Rosales 123", "San Martín", "Lima", ""],
    ["Juan", "Pérez", "López", "Sr.", "dni", "87654321", "912345678", "whatsapp", "", "", "Miraflores", "Lima", "Prefiere avisos por la tarde"],
  ]);
  const hojaPacientes = XLSX.utils.aoa_to_sheet([
    Array.from(ENCABEZADOS_PACIENTES),
    ["Rocky", "perro", "Mestizo", "12/03/2019", "", 12.5, "macho", "sí", "", "marrón", "", "", "", "987654321", "HC-0001"],
    ["Mishi", "gato", "", "", 2020, 4.2, "hembra", "no", "", "tricolor", "", "", "", "912345678", ""],
  ]);

  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hojaTutores, HOJA_TUTORES);
  XLSX.utils.book_append_sheet(libro, hojaPacientes, HOJA_PACIENTES);

  hojaTutores["!cols"] = ENCABEZADOS_TUTORES.map((h) => ({ wch: Math.max(12, h.length + 4) }));
  hojaPacientes["!cols"] = ENCABEZADOS_PACIENTES.map((h) => ({ wch: Math.max(12, h.length + 4) }));

  return XLSX.write(libro, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
