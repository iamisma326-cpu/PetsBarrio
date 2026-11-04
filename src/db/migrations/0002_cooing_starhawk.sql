CREATE TABLE "user_profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"given_names" varchar(120) NOT NULL,
	"surnames" varchar(120) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_profiles_given_names_not_empty" CHECK (char_length(btrim("user_profiles"."given_names")) > 0),
	CONSTRAINT "user_profiles_surnames_not_empty" CHECK (char_length(btrim("user_profiles"."surnames")) > 0)
);
