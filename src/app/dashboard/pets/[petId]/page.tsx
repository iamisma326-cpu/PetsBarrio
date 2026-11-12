import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { ArrowLeft, CalendarDays, HeartPulse, PawPrint, Pencil } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { DashboardHeader } from "@/components/dashboard-header";
import { PetPhoto } from "@/components/pet-photo";
import { SharePassport } from "@/components/share-passport";
import { VaccinationForm } from "@/components/vaccination-form";
import { db } from "@/db/client";
import {
  pets,
  petBreeds,
  petPhotos,
  recordShareGrants,
  species,
  vaccineCatalog,
  vaccinationRecords,
} from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { listUserClinics } from "@/lib/clinic/access";
import { getPetAgeLabel } from "@/lib/pets/age";
import { signPetPhotoUrl } from "@/lib/pets/photos";

export const dynamic = "force-dynamic";

export default async function PetPassportPage({
  params,
}: PageProps<"/dashboard/pets/[petId]">) {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const userClinics = await listUserClinics(session.user.id);
  const { petId } = await params;

  const [pet] = await db
    .select({
      id: pets.id,
      name: pets.name,
      speciesName: species.name,
      breedName: petBreeds.name,
      birthDate: pets.birthDate,
      birthYear: pets.birthYear,
      weightKg: pets.weightKg,
      allergies: pets.allergies,
      medicalConditions: pets.medicalConditions,
      notes: pets.notes,
    })
    .from(pets)
    .innerJoin(species, eq(species.code, pets.speciesCode))
    .leftJoin(petBreeds, eq(petBreeds.code, pets.breedCode))
    .where(and(eq(pets.id, petId), eq(pets.ownerId, session.user.id), isNull(pets.archivedAt)))
    .limit(1);

  if (!pet) notFound();

  const [vaccinations, vaccines, activeShares, primaryPhotoRows] = await Promise.all([
    db
      .select({
        id: vaccinationRecords.id,
        vaccineName: vaccineCatalog.name,
        administeredOn: vaccinationRecords.administeredOn,
        nextDueOn: vaccinationRecords.nextDueOn,
        verifiedAt: vaccinationRecords.verifiedAt,
        notes: vaccinationRecords.notes,
      })
      .from(vaccinationRecords)
      .innerJoin(vaccineCatalog, eq(vaccineCatalog.code, vaccinationRecords.vaccineCode))
      .where(eq(vaccinationRecords.petId, pet.id))
      .orderBy(vaccinationRecords.administeredOn),
    db
      .select({ code: vaccineCatalog.code, name: vaccineCatalog.name })
      .from(vaccineCatalog)
      .where(eq(vaccineCatalog.isActive, true))
      .orderBy(vaccineCatalog.name),
    db
      .select({
        id: recordShareGrants.id,
        recipientLabel: recordShareGrants.recipientLabel,
        expiresAt: recordShareGrants.expiresAt,
      })
      .from(recordShareGrants)
      .where(
        and(
          eq(recordShareGrants.petId, pet.id),
          eq(recordShareGrants.createdByUserId, session.user.id),
          isNull(recordShareGrants.revokedAt),
          gt(recordShareGrants.expiresAt, new Date()),
        ),
      ),
    db
      .select({ objectKey: petPhotos.objectKey })
      .from(petPhotos)
      .where(and(eq(petPhotos.petId, pet.id), eq(petPhotos.ownerId, session.user.id)))
      .orderBy(desc(petPhotos.isPrimary), desc(petPhotos.createdAt))
      .limit(1),
  ]);

  const primaryPhoto = primaryPhotoRows[0];
  const photoUrl = primaryPhoto ? await signPetPhotoUrl(primaryPhoto.objectKey) : null;

  return (
    <main className="min-h-screen">
      <DashboardHeader
        name={session.user.name || session.user.email || "Tutor"}
        clinics={userClinics}
      />
      <section className="page-shell max-w-4xl pb-16 pt-6 sm:pt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-green hover:underline" href="/dashboard">
            <ArrowLeft size={16} aria-hidden="true" /> Mis mascotas
          </Link>
          <Link className="button button-secondary" href={`/dashboard/pets/${pet.id}/edit`}>
            <Pencil size={15} aria-hidden="true" /> Editar ficha
          </Link>
        </div>

        <div className="surface-card mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
          {photoUrl ? (
            <Image
              alt={`Foto de ${pet.name}`}
              className="h-16 w-16 rounded-2xl border-2 border-white object-cover shadow"
              src={photoUrl}
              width={160}
              height={160}
              unoptimized
            />
          ) : (
            <span className="pet-avatar !h-16 !w-16" aria-hidden="true">{pet.name.slice(0, 1).toUpperCase()}</span>
          )}
          <div className="min-w-0 flex-1">
            <p className="eyebrow"><PawPrint size={13} aria-hidden="true" /> Pasaporte digital</p>
            <h1 className="mt-1 truncate text-3xl font-semibold tracking-tight">{pet.name}</h1>
            <p className="mt-1 text-sm text-muted">
              {pet.speciesName}
              {` · ${pet.breedName ?? "Raza o tipo sin especificar"}`}
              {pet.birthDate ? ` · Nació el ${pet.birthDate}` : pet.birthYear ? ` · Nació aprox. en ${pet.birthYear}` : ""}
              {pet.birthDate || pet.birthYear ? ` · Edad: ${getPetAgeLabel({ birthDate: pet.birthDate, birthYear: pet.birthYear }) ?? "no disponible"}` : ""}
            </p>
          </div>
          <span className="status-pill self-start sm:self-center">Bajo tu control</span>
        </div>

        <section className="surface-card mt-5" aria-labelledby="health-title">
          <p className="eyebrow"><HeartPulse size={13} aria-hidden="true" /> Datos clínicos</p>
          <h2 id="health-title" className="mt-1 text-xl font-semibold">Ficha de salud</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Peso actual</dt>
              <dd className="mt-1 text-sm">{pet.weightKg ? `${Number(pet.weightKg)} kg` : "Sin registrar"}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Alergias</dt>
              <dd className="mt-1 whitespace-pre-line text-sm">{pet.allergies || "Ninguna registrada"}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Enfermedades o condiciones</dt>
              <dd className="mt-1 whitespace-pre-line text-sm">{pet.medicalConditions || "Ninguna registrada"}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Observaciones</dt>
              <dd className="mt-1 whitespace-pre-line text-sm">{pet.notes || "Sin observaciones"}</dd>
            </div>
          </dl>
        </section>

        <div className="mt-5 grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
          <section className="surface-card" aria-labelledby="vaccines-title">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="eyebrow"><CalendarDays size={13} aria-hidden="true" /> Historial</p>
                <h2 id="vaccines-title" className="mt-1 text-xl font-semibold">Vacunas</h2>
              </div>
              <span className="status-pill">{vaccinations.length} {vaccinations.length === 1 ? "registro" : "registros"}</span>
            </div>
            {vaccinations.length ? (
              <ul className="mt-4 divide-y divide-[#e8ebe4]">
                {vaccinations.map((record) => (
                  <li className="py-3" key={record.id}>
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <strong className="text-sm">{record.vaccineName}</strong>
                      <span className="text-xs text-muted">{record.administeredOn}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {record.verifiedAt ? "Verificado por veterinaria" : "Registrado por tutor"}
                      {record.nextDueOn ? ` · Próxima fecha sugerida: ${record.nextDueOn}` : ""}
                    </p>
                    {record.notes && <p className="mt-1 text-xs text-muted">{record.notes}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-xl bg-[#f7f8f4] p-4 text-sm text-muted">Aún no hay vacunas. Agrega un registro para completar el pasaporte.</p>
            )}
          </section>
          <VaccinationForm petId={pet.id} vaccines={vaccines} />
        </div>

        <div className="mt-5">
          <PetPhoto petId={pet.id} petName={pet.name} />
        </div>
        <div className="mt-5">
          <SharePassport
            petId={pet.id}
            activeShares={activeShares.map((share) => ({
              ...share,
              expiresAt: share.expiresAt.toISOString(),
            }))}
          />
        </div>
        <p className="mt-5 text-xs leading-5 text-muted">
          VetBarrio organiza la información; no verifica por sí mismo la aplicación de vacunas ni reemplaza la evaluación veterinaria.
        </p>
      </section>
    </main>
  );
}
