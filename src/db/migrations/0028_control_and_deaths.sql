-- Consulta de control y defunción.
--
-- Son dos cosas distintas que hasta hoy se resolvían igual de mal: el control
-- con una atención `nota` (que no tiene motivo, diagnóstico ni exámenes) y la
-- defunción archivando la mascota (que no deja constancia de qué pasó ni de
-- quién autorizó).
--
-- Van en la misma migración porque las dos nacen del mismo hueco: falta
-- distinguir tipos de atención que hoy caben todos en `nota`.

-- Tipo `control` en las atenciones. La restricción es más amplia que la
-- anterior, así que no rompe filas existentes.
ALTER TABLE "clinical_entries" DROP CONSTRAINT IF EXISTS "clinical_entries_type_valid";--> statement-breakpoint
ALTER TABLE "clinical_entries" ADD CONSTRAINT "clinical_entries_type_valid" CHECK ("entry_type" IN ('consulta', 'control', 'vacunacion', 'desparasitacion', 'cirugia', 'estetica', 'nota', 'laboratorio'));--> statement-breakpoint

-- Campos propios de un control: son los que el competidor pide y los que
-- distinguen una revisión posterior de una consulta nueva.
ALTER TABLE "clinical_entries" ADD COLUMN "control_reason" varchar(300);--> statement-breakpoint
ALTER TABLE "clinical_entries" ADD COLUMN "detailed_anamnesis" varchar(2000);--> statement-breakpoint
ALTER TABLE "clinical_entries" ADD COLUMN "exams_requested" varchar(1000);--> statement-breakpoint
-- Atención previa que este control revisa. Opcional: a veces el control llega
-- sin que el paciente haya sido atendido aquí antes.
ALTER TABLE "clinical_entries" ADD COLUMN "previous_entry_id" uuid;--> statement-breakpoint

ALTER TABLE "clinical_entries" ADD CONSTRAINT "clinical_entries_previous_entry_id_fk" FOREIGN KEY ("previous_entry_id") REFERENCES "public"."clinical_entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

-- Defunciones.
--
-- `pets.life_status` dice que está fallecida; esta tabla dice cuándo, dónde,
-- por qué y quién lo autorizó. Un estado sin ese respaldo no sirve para
-- emitir un certificado ni para responderle a un tutor que reclama.
CREATE TABLE "pet_deaths" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "clinic_id" uuid NOT NULL,
  "pet_id" uuid NOT NULL,
  "occurred_at" timestamp with time zone NOT NULL,
  -- Dónde ocurrió: en la clínica, en casa, en la calle.
  "place" varchar(20) NOT NULL,
  "place_detail" varchar(200),
  "cause" varchar(300),
  -- Quién lo certifica y quién lo atestigua. El testigo puede ser el tutor:
  -- en la práctica casi siempre lo es.
  "veterinarian_member_id" uuid,
  "witness_name" varchar(160),
  -- Autorización de cremación/retiro, con su estado. Se guarda la URL del
  -- documento firmado, no el binario, para no cargar la base con imágenes.
  "authorization_status" varchar(16) DEFAULT 'pendiente' NOT NULL,
  "authorization_url" varchar(600),
  "authorization_at" timestamp with time zone,
  "comments" varchar(1000),
  "created_by_member_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

ALTER TABLE "pet_deaths" ADD CONSTRAINT "pet_deaths_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_deaths" ADD CONSTRAINT "pet_deaths_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_deaths" ADD CONSTRAINT "pet_deaths_veterinarian_member_id_clinic_members_id_fk" FOREIGN KEY ("veterinarian_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_deaths" ADD CONSTRAINT "pet_deaths_created_by_member_id_clinic_members_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

CREATE INDEX "pet_deaths_pet_idx" ON "pet_deaths" USING btree ("clinic_id","pet_id","occurred_at");--> statement-breakpoint
-- Una mascota muere una vez. Registrar dos defunciones distintas es un error
-- de tecleo que después contamina los reportes.
CREATE UNIQUE INDEX "pet_deaths_unique_per_pet" ON "pet_deaths" ("pet_id");--> statement-breakpoint

ALTER TABLE "pet_deaths" ADD CONSTRAINT "pet_deaths_place_valid" CHECK ("place" IN ('clinica', 'domicilio', 'calle', 'otro'));--> statement-breakpoint
ALTER TABLE "pet_deaths" ADD CONSTRAINT "pet_deaths_authorization_valid" CHECK ("authorization_status" IN ('pendiente', 'firmada', 'rechazada'));--> statement-breakpoint
-- Una autorización firmada sin fecha no permite reconstruir cuándo se firmó,
-- que es justo lo que se pide cuando hay un reclamo.
ALTER TABLE "pet_deaths" ADD CONSTRAINT "pet_deaths_authorization_coherent" CHECK ("authorization_status" <> 'firmada' OR "authorization_at" IS NOT NULL);
