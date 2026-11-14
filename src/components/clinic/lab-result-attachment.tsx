"use client";

import { FileText, ImageIcon, Loader2, Paperclip } from "lucide-react";
import { ChangeEvent, useRef, useState } from "react";

import {
  ALLOWED_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
  formatFileSize,
  isAllowedMimeType,
} from "@/lib/clinic/attachments-format";

/**
 * Subida del PDF o foto del resultado de un examen.
 *
 * El archivo va directo al almacenamiento con una URL prefirmada y luego se
 * registra contra la línea del pedido. Pasa por aquí y no por el panel de
 * adjuntos de la ficha porque aquel exige una atención, y un pedido de
 * laboratorio puede no tenerla (un control pedido por teléfono, por ejemplo).
 */
export function LabResultAttachment({
  clinicId,
  orderId,
  lineId,
  attachmentId,
  onUploaded,
}: {
  clinicId: string;
  orderId: string;
  lineId: string;
  attachmentId: string | null;
  onUploaded: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Se limpia el input para poder volver a elegir el mismo archivo si el
    // primer intento falló.
    event.target.value = "";
    if (!file) return;

    setError("");
    if (!isAllowedMimeType(file.type)) {
      setError("Solo se aceptan JPG, PNG, WebP o PDF.");
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setError(`El archivo no puede superar los ${formatFileSize(MAX_ATTACHMENT_BYTES)}.`);
      return;
    }

    setBusy(true);
    try {
      const urlRes = await fetch(
        `/api/clinics/${clinicId}/lab-orders/${orderId}/attachments/upload-url`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lineId,
            fileName: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
          }),
        },
      );
      const urlData = await urlRes.json();
      if (!urlRes.ok) {
        setError(urlData.error ?? "No pudimos preparar la subida.");
        return;
      }

      const put = await fetch(urlData.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!put.ok) {
        setError("No pudimos subir el archivo.");
        return;
      }

      const registerRes = await fetch(`/api/clinics/${clinicId}/lab-orders/${orderId}/attachments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lineId,
          objectKey: urlData.objectKey,
          fileName: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
        }),
      });
      const registerData = await registerRes.json();
      if (!registerRes.ok) {
        setError(registerData.error ?? "No pudimos guardar el archivo.");
        return;
      }

      onUploaded();
    } catch {
      setError("No pudimos subir el archivo. Revisa tu conexión.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-1.5">
      <input
        ref={input}
        type="file"
        accept={ALLOWED_MIME_TYPES.join(",")}
        className="hidden"
        onChange={(event) => void handleFile(event)}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="inline-flex items-center gap-1 text-xs text-muted underline-offset-2 hover:underline disabled:opacity-50"
      >
        {busy ? (
          <Loader2 size={12} className="animate-spin" aria-hidden="true" />
        ) : attachmentId ? (
          <FileText size={12} aria-hidden="true" />
        ) : (
          <Paperclip size={12} aria-hidden="true" />
        )}
        {busy ? "Subiendo…" : attachmentId ? "Reemplazar archivo" : "Adjuntar PDF o foto"}
      </button>
      {attachmentId ? (
        <span className="ml-2 inline-flex items-center gap-1 text-xs text-emerald-700">
          <ImageIcon size={11} aria-hidden="true" />
          Adjunto
        </span>
      ) : null}
      {error ? (
        <p className="mt-1 text-xs text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
