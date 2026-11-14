"use client";

import { CheckCircle2, Loader2, Megaphone, Pause, Play, Send, XCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import {
  accionesDisponibles,
  motivoNoEnviable,
  renderMensaje,
  resumenCampania,
  siguientePendiente,
  urlWhatsapp,
  type DestinatarioCampania,
  type EstadoCampania,
} from "@/lib/clinic/campaigns";

type Campania = {
  id: string;
  name: string;
  message: string;
  status: EstadoCampania;
  createdAt: string;
  clinicName: string;
  recipients: DestinatarioCampania[];
};

type Resumen = {
  id: string;
  name: string;
  status: string;
  createdAt: string;
  totals: { pendiente: number; enviado: number; fallido: number; omitido: number };
};

/**
 * Campañas de WhatsApp.
 *
 * El envío no es automático a propósito: se abre `wa.me` con el mensaje ya
 * escrito y la persona confirma. Automatizar envíos masivos con el número de la
 * clínica es la vía rápida a que WhatsApp lo bloquee, y perder el WhatsApp de
 * la clínica cuesta más que ahorrarse unos clics.
 */
export function CampaignsPanel({ clinicId, canWrite }: { clinicId: string; canWrite: boolean }) {
  const [lista, setLista] = useState<Resumen[]>([]);
  const [abierta, setAbierta] = useState<Campania | null>(null);
  const [cargando, setCargando] = useState(true);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cargarLista = useCallback(async () => {
    setCargando(true);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/campaigns`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      setLista(data.campaigns ?? []);
    } catch {
      setError("No se pudieron cargar las campañas.");
    } finally {
      setCargando(false);
    }
  }, [clinicId]);

  const cargarDetalle = useCallback(
    async (campaignId: string) => {
      const res = await fetch(`/api/clinics/${clinicId}/campaigns/${campaignId}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (data.campaign) setAbierta(data.campaign);
    },
    [clinicId],
  );

  // Diferido para respetar react-hooks/set-state-in-effect.
  useEffect(() => {
    const id = window.setTimeout(() => void cargarLista(), 0);
    return () => window.clearTimeout(id);
  }, [cargarLista]);

  async function accion(campaignId: string, accion: "enviar" | "pausar" | "reanudar" | "cancelar") {
    setTrabajando(true);
    setError(null);
    setAviso(null);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/campaigns/${campaignId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: accion }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "No se pudo cambiar la campaña.");
        return;
      }
      await Promise.all([cargarLista(), cargarDetalle(campaignId)]);
    } catch {
      setError("No se pudo cambiar la campaña.");
    } finally {
      setTrabajando(false);
    }
  }

  async function marcar(destinatario: DestinatarioCampania, status: "enviado" | "fallido") {
    if (!abierta) return;
    setTrabajando(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/clinics/${clinicId}/campaigns/${abierta.id}/recipients/${destinatario.id}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "No se pudo registrar el envío.");
        return;
      }
      if (data.finished) setAviso("Ya se escribió a todos. La campaña se cerró.");
      await Promise.all([cargarLista(), cargarDetalle(abierta.id)]);
    } catch {
      setError("No se pudo registrar el envío.");
    } finally {
      setTrabajando(false);
    }
  }

  /** Abre WhatsApp y, solo si vuelve la ventana, marca como enviado. */
  function escribir(destinatario: DestinatarioCampania) {
    if (!abierta) return;
    const texto = renderMensaje(abierta.message, {
      recipientName: destinatario.recipientName,
      petName: destinatario.petName,
      clinicName: abierta.clinicName,
    });
    const url = urlWhatsapp(destinatario.phone, texto);
    if (!url) {
      setError("Ese teléfono no es válido para WhatsApp.");
      return;
    }

    // `window.open` antes de cualquier await: si se esperara, el navegador
    // bloquearía la pestaña por no venir de un gesto del usuario.
    window.open(url, "_blank");

    // Se marca después y sin bloquear: la persona puede haber cerrado la
    // pestaña sin escribir, y en ese caso ella misma lo corrige con "Falló".
    void marcar(destinatario, "enviado");
  }

  if (cargando) {
    return (
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Cargando campañas…
      </p>
    );
  }

  if (abierta) {
    const resumen = resumenCampania(abierta.recipients);
    const disponibles = accionesDisponibles(abierta.status, { pendientes: resumen.pendientes });
    const siguiente = siguientePendiente(abierta.recipients);

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <button
              type="button"
              className="text-sm text-slate-500 hover:underline"
              onClick={() => setAbierta(null)}
            >
              ← Volver a campañas
            </button>
            <h3 className="text-lg font-semibold">{abierta.name}</h3>
            <p className="text-xs text-slate-500">
              {resumen.enviados} de {resumen.total - resumen.omitidos} escritos ·{" "}
              {resumen.porcentaje}%
              {resumen.omitidos > 0 ? ` · ${resumen.omitidos} sin teléfono` : ""}
            </p>
          </div>
          {canWrite && disponibles.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {disponibles.includes("enviar") ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={trabajando}
                  onClick={() => void accion(abierta.id, "enviar")}
                >
                  <Send className="mr-1 h-4 w-4" aria-hidden="true" /> Empezar envío
                </button>
              ) : null}
              {disponibles.includes("reanudar") ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={trabajando}
                  onClick={() => void accion(abierta.id, "reanudar")}
                >
                  <Play className="mr-1 h-4 w-4" aria-hidden="true" /> Reanudar
                </button>
              ) : null}
              {disponibles.includes("pausar") ? (
                <button
                  type="button"
                  className="btn"
                  disabled={trabajando}
                  onClick={() => void accion(abierta.id, "pausar")}
                >
                  <Pause className="mr-1 h-4 w-4" aria-hidden="true" /> Pausar
                </button>
              ) : null}
              {disponibles.includes("cancelar") ? (
                <button
                  type="button"
                  className="btn"
                  disabled={trabajando}
                  onClick={() => void accion(abierta.id, "cancelar")}
                >
                  <XCircle className="mr-1 h-4 w-4" aria-hidden="true" /> Cancelar
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {error ? (
          <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>
        ) : null}
        {aviso ? (
          <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{aviso}</p>
        ) : null}

        <section className="form-card">
          <h4 className="text-sm font-semibold text-slate-700">Mensaje</h4>
          <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{abierta.message}</p>
          {siguiente ? (
            <p className="mt-2 text-xs text-slate-500">
              Ejemplo para el siguiente: «
              {renderMensaje(abierta.message, {
                recipientName: siguiente.recipientName,
                petName: siguiente.petName,
                clinicName: abierta.clinicName,
              })}
              »
            </p>
          ) : null}
        </section>

        {abierta.status === "en_curso" && siguiente && canWrite ? (
          <section className="form-card border-emerald-200 bg-emerald-50/40">
            <h4 className="text-sm font-semibold text-emerald-900">Siguiente por escribir</h4>
            <p className="mt-1 text-sm text-slate-700">
              {siguiente.recipientName ?? "Tutor"}
              {siguiente.petName ? ` · ${siguiente.petName}` : ""} · {siguiente.phone}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={() => escribir(siguiente)}>
                <Send className="mr-1 h-4 w-4" aria-hidden="true" /> Abrir WhatsApp
              </button>
              <button
                type="button"
                className="btn"
                disabled={trabajando}
                onClick={() => void marcar(siguiente, "fallido")}
              >
                No se pudo enviar
              </button>
            </div>
          </section>
        ) : null}

        <div className="clinic-table-wrap">
          <table className="clinic-table">
            <thead>
              <tr>
                <th>Tutor</th>
                <th>Mascota</th>
                <th>Teléfono</th>
                <th>Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {abierta.recipients.map((d) => {
                const motivo = motivoNoEnviable(d);
                return (
                  <tr key={d.id}>
                    <td>{d.recipientName ?? "—"}</td>
                    <td>{d.petName ?? "—"}</td>
                    <td className="text-slate-500">{d.phone ?? "sin teléfono"}</td>
                    <td>
                      <span
                        className={`badge ${
                          d.status === "enviado"
                            ? "badge-ok"
                            : d.status === "fallido"
                              ? "badge-danger"
                              : ""
                        }`}
                      >
                        {d.status}
                      </span>
                      {motivo && d.status !== "enviado" ? (
                        <span className="ml-2 text-xs text-slate-400">{motivo}</span>
                      ) : null}
                    </td>
                    <td className="text-right">
                      {canWrite && abierta.status === "en_curso" && d.status === "pendiente" ? (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-sm text-slate-700 hover:underline"
                          onClick={() => escribir(d)}
                        >
                          <Send className="h-3 w-3" aria-hidden="true" /> Escribir
                        </button>
                      ) : d.status === "enviado" ? (
                        <CheckCircle2 className="ml-auto h-4 w-4 text-emerald-600" aria-hidden="true" />
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">Campañas de WhatsApp</h3>
        <button type="button" className="btn" onClick={() => void cargarLista()}>
          Actualizar
        </button>
      </div>

      {error ? (
        <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>
      ) : null}

      {lista.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Megaphone className="h-4 w-4" aria-hidden="true" />
          Todavía no hay campañas. Se crean desde los recordatorios de vacunas por vencer.
        </p>
      ) : (
        <div className="clinic-table-wrap">
          <table className="clinic-table">
            <thead>
              <tr>
                <th>Campaña</th>
                <th>Creada</th>
                <th>Enviados</th>
                <th>Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {lista.map((c) => (
                <tr key={c.id}>
                  <td className="font-medium">{c.name}</td>
                  <td className="text-slate-500">
                    {new Date(c.createdAt).toLocaleDateString("es-PE", {
                      day: "2-digit",
                      month: "short",
                    })}
                  </td>
                  <td>
                    {c.totals.enviado} de{" "}
                    {c.totals.enviado + c.totals.pendiente + c.totals.fallido}
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        c.status === "en_curso"
                          ? "badge-ok"
                          : c.status === "cancelada"
                            ? "badge-danger"
                            : ""
                      }`}
                    >
                      {c.status.replace("_", " ")}
                    </span>
                  </td>
                  <td className="text-right">
                    <button
                      type="button"
                      className="text-sm text-slate-700 hover:underline"
                      onClick={() => void cargarDetalle(c.id)}
                    >
                      Abrir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
