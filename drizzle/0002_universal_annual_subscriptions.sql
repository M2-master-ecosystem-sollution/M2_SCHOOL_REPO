-- M2 Universal Annual Subscription Engine
-- Migration: 0002_universal_annual_subscriptions.sql
-- Enforces strict application isolation (application_id) and tenant isolation (organization_id).

CREATE TABLE IF NOT EXISTS subscription_configs (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL UNIQUE,
  plan_id TEXT NOT NULL DEFAULT 'M2_ANNUAL_UNLIMITED',
  plan_name TEXT NOT NULL DEFAULT 'Annual Subscription',
  duration_months INTEGER NOT NULL DEFAULT 12,
  registration_period_days INTEGER NOT NULL DEFAULT 15,
  grace_period_days INTEGER NOT NULL DEFAULT 15,
  annual_price NUMERIC(14, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'NGN',
  bank_name TEXT NOT NULL DEFAULT '',
  account_name TEXT NOT NULL DEFAULT '',
  account_number TEXT NOT NULL DEFAULT '',
  branch_or_sort_code TEXT,
  bank_instructions TEXT NOT NULL DEFAULT '',
  support_email TEXT NOT NULL DEFAULT '',
  support_phone TEXT NOT NULL DEFAULT '',
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organization_subscriptions (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  organization_name TEXT NOT NULL,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  registration_period_ends_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'registration_period',
  start_date TIMESTAMPTZ,
  expiry_date TIMESTAMPTZ,
  grace_period_ends_at TIMESTAMPTZ,
  is_admin_restricted BOOLEAN NOT NULL DEFAULT FALSE,
  last_approved_request_id TEXT,
  last_activated_at TIMESTAMPTZ,
  last_activated_by TEXT,
  renewal_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT org_sub_app_org_unique UNIQUE (application_id, organization_id)
);

CREATE INDEX IF NOT EXISTS org_sub_status_idx ON organization_subscriptions (application_id, status);

CREATE TABLE IF NOT EXISTS subscription_payment_requests (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  organization_name TEXT NOT NULL,
  submitted_by_user_id TEXT NOT NULL,
  submitted_by_name TEXT NOT NULL,
  submitted_by_email TEXT,
  amount NUMERIC(14, 2) NOT NULL,
  currency TEXT NOT NULL,
  transaction_reference TEXT NOT NULL,
  payment_date TEXT NOT NULL,
  note TEXT,
  receipt_storage_key TEXT,
  receipt_original_filename TEXT,
  receipt_mime_type TEXT,
  receipt_size_bytes INTEGER,
  receipt_sha256 TEXT,
  receipt_uploaded_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending',
  request_type TEXT NOT NULL DEFAULT 'initial_activation',
  verified_by_user_id TEXT,
  verified_by_name TEXT,
  verified_at TIMESTAMPTZ,
  reviewed_by_user_id TEXT,
  reviewed_by_name TEXT,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  resulting_start_date TIMESTAMPTZ,
  resulting_expiry_date TIMESTAMPTZ,
  idempotency_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT sub_pay_ref_unique UNIQUE (application_id, organization_id, transaction_reference)
);

CREATE INDEX IF NOT EXISTS sub_pay_status_idx ON subscription_payment_requests (application_id, status);
CREATE INDEX IF NOT EXISTS sub_pay_org_idx ON subscription_payment_requests (application_id, organization_id);

CREATE TABLE IF NOT EXISTS subscription_history (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  organization_name TEXT NOT NULL,
  event_type TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  start_date TIMESTAMPTZ,
  expiry_date TIMESTAMPTZ,
  amount NUMERIC(14, 2),
  currency TEXT,
  request_id TEXT,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS sub_history_org_idx ON subscription_history (application_id, organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS subscription_audit_logs (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  organization_id TEXT,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS sub_audit_app_idx ON subscription_audit_logs (application_id, created_at DESC);

CREATE TABLE IF NOT EXISTS subscription_notifications (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  recipient_scope TEXT NOT NULL DEFAULT 'org_admin',
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  is_read_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  is_read_by_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS sub_notif_org_idx ON subscription_notifications (application_id, organization_id, created_at DESC);
