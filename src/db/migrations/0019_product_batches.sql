-- ---------------------------------------------------------------------------
-- 0019_product_batches.sql
--
-- Hasta ahora un producto tenía UNA fecha de vencimiento. En una clínica
-- real eso no pasa: llegan 3 frascos que vencen en marzo, y al mes siguiente
-- llegan 5 que vencen en agosto. El mismo producto, dos vencimientos.
--
-- Con una sola fecha había que elegir cuál mentir. Y el vencimiento es justo
-- el dato que más importa en una veterinaria: una vacuna vencida aplicada a
-- un paciente es un problema clínico, no de inventario.
--
-- DECISIÓN DE DISEÑO: el lote NO es otra fuente de stock.
--
-- `stock_current` sigue siendo el SUM de `stock_movements`. El lote es una
-- etiqueta que se cuelga de cada movimiento. Así hay una sola verdad sobre
-- cuánto hay, y los lotes solo explican *de qué* es ese stock y *hasta
-- cuándo* sirve.
--
-- Si el lote tuviera su propio contador, tendríamos dos números que pueden
-- discrepar, y ninguna forma de saber cuál está bien.
-- ---------------------------------------------------------------------------

CREATE TABLE "product_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	-- Código del fabricante. Puede repetirse entre productos distintos, pero
	-- no dentro del mismo producto: dos lotes distintos no pueden llamarse
	-- igual o el reporte de trazabilidad se vuelve ambiguo.
	"lot_code" varchar(60) NOT NULL,
	"expires_on" date,
	"notes" varchar(240),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,

	CONSTRAINT "product_batches_lot_code_not_blank" CHECK (char_length(btrim("lot_code")) > 0)
);
--> statement-breakpoint

ALTER TABLE "product_batches"
	ADD CONSTRAINT "product_batches_clinic_id_fkey"
	FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE CASCADE;
--> statement-breakpoint

ALTER TABLE "product_batches"
	ADD CONSTRAINT "product_batches_product_id_fkey"
	FOREIGN KEY ("product_id") REFERENCES "clinic_products"("id") ON DELETE CASCADE;
--> statement-breakpoint

CREATE UNIQUE INDEX "product_batches_product_lot_unique"
	ON "product_batches" ("product_id", "lot_code");
CREATE INDEX "product_batches_expires_idx" ON "product_batches" ("clinic_id", "expires_on");
--> statement-breakpoint

-- Cada movimiento puede decir de qué lote salió o entró.
ALTER TABLE "stock_movements" ADD COLUMN "batch_id" uuid;
--> statement-breakpoint

ALTER TABLE "stock_movements"
	ADD CONSTRAINT "stock_movements_batch_id_fkey"
	FOREIGN KEY ("batch_id") REFERENCES "product_batches"("id") ON DELETE SET NULL;
--> statement-breakpoint

CREATE INDEX "stock_movements_batch_idx" ON "stock_movements" ("batch_id");
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Migración de los vencimientos existentes.
--
-- Donde un producto ya tenía `expires_on`, se crea un lote con ese dato y se
-- le cuelgan todos sus movimientos. Así no se pierde información y el
-- historial queda trazado desde el primer día.
-- ---------------------------------------------------------------------------
INSERT INTO "product_batches" ("clinic_id", "product_id", "lot_code", "expires_on", "notes")
SELECT
	"clinic_id",
	"id",
	'SIN-LOTE',
	"expires_on",
	'Migrado del vencimiento único que tenía el producto.'
FROM "clinic_products"
WHERE "expires_on" IS NOT NULL;
--> statement-breakpoint

UPDATE "stock_movements" sm
SET "batch_id" = pb."id"
FROM "product_batches" pb
WHERE pb."product_id" = sm."product_id"
  AND pb."lot_code" = 'SIN-LOTE'
  AND sm."batch_id" IS NULL;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Vista: stock vigente por lote.
--
-- Se calcula igual que `stock_current` (SUM de movimientos), pero agrupado
-- por lote. Un lote que ya se consumió no aparece con cantidad cero: no
-- aparece.
--
-- `is_expired` se compara contra la fecha de Lima, no UTC: un producto que
-- vence hoy no puede marcarse vencido a las 19:00 por el desfase horario.
-- ---------------------------------------------------------------------------
CREATE VIEW "product_batch_stock" AS
SELECT
	pb."id" AS "batch_id",
	pb."clinic_id",
	pb."product_id",
	pb."lot_code",
	pb."expires_on",
	COALESCE(SUM(sm."delta"), 0)::int AS "quantity",
	(
		pb."expires_on" IS NOT NULL
		AND pb."expires_on" < (now() AT TIME ZONE 'America/Lima')::date
	) AS "is_expired",
	(
		pb."expires_on" IS NOT NULL
		AND pb."expires_on" >= (now() AT TIME ZONE 'America/Lima')::date
		AND pb."expires_on" <= (now() AT TIME ZONE 'America/Lima')::date + 30
	) AS "expires_soon"
FROM "product_batches" pb
LEFT JOIN "stock_movements" sm ON sm."batch_id" = pb."id"
GROUP BY pb."id";
--> statement-breakpoint

COMMENT ON VIEW "product_batch_stock" IS
	'Stock por lote calculado desde stock_movements. No duplica la verdad: la deriva de la misma tabla.';
