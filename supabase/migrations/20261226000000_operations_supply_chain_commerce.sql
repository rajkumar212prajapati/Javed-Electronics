-- ==============================================================================
-- Migration: 20261226000000_operations_supply_chain_commerce.sql
-- Description: Standalone, idempotent Supabase PostgreSQL schema covering all
--              remaining operational, supply chain, WMS, supplier, seller,
--              outlet, and commerce collections:
--   - public.outlets                   (Stores / Outlets / Dark Stores / Seller Stores)
--   - public.marketplace_participants  (Marketplace Sellers & Franchise Partners)
--   - public.suppliers                 (Standalone Supplier / Vendor Master)
--   - public.wms_warehouses            (Warehouses)
--   - public.wms_records               (Aisles, Racks, Bins, Staff, Packer Requests,
--                                       Picklists, Inbound, Putaway, Hierarchy Requests,
--                                       Transaction Logs)
--   - public.mother_hubs               (Mother Hubs)
--   - public.b2b_dealers               (B2B Dealers / Wholesale Partners)
--   - public.supply_chain_records      (POs, Settlements, Pallets, Tots, Hub Picklists)
--   - public.store_ops_records         (Ownership Models, Franchise Agreements,
--                                       Store Charge Settings, Payout Requests,
--                                       Outlet SLA Compliance, Pickup Counters)
--   - public.commerce_records          (Orders, Returns/Exchanges, Stock Movements,
--                                       Stock Transfers, Barcodes, Coupons, Reviews,
--                                       Financial Ledger, Payout Items)
-- Strategy: Zero hard foreign-key dependencies on prior migrations; safe to run
--           directly in Supabase SQL Editor on any database.
-- Security: FORCE ROW LEVEL SECURITY enabled on every table.
--           Browser anon/authenticated clients have NO write access on any table
--           and read access ONLY to active public outlets. All operational reads
--           and writes run exclusively through Express using SUPABASE_SERVICE_ROLE_KEY.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. STORES / OUTLETS (Retail, Franchise, Dark Store & Marketplace Seller Stores)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.outlets (
  id VARCHAR(120) PRIMARY KEY,
  code VARCHAR(64),
  name VARCHAR(200) NOT NULL DEFAULT '',
  city VARCHAR(120) NOT NULL DEFAULT '',
  state VARCHAR(120) NOT NULL DEFAULT '',
  pincode VARCHAR(16) NOT NULL DEFAULT '',
  ownership_model VARCHAR(64) NOT NULL DEFAULT '',
  status VARCHAR(40) NOT NULL DEFAULT 'active',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_by VARCHAR(160)
);
CREATE INDEX IF NOT EXISTS idx_outlets_active_status ON public.outlets (is_active, status);
CREATE INDEX IF NOT EXISTS idx_outlets_city_pincode ON public.outlets (city, pincode);

-- ------------------------------------------------------------------------------
-- 2. MARKETPLACE PARTICIPANTS / SELLERS / FRANCHISE PARTNERS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.marketplace_participants (
  id VARCHAR(120) PRIMARY KEY,
  outlet_id VARCHAR(120),
  name VARCHAR(200) NOT NULL DEFAULT '',
  role_type VARCHAR(64) NOT NULL DEFAULT '',
  status VARCHAR(40) NOT NULL DEFAULT 'active',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_by VARCHAR(160)
);
CREATE INDEX IF NOT EXISTS idx_marketplace_participants_outlet ON public.marketplace_participants (outlet_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_participants_status ON public.marketplace_participants (status);

-- ------------------------------------------------------------------------------
-- 3. SUPPLIERS / VENDORS (Standalone Supplier Master)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.suppliers (
  id VARCHAR(120) PRIMARY KEY,
  code VARCHAR(64),
  name VARCHAR(200) NOT NULL DEFAULT '',
  contact_person VARCHAR(160) NOT NULL DEFAULT '',
  phone VARCHAR(40) NOT NULL DEFAULT '',
  email VARCHAR(160) NOT NULL DEFAULT '',
  gstin VARCHAR(32) NOT NULL DEFAULT '',
  city VARCHAR(120) NOT NULL DEFAULT '',
  state VARCHAR(120) NOT NULL DEFAULT '',
  category VARCHAR(120) NOT NULL DEFAULT '',
  status VARCHAR(40) NOT NULL DEFAULT 'active',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_by VARCHAR(160)
);
CREATE INDEX IF NOT EXISTS idx_suppliers_active_status ON public.suppliers (is_active, status);
CREATE INDEX IF NOT EXISTS idx_suppliers_name ON public.suppliers (lower(name));

-- ------------------------------------------------------------------------------
-- 4. WAREHOUSES & WMS RECORDS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wms_warehouses (
  id VARCHAR(120) PRIMARY KEY,
  code VARCHAR(64),
  name VARCHAR(200) NOT NULL DEFAULT '',
  city VARCHAR(120) NOT NULL DEFAULT '',
  status VARCHAR(40) NOT NULL DEFAULT 'active',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_by VARCHAR(160)
);

CREATE TABLE IF NOT EXISTS public.wms_records (
  record_type VARCHAR(64) NOT NULL,
  id VARCHAR(160) NOT NULL,
  warehouse_id VARCHAR(120),
  status VARCHAR(64) NOT NULL DEFAULT '',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_by VARCHAR(160),
  PRIMARY KEY (record_type, id)
);
CREATE INDEX IF NOT EXISTS idx_wms_records_type_wh ON public.wms_records (record_type, warehouse_id);
CREATE INDEX IF NOT EXISTS idx_wms_records_type_updated ON public.wms_records (record_type, updated_at DESC);

-- ------------------------------------------------------------------------------
-- 5. MOTHER HUBS, B2B DEALERS & SUPPLY CHAIN RECORDS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mother_hubs (
  id VARCHAR(120) PRIMARY KEY,
  code VARCHAR(64),
  name VARCHAR(200) NOT NULL DEFAULT '',
  city VARCHAR(120) NOT NULL DEFAULT '',
  status VARCHAR(40) NOT NULL DEFAULT 'active',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_by VARCHAR(160)
);

CREATE TABLE IF NOT EXISTS public.b2b_dealers (
  id VARCHAR(120) PRIMARY KEY,
  code VARCHAR(64),
  name VARCHAR(200) NOT NULL DEFAULT '',
  city VARCHAR(120) NOT NULL DEFAULT '',
  gstin VARCHAR(32) NOT NULL DEFAULT '',
  status VARCHAR(40) NOT NULL DEFAULT 'active',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_by VARCHAR(160)
);

CREATE TABLE IF NOT EXISTS public.supply_chain_records (
  record_type VARCHAR(64) NOT NULL,
  id VARCHAR(160) NOT NULL,
  hub_id VARCHAR(120),
  status VARCHAR(64) NOT NULL DEFAULT '',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_by VARCHAR(160),
  PRIMARY KEY (record_type, id)
);
CREATE INDEX IF NOT EXISTS idx_supply_chain_records_type_hub ON public.supply_chain_records (record_type, hub_id);
CREATE INDEX IF NOT EXISTS idx_supply_chain_records_type_updated ON public.supply_chain_records (record_type, updated_at DESC);

-- ------------------------------------------------------------------------------
-- 6. STORE OPERATIONS & GOVERNANCE CONFIG RECORDS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_ops_records (
  record_type VARCHAR(64) NOT NULL,
  id VARCHAR(160) NOT NULL,
  outlet_id VARCHAR(120),
  status VARCHAR(64) NOT NULL DEFAULT '',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_by VARCHAR(160),
  PRIMARY KEY (record_type, id)
);
CREATE INDEX IF NOT EXISTS idx_store_ops_records_type_outlet ON public.store_ops_records (record_type, outlet_id);

-- ------------------------------------------------------------------------------
-- 7. COMMERCE, ORDERS, STOCK, COUPONS, REVIEWS & FINANCE RECORDS
--    (Separate from legacy public.orders to guarantee zero schema conflict.)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.commerce_records (
  record_type VARCHAR(64) NOT NULL,
  id VARCHAR(160) NOT NULL,
  branch_id VARCHAR(120),
  customer_id VARCHAR(120),
  status VARCHAR(64) NOT NULL DEFAULT '',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_by VARCHAR(160),
  PRIMARY KEY (record_type, id)
);
CREATE INDEX IF NOT EXISTS idx_commerce_records_type_branch ON public.commerce_records (record_type, branch_id);
CREATE INDEX IF NOT EXISTS idx_commerce_records_type_customer ON public.commerce_records (record_type, customer_id);
CREATE INDEX IF NOT EXISTS idx_commerce_records_type_updated ON public.commerce_records (record_type, updated_at DESC);

-- ------------------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY (FORCE RLS; DENY-BY-DEFAULT FOR BROWSER CLIENTS)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'outlets',
    'marketplace_participants',
    'suppliers',
    'wms_warehouses',
    'wms_records',
    'mother_hubs',
    'b2b_dealers',
    'supply_chain_records',
    'store_ops_records',
    'commerce_records'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', tbl);
  END LOOP;
END$$;

-- Only non-sensitive active storefront outlets are readable by public clients
DROP POLICY IF EXISTS outlets_public_read ON public.outlets;
CREATE POLICY outlets_public_read
  ON public.outlets
  FOR SELECT
  TO anon, authenticated
  USING (is_active = TRUE);
GRANT SELECT ON public.outlets TO anon, authenticated;

COMMIT;
