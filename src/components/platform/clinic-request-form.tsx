"use client";

import { useState } from "react";
import { CheckCircle2, MessageCircle } from "lucide-react";

import { PLANES } from "@/lib/platform/admin";
import {
  WHATSAPP_COMERCIAL_VISIBLE,
  whatsappSolicitud,
} from "@/lib/platform/whatsapp";

type Estado = "inicial" | "enviando" | "listo";

/**
 * Formulario de solicitud de acceso.
 *
 * Hace dos cosas con el mismo envío: guarda la solicitud en la base (para no
 * perderla entre los chats) y abre WhatsApp con el mensaje ya escrito, que es
 * donde de verdad se cierra la venta. Si el guardado falla igual se abre el
 * chat: es mejor recibir el mensaje sin registro que perder al cliente.
 */
export function ClinicRequestForm({ planPreseleccionado }: { planPreseleccionado?: string }) {
  const [estado, setEstado] = useState<Estado>("inicial");
  const [error, setError] = useState<string | null>(null);
  const [urlWhatsapp, setUrlWhatsapp] = useState<string | null>(null);

  if (estado === "listo") {
    return (
      <div className="pc-success" role="status">
        <CheckCircle2 size={54} aria-hidden="true" />
        <h3>¡Recibimos tu solicitud!</h3>
        <p>
          Te escribimos para coordinar la configuración. Si quieres adelantar,
          abre el chat y ya vamos conversando.
        </p>
        {urlWhatsapp ? (
          <a className="pc-submit" href={urlWhatsapp} target="_blank" rel="noreferrer">
            Abrir WhatsApp ({WHATSAPP_COMERCIAL_VISIBLE})
          </a>
        ) : null}
      </div>
    );
  }

  return (
    <form
      className="pc-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const fd = new FormData(form);

        const datos = {
          clinicName: String(fd.get("clinicName") ?? "").trim(),
          contactName: String(fd.get("contactName") ?? "").trim(),
          email: String(fd.get("email") ?? "").trim(),
          phone: String(fd.get("phone") ?? "").trim(),
          ruc: String(fd.get("ruc") ?? "").trim(),
          city: String(fd.get("city") ?? "").trim(),
          staffCount: String(fd.get("staffCount") ?? "").trim(),
          planInterest: String(fd.get("planInterest") ?? "").trim(),
          message: String(fd.get("message") ?? "").trim(),
          website: String(fd.get("website") ?? ""),
        };

        if (!datos.clinicName || !datos.contactName || !datos.email || !datos.phone) {
          setError("Completa el nombre de la clínica, tu nombre, correo y teléfono.");
          return;
        }

        setError(null);
        setEstado("enviando");

        const planNombre =
          PLANES.find((p) => p.code === datos.planInterest)?.nombre ?? null;

        // El chat se arma antes de llamar a la API para que, si la red falla,
        // el usuario igual tenga por dónde escribir.
        const chat = whatsappSolicitud({
          clinicName: datos.clinicName,
          contactName: datos.contactName,
          email: datos.email,
          phone: datos.phone,
          city: datos.city || null,
          staffCount: datos.staffCount ? Number(datos.staffCount) : null,
          planInterest: planNombre,
          message: datos.message || null,
        });
        setUrlWhatsapp(chat);

        try {
          const res = await fetch("/api/clinic-requests", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              clinicName: datos.clinicName,
              contactName: datos.contactName,
              email: datos.email,
              phone: datos.phone,
              ruc: datos.ruc || undefined,
              city: datos.city || undefined,
              staffCount: datos.staffCount ? Number(datos.staffCount) : undefined,
              planInterest: datos.planInterest || undefined,
              message: datos.message || undefined,
              website: datos.website,
            }),
          });

          if (!res.ok) {
            const body = await res.json().catch(() => null);
            // Se abre WhatsApp igual: la solicitud importa más que el registro.
            setError(body?.error ?? null);
          }
        } catch {
          setError(null);
        }

        setEstado("listo");
        form.reset();
      }}
    >
      {error ? (
        <div className="pc-error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="pc-field">
        <label htmlFor="cr-clinic">Nombre de la clínica *</label>
        <input
          id="cr-clinic"
          name="clinicName"
          type="text"
          required
          placeholder="Veterinaria San Martín"
          maxLength={160}
        />
      </div>

      <div className="pc-grid-2">
        <div className="pc-field">
          <label htmlFor="cr-contact">Tu nombre *</label>
          <input
            id="cr-contact"
            name="contactName"
            type="text"
            required
            placeholder="Ana Ramírez"
            maxLength={160}
          />
        </div>
        <div className="pc-field">
          <label htmlFor="cr-phone">Teléfono / WhatsApp *</label>
          <input
            id="cr-phone"
            name="phone"
            type="tel"
            required
            placeholder="999 888 777"
            maxLength={30}
          />
        </div>
      </div>

      <div className="pc-grid-2">
        <div className="pc-field">
          <label htmlFor="cr-email">Correo *</label>
          <input
            id="cr-email"
            name="email"
            type="email"
            required
            placeholder="ana@veterinaria.pe"
            maxLength={200}
          />
        </div>
        <div className="pc-field">
          <label htmlFor="cr-city">Ciudad</label>
          <input
            id="cr-city"
            name="city"
            type="text"
            placeholder="Lima"
            maxLength={100}
          />
        </div>
      </div>

      <div className="pc-grid-2">
        <div className="pc-field">
          <label htmlFor="cr-staff">¿Cuántos veterinarios atienden?</label>
          <input
            id="cr-staff"
            name="staffCount"
            type="number"
            min={0}
            max={500}
            placeholder="3"
          />
        </div>
        <div className="pc-field">
          <label htmlFor="cr-plan">Plan de interés</label>
          <select id="cr-plan" name="planInterest" defaultValue={planPreseleccionado ?? ""}>
            <option value="">Que me recomienden</option>
            {PLANES.map((p) => (
              <option key={p.code} value={p.code}>
                {p.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="pc-field">
        <label htmlFor="cr-ruc">RUC (opcional)</label>
        <input
          id="cr-ruc"
          name="ruc"
          type="text"
          inputMode="numeric"
          placeholder="20123456789"
          maxLength={11}
        />
        <p className="pc-hint">Lo necesitamos para emitir comprobantes a nombre de la clínica.</p>
      </div>

      <div className="pc-field">
        <label htmlFor="cr-message">¿Algo que debamos saber?</label>
        <textarea
          id="cr-message"
          name="message"
          placeholder="Llevamos 8 años con historias en cuaderno y queremos digitalizar. Trabajamos dos sedes."
          maxLength={1000}
        />
      </div>

      {/* Campo trampa: una persona no lo ve ni lo llena. */}
      <div className="pc-honeypot" aria-hidden="true">
        <label htmlFor="cr-website">No completar</label>
        <input id="cr-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <button className="pc-submit" type="submit" disabled={estado === "enviando"}>
        {estado === "enviando"
          ? "Enviando…"
          : `Solicitar acceso y abrir WhatsApp`}
      </button>

      <p className="pc-form-alt">
        <MessageCircle size={15} style={{ display: "inline", verticalAlign: "-2px" }} /> Se abre
        un chat con el mensaje ya escrito a {WHATSAPP_COMERCIAL_VISIBLE}.
      </p>
    </form>
  );
}
