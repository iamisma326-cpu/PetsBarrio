"use client";

import { Download, Loader2, Link2, MessageCircle, ShieldOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type EstadoEnlace = {
  id: string;
  expiresAt: string;
  includeBilling: boolean;
  accessCount: number;
  lastAccessAt: string | null;
} | null;

const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "numeric" });

/**
 * Portal del tutor y PDF del historial.
 *
 * El enlace y el PDF resuelven el mismo problema desde dos lados: el enlace
 * sirve para quien pregunta por WhatsApp desde su casa, el PDF para quien está
 * en el mostrador y se lo quiere llevar. Por eso van juntos en la ficha.
 */
export function PatientPortal({
  clinicId,
  petId,
  ownerPhone,
}: {
  clinicId: string;
  petId: string;
  ownerPhone: string | null;
}) {
  const [estado, setEstado] = useState<EstadoEnlace>(null);
  const [cargando, setCargando] = useState(true);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [incluirImportes, setIncluirImportes] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/patients/${petId}/portal`);
      const data = await res.json().catch(() => ({}));
      setEstado(data.link ?? null);
    } catch {
      setError("No se pudo consultar el enlace.");
    } finally {
      setCargando(false);
    }
  }, [clinicId, petId]);

  // Diferido con setTimeout para respetar react-hooks/set-state-in-effect.
  useEffect(() => {
    const id = window.setTimeout(() => void cargar(), 0);
    return () => window.clearTimeout(id);
  }, [cargar]);

  async function generar() {
    setTrabajando(true);
    setError(null);
    setAviso(null);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/patients/${petId}/portal`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ includeBilling: incluirImportes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "No se pudo crear el enlace.");
        return;
      }

      // La pestaña se abre ANTES del await de WhatsApp: si se esperara, el
      // navegador la bloquearía por no venir de un gesto del usuario.
      if (ownerPhone) {
        window.open(`https://wa.me/${ownerPhone.replace(/\D/g, "")}?text=${encodeURIComponent(data.message)}`, "_blank");
      } else {
        await navigator.clipboard.writeText(data.url).catch(() => undefined);
        setAviso("Enlace copiado. El tutor no tiene teléfono registrado.");
      }

      await cargar();
    } catch {
      setError("No se pudo crear el enlace.");
    } finally {
      setTrabajando(false);
    }
  }

  async function revocar() {
    setTrabajando(true);
    setError(null);
    try {
      const res = await fetch(`/api/clinics/${clinicId}/patients/${petId}/portal`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "No se pudo revocar el enlace.");
        return;
      }
      setAviso("Enlace revocado. El anterior dejó de funcionar.");
      await cargar();
    } catch {
      setError("No se pudo revocar el enlace.");
    } finally {
      setTrabajando(false);
    }
  }

  return (
    <section className="form-card mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-slate-900">Historial para el tutor</h3>
          <p className="text-xs text-slate-500">
            Un enlace revocable con el historial clínico, o el PDF para llevar en el momento.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            className="btn"
            href={`/api/clinics/${clinicId}/patients/${petId}/historial-pdf`}
            target="_blank"
            rel="noreferrer"
          >
            <Download className="mr-1 h-4 w-4" aria-hidden="true" />
            PDF del historial
          </a>
          <button type="button" className="btn btn-primary" onClick={generar} disabled={trabajando}>
            {trabajando ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Link2 className="mr-1 h-4 w-4" aria-hidden="true" />
            )}
            {estado ? "Regenerar enlace" : "Crear enlace"}
          </button>
        </div>
      </div>

      {error ? (
        <p className="mt-3 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>
      ) : null}
      {aviso ? (
        <p className="mt-3 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{aviso}</p>
      ) : null}

      <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={incluirImportes}
          onChange={(e) => setIncluirImportes(e.target.checked)}
        />
        Incluir importes de los cobros en el enlace
      </label>
      <p className="mt-1 text-xs text-slate-500">
        Por defecto el enlace solo lleva lo clínico: el tutor es dueño de la mascota, no de las
        cifras del negocio.
      </p>

      {cargando ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Consultando…
        </p>
      ) : estado ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-md bg-slate-50 px-3 py-2 text-sm">
          <span className="text-slate-700">
            Vence el <strong>{fecha(estado.expiresAt)}</strong>
          </span>
          <span className="text-slate-500">· {estado.accessCount} visitas</span>
          {estado.lastAccessAt ? (
            <span className="text-slate-400">· última {fecha(estado.lastAccessAt)}</span>
          ) : null}
          <button
            type="button"
            className="ml-auto inline-flex items-center gap-1 text-rose-700 hover:underline"
            onClick={revocar}
            disabled={trabajando}
          >
            <ShieldOff className="h-4 w-4" aria-hidden="true" />
            Revocar
          </button>
        </div>
      ) : (
        <p className="mt-3 text-sm text-slate-500">
          Esta mascota no tiene un enlace vigente.
          {ownerPhone ? (
            <span className="ml-1 inline-flex items-center gap-1 text-slate-500">
              <MessageCircle className="h-3 w-3" aria-hidden="true" /> Se enviará por WhatsApp.
            </span>
          ) : null}
        </p>
      )}
    </section>
  );
}
