-- ==============================================================================
-- M2 Schools - PostgreSQL Row-Level Security (RLS) Policies
-- Authoritative Multi-Tenant Isolation Specification
-- ==============================================================================

-- 1. Enable Row-Level Security on all multi-tenant tables
ALTER TABLE schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE parents_guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE academic_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE academic_terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE graduation_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE communication_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE module_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- 2. Define Tenant Isolation Policies using current_setting('app.current_school_id')
-- Allows reading and modifying records only matching the tenant context set in the connection.

CREATE POLICY tenant_isolation_users ON users
  FOR ALL
  USING (school_id = current_setting('app.current_school_id', true))
  WITH CHECK (school_id = current_setting('app.current_school_id', true));

CREATE POLICY tenant_isolation_students ON students
  FOR ALL
  USING (school_id = current_setting('app.current_school_id', true))
  WITH CHECK (school_id = current_setting('app.current_school_id', true));

CREATE POLICY tenant_isolation_parents ON parents_guardians
  FOR ALL
  USING (school_id = current_setting('app.current_school_id', true))
  WITH CHECK (school_id = current_setting('app.current_school_id', true));

CREATE POLICY tenant_isolation_teachers ON teachers
  FOR ALL
  USING (school_id = current_setting('app.current_school_id', true))
  WITH CHECK (school_id = current_setting('app.current_school_id', true));

CREATE POLICY tenant_isolation_sessions ON academic_sessions
  FOR ALL
  USING (school_id = current_setting('app.current_school_id', true))
  WITH CHECK (school_id = current_setting('app.current_school_id', true));

CREATE POLICY tenant_isolation_terms ON academic_terms
  FOR ALL
  USING (school_id = current_setting('app.current_school_id', true))
  WITH CHECK (school_id = current_setting('app.current_school_id', true));

CREATE POLICY tenant_isolation_classes ON classes
  FOR ALL
  USING (school_id = current_setting('app.current_school_id', true))
  WITH CHECK (school_id = current_setting('app.current_school_id', true));

CREATE POLICY tenant_isolation_sections ON sections
  FOR ALL
  USING (school_id = current_setting('app.current_school_id', true))
  WITH CHECK (school_id = current_setting('app.current_school_id', true));

CREATE POLICY tenant_isolation_subjects ON subjects
  FOR ALL
  USING (school_id = current_setting('app.current_school_id', true))
  WITH CHECK (school_id = current_setting('app.current_school_id', true));

CREATE POLICY tenant_isolation_teacher_assignments ON teacher_assignments
  FOR ALL
  USING (school_id = current_setting('app.current_school_id', true))
  WITH CHECK (school_id = current_setting('app.current_school_id', true));

CREATE POLICY tenant_isolation_registrations ON student_registrations
  FOR ALL
  USING (school_id = current_setting('app.current_school_id', true))
  WITH CHECK (school_id = current_setting('app.current_school_id', true));

-- 3. Permanent Ledger Protection: student_payments cannot be dropped or deleted by modules
CREATE POLICY tenant_isolation_payments ON student_payments
  FOR SELECT
  USING (school_id = current_setting('app.current_school_id', true));

CREATE POLICY tenant_isolation_payments_insert ON student_payments
  FOR INSERT
  WITH CHECK (school_id = current_setting('app.current_school_id', true));

-- Explicitly disallow DELETE on student_payments for normal roles to enforce permanence
REVOKE DELETE ON student_payments FROM PUBLIC;

CREATE POLICY tenant_isolation_graduations ON graduation_records
  FOR ALL
  USING (school_id = current_setting('app.current_school_id', true))
  WITH CHECK (school_id = current_setting('app.current_school_id', true));

CREATE POLICY tenant_isolation_communications ON communication_records
  FOR ALL
  USING (school_id = current_setting('app.current_school_id', true))
  WITH CHECK (school_id = current_setting('app.current_school_id', true));

CREATE POLICY tenant_isolation_modules ON module_registry
  FOR ALL
  USING (school_id = current_setting('app.current_school_id', true))
  WITH CHECK (school_id = current_setting('app.current_school_id', true));

CREATE POLICY tenant_isolation_audit ON audit_logs
  FOR ALL
  USING (school_id = current_setting('app.current_school_id', true))
  WITH CHECK (school_id = current_setting('app.current_school_id', true));
