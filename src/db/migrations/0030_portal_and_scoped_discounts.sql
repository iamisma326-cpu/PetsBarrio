-- Portal del tutor ampliado y descuentos con alcance real.
--
-- Dos cosas que quedaron a medias:
--
-- 1. El descuento de "solo servicios" se aplicaba también a los productos,
--    porque el cobro no separaba el subtotal por tipo. Se añade a las líneas
--    del comprobante el origen, y así el descuento puede aplicarse solo a la
--    parte que le corresponde.
-- 2. El historial solo se podía leer en pantalla, dentro de la clínica. El
--    tutor no tenía forma de recibirlo, y en papel es lo que se pide para una
--    segunda opinión o para viajar con la mascota.

-- ── Origen de la línea de cobro ───────────────────────────────────────────
--
-- Un producto tiene `product_id`; un servicio no tiene marca de origen. Se
-- añade `line_kind` explícito en vez de deducirlo de `product_id` porque hay
-- líneas manuales (un ajuste, un flete) que no son ni una cosa ni la otra.
ALTER TABLE "invoice_lines" ADD COLUMN "line_kind" varchar(12) DEFAULT 'otro' NOT NULL;--> statement-breakpoint

-- Las filas existentes se rellenan con lo que sí se puede deducir.
UPDATE "invoice_lines" SET "line_kind" = 'producto' WHERE "product_id" IS NOT NULL;--> statement-breakpoint
UPDATE "invoice_lines" SET "line_kind" = 'servicio' WHERE "product_id" IS NULL AND "service_id" IS NOT NULL;--> statement-breakpoint

ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_kind_valid" CHECK ("line_kind" IN ('servicio', 'producto', 'otro'));--> statement-breakpoint

-- ── Enlaces del historial clínico ─────────────────────────────────────────
--
-- Un enlace por paciente y clínica, revocable. Se guarda el hash del token y
-- nunca el token: quien lea la tabla no puede reconstruir los enlaces que ya
-- circulan por WhatsApp.
CREATE TABLE "record_portal_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "clinic_id" uuid NOT NULL,
  "pet_id" uuid NOT NULL,
  "token_hash" varchar(128) NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  -- El veterinario decide qué se comparte. Por defecto solo lo clínico:
  -- el tutor es dueño de la mascota, no de las cifras del negocio.
  "include_billing" boolean DEFAULT false NOT NULL,
  "created_by_member_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "revoked_at" timestamp with time zone,
  "access_count" integer DEFAULT 0 NOT NULL,
  "last_access_at" timestamp with time zone
);--> statement-breakpoint

ALTER TABLE "record_portal_links" ADD CONSTRAINT "record_portal_links_clinic_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "record_portal_links" ADD CONSTRAINT "record_portal_links_pet_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "record_portal_links" ADD CONSTRAINT "record_portal_links_created_by_member_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

-- Un solo enlace vigente por paciente y clínica: dos enlaces vivos al mismo
-- historial no aportan nada y hacen imposible saber cuál revocar.
CREATE UNIQUE INDEX "record_portal_links_active_unique" ON "record_portal_links" USING btree ("clinic_id","pet_id") WHERE "revoked_at" IS NULL;--> statement-breakpoint
CREATE INDEX "record_portal_links_token_idx" ON "record_portal_links" USING btree ("token_hash");--> statement-breakpoint
ALTER TABLE "record_portal_links" ADD CONSTRAINT "record_portal_links_hash_valid" CHECK (length("token_hash") >= 32);
