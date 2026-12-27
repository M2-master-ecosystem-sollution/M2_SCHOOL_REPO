-- ============================================================================
-- M2 SCHOOLS V1.0.0 — AUTHENTICATION & MULTI-TENANT IDENTITY MIGRATION
-- Database: PostgreSQL 15+ / Cloud SQL
-- Operation: CMD-005 (Auth & Login Foundation)
-- ============================================================================

-- 1. Ensure Multi-Tenant Users Table Exists
CREATE TABLE IF NOT EXISTS m2_users (
    id VARCHAR(64) PRIMARY KEY,
    school_id VARCHAR(64) NOT NULL REFERENCES schools(id) ON DELETE RESTRICT,
    username VARCHAR(64) NOT NULL,
    email VARCHAR(128) NOT NULL,
    full_name VARCHAR(128) NOT NULL,
    role_id VARCHAR(32) NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_m2_users_school ON m2_users(school_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_m2_users_school_email ON m2_users(school_id, email);
CREATE UNIQUE INDEX IF NOT EXISTS uq_m2_users_school_username ON m2_users(school_id, username);

-- 2. User Tenant Bindings (Multi-School Associations & Access Scopes)
CREATE TABLE IF NOT EXISTS m2_user_tenants (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES m2_users(id) ON DELETE CASCADE,
    school_id VARCHAR(64) NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    role_id VARCHAR(32) NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_m2_user_school UNIQUE (user_id, school_id)
);

CREATE INDEX IF NOT EXISTS idx_m2_user_tenants_user ON m2_user_tenants(user_id);
CREATE INDEX IF NOT EXISTS idx_m2_user_tenants_school ON m2_user_tenants(school_id);

-- 3. Authoritative Cryptographic Credentials Table (Zero Plaintext)
CREATE TABLE IF NOT EXISTS m2_auth_credentials (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL UNIQUE REFERENCES m2_users(id) ON DELETE CASCADE,
    password_hash VARCHAR(256) NOT NULL,
    salt VARCHAR(128) NOT NULL,
    algorithm VARCHAR(32) NOT NULL DEFAULT 'Argon2id',
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    last_login_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_m2_auth_credentials_user ON m2_auth_credentials(user_id);

-- 4. Authoritative Session Tokens Table
CREATE TABLE IF NOT EXISTS m2_user_sessions (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES m2_users(id) ON DELETE CASCADE,
    school_id VARCHAR(64) NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    session_token VARCHAR(256) NOT NULL UNIQUE,
    ip_address VARCHAR(45),
    user_agent TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_m2_user_sessions_user ON m2_user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_m2_user_sessions_school ON m2_user_sessions(school_id);
CREATE INDEX IF NOT EXISTS idx_m2_user_sessions_token ON m2_user_sessions(session_token);
CREATE INDEX IF NOT EXISTS idx_m2_user_sessions_expiry ON m2_user_sessions(expires_at);

-- 5. Row-Level Security (RLS) for PostgreSQL Multi-Tenant Enforcement
ALTER TABLE m2_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE m2_user_tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE m2_user_sessions ENABLE ROW LEVEL SECURITY;

-- Dynamic Tenant Isolation Policy:
-- Users can only read and manage records that match their active tenant context,
-- except for Super Administrators ('super_admin').
CREATE POLICY tenant_isolation_users ON m2_users
    FOR ALL
    USING (
        school_id = current_setting('app.current_tenant_id', true)
        OR current_setting('app.current_user_role', true) = 'super_admin'
    );

CREATE POLICY tenant_isolation_user_tenants ON m2_user_tenants
    FOR ALL
    USING (
        school_id = current_setting('app.current_tenant_id', true)
        OR current_setting('app.current_user_role', true) = 'super_admin'
    );

CREATE POLICY tenant_isolation_user_sessions ON m2_user_sessions
    FOR ALL
    USING (
        school_id = current_setting('app.current_tenant_id', true)
        OR current_setting('app.current_user_role', true) = 'super_admin'
    );
