import { randomUUID } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import sharp from "sharp";
import { and, desc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { petPhotos, pets } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { storageBucket, storageClient } from "@/lib/storage";

export const runtime = "nodejs";
export const maxDuration = 20;

const maxUploadBytes = 3 * 1024 * 1024;

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/pets/[petId]/photo">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { petId } = await params;
  const [pet] = await db
    .select({ id: pets.id })
    .from(pets)
    .where(and(eq(pets.id, petId), eq(pets.ownerId, session.user.id), isNull(pets.archivedAt)))
    .limit(1);
  if (!pet) return NextResponse.json({ error: "No encontramos esa mascota." }, { status: 404 });

  const [photo] = await db
    .select({ objectKey: petPhotos.objectKey })
    .from(petPhotos)
    .where(and(eq(petPhotos.petId, petId), eq(petPhotos.ownerId, session.user.id)))
    .orderBy(desc(petPhotos.createdAt))
    .limit(1);

  if (!photo) return NextResponse.json({ url: null });

  const url = await getSignedUrl(
    storageClient,
    new GetObjectCommand({
      Bucket: storageBucket,
      Key: photo.objectKey,
    }),
    { expiresIn: 300 },
  );
  return NextResponse.json({ url }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/pets/[petId]/photo">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { petId } = await params;
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxUploadBytes + 100_000) {
    return NextResponse.json({ error: "La imagen supera el límite de 3 MB." }, { status: 413 });
  }
  const [pet] = await db
    .select({ id: pets.id })
    .from(pets)
    .where(and(eq(pets.id, petId), eq(pets.ownerId, session.user.id), isNull(pets.archivedAt)))
    .limit(1);
  if (!pet) return NextResponse.json({ error: "No encontramos esa mascota." }, { status: 404 });

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("photo");
  } catch {
    return NextResponse.json({ error: "El formulario de imagen no es válido." }, { status: 400 });
  }

  if (!(file instanceof File) || file.size === 0 || file.size > maxUploadBytes) {
    return NextResponse.json({ error: "Elige una imagen de hasta 3 MB." }, { status: 400 });
  }

  let image: Buffer;
  try {
    image = await sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 20_000_000,
      failOn: "error",
    })
      .rotate()
      .resize(800, 800, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return NextResponse.json({ error: "El archivo no es una imagen compatible." }, { status: 400 });
  }

  const objectKey = `pets/${petId}/${randomUUID()}.webp`;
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
    await db.insert(petPhotos).values({
      petId,
      ownerId: session.user.id,
      objectKey,
      contentType: "image/webp",
    });
  } catch (error) {
    try {
      await storageClient.send(new DeleteObjectCommand({ Bucket: storageBucket, Key: objectKey }));
    } catch (cleanupError) {
      console.error("Could not remove an orphaned pet photo object.", cleanupError);
    }
    throw error;
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
