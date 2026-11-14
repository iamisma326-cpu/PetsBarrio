"use client";

import Link from "next/link";
import { LogOut, MessageCircle, PawPrint } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ContextSwitcher, type ClinicOption } from "@/components/context-switcher";
import { authClient } from "@/lib/auth/client";

export function DashboardHeader({
  name,
  clinics = [],
  esAdmin = false,
}: {
  name: string;
  clinics?: ClinicOption[];
  esAdmin?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    try {
      await authClient.signOut();
      router.replace("/auth/sign-in");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <header className="dashboard-header">
      <div className="landing-shell dashboard-nav">
        <Link href="/dashboard" className="landing-brand" aria-label="VetBarrio, panel">
          <span className="landing-brand-mark">
            <PawPrint size={19} strokeWidth={2.3} aria-hidden="true" />
          </span>
          <span>VetBarrio</span>
        </Link>
        <div className="dashboard-header-actions">
          <span className="dashboard-user-name">{name}</span>
          <ContextSwitcher mode="tutor" clinics={clinics} esAdmin={esAdmin} />
          <Link className="dashboard-header-button" href="/dashboard/mensajes" aria-label="Mensajes">
            <MessageCircle size={15} aria-hidden="true" />
            <span className="hidden sm:inline">Mensajes</span>
          </Link>
          <button
            className="dashboard-header-button"
            onClick={signOut}
            disabled={pending}
            aria-label={pending ? "Cerrando sesión" : "Cerrar sesión"}
          >
            <LogOut size={15} aria-hidden="true" />
            <span className="dashboard-logout-label">{pending ? "Saliendo…" : "Cerrar sesión"}</span>
            <span className="dashboard-logout-short">{pending ? "Saliendo…" : "Salir"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
