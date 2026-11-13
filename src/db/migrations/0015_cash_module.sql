-- ---------------------------------------------------------------------------
-- 0015_cash_module.sql
--
-- Caja real. Hasta ahora `invoice_lines` guardaba cobros sueltos: no había
-- comprobante, no había método de pago y no había forma de cuadrar el día.
--
-- Modelo:
--   invoices       — el comprobante. Correlativo por clínica, correlativo que
--                    no se puede repetir ni con dos cajas cobrando a la vez.
--   cash_sessions  — turno de caja: apertura, cierre y arqueo (la diferencia
--                    entre lo contado y lo esperado es el dato que busca el
--                    administrador).
--   invoice_lines  — gana invoice_id. Se conserva por compatibilidad: cada
--                    línea es un servicio cobrado dentro del comprobante.
--
-- Los totales los calcula el servidor. La base no confía en lo que manda el
-- cliente: `total_cents` debe cuadrar con subtotal - descuento + impuesto, y
-- esa igualdad es una restricción, no una convención.
-- ---------------------------------------------------------------------------

CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	-- Correlativo por clínica. Único junto con clinic_id.
	"series" varchar(8) DEFAULT 'B001' NOT NULL,
	"number" integer NOT NULL,
	"pet_id" uuid,
	"clinic_owner_id" uuid,
	"client_user_id" text,
	"appointment_id" uuid,
	"subtotal_cents" integer DEFAULT 0 NOT NULL,
	"discount_cents" integer DEFAULT 0 NOT NULL,
	"tax_cents" integer DEFAULT 0 NOT NULL,
	"total_cents" integer DEFAULT 0 NOT NULL,
	"payment_method" varchar(24),
	"status" varchar(16) DEFAULT 'draft' NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone,
	"voided_at" timestamp with time zone,
	"void_reason" varchar(240),
	"created_by_member_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,

	CONSTRAINT "invoices_series_not_blank" CHECK (char_length(btrim("series")) > 0),
	CONSTRAINT "invoices_number_positive" CHECK ("number" >= 1),
	CONSTRAINT "invoices_amounts_not_negative" CHECK (
		"subtotal_cents" >= 0 AND "discount_cents" >= 0 AND "tax_cents" >= 0
	),
	-- El descuento no puede superar el subtotal.
	CONSTRAINT "invoices_discount_within_subtotal" CHECK ("discount_cents" <= "subtotal_cents"),
	-- El total debe cuadrar. Si alguien manda un total a mano, la base lo rechaza.
	CONSTRAINT "invoices_total_coherent" CHECK (
		"total_cents" = "subtotal_cents" - "discount_cents" + "tax_cents"
	),
	CONSTRAINT "invoices_status_valid" CHECK ("status" IN ('draft', 'paid', 'void')),
	CONSTRAINT "invoices_payment_method_valid" CHECK (
		"payment_method" IS NULL
		OR "payment_method" IN ('efectivo', 'tarjeta', 'yape', 'plin', 'transferencia')
	),
	-- Un comprobante pagado debe decir cómo se pagó y cuándo.
	CONSTRAINT "invoices_paid_needs_method_and_date" CHECK (
		"status" <> 'paid' OR ("payment_method" IS NOT NULL AND "paid_at" IS NOT NULL)
	),
	-- Anular exige motivo: un comprobante no desaparece sin explicación.
	CONSTRAINT "invoices_void_needs_reason" CHECK (
		"status" <> 'void' OR ("void_reason" IS NOT NULL AND "voided_at" IS NOT NULL)
	)
);
--> statement-breakpoint

ALTER TABLE "invoices"
	ADD CONSTRAINT "invoices_clinic_id_fkey"
	FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE CASCADE;
--> statement-breakpoint

ALTER TABLE "invoices"
	ADD CONSTRAINT "invoices_pet_id_fkey"
	FOREIGN KEY ("pet_id") REFERENCES "pets"("id") ON DELETE SET NULL;
--> statement-breakpoint

ALTER TABLE "invoices"
	ADD CONSTRAINT "invoices_clinic_owner_id_fkey"
	FOREIGN KEY ("clinic_owner_id") REFERENCES "clinic_owners"("id") ON DELETE SET NULL;
--> statement-breakpoint

ALTER TABLE "invoices"
	ADD CONSTRAINT "invoices_appointment_id_fkey"
	FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE SET NULL;
--> statement-breakpoint

ALTER TABLE "invoices"
	ADD CONSTRAINT "invoices_created_by_member_id_fkey"
	FOREIGN KEY ("created_by_member_id") REFERENCES "clinic_members"("id") ON DELETE SET NULL;
--> statement-breakpoint

-- El correlativo no se repite dentro de una clínica.
CREATE UNIQUE INDEX "invoices_clinic_series_number_unique"
	ON "invoices" ("clinic_id", "series", "number");
CREATE INDEX "invoices_clinic_issued_idx" ON "invoices" ("clinic_id", "issued_at");
CREATE INDEX "invoices_status_idx" ON "invoices" ("clinic_id", "status");
--> statement-breakpoint

-- Las líneas pasan a colgar del comprobante.
ALTER TABLE "invoice_lines" ADD COLUMN "invoice_id" uuid;
--> statement-breakpoint

ALTER TABLE "invoice_lines"
	ADD CONSTRAINT "invoice_lines_invoice_id_fkey"
	FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE;
--> statement-breakpoint

CREATE INDEX "invoice_lines_invoice_idx" ON "invoice_lines" ("invoice_id");
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Turnos de caja
-- ---------------------------------------------------------------------------

CREATE TABLE "cash_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"opened_by_member_id" uuid NOT NULL,
	"closed_by_member_id" uuid,
	-- Fondo con el que se abre la caja (sencillo para dar vuelto).
	"opening_cents" integer DEFAULT 0 NOT NULL,
	-- Lo que el cajero contó al cerrar.
	"counted_cents" integer,
	-- Lo que el sistema espera: fondo + cobros en efectivo del turno.
	"expected_cents" integer,
	-- contado - esperado. Negativo = falta dinero.
	"difference_cents" integer,
	"notes" varchar(600),
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,

	CONSTRAINT "cash_sessions_opening_not_negative" CHECK ("opening_cents" >= 0),
	CONSTRAINT "cash_sessions_counted_not_negative" CHECK (
		"counted_cents" IS NULL OR "counted_cents" >= 0
	),
	-- Una caja cerrada tiene que tener arqueo completo.
	CONSTRAINT "cash_sessions_closed_complete" CHECK (
		"closed_at" IS NULL
		OR ("counted_cents" IS NOT NULL AND "expected_cents" IS NOT NULL AND "difference_cents" IS NOT NULL)
	),
	-- La diferencia debe ser exactamente contado - esperado.
	CONSTRAINT "cash_sessions_difference_coherent" CHECK (
		"difference_cents" IS NULL
		OR "difference_cents" = "counted_cents" - "expected_cents"
	)
);
--> statement-breakpoint

ALTER TABLE "cash_sessions"
	ADD CONSTRAINT "cash_sessions_clinic_id_fkey"
	FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE CASCADE;
--> statement-breakpoint

ALTER TABLE "cash_sessions"
	ADD CONSTRAINT "cash_sessions_opened_by_member_id_fkey"
	FOREIGN KEY ("opened_by_member_id") REFERENCES "clinic_members"("id") ON DELETE RESTRICT;
--> statement-breakpoint

ALTER TABLE "cash_sessions"
	ADD CONSTRAINT "cash_sessions_closed_by_member_id_fkey"
	FOREIGN KEY ("closed_by_member_id") REFERENCES "clinic_members"("id") ON DELETE RESTRICT;
--> statement-breakpoint

-- Solo puede haber una caja abierta por clínica a la vez. Sin esto, dos
-- recepcionistas podrían abrir turno en paralelo y el arqueo no cuadraría.
CREATE UNIQUE INDEX "cash_sessions_one_open_per_clinic"
	ON "cash_sessions" ("clinic_id") WHERE "closed_at" IS NULL;
CREATE INDEX "cash_sessions_clinic_opened_idx" ON "cash_sessions" ("clinic_id", "opened_at");
--> statement-breakpoint

-- Cada comprobante pertenece al turno en el que se cobró, para poder cuadrar.
ALTER TABLE "invoices" ADD COLUMN "cash_session_id" uuid;
--> statement-breakpoint

ALTER TABLE "invoices"
	ADD CONSTRAINT "invoices_cash_session_id_fkey"
	FOREIGN KEY ("cash_session_id") REFERENCES "cash_sessions"("id") ON DELETE SET NULL;
