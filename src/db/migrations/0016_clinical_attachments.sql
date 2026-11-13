-- ---------------------------------------------------------------------------
-- 0016_clinical_attachments.sql
--
-- Adjuntos de la historia clínica: radiografías, análisis de laboratorio,
-- fotos de lesiones. Hasta ahora el veterinario solo podía escribir texto.
--
-- El archivo NO vive en la base: vive en Neon Object Storage y aquí se guarda
-- únicamente su llave (`object_key`), el nombre original y el tipo. Guardar
-- binarios en Postgres haría las copias de seguridad lentas y caras.
--
-- `object_key` es único: dos adjuntos no pueden apuntar al mismo archivo, o
-- borrar uno dejaría al otro con una imagen rota.
-- ---------------------------------------------------------------------------

CREATE TABLE "clinical_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	-- La atención a la que pertenece. Un adjunto sin atención no tiene contexto
	-- clínico, así que es obligatorio.
	"clinical_entry_id" uuid NOT NULL,
	"pet_id" uuid NOT NULL,
	"object_key" varchar(400) NOT NULL,
	"file_name" varchar(200) NOT NULL,
	"mime_type" varchar(120) NOT NULL,
	"size_bytes" integer NOT NULL,
	"kind" varchar(24) DEFAULT 'otro' NOT NULL,
	"caption" varchar(400),
	"uploaded_by_member_id" uuid,
	-- Borrado lógico: un adjunto clínico no se destruye, se marca como eliminado
	-- para conservar la trazabilidad.
	"deleted_at" timestamp with time zone,
	"deleted_by_member_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,

	CONSTRAINT "clinical_attachments_kind_valid" CHECK (
		"kind" IN ('radiografia', 'analisis', 'foto', 'otro')
	),
	CONSTRAINT "clinical_attachments_size_positive" CHECK ("size_bytes" > 0),
	-- 10 MB: suficiente para una radiografía comprimida y evita llenar el
	-- almacenamiento con un archivo elegido por error.
	CONSTRAINT "clinical_attachments_size_limit" CHECK ("size_bytes" <= 10485760),
	CONSTRAINT "clinical_attachments_name_not_blank" CHECK (
		char_length(btrim("file_name")) > 0
	),
	CONSTRAINT "clinical_attachments_mime_valid" CHECK (
		"mime_type" IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
	)
);
--> statement-breakpoint

ALTER TABLE "clinical_attachments"
	ADD CONSTRAINT "clinical_attachments_clinic_id_fkey"
	FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE CASCADE;
--> statement-breakpoint

ALTER TABLE "clinical_attachments"
	ADD CONSTRAINT "clinical_attachments_clinical_entry_id_fkey"
	FOREIGN KEY ("clinical_entry_id") REFERENCES "clinical_entries"("id") ON DELETE CASCADE;
--> statement-breakpoint

ALTER TABLE "clinical_attachments"
	ADD CONSTRAINT "clinical_attachments_pet_id_fkey"
	FOREIGN KEY ("pet_id") REFERENCES "pets"("id") ON DELETE CASCADE;
--> statement-breakpoint

ALTER TABLE "clinical_attachments"
	ADD CONSTRAINT "clinical_attachments_uploaded_by_member_id_fkey"
	FOREIGN KEY ("uploaded_by_member_id") REFERENCES "clinic_members"("id") ON DELETE SET NULL;
--> statement-breakpoint

ALTER TABLE "clinical_attachments"
	ADD CONSTRAINT "clinical_attachments_deleted_by_member_id_fkey"
	FOREIGN KEY ("deleted_by_member_id") REFERENCES "clinic_members"("id") ON DELETE SET NULL;
--> statement-breakpoint

CREATE UNIQUE INDEX "clinical_attachments_object_key_unique"
	ON "clinical_attachments" ("object_key");
CREATE INDEX "clinical_attachments_entry_idx"
	ON "clinical_attachments" ("clinical_entry_id", "created_at");
CREATE INDEX "clinical_attachments_pet_idx"
	ON "clinical_attachments" ("clinic_id", "pet_id") WHERE "deleted_at" IS NULL;
