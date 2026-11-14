"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { PLANES, REQUEST_STATUS_LABEL, type RequestStatus } from "@/lib/platform/admin";

export type SolicitudVista = {
  id: string;
  clinicName: string;
  contactName: string;
  email: string;
  phone: string;
  ruc: string | null;
  city: string | null;
  staffCount: number | null;
  planInterest: string | null;
  message: string | null;
  status: RequestStatus;
  createdAt: string;
};

function fecha(iso: string) {
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "America/Lima",
  }).format(new Date(iso));
}

/**
 * Fila de una solicitud con las acciones de revisión.
 *
 * Aprobar crea la clínica; el plan se puede corregir aquí porque quien pidió
 * acceso suele no saber cuál le conviene, y dejarlo bloqueado obligaría a
 * pedirle al cliente que decida antes de hablar con él.
 */
export function RequestRow({ solicitud }: { solicitud: SolicitudVista }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState(solicitud.planInterest ?? "");
  const [slug, setSlug] = useState("");

  async function revisar(action: "aprobar" | "rechazar") {
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/clinic-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: solicitud.id,
          action,
          ...(action === "aprobar" ? { plan: plan || undefined, slug: slug || undefined } : {}),
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error ?? "No se pudo completar la acción.");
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
        <div className="ad-request-main">{solicitud.clinicName}</div>
        {solicitud.ruc ? <div className="ad-request-meta">RUC {solicitud.ruc}</div> : null}
        {solicitud.city ? <div className="ad-request-meta">{solicitud.city}</div> : null}
      </td>

      <td>
        {solicitud.contactName}
        <div className="ad-request-meta">{solicitud.email}</div>
        <div className="ad-request-meta">
          <a href={`https://wa.me/51${solicitud.phone.replace(/\D/g, "").slice(-9)}`} target="_blank" rel="noreferrer">
            {solicitud.phone}
          </a>
        </div>
      </td>

      <td>{solicitud.staffCount ?? "—"}</td>

      <td>{fecha(solicitud.createdAt)}</td>

      <td>
        <span className={`ad-pill ad-pill-${solicitud.status}`}>
          {REQUEST_STATUS_LABEL[solicitud.status]}
        </span>
      </td>

      <td>
        {solicitud.message ? (
          <p className="ad-request-msg">{solicitud.message}</p>
        ) : (
          <span className="ad-request-meta">Sin comentarios</span>
        )}

        {solicitud.status === "nueva" ? (
          <div className="ad-plan-pick">
            {error ? (
              <div className="ad-error" role="alert">
                {error}
              </div>
            ) : null}

            <div className="ad-plan-row">
              <label className="ad-request-meta" htmlFor={`plan-${solicitud.id}`}>
                Plan
              </label>
              <select
                id={`plan-${solicitud.id}`}
                className="ad-input"
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
              >
                <option value="">Sin asignar</option>
                {PLANES.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.nombre}
                  </option>
                ))}
              </select>

              <label className="ad-request-meta" htmlFor={`slug-${solicitud.id}`}>
                URL
              </label>
              <input
                id={`slug-${solicitud.id}`}
                className="ad-input"
                placeholder="automática"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                maxLength={80}
              />
            </div>

            <div className="ad-actions">
              <button
                type="button"
                className="ad-btn ad-btn-ok"
                disabled={enviando}
                onClick={() => revisar("aprobar")}
              >
                {enviando ? "Creando…" : "Aprobar y crear clínica"}
              </button>
              <button
                type="button"
                className="ad-btn ad-btn-danger"
                disabled={enviando}
                onClick={() => revisar("rechazar")}
              >
                Rechazar
              </button>
            </div>
          </div>
        ) : null}
      </td>
    </tr>
  );
}
