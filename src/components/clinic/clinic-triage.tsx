"use client";

import { AlertTriangle, CheckCircle2, Loader2, Plus, Stethoscope } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import {
  HALLAZGOS,
  HIDRATACION_LABEL,
  HIDRATACION_VALUES,
  PRIORIDAD_LABEL,
  RECOMENDACIONES,
  SISTEMA_LABEL,
  TRIAJE_STATUS_LABEL,
  etiquetaHallazgo,
  etiquetaRecomendacion,
  evaluarConstantes,
  prioridad,
  type ConstantesTriaje,
  type SistemaExamen,
  type TriajeStatus,
} from "@/lib/clinic/triage";

type Triaje = {
  id: string;
  petId: string;
  petName: string;
  ownerName: string | null;
  attendedAt: string;
  status: TriajeStatus;
  weightKg: number | null;
  temperatureC: number | null;
  fcLpm: number | null;
  frRpm: number | null;
  tllcSegundos: number | null;
  hydration: string | null;
  painScore: number | null;
  exam: Record<SistemaExamen, string[]>;
  recommendations: string[];
  notes: string | null;
};

type Paciente = { id: string; name: string };

const SISTEMAS: SistemaExamen[] = ["eyes", "ears", "skin", "mouth", "coat"];

const STATUS_STYLE: Record<TriajeStatus, string> = {
  pendiente: "bg-amber-50 text-amber-800",
  atendido: "bg-emerald-50 text-emerald-800",
  descartado: "bg-slate-100 text-slate-500",
};

function formatHora(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "—";
  return fecha.toLocaleString("es-PE", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ClinicTriage({
  clinicId,
  canWrite,
  fixedPetId,
}: {
  clinicId: string;
  canWrite: boolean;
  fixedPetId?: string;
}) {
  const [triajes, setTriajes] = useState<Triaje[]>([]);
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [abrirForm, setAbrirForm] = useState(false);
  const [filtro, setFiltro] = useState<"pendiente" | "todos">("pendiente");

  const load = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const url = fixedPetId
        ? `/api/clinics/${clinicId}/triages?petId=${encodeURIComponent(fixedPetId)}`
        : `/api/clinics/${clinicId}/triages`;
      const res = await fetch(url, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "No se pudieron cargar los triajes.");
      setTriajes(body.triages ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar.");
    } finally {
      setCargando(false);
    }
  }, [clinicId, fixedPetId]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  useEffect(() => {
    if (fixedPetId) return;
    const id = window.setTimeout(() => {
      void (async () => {
        const res = await fetch(`/api/clinics/${clinicId}/patients`, { cache: "no-store" });
        const body = await res.json().catch(() => ({}));
        setPacientes(body.patients ?? []);
      })();
    }, 0);
    return () => window.clearTimeout(id);
  }, [clinicId, fixedPetId]);

  async function cambiarEstado(id: string, status: TriajeStatus) {
    const res = await fetch(`/api/clinics/${clinicId}/triages/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error ?? "No se pudo cambiar el estado.");
      return;
    }
    void load();
  }

  const visibles = filtro === "pendiente" ? triajes.filter((t) => t.status === "pendiente") : triajes;

  return (
    <div className="mt-6 space-y-4">
      <div className="clinic-tabs">
        <button
          type="button"
          className={`clinic-tab ${filtro === "pendiente" ? "clinic-tab-active" : ""}`}
          onClick={() => setFiltro("pendiente")}
        >
          Pendientes ({triajes.filter((t) => t.status === "pendiente").length})
        </button>
        <button
          type="button"
          className={`clinic-tab ${filtro === "todos" ? "clinic-tab-active" : ""}`}
          onClick={() => setFiltro("todos")}
        >
          Todos
        </button>
      </div>

      {error ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {canWrite ? (
        <button type="button" className="btn btn-primary" onClick={() => setAbrirForm((v) => !v)}>
          <Plus className="h-4 w-4" /> {abrirForm ? "Cerrar" : "Nuevo triaje"}
        </button>
      ) : null}

      {abrirForm && canWrite ? (
        <FormularioTriaje
          clinicId={clinicId}
          pacientes={pacientes}
          fixedPetId={fixedPetId}
          onCreado={() => {
            setAbrirForm(false);
            void load();
          }}
        />
      ) : null}

      {cargando ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </p>
      ) : null}

      {!cargando && visibles.length === 0 ? (
        <div className="form-card">
          <p className="flex items-center gap-2 font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" /> Sin triajes pendientes
          </p>
          <p className="mt-1 text-sm text-muted">
            Registra uno cuando llegue un paciente para que el veterinario llegue con el examen
            hecho.
          </p>
        </div>
      ) : null}

      {visibles.map((item) => {
        const alertas = evaluarConstantes({
          temperatureC: item.temperatureC,
          fcLpm: item.fcLpm,
          frRpm: item.frRpm,
          tllcSegundos: item.tllcSegundos,
          hydration: item.hydration,
          painScore: item.painScore,
        });
        const prio = prioridad({
          temperatureC: item.temperatureC,
          fcLpm: item.fcLpm,
          frRpm: item.frRpm,
          tllcSegundos: item.tllcSegundos,
          hydration: item.hydration,
          painScore: item.painScore,
        });
        return (
          <div key={item.id} className="form-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold">
                  {item.petName}
                  {item.ownerName ? (
                    <span className="text-sm font-normal text-muted"> · {item.ownerName}</span>
                  ) : null}
                </p>
                <p className="text-xs text-muted">{formatHora(item.attendedAt)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {prio < 3 ? (
                  <span className={`badge ${prio === 1 ? "badge-danger" : ""}`}>
                    {PRIORIDAD_LABEL[prio]}
                  </span>
                ) : null}
                <span className={`badge ${STATUS_STYLE[item.status]}`}>
                  {TRIAJE_STATUS_LABEL[item.status]}
                </span>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
              {item.weightKg !== null ? <span>{item.weightKg} kg</span> : null}
              {item.temperatureC !== null ? <span>{item.temperatureC} °C</span> : null}
              {item.fcLpm !== null ? <span>FC {item.fcLpm}</span> : null}
              {item.frRpm !== null ? <span>FR {item.frRpm}</span> : null}
              {item.tllcSegundos !== null ? <span>TLLC {item.tllcSegundos}s</span> : null}
              {item.painScore !== null ? <span>Dolor {item.painScore}/10</span> : null}
              {item.hydration ? (
                <span>
                  Hidratación:{" "}
                  {HIDRATACION_LABEL[item.hydration as keyof typeof HIDRATACION_LABEL] ??
                    item.hydration}
                </span>
              ) : null}
            </div>

            {alertas.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {alertas.map((alerta) => (
                  <li
                    key={alerta.campo}
                    className="flex items-center gap-1.5 text-sm text-amber-800"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" /> {alerta.mensaje}
                  </li>
                ))}
              </ul>
            ) : null}

            <ul className="mt-2 space-y-0.5 text-sm">
              {SISTEMAS.filter((s) => item.exam[s]?.length > 0).map((sistema) => (
                <li key={sistema}>
                  <span className="text-muted">{SISTEMA_LABEL[sistema]}:</span>{" "}
                  {item.exam[sistema].map((code) => etiquetaHallazgo(sistema, code)).join(", ")}
                </li>
              ))}
            </ul>

            {item.recommendations.length > 0 ? (
              <div className="mt-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Recomendado
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {item.recommendations.map((code) => (
                    <span
                      key={code}
                      className="rounded-full border border-[#e2efe7] px-2 py-0.5 text-xs"
                    >
                      {etiquetaRecomendacion(code)}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {item.notes ? (
              <p className="mt-2 whitespace-pre-line text-sm text-muted">{item.notes}</p>
            ) : null}

            {canWrite && item.status === "pendiente" ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn"
                  onClick={() => void cambiarEstado(item.id, "atendido")}
                >
                  <Stethoscope className="h-4 w-4" /> Marcar atendido
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => void cambiarEstado(item.id, "descartado")}
                >
                  Se fue sin consulta
                </button>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function FormularioTriaje({
  clinicId,
  pacientes,
  fixedPetId,
  onCreado,
}: {
  clinicId: string;
  pacientes: Paciente[];
  fixedPetId?: string;
  onCreado: () => void;
}) {
  const [petId, setPetId] = useState(fixedPetId ?? "");
  const [constantes, setConstantes] = useState<ConstantesTriaje>({
    temperatureC: null,
    fcLpm: null,
    frRpm: null,
    tllcSegundos: null,
    hydration: null,
    painScore: null,
  });
  const [peso, setPeso] = useState("");
  const [exam, setExam] = useState<Record<SistemaExamen, string[]>>({
    eyes: [],
    ears: [],
    skin: [],
    mouth: [],
    coat: [],
  });
  const [recomendaciones, setRecomendaciones] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleHallazgo(sistema: SistemaExamen, code: string) {
    setExam((prev) => ({
      ...prev,
      [sistema]: prev[sistema].includes(code)
        ? prev[sistema].filter((c) => c !== code)
        : [...prev[sistema], code],
    }));
  }

  function toggleRecomendacion(code: string) {
    setRecomendaciones((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  }

  function numero(valor: string): number | null {
    if (valor.trim() === "") return null;
    const n = Number(valor);
    return Number.isFinite(n) ? n : null;
  }

  const alertas = evaluarConstantes(constantes);
  const prio = prioridad(constantes);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/triages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          petId,
          ...constantes,
          weightKg: numero(peso),
          exam,
          recommendations: recomendaciones,
          notes: notes || null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "No se pudo registrar el triaje.");
      onCreado();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={submit} className="form-card grid gap-4">
      <h3 className="font-semibold">Nuevo triaje</h3>

      {error ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {fixedPetId ? null : (
        <label className="block max-w-xs">
          <span className="field-label">Paciente</span>
          <select
            className="field-control"
            value={petId}
            onChange={(event) => setPetId(event.target.value)}
            required
          >
            <option value="">— Elegir —</option>
            {pacientes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="field-label">Peso (kg)</span>
          <input
            type="number"
            step="0.01"
            min="0.01"
            className="field-control"
            value={peso}
            onChange={(event) => setPeso(event.target.value)}
            placeholder="—"
          />
        </label>
        <label className="block">
          <span className="field-label">Temperatura (°C)</span>
          <input
            type="number"
            step="0.1"
            className="field-control"
            onChange={(event) =>
              setConstantes((prev) => ({ ...prev, temperatureC: numero(event.target.value) }))
            }
            placeholder="38.5"
          />
        </label>
        <label className="block">
          <span className="field-label">FC (lpm)</span>
          <input
            type="number"
            className="field-control"
            onChange={(event) =>
              setConstantes((prev) => ({ ...prev, fcLpm: numero(event.target.value) }))
            }
            placeholder="110"
          />
        </label>
        <label className="block">
          <span className="field-label">FR (rpm)</span>
          <input
            type="number"
            className="field-control"
            onChange={(event) =>
              setConstantes((prev) => ({ ...prev, frRpm: numero(event.target.value) }))
            }
            placeholder="28"
          />
        </label>
        <label className="block">
          <span className="field-label">TLLC (s)</span>
          <input
            type="number"
            className="field-control"
            onChange={(event) =>
              setConstantes((prev) => ({ ...prev, tllcSegundos: numero(event.target.value) }))
            }
            placeholder="1"
          />
        </label>
        <label className="block">
          <span className="field-label">Dolor (0–10)</span>
          <input
            type="number"
            min="0"
            max="10"
            className="field-control"
            onChange={(event) =>
              setConstantes((prev) => ({ ...prev, painScore: numero(event.target.value) }))
            }
            placeholder="0"
          />
        </label>
      </div>

      <label className="block max-w-xs">
        <span className="field-label">Hidratación</span>
        <select
          className="field-control"
          value={constantes.hydration ?? ""}
          onChange={(event) =>
            setConstantes((prev) => ({ ...prev, hydration: event.target.value || null }))
          }
        >
          <option value="">—</option>
          {HIDRATACION_VALUES.map((valor) => (
            <option key={valor} value={valor}>
              {HIDRATACION_LABEL[valor]}
            </option>
          ))}
        </select>
      </label>

      {alertas.length > 0 ? (
        <ul className="space-y-1 rounded-xl bg-amber-50 px-3 py-2">
          {alertas.map((alerta) => (
            <li key={alerta.campo} className="text-sm text-amber-900">
              <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
              {alerta.mensaje}
            </li>
          ))}
          <li className="text-xs text-amber-800">Prioridad: {PRIORIDAD_LABEL[prio]}</li>
        </ul>
      ) : null}

      <div>
        <span className="field-label">Examen por sistemas</span>
        <div className="mt-2 space-y-3">
          {SISTEMAS.map((sistema) => (
            <div key={sistema}>
              <p className="text-sm font-medium">{SISTEMA_LABEL[sistema]}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {HALLAZGOS[sistema].map((hallazgo) => {
                  const marcado = exam[sistema].includes(hallazgo.code);
                  return (
                    <button
                      key={hallazgo.code}
                      type="button"
                      onClick={() => toggleHallazgo(sistema, hallazgo.code)}
                      className={`rounded-full border px-2.5 py-1 text-xs ${
                        marcado
                          ? "border-[#1a7f4b] bg-[#eaf6ef] font-medium text-[#1a7f4b]"
                          : "border-[#e2efe7] text-muted"
                      }`}
                    >
                      {hallazgo.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted">
          Lo que no se marque se considera normal en ese sistema.
        </p>
      </div>

      <div>
        <span className="field-label">Recomendaciones para el veterinario</span>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {RECOMENDACIONES.map((rec) => {
            const marcado = recomendaciones.includes(rec.code);
            return (
              <button
                key={rec.code}
                type="button"
                onClick={() => toggleRecomendacion(rec.code)}
                className={`rounded-full border px-2.5 py-1 text-xs ${
                  marcado
                    ? "border-[#1a7f4b] bg-[#eaf6ef] font-medium text-[#1a7f4b]"
                    : "border-[#e2efe7] text-muted"
                }`}
              >
                {rec.label}
              </button>
            );
          })}
        </div>
      </div>

      <label className="block">
        <span className="field-label">Notas</span>
        <textarea
          className="field-control"
          rows={2}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Cómo llegó, qué reporta el tutor"
        />
      </label>

      <button type="submit" className="btn btn-primary" disabled={enviando || !petId}>
        {enviando ? "Guardando…" : "Registrar triaje"}
      </button>
    </form>
  );
}
