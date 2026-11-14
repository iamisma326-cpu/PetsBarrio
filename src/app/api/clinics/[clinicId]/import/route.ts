import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess } from "@/lib/clinic/access";
import { ejecutarImportacion, MAX_BYTES, prepararImportacion } from "@/lib/clinic/import";

export const runtime = "nodejs";

/**
 * Importación de pacientes y tutores desde Excel.
 *
 * Dos fases en la misma ruta:
 *   - POST con solo el archivo  → vista previa: valida y detecta duplicados,
 *     no escribe nada.
 *   - POST con `confirmar=1`    → ejecuta la importación.
 *
 * Multipart porque el archivo viaja como binario; un JSON con base64
 * duplicaría el tamaño y el límite de body.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/clinics/[clinicId]/import">) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json({ error: "Solo el veterinario puede importar pacientes." }, { status: 403 });
  }

  let archivo: File | null = null;
  let confirmar = false;
  try {
    const form = await request.formData();
    const valor = form.get("archivo");
    if (valor instanceof File) archivo = valor;
    confirmar = form.get("confirmar") === "1";
  } catch {
    return NextResponse.json({ error: "No pudimos leer el archivo. Inténtalo otra vez." }, { status: 400 });
  }

  if (!archivo || archivo.size === 0) {
    return NextResponse.json({ error: "Sube el archivo de Excel." }, { status: 400 });
  }
  if (archivo.size > MAX_BYTES) {
    return NextResponse.json({ error: "El archivo pesa más de 5 MB. Divídelo en dos." }, { status: 413 });
  }

  const buffer = Buffer.from(await archivo.arrayBuffer());

  if (confirmar) {
    const resultado = await ejecutarImportacion(clinicId, buffer);
    if (!resultado.ok) {
      return NextResponse.json({ error: resultado.error }, { status: 400 });
    }
    return NextResponse.json({
      tutoresCreados: resultado.tutoresCreados,
      mascotasCreadas: resultado.mascotasCreadas,
      omitidas: resultado.omitidas,
    });
  }

  const resultado = await prepararImportacion(clinicId, buffer);
  if (!resultado.ok) {
    return NextResponse.json({ error: resultado.error }, { status: 400 });
  }
  return NextResponse.json(resultado.reporte);
}
