-- Adjuntos de laboratorio sin atención asociada.
--
-- Hasta ahora `clinical_attachments.clinical_entry_id` era obligatorio: todo
-- archivo colgaba de una consulta. Pero el PDF del laboratorio llega días
-- después y a veces sin una consulta detrás (un control pedido por teléfono,
-- por ejemplo). Con la columna obligatoria, esos archivos no se podían subir.
--
-- El vínculo real de un resultado es `lab_order_lines.attachment_id`, que ya
-- existe desde la migración que creó el laboratorio. Lo que falta es permitir
-- que la fila del adjunto no tenga atención.
--
-- Se conserva la columna y su borrado en cascada: los adjuntos que sí nacen de
-- una consulta siguen comportándose igual que antes.

ALTER TABLE clinical_attachments
  ALTER COLUMN clinical_entry_id DROP NOT NULL;
