-- Hospitalización: internamiento con seguimiento clínico continuo.
--
-- Un paciente internado no se atiende en una sola consulta: se le toman
-- constantes varias veces al día, se le ponen fluidos que duran horas, hace
-- heces y vómitos que hay que anotar, y cada día evoluciona. Guardar eso en el
-- texto libre de una atención pierde la serie temporal, que es justo lo que
-- permite ver si el paciente mejora.
--
-- Cuatro tablas, una por panel:
--   internamientos           → la estancia (ingreso, alta, ubicación, estado)
--   internamiento_evoluciones → constantes vitales en el tiempo
--   internamiento_fluidos     → fluidoterapia con vía, volumen y goteo
--   internamiento_signos      → heces, orina, vómito, mucosas, apetito
CREATE TABLE "internamientos" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "clinic_id" uuid NOT NULL,
  "pet_id" uuid NOT NULL,
  -- Consulta que originó el ingreso. Opcional, igual que en laboratorio.
  "clinical_entry_id" uuid,
  "responsable_member_id" uuid,
  "motivo_ingreso" varchar(400) NOT NULL,
  "diagnostico_ingreso" varchar(600),
  "ubicacion" varchar(120),
  "estado" varchar(20) DEFAULT 'activo' NOT NULL,
  "ingresado_at" timestamp with time zone NOT NULL,
  "alta_at" timestamp with time zone,
  "notas" varchar(2000),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

ALTER TABLE "internamientos" ADD CONSTRAINT "internamientos_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internamientos" ADD CONSTRAINT "internamientos_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internamientos" ADD CONSTRAINT "internamientos_clinical_entry_id_clinical_entries_id_fk" FOREIGN KEY ("clinical_entry_id") REFERENCES "public"."clinical_entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internamientos" ADD CONSTRAINT "internamientos_responsable_member_id_clinic_members_id_fk" FOREIGN KEY ("responsable_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

CREATE INDEX "internamientos_clinic_estado_idx" ON "internamientos" USING btree ("clinic_id","estado","ingresado_at");--> statement-breakpoint
CREATE INDEX "internamientos_pet_idx" ON "internamientos" USING btree ("clinic_id","pet_id","ingresado_at");--> statement-breakpoint
ALTER TABLE "internamientos" ADD CONSTRAINT "internamientos_estado_valid" CHECK ("estado" IN ('activo', 'alta', 'fallecido', 'cancelado'));--> statement-breakpoint
-- Un internamiento activo no puede tener fecha de alta: si la tiene, es que
-- ya se cerró y el estado quedó sin actualizar.
ALTER TABLE "internamientos" ADD CONSTRAINT "internamientos_alta_coherente" CHECK (("alta_at" IS NOT NULL) = ("estado" IN ('alta', 'fallecido')));--> statement-breakpoint

CREATE TABLE "internamiento_evoluciones" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "internamiento_id" uuid NOT NULL,
  "registrado_at" timestamp with time zone DEFAULT now() NOT NULL,
  "peso_kg" numeric(5, 2),
  "temperatura_c" numeric(4, 1),
  "fc_lpm" integer,
  "fr_rpm" integer,
  -- Presión arterial: la sistólica y la diastólica por separado; la media se
  -- calcula, no se guarda, para que no pueda contradecir a las otras dos.
  "pas" integer,
  "pad" integer,
  -- Tiempo de llenado capilar. Se mide en segundos y es el signo más rápido
  -- de deshidratación o shock.
  "tllc_segundos" numeric(4, 1),
  "deshidratacion_pct" numeric(4, 1),
  "evolucion" varchar(2000),
  "created_by_member_id" uuid
);--> statement-breakpoint

ALTER TABLE "internamiento_evoluciones" ADD CONSTRAINT "internamiento_evoluciones_internamiento_id_fk" FOREIGN KEY ("internamiento_id") REFERENCES "public"."internamientos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internamiento_evoluciones" ADD CONSTRAINT "internamiento_evoluciones_created_by_member_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "internamiento_evoluciones_idx" ON "internamiento_evoluciones" USING btree ("internamiento_id","registrado_at");--> statement-breakpoint

CREATE TABLE "internamiento_fluidos" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "internamiento_id" uuid NOT NULL,
  "registrado_at" timestamp with time zone DEFAULT now() NOT NULL,
  "solucion" varchar(160) NOT NULL,
  -- Cristaloide o coloide: cambia cuánto volumen se puede pasar y cuánto
  -- tarda en salir del vaso.
  "tipo" varchar(20) DEFAULT 'cristaloide' NOT NULL,
  "via" varchar(20) DEFAULT 'iv_periferica' NOT NULL,
  "volumen_ml" integer,
  "goteo_gtt_min" integer,
  "duracion_horas" numeric(5, 1),
  "aditivos" varchar(400),
  "created_by_member_id" uuid
);--> statement-breakpoint

ALTER TABLE "internamiento_fluidos" ADD CONSTRAINT "internamiento_fluidos_internamiento_id_fk" FOREIGN KEY ("internamiento_id") REFERENCES "public"."internamientos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internamiento_fluidos" ADD CONSTRAINT "internamiento_fluidos_created_by_member_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "internamiento_fluidos_idx" ON "internamiento_fluidos" USING btree ("internamiento_id","registrado_at");--> statement-breakpoint
ALTER TABLE "internamiento_fluidos" ADD CONSTRAINT "internamiento_fluidos_tipo_valid" CHECK ("tipo" IN ('cristaloide', 'coloide', 'mantenimiento', 'otro'));--> statement-breakpoint
ALTER TABLE "internamiento_fluidos" ADD CONSTRAINT "internamiento_fluidos_via_valid" CHECK ("via" IN ('iv_periferica', 'iv_central', 'intraosea', 'oral'));--> statement-breakpoint

CREATE TABLE "internamiento_signos" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "internamiento_id" uuid NOT NULL,
  "registrado_at" timestamp with time zone DEFAULT now() NOT NULL,
  "mucosas" varchar(20),
  "heces" varchar(20),
  "bristol" integer,
  "vomito" integer,
  "diarrea" integer,
  "orina_ml" integer,
  "agua" varchar(12),
  "alimento" varchar(12),
  "glucemia_mg_dl" integer,
  "notas" varchar(600),
  "created_by_member_id" uuid
);--> statement-breakpoint

ALTER TABLE "internamiento_signos" ADD CONSTRAINT "internamiento_signos_internamiento_id_fk" FOREIGN KEY ("internamiento_id") REFERENCES "public"."internamientos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internamiento_signos" ADD CONSTRAINT "internamiento_signos_created_by_member_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "internamiento_signos_idx" ON "internamiento_signos" USING btree ("internamiento_id","registrado_at");--> statement-breakpoint
ALTER TABLE "internamiento_signos" ADD CONSTRAINT "internamiento_signos_mucosas_valid" CHECK ("mucosas" IS NULL OR "mucosas" IN ('rosadas', 'rosadas_palidas', 'palidas', 'cianoticas', 'ictericas', 'congestionadas', 'hemorragicas'));--> statement-breakpoint
ALTER TABLE "internamiento_signos" ADD CONSTRAINT "internamiento_signos_heces_valid" CHECK ("heces" IS NULL OR "heces" IN ('normal', 'pastosa', 'diarrea', 'hemorragica', 'melena', 'ausente'));--> statement-breakpoint
ALTER TABLE "internamiento_signos" ADD CONSTRAINT "internamiento_signos_bristol_valid" CHECK ("bristol" IS NULL OR "bristol" BETWEEN 1 AND 7);--> statement-breakpoint
ALTER TABLE "internamiento_signos" ADD CONSTRAINT "internamiento_signos_consumo_valid" CHECK (("agua" IS NULL OR "agua" IN ('ausente', 'poco', 'normal', 'abundante')) AND ("alimento" IS NULL OR "alimento" IN ('ausente', 'poco', 'normal', 'abundante')));
