"use client";

import { Loader2, Plus, Receipt, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { formatSoles, subtotalOf, validateCharge } from "@/lib/clinic/consultation-charges";

type Charge = {
  id: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  productId: string | null;
  serviceId: string | null;
};

type CatalogService = { id: string; name: string; category: string; priceCents: number };
type CatalogProduct = { id: string; name: string; category: string; priceCents: number };

type Draft = {
  key: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  productId: string | null;
  serviceId: string | null;
};

/**
 * Cargos de la consulta.
 *
 * El veterinario cobra mientras atiende: aplica una vacuna, pone un suero,
 * manda un hemograma. Antes eso se anotaba y se tecleaba otra vez en caja; aquí
 * se carga una vez y aparece en la caja como pendiente de cobro.
 *
 * Los cargos se guardan en el servidor de inmediato (no al "guardar la
 * atención"): si la consulta se abandona, lo aplicado sigue siendo cobrable.
 */
export function ConsultationCharges({
  clinicId,
  petId,
  canWrite,
}: {
  clinicId: string;
  petId: string;
  canWrite: boolean;
}) {
  const [charges, setCharges] = useState<Charge[]>([]);
  const [services, setServices] = useState<CatalogService[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/clinics/${clinicId}/patients/${petId}/charges`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos cargar los cargos.");
        return;
      }
      setCharges(result.charges ?? []);
      setServices(result.catalog?.services ?? []);
      setProducts(result.catalog?.products ?? []);
    } catch {
      setError("No pudimos cargar los cargos. Revisa tu conexión.");
    } finally {
      setLoading(false);
    }
  }, [clinicId, petId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const total = useMemo(() => subtotalOf(charges), [charges]);

  function addDraft() {
    setDrafts((current) => [
      ...current,
      {
        key: Math.random().toString(36).slice(2),
        description: "",
        quantity: 1,
        unitPriceCents: 0,
        productId: null,
        serviceId: null,
      },
    ]);
  }

  function updateDraft(key: string, patch: Partial<Draft>) {
    setDrafts((current) =>
      current.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)),
    );
  }

  /** Al elegir del catálogo se copian nombre y precio, y se puede ajustar. */
  function pickFromCatalog(key: string, value: string) {
    if (!value) {
      updateDraft(key, { description: "", unitPriceCents: 0, productId: null, serviceId: null });
      return;
    }

    const [kind, id] = value.split(":");
    if (kind === "s") {
      const service = services.find((item) => item.id === id);
      if (!service) return;
      updateDraft(key, {
        description: service.name,
        unitPriceCents: service.priceCents,
        serviceId: service.id,
        productId: null,
      });
      return;
    }

    const product = products.find((item) => item.id === id);
    if (!product) return;
    updateDraft(key, {
      description: product.name,
      unitPriceCents: product.priceCents,
      productId: product.id,
      serviceId: null,
    });
  }

  async function saveDrafts() {
    setError("");
    for (const draft of drafts) {
      const problem = validateCharge(draft);
      if (problem) {
        setError(problem);
        return;
      }
    }

    setSaving(true);
    try {
      const response = await fetch(`/api/clinics/${clinicId}/patients/${petId}/charges`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: drafts.map((draft) => ({
            description: draft.description,
            quantity: draft.quantity,
            unitPriceCents: draft.unitPriceCents,
            productId: draft.productId,
            serviceId: draft.serviceId,
          })),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos guardar los cargos.");
        return;
      }
      setDrafts([]);
      await load();
    } catch {
      setError("No pudimos guardar los cargos. Revisa tu conexión.");
    } finally {
      setSaving(false);
    }
  }

  async function removeCharge(chargeId: string) {
    setError("");
    try {
      const response = await fetch(`/api/clinics/${clinicId}/charges/${chargeId}`, {
        method: "DELETE",
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos quitar el cargo.");
        return;
      }
      setCharges((current) => current.filter((charge) => charge.id !== chargeId));
    } catch {
      setError("No pudimos quitar el cargo. Revisa tu conexión.");
    }
  }

  return (
    <div className="form-card mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold">
          <Receipt size={16} aria-hidden="true" />
          Cargos de la consulta
        </h3>
        <span className="text-sm font-semibold">{formatSoles(total)}</span>
      </div>

      {error ? (
        <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-muted">
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          Cargando…
        </p>
      ) : charges.length === 0 && drafts.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          Sin cargos todavía. Lo que agregues aquí aparece en la caja como pendiente de cobro.
        </p>
      ) : (
        <ul className="mt-2 grid gap-1">
          {charges.map((charge) => (
            <li
              key={charge.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-[#eef8f2] px-3 py-1.5 text-sm"
            >
              <span>
                {charge.description}
                {charge.quantity > 1 ? <span className="text-muted"> × {charge.quantity}</span> : null}
              </span>
              <span className="flex items-center gap-3">
                <span className="tabular-nums">
                  {formatSoles(charge.quantity * charge.unitPriceCents)}
                </span>
                {canWrite ? (
                  <button
                    type="button"
                    onClick={() => void removeCharge(charge.id)}
                    className="text-muted hover:text-red-600"
                    aria-label={`Quitar ${charge.description}`}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}

      {canWrite ? (
        <>
          {drafts.map((draft) => (
            <div key={draft.key} className="mt-2 grid gap-2 rounded-xl bg-[#f7fdf9] p-2 sm:grid-cols-12">
              <select
                className="input sm:col-span-4"
                value={
                  draft.productId ? `p:${draft.productId}` : draft.serviceId ? `s:${draft.serviceId}` : ""
                }
                onChange={(event) => pickFromCatalog(draft.key, event.target.value)}
                aria-label="Elegir del catálogo"
              >
                <option value="">— Elegir del catálogo —</option>
                {services.length > 0 ? (
                  <optgroup label="Servicios">
                    {services.map((service) => (
                      <option key={service.id} value={`s:${service.id}`}>
                        {service.name}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {products.length > 0 ? (
                  <optgroup label="Productos">
                    {products.map((product) => (
                      <option key={product.id} value={`p:${product.id}`}>
                        {product.name}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </select>

              <input
                className="input sm:col-span-4"
                placeholder="Descripción"
                value={draft.description}
                onChange={(event) => updateDraft(draft.key, { description: event.target.value })}
                aria-label="Descripción del cargo"
              />

              <input
                className="input sm:col-span-1"
                type="number"
                min={1}
                max={999}
                value={draft.quantity}
                onChange={(event) =>
                  updateDraft(draft.key, { quantity: Number(event.target.value) || 1 })
                }
                aria-label="Cantidad"
              />

              <input
                className="input sm:col-span-2"
                type="number"
                min={0}
                step="0.01"
                value={(draft.unitPriceCents / 100).toFixed(2)}
                onChange={(event) =>
                  updateDraft(draft.key, {
                    unitPriceCents: Math.round(Number(event.target.value) * 100) || 0,
                  })
                }
                aria-label="Precio unitario en soles"
              />

              <button
                type="button"
                onClick={() =>
                  setDrafts((current) => current.filter((item) => item.key !== draft.key))
                }
                className="text-muted hover:text-red-600 sm:col-span-1"
                aria-label="Descartar línea"
              >
                <Trash2 size={14} aria-hidden="true" className="mx-auto" />
              </button>
            </div>
          ))}

          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={addDraft} className="btn inline-flex items-center gap-1">
              <Plus size={14} aria-hidden="true" />
              Agregar línea
            </button>
            {drafts.length > 0 ? (
              <button
                type="button"
                onClick={() => void saveDrafts()}
                disabled={saving}
                className="btn btn-primary"
              >
                {saving ? "Guardando…" : "Guardar cargos"}
              </button>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
