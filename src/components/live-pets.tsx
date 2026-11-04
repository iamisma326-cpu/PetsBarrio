"use client";

import { createRealtimeClient, type SealedLiveQuery } from "@neon/realtime/client";
import { RealtimeProvider, useLiveQuery } from "@neon/realtime-react";
import Link from "next/link";
import { useCallback, useState } from "react";

import type { LivePet } from "@/lib/realtime/pets";
import { getPetAgeLabel } from "@/lib/pets/age";

function PetRows({
  sealedQuery,
  initialData,
}: {
  sealedQuery: SealedLiveQuery<LivePet>;
  initialData: readonly LivePet[];
}) {
  const refreshQuery = useCallback(async () => {
    const response = await fetch("/api/live/pets", { cache: "no-store" });
    if (!response.ok) throw new Error("No pudimos renovar la sesión de datos en vivo.");
    return (await response.json()) as SealedLiveQuery<LivePet>;
  }, []);
  const { data, status, error } = useLiveQuery(sealedQuery, { refreshQuery, initialData });

  if (status === "error") {
    return <p className="error-message" role="alert">La actualización en vivo se detuvo: {error.message}</p>;
  }
  if (!data) return <p className="text-sm text-muted" role="status">Cargando tus mascotas…</p>;
  if (data.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#d9e0d5] bg-white/70 px-5 py-9 text-center">
        <p className="font-semibold">Todavía no registras mascotas</p>
        <p className="mt-1 text-sm text-muted">Crea la primera para empezar su pasaporte.</p>
        <Link className="button button-primary mt-4" href="/dashboard/pets/new">Registrar mascota</Link>
      </div>
    );
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {data.map((pet) => (
        <li key={pet.id}>
          <Link className="surface-card block transition hover:-translate-y-0.5 hover:border-[#c5d6c3]" href={`/dashboard/pets/${pet.id}`}>
            <div className="flex items-center gap-3">
              <span className="pet-avatar !h-12 !w-12" aria-hidden="true">{pet.name.slice(0, 1).toUpperCase()}</span>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{pet.name}</span>
                <span className="mt-1 block text-sm text-muted">
                  {pet.species_name}
                </span>
                <span className="mt-1 block truncate text-xs text-muted">
                  {pet.breed_name ?? "Raza o tipo sin especificar"}
                  {getPetAgeLabel({ birthDate: pet.birth_date, birthYear: pet.birth_year })
                    ? ` · ${getPetAgeLabel({ birthDate: pet.birth_date, birthYear: pet.birth_year })}`
                    : ""}
                </span>
              </span>
            </div>
            <span className="mt-5 block text-xs font-medium text-[#477753]">Abrir pasaporte →</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function LivePets({
  url,
  sealedQuery,
  initialData,
}: {
  url: string;
  sealedQuery: SealedLiveQuery<LivePet>;
  initialData: readonly LivePet[];
}) {
  const [client] = useState(() => createRealtimeClient({ url }));
  return (
    <RealtimeProvider client={client}>
      <PetRows sealedQuery={sealedQuery} initialData={initialData} />
    </RealtimeProvider>
  );
}
