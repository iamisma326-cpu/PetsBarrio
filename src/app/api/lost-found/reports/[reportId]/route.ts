import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { lostFoundReports } from "@/db/schema";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";

export async function PATCH(
  _request: Request,
  { params }: RouteContext<"/api/lost-found/reports/[reportId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Inicia sesión para actualizar el aviso." }, { status: 401 });
  }

  const { reportId } = await params;
  const [report] = await db
    .update(lostFoundReports)
    .set({ status: "resolved", updatedAt: new Date() })
    .where(
      and(
        eq(lostFoundReports.id, reportId),
        eq(lostFoundReports.reporterUserId, session.user.id),
        eq(lostFoundReports.status, "active"),
      ),
    )
    .returning({ id: lostFoundReports.id });

  if (!report) {
    return NextResponse.json({ error: "No encontramos un aviso activo que te pertenezca." }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
