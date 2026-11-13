"use client";

import { Download, FileText, ImageIcon, Loader2, Paperclip, Trash2, Upload } from "lucide-react";
import { ChangeEvent, useCallback, useEffect, useRef, useState } from "react";

import {
  ATTACHMENT_KIND_LABELS,
  ATTACHMENT_KINDS,
  ALLOWED_MIME_TYPES,
  formatFileSize,
  isImageAttachment,
  MAX_ATTACHMENT_BYTES,
  type AttachmentKind,
} from "@/lib/clinic/attachments-format";

type Attachment = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  kind: string;
  caption: string | null;
  createdAt: string;
  clinicalEntryId: string;
  url: string;
};

/**
 * Panel de adjuntos de la ficha clínica.
 *
 * El archivo se sube directo al almacenamiento con una URL prefirmada y recién
 * después se registra en la base. Así el archivo no atraviesa el servidor de
 * Next y no choca con el límite de tamaño de las funciones serverless.
 */
export function ClinicAttachments({
  clinicId,
  petId,
  canWrite,
}: {
  clinicId: string;
  petId: string;
  canWrite: boolean;
}) {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [kind, setKind] = useState<AttachmentKind>("radiografia");
  const [entryId, setEntryId] = useState("");
  const [entries, setEntries] = useState<{ id: string; title: string }[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [attachmentRes, entryRes] = await Promise.all([
        fetch(`/api/clinics/${clinicId}/patients/${petId}/attachments`, { cache: "no-store" }),
        fetch(`/api/clinics/${clinicId}/patients/${petId}/entries`, { cache: "no-store" }),
      ]);

      const attachmentData = await attachmentRes.json();
      if (attachmentRes.ok) setAttachments(attachmentData.attachments ?? []);

      if (entryRes.ok) {
        const entryData = await entryRes.json();
        const list = (entryData.entries ?? []).map((entry: { id: string; title: string }) => ({
          id: entry.id,
          title: entry.title,
        }));
        setEntries(list);
        // Se preselecciona la atención más reciente, que es la que se está viendo.
        setEntryId((current) => current || list[0]?.id || "");
      }
    } catch {
      setError("No pudimos cargar los adjuntos.");
    } finally {
      setLoading(false);
    }
  }, [clinicId, petId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;

    setError("");
    setMessage("");

    if (file.size > MAX_ATTACHMENT_BYTES) {
      setError(`El archivo pesa ${formatFileSize(file.size)}. El máximo es 10 MB.`);
      event.currentTarget.value = "";
      return;
    }
    if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
      setError("Solo se aceptan JPG, PNG, WebP o PDF.");
      event.currentTarget.value = "";
      return;
    }
    if (!entryId) {
      setError("Registra una atención antes de adjuntar archivos.");
      event.currentTarget.value = "";
      return;
    }

    setBusy(true);
    try {
      // 1. Pedir la URL prefirmada.
      const urlRes = await fetch(
        `/api/clinics/${clinicId}/patients/${petId}/attachments/upload-url`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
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

      // 2. Subir el archivo directo al almacenamiento.
      const put = await fetch(urlData.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!put.ok) {
        setError("No pudimos subir el archivo. Inténtalo otra vez.");
        return;
      }

      // 3. Registrar en la base.
      const regRes = await fetch(`/api/clinics/${clinicId}/patients/${petId}/attachments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clinicalEntryId: entryId,
          objectKey: urlData.objectKey,
          fileName: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          kind,
        }),
      });
      const regData = await regRes.json();
      if (!regRes.ok) {
        setError(regData.error ?? "No pudimos guardar el adjunto.");
        return;
      }

      setMessage("Archivo adjuntado.");
      if (fileInput.current) fileInput.current.value = "";
      await load();
    } catch {
      setError("No pudimos subir el archivo. Revisa tu conexión.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(attachmentId: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/clinics/${clinicId}/patients/${petId}/attachments/${attachmentId}`,
        { method: "DELETE" },
      );
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "No pudimos eliminar el archivo.");
        return;
      }
      setMessage("Archivo eliminado.");
      await load();
    } catch {
      setError("No pudimos eliminar el archivo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="form-card mt-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Paperclip size={17} aria-hidden="true" />
          Adjuntos
        </h2>
        <span className="text-xs text-muted">{attachments.length} archivo(s)</span>
      </div>

      {message ? (
        <p className="mt-3 rounded-xl bg-[#e8f8ee] px-4 py-2 text-sm text-[#1e8449]" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {canWrite ? (
        entries.length === 0 ? (
          <p className="mt-3 rounded-xl bg-[#fff7e6] px-4 py-3 text-sm text-[#8a5a00]">
            Registra una atención en la historia clínica antes de adjuntar radiografías o análisis.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 rounded-xl bg-[#f4f8f5] p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="block">
              <span className="field-label">Tipo</span>
              <select
                className="field-control"
                value={kind}
                onChange={(event) => setKind(event.currentTarget.value as AttachmentKind)}
              >
                {ATTACHMENT_KINDS.map((value) => (
                  <option key={value} value={value}>
                    {ATTACHMENT_KIND_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="field-label">Atención</span>
              <select
                className="field-control"
                value={entryId}
                onChange={(event) => setEntryId(event.currentTarget.value)}
              >
                {entries.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="button button-secondary cursor-pointer">
              {busy ? (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              ) : (
                <Upload size={15} aria-hidden="true" />
              )}
              Subir archivo
              <input
                ref={fileInput}
                type="file"
                className="sr-only"
                accept={ALLOWED_MIME_TYPES.join(",")}
                onChange={upload}
                disabled={busy}
              />
            </label>
            <p className="text-xs text-muted sm:col-span-3">
              JPG, PNG, WebP o PDF · máximo 10 MB.
            </p>
          </div>
        )
      ) : null}

      {loading ? (
        <p className="mt-4 text-sm text-muted">Cargando…</p>
      ) : attachments.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Todavía no hay archivos adjuntos.</p>
      ) : (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {attachments.map((attachment) => (
            <li
              key={attachment.id}
              className="flex items-start gap-3 rounded-xl border border-[#eef8f2] p-3"
            >
              {/* Miniatura para imágenes; icono para PDF. */}
              {isImageAttachment(attachment.mimeType) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={attachment.url}
                  alt={attachment.caption ?? attachment.fileName}
                  className="h-14 w-14 flex-shrink-0 rounded-lg object-cover"
                />
              ) : (
                <span className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-lg bg-[#f4f8f5] text-[#1e8449]">
                  <FileText size={22} aria-hidden="true" />
                </span>
              )}

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium" title={attachment.fileName}>
                  {attachment.fileName}
                </p>
                <p className="text-xs text-muted">
                  {ATTACHMENT_KIND_LABELS[attachment.kind as AttachmentKind] ?? attachment.kind} ·{" "}
                  {formatFileSize(attachment.sizeBytes)}
                </p>
                <div className="mt-1 flex items-center gap-3">
                  <a
                    href={attachment.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1e8449] hover:underline"
                  >
                    {isImageAttachment(attachment.mimeType) ? (
                      <ImageIcon size={13} aria-hidden="true" />
                    ) : (
                      <Download size={13} aria-hidden="true" />
                    )}
                    Ver
                  </a>
                  {canWrite ? (
                    <button
                      type="button"
                      onClick={() => remove(attachment.id)}
                      disabled={busy}
                      className="inline-flex items-center gap-1 text-xs text-muted hover:text-red-700"
                    >
                      <Trash2 size={13} aria-hidden="true" />
                      Eliminar
                    </button>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
