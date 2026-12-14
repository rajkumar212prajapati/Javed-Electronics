-- ============================================================================
-- Multi-Domain Routing Configuration Table (Additive — Zero Breaking Changes)
-- Existing tables and RLS policies remain completely untouched.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.domain_routing_configs (
  id TEXT PRIMARY KEY,
  hostname TEXT NOT NULL UNIQUE,
  aliases TEXT[] NOT NULL DEFAULT '{}',
  module TEXT NOT NULL CHECK (module IN ('storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance')),
  label TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  environment TEXT NOT NULL DEFAULT 'all' CHECK (environment IN ('production', 'staging', 'development', 'all')),
  is_system_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_custom_domain BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  requires_auth BOOLEAN NOT NULL DEFAULT TRUE,
  login_mode TEXT NOT NULL DEFAULT 'operational_auth' CHECK (login_mode IN ('customer_auth', 'operational_auth', 'warehouse_packer_or_operational')),
  required_rbac_modules TEXT[] NOT NULL DEFAULT '{}',
  allowed_roles TEXT[] NOT NULL DEFAULT '{}',
  default_admin_tab TEXT,
  dns_record_type TEXT NOT NULL DEFAULT 'CNAME' CHECK (dns_record_type IN ('A', 'CNAME', 'TXT')),
  dns_target TEXT NOT NULL DEFAULT 'cname.vercel-dns.com',
  verification_status TEXT NOT NULL DEFAULT 'pending_dns' CHECK (verification_status IN ('verified', 'pending_dns', 'custom_unverified')),
  ssl_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_domain_routing_hostname_active
  ON public.domain_routing_configs (hostname)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_domain_routing_module
  ON public.domain_routing_configs (module);

ALTER TABLE public.domain_routing_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domain_routing_configs FORCE ROW LEVEL SECURITY;

-- Public read access ONLY for active domain mappings (needed for browser hostname resolution)
DROP POLICY IF EXISTS domain_routing_public_read_active ON public.domain_routing_configs;
CREATE POLICY domain_routing_public_read_active
  ON public.domain_routing_configs
  FOR SELECT
  USING (is_active = TRUE);

-- Super Admin / Service Role full governance (authenticated super_admin via JWT app_metadata)
DROP POLICY IF EXISTS domain_routing_super_admin_manage ON public.domain_routing_configs;
CREATE POLICY domain_routing_super_admin_manage
  ON public.domain_routing_configs
  FOR ALL
  TO authenticated
  USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'super_admin'
  )
  WITH CHECK (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'super_admin'
  );

-- Seed canonical 7 domains idempotently
INSERT INTO public.domain_routing_configs (
  id, hostname, aliases, module, label, description, environment,
  is_system_default, is_custom_domain, is_active, requires_auth, login_mode,
  required_rbac_modules, allowed_roles, default_admin_tab,
  dns_record_type, dns_target, verification_status, ssl_enabled
) VALUES
  (
    'dom-storefront', 'www.javedelectronics.in', ARRAY['javedelectronics.in'], 'storefront',
    'Customer Storefront', 'Public quick-commerce storefront, catalog, cart, checkout, and customer account.',
    'all', TRUE, FALSE, TRUE, FALSE, 'customer_auth',
    ARRAY[]::TEXT[], ARRAY['customer', 'super_admin'], NULL,
    'CNAME', 'cname.vercel-dns.com', 'verified', TRUE
  ),
  (
    'dom-admin', 'admin.javedelectronics.in', ARRAY[]::TEXT[], 'admin',
    'Admin Dashboard', 'Master executive console, RBAC governance, branches, legal compliance, and system settings.',
    'all', TRUE, FALSE, TRUE, TRUE, 'operational_auth',
    ARRAY['admin_overview', 'rbac_security', 'system_settings', 'catalogue', 'marketing_studio', 'influencer_affiliate'],
    ARRAY['super_admin', 'catalogue_manager', 'catalogue_staff', 'marketing_manager', 'marketing_staff', 'hr_manager', 'hr_staff', 'support_manager', 'support_agent', 'influencer_manager', 'influencer'],
    'overview', 'CNAME', 'cname.vercel-dns.com', 'verified', TRUE
  ),
  (
    'dom-warehouse', 'warehouse.javedelectronics.in', ARRAY[]::TEXT[], 'warehouse',
    'Warehouse Management System', 'FullfilmentOS (WMS), bin floor map, picklists, packer desk OTP login, inbound GRN, and Mother Hub FBA.',
    'all', TRUE, FALSE, TRUE, TRUE, 'warehouse_packer_or_operational',
    ARRAY['warehouse_wms'],
    ARRAY['super_admin', 'warehouse_manager', 'warehouse_staff', 'mother_hub_admin', 'mother_hub_staff', 'store_manager'],
    'wms_coco', 'CNAME', 'cname.vercel-dns.com', 'verified', TRUE
  ),
  (
    'dom-store', 'store.javedelectronics.in', ARRAY[]::TEXT[], 'store',
    'Store Operations', 'Branch orders, POS counter checkout terminal, store inventory, counter pickup, and service store operations.',
    'all', TRUE, FALSE, TRUE, TRUE, 'operational_auth',
    ARRAY['orders', 'pos', 'inventory', 'returns_refunds', 'service_store'],
    ARRAY['super_admin', 'outlet_owner', 'store_manager', 'store_staff', 'pos_user', 'service_provider', 'service_man', 'vendor', 'supplier', 'b2b_dealer_admin', 'b2b_dealer_staff'],
    'orders', 'CNAME', 'cname.vercel-dns.com', 'verified', TRUE
  ),
  (
    'dom-rider', 'rider.javedelectronics.in', ARRAY[]::TEXT[], 'rider',
    'Delivery Rider Application', 'Delivery partner portal, assigned orders, route navigation, POD capture, dynamic QR COD, and earnings.',
    'all', TRUE, FALSE, TRUE, TRUE, 'operational_auth',
    ARRAY['rider_portal'],
    ARRAY['super_admin', 'delivery_staff'],
    NULL, 'CNAME', 'cname.vercel-dns.com', 'verified', TRUE
  ),
  (
    'dom-ops', 'ops.javedelectronics.in', ARRAY[]::TEXT[], 'ops',
    'Operations Dashboard', 'Live dispatch control tower, courier fleet, Shiprocket express AWB, RTO exceptions, and SLA monitoring.',
    'all', TRUE, FALSE, TRUE, TRUE, 'operational_auth',
    ARRAY['dispatch', 'orders'],
    ARRAY['super_admin', 'dispatch_manager', 'dispatch_staff', 'store_manager', 'warehouse_manager', 'mother_hub_admin'],
    'sop_sla', 'CNAME', 'cname.vercel-dns.com', 'verified', TRUE
  ),
  (
    'dom-finance', 'finance.javedelectronics.in', ARRAY[]::TEXT[], 'finance',
    'Finance Dashboard', 'COD reconciliation, dynamic UPI verification, rider remittances, GST taxation, payouts, and treasury ledger.',
    'all', TRUE, FALSE, TRUE, TRUE, 'operational_auth',
    ARRAY['finance', 'gst_taxation'],
    ARRAY['super_admin', 'finance_admin', 'finance_manager', 'finance_staff'],
    'payouts', 'CNAME', 'cname.vercel-dns.com', 'verified', TRUE
  )
ON CONFLICT (hostname) DO NOTHING;
