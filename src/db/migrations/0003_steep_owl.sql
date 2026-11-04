CREATE TABLE "lost_found_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid NOT NULL,
	"requester_user_id" text NOT NULL,
	"owner_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lost_found_conversation_report_requester_unique" UNIQUE("report_id","requester_user_id"),
	CONSTRAINT "lost_found_conversation_distinct_users" CHECK ("lost_found_conversations"."requester_user_id" <> "lost_found_conversations"."owner_user_id")
);
--> statement-breakpoint
CREATE TABLE "lost_found_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"sender_user_id" text NOT NULL,
	"body" varchar(1000) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone,
	CONSTRAINT "lost_found_message_body_not_empty" CHECK (char_length(btrim("lost_found_messages"."body")) > 0)
);
--> statement-breakpoint
CREATE TABLE "lost_found_report_photos" (
	"report_id" uuid PRIMARY KEY NOT NULL,
	"object_key" varchar(300) NOT NULL,
	"content_type" varchar(40) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lost_found_report_photos_object_key_unique" UNIQUE("object_key")
);
--> statement-breakpoint
CREATE TABLE "lost_found_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_user_id" text NOT NULL,
	"report_type" varchar(8) NOT NULL,
	"species_code" varchar(24) NOT NULL,
	"pet_name" varchar(80),
	"description" varchar(1000) NOT NULL,
	"region" varchar(100) NOT NULL,
	"district" varchar(100) NOT NULL,
	"last_seen_on" date NOT NULL,
	"status" varchar(12) DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lost_found_report_type_valid" CHECK ("lost_found_reports"."report_type" IN ('lost', 'found')),
	CONSTRAINT "lost_found_report_status_valid" CHECK ("lost_found_reports"."status" IN ('active', 'resolved')),
	CONSTRAINT "lost_found_report_description_not_empty" CHECK (char_length(btrim("lost_found_reports"."description")) > 0),
	CONSTRAINT "lost_found_report_region_not_empty" CHECK (char_length(btrim("lost_found_reports"."region")) > 0),
	CONSTRAINT "lost_found_report_district_not_empty" CHECK (char_length(btrim("lost_found_reports"."district")) > 0)
);
--> statement-breakpoint
ALTER TABLE "lost_found_conversations" ADD CONSTRAINT "lost_found_conversations_report_id_lost_found_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."lost_found_reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lost_found_messages" ADD CONSTRAINT "lost_found_messages_conversation_id_lost_found_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."lost_found_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lost_found_report_photos" ADD CONSTRAINT "lost_found_report_photos_report_id_lost_found_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."lost_found_reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lost_found_reports" ADD CONSTRAINT "lost_found_reports_species_code_species_code_fk" FOREIGN KEY ("species_code") REFERENCES "public"."species"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lost_found_conversations_owner_updated_idx" ON "lost_found_conversations" USING btree ("owner_user_id","updated_at");--> statement-breakpoint
CREATE INDEX "lost_found_conversations_requester_updated_idx" ON "lost_found_conversations" USING btree ("requester_user_id","updated_at");--> statement-breakpoint
CREATE INDEX "lost_found_messages_conversation_created_idx" ON "lost_found_messages" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE INDEX "lost_found_reports_active_created_idx" ON "lost_found_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "lost_found_reports_type_species_idx" ON "lost_found_reports" USING btree ("report_type","species_code","status");