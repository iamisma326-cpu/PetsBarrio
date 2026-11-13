-- Enlaces públicos de recetas.
--
-- Misma mecánica que `invoice_share_links`: se guarda el hash del token, nunca
-- el token, y el enlace caduca. Tabla aparte porque una receta no es un
-- documento contable y no debe compartir permisos con la caja.
CREATE TABLE "prescription_share_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"prescription_id" uuid NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_by_member_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"access_count" integer DEFAULT 0 NOT NULL,
	"last_access_at" timestamp with time zone,
	CONSTRAINT "prescription_share_links_token_unique" UNIQUE("token_hash"),
	CONSTRAINT "prescription_share_links_access_count_valid" CHECK ("prescription_share_links"."access_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "prescription_share_links" ADD CONSTRAINT "prescription_share_links_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prescription_share_links" ADD CONSTRAINT "prescription_share_links_prescription_id_prescriptions_id_fk" FOREIGN KEY ("prescription_id") REFERENCES "public"."prescriptions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prescription_share_links" ADD CONSTRAINT "prescription_share_links_created_by_member_id_clinic_members_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "prescription_share_links_token_idx" ON "prescription_share_links" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "prescription_share_links_prescription_idx" ON "prescription_share_links" USING btree ("prescription_id");
