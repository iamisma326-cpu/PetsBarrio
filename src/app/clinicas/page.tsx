import { and, desc, eq, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";

import { DashboardHeader } from "@/components/dashboard-header";
import { ClinicDirectory } from "@/components/clinic/clinic-directory";
import { db } from "@/db/client";
import { pets } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { listUserClinics } from "@/lib/clinic/access";

export const dynamic = "force-dynamic";

export default async function ClinicDirectoryPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const userClinics = await listUserClinics(session.user.id);

  const myPets = await db
    .select({ id: pets.id, name: pets.name })
    .from(pets)
    .where(and(eq(pets.ownerId, session.user.id), isNull(pets.archivedAt)))
    .orderBy(desc(pets.createdAt));

  return (
    <main className="min-h-screen">
      <DashboardHeader
        name={session.user.name || session.user.email || "Tutor"}
        clinics={userClinics}
      />
      <section className="page-shell pb-16 pt-5 sm:pt-10">
        <div>
          <p className="eyebrow"><span className="eyebrow-dot" /> Directorio</p>
          <h1 className="section-title mt-3">Clínicas cerca de ti</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted sm:text-base">
            Solicita una cita y comparte el pasaporte de tu mascota sin papeles. La clínica verá sus
            vacunas y registrará la atención.
          </p>
        </div>
        <ClinicDirectory myPets={myPets} />
      </section>
    </main>
  );
}
