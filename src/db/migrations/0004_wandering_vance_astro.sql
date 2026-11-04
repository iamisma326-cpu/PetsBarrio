CREATE TABLE "pet_breeds" (
	"code" varchar(48) PRIMARY KEY NOT NULL,
	"species_code" varchar(24) NOT NULL,
	"name" varchar(100) NOT NULL,
	CONSTRAINT "pet_breeds_code_species_unique" UNIQUE("code","species_code"),
	CONSTRAINT "pet_breeds_species_name_unique" UNIQUE("species_code","name")
);
--> statement-breakpoint
ALTER TABLE "pets" ADD COLUMN "breed_code" varchar(48);--> statement-breakpoint
ALTER TABLE "pets" ADD COLUMN "birth_year" integer;--> statement-breakpoint
ALTER TABLE "pet_breeds" ADD CONSTRAINT "pet_breeds_species_code_species_code_fk" FOREIGN KEY ("species_code") REFERENCES "public"."species"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pets" ADD CONSTRAINT "pets_breed_species_fk" FOREIGN KEY ("breed_code","species_code") REFERENCES "public"."pet_breeds"("code","species_code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pets" ADD CONSTRAINT "pets_birth_details_exclusive" CHECK ("pets"."birth_date" IS NULL OR "pets"."birth_year" IS NULL);--> statement-breakpoint
ALTER TABLE "pets" ADD CONSTRAINT "pets_birth_year_valid" CHECK ("pets"."birth_year" IS NULL OR "pets"."birth_year" BETWEEN 1900 AND 2100);