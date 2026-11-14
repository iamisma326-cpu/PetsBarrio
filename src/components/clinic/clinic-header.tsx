"use client";

import { Building2, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { ContextSwitcher, type ClinicOption } from "@/components/context-switcher";
import { authClient } from "@/lib/auth/client";
import { canManageCash } from "@/lib/clinic/roles";

type Tab = { segment: string; label: string; adminOnly?: boolean };

const TABS: Tab[] = [
  { segment: "", label: "Resumen" },
  // Sala va antes de Citas: en recepción es la pantalla que se deja abierta
  // todo el día, mientras que Citas se usa para agendar.
  { segment: "/sala", label: "Sala" },
  { segment: "/citas", label: "Citas" },
  { segment: "/pacientes", label: "Pacientes" },
  // Propietarios va justo después de Pacientes: es el mismo dato visto al
  // revés (el tutor y sus mascotas) y se consulta cuando hay que corregir un
  // teléfono o cobrar a alguien.
  { segment: "/propietarios", label: "Propietarios" },
  // Vacunas va junto a Pacientes: es trabajo clínico del día (a quién le
  // toca el refuerzo), no administración del negocio.
  { segment: "/vacunas", label: "Vacunas" },
  // Los planes preventivos van junto a Vacunas: los tres son el mismo tipo de
  // trabajo recurrente y se buscan en el mismo momento.
  { segment: "/preventivos", label: "Preventivos" },
  // Triaje va antes de Pacientes: es el primer contacto del día con el
  // paciente y se usa antes de abrir la ficha.
  { segment: "/triaje", label: "Triaje" },
  // Laboratorio va junto a Vacunas: también es trabajo clínico de seguimiento
  // (qué falta por volver), no administración.
  { segment: "/laboratorio", label: "Laboratorio" },
  // Hospitalización va tras Laboratorio: es el otro trabajo que no se cierra
  // en la consulta, el que hay que revisar en el turno.
  { segment: "/hospitalizacion", label: "Hospitalización" },
  // Cirugías va tras Hospitalización: es el otro trabajo de quirófano y se
  // consulta por día, no por paciente.
  { segment: "/cirugias", label: "Cirugías" },
  { segment: "/inventario", label: "Inventario" },
  // Operaciones va antes de Caja: grooming y hotel se cobran en caja, así que
  // se registran primero y se cobran después.
  { segment: "/operaciones", label: "Operaciones" },
  { segment: "/caja", label: "Caja" },
  // Reportes va después de Caja: es el análisis de lo que se cobró. Solo la
  // administración los ve, porque son las cifras del negocio.
  { segment: "/reportes", label: "Reportes", adminOnly: true },
  { segment: "/ajustes", label: "Ajustes" },
];

const ROLE_LABELS: Record<string, string> = {
  owner: "Dueño",
  vet: "Veterinario",
  assistant: "Asistente",
  reception: "Recepción",
};

export function ClinicHeader({
  clinicId,
  clinicName,
  role,
  clinics = [],
  esAdmin = false,
}: {
  clinicId: string;
  clinicName: string;
  role: string;
  clinics?: ClinicOption[];
  esAdmin?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const base = `/clinica/${clinicId}`;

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
      <div className="landing-shell">
        <div className="dashboard-nav">
          <Link href={base} className="landing-brand" aria-label={`${clinicName}, panel de clínica`}>
            <span className="landing-brand-mark">
              <Building2 size={19} strokeWidth={2.3} aria-hidden="true" />
            </span>
            <span className="max-w-[180px] truncate">{clinicName}</span>
          </Link>
          <div className="dashboard-header-actions">
            <span className="hidden text-xs text-muted sm:inline">{ROLE_LABELS[role] ?? role}</span>
            <ContextSwitcher
              mode="clinic"
              clinics={clinics}
              currentClinicId={clinicId}
              esAdmin={esAdmin}
            />
            <button
              className="dashboard-header-button"
              onClick={signOut}
              disabled={pending}
              aria-label={pending ? "Cerrando sesión" : "Cerrar sesión"}
            >
              <LogOut size={15} aria-hidden="true" />
              <span className="hidden sm:inline">{pending ? "Saliendo…" : "Salir"}</span>
            </button>
          </div>
        </div>

        <nav className="clinic-tabs" aria-label="Secciones de la clínica">
          {TABS.filter((tab) => !tab.adminOnly || canManageCash(role)).map((tab) => {
            const href = `${base}${tab.segment}`;
            const active = tab.segment === "" ? pathname === base : pathname.startsWith(href);
            return (
              <Link
                key={tab.segment || "resumen"}
                href={href}
                className={`clinic-tab${active ? " clinic-tab-active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
