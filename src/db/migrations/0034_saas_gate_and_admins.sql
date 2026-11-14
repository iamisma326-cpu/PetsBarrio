-- Puerta de entrada al SaaS: solicitudes de clínicas y administradores.
--
-- Hasta ahora cualquier usuario logueado podía crear una clínica desde
-- `POST /api/clinics` y usarla gratis para siempre. No había plan, ni pago, ni
-- aprobación: el SaaS no tenía forma de saber quién paga.
--
-- El modelo que se implanta es de puerta cerrada: la clínica deja una
-- solicitud desde la landing y el administrador la aprueba. La tabla
-- `clinic_requests` es la bandeja que evita perder solicitudes en el WhatsApp.
--
-- Los administradores se identifican por email y no por `user_id` porque hay
-- que poder pre-autorizar a alguien que todavía no se registró.

-- ── Estado comercial de la clínica ────────────────────────────────────────

-- El default es `active` a propósito: las filas que ya existen (la demo) no
-- deben quedar bloqueadas al aplicar esta migración. Son las altas nuevas las
-- que nacen en `pending`.
ALTER TABLE clinics
  ADD COLUMN IF NOT EXISTS status varchar(16) NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS plan varchar(32),
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'clinics_status_valid'
  ) THEN
    ALTER TABLE clinics
      ADD CONSTRAINT clinics_status_valid
      CHECK (status IN ('pending', 'active', 'suspended'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS clinics_status_idx ON clinics (status, created_at);

-- ── Administradores de la plataforma ─────────────────────────────────────

CREATE TABLE IF NOT EXISTS platform_admins (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email            varchar(200) NOT NULL UNIQUE,
  note             varchar(200),
  claimed_user_id  text,
  claimed_at       timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_admins_email_lowercase CHECK (email = lower(email))
);

-- ── Solicitudes de acceso ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS clinic_requests (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_name       varchar(160) NOT NULL,
  contact_name      varchar(160) NOT NULL,
  email             varchar(200) NOT NULL,
  phone             varchar(30) NOT NULL,
  ruc               varchar(11),
  city              varchar(100),
  staff_count       integer,
  plan_interest     varchar(32),
  message           varchar(1000),
  status            varchar(16) NOT NULL DEFAULT 'nueva',
  created_clinic_id uuid REFERENCES clinics(id) ON DELETE SET NULL,
  reviewed_by       text,
  reviewed_at       timestamptz,
  review_notes      varchar(600),
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT clinic_requests_status_valid
    CHECK (status IN ('nueva', 'aprobada', 'rechazada')),
  CONSTRAINT clinic_requests_staff_valid
    CHECK (staff_count IS NULL OR staff_count >= 0)
);

CREATE INDEX IF NOT EXISTS clinic_requests_status_idx
  ON clinic_requests (status, created_at);

-- ── Marca de admin en el perfil ──────────────────────────────────────────

ALTER TABLE user_profiles
  ADD COLUMN IF NOT EXISTS is_platform_admin boolean NOT NULL DEFAULT false;

-- ── Administradores pre-autorizados ──────────────────────────────────────
--
-- Todavía no tienen cuenta: se reclaman solos cuando guarden su perfil (ver
-- `PUT /api/profile`). Sin esto el panel de administración no tendría dueño y
-- nadie podría aprobar la primera clínica.

INSERT INTO platform_admins (email, note)
VALUES
  ('iamisma326@gmail.com', 'Dueño de la plataforma'),
  ('carlos.campose@istpargentina.edu.pe', 'Administrador')
ON CONFLICT (email) DO NOTHING;
