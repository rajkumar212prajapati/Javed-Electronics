-- ============================================================================
-- JAVED ELECTRONICS — INDIAN LEGAL, DPDP PRIVACY, COOKIE CONSENT,
-- GRIEVANCE REDRESSAL & AUTOMATED COMPLIANCE MONITORING SYSTEM
-- Migration: 20261211000000_indian_legal_privacy_compliance.sql
-- ============================================================================
-- Non-destructive additive migration. Reuses existing legal_documents,
-- legal_document_versions, terms_acceptance_logs, and legal_document_audit_logs.

BEGIN;

-- 1. EXPAND EXISTING LEGAL DOCUMENT TYPES TO SUPPORT DEDICATED COOKIE POLICY
DO $$
DECLARE
  con RECORD;
BEGIN
  FOR con IN
    SELECT conname, conrelid::regclass AS tbl
    FROM pg_constraint
    WHERE conrelid IN (
      'public.legal_documents'::regclass,
      'public.legal_document_versions'::regclass,
      'public.terms_acceptance_logs'::regclass
    )
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%document_type%'
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT IF EXISTS %I', con.tbl, con.conname);
  END LOOP;
END$$;

ALTER TABLE public.legal_documents
  ADD CONSTRAINT chk_legal_documents_document_type
  CHECK (document_type IN ('terms', 'privacy', 'refund', 'cancellation', 'shipping', 'cookie', 'other'));

ALTER TABLE public.legal_document_versions
  ADD CONSTRAINT chk_legal_document_versions_document_type
  CHECK (document_type IN ('terms', 'privacy', 'refund', 'cancellation', 'shipping', 'cookie', 'other'));

ALTER TABLE public.terms_acceptance_logs
  ADD CONSTRAINT chk_terms_acceptance_logs_document_type
  CHECK (document_type IN ('terms', 'privacy', 'refund', 'cancellation', 'shipping', 'cookie', 'other'));

-- 2. VERIFIED BUSINESS IDENTITY & GRIEVANCE OFFICER PROFILE (SINGLETON)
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
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. GRANULAR PURPOSE-SPECIFIC USER CONSENTS (DPDP ACT SEC. 6)
CREATE TABLE IF NOT EXISTS public.user_consents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_role TEXT NOT NULL DEFAULT 'customer',
  purpose TEXT NOT NULL CHECK (
    purpose IN (
      'registration_terms',
      'privacy_notice',
      'checkout_order',
      'marketing_whatsapp',
      'marketing_email',
      'newsletter',
      'vendor_onboarding',
      'rider_kyc',
      'employee_onboarding',
      'service_enquiry',
      'grievance_submission'
    )
  ),
  is_mandatory BOOLEAN NOT NULL DEFAULT FALSE,
  source_form TEXT NOT NULL,
  policy_type TEXT NOT NULL DEFAULT 'privacy',
  policy_version_id TEXT REFERENCES public.legal_document_versions(id) ON DELETE SET NULL,
  policy_version_label TEXT NOT NULL DEFAULT 'v1',
  consent_status TEXT NOT NULL DEFAULT 'granted' CHECK (consent_status IN ('granted', 'withdrawn')),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  withdrawn_at TIMESTAMPTZ,
  withdrawal_reason TEXT,
  ip_address TEXT
);

CREATE INDEX IF NOT EXISTS idx_user_consents_user_purpose
  ON public.user_consents (user_id, purpose, granted_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_consents_status
  ON public.user_consents (consent_status, granted_at DESC);

-- 4. COOKIE CONSENT PREFERENCES
CREATE TABLE IF NOT EXISTS public.cookie_preferences (
  id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  user_id TEXT,
  essential BOOLEAN NOT NULL DEFAULT TRUE CHECK (essential = TRUE),
  analytics BOOLEAN NOT NULL DEFAULT FALSE,
  functional BOOLEAN NOT NULL DEFAULT FALSE,
  marketing BOOLEAN NOT NULL DEFAULT FALSE,
  consent_action TEXT NOT NULL CHECK (consent_action IN ('accept_all', 'reject_non_essential', 'customize')),
  policy_version TEXT NOT NULL DEFAULT 'v1',
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cookie_preferences_visitor
  ON public.cookie_preferences (visitor_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_cookie_preferences_user
  ON public.cookie_preferences (user_id, updated_at DESC)
  WHERE user_id IS NOT NULL;

-- 5. STATUTORY CONSUMER GRIEVANCE COMPLAINTS (E-COMMERCE RULES 2020 + 2026 AMENDMENTS)
CREATE TABLE IF NOT EXISTS public.grievance_complaints (
  id TEXT PRIMARY KEY,
  ticket_number TEXT NOT NULL UNIQUE,
  user_id TEXT,
  complainant_name TEXT NOT NULL,
  complainant_phone TEXT NOT NULL,
  complainant_email TEXT,
  order_or_service_ref TEXT,
  category TEXT NOT NULL CHECK (
    category IN (
      'defective_or_spurious_product',
      'refund_or_cancellation_delay',
      'delivery_or_open_box_dispute',
      'service_warranty_dispute',
      'privacy_or_dpdp_data_request',
      'seller_or_pricing_complaint',
      'other'
    )
  ),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (
    status IN ('open', 'acknowledged', 'in_progress', 'resolved', 'escalated', 'closed')
  ),
  assigned_to_id TEXT,
  assigned_to_name TEXT,
  acknowledged_at TIMESTAMPTZ,
  acknowledge_due_at TIMESTAMPTZ NOT NULL,
  resolve_due_at TIMESTAMPTZ NOT NULL,
  resolved_at TIMESTAMPTZ,
  resolution_notes TEXT,
  recorded_copy_hash TEXT NOT NULL,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_grievance_complaints_status_due
  ON public.grievance_complaints (status, resolve_due_at ASC);
CREATE INDEX IF NOT EXISTS idx_grievance_complaints_user
  ON public.grievance_complaints (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.grievance_status_history (
  id TEXT PRIMARY KEY,
  grievance_id TEXT NOT NULL REFERENCES public.grievance_complaints(id) ON DELETE RESTRICT,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_grievance_history_grievance
  ON public.grievance_status_history (grievance_id, created_at DESC);

-- 6. DPDP DATA DELETION / ANONYMIZATION REQUESTS (DPDP ACT SEC. 12)
CREATE TABLE IF NOT EXISTS public.data_deletion_requests (
  id TEXT PRIMARY KEY,
  request_number TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  user_contact_masked TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'in_review', 'anonymized', 'completed', 'rejected_statutory_hold')
  ),
  statutory_retention_note TEXT NOT NULL DEFAULT 'GST tax invoices & financial records are retained for 72 months under CGST Act 2017 Section 36; non-statutory profile & marketing data is erased/anonymized.',
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  due_at TIMESTAMPTZ NOT NULL,
  processed_by_id TEXT,
  processed_by_name TEXT,
  processed_at TIMESTAMPTZ,
  admin_notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_data_deletion_requests_user
  ON public.data_deletion_requests (user_id, requested_at DESC);
CREATE INDEX IF NOT EXISTS idx_data_deletion_requests_status
  ON public.data_deletion_requests (status, due_at ASC);

-- 7. THIRD-PARTY INTEGRATIONS & EMBEDS INVENTORY
CREATE TABLE IF NOT EXISTS public.third_party_integrations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('essential', 'analytics', 'functional', 'marketing')),
  provider TEXT NOT NULL,
  data_shared TEXT NOT NULL,
  purpose TEXT NOT NULL,
  processing_location TEXT NOT NULL,
  consent_required BOOLEAN NOT NULL DEFAULT FALSE,
  security_implications TEXT NOT NULL,
  data_retention TEXT NOT NULL,
  privacy_policy_url TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. AUTOMATED COMPLIANCE ISSUES & REMEDIATION TRACKER
CREATE TABLE IF NOT EXISTS public.compliance_issues (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low', 'best_practice')),
  is_mandatory_law BOOLEAN NOT NULL DEFAULT TRUE,
  legal_reference TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'accepted_risk')),
  responsible_admin TEXT,
  due_date DATE,
  remediation_notes TEXT,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_compliance_issues_status_sev
  ON public.compliance_issues (status, severity);

-- 9. APPEND-ONLY COMPLIANCE AUDIT LOGS
CREATE TABLE IF NOT EXISTS public.compliance_audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_compliance_audit_logs_created_at
  ON public.compliance_audit_logs (created_at DESC);

-- 10. GENUINE REVIEW REPORTS & MODERATION HISTORY
CREATE TABLE IF NOT EXISTS public.review_reports (
  id TEXT PRIMARY KEY,
  review_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  reported_by_user_id TEXT,
  reason TEXT NOT NULL CHECK (reason IN ('spam', 'fake_or_unverified', 'abusive', 'irrelevant', 'conflict_of_interest')),
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dismissed', 'removed')),
  moderated_by TEXT,
  moderated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- APPEND-ONLY IMMUTABILITY TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.prevent_compliance_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Compliance audit and grievance history tables are append-only and cannot be updated or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_compliance_audit_mutation ON public.compliance_audit_logs;
CREATE TRIGGER trg_prevent_compliance_audit_mutation
  BEFORE UPDATE OR DELETE ON public.compliance_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_compliance_audit_mutation();

DROP TRIGGER IF EXISTS trg_prevent_grievance_history_mutation ON public.grievance_status_history;
CREATE TRIGGER trg_prevent_grievance_history_mutation
  BEFORE UPDATE OR DELETE ON public.grievance_status_history
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_compliance_audit_mutation();

-- ============================================================================
-- STRICT ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.business_compliance_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_compliance_profile FORCE ROW LEVEL SECURITY;

ALTER TABLE public.user_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_consents FORCE ROW LEVEL SECURITY;

ALTER TABLE public.cookie_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cookie_preferences FORCE ROW LEVEL SECURITY;

ALTER TABLE public.grievance_complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grievance_complaints FORCE ROW LEVEL SECURITY;

ALTER TABLE public.grievance_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grievance_status_history FORCE ROW LEVEL SECURITY;

ALTER TABLE public.data_deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_deletion_requests FORCE ROW LEVEL SECURITY;

ALTER TABLE public.third_party_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.third_party_integrations FORCE ROW LEVEL SECURITY;

ALTER TABLE public.compliance_issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compliance_issues FORCE ROW LEVEL SECURITY;

ALTER TABLE public.compliance_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compliance_audit_logs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.review_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_reports FORCE ROW LEVEL SECURITY;

-- Public storefront can read business identity & active third-party disclosure summary
DROP POLICY IF EXISTS business_compliance_profile_public_read ON public.business_compliance_profile;
CREATE POLICY business_compliance_profile_public_read
  ON public.business_compliance_profile
  FOR SELECT
  USING (id = 1);

DROP POLICY IF EXISTS third_party_integrations_public_read ON public.third_party_integrations;
CREATE POLICY third_party_integrations_public_read
  ON public.third_party_integrations
  FOR SELECT
  USING (is_active = TRUE);

-- Authenticated users can read ONLY their own consents, grievances, and deletion requests
DROP POLICY IF EXISTS user_consents_read_own ON public.user_consents;
CREATE POLICY user_consents_read_own
  ON public.user_consents
  FOR SELECT
  TO authenticated
  USING (auth.uid()::TEXT = user_id);

DROP POLICY IF EXISTS grievance_complaints_read_own ON public.grievance_complaints;
CREATE POLICY grievance_complaints_read_own
  ON public.grievance_complaints
  FOR SELECT
  TO authenticated
  USING (auth.uid()::TEXT = user_id);

DROP POLICY IF EXISTS data_deletion_requests_read_own ON public.data_deletion_requests;
CREATE POLICY data_deletion_requests_read_own
  ON public.data_deletion_requests
  FOR SELECT
  TO authenticated
  USING (auth.uid()::TEXT = user_id);

-- All mutations, admin governance, compliance issues, and audit logs are strictly
-- routed through RBAC-verified backend Express API routes using service_role.

COMMIT;

-- ============================================================================
-- ROLLBACK PLAN (Manual execution only if reverting this migration):
--   DROP TABLE IF EXISTS public.review_reports;
--   DROP TABLE IF EXISTS public.compliance_audit_logs;
--   DROP TABLE IF EXISTS public.compliance_issues;
--   DROP TABLE IF EXISTS public.third_party_integrations;
--   DROP TABLE IF EXISTS public.data_deletion_requests;
--   DROP TABLE IF EXISTS public.grievance_status_history;
--   DROP TABLE IF EXISTS public.grievance_complaints;
--   DROP TABLE IF EXISTS public.cookie_preferences;
--   DROP TABLE IF EXISTS public.user_consents;
--   DROP TABLE IF EXISTS public.business_compliance_profile;
-- ============================================================================
