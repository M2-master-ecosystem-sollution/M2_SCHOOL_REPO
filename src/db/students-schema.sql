-- ============================================================================
-- M2 SCHOOLS V1.0.0 — STUDENT INFORMATION SYSTEM & ADMISSION ENGINE
-- Operation: CMD-008 (Student Information System & Admission Engine)
-- Database Engine: PostgreSQL 15+ / Cloud SQL Compatible
-- ============================================================================

-- 1. Upgrade Students Registry Table
ALTER TABLE IF EXISTS students
    ADD COLUMN IF NOT EXISTS first_name VARCHAR(64),
    ADD COLUMN IF NOT EXISTS middle_name VARCHAR(64),
    ADD COLUMN IF NOT EXISTS surname VARCHAR(64),
    ADD COLUMN IF NOT EXISTS admission_date VARCHAR(32),
    ADD COLUMN IF NOT EXISTS academic_starting_year VARCHAR(32),
    ADD COLUMN IF NOT EXISTS photo_url TEXT,
    ADD COLUMN IF NOT EXISTS section_category VARCHAR(32) NOT NULL DEFAULT 'Secondary',
    ADD COLUMN IF NOT EXISTS grade_level VARCHAR(64) NOT NULL DEFAULT 'Grade 10',
    ADD COLUMN IF NOT EXISTS stream VARCHAR(64) NOT NULL DEFAULT 'Stream A';

CREATE INDEX IF NOT EXISTS idx_students_section ON students(school_id, section_category);
CREATE INDEX IF NOT EXISTS idx_students_grade ON students(school_id, grade_level);

-- 2. Upgrade Parents and Guardians Table
ALTER TABLE IF EXISTS parents_guardians
    ADD COLUMN IF NOT EXISTS alternative_phone VARCHAR(32);

-- 3. Student Class Transfers Table (Immutable Audit History)
CREATE TABLE IF NOT EXISTS student_class_transfers (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    student_id VARCHAR(64) NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    from_class VARCHAR(64) NOT NULL,
    to_class VARCHAR(64) NOT NULL,
    transfer_date VARCHAR(32) NOT NULL,
    academic_year VARCHAR(32) NOT NULL,
    reason TEXT,
    authorized_by VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_transfers_school_student ON student_class_transfers(school_id, student_id);
CREATE INDEX IF NOT EXISTS idx_transfers_transfer_date ON student_class_transfers(school_id, transfer_date);

-- 4. Row-Level Security (RLS) for Student Information and Transfers
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE parents_guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_class_transfers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_student_transfers ON student_class_transfers;

CREATE POLICY tenant_isolation_student_transfers ON student_class_transfers
    FOR ALL
    USING (
        school_id = current_setting('app.current_tenant_id', true)
        OR current_setting('app.current_user_role', true) = 'super_admin'
    );
