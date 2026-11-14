import "server-only";

import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { and, desc, eq, isNull } from "drizzle-orm";

import { db } from "@/db/client";
import { clinicalAttachments, clinicalEntries } from "@/db/schema";
import { storageBucket, storageClient } from "@/lib/storage";

import { signPetPhotoUrl } from "@/lib/pets/photos";

export type AttachmentSummary = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  kind: string;
  caption: string | null;
  createdAt: Date;
  /** Null en los adjuntos de laboratorio, que no cuelgan de una consulta. */
  clinicalEntryId: string | null;
  /** URL firmada temporal; se genera al listar. */
  url: string;
};

/**
 * Adjuntos de una mascota, agrupables por atención.
 *
 * La URL se firma con caducidad corta y se regenera en cada listado: así un
 * enlace filtrado deja de servir, y el bucket puede seguir siendo privado.
 */
export async function listPetAttachments(
  clinicId: string,
  petId: string,
): Promise<AttachmentSummary[]> {
  const rows = await db
    .select({
      id: clinicalAttachments.id,
      objectKey: clinicalAttachments.objectKey,
      fileName: clinicalAttachments.fileName,
      mimeType: clinicalAttachments.mimeType,
      sizeBytes: clinicalAttachments.sizeBytes,
      kind: clinicalAttachments.kind,
      caption: clinicalAttachments.caption,
      createdAt: clinicalAttachments.createdAt,
      clinicalEntryId: clinicalAttachments.clinicalEntryId,
    })
    .from(clinicalAttachments)
    .where(
      and(
        eq(clinicalAttachments.clinicId, clinicId),
        eq(clinicalAttachments.petId, petId),
        // Los borrados lógicamente no se muestran.
        isNull(clinicalAttachments.deletedAt),
      ),
    )
    .orderBy(desc(clinicalAttachments.createdAt))
    .limit(200);

  return Promise.all(
    rows.map(async ({ objectKey, ...row }) => ({
      ...row,
      url: await signPetPhotoUrl(objectKey, 60 * 60),
    })),
  );
}

/** Comprueba que la atención pertenezca a la clínica y a la mascota. */
export async function findEntryForPet(clinicId: string, petId: string, entryId: string) {
  const [entry] = await db
    .select({ id: clinicalEntries.id })
    .from(clinicalEntries)
    .where(
      and(
        eq(clinicalEntries.id, entryId),
        eq(clinicalEntries.clinicId, clinicId),
        eq(clinicalEntries.petId, petId),
      ),
    )
    .limit(1);

  return entry ?? null;
}

/**
 * Borrado lógico.
 *
 * El archivo se elimina del almacenamiento y la fila se marca como eliminada:
 * la historia clínica conserva el rastro de que hubo un adjunto, sin dejar la
 * imagen accesible.
 */
export async function softDeleteAttachment(input: {
  clinicId: string;
  petId: string;
  attachmentId: string;
  memberId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const [attachment] = await db
    .select({ id: clinicalAttachments.id, objectKey: clinicalAttachments.objectKey })
    .from(clinicalAttachments)
    .where(
      and(
        eq(clinicalAttachments.id, input.attachmentId),
        eq(clinicalAttachments.clinicId, input.clinicId),
        eq(clinicalAttachments.petId, input.petId),
        isNull(clinicalAttachments.deletedAt),
      ),
    )
    .limit(1);

  if (!attachment) {
    return { ok: false, error: "No encontramos ese archivo." };
  }

  await db
    .update(clinicalAttachments)
    .set({ deletedAt: new Date(), deletedByMemberId: input.memberId })
    .where(eq(clinicalAttachments.id, attachment.id));

  // Si falla el borrado del objeto, el adjunto ya no se muestra igual y el
  // archivo queda huérfano: se puede limpiar después, pero no se rompe la ficha.
  try {
    await storageClient.send(
      new DeleteObjectCommand({ Bucket: storageBucket, Key: attachment.objectKey }),
    );
  } catch {
    // Silencioso a propósito: ver comentario arriba.
  }

  return { ok: true };
}
