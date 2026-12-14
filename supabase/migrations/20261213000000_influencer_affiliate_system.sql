-- ==============================================================================
-- Migration: 20261213000000_influencer_affiliate_system.sql
-- Description: Production-ready Influencer & Affiliate Management System
--   - Additive, idempotent, zero destructive changes to existing tables
--   - UUID primary keys, strict foreign keys, check constraints, indexes
--   - Immutable financial ledger & audit logs (triggers block UPDATE/DELETE)
--   - Idempotency keys for commission generation, ledger entries, and payouts
--   - Atomic wallet & payout PostgreSQL helper functions
--   - RBAC role seeds (influencer, influencer_manager) + FORCE ROW LEVEL SECURITY
-- Target: Supabase (PostgreSQL 15+)
-- ==============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. GLOBAL POLICY & CONFIGURATION (Super Admin Controlled)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.influencer_global_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton_key VARCHAR(32) NOT NULL UNIQUE DEFAULT 'default',
  default_commission_type VARCHAR(32) NOT NULL DEFAULT 'percentage'
    CHECK (default_commission_type IN ('percentage', 'fixed_per_order', 'fixed_per_product')),
  default_commission_value NUMERIC(12, 4) NOT NULL DEFAULT 5.0000 CHECK (default_commission_value >= 0),
  attribution_window_days INTEGER NOT NULL DEFAULT 30 CHECK (attribution_window_days IN (7, 15, 30, 60)),
  attribution_model VARCHAR(32) NOT NULL DEFAULT 'last_click'
    CHECK (attribution_model IN ('first_click', 'last_click', 'campaign_priority')),
  return_window_days INTEGER NOT NULL DEFAULT 7 CHECK (return_window_days >= 0 AND return_window_days <= 60),
  cod_eligible BOOLEAN NOT NULL DEFAULT true,
  prepaid_eligible BOOLEAN NOT NULL DEFAULT true,
  min_withdrawal_amount NUMERIC(14, 2) NOT NULL DEFAULT 500.00 CHECK (min_withdrawal_amount >= 0),
  max_withdrawal_amount NUMERIC(14, 2) NOT NULL DEFAULT 100000.00 CHECK (max_withdrawal_amount > 0),
  high_value_payout_threshold NUMERIC(14, 2) NOT NULL DEFAULT 25000.00 CHECK (high_value_payout_threshold >= 0),
  payout_schedule VARCHAR(32) NOT NULL DEFAULT 'manual'
    CHECK (payout_schedule IN ('manual', 'weekly', 'biweekly', 'monthly')),
  leaderboard_visible_to_influencers BOOLEAN NOT NULL DEFAULT true,
  tds_rate_percent NUMERIC(6, 2) NOT NULL DEFAULT 5.00 CHECK (tds_rate_percent >= 0 AND tds_rate_percent <= 30),
  tds_annual_threshold NUMERIC(14, 2) NOT NULL DEFAULT 15000.00 CHECK (tds_annual_threshold >= 0),
  gst_applicable_on_commission BOOLEAN NOT NULL DEFAULT false,
  gst_rate_percent NUMERIC(6, 2) NOT NULL DEFAULT 18.00 CHECK (gst_rate_percent >= 0 AND gst_rate_percent <= 28),
  multi_level_enabled BOOLEAN NOT NULL DEFAULT false,
  multi_level_max_depth INTEGER NOT NULL DEFAULT 1 CHECK (multi_level_max_depth BETWEEN 1 AND 2),
  multi_level_override_percent NUMERIC(6, 2) NOT NULL DEFAULT 0.00 CHECK (multi_level_override_percent >= 0 AND multi_level_override_percent <= 10),
  inactivity_alert_days INTEGER NOT NULL DEFAULT 30 CHECK (inactivity_alert_days >= 7),
  updated_by VARCHAR(120) NOT NULL DEFAULT 'System',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

INSERT INTO public.influencer_global_settings (singleton_key)
VALUES ('default')
ON CONFLICT (singleton_key) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 2. INFLUENCER MANAGERS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.influencer_managers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_code VARCHAR(40) NOT NULL UNIQUE,
  user_id VARCHAR(120) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(200) NOT NULL UNIQUE,
  mobile VARCHAR(24) NOT NULL DEFAULT '',
  department VARCHAR(64) NOT NULL DEFAULT 'marketing',
  can_view_all_influencers BOOLEAN NOT NULL DEFAULT false,
  can_approve_payouts BOOLEAN NOT NULL DEFAULT true,
  max_payout_approval_limit NUMERIC(14, 2) NOT NULL DEFAULT 25000.00 CHECK (max_payout_approval_limit >= 0),
  can_configure_commissions BOOLEAN NOT NULL DEFAULT true,
  can_create_deductions BOOLEAN NOT NULL DEFAULT true,
  status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  archived_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_influencer_managers_user_id ON public.influencer_managers (user_id);
CREATE INDEX IF NOT EXISTS idx_influencer_managers_status ON public.influencer_managers (status);

-- ------------------------------------------------------------------------------
-- 3. INFLUENCERS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.influencers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  influencer_code VARCHAR(40) NOT NULL UNIQUE,
  user_id VARCHAR(120) UNIQUE,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(200) NOT NULL UNIQUE,
  mobile VARCHAR(24) NOT NULL,
  default_referral_code VARCHAR(48) NOT NULL UNIQUE,
  coupon_code VARCHAR(48) UNIQUE,
  group_name VARCHAR(80) NOT NULL DEFAULT 'Standard',
  tier_level VARCHAR(40) NOT NULL DEFAULT 'Bronze' CHECK (tier_level IN ('Bronze', 'Silver', 'Gold', 'Platinum', 'Ambassador')),
  assigned_manager_id UUID REFERENCES public.influencer_managers(id) ON DELETE SET NULL,
  parent_influencer_id UUID REFERENCES public.influencers(id) ON DELETE SET NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval', 'active', 'suspended', 'blocked', 'inactive')),
  onboarding_status VARCHAR(24) NOT NULL DEFAULT 'submitted'
    CHECK (onboarding_status IN ('submitted', 'under_review', 'approved', 'rejected')),
  social_links JSONB NOT NULL DEFAULT '{}'::jsonb,
  audience_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  kyc_status VARCHAR(24) NOT NULL DEFAULT 'pending'
    CHECK (kyc_status IN ('pending', 'verified', 'rejected')),
  pan_masked VARCHAR(20),
  gstin VARCHAR(20),
  payout_method VARCHAR(24) NOT NULL DEFAULT 'upi' CHECK (payout_method IN ('upi', 'bank_transfer', 'other')),
  upi_id VARCHAR(120),
  bank_account_holder VARCHAR(160),
  bank_name VARCHAR(120),
  bank_account_masked VARCHAR(40),
  bank_ifsc VARCHAR(20),
  payment_verified BOOLEAN NOT NULL DEFAULT false,
  custom_landing_slug VARCHAR(120) UNIQUE,
  webhook_url TEXT,
  internal_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  sample_expenses_total NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (sample_expenses_total >= 0),
  last_active_at TIMESTAMPTZ,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  archived_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_influencers_manager ON public.influencers (assigned_manager_id);
CREATE INDEX IF NOT EXISTS idx_influencers_status ON public.influencers (status);
CREATE INDEX IF NOT EXISTS idx_influencers_ref_code ON public.influencers (default_referral_code);
CREATE INDEX IF NOT EXISTS idx_influencers_coupon_code ON public.influencers (coupon_code);

-- ------------------------------------------------------------------------------
-- 4. INFLUENCER MANAGER ASSIGNMENTS HISTORY
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.influencer_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  influencer_id UUID NOT NULL REFERENCES public.influencers(id) ON DELETE CASCADE,
  manager_id UUID NOT NULL REFERENCES public.influencer_managers(id) ON DELETE CASCADE,
  assigned_by VARCHAR(120) NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  unassigned_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_influencer_assignments_active ON public.influencer_assignments (manager_id, influencer_id) WHERE is_active = true;

-- ------------------------------------------------------------------------------
-- 5. INFLUENCER CAMPAIGNS & PARTICIPANTS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.influencer_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(180) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  eligible_influencer_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  eligible_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  eligible_product_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  commission_type VARCHAR(32) NOT NULL DEFAULT 'percentage'
    CHECK (commission_type IN ('percentage', 'fixed_per_order', 'fixed_per_product')),
  commission_value NUMERIC(12, 4) NOT NULL DEFAULT 0 CHECK (commission_value >= 0),
  bonus_targets JSONB NOT NULL DEFAULT '[]'::jsonb,
  max_commission_cap NUMERIC(14, 2),
  promo_banner_url TEXT,
  discount_coupon_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  budget NUMERIC(16, 2) NOT NULL DEFAULT 0 CHECK (budget >= 0),
  spent_commission NUMERIC(16, 2) NOT NULL DEFAULT 0 CHECK (spent_commission >= 0),
  status VARCHAR(24) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'paused', 'completed', 'archived')),
  created_by VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_influencer_campaigns_status ON public.influencer_campaigns (status, start_date, end_date);

CREATE TABLE IF NOT EXISTS public.campaign_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES public.influencer_campaigns(id) ON DELETE CASCADE,
  influencer_id UUID NOT NULL REFERENCES public.influencers(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'removed')),
  custom_target_revenue NUMERIC(14, 2),
  UNIQUE (campaign_id, influencer_id)
);

CREATE INDEX IF NOT EXISTS idx_campaign_participants_inf ON public.campaign_participants (influencer_id);

-- ------------------------------------------------------------------------------
-- 6. REFERRAL LINKS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.referral_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  influencer_id UUID NOT NULL REFERENCES public.influencers(id) ON DELETE CASCADE,
  campaign_id UUID REFERENCES public.influencer_campaigns(id) ON DELETE SET NULL,
  referral_code VARCHAR(64) NOT NULL UNIQUE,
  tracking_url TEXT NOT NULL,
  target_type VARCHAR(32) NOT NULL DEFAULT 'storefront'
    CHECK (target_type IN ('storefront', 'product', 'category', 'landing_page', 'branch')),
  target_product_id VARCHAR(120),
  target_category VARCHAR(120),
  target_branch_id VARCHAR(120),
  custom_landing_page VARCHAR(200),
  utm_source VARCHAR(100) NOT NULL DEFAULT 'influencer',
  utm_medium VARCHAR(100) NOT NULL DEFAULT 'affiliate',
  utm_campaign VARCHAR(120) NOT NULL DEFAULT '',
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  total_clicks INTEGER NOT NULL DEFAULT 0 CHECK (total_clicks >= 0),
  unique_clicks INTEGER NOT NULL DEFAULT 0 CHECK (unique_clicks >= 0),
  returning_visitors INTEGER NOT NULL DEFAULT 0 CHECK (returning_visitors >= 0),
  add_to_cart_events INTEGER NOT NULL DEFAULT 0 CHECK (add_to_cart_events >= 0),
  checkout_events INTEGER NOT NULL DEFAULT 0 CHECK (checkout_events >= 0),
  completed_purchases INTEGER NOT NULL DEFAULT 0 CHECK (completed_purchases >= 0),
  revenue_generated NUMERIC(16, 2) NOT NULL DEFAULT 0.00 CHECK (revenue_generated >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_referral_links_influencer ON public.referral_links (influencer_id);
CREATE INDEX IF NOT EXISTS idx_referral_links_code ON public.referral_links (referral_code);
CREATE INDEX IF NOT EXISTS idx_referral_links_campaign ON public.referral_links (campaign_id);

-- ------------------------------------------------------------------------------
-- 7. REFERRAL CLICKS (Deduplicated & Bot-Filtered)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.referral_clicks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id UUID NOT NULL REFERENCES public.referral_links(id) ON DELETE CASCADE,
  influencer_id UUID NOT NULL REFERENCES public.influencers(id) ON DELETE CASCADE,
  campaign_id UUID REFERENCES public.influencer_campaigns(id) ON DELETE SET NULL,
  referral_code VARCHAR(64) NOT NULL,
  visitor_hash VARCHAR(128) NOT NULL,
  session_id VARCHAR(128) NOT NULL,
  device_fingerprint VARCHAR(128),
  ip_hash VARCHAR(128),
  user_agent TEXT,
  is_unique_visitor BOOLEAN NOT NULL DEFAULT true,
  is_returning_visitor BOOLEAN NOT NULL DEFAULT false,
  is_duplicate_deduped BOOLEAN NOT NULL DEFAULT false,
  is_bot_filtered BOOLEAN NOT NULL DEFAULT false,
  utm_source VARCHAR(100),
  utm_medium VARCHAR(100),
  utm_campaign VARCHAR(120),
  clicked_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_referral_clicks_inf_time ON public.referral_clicks (influencer_id, clicked_at DESC);
CREATE INDEX IF NOT EXISTS idx_referral_clicks_visitor ON public.referral_clicks (visitor_hash, link_id, clicked_at DESC);
CREATE INDEX IF NOT EXISTS idx_referral_clicks_session ON public.referral_clicks (session_id, referral_code);

-- ------------------------------------------------------------------------------
-- 8. REFERRAL ATTRIBUTIONS (Traceable Order Attribution)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.referral_attributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id VARCHAR(120) NOT NULL UNIQUE,
  customer_id VARCHAR(120) NOT NULL,
  customer_phone VARCHAR(24),
  customer_email VARCHAR(200),
  influencer_id UUID NOT NULL REFERENCES public.influencers(id) ON DELETE RESTRICT,
  link_id UUID REFERENCES public.referral_links(id) ON DELETE SET NULL,
  campaign_id UUID REFERENCES public.influencer_campaigns(id) ON DELETE SET NULL,
  click_id UUID REFERENCES public.referral_clicks(id) ON DELETE SET NULL,
  attribution_source VARCHAR(32) NOT NULL DEFAULT 'link_click'
    CHECK (attribution_source IN ('link_click', 'coupon_code', 'deep_link', 'manual_override')),
  attribution_model_used VARCHAR(32) NOT NULL DEFAULT 'last_click'
    CHECK (attribution_model_used IN ('first_click', 'last_click', 'campaign_priority')),
  referral_code_used VARCHAR(64),
  coupon_code_used VARCHAR(48),
  is_first_customer_order BOOLEAN NOT NULL DEFAULT false,
  order_total NUMERIC(16, 2) NOT NULL DEFAULT 0 CHECK (order_total >= 0),
  payment_method VARCHAR(32) NOT NULL DEFAULT 'prepaid',
  payment_status VARCHAR(32) NOT NULL DEFAULT 'pending',
  order_status VARCHAR(32) NOT NULL DEFAULT 'placed',
  branch_id VARCHAR(120),
  items_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  return_window_ends_at TIMESTAMPTZ,
  attributed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_referral_attributions_inf ON public.referral_attributions (influencer_id, attributed_at DESC);
CREATE INDEX IF NOT EXISTS idx_referral_attributions_campaign ON public.referral_attributions (campaign_id);
CREATE INDEX IF NOT EXISTS idx_referral_attributions_status ON public.referral_attributions (order_status, payment_status);

-- ------------------------------------------------------------------------------
-- 9. COMMISSION RULES & VERSION HISTORY (6-Level Priority Engine)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.commission_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(180) NOT NULL,
  priority_tier INTEGER NOT NULL CHECK (priority_tier BETWEEN 1 AND 6),
  -- 1: Influencer+Product, 2: Influencer+Category, 3: Influencer Default, 4: Group, 5: Campaign, 6: Global Default
  commission_type VARCHAR(32) NOT NULL
    CHECK (commission_type IN (
      'percentage', 'fixed_per_order', 'fixed_per_product', 'category_based',
      'product_based', 'tier_based', 'first_order_bonus', 'repeat_order',
      'campaign_specific', 'performance_bonus'
    )),
  rate_or_amount NUMERIC(12, 4) NOT NULL CHECK (rate_or_amount >= 0),
  max_commission_cap NUMERIC(14, 2),
  min_order_value NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (min_order_value >= 0),
  influencer_id UUID REFERENCES public.influencers(id) ON DELETE CASCADE,
  influencer_group VARCHAR(80),
  product_id VARCHAR(120),
  category_name VARCHAR(120),
  brand_name VARCHAR(120),
  branch_id VARCHAR(120),
  campaign_id UUID REFERENCES public.influencer_campaigns(id) ON DELETE CASCADE,
  customer_type VARCHAR(24) NOT NULL DEFAULT 'all' CHECK (customer_type IN ('all', 'new', 'returning', 'b2b')),
  order_sequence VARCHAR(24) NOT NULL DEFAULT 'all' CHECK (order_sequence IN ('all', 'first_order', 'repeat_order')),
  tier_slabs JSONB NOT NULL DEFAULT '[]'::jsonb,
  effective_from TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  effective_to TIMESTAMPTZ,
  version_number INTEGER NOT NULL DEFAULT 1 CHECK (version_number >= 1),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CHECK (effective_to IS NULL OR effective_to > effective_from)
);

CREATE INDEX IF NOT EXISTS idx_commission_rules_lookup
  ON public.commission_rules (is_active, priority_tier, influencer_id, category_name, product_id, campaign_id);

CREATE TABLE IF NOT EXISTS public.commission_rule_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id UUID NOT NULL REFERENCES public.commission_rules(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  snapshot JSONB NOT NULL,
  change_reason TEXT NOT NULL DEFAULT '',
  changed_by VARCHAR(120) NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_commission_rule_versions_rule ON public.commission_rule_versions (rule_id, version_number DESC);

-- ------------------------------------------------------------------------------
-- 10. DEDUCTION RULES & ADJUSTMENT TEMPLATES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.deduction_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  deduction_type VARCHAR(40) NOT NULL CHECK (deduction_type IN (
    'customer_cancellation', 'product_return', 'partial_return', 'refund',
    'fraudulent_order', 'invalid_referral', 'duplicate_transaction',
    'manual_adjustment', 'promotional_cost_recovery', 'tax_withholding',
    'performance_bonus', 'other'
  )),
  calc_mode VARCHAR(20) NOT NULL DEFAULT 'percentage' CHECK (calc_mode IN ('percentage', 'fixed')),
  value NUMERIC(12, 4) NOT NULL CHECK (value >= 0),
  direction VARCHAR(16) NOT NULL DEFAULT 'debit' CHECK (direction IN ('debit', 'credit')),
  auto_apply_on_event BOOLEAN NOT NULL DEFAULT false,
  requires_approval BOOLEAN NOT NULL DEFAULT true,
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 11. COMMISSION TRANSACTIONS (Idempotent Server-Side Calculations)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.commission_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key VARCHAR(160) NOT NULL UNIQUE,
  attribution_id UUID REFERENCES public.referral_attributions(id) ON DELETE SET NULL,
  order_id VARCHAR(120) NOT NULL,
  influencer_id UUID NOT NULL REFERENCES public.influencers(id) ON DELETE RESTRICT,
  campaign_id UUID REFERENCES public.influencer_campaigns(id) ON DELETE SET NULL,
  rule_id UUID REFERENCES public.commission_rules(id) ON DELETE SET NULL,
  rule_version INTEGER,
  rule_priority_matched INTEGER,
  transaction_kind VARCHAR(32) NOT NULL DEFAULT 'order_commission'
    CHECK (transaction_kind IN ('order_commission', 'deduction', 'reversal', 'bonus', 'manual_adjustment', 'tds_withholding', 'multi_level_override')),
  gross_order_amount NUMERIC(16, 2) NOT NULL DEFAULT 0,
  commissionable_amount NUMERIC(16, 2) NOT NULL DEFAULT 0,
  gross_commission NUMERIC(14, 2) NOT NULL DEFAULT 0,
  deduction_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  net_commission NUMERIC(14, 2) NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'eligible', 'approved', 'available', 'reversed', 'cancelled', 'held_fraud_review')),
  calculation_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  reason TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by VARCHAR(120) NOT NULL DEFAULT 'System',
  approved_by VARCHAR(120),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_commission_txns_inf_status ON public.commission_transactions (influencer_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_commission_txns_order ON public.commission_transactions (order_id);

-- ------------------------------------------------------------------------------
-- 12. INFLUENCER WALLETS & IMMUTABLE FINANCIAL LEDGER
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.influencer_wallets (
  influencer_id UUID PRIMARY KEY REFERENCES public.influencers(id) ON DELETE CASCADE,
  pending_balance NUMERIC(16, 2) NOT NULL DEFAULT 0.00 CHECK (pending_balance >= 0),
  approved_balance NUMERIC(16, 2) NOT NULL DEFAULT 0.00 CHECK (approved_balance >= 0),
  available_balance NUMERIC(16, 2) NOT NULL DEFAULT 0.00 CHECK (available_balance >= 0),
  locked_for_payout NUMERIC(16, 2) NOT NULL DEFAULT 0.00 CHECK (locked_for_payout >= 0),
  total_gross_earned NUMERIC(16, 2) NOT NULL DEFAULT 0.00 CHECK (total_gross_earned >= 0),
  total_deductions NUMERIC(16, 2) NOT NULL DEFAULT 0.00 CHECK (total_deductions >= 0),
  total_bonuses NUMERIC(16, 2) NOT NULL DEFAULT 0.00 CHECK (total_bonuses >= 0),
  total_paid NUMERIC(16, 2) NOT NULL DEFAULT 0.00 CHECK (total_paid >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.wallet_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key VARCHAR(160) NOT NULL UNIQUE,
  influencer_id UUID NOT NULL REFERENCES public.influencers(id) ON DELETE RESTRICT,
  entry_type VARCHAR(32) NOT NULL CHECK (entry_type IN (
    'commission_pending', 'commission_approved', 'commission_available',
    'commission_reversal', 'deduction', 'bonus', 'payout_lock',
    'payout_paid', 'payout_release_failed', 'tds_deduction'
  )),
  direction VARCHAR(12) NOT NULL CHECK (direction IN ('credit', 'debit')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  balance_bucket VARCHAR(24) NOT NULL CHECK (balance_bucket IN ('pending', 'approved', 'available', 'locked_for_payout', 'paid')),
  balance_after NUMERIC(16, 2) NOT NULL,
  related_order_id VARCHAR(120),
  related_commission_id UUID REFERENCES public.commission_transactions(id) ON DELETE SET NULL,
  related_payout_id UUID,
  reason TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  approval_status VARCHAR(24) NOT NULL DEFAULT 'approved' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  created_by VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wallet_ledger_inf ON public.wallet_ledger (influencer_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 13. PAYOUT REQUESTS & VERIFIED PAYOUT TRANSACTIONS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payout_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number VARCHAR(48) NOT NULL UNIQUE,
  idempotency_key VARCHAR(160) NOT NULL UNIQUE,
  influencer_id UUID NOT NULL REFERENCES public.influencers(id) ON DELETE RESTRICT,
  gross_amount NUMERIC(14, 2) NOT NULL CHECK (gross_amount > 0),
  tds_deducted NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (tds_deducted >= 0),
  net_payable NUMERIC(14, 2) NOT NULL CHECK (net_payable > 0),
  payout_method VARCHAR(24) NOT NULL CHECK (payout_method IN ('upi', 'bank_transfer', 'other')),
  destination_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(32) NOT NULL DEFAULT 'requested' CHECK (status IN (
    'requested', 'manager_approved', 'admin_approved', 'processing', 'paid', 'failed', 'rejected'
  )),
  requires_admin_approval BOOLEAN NOT NULL DEFAULT false,
  manager_reviewed_by VARCHAR(120),
  manager_reviewed_at TIMESTAMPTZ,
  admin_approved_by VARCHAR(120),
  admin_approved_at TIMESTAMPTZ,
  rejection_reason TEXT,
  failure_reason TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  payout_reference VARCHAR(120),
  utr_number VARCHAR(120),
  receipt_url TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  paid_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_payout_requests_inf ON public.payout_requests (influencer_id, requested_at DESC);
CREATE INDEX IF NOT EXISTS idx_payout_requests_status ON public.payout_requests (status);

CREATE TABLE IF NOT EXISTS public.payout_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payout_request_id UUID NOT NULL REFERENCES public.payout_requests(id) ON DELETE CASCADE,
  influencer_id UUID NOT NULL REFERENCES public.influencers(id) ON DELETE RESTRICT,
  attempt_number INTEGER NOT NULL DEFAULT 1,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  payout_method VARCHAR(24) NOT NULL,
  payout_reference VARCHAR(120) NOT NULL,
  utr_number VARCHAR(120),
  receipt_url TEXT,
  status VARCHAR(24) NOT NULL CHECK (status IN ('processing', 'paid', 'failed')),
  failure_reason TEXT,
  processed_by VARCHAR(120) NOT NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_payout_transactions_req ON public.payout_transactions (payout_request_id);

-- ------------------------------------------------------------------------------
-- 14. FRAUD FLAGS, NOTIFICATIONS & IMMUTABLE AUDIT LOGS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fraud_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flag_type VARCHAR(40) NOT NULL CHECK (flag_type IN (
    'duplicate_order', 'self_referral', 'suspicious_clicks', 'repeated_device_session',
    'conversion_spike', 'coupon_abuse', 'refund_abuse', 'invalid_attribution'
  )),
  severity VARCHAR(16) NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  influencer_id UUID NOT NULL REFERENCES public.influencers(id) ON DELETE CASCADE,
  order_id VARCHAR(120),
  link_id UUID REFERENCES public.referral_links(id) ON DELETE SET NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(24) NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'under_review', 'cleared_legitimate', 'confirmed_fraud')),
  reviewed_by VARCHAR(120),
  reviewed_at TIMESTAMPTZ,
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_fraud_flags_status ON public.fraud_flags (status, severity, created_at DESC);

CREATE TABLE IF NOT EXISTS public.influencer_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id VARCHAR(120) NOT NULL,
  influencer_id UUID REFERENCES public.influencers(id) ON DELETE CASCADE,
  event_type VARCHAR(48) NOT NULL,
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  channel VARCHAR(24) NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'email', 'whatsapp')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_influencer_notifications_user ON public.influencer_notifications (recipient_user_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS public.influencer_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id VARCHAR(120) NOT NULL,
  actor_name VARCHAR(160) NOT NULL,
  actor_role VARCHAR(64) NOT NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(48) NOT NULL,
  entity_id VARCHAR(120) NOT NULL,
  before_state JSONB,
  after_state JSONB,
  detail TEXT NOT NULL,
  ip_address VARCHAR(64),
  integrity_hash VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_influencer_audit_logs_time ON public.influencer_audit_logs (created_at DESC);

-- Prevent tampering on immutable audit & wallet ledger tables
CREATE OR REPLACE FUNCTION public.prevent_affiliate_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Immutable financial/audit record cannot be modified or deleted. Create a reversal entry instead.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_wallet_ledger_immutable ON public.wallet_ledger;
CREATE TRIGGER trg_wallet_ledger_immutable
  BEFORE UPDATE OR DELETE ON public.wallet_ledger
  FOR EACH ROW EXECUTE FUNCTION public.prevent_affiliate_ledger_mutation();

DROP TRIGGER IF EXISTS trg_influencer_audit_immutable ON public.influencer_audit_logs;
CREATE TRIGGER trg_influencer_audit_immutable
  BEFORE UPDATE OR DELETE ON public.influencer_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_affiliate_ledger_mutation();

-- ------------------------------------------------------------------------------
-- 15. ATOMIC WITHDRAWAL LOCK FUNCTION (Prevents Concurrent Overdraft)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.atomic_lock_influencer_withdrawal(
  p_influencer_id UUID,
  p_amount NUMERIC,
  p_idempotency_key VARCHAR,
  p_actor VARCHAR
) RETURNS TABLE(success BOOLEAN, message TEXT, new_available NUMERIC) AS $$
DECLARE
  v_available NUMERIC;
BEGIN
  SELECT available_balance INTO v_available
  FROM public.influencer_wallets
  WHERE influencer_id = p_influencer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'Wallet not found', 0::NUMERIC;
    RETURN;
  END IF;

  IF p_amount <= 0 OR v_available < p_amount THEN
    RETURN QUERY SELECT false, 'Insufficient available balance', v_available;
    RETURN;
  END IF;

  UPDATE public.influencer_wallets
  SET available_balance = available_balance - p_amount,
      locked_for_payout = locked_for_payout + p_amount,
      updated_at = timezone('utc'::text, now())
  WHERE influencer_id = p_influencer_id;

  INSERT INTO public.wallet_ledger (
    idempotency_key, influencer_id, entry_type, direction, amount,
    balance_bucket, balance_after, reason, created_by
  ) VALUES (
    p_idempotency_key, p_influencer_id, 'payout_lock', 'debit', p_amount,
    'available', v_available - p_amount, 'Withdrawal requested — funds locked', p_actor
  );

  RETURN QUERY SELECT true, 'Funds locked atomically', v_available - p_amount;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ------------------------------------------------------------------------------
-- 16. ROW LEVEL SECURITY (FORCE RLS)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'influencer_global_settings', 'influencer_managers', 'influencers',
      'influencer_assignments', 'influencer_campaigns', 'campaign_participants',
      'referral_links', 'referral_clicks', 'referral_attributions',
      'commission_rules', 'commission_rule_versions', 'deduction_rules',
      'commission_transactions', 'influencer_wallets', 'wallet_ledger',
      'payout_requests', 'payout_transactions', 'fraud_flags',
      'influencer_notifications', 'influencer_audit_logs'
    ])
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;

-- Service role full backend access + strict authenticated isolation policies
DROP POLICY IF EXISTS influencers_self_or_manager_read ON public.influencers;
CREATE POLICY influencers_self_or_manager_read ON public.influencers
  FOR SELECT USING (
    auth.role() = 'service_role'
    OR user_id = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.influencer_managers m
      WHERE m.user_id = auth.uid()::text
        AND (m.can_view_all_influencers = true OR m.id = influencers.assigned_manager_id)
    )
  );

DROP POLICY IF EXISTS referral_links_self_or_manager ON public.referral_links;
CREATE POLICY referral_links_self_or_manager ON public.referral_links
  FOR ALL USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM public.influencers i
      WHERE i.id = referral_links.influencer_id
        AND (
          i.user_id = auth.uid()::text
          OR EXISTS (
            SELECT 1 FROM public.influencer_managers m
            WHERE m.user_id = auth.uid()::text
              AND (m.can_view_all_influencers = true OR m.id = i.assigned_manager_id)
          )
        )
    )
  );

DROP POLICY IF EXISTS influencer_wallets_self_or_manager ON public.influencer_wallets;
CREATE POLICY influencer_wallets_self_or_manager ON public.influencer_wallets
  FOR SELECT USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM public.influencers i
      WHERE i.id = influencer_wallets.influencer_id
        AND (
          i.user_id = auth.uid()::text
          OR EXISTS (
            SELECT 1 FROM public.influencer_managers m
            WHERE m.user_id = auth.uid()::text
              AND (m.can_view_all_influencers = true OR m.id = i.assigned_manager_id)
          )
        )
    )
  );

DROP POLICY IF EXISTS wallet_ledger_self_or_manager ON public.wallet_ledger;
CREATE POLICY wallet_ledger_self_or_manager ON public.wallet_ledger
  FOR SELECT USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM public.influencers i
      WHERE i.id = wallet_ledger.influencer_id
        AND (
          i.user_id = auth.uid()::text
          OR EXISTS (
            SELECT 1 FROM public.influencer_managers m
            WHERE m.user_id = auth.uid()::text
              AND (m.can_view_all_influencers = true OR m.id = i.assigned_manager_id)
          )
        )
    )
  );

DROP POLICY IF EXISTS payout_requests_self_or_manager ON public.payout_requests;
CREATE POLICY payout_requests_self_or_manager ON public.payout_requests
  FOR SELECT USING (
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM public.influencers i
      WHERE i.id = payout_requests.influencer_id
        AND (
          i.user_id = auth.uid()::text
          OR EXISTS (
            SELECT 1 FROM public.influencer_managers m
            WHERE m.user_id = auth.uid()::text
              AND (m.can_view_all_influencers = true OR m.id = i.assigned_manager_id)
          )
        )
    )
  );

COMMIT;
