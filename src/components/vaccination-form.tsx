"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

type VaccineOption = {
  code: string;
  name: string;
};

export function VaccinationForm({ petId, vaccines }: { petId: string; vaccines: VaccineOption[] }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setPending(true);
    setError("");
    const form = new FormData(formElement);

    try {
      const response = await fetch(`/api/pets/${petId}/vaccinations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vaccineCode: form.get("vaccineCode"),
          administeredOn: form.get("administeredOn"),
          nextDueOn: form.get("nextDueOn"),
          notes: form.get("notes"),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No se pudo guardar el registro.");
        return;
      }

      formElement.reset();
      router.refresh();
    } catch {
      setError("No pudimos conectar con el servidor. Intenta de nuevo.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="surface-card space-y-3" onSubmit={submit}>
      <h3 className="font-semibold">Agregar vacuna</h3>
      <div>
        <label className="field-label" htmlFor="vaccine-code">Vacuna</label>
        <select className="field-control" id="vaccine-code" name="vaccineCode" required defaultValue="">
          <option value="" disabled>Elige una vacuna</option>
          {vaccines.map((vaccine) => <option key={vaccine.code} value={vaccine.code}>{vaccine.name}</option>)}
        </select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="administered-on">Aplicada el</label>
          <input className="field-control" id="administered-on" name="administeredOn" type="date" required max={new Date().toISOString().slice(0, 10)} />
        </div>
        <div>
          <label className="field-label" htmlFor="next-due">Próxima dosis <span className="font-normal text-muted">(opcional)</span></label>
          <input className="field-control" id="next-due" name="nextDueOn" type="date" />
        </div>
      </div>
      <div>
        <label className="field-label" htmlFor="vaccine-notes">Nota <span className="font-normal text-muted">(opcional)</span></label>
        <input className="field-control" id="vaccine-notes" name="notes" maxLength={500} placeholder="Por ejemplo, lote de la vacuna" />
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      <button className="button button-primary min-h-11 w-full justify-center sm:w-auto" disabled={pending}>
        {pending ? "Guardando…" : "Guardar en el pasaporte"}
      </button>
      <p className="text-xs leading-5 text-muted">Este es un registro informativo; consulta al veterinario para el calendario adecuado.</p>
    </form>
  );
}
