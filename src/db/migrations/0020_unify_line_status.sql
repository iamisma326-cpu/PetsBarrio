-- Unifica el nombre del estado pendiente entre cabecera y líneas.
--
-- `invoices` (0010/0015) usa 'draft' para el comprobante emitido sin cobrar,
-- pero `invoice_lines` se declaró con 'pending' en 0010. El mismo concepto
-- tenía dos nombres según la tabla, así que emitir un pendiente fallaba al
-- insertar sus líneas.
--
-- Se elige 'draft' porque es el que ya usan la cabecera, las etiquetas de la
-- interfaz ("Pendiente") y el reporte de caja.

ALTER TABLE "invoice_lines" DROP CONSTRAINT "invoice_lines_status_valid";

-- Normaliza cualquier fila existente antes de reapretar la restricción.
UPDATE "invoice_lines" SET "status" = 'draft' WHERE "status" = 'pending';

ALTER TABLE "invoice_lines"
  ADD CONSTRAINT "invoice_lines_status_valid"
  CHECK ("status" IN ('draft', 'paid', 'void'));

ALTER TABLE "invoice_lines" ALTER COLUMN "status" SET DEFAULT 'draft';
