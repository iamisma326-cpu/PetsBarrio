"use client";

import { Scale, TrendingDown, TrendingUp, Minus } from "lucide-react";

import {
  buildWeightSeries,
  shortDate,
  weightPlot,
  weightTrend,
  type WeightPoint,
} from "@/lib/clinic/weight-format";

type EntryLike = {
  createdAt: string;
  weightKg: string | number | null;
  title?: string;
  entryType?: string;
};

/**
 * Evolución del peso del paciente.
 *
 * Es el dato clínico que más dice en el tiempo: en un gato mayor, una caída
 * sostenida de medio kilo importa más que cualquier nota de una sola consulta.
 */
export function ClinicWeightChart({ entries }: { entries: EntryLike[] }) {
  const series = buildWeightSeries(entries);

  // Con una sola medición no hay evolución que mostrar; el peso ya aparece
  // en la ficha y un punto aislado solo ocuparía espacio.
  if (series.length < 2) return null;

  const plot = weightPlot(series);
  const trend = weightTrend(series);
  const min = Math.min(...series.map((point) => point.weightKg));
  const max = Math.max(...series.map((point) => point.weightKg));

  const TrendIcon =
    trend?.direction === "subio" ? TrendingUp : trend?.direction === "bajo" ? TrendingDown : Minus;

  const trendColor =
    trend?.direction === "bajo"
      ? "text-[#b45309]"
      : trend?.direction === "subio"
        ? "text-[#1e8449]"
        : "text-muted";

  return (
    <section className="form-card mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Scale size={17} className="text-[#1e8449]" aria-hidden="true" />
          <h2 className="font-semibold">Evolución del peso</h2>
        </div>
        {trend ? (
          <p className={`flex items-center gap-1 text-sm ${trendColor}`}>
            <TrendIcon size={14} aria-hidden="true" />
            {trend.direction === "estable"
              ? "Se mantiene estable"
              : `${trend.deltaKg > 0 ? "+" : "−"}${Math.abs(trend.deltaKg).toFixed(1)} kg${
                  trend.percent === null ? "" : ` (${trend.percent > 0 ? "+" : ""}${trend.percent}%)`
                }`}
          </p>
        ) : null}
      </div>

      <p className="mt-1 text-xs text-muted">
        {series.length} mediciones · de {min.toFixed(1)} kg a {max.toFixed(1)} kg
      </p>

      {/* Línea de evolución. Se dibuja con SVG para no traer una librería de
          gráficos solo por esto. */}
      <div className="relative mt-4 h-36 w-full">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          {plot.map((point, index) => {
            const next = plot[index + 1];
            if (!next) return null;
            const x1 = (index / (plot.length - 1)) * 100;
            const x2 = ((index + 1) / (plot.length - 1)) * 100;
            return (
              <line
                key={`${point.point.date}-${index}`}
                x1={x1}
                y1={point.top}
                x2={x2}
                y2={next.top}
                stroke="#27ae60"
                strokeWidth="0.6"
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>

        {plot.map((point, index) => {
          const left = (index / (plot.length - 1)) * 100;
          return (
            <div
              key={`${point.point.date}-${index}`}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${left}%`, top: `${point.top}%` }}
            >
              <div
                className="h-2.5 w-2.5 rounded-full border-2 border-white bg-[#27ae60] shadow"
                title={`${shortDate(point.point.date)} · ${point.weightKg.toFixed(1)} kg · ${point.point.label}`}
              />
            </div>
          );
        })}
      </div>

      {/* Eje de fechas: solo la primera y la última, para no saturar. */}
      <div className="mt-1 flex justify-between text-[10px] uppercase text-muted">
        <span>{shortDate(series[0]!.date)}</span>
        {series.length > 2 ? (
          <span>{shortDate(series[Math.floor(series.length / 2)]!.date)}</span>
        ) : null}
        <span>{shortDate(series[series.length - 1]!.date)}</span>
      </div>

      {/* Tabla de mediciones: el gráfico da la tendencia, la tabla el dato exacto. */}
      <details className="mt-3">
        <summary className="cursor-pointer text-xs text-muted">Ver todas las mediciones</summary>
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="border-b border-[#eef8f2] text-left text-xs uppercase tracking-wide text-muted">
              <th className="py-1.5 pr-3">Fecha</th>
              <th className="py-1.5 pr-3">Atención</th>
              <th className="py-1.5">Peso</th>
            </tr>
          </thead>
          <tbody>
            {[...series].reverse().map((point: WeightPoint, index) => (
              <tr key={`${point.date}-${index}`} className="border-b border-[#f4f8f5]">
                <td className="py-1.5 pr-3">{shortDate(point.date)}</td>
                <td className="py-1.5 pr-3 text-muted">{point.label}</td>
                <td className="py-1.5 tabular-nums">{point.weightKg.toFixed(1)} kg</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
