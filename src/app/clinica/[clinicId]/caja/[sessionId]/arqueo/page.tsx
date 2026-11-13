import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { ARQUEO_STATE_LABELS, arqueoState, limaLongDate, limaTime } from "@/lib/clinic/arqueo-format";
import { getArqueoData } from "@/lib/clinic/cash";

export const dynamic = "force-dynamic";

const money = (cents: number) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(cents / 100);

const METHOD_LABELS: Record<string, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  yape: "Yape",
  plin: "Plin",
  transferencia: "Transferencia",
};

/**
 * Arqueo de caja imprimible.
 *
 * Es el único momento donde el dueño necesita papel: un cierre de turno se
 * firma y se guarda en una carpeta. Todo lo que va aquí se recalcula al
 * abrir la página, no se lee de valores guardados, para que el papel
 * coincida con lo que hay hoy en la base.
 */
export default async function ArqueoPage({
  params,
}: PageProps<"/clinica/[clinicId]/caja/[sessionId]/arqueo">) {
  const { clinicId, sessionId } = await params;
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");

  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) redirect("/clinica");
  if (!canManageCash(access.role)) redirect(`/clinica/${clinicId}/caja`);

  const data = await getArqueoData(clinicId, sessionId);
  if (!data) notFound();

  const { session: turn, summary, movements, expenseGroups } = data;
  const state = arqueoState(turn.differenceCents);

  const stateColor =
    state === "cuadrado"
      ? "#1e8449"
      : state === "redondeo"
        ? "#b45309"
        : state === "sin_cerrar"
          ? "#6c7a89"
          : "#b91c1c";

  return (
    <main className="prescription-page min-h-screen bg-[#f4f8f5] py-6">
      <div className="mx-auto max-w-[820px] px-4">
        <div className="prescription-toolbar mb-4 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/clinica/${clinicId}/caja`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1e8449] hover:underline"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Volver a caja
          </Link>
          <p className="text-xs text-muted">
            Usa Ctrl+P (o ⌘P) para imprimir. Para PDF, elige &quot;Guardar como PDF&quot;.
          </p>
        </div>

        <article className="prescription-print rounded-xl bg-white p-8 shadow-sm">
          {/* Encabezado */}
          <header className="flex items-start justify-between gap-6 border-b-2 border-[#27ae60] pb-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-[#1e8449]">
                Arqueo de caja
              </p>
              <h1 className="mt-1 text-2xl font-bold text-ink">{access.clinicName}</h1>
              <p className="mt-1 text-sm text-muted">
                Turno del {limaLongDate(turn.openedAt)}
              </p>
            </div>
            <div className="text-right text-sm">
              <p className="font-semibold">
                {limaTime(turn.openedAt)}
                {turn.closedAt ? ` — ${limaTime(turn.closedAt)}` : " — abierto"}
              </p>
              <p className="mt-1 text-xs text-muted">
                {turn.closedAt ? "Turno cerrado" : "Turno aún abierto"}
              </p>
            </div>
          </header>

          {/* Resultado del arqueo */}
          <section className="mt-6">
            <div
              className="flex items-center justify-between rounded-lg px-4 py-3"
              style={{ backgroundColor: `${stateColor}12`, border: `1px solid ${stateColor}40` }}
            >
              <div>
                <p className="text-xs uppercase tracking-wide text-muted">Resultado</p>
                <p className="mt-0.5 text-lg font-bold" style={{ color: stateColor }}>
                  {ARQUEO_STATE_LABELS[state]}
                </p>
              </div>
              {turn.differenceCents !== null ? (
                <p className="text-2xl font-bold tabular-nums" style={{ color: stateColor }}>
                  {turn.differenceCents > 0 ? "+" : ""}
                  {money(turn.differenceCents)}
                </p>
              ) : (
                <p className="text-sm text-muted">Sin contar todavía</p>
              )}
            </div>
          </section>

          {/* Cuadre */}
          <section className="mt-6">
            <h2 className="text-sm font-bold uppercase tracking-wide text-ink">Cuadre del cajón</h2>
            <table className="mt-3 w-full text-sm">
              <tbody>
                <tr className="border-b border-[#eef8f2]">
                  <td className="py-2 text-muted">Fondo inicial</td>
                  <td className="py-2 text-right tabular-nums">{money(summary.openingCents)}</td>
                </tr>
                <tr className="border-b border-[#eef8f2]">
                  <td className="py-2 text-muted">
                    Cobros en efectivo
                    <span className="ml-1 text-xs">({summary.cobroCount} comprobantes)</span>
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    + {money(summary.cashIncomeCents)}
                  </td>
                </tr>
                <tr className="border-b border-[#eef8f2]">
                  <td className="py-2 text-muted">
                    Egresos pagados en efectivo
                    <span className="ml-1 text-xs">({summary.egresoCount} movimientos)</span>
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    − {money(summary.cashExpenseCents)}
                  </td>
                </tr>
                <tr className="border-b-2 border-[#27ae60]">
                  <td className="py-2.5 font-semibold">Debería haber en el cajón</td>
                  <td className="py-2.5 text-right font-semibold tabular-nums">
                    {money(summary.expectedCents)}
                  </td>
                </tr>
                <tr className="border-b border-[#eef8f2]">
                  <td className="py-2 text-muted">Contado por el cajero</td>
                  <td className="py-2 text-right tabular-nums">
                    {summary.countedCents === null ? "—" : money(summary.countedCents)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 font-semibold">Diferencia</td>
                  <td className="py-2.5 text-right font-semibold tabular-nums" style={{ color: stateColor }}>
                    {summary.differenceCents === null
                      ? "—"
                      : `${summary.differenceCents > 0 ? "+" : ""}${money(summary.differenceCents)}`}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* Otros medios de pago: no tocan el cajón pero son ingreso del turno */}
          {Object.keys(summary.byMethod).some((method) => method !== "efectivo") ? (
            <section className="mt-6">
              <h2 className="text-sm font-bold uppercase tracking-wide text-ink">
                Otros medios de pago
              </h2>
              <p className="mt-1 text-xs text-muted">
                Se registraron en el turno pero no entran al cajón físico.
              </p>
              <table className="mt-2 w-full text-sm">
                <tbody>
                  {Object.entries(summary.byMethod)
                    .filter(([method]) => method !== "efectivo")
                    .map(([method, cents]) => (
                      <tr key={method} className="border-b border-[#eef8f2]">
                        <td className="py-1.5 text-muted">{METHOD_LABELS[method] ?? method}</td>
                        <td className="py-1.5 text-right tabular-nums">{money(cents)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </section>
          ) : null}

          {/* Egresos por motivo */}
          {expenseGroups.length > 0 ? (
            <section className="mt-6">
              <h2 className="text-sm font-bold uppercase tracking-wide text-ink">
                Egresos por motivo
              </h2>
              <table className="mt-2 w-full text-sm">
                <tbody>
                  {expenseGroups.map((group) => (
                    <tr key={group.reason} className="border-b border-[#eef8f2]">
                      <td className="py-1.5 text-muted">
                        {group.label}
                        <span className="ml-1 text-xs">({group.count})</span>
                      </td>
                      <td className="py-1.5 text-right tabular-nums">{money(group.totalCents)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td className="py-2 font-semibold">Total egresos</td>
                    <td className="py-2 text-right font-semibold tabular-nums">
                      {money(summary.cashExpenseCents + summary.otherExpenseCents)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>
          ) : null}

          {/* Detalle de movimientos */}
          <section className="mt-6">
            <h2 className="text-sm font-bold uppercase tracking-wide text-ink">
              Movimientos del turno
            </h2>
            {movements.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No hubo movimientos en este turno.</p>
            ) : (
              <table className="prescription-table mt-2 w-full text-sm">
                <thead>
                  <tr className="border-b border-[#d9ece1] text-left text-xs uppercase tracking-wide text-muted">
                    <th className="py-1.5 pr-2">Hora</th>
                    <th className="py-1.5 pr-2">Tipo</th>
                    <th className="py-1.5 pr-2">Documento</th>
                    <th className="py-1.5 pr-2">Detalle</th>
                    <th className="py-1.5 pr-2">Medio</th>
                    <th className="py-1.5 text-right">Monto</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map((movement, index) => (
                    <tr key={`${movement.reference}-${index}`} className="border-b border-[#f4f8f5]">
                      <td className="py-1.5 pr-2 tabular-nums">{movement.time}</td>
                      <td className="py-1.5 pr-2">
                        <span
                          className="text-xs font-medium"
                          style={{ color: movement.kind === "cobro" ? "#1e8449" : "#b45309" }}
                        >
                          {movement.kind === "cobro" ? "Cobro" : "Egreso"}
                        </span>
                      </td>
                      <td className="py-1.5 pr-2">{movement.reference}</td>
                      <td className="py-1.5 pr-2">{movement.description}</td>
                      <td className="py-1.5 pr-2 text-muted">
                        {METHOD_LABELS[movement.paymentMethod] ?? movement.paymentMethod}
                      </td>
                      <td className="py-1.5 text-right tabular-nums">
                        {movement.kind === "cobro" ? "" : "−"}
                        {money(movement.amountCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {/* Notas */}
          {turn.notes ? (
            <section className="mt-6">
              <h2 className="text-sm font-bold uppercase tracking-wide text-ink">
                Observaciones
              </h2>
              <p className="mt-1 whitespace-pre-line text-sm leading-6">{turn.notes}</p>
            </section>
          ) : null}

          {/* Firmas */}
          <section className="mt-10 grid grid-cols-2 gap-10">
            <div>
              <div className="border-t border-[#6c7a89]" />
              <p className="mt-1.5 text-sm font-medium">
                {turn.closedByName ?? turn.openedByName ?? "Responsable de caja"}
              </p>
              <p className="text-xs text-muted">Cajero que cierra el turno</p>
            </div>
            <div>
              <div className="border-t border-[#6c7a89]" />
              <p className="mt-1.5 text-sm font-medium">Administración</p>
              <p className="text-xs text-muted">Revisado y conforme</p>
            </div>
          </section>

          <footer className="mt-8 border-t border-[#eef8f2] pt-3 text-[11px] text-muted">
            <p>
              Documento generado por VetBarrio · {limaLongDate(new Date())} a las{" "}
              {limaTime(new Date())}
            </p>
            <p className="mt-1">
              Este arqueo es un comprobante interno de control. No reemplaza a la boleta ni a la
              factura electrónica.
            </p>
          </footer>
        </article>

        <div className="prescription-toolbar mt-4 flex justify-end">
          <Link
            href={`/clinica/${clinicId}/caja`}
            className="btn-primary inline-flex items-center gap-1.5"
          >
            <Printer size={15} aria-hidden="true" />
            Imprimir (Ctrl+P)
          </Link>
        </div>
      </div>
    </main>
  );
}
