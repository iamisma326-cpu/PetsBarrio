"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

export function PetForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");

    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/pets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          speciesCode: form.get("speciesCode"),
          birthDate: form.get("birthDate"),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No se pudo guardar la mascota.");
        return;
      }

      router.push(`/dashboard/pets/${result.id}`);
      router.refresh();
    } catch {
      setError("No pudimos conectar con el servidor. Intenta de nuevo.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="form-card space-y-4" onSubmit={submit}>
      <div>
        <label className="field-label" htmlFor="pet-name">Nombre</label>
        <input className="field-control" id="pet-name" name="name" maxLength={80} required />
      </div>
      <div>
        <label className="field-label" htmlFor="species">Especie</label>
        <select className="field-control" id="species" name="speciesCode" defaultValue="dog">
          <option value="dog">Perro</option>
          <option value="cat">Gato</option>
          <option value="other">Otra</option>
        </select>
      </div>
      <div>
        <label className="field-label" htmlFor="birth-date">Fecha de nacimiento <span className="font-normal text-muted">(opcional)</span></label>
        <input className="field-control" id="birth-date" name="birthDate" type="date" max={new Date().toISOString().slice(0, 10)} />
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      <button className="button button-primary min-h-12 w-full justify-center" disabled={pending}>
        {pending ? "Guardando…" : "Guardar mascota"}
      </button>
    </form>
  );
}
