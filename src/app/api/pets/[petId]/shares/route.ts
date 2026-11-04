import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/db/client";
import {
  pets,
  recordShareGrantScopes,
  recordShareGrants,
} from "@/db/schema";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";

const createGrantSchema = z.object({
  scopes: z.array(z.enum(["profile", "vaccinations"])).min(1).max(2),
  expiresInHours: z.union([z.literal(1), z.literal(24), z.literal(72)]),
  recipientLabel: z.string().trim().max(120).optional(),
});

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/pets/[petId]/shares">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { petId } = await params;
  const input = createGrantSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json({ error: "Selecciona información y un vencimiento válidos." }, { status: 400 });
  }

  const [pet] = await db
    .select({ id: pets.id })
    .from(pets)
    .where(and(eq(pets.id, petId), eq(pets.ownerId, session.user.id), isNull(pets.archivedAt)))
    .limit(1);

  if (!pet) {
    return NextResponse.json({ error: "No encontramos esa mascota." }, { status: 404 });
  }

  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(Date.now() + input.data.expiresInHours * 60 * 60 * 1000);
  const grantId = crypto.randomUUID();

  await db.transaction(async (tx) => {
    await tx.insert(recordShareGrants).values({
      id: grantId,
      petId,
      createdByUserId: session.user.id,
      tokenHash,
      recipientLabel: input.data.recipientLabel || null,
      expiresAt,
    });
    await tx.insert(recordShareGrantScopes).values(
      [...new Set(input.data.scopes)].map((scopeCode) => ({ grantId, scopeCode })),
    );
  });

  const baseUrl = process.env.APP_URL ?? new URL(request.url).origin;
  const url = new URL(`/share/${rawToken}`, baseUrl).toString();

  return NextResponse.json(
    { id: grantId, url, expiresAt: expiresAt.toISOString(), recipientLabel: input.data.recipientLabel || null },
    { status: 201 },
  );
}
