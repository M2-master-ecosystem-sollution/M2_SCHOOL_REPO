-- ============================================================================
-- M2 SCHOOLS V1.0.0 — SCHOOL & TENANT MANAGEMENT SCHEMA
-- Operation: CMD-007 (School & Tenant Management Engine)
-- Database Engine: PostgreSQL 15+ / Cloud SQL Compatible
-- ============================================================================

-- 1. Upgrade Schools Registry Table
ALTER TABLE IF EXISTS schools 
    ADD COLUMN IF NOT EXISTS registration_number VARCHAR(64),
    ADD COLUMN IF NOT EXISTS logo_url TEXT,
    ADD COLUMN IF NOT EXISTS school_type VARCHAR(32) NOT NULL DEFAULT 'k12',
    ADD COLUMN IF NOT EXISTS status VARCHAR(32) NOT NULL DEFAULT 'active';

CREATE INDEX IF NOT EXISTS idx_schools_status ON schools(status);
CREATE INDEX IF NOT EXISTS idx_schools_type ON schools(school_type);

-- 2. School Configurations Table (Independent Sections, Academic Cycles & Structure)
CREATE TABLE IF NOT EXISTS school_configurations (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL UNIQUE REFERENCES schools(id) ON DELETE CASCADE,
    has_nursery BOOLEAN NOT NULL DEFAULT TRUE,
    has_primary BOOLEAN NOT NULL DEFAULT TRUE,
    has_secondary BOOLEAN NOT NULL DEFAULT TRUE,
    has_vocational BOOLEAN NOT NULL DEFAULT FALSE,
    current_academic_year VARCHAR(32) NOT NULL DEFAULT '2024/2025',
    academic_terms_json JSONB NOT NULL DEFAULT '["Term 1", "Term 2", "Term 3"]'::jsonb,
    class_levels_json JSONB NOT NULL DEFAULT '["JSS 1", "JSS 2", "JSS 3", "SSS 1", "SSS 2", "SSS 3"]'::jsonb,
    grading_scale VARCHAR(64) NOT NULL DEFAULT 'Standard A-F',
    currency VARCHAR(16) NOT NULL DEFAULT 'USD',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_school_config_school ON school_configurations(school_id);

-- 3. Row-Level Security (RLS) for School Management & Configurations
ALTER TABLE school_configurations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_school_configurations ON school_configurations;

CREATE POLICY tenant_isolation_school_configurations ON school_configurations
    FOR ALL
    USING (
        school_id = current_setting('app.current_tenant_id', true)
        OR current_setting('app.current_user_role', true) = 'super_admin'
    );
