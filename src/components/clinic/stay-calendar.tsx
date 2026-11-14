"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import {
  hotelPasadoDeCupo,
  horasDelDia,
  jaulasLibres,
  semanaDe,
  type EstanciaParaChoque,
} from "@/lib/clinic/operations";

/**
 * Calendario semanal de grooming y hotel.
 *
 * Responde la pregunta del mostrador —"¿tengo cupo el sábado a las 10?"— sin
 * obligar a leer la lista entera. No guarda nada ni crea citas: solo coloca
 * las estancias que ya existen y avisa de lo que se pisa.
 *
 * Los choques se muestran, no se bloquean. En recepción conviene poder anotar
 * dos servicios solapados (hay dos peluqueros, o uno llega tarde) antes que
 * impedir el registro y perder la reserva.
 */

export type EstanciaCalendario = {
  id: string;
  petName: string;
  kind: string;
  status: string;
  startsAt: string;
  endsAt: string | null;
};

const MESES = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

/** Día `YYYY-MM-DD` de una estancia, en la zona de la clínica. */
function diaDe(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10);
}

/** Hora local de la clínica (Lima) de una estancia. */
function horaDe(iso: string): number {
  return Number(
    new Intl.DateTimeFormat("es-PE", {
      hour: "2-digit",
      hour12: false,
      timeZone: "America/Lima",
    }).format(new Date(iso)),
  );
}

function etiquetaDia(dia: string): string {
  const [, mes, d] = dia.split("-");
  return `${Number(d)} ${MESES[Number(mes) - 1] ?? ""}`;
}

export function StayCalendar({
  kind,
  estancias,
  hotelCages,
  semana,
  onCambiarSemana,
  onElegir,
}: {
  kind: "grooming" | "hotel";
  estancias: EstanciaCalendario[];
  hotelCages: number;
  semana: string;
  onCambiarSemana: (lunes: string) => void;
  onElegir?: (id: string) => void;
}) {
  const dias = semanaDe(semana);
  if (dias.length === 0) return null;

  const activas = estancias.filter(
    (e) => e.kind === kind && e.status !== "cancelado",
  );

  const porDia = new Map<string, EstanciaCalendario[]>();
  for (const e of activas) {
    const dia = diaDe(e.startsAt);
    const lista = porDia.get(dia) ?? [];
    lista.push(e);
    porDia.set(dia, lista);
  }

  // El cupo se calcula sobre el rango visible, no sobre las estancias del día:
  // un perro que entró el jueves y sigue el sábado ocupa jaula el sábado.
  const cupo = hotelPasadoDeCupo(
    activas as EstanciaParaChoque[],
    hotelCages,
    dias[0],
    dias[6],
  );
  const libres = jaulasLibres(activas as EstanciaParaChoque[], hotelCages, dias[0], dias[6]);

  const mover = (semanas: number) => {
    const base = new Date(`${dias[0]}T12:00:00.000Z`);
    onCambiarSemana(
      new Date(base.getTime() + semanas * 7 * 86_400_000).toISOString().slice(0, 10),
    );
  };

  const horas = horasDelDia();

  return (
    <div className="form-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="btn px-2"
            onClick={() => mover(-1)}
            aria-label="Semana anterior"
          >
            <ChevronLeft size={15} aria-hidden="true" />
          </button>
          <span className="text-sm font-medium text-slate-900">
            {etiquetaDia(dias[0])} – {etiquetaDia(dias[6])}
          </span>
          <button
            type="button"
            className="btn px-2"
            onClick={() => mover(1)}
            aria-label="Semana siguiente"
          >
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        </div>

        {kind === "hotel" && hotelCages > 0 ? (
          <span className={`badge ${cupo.excedido ? "badge-danger" : "badge-ok"}`}>
            {cupo.excedido
              ? `${cupo.pico} de ${hotelCages} jaulas (se pasa el ${etiquetaDia(cupo.diaPico ?? dias[0])})`
              : `${libres} de ${hotelCages} jaulas libres`}
          </span>
        ) : null}
        {kind === "hotel" && hotelCages === 0 ? (
          <span className="text-xs text-slate-400">
            Configura las jaulas en Ajustes para ver el cupo.
          </span>
        ) : null}
      </div>

      {kind === "grooming" ? (
        <div className="mt-3 overflow-x-auto">
          <table className="clinic-table">
            <thead>
              <tr>
                <th>Hora</th>
                {dias.map((dia, i) => (
                  <th key={dia}>
                    {DIAS[i]} {Number(dia.slice(8))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {horas.map(({ hora }) => (
                <tr key={hora}>
                  <td className="whitespace-nowrap text-xs text-slate-500">
                    {String(hora).padStart(2, "0")}:00
                  </td>
                  {dias.map((dia) => {
                    const enHora = (porDia.get(dia) ?? []).filter(
                      (e) => horaDe(e.startsAt) === hora,
                    );
                    return (
                      <td key={`${dia}-${hora}`} className="align-top">
                        <div className="flex flex-col gap-1">
                          {enHora.map((e) => (
                            <button
                              key={e.id}
                              type="button"
                              onClick={() => onElegir?.(e.id)}
                              className="rounded-lg border border-[#cfe6d8] bg-[#f3faf6] px-1.5 py-1 text-left text-xs font-medium text-[#1f6b45] transition hover:bg-[#e6f5ec]"
                              title={`${e.petName} · ${e.status}`}
                            >
                              {e.petName}
                            </button>
                          ))}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        // El hotel no se lee por horas: lo que importa es qué días ocupa cada
        // perro y cuántas jaulas están comprometidas cada noche.
        <div className="mt-3 grid gap-2 sm:grid-cols-7">
          {dias.map((dia, i) => {
            const enDia = (porDia.get(dia) ?? []).filter((e) => {
              const desde = diaDe(e.startsAt);
              const hasta = e.endsAt ? diaDe(e.endsAt) : desde;
              return dia >= desde && dia <= hasta;
            });
            const ocupadas = hotelCages > 0 ? Math.min(enDia.length, hotelCages) : enDia.length;
            const lleno = hotelCages > 0 && enDia.length >= hotelCages;
            return (
              <div
                key={dia}
                className={`rounded-xl border p-2 ${lleno ? "border-[#f3c2c2] bg-[#fff5f5]" : "border-slate-200"}`}
              >
                <p className="text-xs font-medium text-slate-500">
                  {DIAS[i]} {Number(dia.slice(8))}
                </p>
                {hotelCages > 0 ? (
                  <p className={`text-xs ${lleno ? "text-[#a13a3a]" : "text-slate-400"}`}>
                    {ocupadas}/{hotelCages} jaulas
                  </p>
                ) : null}
                <ul className="mt-1 space-y-1">
                  {enDia.map((e) => (
                    <li key={e.id}>
                      <button
                        type="button"
                        onClick={() => onElegir?.(e.id)}
                        className="w-full rounded-lg bg-slate-50 px-1.5 py-1 text-left text-xs text-slate-700 transition hover:bg-slate-100"
                      >
                        {e.petName}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
