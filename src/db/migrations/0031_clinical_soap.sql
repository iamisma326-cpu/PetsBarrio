-- Historia clínica en formato SOAP.
--
-- Hasta hoy una consulta era un `body` de texto libre más dos campos sueltos
-- (`diagnosis` y `treatment`). Eso alcanza para leer una ficha, pero no para
-- trabajar con ella: no se puede contar cuántos casos de una enfermedad hubo
-- en el mes, ni comparar la calidad de la historia entre veterinarios, ni
-- sacar una plantilla desde los casos frecuentes. Todo eso exige que el
-- contenido esté en apartados, no en un párrafo.
--
-- Los cuatro apartados son:
--   S subjetivo  → lo que cuenta el tutor (motivo, anamnesis, evolución)
--   O objetivo   → lo que se halla al examinar (constantes, examen físico)
--   A análisis   → diagnósticos diferenciales y diagnóstico final
--   P plan       → tratamiento, exámenes pedidos y seguimiento
--
-- `body`, `diagnosis` y `treatment` NO se borran: hay fichas antiguas cuyo
-- único contenido está ahí y perderlas sería perder historia clínica.

ALTER TABLE "clinical_entries" ADD COLUMN "subjective" varchar(2000);--> statement-breakpoint
ALTER TABLE "clinical_entries" ADD COLUMN "objective" varchar(2000);--> statement-breakpoint
ALTER TABLE "clinical_entries" ADD COLUMN "assessment" varchar(2000);--> statement-breakpoint
ALTER TABLE "clinical_entries" ADD COLUMN "plan_notes" varchar(2000);--> statement-breakpoint

-- Backfill.
--
-- La correspondencia no es perfecta porque el texto antiguo venía mezclado,
-- pero es la lectura más razonable de lo que había:
--   diagnosis  → assessment   (el diagnóstico ES el análisis)
--   treatment  → plan         (el tratamiento ES el plan)
--   body       → objective    (el cuerpo de la ficha solía describir hallazgos)
--
-- Se respeta el orden: si `diagnosis`/`treatment` estaban vacíos, el respaldo
-- queda en NULL en vez de en cadena vacía, para que la UI muestre "sin
-- completar" y no un apartado fantasma.
UPDATE "clinical_entries"
SET "assessment" = NULLIF(btrim("diagnosis"), '')
WHERE "assessment" IS NULL AND "diagnosis" IS NOT NULL;--> statement-breakpoint

UPDATE "clinical_entries"
SET "plan_notes" = NULLIF(btrim("treatment"), '')
WHERE "plan_notes" IS NULL AND "treatment" IS NOT NULL;--> statement-breakpoint

UPDATE "clinical_entries"
SET "objective" = NULLIF(btrim("body"), '')
WHERE "objective" IS NULL
  AND "body" IS NOT NULL
  AND btrim("body") <> '';--> statement-breakpoint

-- El CHECK original exigía que `body` no estuviera vacío. Con el SOAP eso ya
-- no se sostiene: una consulta puede tener todo su contenido en los cuatro
-- apartados y la nota libre vacía. Se reemplaza por una comprobación sobre el
-- conjunto, que es la regla real ("la atención dice algo").
ALTER TABLE "clinical_entries" DROP CONSTRAINT IF EXISTS "clinical_entries_body_not_blank";--> statement-breakpoint
ALTER TABLE "clinical_entries" ADD CONSTRAINT "clinical_entries_has_content" CHECK (
  char_length(btrim("body")) > 0
  OR char_length(btrim(COALESCE("subjective", ''))) > 0
  OR char_length(btrim(COALESCE("objective", ''))) > 0
  OR char_length(btrim(COALESCE("assessment", ''))) > 0
  OR char_length(btrim(COALESCE("plan_notes", ''))) > 0
);--> statement-breakpoint

-- Índice de trabajo clínico: "qué se diagnosticó en esta clínica entre dos
-- fechas" es la consulta que alimenta los reportes por patología. Parcial
-- porque las notas y las estéticas no llevan análisis y no aportan nada aquí.
CREATE INDEX IF NOT EXISTS "clinical_entries_assessment_idx"
  ON "clinical_entries" ("clinic_id", "created_at")
  WHERE "assessment" IS NOT NULL;
