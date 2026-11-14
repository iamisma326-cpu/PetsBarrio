import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicRequests } from "@/db/schema";
import { createClinicRequestSchema } from "@/lib/validation/clinic-request";

export const runtime = "nodejs";

/**
 * Alta de una solicitud de acceso desde la landing.
 *
 * Es el único endpoint público de escritura del producto, así que se protege
 * sin captcha: campo trampa para bots y un tope de solicitudes por minuto que
 * evita que un script llene la bandeja del administrador.
 */

// Ventana simple en memoria. Alcanza para un servidor único; si algún día hay
// varias instancias, cada una lleva su propia cuenta y el límite se multiplica.
const ULTIMOS = new Map<string, number[]>();
const VENTANA_MS = 60_000;
const MAX_POR_VENTANA = 3;

function excedeLimite(clave: string, ahora: number): boolean {
  const previos = (ULTIMOS.get(clave) ?? []).filter((t) => ahora - t < VENTANA_MS);
  if (previos.length >= MAX_POR_VENTANA) {
    ULTIMOS.set(clave, previos);
    return true;
  }
  previos.push(ahora);
  ULTIMOS.set(clave, previos);
  return false;
}

export async function POST(request: Request) {
  const cuerpo = await request.json().catch(() => null);
  const parsed = createClinicRequestSchema.safeParse(cuerpo);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Revisa los datos." },
      { status: 400 },
    );
  }

  // Campo trampa relleno: se responde 201 igual que en el caso bueno para no
  // darle al bot una señal de que fue detectado, pero no se guarda nada.
  if (parsed.data.website) {
    return NextResponse.json({ ok: true }, { status: 201 });
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "desconocida";

  if (excedeLimite(ip, Date.now())) {
    return NextResponse.json(
      { error: "Recibimos varias solicitudes seguidas. Espera un minuto, por favor." },
      { status: 429 },
    );
  }

  const data = parsed.data;

  const [creada] = await db
    .insert(clinicRequests)
    .values({
      clinicName: data.clinicName,
      contactName: data.contactName,
      email: data.email.toLowerCase(),
      phone: data.phone,
      ruc: data.ruc || null,
      city: data.city || null,
      staffCount: data.staffCount ?? null,
      planInterest: data.planInterest ?? null,
      message: data.message || null,
    })
    .returning({ id: clinicRequests.id });

  return NextResponse.json({ ok: true, id: creada.id }, { status: 201 });
}
