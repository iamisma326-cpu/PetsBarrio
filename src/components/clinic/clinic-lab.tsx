"use client";

import { AlertTriangle, CheckCircle2, FlaskConical, Loader2, MessageCircle, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  COMMON_LAB_EXAMS,
  LAB_STATUS_LABEL,
  daysSince,
  isOverdue,
  pendingExamCount,
  type LabStatus,
} from "@/lib/clinic/lab-status";
import { buildLabResultMessage } from "@/lib/clinic/share-message";
import { todayInLima } from "@/lib/clinic/batch-format";

import { LabResultAttachment } from "./lab-result-attachment";

type LabExam = {
  id: string;
  examName: string;
  instructions: string | null;
  resultText: string | null;
  attachmentId: string | null;
  resultedOn: string | null;
};

type LabOrder = {
  id: string;
  petName: string;
  /** Teléfono del tutor para `wa.me`, o null si la ficha no lo tiene. */
  ownerPhone: string | null;
  labName: string | null;
  status: LabStatus;
  requestedOn: string;
  requestedBy: string | null;
  notes: string | null;
  exams: LabExam[];
  pendingCount: number;
};

const STATUS_STYLE: Record<LabStatus, string> = {
  pendiente: "bg-amber-50 text-amber-800",
  en_proceso: "bg-sky-50 text-sky-800",
  listo: "bg-emerald-50 text-emerald-800",
  entregado: "bg-slate-100 text-slate-700",
  cancelado: "bg-slate-100 text-slate-500",
};

/**
 * Laboratorio: pedidos, resultados y aviso al tutor.
 *
 * El estado se recalcula desde las líneas, así que un pedido pasa a "Listo"
 * solo cuando todos sus exámenes tienen resultado, sin que nadie tenga que
 * acordarse de marcarlo.
 */
export function ClinicLab({
  clinicId,
  petId,
  canWrite,
}: {
  clinicId: string;
  /** Si viene, solo se muestran los pedidos de ese paciente (vista en ficha). */
  petId?: string;
  canWrite: boolean;
}) {
  const [orders, setOrders] = useState<LabOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<"abiertos" | "todos">("abiertos");

  const today = todayInLima();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = petId ? `?petId=${petId}` : "";
      const response = await fetch(`/api/clinics/${clinicId}/lab-orders${query}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos cargar los pedidos.");
        return;
      }
      setOrders(result.orders ?? []);
    } catch {
      setError("No pudimos cargar los pedidos. Revisa tu conexión.");
    } finally {
      setLoading(false);
    }
  }, [clinicId, petId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const visible = useMemo(() => {
    if (tab === "todos") return orders;
    return orders.filter((order) => order.status !== "entregado" && order.status !== "cancelado");
  }, [orders, tab]);

  const overdueCount = useMemo(
    () =>
      orders.filter(
        (order) =>
          isOverdue({ status: order.status, requestedOn: order.requestedOn }, order.exams, today),
      ).length,
    [orders, today],
  );

  function notifyOwner(order: LabOrder) {
    const summary = order.exams.map((exam) => exam.examName).join(", ");
    const text = buildLabResultMessage({
      clinicName: "tu veterinaria",
      patientName: order.petName,
      examSummary: summary,
    });
    // Con teléfono, WhatsApp abre el chat del tutor ya escrito. Sin él, `wa.me`
    // obliga a elegir el contacto a mano, que es justo lo que se quiere evitar
    // en el mostrador. Si no hay número se avisa en vez de abrir una pestaña
    // que no lleva a ninguna parte.
    if (!order.ownerPhone) {
      setError(
        "Esta mascota no tiene teléfono registrado. Agrégalo en la ficha del tutor para enviar por WhatsApp.",
      );
      return;
    }
    setError("");
    window.open(
      `https://wa.me/${order.ownerPhone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener",
    );
  }

  async function changeStatus(order: LabOrder, status: LabStatus) {
    setError("");
    try {
      const response = await fetch(`/api/clinics/${clinicId}/lab-orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos cambiar el estado.");
        return;
      }
      const etiqueta = LAB_STATUS_LABEL[status];
      setMessage(`Pedido marcado como ${etiqueta.toLowerCase()}.`);
      await load();
    } catch {
      setError("No pudimos cambiar el estado. Revisa tu conexión.");
    }
  }

  async function saveResult(order: LabOrder, exam: LabExam, value: string) {
    setError("");
    try {
      const response = await fetch(`/api/clinics/${clinicId}/lab-orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          result: {
            lineId: exam.id,
            resultText: value,
            resultedOn: value.trim() ? today : null,
          },
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos guardar el resultado.");
        return;
      }
      setMessage("Resultado guardado.");
      await load();
    } catch {
      setError("No pudimos guardar el resultado. Revisa tu conexión.");
    }
  }

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-xl bg-[#f4f8f5] p-1">
          <button
            type="button"
            onClick={() => setTab("abiertos")}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              tab === "abiertos" ? "bg-white shadow-sm" : "text-muted"
            }`}
          >
            Abiertos
          </button>
          <button
            type="button"
            onClick={() => setTab("todos")}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              tab === "todos" ? "bg-white shadow-sm" : "text-muted"
            }`}
          >
            Todos
          </button>
        </div>
        {overdueCount > 0 ? (
          <p className="flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-1.5 text-sm text-amber-800">
            <AlertTriangle size={14} aria-hidden="true" />
            {overdueCount} pedido{overdueCount === 1 ? "" : "s"} sin resultado hace días
          </p>
        ) : null}
      </div>

      {error ? (
        <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </p>
      ) : null}

      {canWrite ? <NewLabOrder clinicId={clinicId} fixedPetId={petId} onCreated={() => void load()} /> : null}

      {loading ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted">
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          Cargando pedidos…
        </p>
      ) : visible.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-[#e2efe7] px-4 py-8 text-center text-sm text-muted">
          {tab === "abiertos"
            ? "No hay pedidos abiertos. Los entregados están en la pestaña Todos."
            : "Todavía no se pidieron exámenes."}
        </p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {visible.map((order) => {
            const overdue = isOverdue(
              { status: order.status, requestedOn: order.requestedOn },
              order.exams,
              today,
            );
            return (
              <li key={order.id} className="form-card">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 font-semibold">
                      <FlaskConical size={15} aria-hidden="true" />
                      {order.petName}
                    </h3>
                    <p className="mt-0.5 text-xs text-muted">
                      Pedido el {order.requestedOn}
                      {order.labName ? ` · ${order.labName}` : ""}
                      {order.requestedBy ? ` · ${order.requestedBy}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {overdue ? (
                      <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                        <AlertTriangle size={11} aria-hidden="true" />
                        {daysSince(order.requestedOn, today)} días
                      </span>
                    ) : null}
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[order.status]}`}
                    >
                      {LAB_STATUS_LABEL[order.status]}
                    </span>
                  </div>
                </div>

                {order.notes ? (
                  <p className="mt-2 text-sm text-muted">{order.notes}</p>
                ) : null}

                <ul className="mt-3 grid gap-2">
                  {order.exams.map((exam) => (
                    <li
                      key={exam.id}
                      className="rounded-xl border border-[#eef8f2] px-3 py-2 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-medium">
                          {exam.resultText || exam.attachmentId ? (
                            <CheckCircle2 size={13} className="text-emerald-600" aria-hidden="true" />
                          ) : (
                            <span className="inline-block h-3 w-3 rounded-full border border-[#d7e9de]" />
                          )}
                          {exam.examName}
                        </span>
                        {exam.resultedOn ? (
                          <span className="text-xs text-muted">{exam.resultedOn}</span>
                        ) : null}
                      </div>
                      {exam.instructions ? (
                        <p className="mt-0.5 text-xs text-muted">{exam.instructions}</p>
                      ) : null}
                      {canWrite ? (
                        <textarea
                          className="field-control mt-2 text-sm"
                          rows={2}
                          defaultValue={exam.resultText ?? ""}
                          placeholder="Resultado (valores, observaciones)…"
                          onBlur={(event) => {
                            const value = event.target.value;
                            if (value !== (exam.resultText ?? "")) {
                              void saveResult(order, exam, value);
                            }
                          }}
                        />
                      ) : exam.resultText ? (
                        <p className="mt-1 whitespace-pre-line text-sm">{exam.resultText}</p>
                      ) : null}
                      {canWrite ? (
                        <LabResultAttachment
                          clinicId={clinicId}
                          orderId={order.id}
                          lineId={exam.id}
                          attachmentId={exam.attachmentId}
                          onUploaded={() => {
                            setMessage("Archivo adjuntado.");
                            void load();
                          }}
                        />
                      ) : null}
                    </li>
                  ))}
                </ul>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted">
                    {order.pendingCount === 0
                      ? "Todos los resultados están cargados."
                      : `Faltan ${pendingExamCount(order.exams)} de ${order.exams.length}.`}
                  </span>
                  {canWrite ? (
                    <div className="ml-auto flex flex-wrap items-center gap-1.5">
                      {/* Marcar entregado solo tiene sentido con el resultado
                          completo: si falta un examen, el tutor no recibió nada. */}
                      {order.status === "listo" ? (
                        <button
                          type="button"
                          onClick={() => void changeStatus(order, "entregado")}
                          className="btn inline-flex items-center gap-1 text-xs"
                        >
                          <CheckCircle2 size={13} aria-hidden="true" />
                          Marcar entregado
                        </button>
                      ) : null}
                      {order.status === "pendiente" || order.status === "en_proceso" ? (
                        <button
                          type="button"
                          onClick={() => void changeStatus(order, "cancelado")}
                          className="text-xs text-muted underline-offset-2 hover:underline"
                        >
                          Cancelar pedido
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => notifyOwner(order)}
                        className="btn inline-flex items-center gap-1 text-xs"
                      >
                        <MessageCircle size={13} aria-hidden="true" />
                        Avisar por WhatsApp
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => notifyOwner(order)}
                      className="btn ml-auto inline-flex items-center gap-1 text-xs"
                    >
                      <MessageCircle size={13} aria-hidden="true" />
                      Avisar por WhatsApp
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Alta de pedido: elegir mascota y seleccionar exámenes del catálogo. */
function NewLabOrder({
  clinicId,
  fixedPetId,
  onCreated,
}: {
  clinicId: string;
  /** En la ficha del paciente no hace falta elegirlo. */
  fixedPetId?: string;
  onCreated: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [patients, setPatients] = useState<{ id: string; name: string }[]>([]);
  const [petId, setPetId] = useState(fixedPetId ?? "");
  const [labName, setLabName] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || fixedPetId) return;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const response = await fetch(`/api/clinics/${clinicId}/patients`, { cache: "no-store" });
          if (!response.ok) return;
          const data = await response.json();
          setPatients(
            (data.patients ?? []).map((patient: { petId: string; petName: string }) => ({
              id: patient.petId,
              name: patient.petName,
            })),
          );
        } catch {
          // Si falla, el formulario sigue usable: el usuario puede reintentar.
        }
      })();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, clinicId, fixedPetId]);

  function toggle(exam: string) {
    setSelected((current) =>
      current.includes(exam) ? current.filter((item) => item !== exam) : [...current, exam],
    );
  }

  async function submit() {
    setError("");
    const exams = [
      ...selected.map((examName) => ({ examName })),
      ...(custom.trim() ? [{ examName: custom.trim() }] : []),
    ];

    if (!petId) {
      setError("Elige el paciente.");
      return;
    }
    if (exams.length === 0) {
      setError("Selecciona al menos un examen.");
      return;
    }

    setPending(true);
    try {
      const response = await fetch(`/api/clinics/${clinicId}/lab-orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          petId,
          labName: labName.trim() || null,
          notes: notes.trim() || null,
          exams,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos registrar el pedido.");
        return;
      }
      setOpen(false);
      if (!fixedPetId) setPetId("");
      setSelected([]);
      setCustom("");
      setNotes("");
      setLabName("");
      onCreated();
    } catch {
      setError("No pudimos registrar el pedido. Revisa tu conexión.");
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn btn-primary mt-3 inline-flex items-center gap-1.5"
      >
        <Plus size={15} aria-hidden="true" />
        Pedir exámenes
      </button>
    );
  }

  return (
    <div className="form-card mt-3 grid gap-3">
      <h3 className="font-semibold">Nuevo pedido</h3>

      {error ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        {fixedPetId ? null : (
          <label className="block">
            <span className="field-label">Paciente</span>
            <select
              className="field-control"
              value={petId}
              onChange={(event) => setPetId(event.target.value)}
            >
              <option value="">— Elegir —</option>
              {patients.map((patient) => (
                <option key={patient.id} value={patient.id}>
                  {patient.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="block">
          <span className="field-label">Laboratorio</span>
          <input
            className="field-control"
            value={labName}
            onChange={(event) => setLabName(event.target.value)}
            placeholder="Nombre del laboratorio externo"
          />
        </label>
      </div>

      <div>
        <span className="field-label">Exámenes</span>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {COMMON_LAB_EXAMS.map((exam) => (
            <button
              key={exam}
              type="button"
              onClick={() => toggle(exam)}
              className={`rounded-full border px-2.5 py-1 text-xs ${
                selected.includes(exam)
                  ? "border-[#1a7f4b] bg-[#eaf6ef] font-medium text-[#1a7f4b]"
                  : "border-[#e2efe7] text-muted"
              }`}
            >
              {exam}
            </button>
          ))}
        </div>
      </div>

      <label className="block">
        <span className="field-label">Otro examen</span>
        <input
          className="field-control"
          value={custom}
          onChange={(event) => setCustom(event.target.value)}
          placeholder="Escribe uno que no esté en la lista"
        />
      </label>

      <label className="block">
        <span className="field-label">Observaciones</span>
        <textarea
          className="field-control"
          rows={2}
          maxLength={1000}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
            placeholder="Ayuno, indicaciones para la toma de muestra…"
        />
      </label>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => void submit()}
          disabled={pending}
          className="btn btn-primary"
        >
          {pending ? "Guardando…" : "Registrar pedido"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn">
          Cancelar
        </button>
      </div>
    </div>
  );
}