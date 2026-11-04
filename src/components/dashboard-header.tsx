"use client";

import Link from "next/link";
import { LogOut, MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/lib/auth/client";

export function DashboardHeader({ name }: { name: string }) {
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
    <header className="page-shell flex items-center justify-between gap-3 py-5">
      <Link href="/dashboard" className="brand-lockup" aria-label="VetBarrio, panel">
        <span className="brand-mark">V</span><span>VetBarrio</span>
      </Link>
      <div className="flex items-center gap-2 sm:gap-4">
        <Link className="button button-secondary min-h-11 px-3 sm:px-4" href="/dashboard/mensajes">
          <MessageCircle size={15} aria-hidden="true" />
          <span>Mensajes</span>
        </Link>
        <span className="hidden max-w-40 truncate text-sm text-muted sm:inline">{name}</span>
        <button className="button button-secondary min-h-11 px-3 sm:px-4" onClick={signOut} disabled={pending}>
          <LogOut size={15} aria-hidden="true" />
          <span className="hidden sm:inline">{pending ? "Saliendo…" : "Cerrar sesión"}</span>
          <span className="sm:hidden">Salir</span>
        </button>
      </div>
    </header>
  );
}
