"use client";

import { useState } from "react";
import { CheckCircle2, Send } from "lucide-react";

export function LandingContactForm() {
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <div className="ph-form-success" role="status">
        <CheckCircle2 size={56} aria-hidden="true" />
        <h3 className="ph-service-title">¡Mensaje enviado!</h3>
        <p className="ph-service-description">
          Gracias por escribirnos. Te responderemos muy pronto.
        </p>
      </div>
    );
  }

  return (
    <form
      className="ph-contact-form"
      onSubmit={(event) => {
        event.preventDefault();
        setSent(true);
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
        <select id="ph-topic" name="topic" defaultValue="">
          <option value="">Selecciona un tema</option>
          <option value="pasaporte">Pasaporte digital</option>
          <option value="vacunas">Vacunas y cuidados</option>
          <option value="qr">Compartir por QR</option>
          <option value="perdidas">Mascotas perdidas</option>
          <option value="otro">Otro</option>
        </select>
      </div>

      <div className="ph-form-group">
        <label htmlFor="ph-message">Mensaje</label>
        <textarea id="ph-message" name="message" rows={4} placeholder="¿En qué podemos ayudarte?" />
      </div>

      <button type="submit" className="ph-btn ph-btn-primary">
        <Send size={17} aria-hidden="true" />
        Enviar mensaje
      </button>
    </form>
  );
}
