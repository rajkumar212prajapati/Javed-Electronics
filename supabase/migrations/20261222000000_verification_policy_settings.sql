-- ============================================================================
-- Verification Bypass Policy Settings (Persistent across serverless restarts)
-- Additive migration — does not alter any existing tables or policies.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.verification_policy_settings (
  id TEXT PRIMARY KEY DEFAULT 'global',
  require_email_verification BOOLEAN NOT NULL DEFAULT TRUE,
  require_mobile_verification BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL DEFAULT 'system_default'
);

ALTER TABLE public.verification_policy_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_policy_settings FORCE ROW LEVEL SECURITY;

-- Public read access is needed so customer & operational registration forms know which checks are active
DROP POLICY IF EXISTS verification_policy_public_read ON public.verification_policy_settings;
CREATE POLICY verification_policy_public_read
  ON public.verification_policy_settings
  FOR SELECT
  USING (id = 'global');

-- Super Admin / Service Role full management
DROP POLICY IF EXISTS verification_policy_super_admin_manage ON public.verification_policy_settings;
CREATE POLICY verification_policy_super_admin_manage
  ON public.verification_policy_settings
  FOR ALL
  TO authenticated
  USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'super_admin'
  )
  WITH CHECK (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'super_admin'
  );

INSERT INTO public.verification_policy_settings (
  id,
  require_email_verification,
  require_mobile_verification,
  updated_by
) VALUES (
  'global',
  TRUE,
  TRUE,
  'system_default'
)
ON CONFLICT (id) DO NOTHING;
