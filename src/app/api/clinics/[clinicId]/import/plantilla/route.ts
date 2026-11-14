import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { generarPlantilla } from "@/lib/clinic/import";

export const runtime = "nodejs";

/**
 * Descarga la plantilla de importación: un libro con las hojas Tutores y
 * Pacientes, encabezados y filas de ejemplo para copiar el formato.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/clinics/[clinicId]/import/plantilla">) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const buffer = generarPlantilla();
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="plantilla-pacientes-vetbarrio.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
