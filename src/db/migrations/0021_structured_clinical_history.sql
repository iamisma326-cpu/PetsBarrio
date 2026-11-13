-- Historia clínica estructurada.
--
-- 1) `fr_rpm`: la frecuencia respiratoria faltaba entre las constantes. Sin
--    ella no se puede valorar una dificultad respiratoria, que es una de las
--    urgencias más frecuentes en consulta.
--
-- 2) `clinical_plan_lines`: el tratamiento era un campo de texto libre donde
--    no se podía distinguir el medicamento de la dosis ni de la duración. Con
--    líneas separadas el plan se imprime, se revisa y se cruza con la receta
--    sin volver a teclearlo.
ALTER TABLE "clinical_entries" ADD COLUMN "respiratory_rate_rpm" integer;--> statement-breakpoint
ALTER TABLE "clinical_entries" ADD CONSTRAINT "clinical_entries_respiratory_valid" CHECK ("respiratory_rate_rpm" IS NULL OR ("respiratory_rate_rpm" >= 4 AND "respiratory_rate_rpm" <= 240));--> statement-breakpoint
CREATE TABLE "clinical_plan_lines" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "entry_id" uuid NOT NULL,
  "position" integer DEFAULT 0 NOT NULL,
  "item" varchar(160) NOT NULL,
  "dose" varchar(80),
  "frequency" varchar(80),
  "duration_days" integer,
  "instructions" varchar(400)
);--> statement-breakpoint
ALTER TABLE "clinical_plan_lines" ADD CONSTRAINT "clinical_plan_lines_entry_id_clinical_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."clinical_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clinical_plan_lines_entry_idx" ON "clinical_plan_lines" USING btree ("entry_id","position");--> statement-breakpoint
ALTER TABLE "clinical_plan_lines" ADD CONSTRAINT "clinical_plan_lines_item_not_blank" CHECK (char_length(btrim("item")) > 0);--> statement-breakpoint
ALTER TABLE "clinical_plan_lines" ADD CONSTRAINT "clinical_plan_lines_duration_valid" CHECK ("duration_days" IS NULL OR ("duration_days" >= 1 AND "duration_days" <= 365));
