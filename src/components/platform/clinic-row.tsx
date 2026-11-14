"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { CLINIC_STATUS_LABEL, PLANES, type ClinicStatus } from "@/lib/platform/admin";

export type ClinicaVista = {
  id: string;
  slug: string;
  name: string;
  status: ClinicStatus;
  plan: string | null;
  createdAt: string;
};

/**
 * Control de estado de una clínica.
 *
 * Suspender no borra nada: los datos siguen ahí y al reactivar la clínica
 * vuelve tal como estaba. Es lo que hace falta cuando un cliente deja de pagar
 * pero no queremos perderlo.
 */
export function ClinicRow({ clinica }: { clinica: ClinicaVista }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cambiar(status: ClinicStatus) {
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/clinic-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: clinica.id, status }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error ?? "No se pudo cambiar el estado.");
        setEnviando(false);
        return;
      }
      router.refresh();
    } catch {
      setError("No se pudo conectar. Revisa tu red.");
      setEnviando(false);
    }
  }

  async function cambiarPlan(plan: string) {
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/clinic-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: clinica.id, status: clinica.status, plan: plan || null }),
      });
      if (!res.ok) {
        setError("No se pudo cambiar el plan.");
        setEnviando(false);
        return;
      }
      router.refresh();
    } catch {
      setError("No se pudo conectar. Revisa tu red.");
      setEnviando(false);
    }
  }

  return (
    <tr>
      <td>
        <div className="ad-request-main">{clinica.name}</div>
        <div className="ad-request-meta">/clinica/{clinica.slug}</div>
      </td>

      <td>
        <span className={`ad-pill ad-pill-${clinica.status}`}>
          {CLINIC_STATUS_LABEL[clinica.status]}
        </span>
      </td>

      <td>
        <select
          className="ad-input"
          value={clinica.plan ?? ""}
          disabled={enviando}
          onChange={(e) => cambiarPlan(e.target.value)}
          aria-label={`Plan de ${clinica.name}`}
        >
          <option value="">Sin plan</option>
          {PLANES.map((p) => (
            <option key={p.code} value={p.code}>
              {p.nombre}
            </option>
          ))}
        </select>
      </td>

      <td>
        {new Intl.DateTimeFormat("es-PE", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          timeZone: "America/Lima",
        }).format(new Date(clinica.createdAt))}
      </td>

      <td>
        {error ? (
          <div className="ad-error" role="alert">
            {error}
          </div>
        ) : null}
        <div className="ad-actions">
          {clinica.status !== "active" ? (
            <button
              type="button"
              className="ad-btn ad-btn-ok"
              disabled={enviando}
              onClick={() => cambiar("active")}
            >
              Activar
            </button>
          ) : (
            <button
              type="button"
              className="ad-btn ad-btn-danger"
              disabled={enviando}
              onClick={() => cambiar("suspended")}
            >
              Suspender
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
