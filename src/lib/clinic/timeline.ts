/**
 * Línea de tiempo de la historia clínica.
 *
 * Hoy la ficha del paciente muestra las atenciones en una lista y las
 * vacunas en otra sección aparte. Para el veterinario eso obliga a
 * reconstruir mentalmente qué pasó primero: una vacuna aplicada en marzo
 * entre dos consultas no se ve como parte de la misma historia.
 *
 * Aquí se mezclan las fuentes en una sola línea, ordenada por fecha, sin
 * tocar la base: cada módulo ya guarda su fecha y basta con unirlas.
 *
 * Se mantiene puro a propósito. El orden de eventos clínicos es donde se
 * cuelan los errores (una vacuna que aparece antes de la consulta que la
 * indicó, un empate que cambia según el motor), y eso se prueba sin red.
 */

export type TimelineKind = "consulta" | "vacuna" | "receta" | "peso";

export type TimelineEvent = {
  /** Id estable para las `key` de React; único entre fuentes. */
  id: string;
  kind: TimelineKind;
  /** Fecha del hecho clínico, no la de creación del registro. */
  at: string;
  title: string;
  /** Segunda línea opcional: dosis, diagnóstico, próximas dosis. */
  detail: string | null;
  /** Autor o profesional que lo registró, cuando se conoce. */
  author: string | null;
  /** Referencia a la pantalla de detalle, si existe. */
  href: string | null;
};

export type TimelineInputs = {
  entries: {
    id: string;
    entryType: string;
    title: string;
    body: string;
    diagnosis: string | null;
    treatment: string | null;
    weightKg: string | null | number;
    createdAt: string;
    authorName: string;
  }[];
  vaccinations: {
    id: string;
    vaccineName: string;
    administeredOn: string;
    nextDueOn: string | null;
  }[];
  prescriptions: {
    id: string;
    createdAt: string;
    prescribedByName: string;
    items: { medicationName: string; dose: string }[];
  }[];
  clinicId: string;
  petId: string;
};

/** Normaliza a ISO para poder ordenar fechas de distinto origen. */
function toIso(value: string | Date): string {
  if (value instanceof Date) return value.toISOString();
  // Una fecha sin hora (`2026-03-04`) se interpreta al mediodía de Lima para
  // que no salte de día por la zona horaria al ordenar.
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T12:00:00-05:00`;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date(0).toISOString() : parsed.toISOString();
}

function shortDate(value: string): string {
  const iso = toIso(value);
  const [year, month, day] = iso.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

/**
 * Mezcla todas las fuentes en una línea ordenada de la más reciente a la
 * más antigua.
 *
 * El desempate es por `id` y no por orden de llegada: dos eventos con la
 * misma marca de tiempo deben salir siempre en el mismo orden, o la lista
 * "salta" entre renders.
 */
export function buildTimeline(input: TimelineInputs): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  for (const entry of input.entries) {
    events.push({
      id: `entry-${entry.id}`,
      kind: "consulta",
      at: toIso(entry.createdAt),
      title: entry.title,
      detail: entry.diagnosis ?? entry.treatment ?? null,
      author: entry.authorName,
      href: null,
    });
  }

  for (const vaccination of input.vaccinations) {
    events.push({
      id: `vacuna-${vaccination.id}`,
      kind: "vacuna",
      at: toIso(vaccination.administeredOn),
      title: vaccination.vaccineName,
      detail: vaccination.nextDueOn ? `Próxima dosis: ${shortDate(vaccination.nextDueOn)}` : null,
      author: null,
      href: null,
    });
  }

  for (const prescription of input.prescriptions) {
    const meds = prescription.items.map((item) => item.medicationName).join(", ");
    events.push({
      id: `receta-${prescription.id}`,
      kind: "receta",
      at: toIso(prescription.createdAt),
      title: meds || "Receta emitida",
      detail: prescription.items.length > 1 ? `${prescription.items.length} medicamentos` : null,
      author: prescription.prescribedByName,
      href: `/clinica/${input.clinicId}/recetas/${prescription.id}`,
    });
  }

  return events.sort((a, b) => {
    if (a.at !== b.at) return a.at < b.at ? 1 : -1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/**
 * Huecos de vacunación: vacunas con próxima dosis ya vencida.
 *
 * Se calcula aquí y no en el componente para poder probarlo con una fecha
 * fija. `now` entra por parámetro por la misma razón que en `share-read`:
 * una función que lee el reloj por dentro no se puede testear.
 */
export function overdueVaccinations(
  vaccinations: { id: string; vaccineName: string; nextDueOn: string | null }[],
  now: Date = new Date(),
): { id: string; vaccineName: string; nextDueOn: string; daysLate: number }[] {
  const today = now.toISOString().slice(0, 10);

  return vaccinations
    .filter((vaccination) => vaccination.nextDueOn && vaccination.nextDueOn < today)
    .map((vaccination) => {
      const due = new Date(`${vaccination.nextDueOn}T12:00:00-05:00`);
      const daysLate = Math.floor((now.getTime() - due.getTime()) / 86_400_000);
      return {
        id: vaccination.id,
        vaccineName: vaccination.vaccineName,
        nextDueOn: vaccination.nextDueOn!,
        daysLate: Math.max(daysLate, 0),
      };
    })
    .sort((a, b) => b.daysLate - a.daysLate);
}
