"use client";

import { Loader2, Plus } from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";

type InvoiceLine = {
  id: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  status: string;
  issuedOn: string;
  paidAt: string | null;
};

type Totals = {
  lineCount: number;
  grossCents: number;
  paidCents: number;
  pendingCents: number;
};

const money = (cents: number) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(cents / 100);

const STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  paid: "Pagado",
  void: "Anulado",
};

export function ClinicCash({ clinicId }: { clinicId: string }) {
  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [totals, setTotals] = useState<Totals>({ lineCount: 0, grossCents: 0, paidCents: 0, pendingCents: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [day, setDay] = useState(() => new Date().toISOString().slice(0, 10));

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/clinics/${clinicId}/invoices?from=${day}&to=${day}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos cargar la caja.");
        return;
      }
      setLines(result.lines ?? []);
      setTotals(result.totals ?? { lineCount: 0, grossCents: 0, paidCents: 0, pendingCents: 0 });
    } catch {
      setError("No pudimos cargar la caja. Revisa tu conexión.");
    } finally {
      setLoading(false);
    }
  }, [clinicId, day]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void load();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [load]);

  async function addLine(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const amount = Number(String(form.get("amount") ?? "0").replace(",", "."));

    try {
      const response = await fetch(`/api/clinics/${clinicId}/invoices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: String(form.get("description") ?? ""),
          quantity: Math.max(1, Number(form.get("quantity") ?? 1)),
          unitPriceCents: Math.round(amount * 100),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos registrar el cobro.");
        return;
      }
      setShowForm(false);
      formEl.reset();
      await load();
    } catch {
      setError("No pudimos registrar el cobro. Revisa tu conexión.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="field-label">Día</span>
          <input
            type="date"
            className="field-control"
            value={day}
            onChange={(event) => setDay(event.currentTarget.value)}
          />
        </label>
        <button type="button" className="button button-primary" onClick={() => setShowForm((v) => !v)}>
          <Plus size={15} aria-hidden="true" />
          {showForm ? "Cerrar" : "Registrar cobro"}
        </button>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <article className="form-card clinic-metric">
          <span className="clinic-metric-label">Total del día</span>
          <span className="clinic-metric-value">{money(totals.grossCents)}</span>
        </article>
        <article className="form-card clinic-metric">
          <span className="clinic-metric-label">Cobrado</span>
          <span className="clinic-metric-value text-[#1e8449]">{money(totals.paidCents)}</span>
        </article>
        <article className="form-card clinic-metric">
          <span className="clinic-metric-label">Por cobrar</span>
          <span className="clinic-metric-value">{money(totals.pendingCents)}</span>
        </article>
      </div>

      {error ? (
        <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {showForm ? (
        <form className="form-card mt-4 grid gap-4 sm:grid-cols-[1fr_100px_140px_auto]" onSubmit={addLine}>
          <label className="block">
            <span className="field-label">Descripción</span>
            <input name="description" required maxLength={200} className="field-control" placeholder="Consulta general" />
          </label>
          <label className="block">
            <span className="field-label">Cantidad</span>
            <input name="quantity" type="number" min="1" max="100" defaultValue="1" className="field-control" />
          </label>
          <label className="block">
            <span className="field-label">Importe (S/)</span>
            <input
              name="amount"
              type="number"
              step="0.01"
              min="0"
              required
              className="field-control"
              placeholder="60.00"
            />
          </label>
          <button type="submit" className="button button-primary self-end" disabled={pending}>
            {pending ? "Guardando…" : "Agregar"}
          </button>
        </form>
      ) : null}

      <div className="clinic-table-wrap mt-4">
        {loading ? (
          <div className="clinic-empty">
            <Loader2 size={20} className="mx-auto animate-spin text-[#2ecc71]" aria-hidden="true" />
            <p className="mt-2">Cargando caja…</p>
          </div>
        ) : lines.length === 0 ? (
          <div className="clinic-empty">
            <p>No hay cobros registrados para este día.</p>
          </div>
        ) : (
          <table className="clinic-table">
            <thead>
              <tr>
                <th scope="col">Descripción</th>
                <th scope="col">Cant.</th>
                <th scope="col">Precio</th>
                <th scope="col">Total</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.id}>
                  <td className="font-medium">{line.description}</td>
                  <td>{line.quantity}</td>
                  <td>{money(line.unitPriceCents)}</td>
                  <td className="font-semibold">{money(line.unitPriceCents * line.quantity)}</td>
                  <td>
                    <span className={`clinic-badge clinic-badge-${line.status}`}>
                      {STATUS_LABELS[line.status] ?? line.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
