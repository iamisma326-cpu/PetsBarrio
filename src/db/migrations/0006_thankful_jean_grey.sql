ALTER TABLE "pets" ADD COLUMN "weight_kg" numeric(5, 2);--> statement-breakpoint
ALTER TABLE "pets" ADD COLUMN "allergies" varchar(500);--> statement-breakpoint
ALTER TABLE "pets" ADD COLUMN "medical_conditions" varchar(500);--> statement-breakpoint
ALTER TABLE "pets" ADD COLUMN "notes" varchar(500);--> statement-breakpoint
ALTER TABLE "pets" ADD CONSTRAINT "pets_weight_kg_valid" CHECK ("pets"."weight_kg" IS NULL OR ("pets"."weight_kg" > 0 AND "pets"."weight_kg" <= 200));--> statement-breakpoint
ALTER TABLE "pets" ADD CONSTRAINT "pets_allergies_not_blank" CHECK ("pets"."allergies" IS NULL OR char_length(btrim("pets"."allergies")) > 0);--> statement-breakpoint
ALTER TABLE "pets" ADD CONSTRAINT "pets_medical_conditions_not_blank" CHECK ("pets"."medical_conditions" IS NULL OR char_length(btrim("pets"."medical_conditions")) > 0);--> statement-breakpoint
ALTER TABLE "pets" ADD CONSTRAINT "pets_notes_not_blank" CHECK ("pets"."notes" IS NULL OR char_length(btrim("pets"."notes")) > 0);