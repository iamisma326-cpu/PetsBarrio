CREATE TABLE "pet_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pet_id" uuid NOT NULL,
	"owner_id" text NOT NULL,
	"object_key" varchar(300) NOT NULL,
	"content_type" varchar(40) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pet_photos_object_key_unique" UNIQUE("object_key")
);
--> statement-breakpoint
CREATE TABLE "pets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"name" varchar(80) NOT NULL,
	"species_code" varchar(24) NOT NULL,
	"birth_date" date,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "record_share_access_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"grant_id" uuid NOT NULL,
	"accessed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "record_share_grant_scopes" (
	"grant_id" uuid NOT NULL,
	"scope_code" varchar(40) NOT NULL,
	CONSTRAINT "record_share_grant_scopes_grant_id_scope_code_pk" PRIMARY KEY("grant_id","scope_code")
);
--> statement-breakpoint
CREATE TABLE "record_share_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pet_id" uuid NOT NULL,
	"created_by_user_id" text NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"recipient_label" varchar(120),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "record_share_grants_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "record_share_scopes" (
	"code" varchar(40) PRIMARY KEY NOT NULL,
	"label" varchar(80) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "record_share_scopes_label_unique" UNIQUE("label")
);
--> statement-breakpoint
CREATE TABLE "species" (
	"code" varchar(24) PRIMARY KEY NOT NULL,
	"name" varchar(80) NOT NULL,
	CONSTRAINT "species_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "vaccination_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pet_id" uuid NOT NULL,
	"vaccine_code" varchar(48) NOT NULL,
	"administered_on" date NOT NULL,
	"next_due_on" date,
	"recorded_by_user_id" text NOT NULL,
	"verified_at" timestamp with time zone,
	"notes" varchar(500),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vaccine_catalog" (
	"code" varchar(48) PRIMARY KEY NOT NULL,
	"name" varchar(120) NOT NULL,
	"species_code" varchar(24),
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "vaccine_catalog_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "pet_photos" ADD CONSTRAINT "pet_photos_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pets" ADD CONSTRAINT "pets_species_code_species_code_fk" FOREIGN KEY ("species_code") REFERENCES "public"."species"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "record_share_access_events" ADD CONSTRAINT "record_share_access_events_grant_id_record_share_grants_id_fk" FOREIGN KEY ("grant_id") REFERENCES "public"."record_share_grants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "record_share_grant_scopes" ADD CONSTRAINT "record_share_grant_scopes_grant_id_record_share_grants_id_fk" FOREIGN KEY ("grant_id") REFERENCES "public"."record_share_grants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "record_share_grant_scopes" ADD CONSTRAINT "record_share_grant_scopes_scope_code_record_share_scopes_code_fk" FOREIGN KEY ("scope_code") REFERENCES "public"."record_share_scopes"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "record_share_grants" ADD CONSTRAINT "record_share_grants_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vaccination_records" ADD CONSTRAINT "vaccination_records_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vaccination_records" ADD CONSTRAINT "vaccination_records_vaccine_code_vaccine_catalog_code_fk" FOREIGN KEY ("vaccine_code") REFERENCES "public"."vaccine_catalog"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vaccine_catalog" ADD CONSTRAINT "vaccine_catalog_species_code_species_code_fk" FOREIGN KEY ("species_code") REFERENCES "public"."species"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pet_photos_pet_idx" ON "pet_photos" USING btree ("pet_id","created_at");--> statement-breakpoint
CREATE INDEX "pets_owner_created_idx" ON "pets" USING btree ("owner_id","created_at");--> statement-breakpoint
CREATE INDEX "record_share_access_events_grant_date_idx" ON "record_share_access_events" USING btree ("grant_id","accessed_at");--> statement-breakpoint
CREATE INDEX "record_share_grants_pet_idx" ON "record_share_grants" USING btree ("pet_id","expires_at");--> statement-breakpoint
CREATE INDEX "vaccination_records_pet_date_idx" ON "vaccination_records" USING btree ("pet_id","administered_on");