import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { recordShareGrants } from "@/db/schema";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";

export async function DELETE(
  _request: Request,
  { params }: RouteContext<"/api/shares/[shareId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { shareId } = await params;
  const [revoked] = await db
    .update(recordShareGrants)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(recordShareGrants.id, shareId),
        eq(recordShareGrants.createdByUserId, session.user.id),
        isNull(recordShareGrants.revokedAt),
      ),
    )
    .returning({ id: recordShareGrants.id });

  if (!revoked) {
    return NextResponse.json({ error: "El permiso no existe o ya fue revocado." }, { status: 404 });
  }

  return new NextResponse(null, { status: 204 });
}
