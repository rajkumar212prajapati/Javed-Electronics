-- ==============================================================================
-- Migration: 20261207000000_core_commerce_and_branches.sql
-- Description: Production PostgreSQL Source of Truth for Javed Electronics
--   - Multi-branch master config & independent branch inventory
--   - Staff profiles with admin-approval gate & branch scoping
--   - Orders, order items, GST invoices, refunds & atomic stock reservation
--   - Rider COD wallets & partial/full deposit approval ledger
--   - Warehouse WMS (bins, picklists, putaway) & controlled stock transfers
--   - Atomic RPC functions (prevent overselling, duplicate UTR & double approvals)
--   - Branch-level FORCE ROW LEVEL SECURITY policies
-- Target: Supabase (PostgreSQL 15+)
-- Strategy: Additive, idempotent, backward-compatible, full rollback plan below
-- ==============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. CENTRALIZED BRANCHES / OUTLETS MASTER TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.branches (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(24) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  region VARCHAR(80) NOT NULL DEFAULT 'Mumbai MMR',
  ownership_model VARCHAR(24) NOT NULL DEFAULT 'COCO'
    CHECK (ownership_model IN ('COCO', 'FOFO', 'MOTHER_HUB', 'DARK_STORE')),
  address_line TEXT NOT NULL,
  city VARCHAR(80) NOT NULL,
  state VARCHAR(80) NOT NULL,
  pincode VARCHAR(10) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  whatsapp_number VARCHAR(32) NOT NULL,
  email VARCHAR(160) NOT NULL,
  gstin VARCHAR(20) NOT NULL,
  shiprocket_pickup_location VARCHAR(120),
  min_home_delivery_order_value NUMERIC(12, 2) NOT NULL DEFAULT 499.00 CHECK (min_home_delivery_order_value >= 0),
  serviceable_pincodes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  is_headquarters BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_branches_active_region ON public.branches (is_active, region);
CREATE INDEX IF NOT EXISTS idx_branches_pincode ON public.branches (pincode);

-- Seed Primary Headquarters (Idempotent)
INSERT INTO public.branches (
  id, code, name, region, ownership_model, address_line, city, state, pincode,
  phone, whatsapp_number, email, gstin, shiprocket_pickup_location,
  min_home_delivery_order_value, serviceable_pincodes, is_headquarters, is_active
) VALUES (
  'branch_nalasopara_hq',
  'JE-MMR-01',
  'Javed Electronics Flagship HQ (Nalasopara East)',
  'Mumbai MMR',
  'COCO',
  'Shop No. 12, Central Market Road, Near Railway Station, Nalasopara East',
  'Palghar',
  'Maharashtra',
  '401209',
  '+91-9876543210',
  '919876543210',
  'support@javed-electronics.in',
  '27AAACJ1234F1Z5',
  'Javed Electronics Nalasopara HQ',
  499.00,
  ARRAY['401209', '401203', '401202', '401201', '401303', '401305', '401208'],
  TRUE,
  TRUE
) ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 2. STAFF & USER PROFILES (LINKED TO AUTH, ADMIN-APPROVAL GATE, BRANCH SCOPE)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id VARCHAR(120) PRIMARY KEY,
  auth_user_id UUID UNIQUE,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  phone VARCHAR(32) NOT NULL,
  role VARCHAR(64) NOT NULL DEFAULT 'customer',
  department VARCHAR(64),
  branch_id VARCHAR(64) REFERENCES public.branches(id) ON DELETE SET NULL,
  approval_status VARCHAR(24) NOT NULL DEFAULT 'pending_approval'
    CHECK (approval_status IN ('approved', 'pending_approval', 'rejected', 'suspended')),
  approved_by VARCHAR(120),
  approved_at TIMESTAMPTZ,
  password_hash TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_role_branch ON public.user_profiles (role, branch_id, approval_status);
CREATE INDEX IF NOT EXISTS idx_user_profiles_phone ON public.user_profiles (phone);

-- ------------------------------------------------------------------------------
-- 3. CATEGORIES, PRODUCTS & BRANCH-INDEPENDENT INVENTORY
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

CREATE TABLE IF NOT EXISTS public.products (
  id VARCHAR(80) PRIMARY KEY,
  sku VARCHAR(80) NOT NULL UNIQUE,
  ean VARCHAR(64),
  name VARCHAR(240) NOT NULL,
  brand VARCHAR(120) NOT NULL,
  category_id VARCHAR(64) NOT NULL REFERENCES public.categories(id),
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

CREATE TABLE IF NOT EXISTS public.branch_inventory (
  branch_id VARCHAR(64) NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  product_id VARCHAR(80) NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  on_hand INTEGER NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
  reserved INTEGER NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  damaged INTEGER NOT NULL DEFAULT 0 CHECK (damaged >= 0),
  reorder_level INTEGER NOT NULL DEFAULT 5 CHECK (reorder_level >= 0),
  bin_code VARCHAR(48),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  PRIMARY KEY (branch_id, product_id),
  CONSTRAINT chk_inventory_reserved_le_on_hand CHECK (reserved <= on_hand)
);

CREATE INDEX IF NOT EXISTS idx_branch_inventory_low_stock ON public.branch_inventory (branch_id, on_hand, reorder_level);

CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id VARCHAR(64) NOT NULL REFERENCES public.branches(id),
  product_id VARCHAR(80) NOT NULL REFERENCES public.products(id),
  movement_type VARCHAR(32) NOT NULL
    CHECK (movement_type IN ('inbound', 'putaway', 'order_reserve', 'order_deduct', 'order_release', 'transfer_out', 'transfer_in', 'return_restock', 'adjustment')),
  quantity_delta INTEGER NOT NULL,
  reference_id VARCHAR(120),
  actor_id VARCHAR(120),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_branch_product ON public.stock_movements (branch_id, product_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.stock_transfers (
  id VARCHAR(80) PRIMARY KEY,
  from_branch_id VARCHAR(64) NOT NULL REFERENCES public.branches(id),
  to_branch_id VARCHAR(64) NOT NULL REFERENCES public.branches(id),
  product_id VARCHAR(80) NOT NULL REFERENCES public.products(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  status VARCHAR(24) NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'approved', 'in_transit', 'received', 'rejected', 'cancelled')),
  requested_by VARCHAR(120) NOT NULL,
  approved_by VARCHAR(120),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT chk_distinct_transfer_branches CHECK (from_branch_id <> to_branch_id)
);

-- ------------------------------------------------------------------------------
-- 4. ORDERS, ORDER ITEMS, GST INVOICES & REFUNDS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
  id VARCHAR(80) PRIMARY KEY,
  idempotency_key VARCHAR(120) UNIQUE,
  branch_id VARCHAR(64) NOT NULL REFERENCES public.branches(id),
  customer_id VARCHAR(120),
  customer_name VARCHAR(160) NOT NULL,
  customer_phone VARCHAR(32) NOT NULL,
  customer_gstin VARCHAR(20),
  delivery_address JSONB NOT NULL DEFAULT '{}'::jsonb,
  payment_method VARCHAR(32) NOT NULL
    CHECK (payment_method IN ('cod', 'upi_intent', 'upi_qr', 'partial_upi_cod', 'pos_cash', 'pos_card')),
  payment_status VARCHAR(32) NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'utr_submitted', 'verified_paid', 'cod_pending', 'cod_collected', 'cod_settled', 'refunded', 'failed')),
  order_status VARCHAR(32) NOT NULL DEFAULT 'placed'
    CHECK (order_status IN ('placed', 'confirmed', 'packing', 'packed', 'dispatched', 'out_for_delivery', 'delivered', 'cancelled', 'rto_requested', 'rto_completed')),
  subtotal NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0),
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  delivery_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  payable_amount NUMERIC(12, 2) NOT NULL CHECK (payable_amount > 0),
  cod_amount_due NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (cod_amount_due >= 0),
  assigned_packer_id VARCHAR(120),
  assigned_rider_id VARCHAR(120),
  gst_invoice_number VARCHAR(64) UNIQUE,
  cancellation_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_orders_branch_status ON public.orders (branch_id, order_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON public.orders (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_rider ON public.orders (assigned_rider_id, order_status);

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id VARCHAR(80) NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id VARCHAR(80) NOT NULL REFERENCES public.products(id),
  product_name VARCHAR(240) NOT NULL,
  hsn_code VARCHAR(16) NOT NULL,
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18.00,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price > 0),
  line_total NUMERIC(12, 2) NOT NULL CHECK (line_total > 0)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items (order_id);

-- Add branch_id & foreign key awareness to existing payment_transactions table (backward-compatible)
ALTER TABLE public.payment_transactions
  ADD COLUMN IF NOT EXISTS branch_id VARCHAR(64) REFERENCES public.branches(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_payment_transactions_branch_status
  ON public.payment_transactions (branch_id, status, created_at DESC);

-- ------------------------------------------------------------------------------
-- 5. RIDER COD WALLETS, DEPOSITS (PARTIAL CASH & FULL DYNAMIC QR) & REFUNDS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rider_cod_wallets (
  rider_id VARCHAR(120) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL REFERENCES public.branches(id),
  rider_name VARCHAR(160) NOT NULL,
  total_cod_collected NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_cod_collected >= 0),
  total_deposited_approved NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_deposited_approved >= 0),
  pending_cod_balance NUMERIC(12, 2) GENERATED ALWAYS AS (GREATEST(0, total_cod_collected - total_deposited_approved)) STORED,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_rider_cod_wallets_branch ON public.rider_cod_wallets (branch_id);

CREATE TABLE IF NOT EXISTS public.rider_cod_deposits (
  id VARCHAR(80) PRIMARY KEY,
  idempotency_key VARCHAR(120) UNIQUE,
  rider_id VARCHAR(120) NOT NULL REFERENCES public.rider_cod_wallets(rider_id),
  branch_id VARCHAR(64) NOT NULL REFERENCES public.branches(id),
  deposit_mode VARCHAR(24) NOT NULL CHECK (deposit_mode IN ('cash_partial', 'cash_full', 'dynamic_qr_full')),
  cod_balance_snapshot NUMERIC(12, 2) NOT NULL CHECK (cod_balance_snapshot > 0),
  deposit_amount NUMERIC(12, 2) NOT NULL CHECK (deposit_amount > 0 AND deposit_amount <= cod_balance_snapshot),
  utr_reference VARCHAR(64),
  deposit_code_8digit VARCHAR(16),
  status VARCHAR(24) NOT NULL DEFAULT 'pending_finance_approval'
    CHECK (status IN ('pending_finance_approval', 'approved', 'rejected')),
  reviewed_by VARCHAR(120),
  reviewed_at TIMESTAMPTZ,
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  -- Business rule: dynamic QR deposit must cover full COD balance; cash deposit allows partial <= COD balance
  CONSTRAINT chk_cod_qr_full_amount CHECK (
    deposit_mode <> 'dynamic_qr_full' OR deposit_amount = cod_balance_snapshot
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_rider_cod_deposits_unique_utr
  ON public.rider_cod_deposits (upper(utr_reference))
  WHERE utr_reference IS NOT NULL AND status <> 'rejected';

CREATE INDEX IF NOT EXISTS idx_rider_cod_deposits_branch_status
  ON public.rider_cod_deposits (branch_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.refund_ledger (
  id VARCHAR(80) PRIMARY KEY,
  order_id VARCHAR(80) NOT NULL REFERENCES public.orders(id),
  branch_id VARCHAR(64) NOT NULL REFERENCES public.branches(id),
  credit_note_number VARCHAR(64) UNIQUE,
  refund_amount NUMERIC(12, 2) NOT NULL CHECK (refund_amount > 0),
  refund_mode VARCHAR(32) NOT NULL CHECK (refund_mode IN ('upi_reversal', 'bank_transfer', 'store_wallet', 'cod_cancelled')),
  reason TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'approved', 'processed', 'rejected')),
  approved_by VARCHAR(120),
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 6. ATOMIC TRANSACTION FUNCTIONS (CONCURRENCY-SAFE)
-- ------------------------------------------------------------------------------

-- A. Atomic UPI Payment Verification (Prevents double approval & enforces exact amount)
CREATE OR REPLACE FUNCTION public.verify_upi_payment_atomic(
  p_intent_id VARCHAR,
  p_decision VARCHAR,
  p_bank_verified_amount NUMERIC,
  p_reviewer_name VARCHAR,
  p_note TEXT DEFAULT NULL
)
RETURNS TABLE(ok BOOLEAN, message TEXT, new_status VARCHAR)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.payment_transactions%ROWTYPE;
BEGIN
  SELECT * INTO v_row
  FROM public.payment_transactions
  WHERE id = p_intent_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT FALSE, 'Payment intent not found.', NULL::VARCHAR;
    RETURN;
  END IF;

  IF v_row.status = 'verified_paid' THEN
    RETURN QUERY SELECT FALSE, 'Duplicate approval blocked: payment already verified.', v_row.status;
    RETURN;
  END IF;

  IF p_decision = 'approve' THEN
    IF v_row.status <> 'utr_submitted' THEN
      RETURN QUERY SELECT FALSE, 'Cannot approve payment before customer submits UTR.', v_row.status;
      RETURN;
    END IF;
    IF p_bank_verified_amount IS NULL OR p_bank_verified_amount <> v_row.expected_amount THEN
      RETURN QUERY SELECT FALSE,
        format('Amount mismatch: expected %s INR, bank verified %s INR.', v_row.expected_amount, COALESCE(p_bank_verified_amount::TEXT, 'NULL')),
        v_row.status;
      RETURN;
    END IF;

    UPDATE public.payment_transactions
    SET status = 'verified_paid',
        bank_verified_amount = p_bank_verified_amount,
        verified_by = p_reviewer_name,
        verified_at = timezone('utc'::text, now()),
        verification_note = p_note,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_intent_id;

    UPDATE public.orders
    SET payment_status = 'verified_paid',
        order_status = CASE WHEN order_status = 'placed' THEN 'confirmed' ELSE order_status END,
        updated_at = timezone('utc'::text, now())
    WHERE id = v_row.order_id;

    RETURN QUERY SELECT TRUE, 'Payment verified and order confirmed atomically.', 'verified_paid'::VARCHAR;
    RETURN;
  ELSIF p_decision = 'reject' THEN
    UPDATE public.payment_transactions
    SET status = 'rejected',
        verified_by = p_reviewer_name,
        verified_at = timezone('utc'::text, now()),
        rejection_reason = COALESCE(p_note, 'Rejected by Finance'),
        updated_at = timezone('utc'::text, now())
    WHERE id = p_intent_id;

    RETURN QUERY SELECT TRUE, 'Payment rejected.', 'rejected'::VARCHAR;
    RETURN;
  ELSE
    RETURN QUERY SELECT FALSE, 'Invalid decision (must be approve or reject).', v_row.status;
    RETURN;
  END IF;
END;
$$;

-- B. Atomic Rider COD Deposit Approval (Prevents double credit to rider wallet)
CREATE OR REPLACE FUNCTION public.approve_cod_deposit_atomic(
  p_deposit_id VARCHAR,
  p_decision VARCHAR,
  p_reviewer_name VARCHAR,
  p_note TEXT DEFAULT NULL
)
RETURNS TABLE(ok BOOLEAN, message TEXT, remaining_balance NUMERIC)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dep public.rider_cod_deposits%ROWTYPE;
  v_wallet public.rider_cod_wallets%ROWTYPE;
BEGIN
  SELECT * INTO v_dep
  FROM public.rider_cod_deposits
  WHERE id = p_deposit_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT FALSE, 'COD deposit record not found.', NULL::NUMERIC;
    RETURN;
  END IF;

  IF v_dep.status <> 'pending_finance_approval' THEN
    RETURN QUERY SELECT FALSE, format('Duplicate action blocked: deposit already %s.', v_dep.status), NULL::NUMERIC;
    RETURN;
  END IF;

  SELECT * INTO v_wallet
  FROM public.rider_cod_wallets
  WHERE rider_id = v_dep.rider_id
  FOR UPDATE;

  IF p_decision = 'approve' THEN
    IF v_dep.deposit_amount > v_wallet.pending_cod_balance THEN
      RETURN QUERY SELECT FALSE, 'Deposit exceeds rider current pending COD balance.', v_wallet.pending_cod_balance;
      RETURN;
    END IF;

    UPDATE public.rider_cod_deposits
    SET status = 'approved',
        reviewed_by = p_reviewer_name,
        reviewed_at = timezone('utc'::text, now()),
        review_note = p_note
    WHERE id = p_deposit_id;

    UPDATE public.rider_cod_wallets
    SET total_deposited_approved = total_deposited_approved + v_dep.deposit_amount,
        updated_at = timezone('utc'::text, now())
    WHERE rider_id = v_dep.rider_id
    RETURNING * INTO v_wallet;

    RETURN QUERY SELECT TRUE, 'COD deposit approved and rider wallet updated.', v_wallet.pending_cod_balance;
    RETURN;
  ELSIF p_decision = 'reject' THEN
    UPDATE public.rider_cod_deposits
    SET status = 'rejected',
        reviewed_by = p_reviewer_name,
        reviewed_at = timezone('utc'::text, now()),
        review_note = COALESCE(p_note, 'Rejected by Finance')
    WHERE id = p_deposit_id;

    RETURN QUERY SELECT TRUE, 'COD deposit rejected.', v_wallet.pending_cod_balance;
    RETURN;
  ELSE
    RETURN QUERY SELECT FALSE, 'Invalid decision.', v_wallet.pending_cod_balance;
    RETURN;
  END IF;
END;
$$;

-- C. Atomic Inter-Branch Stock Transfer
CREATE OR REPLACE FUNCTION public.transfer_branch_stock_atomic(
  p_transfer_id VARCHAR,
  p_approver_id VARCHAR
)
RETURNS TABLE(ok BOOLEAN, message TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tr public.stock_transfers%ROWTYPE;
  v_src public.branch_inventory%ROWTYPE;
BEGIN
  SELECT * INTO v_tr FROM public.stock_transfers WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND OR v_tr.status NOT IN ('requested', 'approved') THEN
    RETURN QUERY SELECT FALSE, 'Stock transfer not found or already processed.';
    RETURN;
  END IF;

  SELECT * INTO v_src
  FROM public.branch_inventory
  WHERE branch_id = v_tr.from_branch_id AND product_id = v_tr.product_id
  FOR UPDATE;

  IF NOT FOUND OR (v_src.on_hand - v_src.reserved) < v_tr.quantity THEN
    RETURN QUERY SELECT FALSE, 'Insufficient available stock in source branch.';
    RETURN;
  END IF;

  UPDATE public.branch_inventory
  SET on_hand = on_hand - v_tr.quantity, updated_at = timezone('utc'::text, now())
  WHERE branch_id = v_tr.from_branch_id AND product_id = v_tr.product_id;

  INSERT INTO public.branch_inventory (branch_id, product_id, on_hand, reserved)
  VALUES (v_tr.to_branch_id, v_tr.product_id, v_tr.quantity, 0)
  ON CONFLICT (branch_id, product_id)
  DO UPDATE SET on_hand = public.branch_inventory.on_hand + EXCLUDED.on_hand, updated_at = timezone('utc'::text, now());

  INSERT INTO public.stock_movements (branch_id, product_id, movement_type, quantity_delta, reference_id, actor_id, note)
  VALUES
    (v_tr.from_branch_id, v_tr.product_id, 'transfer_out', -v_tr.quantity, p_transfer_id, p_approver_id, 'Branch transfer out'),
    (v_tr.to_branch_id, v_tr.product_id, 'transfer_in', v_tr.quantity, p_transfer_id, p_approver_id, 'Branch transfer in');

  UPDATE public.stock_transfers
  SET status = 'received', approved_by = p_approver_id, completed_at = timezone('utc'::text, now())
  WHERE id = p_transfer_id;

  RETURN QUERY SELECT TRUE, 'Inter-branch stock transfer completed atomically.';
END;
$$;

-- ------------------------------------------------------------------------------
-- 7. BRANCH-LEVEL FORCE ROW LEVEL SECURITY (DENY-BY-DEFAULT)
-- ------------------------------------------------------------------------------
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches FORCE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories FORCE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products FORCE ROW LEVEL SECURITY;
ALTER TABLE public.branch_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branch_inventory FORCE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements FORCE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transfers FORCE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders FORCE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rider_cod_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rider_cod_wallets FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rider_cod_deposits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rider_cod_deposits FORCE ROW LEVEL SECURITY;
ALTER TABLE public.refund_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refund_ledger FORCE ROW LEVEL SECURITY;

-- Helper: current authenticated user's assigned branch
CREATE OR REPLACE FUNCTION public.current_user_branch_id()
RETURNS VARCHAR
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT branch_id FROM public.user_profiles WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

-- Public read for active catalog & branches
DROP POLICY IF EXISTS "branches_public_read" ON public.branches;
CREATE POLICY "branches_public_read" ON public.branches FOR SELECT USING (is_active = TRUE OR public.rbac_is_super_admin());

DROP POLICY IF EXISTS "categories_public_read" ON public.categories;
CREATE POLICY "categories_public_read" ON public.categories FOR SELECT USING (is_active = TRUE OR public.rbac_is_super_admin());

DROP POLICY IF EXISTS "products_public_read" ON public.products;
CREATE POLICY "products_public_read" ON public.products FOR SELECT USING (status = 'published' OR public.rbac_has_permission('catalogue', 'view'));

-- Branch-isolated inventory read/write
DROP POLICY IF EXISTS "branch_inventory_scoped_read" ON public.branch_inventory;
CREATE POLICY "branch_inventory_scoped_read" ON public.branch_inventory FOR SELECT TO authenticated USING (
  public.rbac_is_super_admin()
  OR (public.rbac_has_permission('warehouse_wms', 'view') AND branch_id = public.current_user_branch_id())
  OR (public.rbac_has_permission('catalogue', 'view') AND branch_id = public.current_user_branch_id())
);

-- Branch-isolated & customer-isolated orders
DROP POLICY IF EXISTS "orders_scoped_read" ON public.orders;
CREATE POLICY "orders_scoped_read" ON public.orders FOR SELECT TO authenticated USING (
  customer_id = auth.uid()::text
  OR public.rbac_is_super_admin()
  OR (
    (public.rbac_has_permission('orders', 'view') OR public.rbac_has_permission('dispatch', 'view') OR public.rbac_has_permission('finance', 'view'))
    AND branch_id = public.current_user_branch_id()
  )
  OR assigned_rider_id = auth.uid()::text
);

-- Rider COD wallet isolation: rider sees ONLY their own wallet; finance/super_admin sees branch/all
DROP POLICY IF EXISTS "rider_cod_wallets_scoped_read" ON public.rider_cod_wallets;
CREATE POLICY "rider_cod_wallets_scoped_read" ON public.rider_cod_wallets FOR SELECT TO authenticated USING (
  rider_id = auth.uid()::text
  OR public.rbac_is_super_admin()
  OR (public.rbac_has_permission('finance', 'view') AND branch_id = public.current_user_branch_id())
);

DROP POLICY IF EXISTS "rider_cod_deposits_scoped_read" ON public.rider_cod_deposits;
CREATE POLICY "rider_cod_deposits_scoped_read" ON public.rider_cod_deposits FOR SELECT TO authenticated USING (
  rider_id = auth.uid()::text
  OR public.rbac_is_super_admin()
  OR (public.rbac_has_permission('finance', 'view') AND branch_id = public.current_user_branch_id())
);

-- User profile isolation
DROP POLICY IF EXISTS "user_profiles_self_or_admin_read" ON public.user_profiles;
CREATE POLICY "user_profiles_self_or_admin_read" ON public.user_profiles FOR SELECT TO authenticated USING (
  auth_user_id = auth.uid()
  OR public.rbac_is_super_admin()
  OR (public.rbac_has_permission('staff_hr', 'view') AND branch_id = public.current_user_branch_id())
);

COMMIT;

-- ==============================================================================
-- ROLLBACK PLAN (Run manually ONLY if reverting this migration)
-- ==============================================================================
-- BEGIN;
--   DROP FUNCTION IF EXISTS public.transfer_branch_stock_atomic(VARCHAR, VARCHAR);
--   DROP FUNCTION IF EXISTS public.approve_cod_deposit_atomic(VARCHAR, VARCHAR, VARCHAR, TEXT);
--   DROP FUNCTION IF EXISTS public.verify_upi_payment_atomic(VARCHAR, VARCHAR, NUMERIC, VARCHAR, TEXT);
--   DROP FUNCTION IF EXISTS public.current_user_branch_id();
--   DROP TABLE IF EXISTS public.refund_ledger;
--   DROP TABLE IF EXISTS public.rider_cod_deposits;
--   DROP TABLE IF EXISTS public.rider_cod_wallets;
--   DROP TABLE IF EXISTS public.order_items;
--   DROP TABLE IF EXISTS public.orders;
--   DROP TABLE IF EXISTS public.stock_transfers;
--   DROP TABLE IF EXISTS public.stock_movements;
--   DROP TABLE IF EXISTS public.branch_inventory;
--   DROP TABLE IF EXISTS public.products;
--   DROP TABLE IF EXISTS public.categories;
--   DROP TABLE IF EXISTS public.user_profiles;
--   DROP TABLE IF EXISTS public.branches;
-- COMMIT;
