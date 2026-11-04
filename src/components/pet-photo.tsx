"use client";

import { Check, ImagePlus, Star, Trash2 } from "lucide-react";
import Image from "next/image";
import { FormEvent, useCallback, useEffect, useState } from "react";

type PetPhotoItem = {
  id: string;
  url: string;
  isPrimary: boolean;
};

export function PetPhoto({ petId, petName }: { petId: string; petName: string }) {
  const [photos, setPhotos] = useState<PetPhotoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [busyId, setBusyId] = useState("");

  const loadPhotos = useCallback(
    async (signal?: AbortSignal) => {
      const response = await fetch(`/api/pets/${petId}/photo`, { cache: "no-store", signal });
      if (!response.ok) throw new Error("No se pudo cargar la galería.");
      const result = (await response.json()) as { photos?: PetPhotoItem[] };
      setPhotos(result.photos ?? []);
    },
    [petId],
  );

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    fetch(`/api/pets/${petId}/photo`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("No se pudo cargar la galería.");
        return (await response.json()) as { photos?: PetPhotoItem[] };
      })
      .then((result) => {
        if (active) setPhotos(result.photos ?? []);
      })
      .catch(() => {
        if (active) setError("No se pudo cargar la galería de fotos.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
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
      await loadPhotos();
      formElement.reset();
    } catch {
      setError("No pudimos conectar con el almacenamiento.");
    } finally {
      setPending(false);
    }
  }

  async function makePrimary(photoId: string) {
    setBusyId(photoId);
    setError("");
    try {
      const response = await fetch(`/api/pets/${petId}/photo`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoId }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No se pudo usar esa foto en el pasaporte.");
        return;
      }
      setPhotos((current) =>
        current.map((photo) => ({ ...photo, isPrimary: photo.id === photoId })),
      );
    } catch {
      setError("No pudimos conectar con el servidor.");
    } finally {
      setBusyId("");
    }
  }

  async function remove(photoId: string) {
    if (!window.confirm(`¿Eliminar esta foto de ${petName}? Esta acción no se puede deshacer.`)) return;
    setBusyId(photoId);
    setError("");
    try {
      const response = await fetch(`/api/pets/${petId}/photo?photoId=${photoId}`, {
        method: "DELETE",
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "No se pudo eliminar la foto.");
        return;
      }
      await loadPhotos();
    } catch {
      setError("No pudimos conectar con el servidor.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <section className="surface-card" aria-labelledby="photo-title">
      <div className="flex items-start gap-3">
        <span className="benefit-icon shrink-0"><ImagePlus size={20} aria-hidden="true" /></span>
        <div>
          <h2 id="photo-title" className="text-lg font-semibold">Fotos de {petName}</h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            La foto marcada como principal se muestra en el pasaporte digital y en el enlace o QR que compartas.
            Las imágenes se guardan en almacenamiento privado.
          </p>
        </div>
      </div>

      {loading && <p className="mt-4 text-sm text-muted" role="status">Cargando fotos…</p>}

      {!loading && photos.length === 0 && (
        <p className="mt-4 rounded-xl bg-[#f7f8f4] p-4 text-sm text-muted">
          Aún no hay fotos. Sube la primera para darle identidad a su pasaporte.
        </p>
      )}

      {photos.length > 0 && (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((photo) => (
            <li className="overflow-hidden rounded-2xl border border-line bg-white" key={photo.id}>
              <div className="relative aspect-square">
                <Image
                  alt={`Foto de ${petName}`}
                  className="h-full w-full object-cover"
                  src={photo.url}
                  width={400}
                  height={400}
                  unoptimized
                />
                {photo.isPrimary && (
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-[#2f7250] px-2 py-1 text-[11px] font-semibold text-white shadow">
                    <Star size={11} aria-hidden="true" /> En el pasaporte
                  </span>
                )}
              </div>
              <div className="space-y-2 p-2.5">
                <button
                  className="button button-secondary min-h-10 w-full justify-center px-2 text-xs"
                  type="button"
                  disabled={photo.isPrimary || busyId === photo.id}
                  onClick={() => makePrimary(photo.id)}
                >
                  {photo.isPrimary ? (
                    <><Check size={14} aria-hidden="true" /> Foto principal</>
                  ) : (
                    <><Star size={14} aria-hidden="true" /> Usar en pasaporte</>
                  )}
                </button>
                <button
                  className="button button-quiet min-h-10 w-full justify-center px-2 text-xs text-[#9b382c]"
                  type="button"
                  disabled={busyId === photo.id}
                  onClick={() => remove(photo.id)}
                >
                  <Trash2 size={14} aria-hidden="true" /> Eliminar
                </button>
              </div>
            </li>
          ))}
        </ul>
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
          <ImagePlus size={16} aria-hidden="true" />
          {pending ? "Subiendo…" : "Agregar foto"}
        </button>
      </form>
      {error && <p className="error-message mt-3" role="alert">{error}</p>}
    </section>
  );
}
