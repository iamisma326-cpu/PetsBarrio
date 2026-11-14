import type { Metadata } from "next";
import { Clock, Mail, MapPin, MessageCircle } from "lucide-react";

import { LandingContactForm } from "@/components/landing-contact-form";
import { LandingFooter, LandingHeader } from "@/components/landing-chrome";
import { ScrollReveal } from "@/components/scroll-reveal";
import { WHATSAPP_COMERCIAL_VISIBLE, whatsappUrl } from "@/lib/platform/whatsapp";

export const metadata: Metadata = {
  title: "Contacto · VetBarrio",
  description:
    "Escríbenos por WhatsApp o correo. Respondemos dudas sobre el pasaporte digital de tu mascota y sobre el sistema para clínicas veterinarias.",
};

/**
 * Página de contacto.
 *
 * Existe aparte de la landing porque hay dos públicos con preguntas muy
 * distintas —tutores y clínicas— y un formulario incrustado en medio de una
 * página larga se pierde. Aquí es el único contenido.
 */
export default async function ContactoPage({
  searchParams,
}: {
  searchParams: Promise<{ tema?: string }>;
}) {
  // Quien llega desde /para-clinicas ya dijo que es una clínica: se le
  // preselecciona ese tema para no preguntarle otra vez lo que acaba de elegir.
  const { tema } = await searchParams;
  const temaInicial = tema === "clinicas" ? "clinicas" : undefined;

  return (
    <div className="ph-root">
      <LandingHeader />

      <main>
        <section className="ph-section ph-contact" id="contacto">
          <div className="ph-container">
            <div className="ph-section-header reveal-on-scroll">
              <span className="ph-section-badge">
                <MessageCircle size={14} aria-hidden="true" /> Contacto
              </span>
              <h2 className="ph-section-title">¿Tienes alguna pregunta?</h2>
              <p className="ph-section-description">
                Escríbenos y te respondemos por WhatsApp. Si prefieres el correo, también
                funciona.
              </p>
            </div>

            <div className="ph-contact-grid">
              <div className="ph-contact-info reveal-on-scroll">
                <a
                  className="ph-contact-card"
                  href={whatsappUrl("Hola, tengo una consulta sobre VetBarrio.")}
                  target="_blank"
                  rel="noreferrer"
                >
                  <div className="ph-contact-icon">
                    <MessageCircle size={24} aria-hidden="true" />
                  </div>
                  <div className="ph-contact-details">
                    <h4>WhatsApp</h4>
                    <p>{WHATSAPP_COMERCIAL_VISIBLE}</p>
                  </div>
                </a>

                <div className="ph-contact-card">
                  <div className="ph-contact-icon">
                    <Mail size={24} aria-hidden="true" />
                  </div>
                  <div className="ph-contact-details">
                    <h4>Email</h4>
                    <p>
                      <a href="mailto:hola@vetbarrio.pe">hola@vetbarrio.pe</a>
                    </p>
                  </div>
                </div>

                <div className="ph-contact-card">
                  <div className="ph-contact-icon">
                    <MapPin size={24} aria-hidden="true" />
                  </div>
                  <div className="ph-contact-details">
                    <h4>Ubicación</h4>
                    <p>Lima, Perú</p>
                  </div>
                </div>

                <div className="ph-contact-card">
                  <div className="ph-contact-icon">
                    <Clock size={24} aria-hidden="true" />
                  </div>
                  <div className="ph-contact-details">
                    <h4>Horario de respuesta</h4>
                    <p>Lun - Sáb: 8:00 - 20:00</p>
                  </div>
                </div>
              </div>

              <div className="ph-contact-form-wrapper reveal-on-scroll reveal-delay-1">
                <LandingContactForm temaInicial={temaInicial} />
              </div>
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />
      <ScrollReveal />
    </div>
  );
}
