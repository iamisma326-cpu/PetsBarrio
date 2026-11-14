"use client";

import { useState } from "react";
import { CheckCircle2, MessageCircle } from "lucide-react";

import {
  WHATSAPP_COMERCIAL_VISIBLE,
  whatsappUrl,
} from "@/lib/platform/whatsapp";

const TEMAS: Record<string, string> = {
  pasaporte: "Pasaporte digital",
  vacunas: "Vacunas y cuidados",
  qr: "Compartir por QR",
  perdidas: "Mascotas perdidas",
  clinicas: "Quiero el sistema para mi clínica",
  otro: "Otro",
};

/**
 * Formulario de contacto de la landing.
 *
 * No guarda nada en la base: abre WhatsApp con el mensaje ya escrito. Antes
 * solo mostraba "¡Mensaje enviado!" sin enviar nada, así que quien escribía
 * desde la web se quedaba sin respuesta y sin saberlo.
 */
export function LandingContactForm({
  temaInicial,
}: {
  /**
   * Tema ya elegido por el camino de llegada, para no volver a preguntarlo.
   * Lo usa /para-clinicas, donde quien escribe ya dijo que es una clínica.
   */
  temaInicial?: string;
} = {}) {
  const [listo, setListo] = useState(false);
  const [urlWhatsapp, setUrlWhatsapp] = useState<string | null>(null);

  if (listo) {
    return (
      <div className="ph-form-success" role="status">
        <CheckCircle2 size={56} aria-hidden="true" />
        <h3 className="ph-service-title">¡Ya casi está!</h3>
        <p className="ph-service-description">
          Abrimos WhatsApp con tu mensaje ya escrito. Solo pulsa enviar en el chat y te
          respondemos por ahí.
        </p>
        {urlWhatsapp ? (
          <a className="ph-btn ph-btn-primary" href={urlWhatsapp} target="_blank" rel="noreferrer">
            <MessageCircle size={17} aria-hidden="true" />
            Abrir WhatsApp
          </a>
        ) : null}
      </div>
    );
  }

  return (
    <form
      className="ph-contact-form"
      onSubmit={(event) => {
        event.preventDefault();
        const fd = new FormData(event.currentTarget);

        const nombre = String(fd.get("name") ?? "").trim();
        const email = String(fd.get("email") ?? "").trim();
        const telefono = String(fd.get("phone") ?? "").trim();
        const tema = String(fd.get("topic") ?? "").trim();
        const mensaje = String(fd.get("message") ?? "").trim();

        const lineas = [
          "Hola, les escribo desde la web de VetBarrio.",
          "",
          `Nombre: ${nombre}`,
        ];
        if (email) lineas.push(`Correo: ${email}`);
        if (telefono) lineas.push(`Teléfono: ${telefono}`);
        if (tema) lineas.push(`Tema: ${TEMAS[tema] ?? tema}`);
        if (mensaje) lineas.push("", mensaje);

        setUrlWhatsapp(whatsappUrl(lineas.join("\n")));
        setListo(true);
      }}
    >
      <div className="ph-form-group">
        <label htmlFor="ph-name">Nombre completo</label>
        <input type="text" id="ph-name" name="name" required placeholder="Tu nombre" />
      </div>

      <div className="ph-form-row">
        <div className="ph-form-group">
          <label htmlFor="ph-email">Email</label>
          <input type="email" id="ph-email" name="email" required placeholder="tu@email.com" />
        </div>
        <div className="ph-form-group">
          <label htmlFor="ph-phone">Teléfono</label>
          <input type="tel" id="ph-phone" name="phone" placeholder="+51 999 999 999" />
        </div>
      </div>

      <div className="ph-form-group">
        <label htmlFor="ph-topic">Tema de interés</label>
        <select id="ph-topic" name="topic" defaultValue={temaInicial ?? ""}>
          <option value="">Selecciona un tema</option>
          <option value="pasaporte">Pasaporte digital</option>
          <option value="vacunas">Vacunas y cuidados</option>
          <option value="qr">Compartir por QR</option>
          <option value="perdidas">Mascotas perdidas</option>
          <option value="clinicas">Quiero el sistema para mi clínica</option>
          <option value="otro">Otro</option>
        </select>
      </div>

      <div className="ph-form-group">
        <label htmlFor="ph-message">Mensaje</label>
        <textarea
          id="ph-message"
          name="message"
          rows={4}
          placeholder="¿En qué podemos ayudarte?"
        />
      </div>

      <button type="submit" className="ph-btn ph-btn-primary">
        <MessageCircle size={17} aria-hidden="true" />
        Enviar por WhatsApp
      </button>

      <p className="ph-form-hint">
        Se abre WhatsApp a {WHATSAPP_COMERCIAL_VISIBLE} con tu mensaje ya escrito.
      </p>
    </form>
  );
}
