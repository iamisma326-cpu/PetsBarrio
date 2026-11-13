-- ---------------------------------------------------------------------------
-- 0013_clinic_owners.sql
--
-- Permite que una clinica registre a un paciente NUEVO cuyo tutor no tiene
-- cuenta en VetBarrio. Hasta ahora `pets.owner_id` era NOT NULL, asi que la
-- clinica solo podia "adoptar" mascotas ya creadas por un tutor registrado:
-- el caso mas comun (llega alguien de la calle con su perro) no se cubria.
--
-- Modelo:
--   * `clinic_owners` es el tutor tal como lo conoce LA CLINICA (nombre,
--     telefono, documento). Apunta a `people`, que guarda nombres y apellidos
--     separados.
--   * `pets.owner_id` pasa a nullable. Una mascota puede pertenecer a:
--       - un usuario de VetBarrio  (owner_id)
--       - un tutor de clinica      (clinic_owner_id)
--     Nunca ambos, nunca ninguno.
--   * Cuando el tutor se registra en VetBarrio se rellena
--     `clinic_owners.linked_user_id`; su pasaporte empieza a mostrarla sin
--     mover datos entre tablas.
--
-- Privacidad: el pasaporte pertenece al tutor. La clinica LEE la mascota y
-- agrega historia clinica, pero no la edita.
-- ---------------------------------------------------------------------------

CREATE TABLE "clinic_owners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	-- Identidad normalizada: nombres y apellidos separados.
	"person_id" uuid NOT NULL,
	-- Cuenta de VetBarrio, cuando el tutor ya se registro. NULL mientras el
	-- tutor solo exista para la clinica.
	"linked_user_id" text,
	-- Contacto descompuesto: pais + numero nacional + tipo.
	"phone_country_code" varchar(4) DEFAULT '51' NOT NULL,
	"phone_national" varchar(15),
	"phone_kind" varchar(10),
	"email" varchar(160),
	"address" varchar(240),
	"district" varchar(100),
	"city" varchar(100),
	"notes" varchar(600),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinic_owners_phone_national_format" CHECK (
		"phone_national" IS NULL OR "phone_national" ~ '^[0-9]{6,15}$'
	),
	CONSTRAINT "clinic_owners_phone_kind_valid" CHECK (
		"phone_kind" IS NULL OR "phone_kind" IN ('mobile', 'landline', 'whatsapp')
	),
	CONSTRAINT "clinic_owners_phone_pair_consistent" CHECK (
		("phone_national" IS NULL) = ("phone_kind" IS NULL)
	)
);
--> statement-breakpoint

ALTER TABLE "clinic_owners"
	ADD CONSTRAINT "clinic_owners_clinic_id_fkey"
	FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE CASCADE;
--> statement-breakpoint

ALTER TABLE "clinic_owners"
	ADD CONSTRAINT "clinic_owners_person_id_fkey"
	FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE RESTRICT;
--> statement-breakpoint

-- Un mismo telefono no puede estar registrado dos veces en la misma clinica:
-- evita crear un tutor duplicado cada vez que llega la misma persona.
CREATE UNIQUE INDEX "clinic_owners_phone_unique"
	ON "clinic_owners" ("clinic_id", "phone_national")
	WHERE "phone_national" IS NOT NULL;
--> statement-breakpoint

-- Busqueda por documento dentro de una clinica.
CREATE INDEX "clinic_owners_person_idx" ON "clinic_owners" ("clinic_id", "person_id");
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- pets: el dueno pasa a ser opcional y se admite un tutor de clinica
-- ---------------------------------------------------------------------------
ALTER TABLE "pets" ALTER COLUMN "owner_id" DROP NOT NULL;
--> statement-breakpoint

ALTER TABLE "pets" ADD COLUMN "clinic_owner_id" uuid;
--> statement-breakpoint

ALTER TABLE "pets"
	ADD CONSTRAINT "pets_clinic_owner_id_fkey"
	FOREIGN KEY ("clinic_owner_id") REFERENCES "clinic_owners"("id") ON DELETE RESTRICT;
--> statement-breakpoint

-- Toda mascota debe tener un responsable: cuenta o tutor de clinica.
ALTER TABLE "pets"
	ADD CONSTRAINT "pets_has_owner" CHECK (
		"owner_id" IS NOT NULL OR "clinic_owner_id" IS NOT NULL
	);
--> statement-breakpoint

CREATE INDEX "pets_clinic_owner_idx" ON "pets" ("clinic_owner_id");
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- clinic_patients: enlazar la ficha del paciente con su tutor de clinica
-- ---------------------------------------------------------------------------
ALTER TABLE "clinic_patients" ADD COLUMN "clinic_owner_id" uuid;
--> statement-breakpoint

ALTER TABLE "clinic_patients"
	ADD CONSTRAINT "clinic_patients_clinic_owner_id_fkey"
	FOREIGN KEY ("clinic_owner_id") REFERENCES "clinic_owners"("id") ON DELETE RESTRICT;
--> statement-breakpoint

-- Numeracion de ficha por clinica, para que el mostrador pueda referirse al
-- paciente como "ficha 0012". Se calcula en la aplicacion; aqui solo el indice.
CREATE INDEX "clinic_patients_owner_idx" ON "clinic_patients" ("clinic_id", "clinic_owner_id");
