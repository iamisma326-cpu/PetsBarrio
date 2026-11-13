-- Tratamientos y notas del internamiento.
--
-- La hospitalización tenía constantes, fluidos y signos, pero faltaba lo que
-- se revisa en cada ronda: qué medicamento se le administró y a qué hora, y
-- las notas de turno. Sin eso el internamiento clínico queda a medias.
--
-- Se separan en dos tablas porque son cosas distintas:
--   internamiento_tratamientos → actos con hora, servicio y detalle (se
--                                factura y se audita)
--   internamiento_notas        → texto libre de evolución por turno
CREATE TABLE "internamiento_tratamientos" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "internamiento_id" uuid NOT NULL,
  "registrado_at" timestamp with time zone DEFAULT now() NOT NULL,
  -- Vínculo al catálogo cuando el tratamiento es un servicio de la clínica.
  -- Opcional: muchas veces se anota un fármaco suelto que no está tarifado.
  "service_id" uuid,
  "detalle" varchar(600) NOT NULL,
  "created_by_member_id" uuid
);--> statement-breakpoint

ALTER TABLE "internamiento_tratamientos" ADD CONSTRAINT "internamiento_tratamientos_internamiento_id_fk" FOREIGN KEY ("internamiento_id") REFERENCES "public"."internamientos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internamiento_tratamientos" ADD CONSTRAINT "internamiento_tratamientos_service_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."clinic_services"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internamiento_tratamientos" ADD CONSTRAINT "internamiento_tratamientos_created_by_member_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "internamiento_tratamientos_idx" ON "internamiento_tratamientos" USING btree ("internamiento_id","registrado_at");--> statement-breakpoint
-- Un tratamiento sin detalle no dice nada: el servicio solo no basta, porque
-- "Antibiótico" sin la dosis no se puede administrar.
ALTER TABLE "internamiento_tratamientos" ADD CONSTRAINT "internamiento_tratamientos_detalle_valid" CHECK (length(btrim("detalle")) >= 2);--> statement-breakpoint

CREATE TABLE "internamiento_notas" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "internamiento_id" uuid NOT NULL,
  "registrado_at" timestamp with time zone DEFAULT now() NOT NULL,
  "titulo" varchar(160),
  "cuerpo" varchar(2000) NOT NULL,
  "created_by_member_id" uuid
);--> statement-breakpoint

ALTER TABLE "internamiento_notas" ADD CONSTRAINT "internamiento_notas_internamiento_id_fk" FOREIGN KEY ("internamiento_id") REFERENCES "public"."internamientos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internamiento_notas" ADD CONSTRAINT "internamiento_notas_created_by_member_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "internamiento_notas_idx" ON "internamiento_notas" USING btree ("internamiento_id","registrado_at");--> statement-breakpoint
ALTER TABLE "internamiento_notas" ADD CONSTRAINT "internamiento_notas_cuerpo_valid" CHECK (length(btrim("cuerpo")) >= 2);--> statement-breakpoint
