import "server-only";

import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { storageBucket, storageClient } from "@/lib/storage";

export function signPetPhotoUrl(objectKey: string, expiresIn = 3600) {
  return getSignedUrl(
    storageClient,
    new GetObjectCommand({ Bucket: storageBucket, Key: objectKey }),
    { expiresIn },
  );
}
