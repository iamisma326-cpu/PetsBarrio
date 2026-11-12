"use client";

import { Check, Clock, Loader2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type Appointment = {
  id: string;
  petId: string | null;
  clientUserId: string | null;
  serviceType: string;
  reason: string | null;
  ownerNotes: string | null;
  clinicNotes: string | null;
  scheduledFor: string;
  durationMinutes: number;
  status: string;
  petName: string | null;
  assignedName: string | null;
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

const STATUS_LABELS: Record<string, string> = {
  requested: "Por confirmar",
  confirmed: "Confirmada",
  completed: "Atendida",
  cancelled: "Cancelada",
  no_show: "No asistió",
};

const SCOPES = [
  { value: "pending", label: "Por confirmar" },
  { value: "today", label: "Hoy" },
  { value: "upcoming", label: "Próximas" },
  { value: "all", label: "Todas" },
];

export function ClinicAppointments({ clinicId, initialScope }: { clinicId: string; initialScope: string }) {
  const [scope, setScope] = useState(initialScope);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/clinics/${clinicId}/appointments?scope=${scope}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos cargar las citas.");
        setAppointments([]);
        return;
      }
      setAppointments(result.appointments ?? []);
    } catch {
      setError("No pudimos cargar las citas. Revisa tu conexión.");
    } finally {
      setLoading(false);
    }
  }, [clinicId, scope]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void load();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [load]);

  async function updateStatus(appointmentId: string, status: string) {
    setBusyId(appointmentId);
    setError("");
    try {
      const response = await fetch(`/api/appointments/${appointmentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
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
      setBusyId("");
    }
  }

  const formatter = new Intl.DateTimeFormat("es-PE", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="mt-6">
      <div className="clinic-tabs" role="tablist" aria-label="Filtrar citas">
        {SCOPES.map((item) => (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={scope === item.value}
            className={`clinic-tab${scope === item.value ? " clinic-tab-active" : ""}`}
            onClick={() => setScope(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error ? (
        <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <div className="clinic-table-wrap mt-4">
        {loading ? (
          <div className="clinic-empty">
            <Loader2 size={20} className="mx-auto animate-spin text-[#2ecc71]" aria-hidden="true" />
            <p className="mt-2">Cargando citas…</p>
          </div>
        ) : appointments.length === 0 ? (
          <div className="clinic-empty">
            <Clock size={22} className="mx-auto text-[#b8c7c0]" aria-hidden="true" />
            <p className="mt-2">No hay citas en esta vista.</p>
          </div>
        ) : (
          <table className="clinic-table">
            <thead>
              <tr>
                <th scope="col">Horario</th>
                <th scope="col">Paciente</th>
                <th scope="col">Servicio</th>
                <th scope="col">Motivo</th>
                <th scope="col">Estado</th>
                <th scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {appointments.map((appointment) => (
                <tr key={appointment.id}>
                  <td className="whitespace-nowrap font-medium">
                    {formatter.format(new Date(appointment.scheduledFor))}
                  </td>
                  <td>
                    <span className="font-medium">{appointment.petName ?? "Sin mascota asignada"}</span>
                    {appointment.assignedName ? (
                      <span className="block text-xs text-muted">Dr. {appointment.assignedName}</span>
                    ) : null}
                  </td>
                  <td>{SERVICE_LABELS[appointment.serviceType] ?? appointment.serviceType}</td>
                  <td className="max-w-[260px]">
                    <span className="block truncate">{appointment.reason ?? "—"}</span>
                    {appointment.ownerNotes ? (
                      <span className="block truncate text-xs text-muted">{appointment.ownerNotes}</span>
                    ) : null}
                  </td>
                  <td>
                    <span className={`clinic-badge clinic-badge-${appointment.status}`}>
                      {STATUS_LABELS[appointment.status] ?? appointment.status}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      {appointment.status === "requested" ? (
                        <button
                          type="button"
                          className="button button-primary min-h-9 px-3 text-xs"
                          onClick={() => updateStatus(appointment.id, "confirmed")}
                          disabled={busyId === appointment.id}
                        >
                          <Check size={13} aria-hidden="true" />
                          Confirmar
                        </button>
                      ) : null}
                      {appointment.status === "confirmed" ? (
                        <button
                          type="button"
                          className="button button-primary min-h-9 px-3 text-xs"
                          onClick={() => updateStatus(appointment.id, "completed")}
                          disabled={busyId === appointment.id}
                        >
                          <Check size={13} aria-hidden="true" />
                          Atendida
                        </button>
                      ) : null}
                      {appointment.status === "requested" || appointment.status === "confirmed" ? (
                        <button
                          type="button"
                          className="button button-quiet min-h-9 px-3 text-xs"
                          onClick={() => updateStatus(appointment.id, "cancelled")}
                          disabled={busyId === appointment.id}
                        >
                          <X size={13} aria-hidden="true" />
                          Cancelar
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
