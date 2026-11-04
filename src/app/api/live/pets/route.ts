import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/server";
import { sealPetsLiveQuery } from "@/lib/realtime/pets";

export const runtime = "nodejs";

export async function GET() {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const sealedQuery = await sealPetsLiveQuery(session.user.id);
  return NextResponse.json(sealedQuery, {
    headers: { "Cache-Control": "no-store" },
  });
}
