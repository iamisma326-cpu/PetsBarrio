"use client";

import { CheckCircle2, FileText, Loader2, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import {
  AUTHORIZATION_LABEL,
  AUTHORIZATION_VALUES,
  DEATH_PLACE_LABEL,
  DEATH_PLACE_VALUES,
  ESTADO_CASO_LABEL,
  PENDIENTE_LABEL,
  buildConstancia,
  estadoCaso,
  type AuthorizationStatus,
  type DeathPlace,
} from "@/lib/clinic/death";

type Defuncion = {
  id: string;
  petId: string;
  petName: string;
  ownerName: string | null;
  occurredAt: string;
  place: DeathPlace;
  placeDetail: string | null;
  cause: string | null;
  veterinarianMemberId: string | null;
  veterinarianName: string | null;
  witnessName: string | null;
  authorizationStatus: AuthorizationStatus;
  authorizationUrl: string | null;
  authorizationAt: string | null;
  comments: string | null;
  pendientes: string[];
};

type Paciente = { id: string; name: string };

const ESTADO_STYLE: Record<string, string> = {
  completo: "bg-emerald-50 text-emerald-800",
  pendiente_autorizacion: "bg-amber-50 text-amber-800",
  incompleto: "bg-red-50 text-red-700",
};

function formatFecha(iso: string | null): string {
  if (!iso) return "—";
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "—";
  return fecha.toLocaleString("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ClinicDeaths({
  clinicId,
  canWrite,
}: {
  clinicId: string;
  canWrite: boolean;
}) {
  const [defunciones, setDefunciones] = useState<Defuncion[]>([]);
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [abrirForm, setAbrirForm] = useState(false);

  const load = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/deaths`, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "No se pudieron cargar las defunciones.");
      setDefunciones(body.deaths ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar.");
    } finally {
      setCargando(false);
    }
  }, [clinicId]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void (async () => {
        const res = await fetch(`/api/clinics/${clinicId}/patients`, { cache: "no-store" });
        const body = await res.json().catch(() => ({}));
        setPacientes(body.patients ?? []);
      })();
    }, 0);
    return () => window.clearTimeout(id);
  }, [clinicId]);

  async function firmar(id: string, status: AuthorizationStatus) {
    const res = await fetch(`/api/clinics/${clinicId}/deaths`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, authorizationStatus: status }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error ?? "No se pudo actualizar la autorización.");
      return;
    }
    void load();
  }

  return (
    <div className="mt-6 space-y-4">
      {error ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {canWrite ? (
        <button type="button" className="btn btn-primary" onClick={() => setAbrirForm((v) => !v)}>
          <Plus className="h-4 w-4" /> {abrirForm ? "Cerrar" : "Registrar defunción"}
        </button>
      ) : null}

      {abrirForm && canWrite ? (
        <FormularioDefuncion
          clinicId={clinicId}
          pacientes={pacientes}
          onCreada={() => {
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

      {!cargando && defunciones.length === 0 ? (
        <div className="form-card">
          <p className="flex items-center gap-2 font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" /> Sin defunciones registradas
          </p>
          <p className="mt-1 text-sm text-muted">
            Cuando ocurra, regístrala aquí en vez de solo archivar la ficha: la constancia y la
            autorización se piden después.
          </p>
        </div>
      ) : null}

      {defunciones.map((item) => {
        const estado = estadoCaso({
          occurredAt: item.occurredAt,
          place: item.place,
          veterinarianMemberId: item.veterinarianMemberId,
          authorizationStatus: item.authorizationStatus,
          authorizationAt: item.authorizationAt,
        });
        const constancia = buildConstancia({
          petName: item.petName,
          ownerName: item.ownerName,
          occurredAt: item.occurredAt,
          place: item.place,
          placeDetail: item.placeDetail,
          cause: item.cause,
          veterinarianName: item.veterinarianName,
          witnessName: item.witnessName,
          clinicName: "",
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
                <p className="text-xs text-muted">{formatFecha(item.occurredAt)}</p>
              </div>
              <span className={`badge ${ESTADO_STYLE[estado] ?? ""}`}>
                {ESTADO_CASO_LABEL[estado]}
              </span>
            </div>

            <p className="mt-1 text-sm text-muted">
              {DEATH_PLACE_LABEL[item.place]}
              {item.placeDetail ? ` — ${item.placeDetail}` : ""}
              {item.cause ? ` · ${item.cause}` : ""}
            </p>
            <p className="mt-1 text-sm">
              Autorización: {AUTHORIZATION_LABEL[item.authorizationStatus]}
              {item.authorizationAt ? ` · ${formatFecha(item.authorizationAt)}` : ""}
            </p>

            {item.pendientes.length > 0 ? (
              <ul className="mt-2 space-y-0.5 text-sm text-amber-800">
                {item.pendientes.map((p) => (
                  <li key={p}>· {PENDIENTE_LABEL[p as keyof typeof PENDIENTE_LABEL]}</li>
                ))}
              </ul>
            ) : null}

            {item.comments ? (
              <p className="mt-2 whitespace-pre-line text-sm text-muted">{item.comments}</p>
            ) : null}

            <div className="mt-3 flex flex-wrap gap-2">
              {canWrite && item.authorizationStatus !== "firmada" ? (
                <button type="button" className="btn" onClick={() => void firmar(item.id, "firmada")}>
                  <FileText className="h-4 w-4" /> Marcar autorización firmada
                </button>
              ) : null}
              {canWrite && item.authorizationStatus === "pendiente" ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => void firmar(item.id, "rechazada")}
                >
                  Tutor rechazó
                </button>
              ) : null}
              <a
                className="btn"
                href={`https://wa.me/?text=${encodeURIComponent(constancia)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Enviar constancia
              </a>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function FormularioDefuncion({
  clinicId,
  pacientes,
  onCreada,
}: {
  clinicId: string;
  pacientes: Paciente[];
  onCreada: () => void;
}) {
  const [petId, setPetId] = useState("");
  // Se calcula en el inicializador y no en un efecto: escribir estado dentro
  // de un efecto dispara un render extra y la regla de lint lo prohíbe.
  const [occurredAt, setOccurredAt] = useState(() => {
    const ahora = new Date();
    const local = new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60_000);
    return local.toISOString().slice(0, 16);
  });
  const [place, setPlace] = useState<DeathPlace>("clinica");
  const [placeDetail, setPlaceDetail] = useState("");
  const [cause, setCause] = useState("");
  const [witnessName, setWitnessName] = useState("");
  const [authorizationStatus, setAuthorizationStatus] = useState<AuthorizationStatus>("pendiente");
  const [comments, setComments] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/deaths`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          petId,
          // El input datetime-local da hora local sin zona; se convierte a ISO
          // para que el servidor no la interprete como UTC.
          occurredAt: new Date(occurredAt).toISOString(),
          place,
          placeDetail: placeDetail || null,
          cause: cause || null,
          witnessName: witnessName || null,
          authorizationStatus,
          comments: comments || null,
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
      <h3 className="font-semibold">Registrar defunción</h3>
      <p className="text-sm text-muted">
        Al guardar, la mascota queda marcada como fallecida. Esto no se revierte desde aquí.
      </p>

      {error ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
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
        <label className="block">
          <span className="field-label">Fecha y hora</span>
          <input
            type="datetime-local"
            className="field-control"
            value={occurredAt}
            onChange={(event) => setOccurredAt(event.target.value)}
            required
          />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">Lugar</span>
          <select
            className="field-control"
            value={place}
            onChange={(event) => setPlace(event.target.value as DeathPlace)}
          >
            {DEATH_PLACE_VALUES.map((valor) => (
              <option key={valor} value={valor}>
                {DEATH_PLACE_LABEL[valor]}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="field-label">Detalle del lugar</span>
          <input
            className="field-control"
            value={placeDetail}
            onChange={(event) => setPlaceDetail(event.target.value)}
            placeholder="Sala, dirección…"
          />
        </label>
      </div>

      <label className="block">
        <span className="field-label">Causa</span>
        <input
          className="field-control"
          value={cause}
          onChange={(event) => setCause(event.target.value)}
          placeholder="Falla renal crónica, accidente…"
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">Testigo</span>
          <input
            className="field-control"
            value={witnessName}
            onChange={(event) => setWitnessName(event.target.value)}
            placeholder="Nombre de quien estuvo presente"
          />
        </label>
        <label className="block">
          <span className="field-label">Autorización</span>
          <select
            className="field-control"
            value={authorizationStatus}
            onChange={(event) => setAuthorizationStatus(event.target.value as AuthorizationStatus)}
          >
            {AUTHORIZATION_VALUES.map((valor) => (
              <option key={valor} value={valor}>
                {AUTHORIZATION_LABEL[valor]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block">
        <span className="field-label">Comentarios</span>
        <textarea
          className="field-control"
          rows={2}
          value={comments}
          onChange={(event) => setComments(event.target.value)}
        />
      </label>

      <button type="submit" className="btn btn-primary" disabled={enviando || !petId}>
        {enviando ? "Guardando…" : "Registrar defunción"}
      </button>
    </form>
  );
}
