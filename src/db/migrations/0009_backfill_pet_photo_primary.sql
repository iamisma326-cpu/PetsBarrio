UPDATE "pet_photos" AS photo
SET "is_primary" = true
WHERE photo."id" IN (
  SELECT DISTINCT ON ("pet_id") "id"
  FROM "pet_photos"
  ORDER BY "pet_id", "created_at" DESC
);
