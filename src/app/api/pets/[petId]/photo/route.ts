import { randomUUID } from "node:crypto";
import {
  DeleteObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import sharp from "sharp";
import { and, desc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { petPhotos, pets } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { signPetPhotoUrl } from "@/lib/pets/photos";
import { storageBucket, storageClient } from "@/lib/storage";

export const runtime = "nodejs";
export const maxDuration = 20;

const maxUploadBytes = 3 * 1024 * 1024;
const photoIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function findOwnedPet(petId: string, ownerId: string) {
  const [pet] = await db
    .select({ id: pets.id })
    .from(pets)
    .where(and(eq(pets.id, petId), eq(pets.ownerId, ownerId), isNull(pets.archivedAt)))
    .limit(1);
  return pet ?? null;
}

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/pets/[petId]/photo">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { petId } = await params;
  const pet = await findOwnedPet(petId, session.user.id);
  if (!pet) return NextResponse.json({ error: "No encontramos esa mascota." }, { status: 404 });

  const rows = await db
    .select({
      id: petPhotos.id,
      objectKey: petPhotos.objectKey,
      isPrimary: petPhotos.isPrimary,
    })
    .from(petPhotos)
    .where(and(eq(petPhotos.petId, petId), eq(petPhotos.ownerId, session.user.id)))
    .orderBy(desc(petPhotos.isPrimary), desc(petPhotos.createdAt))
    .limit(50);

  const photos = await Promise.all(
    rows.map(async (photo) => ({
      id: photo.id,
      url: await signPetPhotoUrl(photo.objectKey),
      isPrimary: photo.isPrimary,
    })),
  );

  return NextResponse.json({ photos }, { headers: { "Cache-Control": "private, no-store" } });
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
  const pet = await findOwnedPet(petId, session.user.id);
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

  const [existingPhoto] = await db
    .select({ id: petPhotos.id })
    .from(petPhotos)
    .where(and(eq(petPhotos.petId, petId), eq(petPhotos.ownerId, session.user.id)))
    .limit(1);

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
      isPrimary: !existingPhoto,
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

export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/pets/[petId]/photo">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { petId } = await params;
  const pet = await findOwnedPet(petId, session.user.id);
  if (!pet) return NextResponse.json({ error: "No encontramos esa mascota." }, { status: 404 });

  const body = await request.json().catch(() => null);
  const photoId = typeof body?.photoId === "string" ? body.photoId : "";
  if (!photoIdPattern.test(photoId)) {
    return NextResponse.json({ error: "La foto indicada no es válida." }, { status: 400 });
  }

  const photo = await db.transaction(async (tx) => {
    const [ownedPhoto] = await tx
      .select({ id: petPhotos.id })
      .from(petPhotos)
      .where(
        and(
          eq(petPhotos.id, photoId),
          eq(petPhotos.petId, petId),
          eq(petPhotos.ownerId, session.user.id),
        ),
      )
      .limit(1);
    if (!ownedPhoto) return null;

    await tx
      .update(petPhotos)
      .set({ isPrimary: false })
      .where(and(eq(petPhotos.petId, petId), eq(petPhotos.ownerId, session.user.id)));

    const [primary] = await tx
      .update(petPhotos)
      .set({ isPrimary: true })
      .where(eq(petPhotos.id, photoId))
      .returning({ id: petPhotos.id });

    return primary ?? null;
  });

  if (!photo) {
    return NextResponse.json({ error: "No encontramos esa foto entre las de tu mascota." }, { status: 404 });
  }

  return NextResponse.json({ ok: true, photoId: photo.id });
}

export async function DELETE(
  request: Request,
  { params }: RouteContext<"/api/pets/[petId]/photo">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { petId } = await params;
  const pet = await findOwnedPet(petId, session.user.id);
  if (!pet) return NextResponse.json({ error: "No encontramos esa mascota." }, { status: 404 });

  const photoId = new URL(request.url).searchParams.get("photoId") ?? "";
  if (!photoIdPattern.test(photoId)) {
    return NextResponse.json({ error: "La foto indicada no es válida." }, { status: 400 });
  }

  const [photo] = await db
    .select({ id: petPhotos.id, objectKey: petPhotos.objectKey, isPrimary: petPhotos.isPrimary })
    .from(petPhotos)
    .where(
      and(
        eq(petPhotos.id, photoId),
        eq(petPhotos.petId, petId),
        eq(petPhotos.ownerId, session.user.id),
      ),
    )
    .limit(1);

  if (!photo) {
    return NextResponse.json({ error: "No encontramos esa foto entre las de tu mascota." }, { status: 404 });
  }

  await db
    .delete(petPhotos)
    .where(
      and(
        eq(petPhotos.id, photoId),
        eq(petPhotos.petId, petId),
        eq(petPhotos.ownerId, session.user.id),
      ),
    );

  try {
    await storageClient.send(
      new DeleteObjectCommand({ Bucket: storageBucket, Key: photo.objectKey }),
    );
  } catch (error) {
    console.error("Could not remove the deleted pet photo object.", error);
  }

  if (photo.isPrimary) {
    const [nextPhoto] = await db
      .select({ id: petPhotos.id })
      .from(petPhotos)
      .where(and(eq(petPhotos.petId, petId), eq(petPhotos.ownerId, session.user.id)))
      .orderBy(desc(petPhotos.createdAt))
      .limit(1);
    if (nextPhoto) {
      await db
        .update(petPhotos)
        .set({ isPrimary: true })
        .where(eq(petPhotos.id, nextPhoto.id));
    }
  }

  return NextResponse.json({ ok: true });
}
