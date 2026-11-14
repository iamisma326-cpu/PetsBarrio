"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, Inbox, LayoutDashboard, Users } from "lucide-react";

/**
 * Navegación del panel de administración.
 *
 * El layout es un server component y no conoce la ruta actual, así que el
 * estado activo se resuelve aquí con `usePathname`. Los ítems son fijos: el
 * panel tiene exactamente estas cuatro secciones.
 */
export type AdminNavItem = {
  href: string;
  label: string;
  icon: "resumen" | "solicitudes" | "clinicas" | "usuarios";
  badge?: number;
};

/**
 * ¿Está activa esta sección?
 *
 * Coincidencia exacta y no por prefijo: `/admin/usuarios` no debe marcar
 * "Resumen" (`/admin`) como activo, y con cuatro secciones fijas la
 * igualdad exacta es suficiente.
 */
export function esRutaActiva(pathname: string | null, href: string): boolean {
  return pathname === href;
}

const ICONOS = {
  resumen: LayoutDashboard,
  solicitudes: Inbox,
  clinicas: Building2,
  usuarios: Users,
} as const;

export function AdminNav({ items }: { items: AdminNavItem[] }) {
  const pathname = usePathname();

  return (
    <nav className="ad-nav" aria-label="Secciones del panel">
      {items.map((item) => {
        const Icono = ICONOS[item.icon];
        const activa = esRutaActiva(pathname, item.href);
        return (
          <Link
            key={item.href}
            className={`ad-nav-link${activa ? " ad-nav-link-active" : ""}`}
            href={item.href}
            aria-current={activa ? "page" : undefined}
          >
            <Icono size={17} aria-hidden="true" />
            {item.label}
            {item.badge && item.badge > 0 ? (
              <span className="ad-badge">{item.badge}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
