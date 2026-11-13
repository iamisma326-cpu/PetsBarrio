"use client";

import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Loader2,
  Minus,
  Package,
  PawPrint,
  Receipt,
  TrendingUp,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

/** Respuesta de `getBusinessSummary`: éxito con cifras, o error explicado. */
type SummaryResult =
  | {
      ok: true;
      paidCents: number;
      paidCount: number;
      pendingCents: number;
      pendingCount: number;
      voidedCents: number;
      voidedCount: number;
      discountCents: number;
      byMethod: Record<string, number>;
      averageTicketCents: number;
      previousPaidCents: number;
      variation: { percent: number | null; direction: "up" | "down" | "flat"; label: string };
    }
  | { ok: false; error: string };

type TopItem = {
  description: string;
  quantity: number;
  revenueCents: number;
  costCents: number;
  profitCents: number;
  marginPercent: number | null;
  kind: "producto" | "servicio";
};

type MonthPoint = { month: string; label: string; totalCents: number; invoiceCount: number };
type PatientPoint = { month: string; label: string; count: number };

type Reports = {
  today: string;
  range: { from: string; to: string };
  summary: SummaryResult;
  topItems: TopItem[];
  monthlyRevenue: MonthPoint[];
  newPatients: PatientPoint[];
  attendance: {
    attended: number;
    noShow: number;
    cancelled: number;
    total: number;
    rate: number | null;
  };
  species: { species: string; count: number; percent: number }[];
};

const money = (cents: number) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(cents / 100);

const compactMoney = (cents: number) => {
  const soles = cents / 100;
  if (soles >= 1000) return `S/ ${(soles / 1000).toFixed(1)}k`;
  return `S/ ${Math.round(soles)}`;
};

const METHOD_LABELS: Record<string, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  yape: "Yape",
  plin: "Plin",
  transferencia: "Transferencia",
  sin_metodo: "Sin método",
};

const SPECIES_LABELS: Record<string, string> = {
  dog: "Perros",
  cat: "Gatos",
  bird: "Aves",
  rabbit: "Conejos",
  rodent: "Roedores",
  reptile: "Reptiles",
  fish: "Peces",
  sin_especie: "Sin especie",
};

/**
 * Gráfico de barras de los ingresos por mes.
 *
 * Barras y no línea porque cada mes es un valor cerrado, no una medición
 * continua: una línea sugeriría que existe un valor entre marzo y abril, y
 * no existe.
 */
function RevenueChart({ points }: { points: MonthPoint[] }) {
  const max = Math.max(...points.map((point) => point.totalCents), 1);

  return (
    <div className="mt-4">
      {/*
        La barra lleva altura en píxeles y no en porcentaje: dentro de un
        contenedor flex con altura fija, un hijo con `height: %` sin padre de
        altura resuelta colapsa a cero y las barras no se ven.
      */}
      <div className="flex items-end gap-1.5">
        {points.map((point) => {
          const px = point.totalCents > 0 ? Math.max(6, Math.round((point.totalCents / max) * 130)) : 2;
          return (
            <div key={point.month} className="group flex flex-1 flex-col items-center gap-1">
              <div
                className="w-full rounded-t bg-[#27ae60] transition-colors group-hover:bg-[#1e8449]"
                style={{ height: `${px}px` }}
                title={`${point.label}: ${money(point.totalCents)}`}
              />
              <span className="text-[10px] uppercase text-muted">{point.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ClinicReports({ clinicId }: { clinicId: string }) {
  const [data, setData] = useState<Reports | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/clinics/${clinicId}/reports`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No pudimos cargar los reportes.");
        return;
      }
      setData(result);
    } catch {
      setError("No pudimos cargar los reportes. Revisa tu conexión.");
    } finally {
      setLoading(false);
    }
  }, [clinicId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  if (loading) {
    return (
      <div className="form-card mt-6 flex items-center gap-2 text-sm text-muted">
        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
        Calculando los reportes…
      </div>
    );
  }

  if (error) {
    return (
      <div className="form-card mt-6 flex items-center gap-2 text-sm text-[#b91c1c]">
        <AlertTriangle size={16} aria-hidden="true" />
        {error}
      </div>
    );
  }

  if (!data) return null;

  // `getBusinessSummary` devuelve `ok: true` cuando todo salió bien y
  // `ok: false` solo ante un rango inválido. Comprobar `"ok" in summary`
  // siempre daba verdadero y dejaba las cifras en blanco.
  const summary = data.summary.ok === false ? null : data.summary;
  const VariationIcon = !summary
    ? Minus
    : summary.variation.direction === "up"
      ? ArrowUpRight
      : summary.variation.direction === "down"
        ? ArrowDownRight
        : Minus;

  const maxPatient = Math.max(...data.newPatients.map((p) => p.count), 1);

  return (
    <>
      {/* --- Cifras del mes --- */}
      <section className="mt-6">
        <p className="text-xs uppercase tracking-wide text-muted">
          {data.range.from} — {data.range.to}
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="form-card">
            <p className="text-xs uppercase tracking-wide text-muted">Ingresos cobrados</p>
            <p className="mt-1 text-2xl font-bold text-ink">
              {summary ? money(summary.paidCents) : "—"}
            </p>
            {summary ? (
              <p
                className={`mt-1 flex items-center gap-1 text-xs ${
                  summary.variation.direction === "up"
                    ? "text-[#1e8449]"
                    : summary.variation.direction === "down"
                      ? "text-[#b91c1c]"
                      : "text-muted"
                }`}
              >
                <VariationIcon size={13} aria-hidden="true" />
                {summary.variation.label}
              </p>
            ) : null}
          </div>

          <div className="form-card">
            <p className="text-xs uppercase tracking-wide text-muted">Comprobantes</p>
            <p className="mt-1 text-2xl font-bold text-ink">{summary?.paidCount ?? 0}</p>
            <p className="mt-1 text-xs text-muted">
              {summary?.pendingCount ?? 0} pendiente(s)
            </p>
          </div>

          <div className="form-card">
            <p className="text-xs uppercase tracking-wide text-muted">Ticket promedio</p>
            <p className="mt-1 text-2xl font-bold text-ink">
              {summary ? money(summary.averageTicketCents) : "—"}
            </p>
            <p className="mt-1 text-xs text-muted">por comprobante pagado</p>
          </div>

          <div className="form-card">
            <p className="text-xs uppercase tracking-wide text-muted">Asistencia</p>
            <p className="mt-1 text-2xl font-bold text-ink">
              {data.attendance.rate === null ? "—" : `${data.attendance.rate}%`}
            </p>
            <p className="mt-1 text-xs text-muted">
              {data.attendance.attended} de {data.attendance.total} citas
            </p>
          </div>
        </div>
      </section>

      {/* --- Ingresos por mes --- */}
      <section className="form-card mt-4">
        <div className="flex items-center gap-2">
          <TrendingUp size={17} className="text-[#1e8449]" aria-hidden="true" />
          <h2 className="font-semibold">Ingresos de los últimos 12 meses</h2>
        </div>
        <p className="mt-1 text-sm text-muted">
          Solo comprobantes cobrados. Los pendientes y anulados no cuentan como ingreso.
        </p>
        <RevenueChart points={data.monthlyRevenue} />
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {/* --- Lo más vendido --- */}
        <section className="form-card">
          <div className="flex items-center gap-2">
            <Receipt size={17} className="text-[#1e8449]" aria-hidden="true" />
            <h2 className="font-semibold">Lo más vendido del mes</h2>
          </div>

          {data.topItems.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Todavía no hay cobros este mes.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#eef8f2] text-left text-xs uppercase tracking-wide text-muted">
                    <th className="py-2 pr-3">Concepto</th>
                    <th className="py-2 pr-3">Cant.</th>
                    <th className="py-2 pr-3">Ingreso</th>
                    <th className="py-2">Margen</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topItems.map((item) => (
                    <tr key={`${item.description}-${item.kind}`} className="border-b border-[#f4f8f5]">
                      <td className="py-2.5 pr-3">
                        <p className="font-medium">{item.description}</p>
                        <p className="text-xs text-muted">
                          {item.kind === "producto" ? "Producto" : "Servicio"}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums">{item.quantity}</td>
                      <td className="py-2.5 pr-3 tabular-nums">{money(item.revenueCents)}</td>
                      <td className="py-2.5 tabular-nums">
                        {item.marginPercent === null ? (
                          // Un margen sin ingresos no es 0%, es indefinido.
                          <span className="text-muted">—</span>
                        ) : (
                          <span
                            className={
                              item.marginPercent >= 30
                                ? "text-[#1e8449]"
                                : item.marginPercent >= 0
                                  ? "text-[#b45309]"
                                  : "text-[#b91c1c]"
                            }
                          >
                            {item.marginPercent}%
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="grid gap-4">
          {/* --- Métodos de pago --- */}
          <section className="form-card">
            <h2 className="font-semibold">Cómo pagan los clientes</h2>
            {Object.keys(summary?.byMethod ?? {}).length === 0 ? (
              <p className="mt-4 text-sm text-muted">Sin cobros este mes.</p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {Object.entries(summary?.byMethod ?? {})
                  .sort(([, a], [, b]) => b - a)
                  .map(([method, cents]) => {
                    const total = summary?.paidCents ?? 0;
                    const percent = total > 0 ? Math.round((cents / total) * 100) : 0;
                    return (
                      <li key={method}>
                        <div className="flex items-baseline justify-between text-sm">
                          <span>{METHOD_LABELS[method] ?? method}</span>
                          <span className="tabular-nums text-muted">
                            {money(cents)} · {percent}%
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#eef8f2]">
                          <div
                            className="h-full rounded-full bg-[#27ae60]"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
              </ul>
            )}
          </section>

          {/* --- Pacientes nuevos --- */}
          <section className="form-card">
            <div className="flex items-center gap-2">
              <PawPrint size={17} className="text-[#1e8449]" aria-hidden="true" />
              <h2 className="font-semibold">Pacientes nuevos por mes</h2>
            </div>
            <div className="mt-4 flex items-end gap-1.5">
              {data.newPatients.map((point) => (
                <div key={point.month} className="flex flex-1 flex-col items-center gap-1">
                  <div
                    className="w-full rounded-t bg-[#8fce9f]"
                    style={{ height: `${Math.max(2, Math.round((point.count / maxPatient) * 80))}px` }}
                    title={`${point.label}: ${point.count}`}
                  />
                  <span className="text-[10px] uppercase text-muted">{point.label}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">
              Total del año: {data.newPatients.reduce((sum, point) => sum + point.count, 0)} pacientes
            </p>
          </section>
        </div>
      </div>

      {/* --- Especies --- */}
      {data.species.length > 0 ? (
        <section className="form-card mt-4">
          <div className="flex items-center gap-2">
            <Package size={17} className="text-[#1e8449]" aria-hidden="true" />
            <h2 className="font-semibold">A qué se dedica la clínica</h2>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            {data.species.map((item) => (
              <div
                key={item.species}
                className="flex items-center gap-2 rounded-xl bg-[#f4f8f5] px-4 py-2.5"
              >
                <span className="text-lg font-semibold tabular-nums">{item.count}</span>
                <div>
                  <p className="text-sm font-medium">
                    {SPECIES_LABELS[item.species] ?? item.species}
                  </p>
                  <p className="text-xs text-muted">{item.percent}% de los pacientes</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* --- Resumen de cierre --- */}
      {summary ? (
        <section className="form-card mt-4">
          <h2 className="font-semibold">Lo que no entró al bolsillo</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted">Por cobrar</p>
              <p className="mt-1 font-semibold">{money(summary.pendingCents)}</p>
              <p className="text-xs text-muted">{summary.pendingCount} comprobante(s)</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted">Anulado</p>
              <p className="mt-1 font-semibold">{money(summary.voidedCents)}</p>
              <p className="text-xs text-muted">{summary.voidedCount} comprobante(s)</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted">Descuentos otorgados</p>
              <p className="mt-1 font-semibold">{money(summary.discountCents)}</p>
              <p className="text-xs text-muted">sobre cobros del mes</p>
            </div>
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-xs text-muted">
            <ArrowRight size={12} aria-hidden="true" />
            El ingreso real del mes es {compactMoney(summary.paidCents)}, ya sin descuentos.
          </p>
        </section>
      ) : null}
    </>
  );
}
