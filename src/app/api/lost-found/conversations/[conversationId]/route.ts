import { and, asc, eq, isNull, ne, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/db/client";
import { lostFoundConversations, lostFoundMessages } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { lostFoundMessageSchema } from "@/lib/validation/lost-found";

export const runtime = "nodejs";

const conversationIdSchema = z.string().uuid();

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/lost-found/conversations/[conversationId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Inicia sesión para ver los mensajes." }, { status: 401 });
  }

  const { conversationId } = await params;
  if (!conversationIdSchema.safeParse(conversationId).success) {
    return NextResponse.json({ error: "La conversación no es válida." }, { status: 400 });
  }

  const userId = session.user.id;
  const [conversation] = await db
    .select({ id: lostFoundConversations.id })
    .from(lostFoundConversations)
    .where(
      and(
        eq(lostFoundConversations.id, conversationId),
        or(
          eq(lostFoundConversations.ownerUserId, userId),
          eq(lostFoundConversations.requesterUserId, userId),
        ),
      ),
    )
    .limit(1);
  if (!conversation) {
    return NextResponse.json({ error: "No encontramos esa conversación." }, { status: 404 });
  }

  await db
    .update(lostFoundMessages)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(lostFoundMessages.conversationId, conversationId),
        ne(lostFoundMessages.senderUserId, userId),
        isNull(lostFoundMessages.readAt),
      ),
    );

  const messages = await db
    .select({
      id: lostFoundMessages.id,
      body: lostFoundMessages.body,
      createdAt: lostFoundMessages.createdAt,
      fromMe: eq(lostFoundMessages.senderUserId, userId),
    })
    .from(lostFoundMessages)
    .where(eq(lostFoundMessages.conversationId, conversationId))
    .orderBy(asc(lostFoundMessages.createdAt))
    .limit(200);

  return NextResponse.json({ messages }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/lost-found/conversations/[conversationId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Inicia sesión para responder." }, { status: 401 });
  }

  const { conversationId } = await params;
  if (!conversationIdSchema.safeParse(conversationId).success) {
    return NextResponse.json({ error: "La conversación no es válida." }, { status: 400 });
  }

  const input = lostFoundMessageSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json({ error: "El mensaje debe tener entre 2 y 1000 caracteres." }, { status: 400 });
  }

  const userId = session.user.id;
  const [conversation] = await db
    .select({ id: lostFoundConversations.id })
    .from(lostFoundConversations)
    .where(
      and(
        eq(lostFoundConversations.id, conversationId),
        or(
          eq(lostFoundConversations.ownerUserId, userId),
          eq(lostFoundConversations.requesterUserId, userId),
        ),
      ),
    )
    .limit(1);
  if (!conversation) {
    return NextResponse.json({ error: "No encontramos esa conversación." }, { status: 404 });
  }

  await db.transaction(async (tx) => {
    await tx.insert(lostFoundMessages).values({
      conversationId,
      senderUserId: userId,
      body: input.data.body,
    });
    await tx
      .update(lostFoundConversations)
      .set({ updatedAt: new Date() })
      .where(eq(lostFoundConversations.id, conversationId));
  });

  return NextResponse.json({ success: true }, { status: 201 });
}
