import type { Metadata } from "next";
import Link from "next/link";
import { Check, MessageCircle, X } from "lucide-react";

import { PLANES, money } from "@/lib/platform/admin";
import { WHATSAPP_COMERCIAL_VISIBLE, whatsappUrl } from "@/lib/platform/whatsapp";
import { LandingFooter } from "@/components/landing-chrome";
import { LandingNav } from "@/components/landing-nav";

import "@/app/landing-petshope.css";
import "./para-clinicas.css";

export const metadata: Metadata = {
  title: "Software para clínicas veterinarias · VetBarrio",
  description:
    "Sistema de gestión para clínicas veterinarias en Perú: historia clínica, hospitalización, cirugías, laboratorio, caja, inventario y grooming. Solicita una demo.",
};

const COMPARATIVA: { feature: string; plan: [boolean, boolean, boolean] }[] = [
  { feature: "Historia clínica SOAP", plan: [true, true, true] },
  { feature: "Citas, triaje y sala de espera", plan: [true, true, true] },
  { feature: "Recetas y certificados imprimibles", plan: [true, true, true] },
  { feature: "Inventario con lotes y vencimientos", plan: [true, true, true] },
  { feature: "Caja diaria con arqueo", plan: [true, true, true] },
  { feature: "Hospitalización", plan: [false, true, true] },
  { feature: "Cirugías con protocolo anestésico", plan: [false, true, true] },
  { feature: "Laboratorio con adjuntos", plan: [false, true, true] },
  { feature: "Grooming y hotel con cupo", plan: [false, true, true] },
  { feature: "Portal del tutor", plan: [false, true, true] },
  { feature: "Enlaces compartibles de receta", plan: [false, true, true] },
  { feature: "Reportes de ingresos", plan: [false, true, true] },
  { feature: "Sedes múltiples", plan: [false, false, true] },
  { feature: "Usuarios ilimitados", plan: [false, false, true] },
  { feature: "Campañas y fidelización", plan: [false, false, true] },
];

export default function ParaClinicasPage() {
  const whatsappDirecto = whatsappUrl(
    "Hola, quiero información sobre el sistema para mi clínica veterinaria.",
  );

  return (
    <div className="ph-root pc-root">
      {/* Header y pie del landing: la página es parte del landing entero.
       * `solid` porque el hero de esta página es claro y el header transparente
       * del landing dejaría el logo blanco invisible sobre fondo claro. */}
      <LandingNav solid />

      {/* ── Portada ───────────────────────────────────────────────── */}
      <section className="pc-hero">
        <div className="pc-wrap">
          <span className="pc-eyebrow">Hecho en Perú para clínicas veterinarias</span>
          <h1>
            Deja el cuaderno. <em>Atiende como una clínica grande.</em>
          </h1>
          <p className="pc-hero-lead">
            Historia clínica, hospitalización, cirugías, laboratorio, caja e inventario en un
            solo sistema. Funciona desde la laptop del consultorio, sin instalar nada.
          </p>

          <div className="pc-hero-actions">
            <Link className="ph-btn ph-btn-primary" href="/contacto?tema=clinicas">
              Solicitar acceso
            </Link>
            <a
              className="ph-btn ph-btn-outline"
              href={whatsappDirecto}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={17} style={{ display: "inline", verticalAlign: "-2px" }} />{" "}
              Escribir a WhatsApp
            </a>
          </div>

          <div className="pc-stats">
            <div className="pc-stat">
              <strong>10 meses</strong>
              <span>Pagas al año, usas 12</span>
            </div>
            <div className="pc-stat">
              <strong>0</strong>
              <span>Instalaciones en tu PC</span>
            </div>
            <div className="pc-stat">
              <strong>100%</strong>
              <span>Datos peruanos, en Perú</span>
            </div>
            <div className="pc-stat">
              <strong>{WHATSAPP_COMERCIAL_VISIBLE}</strong>
              <span>Soporte por WhatsApp</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Planes ────────────────────────────────────────────────── */}
      <section className="pc-section pc-section-alt" id="planes">
        <div className="pc-wrap">
          <h2 className="pc-section-title">Un precio claro, sin sorpresas</h2>
          <p className="pc-section-sub">
            El plan anual equivale a pagar 10 meses: los otros 2 van de regalo. Sin
            permanencia y sin cobros por usuario adicional dentro de tu plan.
          </p>

          <div className="pc-plans">
            {PLANES.map((plan) => {
              const destacado = "destacado" in plan && plan.destacado;
              return (
                <article
                  key={plan.code}
                  className={`pc-plan${destacado ? " pc-plan-featured" : ""}`}
                >
                  {destacado ? <span className="pc-plan-flag">El más elegido</span> : null}

                  <h3 className="pc-plan-name">{plan.nombre}</h3>
                  <p className="pc-plan-para">{plan.para}</p>

                  <div className="pc-price">
                    <span className="pc-price-currency">S/</span>
                    <span className="pc-price-amount">
                      {plan.precioAnual.toLocaleString("es-PE")}
                    </span>
                    <span className="pc-price-period">/ año</span>
                  </div>
                  <p className="pc-price-monthly">
                    o {money(plan.precioMensual)} al mes
                  </p>

                  <span className="pc-plan-limit">{plan.limite}</span>

                  <ul className="pc-plan-list">
                    {plan.incluye.map((item) => (
                      <li key={item}>
                        <Check size={16} aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  <Link className="pc-plan-cta ph-btn ph-btn-primary" href="/contacto?tema=clinicas">
                    Solicitar este plan
                  </Link>
                </article>
              );
            })}
          </div>

          <p className="pc-nota">
            Precios en soles, no incluyen IGV. La instalación y la carga de tus datos
            actuales están incluidas en todos los planes.
          </p>
        </div>
      </section>

      {/* ── Comparativa ───────────────────────────────────────────── */}
      <section className="pc-section">
        <div className="pc-wrap">
          <h2 className="pc-section-title">Qué incluye cada plan</h2>
          <p className="pc-section-sub">
            Todos los planes cubren el día a día del consultorio. Lo que cambia es cuánto crece
            contigo.
          </p>

          <div className="pc-table-scroll">
            <table className="pc-table">
              <thead>
                <tr>
                  <th>Función</th>
                  {PLANES.map((p) => (
                    <th key={p.code}>{p.nombre}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARATIVA.map((row) => (
                  <tr key={row.feature}>
                    <td>{row.feature}</td>
                    {row.plan.map((tiene, i) => (
                      <td key={i}>
                        {tiene ? (
                          <span className="pc-yes" aria-label="Incluido">
                            <Check size={16} aria-hidden="true" />
                          </span>
                        ) : (
                          <span className="pc-no" aria-label="No incluido">
                            <X size={16} aria-hidden="true" />
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ── Llamado a contactar ───────────────────────────────────── */}
      <section className="pc-section pc-section-alt" id="solicitar">
        <div className="pc-wrap">
          <h2 className="pc-section-title">Solicita el acceso</h2>
          <p className="pc-section-sub">
            Las clínicas se incorporan con acompañamiento, así que revisamos cada solicitud
            antes de crear la cuenta. Cuéntanos cómo trabajan hoy y te proponemos el plan.
          </p>

          {/*
            El formulario vive en /contacto. Aquí solo se enlaza: tener dos
            formularios con los mismos campos obliga a mantener dos copias y
            deja al visitante sin saber cuál es el bueno.
          */}
          <div className="pc-hero-actions">
            <Link className="ph-btn ph-btn-primary" href="/contacto?tema=clinicas">
              Solicitar acceso
            </Link>
            <a
              className="ph-btn ph-btn-outline"
              href={whatsappUrl(
                "Hola, quiero información sobre el sistema para mi clínica veterinaria.",
              )}
              target="_blank"
              rel="noreferrer"
            >
              Escribir a WhatsApp
            </a>
          </div>
        </div>
      </section>

      {/* ── Preguntas ─────────────────────────────────────────────── */}
      <section className="pc-section">
        <div className="pc-wrap">
          <h2 className="pc-section-title">Preguntas frecuentes</h2>
          <p className="pc-section-sub">Lo que más nos preguntan los veterinarios.</p>

          <div className="pc-faq">
            <details>
              <summary>¿Mis datos actuales se pueden pasar al sistema?</summary>
              <p>
                Sí. Si tienes historias en papel o una hoja de cálculo, te ayudamos a
                importar tus pacientes y tutores durante la puesta en marcha, sin costo.
              </p>
            </details>
            <details>
              <summary>¿Funciona sin internet?</summary>
              <p>
                Necesita conexión para guardar y consultar historias. En un celular con datos
                funciona bien; si tu conexión se cae, no pierdes lo que ya estaba guardado.
              </p>
            </details>
            <details>
              <summary>¿Puedo cambiar de plan después?</summary>
              <p>
                Sí, en cualquier momento y sin penalidad. Si subes, pagas la diferencia;
                si bajas, el ajuste se aplica al siguiente ciclo.
              </p>
            </details>
            <details>
              <summary>¿Sirve para varias sedes?</summary>
              <p>
                El plan Red incluye manejo de sedes múltiples con inventario y caja
                independientes, y reportes consolidados.
              </p>
            </details>
            <details>
              <summary>¿Se puede facturar a nombre de la clínica?</summary>
              <p>
                Sí, emitimos comprobantes con tu RUC. Si necesitas factura electrónica
                integrada con SUNAT, escríbenos y te contamos el estado de esa integración.
              </p>
            </details>
          </div>
        </div>
      </section>

      {/* ── Cierre ────────────────────────────────────────────────── */}
      <section className="pc-section pc-section-alt">
        <div className="pc-wrap" style={{ textAlign: "center" }}>
          <h2 className="pc-section-title">¿Conversamos?</h2>
          <p className="pc-section-sub">
            Cuéntanos cuántos veterinarios atienden y cómo trabajan hoy. Te mostramos el
            sistema con tus propios casos.
          </p>
          <div className="pc-hero-actions">
            <Link className="ph-btn ph-btn-primary" href="/contacto?tema=clinicas">
              Solicitar acceso
            </Link>
            <Link className="ph-btn ph-btn-outline" href="/">
              Soy tutor de mascota
            </Link>
          </div>
        </div>
      </section>

      <LandingFooter />
    </div>
  );
}
