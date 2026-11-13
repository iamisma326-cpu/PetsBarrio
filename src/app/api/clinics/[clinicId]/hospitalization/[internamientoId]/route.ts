import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess } from "@/lib/clinic/access";
import {
  addEvolucion,
  addFluido,
  addNota,
  addSigno,
  addTratamiento,
  cerrarInternamiento,
  getInternamiento,
} from "@/lib/clinic/hospitalization-server";
import { INTERNAMIENTO_ESTADO_VALUES } from "@/lib/clinic/hospitalization";

export const runtime = "nodejs";

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("cerrar"),
    estado: z.enum(["alta", "fallecido", "cancelado"]),
    altaAt: z.string().min(1).optional(),
    notas: z.string().trim().max(2000).nullable().optional(),
  }),
  z.object({
    action: z.literal("evolucion"),
    pesoKg: z.number().min(0).max(200).nullable().optional(),
    temperaturaC: z.number().min(30).max(45).nullable().optional(),
    fcLpm: z.number().int().min(10).max(400).nullable().optional(),
    frRpm: z.number().int().min(4).max(240).nullable().optional(),
    pas: z.number().int().min(20).max(300).nullable().optional(),
    pad: z.number().int().min(10).max(250).nullable().optional(),
    tllcSegundos: z.number().min(0).max(30).nullable().optional(),
    deshidratacionPct: z.number().min(0).max(20).nullable().optional(),
    evolucion: z.string().trim().max(2000).nullable().optional(),
  }),
  z.object({
    action: z.literal("fluido"),
    solucion: z.string().trim().min(2, "Escribe la solución.").max(160),
    tipo: z.enum(["cristaloide", "coloide", "mantenimiento", "otro"]),
    via: z.enum(["iv_periferica", "iv_central", "intraosea", "oral"]),
    volumenMl: z.number().int().min(1).max(20000).nullable().optional(),
    goteoGttMin: z.number().int().min(1).max(2000).nullable().optional(),
    duracionHoras: z.number().min(0.1).max(240).nullable().optional(),
    aditivos: z.string().trim().max(400).nullable().optional(),
  }),
  z.object({
    action: z.literal("signo"),
    mucosas: z
      .enum([
        "rosadas",
        "rosadas_palidas",
        "palidas",
        "cianoticas",
        "ictericas",
        "congestionadas",
        "hemorragicas",
      ])
      .nullable()
      .optional(),
    heces: z
      .enum(["normal", "pastosa", "diarrea", "hemorragica", "melena", "ausente"])
      .nullable()
      .optional(),
    bristol: z.number().int().min(1).max(7).nullable().optional(),
    vomito: z.number().int().min(0).max(50).nullable().optional(),
    diarrea: z.number().int().min(0).max(50).nullable().optional(),
    orinaMl: z.number().int().min(0).max(5000).nullable().optional(),
    agua: z.enum(["ausente", "poco", "normal", "abundante"]).nullable().optional(),
    alimento: z.enum(["ausente", "poco", "normal", "abundante"]).nullable().optional(),
    glucemiaMgDl: z.number().int().min(10).max(900).nullable().optional(),
    notas: z.string().trim().max(600).nullable().optional(),
  }),
  z.object({
    action: z.literal("tratamiento"),
    serviceId: z.string().uuid().nullable().optional(),
    detalle: z.string().trim().min(2, "Escribe qué se administró.").max(600),
  }),
  z.object({
    action: z.literal("nota"),
    titulo: z.string().trim().max(160).nullable().optional(),
    cuerpo: z.string().trim().min(2, "Escribe la nota.").max(2000),
  }),
]);

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/hospitalization/[internamientoId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, internamientoId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const internamiento = await getInternamiento(clinicId, internamientoId);
  if (!internamiento) {
    return NextResponse.json({ error: "No encontramos ese internamiento." }, { status: 404 });
  }

  return NextResponse.json({ internamiento, estados: INTERNAMIENTO_ESTADO_VALUES });
}

/** Alta, cierre, o registro de una novedad clínica del internamiento. */
export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/hospitalization/[internamientoId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, internamientoId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json(
      { error: "Tu rol no permite modificar el internamiento." },
      { status: 403 },
    );
  }

  const input = patchSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos." },
      { status: 400 },
    );
  }

  const data = input.data;
  let result: { ok: true } | { ok: false; error: string };

  if (data.action === "cerrar") {
    result = await cerrarInternamiento({
      clinicId,
      id: internamientoId,
      estado: data.estado,
      altaAt: data.altaAt ?? new Date().toISOString(),
      notas: data.notas,
    });
  } else if (data.action === "evolucion") {
    // Un registro de constantes sin ni un solo valor no aporta nada; se
    // rechaza para que no llene la serie de filas vacías.
    const hasValue =
      data.pesoKg != null ||
      data.temperaturaC != null ||
      data.fcLpm != null ||
      data.frRpm != null ||
      data.pas != null ||
      data.pad != null ||
      data.tllcSegundos != null ||
      data.deshidratacionPct != null ||
      Boolean(data.evolucion?.trim());
    if (!hasValue) {
      return NextResponse.json(
        { error: "Registra al menos una constante o una nota." },
        { status: 400 },
      );
    }
    result = await addEvolucion({
      clinicId,
      internamientoId,
      memberId: access.memberId,
      pesoKg: data.pesoKg ?? null,
      temperaturaC: data.temperaturaC ?? null,
      fcLpm: data.fcLpm ?? null,
      frRpm: data.frRpm ?? null,
      pas: data.pas ?? null,
      pad: data.pad ?? null,
      tllcSegundos: data.tllcSegundos ?? null,
      deshidratacionPct: data.deshidratacionPct ?? null,
      evolucion: data.evolucion || null,
    });
  } else if (data.action === "fluido") {
    result = await addFluido({
      clinicId,
      internamientoId,
      memberId: access.memberId,
      solucion: data.solucion,
      tipo: data.tipo,
      via: data.via,
      volumenMl: data.volumenMl ?? null,
      goteoGttMin: data.goteoGttMin ?? null,
      duracionHoras: data.duracionHoras ?? null,
      aditivos: data.aditivos || null,
    });
  } else if (data.action === "tratamiento") {
    result = await addTratamiento({
      clinicId,
      internamientoId,
      memberId: access.memberId,
      serviceId: data.serviceId ?? null,
      detalle: data.detalle,
    });
  } else if (data.action === "nota") {
    result = await addNota({
      clinicId,
      internamientoId,
      memberId: access.memberId,
      titulo: data.titulo || null,
      cuerpo: data.cuerpo,
    });
  } else {
    result = await addSigno({
      clinicId,
      internamientoId,
      memberId: access.memberId,
      mucosas: data.mucosas ?? null,
      heces: data.heces ?? null,
      bristol: data.bristol ?? null,
      vomito: data.vomito ?? null,
      diarrea: data.diarrea ?? null,
      orinaMl: data.orinaMl ?? null,
      agua: data.agua ?? null,
      alimento: data.alimento ?? null,
      glucemiaMgDl: data.glucemiaMgDl ?? null,
      notas: data.notas || null,
    });
  }

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
