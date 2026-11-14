import Link from "next/link";
import { Clock, PauseCircle } from "lucide-react";

import { WHATSAPP_COMERCIAL_VISIBLE, whatsappUrl } from "@/lib/platform/whatsapp";

/**
 * Pantalla que ve una clínica que todavía no puede operar.
 *
 * Existe porque el estado `pending`/`suspended` tiene que significar algo: si
 * la clínica pudiera entrar igual, la aprobación del administrador sería
 * decorativa y el SaaS no cobraría nunca.
 */
export function ClinicStatusGate({
  clinicName,
  status,
}: {
  clinicName: string;
  status: string;
}) {
  const suspendida = status === "suspended";

  return (
    <main className="clinic-gate">
      <div className="clinic-gate-card">
        <div className="clinic-gate-icon" aria-hidden="true">
          {suspendida ? <PauseCircle size={44} /> : <Clock size={44} />}
        </div>
        <h1 className="clinic-gate-title">
          {suspendida ? "Servicio en pausa" : "Tu clínica está en revisión"}
        </h1>
        <p className="clinic-gate-clinic">{clinicName}</p>
        <p className="clinic-gate-text">
          {suspendida
            ? "El acceso de esta clínica está temporalmente suspendido. Escríbenos para reactivarlo y recuperar tus datos tal como los dejaste."
            : "Recibimos la solicitud de tu clínica y la estamos revisando. Te escribimos para terminar la configuración y dejarte entrar. Tus datos no se pierden mientras esperas."}
        </p>
        <div className="clinic-gate-actions">
          <a
            className="ph-btn ph-btn-primary"
            href={whatsappUrl(
              `Hola, les escribo por el acceso de la clínica ${clinicName}.`,
            )}
            target="_blank"
            rel="noreferrer"
          >
            Escribir a {WHATSAPP_COMERCIAL_VISIBLE}
          </a>
          <Link className="ph-btn ph-btn-ghost" href="/">
            Volver al inicio
          </Link>
        </div>
      </div>
    </main>
  );
}
