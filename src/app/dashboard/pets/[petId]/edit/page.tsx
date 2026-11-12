import { and, eq, isNull } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { DashboardHeader } from "@/components/dashboard-header";
import { PetForm } from "@/components/pet-form";
import { db } from "@/db/client";
import { petBreeds, pets, species } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { listUserClinics } from "@/lib/clinic/access";

export const dynamic = "force-dynamic";

export default async function EditPetPage({ params }: PageProps<"/dashboard/pets/[petId]">) {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const userClinics = await listUserClinics(session.user.id);
  const { petId } = await params;

  const [pet] = await db
    .select({
      id: pets.id,
      name: pets.name,
      speciesCode: pets.speciesCode,
      breedCode: pets.breedCode,
      birthDate: pets.birthDate,
      birthYear: pets.birthYear,
      weightKg: pets.weightKg,
      allergies: pets.allergies,
      medicalConditions: pets.medicalConditions,
      notes: pets.notes,
    })
    .from(pets)
    .where(and(eq(pets.id, petId), eq(pets.ownerId, session.user.id), isNull(pets.archivedAt)))
    .limit(1);

  if (!pet) notFound();

  const [speciesOptions, breeds] = await Promise.all([
    db
      .select({ code: species.code, name: species.name })
      .from(species)
      .orderBy(species.name),
    db
      .select({ code: petBreeds.code, speciesCode: petBreeds.speciesCode, name: petBreeds.name })
      .from(petBreeds)
      .orderBy(petBreeds.name),
  ]);

  return (
    <main className="min-h-screen">
      <DashboardHeader
        name={session.user.name || session.user.email || "Tutor"}
        clinics={userClinics}
      />
      <section className="page-shell max-w-3xl pb-16 pt-6 sm:pt-10">
        <Link className="text-sm font-medium text-green hover:underline" href={`/dashboard/pets/${pet.id}`}>
          ← Volver al pasaporte
        </Link>
        <h1 className="section-title mt-5">Editar ficha de {pet.name}</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          Actualiza su peso, alergias, enfermedades y demás datos cuando cambien.
        </p>
        <div className="mt-6 max-w-xl">
          <PetForm
            species={speciesOptions}
            breeds={breeds}
            initialValues={{
              id: pet.id,
              name: pet.name,
              speciesCode: pet.speciesCode,
              breedCode: pet.breedCode ?? "",
              birthDate: pet.birthDate ?? "",
              birthYear: pet.birthYear ? String(pet.birthYear) : "",
              weightKg: pet.weightKg ? String(Number(pet.weightKg)) : "",
              allergies: pet.allergies ?? "",
              medicalConditions: pet.medicalConditions ?? "",
              notes: pet.notes ?? "",
            }}
          />
        </div>
      </section>
    </main>
  );
}
