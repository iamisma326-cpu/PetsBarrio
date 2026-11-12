import Link from "next/link";
import { redirect } from "next/navigation";

import { DashboardHeader } from "@/components/dashboard-header";
import { PetForm } from "@/components/pet-form";
import { db } from "@/db/client";
import { petBreeds, species } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { listUserClinics } from "@/lib/clinic/access";

export const dynamic = "force-dynamic";

export default async function NewPetPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const userClinics = await listUserClinics(session.user.id);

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
        <Link className="text-sm font-medium text-green hover:underline" href="/dashboard">← Volver a mis mascotas</Link>
        <h1 className="section-title mt-5">Registrar mascota</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          Completa su ficha para que el pasaporte digital reúna identificación, edad y datos de salud.
        </p>
        <div className="mt-6 max-w-xl"><PetForm species={speciesOptions} breeds={breeds} /></div>
      </section>
    </main>
  );
}
