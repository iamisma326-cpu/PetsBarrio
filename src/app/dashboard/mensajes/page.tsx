import { redirect } from "next/navigation";

import { DashboardHeader } from "@/components/dashboard-header";
import { LostFoundInbox } from "@/components/lost-found-inbox";
import { auth } from "@/lib/auth/server";
import { listUserClinics } from "@/lib/clinic/access";

export const dynamic = "force-dynamic";

export default async function LostFoundMessagesPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const userClinics = await listUserClinics(session.user.id);

  return (
    <main className="min-h-screen">
      <DashboardHeader
        name={session.user.name || session.user.email || "Tutor"}
        clinics={userClinics}
      />
      <section className="page-shell pb-16 pt-5 sm:pt-8">
        <div className="mb-6">
          <p className="eyebrow"><span className="eyebrow-dot" /> Apoyo entre vecinos</p>
          <h1 className="section-title mt-3">Mensajes sobre mascotas.</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            Coordina en privado con la persona que te contactó. No se muestran teléfonos ni direcciones en los avisos.
          </p>
        </div>
        <LostFoundInbox userName={session.user.name || "Tú"} />
      </section>
    </main>
  );
}
