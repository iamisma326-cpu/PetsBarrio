import { and, desc, eq, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/db/client";
import { lostFoundConversations, lostFoundMessages, lostFoundReports } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { lostFoundMessageSchema } from "@/lib/validation/lost-found";

export const runtime = "nodejs";

const startConversationSchema = z.object({
  reportId: z.string().uuid(),
  body: lostFoundMessageSchema.shape.body,
});

export async function GET() {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Inicia sesión para ver tus conversaciones." }, { status: 401 });
  }

  const userId = session.user.id;
  const conversations = await db
    .select({
      id: lostFoundConversations.id,
      reportId: lostFoundReports.id,
      reportType: lostFoundReports.reportType,
      petName: lostFoundReports.petName,
      region: lostFoundReports.region,
      district: lostFoundReports.district,
      reportStatus: lostFoundReports.status,
      updatedAt: lostFoundConversations.updatedAt,
      role: sql<string>`CASE WHEN ${lostFoundConversations.ownerUserId} = ${userId} THEN 'owner' ELSE 'requester' END`,
      latestMessage: sql<string>`(SELECT body FROM lost_found_messages WHERE conversation_id = ${lostFoundConversations.id} ORDER BY created_at DESC LIMIT 1)`,
      unreadCount: sql<number>`(SELECT count(*)::int FROM lost_found_messages WHERE conversation_id = ${lostFoundConversations.id} AND sender_user_id <> ${userId} AND read_at IS NULL)`,
    })
    .from(lostFoundConversations)
    .innerJoin(lostFoundReports, eq(lostFoundReports.id, lostFoundConversations.reportId))
    .where(
      or(
        eq(lostFoundConversations.ownerUserId, userId),
        eq(lostFoundConversations.requesterUserId, userId),
      ),
    )
    .orderBy(desc(lostFoundConversations.updatedAt))
    .limit(50);

  return NextResponse.json({ conversations }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Inicia sesión para contactar al tutor." }, { status: 401 });
  }

  const input = startConversationSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json({ error: "Escribe un mensaje válido para el tutor." }, { status: 400 });
  }

  const [report] = await db
    .select({
      reporterUserId: lostFoundReports.reporterUserId,
      status: lostFoundReports.status,
    })
    .from(lostFoundReports)
    .where(eq(lostFoundReports.id, input.data.reportId))
    .limit(1);

  if (!report || report.status !== "active") {
    return NextResponse.json({ error: "Este aviso ya no está disponible." }, { status: 404 });
  }
  if (report.reporterUserId === session.user.id) {
    return NextResponse.json({ error: "No puedes iniciar una conversación con tu propio aviso." }, { status: 400 });
  }

  const conversationId = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(lostFoundConversations)
      .values({
        reportId: input.data.reportId,
        requesterUserId: session.user.id,
        ownerUserId: report.reporterUserId,
      })
      .onConflictDoNothing()
      .returning({ id: lostFoundConversations.id });

    const [conversation] = inserted
      ? [inserted]
      : await tx
          .select({ id: lostFoundConversations.id })
          .from(lostFoundConversations)
          .where(
            and(
              eq(lostFoundConversations.reportId, input.data.reportId),
              eq(lostFoundConversations.requesterUserId, session.user.id),
            ),
          )
          .limit(1);

    if (!conversation) throw new Error("Could not create the lost-and-found conversation.");

    await tx.insert(lostFoundMessages).values({
      conversationId: conversation.id,
      senderUserId: session.user.id,
      body: input.data.body,
    });
    await tx
      .update(lostFoundConversations)
      .set({ updatedAt: new Date() })
      .where(eq(lostFoundConversations.id, conversation.id));

    return conversation.id;
  });

  return NextResponse.json({ conversationId }, { status: 201 });
}
