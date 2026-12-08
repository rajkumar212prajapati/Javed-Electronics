-- ============================================================================
-- JAVED ELECTRONICS — DEVICE DETECTION, REGISTRATION & MULTI-DEVICE TRACKING
-- Migration: 20261209000000_device_management_and_activity_tracking.sql
--
-- Strictly additive migration. Does NOT alter or drop existing production tables.
-- Implements:
--   1. user_devices          (Unique installation device registry)
--   2. user_device_accounts  (Many-to-many User <-> Device association & login counts)
--   3. device_sessions       (Server-tracked active/revoked/expired sessions)
--   4. device_activity_logs  (Append-only security & device event ledger)
--   5. device_risk_config    (Configurable suspicious activity thresholds & retention)
--   6. Strict RLS policies + append-only protection triggers + performance indexes
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. user_devices: Registered browser/app installations (cryptographic UUID)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_devices (
  id                  TEXT PRIMARY KEY,
  device_id           TEXT NOT NULL UNIQUE,
  device_name         TEXT NOT NULL,
  device_category     TEXT NOT NULL CHECK (
    device_category IN ('Android', 'iPhone', 'iPad', 'Windows', 'macOS', 'Linux', 'ChromeOS', 'Other')
  ),
  device_type         TEXT NOT NULL CHECK (device_type IN ('Mobile', 'Tablet', 'Desktop')),
  operating_system    TEXT NOT NULL DEFAULT 'Unknown',
  os_version          TEXT NOT NULL DEFAULT 'Unknown',
  browser             TEXT NOT NULL DEFAULT 'Unknown',
  browser_version     TEXT NOT NULL DEFAULT 'Unknown',
  browser_engine      TEXT NOT NULL DEFAULT 'Unknown',
  screen_resolution   TEXT,
  browser_language    TEXT,
  timezone            TEXT,
  user_agent          TEXT NOT NULL DEFAULT '',
  last_ip_address     TEXT,
  first_registered_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  last_seen_at        TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  device_status       TEXT NOT NULL DEFAULT 'active' CHECK (device_status IN ('active', 'inactive', 'deactivated')),
  deactivated_at      TIMESTAMPTZ,
  deactivated_by      TEXT,
  deactivation_reason TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_user_devices_category ON public.user_devices (device_category);
CREATE INDEX IF NOT EXISTS idx_user_devices_status ON public.user_devices (device_status);
CREATE INDEX IF NOT EXISTS idx_user_devices_last_seen ON public.user_devices (last_seen_at DESC);

-- ----------------------------------------------------------------------------
-- 2. user_device_accounts: Two-way User <-> Device association
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_device_accounts (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL,
  user_name       TEXT NOT NULL DEFAULT '',
  user_email      TEXT NOT NULL DEFAULT '',
  user_role       TEXT NOT NULL DEFAULT 'customer',
  device_id       TEXT NOT NULL REFERENCES public.user_devices (device_id) ON DELETE RESTRICT,
  first_login_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  last_login_at   TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  last_logout_at  TIMESTAMPTZ,
  total_logins    INTEGER NOT NULL DEFAULT 1 CHECK (total_logins >= 0),
  account_status  TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'removed', 'suspended')),
  removed_at      TIMESTAMPTZ,
  removed_by      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_user_device_accounts_pair UNIQUE (user_id, device_id)
);

CREATE INDEX IF NOT EXISTS idx_user_device_accounts_user ON public.user_device_accounts (user_id, last_login_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_device_accounts_device ON public.user_device_accounts (device_id, last_login_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_device_accounts_status ON public.user_device_accounts (account_status);

-- ----------------------------------------------------------------------------
-- 3. device_sessions: Server-tracked authenticated device sessions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.device_sessions (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL,
  user_name         TEXT NOT NULL DEFAULT '',
  user_email        TEXT NOT NULL DEFAULT '',
  user_role         TEXT NOT NULL DEFAULT 'customer',
  device_id         TEXT NOT NULL REFERENCES public.user_devices (device_id) ON DELETE RESTRICT,
  session_id        TEXT NOT NULL UNIQUE,
  login_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  last_activity_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  expires_at        TIMESTAMPTZ NOT NULL,
  logout_at         TIMESTAMPTZ,
  session_status    TEXT NOT NULL DEFAULT 'active' CHECK (
    session_status IN ('active', 'logged_out', 'expired', 'revoked')
  ),
  revoked_by        TEXT,
  revocation_reason TEXT,
  ip_address        TEXT,
  browser           TEXT,
  operating_system  TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_device_sessions_user ON public.device_sessions (user_id, session_status, last_activity_at DESC);
CREATE INDEX IF NOT EXISTS idx_device_sessions_device ON public.device_sessions (device_id, session_status, last_activity_at DESC);
CREATE INDEX IF NOT EXISTS idx_device_sessions_status ON public.device_sessions (session_status, expires_at);

-- ----------------------------------------------------------------------------
-- 4. device_activity_logs: Append-only security & device lifecycle ledger
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.device_activity_logs (
  id                TEXT PRIMARY KEY,
  user_id           TEXT,
  user_name         TEXT,
  user_email        TEXT,
  user_role         TEXT,
  device_id         TEXT NOT NULL REFERENCES public.user_devices (device_id) ON DELETE RESTRICT,
  session_id        TEXT,
  event_type        TEXT NOT NULL CHECK (
    event_type IN (
      'device_registered',
      'login_success',
      'login_failed',
      'logout',
      'session_expired',
      'token_refreshed',
      'new_device_login',
      'account_switched',
      'device_deactivated',
      'device_reactivated',
      'device_association_removed',
      'session_revoked',
      'suspicious_activity'
    )
  ),
  risk_level        TEXT NOT NULL DEFAULT 'normal' CHECK (risk_level IN ('normal', 'attention_required', 'high_risk')),
  browser           TEXT,
  operating_system  TEXT,
  ip_address        TEXT,
  event_metadata    JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_device_activity_logs_user ON public.device_activity_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_device_activity_logs_device ON public.device_activity_logs (device_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_device_activity_logs_event ON public.device_activity_logs (event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_device_activity_logs_risk ON public.device_activity_logs (risk_level, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. device_risk_config: Configurable risk thresholds & log retention policy
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.device_risk_config (
  id                                    TEXT PRIMARY KEY DEFAULT 'default',
  multi_device_attention_threshold      INTEGER NOT NULL DEFAULT 3 CHECK (multi_device_attention_threshold >= 2),
  shared_device_attention_threshold     INTEGER NOT NULL DEFAULT 2 CHECK (shared_device_attention_threshold >= 2),
  account_switch_window_minutes         INTEGER NOT NULL DEFAULT 60 CHECK (account_switch_window_minutes >= 5),
  account_switch_high_risk_count        INTEGER NOT NULL DEFAULT 4 CHECK (account_switch_high_risk_count >= 2),
  failed_login_window_minutes           INTEGER NOT NULL DEFAULT 15 CHECK (failed_login_window_minutes >= 1),
  failed_login_high_risk_count          INTEGER NOT NULL DEFAULT 5 CHECK (failed_login_high_risk_count >= 2),
  rapid_session_window_minutes          INTEGER NOT NULL DEFAULT 10 CHECK (rapid_session_window_minutes >= 1),
  rapid_session_high_risk_count         INTEGER NOT NULL DEFAULT 6 CHECK (rapid_session_high_risk_count >= 3),
  activity_log_retention_days           INTEGER NOT NULL DEFAULT 90 CHECK (activity_log_retention_days BETWEEN 7 AND 3650),
  updated_by                            TEXT,
  updated_at                            TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

INSERT INTO public.device_risk_config (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 6. Append-Only Protection Trigger for device_activity_logs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_device_activity_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'device_activity_logs is append-only and cannot be modified.';
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF current_setting('role', true) IS DISTINCT FROM 'service_role' THEN
      RAISE EXCEPTION 'Only authorized retention jobs running under service_role may purge expired activity logs.';
    END IF;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_device_activity_logs_append_only ON public.device_activity_logs;
CREATE TRIGGER trg_device_activity_logs_append_only
BEFORE UPDATE OR DELETE ON public.device_activity_logs
FOR EACH ROW
EXECUTE FUNCTION public.prevent_device_activity_log_mutation();

-- ----------------------------------------------------------------------------
-- 7. Strict Row-Level Security (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.user_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_devices FORCE ROW LEVEL SECURITY;

ALTER TABLE public.user_device_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_device_accounts FORCE ROW LEVEL SECURITY;

ALTER TABLE public.device_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_sessions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.device_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_activity_logs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.device_risk_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_risk_config FORCE ROW LEVEL SECURITY;

-- Users can ONLY see their own associated devices, sessions, and activity logs
DROP POLICY IF EXISTS user_device_accounts_self_select ON public.user_device_accounts;
CREATE POLICY user_device_accounts_self_select
  ON public.user_device_accounts
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid()::text);

DROP POLICY IF EXISTS user_devices_self_select ON public.user_devices;
CREATE POLICY user_devices_self_select
  ON public.user_devices
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_device_accounts uda
      WHERE uda.device_id = user_devices.device_id
        AND uda.user_id = auth.uid()::text
        AND uda.account_status = 'active'
    )
  );

DROP POLICY IF EXISTS device_sessions_self_select ON public.device_sessions;
CREATE POLICY device_sessions_self_select
  ON public.device_sessions
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid()::text);

DROP POLICY IF EXISTS device_activity_logs_self_select ON public.device_activity_logs;
CREATE POLICY device_activity_logs_self_select
  ON public.device_activity_logs
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid()::text);

-- Service-role full operational control for backend Express APIs & Admin dashboards
DROP POLICY IF EXISTS user_devices_service_all ON public.user_devices;
CREATE POLICY user_devices_service_all
  ON public.user_devices FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS user_device_accounts_service_all ON public.user_device_accounts;
CREATE POLICY user_device_accounts_service_all
  ON public.user_device_accounts FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS device_sessions_service_all ON public.device_sessions;
CREATE POLICY device_sessions_service_all
  ON public.device_sessions FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS device_activity_logs_service_all ON public.device_activity_logs;
CREATE POLICY device_activity_logs_service_all
  ON public.device_activity_logs FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS device_risk_config_service_all ON public.device_risk_config;
CREATE POLICY device_risk_config_service_all
  ON public.device_risk_config FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ============================================================================
-- ROLLBACK PLAN (Manual execution only if reverting):
--   DROP TABLE IF EXISTS public.device_activity_logs;
--   DROP TABLE IF EXISTS public.device_sessions;
--   DROP TABLE IF EXISTS public.user_device_accounts;
--   DROP TABLE IF EXISTS public.user_devices;
--   DROP TABLE IF EXISTS public.device_risk_config;
--   DROP FUNCTION IF EXISTS public.prevent_device_activity_log_mutation();
-- ============================================================================
