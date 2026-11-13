-- ---------------------------------------------------------------------------
-- 0017_inventory.sql
--
-- Catalogo de productos e inventario: vacunas, medicamentos, alimentos.
--
-- El stock NO se edita a mano. Se mueve con movimientos, y `stock_current` es
-- una cache que se recalcula. Si se pudiera escribir el numero directamente no
-- habria forma de auditar por que el inventario dice lo que dice.
--
-- `stock_current` vive en `clinic_products` pero su unica fuente de verdad es
-- `stock_movements`. Se mantiene con un trigger para que ningun codigo pueda
-- desincronizarlos.
-- ---------------------------------------------------------------------------

CREATE TABLE "clinic_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"sku" varchar(40),
	"name" varchar(160) NOT NULL,
	"category" varchar(20) DEFAULT 'medicamento' NOT NULL,
	"unit" varchar(20) DEFAULT 'unidad' NOT NULL,
	"price_cents" integer DEFAULT 0 NOT NULL,
	"cost_cents" integer DEFAULT 0 NOT NULL,
	-- Cache derivada de los movimientos; nunca se edita a mano desde la UI.
	"stock_current" integer DEFAULT 0 NOT NULL,
	"stock_min" integer DEFAULT 0 NOT NULL,
	-- Vencimiento del lote actual, para alertar antes de que caduque.
	"expires_on" date,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,

	CONSTRAINT "clinic_products_name_not_blank" CHECK (char_length(btrim("name")) > 0),
	CONSTRAINT "clinic_products_category_valid" CHECK (
		"category" IN ('vacuna', 'medicamento', 'alimento', 'insumo')
	),
	CONSTRAINT "clinic_products_price_not_negative" CHECK ("price_cents" >= 0),
	CONSTRAINT "clinic_products_cost_not_negative" CHECK ("cost_cents" >= 0),
	CONSTRAINT "clinic_products_stock_min_not_negative" CHECK ("stock_min" >= 0)
);
--> statement-breakpoint

ALTER TABLE "clinic_products"
	ADD CONSTRAINT "clinic_products_clinic_id_fkey"
	FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE CASCADE;
--> statement-breakpoint

-- El SKU es opcional, pero si existe no puede repetirse dentro de la clinica.
CREATE UNIQUE INDEX "clinic_products_sku_unique"
	ON "clinic_products" ("clinic_id", "sku") WHERE "sku" IS NOT NULL;
CREATE INDEX "clinic_products_clinic_idx"
	ON "clinic_products" ("clinic_id", "is_active");

CREATE TABLE "stock_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	-- Positivo suma, negativo resta. Un ajuste puede ir en cualquier direccion.
	"delta" integer NOT NULL,
	"reason" varchar(20) NOT NULL,
	-- Referencia al comprobante que origino una venta.
	"invoice_line_id" uuid,
	"note" varchar(400),
	"created_by_member_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,

	CONSTRAINT "stock_movements_delta_not_zero" CHECK ("delta" <> 0),
	CONSTRAINT "stock_movements_reason_valid" CHECK (
		"reason" IN ('venta', 'compra', 'ajuste', 'vencimiento', 'devolucion')
	),
	-- Una venta siempre descuenta; una compra siempre suma. Asi el historial no
	-- admite un movimiento incoherente con su motivo.
	CONSTRAINT "stock_movements_sale_negative" CHECK (
		"reason" <> 'venta' OR "delta" < 0
	),
	CONSTRAINT "stock_movements_purchase_positive" CHECK (
		"reason" <> 'compra' OR "delta" > 0
	),
	CONSTRAINT "stock_movements_expiry_negative" CHECK (
		"reason" <> 'vencimiento' OR "delta" < 0
	)
);
--> statement-breakpoint

ALTER TABLE "stock_movements"
	ADD CONSTRAINT "stock_movements_clinic_id_fkey"
	FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE CASCADE;
--> statement-breakpoint

ALTER TABLE "stock_movements"
	ADD CONSTRAINT "stock_movements_product_id_fkey"
	FOREIGN KEY ("product_id") REFERENCES "clinic_products"("id") ON DELETE CASCADE;
--> statement-breakpoint

ALTER TABLE "stock_movements"
	ADD CONSTRAINT "stock_movements_invoice_line_id_fkey"
	FOREIGN KEY ("invoice_line_id") REFERENCES "invoice_lines"("id") ON DELETE SET NULL;
--> statement-breakpoint

ALTER TABLE "stock_movements"
	ADD CONSTRAINT "stock_movements_created_by_member_id_fkey"
	FOREIGN KEY ("created_by_member_id") REFERENCES "clinic_members"("id") ON DELETE SET NULL;
--> statement-breakpoint

CREATE INDEX "stock_movements_product_idx"
	ON "stock_movements" ("product_id", "created_at" DESC);
CREATE INDEX "stock_movements_clinic_idx"
	ON "stock_movements" ("clinic_id", "created_at" DESC);

-- La linea del comprobante puede ser un servicio del catalogo o un producto
-- del inventario, nunca ambos: si fuera los dos, el stock se descontaria dos
-- veces o ninguna.
ALTER TABLE "invoice_lines" ADD COLUMN "product_id" uuid;
--> statement-breakpoint

ALTER TABLE "invoice_lines"
	ADD CONSTRAINT "invoice_lines_product_id_fkey"
	FOREIGN KEY ("product_id") REFERENCES "clinic_products"("id") ON DELETE SET NULL;
--> statement-breakpoint

ALTER TABLE "invoice_lines"
	ADD CONSTRAINT "invoice_lines_single_item_kind" CHECK (
		"service_id" IS NULL OR "product_id" IS NULL
	);
--> statement-breakpoint

-- Trigger que mantiene `stock_current` alineado con los movimientos.
--
-- Se recalcula con SUM en vez de incrementar, para que el valor sea siempre
-- reproducible desde el historial aunque alguien inserte movimientos a mano.
CREATE OR REPLACE FUNCTION "public"."recalc_product_stock"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
	target_product uuid;
BEGIN
	target_product := COALESCE(NEW.product_id, OLD.product_id);

	UPDATE "clinic_products"
	SET "stock_current" = COALESCE((
		SELECT SUM("delta") FROM "stock_movements" WHERE "product_id" = target_product
	), 0),
	"updated_at" = now()
	WHERE "id" = target_product;

	RETURN NULL;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER "stock_movements_sync_product"
AFTER INSERT OR UPDATE OR DELETE ON "stock_movements"
FOR EACH ROW EXECUTE FUNCTION "public"."recalc_product_stock"();
