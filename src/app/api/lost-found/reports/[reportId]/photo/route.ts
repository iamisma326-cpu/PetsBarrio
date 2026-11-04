import { GetObjectCommand } from "@aws-sdk/client-s3";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { lostFoundReportPhotos, lostFoundReports } from "@/db/schema";
import { storageBucket, storageClient } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/lost-found/reports/[reportId]/photo">,
) {
  const { reportId } = await params;
  const [photo] = await db
    .select({ objectKey: lostFoundReportPhotos.objectKey })
    .from(lostFoundReportPhotos)
    .innerJoin(lostFoundReports, eq(lostFoundReports.id, lostFoundReportPhotos.reportId))
    .where(and(eq(lostFoundReports.id, reportId), eq(lostFoundReports.status, "active")))
    .limit(1);
  if (!photo) return NextResponse.json({ error: "No encontramos la imagen." }, { status: 404 });

  const object = await storageClient.send(
    new GetObjectCommand({ Bucket: storageBucket, Key: photo.objectKey }),
  );
  if (!object.Body) {
    return NextResponse.json({ error: "No se pudo cargar la imagen." }, { status: 502 });
  }

  const image = await object.Body.transformToByteArray();
  const responseBody = new Uint8Array(image.byteLength);
  responseBody.set(image);
  return new Response(responseBody, {
    headers: {
      "Cache-Control": "public, max-age=60",
      "Content-Length": String(image.byteLength),
      "Content-Type": "image/webp",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
