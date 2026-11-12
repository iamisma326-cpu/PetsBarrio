import { and, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicServices, clinics } from "@/db/schema";

export const runtime = "nodejs";

/**
 * Directorio público de clínicas publicadas.
 * No requiere sesión: cualquier tutor puede buscar dónde atender a su mascota.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const city = (url.searchParams.get("city") ?? "").trim().slice(0, 100);

  const filters = [eq(clinics.isPublished, true)];
  if (city) filters.push(eq(clinics.city, city));
  if (query) {
    const pattern = `%${query}%`;
    const search = or(ilike(clinics.name, pattern), ilike(clinics.district, pattern), ilike(clinics.description, pattern));
    if (search) filters.push(search);
  }

  const rows = await db
    .select({
      id: clinics.id,
      slug: clinics.slug,
      name: clinics.name,
      district: clinics.district,
      city: clinics.city,
      address: clinics.address,
      phone: clinics.phone,
      description: clinics.description,
      acceptedWalkIns: clinics.acceptedWalkIns,
    })
    .from(clinics)
    .where(and(...filters))
    .orderBy(desc(clinics.isPublished), clinics.name)
    .limit(40);

  if (rows.length === 0) {
    return NextResponse.json({ clinics: [] });
  }

  // Servicios activos de esas clínicas, para mostrar precios desde el directorio.
  const ids = rows.map((row) => row.id);
  const services = await db
    .select({
      clinicId: clinicServices.clinicId,
      name: clinicServices.name,
      category: clinicServices.category,
      priceCents: clinicServices.priceCents,
    })
    .from(clinicServices)
    .where(and(eq(clinicServices.isActive, true), inArray(clinicServices.clinicId, ids)))
    .orderBy(clinicServices.category, clinicServices.name);

  const byClinic = new Map<string, typeof services>();
  for (const service of services) {
    const list = byClinic.get(service.clinicId) ?? [];
    list.push(service);
    byClinic.set(service.clinicId, list);
  }

  return NextResponse.json({
    clinics: rows.map((row) => ({ ...row, services: byClinic.get(row.id) ?? [] })),
  });
}
