import { redirect } from "next/navigation";

import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { ClinicInventory } from "@/components/clinic/clinic-inventory";

export const dynamic = "force-dynamic";

export default async function ClinicInventoryPage({
  params,
}: PageProps<"/clinica/[clinicId]/inventario">) {
  const { clinicId } = await params;
  const { data: session } = await auth.getSession();

  if (!session?.user) {
    redirect("/auth/sign-in");
  }

  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    redirect("/clinica");
  }

  return (
    <main className="page-shell">
      <ClinicInventory clinicId={clinicId} canManage={canManageCash(access.role)} />
    </main>
  );
}
