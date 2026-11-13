"use client";

import { AlertTriangle, CalendarX, Clock, Loader2, Package, Plus, Search, X } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

import { describeExpiry } from "@/lib/clinic/batch-format";
import {
  expiryStatus,
  formatStock,
  MOVEMENT_REASON_LABELS,
  MOVEMENT_REASONS,
  PRODUCT_CATEGORIES,
  PRODUCT_CATEGORY_LABELS,
  stockLevelLabel,
  type ProductCategory,
} from "@/lib/clinic/inventory-format";

type ExpiryAlert = {
  batchId: string;
  productId: string;
  productName: string;
  sku: string | null;
  unit: string;
  lotCode: string;
  expiresOn: string | null;
  quantity: number;
};

type Product = {
  id: string;
  name: string;
  sku: string | null;
  category: string;
  unit: string;
  priceCents: number;
  costCents: number;
  stockCurrent: number;
  stockMin: number;
  expiresOn: string | null;
  isActive: boolean;
  level: "sin_stock" | "bajo" | "ok";
};

type Movement = {
  id: string;
  delta: number;
  reason: string;
  note: string | null;
  createdAt: string;
};

const money = (cents: number) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(cents / 100);

const solesToCents = (value: string) => {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
};

function expiryLabel(expiresOn: string | null, today: Date) {
  const status = expiryStatus(expiresOn, today);
  if (status === "sin_fecha") return null;
  if (status === "vencido") return { text: "Vencido", tone: "danger" as const };
  if (status === "por_vencer") return { text: "Por vencer", tone: "warn" as const };
  return null;
}

/**
 * Inventario de la clínica.
 *
 * El stock nunca se escribe directo: se mueve con compras, ajustes,
 * vencimientos o ventas. Cada fila muestra su nivel y el historial explica
 * cómo llegó a ese número.
 */
export function ClinicInventory({
  clinicId,
  canManage,
}: {
  clinicId: string;
  canManage: boolean;
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  // Alertas de vencimiento por lote: lo que hay que retirar ya, y lo que
  // vence pronto.
  const [alerts, setAlerts] = useState<{
    expired: ExpiryAlert[];
    expiringSoon: ExpiryAlert[];
  }>({ expired: [], expiringSoon: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [history, setHistory] = useState<{ product: Product; rows: Movement[] } | null>(null);
  const [today] = useState(() => new Date());
  // Fecha de Lima en formato YYYY-MM-DD para comparar vencimientos sin
  // que el desfase horario marque vencido lo que vence hoy.
  const todayIso = useMemo(
    () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date()),
    [],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (lowOnly) params.set("low", "1");

      const response = await fetch(`/api/clinics/${clinicId}/products?${params}`, {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "No pudimos cargar el inventario.");
        return;
      }
      setProducts(data.products ?? []);
    } catch {
      setError("No pudimos cargar el inventario.");
    } finally {
      setLoading(false);
    }
  }, [clinicId, search, lowOnly]);

  /**
   * Alertas de vencimiento.
   *
   * Se cargan aparte del listado porque no dependen del filtro de búsqueda:
   * un lote vencido importa aunque el usuario esté mirando otra cosa.
   */
  const loadAlerts = useCallback(async () => {
    try {
      const response = await fetch(`/api/clinics/${clinicId}/inventory-alerts`, {
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = await response.json();
      setAlerts({
        expired: data.expired ?? [],
        expiringSoon: data.expiringSoon ?? [],
      });
    } catch {
      // Una alerta que falla no debe romper el inventario.
    }
  }, [clinicId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 250);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadAlerts(), 0);
    return () => window.clearTimeout(timer);
  }, [loadAlerts]);

  const stats = useMemo(() => {
    const low = products.filter((p) => p.level === "bajo").length;
    const out = products.filter((p) => p.level === "sin_stock").length;
    const expiring = products.filter(
      (p) => expiryStatus(p.expiresOn, today) === "por_vencer",
    ).length;
    return { low, out, expiring, total: products.length };
  }, [products, today]);

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/clinics/${clinicId}/products`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(form.get("name") ?? ""),
          sku: String(form.get("sku") ?? ""),
          category: String(form.get("category") ?? "medicamento"),
          unit: String(form.get("unit") ?? "unidad"),
          priceCents: solesToCents(String(form.get("price") ?? "0")),
          costCents: solesToCents(String(form.get("cost") ?? "0")),
          stockMin: Number(form.get("stockMin") ?? 0),
          initialStock: Number(form.get("initialStock") ?? 0),
          expiresOn: String(form.get("expiresOn") ?? ""),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos guardar el producto.");
        return;
      }
      formEl.reset();
      setShowForm(false);
      setMessage("Producto agregado al inventario.");
      await load();
    } catch {
      setError("No pudimos guardar el producto. Revisa tu conexión.");
    } finally {
      setBusy(false);
    }
  }

  async function adjust(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!adjusting) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/clinics/${clinicId}/stock-adjustments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: adjusting.id,
          reason: String(form.get("reason") ?? "compra"),
          delta: Number(form.get("quantity") ?? 0),
          note: String(form.get("note") ?? ""),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos mover el stock.");
        return;
      }
      setAdjusting(null);
      setMessage("Inventario actualizado.");
      await load();
    } catch {
      setError("No pudimos mover el stock. Revisa tu conexión.");
    } finally {
      setBusy(false);
    }
  }

  async function openHistory(product: Product) {
    setHistory({ product, rows: [] });
    try {
      const response = await fetch(
        `/api/clinics/${clinicId}/products/${product.id}/movements`,
        { cache: "no-store" },
      );
      const data = await response.json();
      if (response.ok) setHistory({ product, rows: data.movements ?? [] });
    } catch {
      setHistory(null);
      setError("No pudimos cargar el historial.");
    }
  }

  return (
    <>
      <section className="form-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Inventario</h2>
            <p className="text-sm text-muted">
              {stats.total} producto(s) · {stats.low} con stock bajo · {stats.out} sin stock
              {stats.expiring > 0 ? ` · ${stats.expiring} por vencer` : ""}
            </p>
          </div>
          {canManage ? (
            <button
              type="button"
              className="button button-primary"
              onClick={() => setShowForm((value) => !value)}
            >
              <Plus size={15} aria-hidden="true" />
              {showForm ? "Cerrar" : "Nuevo producto"}
            </button>
          ) : null}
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

        {showForm ? (
          <form onSubmit={createProduct} className="mt-4 grid gap-3 rounded-xl bg-[#f4f8f5] p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">Nombre</span>
                <input name="name" required maxLength={160} className="field-control" placeholder="Vacuna antirrábica" />
              </label>
              <label className="block">
                <span className="field-label">SKU (opcional)</span>
                <input name="sku" maxLength={40} className="field-control" placeholder="VAC-001" />
              </label>
              <label className="block">
                <span className="field-label">Categoría</span>
                <select name="category" className="field-control" defaultValue="medicamento">
                  {PRODUCT_CATEGORIES.map((value) => (
                    <option key={value} value={value}>
                      {PRODUCT_CATEGORY_LABELS[value]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="field-label">Unidad</span>
                <input name="unit" maxLength={20} className="field-control" defaultValue="unidad" />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="block">
                <span className="field-label">Precio (S/)</span>
                <input name="price" className="field-control" placeholder="35.00" />
              </label>
              <label className="block">
                <span className="field-label">Costo (S/)</span>
                <input name="cost" className="field-control" placeholder="18.00" />
              </label>
              <label className="block">
                <span className="field-label">Stock inicial</span>
                <input name="initialStock" type="number" min="0" defaultValue="0" className="field-control" />
              </label>
              <label className="block">
                <span className="field-label">Mínimo</span>
                <input name="stockMin" type="number" min="0" defaultValue="0" className="field-control" />
              </label>
            </div>
            <label className="block sm:w-1/2">
              <span className="field-label">Vence el (opcional)</span>
              <input name="expiresOn" type="date" className="field-control" />
            </label>
            <button type="submit" className="button button-primary w-fit" disabled={busy}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
              Guardar producto
            </button>
            <p className="text-xs text-muted">
              El stock inicial entra como compra, para que el historial explique de dónde salió.
            </p>
          </form>
        ) : null}

        {/* --- Vencimientos ---
            Dos bloques separados a propósito: lo vencido es mercadería que ya
            no se puede usar, y lo que vence pronto es una advertencia. */}
        {alerts.expired.length > 0 ? (
          <div className="mt-4 rounded-xl border border-[#fbd5d5] bg-[#fef4f4] px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-[#b91c1c]">
              <AlertTriangle size={15} aria-hidden="true" />
              {alerts.expired.length === 1
                ? "1 lote vencido con existencias"
                : `${alerts.expired.length} lotes vencidos con existencias`}
            </p>
            <p className="mt-1 text-xs text-[#7f1d1d]">
              No se pueden vender ni aplicar. Regístralos como vencimiento para retirarlos del
              stock.
            </p>
            <ul className="mt-2 space-y-1">
              {alerts.expired.slice(0, 5).map((alert) => (
                <li key={alert.batchId} className="text-sm text-[#7f1d1d]">
                  <span className="font-medium">{alert.productName}</span> · lote{" "}
                  {alert.lotCode} · {alert.quantity} {alert.unit} ·{" "}
                  {describeExpiry(alert.expiresOn, todayIso)}
                </li>
              ))}
              {alerts.expired.length > 5 ? (
                <li className="text-xs text-[#7f1d1d]">
                  y {alerts.expired.length - 5} más…
                </li>
              ) : null}
            </ul>
          </div>
        ) : null}

        {alerts.expiringSoon.length > 0 ? (
          <div className="mt-3 rounded-xl border border-[#fde8c8] bg-[#fffaf0] px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-[#b45309]">
              <Clock size={15} aria-hidden="true" />
              {alerts.expiringSoon.length === 1
                ? "1 lote vence en los próximos 30 días"
                : `${alerts.expiringSoon.length} lotes vencen en los próximos 30 días`}
            </p>
            <ul className="mt-2 space-y-1">
              {alerts.expiringSoon.slice(0, 5).map((alert) => (
                <li key={alert.batchId} className="text-sm text-[#92400e]">
                  <span className="font-medium">{alert.productName}</span> · lote{" "}
                  {alert.lotCode} · {alert.quantity} {alert.unit} ·{" "}
                  {describeExpiry(alert.expiresOn, todayIso)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="flex-1 sm:max-w-xs">
            <span className="sr-only">Buscar producto</span>
            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
                placeholder="Buscar por nombre o SKU"
                className="field-control field-control-search"
              />
            </div>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={lowOnly}
              onChange={(event) => setLowOnly(event.currentTarget.checked)}
            />
            Solo stock bajo
          </label>
        </div>

        {loading ? (
          <p className="mt-4 text-sm text-muted">Cargando inventario…</p>
        ) : products.length === 0 ? (
          <div className="mt-4 rounded-xl bg-[#f4f8f5] px-4 py-6 text-center">
            <Package size={22} className="mx-auto text-[#1e8449]" aria-hidden="true" />
            <p className="mt-2 text-sm text-muted">
              {search || lowOnly
                ? "No hay productos que coincidan con el filtro."
                : "Todavía no hay productos en el inventario."}
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#eef8f2] text-left text-xs uppercase tracking-wide text-muted">
                  <th className="py-2 pr-3">Producto</th>
                  <th className="py-2 pr-3">Stock</th>
                  <th className="py-2 pr-3">Mínimo</th>
                  <th className="py-2 pr-3">Precio</th>
                  <th className="py-2 pr-3">Vence</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {products.map((product) => {
                  const expiry = expiryLabel(product.expiresOn, today);
                  return (
                    <tr key={product.id} className="border-b border-[#f4f8f5]">
                      <td className="py-3 pr-3">
                        <p className="font-medium">{product.name}</p>
                        <p className="text-xs text-muted">
                          {PRODUCT_CATEGORY_LABELS[product.category as ProductCategory] ??
                            product.category}
                          {product.sku ? ` · ${product.sku}` : ""}
                        </p>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={
                            product.level === "sin_stock"
                              ? "badge badge-danger"
                              : product.level === "bajo"
                                ? "badge badge-warn"
                                : "badge badge-ok"
                          }
                        >
                          {product.level === "sin_stock" || product.level === "bajo" ? (
                            <AlertTriangle size={12} aria-hidden="true" />
                          ) : null}
                          {formatStock(product.stockCurrent, product.unit)}
                        </span>
                        <span className="ml-2 text-xs text-muted">
                          {stockLevelLabel(product.level)}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-muted">{product.stockMin}</td>
                      <td className="py-3 pr-3">{money(product.priceCents)}</td>
                      <td className="py-3 pr-3">
                        {expiry ? (
                          <span className={expiry.tone === "danger" ? "badge badge-danger" : "badge badge-warn"}>
                            <CalendarX size={12} aria-hidden="true" />
                            {expiry.text}
                          </span>
                        ) : (
                          <span className="text-xs text-muted">{product.expiresOn ?? "—"}</span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openHistory(product)}
                            className="text-xs font-semibold text-[#1e8449] hover:underline"
                          >
                            Historial
                          </button>
                          {canManage ? (
                            <button
                              type="button"
                              onClick={() => setAdjusting(product)}
                              className="text-xs font-semibold text-[#1e8449] hover:underline"
                            >
                              Ajustar
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Ajuste de stock */}
      {adjusting ? (
        <section className="form-card">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Mover stock · {adjusting.name}</h2>
            <button type="button" onClick={() => setAdjusting(null)} aria-label="Cerrar">
              <X size={16} className="text-muted" />
            </button>
          </div>
          <p className="mt-1 text-sm text-muted">
            Stock actual: {formatStock(adjusting.stockCurrent, adjusting.unit)}
          </p>
          <form onSubmit={adjust} className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_2fr_auto] sm:items-end">
            <label className="block">
              <span className="field-label">Motivo</span>
              <select name="reason" className="field-control" defaultValue="compra">
                {MOVEMENT_REASONS.map((value) => (
                  <option key={value} value={value}>
                    {MOVEMENT_REASON_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="field-label">Cantidad</span>
              <input
                name="quantity"
                type="number"
                required
                className="field-control"
                placeholder="10"
              />
            </label>
            <label className="block">
              <span className="field-label">Nota (opcional)</span>
              <input name="note" maxLength={400} className="field-control" placeholder="Lote recibido" />
            </label>
            <button type="submit" className="button button-primary" disabled={busy}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
              Aplicar
            </button>
          </form>
          <p className="mt-2 text-xs text-muted">
            En compras, escribe cuántas unidades entran (positivo). Para vencimiento o devolución,
            usa el signo que corresponda.
          </p>
        </section>
      ) : null}

      {/* Historial */}
      {history ? (
        <section className="form-card">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Historial · {history.product.name}</h2>
            <button type="button" onClick={() => setHistory(null)} aria-label="Cerrar">
              <X size={16} className="text-muted" />
            </button>
          </div>
          {history.rows.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Sin movimientos registrados.</p>
          ) : (
            <ul className="mt-3 grid gap-2">
              {history.rows.map((row) => (
                <li
                  key={row.id}
                  className="flex items-center justify-between rounded-xl border border-[#eef8f2] px-3 py-2 text-sm"
                >
                  <div>
                    <span className="font-medium">{MOVEMENT_REASON_LABELS[row.reason] ?? row.reason}</span>
                    {row.note ? <span className="text-muted"> · {row.note}</span> : null}
                    <p className="text-xs text-muted">
                      {new Intl.DateTimeFormat("es-PE", {
                        dateStyle: "short",
                        timeStyle: "short",
                        timeZone: "America/Lima",
                      }).format(new Date(row.createdAt))}
                    </p>
                  </div>
                  <span
                    className={`font-semibold ${row.delta > 0 ? "text-[#1e8449]" : "text-red-700"}`}
                  >
                    {row.delta > 0 ? "+" : ""}
                    {row.delta}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </>
  );
}
