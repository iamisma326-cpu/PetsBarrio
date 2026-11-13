"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  CONSUMO_LABEL,
  CONSUMO_VALUES,
  HECES_LABEL,
  HECES_VALUES,
  INTERNAMIENTO_ESTADO_LABEL,
  MUCOSAS_LABEL,
  MUCOSAS_VALUES,
  SOLUCIONES_FRECUENTES,
  TIPO_FLUIDO_LABEL,
  TIPO_FLUIDO_VALUES,
  VIA_FLUIDO_LABEL,
  VIA_FLUIDO_VALUES,
  BRISTOL_LABEL,
  diasInternado,
  fueraDeRango,
  goteoGttMin,
  mantenimientoMlDia,
  presionArterialMedia,
  sinConstantesRecientes,
} from "@/lib/clinic/hospitalization";

type Internamiento = {
  id: string;
  petId: string;
  petName: string;
  speciesCode: string;
  motivoIngreso: string;
  diagnosticoIngreso: string | null;
  ubicacion: string | null;
  estado: keyof typeof INTERNAMIENTO_ESTADO_LABEL;
  ingresadoAt: string;
  altaAt: string | null;
  notas: string | null;
  responsableName: string | null;
  ultimaConstanteAt: string | null;
  ultimoPesoKg: number | null;
};

type Evolucion = {
  id: string;
  registradoAt: string;
  pesoKg: number | null;
  temperaturaC: number | null;
  fcLpm: number | null;
  frRpm: number | null;
  pas: number | null;
  pad: number | null;
  tllcSegundos: number | null;
  deshidratacionPct: number | null;
  evolucion: string | null;
};

type Fluido = {
  id: string;
  registradoAt: string;
  solucion: string;
  tipo: string;
  via: string;
  volumenMl: number | null;
  goteoGttMin: number | null;
  duracionHoras: number | null;
  aditivos: string | null;
};

type Signo = {
  id: string;
  registradoAt: string;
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
};

type Tratamiento = {
  id: string;
  registradoAt: string;
  detalle: string;
  serviceId: string | null;
  serviceName: string | null;
};

type NotaTurno = {
  id: string;
  registradoAt: string;
  titulo: string | null;
  cuerpo: string;
};

export type DetalleInternamiento = Internamiento & {
  evoluciones: Evolucion[];
  fluidos: Fluido[];
  signos: Signo[];
  tratamientos: Tratamiento[];
  notasTurno: NotaTurno[];
};

const fechaHora = new Intl.DateTimeFormat("es-PE", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function formatFecha(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : fechaHora.format(date);
}

const inputClass = "field-control mt-1";
const labelClass = "field-label";

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      {children}
      {hint ? <span className="mt-0.5 block text-[11px] text-muted">{hint}</span> : null}
    </label>
  );
}

export function ClinicHospitalization({
  clinicId,
  canWrite,
}: {
  clinicId: string;
  canWrite: boolean;
}) {
  const [items, setItems] = useState<Internamiento[]>([]);
  const [detalle, setDetalle] = useState<DetalleInternamiento | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"activos" | "todos">("activos");
  const [nuevoAbierto, setNuevoAbierto] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/hospitalization`, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "No se pudo cargar la lista.");
      setItems(body.internamientos ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la lista.");
    } finally {
      setLoading(false);
    }
  }, [clinicId]);

  useEffect(() => {
    // El setState va diferido para no dispararlo durante el render del efecto.
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const openDetalle = useCallback(
    async (id: string) => {
      setError(null);
      try {
        const res = await fetch(`/api/clinics/${clinicId}/hospitalization/${id}`, {
          cache: "no-store",
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? "No se pudo abrir la ficha.");
        setDetalle(body.internamiento as DetalleInternamiento);
      } catch (err) {
        setError(err instanceof Error ? err.message : "No se pudo abrir la ficha.");
      }
    },
    [clinicId],
  );

  const visibles = useMemo(
    () => (tab === "activos" ? items.filter((item) => item.estado === "activo") : items),
    [items, tab],
  );

  const activos = items.filter((item) => item.estado === "activo").length;

  if (detalle) {
    return (
      <DetalleInternamientoView
        clinicId={clinicId}
        canWrite={canWrite}
        detalle={detalle}
        onBack={() => {
          setDetalle(null);
          void load();
        }}
        onReload={async () => {
          await openDetalle(detalle.id);
          await load();
        }}
      />
    );
  }

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="clinic-tabs">
          <button
            type="button"
            onClick={() => setTab("activos")}
            className={`clinic-tab ${tab === "activos" ? "clinic-tab-active" : ""}`}
          >
            Internados ({activos})
          </button>
          <button
            type="button"
            onClick={() => setTab("todos")}
            className={`clinic-tab ${tab === "todos" ? "clinic-tab-active" : ""}`}
          >
            Todos ({items.length})
          </button>
        </div>

        {canWrite ? (
          <button
            type="button"
            onClick={() => setNuevoAbierto((value) => !value)}
            className="btn btn-primary ml-auto"
          >
            {nuevoAbierto ? "Cancelar" : "Internar paciente"}
          </button>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      {nuevoAbierto && canWrite ? (
        <NuevoInternamiento
          clinicId={clinicId}
          onCreado={() => {
            setNuevoAbierto(false);
            void load();
          }}
        />
      ) : null}

      {loading ? (
        <p className="text-sm text-muted">Cargando internamientos…</p>
      ) : visibles.length === 0 ? (
        <div className="form-card text-center">
          <p className="font-medium">
            {tab === "activos" ? "No hay pacientes internados." : "Todavía no hay internamientos."}
          </p>
          <p className="mt-1 text-sm text-muted">
            Cuando internes a un paciente verás aquí sus constantes, fluidos y evolución.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {visibles.map((item) => {
            const alerta = sinConstantesRecientes(
              item.ultimaConstanteAt,
              new Date().toISOString(),
              item.ingresadoAt,
            );
            const dias = diasInternado(item.ingresadoAt, new Date().toISOString());
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => void openDetalle(item.id)}
                  className="form-card flex w-full flex-wrap items-center gap-3 text-left transition"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {item.petName}
                      {item.ubicacion ? (
                        <span className="badge">
                          {item.ubicacion}
                        </span>
                      ) : null}
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                          item.estado === "activo"
                            ? "badge badge-ok"
                            : "badge"
                        }`}
                      >
                        {INTERNAMIENTO_ESTADO_LABEL[item.estado]}
                      </span>
                      {alerta && item.estado === "activo" ? (
                        <span className="badge badge-danger">
                          Sin constantes
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 truncate text-sm text-muted">{item.motivoIngreso}</p>
                  </div>
                  <div className="text-right text-xs text-muted">
                    <p>
                      {item.estado === "activo" ? `${dias} día${dias === 1 ? "" : "s"}` : "Cerrado"}
                    </p>
                    <p>{formatFecha(item.ingresadoAt)}</p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function NuevoInternamiento({ clinicId, onCreado }: { clinicId: string; onCreado: () => void }) {
  const [pacientes, setPacientes] = useState<{ id: string; name: string }[]>([]);
  const [petId, setPetId] = useState("");
  const [motivoIngreso, setMotivoIngreso] = useState("");
  const [diagnosticoIngreso, setDiagnosticoIngreso] = useState("");
  const [ubicacion, setUbicacion] = useState("");
  const [notas, setNotas] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void (async () => {
        const res = await fetch(`/api/clinics/${clinicId}/patients`, { cache: "no-store" });
        const body = await res.json().catch(() => ({}));
        setPacientes(body.patients ?? body.pacientes ?? []);
      })();
    }, 0);
    return () => window.clearTimeout(id);
  }, [clinicId]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/hospitalization`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          petId,
          motivoIngreso,
          diagnosticoIngreso: diagnosticoIngreso || null,
          ubicacion: ubicacion || null,
          notas: notas || null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "No se pudo internar.");
      onCreado();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo internar.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={submit} className="form-card space-y-3">
      <p className="font-semibold">Nuevo internamiento</p>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Paciente">
          <select
            className={inputClass}
            value={petId}
            onChange={(event) => setPetId(event.target.value)}
            required
          >
            <option value="">Elige un paciente</option>
            {pacientes.map((paciente) => (
              <option key={paciente.id} value={paciente.id}>
                {paciente.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Ubicación" hint="Jaula, box o corral.">
          <input
            className={inputClass}
            value={ubicacion}
            onChange={(event) => setUbicacion(event.target.value)}
            placeholder="Jaula 3"
          />
        </Field>
      </div>
      <Field label="Motivo del ingreso">
        <input
          className={inputClass}
          value={motivoIngreso}
          onChange={(event) => setMotivoIngreso(event.target.value)}
          placeholder="Vómitos y decaimiento desde ayer"
          required
          minLength={3}
        />
      </Field>
      <Field label="Diagnóstico de ingreso">
        <input
          className={inputClass}
          value={diagnosticoIngreso}
          onChange={(event) => setDiagnosticoIngreso(event.target.value)}
          placeholder="Gastroenteritis"
        />
      </Field>
      <Field label="Notas">
        <textarea
          className={inputClass}
          rows={2}
          value={notas}
          onChange={(event) => setNotas(event.target.value)}
        />
      </Field>
      <button type="submit" className="btn btn-primary" disabled={enviando || !petId}>
        {enviando ? "Internando…" : "Internar"}
      </button>
    </form>
  );
}

type DetalleProps = {
  clinicId: string;
  canWrite: boolean;
  detalle: DetalleInternamiento;
  onBack: () => void;
  onReload: () => Promise<void>;
};

function DetalleInternamientoView({ clinicId, canWrite, detalle, onBack, onReload }: DetalleProps) {
  const [panel, setPanel] = useState<"constantes" | "fluidos" | "signos" | "tratamientos">(
    "constantes",
  );
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const ultima = detalle.evoluciones[0] ?? null;
  const pesoActual = ultima?.pesoKg ?? detalle.ultimoPesoKg;
  const dias = diasInternado(detalle.ingresadoAt, detalle.altaAt ?? new Date().toISOString());
  const abierto = detalle.estado === "activo";

  async function enviar(payload: Record<string, unknown>) {
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/hospitalization/${detalle.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "No se pudo guardar.");
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="mt-6 space-y-4">
      <button type="button" onClick={onBack} className="btn text-xs">
        ← Volver a la lista
      </button>

      <div className="form-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="section-title text-xl">{detalle.petName}</h2>
            <p className="mt-1 text-sm text-muted">{detalle.motivoIngreso}</p>
            {detalle.diagnosticoIngreso ? (
              <p className="mt-1 text-sm">
                <span className="text-muted">Diagnóstico: </span>
                {detalle.diagnosticoIngreso}
              </p>
            ) : null}
          </div>
          <div className="text-right text-xs text-muted">
            <span className={`badge ${abierto ? "badge-ok" : ""}`}>
              {INTERNAMIENTO_ESTADO_LABEL[detalle.estado]}
            </span>
            <p className="mt-1">{dias} día{dias === 1 ? "" : "s"} internado</p>
            <p>Ingreso: {formatFecha(detalle.ingresadoAt)}</p>
            {detalle.ubicacion ? <p>Ubicación: {detalle.ubicacion}</p> : null}
            {detalle.responsableName ? <p>A cargo: {detalle.responsableName}</p> : null}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Metric label="Peso" value={pesoActual !== null ? `${pesoActual} kg` : "—"} />
          <Metric
            label="Mantenimiento"
            value={
              mantenimientoMlDia(pesoActual) !== null
                ? `${mantenimientoMlDia(pesoActual)} ml/día`
                : "—"
            }
          />
          <Metric label="Constantes" value={String(detalle.evoluciones.length)} />
          <Metric label="Fluidos" value={String(detalle.fluidos.length)} />
        </div>

        {detalle.notas ? (
          <p className="mt-3 whitespace-pre-line text-sm text-muted">{detalle.notas}</p>
        ) : null}

        {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}

        {abierto && canWrite ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary text-xs"
              disabled={guardando}
              onClick={() => void enviar({ action: "cerrar", estado: "alta" })}
            >
              Dar de alta
            </button>
            <button
              type="button"
              className="btn text-xs"
              disabled={guardando}
              onClick={() => void enviar({ action: "cerrar", estado: "fallecido" })}
            >
              Registrar fallecimiento
            </button>
            <button
              type="button"
              className="btn text-xs"
              disabled={guardando}
              onClick={() => void enviar({ action: "cerrar", estado: "cancelado" })}
            >
              Anular internamiento
            </button>
          </div>
        ) : null}
      </div>

      {abierto && canWrite ? (
        <div className="clinic-tabs">
          <button
            type="button"
            className={`clinic-tab ${panel === "constantes" ? "clinic-tab-active" : ""}`}
            onClick={() => setPanel("constantes")}
          >
            Constantes
          </button>
          <button
            type="button"
            className={`clinic-tab ${panel === "fluidos" ? "clinic-tab-active" : ""}`}
            onClick={() => setPanel("fluidos")}
          >
            Fluidos
          </button>
          <button
            type="button"
            className={`clinic-tab ${panel === "signos" ? "clinic-tab-active" : ""}`}
            onClick={() => setPanel("signos")}
          >
            Signos clínicos
          </button>
          <button
            type="button"
            className={`clinic-tab ${panel === "tratamientos" ? "clinic-tab-active" : ""}`}
            onClick={() => setPanel("tratamientos")}
          >
            Tratamientos y notas
          </button>
        </div>
      ) : null}

      {abierto && canWrite && panel === "constantes" ? (
        <FormConstantes pesoActual={pesoActual} enviando={guardando} onSubmit={enviar} />
      ) : null}
      {abierto && canWrite && panel === "fluidos" ? (
        <FormFluidos pesoActual={pesoActual} enviando={guardando} onSubmit={enviar} />
      ) : null}
      {abierto && canWrite && panel === "signos" ? (
        <FormSignos enviando={guardando} onSubmit={enviar} />
      ) : null}
      {abierto && canWrite && panel === "tratamientos" ? (
        <>
          <FormTratamiento clinicId={clinicId} enviando={guardando} onSubmit={enviar} />
          <FormNota enviando={guardando} onSubmit={enviar} />
        </>
      ) : null}

      <TablaTratamientos tratamientos={detalle.tratamientos} />
      <TablaNotas notas={detalle.notasTurno} />
      <TablaConstantes evoluciones={detalle.evoluciones} />
      <TablaFluidos fluidos={detalle.fluidos} />
      <TablaSignos signos={detalle.signos} />
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="clinic-metric">
      <p className="clinic-metric-label">{label}</p>
      <p className="clinic-metric-value">{value}</p>
    </div>
  );
}

function numero(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value.replace(",", "."));
  return Number.isNaN(parsed) ? null : parsed;
}

function FormConstantes({
  pesoActual,
  enviando,
  onSubmit,
}: {
  pesoActual: number | null;
  enviando: boolean;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [temperatura, setTemperatura] = useState("");
  const [fc, setFc] = useState("");
  const [fr, setFr] = useState("");
  const [pas, setPas] = useState("");
  const [pad, setPad] = useState("");
  const [tllc, setTllc] = useState("");
  const [deshidratacion, setDeshidratacion] = useState("");
  const [peso, setPeso] = useState(pesoActual !== null ? String(pesoActual) : "");
  const [evolucion, setEvolucion] = useState("");

  const pam = presionArterialMedia(numero(pas), numero(pad));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await onSubmit({
      action: "evolucion",
      temperaturaC: numero(temperatura),
      fcLpm: numero(fc),
      frRpm: numero(fr),
      pas: numero(pas),
      pad: numero(pad),
      tllcSegundos: numero(tllc),
      deshidratacionPct: numero(deshidratacion),
      pesoKg: numero(peso),
      evolucion: evolucion || null,
    });
    setTemperatura("");
    setFc("");
    setFr("");
    setPas("");
    setPad("");
    setTllc("");
    setDeshidratacion("");
    setEvolucion("");
  }

  return (
    <form onSubmit={submit} className="form-card space-y-3">
      <p className="font-semibold">Nueva toma de constantes</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Temperatura (°C)">
          <input className={inputClass} value={temperatura} onChange={(e) => setTemperatura(e.target.value)} inputMode="decimal" />
        </Field>
        <Field label="FC (lpm)">
          <input className={inputClass} value={fc} onChange={(e) => setFc(e.target.value)} inputMode="numeric" />
        </Field>
        <Field label="FR (rpm)">
          <input className={inputClass} value={fr} onChange={(e) => setFr(e.target.value)} inputMode="numeric" />
        </Field>
        <Field label="PAS">
          <input className={inputClass} value={pas} onChange={(e) => setPas(e.target.value)} inputMode="numeric" />
        </Field>
        <Field label="PAD">
          <input className={inputClass} value={pad} onChange={(e) => setPad(e.target.value)} inputMode="numeric" />
        </Field>
        <Field label="PAM" hint="Calculada: (PAS + 2·PAD) / 3.">
          <input className={inputClass} value={pam ?? ""} readOnly placeholder="—" />
        </Field>
        <Field label="TLLC (s)">
          <input className={inputClass} value={tllc} onChange={(e) => setTllc(e.target.value)} inputMode="decimal" />
        </Field>
        <Field label="Deshidratación (%)">
          <input className={inputClass} value={deshidratacion} onChange={(e) => setDeshidratacion(e.target.value)} inputMode="decimal" />
        </Field>
        <Field label="Peso (kg)">
          <input className={inputClass} value={peso} onChange={(e) => setPeso(e.target.value)} inputMode="decimal" />
        </Field>
      </div>
      <Field label="Evolución">
        <textarea className={inputClass} rows={2} value={evolucion} onChange={(e) => setEvolucion(e.target.value)} placeholder="Más activo, comió la mitad de la ración." />
      </Field>
      <button type="submit" className="btn btn-primary" disabled={enviando}>
        {enviando ? "Guardando…" : "Registrar constantes"}
      </button>
    </form>
  );
}

function FormFluidos({
  pesoActual,
  enviando,
  onSubmit,
}: {
  pesoActual: number | null;
  enviando: boolean;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [solucion, setSolucion] = useState("");
  const [tipo, setTipo] = useState<string>("cristaloide");
  const [via, setVia] = useState<string>("iv_periferica");
  const [volumen, setVolumen] = useState("");
  const [horas, setHoras] = useState("");
  const [goteo, setGoteo] = useState("");
  const [aditivos, setAditivos] = useState("");

  const goteoSugerido = goteoGttMin(numero(volumen), numero(horas));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await onSubmit({
      action: "fluido",
      solucion,
      tipo,
      via,
      volumenMl: numero(volumen),
      duracionHoras: numero(horas),
      goteoGttMin: numero(goteo) ?? goteoSugerido,
      aditivos: aditivos || null,
    });
    setSolucion("");
    setVolumen("");
    setHoras("");
    setGoteo("");
    setAditivos("");
  }

  return (
    <form onSubmit={submit} className="form-card space-y-3">
      <p className="font-semibold">Nuevo fluido</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Solución">
          <input
            className={inputClass}
            list="soluciones"
            value={solucion}
            onChange={(e) => setSolucion(e.target.value)}
            required
            minLength={2}
            placeholder="Ringer lactato"
          />
          <datalist id="soluciones">
            {SOLUCIONES_FRECUENTES.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
        </Field>
        <Field label="Tipo">
          <select className={inputClass} value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {TIPO_FLUIDO_VALUES.map((value) => (
              <option key={value} value={value}>
                {TIPO_FLUIDO_LABEL[value]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Vía">
          <select className={inputClass} value={via} onChange={(e) => setVia(e.target.value)}>
            {VIA_FLUIDO_VALUES.map((value) => (
              <option key={value} value={value}>
                {VIA_FLUIDO_LABEL[value]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Volumen (ml)">
          <input className={inputClass} value={volumen} onChange={(e) => setVolumen(e.target.value)} inputMode="numeric" />
        </Field>
        <Field label="Duración (h)">
          <input className={inputClass} value={horas} onChange={(e) => setHoras(e.target.value)} inputMode="decimal" />
        </Field>
        <Field
          label="Goteo (gtt/min)"
          hint={
            goteoSugerido !== null
              ? `Sugerido: ${goteoSugerido} gtt/min. Deja vacío para usarlo.`
              : `Mantenimiento: ${mantenimientoMlDia(pesoActual) ?? "—"} ml/día.`
          }
        >
          <input
            className={inputClass}
            value={goteo}
            onChange={(e) => setGoteo(e.target.value)}
            inputMode="numeric"
            placeholder={goteoSugerido !== null ? String(goteoSugerido) : ""}
          />
        </Field>
      </div>
      <Field label="Aditivos">
        <input className={inputClass} value={aditivos} onChange={(e) => setAditivos(e.target.value)} placeholder="KCl 10 mEq" />
      </Field>
      <button type="submit" className="btn btn-primary" disabled={enviando || solucion.trim().length < 2}>
        {enviando ? "Guardando…" : "Registrar fluido"}
      </button>
    </form>
  );
}

function FormSignos({
  enviando,
  onSubmit,
}: {
  enviando: boolean;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [mucosas, setMucosas] = useState("");
  const [heces, setHeces] = useState("");
  const [bristol, setBristol] = useState("");
  const [vomito, setVomito] = useState("");
  const [diarrea, setDiarrea] = useState("");
  const [orina, setOrina] = useState("");
  const [agua, setAgua] = useState("");
  const [alimento, setAlimento] = useState("");
  const [glucemia, setGlucemia] = useState("");
  const [notas, setNotas] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await onSubmit({
      action: "signo",
      mucosas: mucosas || null,
      heces: heces || null,
      bristol: numero(bristol),
      vomito: numero(vomito),
      diarrea: numero(diarrea),
      orinaMl: numero(orina),
      agua: agua || null,
      alimento: alimento || null,
      glucemiaMgDl: numero(glucemia),
      notas: notas || null,
    });
    setVomito("");
    setDiarrea("");
    setGlucemia("");
    setNotas("");
  }

  return (
    <form onSubmit={submit} className="form-card space-y-3">
      <p className="font-semibold">Nuevos signos clínicos</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Mucosas">
          <select className={inputClass} value={mucosas} onChange={(e) => setMucosas(e.target.value)}>
            <option value="">Sin dato</option>
            {MUCOSAS_VALUES.map((value) => (
              <option key={value} value={value}>
                {MUCOSAS_LABEL[value]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Heces">
          <select className={inputClass} value={heces} onChange={(e) => setHeces(e.target.value)}>
            <option value="">Sin dato</option>
            {HECES_VALUES.map((value) => (
              <option key={value} value={value}>
                {HECES_LABEL[value]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Bristol (1-7)" hint={bristol ? BRISTOL_LABEL[Number(bristol)] : undefined}>
          <select className={inputClass} value={bristol} onChange={(e) => setBristol(e.target.value)}>
            <option value="">Sin dato</option>
            {[1, 2, 3, 4, 5, 6, 7].map((value) => (
              <option key={value} value={value}>
                {value} · {BRISTOL_LABEL[value]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Vómitos">
          <input className={inputClass} value={vomito} onChange={(e) => setVomito(e.target.value)} inputMode="numeric" />
        </Field>
        <Field label="Diarreas">
          <input className={inputClass} value={diarrea} onChange={(e) => setDiarrea(e.target.value)} inputMode="numeric" />
        </Field>
        <Field label="Orina (ml)">
          <input className={inputClass} value={orina} onChange={(e) => setOrina(e.target.value)} inputMode="numeric" />
        </Field>
        <Field label="Agua">
          <select className={inputClass} value={agua} onChange={(e) => setAgua(e.target.value)}>
            <option value="">Sin dato</option>
            {CONSUMO_VALUES.map((value) => (
              <option key={value} value={value}>
                {CONSUMO_LABEL[value]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Alimento">
          <select className={inputClass} value={alimento} onChange={(e) => setAlimento(e.target.value)}>
            <option value="">Sin dato</option>
            {CONSUMO_VALUES.map((value) => (
              <option key={value} value={value}>
                {CONSUMO_LABEL[value]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Glucemia (mg/dl)">
          <input className={inputClass} value={glucemia} onChange={(e) => setGlucemia(e.target.value)} inputMode="numeric" />
        </Field>
      </div>
      <Field label="Notas">
        <textarea className={inputClass} rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} />
      </Field>
      <button type="submit" className="btn btn-primary" disabled={enviando}>
        {enviando ? "Guardando…" : "Registrar signos"}
      </button>
    </form>
  );
}

function Celda({ valor, campo }: { valor: number | null; campo: string }) {
  const alerta = fueraDeRango(campo, valor);
  return (
    <td className={`text-right ${alerta ? "font-semibold text-red-700" : ""}`}>
      {valor ?? "—"}
    </td>
  );
}

function TablaConstantes({ evoluciones }: { evoluciones: Evolucion[] }) {
  if (evoluciones.length === 0) {
    return (
      <div className="form-card">
        <p className="font-semibold">Constantes</p>
        <p className="mt-1 text-sm text-muted">Todavía no se registró ninguna toma.</p>
      </div>
    );
  }

  return (
    <div className="form-card">
      <p className="font-semibold">Constantes</p>
      <div className="mt-2 clinic-table-wrap overflow-x-auto">
        <table className="clinic-table">
          <thead>
            <tr>
              <th className="text-left">Hora</th>
              <th className="text-right">T°</th>
              <th className="text-right">FC</th>
              <th className="text-right">FR</th>
              <th className="text-right">PAS</th>
              <th className="text-right">PAD</th>
              <th className="text-right">PAM</th>
              <th className="text-right">TLLC</th>
              <th className="text-right">Desh.</th>
              <th className="text-right">Peso</th>
              <th className="text-left">Evolución</th>
            </tr>
          </thead>
          <tbody>
            {evoluciones.map((item) => (
              <tr key={item.id}>
                <td className="whitespace-nowrap">{formatFecha(item.registradoAt)}</td>
                <Celda valor={item.temperaturaC} campo="temperaturaC" />
                <Celda valor={item.fcLpm} campo="fcLpm" />
                <Celda valor={item.frRpm} campo="frRpm" />
                <Celda valor={item.pas} campo="pas" />
                <td className="text-right">{item.pad ?? "—"}</td>
                <td className="text-right">{presionArterialMedia(item.pas, item.pad) ?? "—"}</td>
                <Celda valor={item.tllcSegundos} campo="tllcSegundos" />
                <td className="text-right">
                  {item.deshidratacionPct !== null ? `${item.deshidratacionPct}%` : "—"}
                </td>
                <td className="text-right">{item.pesoKg !== null ? `${item.pesoKg} kg` : "—"}</td>
                <td className="max-w-xs truncate" title={item.evolucion ?? ""}>
                  {item.evolucion ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TablaFluidos({ fluidos }: { fluidos: Fluido[] }) {
  if (fluidos.length === 0) {
    return (
      <div className="form-card">
        <p className="font-semibold">Fluidos</p>
        <p className="mt-1 text-sm text-muted">No se registró fluidoterapia.</p>
      </div>
    );
  }

  return (
    <div className="form-card">
      <p className="font-semibold">Fluidos</p>
      <div className="mt-2 clinic-table-wrap overflow-x-auto">
        <table className="clinic-table">
          <thead>
            <tr>
              <th className="text-left">Hora</th>
              <th className="text-left">Solución</th>
              <th className="text-left">Tipo</th>
              <th className="text-left">Vía</th>
              <th className="text-right">Volumen</th>
              <th className="text-right">Goteo</th>
              <th className="text-right">Duración</th>
              <th className="text-left">Aditivos</th>
            </tr>
          </thead>
          <tbody>
            {fluidos.map((item) => (
              <tr key={item.id}>
                <td className="whitespace-nowrap">{formatFecha(item.registradoAt)}</td>
                <td>{item.solucion}</td>
                <td>{TIPO_FLUIDO_LABEL[item.tipo as keyof typeof TIPO_FLUIDO_LABEL] ?? item.tipo}</td>
                <td>{VIA_FLUIDO_LABEL[item.via as keyof typeof VIA_FLUIDO_LABEL] ?? item.via}</td>
                <td className="text-right">{item.volumenMl !== null ? `${item.volumenMl} ml` : "—"}</td>
                <td className="text-right">
                  {item.goteoGttMin !== null ? `${item.goteoGttMin} gtt/min` : "—"}
                </td>
                <td className="text-right">
                  {item.duracionHoras !== null ? `${item.duracionHoras} h` : "—"}
                </td>
                <td className="max-w-xs truncate" title={item.aditivos ?? ""}>
                  {item.aditivos ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TablaSignos({ signos }: { signos: Signo[] }) {
  if (signos.length === 0) {
    return (
      <div className="form-card">
        <p className="font-semibold">Signos clínicos</p>
        <p className="mt-1 text-sm text-muted">Sin registros de signos.</p>
      </div>
    );
  }

  return (
    <div className="form-card">
      <p className="font-semibold">Signos clínicos</p>
      <div className="mt-2 clinic-table-wrap overflow-x-auto">
        <table className="clinic-table">
          <thead>
            <tr>
              <th className="text-left">Hora</th>
              <th className="text-left">Mucosas</th>
              <th className="text-left">Heces</th>
              <th className="text-right">Bristol</th>
              <th className="text-right">Vómitos</th>
              <th className="text-right">Diarreas</th>
              <th className="text-right">Orina</th>
              <th className="text-left">Agua</th>
              <th className="text-left">Alimento</th>
              <th className="text-right">Glucemia</th>
              <th className="text-left">Notas</th>
            </tr>
          </thead>
          <tbody>
            {signos.map((item) => (
              <tr key={item.id}>
                <td className="whitespace-nowrap">{formatFecha(item.registradoAt)}</td>
                <td>{item.mucosas ? (MUCOSAS_LABEL[item.mucosas as keyof typeof MUCOSAS_LABEL] ?? item.mucosas) : "—"}</td>
                <td>{item.heces ? (HECES_LABEL[item.heces as keyof typeof HECES_LABEL] ?? item.heces) : "—"}</td>
                <td className="text-right">{item.bristol ?? "—"}</td>
                <td className="text-right">{item.vomito ?? "—"}</td>
                <td className="text-right">{item.diarrea ?? "—"}</td>
                <td className="text-right">{item.orinaMl !== null ? `${item.orinaMl} ml` : "—"}</td>
                <td>{item.agua ? (CONSUMO_LABEL[item.agua as keyof typeof CONSUMO_LABEL] ?? item.agua) : "—"}</td>
                <td>{item.alimento ? (CONSUMO_LABEL[item.alimento as keyof typeof CONSUMO_LABEL] ?? item.alimento) : "—"}</td>
                <td className="text-right">{item.glucemiaMgDl ?? "—"}</td>
                <td className="max-w-xs truncate" title={item.notas ?? ""}>
                  {item.notas ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FormTratamiento({
  clinicId,
  enviando,
  onSubmit,
}: {
  clinicId: string;
  enviando: boolean;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [servicios, setServicios] = useState<{ id: string; name: string; category: string }[]>([]);
  const [serviceId, setServiceId] = useState("");
  const [detalle, setDetalle] = useState("");

  useEffect(() => {
    const id = window.setTimeout(() => {
      void (async () => {
        const res = await fetch(`/api/clinics/${clinicId}/services`, { cache: "no-store" });
        const body = await res.json().catch(() => ({}));
        setServicios(body.services ?? []);
      })();
    }, 0);
    return () => window.clearTimeout(id);
  }, [clinicId]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await onSubmit({ action: "tratamiento", serviceId: serviceId || null, detalle });
    setDetalle("");
    setServiceId("");
  }

  return (
    <form onSubmit={submit} className="form-card space-y-3">
      <p className="font-semibold">Tratamiento administrado</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Servicio (opcional)" hint="Si no está tarifado, déjalo vacío.">
          <select
            className={inputClass}
            value={serviceId}
            onChange={(event) => setServiceId(event.target.value)}
          >
            <option value="">Sin servicio del catálogo</option>
            {servicios.map((servicio) => (
              <option key={servicio.id} value={servicio.id}>
                {servicio.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Detalle" hint="Qué y cuánto: es lo que se lee en la ronda.">
          <input
            className={inputClass}
            value={detalle}
            onChange={(event) => setDetalle(event.target.value)}
            placeholder="Metoclopramida 0.5 mg/kg IV"
            required
            minLength={2}
          />
        </Field>
      </div>
      <button type="submit" className="btn btn-primary" disabled={enviando || detalle.trim().length < 2}>
        {enviando ? "Guardando…" : "Registrar tratamiento"}
      </button>
    </form>
  );
}

function FormNota({
  enviando,
  onSubmit,
}: {
  enviando: boolean;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [titulo, setTitulo] = useState("");
  const [cuerpo, setCuerpo] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await onSubmit({ action: "nota", titulo: titulo || null, cuerpo });
    setTitulo("");
    setCuerpo("");
  }

  return (
    <form onSubmit={submit} className="form-card space-y-3">
      <p className="font-semibold">Nota de turno</p>
      <Field label="Título (opcional)">
        <input
          className={inputClass}
          value={titulo}
          onChange={(event) => setTitulo(event.target.value)}
          placeholder="Turno noche"
        />
      </Field>
      <Field label="Nota">
        <textarea
          className={inputClass}
          rows={3}
          value={cuerpo}
          onChange={(event) => setCuerpo(event.target.value)}
          placeholder="Durmió bien. Comió a las 6. Sin vómitos."
          required
          minLength={2}
        />
      </Field>
      <button type="submit" className="btn btn-primary" disabled={enviando || cuerpo.trim().length < 2}>
        {enviando ? "Guardando…" : "Registrar nota"}
      </button>
    </form>
  );
}

function TablaTratamientos({ tratamientos }: { tratamientos: Tratamiento[] }) {
  if (tratamientos.length === 0) {
    return (
      <div className="form-card">
        <p className="font-semibold">Tratamientos</p>
        <p className="mt-1 text-sm text-muted">No se registró ningún tratamiento.</p>
      </div>
    );
  }

  return (
    <div className="form-card">
      <p className="font-semibold">Tratamientos</p>
      <div className="mt-2 clinic-table-wrap overflow-x-auto">
        <table className="clinic-table">
          <thead>
            <tr>
              <th className="text-left">Hora</th>
              <th className="text-left">Detalle</th>
              <th className="text-left">Servicio</th>
            </tr>
          </thead>
          <tbody>
            {tratamientos.map((item) => (
              <tr key={item.id}>
                <td className="whitespace-nowrap">{formatFecha(item.registradoAt)}</td>
                <td>{item.detalle}</td>
                <td>{item.serviceName ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TablaNotas({ notas }: { notas: NotaTurno[] }) {
  if (notas.length === 0) {
    return (
      <div className="form-card">
        <p className="font-semibold">Notas de turno</p>
        <p className="mt-1 text-sm text-muted">Sin notas registradas.</p>
      </div>
    );
  }

  return (
    <div className="form-card">
      <p className="font-semibold">Notas de turno</p>
      <ul className="mt-2 space-y-2">
        {notas.map((item) => (
          <li key={item.id} className="rounded-xl bg-surface-2 px-3 py-2">
            <p className="flex flex-wrap items-baseline gap-2 text-xs text-muted">
              <span>{formatFecha(item.registradoAt)}</span>
              {item.titulo ? <span className="font-semibold">{item.titulo}</span> : null}
            </p>
            <p className="mt-1 whitespace-pre-line text-sm">{item.cuerpo}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
