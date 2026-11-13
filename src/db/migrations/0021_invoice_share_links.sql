-- Enlace público de la boleta.
--
-- El tutor recibe un link por WhatsApp y lo abre sin cuenta ni contraseña.
-- Por eso el token tiene que ser largo e impredecible: quien lo tenga ve los
-- importes del cliente. Es un secreto, no un identificador.
--
-- Se guarda el hash y no el token en claro: si alguien lee la tabla, no
-- puede reconstruir los enlaces que circulan por los chats.
--
-- `expires_at` acota el daño de un enlace reenviado. Treinta días cubre de
-- sobra el caso real — el tutor abre el mensaje el mismo día o esa semana —
-- sin dejar un enlace eterno apuntando a datos de facturación.

CREATE TABLE "invoice_share_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"clinic_id" uuid NOT NULL REFERENCES "clinics"("id") ON DELETE CASCADE,
	"invoice_id" uuid NOT NULL REFERENCES "invoices"("id") ON DELETE CASCADE,
	-- SHA-256 del token en hexadecimal.
	"token_hash" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_by_member_id" uuid REFERENCES "clinic_members"("id") ON DELETE SET NULL,
	"created_at" timestamp with time zone NOT NULL DEFAULT now(),
	-- Cuántas veces se descargó. Sirve para saber si el tutor llegó a abrirlo.
	"access_count" integer NOT NULL DEFAULT 0,
	"last_access_at" timestamp with time zone,
	CONSTRAINT "invoice_share_links_token_unique" UNIQUE ("token_hash"),
	CONSTRAINT "invoice_share_links_access_count_valid" CHECK ("access_count" >= 0)
);

-- La descarga busca por hash; sin índice cada apertura sería un escaneo.
CREATE INDEX "invoice_share_links_token_idx" ON "invoice_share_links" ("token_hash");

-- Un comprobante puede compartirse varias veces (se reenvía, caduca, se
-- vuelve a generar); lo que se consulta es "los enlaces de esta boleta".
CREATE INDEX "invoice_share_links_invoice_idx" ON "invoice_share_links" ("invoice_id");
