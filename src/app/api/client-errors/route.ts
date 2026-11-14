import { NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * Recibe errores del navegador (reportero de cliente) y los escribe en los
 * logs del servidor. Temporal para diagnosticar la página en blanco del
 * panel admin; los errores van a console.error → logs de Vercel.
 */
export async function POST(request: Request) {
  const datos = await request.json().catch(() => null);
  if (datos && typeof datos === "object") {
    console.error("[cliente]", JSON.stringify(datos));
  }
  return NextResponse.json({ ok: true });
}
