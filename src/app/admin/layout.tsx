import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AdminNav } from "@/components/platform/admin-nav";
import { AdminSignOut } from "@/components/platform/admin-sign-out";
import { auth } from "@/lib/auth/server";
import { contarSolicitudesNuevas, esAdminActual } from "@/lib/platform/admin-server";

import "./admin.css";

export const metadata: Metadata = {
  title: "Administración · VetBarrio",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const admin = await esAdminActual();
  // No se usa `notFound()`: un 404 haría pensar que la ruta no existe. Un
  // redirect al inicio deja claro que la sesión es válida pero no autorizada.
  if (!admin.ok) redirect("/");

  const nuevas = await contarSolicitudesNuevas();

  return (
    <div className="ad-root">
      <aside className="ad-sidebar">
        <div className="ad-brand">
          <span className="ad-brand-mark">VB</span>
          <div>
            <strong>VetBarrio</strong>
            <span>Administración</span>
          </div>
        </div>

        <AdminNav
          items={[
            { href: "/admin", label: "Resumen", icon: "resumen" },
            { href: "/admin/solicitudes", label: "Solicitudes", icon: "solicitudes", badge: nuevas },
            { href: "/admin/clinicas", label: "Clínicas", icon: "clinicas" },
            { href: "/admin/usuarios", label: "Usuarios", icon: "usuarios" },
          ]}
        />

        <div className="ad-sidebar-foot">
          <p className="ad-user">{admin.email}</p>
          <AdminSignOut />
        </div>
      </aside>

      <main className="ad-main">{children}</main>
    </div>
  );
}
