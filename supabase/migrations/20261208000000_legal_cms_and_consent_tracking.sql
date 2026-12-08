-- ============================================================================
-- JAVED ELECTRONICS — LEGAL DOCUMENT CMS, VERSION CONTROL, USER CONSENT
-- TRACKING, XLSX EXPORT AUDIT & DPDP-AWARE RETENTION SYSTEM
-- Migration: 20261208000000_legal_cms_and_consent_tracking.sql
-- ============================================================================
-- Non-destructive additive migration. Safe to run on existing production DB.

BEGIN;

-- 1. MASTER LEGAL DOCUMENTS REGISTRY
CREATE TABLE IF NOT EXISTS public.legal_documents (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  document_type TEXT NOT NULL CHECK (
    document_type IN ('terms', 'privacy', 'refund', 'cancellation', 'shipping', 'other')
  ),
  title TEXT NOT NULL,
  is_mandatory BOOLEAN NOT NULL DEFAULT FALSE,
  applicable_roles TEXT[] NOT NULL DEFAULT ARRAY['customer']::TEXT[],
  active_version_id TEXT,
  current_version_number INTEGER NOT NULL DEFAULT 1 CHECK (current_version_number >= 1),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'published', 'unpublished', 'archived')
  ),
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_legal_documents_type_status
  ON public.legal_documents (document_type, status);

-- 2. IMMUTABLE LEGAL DOCUMENT VERSIONS
CREATE TABLE IF NOT EXISTS public.legal_document_versions (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES public.legal_documents(id) ON DELETE RESTRICT,
  version_number INTEGER NOT NULL CHECK (version_number >= 1),
  title TEXT NOT NULL,
  document_type TEXT NOT NULL CHECK (
    document_type IN ('terms', 'privacy', 'refund', 'cancellation', 'shipping', 'other')
  ),
  content_html TEXT NOT NULL,
  content_text TEXT NOT NULL DEFAULT '',
  content_hash TEXT NOT NULL,
  effective_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'published', 'unpublished', 'archived')
  ),
  restored_from_version_id TEXT REFERENCES public.legal_document_versions(id) ON DELETE SET NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at TIMESTAMPTZ,
  published_by TEXT,
  archived_at TIMESTAMPTZ,
  archived_by TEXT,
  CONSTRAINT uq_legal_doc_version_num UNIQUE (document_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_legal_versions_doc_status
  ON public.legal_document_versions (document_id, status, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_legal_versions_type_status
  ON public.legal_document_versions (document_type, status);

-- Add FK from legal_documents.active_version_id -> legal_document_versions(id)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_legal_documents_active_version'
  ) THEN
    ALTER TABLE public.legal_documents
      ADD CONSTRAINT fk_legal_documents_active_version
      FOREIGN KEY (active_version_id)
      REFERENCES public.legal_document_versions(id)
      ON DELETE SET NULL;
  END IF;
END$$;

-- 3. USER TERMS & POLICY ACCEPTANCE LOGS (SERVER-TIMESTAMPED EVIDENCE)
CREATE TABLE IF NOT EXISTS public.terms_acceptance_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  user_identifier TEXT NOT NULL,
  user_role TEXT NOT NULL DEFAULT 'customer',
  document_id TEXT NOT NULL REFERENCES public.legal_documents(id) ON DELETE RESTRICT,
  document_version_id TEXT NOT NULL REFERENCES public.legal_document_versions(id) ON DELETE RESTRICT,
  document_type TEXT NOT NULL CHECK (
    document_type IN ('terms', 'privacy', 'refund', 'cancellation', 'shipping', 'other')
  ),
  accepted_version INTEGER NOT NULL CHECK (accepted_version >= 1),
  document_content_hash TEXT NOT NULL,
  acceptance_status TEXT NOT NULL DEFAULT 'accepted' CHECK (
    acceptance_status IN ('accepted', 'superseded')
  ),
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_address TEXT,
  user_agent TEXT,
  legal_hold BOOLEAN NOT NULL DEFAULT FALSE,
  legal_hold_reason TEXT,
  retention_eligible_at TIMESTAMPTZ,
  CONSTRAINT uq_user_document_version_acceptance UNIQUE (user_id, document_version_id)
);

CREATE INDEX IF NOT EXISTS idx_terms_acceptance_user_doc
  ON public.terms_acceptance_logs (user_id, document_type, accepted_version DESC);
CREATE INDEX IF NOT EXISTS idx_terms_acceptance_doc_ver
  ON public.terms_acceptance_logs (document_version_id, accepted_at DESC);
CREATE INDEX IF NOT EXISTS idx_terms_acceptance_accepted_at
  ON public.terms_acceptance_logs (accepted_at DESC);
CREATE INDEX IF NOT EXISTS idx_terms_acceptance_retention
  ON public.terms_acceptance_logs (retention_eligible_at)
  WHERE legal_hold = FALSE;

-- 4. APPEND-ONLY LEGAL DOCUMENT AUDIT LOGS
CREATE TABLE IF NOT EXISTS public.legal_document_audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  document_id TEXT,
  version_id TEXT,
  details_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_legal_audit_created_at
  ON public.legal_document_audit_logs (created_at DESC);

-- 5. SEPARATE XLSX EXPORT LOGS (NEVER COUPLED TO DELETION)
CREATE TABLE IF NOT EXISTS public.legal_export_logs (
  id TEXT PRIMARY KEY,
  exported_by_id TEXT NOT NULL,
  exported_by_name TEXT NOT NULL,
  exported_by_role TEXT NOT NULL,
  exported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  record_count INTEGER NOT NULL DEFAULT 0 CHECK (record_count >= 0),
  filters_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed')),
  error_message TEXT,
  file_name TEXT
);

CREATE INDEX IF NOT EXISTS idx_legal_export_logs_exported_at
  ON public.legal_export_logs (exported_at DESC);

-- 6. CONFIGURABLE RETENTION SETTINGS & CLEANUP EXECUTION LOGS
CREATE TABLE IF NOT EXISTS public.legal_retention_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  retention_days INTEGER NOT NULL DEFAULT 30 CHECK (retention_days >= 1 AND retention_days <= 3650),
  auto_cleanup_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  preserve_active_version_consents BOOLEAN NOT NULL DEFAULT TRUE,
  preserve_legal_hold BOOLEAN NOT NULL DEFAULT TRUE,
  dpdp_review_acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
  dpdp_review_notes TEXT,
  last_cleanup_at TIMESTAMPTZ,
  last_deleted_count INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.legal_retention_settings (
  id,
  retention_days,
  auto_cleanup_enabled,
  preserve_active_version_consents,
  preserve_legal_hold,
  dpdp_review_acknowledged,
  dpdp_review_notes
)
VALUES (
  1,
  30,
  FALSE,
  TRUE,
  TRUE,
  FALSE,
  'Default 30-day schedule is paused until legal counsel verifies Indian DPDP Act 2023 (Section 6 consent proof) & CGST / Consumer Protection retention rules.'
)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.legal_retention_runs (
  id TEXT PRIMARY KEY,
  triggered_by_id TEXT NOT NULL,
  triggered_by_name TEXT NOT NULL,
  trigger_mode TEXT NOT NULL CHECK (trigger_mode IN ('scheduled', 'manual')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  retention_days_applied INTEGER NOT NULL,
  eligible_count INTEGER NOT NULL DEFAULT 0,
  deleted_count INTEGER NOT NULL DEFAULT 0,
  preserved_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('success', 'skipped', 'failed')),
  error_message TEXT
);

-- ============================================================================
-- IMMUTABILITY & COMPLIANCE TRIGGERS
-- ============================================================================

-- Prevent overwriting published document content/title/hash/version_number
CREATE OR REPLACE FUNCTION public.prevent_published_legal_version_overwrite()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.published_at IS NOT NULL THEN
    IF NEW.content_html IS DISTINCT FROM OLD.content_html
       OR NEW.content_text IS DISTINCT FROM OLD.content_text
       OR NEW.content_hash IS DISTINCT FROM OLD.content_hash
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.document_type IS DISTINCT FROM OLD.document_type
       OR NEW.version_number IS DISTINCT FROM OLD.version_number
       OR NEW.published_at IS DISTINCT FROM OLD.published_at
       OR NEW.published_by IS DISTINCT FROM OLD.published_by THEN
      RAISE EXCEPTION 'Published legal document versions are immutable. Create a new draft version instead.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_published_legal_version_overwrite ON public.legal_document_versions;
CREATE TRIGGER trg_prevent_published_legal_version_overwrite
  BEFORE UPDATE ON public.legal_document_versions
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_published_legal_version_overwrite();

-- Prevent deleting published versions or versions referenced by acceptance logs
CREATE OR REPLACE FUNCTION public.prevent_referenced_legal_version_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.published_at IS NOT NULL OR OLD.status <> 'draft' THEN
    RAISE EXCEPTION 'Cannot delete a published, unpublished, or archived legal version. Only unreferenced drafts may be deleted.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.terms_acceptance_logs WHERE document_version_id = OLD.id
  ) THEN
    RAISE EXCEPTION 'Cannot delete a legal version referenced by user acceptance records.';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_referenced_legal_version_delete ON public.legal_document_versions;
CREATE TRIGGER trg_prevent_referenced_legal_version_delete
  BEFORE DELETE ON public.legal_document_versions
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_referenced_legal_version_delete();

-- Prevent tampering with immutable consent evidence fields
CREATE OR REPLACE FUNCTION public.prevent_consent_evidence_tampering()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.document_id IS DISTINCT FROM OLD.document_id
     OR NEW.document_version_id IS DISTINCT FROM OLD.document_version_id
     OR NEW.accepted_version IS DISTINCT FROM OLD.accepted_version
     OR NEW.document_content_hash IS DISTINCT FROM OLD.document_content_hash
     OR NEW.accepted_at IS DISTINCT FROM OLD.accepted_at THEN
    RAISE EXCEPTION 'Historical consent timestamps, versions, and document hashes cannot be modified.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_consent_evidence_tampering ON public.terms_acceptance_logs;
CREATE TRIGGER trg_prevent_consent_evidence_tampering
  BEFORE UPDATE ON public.terms_acceptance_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_consent_evidence_tampering();

-- Append-only legal audit logs
CREATE OR REPLACE FUNCTION public.prevent_legal_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'legal_document_audit_logs is append-only and cannot be updated or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_legal_audit_mutation ON public.legal_document_audit_logs;
CREATE TRIGGER trg_prevent_legal_audit_mutation
  BEFORE UPDATE OR DELETE ON public.legal_document_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_legal_audit_mutation();

-- ============================================================================
-- STRICT ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.legal_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_documents FORCE ROW LEVEL SECURITY;

ALTER TABLE public.legal_document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_document_versions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.terms_acceptance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.terms_acceptance_logs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.legal_document_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_document_audit_logs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.legal_export_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_export_logs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.legal_retention_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_retention_settings FORCE ROW LEVEL SECURITY;

ALTER TABLE public.legal_retention_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_retention_runs FORCE ROW LEVEL SECURITY;

-- Public & authenticated users can ONLY read published legal documents/versions
DROP POLICY IF EXISTS legal_documents_read_published ON public.legal_documents;
CREATE POLICY legal_documents_read_published
  ON public.legal_documents
  FOR SELECT
  USING (status = 'published' AND active_version_id IS NOT NULL);

DROP POLICY IF EXISTS legal_versions_read_published ON public.legal_document_versions;
CREATE POLICY legal_versions_read_published
  ON public.legal_document_versions
  FOR SELECT
  USING (status = 'published');

-- Users can ONLY read their own acceptance logs (never other users')
DROP POLICY IF EXISTS terms_acceptance_read_own ON public.terms_acceptance_logs;
CREATE POLICY terms_acceptance_read_own
  ON public.terms_acceptance_logs
  FOR SELECT
  TO authenticated
  USING (auth.uid()::TEXT = user_id);

-- Direct client inserts/updates/deletes to consent logs, audit logs, export logs,
-- retention settings, and CMS drafts are blocked for anon/authenticated roles and
-- routed exclusively through the RBAC-verified server API using service_role.

COMMIT;

-- ============================================================================
-- ROLLBACK PLAN (Manual execution only if reverting this migration):
--   DROP TABLE IF EXISTS public.legal_retention_runs;
--   DROP TABLE IF EXISTS public.legal_retention_settings;
--   DROP TABLE IF EXISTS public.legal_export_logs;
--   DROP TABLE IF EXISTS public.legal_document_audit_logs;
--   DROP TABLE IF EXISTS public.terms_acceptance_logs;
--   ALTER TABLE public.legal_documents DROP CONSTRAINT IF EXISTS fk_legal_documents_active_version;
--   DROP TABLE IF EXISTS public.legal_document_versions;
--   DROP TABLE IF EXISTS public.legal_documents;
-- ============================================================================
