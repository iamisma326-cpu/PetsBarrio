"use client";

import Image from "next/image";
import { FormEvent, useEffect, useState } from "react";

export function PetPhoto({ petId, petName }: { petId: string; petName: string }) {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/pets/${petId}/photo`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (response.ok) setPhotoUrl((await response.json()).url);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("No se pudo cargar la foto guardada.");
      });
    return () => controller.abort();
  }, [petId]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/pets/${petId}/photo`, {
        method: "POST",
        body: new FormData(formElement),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No se pudo cargar la foto.");
        return;
      }

      const photoResponse = await fetch(`/api/pets/${petId}/photo`, { cache: "no-store" });
      if (!photoResponse.ok) throw new Error("Could not retrieve the uploaded image.");
      setPhotoUrl((await photoResponse.json()).url);
      formElement.reset();
    } catch {
      setError("No pudimos conectar con el almacenamiento.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="surface-card" aria-labelledby="photo-title">
      <h2 id="photo-title" className="font-semibold">Foto de {petName}</h2>
      <p className="mt-1 text-sm text-muted">La imagen se procesa y se guarda en almacenamiento privado.</p>
      {photoUrl && (
        <Image
          alt={`Foto de ${petName}`}
          className="mt-3 h-40 w-40 rounded-2xl object-cover"
          src={photoUrl}
          width={320}
          height={320}
          unoptimized
        />
      )}
      <form className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center" onSubmit={upload}>
        <label className="sr-only" htmlFor={`photo-${petId}`}>Selecciona una foto para {petName}</label>
        <input
          className="field-control min-h-11"
          id={`photo-${petId}`}
          name="photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required
        />
        <button className="button button-secondary min-h-11 justify-center" disabled={pending}>
          {pending ? "Subiendo…" : "Guardar foto"}
        </button>
      </form>
      {error && <p className="error-message mt-3" role="alert">{error}</p>}
    </section>
  );
}
