import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { renderPdf } from "@/lib/clinic/pdf";
import { buildHistorial } from "@/lib/clinic/portal-server";
import { renderHistorialHtml } from "@/lib/clinic/portal-html";

export const runtime = "nodejs";

/**
 * PDF del historial clínico.
 *
 * Se genera en el servidor y se descarga directamente: el tutor que lo pide en
 * el mostrador se lo lleva en el momento, sin depender de que abra un enlace.
 */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/patients/[petId]/historial-pdf">,
) {
  const { clinicId, petId } = await ctx.params;
  const { data: session } = await auth.getSession();
  if (!session?.user) return new Response("Debes iniciar sesión.", { status: 401 });

  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) return new Response("No tienes acceso a esta clínica.", { status: 403 });

  // El personal ve los importes; el enlace público depende de su configuración.
  const historial = await buildHistorial(clinicId, petId, true);
  if (!historial) return new Response("Esa mascota no existe.", { status: 404 });

  const pdf = await renderPdf({ html: renderHistorialHtml(historial) });
  const nombre = historial.petName.replace(/[^\p{L}\p{N}_-]+/gu, "-");

  return new Response(Buffer.from(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="historial-${nombre}.pdf"`,
      "cache-control": "private, no-store",
    },
  });
}
