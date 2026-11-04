"use client";

import QRCode from "qrcode";
import { Copy, QrCode, Share2, ShieldCheck } from "lucide-react";
import { FormEvent, useState } from "react";
import Image from "next/image";

type Props = {
  petId: string;
  activeShares: { id: string; recipientLabel: string | null; expiresAt: string }[];
};

export function SharePassport({ petId, activeShares: initialShares }: Props) {
  const [shareUrl, setShareUrl] = useState("");
  const [qrImage, setQrImage] = useState("");
  const [shareId, setShareId] = useState("");
  const [activeShares, setActiveShares] = useState(initialShares);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [revoking, setRevoking] = useState(false);

  async function createShare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setError("");
    setShareUrl("");
    setQrImage("");

    const form = new FormData(event.currentTarget);
    const scopes = form.getAll("scopes").map(String);
    try {
      const response = await fetch(`/api/pets/${petId}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scopes,
          expiresInHours: Number(form.get("expiresInHours")),
          recipientLabel: String(form.get("recipientLabel") ?? ""),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No se pudo crear el enlace.");
        return;
      }

      setShareUrl(result.url);
      setShareId(result.id);
      setActiveShares((current) => [
        { id: result.id, recipientLabel: result.recipientLabel || null, expiresAt: result.expiresAt },
        ...current,
      ]);
      setQrImage(await QRCode.toDataURL(result.url, { width: 240, margin: 1, errorCorrectionLevel: "M" }));
    } catch {
      setError("No pudimos crear el enlace. Comprueba tu conexión e inténtalo otra vez.");
    } finally {
      setPending(false);
    }
  }

  async function revokeShare(id: string) {
    setRevoking(true);
    setError("");
    try {
      const response = await fetch(`/api/shares/${id}`, { method: "DELETE" });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error ?? "No se pudo revocar el acceso.");
        return;
      }

      setActiveShares((current) => current.filter((share) => share.id !== id));
      if (shareId === id) {
        setShareId("");
        setShareUrl("");
        setQrImage("");
      }
      setMessage("Acceso revocado. El enlace ya no funciona.");
    } catch {
      setError("No pudimos conectar con el servidor para revocar el acceso.");
    } finally {
      setRevoking(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setMessage("Enlace copiado.");
    } catch {
      setError("No se pudo copiar. Selecciona y copia el enlace manualmente.");
    }
  }

  return (
    <section className="surface-card" aria-labelledby="share-title">
      <div className="flex items-start gap-3">
        <span className="benefit-icon shrink-0"><Share2 size={20} aria-hidden="true" /></span>
        <div>
          <h2 id="share-title" className="text-lg font-semibold">Compartir con veterinaria</h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            Genera un enlace temporal de solo lectura. Quien tenga el enlace podrá abrirlo hasta que venza o lo revoques.
          </p>
        </div>
      </div>

      <form className="mt-5 space-y-4" onSubmit={createShare}>
        <fieldset>
          <legend className="field-label">Qué información compartir</legend>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input className="h-4 w-4 accent-[#2f7250]" type="checkbox" name="scopes" value="profile" defaultChecked />
            Datos básicos de la mascota
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input className="h-4 w-4 accent-[#2f7250]" type="checkbox" name="scopes" value="vaccinations" defaultChecked />
            Historial de vacunas
          </label>
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor={`share-recipient-${petId}`}>Veterinaria (opcional)</label>
            <input className="field-control" id={`share-recipient-${petId}`} name="recipientLabel" maxLength={120} placeholder="Ej. Clínica del barrio" />
          </div>
          <div>
            <label className="field-label" htmlFor={`share-duration-${petId}`}>El enlace vence en</label>
            <select className="field-control" id={`share-duration-${petId}`} name="expiresInHours" defaultValue="24">
              <option value="1">1 hora</option>
              <option value="24">24 horas</option>
              <option value="72">72 horas</option>
            </select>
          </div>
        </div>
        {error && <p className="error-message" role="alert">{error}</p>}
        <button className="button button-primary min-h-11 w-full justify-center sm:w-auto" disabled={pending}>
          <QrCode size={17} aria-hidden="true" />
          {pending ? "Generando…" : "Generar enlace y QR"}
        </button>
      </form>

      {shareUrl && (
        <div className="mt-5 rounded-2xl border border-[#dbe7d8] bg-[#f7faf4] p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#386d46]">
            <ShieldCheck size={17} aria-hidden="true" /> Enlace listo para compartir
          </div>
          <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row">
            {/* The QR is generated from the real, revocable public URL. */}
            <Image className="h-40 w-40 rounded-lg border border-line bg-white p-2" src={qrImage} alt="Código QR escaneable para abrir el pasaporte compartido" width={160} height={160} unoptimized />
            <div className="min-w-0 flex-1">
              <p className="break-all rounded-lg border border-line bg-white p-3 text-xs leading-5">{shareUrl}</p>
              <button className="button button-secondary mt-2 min-h-11 w-full justify-center sm:w-auto" type="button" onClick={copyLink}>
                <Copy size={15} aria-hidden="true" /> Copiar enlace
              </button>
            </div>
          </div>
          <p className="mt-3 text-xs leading-5 text-muted">
            No envíes este QR a personas no autorizadas. Revoca el acceso cuando termine la consulta.
          </p>
          {message && <p className="mt-2 text-sm text-green" role="status">{message}</p>}
        </div>
      )}
      {activeShares.length > 0 && (
        <div className="mt-6 border-t border-line pt-4">
          <h3 className="text-sm font-semibold">Accesos temporales activos</h3>
          <ul className="mt-2 space-y-2">
            {activeShares.map((share) => (
              <li className="flex flex-col gap-2 rounded-xl bg-[#f7f8f4] p-3 sm:flex-row sm:items-center sm:justify-between" key={share.id}>
                <span className="min-w-0 text-sm">
                  <strong className="block truncate">{share.recipientLabel || "Enlace compartido"}</strong>
                  <span className="text-xs text-muted">Vence: {new Date(share.expiresAt).toLocaleString("es-PE")}</span>
                </span>
                <button className="button button-secondary min-h-10 justify-center px-3 text-xs" type="button" disabled={revoking} onClick={() => revokeShare(share.id)}>
                  Revocar acceso
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {message && !shareUrl && <p className="mt-3 text-sm text-green" role="status">{message}</p>}
    </section>
  );
}
