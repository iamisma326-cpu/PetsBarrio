"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { ConsultationCharges } from "@/components/clinic/consultation-charges";
import {
  ANESTHESIA_LABEL,
  ANESTHESIA_VALUES,
  SURGERY_STATUS_LABEL,
  ayunoSugeridoHoras,
  canTransition,
  esAbierta,
  procedimientoEnCatalogo,
  preparacionSugerida,
  serviciosDeCirugia,
  sinCerrar,
  type AnesthesiaType,
  type ServicioCobrable,
  type SurgeryStatus,
} from "@/lib/clinic/surgeries";

type Surgery = {
  id: string;
  petId: string;
  petName: string;
  speciesCode: string;
  procedureName: string;
  scheduledAt: string;
  anesthesiaType: string;
  status: SurgeryStatus;
  preparation: string | null;
  findings: string | null;
  observations: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  surgeonName: string | null;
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
      <span className="field-label">{label}</span>
      {children}
      {hint ? <span className="mt-0.5 block text-[11px] text-muted">{hint}</span> : null}
    </label>
  );
}

export function ClinicSurgeries({ clinicId, canWrite }: { clinicId: string; canWrite: boolean }) {
  const [items, setItems] = useState<Surgery[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"abiertas" | "todas">("abiertas");
  const [nuevoAbierto, setNuevoAbierto] = useState(false);
  const [detalleId, setDetalleId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/surgeries`, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "No se pudo cargar la lista.");
      setItems(body.surgeries ?? []);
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

  const ahora = new Date().toISOString();
  const visibles = useMemo(
    () => (tab === "abiertas" ? items.filter((item) => esAbierta(item.status)) : items),
    [items, tab],
  );
  const abiertas = items.filter((item) => esAbierta(item.status)).length;

  if (detalleId) {
    const cirugia = items.find((item) => item.id === detalleId);
    if (cirugia) {
      return (
        <DetalleCirugia
          clinicId={clinicId}
          canWrite={canWrite}
          cirugia={cirugia}
          onBack={() => {
            setDetalleId(null);
            void load();
          }}
          onReload={load}
        />
      );
    }
  }

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="clinic-tabs">
          <button
            type="button"
            className={`clinic-tab ${tab === "abiertas" ? "clinic-tab-active" : ""}`}
            onClick={() => setTab("abiertas")}
          >
            Pendientes ({abiertas})
          </button>
          <button
            type="button"
            className={`clinic-tab ${tab === "todas" ? "clinic-tab-active" : ""}`}
            onClick={() => setTab("todas")}
          >
            Todas ({items.length})
          </button>
        </div>

        {canWrite ? (
          <button
            type="button"
            onClick={() => setNuevoAbierto((value) => !value)}
            className="btn btn-primary ml-auto"
          >
            {nuevoAbierto ? "Cancelar" : "Programar cirugía"}
          </button>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      ) : null}

      {nuevoAbierto && canWrite ? (
        <NuevaCirugia
          clinicId={clinicId}
          onCreada={() => {
            setNuevoAbierto(false);
            void load();
          }}
        />
      ) : null}

      {loading ? (
        <p className="text-sm text-muted">Cargando cirugías…</p>
      ) : visibles.length === 0 ? (
        <div className="form-card text-center">
          <p className="font-medium">
            {tab === "abiertas" ? "No hay cirugías pendientes." : "Todavía no hay cirugías."}
          </p>
          <p className="mt-1 text-sm text-muted">
            Programa una y aquí verás su preparación, su estado y lo que se encontró.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {visibles.map((item) => {
            const atrasada = sinCerrar(item.status, item.scheduledAt, ahora);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setDetalleId(item.id)}
                  className="form-card flex w-full flex-wrap items-center gap-3 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {item.petName}
                      <span className={`badge ${item.status === "en_curso" ? "badge-ok" : ""}`}>
                        {SURGERY_STATUS_LABEL[item.status]}
                      </span>
                      {atrasada ? <span className="badge badge-danger">Sin cerrar</span> : null}
                    </p>
                    <p className="mt-0.5 truncate text-sm text-muted">{item.procedureName}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {ANESTHESIA_LABEL[item.anesthesiaType as AnesthesiaType] ?? item.anesthesiaType}
                      {item.surgeonName ? ` · ${item.surgeonName}` : ""}
                    </p>
                  </div>
                  <div className="text-right text-xs text-muted">
                    <p>{formatFecha(item.scheduledAt)}</p>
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

function NuevaCirugia({ clinicId, onCreada }: { clinicId: string; onCreada: () => void }) {
  const [pacientes, setPacientes] = useState<{ id: string; name: string; speciesCode?: string }[]>(
    [],
  );
  const [petId, setPetId] = useState("");
  const [procedureName, setProcedureName] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [anesthesiaType, setAnesthesiaType] = useState<AnesthesiaType>("general");
  const [preparation, setPreparation] = useState("");
  const [observations, setObservations] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Servicios de cirugía del catálogo: se ofrecen para cargarlos de una vez.
  const [servicios, setServicios] = useState<ServicioCobrable[]>([]);
  const [cargarServicios, setCargarServicios] = useState(true);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void (async () => {
        const [resPacientes, resCatalogo] = await Promise.all([
          fetch(`/api/clinics/${clinicId}/patients`, { cache: "no-store" }),
          fetch(`/api/clinics/${clinicId}/services`, { cache: "no-store" }),
        ]);
        const bodyPacientes = await resPacientes.json().catch(() => ({}));
        setPacientes(bodyPacientes.patients ?? []);
        const bodyCatalogo = await resCatalogo.json().catch(() => ({}));
        setServicios(serviciosDeCirugia(bodyCatalogo.services ?? []));
      })();
    }, 0);
    return () => window.clearTimeout(id);
  }, [clinicId]);

  // Al elegir paciente se propone el ayuno según la especie: es lo que más se
  // olvida escribir y lo que más problemas causa el día de la cirugía.
  function onPacienteChange(value: string) {
    setPetId(value);
    const paciente = pacientes.find((item) => item.id === value);
    if (paciente && !preparation) {
      setPreparation(preparacionSugerida(ayunoSugeridoHoras(paciente.speciesCode ?? null)));
    }
  }

  // Si el procedimiento escrito coincide con un servicio del catálogo, se
  // propone cobrarlo: es el que se olvida cargar al cerrar la cirugía.
  const servicioCoincidente = procedimientoEnCatalogo(procedureName, servicios);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/surgeries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          petId,
          procedureName,
          scheduledAt: new Date(scheduledAt).toISOString(),
          anesthesiaType,
          preparation: preparation || null,
          observations: observations || null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "No se pudo programar.");

      // Cobrar el procedimiento se hace después de crear la cirugía: si se
      // cargara antes y la creación fallara, quedaría un cargo huérfano.
      if (cargarServicios && servicioCoincidente) {
        await fetch(`/api/clinics/${clinicId}/patients/${petId}/charges`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lines: [
              {
                description: servicioCoincidente.name,
                quantity: 1,
                unitPriceCents: servicioCoincidente.priceCents,
                serviceId: servicioCoincidente.id,
              },
            ],
          }),
        }).catch(() => {
          // Si el cargo falla, la cirugía ya quedó programada: se avisa en la
          // lista de cargos de la ficha, no se pierde el trabajo hecho.
        });
      }

      onCreada();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo programar.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={submit} className="form-card space-y-3">
      <p className="font-semibold">Programar cirugía</p>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Paciente">
          <select
            className={inputClass}
            value={petId}
            onChange={(event) => onPacienteChange(event.target.value)}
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
        <Field label="Fecha y hora">
          <input
            type="datetime-local"
            className={inputClass}
            value={scheduledAt}
            onChange={(event) => setScheduledAt(event.target.value)}
            required
          />
        </Field>
      </div>
      <Field label="Procedimiento">
        <input
          className={inputClass}
          value={procedureName}
          onChange={(event) => setProcedureName(event.target.value)}
          placeholder="Esterilización (hembra)"
          required
          minLength={3}
        />
      </Field>
      {servicioCoincidente ? (
        <label className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={cargarServicios}
            onChange={(event) => setCargarServicios(event.target.checked)}
          />
          <span>
            También cargar <strong>{servicioCoincidente.name}</strong> al cobro (
            {(servicioCoincidente.priceCents / 100).toFixed(2)}). Se podrá quitar en caja.
          </span>
        </label>
      ) : null}
      <Field label="Anestesia">
        <select
          className={inputClass}
          value={anesthesiaType}
          onChange={(event) => setAnesthesiaType(event.target.value as AnesthesiaType)}
        >
          {ANESTHESIA_VALUES.map((value) => (
            <option key={value} value={value}>
              {ANESTHESIA_LABEL[value]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Preparación" hint="Se propone según la especie; puedes editarla.">
        <textarea
          className={inputClass}
          rows={2}
          value={preparation}
          onChange={(event) => setPreparation(event.target.value)}
        />
      </Field>
      <Field label="Observaciones">
        <textarea
          className={inputClass}
          rows={2}
          value={observations}
          onChange={(event) => setObservations(event.target.value)}
        />
      </Field>
      <button type="submit" className="btn btn-primary" disabled={enviando || !petId}>
        {enviando ? "Programando…" : "Programar"}
      </button>
    </form>
  );
}

function DetalleCirugia({
  clinicId,
  canWrite,
  cirugia,
  onBack,
  onReload,
}: {
  clinicId: string;
  canWrite: boolean;
  cirugia: Surgery;
  onBack: () => void;
  onReload: () => Promise<void>;
}) {
  const [findings, setFindings] = useState(cirugia.findings ?? "");
  const [observations, setObservations] = useState(cirugia.observations ?? "");
  const [preparation, setPreparation] = useState(cirugia.preparation ?? "");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(payload: Record<string, unknown>) {
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/surgeries/${cirugia.id}`, {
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
      setEnviando(false);
    }
  }

  // Solo se ofrecen las transiciones que la máquina de estados permite: así
  // no aparece un botón que siempre va a fallar.
  const siguiente: SurgeryStatus[] = (
    ["en_curso", "completada", "cancelada", "suspendida", "programada"] as SurgeryStatus[]
  ).filter((status) => canTransition(cirugia.status, status));

  return (
    <div className="mt-6 space-y-4">
      <button type="button" onClick={onBack} className="btn text-xs">
        ← Volver a la lista
      </button>

      <div className="form-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="section-title text-xl">{cirugia.petName}</h2>
            <p className="mt-1 text-sm">{cirugia.procedureName}</p>
            <p className="mt-1 text-xs text-muted">
              {ANESTHESIA_LABEL[cirugia.anesthesiaType as AnesthesiaType] ?? cirugia.anesthesiaType}
              {cirugia.surgeonName ? ` · ${cirugia.surgeonName}` : ""}
            </p>
          </div>
          <div className="text-right text-xs text-muted">
            <span className={`badge ${cirugia.status === "en_curso" ? "badge-ok" : ""}`}>
              {SURGERY_STATUS_LABEL[cirugia.status]}
            </span>
            <p className="mt-1">Programada: {formatFecha(cirugia.scheduledAt)}</p>
            {cirugia.startedAt ? <p>Inicio: {formatFecha(cirugia.startedAt)}</p> : null}
            {cirugia.finishedAt ? <p>Fin: {formatFecha(cirugia.finishedAt)}</p> : null}
          </div>
        </div>

        {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}

        {canWrite && siguiente.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {siguiente.map((status) => (
              <button
                key={status}
                type="button"
                className={`btn text-xs ${status === "en_curso" ? "btn-primary" : ""}`}
                disabled={enviando}
                onClick={() =>
                  void enviar({ status, findings: findings || null, observations: observations || null })
                }
              >
                {textoAccion(status)}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {canWrite ? (
        <div className="form-card space-y-3">
          <p className="font-semibold">Registro clínico</p>
          <Field label="Preparación">
            <textarea
              className={inputClass}
              rows={2}
              value={preparation}
              onChange={(event) => setPreparation(event.target.value)}
            />
          </Field>
          <Field label="Hallazgos" hint="Lo que se encontró al abrir.">
            <textarea
              className={inputClass}
              rows={3}
              value={findings}
              onChange={(event) => setFindings(event.target.value)}
            />
          </Field>
          <Field label="Observaciones">
            <textarea
              className={inputClass}
              rows={2}
              value={observations}
              onChange={(event) => setObservations(event.target.value)}
            />
          </Field>
          <button
            type="button"
            className="btn btn-primary"
            disabled={enviando}
            onClick={() =>
              void enviar({
                preparation: preparation || null,
                findings: findings || null,
                observations: observations || null,
              })
            }
          >
            {enviando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      ) : (
        <div className="form-card space-y-2">
          {cirugia.preparation ? (
            <p className="text-sm">
              <span className="text-muted">Preparación: </span>
              {cirugia.preparation}
            </p>
          ) : null}
          {cirugia.findings ? (
            <p className="text-sm whitespace-pre-line">
              <span className="text-muted">Hallazgos: </span>
              {cirugia.findings}
            </p>
          ) : null}
          {cirugia.observations ? (
            <p className="text-sm whitespace-pre-line">
              <span className="text-muted">Observaciones: </span>
              {cirugia.observations}
            </p>
          ) : null}
        </div>
      )}

      {/* Los cargos se cuelgan de la mascota igual que en la consulta: la
          cirugía no necesita su propio sistema de cobro. */}
      <ConsultationCharges clinicId={clinicId} petId={cirugia.petId} canWrite={canWrite} />
    </div>
  );
}

function textoAccion(status: SurgeryStatus): string {
  switch (status) {
    case "en_curso":
      return "Entrar a quirófano";
    case "completada":
      return "Marcar completada";
    case "cancelada":
      return "Cancelar";
    case "suspendida":
      return "Suspender";
    case "programada":
      return "Reprogramar";
    default:
      return status;
  }
}