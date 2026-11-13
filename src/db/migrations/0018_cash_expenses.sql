-- ---------------------------------------------------------------------------
-- 0018_cash_expenses.sql
--
-- La caja solo registraba cobros. Pero una caja real también saca dinero:
-- se paga al proveedor, se compra un insumo, se manda al banco el efectivo
-- del día, se paga la luz.
--
-- Sin egresos el arqueo miente. El sistema espera «fondo + cobros en
-- efectivo» y el cajero tiene menos dinero porque pagó algo legítimo: el
-- descuadre aparece como faltante y no hay forma de saber que era un gasto.
--
-- Cada egreso queda con su motivo, su medio y quién lo registró. El borrado
-- es lógico: un egreso no desaparece, se anula, y el arqueo lo sigue viendo
-- como parte de la historia del turno.
-- ---------------------------------------------------------------------------

CREATE TABLE "cash_expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"cash_session_id" uuid NOT NULL,
	"amount_cents" integer NOT NULL,
	-- De dónde salió el dinero. Hoy solo el efectivo afecta el arqueo, pero
	-- el resto se registra para que el reporte del día cuadre completo.
	"payment_method" varchar(24) DEFAULT 'efectivo' NOT NULL,
	"reason" varchar(40) NOT NULL,
	"description" varchar(240) NOT NULL,
	"notes" varchar(600),
	"created_by_member_id" uuid,
	"voided_at" timestamp with time zone,
	"voided_by_member_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,

	-- Un egreso de cero o negativo no es un egreso.
	CONSTRAINT "cash_expenses_amount_positive" CHECK ("amount_cents" > 0),
	CONSTRAINT "cash_expenses_description_not_blank" CHECK (char_length(btrim("description")) > 0),
	CONSTRAINT "cash_expenses_payment_method_valid" CHECK (
		"payment_method" IN ('efectivo', 'tarjeta', 'yape', 'plin', 'transferencia')
	),
	-- Motivos acotados: el reporte necesita agrupar, no adivinar.
	CONSTRAINT "cash_expenses_reason_valid" CHECK (
		"reason" IN ('proveedor', 'insumo', 'servicio', 'planilla', 'deposito', 'otro')
	),
	-- Un egreso anulado no puede seguir contando: el reporte filtra por
	-- `voided_at IS NULL`, y anular exige decir quién lo anuló.
	CONSTRAINT "cash_expenses_void_needs_author" CHECK (
		"voided_at" IS NULL OR "voided_by_member_id" IS NOT NULL
	)
);
--> statement-breakpoint

ALTER TABLE "cash_expenses"
	ADD CONSTRAINT "cash_expenses_clinic_id_fkey"
	FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE CASCADE;
--> statement-breakpoint

ALTER TABLE "cash_expenses"
	ADD CONSTRAINT "cash_expenses_cash_session_id_fkey"
	FOREIGN KEY ("cash_session_id") REFERENCES "cash_sessions"("id") ON DELETE CASCADE;
--> statement-breakpoint

ALTER TABLE "cash_expenses"
	ADD CONSTRAINT "cash_expenses_created_by_member_id_fkey"
	FOREIGN KEY ("created_by_member_id") REFERENCES "clinic_members"("id") ON DELETE SET NULL;
--> statement-breakpoint

ALTER TABLE "cash_expenses"
	ADD CONSTRAINT "cash_expenses_voided_by_member_id_fkey"
	FOREIGN KEY ("voided_by_member_id") REFERENCES "clinic_members"("id") ON DELETE SET NULL;
--> statement-breakpoint

CREATE INDEX "cash_expenses_session_idx" ON "cash_expenses" ("cash_session_id");
CREATE INDEX "cash_expenses_clinic_created_idx" ON "cash_expenses" ("clinic_id", "created_at");
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Motivos, por si el reporte los necesita agrupados sin mirar el CHECK.
-- ---------------------------------------------------------------------------
COMMENT ON COLUMN "cash_expenses"."reason" IS
	'proveedor | insumo | servicio | planilla | deposito | otro';
