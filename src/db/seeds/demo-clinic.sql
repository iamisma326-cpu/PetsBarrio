-- Siembra de datos demo para la feria (Semana Técnica 2026).
-- Idempotente: borra la clínica demo previa y la recrea completa.

BEGIN;

-- ----------------------------------------------------------------------
-- Limpieza de la clínica demo anterior
-- ----------------------------------------------------------------------
DELETE FROM invoice_lines WHERE clinic_id IN (SELECT id FROM clinics WHERE slug = 'veterinaria-huellitas-demo');
DELETE FROM clinical_entries WHERE clinic_id IN (SELECT id FROM clinics WHERE slug = 'veterinaria-huellitas-demo');
DELETE FROM appointments WHERE clinic_id IN (SELECT id FROM clinics WHERE slug = 'veterinaria-huellitas-demo');
DELETE FROM clinic_patients WHERE clinic_id IN (SELECT id FROM clinics WHERE slug = 'veterinaria-huellitas-demo');
DELETE FROM clinic_services WHERE clinic_id IN (SELECT id FROM clinics WHERE slug = 'veterinaria-huellitas-demo');
DELETE FROM clinic_members WHERE clinic_id IN (SELECT id FROM clinics WHERE slug = 'veterinaria-huellitas-demo');
DELETE FROM clinics WHERE slug = 'veterinaria-huellitas-demo';

-- Mascotas demo del tutor (se recrean para que la demo sea reproducible)
DELETE FROM pets WHERE owner_id = '0d45d09a-8161-4756-9cbe-4d31dd2bf70c';

-- ----------------------------------------------------------------------
-- Clínica
-- ----------------------------------------------------------------------
INSERT INTO clinics (
  id, slug, name, phone, email, address, district, city, description,
  is_published
)
VALUES (
  'c0000000-0000-4000-8000-000000000001',
  'veterinaria-huellitas-demo',
  'Veterinaria Huellitas',
  '+51 987 654 321',
  'citas@huellitas.pe',
  'Av. Aviación 2345',
  'San Borja',
  'Lima',
  'Clínica veterinaria de barrio con más de 12 años cuidando la salud de las mascotas de San Borja. Consultas, vacunación, laboratorio y cirugía menor.',
  true
);

-- ----------------------------------------------------------------------
-- Equipo
-- ----------------------------------------------------------------------
INSERT INTO clinic_members (id, clinic_id, user_id, display_name, role, is_active)
VALUES
  ('c1000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001',
   '775dd1ea-7346-46a3-a745-dfd2ece225ca', 'Dra. Camila Rojas', 'owner', true),
  ('c1000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', 'Luis Torres (recepción)', 'reception', true);

-- ----------------------------------------------------------------------
-- Servicios
-- ----------------------------------------------------------------------
INSERT INTO clinic_services (clinic_id, name, category, price_cents, duration_minutes, is_active)
VALUES
  ('c0000000-0000-4000-8000-000000000001', 'Consulta general', 'consulta', 6000, 30, true),
  ('c0000000-0000-4000-8000-000000000001', 'Vacuna antirrábica', 'vacunacion', 4500, 15, true),
  ('c0000000-0000-4000-8000-000000000001', 'Vacuna séxtuple', 'vacunacion', 7000, 15, true),
  ('c0000000-0000-4000-8000-000000000001', 'Desparasitación', 'desparasitacion', 3500, 15, true),
  ('c0000000-0000-4000-8000-000000000001', 'Limpieza dental', 'estetica', 18000, 60, true),
  ('c0000000-0000-4000-8000-000000000001', 'Control postoperatorio', 'otro', 0, 20, true);

-- ----------------------------------------------------------------------
-- Mascotas del tutor demo
-- ----------------------------------------------------------------------
INSERT INTO pets (id, owner_id, name, species_code, breed_code, birth_date, weight_kg, allergies, medical_conditions)
VALUES
  ('d0000000-0000-4000-8000-000000000001', '0d45d09a-8161-4756-9cbe-4d31dd2bf70c',
   'Rocky', 'dog', 'dog-mixed', '2021-03-15', 14.20, 'Alergia leve a la proteína de pollo',
   'Dermatitis alérgica estacional'),
  ('d0000000-0000-4000-8000-000000000002', '0d45d09a-8161-4756-9cbe-4d31dd2bf70c',
   'Luna', 'cat', 'cat-mixed', '2022-08-02', 4.10, 'Ninguna',
   NULL);

-- ----------------------------------------------------------------------
-- Pacientes de la clínica
-- ----------------------------------------------------------------------
INSERT INTO clinic_patients (clinic_id, pet_id, primary_vet_member_id, file_number, chronic_notes, status)
VALUES
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   'c1000000-0000-4000-8000-000000000001', 'HC-0001',
   'Dermatitis alérgica estacional. Evitar alimento con pollo.', 'active'),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002',
   'c1000000-0000-4000-8000-000000000001', 'HC-0002', NULL, 'active'),
  -- Tercer paciente de ejemplo
  ('c0000000-0000-4000-8000-000000000001', 'ecff0fe4-47b2-459c-b94b-543c10771667',
   'c1000000-0000-4000-8000-000000000001', 'HC-0003', 'Sobrepeso. Plan de reducción iniciado.', 'active');

-- ----------------------------------------------------------------------
-- Historia clínica
-- ----------------------------------------------------------------------
INSERT INTO clinical_entries (
  clinic_id, pet_id, author_member_id, entry_type, title, body,
  weight_kg, temperature_c, heart_rate_bpm, diagnosis, treatment, created_at
)
VALUES
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   'c1000000-0000-4000-8000-000000000001', 'consulta', 'Consulta por dermatitis',
   'El tutor reporta picazón persistente en zona lumbar desde hace dos semanas. Al examen se observa eritema leve en flancos, sin lesiones exudativas. Se indica baño medicado dos veces por semana y control en 15 días.',
   14.20, 38.50, 98, 'Dermatitis alérgica estacional', 'Baño medicado con clorhexidina 2%. Eliminar pollo de la dieta por 30 días.',
   now() - interval '18 days'),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   'c1000000-0000-4000-8000-000000000001', 'vacunacion', 'Vacunación antirrábica anual',
   'Paciente estable. Se aplicó vacuna antirrábica vía subcutánea en región interescapular. Observación de 20 minutos sin reacciones adversas. Tutor recibe carné actualizado.',
   14.20, 38.30, 96, 'Paciente sano, esquema al día', 'Vacuna antirrábica 1 ml SC. Próximo refuerzo en 12 meses.',
   now() - interval '5 days'),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002',
   'c1000000-0000-4000-8000-000000000001', 'consulta', 'Control de peso y estado general',
   'Gata de interior, sin síntomas. Peso estable respecto a la última visita. Se refuerza recomendación de juego diario y control de porciones.',
   4.10, 38.60, 120, 'Paciente sano', 'Mantener alimentación actual. Control en 6 meses.',
   now() - interval '9 days'),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002',
   'c1000000-0000-4000-8000-000000000001', 'vacunacion', 'Refuerzo triple felina',
   'Aplicación de vacuna triple felina. Sin reacciones inmediatas. Se registra lote en carné.',
   4.10, 38.40, 118, 'Paciente sano', 'Vacuna triple felina 1 ml SC.', now() - interval '2 days');

-- ----------------------------------------------------------------------
-- Citas (mezcla de estados para que la agenda se vea viva)
-- ----------------------------------------------------------------------
INSERT INTO appointments (
  clinic_id, pet_id, client_user_id, assigned_member_id, service_type, reason,
  owner_notes, clinic_notes, scheduled_for, duration_minutes, status,
  requested_by_user_id, confirmed_at, completed_at
)
VALUES
  -- Pendiente de confirmar (para demostrar la bandeja de entrada)
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', NULL, 'vacunacion',
   'Refuerzo de vacuna séxtuple', 'Rocky está al día con la antirrábica, falta la séxtuple.',
   NULL, date_trunc('day', now()) + interval '3 days 10 hours', 15, 'requested',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', NULL, NULL),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', NULL, 'consulta',
   'Luna se rasca mucho la oreja derecha', 'Tiene la oreja enrojecida desde ayer.',
   NULL, date_trunc('day', now()) + interval '4 days 15 hours 30 minutes', 30, 'requested',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', NULL, NULL),
  -- Confirmadas de hoy
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', 'c1000000-0000-4000-8000-000000000001', 'control',
   'Control de dermatitis', 'Sigue con picazón leve en el lomo.', 'Traer registro de baños medicados.',
   date_trunc('day', now()) + interval '11 hours', 20, 'confirmed',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', now() - interval '1 day', NULL),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', 'c1000000-0000-4000-8000-000000000001', 'consulta',
   'Revisión general de Luna', NULL, NULL,
   date_trunc('day', now()) + interval '16 hours', 30, 'confirmed',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', now() - interval '1 day', NULL),
  -- Atendida (histórico)
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', 'c1000000-0000-4000-8000-000000000001', 'vacunacion',
   'Vacuna antirrábica anual', NULL, 'Aplicada sin incidencias.',
   date_trunc('day', now()) - interval '5 days' + interval '10 hours', 15, 'completed',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', now() - interval '6 days', now() - interval '5 days');

-- ----------------------------------------------------------------------
-- Caja: movimientos de los últimos días
-- ----------------------------------------------------------------------
INSERT INTO invoice_lines (
  clinic_id, pet_id, client_user_id, appointment_id, description,
  quantity, unit_price_cents, status, issued_on
)
VALUES
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', NULL, 'Vacuna antirrábica',
   1, 4500, 'paid', CURRENT_DATE),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', NULL, 'Consulta general',
   1, 6000, 'paid', CURRENT_DATE),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', NULL, 'Consulta general',
   1, 6000, 'pending', CURRENT_DATE),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', NULL, 'Vacuna séxtuple',
   1, 7000, 'paid', CURRENT_DATE - 1),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002',
   '0d45d09a-8161-4756-9cbe-4d31dd2bf70c', NULL, 'Desparasitación',
   1, 3500, 'paid', CURRENT_DATE - 1),
  ('c0000000-0000-4000-8000-000000000001', 'ecff0fe4-47b2-459c-b94b-543c10771667',
   'b5640d04-a077-49c7-b823-ef1dff642fd3', NULL, 'Limpieza dental',
   1, 18000, 'paid', CURRENT_DATE - 2);

COMMIT;
