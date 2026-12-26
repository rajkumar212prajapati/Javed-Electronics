-- ==============================================================================
-- Migration: 20261224000000_catalog_and_customer_persistence.sql
-- Description: Standalone, idempotent Supabase PostgreSQL schema for:
--   - public.branches (if not yet created)
--   - public.user_profiles (customers & staff profiles, scrypt password_hash)
--   - public.categories (with storefront images, icons, commissions, subcategories)
--   - public.brands (standalone brands master table)
--   - public.products (full product metadata + authoritative pricing columns)
-- Strategy: Zero hard dependencies on prior migrations; safe to run directly
--           in Supabase SQL Editor even on a fresh database.
-- Security: FORCE ROW LEVEL SECURITY enabled on every table.
--           Active catalog is publicly readable; user_profiles is deny-by-default
--           for browser/anon clients and accessed only by the backend server
--           using SUPABASE_SERVICE_ROLE_KEY.
-- ==============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. BRANCHES / OUTLETS (idempotent, compatible with core commerce migration)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.branches (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(24) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  region VARCHAR(80) NOT NULL DEFAULT 'Mumbai MMR',
  ownership_model VARCHAR(24) NOT NULL DEFAULT 'COCO'
    CHECK (ownership_model IN ('COCO', 'FOFO', 'FOCO', 'COFO', 'CUSTOM', 'MOTHER_HUB', 'DARK_STORE')),
  address_line TEXT NOT NULL DEFAULT '',
  city VARCHAR(80) NOT NULL DEFAULT '',
  state VARCHAR(80) NOT NULL DEFAULT '',
  pincode VARCHAR(10) NOT NULL DEFAULT '',
  phone VARCHAR(32) NOT NULL DEFAULT '',
  whatsapp_number VARCHAR(32) NOT NULL DEFAULT '',
  email VARCHAR(160) NOT NULL DEFAULT '',
  gstin VARCHAR(20) NOT NULL DEFAULT '',
  shiprocket_pickup_location VARCHAR(120),
  min_home_delivery_order_value NUMERIC(12, 2) NOT NULL DEFAULT 499.00 CHECK (min_home_delivery_order_value >= 0),
  serviceable_pincodes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  is_headquarters BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 2. USER & CUSTOMER PROFILES (scrypt password hashing; zero plaintext storage)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id VARCHAR(120) PRIMARY KEY,
  auth_user_id UUID UNIQUE,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  phone VARCHAR(32) NOT NULL,
  role VARCHAR(64) NOT NULL DEFAULT 'customer',
  department VARCHAR(64),
  branch_id VARCHAR(64),
  approval_status VARCHAR(24) NOT NULL DEFAULT 'approved'
    CHECK (approval_status IN ('approved', 'pending_approval', 'rejected', 'suspended')),
  approved_by VARCHAR(120),
  approved_at TIMESTAMPTZ,
  password_hash TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Additive columns for rich customer account data (safe if table already exists)
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS is_mobile_on_whatsapp BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS whatsapp_number VARCHAR(32),
  ADD COLUMN IF NOT EXISTS referral_code VARCHAR(40),
  ADD COLUMN IF NOT EXISTS state VARCHAR(100),
  ADD COLUMN IF NOT EXISTS district VARCHAR(100),
  ADD COLUMN IF NOT EXISTS city VARCHAR(100),
  ADD COLUMN IF NOT EXISTS pincode VARCHAR(12),
  ADD COLUMN IF NOT EXISTS saved_addresses JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS reward_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS created_by VARCHAR(64) DEFAULT 'self_registration',
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_user_profiles_role_active ON public.user_profiles (role, is_active);
CREATE INDEX IF NOT EXISTS idx_user_profiles_phone ON public.user_profiles (phone);
CREATE INDEX IF NOT EXISTS idx_user_profiles_email_lower ON public.user_profiles (lower(email));

-- ------------------------------------------------------------------------------
-- 3. CATEGORIES (additive columns for images, icons, commissions, subcategories)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  parent_id VARCHAR(64) REFERENCES public.categories(id) ON DELETE SET NULL,
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18.00 CHECK (gst_rate >= 0 AND gst_rate <= 28),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS icon_name VARCHAR(64),
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS commission_structure JSONB,
  ADD COLUMN IF NOT EXISTS sub_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS approval_status VARCHAR(24) NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now());

CREATE INDEX IF NOT EXISTS idx_categories_active_sort_parent
  ON public.categories (is_active, sort_order, parent_id);

-- ------------------------------------------------------------------------------
-- 4. BRANDS MASTER TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.brands (
  id VARCHAR(80) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  tagline VARCHAR(200) NOT NULL DEFAULT '',
  badge VARCHAR(80),
  logo_url TEXT,
  discount_tag VARCHAR(80),
  featured_category VARCHAR(64) DEFAULT 'all',
  sort_order INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_brands_active_sort ON public.brands (is_active, sort_order);

-- ------------------------------------------------------------------------------
-- 5. PRODUCTS CATALOG TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id VARCHAR(80) PRIMARY KEY,
  sku VARCHAR(80) NOT NULL UNIQUE,
  ean VARCHAR(64),
  name VARCHAR(240) NOT NULL,
  brand VARCHAR(120) NOT NULL DEFAULT '',
  category_id VARCHAR(64),
  mrp NUMERIC(12, 2) NOT NULL CHECK (mrp > 0),
  regular_price NUMERIC(12, 2) NOT NULL CHECK (regular_price > 0 AND regular_price <= mrp),
  deal_price NUMERIC(12, 2) CHECK (deal_price IS NULL OR (deal_price > 0 AND deal_price <= regular_price)),
  purchase_cost NUMERIC(12, 2) CHECK (purchase_cost IS NULL OR purchase_cost >= 0),
  hsn_code VARCHAR(16) NOT NULL DEFAULT '8517',
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18.00 CHECK (gst_rate >= 0 AND gst_rate <= 28),
  warranty_months INTEGER NOT NULL DEFAULT 12 CHECK (warranty_months >= 0),
  status VARCHAR(24) NOT NULL DEFAULT 'published'
    CHECK (status IN ('draft', 'pending_approval', 'published', 'archived')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_products_category_status ON public.products (category_id, status);
CREATE INDEX IF NOT EXISTS idx_products_brand ON public.products (brand);

-- ------------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (DENY-BY-DEFAULT ON USER DATA; PUBLIC READ ON CATALOG)
-- ------------------------------------------------------------------------------
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches FORCE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories FORCE ROW LEVEL SECURITY;
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brands FORCE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products FORCE ROW LEVEL SECURITY;

-- Public read access ONLY for active/published catalog items
DROP POLICY IF EXISTS "branches_public_read" ON public.branches;
CREATE POLICY "branches_public_read" ON public.branches
  FOR SELECT USING (is_active = TRUE);

DROP POLICY IF EXISTS "categories_public_read" ON public.categories;
CREATE POLICY "categories_public_read" ON public.categories
  FOR SELECT USING (is_active = TRUE);

DROP POLICY IF EXISTS "brands_public_read" ON public.brands;
CREATE POLICY "brands_public_read" ON public.brands
  FOR SELECT USING (is_active = TRUE);

DROP POLICY IF EXISTS "products_public_read" ON public.products;
CREATE POLICY "products_public_read" ON public.products
  FOR SELECT USING (status = 'published');

-- Conditionally allow authenticated RBAC admins full read/write if rbac_has_permission exists
DO $$
DECLARE
  has_rbac BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'rbac_has_permission'
  ) INTO has_rbac;

  IF has_rbac THEN
    DROP POLICY IF EXISTS "categories_admin_manage" ON public.categories;
    CREATE POLICY "categories_admin_manage" ON public.categories
      FOR ALL TO authenticated
      USING (public.rbac_has_permission('catalogue', 'view'))
      WITH CHECK (
        public.rbac_has_permission('catalogue', 'create')
        OR public.rbac_has_permission('catalogue', 'edit')
        OR public.rbac_has_permission('catalogue', 'delete')
      );

    DROP POLICY IF EXISTS "brands_admin_manage" ON public.brands;
    CREATE POLICY "brands_admin_manage" ON public.brands
      FOR ALL TO authenticated
      USING (public.rbac_has_permission('catalogue', 'view'))
      WITH CHECK (
        public.rbac_has_permission('catalogue', 'create')
        OR public.rbac_has_permission('catalogue', 'edit')
        OR public.rbac_has_permission('catalogue', 'delete')
      );

    DROP POLICY IF EXISTS "products_admin_manage" ON public.products;
    CREATE POLICY "products_admin_manage" ON public.products
      FOR ALL TO authenticated
      USING (public.rbac_has_permission('catalogue', 'view'))
      WITH CHECK (
        public.rbac_has_permission('catalogue', 'create')
        OR public.rbac_has_permission('catalogue', 'edit')
        OR public.rbac_has_permission('catalogue', 'delete')
      );
  END IF;
END $$;

-- user_profiles stays strictly deny-by-default for anon/browser clients;
-- all customer registration, login & admin listing run via Express server using SUPABASE_SERVICE_ROLE_KEY.

COMMIT;
