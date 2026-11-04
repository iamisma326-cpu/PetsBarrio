import { randomUUID } from "node:crypto";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { and, desc, eq, sql } from "drizzle-orm";
import sharp from "sharp";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { lostFoundReportPhotos, lostFoundReports, species } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { storageBucket, storageClient } from "@/lib/storage";
import { lostFoundFiltersSchema, lostFoundReportSchema } from "@/lib/validation/lost-found";

export const runtime = "nodejs";
export const maxDuration = 20;

const maxUploadBytes = 3 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function GET(request: Request) {
  const filters = lostFoundFiltersSchema.safeParse({
    reportType: new URL(request.url).searchParams.get("type") ?? "all",
    speciesCode: new URL(request.url).searchParams.get("species") ?? undefined,
  });
  if (!filters.success) {
    return NextResponse.json({ error: "Los filtros no son válidos." }, { status: 400 });
  }

  try {
    const { data: session } = await auth.getSession();
    const clauses = [eq(lostFoundReports.status, "active")];
    if (filters.data.reportType !== "all") {
      clauses.push(eq(lostFoundReports.reportType, filters.data.reportType));
    }
    if (filters.data.speciesCode) {
      clauses.push(eq(lostFoundReports.speciesCode, filters.data.speciesCode));
    }

    const reports = await db
      .select({
        id: lostFoundReports.id,
        reportType: lostFoundReports.reportType,
        speciesCode: lostFoundReports.speciesCode,
        speciesName: species.name,
        petName: lostFoundReports.petName,
        description: lostFoundReports.description,
        region: lostFoundReports.region,
        district: lostFoundReports.district,
        lastSeenOn: lostFoundReports.lastSeenOn,
        createdAt: lostFoundReports.createdAt,
        hasPhoto: lostFoundReportPhotos.reportId,
        isOwner: session?.user
          ? sql<boolean>`${lostFoundReports.reporterUserId} = ${session.user.id}`
          : sql<boolean>`false`,
      })
      .from(lostFoundReports)
      .innerJoin(species, eq(species.code, lostFoundReports.speciesCode))
      .leftJoin(lostFoundReportPhotos, eq(lostFoundReportPhotos.reportId, lostFoundReports.id))
      .where(and(...clauses))
      .orderBy(desc(lostFoundReports.createdAt))
      .limit(30);

    return NextResponse.json(
      {
        reports: reports.map(({ hasPhoto, isOwner, ...report }) => ({
          ...report,
          hasPhoto: Boolean(hasPhoto),
          isOwner: Boolean(isOwner),
          photoUrl: hasPhoto ? `/api/lost-found/reports/${report.id}/photo` : null,
        })),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Failed to load public lost-and-found reports.", error);
    return NextResponse.json(
      { error: "No se pudieron cargar los avisos. Inténtalo más tarde." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Inicia sesión para publicar un aviso." }, { status: 401 });
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxUploadBytes + 100_000) {
    return NextResponse.json({ error: "La imagen supera el límite de 3 MB." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "El formulario no es válido." }, { status: 400 });
  }

  const parsed = lostFoundReportSchema.safeParse({
    reportType: form.get("reportType"),
    speciesCode: form.get("speciesCode"),
    petName: form.get("petName") ?? "",
    description: form.get("description"),
    region: form.get("region"),
    district: form.get("district"),
    lastSeenOn: form.get("lastSeenOn"),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Revisa los datos del aviso." }, { status: 400 });
  }

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());
  if (parsed.data.lastSeenOn > today) {
    return NextResponse.json({ error: "La fecha no puede ser futura." }, { status: 400 });
  }

  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0 || file.size > maxUploadBytes || !allowedTypes.has(file.type)) {
    return NextResponse.json({ error: "Sube una imagen JPG, PNG o WebP de hasta 3 MB." }, { status: 400 });
  }

  let image: Buffer;
  try {
    image = await sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 20_000_000,
      failOn: "error",
    })
      .rotate()
      .resize(1000, 1000, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return NextResponse.json({ error: "El archivo no es una imagen compatible." }, { status: 400 });
  }

  const reportId = randomUUID();
  const objectKey = `lost-found/${reportId}/${randomUUID()}.webp`;
  await storageClient.send(
    new PutObjectCommand({
      Bucket: storageBucket,
      Key: objectKey,
      Body: image,
      ContentType: "image/webp",
      CacheControl: "private, max-age=300",
    }),
  );

  try {
    await db.transaction(async (tx) => {
      await tx.insert(lostFoundReports).values({
        id: reportId,
        reporterUserId: session.user.id,
        ...parsed.data,
        petName: parsed.data.petName || null,
      });
      await tx.insert(lostFoundReportPhotos).values({
        reportId,
        objectKey,
        contentType: "image/webp",
      });
    });
  } catch (error) {
    try {
      await storageClient.send(new DeleteObjectCommand({ Bucket: storageBucket, Key: objectKey }));
    } catch (cleanupError) {
      console.error("Could not remove an orphaned lost-and-found image.", cleanupError);
    }
    throw error;
  }

  return NextResponse.json({ id: reportId }, { status: 201 });
}
