"use client";

import { Loader2, MessageCircle, PawPrint, Pencil, Plus, Search, UserRound } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

type OwnerPet = { id: string; name: string; speciesCode: string; archived: boolean };

type Owner = {
  id: string;
  displayName: string;
  title: string | null;
  givenNames: string;
  paternalSurname: string;
  maternalSurname: string | null;
  phoneCountryCode: string;
  phoneNational: string | null;
  phoneKind: string | null;
  phoneE164: string | null;
  email: string | null;
  address: string | null;
  district: string | null;
  notes: string | null;
  pets: OwnerPet[];
};

const SPECIES_LABELS: Record<string, string> = {
  dog: "Perro",
  cat: "Gato",
  bird: "Ave",
  rabbit: "Conejo",
  other: "Otro",
};

/**
 * Propietarios como entidad propia.
 *
 * Antes el tutor solo existía como texto dentro de cada mascota: si cambiaba de
 * teléfono había que corregirlo ficha por ficha. Aquí se edita una vez y el
 * cambio alcanza a todas sus mascotas.
 */
export function ClinicOwners({ clinicId, canWrite }: { clinicId: string; canWrite: boolean }) {
  const [owners, setOwners] = useState<Owner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Owner | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/clinics/${clinicId}/owners`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "No pudimos cargar los tutores.");
        return;
      }
      setOwners(data.owners ?? []);
    } catch {
      setError("No pudimos cargar los tutores. Revisa tu conexión.");
    } finally {
      setLoading(false);
    }
  }, [clinicId]);

  // Diferido para respetar react-hooks/set-state-in-effect.
  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  // El filtro es local: la lista ya está en memoria y buscar en el servidor por
  // cada tecla haría parpadear la tabla.
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (term.length < 2) return owners;
    return owners.filter((owner) => {
      const name = owner.displayName.toLowerCase();
      const phone = (owner.phoneNational ?? "").replace(/\D/g, "");
      const digits = term.replace(/\D/g, "");
      const byName = name.includes(term);
      const byPhone = digits.length >= 3 && phone.includes(digits);
      return byName || byPhone;
    });
  }, [owners, query]);

  function notify(owner: Owner) {
    if (!owner.phoneE164) {
      setError(`${owner.displayName} no tiene teléfono registrado.`);
      return;
    }
    setError("");
    const petNames = owner.pets.map((pet) => pet.name).join(", ");
    const text = `Hola ${owner.givenNames}, le escribimos de la veterinaria por ${petNames}.`;
    window.open(
      `https://wa.me/${owner.phoneE164}?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener",
    );
  }

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex-1 min-w-[220px]">
          <span className="sr-only">Buscar tutor</span>
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            className="field-control pl-9"
            placeholder="Buscar por nombre o teléfono…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        {canWrite ? (
          <button
            type="button"
            onClick={() => {
              setCreating(true);
              setEditing(null);
            }}
            className="btn inline-flex items-center gap-1.5"
          >
            <Plus size={15} aria-hidden="true" />
            Nuevo tutor
          </button>
        ) : null}
      </div>

      {error ? (
        <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>
      ) : null}

      {creating || editing ? (
        <OwnerForm
          clinicId={clinicId}
          owner={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={(text) => {
            setCreating(false);
            setEditing(null);
            setMessage(text);
            void load();
          }}
        />
      ) : null}

      {loading ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted">
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          Cargando tutores…
        </p>
      ) : visible.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-[#e2efe7] px-4 py-8 text-center text-sm text-muted">
          {owners.length === 0
            ? "Todavía no hay tutores registrados."
            : "Ningún tutor coincide con la búsqueda."}
        </p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {visible.map((owner) => (
            <li key={owner.id} className="form-card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 font-semibold">
                    <UserRound size={15} aria-hidden="true" />
                    {owner.displayName}
                  </h3>
                  <p className="mt-0.5 text-sm text-muted">
                    {owner.phoneNational
                      ? `${owner.phoneCountryCode} ${owner.phoneNational}`
                      : "Sin teléfono"}
                    {owner.email ? ` · ${owner.email}` : ""}
                  </p>
                  {owner.district ? (
                    <p className="text-xs text-muted">{owner.district}</p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {canWrite ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(owner);
                        setCreating(false);
                      }}
                      className="btn inline-flex items-center gap-1 text-xs"
                    >
                      <Pencil size={12} aria-hidden="true" />
                      Editar
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => notify(owner)}
                    className="btn inline-flex items-center gap-1 text-xs"
                  >
                    <MessageCircle size={12} aria-hidden="true" />
                    WhatsApp
                  </button>
                </div>
              </div>

              <div className="mt-3 border-t border-[#eef8f2] pt-2">
                {owner.pets.length === 0 ? (
                  <p className="text-xs text-muted">Sin mascotas vinculadas.</p>
                ) : (
                  <ul className="flex flex-wrap gap-1.5">
                    {owner.pets.map((pet) => (
                      <li key={pet.id}>
                        <Link
                          href={`/clinica/${clinicId}/pacientes/${pet.id}`}
                          className="inline-flex items-center gap-1 rounded-full bg-[#f4f8f5] px-2.5 py-1 text-xs hover:bg-[#e8f3ec]"
                        >
                          <PawPrint size={11} aria-hidden="true" />
                          {pet.name}
                          <span className="text-muted">
                            · {SPECIES_LABELS[pet.speciesCode] ?? pet.speciesCode}
                          </span>
                          {pet.archived ? <span className="text-muted">· archivada</span> : null}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Alta y edición de un tutor. El mismo formulario sirve para los dos casos. */
function OwnerForm({
  clinicId,
  owner,
  onClose,
  onSaved,
}: {
  clinicId: string;
  owner: Owner | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [title, setTitle] = useState(owner?.title ?? "");
  const [givenNames, setGivenNames] = useState(owner?.givenNames ?? "");
  const [paternalSurname, setPaternalSurname] = useState(owner?.paternalSurname ?? "");
  const [maternalSurname, setMaternalSurname] = useState(owner?.maternalSurname ?? "");
  const [phone, setPhone] = useState(owner?.phoneNational ?? "");
  const [email, setEmail] = useState(owner?.email ?? "");
  const [address, setAddress] = useState(owner?.address ?? "");
  const [district, setDistrict] = useState(owner?.district ?? "");
  const [notes, setNotes] = useState(owner?.notes ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setError("");
    setPending(true);
    try {
      const body = {
        title: title || undefined,
        givenNames,
        paternalSurname,
        maternalSurname: maternalSurname || undefined,
        phone,
        email: email || undefined,
        address: address || undefined,
        district: district || undefined,
        notes: notes || undefined,
      };
      const response = await fetch(
        owner
          ? `/api/clinics/${clinicId}/owners/${owner.id}`
          : `/api/clinics/${clinicId}/owners`,
        {
          method: owner ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "No pudimos guardar al tutor.");
        return;
      }
      onSaved(owner ? "Tutor actualizado." : "Tutor registrado.");
    } catch {
      setError("No pudimos guardar al tutor. Revisa tu conexión.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="form-card mt-4">
      <h2 className="font-semibold">{owner ? "Editar tutor" : "Nuevo tutor"}</h2>
      <p className="mt-1 text-sm text-muted">
        {owner
          ? "Los cambios alcanzan a todas sus mascotas."
          : "Se puede registrar sin que el tutor tenga cuenta."}
      </p>

      {error ? (
        <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Tratamiento</span>
          <input
            className="field-control"
            placeholder="Sr., Sra., Srta."
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Nombres *</span>
          <input
            className="field-control"
            value={givenNames}
            onChange={(event) => setGivenNames(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Apellido paterno *</span>
          <input
            className="field-control"
            value={paternalSurname}
            onChange={(event) => setPaternalSurname(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Apellido materno</span>
          <input
            className="field-control"
            value={maternalSurname}
            onChange={(event) => setMaternalSurname(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Teléfono *</span>
          <input
            className="field-control"
            placeholder="934707514"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Correo</span>
          <input
            className="field-control"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Distrito</span>
          <input
            className="field-control"
            value={district}
            onChange={(event) => setDistrict(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Dirección</span>
          <input
            className="field-control"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm sm:col-span-2">
          <span className="text-muted">Notas</span>
          <textarea
            className="field-control"
            rows={2}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </label>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => void submit()}
          className="btn inline-flex items-center gap-1.5"
        >
          {pending ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : null}
          {owner ? "Guardar cambios" : "Registrar tutor"}
        </button>
        <button type="button" onClick={onClose} className="btn">
          Cancelar
        </button>
      </div>
    </section>
  );
}
