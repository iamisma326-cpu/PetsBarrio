"use client";

import { AlertTriangle, FileText, Pill, Stethoscope, Syringe, Weight } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import {
  buildTimeline,
  overdueVaccinations,
  type TimelineEvent,
  type TimelineKind,
} from "@/lib/clinic/timeline";

const KIND_STYLE: Record<
  TimelineKind,
  { icon: typeof Stethoscope; label: string; dot: string; ring: string }
> = {
  consulta: {
    icon: Stethoscope,
    label: "Consulta",
    dot: "bg-[#2e9e5d] text-white",
    ring: "border-[#cfe6da]",
  },
  vacuna: {
    icon: Syringe,
    label: "Vacuna",
    dot: "bg-[#3b82f6] text-white",
    ring: "border-[#cddffb]",
  },
  receta: {
    icon: Pill,
    label: "Receta",
    dot: "bg-[#8b5cf6] text-white",
    ring: "border-[#ddd0fb]",
  },
  peso: {
    icon: Weight,
    label: "Peso",
    dot: "bg-[#f59e0b] text-white",
    ring: "border-[#fde3b8]",
  },
};

const dateFormatter = new Intl.DateTimeFormat("es-PE", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return dateFormatter.format(date);
}

/**
 * Historia clínica como una sola línea de tiempo.
 *
 * Las vacunas y las recetas dejan de vivir en su propia sección: en la ficha
 * real, lo que el veterinario necesita es ver la secuencia (consulta →
 * vacuna → control) sin saltar entre pestañas.
 */
export function ClinicTimeline({
  entries,
  vaccinations,
  prescriptions,
  clinicId,
  petId,
  now,
}: {
  entries: Parameters<typeof buildTimeline>[0]["entries"];
  vaccinations: Parameters<typeof buildTimeline>[0]["vaccinations"];
  prescriptions: Parameters<typeof buildTimeline>[0]["prescriptions"];
  clinicId: string;
  petId: string;
  /** Inyectable para pruebas; en la app se deja el reloj real. */
  now?: Date;
}) {
  const events = useMemo(
    () => buildTimeline({ entries, vaccinations, prescriptions, clinicId, petId }),
    [entries, vaccinations, prescriptions, clinicId, petId],
  );

  const overdue = useMemo(
    () => overdueVaccinations(vaccinations, now ?? new Date()),
    [vaccinations, now],
  );

  if (events.length === 0) {
    return (
      <div className="clinic-table-wrap mt-4">
        <div className="clinic-empty">
          <p>Esta mascota todavía no tiene eventos clínicos registrados.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4">
      {overdue.length > 0 ? (
        <div
          className="mb-4 flex items-start gap-2 rounded-xl border border-[#fde3b8] bg-[#fffaf0] px-4 py-3 text-sm text-[#92400e]"
          role="status"
        >
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <p>
            <strong>Vacunas vencidas:</strong>{" "}
            {overdue
              .map((vacuna) =>
                vacuna.daysLate > 0
                  ? `${vacuna.vaccineName} (${vacuna.daysLate} días)`
                  : vacuna.vaccineName,
              )
              .join(", ")}
            . Conviene programar el refuerzo.
          </p>
        </div>
      ) : null}

      <ol className="relative ml-3 border-l border-[#e2efe7]">
        {events.map((event: TimelineEvent) => {
          const style = KIND_STYLE[event.kind];
          const Icon = style.icon;

          return (
            <li key={event.id} className="relative pb-5 pl-6 last:pb-0">
              <span
                className={`absolute -left-[11px] top-0.5 grid size-[22px] place-items-center rounded-full ${style.dot}`}
                aria-hidden="true"
              >
                <Icon size={12} />
              </span>

              <div className={`rounded-xl border ${style.ring} bg-white/70 px-3 py-2`}>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                      {style.label}
                    </span>
                    <h4 className="font-semibold leading-tight">{event.title}</h4>
                  </div>
                  <time className="text-xs text-muted" dateTime={event.at}>
                    {formatWhen(event.at)}
                  </time>
                </div>

                {event.detail ? (
                  <p className="mt-1 text-sm leading-5 text-[#3f4c45]">{event.detail}</p>
                ) : null}

                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  {event.author ? <span>{event.author}</span> : null}
                  {event.href ? (
                    <Link
                      href={event.href}
                      className="inline-flex items-center gap-1 font-semibold text-[#1e8449] hover:underline"
                    >
                      <FileText size={12} aria-hidden="true" />
                      Ver receta
                    </Link>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
