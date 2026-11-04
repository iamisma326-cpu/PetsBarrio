import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { userProfiles } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { saveProfileSchema } from "@/lib/validation/profile";

export const runtime = "nodejs";

export async function PUT(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const input = saveProfileSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json({ error: "Ingresa tus nombres y apellidos." }, { status: 400 });
  }

  await db
    .insert(userProfiles)
    .values({
      userId: session.user.id,
      givenNames: input.data.givenNames,
      surnames: input.data.surnames,
    })
    .onConflictDoUpdate({
      target: userProfiles.userId,
      set: {
        givenNames: input.data.givenNames,
        surnames: input.data.surnames,
        updatedAt: new Date(),
      },
    });

  return NextResponse.json({ success: true });
}
