-- ============================================================================
-- M2 Schools — Universal Role Identity & Account Provisioning Schema Migration
-- Command: M2-SCHOOLS-IDENTITY-ENGINE-UPGRADE-001
-- Target: PostgreSQL 15+
-- ============================================================================

ALTER TABLE school_configurations
  ADD COLUMN IF NOT EXISTS student_id_prefix TEXT,
  ADD COLUMN IF NOT EXISTS teacher_registration_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS student_registration_enabled BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS generated_role_id TEXT,
  ADD COLUMN IF NOT EXISTS is_username_immutable BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS school_identity_mappings (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL UNIQUE REFERENCES schools(id) ON DELETE CASCADE,
  school_name TEXT NOT NULL,
  prefix TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS school_identity_mapping_school_idx
  ON school_identity_mappings (school_id);
CREATE UNIQUE INDEX IF NOT EXISTS school_identity_mapping_prefix_idx
  ON school_identity_mappings (prefix);

CREATE TABLE IF NOT EXISTS identity_serial_counters (
  id TEXT PRIMARY KEY,
  counter_type TEXT NOT NULL CHECK (counter_type IN ('teacher', 'student', 'school_admin', 'super_admin')),
  scope_key TEXT NOT NULL,
  year INTEGER NOT NULL,
  prefix TEXT NOT NULL,
  last_serial INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS identity_serial_counter_scope_idx
  ON identity_serial_counters (counter_type, scope_key, year);
CREATE INDEX IF NOT EXISTS identity_serial_counter_type_idx
  ON identity_serial_counters (counter_type, year);
