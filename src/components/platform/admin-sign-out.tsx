"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";

import { authClient } from "@/lib/auth/client";

/** Cierre de sesión del panel. Neon Auth lo resuelve en el navegador. */
export function AdminSignOut() {
  const router = useRouter();
  const [saliendo, setSaliendo] = useState(false);

  return (
    <button
      type="button"
      className="ad-nav-link ad-signout"
      disabled={saliendo}
      onClick={async () => {
        setSaliendo(true);
        try {
          await authClient.signOut();
          router.push("/");
          router.refresh();
        } catch {
          setSaliendo(false);
        }
      }}
    >
      <LogOut size={17} aria-hidden="true" />
      {saliendo ? "Saliendo…" : "Salir"}
    </button>
  );
}
