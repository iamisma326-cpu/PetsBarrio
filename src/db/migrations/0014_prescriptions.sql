-- ---------------------------------------------------------------------------
-- 0014_prescriptions.sql
--
-- Recetas estructuradas. Hasta ahora el tratamiento era un campo de texto
-- libre (`clinical_entries.treatment`), donde cabia cualquier cosa y no se
-- podia imprimir ni consultar por medicamento.
--
-- Modelo:
--   prescriptions      — la receta: pertenece a una atencion y a una mascota.
--   prescription_items — cada medicamento con dosis, frecuencia y duracion.
--
-- La receta SIEMPRE se asocia a una entrada de historia clinica: una receta
-- sin consulta detras no es defendible legalmente ni clinicamente.
-- ---------------------------------------------------------------------------

CREATE TABLE "prescriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"clinical_entry_id" uuid NOT NULL,
	"pet_id" uuid NOT NULL,
	"prescribed_by_member_id" uuid NOT NULL,
	-- Indicaciones generales para el tutor (no por medicamento).
	"instructions" varchar(1000),
	-- Fecha hasta la que vale la receta.
	"valid_until" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prescriptions_instructions_not_blank" CHECK (
		"instructions" IS NULL OR char_length(btrim("instructions")) > 0
	)
);
--> statement-breakpoint

ALTER TABLE "prescriptions"
	ADD CONSTRAINT "prescriptions_clinic_id_fkey"
	FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE CASCADE;
--> statement-breakpoint

ALTER TABLE "prescriptions"
	ADD CONSTRAINT "prescriptions_clinical_entry_id_fkey"
	FOREIGN KEY ("clinical_entry_id") REFERENCES "clinical_entries"("id") ON DELETE CASCADE;
--> statement-breakpoint

ALTER TABLE "prescriptions"
	ADD CONSTRAINT "prescriptions_pet_id_fkey"
	FOREIGN KEY ("pet_id") REFERENCES "pets"("id") ON DELETE RESTRICT;
--> statement-breakpoint

ALTER TABLE "prescriptions"
	ADD CONSTRAINT "prescriptions_prescribed_by_member_id_fkey"
	FOREIGN KEY ("prescribed_by_member_id") REFERENCES "clinic_members"("id") ON DELETE RESTRICT;
--> statement-breakpoint

CREATE INDEX "prescriptions_pet_idx" ON "prescriptions" ("clinic_id", "pet_id", "created_at");
CREATE INDEX "prescriptions_entry_idx" ON "prescriptions" ("clinical_entry_id");
--> statement-breakpoint

CREATE TABLE "prescription_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"prescription_id" uuid NOT NULL,
	-- Orden de aparicion en la receta impresa.
	"position" integer DEFAULT 0 NOT NULL,
	"medication_name" varchar(160) NOT NULL,
	-- Presentacion: "Jarabe 120 ml", "Tableta 500 mg". Opcional.
	"presentation" varchar(120),
	-- Dosis por toma: "1 tableta", "2.5 ml".
	"dose" varchar(80) NOT NULL,
	-- Cada cuantas horas: "cada 8 horas", "cada 12 h".
	"frequency" varchar(80) NOT NULL,
	"duration_days" integer,
	"quantity" varchar(40),
	"notes" varchar(400),
	CONSTRAINT "prescription_items_name_not_blank" CHECK (
		char_length(btrim("medication_name")) > 0
	),
	CONSTRAINT "prescription_items_dose_not_blank" CHECK (
		char_length(btrim("dose")) > 0
	),
	CONSTRAINT "prescription_items_frequency_not_blank" CHECK (
		char_length(btrim("frequency")) > 0
	),
	CONSTRAINT "prescription_items_duration_valid" CHECK (
		"duration_days" IS NULL OR "duration_days" BETWEEN 1 AND 365
	),
	CONSTRAINT "prescription_items_position_valid" CHECK ("position" >= 0)
);
--> statement-breakpoint

ALTER TABLE "prescription_items"
	ADD CONSTRAINT "prescription_items_prescription_id_fkey"
	FOREIGN KEY ("prescription_id") REFERENCES "prescriptions"("id") ON DELETE CASCADE;
--> statement-breakpoint

CREATE INDEX "prescription_items_prescription_idx"
	ON "prescription_items" ("prescription_id", "position");
