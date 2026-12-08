-- ==============================================================================
-- Migration: 20261206000000_upi_payment_intents.sql
-- Description: Direct UPI App Payment Intents & Manual Bank Verification Ledger
-- Target: Supabase (PostgreSQL 15+)
-- Strategy: Additive, backward-compatible, deny-by-default RLS, exact-amount lock
-- ==============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id VARCHAR(80) PRIMARY KEY,
  order_id VARCHAR(80) NOT NULL,
  customer_id VARCHAR(120),
  customer_name VARCHAR(150),
  customer_phone VARCHAR(32),
  payment_method VARCHAR(32) NOT NULL DEFAULT 'upi_intent'
    CHECK (payment_method IN ('upi_intent', 'upi_qr', 'partial_upi_intent')),
  merchant_vpa VARCHAR(160) NOT NULL,
  merchant_name VARCHAR(160) NOT NULL,
  expected_amount NUMERIC(12, 2) NOT NULL CHECK (expected_amount > 0 AND expected_amount <= 200000),
  bank_verified_amount NUMERIC(12, 2) CHECK (bank_verified_amount IS NULL OR bank_verified_amount > 0),
  currency VARCHAR(8) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  txn_ref VARCHAR(64) NOT NULL UNIQUE,
  utr_number VARCHAR(32),
  upi_app_selected VARCHAR(48),
  customer_outcome VARCHAR(32),
  proof_screenshot_url TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'utr_submitted', 'verified_paid', 'rejected', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  utr_submitted_at TIMESTAMPTZ,
  verified_by VARCHAR(150),
  verified_at TIMESTAMPTZ,
  verification_note TEXT,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  -- Critical Integrity Guard: Never allow verified_paid unless exact bank-credited amount equals locked expected_amount
  CONSTRAINT chk_payment_verified_exact_amount CHECK (
    status <> 'verified_paid'
    OR (bank_verified_amount IS NOT NULL AND bank_verified_amount = expected_amount)
  )
);

-- Enforce globally unique UTR numbers across all non-rejected transactions
CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_transactions_unique_utr
  ON public.payment_transactions (upper(utr_number))
  WHERE utr_number IS NOT NULL AND status <> 'rejected';

CREATE INDEX IF NOT EXISTS idx_payment_transactions_order_id
  ON public.payment_transactions (order_id);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_status_created
  ON public.payment_transactions (status, created_at DESC);

-- Enable & Force Row Level Security (Deny-by-Default)
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions FORCE ROW LEVEL SECURITY;

-- Authorized Finance / Order Admins can read all payment transactions
DROP POLICY IF EXISTS "payment_transactions_select_authorized" ON public.payment_transactions;
CREATE POLICY "payment_transactions_select_authorized"
  ON public.payment_transactions
  FOR SELECT
  TO authenticated
  USING (
    customer_id = auth.uid()::text
    OR public.rbac_has_permission('finance', 'view')
    OR public.rbac_has_permission('orders', 'view')
  );

-- Only authorized Finance / Order approvers (or backend service_role) can update verification status
DROP POLICY IF EXISTS "payment_transactions_verify_authorized" ON public.payment_transactions;
CREATE POLICY "payment_transactions_verify_authorized"
  ON public.payment_transactions
  FOR UPDATE
  TO authenticated
  USING (
    public.rbac_has_permission('finance', 'approve')
    OR public.rbac_has_permission('orders', 'approve')
  )
  WITH CHECK (
    public.rbac_has_permission('finance', 'approve')
    OR public.rbac_has_permission('orders', 'approve')
  );

-- No client-side direct deletion of financial payment transactions
DROP POLICY IF EXISTS "payment_transactions_insert_server_only" ON public.payment_transactions;
CREATE POLICY "payment_transactions_insert_server_only"
  ON public.payment_transactions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.rbac_is_super_admin()
  );

COMMIT;

-- ==============================================================================
-- ROLLBACK PLAN (Run manually ONLY if reverting this migration)
-- ==============================================================================
-- BEGIN;
--   DROP POLICY IF EXISTS "payment_transactions_insert_server_only" ON public.payment_transactions;
--   DROP POLICY IF EXISTS "payment_transactions_verify_authorized" ON public.payment_transactions;
--   DROP POLICY IF EXISTS "payment_transactions_select_authorized" ON public.payment_transactions;
--   DROP TABLE IF EXISTS public.payment_transactions;
-- COMMIT;
