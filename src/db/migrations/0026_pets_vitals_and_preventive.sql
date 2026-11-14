-- Datos de la mascota que faltaban, y estado vital explícito.
--
-- `archived_at` no distingue "se mudó de ciudad" de "murió": son dos cosas con
-- consecuencias distintas (una se puede revertir, la otra no) y meterlas en el
-- mismo campo obliga a leer las notas para saber qué pasó.
--
-- Sexo y esterilización se piden en cualquier historia clínica y hoy no
-- existían: había que escribirlos en texto libre, donde no se pueden filtrar
-- ni contar.
ALTER TABLE "pets" ADD COLUMN "sex_code" varchar(10);--> statement-breakpoint
ALTER TABLE "pets" ADD COLUMN "neutered" boolean;--> statement-breakpoint
ALTER TABLE "pets" ADD COLUMN "microchip" varchar(40);--> statement-breakpoint
ALTER TABLE "pets" ADD COLUMN "color" varchar(60);--> statement-breakpoint
-- active / inactive / deceased. Los dos primeros son estados de relación con
-- la clínica; `deceased` cambia lo que se puede hacer con la ficha.
ALTER TABLE "pets" ADD COLUMN "life_status" varchar(12) DEFAULT 'active' NOT NULL;--> statement-breakpoint

ALTER TABLE "pets" ADD CONSTRAINT "pets_sex_valid" CHECK ("sex_code" IS NULL OR "sex_code" IN ('male', 'female', 'unknown'));--> statement-breakpoint
ALTER TABLE "pets" ADD CONSTRAINT "pets_life_status_valid" CHECK ("life_status" IN ('active', 'inactive', 'deceased'));--> statement-breakpoint

-- El microchip es único cuando existe: dos mascotas con el mismo número es
-- siempre un error de tecleo, y detectarlo después cuesta una búsqueda a mano.
CREATE UNIQUE INDEX "pets_microchip_unique" ON "pets" ("microchip") WHERE "microchip" IS NOT NULL;--> statement-breakpoint

-- Planes preventivos: antipulgas y desparasitación.
--
-- No son solo un registro clínico: son una venta recurrente. Cada aplicación
-- lleva su producto, su próxima fecha y, cuando se cobró, el cargo asociado.
-- Van en una sola tabla porque el flujo es idéntico y separarlas obligaría a
-- duplicar el mismo formulario, las mismas validaciones y el mismo aviso.
CREATE TABLE "preventive_treatments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "clinic_id" uuid NOT NULL,
  "pet_id" uuid NOT NULL,
  -- 'antipulgas' o 'desparasitacion'
  "kind" varchar(20) NOT NULL,
  -- Producto principal y complementario: en la práctica se aplican dos a la
  -- vez (pipeta + collar, o desparasitante interno + externo).
  "product_id" uuid,
  "product_name" varchar(160) NOT NULL,
  "complementary_product_id" uuid,
  "complementary_name" varchar(160),
  -- Cadencia en días cuando es un plan recurrente (30, 90, 180, 365).
  "frequency_days" integer,
  "applied_at" timestamp with time zone NOT NULL,
  "next_due_at" timestamp with time zone,
  "next_product_name" varchar(160),
  "weight_kg" numeric(5, 2),
  -- Observaciones del día: heces, apetito, color y anamnesis del competidor
  -- se cubren aquí más los campos de examen, para no crear cuatro columnas
  -- que solo usa una clínica.
  "anamnesis" varchar(1000),
  "feces" varchar(40),
  "appetite" varchar(20),
  "notes" varchar(1000),
  "member_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

ALTER TABLE "preventive_treatments" ADD CONSTRAINT "preventive_treatments_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preventive_treatments" ADD CONSTRAINT "preventive_treatments_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preventive_treatments" ADD CONSTRAINT "preventive_treatments_product_id_clinic_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."clinic_products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preventive_treatments" ADD CONSTRAINT "preventive_treatments_complementary_product_id_clinic_products_id_fk" FOREIGN KEY ("complementary_product_id") REFERENCES "public"."clinic_products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preventive_treatments" ADD CONSTRAINT "preventive_treatments_member_id_clinic_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."clinic_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

CREATE INDEX "preventive_treatments_clinic_due_idx" ON "preventive_treatments" USING btree ("clinic_id","next_due_at");--> statement-breakpoint
CREATE INDEX "preventive_treatments_pet_idx" ON "preventive_treatments" USING btree ("clinic_id","pet_id","applied_at");--> statement-breakpoint

ALTER TABLE "preventive_treatments" ADD CONSTRAINT "preventive_treatments_kind_valid" CHECK ("kind" IN ('antipulgas', 'desparasitacion'));--> statement-breakpoint
ALTER TABLE "preventive_treatments" ADD CONSTRAINT "preventive_treatments_product_name_valid" CHECK (length(btrim("product_name")) >= 2);--> statement-breakpoint
ALTER TABLE "preventive_treatments" ADD CONSTRAINT "preventive_treatments_frequency_valid" CHECK ("frequency_days" IS NULL OR ("frequency_days" BETWEEN 1 AND 1095));--> statement-breakpoint
ALTER TABLE "preventive_treatments" ADD CONSTRAINT "preventive_treatments_appetite_valid" CHECK ("appetite" IS NULL OR "appetite" IN ('ausente', 'disminuido', 'normal', 'aumentado'));
