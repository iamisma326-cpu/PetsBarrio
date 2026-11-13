import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Clock,
  FileText,
  Lock,
  Package,
  PawPrint,
  Receipt,
  Stethoscope,
} from "lucide-react";

import { LandingFooter, LandingHeader } from "@/components/landing-chrome";

export const metadata: Metadata = {
  title: "Probar el demo · VetBarrio",
  description:
    "Accede a una cuenta de demostración del pasaporte digital y del panel de clínica veterinaria de VetBarrio.",
};

const accounts = [
  {
    icon: Building2,
    title: "Panel de clínica",
    email: "vet@demo.vetbarrio.pe",
    password: "VetBarrio2026!",
    note: "Veterinaria Huellitas (San Borja). Agenda con citas pendientes, pacientes con historia clínica, inventario con alertas, recetas imprimibles y caja del día.",
    href: "/auth/sign-in",
    cta: "Entrar como veterinaria",
  },
  {
    icon: PawPrint,
    title: "Cuenta de tutor",
    email: "tutor@demo.vetbarrio.pe",
    password: "VetBarrio2026!",
    note: "Rocky y Luna. Pasaporte digital, vacunas y solicitud de citas a clínicas del directorio.",
    href: "/auth/sign-in",
    cta: "Entrar como tutor",
  },
];

export default function DemoPage() {
  return (
    <>
      <LandingHeader />
      <main className="landing-shell pb-44 pt-16">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Demostración</p>
        <h1 className="mt-2 max-w-2xl text-3xl font-bold text-ink sm:text-4xl">
          Prueba VetBarrio con datos reales
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
          Estas cuentas son de demostración y contienen datos de ejemplo. Puedes iniciar sesión,
          navegar entre el pasaporte del tutor y el panel de la clínica, y probar el flujo completo
          de una cita.
        </p>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {accounts.map((account) => {
            const Icon = account.icon;
            return (
              <article key={account.email} className="form-card">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-[#e8f8ee] text-[#27ae60]">
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <h2 className="text-lg font-bold text-ink">{account.title}</h2>
                </div>

                <dl className="mt-5 space-y-2 text-sm">
                  <div className="flex items-baseline gap-2">
                    <dt className="w-20 shrink-0 text-xs font-semibold uppercase tracking-wide text-muted">
                      Correo
                    </dt>
                    <dd className="font-mono text-[13px] text-ink">{account.email}</dd>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <dt className="w-20 shrink-0 text-xs font-semibold uppercase tracking-wide text-muted">
                      Clave
                    </dt>
                    <dd className="font-mono text-[13px] text-ink">{account.password}</dd>
                  </div>
                </dl>

                <p className="mt-4 text-sm leading-relaxed text-muted">{account.note}</p>

                <Link href={account.href} className="button button-primary mt-5 w-full justify-center">
                  {account.cta} <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </article>
            );
          })}
        </div>

        {/* Qué probar: guía rápida para quien abre el demo por primera vez. */}
        <h2 className="mt-10 text-xl font-bold text-ink">Qué puedes probar</h2>
        <p className="mt-1 text-sm text-muted">
          Recorre el flujo completo de una clínica, desde que llega el paciente hasta que se
          entrega la receta impresa.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {[
            {
              icon: Stethoscope,
              title: "Registrar una atención",
              body: "En Pacientes, abre la ficha de Rocky y agrega una consulta con diagnóstico y tratamiento.",
            },
            {
              icon: FileText,
              title: "Emitir una receta",
              body: "Desde la ficha, emite una receta con varios medicamentos e imprímela con sello y rúbrica.",
            },
            {
              icon: Package,
              title: "Ver el inventario",
              body: "En Inventario hay vacunas por vencer y un producto agotado: las alertas se calculan solas.",
            },
            {
              icon: Receipt,
              title: "Cobrar con comprobante",
              body: "En Caja, cobra varios servicios en una sola boleta y mira cómo baja el stock. También puedes emitir una boleta como pendiente y cobrarla después.",
            },
            {
              icon: Clock,
              title: "Compartir la boleta por WhatsApp",
              body: "En la lista de cobros, «WhatsApp» genera un enlace público de 30 días. El tutor lo abre sin cuenta y el PDF se descarga solo.",
            },
            {
              icon: Clock,
              title: "Cerrar y arquear la caja",
              body: "Al cerrar el turno el sistema compara lo contado con lo esperado y muestra la diferencia.",
            },
            {
              icon: PawPrint,
              title: "Probar como tutor",
              body: "Con la cuenta de tutor, revisa el pasaporte de Rocky y solicita una cita a una clínica.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="form-card">
                <div className="flex items-center gap-2.5">
                  <span className="grid size-8 place-items-center rounded-lg bg-[#e8f8ee] text-[#27ae60]">
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  <h3 className="font-semibold text-ink">{item.title}</h3>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted">{item.body}</p>
              </div>
            );
          })}
        </div>

        <div className="form-card mt-6 flex flex-wrap items-center gap-3">
          <Lock size={17} className="text-[#27ae60]" aria-hidden="true" />
          <p className="flex-1 text-sm text-muted">
            Las cuentas son de solo demostración. No ingreses datos personales ni información real
            de mascotas en ellas.
          </p>
          <Link href="/clinicas" className="button button-secondary">
            Ver directorio de clínicas
          </Link>
        </div>
      </main>
      <LandingFooter />
    </>
  );
}
