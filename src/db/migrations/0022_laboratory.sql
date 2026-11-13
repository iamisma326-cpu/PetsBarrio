-- Laboratorio: pedido de exámenes con líneas de resultado.
--
-- El flujo real de una clínica es: el veterinario pide un hemograma durante la
-- consulta, la muestra sale a un laboratorio externo, y días después llega un
-- PDF que hay que adjuntar al historial y mandar al tutor por WhatsApp.
--
-- Hasta ahora eso se anotaba en el texto libre de la consulta y el PDF se
-- adjuntaba como archivo suelto: no se sabía qué se pidió, si ya volvió, ni
-- qué resultado salió. Un pedido con líneas permite ver de un vistazo lo que
-- está pendiente y lo que ya está listo.
CREATE TABLE "lab_orders" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "clinic_id" uuid NOT NULL,
  "pet_id" uuid NOT NULL,
  -- La consulta que originó el pedido. Opcional: se puede pedir un control
  -- sin que haya una atención de por medio.
  "clinical_entry_id" uuid,
  "requested_by_member_id" uuid,
  "lab_name" varchar(160),
  "status" varchar(20) DEFAULT 'pendiente' NOT NULL,
  "requested_on" date NOT NULL,
  "notes" varchar(1000),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_clinical_entry_id_clinical_entries_id_fk" FOREIGN KEY ("clinical_entry_id") REFERENCES "public"."clinical_entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_requested_by_member_id_clinic_members_id_fk" FOREIGN KEY ("requested_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

CREATE INDEX "lab_orders_clinic_status_idx" ON "lab_orders" USING btree ("clinic_id","status","requested_on");--> statement-breakpoint
CREATE INDEX "lab_orders_pet_idx" ON "lab_orders" USING btree ("clinic_id","pet_id","requested_on");--> statement-breakpoint

-- 'entregado' y no 'completado' porque lo que importa operativamente es si el
-- tutor ya recibió el resultado, no solo si el laboratorio terminó.
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_status_valid" CHECK ("status" IN ('pendiente', 'en_proceso', 'listo', 'entregado', 'cancelado'));--> statement-breakpoint

CREATE TABLE "lab_order_lines" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL,
  "position" integer DEFAULT 0 NOT NULL,
  "exam_name" varchar(160) NOT NULL,
  "instructions" varchar(400),
  "result_text" varchar(2000),
  -- Un adjunto opcional: el PDF del laboratorio, o la foto de una tira
  -- reactiva tomada con el celular.
  "attachment_id" uuid,
  "resulted_on" date
);--> statement-breakpoint

ALTER TABLE "lab_order_lines" ADD CONSTRAINT "lab_order_lines_order_id_lab_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."lab_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_order_lines" ADD CONSTRAINT "lab_order_lines_attachment_id_clinical_attachments_id_fk" FOREIGN KEY ("attachment_id") REFERENCES "public"."clinical_attachments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

CREATE INDEX "lab_order_lines_order_idx" ON "lab_order_lines" USING btree ("order_id","position");--> statement-breakpoint
ALTER TABLE "lab_order_lines" ADD CONSTRAINT "lab_order_lines_exam_not_blank" CHECK (char_length(btrim("exam_name")) > 0);
