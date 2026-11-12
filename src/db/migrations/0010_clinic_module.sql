CREATE TABLE "appointments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"pet_id" uuid,
	"client_user_id" text,
	"assigned_member_id" uuid,
	"service_type" varchar(40) NOT NULL,
	"reason" varchar(400),
	"owner_notes" varchar(600),
	"clinic_notes" varchar(600),
	"scheduled_for" timestamp with time zone NOT NULL,
	"duration_minutes" integer DEFAULT 30 NOT NULL,
	"status" varchar(20) DEFAULT 'requested' NOT NULL,
	"requested_by_user_id" text NOT NULL,
	"confirmed_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" varchar(300),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "appointments_status_valid" CHECK ("appointments"."status" IN ('requested', 'confirmed', 'completed', 'cancelled', 'no_show')),
	CONSTRAINT "appointments_service_type_valid" CHECK ("appointments"."service_type" IN ('consulta', 'vacunacion', 'desparasitacion', 'cirugia', 'estetica', 'control', 'otro')),
	CONSTRAINT "appointments_duration_valid" CHECK ("appointments"."duration_minutes" BETWEEN 10 AND 240),
	CONSTRAINT "appointments_has_party" CHECK ("appointments"."pet_id" IS NOT NULL OR "appointments"."client_user_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "clinic_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" varchar(16) NOT NULL,
	"display_name" varchar(120) NOT NULL,
	"license_number" varchar(40),
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinic_members_clinic_user_unique" UNIQUE("clinic_id","user_id"),
	CONSTRAINT "clinic_members_role_valid" CHECK ("clinic_members"."role" IN ('owner', 'vet', 'assistant', 'reception')),
	CONSTRAINT "clinic_members_display_name_not_blank" CHECK (char_length(btrim("clinic_members"."display_name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "clinic_patients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"pet_id" uuid NOT NULL,
	"primary_vet_member_id" uuid,
	"file_number" varchar(24),
	"chronic_notes" varchar(1000),
	"status" varchar(16) DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinic_patients_clinic_pet_unique" UNIQUE("clinic_id","pet_id"),
	CONSTRAINT "clinic_patients_status_valid" CHECK ("clinic_patients"."status" IN ('active', 'inactive'))
);
--> statement-breakpoint
CREATE TABLE "clinic_services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"category" varchar(40) NOT NULL,
	"price_cents" integer NOT NULL,
	"duration_minutes" integer DEFAULT 30 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinic_services_clinic_name_unique" UNIQUE("clinic_id","name"),
	CONSTRAINT "clinic_services_category_valid" CHECK ("clinic_services"."category" IN ('consulta', 'vacunacion', 'desparasitacion', 'cirugia', 'estetica', 'laboratorio', 'otro')),
	CONSTRAINT "clinic_services_price_not_negative" CHECK ("clinic_services"."price_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "clinical_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"pet_id" uuid NOT NULL,
	"appointment_id" uuid,
	"author_member_id" uuid NOT NULL,
	"entry_type" varchar(24) NOT NULL,
	"title" varchar(160) NOT NULL,
	"body" varchar(4000) NOT NULL,
	"weight_kg" numeric(5, 2),
	"temperature_c" numeric(4, 1),
	"heart_rate_bpm" integer,
	"diagnosis" varchar(1000),
	"treatment" varchar(1000),
	"follow_up_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinical_entries_type_valid" CHECK ("clinical_entries"."entry_type" IN ('consulta', 'vacunacion', 'desparasitacion', 'cirugia', 'estetica', 'nota', 'laboratorio')),
	CONSTRAINT "clinical_entries_title_not_blank" CHECK (char_length(btrim("clinical_entries"."title")) > 0),
	CONSTRAINT "clinical_entries_body_not_blank" CHECK (char_length(btrim("clinical_entries"."body")) > 0),
	CONSTRAINT "clinical_entries_weight_valid" CHECK ("clinical_entries"."weight_kg" IS NULL OR ("clinical_entries"."weight_kg" > 0 AND "clinical_entries"."weight_kg" <= 200))
);
--> statement-breakpoint
CREATE TABLE "clinics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(80) NOT NULL,
	"name" varchar(120) NOT NULL,
	"legal_name" varchar(160),
	"ruc" varchar(11),
	"phone" varchar(30),
	"email" varchar(160),
	"address" varchar(240),
	"district" varchar(100),
	"city" varchar(100) DEFAULT 'Lima' NOT NULL,
	"description" varchar(600),
	"logo_object_key" varchar(300),
	"is_published" boolean DEFAULT false NOT NULL,
	"accepted_walk_ins" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinics_slug_unique" UNIQUE("slug"),
	CONSTRAINT "clinics_slug_not_blank" CHECK (char_length(btrim("clinics"."slug")) > 0),
	CONSTRAINT "clinics_name_not_blank" CHECK (char_length(btrim("clinics"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "invoice_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"appointment_id" uuid,
	"pet_id" uuid,
	"client_user_id" text,
	"service_id" uuid,
	"description" varchar(200) NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"unit_price_cents" integer NOT NULL,
	"status" varchar(16) DEFAULT 'pending' NOT NULL,
	"issued_on" date NOT NULL,
	"paid_at" timestamp with time zone,
	"created_by_member_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoice_lines_status_valid" CHECK ("invoice_lines"."status" IN ('pending', 'paid', 'void')),
	CONSTRAINT "invoice_lines_quantity_valid" CHECK ("invoice_lines"."quantity" > 0),
	CONSTRAINT "invoice_lines_price_not_negative" CHECK ("invoice_lines"."unit_price_cents" >= 0)
);
--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_assigned_member_id_clinic_members_id_fk" FOREIGN KEY ("assigned_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_members" ADD CONSTRAINT "clinic_members_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_patients" ADD CONSTRAINT "clinic_patients_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_patients" ADD CONSTRAINT "clinic_patients_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_patients" ADD CONSTRAINT "clinic_patients_primary_vet_member_id_clinic_members_id_fk" FOREIGN KEY ("primary_vet_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_services" ADD CONSTRAINT "clinic_services_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_entries" ADD CONSTRAINT "clinical_entries_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_entries" ADD CONSTRAINT "clinical_entries_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_entries" ADD CONSTRAINT "clinical_entries_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_entries" ADD CONSTRAINT "clinical_entries_author_member_id_clinic_members_id_fk" FOREIGN KEY ("author_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_service_id_clinic_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."clinic_services"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_created_by_member_id_clinic_members_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appointments_clinic_scheduled_idx" ON "appointments" USING btree ("clinic_id","scheduled_for");--> statement-breakpoint
CREATE INDEX "appointments_client_scheduled_idx" ON "appointments" USING btree ("client_user_id","scheduled_for");--> statement-breakpoint
CREATE INDEX "clinic_members_user_idx" ON "clinic_members" USING btree ("user_id","is_active");--> statement-breakpoint
CREATE INDEX "clinic_patients_clinic_status_idx" ON "clinic_patients" USING btree ("clinic_id","status");--> statement-breakpoint
CREATE INDEX "clinical_entries_pet_created_idx" ON "clinical_entries" USING btree ("pet_id","created_at");--> statement-breakpoint
CREATE INDEX "clinical_entries_clinic_created_idx" ON "clinical_entries" USING btree ("clinic_id","created_at");--> statement-breakpoint
CREATE INDEX "clinics_published_city_idx" ON "clinics" USING btree ("is_published","city");--> statement-breakpoint
CREATE INDEX "invoice_lines_clinic_issued_idx" ON "invoice_lines" USING btree ("clinic_id","issued_on");