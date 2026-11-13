-- ---------------------------------------------------------------------------
-- 0012_backfill_people.sql
--
-- Migra las identidades existentes a `people` y crea el puente
-- `user_profiles.person_id`.
--
-- POLITICA ANTI-ADIVINACION
-- La migracion NO intenta deducir que palabra de "Carlos Ismael Campos
-- Espinoza" es nombre y cual apellido, y menos aun separa "Dra. Camila Rojas".
-- Adivinar apellidos en silencio produce datos corruptos que nadie detecta.
--
-- En su lugar:
--   * Si el origen YA trae nombres y apellidos separados (`user_profiles`),
--     se usa ese dato tal cual:
--       given_names = "Carlos Ismael"  → given_names
--       surnames    = "Campos Espinoza" → apellido paterno + materno
--     Separar "Campos Espinoza" en paterno/materno SI es seguro: en la
--     convencion peruana el orden es fijo (paterno primero).
--   * Si el origen es un solo campo (`clinic_members.display_name`), el texto
--     completo va a `given_names` y los apellidos quedan con el marcador de
--     posicion, marcado con `needs_review = true`.
-- ---------------------------------------------------------------------------

-- 1) Puente user_profiles -> people -----------------------------------------
ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "person_id" uuid;
--> statement-breakpoint

DO $$
DECLARE
  profile record;
  parts text[];
  given text;
  paternal text;
  maternal text;
  new_person_id uuid;
BEGIN
  FOR profile IN
    SELECT user_id, given_names, surnames
    FROM user_profiles
    WHERE person_id IS NULL
  LOOP
    given := btrim(profile.given_names);

    -- "Campos Espinoza" -> paterno "Campos", materno "Espinoza".
    -- Si solo hay una palabra, el materno queda como marcador.
    parts := regexp_split_to_array(btrim(profile.surnames), '\s+');

    IF array_length(parts, 1) >= 2 THEN
      paternal := parts[1];
      maternal := array_to_string(parts[2:array_length(parts, 1)], ' ');
    ELSIF array_length(parts, 1) = 1 THEN
      paternal := parts[1];
      maternal := 'NO REGISTRA';
    ELSE
      paternal := 'NO REGISTRA';
      maternal := 'NO REGISTRA';
    END IF;

    INSERT INTO people (given_names, paternal_surname, maternal_surname, needs_review)
    VALUES (given, paternal, maternal, maternal = 'NO REGISTRA')
    RETURNING id INTO new_person_id;

    UPDATE user_profiles SET person_id = new_person_id WHERE user_id = profile.user_id;
  END LOOP;
END $$;
--> statement-breakpoint

-- 2) Miembros de clinica ----------------------------------------------------
ALTER TABLE "clinic_members" ADD COLUMN IF NOT EXISTS "person_id" uuid;
--> statement-breakpoint

DO $$
DECLARE
  member record;
  raw_name text;
  clean_name text;
  extracted_title text;
  new_person_id uuid;
BEGIN
  FOR member IN
    SELECT id, display_name
    FROM clinic_members
    WHERE person_id IS NULL
  LOOP
    raw_name := btrim(member.display_name);

    -- Extraer tratamiento conocido al inicio: "Dra. ", "Dr. ", "Lic. ".
    extracted_title := NULL;
    clean_name := raw_name;

    IF raw_name ~* '^(dra|dr|lic|mg|ing|prof)\.?\s+' THEN
      extracted_title :=
        CASE lower(regexp_replace(raw_name, '[.\s].*$', ''))
          WHEN 'dra' THEN 'Dra.'
          WHEN 'dr' THEN 'Dr.'
          WHEN 'lic' THEN 'Lic.'
          WHEN 'mg' THEN 'Mg.'
          WHEN 'ing' THEN 'Ing.'
          WHEN 'prof' THEN 'Prof.'
        END;
      clean_name := regexp_replace(raw_name, '^[^ ]+\s+', '');
    END IF;

    -- Quitar cargo entre parentesis: "Luis Torres (recepción)" -> "Luis Torres".
    clean_name := btrim(regexp_replace(clean_name, '\([^)]*\)', ''));

    -- El nombre completo va a given_names. Los apellidos NO se adivinan.
    -- Esto deja needs_review = true para que se corrijan en ajustes.
    INSERT INTO people (
      given_names, paternal_surname, maternal_surname, title, needs_review
    )
    VALUES (clean_name, 'NO REGISTRA', 'NO REGISTRA', extracted_title, true)
    RETURNING id INTO new_person_id;

    UPDATE clinic_members SET person_id = new_person_id WHERE id = member.id;
  END LOOP;
END $$;
--> statement-breakpoint

-- 3) Restricciones ahora que los datos estan migrados ----------------------
ALTER TABLE "user_profiles"
  ADD CONSTRAINT "user_profiles_person_id_fkey"
  FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE RESTRICT;
--> statement-breakpoint

ALTER TABLE "clinic_members"
  ADD CONSTRAINT "clinic_members_person_id_fkey"
  FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE RESTRICT;

CREATE INDEX "user_profiles_person_idx" ON "user_profiles" ("person_id");
CREATE INDEX "clinic_members_person_idx" ON "clinic_members" ("person_id");
