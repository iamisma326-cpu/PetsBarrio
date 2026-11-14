import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, Inbox, LayoutDashboard, Users } from "lucide-react";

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

        <nav className="ad-nav">
          <Link className="ad-nav-link" href="/admin">
            <LayoutDashboard size={17} aria-hidden="true" />
            Resumen
          </Link>
          <Link className="ad-nav-link" href="/admin/solicitudes">
            <Inbox size={17} aria-hidden="true" />
            Solicitudes
            {nuevas > 0 ? <span className="ad-badge">{nuevas}</span> : null}
          </Link>
          <Link className="ad-nav-link" href="/admin/clinicas">
            <Building2 size={17} aria-hidden="true" />
            Clínicas
          </Link>
          <Link className="ad-nav-link" href="/admin/usuarios">
            <Users size={17} aria-hidden="true" />
            Usuarios
          </Link>
        </nav>

        <div className="ad-sidebar-foot">
          <p className="ad-user">{admin.email}</p>
          <AdminSignOut />
        </div>
      </aside>

      <main className="ad-main">{children}</main>
    </div>
  );
}
