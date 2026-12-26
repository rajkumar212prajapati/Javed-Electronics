-- ==============================================================================
-- Migration: 20261225000000_store_branding_and_identity.sql
-- Description: Standalone, idempotent Supabase PostgreSQL schema for:
--   - public.store_branding_settings (singleton id=1: brand name, logo, footer
--     about text, operating hours, support contacts, theme, social links)
--   - public.store_branding_history (versioned audit history for rollbacks)
--   - public.business_compliance_profile (singleton id=1: legal entity, GSTIN,
--     registered address, grievance officer) — created safely if not yet present
-- Strategy: Zero hard foreign-key dependencies on prior migrations; safe to run
--           directly in Supabase SQL Editor on any database.
-- Security: FORCE ROW LEVEL SECURITY enabled on every table.
--           Public storefront reads are allowed for non-sensitive branding and
--           public compliance profile rows; all writes and history reads happen
--           exclusively through the backend server using SUPABASE_SERVICE_ROLE_KEY.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. STORE BRANDING & FOOTER SETTINGS (SINGLETON id = 1)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_branding_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  setting_key VARCHAR(64) NOT NULL DEFAULT 'brand_setting_001',
  brand_name VARCHAR(160) NOT NULL DEFAULT 'Javed Electronics',
  tagline TEXT NOT NULL DEFAULT '',
  logo_url TEXT NOT NULL DEFAULT '',
  favicon_url TEXT NOT NULL DEFAULT '',
  support_phone VARCHAR(40) NOT NULL DEFAULT '',
  support_whatsapp VARCHAR(40) NOT NULL DEFAULT '',
  support_email VARCHAR(160) NOT NULL DEFAULT '',
  business_address TEXT NOT NULL DEFAULT '',
  gstin VARCHAR(32) NOT NULL DEFAULT '',
  pan VARCHAR(20) NOT NULL DEFAULT '',
  theme JSONB NOT NULL DEFAULT '{}'::jsonb,
  promotional_ticker TEXT NOT NULL DEFAULT '',
  hero_headline TEXT NOT NULL DEFAULT '',
  hero_subheadline TEXT NOT NULL DEFAULT '',
  footer_about TEXT NOT NULL DEFAULT '',
  social_links JSONB NOT NULL DEFAULT '{}'::jsonb,
  business_hours VARCHAR(180) NOT NULL DEFAULT 'Monday - Sunday: 09:30 AM - 09:30 PM',
  default_currency VARCHAR(8) NOT NULL DEFAULT 'INR',
  default_language VARCHAR(8) NOT NULL DEFAULT 'en',
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_by VARCHAR(160) NOT NULL DEFAULT 'Super Admin',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 2. STORE BRANDING VERSION HISTORY (ADMIN ROLLBACK & AUDIT)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_branding_history (
  id VARCHAR(120) PRIMARY KEY,
  version INTEGER NOT NULL,
  settings_snapshot JSONB NOT NULL,
  changed_by VARCHAR(160) NOT NULL DEFAULT 'Super Admin',
  change_summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_store_branding_history_version
  ON public.store_branding_history (version DESC, created_at DESC);

-- ------------------------------------------------------------------------------
-- 3. BUSINESS COMPLIANCE & LEGAL IDENTITY PROFILE (SINGLETON id = 1)
-- Ensures the table exists even if 20261211000000 was not run first.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.business_compliance_profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  legal_business_name TEXT NOT NULL DEFAULT '',
  brand_name TEXT NOT NULL DEFAULT 'Javed Electronics',
  registered_address TEXT NOT NULL DEFAULT '',
  support_email TEXT NOT NULL DEFAULT '',
  support_phone TEXT NOT NULL DEFAULT '',
  gstin TEXT NOT NULL DEFAULT '',
  website_domain TEXT NOT NULL DEFAULT '',
  privacy_contact_email TEXT NOT NULL DEFAULT '',
  grievance_officer_name TEXT NOT NULL DEFAULT '',
  grievance_officer_designation TEXT NOT NULL DEFAULT 'Grievance Redressal Officer',
  grievance_officer_email TEXT NOT NULL DEFAULT '',
  grievance_officer_phone TEXT NOT NULL DEFAULT '',
  grievance_working_hours TEXT NOT NULL DEFAULT 'Monday to Saturday, 10:00 AM - 6:30 PM IST (Excluding Public Holidays)',
  acknowledgment_sla_hours INTEGER NOT NULL DEFAULT 48 CHECK (acknowledgment_sla_hours >= 1 AND acknowledgment_sla_hours <= 48),
  resolution_sla_days INTEGER NOT NULL DEFAULT 30 CHECK (resolution_sla_days >= 1 AND resolution_sla_days <= 30),
  nch_helpline TEXT NOT NULL DEFAULT '1915 / 1800-11-4000',
  is_business_identity_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_grievance_officer_verified BOOLEAN NOT NULL DEFAULT FALSE,
  legal_counsel_reviewed BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (FORCE RLS + PUBLIC READ ONLY FOR STOREFRONT DISPLAY)
-- ------------------------------------------------------------------------------
ALTER TABLE public.store_branding_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_branding_settings FORCE ROW LEVEL SECURITY;

ALTER TABLE public.store_branding_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_branding_history FORCE ROW LEVEL SECURITY;

ALTER TABLE public.business_compliance_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_compliance_profile FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS store_branding_public_read ON public.store_branding_settings;
CREATE POLICY store_branding_public_read
  ON public.store_branding_settings
  FOR SELECT
  TO anon, authenticated
  USING (id = 1);

DROP POLICY IF EXISTS store_branding_history_no_public ON public.store_branding_history;
CREATE POLICY store_branding_history_no_public
  ON public.store_branding_history
  FOR SELECT
  TO anon, authenticated
  USING (FALSE);

DROP POLICY IF EXISTS business_compliance_profile_public_read ON public.business_compliance_profile;
CREATE POLICY business_compliance_profile_public_read
  ON public.business_compliance_profile
  FOR SELECT
  TO anon, authenticated
  USING (id = 1);

-- Explicit table grants: SELECT only for browser roles; service_role handles writes via Express
REVOKE INSERT, UPDATE, DELETE ON public.store_branding_settings FROM anon, authenticated;
REVOKE ALL ON public.store_branding_history FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.business_compliance_profile FROM anon, authenticated;

GRANT SELECT ON public.store_branding_settings TO anon, authenticated;
GRANT SELECT ON public.business_compliance_profile TO anon, authenticated;

COMMIT;
