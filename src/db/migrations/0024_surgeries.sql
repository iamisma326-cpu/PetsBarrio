-- Cirugías: procedimientos programados con su propio ciclo de vida.
--
-- Una cirugía no es una cita: tiene preparación previa (ayuno, exámenes),
-- una hora de quirófano, un tipo de anestesia y un postoperatorio. Meterla en
-- `appointments` obligaría a que una cita tuviera anestesia y estado
-- quirúrgico, y a que el calendario de consultas cargara con campos que no usa.
--
-- Se vincula a una consulta cuando la cirugía nace de una atención, igual que
-- laboratorio y hospitalización.
CREATE TABLE "surgeries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "clinic_id" uuid NOT NULL,
  "pet_id" uuid NOT NULL,
  "clinical_entry_id" uuid,
  "surgeon_member_id" uuid,
  "procedure_name" varchar(200) NOT NULL,
  "scheduled_at" timestamp with time zone NOT NULL,
  "anesthesia_type" varchar(30) DEFAULT 'general' NOT NULL,
  "status" varchar(20) DEFAULT 'programada' NOT NULL,
  -- Ayuno y preparación: se anotan antes y se consultan el día de la cirugía.
  "preparation" varchar(600),
  -- Lo que se encontró y se hizo durante el acto quirúrgico.
  "findings" varchar(2000),
  "observations" varchar(2000),
  "started_at" timestamp with time zone,
  "finished_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

ALTER TABLE "surgeries" ADD CONSTRAINT "surgeries_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surgeries" ADD CONSTRAINT "surgeries_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surgeries" ADD CONSTRAINT "surgeries_clinical_entry_id_clinical_entries_id_fk" FOREIGN KEY ("clinical_entry_id") REFERENCES "public"."clinical_entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surgeries" ADD CONSTRAINT "surgeries_surgeon_member_id_clinic_members_id_fk" FOREIGN KEY ("surgeon_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

CREATE INDEX "surgeries_clinic_status_idx" ON "surgeries" USING btree ("clinic_id","status","scheduled_at");--> statement-breakpoint
CREATE INDEX "surgeries_pet_idx" ON "surgeries" USING btree ("clinic_id","pet_id","scheduled_at");--> statement-breakpoint

ALTER TABLE "surgeries" ADD CONSTRAINT "surgeries_status_valid" CHECK ("status" IN ('programada', 'en_curso', 'completada', 'cancelada', 'suspendida'));--> statement-breakpoint
ALTER TABLE "surgeries" ADD CONSTRAINT "surgeries_anesthesia_valid" CHECK ("anesthesia_type" IN ('general', 'local', 'sedacion', 'epidural', 'regional'));--> statement-breakpoint
-- Una cirugía terminada tiene que tener hora de fin; si no, quedó abierta y
-- ocupa quirófano para siempre en la agenda.
ALTER TABLE "surgeries" ADD CONSTRAINT "surgeries_finish_coherente" CHECK (("status" <> 'completada') OR ("finished_at" IS NOT NULL));
