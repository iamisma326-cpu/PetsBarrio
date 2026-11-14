-- Triaje como atención propia.
--
-- Hasta ahora el triaje eran cuatro campos dentro de la consulta, que escribe
-- el veterinario. En la práctica lo hace el técnico antes de que el
-- veterinario vea al paciente, y de ahí sale una recomendación (vacunar,
-- desparasitar, control anual) que es trabajo futuro, no un dato pasado.
--
-- Se guarda aparte de `clinical_entries` porque un triaje existe aunque no
-- llegue a haber consulta: si el paciente se va sin ser atendido, el registro
-- de cómo llegó sigue siendo información clínica válida.
CREATE TABLE "triages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "clinic_id" uuid NOT NULL,
  "pet_id" uuid NOT NULL,
  -- Si el triaje acaba en consulta, se enlaza para poder leerlos juntos.
  "clinical_entry_id" uuid,
  "appointment_id" uuid,
  "attended_by_member_id" uuid,
  "attended_at" timestamp with time zone DEFAULT now() NOT NULL,
  "status" varchar(16) DEFAULT 'pendiente' NOT NULL,

  -- Constantes del momento.
  "weight_kg" numeric(5, 2),
  "temperature_c" numeric(4, 1),
  "fc_lpm" integer,
  "fr_rpm" integer,
  "tllc_segundos" integer,
  "hydration" varchar(20),
  "pain_score" integer,

  -- Examen por sistema, con vocabulario cerrado. Se guardan como listas de
  -- hallazgos porque un mismo sistema puede tener varios a la vez (alopecia
  -- Y costras Y pulgas), y un campo de texto libre no se puede contar.
  "eyes" jsonb,
  "ears" jsonb,
  "skin" jsonb,
  "mouth" jsonb,
  "coat" jsonb,

  -- Recomendaciones del técnico: es trabajo pendiente, no diagnóstico.
  "recommendations" jsonb,
  "notes" varchar(1000),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

ALTER TABLE "triages" ADD CONSTRAINT "triages_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triages" ADD CONSTRAINT "triages_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triages" ADD CONSTRAINT "triages_clinical_entry_id_clinical_entries_id_fk" FOREIGN KEY ("clinical_entry_id") REFERENCES "public"."clinical_entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triages" ADD CONSTRAINT "triages_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triages" ADD CONSTRAINT "triages_attended_by_member_id_clinic_members_id_fk" FOREIGN KEY ("attended_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

CREATE INDEX "triages_clinic_day_idx" ON "triages" USING btree ("clinic_id","attended_at");--> statement-breakpoint
CREATE INDEX "triages_pet_idx" ON "triages" USING btree ("clinic_id","pet_id","attended_at");--> statement-breakpoint

ALTER TABLE "triages" ADD CONSTRAINT "triages_status_valid" CHECK ("status" IN ('pendiente', 'atendido', 'descartado'));--> statement-breakpoint
ALTER TABLE "triages" ADD CONSTRAINT "triages_hydration_valid" CHECK ("hydration" IS NULL OR "hydration" IN ('normal', 'leve', 'moderada', 'severa'));--> statement-breakpoint
-- La escala de dolor va de 0 a 10; fuera de ahí es un error de tecleo y no
-- un dolor extremo.
ALTER TABLE "triages" ADD CONSTRAINT "triages_pain_valid" CHECK ("pain_score" IS NULL OR ("pain_score" BETWEEN 0 AND 10));--> statement-breakpoint
-- Rango amplio a propósito: marcar como alarma una temperatura de 39.2 en un
-- gato entrenaría al personal a ignorar las alarmas. Aquí solo se atajan
-- valores imposibles o incompatibles con la vida.
ALTER TABLE "triages" ADD CONSTRAINT "triages_temperature_valid" CHECK ("temperature_c" IS NULL OR ("temperature_c" BETWEEN 30 AND 45));--> statement-breakpoint
ALTER TABLE "triages" ADD CONSTRAINT "triages_weight_valid" CHECK ("weight_kg" IS NULL OR ("weight_kg" > 0 AND "weight_kg" <= 200));--> statement-breakpoint
ALTER TABLE "triages" ADD CONSTRAINT "triages_fc_valid" CHECK ("fc_lpm" IS NULL OR ("fc_lpm" BETWEEN 20 AND 400));--> statement-breakpoint
ALTER TABLE "triages" ADD CONSTRAINT "triages_fr_valid" CHECK ("fr_rpm" IS NULL OR ("fr_rpm" BETWEEN 4 AND 200));--> statement-breakpoint
ALTER TABLE "triages" ADD CONSTRAINT "triages_tllc_valid" CHECK ("tllc_segundos" IS NULL OR ("tllc_segundos" BETWEEN 1 AND 10));
