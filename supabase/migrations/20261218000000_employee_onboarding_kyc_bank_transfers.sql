-- ==============================================================================
-- Migration: 20261218000000_employee_onboarding_kyc_bank_transfers.sql
-- Description:
--   Operational Employee Registration (ZERO Self-Role Selection), Private KYC
--   Document Vault & Verification, Restricted Bank & Payout Details, HR/Admin
--   Approval & Official Role/Location Assignment, Two-Step Employee Transfer
--   Workflow, and Append-Only Employment/Role/Location/Approval Audit Histories.
-- Strategy: Strictly additive, reuses existing rbac_roles, branches & auth.users.
-- ==============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. CENTRALIZED OPERATIONAL EMPLOYEE REGISTRY (NO SELF-ASSIGNED ROLE/PERMS)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.operational_employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  employee_code VARCHAR(40) UNIQUE, -- Official Employee ID assigned/confirmed by HR
  full_name VARCHAR(160) NOT NULL,
  mobile_number VARCHAR(32) NOT NULL,
  mobile_verified BOOLEAN NOT NULL DEFAULT FALSE,
  email VARCHAR(180) NOT NULL UNIQUE,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  date_of_birth DATE,
  profile_photo_path TEXT, -- Private storage object key (never public URL)
  residential_address TEXT NOT NULL DEFAULT '',
  -- Work & Requested Location Info (from registration; requested != authorized)
  company_entity VARCHAR(140) NOT NULL DEFAULT 'JEmart Retail Pvt. Ltd.',
  requested_city VARCHAR(80) NOT NULL DEFAULT '',
  requested_zone VARCHAR(80) NOT NULL DEFAULT '',
  preferred_store_id VARCHAR(64) REFERENCES public.branches(id) ON DELETE SET NULL,
  employment_type VARCHAR(24) NOT NULL DEFAULT 'permanent'
    CHECK (employment_type IN ('permanent', 'contract', 'temporary')),
  joining_date DATE,
  -- HR-Assigned Official Placement (NULL / empty until HR Final Approval)
  department VARCHAR(64),
  designation VARCHAR(120),
  official_role_id VARCHAR(64) REFERENCES public.rbac_roles(id) ON DELETE SET NULL,
  additional_role_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  reporting_manager_id UUID REFERENCES public.operational_employees(id) ON DELETE SET NULL,
  assigned_city VARCHAR(80),
  assigned_zone VARCHAR(80),
  assigned_store_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  assigned_warehouse_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  custom_permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Three Separate Independent Verification & Approval Workflows
  account_approval_status VARCHAR(32) NOT NULL DEFAULT 'pending_hr_approval'
    CHECK (account_approval_status IN ('draft', 'pending_hr_approval', 'approved', 'rejected', 'suspended', 'inactive')),
  kyc_status VARCHAR(32) NOT NULL DEFAULT 'not_submitted'
    CHECK (kyc_status IN ('not_submitted', 'pending_verification', 'verified', 'rejected', 'resubmission_required')),
  bank_verification_status VARCHAR(32) NOT NULL DEFAULT 'pending'
    CHECK (bank_verification_status IN ('pending', 'verified', 'rejected', 'verification_failed')),
  payout_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  dashboard_access_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  -- Masked KYC Identifiers (full values encrypted server-side / never shown unmasked)
  aadhaar_masked VARCHAR(24),
  aadhaar_hash VARCHAR(64),
  pan_masked VARCHAR(24),
  pan_hash VARCHAR(64),
  approved_by VARCHAR(120),
  approved_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_operational_employees_search
  ON public.operational_employees (employee_code, mobile_number, email, account_approval_status);
CREATE INDEX IF NOT EXISTS idx_operational_employees_stores_gin
  ON public.operational_employees USING GIN (assigned_store_ids);

-- ------------------------------------------------------------------------------
-- 2. EMPLOYEE KYC DOCUMENTS & DOCUMENT VERIFICATION
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.employee_kyc_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.operational_employees(id) ON DELETE CASCADE,
  document_category VARCHAR(32) NOT NULL DEFAULT 'kyc'
    CHECK (document_category IN ('kyc', 'identity', 'address', 'bank', 'profile', 'transfer_support', 'other')),
  document_type VARCHAR(48) NOT NULL CHECK (
    document_type IN (
      'aadhaar_card',
      'pan_card',
      'driving_licence',
      'voter_id',
      'passport',
      'address_proof',
      'bank_passbook',
      'cancelled_cheque',
      'bank_statement',
      'profile_photo',
      'other_hr_approved'
    )
  ),
  file_name VARCHAR(240) NOT NULL,
  mime_type VARCHAR(80) NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/jpg', 'image/png', 'application/pdf')),
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  storage_bucket VARCHAR(64) NOT NULL DEFAULT 'employee-kyc-private',
  storage_object_path TEXT NOT NULL UNIQUE, -- Private bucket path only (never public URL)
  sha256_checksum VARCHAR(64) NOT NULL,
  verification_status VARCHAR(32) NOT NULL DEFAULT 'pending_verification'
    CHECK (verification_status IN ('not_submitted', 'pending_verification', 'verified', 'rejected', 'resubmission_required')),
  rejection_reason TEXT,
  resubmission_of_document_id UUID REFERENCES public.employee_kyc_documents(id) ON DELETE SET NULL,
  uploaded_by VARCHAR(120) NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  verified_by VARCHAR(120),
  verified_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_employee_kyc_docs_emp
  ON public.employee_kyc_documents (employee_id, document_type, uploaded_at DESC);

CREATE TABLE IF NOT EXISTS public.employee_document_verification (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.employee_kyc_documents(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.operational_employees(id) ON DELETE CASCADE,
  previous_status VARCHAR(32) NOT NULL,
  new_status VARCHAR(32) NOT NULL
    CHECK (new_status IN ('pending_verification', 'verified', 'rejected', 'resubmission_required')),
  remarks TEXT,
  verified_by VARCHAR(120) NOT NULL,
  verified_by_role VARCHAR(64) NOT NULL,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 3. EMPLOYEE BANK DETAILS & RESTRICTED BANK VERIFICATION (FINANCE/HR ONLY)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.employee_bank_details (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.operational_employees(id) ON DELETE CASCADE,
  account_holder_name VARCHAR(160) NOT NULL,
  account_number_masked VARCHAR(32) NOT NULL, -- e.g. XXXXXXXX4821
  account_number_encrypted TEXT NOT NULL,     -- Server-encrypted ciphertext (AES-256-GCM)
  account_number_hash VARCHAR(64) NOT NULL,
  ifsc_code VARCHAR(16) NOT NULL,
  bank_name VARCHAR(120) NOT NULL,
  branch_name VARCHAR(140) NOT NULL,
  proof_document_id UUID REFERENCES public.employee_kyc_documents(id) ON DELETE SET NULL,
  verification_status VARCHAR(32) NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'rejected', 'verification_failed')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_change_request BOOLEAN NOT NULL DEFAULT FALSE,
  supersedes_bank_detail_id UUID REFERENCES public.employee_bank_details(id) ON DELETE SET NULL,
  change_reason TEXT,
  submitted_by VARCHAR(120) NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  verified_by VARCHAR(120),
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_employee_bank_details_emp
  ON public.employee_bank_details (employee_id, is_active, submitted_at DESC);

CREATE TABLE IF NOT EXISTS public.employee_bank_verification (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_detail_id UUID NOT NULL REFERENCES public.employee_bank_details(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.operational_employees(id) ON DELETE CASCADE,
  previous_status VARCHAR(32) NOT NULL,
  new_status VARCHAR(32) NOT NULL
    CHECK (new_status IN ('pending', 'verified', 'rejected', 'verification_failed')),
  verification_method VARCHAR(40) NOT NULL DEFAULT 'document_review',
  remarks TEXT,
  reviewed_by VARCHAR(120) NOT NULL,
  reviewed_by_role VARCHAR(64) NOT NULL,
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 4. TWO-STEP EMPLOYEE ROLE & LOCATION TRANSFER SYSTEM
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.employee_transfer_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_code VARCHAR(40) NOT NULL UNIQUE,
  employee_id UUID NOT NULL REFERENCES public.operational_employees(id) ON DELETE CASCADE,
  change_types TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  existing_assignment JSONB NOT NULL DEFAULT '{}'::jsonb,
  proposed_assignment JSONB NOT NULL DEFAULT '{}'::jsonb,
  effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
  reason TEXT NOT NULL,
  supporting_document_id UUID REFERENCES public.employee_kyc_documents(id) ON DELETE SET NULL,
  requires_higher_authority BOOLEAN NOT NULL DEFAULT FALSE,
  initiated_by VARCHAR(120) NOT NULL,
  initiated_by_role VARCHAR(64) NOT NULL,
  initiated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  approval_status VARCHAR(32) NOT NULL DEFAULT 'pending_approval'
    CHECK (approval_status IN ('pending_approval', 'approved_scheduled', 'applied', 'rejected', 'cancelled')),
  reviewed_by VARCHAR(120),
  reviewed_by_role VARCHAR(64),
  reviewed_at TIMESTAMPTZ,
  review_remarks TEXT,
  applied_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_employee_transfer_requests_emp
  ON public.employee_transfer_requests (employee_id, approval_status, effective_date);

CREATE TABLE IF NOT EXISTS public.employee_transfer_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_request_id UUID NOT NULL REFERENCES public.employee_transfer_requests(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.operational_employees(id) ON DELETE CASCADE,
  change_types TEXT[] NOT NULL,
  previous_assignment JSONB NOT NULL,
  new_assignment JSONB NOT NULL,
  effective_date DATE NOT NULL,
  reason TEXT NOT NULL,
  initiated_by VARCHAR(120) NOT NULL,
  approved_by VARCHAR(120) NOT NULL,
  approved_by_role VARCHAR(64) NOT NULL,
  permissions_recalculated BOOLEAN NOT NULL DEFAULT TRUE,
  outdated_access_revoked BOOLEAN NOT NULL DEFAULT TRUE,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 5. APPEND-ONLY ROLE, LOCATION, EMPLOYMENT & APPROVAL HISTORIES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.employee_role_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.operational_employees(id) ON DELETE CASCADE,
  previous_primary_role VARCHAR(64),
  new_primary_role VARCHAR(64),
  previous_additional_roles TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  new_additional_roles TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  change_source VARCHAR(40) NOT NULL CHECK (change_source IN ('hr_approval', 'transfer_approved', 'admin_update', 'revocation')),
  reference_id VARCHAR(96),
  reason TEXT,
  changed_by VARCHAR(120) NOT NULL,
  changed_by_role VARCHAR(64) NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.employee_location_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.operational_employees(id) ON DELETE CASCADE,
  previous_city VARCHAR(80),
  new_city VARCHAR(80),
  previous_zone VARCHAR(80),
  new_zone VARCHAR(80),
  previous_store_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  new_store_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  previous_warehouse_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  new_warehouse_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  change_source VARCHAR(40) NOT NULL CHECK (change_source IN ('hr_approval', 'transfer_approved', 'admin_update')),
  reference_id VARCHAR(96),
  reason TEXT,
  changed_by VARCHAR(120) NOT NULL,
  changed_by_role VARCHAR(64) NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.employee_employment_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.operational_employees(id) ON DELETE CASCADE,
  event_type VARCHAR(48) NOT NULL,
  previous_state JSONB,
  new_state JSONB,
  reason TEXT,
  actor_id VARCHAR(120) NOT NULL,
  actor_role VARCHAR(64) NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.employee_approval_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.operational_employees(id) ON DELETE CASCADE,
  workflow_type VARCHAR(32) NOT NULL CHECK (workflow_type IN ('account_approval', 'kyc_verification', 'bank_verification', 'transfer_approval')),
  decision VARCHAR(32) NOT NULL CHECK (decision IN ('approved', 'rejected', 'resubmission_required', 'suspended', 'reactivated')),
  assigned_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  remarks TEXT,
  decided_by VARCHAR(120) NOT NULL,
  decided_by_role VARCHAR(64) NOT NULL,
  decided_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Immutability trigger on all employee history tables
CREATE OR REPLACE FUNCTION public.prevent_employee_history_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Employee audit history tables are append-only and cannot be updated or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_emp_transfer_hist_immutable ON public.employee_transfer_history;
CREATE TRIGGER trg_emp_transfer_hist_immutable BEFORE UPDATE OR DELETE ON public.employee_transfer_history FOR EACH ROW EXECUTE FUNCTION public.prevent_employee_history_mutation();

DROP TRIGGER IF EXISTS trg_emp_role_hist_immutable ON public.employee_role_history;
CREATE TRIGGER trg_emp_role_hist_immutable BEFORE UPDATE OR DELETE ON public.employee_role_history FOR EACH ROW EXECUTE FUNCTION public.prevent_employee_history_mutation();

DROP TRIGGER IF EXISTS trg_emp_loc_hist_immutable ON public.employee_location_history;
CREATE TRIGGER trg_emp_loc_hist_immutable BEFORE UPDATE OR DELETE ON public.employee_location_history FOR EACH ROW EXECUTE FUNCTION public.prevent_employee_history_mutation();

DROP TRIGGER IF EXISTS trg_emp_employment_hist_immutable ON public.employee_employment_history;
CREATE TRIGGER trg_emp_employment_hist_immutable BEFORE UPDATE OR DELETE ON public.employee_employment_history FOR EACH ROW EXECUTE FUNCTION public.prevent_employee_history_mutation();

DROP TRIGGER IF EXISTS trg_emp_approval_hist_immutable ON public.employee_approval_history;
CREATE TRIGGER trg_emp_approval_hist_immutable BEFORE UPDATE OR DELETE ON public.employee_approval_history FOR EACH ROW EXECUTE FUNCTION public.prevent_employee_history_mutation();

-- ------------------------------------------------------------------------------
-- 6. PRIVATE SUPABASE STORAGE BUCKET FOR KYC & BANK DOCUMENTS (NEVER PUBLIC)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'employee-kyc-private',
      'employee-kyc-private',
      FALSE,
      10485760,
      ARRAY['image/jpeg', 'image/png', 'application/pdf']
    )
    ON CONFLICT (id) DO UPDATE SET
      public = FALSE,
      file_size_limit = 10485760,
      allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'application/pdf'];
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 7. FORCE ROW LEVEL SECURITY & LEAST-PRIVILEGE POLICIES
-- ------------------------------------------------------------------------------
ALTER TABLE public.operational_employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operational_employees FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_kyc_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_kyc_documents FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_document_verification ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_document_verification FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_bank_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_bank_details FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_bank_verification ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_bank_verification FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_transfer_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_transfer_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_transfer_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_transfer_history FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_role_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_role_history FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_location_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_location_history FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_employment_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_employment_history FORCE ROW LEVEL SECURITY;
ALTER TABLE public.employee_approval_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_approval_history FORCE ROW LEVEL SECURITY;

-- Employees can view ONLY their own profile; HR/Admin can view according to permissions
DROP POLICY IF EXISTS operational_employees_scoped_read ON public.operational_employees;
CREATE POLICY operational_employees_scoped_read ON public.operational_employees
  FOR SELECT TO authenticated USING (
    auth_user_id = auth.uid()
    OR public.rbac_is_super_admin()
    OR COALESCE(auth.jwt() ->> 'role', '') IN ('admin', 'hr_manager', 'operations_manager')
  );

-- KYC Documents: HR/Admin or uploading employee (metadata only; signed download enforced server-side)
DROP POLICY IF EXISTS employee_kyc_docs_scoped_read ON public.employee_kyc_documents;
CREATE POLICY employee_kyc_docs_scoped_read ON public.employee_kyc_documents
  FOR SELECT TO authenticated USING (
    public.rbac_is_super_admin()
    OR COALESCE(auth.jwt() ->> 'role', '') IN ('admin', 'hr_manager')
    OR EXISTS (
      SELECT 1 FROM public.operational_employees e
      WHERE e.id = employee_id AND e.auth_user_id = auth.uid()
    )
  );

-- Bank Details: Strictly Finance / HR / Super Admin or own masked record (never operational managers)
DROP POLICY IF EXISTS employee_bank_details_restricted_read ON public.employee_bank_details;
CREATE POLICY employee_bank_details_restricted_read ON public.employee_bank_details
  FOR SELECT TO authenticated USING (
    public.rbac_is_super_admin()
    OR COALESCE(auth.jwt() ->> 'role', '') IN ('finance_admin', 'finance_manager', 'hr_manager')
    OR EXISTS (
      SELECT 1 FROM public.operational_employees e
      WHERE e.id = employee_id AND e.auth_user_id = auth.uid()
    )
  );

-- Transfer requests & histories: HR/Admin/Approvers or subject employee
DROP POLICY IF EXISTS employee_transfers_scoped_read ON public.employee_transfer_requests;
CREATE POLICY employee_transfers_scoped_read ON public.employee_transfer_requests
  FOR SELECT TO authenticated USING (
    public.rbac_is_super_admin()
    OR COALESCE(auth.jwt() ->> 'role', '') IN ('admin', 'hr_manager', 'operations_manager')
    OR EXISTS (
      SELECT 1 FROM public.operational_employees e
      WHERE e.id = employee_id AND e.auth_user_id = auth.uid()
    )
  );

-- Revoke all anonymous access
REVOKE ALL ON public.operational_employees FROM anon;
REVOKE ALL ON public.employee_kyc_documents FROM anon;
REVOKE ALL ON public.employee_document_verification FROM anon;
REVOKE ALL ON public.employee_bank_details FROM anon;
REVOKE ALL ON public.employee_bank_verification FROM anon;
REVOKE ALL ON public.employee_transfer_requests FROM anon;
REVOKE ALL ON public.employee_transfer_history FROM anon;
REVOKE ALL ON public.employee_role_history FROM anon;
REVOKE ALL ON public.employee_location_history FROM anon;
REVOKE ALL ON public.employee_employment_history FROM anon;
REVOKE ALL ON public.employee_approval_history FROM anon;

COMMIT;
