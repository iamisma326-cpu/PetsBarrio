import Link from "next/link";
import { redirect } from "next/navigation";

import { DashboardHeader } from "@/components/dashboard-header";
import { PetForm } from "@/components/pet-form";
import { auth } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function NewPetPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  return (
    <main className="min-h-screen">
      <DashboardHeader name={session.user.name || session.user.email} />
      <section className="page-shell max-w-3xl pb-16 pt-6 sm:pt-10">
        <Link className="text-sm font-medium text-green hover:underline" href="/dashboard">← Volver a mis mascotas</Link>
        <h1 className="section-title mt-5">Registrar mascota</h1>
        <p className="mt-2 text-sm leading-6 text-muted">Agrega los datos básicos para comenzar su pasaporte digital.</p>
        <div className="mt-6 max-w-xl"><PetForm /></div>
      </section>
    </main>
  );
}
