-- ============================================================================
-- M2 SCHOOLS V1.0.0 — ACADEMIC & CURRICULUM MANAGEMENT ENGINE
-- Operation: CMD-009 (Academic & Curriculum Management Engine)
-- Database Engine: PostgreSQL 15+ / Cloud SQL Compatible
-- Strict Multi-Tenant Isolation with Tenant Indexes & Row-Level Security
-- ============================================================================

-- 1. Academic Subjects (Multi-Section Curriculum Registry)
CREATE TABLE IF NOT EXISTS academic_subjects (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    code VARCHAR(32) NOT NULL,
    name VARCHAR(128) NOT NULL,
    section_category VARCHAR(32) NOT NULL, -- 'Nursery' | 'Primary' | 'Secondary'
    category VARCHAR(32) NOT NULL,         -- 'Core' | 'Elective' | 'Vocational' | 'Science' | 'Arts' | 'Commercial'
    applicable_grades JSONB NOT NULL DEFAULT '[]'::jsonb,
    credit_units INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(16) NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_school_subject_code UNIQUE (school_id, code)
);

CREATE INDEX IF NOT EXISTS idx_subjects_school ON academic_subjects(school_id);
CREATE INDEX IF NOT EXISTS idx_subjects_section ON academic_subjects(school_id, section_category);
CREATE INDEX IF NOT EXISTS idx_subjects_category ON academic_subjects(school_id, category);

-- 2. Teacher-Subject Assignments (Class & Stream Level)
CREATE TABLE IF NOT EXISTS teacher_subject_assignments (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    teacher_id VARCHAR(64) NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
    teacher_name VARCHAR(128) NOT NULL,
    subject_id VARCHAR(64) NOT NULL REFERENCES academic_subjects(id) ON DELETE CASCADE,
    subject_code VARCHAR(32) NOT NULL,
    subject_name VARCHAR(128) NOT NULL,
    class_level VARCHAR(64) NOT NULL,
    stream VARCHAR(64) NOT NULL,
    academic_session VARCHAR(32) NOT NULL,
    academic_term VARCHAR(32) NOT NULL,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    assigned_by VARCHAR(64) NOT NULL,
    CONSTRAINT uq_teacher_class_subject UNIQUE (school_id, teacher_id, subject_id, class_level, stream, academic_session, academic_term)
);

CREATE INDEX IF NOT EXISTS idx_teacher_assignments_school ON teacher_subject_assignments(school_id);
CREATE INDEX IF NOT EXISTS idx_teacher_assignments_teacher ON teacher_subject_assignments(school_id, teacher_id);
CREATE INDEX IF NOT EXISTS idx_teacher_assignments_class ON teacher_subject_assignments(school_id, class_level, stream);

-- 3. Examinations Registry
CREATE TABLE IF NOT EXISTS examinations (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    title VARCHAR(128) NOT NULL,
    exam_type VARCHAR(64) NOT NULL,        -- 'Continuous_Assessment' | 'Midterm_Exam' | 'Final_Term_Exam'
    academic_session VARCHAR(32) NOT NULL,
    academic_term VARCHAR(32) NOT NULL,
    start_date VARCHAR(32) NOT NULL,
    end_date VARCHAR(32) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'scheduled', -- 'scheduled' | 'in_progress' | 'grading' | 'published' | 'concluded'
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    published_at TIMESTAMPTZ,
    approved_by VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_exams_school_term ON examinations(school_id, academic_session, academic_term);

-- 4. Examination Timetable Schedules
CREATE TABLE IF NOT EXISTS exam_schedule_slots (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    exam_id VARCHAR(64) NOT NULL REFERENCES examinations(id) ON DELETE CASCADE,
    subject_id VARCHAR(64) NOT NULL REFERENCES academic_subjects(id) ON DELETE CASCADE,
    subject_name VARCHAR(128) NOT NULL,
    subject_code VARCHAR(32) NOT NULL,
    class_level VARCHAR(64) NOT NULL,
    date VARCHAR(32) NOT NULL,
    start_time VARCHAR(16) NOT NULL,
    end_time VARCHAR(16) NOT NULL,
    duration_minutes INTEGER NOT NULL DEFAULT 90,
    venue VARCHAR(64) NOT NULL,
    invigilator_name VARCHAR(128) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_exam_schedules_school_exam ON exam_schedule_slots(school_id, exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_schedules_date ON exam_schedule_slots(school_id, date);

-- 5. Assessment & Examination Scores (Grading Engine)
CREATE TABLE IF NOT EXISTS assessment_scores (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    student_id VARCHAR(64) NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    student_admission_no VARCHAR(64) NOT NULL,
    student_name VARCHAR(128) NOT NULL,
    subject_id VARCHAR(64) NOT NULL REFERENCES academic_subjects(id) ON DELETE CASCADE,
    subject_code VARCHAR(32) NOT NULL,
    subject_name VARCHAR(128) NOT NULL,
    class_level VARCHAR(64) NOT NULL,
    stream VARCHAR(64) NOT NULL,
    academic_session VARCHAR(32) NOT NULL,
    academic_term VARCHAR(32) NOT NULL,
    exam_id VARCHAR(64) NOT NULL REFERENCES examinations(id) ON DELETE CASCADE,
    ca1_score DECIMAL(5,2) NOT NULL DEFAULT 0.00,  -- max 20
    ca2_score DECIMAL(5,2) NOT NULL DEFAULT 0.00,  -- max 20
    exam_score DECIMAL(5,2) NOT NULL DEFAULT 0.00, -- max 60
    total_score DECIMAL(5,2) NOT NULL DEFAULT 0.00, -- max 100
    percentage DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    grade VARCHAR(4) NOT NULL DEFAULT 'F',         -- 'A' | 'B' | 'C' | 'D' | 'F'
    grade_remark VARCHAR(32) NOT NULL DEFAULT 'Fail',
    recorded_by_teacher_id VARCHAR(64) NOT NULL,
    recorded_by_teacher_name VARCHAR(128) NOT NULL,
    is_approved BOOLEAN NOT NULL DEFAULT FALSE,
    approved_by VARCHAR(64),
    audit_trail JSONB NOT NULL DEFAULT '[]'::jsonb,
    last_modified_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_student_exam_subject UNIQUE (school_id, student_id, exam_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_scores_school_student ON assessment_scores(school_id, student_id);
CREATE INDEX IF NOT EXISTS idx_scores_school_exam ON assessment_scores(school_id, exam_id);
CREATE INDEX IF NOT EXISTS idx_scores_school_class ON assessment_scores(school_id, class_level, stream);

-- 6. Row-Level Security (RLS) Configuration
ALTER TABLE academic_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_subject_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE examinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_schedule_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE assessment_scores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_academic_subjects ON academic_subjects;
CREATE POLICY tenant_isolation_academic_subjects ON academic_subjects
    FOR ALL
    USING (
        school_id = current_setting('app.current_tenant_id', true)
        OR current_setting('app.current_user_role', true) = 'super_admin'
    );

DROP POLICY IF EXISTS tenant_isolation_teacher_assignments ON teacher_subject_assignments;
CREATE POLICY tenant_isolation_teacher_assignments ON teacher_subject_assignments
    FOR ALL
    USING (
        school_id = current_setting('app.current_tenant_id', true)
        OR current_setting('app.current_user_role', true) = 'super_admin'
    );

DROP POLICY IF EXISTS tenant_isolation_examinations ON examinations;
CREATE POLICY tenant_isolation_examinations ON examinations
    FOR ALL
    USING (
        school_id = current_setting('app.current_tenant_id', true)
        OR current_setting('app.current_user_role', true) = 'super_admin'
    );

DROP POLICY IF EXISTS tenant_isolation_assessment_scores ON assessment_scores;
CREATE POLICY tenant_isolation_assessment_scores ON assessment_scores
    FOR ALL
    USING (
        school_id = current_setting('app.current_tenant_id', true)
        OR current_setting('app.current_user_role', true) = 'super_admin'
    );
