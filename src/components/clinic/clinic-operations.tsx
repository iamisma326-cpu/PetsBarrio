"use client";

import { BedDouble, Loader2, Megaphone, MessageCircle, Plus, Scissors, Tag, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { todayInLima } from "@/lib/clinic/batch-format";

import { CampaignsPanel } from "./clinic-campaigns";
import { StayCalendar } from "./stay-calendar";
import {
  MOTIVO_LABEL,
  QUOTE_STATUS_LABEL,
  STAY_KIND_LABEL,
  STAY_NOTICE_LABEL,
  STAY_STATUS_LABEL,
  canQuoteTransition,
  canStayTransition,
  estadoEfectivo,
  quoteTotals,
  semanaDe,
  stayNoticeFor,
  validarDescuento,
  type QuoteStatus,
  type StayKind,
  type StayStatus,
} from "@/lib/clinic/operations";
import { buildStayMessage, type StayNoticeKind } from "@/lib/clinic/share-message";

type Pestaña = "cotizaciones" | "grooming" | "hotel" | "descuentos" | "campanas";

type QuoteLinea = { description: string; quantity: string; unitPriceCents: string };

type Quote = {
  id: string;
  petName: string | null;
  ownerName: string | null;
  ownerPhone: string | null;
  title: string;
  status: QuoteStatus;
  validUntil: string | null;
  totalCents: number;
  lines: { id: string; description: string; quantity: number; unitPriceCents: number }[];
};

type Stay = {
  id: string;
  petName: string;
  ownerName: string | null;
  /** Teléfono del tutor para `wa.me`, o null si la ficha no lo tiene. */
  ownerPhone: string | null;
  kind: StayKind;
  status: StayStatus;
  startsAt: string;
  endsAt: string | null;
  priceCents: number;
  specifications: string | null;
  entries: { id: string; registeredAt: string; body: string }[];
  /** Estancias de grooming que se solapan con esta, ya calculadas en el servidor. */
  overlaps?: { id: string; petName: string; startsAt: string }[];
};

type Discount = {
  id: string;
  code: string;
  label: string;
  kind: "porcentaje" | "monto";
  value: number;
  scope: "todo" | "servicios" | "productos";
  validFrom: string | null;
  validUntil: string | null;
  maxUses: number | null;
  usedCount: number;
  isActive: boolean;
};

type Mascota = { id: string; name: string; ownerName: string | null };

const money = (cents: number) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(cents / 100);

const fecha = (iso: string) =>
  new Date(iso).toLocaleString("es-PE", { dateStyle: "short", timeStyle: "short" });

export function ClinicOperations({
  clinicId,
  canWrite = true,
}: {
  clinicId: string;
  canWrite?: boolean;
}) {
  const [pestaña, setPestaña] = useState<Pestaña>("cotizaciones");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [stays, setStays] = useState<Stay[]>([]);
  const [hotelCages, setHotelCages] = useState(0);
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [mascotas, setMascotas] = useState<Mascota[]>([]);
  /** Lunes de la semana que se está viendo en el calendario. */
  const [semana, setSemana] = useState(() => semanaDe(todayInLima())[0] ?? todayInLima());

  const [abrirForm, setAbrirForm] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const hoy = todayInLima();

  const load = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [q, s, d, p] = await Promise.all([
        fetch(`/api/clinics/${clinicId}/quotes`).then((r) => r.json()),
        fetch(`/api/clinics/${clinicId}/stays`).then((r) => r.json()),
        fetch(`/api/clinics/${clinicId}/discounts`).then((r) => r.json()),
        fetch(`/api/clinics/${clinicId}/patients`).then((r) => r.json()),
      ]);
      setQuotes(q.quotes ?? []);
      setStays(s.stays ?? []);
      setHotelCages(typeof s.hotelCages === "number" ? s.hotelCages : 0);
      setDiscounts(d.discounts ?? []);
      setMascotas(p.patients ?? p.pets ?? []);
    } catch {
      setError("No se pudieron cargar los datos.");
    } finally {
      setCargando(false);
    }
  }, [clinicId]);

  // El estado no puede fijarse durante el render: se difiere con setTimeout
  // para respetar react-hooks/set-state-in-effect.
  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function enviar(url: string, body: unknown, method = "POST") {
    setGuardando(true);
    setError(null);
    setAviso(null);
    try {
      const res = await fetch(url, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "No se pudo guardar.");
        return false;
      }
      await load();
      return true;
    } catch {
      setError("No se pudo conectar. Revisa tu conexión.");
      return false;
    } finally {
      setGuardando(false);
    }
  }

  /**
   * Abre WhatsApp con el mensaje del momento.
   *
   * Igual que en el resto del proyecto: si la ficha no tiene teléfono se avisa
   * en vez de abrir una pestaña que obliga a elegir contacto a mano.
   */
  function avisarEstancia(stay: Stay, notice: StayNoticeKind) {
    if (!stay.ownerPhone) {
      setError(
        `${stay.petName} no tiene teléfono del tutor registrado. Agrégalo en Propietarios para avisar por WhatsApp.`,
      );
      return;
    }
    setError(null);
    const texto = buildStayMessage({
      clinicName: "la veterinaria",
      petName: stay.petName,
      kind: stay.kind === "grooming" ? "grooming" : "hotel",
      notice,
    });
    window.open(
      `https://wa.me/${stay.ownerPhone.replace(/\D/g, "")}?text=${encodeURIComponent(texto)}`,
      "_blank",
      "noopener",
    );
  }

  const grooming = stays.filter((s) => s.kind === "grooming");
  const hotel = stays.filter((s) => s.kind === "hotel");

  return (
    <div className="mt-6 space-y-4">
      <div className="clinic-tabs">
        {(
          [
            ["cotizaciones", `Cotizaciones (${quotes.length})`, Tag],
            ["grooming", `Grooming (${grooming.length})`, Scissors],
            ["hotel", `Hotel (${hotel.length})`, BedDouble],
            ["descuentos", `Descuentos (${discounts.length})`, Users],
            ["campanas", "Campañas", Megaphone],
          ] as const
        ).map(([clave, texto, Icono]) => (
          <button
            key={clave}
            type="button"
            className={`clinic-tab ${pestaña === clave ? "clinic-tab-active" : ""}`}
            onClick={() => {
              setPestaña(clave);
              setAbrirForm(false);
              setError(null);
              setAviso(null);
            }}
          >
            <Icono className="mr-1 inline h-4 w-4" />
            {texto}
          </button>
        ))}
      </div>

      {error ? (
        <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>
      ) : null}
      {aviso ? (
        <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{aviso}</p>
      ) : null}

      {cargando ? (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </p>
      ) : (
        <>
          {/* Las campañas no se crean aquí: salen de los recordatorios de
              vacunas por vencer, para que el mensaje lleve datos reales. */}
          <div className={`flex flex-wrap items-center gap-2 ${pestaña === "campanas" ? "hidden" : ""}`}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setAbrirForm((v) => !v)}
            >
              <Plus className="mr-1 h-4 w-4" />
              {pestaña === "cotizaciones"
                ? "Nueva cotización"
                : pestaña === "descuentos"
                  ? "Nuevo descuento"
                  : pestaña === "grooming"
                    ? "Nuevo grooming"
                    : "Nueva estancia"}
            </button>
          </div>

          {abrirForm && pestaña === "cotizaciones" ? (
            <FormCotizacion
              mascotas={mascotas}
              guardando={guardando}
              onCancelar={() => setAbrirForm(false)}
              onGuardar={async (body) => {
                const ok = await enviar(`/api/clinics/${clinicId}/quotes`, body);
                if (ok) {
                  setAbrirForm(false);
                  setAviso("Cotización guardada.");
                }
              }}
            />
          ) : null}

          {abrirForm && (pestaña === "grooming" || pestaña === "hotel") ? (
            <FormEstancia
              mascotas={mascotas}
              kind={pestaña}
              hoy={hoy}
              guardando={guardando}
              onCancelar={() => setAbrirForm(false)}
              onGuardar={async (body) => {
                const ok = await enviar(`/api/clinics/${clinicId}/stays`, body);
                if (ok) {
                  setAbrirForm(false);
                  setAviso("Estancia registrada.");
                }
              }}
            />
          ) : null}

          {abrirForm && pestaña === "descuentos" ? (
            <FormDescuento
              guardando={guardando}
              onCancelar={() => setAbrirForm(false)}
              onGuardar={async (body) => {
                const ok = await enviar(`/api/clinics/${clinicId}/discounts`, body);
                if (ok) {
                  setAbrirForm(false);
                  setAviso("Descuento creado.");
                }
              }}
            />
          ) : null}

          {pestaña === "cotizaciones" ? (
            <div className="space-y-2">
              {quotes.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Aún no hay cotizaciones. Sirven para dar un precio antes de cobrar y convertirla
                  en boleta cuando el tutor acepta.
                </p>
              ) : (
                quotes.map((q) => {
                  const estado = estadoEfectivo(q.status, q.validUntil, hoy);
                  const siguiente: QuoteStatus[] = (
                    ["enviada", "aceptada", "rechazada", "convertida"] as QuoteStatus[]
                  ).filter((s) => canQuoteTransition(q.status, s));
                  return (
                    <div key={q.id} className="form-card">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-medium text-slate-900">{q.title}</p>
                          <p className="text-xs text-slate-500">
                            {q.petName ?? "Sin paciente"}
                            {q.ownerName ? ` · ${q.ownerName}` : ""}
                            {q.validUntil ? ` · válida hasta ${q.validUntil}` : ""}
                          </p>
                        </div>
                        <div className="text-right">
                          <span
                            className={`badge ${estado === "vencida" || estado === "rechazada" ? "badge-danger" : "badge-ok"}`}
                          >
                            {QUOTE_STATUS_LABEL[estado]}
                          </span>
                          <p className="mt-1 font-semibold text-slate-900">{money(q.totalCents)}</p>
                        </div>
                      </div>

                      <ul className="mt-3 space-y-1 text-sm text-slate-600">
                        {q.lines.map((l) => (
                          <li key={l.id} className="flex justify-between">
                            <span>
                              {l.quantity} × {l.description}
                            </span>
                            <span>{money(Math.round(l.quantity * l.unitPriceCents))}</span>
                          </li>
                        ))}
                      </ul>

                      {siguiente.length > 0 ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {siguiente.map((s) => (
                            <button
                              key={s}
                              type="button"
                              className="btn"
                              disabled={guardando}
                              onClick={() =>
                                void enviar(
                                  `/api/clinics/${clinicId}/quotes`,
                                  { id: q.id, status: s },
                                  "PATCH",
                                )
                              }
                            >
                              Marcar {QUOTE_STATUS_LABEL[s].toLowerCase()}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>
          ) : null}

          {pestaña === "grooming" || pestaña === "hotel" ? (
            <div className="space-y-2">
              <StayCalendar
                kind={pestaña === "grooming" ? "grooming" : "hotel"}
                estancias={stays}
                hotelCages={hotelCages}
                semana={semana}
                onCambiarSemana={setSemana}
              />

              {(pestaña === "grooming" ? grooming : hotel).length === 0 ? (
                <p className="text-sm text-slate-500">
                  {pestaña === "grooming"
                    ? "No hay servicios de grooming registrados."
                    : "No hay estancias de hotel registradas."}
                </p>
              ) : (
                (pestaña === "grooming" ? grooming : hotel).map((s) => {
                  const siguiente: StayStatus[] = (
                    ["en_proceso", "completado", "cancelado"] as StayStatus[]
                  ).filter((st) => canStayTransition(s.status, st));
                  return (
                    <div key={s.id} className="form-card">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-medium text-slate-900">
                            {s.petName} · {STAY_KIND_LABEL[s.kind]}
                          </p>
                          <p className="text-xs text-slate-500">
                            Entra {fecha(s.startsAt)}
                            {s.endsAt ? ` · sale ${fecha(s.endsAt)}` : ""}
                            {s.ownerName ? ` · ${s.ownerName}` : ""}
                          </p>
                        </div>
                        <div className="text-right">
                          <span
                            className={`badge ${s.status === "cancelado" ? "badge-danger" : "badge-ok"}`}
                          >
                            {STAY_STATUS_LABEL[s.status]}
                          </span>
                          <p className="mt-1 font-semibold text-slate-900">{money(s.priceCents)}</p>
                        </div>
                      </div>

                      {s.specifications ? (
                        <p className="mt-2 text-sm text-slate-600">{s.specifications}</p>
                      ) : null}

                      {/* Un solapamiento se avisa pero no impide trabajar:
                          el cálculo viene del servidor, sobre el mismo rango
                          que la lista, para no inventar choques. */}
                      {s.overlaps && s.overlaps.length > 0 ? (
                        <p className="mt-2 rounded-lg bg-[#fff7e6] px-2.5 py-1.5 text-xs text-[#8a5a00]">
                          Se cruza con {s.overlaps.map((o) => o.petName).join(", ")}.
                        </p>
                      ) : null}

                      {s.entries.length > 0 ? (
                        <ul className="mt-2 space-y-1 border-l-2 border-slate-100 pl-3 text-sm text-slate-600">
                          {s.entries.map((e) => (
                            <li key={e.id}>
                              <span className="text-xs text-slate-400">{fecha(e.registeredAt)}</span>{" "}
                              {e.body}
                            </li>
                          ))}
                        </ul>
                      ) : null}

                      {siguiente.length > 0 ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {siguiente.map((st) => (
                            <button
                              key={st}
                              type="button"
                              className="btn"
                              disabled={guardando}
                              onClick={() =>
                                void enviar(
                                  `/api/clinics/${clinicId}/stays`,
                                  { action: "status", id: s.id, status: st },
                                  "PATCH",
                                )
                              }
                            >
                              {STAY_STATUS_LABEL[st]}
                            </button>
                          ))}
                        </div>
                      ) : null}

                      {/* El aviso se ofrece aparte del cambio de estado: en el
                          mostrador se actualiza el estado con el cliente
                          delante y se avisa por WhatsApp solo cuando hace
                          falta. Juntarlos obligaría a enviar siempre. */}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
                        <span className="text-xs text-slate-400">Avisar al tutor:</span>
                        {stayNoticeFor(s.kind, s.status) ? (
                          <button
                            type="button"
                            onClick={() => avisarEstancia(s, stayNoticeFor(s.kind, s.status)!)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#cfe6d8] bg-[#f3faf6] px-2.5 py-1 text-xs font-medium text-[#1f6b45] transition hover:bg-[#e6f5ec]"
                          >
                            <MessageCircle size={12} aria-hidden="true" />
                            {STAY_NOTICE_LABEL[stayNoticeFor(s.kind, s.status)!]}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => avisarEstancia(s, "confirmada")}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600 transition hover:bg-slate-50"
                        >
                          <MessageCircle size={12} aria-hidden="true" />
                          Confirmar cita
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : null}

          {pestaña === "campanas" ? (
            <CampaignsPanel clinicId={clinicId} canWrite={canWrite} />
          ) : null}

          {pestaña === "descuentos" ? (
            <div className="clinic-table-wrap">
              <table className="clinic-table">
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Detalle</th>
                    <th>Alcance</th>
                    <th>Vigencia</th>
                    <th>Usos</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {discounts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-slate-500">
                        Sin descuentos configurados.
                      </td>
                    </tr>
                  ) : (
                    discounts.map((d) => {
                      const revision = validarDescuento(
                        {
                          code: d.code,
                          label: d.label,
                          kind: d.kind,
                          value: d.value,
                          scope: d.scope,
                          validFrom: d.validFrom,
                          validUntil: d.validUntil,
                          maxUses: d.maxUses,
                          usedCount: d.usedCount,
                          isActive: d.isActive,
                        },
                        hoy,
                        "mixto",
                      );
                      return (
                        <tr key={d.id}>
                          <td className="font-mono text-xs">{d.code}</td>
                          <td>
                            {d.label}
                            <span className="ml-1 text-xs text-slate-500">
                              {d.kind === "porcentaje"
                                ? `${(d.value / 100).toFixed(0)}%`
                                : money(d.value)}
                            </span>
                          </td>
                          <td className="text-xs">{d.scope}</td>
                          <td className="text-xs">
                            {d.validFrom ?? "—"} → {d.validUntil ?? "—"}
                          </td>
                          <td className="text-xs">
                            {d.usedCount}
                            {d.maxUses !== null ? ` / ${d.maxUses}` : ""}
                          </td>
                          <td>
                            {revision.ok ? (
                              <span className="badge badge-ok">Vigente</span>
                            ) : (
                              <span className="badge badge-danger">
                                {MOTIVO_LABEL[revision.motivo]}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

// ── Formularios ───────────────────────────────────────────────────────────

function FormCotizacion({
  mascotas,
  guardando,
  onCancelar,
  onGuardar,
}: {
  mascotas: Mascota[];
  guardando: boolean;
  onCancelar: () => void;
  onGuardar: (body: unknown) => void;
}) {
  const [petId, setPetId] = useState("");
  const [titulo, setTitulo] = useState("");
  const [lineas, setLineas] = useState<QuoteLinea[]>([
    { description: "", quantity: "1", unitPriceCents: "" },
  ]);

  const totales = quoteTotals(
    lineas.map((l) => ({
      description: l.description,
      quantity: Number(l.quantity) || 0,
      unitPriceCents: Math.round((Number(l.unitPriceCents) || 0) * 100),
    })),
  );

  return (
    <form
      className="form-card grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onGuardar({
          petId: petId || null,
          title: titulo,
          lines: lineas
            .filter((l) => l.description.trim().length >= 2)
            .map((l) => ({
              description: l.description,
              quantity: Number(l.quantity) || 1,
              unitPriceCents: Math.round((Number(l.unitPriceCents) || 0) * 100),
            })),
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          <span className="field-label">Título</span>
          <input
            className="field-control"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Ej. Cirugía de esterilización"
            required
            minLength={2}
          />
        </label>
        <label className="grid gap-1">
          <span className="field-label">Paciente (opcional)</span>
          <select className="field-control" value={petId} onChange={(e) => setPetId(e.target.value)}>
            <option value="">Sin paciente</option>
            {mascotas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.ownerName ? ` — ${m.ownerName}` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-2">
        <span className="field-label">Conceptos</span>
        {lineas.map((l, i) => (
          <div key={i} className="grid grid-cols-12 gap-2">
            <input
              className="field-control col-span-6"
              placeholder="Descripción"
              value={l.description}
              onChange={(e) =>
                setLineas((prev) =>
                  prev.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)),
                )
              }
            />
            <input
              className="field-control col-span-2"
              type="number"
              min="0.01"
              step="0.01"
              value={l.quantity}
              onChange={(e) =>
                setLineas((prev) =>
                  prev.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)),
                )
              }
            />
            <input
              className="field-control col-span-3"
              type="number"
              min="0"
              step="0.01"
              placeholder="Precio S/"
              value={l.unitPriceCents}
              onChange={(e) =>
                setLineas((prev) =>
                  prev.map((x, j) => (j === i ? { ...x, unitPriceCents: e.target.value } : x)),
                )
              }
            />
            <button
              type="button"
              className="btn col-span-1"
              onClick={() => setLineas((prev) => prev.filter((_, j) => j !== i))}
            >
              ×
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn"
          onClick={() =>
            setLineas((prev) => [...prev, { description: "", quantity: "1", unitPriceCents: "" }])
          }
        >
          Agregar concepto
        </button>
      </div>

      <p className="text-sm font-medium text-slate-900">Total: {money(totales.totalCents)}</p>

      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={guardando}>
          {guardando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
          Guardar cotización
        </button>
        <button type="button" className="btn" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function FormEstancia({
  mascotas,
  kind,
  hoy,
  guardando,
  onCancelar,
  onGuardar,
}: {
  mascotas: Mascota[];
  kind: StayKind;
  hoy: string;
  guardando: boolean;
  onCancelar: () => void;
  onGuardar: (body: unknown) => void;
}) {
  const [petId, setPetId] = useState("");
  const [inicio, setInicio] = useState(`${hoy}T09:00`);
  const [precio, setPrecio] = useState("");
  const [especificaciones, setEspecificaciones] = useState("");

  return (
    <form
      className="form-card grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onGuardar({
          petId,
          kind,
          startsAt: new Date(inicio).toISOString(),
          priceCents: Math.round((Number(precio) || 0) * 100),
          specifications: especificaciones || null,
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          <span className="field-label">Paciente</span>
          <select
            className="field-control"
            value={petId}
            onChange={(e) => setPetId(e.target.value)}
            required
          >
            <option value="">Selecciona…</option>
            {mascotas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.ownerName ? ` — ${m.ownerName}` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="field-label">
            {kind === "grooming" ? "Hora de entrada" : "Ingreso"}
          </span>
          <input
            className="field-control"
            type="datetime-local"
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
            required
          />
        </label>
      </div>

      <label className="grid gap-1">
        <span className="field-label">Precio (S/)</span>
        <input
          className="field-control"
          type="number"
          min="0"
          step="0.01"
          value={precio}
          onChange={(e) => setPrecio(e.target.value)}
        />
      </label>

      <label className="grid gap-1">
        <span className="field-label">
          {kind === "grooming" ? "Especificaciones del servicio" : "Indicaciones de la estancia"}
        </span>
        <textarea
          className="field-control"
          rows={3}
          value={especificaciones}
          onChange={(e) => setEspecificaciones(e.target.value)}
          placeholder={
            kind === "grooming"
              ? "Corte, baño medicado, sin secadora…"
              : "Alimentación, medicación, objetos que trae…"
          }
        />
      </label>

      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={guardando}>
          {guardando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
          Guardar
        </button>
        <button type="button" className="btn" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function FormDescuento({
  guardando,
  onCancelar,
  onGuardar,
}: {
  guardando: boolean;
  onCancelar: () => void;
  onGuardar: (body: unknown) => void;
}) {
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<"porcentaje" | "monto">("porcentaje");
  const [valor, setValor] = useState("10");
  const [scope, setScope] = useState<"todo" | "servicios" | "productos">("todo");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [maxUsos, setMaxUsos] = useState("");

  return (
    <form
      className="form-card grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onGuardar({
          code,
          label,
          kind,
          // Porcentaje se guarda en puntos base para no perder el decimal.
          value:
            kind === "porcentaje"
              ? Math.round((Number(valor) || 0) * 100)
              : Math.round((Number(valor) || 0) * 100),
          scope,
          validFrom: desde || null,
          validUntil: hasta || null,
          maxUses: maxUsos ? Number(maxUsos) : null,
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          <span className="field-label">Código</span>
          <input
            className="field-control font-mono uppercase"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="BIENVENIDO"
            required
            minLength={2}
          />
        </label>
        <label className="grid gap-1">
          <span className="field-label">Nombre visible</span>
          <input
            className="field-control"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Descuento de bienvenida"
            required
            minLength={2}
          />
        </label>
        <label className="grid gap-1">
          <span className="field-label">Tipo</span>
          <select
            className="field-control"
            value={kind}
            onChange={(e) => setKind(e.target.value as "porcentaje" | "monto")}
          >
            <option value="porcentaje">Porcentaje</option>
            <option value="monto">Monto fijo</option>
          </select>
        </label>
        <label className="grid gap-1">
          <span className="field-label">{kind === "porcentaje" ? "Porcentaje (%)" : "Monto (S/)"}</span>
          <input
            className="field-control"
            type="number"
            min="0.01"
            step="0.01"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            required
          />
        </label>
        <label className="grid gap-1">
          <span className="field-label">Aplica a</span>
          <select
            className="field-control"
            value={scope}
            onChange={(e) => setScope(e.target.value as "todo" | "servicios" | "productos")}
          >
            <option value="todo">Todo</option>
            <option value="servicios">Solo servicios</option>
            <option value="productos">Solo productos</option>
          </select>
        </label>
        <label className="grid gap-1">
          <span className="field-label">Máximo de usos (vacío = ilimitado)</span>
          <input
            className="field-control"
            type="number"
            min="1"
            value={maxUsos}
            onChange={(e) => setMaxUsos(e.target.value)}
          />
        </label>
        <label className="grid gap-1">
          <span className="field-label">Vigente desde</span>
          <input
            className="field-control"
            type="date"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
        </label>
        <label className="grid gap-1">
          <span className="field-label">Vigente hasta</span>
          <input
            className="field-control"
            type="date"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
          />
        </label>
      </div>

      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={guardando}>
          {guardando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
          Crear descuento
        </button>
        <button type="button" className="btn" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
