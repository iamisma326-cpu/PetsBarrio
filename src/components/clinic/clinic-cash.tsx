"use client";

import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Loader2,
  Lock,
  Minus,
  Plus,
  Printer,
  Unlock,
  X,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";

import { phoneToWhatsAppHref } from "@/lib/identity/phone";
import { buildShareMessage } from "@/lib/clinic/share-message";
import { describeOpenCount, describeShareRead, type ShareFilter } from "@/lib/clinic/share-read";

type Invoice = {
  id: string;
  series: string;
  number: number;
  petName: string | null;
  ownerPhone: string | null;
  status: string;
  paymentMethod: string | null;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  issuedAt: string;
  voidReason: string | null;
  ownerName: string | null;
  /** Estado del enlace compartido; `null` si la boleta nunca se compartió. */
  shareRead: { lastAccessAt: string | null; accessCount: number } | null;
};

type Expense = {
  id: string;
  amountCents: number;
  paymentMethod: string;
  reason: string;
  description: string;
  notes: string | null;
  createdAt: string;
  voidedAt: string | null;
  createdByName: string | null;
};

type OpenSession = {
  id: string;
  openingCents: number;
  openedAt: string;
  cashCents: number;
  expenseCents?: number;
  expectedCents: number;
};

type SessionHistory = {
  id: string;
  openedAt: string;
  closedAt: string | null;
  openingCents: number;
  expectedCents: number | null;
  countedCents: number | null;
  differenceCents: number | null;
};

type Report = {
  totals: {
    invoiceCount: number;
    paidCents: number;
    pendingCents: number;
    voidedCents: number;
    byMethod: Record<string, number>;
    cashCents: number;
  };
  sessions: SessionHistory[];
};

const money = (cents: number) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(cents / 100);

const METHOD_LABELS: Record<string, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  yape: "Yape",
  plin: "Plin",
  transferencia: "Transferencia",
};

const EXPENSE_LABELS: Record<string, string> = {
  proveedor: "Pago a proveedor",
  insumo: "Compra de insumo",
  servicio: "Servicio",
  planilla: "Planilla",
  deposito: "Depósito al banco",
  otro: "Otro",
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Pendiente",
  paid: "Pagado",
  void: "Anulado",
};

/** Opciones del filtro por lectura del enlace compartido. */
const SHARE_FILTER_OPTIONS: { value: ShareFilter; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "unread", label: "Sin abrir" },
  { value: "read", label: "Abiertas" },
];

/**
 * Indica si el tutor abrió el enlace de la boleta.
 *
 * Mandar una boleta y no saber si llegó es casi lo mismo que no mandarla.
 * El estado se deriva de `lastAccessAt`, que el servidor actualiza cuando
 * alguien descarga el PDF por el enlace público.
 */
function ShareReadBadge({
  read,
}: {
  read: { lastAccessAt: string | null; accessCount: number };
}) {
  const state = describeShareRead(read.lastAccessAt);
  const extra = describeOpenCount(read.accessCount);

  if (!state.opened) {
    return (
      <span
        className="mt-0.5 block text-[10px] font-normal text-muted"
        title="El enlace se generó pero nadie lo abrió todavía."
      >
        Enlace sin abrir
      </span>
    );
  }

  return (
    <span
      className="mt-0.5 block text-[10px] font-normal text-[#1e8449]"
      title={`El tutor descargó la boleta ${state.label}.`}
    >
      Visto {state.label}
      {extra ? <span className="text-muted"> · {extra}</span> : null}
    </span>
  );
}

/**
 * Fecha de hoy en hora de Lima, no en UTC.
 *
 * A las 20:00 en Lima, UTC ya es el día siguiente: usar `toISOString()` hacía
 * que la caja consultara un día en el que todavía no había ningún turno.
 */
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());

/** Convierte "12.50" a 1250 céntimos. */
function solesToCents(value: string): number {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
}

export function ClinicCash({
  clinicId,
  clinicName,
  canManage,
}: {
  clinicId: string;
  /** Se usa en el mensaje de WhatsApp; el tutor tiene que saber quién escribe. */
  clinicName: string;
  canManage: boolean;
}) {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [openSession, setOpenSession] = useState<OpenSession | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [day, setDay] = useState(today);
  // Filtro por estado de lectura de la boleta compartida. No se filtra en el
  // cliente: el contador de "sin abrir" tiene que salir de la base, porque la
  // tabla trae como máximo 200 filas y lo que quede fuera no se vería.
  const [shareFilter, setShareFilter] = useState<ShareFilter>("all");
  const [unreadCount, setUnreadCount] = useState(0);
  // Cargos anotados en consulta que todavía no están en ninguna boleta.
  const [unbilled, setUnbilled] = useState<{
    items: {
      id: string;
      description: string;
      quantity: number;
      unitPriceCents: number;
      petName: string | null;
    }[];
    totalCents: number;
  }>({ items: [], totalCents: 0 });
  const [showCharge, setShowCharge] = useState(false);
  const [emitAsPending, setEmitAsPending] = useState(false);
  // Código de descuento escrito en caja. Si hay uno, el servidor manda y el
  // monto manual se deshabilita para que no se sumen dos descuentos.
  const [codigoDescuento, setCodigoDescuento] = useState("");
  const [closing, setClosing] = useState(false);
  const [voiding, setVoiding] = useState<string | null>(null);
  // Un comprobante puede tener varias líneas: consulta + vacuna + antipulgas
  // en una sola boleta, como en el mostrador real.
  const [lines, setLines] = useState<
    {
      key: string;
      description: string;
      quantity: string;
      price: string;
      productId?: string;
      serviceId?: string;
    }[]
  >([{ key: "l1", description: "", quantity: "1", price: "" }]);
  // Productos del inventario para cobrarlos con descuento de stock.
  const [products, setProducts] = useState<
    { id: string; name: string; priceCents: number; stockCurrent: number; unit: string }[]
  >([]);
  // Servicios del catálogo. No cambian el precio (el cajero lo escribe), pero
  // sí marcan la línea como servicio: sin eso un cupón de "solo servicios" no
  // encuentra ninguna línea a la que aplicarse.
  const [services, setServices] = useState<
    { id: string; name: string; priceCents: number }[]
  >([]);

  // Egresos: sin ellos el arqueo no explica por qué falta dinero.
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [showExpense, setShowExpense] = useState(false);
  const [expenseBusy, setExpenseBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [invoiceRes, sessionRes, productRes, serviceRes] = await Promise.all([
        fetch(`/api/clinics/${clinicId}/invoices?from=${day}&to=${day}&filter=${shareFilter}`, {
          cache: "no-store",
        }),
        fetch(`/api/clinics/${clinicId}/cash-sessions?from=${day}&to=${day}`, { cache: "no-store" }),
        fetch(`/api/clinics/${clinicId}/products`, { cache: "no-store" }),
        fetch(`/api/clinics/${clinicId}/services`, { cache: "no-store" }),
      ]);

      if (serviceRes.ok) {
        const serviceData = await serviceRes.json();
        setServices(serviceData.services ?? []);
      }

      if (productRes.ok) {
        const productData = await productRes.json();
        setProducts((productData.products ?? []).filter((p: { stockCurrent: number }) => p.stockCurrent > 0));
      }

      const invoiceData = await invoiceRes.json();
      if (!invoiceRes.ok) {
        setError(invoiceData.error ?? "No pudimos cargar la caja.");
        return;
      }
      setInvoices(invoiceData.invoices ?? []);
      setUnreadCount(invoiceData.unreadCount ?? 0);
      setUnbilled(invoiceData.unbilled ?? { items: [], totalCents: 0 });
      setOpenSession(invoiceData.openSession ?? null);

      if (sessionRes.ok) {
        const sessionData = await sessionRes.json();
        setReport(sessionData.report ?? null);
        setExpenses(sessionData.expenses?.expenses ?? []);
      }
    } catch {
      setError("No pudimos cargar la caja. Revisa tu conexión.");
    } finally {
      setLoading(false);
    }
  }, [clinicId, day, shareFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function openCash(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setBusy(true);
    setError("");

    try {
      const response = await fetch(`/api/clinics/${clinicId}/cash-sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          openingCents: solesToCents(String(form.get("opening") ?? "0")),
          notes: String(form.get("notes") ?? ""),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos abrir la caja.");
        return;
      }
      formEl.reset();
      setMessage("Caja abierta.");
      await load();
    } catch {
      setError("No pudimos abrir la caja. Revisa tu conexión.");
    } finally {
      setBusy(false);
    }
  }

  async function closeCash(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!openSession) return;
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setBusy(true);
    setError("");

    try {
      const response = await fetch(
        `/api/clinics/${clinicId}/cash-sessions/${openSession.id}/close`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            countedCents: solesToCents(String(form.get("counted") ?? "0")),
            notes: String(form.get("notes") ?? ""),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos cerrar la caja.");
        return;
      }
      formEl.reset();
      setClosing(false);

      const difference = result.differenceCents as number;
      setMessage(
        difference === 0
          ? "Caja cerrada. Cuadra exacto: S/ 0.00 de diferencia."
          : `Caja cerrada con una diferencia de ${money(difference)}.`,
      );
      await load();
    } catch {
      setError("No pudimos cerrar la caja. Revisa tu conexión.");
    } finally {
      setBusy(false);
    }
  }

  async function charge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setBusy(true);
    setError("");

    // Las líneas vacías se descartan: si alguien dejó una fila de más, no debe
    // bloquear el cobro ni mandar un servicio sin descripción.
    const cleanLines = lines
      .filter((line) => line.description.trim() !== "" && line.price.trim() !== "")
      .map((line) => ({
        description: line.description.trim(),
        quantity: Math.max(1, Number(line.quantity) || 1),
        unitPriceCents: solesToCents(line.price),
        ...(line.productId ? { productId: line.productId } : {}),
        // Solo si no es producto: una línea no puede ser las dos cosas, y el
        // producto manda porque es el que descuenta stock.
        ...(!line.productId && line.serviceId ? { serviceId: line.serviceId } : {}),
      }));

    if (cleanLines.length === 0) {
      setError("Agrega al menos un servicio con descripción y precio.");
      setBusy(false);
      return;
    }

    try {
      const response = await fetch(`/api/clinics/${clinicId}/invoices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: cleanLines,
          discountCents: solesToCents(String(form.get("discount") ?? "0")),
          // El código manda sobre el monto escrito: el servidor recalcula el
          // descuento con la regla guardada y así no se puede saltar el tope de
          // usos ni la vigencia escribiendo un número a mano.
          ...(codigoDescuento.trim() ? { discountCode: codigoDescuento.trim() } : {}),
          paymentMethod: String(form.get("paymentMethod") ?? "efectivo"),
          status: emitAsPending ? "draft" : "paid",
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos registrar el cobro.");
        return;
      }
      formEl.reset();
      setCodigoDescuento("");
      setLines([{ key: "l1", description: "", quantity: "1", price: "" }]);
      setShowCharge(false);
      setEmitAsPending(false);
      setMessage(
        emitAsPending
          ? `Comprobante ${result.series}-${String(result.number).padStart(6, "0")} quedó pendiente de pago.`
          : `Comprobante ${result.series}-${String(result.number).padStart(6, "0")} cobrado.`,
      );
      await load();
    } catch {
      setError("No pudimos registrar el cobro. Revisa tu conexión.");
    } finally {
      setBusy(false);
    }
  }

  async function payInvoice(invoiceId: string) {
    // El medio de pago define el arqueo: se pregunta en vez de asumir efectivo.
    const method = window.prompt(
      "¿Cómo se pagó? Escribe: efectivo, tarjeta, yape, plin o transferencia.",
      "efectivo",
    );
    if (method === null) return;

    const normalized = method.trim().toLowerCase();
    if (!["efectivo", "tarjeta", "yape", "plin", "transferencia"].includes(normalized)) {
      setError("Medio de pago no válido. Usa efectivo, tarjeta, yape, plin o transferencia.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(
        `/api/clinics/${clinicId}/invoices/${invoiceId}/pay`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentMethod: normalized }),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos cobrar el comprobante.");
        return;
      }
      setMessage("Comprobante cobrado y agregado al turno de caja.");
      await load();
    } catch {
      setError("No pudimos cobrar el comprobante. Revisa tu conexión.");
    } finally {
      setBusy(false);
    }
  }

  async function addExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    if (!openSession) return;

    setExpenseBusy(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/api/clinics/${clinicId}/cash-sessions/${openSession.id}/expenses`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amountCents: solesToCents(String(form.get("amount") ?? "0")),
            paymentMethod: String(form.get("method") ?? "efectivo"),
            reason: String(form.get("reason") ?? "otro"),
            description: String(form.get("description") ?? ""),
            notes: String(form.get("notes") ?? "") || undefined,
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos registrar el egreso.");
        return;
      }

      formEl.reset();
      setShowExpense(false);
      setMessage("Egreso registrado.");
      await load();
    } catch {
      setError("No pudimos registrar el egreso. Revisa tu conexión.");
    } finally {
      setExpenseBusy(false);
    }
  }

  /**
   * Anula un egreso.
   *
   * No se borra: el arqueo de un turno ya cerrado tiene que seguir siendo
   * explicable. Por eso se pide confirmación.
   */
  async function voidExpense(expenseId: string) {
    if (!openSession) return;
    if (!window.confirm("¿Anular este egreso? Dejará de contar en el arqueo.")) return;

    setExpenseBusy(true);
    setError("");

    try {
      const response = await fetch(
        `/api/clinics/${clinicId}/cash-sessions/${openSession.id}/expenses/${expenseId}`,
        { method: "DELETE" },
      );
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos anular el egreso.");
        return;
      }

      setMessage("Egreso anulado.");
      await load();
    } catch {
      setError("No pudimos anular el egreso. Revisa tu conexión.");
    } finally {
      setExpenseBusy(false);
    }
  }

  /**
   * Comparte la boleta por WhatsApp.
   *
   * Se genera un enlace público (token firmado, 30 días) y se abre WhatsApp
   * con el mensaje ya escrito. Se manda el enlace y no el PDF porque adjuntar
   * archivos por WhatsApp exige la API de Meta con plantillas aprobadas; con
   * el enlace el tutor toca, descarga y ya está.
   */
  async function shareInvoice(invoice: Invoice) {
    setBusy(true);
    setError("");

    try {
      const response = await fetch(`/api/clinics/${clinicId}/invoices/${invoice.id}/share`, {
        method: "POST",
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos generar el enlace.");
        return;
      }

      const url = `${window.location.origin}${result.path}`;
      const message = buildShareMessage({
        clinicName,
        patientName: invoice.petName,
        url,
        totalLabel: money(invoice.totalCents),
      });

      // Sin teléfono registrado igual sirve: WhatsApp deja elegir el contacto.
      const href = invoice.ownerPhone
        ? `${phoneToWhatsAppHref(null, invoice.ownerPhone)}?text=${encodeURIComponent(message)}`
        : `https://wa.me/?text=${encodeURIComponent(message)}`;

      window.open(href, "_blank", "noopener,noreferrer");
      setMessage("Enlace copiado al chat de WhatsApp.");
    } catch {
      setError("No pudimos generar el enlace.");
    } finally {
      setBusy(false);
    }
  }

  async function voidInvoice(invoiceId: string) {
    setBusy(true);
    setError("");

    try {
      const response = await fetch(`/api/clinics/${clinicId}/invoices/${invoiceId}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Anulado desde caja" }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos anular el comprobante.");
        return;
      }
      setVoiding(null);
      setMessage("Comprobante anulado.");
      await load();
    } catch {
      setError("No pudimos anular el comprobante.");
    } finally {
      setBusy(false);
    }
  }

  const difference = (session: SessionHistory) =>
    session.differenceCents === null ? null : session.differenceCents;

  return (
    <div className="grid gap-6">
      {message ? (
        <p className="rounded-xl bg-[#e8f8ee] px-4 py-3 text-sm text-[#1e8449]" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {/* --- Estado del turno --- */}
      <section className="form-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold">
              <Banknote size={17} aria-hidden="true" />
              Turno de caja
            </h2>
            {openSession ? (
              <p className="mt-1 text-sm text-muted">
                Abierta desde {new Date(openSession.openedAt).toLocaleString("es-PE")} · fondo{" "}
                {money(openSession.openingCents)}
              </p>
            ) : (
              <p className="mt-1 text-sm text-muted">No hay turno abierto.</p>
            )}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted">Día</span>
            <input
              type="date"
              value={day}
              onChange={(event) => setDay(event.currentTarget.value)}
              className="field-control w-auto"
            />
          </label>
        </div>

        {/* Si el tutor abrió la boleta no basta verlo fila por fila: hay que
            poder encontrar rápido cuáles siguen sin abrirse, que son las que
            necesitan un reenvío. El contador va en la etiqueta y no se oculta
            en cero: "Sin abrir (0)" también es información. */}
        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar por estado del enlace">
          {SHARE_FILTER_OPTIONS.map((option) => {
            const active = shareFilter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setShareFilter(option.value)}
                className={
                  active
                    ? "rounded-full bg-[#2e9e5d] px-3 py-1 text-xs font-semibold text-white"
                    : "rounded-full border border-[#d2eadc] px-3 py-1 text-xs font-semibold text-[#536159] hover:border-[#bddfcb] hover:bg-white"
                }
              >
                {option.value === "unread" ? `Sin abrir (${unreadCount})` : option.label}
              </button>
            );
          })}
        </div>

        {openSession ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-[#f4f8f5] px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-muted">Efectivo cobrado</p>
              <p className="mt-1 text-lg font-semibold">{money(openSession.cashCents)}</p>
            </div>
            <div className="rounded-xl bg-[#f4f8f5] px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-muted">Egresos</p>
              <p className="mt-1 text-lg font-semibold text-[#b45309]">
                −{money(openSession.expenseCents ?? 0)}
              </p>
            </div>
            <div className="rounded-xl bg-[#f4f8f5] px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-muted">Esperado en cajón</p>
              <p className="mt-1 text-lg font-semibold">{money(openSession.expectedCents)}</p>
            </div>
            <div className="flex items-end">
              {canManage ? (
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => setClosing((value) => !value)}
                >
                  <Lock size={15} aria-hidden="true" />
                  {closing ? "Cancelar" : "Cerrar caja"}
                </button>
              ) : null}
            </div>
          </div>
        ) : canManage ? (
          <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end" onSubmit={openCash}>
            <label className="block">
              <span className="field-label">Fondo inicial (S/)</span>
              <input name="opening" className="field-control" placeholder="50.00" defaultValue="0" />
            </label>
            <label className="block">
              <span className="field-label">Nota (opcional)</span>
              <input name="notes" className="field-control" placeholder="Turno mañana" />
            </label>
            <button type="submit" className="button button-primary" disabled={busy}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Unlock size={15} />}
              Abrir caja
            </button>
          </form>
        ) : (
          <p className="mt-3 text-sm text-muted">
            Solo el administrador de la clínica puede abrir la caja.
          </p>
        )}

        {closing && openSession ? (
          <form className="mt-4 grid gap-3 rounded-xl bg-[#f4f8f5] p-4" onSubmit={closeCash}>
            <p className="text-sm">
              Cuenta el dinero del cajón y escribe el total. El sistema lo compara con lo esperado
              ({money(openSession.expectedCents)}).
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">Contado (S/)</span>
                <input
                  name="counted"
                  required
                  className="field-control"
                  defaultValue={(openSession.expectedCents / 100).toFixed(2)}
                />
              </label>
              <label className="block">
                <span className="field-label">Observación (opcional)</span>
                <input name="notes" className="field-control" placeholder="Faltó vuelto" />
              </label>
            </div>
            <button type="submit" className="button button-primary w-fit" disabled={busy}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Lock size={15} />}
              Cerrar y arquear
            </button>
          </form>
        ) : null}
      </section>

      {/* --- Egresos del turno ---
          Sin esto el arqueo miente: pagar al proveedor con el dinero del
          cajón aparecería como faltante sin explicación. */}
      {openSession ? (
        <section className="form-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Egresos del turno</h2>
              <p className="mt-1 text-sm text-muted">
                Dinero que salió de la caja: proveedores, insumos, servicios.
              </p>
            </div>
            {canManage ? (
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setShowExpense((value) => !value)}
              >
                <Minus size={15} aria-hidden="true" />
                {showExpense ? "Cancelar" : "Registrar egreso"}
              </button>
            ) : null}
          </div>

          {showExpense && canManage ? (
            <form className="mt-4 grid gap-3 rounded-xl bg-[#f4f8f5] p-4" onSubmit={addExpense}>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="field-label">Monto (S/)</span>
                  <input
                    name="amount"
                    required
                    inputMode="decimal"
                    className="field-control"
                    placeholder="120.00"
                  />
                </label>
                <label className="block">
                  <span className="field-label">Motivo</span>
                  <select name="reason" className="field-control" defaultValue="insumo">
                    {Object.entries(EXPENSE_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="field-label">Medio de pago</span>
                  <select name="method" className="field-control" defaultValue="efectivo">
                    {Object.entries(METHOD_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="field-label">Descripción</span>
                <input
                  name="description"
                  required
                  minLength={3}
                  className="field-control"
                  placeholder="Compra de gasas y algodón"
                />
              </label>
              <label className="block">
                <span className="field-label">Nota (opcional)</span>
                <input name="notes" className="field-control" placeholder="Boleta 001-2345" />
              </label>
              <p className="text-xs text-muted">
                Solo el efectivo descuenta del cajón. Lo pagado con tarjeta o transferencia se
                registra para el reporte del día, pero no afecta el arqueo.
              </p>
              <button type="submit" className="button button-primary w-fit" disabled={expenseBusy}>
                {expenseBusy ? <Loader2 size={15} className="animate-spin" /> : <Minus size={15} />}
                Registrar egreso
              </button>
            </form>
          ) : null}

          {expenses.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No hay egresos registrados en este turno.</p>
          ) : (
            <ul className="mt-4 divide-y divide-[#e6efe9]">
              {expenses.map((expense) => (
                <li
                  key={expense.id}
                  className={`flex flex-wrap items-center justify-between gap-3 py-3 ${
                    expense.voidedAt ? "opacity-50" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-medium">
                      {expense.description}
                      {expense.voidedAt ? (
                        <span className="ml-2 text-xs font-normal text-muted">(anulado)</span>
                      ) : null}
                    </p>
                    <p className="text-sm text-muted">
                      {EXPENSE_LABELS[expense.reason] ?? expense.reason} ·{" "}
                      {METHOD_LABELS[expense.paymentMethod] ?? expense.paymentMethod}
                      {expense.createdByName ? ` · ${expense.createdByName}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-[#b45309]">
                      −{money(expense.amountCents)}
                    </span>
                    {canManage && !expense.voidedAt ? (
                      <button
                        type="button"
                        className="text-xs font-semibold text-muted hover:text-[#b91c1c]"
                        onClick={() => void voidExpense(expense.id)}
                        disabled={expenseBusy}
                      >
                        Anular
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* --- Cargos de consulta sin boleta ---
          Son servicios ya aplicados al paciente que todavía no están en
          ningún comprobante. Van antes de "Cobros del día" porque es lo
          primero que la recepcionista necesita cerrar. */}
      {unbilled.items.length > 0 ? (
        <section className="form-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Cargos de consulta sin cobrar</h2>
            <span className="text-sm font-semibold text-[#b45309]">
              {money(unbilled.totalCents)}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            Anotados por el veterinario durante la atención. Se cobran en una boleta nueva desde la ficha
            del paciente.
          </p>
          <ul className="mt-3 grid gap-1">
            {unbilled.items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#eef8f2] px-3 py-1.5 text-sm"
              >
                <span>
                  {item.description}
                  {item.quantity > 1 ? <span className="text-muted"> × {item.quantity}</span> : null}
                  {item.petName ? <span className="text-muted"> · {item.petName}</span> : null}
                </span>
                <span className="tabular-nums">{money(item.quantity * item.unitPriceCents)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* --- Cobros del día --- */}
      <section className="form-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Cobros del día</h2>
          {canManage && openSession ? (
            <button
              type="button"
              className="button button-primary"
              onClick={() => setShowCharge((value) => !value)}
            >
              <Plus size={15} aria-hidden="true" />
              {showCharge ? "Cerrar" : "Nuevo cobro"}
            </button>
          ) : null}
        </div>

        {showCharge ? (
          <form className="mt-4 grid gap-3 rounded-xl bg-[#f4f8f5] p-4" onSubmit={charge}>
            <div className="grid gap-2">
              <div className="flex items-center justify-between">
                <span className="field-label">Servicios cobrados</span>
                <button
                  type="button"
                  onClick={() =>
                    setLines((current) => [
                      ...current,
                      {
                        key: Math.random().toString(36).slice(2),
                        description: "",
                        quantity: "1",
                        price: "",
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1e8449] hover:underline"
                >
                  <Plus size={14} aria-hidden="true" />
                  Agregar servicio
                </button>
              </div>

              {lines.map((line, index) => (
                <div key={line.key} className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]">
                  <div>
                    <input
                      aria-label={`Servicio ${index + 1}`}
                      maxLength={200}
                      className="field-control"
                      placeholder={index === 0 ? "Consulta general" : "Vacuna antirrábica"}
                    value={line.description}
                    onChange={(event) => {
                      // El valor se lee aqui y no dentro del updater: cuando
                      // React ejecuta el updater, el evento ya se reciclo y
                      // currentTarget vale null.
                      const value = event.currentTarget.value;
                        setLines((current) =>
                          current.map((item) =>
                            item.key === line.key ? { ...item, description: value } : item,
                          ),
                        );
                      }}
                    />
                    {/* Marcar la línea como servicio permite que un cupón de
                        "solo servicios" la encuentre. No pone el precio: el
                        cajero escribe lo que cobra de verdad. */}
                    {services.length > 0 && !line.productId ? (
                      <select
                        aria-label={`Servicio del catálogo ${index + 1}`}
                        className="field-control mt-1 text-xs"
                        value={line.serviceId ?? ""}
                        onChange={(event) => {
                          const serviceId = event.currentTarget.value;
                          const service = services.find((item) => item.id === serviceId);
                          setLines((current) =>
                            current.map((item) =>
                              item.key === line.key
                                ? {
                                    ...item,
                                    serviceId: serviceId || undefined,
                                    description:
                                      service && !item.description.trim()
                                        ? service.name
                                        : item.description,
                                  }
                                : item,
                            ),
                          );
                        }}
                      >
                        <option value="">— Sin servicio del catálogo —</option>
                        {services.map((service) => (
                          <option key={service.id} value={service.id}>
                            {service.name}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    {/* Elegir un producto del inventario descuenta stock al cobrar. */}
                    {products.length > 0 ? (
                      <select
                        aria-label={`Producto del inventario ${index + 1}`}
                        className="field-control mt-1 text-xs"
                        value={line.productId ?? ""}
                        onChange={(event) => {
                          const productId = event.currentTarget.value;
                          const product = products.find((item) => item.id === productId);
                          setLines((current) =>
                            current.map((item) =>
                              item.key === line.key
                                ? {
                                    ...item,
                                    productId: productId || undefined,
                                    // Un producto no puede ser también servicio.
                                    serviceId: productId ? undefined : item.serviceId,
                                    description: product ? product.name : item.description,
                                    price: product
                                      ? (product.priceCents / 100).toFixed(2)
                                      : item.price,
                                  }
                                : item,
                            ),
                          );
                        }}
                      >
                        <option value="">— Sin descuento de stock —</option>
                        {products.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name} · S/ {(product.priceCents / 100).toFixed(2)} ·{" "}
                            {product.stockCurrent} {product.unit}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                  <input
                    aria-label={`Cantidad ${index + 1}`}
                    type="number"
                    min="1"
                    className="field-control"
                    value={line.quantity}
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      setLines((current) =>
                        current.map((item) =>
                          item.key === line.key ? { ...item, quantity: value } : item,
                        ),
                      );
                    }}
                  />
                  <input
                    aria-label={`Precio ${index + 1}`}
                    className="field-control"
                    placeholder="50.00"
                    value={line.price}
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      setLines((current) =>
                        current.map((item) =>
                          item.key === line.key ? { ...item, price: value } : item,
                        ),
                      );
                    }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setLines((current) =>
                        current.length === 1 ? current : current.filter((item) => item.key !== line.key),
                      )
                    }
                    disabled={lines.length === 1}
                    className="text-muted hover:text-red-600 disabled:opacity-30"
                    aria-label={`Quitar servicio ${index + 1}`}
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                </div>
              ))}

              {/* Total calculado en vivo, antes de cobrar. */}
              <p className="text-sm text-muted">
                Subtotal:{" "}
                <strong className="text-ink">
                  {money(
                    lines.reduce(
                      (sum, line) =>
                        sum + (Number(line.quantity) || 0) * solesToCents(line.price),
                      0,
                    ),
                  )}
                </strong>
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="block">
                <span className="field-label">Descuento (S/)</span>
                <input
                  name="discount"
                  className="field-control"
                  placeholder="0.00"
                  defaultValue="0"
                  disabled={codigoDescuento.trim().length > 0}
                />
              </label>
              <label className="block">
                <span className="field-label">Código de descuento</span>
                <input
                  className="field-control font-mono uppercase"
                  placeholder="Opcional"
                  value={codigoDescuento}
                  onChange={(event) => setCodigoDescuento(event.target.value.toUpperCase())}
                />
              </label>
              <label className="block">
                <span className="field-label">Método de pago</span>
                <select name="paymentMethod" className="field-control" defaultValue="efectivo">
                  {Object.entries(METHOD_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-end">
                <button type="submit" className="button button-primary" disabled={busy}>
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                  {emitAsPending ? "Emitir pendiente" : "Cobrar"}
                </button>
              </div>
            </div>

            {/*
              Emitir como pendiente sirve cuando el cliente se va sin pagar
              (a cuenta, seguro, o vuelve después). El comprobante queda
              listo y se cobra con un botón, sin reescribirlo.
            */}
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={emitAsPending}
                onChange={(event) => setEmitAsPending(event.target.checked)}
                className="h-4 w-4 rounded border-[#cfe6da]"
              />
              <span>
                Emitir sin cobrar (queda pendiente)
                <span className="ml-1 text-xs text-muted">
                  — no entra a caja ni descuenta stock todavía
                </span>
              </span>
            </label>
          </form>
        ) : null}

        {loading ? (
          <p className="mt-4 text-sm text-muted">Cargando…</p>
        ) : invoices.length === 0 ? (
          // Un filtro vacío no es "no hay cobros": es una buena noticia
          // distinta y merece su propio texto.
          <p className="mt-4 text-sm text-muted">
            {shareFilter === "unread"
              ? "Todas las boletas compartidas de este día fueron abiertas."
              : shareFilter === "read"
                ? "Ningún tutor abrió todavía una boleta compartida este día."
                : `No hay cobros registrados para el ${new Date(`${day}T12:00:00`).toLocaleDateString("es-PE")}.`}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-muted">
                  <th className="py-2">Comprobante</th>
                  <th className="py-2">Paciente</th>
                  <th className="py-2">Método</th>
                  <th className="py-2 text-right">Total</th>
                  <th className="py-2">Estado</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id} className="border-t border-[#eef8f2]">
                    <td className="py-2 font-mono text-xs">
                      {invoice.series}-{String(invoice.number).padStart(6, "0")}
                      {/* Solo se muestra si la boleta se compartió: el
                          indicador sirve para saber si el tutor llegó a
                          abrirla, no como adorno de todas las filas. */}
                      {invoice.shareRead ? (
                        <ShareReadBadge read={invoice.shareRead} />
                      ) : null}
                    </td>
                    <td className="py-2">
                      {invoice.petName ?? "—"}
                      {invoice.ownerName ? (
                        <span className="block text-xs text-muted">{invoice.ownerName}</span>
                      ) : null}
                    </td>
                    <td className="py-2">
                      {invoice.paymentMethod ? METHOD_LABELS[invoice.paymentMethod] : "—"}
                    </td>
                    <td className="py-2 text-right font-medium">{money(invoice.totalCents)}</td>
                    <td className="py-2">
                      <span
                        className={
                          invoice.status === "void"
                            ? "rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-700"
                            : invoice.status === "paid"
                              ? "rounded-full bg-[#e8f8ee] px-2 py-0.5 text-xs text-[#1e8449]"
                              : "rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700"
                        }
                      >
                        {STATUS_LABELS[invoice.status] ?? invoice.status}
                      </span>
                      {invoice.status === "void" && invoice.voidReason ? (
                        <span className="block text-xs text-muted">{invoice.voidReason}</span>
                      ) : null}
                    </td>
                    <td className="py-2 text-right">
                      {/* La boleta se imprime en cualquier estado: una anulada
                          también se reimprime, y su marca de agua deja claro
                          que no vale como constancia de pago. */}
                      <a
                        className="mr-3 text-xs font-semibold text-[#1e8449] hover:underline"
                        href={`/clinica/${clinicId}/boletas/${invoice.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Boleta
                      </a>
                      {/* Un pendiente no se comparte: el tutor recibiría un
                          papel que todavía no acredita el pago. */}
                      {canManage && invoice.status !== "void" ? (
                        <button
                          type="button"
                          className="mr-3 text-xs font-semibold text-[#1e8449] hover:underline disabled:opacity-50"
                          onClick={() => void shareInvoice(invoice)}
                          disabled={busy}
                        >
                          WhatsApp
                        </button>
                      ) : null}
                      {/* Un comprobante pendiente se puede cobrar: es el paso
                          que cierra el ciclo entre emitir y entrar a caja. */}
                      {canManage && invoice.status === "draft" ? (
                        <button
                          type="button"
                          className="mr-3 text-xs font-semibold text-[#1e8449] hover:underline"
                          onClick={() => void payInvoice(invoice.id)}
                          disabled={busy}
                        >
                          Cobrar
                        </button>
                      ) : null}
                      {canManage && invoice.status === "paid" ? (
                        voiding === invoice.id ? (
                          <span className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              className="text-xs font-semibold text-red-700 hover:underline"
                              onClick={() => voidInvoice(invoice.id)}
                              disabled={busy}
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              className="text-muted hover:text-ink"
                              onClick={() => setVoiding(null)}
                              aria-label="Cancelar anulación"
                            >
                              <X size={13} aria-hidden="true" />
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="text-xs text-muted hover:text-red-700"
                            onClick={() => setVoiding(invoice.id)}
                          >
                            Anular
                          </button>
                        )
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* --- Resumen y arqueos --- */}
      {report ? (
        <section className="form-card">
          <h2 className="font-semibold">Resumen del día</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-[#f4f8f5] px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-muted">Cobrado</p>
              <p className="mt-1 text-lg font-semibold">{money(report.totals.paidCents)}</p>
            </div>
            <div className="rounded-xl bg-[#f4f8f5] px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-muted">En efectivo</p>
              <p className="mt-1 text-lg font-semibold">{money(report.totals.cashCents)}</p>
            </div>
            <div className="rounded-xl bg-[#f4f8f5] px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-muted">Anulado</p>
              <p className="mt-1 text-lg font-semibold">{money(report.totals.voidedCents)}</p>
            </div>
            <div className="rounded-xl bg-[#f4f8f5] px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-muted">Comprobantes</p>
              <p className="mt-1 text-lg font-semibold">{report.totals.invoiceCount}</p>
            </div>
          </div>

          {Object.keys(report.totals.byMethod).length > 0 ? (
            <p className="mt-3 text-sm text-muted">
              Por método:{" "}
              {Object.entries(report.totals.byMethod)
                .map(([method, cents]) => `${METHOD_LABELS[method] ?? method} ${money(cents)}`)
                .join(" · ")}
            </p>
          ) : null}

          <h3 className="mt-5 font-semibold">Arqueos</h3>
          {report.sessions.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Sin turnos registrados ese día.</p>
          ) : (
            <ul className="mt-2 grid gap-2">
              {report.sessions.map((session) => {
                const diff = difference(session);
                return (
                  <li
                    key={session.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#eef8f2] px-3 py-2 text-sm"
                  >
                    <span>
                      {new Date(session.openedAt).toLocaleTimeString("es-PE", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {session.closedAt ? " → cerrado" : " → abierto"}
                    </span>
                    <span className="text-muted">
                      Fondo {money(session.openingCents)}
                      {session.expectedCents !== null ? ` · Esperado ${money(session.expectedCents)}` : ""}
                      {session.countedCents !== null ? ` · Contado ${money(session.countedCents)}` : ""}
                    </span>
                    <span className="flex items-center gap-3">
                      {diff !== null ? (
                        <span
                          className={
                            diff === 0
                              ? "flex items-center gap-1 font-semibold text-[#1e8449]"
                              : "flex items-center gap-1 font-semibold text-amber-700"
                          }
                        >
                          {diff === 0 ? (
                            <CheckCircle2 size={14} aria-hidden="true" />
                          ) : (
                            <AlertTriangle size={14} aria-hidden="true" />
                          )}
                          {diff === 0 ? "Cuadra" : `Diferencia ${money(diff)}`}
                        </span>
                      ) : null}
                      {/* El arqueo se imprime y se firma: es lo único de la
                          caja que necesita papel. */}
                      <a
                        href={`/clinica/${clinicId}/caja/${session.id}/arqueo`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1e8449] hover:underline"
                      >
                        <Printer size={13} aria-hidden="true" />
                        Arqueo
                      </a>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
