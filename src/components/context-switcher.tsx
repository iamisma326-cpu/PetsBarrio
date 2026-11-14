"use client";

import { Building2, ChevronDown, PawPrint, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export type ClinicOption = { clinicId: string; clinicName: string; role: string };

export type SwitcherVariant = "invite" | "menu";

/**
 * Decide qué mostrar en el header según el contexto del usuario.
 * - Tutor sin clínicas: solo una invitación (un menú de un solo ítem sería ruido).
 * - Cualquier otro caso: el menú de espacios.
 *
 * Un administrador de plataforma siempre ve el menú aunque no tenga clínicas:
 * si no, caería en la invitación y el acceso a `/admin` no aparecería en
 * ningún sitio, que es justo lo que dejaba el panel inalcanzable.
 */
export function resolveSwitcherVariant(
  mode: "tutor" | "clinic",
  clinics: ClinicOption[],
  esAdmin = false,
): SwitcherVariant {
  if (esAdmin) return "menu";
  return mode === "tutor" && clinics.length === 0 ? "invite" : "menu";
}

/**
 * Conmutador de contexto: una misma cuenta puede ser tutor y veterinario.
 * Muestra los espacios disponibles y permite saltar entre ambos sin salir.
 */
export function ContextSwitcher({
  mode,
  clinics,
  currentClinicId,
  esAdmin = false,
}: {
  mode: "tutor" | "clinic";
  clinics: ClinicOption[];
  currentClinicId?: string;
  esAdmin?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const hasClinics = clinics.length > 0;
  const current = clinics.find((clinic) => clinic.clinicId === currentClinicId);

  if (resolveSwitcherVariant(mode, clinics, esAdmin) === "invite") {
    return (
      <Link className="dashboard-header-button" href="/clinica">
        <Building2 size={15} aria-hidden="true" />
        <span className="hidden sm:inline">Modo clínica</span>
      </Link>
    );
  }

  return (
    <div className="context-switcher" ref={containerRef}>
      <button
        type="button"
        className="dashboard-header-button context-switcher-trigger"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
      >
        {mode === "tutor" ? (
          <PawPrint size={15} aria-hidden="true" />
        ) : (
          <Building2 size={15} aria-hidden="true" />
        )}
        <span className="hidden sm:inline">
          {mode === "tutor" ? "Modo tutor" : (current?.clinicName ?? "Clínica")}
        </span>
        <span className="sm:hidden">{mode === "tutor" ? "Tutor" : "Clínica"}</span>
        <ChevronDown size={13} aria-hidden="true" className={open ? "rotate-180" : undefined} />
      </button>

      {open ? (
        <div className="context-switcher-menu" role="menu">
          <p className="context-switcher-label">Tus espacios</p>

          <button
            type="button"
            role="menuitem"
            className={`context-switcher-item${mode === "tutor" ? " context-switcher-item-active" : ""}`}
            onClick={() => {
              setOpen(false);
              router.push("/dashboard");
            }}
          >
            <PawPrint size={15} aria-hidden="true" />
            <span>
              <span className="context-switcher-item-title">Mis mascotas</span>
              <span className="context-switcher-item-note">Pasaporte digital</span>
            </span>
          </button>

          {clinics.map((clinic) => {
            const isCurrent = mode === "clinic" && clinic.clinicId === currentClinicId;
            return (
              <button
                key={clinic.clinicId}
                type="button"
                role="menuitem"
                className={`context-switcher-item${isCurrent ? " context-switcher-item-active" : ""}`}
                onClick={() => {
                  setOpen(false);
                  router.push(`/clinica/${clinic.clinicId}`);
                }}
              >
                <Building2 size={15} aria-hidden="true" />
                <span className="min-w-0">
                  <span className="context-switcher-item-title block truncate">{clinic.clinicName}</span>
                  <span className="context-switcher-item-note">Panel de clínica</span>
                </span>
              </button>
            );
          })}

          {esAdmin ? (
            <Link
              className="context-switcher-item"
              role="menuitem"
              href="/admin"
              onClick={() => setOpen(false)}
            >
              <ShieldCheck size={15} aria-hidden="true" />
              <span className="min-w-0">
                <span className="context-switcher-item-title block truncate">
                  Administración
                </span>
                <span className="context-switcher-item-note">Panel de la plataforma</span>
              </span>
            </Link>
          ) : null}

          <Link className="context-switcher-footer" href="/clinica" onClick={() => setOpen(false)}>
            {hasClinics ? "Gestionar clínicas" : "Registrar una clínica"}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
