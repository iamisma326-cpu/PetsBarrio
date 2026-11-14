"use client";

import { AlertTriangle, CalendarClock, CheckCircle2, Loader2, MessageCircle, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { todayInLima } from "@/lib/clinic/batch-format";
import {
  APPETITE_LABEL,
  APPETITE_VALUES,
  FRECUENCIAS_SUGERIDAS,
  PREVENTIVE_KIND_LABEL,
  PREVENTIVE_KIND_VALUES,
  buildPreventiveMessage,
  diasHasta,
  estadoPlan,
  ESTADO_PLAN_LABEL,
  etiquetaFrecuencia,
  type PreventiveKind,
} from "@/lib/clinic/preventive";

type Paciente = { id: string; name: string; speciesCode: string };

type Servicio = { id: string; name: string; priceCents: number };

type Aplicacion = {
  id: string;
  kind: PreventiveKind;
  petId: string;
  petName: string;
  ownerName: string | null;
  productName: string;
  complementaryName: string | null;
  frequencyDays: number | null;
  appliedAt: string;
  nextDueAt: string | null;
  nextProductName: string | null;
  weightKg: number | null;
  anamnesis: string | null;
  feces: string | null;
  appetite: string | null;
  notes: string | null;
};

type Pendiente = {
  petId: string;
  petName: string;
  ownerName: string | null;
  kind: PreventiveKind;
  nextDueAt: string;
  nextProductName: string | null;
};

const ESTADO_STYLE: Record<string, string> = {
  sin_plan: "bg-slate-100 text-slate-600",
  al_dia: "bg-emerald-50 text-emerald-800",
  por_vencer: "bg-amber-50 text-amber-800",
  vencido: "bg-red-50 text-red-700",
};

function formatFecha(iso: string | null): string {
  if (!iso) return "—";
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "—";
  return fecha.toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "numeric" });
}

export function ClinicPreventive({
  clinicId,
  canWrite,
  fixedPetId,
  petName,
}: {
  clinicId: string;
  canWrite: boolean;
  fixedPetId?: string;
  petName?: string;
}) {
  const [pestana, setPestana] = useState<"vencer" | "historial">("vencer");
  const [pendientes, setPendientes] = useState<Pendiente[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [historial, setHistorial] = useState<Aplicacion[]>([]);
  const [petSeleccionada, setPetSeleccionada] = useState(fixedPetId ?? "");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [abrirForm, setAbrirForm] = useState(false);

  const load = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      if (petSeleccionada) {
        const res = await fetch(
          `/api/clinics/${clinicId}/preventive?petId=${encodeURIComponent(petSeleccionada)}`,
          { cache: "no-store" },
        );
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? "No se pudo cargar el historial.");
        setHistorial(body.treatments ?? []);
      }

      const res = await fetch(`/api/clinics/${clinicId}/preventive`, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "No se pudieron cargar los planes.");
      setPendientes(body.due ?? []);
      setServicios(body.services ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar.");
    } finally {
      setCargando(false);
    }
  }, [clinicId, petSeleccionada]);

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

  const ahora = new Date().toISOString();

  return (
    <div className="mt-6 space-y-4">
      <div className="clinic-tabs">
        <button
          type="button"
          className={`clinic-tab ${pestana === "vencer" ? "clinic-tab-active" : ""}`}
          onClick={() => setPestana("vencer")}
        >
          Por vencer y vencidos
        </button>
        <button
          type="button"
          className={`clinic-tab ${pestana === "historial" ? "clinic-tab-active" : ""}`}
          onClick={() => setPestana("historial")}
        >
          Historial
        </button>
      </div>

      {error ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {canWrite ? (
        <button type="button" className="btn btn-primary" onClick={() => setAbrirForm((v) => !v)}>
          <Plus className="h-4 w-4" /> {abrirForm ? "Cerrar" : "Registrar aplicación"}
        </button>
      ) : null}

      {abrirForm && canWrite ? (
        <FormularioAplicacion
          clinicId={clinicId}
          pacientes={pacientes}
          servicios={servicios}
          fixedPetId={fixedPetId}
          onCreada={() => {
            setAbrirForm(false);
            void load();
          }}
        />
      ) : null}

      {pestana === "vencer" ? (
        <ListaPendientes
          pendientes={pendientes}
          cargando={cargando}
          ahora={ahora}
          clinicId={clinicId}
          clinicName=""
        />
      ) : (
        <Historial
          historial={historial}
          cargando={cargando}
          ahora={ahora}
          pacientes={pacientes}
          fixedPetId={fixedPetId}
          petName={petName}
          petSeleccionada={petSeleccionada}
          onPetChange={setPetSeleccionada}
        />
      )}
    </div>
  );
}

function ListaPendientes({
  pendientes,
  cargando,
  ahora,
  clinicId,
  clinicName,
}: {
  pendientes: Pendiente[];
  cargando: boolean;
  ahora: string;
  clinicId: string;
  clinicName: string;
}) {
  if (cargando) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
      </p>
    );
  }

  if (pendientes.length === 0) {
    return (
      <div className="form-card">
        <p className="flex items-center gap-2 font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" /> Nada por vencer
        </p>
        <p className="mt-1 text-sm text-muted">
          No hay antipulgas ni desparasitaciones que venzan esta semana.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {pendientes.map((item) => {
        const dias = diasHasta(item.nextDueAt, ahora) ?? 0;
        const vencido = dias < 0;
        const mensaje = buildPreventiveMessage({
          petName: item.petName,
          kind: item.kind,
          nextDueAt: item.nextDueAt,
          clinicName,
        });
        return (
          <div
            key={`${item.petId}-${item.kind}`}
            className="form-card flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="font-semibold">
                {item.petName}{" "}
                <span className="text-sm font-normal text-muted">
                  · {PREVENTIVE_KIND_LABEL[item.kind]}
                </span>
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted">
                {vencido ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
                ) : (
                  <CalendarClock className="h-3.5 w-3.5 text-amber-600" />
                )}
                {vencido
                  ? `Venció hace ${Math.abs(dias)} día${Math.abs(dias) === 1 ? "" : "s"}`
                  : `Vence en ${dias} día${dias === 1 ? "" : "s"}`}
                {" · "}
                {formatFecha(item.nextDueAt)}
              </p>
              {item.ownerName ? (
                <p className="text-xs text-muted">Tutor: {item.ownerName}</p>
              ) : null}
            </div>
            <a
              className="btn"
              href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle className="h-4 w-4" /> Avisar
            </a>
          </div>
        );
      })}
      <p className="text-xs text-muted">
        Clínica {clinicId.slice(0, 8)}… · el aviso abre WhatsApp con el mensaje escrito.
      </p>
    </div>
  );
}

function Historial({
  historial,
  cargando,
  ahora,
  pacientes,
  fixedPetId,
  petName,
  petSeleccionada,
  onPetChange,
}: {
  historial: Aplicacion[];
  cargando: boolean;
  ahora: string;
  pacientes: Paciente[];
  fixedPetId?: string;
  petName?: string;
  petSeleccionada: string;
  onPetChange: (id: string) => void;
}) {
  return (
    <div className="space-y-3">
      {fixedPetId ? null : (
        <label className="block max-w-xs">
          <span className="field-label">Paciente</span>
          <select
            className="field-control"
            value={petSeleccionada}
            onChange={(event) => onPetChange(event.target.value)}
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

      {cargando ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </p>
      ) : null}

      {!petSeleccionada && !fixedPetId ? (
        <p className="text-sm text-muted">Elige un paciente para ver su historial.</p>
      ) : null}

      {petSeleccionada && historial.length === 0 && !cargando ? (
        <div className="form-card">
          <p className="font-semibold">
            Sin aplicaciones registradas{petName ? ` para ${petName}` : ""}
          </p>
          <p className="mt-1 text-sm text-muted">
            Registra la primera antipulgas o desparasitación para empezar el plan.
          </p>
        </div>
      ) : null}

      {historial.map((item) => {
        const estado = estadoPlan(item.nextDueAt, ahora);
        return (
          <div key={item.id} className="form-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">
                {PREVENTIVE_KIND_LABEL[item.kind]} · {item.productName}
              </p>
              <span className={`badge ${ESTADO_STYLE[estado] ?? ""}`}>
                {ESTADO_PLAN_LABEL[estado]}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted">
              Aplicado el {formatFecha(item.appliedAt)}
              {item.complementaryName ? ` + ${item.complementaryName}` : ""}
              {item.weightKg !== null ? ` · ${item.weightKg} kg` : ""}
            </p>
            <p className="mt-1 text-sm">
              {item.frequencyDays !== null
                ? `${etiquetaFrecuencia(item.frequencyDays)} · próxima ${formatFecha(item.nextDueAt)}`
                : "Sin plan de repetición"}
              {item.nextProductName ? ` (${item.nextProductName})` : ""}
            </p>
            {item.anamnesis ? <p className="mt-1 text-sm text-muted">{item.anamnesis}</p> : null}
            {item.feces || item.appetite ? (
              <p className="mt-1 text-xs text-muted">
                {item.feces ? `Heces: ${item.feces}` : null}
                {item.feces && item.appetite ? " · " : null}
                {item.appetite
                  ? `Apetito: ${APPETITE_LABEL[item.appetite as keyof typeof APPETITE_LABEL]}`
                  : null}
              </p>
            ) : null}
            {item.notes ? (
              <p className="mt-1 whitespace-pre-line text-sm text-muted">{item.notes}</p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function FormularioAplicacion({
  clinicId,
  pacientes,
  servicios,
  fixedPetId,
  onCreada,
}: {
  clinicId: string;
  pacientes: Paciente[];
  servicios: Servicio[];
  fixedPetId?: string;
  onCreada: () => void;
}) {
  const [petId, setPetId] = useState(fixedPetId ?? "");
  const [kind, setKind] = useState<PreventiveKind>("antipulgas");
  const [productName, setProductName] = useState("");
  const [complementaryName, setComplementaryName] = useState("");
  const [frequencyDays, setFrequencyDays] = useState<number | null>(
    FRECUENCIAS_SUGERIDAS.antipulgas[0],
  );
  const [appliedAt, setAppliedAt] = useState(todayInLima());
  const [nextProductName, setNextProductName] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [anamnesis, setAnamnesis] = useState("");
  const [feces, setFeces] = useState("");
  const [appetite, setAppetite] = useState("");
  const [notes, setNotes] = useState("");
  const [servicioId, setServicioId] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function cambiarTipo(nuevo: PreventiveKind) {
    setKind(nuevo);
    // La cadencia sugerida depende del tipo: mantener los 30 días de
    // antipulgas en una desparasitación anual haría avisar antes de tiempo.
    setFrequencyDays(FRECUENCIAS_SUGERIDAS[nuevo][0]);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const servicio = servicios.find((s) => s.id === servicioId);
      const res = await fetch(`/api/clinics/${clinicId}/preventive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          petId,
          kind,
          productName,
          complementaryName: complementaryName || null,
          frequencyDays,
          appliedAt: new Date(`${appliedAt}T12:00:00`).toISOString(),
          nextProductName: nextProductName || null,
          weightKg: weightKg ? Number(weightKg) : null,
          anamnesis: anamnesis || null,
          feces: feces || null,
          appetite: appetite || null,
          notes: notes || null,
          charge: servicio
            ? {
                description: servicio.name,
                unitPriceCents: servicio.priceCents,
                serviceId: servicio.id,
              }
            : null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "No se pudo registrar.");
      onCreada();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={submit} className="form-card grid gap-3">
      <h3 className="font-semibold">Nueva aplicación</h3>

      {error ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        {fixedPetId ? null : (
          <label className="block">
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

        <label className="block">
          <span className="field-label">Tipo</span>
          <select
            className="field-control"
            value={kind}
            onChange={(event) => cambiarTipo(event.target.value as PreventiveKind)}
          >
            {PREVENTIVE_KIND_VALUES.map((valor) => (
              <option key={valor} value={valor}>
                {PREVENTIVE_KIND_LABEL[valor]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">Producto aplicado</span>
          <input
            className="field-control"
            value={productName}
            onChange={(event) => setProductName(event.target.value)}
            placeholder="Ej. Bravecto 250 mg"
            required
            minLength={2}
          />
        </label>
        <label className="block">
          <span className="field-label">Complementario (opcional)</span>
          <input
            className="field-control"
            value={complementaryName}
            onChange={(event) => setComplementaryName(event.target.value)}
            placeholder="Segundo producto de la misma sesión"
          />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="field-label">Aplicado el</span>
          <input
            type="date"
            className="field-control"
            value={appliedAt}
            onChange={(event) => setAppliedAt(event.target.value)}
            required
          />
        </label>
        <label className="block">
          <span className="field-label">Repetir</span>
          <select
            className="field-control"
            value={frequencyDays ?? ""}
            onChange={(event) =>
              setFrequencyDays(event.target.value ? Number(event.target.value) : null)
            }
          >
            <option value="">Sin plan</option>
            {FRECUENCIAS_SUGERIDAS[kind].map((dias) => (
              <option key={dias} value={dias}>
                {etiquetaFrecuencia(dias)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="field-label">Peso (kg)</span>
          <input
            type="number"
            step="0.01"
            min="0.01"
            className="field-control"
            value={weightKg}
            onChange={(event) => setWeightKg(event.target.value)}
            placeholder="—"
          />
        </label>
      </div>

      <label className="block">
        <span className="field-label">Producto de la próxima (opcional)</span>
        <input
          className="field-control"
          value={nextProductName}
          onChange={(event) => setNextProductName(event.target.value)}
          placeholder="Sirve para avisar al tutor qué comprar"
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">Anamnesis</span>
          <textarea
            className="field-control"
            rows={2}
            value={anamnesis}
            onChange={(event) => setAnamnesis(event.target.value)}
            placeholder="Cómo llegó, qué reporta el tutor"
          />
        </label>
        <label className="block">
          <span className="field-label">Heces</span>
          <input
            className="field-control"
            value={feces}
            onChange={(event) => setFeces(event.target.value)}
            placeholder="Normal, blando, con moco…"
          />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">Apetito</span>
          <select
            className="field-control"
            value={appetite}
            onChange={(event) => setAppetite(event.target.value)}
          >
            <option value="">—</option>
            {APPETITE_VALUES.map((valor) => (
              <option key={valor} value={valor}>
                {APPETITE_LABEL[valor]}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="field-label">Cobrar</span>
          <select
            className="field-control"
            value={servicioId}
            onChange={(event) => setServicioId(event.target.value)}
          >
            <option value="">No cobrar ahora</option>
            {servicios.map((servicio) => (
              <option key={servicio.id} value={servicio.id}>
                {servicio.name} — {(servicio.priceCents / 100).toFixed(2)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block">
        <span className="field-label">Notas</span>
        <textarea
          className="field-control"
          rows={2}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Observaciones del día"
        />
      </label>

      <button type="submit" className="btn btn-primary" disabled={enviando || !petId}>
        {enviando ? "Guardando…" : "Registrar aplicación"}
      </button>
    </form>
  );
}
