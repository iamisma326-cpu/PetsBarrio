-- Cupo de jaulas del hotel, configurable por clínica.
--
-- Grooming y hotel ya avisan por WhatsApp, pero no había forma de saber si
-- cabe un perro más el sábado. El número de jaulas es un dato de la clínica,
-- no una entidad que se reserve: aquí no se asigna la jaula 3 al perro de
-- Rocky, solo se cuenta cuántos pueden quedarse a la vez.
--
-- Se guarda como columna de `clinics` (igual que `accepted_walk_ins`) y no
-- como tabla aparte para no crear un esquema de jaulas individuales que
-- después no se usaría.
--
-- 0 significa "no configurado". Con 0 no se avisa de excesos: una clínica que
-- no dijo cuántas jaulas tiene no debe ver un error inventado cada vez que
-- registra una estancia.

ALTER TABLE clinics
  ADD COLUMN IF NOT EXISTS hotel_cages integer NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'clinics_hotel_cages_valid'
  ) THEN
    ALTER TABLE clinics
      ADD CONSTRAINT clinics_hotel_cages_valid CHECK (hotel_cages >= 0);
  END IF;
END $$;
