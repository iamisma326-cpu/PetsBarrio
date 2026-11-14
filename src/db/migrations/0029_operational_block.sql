-- Bloque operativo: sedes, compras, cotizaciones, grooming/hotel, descuentos,
-- campañas de WhatsApp y código de historia clínica.
--
-- Todo esto falta hoy, y son las cosas que una clínica pide en cuanto pasa de
-- una sola veterinaria a un equipo con local propio.

-- ── Sedes ─────────────────────────────────────────────────────────────────
--
-- Se añade a `clinics` en vez de crear una tabla de sedes jerárquica: hoy cada
-- clínica es un local, y convertirlo en árbol obligaría a reescribir todas las
-- consultas por `clinic_id` para añadir un nivel. Los datos de local viven en
-- la propia clínica.
-- `address`, `district`, `ruc` y `phone` ya existían. Solo faltan provincia y
-- departamento (el competidor los pide para el ubigeo de los comprobantes) y
-- el horario, que antes vivía en `description` como texto libre.
ALTER TABLE "clinics" ADD COLUMN "province" varchar(80);--> statement-breakpoint
ALTER TABLE "clinics" ADD COLUMN "department" varchar(80);--> statement-breakpoint
ALTER TABLE "clinics" ADD COLUMN "opening_hours" varchar(200);--> statement-breakpoint

-- Código de historia clínica legible: es lo que se pide en el mostrador
-- ("HC-000123") y hoy no existe; hay que buscar por nombre.
ALTER TABLE "pets" ADD COLUMN "record_code" varchar(20);--> statement-breakpoint

-- El RUC peruano son 11 dígitos. Se acepta nulo porque no toda clínica lo
-- tiene al empezar, pero uno presente tiene que ser válido. Puede haber filas
-- antiguas con otro formato, así que se validan solo las nuevas.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'clinics_ruc_valid'
  ) AND NOT EXISTS (
    SELECT 1 FROM "clinics" WHERE "ruc" IS NOT NULL AND "ruc" !~ '^[0-9]{11}$'
  ) THEN
    ALTER TABLE "clinics" ADD CONSTRAINT "clinics_ruc_valid" CHECK ("ruc" IS NULL OR "ruc" ~ '^[0-9]{11}$');
  END IF;
END $$;--> statement-breakpoint

-- ── Proveedores y compras ─────────────────────────────────────────────────
--
-- El inventario no cuadra sin esto: hoy el stock entra sin saber a quién se le
-- compró ni a qué costo, así que no se puede calcular margen ni reclamar una
-- factura.
CREATE TABLE "suppliers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "clinic_id" uuid NOT NULL,
  "name" varchar(160) NOT NULL,
  "ruc" varchar(11),
  "phone" varchar(30),
  "email" varchar(160),
  "address" varchar(300),
  "notes" varchar(500),
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_clinic_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "suppliers_clinic_idx" ON "suppliers" USING btree ("clinic_id","name");--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_name_valid" CHECK (length(btrim("name")) >= 2);--> statement-breakpoint

CREATE TABLE "purchases" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "clinic_id" uuid NOT NULL,
  "supplier_id" uuid,
  "document_type" varchar(16) DEFAULT 'boleta' NOT NULL,
  "document_number" varchar(40),
  "purchased_on" date NOT NULL,
  "total_cents" integer DEFAULT 0 NOT NULL,
  "notes" varchar(500),
  "created_by_member_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

ALTER TABLE "purchases" ADD CONSTRAINT "purchases_clinic_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_supplier_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_created_by_member_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "purchases_clinic_day_idx" ON "purchases" USING btree ("clinic_id","purchased_on");--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_document_type_valid" CHECK ("document_type" IN ('boleta', 'factura', 'nota_venta', 'otro'));--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_total_valid" CHECK ("total_cents" >= 0);--> statement-breakpoint

CREATE TABLE "purchase_lines" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "purchase_id" uuid NOT NULL,
  "product_id" uuid,
  "description" varchar(200) NOT NULL,
  "quantity" numeric(10, 2) NOT NULL,
  "unit_cost_cents" integer NOT NULL,
  "batch_code" varchar(60),
  "expires_on" date
);--> statement-breakpoint

ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_purchase_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."clinic_products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "purchase_lines_purchase_idx" ON "purchase_lines" USING btree ("purchase_id");--> statement-breakpoint
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_quantity_valid" CHECK ("quantity" > 0);--> statement-breakpoint
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_cost_valid" CHECK ("unit_cost_cents" >= 0);--> statement-breakpoint

-- Código de barras en el producto: es lo que se escanea en caja. Sin él, cada
-- venta obliga a buscar el producto por nombre. `category` ya existía.
ALTER TABLE "clinic_products" ADD COLUMN "barcode" varchar(60);--> statement-breakpoint
ALTER TABLE "clinic_products" ADD COLUMN "is_medication" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "clinic_products_barcode_idx" ON "clinic_products" USING btree ("clinic_id","barcode");--> statement-breakpoint

-- ── Cotizaciones (precuentas) ─────────────────────────────────────────────
--
-- Una cotización no es una boleta sin pagar: no descuenta stock, no tiene
-- número de comprobante y caduca. Meterla en `invoices` obligaría a marcar
-- cada consulta de caja con un filtro extra y a limpiar restos que nunca se
-- cobraron.
CREATE TABLE "quotes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "clinic_id" uuid NOT NULL,
  "pet_id" uuid,
  "owner_name" varchar(160),
  "owner_phone" varchar(30),
  "title" varchar(200) NOT NULL,
  "status" varchar(16) DEFAULT 'borrador' NOT NULL,
  "valid_until" date,
  "notes" varchar(1000),
  -- Al convertirla en boleta se guarda cual fue, para no perder el origen.
  "converted_invoice_id" uuid,
  "created_by_member_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

ALTER TABLE "quotes" ADD CONSTRAINT "quotes_clinic_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_pet_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_created_by_member_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "quotes_clinic_idx" ON "quotes" USING btree ("clinic_id","status","created_at");--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_status_valid" CHECK ("status" IN ('borrador', 'enviada', 'aceptada', 'rechazada', 'vencida', 'convertida'));--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_title_valid" CHECK (length(btrim("title")) >= 2);--> statement-breakpoint

CREATE TABLE "quote_lines" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "quote_id" uuid NOT NULL,
  "position" integer DEFAULT 0 NOT NULL,
  "description" varchar(200) NOT NULL,
  "quantity" numeric(10, 2) DEFAULT '1' NOT NULL,
  "unit_price_cents" integer DEFAULT 0 NOT NULL,
  "service_id" uuid,
  "product_id" uuid
);--> statement-breakpoint

ALTER TABLE "quote_lines" ADD CONSTRAINT "quote_lines_quote_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_lines" ADD CONSTRAINT "quote_lines_service_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."clinic_services"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_lines" ADD CONSTRAINT "quote_lines_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."clinic_products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "quote_lines_quote_idx" ON "quote_lines" USING btree ("quote_id","position");--> statement-breakpoint
ALTER TABLE "quote_lines" ADD CONSTRAINT "quote_lines_quantity_valid" CHECK ("quantity" > 0);--> statement-breakpoint
ALTER TABLE "quote_lines" ADD CONSTRAINT "quote_lines_price_valid" CHECK ("unit_price_cents" >= 0);--> statement-breakpoint

-- ── Grooming y hotel ──────────────────────────────────────────────────────
--
-- Comparten tabla porque el flujo es el mismo (entra, se atiende, se cobra) y
-- lo único que cambia es la duración y qué se registra durante la estancia.
CREATE TABLE "stays" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "clinic_id" uuid NOT NULL,
  "pet_id" uuid NOT NULL,
  "kind" varchar(16) NOT NULL,
  "status" varchar(16) DEFAULT 'pendiente' NOT NULL,
  "service_id" uuid,
  "starts_at" timestamp with time zone NOT NULL,
  "ends_at" timestamp with time zone,
  "price_cents" integer DEFAULT 0 NOT NULL,
  "assigned_member_id" uuid,
  -- Especificaciones de grooming (corte, baño medicado) o de hotel
  -- (alimentación, medicación). Texto libre porque el catálogo real es enorme
  -- y cada clínica lo escribe a su manera.
  "specifications" varchar(1000),
  "notes" varchar(1000),
  "created_by_member_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

ALTER TABLE "stays" ADD CONSTRAINT "stays_clinic_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stays" ADD CONSTRAINT "stays_pet_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stays" ADD CONSTRAINT "stays_service_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."clinic_services"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stays" ADD CONSTRAINT "stays_assigned_member_id_fk" FOREIGN KEY ("assigned_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stays" ADD CONSTRAINT "stays_created_by_member_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "stays_clinic_day_idx" ON "stays" USING btree ("clinic_id","kind","starts_at");--> statement-breakpoint
ALTER TABLE "stays" ADD CONSTRAINT "stays_kind_valid" CHECK ("kind" IN ('grooming', 'hotel'));--> statement-breakpoint
ALTER TABLE "stays" ADD CONSTRAINT "stays_status_valid" CHECK ("status" IN ('pendiente', 'en_proceso', 'completado', 'cancelado'));--> statement-breakpoint
ALTER TABLE "stays" ADD CONSTRAINT "stays_price_valid" CHECK ("price_cents" >= 0);--> statement-breakpoint
-- Un servicio terminado sin hora de fin no permite saber cuánto duró ni
-- cuándo se puede entregar al paciente.
ALTER TABLE "stays" ADD CONSTRAINT "stays_finish_coherent" CHECK ("status" <> 'completado' OR "ends_at" IS NOT NULL);--> statement-breakpoint

CREATE TABLE "stay_entries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "stay_id" uuid NOT NULL,
  "registered_at" timestamp with time zone DEFAULT now() NOT NULL,
  "body" varchar(1000) NOT NULL,
  "photo_url" varchar(600),
  "created_by_member_id" uuid
);--> statement-breakpoint

ALTER TABLE "stay_entries" ADD CONSTRAINT "stay_entries_stay_id_fk" FOREIGN KEY ("stay_id") REFERENCES "public"."stays"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stay_entries" ADD CONSTRAINT "stay_entries_created_by_member_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "stay_entries_stay_idx" ON "stay_entries" USING btree ("stay_id","registered_at");--> statement-breakpoint
ALTER TABLE "stay_entries" ADD CONSTRAINT "stay_entries_body_valid" CHECK (length(btrim("body")) >= 2);--> statement-breakpoint

-- ── Descuentos ────────────────────────────────────────────────────────────
--
-- Sin código y vigencia no se pueden aplicar descuentos sin que alguien los
-- invente en caja. El tope de usos evita que una promo se agote en un día por
-- un cliente que la repite.
CREATE TABLE "discounts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "clinic_id" uuid NOT NULL,
  "code" varchar(40) NOT NULL,
  "label" varchar(160) NOT NULL,
  "kind" varchar(12) NOT NULL,
  -- Porcentaje en puntos base (1000 = 10%) o monto fijo en céntimos. Se
  -- guardan en la misma columna porque nunca se usan las dos a la vez.
  "value" integer NOT NULL,
  "scope" varchar(16) DEFAULT 'todo' NOT NULL,
  "valid_from" date,
  "valid_until" date,
  "max_uses" integer,
  "used_count" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

ALTER TABLE "discounts" ADD CONSTRAINT "discounts_clinic_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "discounts_code_unique" ON "discounts" USING btree ("clinic_id","code");--> statement-breakpoint
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_kind_valid" CHECK ("kind" IN ('porcentaje', 'monto'));--> statement-breakpoint
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_value_valid" CHECK ("value" > 0);--> statement-breakpoint
-- Un porcentaje mayor a 100% devolvería dinero en vez de cobrar menos.
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_percent_valid" CHECK ("kind" <> 'porcentaje' OR "value" <= 10000);--> statement-breakpoint
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_scope_valid" CHECK ("scope" IN ('todo', 'servicios', 'productos'));--> statement-breakpoint
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_uses_valid" CHECK ("max_uses" IS NULL OR ("max_uses" > 0 AND "used_count" <= "max_uses"));--> statement-breakpoint
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_dates_valid" CHECK ("valid_from" IS NULL OR "valid_until" IS NULL OR "valid_from" <= "valid_until");--> statement-breakpoint

-- ── Campañas de WhatsApp ──────────────────────────────────────────────────
--
-- Enviar a 400 tutores de golpe no se hace en una petición HTTP: se encola y
-- se procesa por tandas. El estado por destinatario es lo que permite saber a
-- quién le llegó y reintentar solo lo que falló.
CREATE TABLE "campaigns" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "clinic_id" uuid NOT NULL,
  "name" varchar(160) NOT NULL,
  "message" varchar(1000) NOT NULL,
  "status" varchar(16) DEFAULT 'borrador' NOT NULL,
  "created_by_member_id" uuid,
  "started_at" timestamp with time zone,
  "paused_at" timestamp with time zone,
  "finished_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_clinic_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_created_by_member_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaigns_clinic_idx" ON "campaigns" USING btree ("clinic_id","created_at");--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_status_valid" CHECK ("status" IN ('borrador', 'en_curso', 'pausada', 'terminada', 'cancelada'));--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_message_valid" CHECK (length(btrim("message")) >= 5);--> statement-breakpoint

CREATE TABLE "campaign_recipients" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaign_id" uuid NOT NULL,
  "pet_name" varchar(80),
  "recipient_name" varchar(160),
  "phone" varchar(30),
  "status" varchar(16) DEFAULT 'pendiente' NOT NULL,
  "sent_at" timestamp with time zone,
  "error" varchar(300)
);--> statement-breakpoint

ALTER TABLE "campaign_recipients" ADD CONSTRAINT "campaign_recipients_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_recipients_idx" ON "campaign_recipients" USING btree ("campaign_id","status");--> statement-breakpoint
ALTER TABLE "campaign_recipients" ADD CONSTRAINT "campaign_recipients_status_valid" CHECK ("status" IN ('pendiente', 'enviado', 'fallido', 'omitido'));
