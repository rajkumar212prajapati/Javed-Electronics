-- ==============================================================================
-- Migration: 20261212000000_dark_store_expansion_module.sql
-- Description: Dark Store Expansion, Investment & Franchise Planning Module
--   - Additive compatibility update on public.branches.ownership_model (FOCO, COFO, CUSTOM)
--   - Store planning master, configurable ownership/commercial matrices, area templates & zones
--   - Fixed asset planner + live branch_fixed_assets register (anti-duplicate conversion)
--   - One-time CAPEX/OPEX/refundable investment planner + vendor payment schedules
--   - Minimum inventory & opening stock planner (independent Min/Safety/ROP/Opening/Max)
--   - Manpower shift & productivity planner (16 dark store roles)
--   - 15-stage approval workflow history & immutable financial/approval audit trail
--   - RBAC role seeds (business_expansion_manager, operations_manager, asset_manager, expansion_viewer)
--   - FORCE ROW LEVEL SECURITY policies linked to public.rbac_has_permission
-- Target: Supabase (PostgreSQL 15+)
-- Strategy: Additive, idempotent, zero duplicate core tables, reversible (rollback below)
-- ==============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. ADDITIVE COMPATIBILITY UPDATE ON EXISTING public.branches
--    Allow FOCO, COFO, CUSTOM in addition to existing COCO, FOFO, MOTHER_HUB, DARK_STORE
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'branches'
  ) THEN
    ALTER TABLE public.branches DROP CONSTRAINT IF EXISTS branches_ownership_model_check;
    ALTER TABLE public.branches
      ADD CONSTRAINT branches_ownership_model_check
      CHECK (ownership_model IN ('COCO', 'FOFO', 'FOCO', 'COFO', 'CUSTOM', 'MOTHER_HUB', 'DARK_STORE'));
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 2. REUSABLE CONFIGURABLE STORE AREA FORMAT TEMPLATES (NO HARDCODED STANDARDS)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dark_store_area_templates (
  id VARCHAR(80) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  store_category VARCHAR(64) NOT NULL DEFAULT 'grocery',
  recommended_usable_sqft NUMERIC(12, 2) NOT NULL CHECK (recommended_usable_sqft > 0),
  zones JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 3. MASTER DARK STORE PLANS (MODULE 1, 7, 8, 10)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dark_store_plans (
  id VARCHAR(80) PRIMARY KEY,
  planning_id VARCHAR(40) NOT NULL UNIQUE,
  version_number INTEGER NOT NULL DEFAULT 1 CHECK (version_number >= 1),
  proposed_store_name VARCHAR(200) NOT NULL,
  store_code VARCHAR(40) NOT NULL,
  city VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL,
  district VARCHAR(100) NOT NULL DEFAULT '',
  pincode VARCHAR(12) NOT NULL,
  complete_address TEXT NOT NULL,
  latitude NUMERIC(10, 6),
  longitude NUMERIC(10, 6),
  store_manager_name VARCHAR(160),
  proposed_opening_date DATE NOT NULL,
  store_category VARCHAR(64) NOT NULL DEFAULT 'electronics_superstore',
  operating_hours_open VARCHAR(20) NOT NULL DEFAULT '07:00',
  operating_hours_close VARCHAR(20) NOT NULL DEFAULT '23:00',
  operating_hours_per_day NUMERIC(5, 2) NOT NULL DEFAULT 16.00 CHECK (operating_hours_per_day > 0 AND operating_hours_per_day <= 24),
  operating_days_per_week INTEGER NOT NULL DEFAULT 7 CHECK (operating_days_per_week BETWEEN 1 AND 7),
  number_of_shifts INTEGER NOT NULL DEFAULT 2 CHECK (number_of_shifts BETWEEN 1 AND 4),
  delivery_service_radius_km NUMERIC(8, 2) NOT NULL DEFAULT 5.00 CHECK (delivery_service_radius_km > 0),
  expected_daily_orders INTEGER NOT NULL DEFAULT 0 CHECK (expected_daily_orders >= 0),
  expected_monthly_orders INTEGER NOT NULL DEFAULT 0 CHECK (expected_monthly_orders >= 0),
  expected_aov NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (expected_aov >= 0),
  expected_monthly_sales NUMERIC(16, 2) NOT NULL DEFAULT 0 CHECK (expected_monthly_sales >= 0),
  proposed_total_area_sqft NUMERIC(12, 2) NOT NULL CHECK (proposed_total_area_sqft > 0),
  proposed_usable_area_sqft NUMERIC(12, 2) NOT NULL CHECK (proposed_usable_area_sqft > 0 AND proposed_usable_area_sqft <= proposed_total_area_sqft),
  business_model_type VARCHAR(32) NOT NULL DEFAULT 'COCO'
    CHECK (business_model_type IN ('COCO', 'FOFO', 'FOCO', 'CUSTOM')),
  custom_model_label VARCHAR(120),
  responsibility_matrix JSONB NOT NULL DEFAULT '{}'::jsonb,
  commercial_terms JSONB NOT NULL DEFAULT '{}'::jsonb,
  working_capital_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  forecast_assumptions JSONB NOT NULL DEFAULT '{}'::jsonb,
  workflow_stage VARCHAR(40) NOT NULL DEFAULT 'draft'
    CHECK (workflow_stage IN (
      'draft',
      'area_planning',
      'asset_planning',
      'investment_planning',
      'inventory_planning',
      'manpower_planning',
      'financial_review',
      'management_approval',
      'franchise_proposal_sent',
      'negotiation',
      'approved',
      'store_setup_in_progress',
      'ready_to_launch',
      'live',
      'rejected'
    )),
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  locked_at TIMESTAMPTZ,
  approved_by VARCHAR(120),
  approved_at TIMESTAMPTZ,
  converted_branch_id VARCHAR(64),
  converted_at TIMESTAMPTZ,
  created_by_id VARCHAR(120) NOT NULL,
  created_by_name VARCHAR(160) NOT NULL,
  updated_by_id VARCHAR(120),
  updated_by_name VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_dark_store_plans_converted_branch_unique
  ON public.dark_store_plans (converted_branch_id)
  WHERE converted_branch_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_dark_store_plans_filters
  ON public.dark_store_plans (state, city, business_model_type, workflow_stage, proposed_opening_date);

-- ------------------------------------------------------------------------------
-- 4. STORE AREA ALLOCATIONS (MODULE 2: 20 CONFIGURABLE CATEGORIES)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dark_store_area_allocations (
  id VARCHAR(80) PRIMARY KEY,
  plan_id VARCHAR(80) NOT NULL REFERENCES public.dark_store_plans(id) ON DELETE CASCADE,
  category_code VARCHAR(64) NOT NULL,
  category_label VARCHAR(160) NOT NULL,
  zone_group VARCHAR(32) NOT NULL DEFAULT 'operational'
    CHECK (zone_group IN ('storage', 'operational', 'temperature_controlled', 'support')),
  length_ft NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (length_ft >= 0),
  width_ft NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (width_ft >= 0),
  area_sqft NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (area_sqft >= 0),
  area_sqm NUMERIC(12, 4) NOT NULL DEFAULT 0 CHECK (area_sqm >= 0),
  capacity_notes VARCHAR(200) NOT NULL DEFAULT '',
  related_asset_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_dark_store_area_plan ON public.dark_store_area_allocations (plan_id);

-- ------------------------------------------------------------------------------
-- 5. FIXED ASSET PLANNER & LIVE FIXED ASSET REGISTER (MODULE 3)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dark_store_fixed_assets (
  id VARCHAR(80) PRIMARY KEY,
  plan_id VARCHAR(80) NOT NULL REFERENCES public.dark_store_plans(id) ON DELETE CASCADE,
  category_group VARCHAR(64) NOT NULL
    CHECK (category_group IN (
      'storage_infrastructure',
      'cold_chain_equipment',
      'it_technology',
      'electrical_infrastructure',
      'safety_security',
      'operational_equipment',
      'office_equipment',
      'civil_interior'
    )),
  asset_name VARCHAR(200) NOT NULL,
  specification TEXT NOT NULL DEFAULT '',
  unit_cost NUMERIC(14, 2) NOT NULL CHECK (unit_cost >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  gst_percent NUMERIC(5, 2) NOT NULL DEFAULT 18.00 CHECK (gst_percent >= 0 AND gst_percent <= 28),
  gst_input_credit_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  transport_cost NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (transport_cost >= 0),
  installation_cost NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (installation_cost >= 0),
  other_charges NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (other_charges >= 0),
  ownership_party VARCHAR(24) NOT NULL DEFAULT 'company'
    CHECK (ownership_party IN ('company', 'franchisee', 'shared')),
  funding_party VARCHAR(24) NOT NULL DEFAULT 'company'
    CHECK (funding_party IN ('company', 'franchisee', 'shared')),
  company_funding_percent NUMERIC(5, 2) NOT NULL DEFAULT 100.00 CHECK (company_funding_percent >= 0 AND company_funding_percent <= 100),
  vendor_name VARCHAR(160) NOT NULL DEFAULT '',
  useful_life_months INTEGER NOT NULL DEFAULT 60 CHECK (useful_life_months > 0),
  area_allocation_id VARCHAR(80) REFERENCES public.dark_store_area_allocations(id) ON DELETE SET NULL,
  is_converted_to_register BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_dark_store_assets_plan ON public.dark_store_fixed_assets (plan_id, category_group);

CREATE TABLE IF NOT EXISTS public.branch_fixed_assets (
  id VARCHAR(80) PRIMARY KEY,
  asset_tag VARCHAR(60) NOT NULL UNIQUE,
  branch_id VARCHAR(64) NOT NULL,
  source_plan_id VARCHAR(80) REFERENCES public.dark_store_plans(id) ON DELETE SET NULL,
  source_plan_asset_id VARCHAR(80) UNIQUE REFERENCES public.dark_store_fixed_assets(id) ON DELETE SET NULL,
  category_group VARCHAR(64) NOT NULL,
  asset_name VARCHAR(200) NOT NULL,
  specification TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  capitalized_cost NUMERIC(14, 2) NOT NULL CHECK (capitalized_cost >= 0),
  recoverable_gst_itc NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (recoverable_gst_itc >= 0),
  ownership_party VARCHAR(24) NOT NULL,
  funding_party VARCHAR(24) NOT NULL,
  vendor_name VARCHAR(160) NOT NULL DEFAULT '',
  useful_life_months INTEGER NOT NULL DEFAULT 60,
  commission_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'maintenance', 'retired', 'transferred')),
  created_by VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_branch_fixed_assets_branch ON public.branch_fixed_assets (branch_id, status);

-- Conditionally attach foreign keys to public.branches only when that table exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'branches'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'dark_store_plans_converted_branch_id_fkey'
    ) THEN
      ALTER TABLE public.dark_store_plans
        ADD CONSTRAINT dark_store_plans_converted_branch_id_fkey
        FOREIGN KEY (converted_branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'branch_fixed_assets_branch_id_fkey'
    ) THEN
      ALTER TABLE public.branch_fixed_assets
        ADD CONSTRAINT branch_fixed_assets_branch_id_fkey
        FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE CASCADE;
    END IF;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 6. ONE-TIME INVESTMENT / CAPEX PLANNER & VENDOR PAYMENT SCHEDULE (MODULE 4)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dark_store_capex_items (
  id VARCHAR(80) PRIMARY KEY,
  plan_id VARCHAR(80) NOT NULL REFERENCES public.dark_store_plans(id) ON DELETE CASCADE,
  category_code VARCHAR(64) NOT NULL,
  category_label VARCHAR(160) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  classification VARCHAR(16) NOT NULL DEFAULT 'capex' CHECK (classification IN ('capex', 'opex')),
  is_refundable BOOLEAN NOT NULL DEFAULT FALSE,
  included_in_fixed_assets BOOLEAN NOT NULL DEFAULT FALSE,
  linked_fixed_asset_id VARCHAR(80) REFERENCES public.dark_store_fixed_assets(id) ON DELETE SET NULL,
  base_amount NUMERIC(14, 2) NOT NULL CHECK (base_amount >= 0),
  gst_percent NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (gst_percent >= 0 AND gst_percent <= 28),
  gst_input_credit_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  funding_party VARCHAR(24) NOT NULL DEFAULT 'company'
    CHECK (funding_party IN ('company', 'franchisee', 'shared')),
  company_funding_percent NUMERIC(5, 2) NOT NULL DEFAULT 100.00 CHECK (company_funding_percent >= 0 AND company_funding_percent <= 100),
  vendor_name VARCHAR(160) NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_dark_store_capex_plan ON public.dark_store_capex_items (plan_id);

CREATE TABLE IF NOT EXISTS public.dark_store_vendor_payments (
  id VARCHAR(80) PRIMARY KEY,
  plan_id VARCHAR(80) NOT NULL REFERENCES public.dark_store_plans(id) ON DELETE CASCADE,
  capex_item_id VARCHAR(80) REFERENCES public.dark_store_capex_items(id) ON DELETE CASCADE,
  fixed_asset_id VARCHAR(80) REFERENCES public.dark_store_fixed_assets(id) ON DELETE CASCADE,
  vendor_name VARCHAR(160) NOT NULL,
  milestone_label VARCHAR(160) NOT NULL,
  advance_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (advance_amount >= 0),
  balance_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (balance_amount >= 0),
  due_date DATE NOT NULL,
  payment_status VARCHAR(24) NOT NULL DEFAULT 'scheduled'
    CHECK (payment_status IN ('scheduled', 'advance_paid', 'paid', 'overdue', 'cancelled')),
  proof_reference VARCHAR(240) NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_dark_store_payments_plan ON public.dark_store_vendor_payments (plan_id, payment_status);

-- ------------------------------------------------------------------------------
-- 7. MINIMUM INVENTORY & OPENING STOCK PLANNER (MODULE 5)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dark_store_inventory_items (
  id VARCHAR(80) PRIMARY KEY,
  plan_id VARCHAR(80) NOT NULL REFERENCES public.dark_store_plans(id) ON DELETE CASCADE,
  product_id VARCHAR(80),
  sku VARCHAR(80) NOT NULL,
  product_name VARCHAR(240) NOT NULL,
  category VARCHAR(80) NOT NULL DEFAULT 'general',
  demand_source VARCHAR(32) NOT NULL DEFAULT 'manual'
    CHECK (demand_source IN ('manual', 'historical_store', 'comparable_store', 'daily_order_estimate', 'excel_upload', 'ai_adjusted_forecast')),
  avg_daily_demand NUMERIC(10, 4) NOT NULL DEFAULT 0 CHECK (avg_daily_demand >= 0),
  lead_time_days INTEGER NOT NULL DEFAULT 3 CHECK (lead_time_days >= 0),
  min_stock_days INTEGER NOT NULL DEFAULT 5 CHECK (min_stock_days >= 0),
  safety_stock_days INTEGER NOT NULL DEFAULT 3 CHECK (safety_stock_days >= 0),
  opening_stock_days INTEGER NOT NULL DEFAULT 15 CHECK (opening_stock_days >= 0),
  max_stock_days INTEGER NOT NULL DEFAULT 30 CHECK (max_stock_days >= 0),
  moq INTEGER NOT NULL DEFAULT 1 CHECK (moq >= 1),
  case_pack_size INTEGER NOT NULL DEFAULT 1 CHECK (case_pack_size >= 1),
  storage_class VARCHAR(24) NOT NULL DEFAULT 'ambient'
    CHECK (storage_class IN ('ambient', 'chilled', 'frozen', 'high_value')),
  unit_cost NUMERIC(14, 2) NOT NULL CHECK (unit_cost >= 0),
  selling_price NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  gst_percent NUMERIC(5, 2) NOT NULL DEFAULT 18.00 CHECK (gst_percent >= 0 AND gst_percent <= 28),
  gst_input_credit_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  funding_party VARCHAR(24) NOT NULL DEFAULT 'company'
    CHECK (funding_party IN ('company', 'franchisee', 'shared')),
  company_funding_percent NUMERIC(5, 2) NOT NULL DEFAULT 100.00 CHECK (company_funding_percent >= 0 AND company_funding_percent <= 100),
  supplier_id VARCHAR(80),
  supplier_name VARCHAR(160) NOT NULL DEFAULT '',
  shelf_life_days INTEGER CHECK (shelf_life_days IS NULL OR shelf_life_days > 0),
  po_generated_id VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_dark_store_inventory_plan ON public.dark_store_inventory_items (plan_id, storage_class);

-- ------------------------------------------------------------------------------
-- 8. MANPOWER & SHIFT WORKLOAD PLANNER (MODULE 6: 16 DARK STORE ROLES)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dark_store_manpower_plans (
  id VARCHAR(80) PRIMARY KEY,
  plan_id VARCHAR(80) NOT NULL REFERENCES public.dark_store_plans(id) ON DELETE CASCADE,
  role_code VARCHAR(64) NOT NULL,
  role_title VARCHAR(160) NOT NULL,
  department VARCHAR(64) NOT NULL DEFAULT 'operations',
  shift_morning INTEGER NOT NULL DEFAULT 0 CHECK (shift_morning >= 0),
  shift_afternoon INTEGER NOT NULL DEFAULT 0 CHECK (shift_afternoon >= 0),
  shift_evening INTEGER NOT NULL DEFAULT 0 CHECK (shift_evening >= 0),
  shift_night INTEGER NOT NULL DEFAULT 0 CHECK (shift_night >= 0),
  shift_duration_hours NUMERIC(4, 2) NOT NULL DEFAULT 8.00 CHECK (shift_duration_hours > 0 AND shift_duration_hours <= 16),
  weekly_hours_per_staff NUMERIC(5, 2) NOT NULL DEFAULT 48.00 CHECK (weekly_hours_per_staff > 0 AND weekly_hours_per_staff <= 84),
  absenteeism_percent NUMERIC(5, 2) NOT NULL DEFAULT 10.00 CHECK (absenteeism_percent >= 0 AND absenteeism_percent <= 50),
  sizing_mode VARCHAR(24) NOT NULL DEFAULT 'max_of_both'
    CHECK (sizing_mode IN ('shift_hours', 'productivity_workload', 'max_of_both')),
  orders_per_staff_per_shift NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (orders_per_staff_per_shift >= 0),
  peak_hour_multiplier NUMERIC(5, 2) NOT NULL DEFAULT 1.00 CHECK (peak_hour_multiplier >= 1.00 AND peak_hour_multiplier <= 5.00),
  manual_override_headcount INTEGER CHECK (manual_override_headcount IS NULL OR manual_override_headcount >= 0),
  override_reason TEXT NOT NULL DEFAULT '',
  monthly_base_salary NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (monthly_base_salary >= 0),
  statutory_percent NUMERIC(5, 2) NOT NULL DEFAULT 13.00 CHECK (statutory_percent >= 0 AND statutory_percent <= 50),
  monthly_overtime_budget NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (monthly_overtime_budget >= 0),
  monthly_incentive_budget NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (monthly_incentive_budget >= 0),
  is_outsourced BOOLEAN NOT NULL DEFAULT FALSE,
  outsourced_agency_fee_percent NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (outsourced_agency_fee_percent >= 0 AND outsourced_agency_fee_percent <= 50),
  funding_party VARCHAR(24) NOT NULL DEFAULT 'company'
    CHECK (funding_party IN ('company', 'franchisee', 'shared')),
  company_funding_percent NUMERIC(5, 2) NOT NULL DEFAULT 100.00 CHECK (company_funding_percent >= 0 AND company_funding_percent <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_dark_store_manpower_plan ON public.dark_store_manpower_plans (plan_id);

-- ------------------------------------------------------------------------------
-- 9. 15-STAGE WORKFLOW HISTORY & IMMUTABLE FINANCIAL/APPROVAL AUDIT LOGS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dark_store_workflow_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id VARCHAR(80) NOT NULL REFERENCES public.dark_store_plans(id) ON DELETE CASCADE,
  from_stage VARCHAR(40) NOT NULL,
  to_stage VARCHAR(40) NOT NULL,
  department VARCHAR(64) NOT NULL DEFAULT 'executive',
  responsible_person VARCHAR(160) NOT NULL,
  remarks TEXT NOT NULL DEFAULT '',
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  actor_id VARCHAR(120) NOT NULL,
  actor_name VARCHAR(160) NOT NULL,
  actor_role VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_dark_store_workflow_plan ON public.dark_store_workflow_history (plan_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.dark_store_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id VARCHAR(80),
  planning_id VARCHAR(40),
  action VARCHAR(80) NOT NULL,
  actor_id VARCHAR(120) NOT NULL,
  actor_name VARCHAR(160) NOT NULL,
  actor_role VARCHAR(64) NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_dark_store_audit_plan ON public.dark_store_audit_logs (plan_id, created_at DESC);

-- Immutability triggers on workflow history & audit logs
CREATE OR REPLACE FUNCTION public.prevent_dark_store_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Dark store workflow and financial audit logs are immutable and append-only.';
END;
$$;

DROP TRIGGER IF EXISTS trg_dark_store_audit_immutable ON public.dark_store_audit_logs;
CREATE TRIGGER trg_dark_store_audit_immutable
  BEFORE UPDATE OR DELETE ON public.dark_store_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_dark_store_audit_mutation();

DROP TRIGGER IF EXISTS trg_dark_store_workflow_immutable ON public.dark_store_workflow_history;
CREATE TRIGGER trg_dark_store_workflow_immutable
  BEFORE UPDATE OR DELETE ON public.dark_store_workflow_history
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_dark_store_audit_mutation();

-- ------------------------------------------------------------------------------
-- 10. ENABLE & FORCE ROW LEVEL SECURITY (DENY-BY-DEFAULT)
-- ------------------------------------------------------------------------------
ALTER TABLE public.dark_store_area_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_area_templates FORCE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_plans FORCE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_area_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_area_allocations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_fixed_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_fixed_assets FORCE ROW LEVEL SECURITY;
ALTER TABLE public.branch_fixed_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branch_fixed_assets FORCE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_capex_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_capex_items FORCE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_vendor_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_vendor_payments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_inventory_items FORCE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_manpower_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_manpower_plans FORCE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_workflow_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_workflow_history FORCE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dark_store_audit_logs FORCE ROW LEVEL SECURITY;

-- Policies for expansion planning tables (deny-by-default; linked to rbac_has_permission when present)
DO $$
DECLARE
  tbl TEXT;
  has_rbac BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'rbac_has_permission'
  ) INTO has_rbac;

  IF has_rbac THEN
    FOREACH tbl IN ARRAY ARRAY[
      'dark_store_area_templates',
      'dark_store_plans',
      'dark_store_area_allocations',
      'dark_store_fixed_assets',
      'branch_fixed_assets',
      'dark_store_capex_items',
      'dark_store_vendor_payments',
      'dark_store_inventory_items',
      'dark_store_manpower_plans'
    ]
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS "%s_select" ON public.%I;', tbl, tbl);
      EXECUTE format(
        'CREATE POLICY "%s_select" ON public.%I FOR SELECT TO authenticated USING (public.rbac_has_permission(''business_expansion'', ''view''));',
        tbl, tbl
      );
      EXECUTE format('DROP POLICY IF EXISTS "%s_insert" ON public.%I;', tbl, tbl);
      EXECUTE format(
        'CREATE POLICY "%s_insert" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.rbac_has_permission(''business_expansion'', ''create''));',
        tbl, tbl
      );
      EXECUTE format('DROP POLICY IF EXISTS "%s_update" ON public.%I;', tbl, tbl);
      EXECUTE format(
        'CREATE POLICY "%s_update" ON public.%I FOR UPDATE TO authenticated USING (public.rbac_has_permission(''business_expansion'', ''edit'')) WITH CHECK (public.rbac_has_permission(''business_expansion'', ''edit''));',
        tbl, tbl
      );
      EXECUTE format('DROP POLICY IF EXISTS "%s_delete" ON public.%I;', tbl, tbl);
      EXECUTE format(
        'CREATE POLICY "%s_delete" ON public.%I FOR DELETE TO authenticated USING (public.rbac_has_permission(''business_expansion'', ''delete''));',
        tbl, tbl
      );
    END LOOP;

    DROP POLICY IF EXISTS "dark_store_workflow_select" ON public.dark_store_workflow_history;
    CREATE POLICY "dark_store_workflow_select" ON public.dark_store_workflow_history
      FOR SELECT TO authenticated USING (public.rbac_has_permission('business_expansion', 'view'));

    DROP POLICY IF EXISTS "dark_store_workflow_insert" ON public.dark_store_workflow_history;
    CREATE POLICY "dark_store_workflow_insert" ON public.dark_store_workflow_history
      FOR INSERT TO authenticated WITH CHECK (
        public.rbac_has_permission('business_expansion', 'edit')
        OR public.rbac_has_permission('business_expansion', 'approve')
      );

    DROP POLICY IF EXISTS "dark_store_audit_select" ON public.dark_store_audit_logs;
    CREATE POLICY "dark_store_audit_select" ON public.dark_store_audit_logs
      FOR SELECT TO authenticated USING (public.rbac_has_permission('business_expansion', 'view'));

    DROP POLICY IF EXISTS "dark_store_audit_insert" ON public.dark_store_audit_logs;
    CREATE POLICY "dark_store_audit_insert" ON public.dark_store_audit_logs
      FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
  ELSE
    -- Without public.rbac_has_permission, tables remain deny-by-default for client roles
    -- and are accessed exclusively by the server API using SUPABASE_SERVICE_ROLE_KEY.
    DROP POLICY IF EXISTS "dark_store_audit_insert" ON public.dark_store_audit_logs;
    CREATE POLICY "dark_store_audit_insert" ON public.dark_store_audit_logs
      FOR INSERT TO authenticated WITH CHECK (false);
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 11. SEED BUSINESS EXPANSION RBAC ROLES & PERMISSIONS (IF RBAC TABLES EXIST)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'rbac_roles'
  ) THEN
    INSERT INTO public.rbac_roles (id, name, description, department, allowed_departments, is_system, is_active, is_deprecated)
    VALUES
      ('business_expansion_manager', 'Business Expansion Manager', 'Plans new dark stores, area layouts, CAPEX budgets, opening stock, manpower, and franchise proposals.', 'executive', ARRAY['executive'], true, true, false),
      ('operations_manager', 'Operations Manager', 'Manages dark store space planning, shift manpower sizing, launch readiness, and operational workflows.', 'store', ARRAY['store', 'executive'], true, true, false),
      ('asset_manager', 'Asset Manager', 'Manages dark store fixed asset budgets, ITC eligibility, vendor schedules, and live fixed asset register conversion.', 'executive', ARRAY['executive'], true, true, false),
      ('expansion_viewer', 'Business Expansion Viewer', 'Read-only access to dark store expansion plans, dashboards, and franchisee-safe proposals.', 'executive', ARRAY['executive'], true, true, false)
    ON CONFLICT (id) DO NOTHING;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'rbac_role_permissions'
  ) THEN
    INSERT INTO public.rbac_role_permissions (role_id, module_id, action)
    VALUES
      ('business_expansion_manager', 'business_expansion', 'view'),
      ('business_expansion_manager', 'business_expansion', 'create'),
      ('business_expansion_manager', 'business_expansion', 'edit'),
      ('business_expansion_manager', 'business_expansion', 'delete'),
      ('business_expansion_manager', 'business_expansion', 'export'),
      ('business_expansion_manager', 'business_expansion', 'import'),
      ('business_expansion_manager', 'business_expansion', 'manage'),
      ('finance_manager', 'business_expansion', 'view'),
      ('finance_manager', 'business_expansion', 'edit'),
      ('finance_manager', 'business_expansion', 'approve'),
      ('finance_manager', 'business_expansion', 'reject'),
      ('finance_manager', 'business_expansion', 'export'),
      ('operations_manager', 'business_expansion', 'view'),
      ('operations_manager', 'business_expansion', 'create'),
      ('operations_manager', 'business_expansion', 'edit'),
      ('operations_manager', 'business_expansion', 'export'),
      ('operations_manager', 'business_expansion', 'import'),
      ('asset_manager', 'business_expansion', 'view'),
      ('asset_manager', 'business_expansion', 'create'),
      ('asset_manager', 'business_expansion', 'edit'),
      ('asset_manager', 'business_expansion', 'export'),
      ('asset_manager', 'business_expansion', 'import'),
      ('franchise_manager', 'business_expansion', 'view'),
      ('franchise_manager', 'business_expansion', 'create'),
      ('franchise_manager', 'business_expansion', 'edit'),
      ('franchise_manager', 'business_expansion', 'export'),
      ('expansion_viewer', 'business_expansion', 'view')
    ON CONFLICT (role_id, module_id, action) DO NOTHING;
  END IF;
END $$;

COMMIT;

-- ==============================================================================
-- ROLLBACK PLAN (Run manually ONLY if reverting this migration)
-- ==============================================================================
-- BEGIN;
--   DELETE FROM public.rbac_role_permissions WHERE module_id = 'business_expansion';
--   DELETE FROM public.rbac_roles WHERE id IN ('business_expansion_manager', 'operations_manager', 'asset_manager', 'expansion_viewer');
--   DROP TABLE IF EXISTS public.dark_store_audit_logs;
--   DROP TABLE IF EXISTS public.dark_store_workflow_history;
--   DROP TABLE IF EXISTS public.dark_store_manpower_plans;
--   DROP TABLE IF EXISTS public.dark_store_inventory_items;
--   DROP TABLE IF EXISTS public.dark_store_vendor_payments;
--   DROP TABLE IF EXISTS public.dark_store_capex_items;
--   DROP TABLE IF EXISTS public.branch_fixed_assets;
--   DROP TABLE IF EXISTS public.dark_store_fixed_assets;
--   DROP TABLE IF EXISTS public.dark_store_area_allocations;
--   DROP TABLE IF EXISTS public.dark_store_plans;
--   DROP TABLE IF EXISTS public.dark_store_area_templates;
--   DROP FUNCTION IF EXISTS public.prevent_dark_store_audit_mutation();
-- COMMIT;
