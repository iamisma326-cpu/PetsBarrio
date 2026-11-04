import { createHash } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { db } from "@/db/client";
import { getPetAgeLabel } from "@/lib/pets/age";
import {
  pets,
  petBreeds,
  petPhotos,
  recordShareAccessEvents,
  recordShareGrantScopes,
  recordShareGrants,
  species,
  vaccinationRecords,
  vaccineCatalog,
} from "@/db/schema";
import { signPetPhotoUrl } from "@/lib/pets/photos";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Pasaporte compartido",
  robots: { index: false, follow: false },
};

export default async function SharedPassportPage({
  params,
}: PageProps<"/share/[token]">) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) notFound();

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const [grant] = await db
    .select()
    .from(recordShareGrants)
    .where(
      and(
        eq(recordShareGrants.tokenHash, tokenHash),
        gt(recordShareGrants.expiresAt, new Date()),
        isNull(recordShareGrants.revokedAt),
      ),
    )
    .limit(1);

  if (!grant) notFound();

  const scopes = await db
    .select({ scopeCode: recordShareGrantScopes.scopeCode })
    .from(recordShareGrantScopes)
    .where(eq(recordShareGrantScopes.grantId, grant.id));
  const scopeSet = new Set(scopes.map(({ scopeCode }) => scopeCode));
  if (scopeSet.size === 0) notFound();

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
    .where(eq(pets.id, grant.petId))
    .limit(1);

  if (!pet) notFound();

  await db.insert(recordShareAccessEvents).values({ grantId: grant.id });
  const includesProfile = scopeSet.has("profile");

  const [primaryPhoto] = includesProfile
    ? await db
        .select({ objectKey: petPhotos.objectKey })
        .from(petPhotos)
        .where(eq(petPhotos.petId, pet.id))
        .orderBy(desc(petPhotos.isPrimary), desc(petPhotos.createdAt))
        .limit(1)
    : [];
  const photoUrl = primaryPhoto ? await signPetPhotoUrl(primaryPhoto.objectKey) : null;

  const vaccinations = scopeSet.has("vaccinations")
    ? await db
        .select({
          vaccineName: vaccineCatalog.name,
          administeredOn: vaccinationRecords.administeredOn,
          nextDueOn: vaccinationRecords.nextDueOn,
          verifiedAt: vaccinationRecords.verifiedAt,
        })
        .from(vaccinationRecords)
        .innerJoin(vaccineCatalog, eq(vaccineCatalog.code, vaccinationRecords.vaccineCode))
        .where(eq(vaccinationRecords.petId, pet.id))
        .orderBy(vaccinationRecords.administeredOn)
    : [];

  return (
    <main className="page-shell min-h-screen py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <Link href="/" className="brand-lockup"><span className="brand-mark">V</span><span>VetBarrio</span></Link>
        <section className="surface-card mt-7 sm:mt-10">
          <p className="eyebrow"><span className="eyebrow-dot" /> Pasaporte compartido</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">{includesProfile ? pet.name : "Pasaporte de mascota"}</h1>
          {includesProfile && photoUrl && (
            <Image
              alt={`Foto de ${pet.name}`}
              className="mt-4 h-44 w-44 rounded-2xl object-cover sm:h-52 sm:w-52"
              src={photoUrl}
              width={400}
              height={400}
              unoptimized
              priority
            />
          )}
          {includesProfile && (
            <p className="mt-2 text-sm text-muted">
              {pet.speciesName}
              {` · ${pet.breedName ?? "Raza o tipo sin especificar"}`}
              {pet.birthDate ? ` · Nacimiento: ${pet.birthDate}` : pet.birthYear ? ` · Nacimiento aprox.: ${pet.birthYear}` : ""}
              {pet.birthDate || pet.birthYear ? ` · Edad: ${getPetAgeLabel({ birthDate: pet.birthDate, birthYear: pet.birthYear }) ?? "no disponible"}` : ""}
            </p>
          )}
          <div className="mt-5 rounded-xl bg-[#f1f5ee] p-3 text-sm text-[#49644e]">
            Este acceso es temporal y de solo lectura. No se muestran datos fuera de los permisos seleccionados por su tutor.
          </div>
          {includesProfile && (
            <section className="mt-7" aria-labelledby="health-heading">
              <h2 id="health-heading" className="text-lg font-semibold">Ficha de salud</h2>
              <dl className="mt-3 grid gap-3 sm:grid-cols-2">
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
          )}
          {scopeSet.has("vaccinations") && (
            <section className="mt-7" aria-labelledby="vaccines-heading">
              <h2 id="vaccines-heading" className="text-lg font-semibold">Vacunas</h2>
              {vaccinations.length ? (
                <ul className="mt-3 divide-y divide-[#e8ebe4]">
                  {vaccinations.map((record, index) => (
                    <li className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between" key={`${record.vaccineName}-${record.administeredOn}-${index}`}>
                      <span className="font-medium">{record.vaccineName}</span>
                      <span className="text-sm text-muted">
                        {record.administeredOn}
                        {record.verifiedAt ? " · Verificado por veterinaria" : " · Registrado por tutor"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-muted">No hay vacunas registradas.</p>
              )}
            </section>
          )}
          <p className="mt-8 border-t border-line pt-4 text-xs leading-5 text-muted">
            Información compartida por el tutor. Para validar un registro, consulta directamente con la veterinaria que lo emitió.
          </p>
        </section>
      </div>
    </main>
  );
}
