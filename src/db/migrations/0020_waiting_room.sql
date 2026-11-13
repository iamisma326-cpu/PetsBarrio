-- Sala de espera.
--
-- `checked_in_at` marca la llegada del paciente y `started_at` el inicio de
-- la atención. Se derivan de ellas el tiempo de espera y la cola del día sin
-- tocar `status`, que sigue describiendo el ciclo de la cita.
--
-- Nulables: toda cita histórica ya está terminada o nunca llegó a sala.
ALTER TABLE "appointments" ADD COLUMN "checked_in_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "started_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "appointments_clinic_waiting_idx" ON "appointments" USING btree ("clinic_id","checked_in_at");
