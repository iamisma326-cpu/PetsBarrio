-- ---------------------------------------------------------------------------
-- 0011_people.sql
--
-- Introduce `people` como fuente unica de identidad de personas fisicas.
-- Nombres y apellidos quedan separados (APIs de consulta y ordenamiento),
-- con dos apellidos obligatorios segun convencion peruana.
--
-- Notas de diseno:
--  * `full_name_normalized` es una columna GENERATED: se concatena y normaliza
--    (minusculas, sin acentos) para busqueda por fragmento sin ILIKE sobre
--    tres columnas. Requiere la extension `unaccent`, por eso es IMMUTABLE
--    una funcion envoltorio: unaccent() no es IMMUTABLE por si misma.
--  * `needs_review` marca filas migradas desde datos ambiguos (p.ej.
--    "Dra. Camila Rojas") donde no se puede deducir que parte es el apellido.
--    La migracion NUNCA adivina apellidos.
-- ---------------------------------------------------------------------------

CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- unaccent() no es IMMUTABLE, y una columna GENERATED exige una expresion
-- inmutable. Este envoltorio fija el diccionario y declara IMMUTABLE.
CREATE OR REPLACE FUNCTION public.immutable_unaccent(text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
STRICT
AS $$ SELECT public.unaccent('public.unaccent', $1) $$;
--> statement-breakpoint

CREATE TABLE "people" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	-- Nombres de pila. Puede haber compuestos: "Camila Alejandra".
	"given_names" varchar(120) NOT NULL,
	-- Apellido paterno. Obligatorio.
	"paternal_surname" varchar(60) NOT NULL,
	-- Apellido materno. Obligatorio por convencion peruana; se admite el
	-- literal 'NO REGISTRA' para personas que solo tienen un apellido.
	"maternal_surname" varchar(60) NOT NULL,
	-- Tratamiento profesional: "Dra.", "Dr.", "Lic.", "Mg.". Opcional y
	-- separado del nombre: nunca forma parte de la identidad.
	"title" varchar(12),
	-- Documento de identidad.
	"document_type" varchar(12),
	"document_number" varchar(16),
	"birth_date" date,
	-- Columna generada para busqueda y ordenamiento estable.
	"full_name_normalized" varchar(260) GENERATED ALWAYS AS (
		lower(
			public.immutable_unaccent(
				btrim(
					"given_names" || ' ' || "paternal_surname" || ' ' || "maternal_surname"
				)
			)
		)
	) STORED NOT NULL,
	-- true cuando los apellidos se rellenaron con un valor de relleno porque
	-- el origen no permitia deducirlos. Se corrigen desde ajustes.
	"needs_review" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "people_given_names_not_blank" CHECK (char_length(btrim("given_names")) > 0),
	CONSTRAINT "people_paternal_surname_not_blank" CHECK (char_length(btrim("paternal_surname")) > 0),
	CONSTRAINT "people_maternal_surname_not_blank" CHECK (char_length(btrim("maternal_surname")) > 0),
	CONSTRAINT "people_document_type_valid" CHECK ("document_type" IS NULL OR "document_type" IN ('dni', 'ce', 'pasaporte', 'ruc')),
	CONSTRAINT "people_document_number_format" CHECK (
		"document_number" IS NULL OR "document_number" ~ '^[0-9A-Za-z]{6,16}$'
	),
	-- Si hay numero de documento, debe haber tipo, y viceversa.
	CONSTRAINT "people_document_pair_consistent" CHECK (
		("document_type" IS NULL) = ("document_number" IS NULL)
	),
	-- El DNI peruano tiene exactamente 8 digitos.
	CONSTRAINT "people_dni_length" CHECK (
		"document_type" IS DISTINCT FROM 'dni' OR "document_number" ~ '^[0-9]{8}$'
	),
	-- El RUC peruano tiene exactamente 11 digitos.
	CONSTRAINT "people_ruc_length" CHECK (
		"document_type" IS DISTINCT FROM 'ruc' OR "document_number" ~ '^[0-9]{11}$'
	)
);
--> statement-breakpoint

-- Un documento identifica a una sola persona.
CREATE UNIQUE INDEX "people_document_unique"
	ON "people" ("document_type", "document_number")
	WHERE "document_number" IS NOT NULL;
--> statement-breakpoint

-- Ordenamiento alfabetico por apellidos (el caso de uso real de un listado).
CREATE INDEX "people_surnames_idx"
	ON "people" ("paternal_surname", "maternal_surname", "given_names");
--> statement-breakpoint

-- Busqueda por fragmento en cualquier posicion del nombre completo.
CREATE INDEX "people_full_name_trgm_idx"
	ON "people" USING gin ("full_name_normalized" gin_trgm_ops);
--> statement-breakpoint

-- La columna generada usa lower() sobre immutable_unaccent(); aseguramos que
-- la comparacion sea determinista y no dependa del collation del cluster.
CREATE INDEX "people_needs_review_idx" ON "people" ("needs_review") WHERE "needs_review" = true;
