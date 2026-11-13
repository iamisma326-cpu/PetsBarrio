import "server-only";

import { and, asc, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { db } from "@/db/client";
import {
  clinicMembers,
  clinicServices,
  internamientoEvoluciones,
  internamientoFluidos,
  internamientoNotas,
  internamientoSignos,
  internamientoTratamientos,
  internamientos,
  people,
  pets,
} from "@/db/schema";
import { composeDisplayName } from "@/lib/identity/names";

import type { InternamientoEstado } from "./hospitalization";

const responsable = alias(clinicMembers, "responsable");
const responsablePersona = alias(people, "responsable_persona");

export type InternamientoSummary = {
  id: string;
  petId: string;
  petName: string;
  speciesCode: string;
  motivoIngreso: string;
  diagnosticoIngreso: string | null;
  ubicacion: string | null;
  estado: InternamientoEstado;
  ingresadoAt: string;
  altaAt: string | null;
  notas: string | null;
  responsableName: string | null;
  ultimaConstanteAt: string | null;
  /** Peso de la última evolución, para sugerir el mantenimiento de fluidos. */
  ultimoPesoKg: number | null;
};

/**
 * Internamientos de una clínica.
 *
 * Se devuelven con la última constante registrada y el último peso en la
 * misma consulta: la lista tiene que decir de un vistazo quién lleva horas
 * sin que nadie lo revise, y pedirlo por paciente sería una consulta por fila.
 */
export async function listInternamientos(
  clinicId: string,
  options: { estado?: string; petId?: string; limit?: number } = {},
): Promise<InternamientoSummary[]> {
  const filters = [eq(internamientos.clinicId, clinicId)];
  if (options.petId) filters.push(eq(internamientos.petId, options.petId));

  const rows = await db
    .select({
      id: internamientos.id,
      petId: internamientos.petId,
      petName: pets.name,
      speciesCode: pets.speciesCode,
      motivoIngreso: internamientos.motivoIngreso,
      diagnosticoIngreso: internamientos.diagnosticoIngreso,
      ubicacion: internamientos.ubicacion,
      estado: internamientos.estado,
      ingresadoAt: internamientos.ingresadoAt,
      altaAt: internamientos.altaAt,
      notas: internamientos.notas,
      givenNames: responsablePersona.givenNames,
      paternalSurname: responsablePersona.paternalSurname,
      maternalSurname: responsablePersona.maternalSurname,
      memberName: responsable.displayName,
    })
    .from(internamientos)
    .innerJoin(pets, eq(pets.id, internamientos.petId))
    .leftJoin(responsable, eq(responsable.id, internamientos.responsableMemberId))
    .leftJoin(responsablePersona, eq(responsablePersona.id, responsable.personId))
    .where(and(...filters))
    .orderBy(desc(internamientos.ingresadoAt))
    .limit(options.limit ?? 100);

  if (rows.length === 0) return [];

  const evoluciones = await db
    .select({
      internamientoId: internamientoEvoluciones.internamientoId,
      registradoAt: internamientoEvoluciones.registradoAt,
      pesoKg: internamientoEvoluciones.pesoKg,
    })
    .from(internamientoEvoluciones)
    .innerJoin(internamientos, eq(internamientos.id, internamientoEvoluciones.internamientoId))
    .where(eq(internamientos.clinicId, clinicId))
    .orderBy(desc(internamientoEvoluciones.registradoAt))
    .limit(2000);

  const lastByInternamiento = new Map<
    string,
    { registradoAt: Date; pesoKg: string | null }
  >();
  for (const row of evoluciones) {
    // La primera fila que aparece por internamiento es la más reciente, porque
    // ya vienen ordenadas de mayor a menor.
    if (lastByInternamiento.has(row.internamientoId)) continue;
    lastByInternamiento.set(row.internamientoId, {
      registradoAt: row.registradoAt,
      pesoKg: row.pesoKg,
    });
  }

  const result: InternamientoSummary[] = rows.map((row) => {
    const last = lastByInternamiento.get(row.id);
    return {
      id: row.id,
      petId: row.petId,
      petName: row.petName,
      speciesCode: row.speciesCode,
      motivoIngreso: row.motivoIngreso,
      diagnosticoIngreso: row.diagnosticoIngreso,
      ubicacion: row.ubicacion,
      estado: row.estado as InternamientoEstado,
      ingresadoAt: row.ingresadoAt.toISOString(),
      altaAt: row.altaAt ? row.altaAt.toISOString() : null,
      notas: row.notas,
      responsableName:
        composeDisplayName({
          givenNames: row.givenNames ?? "",
          paternalSurname: row.paternalSurname ?? "",
          maternalSurname: row.maternalSurname ?? "",
        }) ||
        row.memberName ||
        null,
      ultimaConstanteAt: last ? last.registradoAt.toISOString() : null,
      ultimoPesoKg: last?.pesoKg ? Number(last.pesoKg) : null,
    };
  });

  // El filtro por estado se aplica en memoria para que "activo" no dependa de
  // que el campo guardado esté al día.
  return options.estado ? result.filter((row) => row.estado === options.estado) : result;
}

/** Ficha completa de un internamiento con sus tres series. */
export async function getInternamiento(clinicId: string, id: string) {
  const [row] = await db
    .select({
      id: internamientos.id,
      petId: internamientos.petId,
      petName: pets.name,
      speciesCode: pets.speciesCode,
      motivoIngreso: internamientos.motivoIngreso,
      diagnosticoIngreso: internamientos.diagnosticoIngreso,
      ubicacion: internamientos.ubicacion,
      estado: internamientos.estado,
      ingresadoAt: internamientos.ingresadoAt,
      altaAt: internamientos.altaAt,
      notas: internamientos.notas,
      givenNames: responsablePersona.givenNames,
      paternalSurname: responsablePersona.paternalSurname,
      maternalSurname: responsablePersona.maternalSurname,
      memberName: responsable.displayName,
    })
    .from(internamientos)
    .innerJoin(pets, eq(pets.id, internamientos.petId))
    .leftJoin(responsable, eq(responsable.id, internamientos.responsableMemberId))
    .leftJoin(responsablePersona, eq(responsablePersona.id, responsable.personId))
    .where(and(eq(internamientos.id, id), eq(internamientos.clinicId, clinicId)))
    .limit(1);

  if (!row) return null;

  const [evoluciones, fluidos, signos, tratamientos, notas] = await Promise.all([
    db
      .select()
      .from(internamientoEvoluciones)
      .where(eq(internamientoEvoluciones.internamientoId, id))
      .orderBy(desc(internamientoEvoluciones.registradoAt))
      .limit(200),
    db
      .select()
      .from(internamientoFluidos)
      .where(eq(internamientoFluidos.internamientoId, id))
      .orderBy(desc(internamientoFluidos.registradoAt))
      .limit(200),
    db
      .select()
      .from(internamientoSignos)
      .where(eq(internamientoSignos.internamientoId, id))
      .orderBy(desc(internamientoSignos.registradoAt))
      .limit(200),
    db
      .select({
        id: internamientoTratamientos.id,
        registradoAt: internamientoTratamientos.registradoAt,
        detalle: internamientoTratamientos.detalle,
        serviceId: internamientoTratamientos.serviceId,
        serviceName: clinicServices.name,
      })
      .from(internamientoTratamientos)
      .leftJoin(clinicServices, eq(clinicServices.id, internamientoTratamientos.serviceId))
      .where(eq(internamientoTratamientos.internamientoId, id))
      .orderBy(desc(internamientoTratamientos.registradoAt))
      .limit(200),
    db
      .select()
      .from(internamientoNotas)
      .where(eq(internamientoNotas.internamientoId, id))
      .orderBy(desc(internamientoNotas.registradoAt))
      .limit(200),
  ]);

  return {
    id: row.id,
    petId: row.petId,
    petName: row.petName,
    speciesCode: row.speciesCode,
    motivoIngreso: row.motivoIngreso,
    diagnosticoIngreso: row.diagnosticoIngreso,
    ubicacion: row.ubicacion,
    estado: row.estado as InternamientoEstado,
    ingresadoAt: row.ingresadoAt.toISOString(),
    altaAt: row.altaAt ? row.altaAt.toISOString() : null,
    notas: row.notas,
    responsableName:
      composeDisplayName({
        givenNames: row.givenNames ?? "",
        paternalSurname: row.paternalSurname ?? "",
        maternalSurname: row.maternalSurname ?? "",
      }) ||
      row.memberName ||
      null,
    evoluciones: evoluciones.map((item) => ({
      id: item.id,
      registradoAt: item.registradoAt.toISOString(),
      pesoKg: item.pesoKg ? Number(item.pesoKg) : null,
      temperaturaC: item.temperaturaC ? Number(item.temperaturaC) : null,
      fcLpm: item.fcLpm,
      frRpm: item.frRpm,
      pas: item.pas,
      pad: item.pad,
      tllcSegundos: item.tllcSegundos ? Number(item.tllcSegundos) : null,
      deshidratacionPct: item.deshidratacionPct ? Number(item.deshidratacionPct) : null,
      evolucion: item.evolucion,
    })),
    fluidos: fluidos.map((item) => ({
      id: item.id,
      registradoAt: item.registradoAt.toISOString(),
      solucion: item.solucion,
      tipo: item.tipo,
      via: item.via,
      volumenMl: item.volumenMl,
      goteoGttMin: item.goteoGttMin,
      duracionHoras: item.duracionHoras ? Number(item.duracionHoras) : null,
      aditivos: item.aditivos,
    })),
    tratamientos: tratamientos.map((item) => ({
      id: item.id,
      registradoAt: item.registradoAt.toISOString(),
      detalle: item.detalle,
      serviceId: item.serviceId,
      serviceName: item.serviceName,
    })),
    // Se llama `notasTurno` y no `notas` porque `notas` ya es el campo libre
    // de cabecera del internamiento: dos cosas distintas con el mismo nombre
    // se pisan al construir el objeto.
    notasTurno: notas.map((item) => ({
      id: item.id,
      registradoAt: item.registradoAt.toISOString(),
      titulo: item.titulo,
      cuerpo: item.cuerpo,
    })),
    signos: signos.map((item) => ({
      id: item.id,
      registradoAt: item.registradoAt.toISOString(),
      mucosas: item.mucosas,
      heces: item.heces,
      bristol: item.bristol,
      vomito: item.vomito,
      diarrea: item.diarrea,
      orinaMl: item.orinaMl,
      agua: item.agua,
      alimento: item.alimento,
      glucemiaMgDl: item.glucemiaMgDl,
      notas: item.notas,
    })),
  };
}

/** Ingreso de un paciente. */
export async function createInternamiento(input: {
  clinicId: string;
  petId: string;
  clinicalEntryId: string | null;
  memberId: string | null;
  motivoIngreso: string;
  diagnosticoIngreso: string | null;
  ubicacion: string | null;
  notas: string | null;
  ingresadoAt: string;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  // Un paciente no puede estar internado dos veces a la vez: sería un doble
  // ingreso por error de tecleo y dos historiales paralelos.
  const [abierto] = await db
    .select({ id: internamientos.id })
    .from(internamientos)
    .where(
      and(
        eq(internamientos.clinicId, input.clinicId),
        eq(internamientos.petId, input.petId),
        eq(internamientos.estado, "activo"),
      ),
    )
    .limit(1);

  if (abierto) {
    return { ok: false, error: "Ese paciente ya tiene un internamiento activo." };
  }

  const [created] = await db
    .insert(internamientos)
    .values({
      clinicId: input.clinicId,
      petId: input.petId,
      clinicalEntryId: input.clinicalEntryId,
      responsableMemberId: input.memberId,
      motivoIngreso: input.motivoIngreso,
      diagnosticoIngreso: input.diagnosticoIngreso,
      ubicacion: input.ubicacion,
      notas: input.notas,
      ingresadoAt: new Date(input.ingresadoAt),
      estado: "activo",
    })
    .returning({ id: internamientos.id });

  return { ok: true, id: created.id };
}

/** Comprueba que el internamiento es de esta clínica. */
async function belongsToClinic(clinicId: string, id: string): Promise<boolean> {
  const [row] = await db
    .select({ id: internamientos.id })
    .from(internamientos)
    .where(and(eq(internamientos.id, id), eq(internamientos.clinicId, clinicId)))
    .limit(1);
  return Boolean(row);
}

/** Cierra el internamiento con alta, fallecimiento o cancelación. */
export async function cerrarInternamiento(input: {
  clinicId: string;
  id: string;
  estado: Exclude<InternamientoEstado, "activo">;
  altaAt: string;
  notas?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await belongsToClinic(input.clinicId, input.id))) {
    return { ok: false, error: "Ese internamiento no pertenece a esta clínica." };
  }

  await db
    .update(internamientos)
    .set({
      estado: input.estado,
      altaAt: new Date(input.altaAt),
      ...(input.notas !== undefined ? { notas: input.notas } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(internamientos.id, input.id), eq(internamientos.clinicId, input.clinicId)));

  return { ok: true };
}

/** Registra constantes vitales. */
export async function addEvolucion(input: {
  clinicId: string;
  internamientoId: string;
  memberId: string | null;
  pesoKg: number | null;
  temperaturaC: number | null;
  fcLpm: number | null;
  frRpm: number | null;
  pas: number | null;
  pad: number | null;
  tllcSegundos: number | null;
  deshidratacionPct: number | null;
  evolucion: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await belongsToClinic(input.clinicId, input.internamientoId))) {
    return { ok: false, error: "Ese internamiento no pertenece a esta clínica." };
  }

  await db.insert(internamientoEvoluciones).values({
    internamientoId: input.internamientoId,
    pesoKg: input.pesoKg !== null ? input.pesoKg.toFixed(2) : null,
    temperaturaC: input.temperaturaC !== null ? input.temperaturaC.toFixed(1) : null,
    fcLpm: input.fcLpm,
    frRpm: input.frRpm,
    pas: input.pas,
    pad: input.pad,
    tllcSegundos: input.tllcSegundos !== null ? input.tllcSegundos.toFixed(1) : null,
    deshidratacionPct:
      input.deshidratacionPct !== null ? input.deshidratacionPct.toFixed(1) : null,
    evolucion: input.evolucion,
    createdByMemberId: input.memberId,
  });

  return { ok: true };
}

/** Registra una fluidoterapia. */
export async function addFluido(input: {
  clinicId: string;
  internamientoId: string;
  memberId: string | null;
  solucion: string;
  tipo: string;
  via: string;
  volumenMl: number | null;
  goteoGttMin: number | null;
  duracionHoras: number | null;
  aditivos: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await belongsToClinic(input.clinicId, input.internamientoId))) {
    return { ok: false, error: "Ese internamiento no pertenece a esta clínica." };
  }

  await db.insert(internamientoFluidos).values({
    internamientoId: input.internamientoId,
    solucion: input.solucion,
    tipo: input.tipo,
    via: input.via,
    volumenMl: input.volumenMl,
    goteoGttMin: input.goteoGttMin,
    duracionHoras: input.duracionHoras !== null ? input.duracionHoras.toFixed(1) : null,
    aditivos: input.aditivos,
    createdByMemberId: input.memberId,
  });

  return { ok: true };
}

/** Registra signos clínicos. */
export async function addSigno(input: {
  clinicId: string;
  internamientoId: string;
  memberId: string | null;
  mucosas: string | null;
  heces: string | null;
  bristol: number | null;
  vomito: number | null;
  diarrea: number | null;
  orinaMl: number | null;
  agua: string | null;
  alimento: string | null;
  glucemiaMgDl: number | null;
  notas: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await belongsToClinic(input.clinicId, input.internamientoId))) {
    return { ok: false, error: "Ese internamiento no pertenece a esta clínica." };
  }

  await db.insert(internamientoSignos).values({
    internamientoId: input.internamientoId,
    mucosas: input.mucosas,
    heces: input.heces,
    bristol: input.bristol,
    vomito: input.vomito,
    diarrea: input.diarrea,
    orinaMl: input.orinaMl,
    agua: input.agua,
    alimento: input.alimento,
    glucemiaMgDl: input.glucemiaMgDl,
    notas: input.notas,
    createdByMemberId: input.memberId,
  });

  return { ok: true };
}

/** Pacientes con internamiento activo, para el selector de altas. */
export async function listActivePets(clinicId: string) {
  return db
    .select({
      id: internamientos.id,
      petName: pets.name,
      ubicacion: internamientos.ubicacion,
    })
    .from(internamientos)
    .innerJoin(pets, eq(pets.id, internamientos.petId))
    .where(and(eq(internamientos.clinicId, clinicId), eq(internamientos.estado, "activo")))
    .orderBy(asc(pets.name))
    .limit(200);
}

/** Registra un tratamiento administrado. */
export async function addTratamiento(input: {
  clinicId: string;
  internamientoId: string;
  memberId: string | null;
  serviceId: string | null;
  detalle: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await belongsToClinic(input.clinicId, input.internamientoId))) {
    return { ok: false, error: "Ese internamiento no pertenece a esta clínica." };
  }

  // Se valida aquí y no solo en la base para devolver un mensaje legible: la
  // restricción CHECK lanzaría una excepción de Postgres que el usuario no
  // sabría interpretar.
  if (input.detalle.trim().length < 2) {
    return { ok: false, error: "El detalle del tratamiento es demasiado corto." };
  }

  // Si viene un servicio del catálogo se comprueba que sea de esta clínica:
  // sin esto, un id ajeno dejaría el tratamiento apuntando a un servicio que
  // el usuario no puede ver.
  if (input.serviceId) {
    const [servicio] = await db
      .select({ id: clinicServices.id })
      .from(clinicServices)
      .where(
        and(
          eq(clinicServices.id, input.serviceId),
          eq(clinicServices.clinicId, input.clinicId),
        ),
      )
      .limit(1);
    if (!servicio) {
      return { ok: false, error: "Ese servicio no pertenece a esta clínica." };
    }
  }

  await db.insert(internamientoTratamientos).values({
    internamientoId: input.internamientoId,
    serviceId: input.serviceId,
    detalle: input.detalle,
    createdByMemberId: input.memberId,
  });

  return { ok: true };
}

/** Registra una nota de evolución. */
export async function addNota(input: {
  clinicId: string;
  internamientoId: string;
  memberId: string | null;
  titulo: string | null;
  cuerpo: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await belongsToClinic(input.clinicId, input.internamientoId))) {
    return { ok: false, error: "Ese internamiento no pertenece a esta clínica." };
  }

  if (input.cuerpo.trim().length < 2) {
    return { ok: false, error: "La nota es demasiado corta." };
  }

  await db.insert(internamientoNotas).values({
    internamientoId: input.internamientoId,
    titulo: input.titulo,
    cuerpo: input.cuerpo,
    createdByMemberId: input.memberId,
  });

  return { ok: true };
}
