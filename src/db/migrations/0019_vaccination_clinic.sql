-- Vacunas aplicadas por una clínica.
--
-- Hasta ahora `vaccination_records` solo registraba lo que el tutor anotaba
-- en su pasaporte, sin decir quién lo aplicó. Con estas dos columnas la
-- ficha del paciente puede distinguir lo que hizo este establecimiento de lo
-- que el dueño reportó por su cuenta.
--
-- Ambas son nulables: los registros antiguos (y los que crea el tutor) no
-- tienen clínica, y forzar un valor obligaría a inventar uno.
ALTER TABLE "vaccination_records" ADD COLUMN "clinic_id" uuid;--> statement-breakpoint
ALTER TABLE "vaccination_records" ADD COLUMN "recorded_by_member_id" uuid;--> statement-breakpoint
ALTER TABLE "vaccination_records" ADD CONSTRAINT "vaccination_records_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vaccination_records" ADD CONSTRAINT "vaccination_records_recorded_by_member_id_clinic_members_id_fk" FOREIGN KEY ("recorded_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "vaccination_records_clinic_idx" ON "vaccination_records" USING btree ("clinic_id","administered_on");
