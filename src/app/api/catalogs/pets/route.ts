import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { petBreeds, species } from "@/db/schema";

export const runtime = "nodejs";

/**
 * Catálogos de especie y raza.
 *
 * Es información estable (no cambia por usuario ni por clínica), pensada para
 * que los formularios puedan cachearla. Se sirve aquí para que los componentes
 * cliente no tengan que consultar la base desde el navegador.
 */
let cache: { species: { code: string; name: string }[]; breeds: { code: string; name: string; speciesCode: string }[] } | null = null;

export async function GET() {
  if (cache) {
    return NextResponse.json(cache, {
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    });
  }

  const [speciesRows, breedRows] = await Promise.all([
    db.select({ code: species.code, name: species.name }).from(species).orderBy(species.name),
    db
      .select({ code: petBreeds.code, name: petBreeds.name, speciesCode: petBreeds.speciesCode })
      .from(petBreeds)
      .orderBy(petBreeds.name),
  ]);

  cache = { species: speciesRows, breeds: breedRows };

  return NextResponse.json(cache, {
    headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
  });
}
