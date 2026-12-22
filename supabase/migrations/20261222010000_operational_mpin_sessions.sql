-- Migration: Operational Session Policy & M-PIN Profiles
-- Enforces server-side M-PIN verification (salted scrypt hashes only — never plaintext PINs),
-- idle M-PIN lock threshold, max away session expiry before full login,
-- and single-device operational session control.

CREATE TABLE IF NOT EXISTS public.operational_session_policy (
  id TEXT PRIMARY KEY DEFAULT 'global',
  mpin_lock_after_minutes INTEGER NOT NULL DEFAULT 5 CHECK (mpin_lock_after_minutes BETWEEN 1 AND 120),
  mpin_return_grace_seconds INTEGER NOT NULL DEFAULT 15 CHECK (mpin_return_grace_seconds BETWEEN 0 AND 600),
  session_max_hours INTEGER NOT NULL DEFAULT 24 CHECK (session_max_hours BETWEEN 1 AND 720),
  enforce_single_device BOOLEAN NOT NULL DEFAULT TRUE,
  require_mpin_after_second_device_login BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL DEFAULT 'system_default'
);

CREATE TABLE IF NOT EXISTS public.operational_mpin_profiles (
  user_id TEXT PRIMARY KEY,
  pin_length INTEGER NOT NULL DEFAULT 4 CHECK (pin_length IN (4, 6)),
  pin_salt TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_verified_at TIMESTAMPTZ NULL
);

INSERT INTO public.operational_session_policy (id)
VALUES ('global')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.operational_session_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operational_mpin_profiles ENABLE ROW LEVEL SECURITY;

-- Policy table: readable by authenticated app sessions, writable by service role / super_admin only
DROP POLICY IF EXISTS "Allow read operational session policy" ON public.operational_session_policy;
CREATE POLICY "Allow read operational session policy"
  ON public.operational_session_policy
  FOR SELECT
  USING (id = 'global');

-- M-PIN profiles contain hashed credentials: strictly deny direct anon/authenticated access (service role only)
DROP POLICY IF EXISTS "Deny direct client access to mpin profiles" ON public.operational_mpin_profiles;
CREATE POLICY "Deny direct client access to mpin profiles"
  ON public.operational_mpin_profiles
  FOR ALL
  USING (FALSE)
  WITH CHECK (FALSE);
