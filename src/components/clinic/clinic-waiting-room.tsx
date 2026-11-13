"use client";

import { Check, Clock, Loader2, LogIn, Play, UserX } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  countWaiting,
  describeWait,
  type WaitingStatus,
} from "@/lib/clinic/waiting-room";

type Appointment = {
  id: string;
  petName: string | null;
  ownerName: string | null;
  ownerPhone: string | null;
  serviceType: string;
  reason: string | null;
  scheduledFor: string;
  state: WaitingStatus;
  waitingMinutes: number | null;
  lateMinutes: number;
  alert: "tarde" | "espera_larga" | null;
};

const SERVICE_LABELS: Record<string, string> = {
  consulta: "Consulta",
  vacunacion: "Vacunación",
  desparasitacion: "Desparasitación",
  cirugia: "Cirugía",
  estetica: "Estética",
  control: "Control",
  otro: "Otro",
};

const STATE_LABELS: Record<WaitingStatus, string> = {
  esperando: "En sala",
  en_consulta: "En consulta",
  atendido: "Atendido",
  no_vino: "No vino",
  por_llegar: "Por llegar",
};

const STATE_CLASS: Record<WaitingStatus, string> = {
  esperando: "clinic-badge clinic-badge-draft",
  en_consulta: "clinic-badge clinic-badge-confirmed",
  atendido: "clinic-badge clinic-badge-confirmed",
  no_vino: "clinic-badge clinic-badge-void",
  por_llegar: "clinic-badge clinic-badge-draft",
};

const timeFormatter = new Intl.DateTimeFormat("es-PE", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : timeFormatter.format(date);
}

/**
 * Sala de espera.
 *
 * Se refresca sola cada 30 segundos porque la recepción no va a apretar F5
 * entre paciente y paciente: si dos personas marcan llegadas, todas las
 * pantallas deben coincidir sin intervención.
 */
const REFRESH_MS = 30_000;

export function ClinicWaitingRoom({
  clinicId,
  initialAppointments,
}: {
  clinicId: string;
  initialAppointments: Appointment[];
}) {
  const [appointments, setAppointments] = useState(initialAppointments);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/clinics/${clinicId}/waiting-room`, { cache: "no-store" });
      const result = await response.json();
      if (response.ok) setAppointments(result.appointments ?? []);
    } catch {
      // Un refresco fallido no debe borrar la lista: se mantiene lo último
      // que se vio y se reintenta en el siguiente ciclo.
    }
  }, [clinicId]);

  useEffect(() => {
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const waiting = useMemo(() => countWaiting(appointments), [appointments]);

  async function advance(appointmentId: string, step: "check_in" | "start" | "complete" | "no_show") {
    setBusy(appointmentId);
    setError("");
    try {
      const response = await fetch(`/api/clinics/${clinicId}/waiting-room`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentId, step }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos actualizar la cita.");
        return;
      }
      await load();
    } catch {
      setError("No pudimos actualizar la cita. Revisa tu conexión.");
    } finally {
      setBusy(null);
    }
  }

  const active = appointments.filter(
    (appointment) => appointment.state === "esperando" || appointment.state === "en_consulta",
  );
  const upcoming = appointments.filter((appointment) => appointment.state === "por_llegar");
  const closed = appointments.filter(
    (appointment) => appointment.state === "atendido" || appointment.state === "no_vino",
  );

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="clinic-badge clinic-badge-confirmed">
          {waiting} en sala
        </span>
        <span className="clinic-badge clinic-badge-draft">
          {appointments.length} citas hoy
        </span>
      </div>

      {error ? (
        <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {appointments.length === 0 ? (
        <div className="clinic-table-wrap mt-4">
          <div className="clinic-empty">
            <p>Hoy no hay citas agendadas.</p>
          </div>
        </div>
      ) : (
        <div className="mt-4 grid gap-5">
          <WaitingGroup
            title="Ahora"
            emptyText="Nadie está esperando en este momento."
            rows={active}
            busy={busy}
            onAdvance={advance}
          />
          <WaitingGroup
            title="Por llegar"
            emptyText="No quedan citas pendientes de llegada."
            rows={upcoming}
            busy={busy}
            onAdvance={advance}
          />
          {closed.length > 0 ? (
            <WaitingGroup
              title="Cerradas"
              emptyText=""
              rows={closed}
              busy={busy}
              onAdvance={advance}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

function WaitingGroup({
  title,
  emptyText,
  rows,
  busy,
  onAdvance,
}: {
  title: string;
  emptyText: string;
  rows: Appointment[];
  busy: string | null;
  onAdvance: (id: string, step: "check_in" | "start" | "complete" | "no_show") => Promise<void>;
}) {
  if (rows.length === 0) {
    return emptyText ? <p className="text-sm text-muted">{emptyText}</p> : null;
  }

  return (
    <section>
      <h3 className="font-semibold">{title}</h3>
      <div className="clinic-table-wrap mt-2 overflow-x-auto">
        <table className="clinic-table">
          <thead>
            <tr>
              <th>Hora</th>
              <th>Paciente</th>
              <th>Motivo</th>
              <th>Estado</th>
              <th>Espera</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="whitespace-nowrap font-medium">{formatTime(row.scheduledFor)}</td>
                <td>
                  <p className="font-medium">{row.petName ?? "Sin mascota"}</p>
                  {row.ownerName ? <p className="text-xs text-muted">{row.ownerName}</p> : null}
                </td>
                <td className="text-sm">
                  <p>{SERVICE_LABELS[row.serviceType] ?? row.serviceType}</p>
                  {row.reason ? <p className="text-xs text-muted">{row.reason}</p> : null}
                </td>
                <td>
                  <span className={STATE_CLASS[row.state] ?? "clinic-badge"}>
                    {STATE_LABELS[row.state]}
                  </span>
                  {row.alert === "espera_larga" ? (
                    <p className="mt-1 flex items-center gap-1 text-xs text-[#92400e]">
                      <Clock size={11} aria-hidden="true" /> espera larga
                    </p>
                  ) : row.alert === "tarde" ? (
                    <p className="mt-1 text-xs text-[#92400e]">{row.lateMinutes} min de retraso</p>
                  ) : null}
                </td>
                <td className="whitespace-nowrap text-sm text-muted">
                  {describeWait(row.waitingMinutes)}
                </td>
                <td>
                  <div className="flex flex-wrap gap-2">
                    {row.state === "por_llegar" ? (
                      <Action
                        label="Llegó"
                        icon={LogIn}
                        busy={busy === row.id}
                        onClick={() => void onAdvance(row.id, "check_in")}
                      />
                    ) : null}

                    {row.state === "esperando" ? (
                      <Action
                        label="Pasar"
                        icon={Play}
                        busy={busy === row.id}
                        onClick={() => void onAdvance(row.id, "start")}
                      />
                    ) : null}

                    {row.state === "en_consulta" || row.state === "esperando" ? (
                      <>
                        <Action
                          label="Terminar"
                          icon={Check}
                          busy={busy === row.id}
                          onClick={() => void onAdvance(row.id, "complete")}
                        />
                        <Action
                          label="No vino"
                          icon={UserX}
                          busy={busy === row.id}
                          onClick={() => void onAdvance(row.id, "no_show")}
                        />
                      </>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Action({
  label,
  icon: Icon,
  busy,
  onClick,
}: {
  label: string;
  icon: typeof LogIn;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="inline-flex items-center gap-1 rounded-lg border border-[#cfe6da] px-2 py-1 text-xs font-semibold text-[#1e8449] hover:bg-[#f2fbf6] disabled:opacity-60"
    >
      {busy ? (
        <Loader2 size={12} className="animate-spin" aria-hidden="true" />
      ) : (
        <Icon size={12} aria-hidden="true" />
      )}
      {label}
    </button>
  );
}
