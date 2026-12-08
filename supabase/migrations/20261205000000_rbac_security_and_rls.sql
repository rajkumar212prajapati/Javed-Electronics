-- ==============================================================================
-- Migration: 20261205000000_rbac_security_and_rls.sql
-- Description: Centralized RBAC, Granular Permissions, Department/Branch Isolation,
--              Temporary Grants, Immutable Audit Logs & Tightened Supabase RLS
-- Target: Supabase (PostgreSQL 15+)
-- Strategy: Additive, backward-compatible, deny-by-default, reversible (rollback at bottom)
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. CENTRALIZED RBAC TABLES
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.rbac_roles (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  department VARCHAR(40) NOT NULL,
  allowed_departments TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  is_system BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_deprecated BOOLEAN NOT NULL DEFAULT false,
  canonical_role_id VARCHAR(64) REFERENCES public.rbac_roles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.rbac_role_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id VARCHAR(64) NOT NULL REFERENCES public.rbac_roles(id) ON DELETE CASCADE,
  module_id VARCHAR(64) NOT NULL,
  action VARCHAR(32) NOT NULL CHECK (
    action IN (
      'view', 'create', 'edit', 'delete',
      'approve', 'reject', 'export', 'import',
      'assign', 'manage', 'publish', 'configure'
    )
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (role_id, module_id, action)
);

CREATE TABLE IF NOT EXISTS public.rbac_user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role_id VARCHAR(64) NOT NULL REFERENCES public.rbac_roles(id) ON DELETE RESTRICT,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  department_scope TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  outlet_scope TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  warehouse_scope TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  is_active BOOLEAN NOT NULL DEFAULT true,
  admin_approval_status VARCHAR(32) NOT NULL DEFAULT 'pending_admin_approval'
    CHECK (admin_approval_status IN ('approved', 'pending_admin_approval', 'rejected')),
  assigned_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS public.rbac_temporary_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  module_id VARCHAR(64) NOT NULL,
  action VARCHAR(32) NOT NULL CHECK (
    action IN (
      'view', 'create', 'edit', 'delete',
      'approve', 'reject', 'export', 'import',
      'assign', 'manage', 'publish', 'configure'
    )
  ),
  department_override VARCHAR(40),
  reason TEXT NOT NULL,
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT chk_rbac_temp_grant_expiry CHECK (expires_at > granted_at)
);

-- Immutable centralized access & security audit log
CREATE TABLE IF NOT EXISTS public.rbac_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  user_id TEXT NOT NULL,
  user_name VARCHAR(150) NOT NULL,
  role_id VARCHAR(64) NOT NULL,
  effective_roles TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  event_type VARCHAR(48) NOT NULL,
  action VARCHAR(80) NOT NULL,
  module_id VARCHAR(64) NOT NULL,
  record_ref VARCHAR(150),
  department VARCHAR(40),
  ip_address VARCHAR(64) NOT NULL DEFAULT 'unknown',
  status VARCHAR(16) NOT NULL CHECK (status IN ('success', 'denied', 'error')),
  detail TEXT NOT NULL DEFAULT '',
  integrity_hash VARCHAR(64) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rbac_role_permissions_lookup
  ON public.rbac_role_permissions(role_id, module_id, action);

CREATE INDEX IF NOT EXISTS idx_rbac_user_roles_user
  ON public.rbac_user_roles(user_id, is_active, admin_approval_status);

CREATE INDEX IF NOT EXISTS idx_rbac_temp_grants_active
  ON public.rbac_temporary_grants(user_id, module_id, action, expires_at)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_rbac_audit_logs_time_status
  ON public.rbac_audit_logs(occurred_at DESC, status, module_id);

-- ------------------------------------------------------------------------------
-- 2. SAFETY TRIGGERS (IMMUTABLE AUDIT LOGS & LAST SUPER ADMIN PROTECTION)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.prevent_rbac_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'rbac_audit_logs is append-only and cannot be updated or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_rbac_audit_logs_no_update ON public.rbac_audit_logs;
CREATE TRIGGER trg_rbac_audit_logs_no_update
  BEFORE UPDATE OR DELETE ON public.rbac_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_rbac_audit_log_mutation();

CREATE OR REPLACE FUNCTION public.prevent_last_super_admin_removal()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  remaining_count INTEGER;
BEGIN
  IF (TG_OP = 'DELETE' AND OLD.role_id = 'super_admin' AND OLD.is_active = true) OR
     (TG_OP = 'UPDATE' AND OLD.role_id = 'super_admin' AND OLD.is_active = true AND (NEW.is_active = false OR NEW.role_id <> 'super_admin' OR NEW.admin_approval_status <> 'approved')) THEN
    SELECT COUNT(*) INTO remaining_count
    FROM public.rbac_user_roles
    WHERE role_id = 'super_admin'
      AND is_active = true
      AND admin_approval_status = 'approved'
      AND id <> OLD.id;

    IF remaining_count = 0 THEN
      RAISE EXCEPTION 'Cannot remove or deactivate the last active Super Admin account.';
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_last_super_admin_removal ON public.rbac_user_roles;
CREATE TRIGGER trg_prevent_last_super_admin_removal
  BEFORE UPDATE OR DELETE ON public.rbac_user_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_last_super_admin_removal();

-- ------------------------------------------------------------------------------
-- 3. SECURITY DEFINER AUTHORIZATION HELPERS (NEVER TRUST user_metadata)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rbac_is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT
    (auth.jwt() ->> 'role') = 'service_role'
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'super_admin'
    OR EXISTS (
      SELECT 1
      FROM public.rbac_user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role_id = 'super_admin'
        AND ur.is_active = true
        AND ur.admin_approval_status = 'approved'
    );
$$;

CREATE OR REPLACE FUNCTION public.rbac_has_permission(target_module TEXT, target_action TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT
    public.rbac_is_super_admin()
    OR EXISTS (
      SELECT 1
      FROM public.rbac_user_roles ur
      JOIN public.rbac_roles r ON r.id = ur.role_id AND r.is_active = true
      JOIN public.rbac_role_permissions rp ON rp.role_id = r.id
      WHERE ur.user_id = auth.uid()
        AND ur.is_active = true
        AND ur.admin_approval_status = 'approved'
        AND rp.module_id = target_module
        AND rp.action = target_action
    )
    OR EXISTS (
      SELECT 1
      FROM public.rbac_temporary_grants tg
      WHERE tg.user_id = auth.uid()
        AND tg.module_id = target_module
        AND tg.action = target_action
        AND tg.revoked_at IS NULL
        AND tg.expires_at > timezone('utc'::text, now())
    );
$$;

REVOKE ALL ON FUNCTION public.rbac_is_super_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rbac_has_permission(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rbac_is_super_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.rbac_has_permission(TEXT, TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 4. ENABLE & FORCE ROW LEVEL SECURITY (DENY-BY-DEFAULT)
-- ------------------------------------------------------------------------------

ALTER TABLE public.rbac_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rbac_roles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.rbac_role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rbac_role_permissions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.rbac_user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rbac_user_roles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.rbac_temporary_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rbac_temporary_grants FORCE ROW LEVEL SECURITY;

ALTER TABLE public.rbac_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rbac_audit_logs FORCE ROW LEVEL SECURITY;

-- Policies: rbac_roles
DROP POLICY IF EXISTS "rbac_roles_select_authorized" ON public.rbac_roles;
CREATE POLICY "rbac_roles_select_authorized"
  ON public.rbac_roles
  FOR SELECT
  TO authenticated
  USING (public.rbac_has_permission('rbac_security', 'view'));

DROP POLICY IF EXISTS "rbac_roles_manage_super_admin" ON public.rbac_roles;
CREATE POLICY "rbac_roles_manage_super_admin"
  ON public.rbac_roles
  FOR ALL
  TO authenticated
  USING (public.rbac_is_super_admin())
  WITH CHECK (public.rbac_is_super_admin());

-- Policies: rbac_role_permissions
DROP POLICY IF EXISTS "rbac_role_permissions_select_authorized" ON public.rbac_role_permissions;
CREATE POLICY "rbac_role_permissions_select_authorized"
  ON public.rbac_role_permissions
  FOR SELECT
  TO authenticated
  USING (public.rbac_has_permission('rbac_security', 'view'));

DROP POLICY IF EXISTS "rbac_role_permissions_manage_super_admin" ON public.rbac_role_permissions;
CREATE POLICY "rbac_role_permissions_manage_super_admin"
  ON public.rbac_role_permissions
  FOR ALL
  TO authenticated
  USING (public.rbac_is_super_admin())
  WITH CHECK (public.rbac_is_super_admin());

-- Policies: rbac_user_roles (Users may read ONLY their own assignment; only Super Admin manages)
DROP POLICY IF EXISTS "rbac_user_roles_select_own_or_admin" ON public.rbac_user_roles;
CREATE POLICY "rbac_user_roles_select_own_or_admin"
  ON public.rbac_user_roles
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.rbac_has_permission('rbac_security', 'view')
  );

DROP POLICY IF EXISTS "rbac_user_roles_manage_super_admin" ON public.rbac_user_roles;
CREATE POLICY "rbac_user_roles_manage_super_admin"
  ON public.rbac_user_roles
  FOR ALL
  TO authenticated
  USING (public.rbac_is_super_admin())
  WITH CHECK (public.rbac_is_super_admin());

-- Policies: rbac_temporary_grants
DROP POLICY IF EXISTS "rbac_temp_grants_select_own_or_admin" ON public.rbac_temporary_grants;
CREATE POLICY "rbac_temp_grants_select_own_or_admin"
  ON public.rbac_temporary_grants
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.rbac_has_permission('rbac_security', 'view')
  );

DROP POLICY IF EXISTS "rbac_temp_grants_manage_super_admin" ON public.rbac_temporary_grants;
CREATE POLICY "rbac_temp_grants_manage_super_admin"
  ON public.rbac_temporary_grants
  FOR ALL
  TO authenticated
  USING (public.rbac_is_super_admin())
  WITH CHECK (public.rbac_is_super_admin());

-- Policies: rbac_audit_logs (Append-only insert for authenticated users, read for rbac_security.view, NO UPDATE/DELETE)
DROP POLICY IF EXISTS "rbac_audit_logs_select_authorized" ON public.rbac_audit_logs;
CREATE POLICY "rbac_audit_logs_select_authorized"
  ON public.rbac_audit_logs
  FOR SELECT
  TO authenticated
  USING (public.rbac_has_permission('rbac_security', 'view'));

DROP POLICY IF EXISTS "rbac_audit_logs_insert_authenticated" ON public.rbac_audit_logs;
CREATE POLICY "rbac_audit_logs_insert_authenticated"
  ON public.rbac_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

-- ------------------------------------------------------------------------------
-- 5. TIGHTEN EXISTING festival_campaigns & storage.objects RLS POLICIES
--    - Replaces overly broad store_manager FOR ALL with granular RBAC checks
--    - Grants marketing_manager / marketing_staff their authorized create/edit/publish rights
--    - Adds missing UPDATE and DELETE storage policies for festival-banners
-- ------------------------------------------------------------------------------

ALTER TABLE public.festival_campaigns FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins have full access to festival campaigns" ON public.festival_campaigns;

DROP POLICY IF EXISTS "Authorized staff can view all festival campaigns" ON public.festival_campaigns;
CREATE POLICY "Authorized staff can view all festival campaigns"
  ON public.festival_campaigns
  FOR SELECT
  TO authenticated
  USING (
    public.rbac_has_permission('marketing_studio', 'view')
    OR (auth.jwt() -> 'app_metadata' ->> 'role') IN ('super_admin', 'marketing_manager', 'marketing_staff', 'store_manager')
  );

DROP POLICY IF EXISTS "Authorized staff can create festival campaigns" ON public.festival_campaigns;
CREATE POLICY "Authorized staff can create festival campaigns"
  ON public.festival_campaigns
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.rbac_has_permission('marketing_studio', 'create')
    OR (auth.jwt() -> 'app_metadata' ->> 'role') IN ('super_admin', 'marketing_manager', 'marketing_staff')
  );

DROP POLICY IF EXISTS "Authorized staff can edit festival campaigns" ON public.festival_campaigns;
CREATE POLICY "Authorized staff can edit festival campaigns"
  ON public.festival_campaigns
  FOR UPDATE
  TO authenticated
  USING (
    public.rbac_has_permission('marketing_studio', 'edit')
    OR (auth.jwt() -> 'app_metadata' ->> 'role') IN ('super_admin', 'marketing_manager', 'marketing_staff')
  )
  WITH CHECK (
    public.rbac_has_permission('marketing_studio', 'edit')
    OR (auth.jwt() -> 'app_metadata' ->> 'role') IN ('super_admin', 'marketing_manager', 'marketing_staff')
  );

DROP POLICY IF EXISTS "Only Super Admin or Marketing Manager can delete festival campaigns" ON public.festival_campaigns;
CREATE POLICY "Only Super Admin or Marketing Manager can delete festival campaigns"
  ON public.festival_campaigns
  FOR DELETE
  TO authenticated
  USING (
    public.rbac_has_permission('marketing_studio', 'delete')
    OR (auth.jwt() -> 'app_metadata' ->> 'role') IN ('super_admin', 'marketing_manager')
  );

-- Storage: Tighten festival-banners INSERT and add UPDATE / DELETE policies
DROP POLICY IF EXISTS "Admin banner write access" ON storage.objects;
CREATE POLICY "Authorized banner upload access"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'festival-banners' AND (
      public.rbac_has_permission('marketing_studio', 'create')
      OR (auth.jwt() -> 'app_metadata' ->> 'role') IN ('super_admin', 'marketing_manager', 'marketing_staff')
    )
  );

DROP POLICY IF EXISTS "Authorized banner update access" ON storage.objects;
CREATE POLICY "Authorized banner update access"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'festival-banners' AND (
      public.rbac_has_permission('marketing_studio', 'edit')
      OR (auth.jwt() -> 'app_metadata' ->> 'role') IN ('super_admin', 'marketing_manager')
    )
  )
  WITH CHECK (
    bucket_id = 'festival-banners' AND (
      public.rbac_has_permission('marketing_studio', 'edit')
      OR (auth.jwt() -> 'app_metadata' ->> 'role') IN ('super_admin', 'marketing_manager')
    )
  );

DROP POLICY IF EXISTS "Authorized banner delete access" ON storage.objects;
CREATE POLICY "Authorized banner delete access"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'festival-banners' AND (
      public.rbac_has_permission('marketing_studio', 'delete')
      OR (auth.jwt() -> 'app_metadata' ->> 'role') IN ('super_admin', 'marketing_manager')
    )
  );

-- ------------------------------------------------------------------------------
-- 6. SEED CANONICAL SYSTEM ROLES (IDEMPOTENT)
-- ------------------------------------------------------------------------------

INSERT INTO public.rbac_roles (id, name, description, department, allowed_departments, is_system, is_active, is_deprecated)
VALUES
  ('super_admin', 'Super Admin', 'Full system governance, security, and cross-department administration.', 'executive', ARRAY['executive','store','catalogue','warehouse','dispatch','finance','marketing','service','vendor','delivery','hr','customer'], true, true, false),
  ('store_manager', 'Store Manager', 'Outlet operations, POS, local inventory, and order fulfillment.', 'store', ARRAY['store','catalogue','dispatch','service'], true, true, false),
  ('finance_admin', 'Finance Admin', 'Full COD reconciliation, GST ledgers, payouts, and financial approvals.', 'finance', ARRAY['finance'], true, true, false),
  ('finance_manager', 'Finance Manager', 'Finance approvals, COD verification, and accounting reports.', 'finance', ARRAY['finance'], true, true, false),
  ('finance_staff', 'Finance Staff', 'Finance operational data entry and ledger viewing.', 'finance', ARRAY['finance'], true, true, false),
  ('dispatch_manager', 'Dispatch Manager', 'Order dispatch, rider allocation, and manifest execution.', 'dispatch', ARRAY['dispatch','delivery'], true, true, false),
  ('dispatch_staff', 'Dispatch Staff', 'Packing, manifest scanning, and courier handover.', 'dispatch', ARRAY['dispatch'], true, true, false),
  ('inventory_manager', 'Warehouse / Inventory Manager', 'WMS rack, bin, GRN, putaway, and stock audit management.', 'warehouse', ARRAY['warehouse'], true, true, false),
  ('catalogue_manager', 'Catalogue Manager', 'Product catalog publishing, pricing, and bulk imports.', 'catalogue', ARRAY['catalogue'], true, true, false),
  ('marketing_manager', 'Marketing Manager', 'Campaign publishing, homepage studio, coupons, and SEO.', 'marketing', ARRAY['marketing'], true, true, false),
  ('hr_manager', 'HR Manager', 'Staff onboarding requests and workforce directory (no finance access).', 'hr', ARRAY['hr'], true, true, false),
  ('vendor', 'Vendor Partner', 'Isolated external vendor portal for PO and payout visibility.', 'vendor', ARRAY['vendor'], true, true, false),
  ('delivery_staff', 'Delivery Rider', 'Isolated own-delivery and own-COD deposit workflow.', 'delivery', ARRAY['delivery'], true, true, false)
ON CONFLICT (id) DO NOTHING;

COMMIT;

-- ==============================================================================
-- ROLLBACK PLAN (Run manually ONLY if reverting this migration)
-- ==============================================================================
-- BEGIN;
--   DROP POLICY IF EXISTS "Authorized staff can view all festival campaigns" ON public.festival_campaigns;
--   DROP POLICY IF EXISTS "Authorized staff can create festival campaigns" ON public.festival_campaigns;
--   DROP POLICY IF EXISTS "Authorized staff can edit festival campaigns" ON public.festival_campaigns;
--   DROP POLICY IF EXISTS "Only Super Admin or Marketing Manager can delete festival campaigns" ON public.festival_campaigns;
--   DROP POLICY IF EXISTS "Authorized banner upload access" ON storage.objects;
--   DROP POLICY IF EXISTS "Authorized banner update access" ON storage.objects;
--   DROP POLICY IF EXISTS "Authorized banner delete access" ON storage.objects;
--   DROP TABLE IF EXISTS public.rbac_audit_logs;
--   DROP TABLE IF EXISTS public.rbac_temporary_grants;
--   DROP TABLE IF EXISTS public.rbac_user_roles;
--   DROP TABLE IF EXISTS public.rbac_role_permissions;
--   DROP TABLE IF EXISTS public.rbac_roles;
--   DROP FUNCTION IF EXISTS public.rbac_has_permission(TEXT, TEXT);
--   DROP FUNCTION IF EXISTS public.rbac_is_super_admin();
--   DROP FUNCTION IF EXISTS public.prevent_rbac_audit_log_mutation();
--   DROP FUNCTION IF EXISTS public.prevent_last_super_admin_removal();
-- COMMIT;
