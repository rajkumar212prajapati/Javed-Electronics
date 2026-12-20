-- ==============================================================================
-- Migration: 20261217000000_enterprise_order_engine_rbac_security.sql
-- Description:
--   1. Enterprise 19-Role x 13-Action RBAC expansion (backward-compatible)
--   2. Complete Order Lifecycle State Machine (core + 14 exception states)
--   3. Hashed Delivery OTP with lockout/expiry, POD & COD reconciliation columns
--   4. FEFO Inventory Batches & Product Substitution Policies
--   5. Server-Verified Payment Ledger, Webhook Replay Protection, Refunds & Returns
--   6. Immutable Order Audit Events & Configurable SLA Escalation Engine
--   7. Atomic PostgreSQL Inventory Reservation Function & Hardened FORCE RLS
-- Strategy: Strictly additive, idempotent, preserves all production data.
-- ==============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. RBAC 13-ACTION & 19-ROLE ENTERPRISE EXPANSION (BACKWARD-COMPATIBLE)
-- ------------------------------------------------------------------------------
ALTER TABLE public.rbac_role_permissions
  DROP CONSTRAINT IF EXISTS rbac_role_permissions_action_check;

ALTER TABLE public.rbac_role_permissions
  ADD CONSTRAINT rbac_role_permissions_action_check CHECK (
    action IN (
      'view', 'create', 'edit', 'delete',
      'approve', 'reject', 'export', 'import',
      'assign', 'manage', 'publish', 'configure',
      'accept', 'process', 'cancel', 'refund', 'override'
    )
  );

ALTER TABLE public.rbac_temporary_grants
  DROP CONSTRAINT IF EXISTS rbac_temporary_grants_action_check;

ALTER TABLE public.rbac_temporary_grants
  ADD CONSTRAINT rbac_temporary_grants_action_check CHECK (
    action IN (
      'view', 'create', 'edit', 'delete',
      'approve', 'reject', 'export', 'import',
      'assign', 'manage', 'publish', 'configure',
      'accept', 'process', 'cancel', 'refund', 'override'
    )
  );

-- Seed missing enterprise roles without overwriting existing custom role configs
INSERT INTO public.rbac_roles (id, name, description, department, allowed_departments, is_system, is_active)
VALUES
  ('admin', 'Admin', 'Platform administrator with broad operational governance (cannot remove last Super Admin).', 'executive', ARRAY['executive','store','catalogue','warehouse','dispatch','marketing','service','hr','delivery'], true, true),
  ('order_management_team', 'Order Management Team', 'Centralized order monitoring, acceptance, re-routing, and customer escalation desk.', 'store', ARRAY['store','dispatch'], true, true),
  ('store_supervisor', 'Store Supervisor', 'Store floor supervisor authorized for packing exception overrides and counter handovers.', 'store', ARRAY['store'], true, true),
  ('store_packer', 'Store Packer', 'Store-scoped packing operator limited to assigned packing tasks and barcode verification.', 'store', ARRAY['store'], true, true),
  ('store_counter_staff', 'Store Counter Staff', 'Store counter staff managing handover verification, consolidation scans, and rider dispatch.', 'store', ARRAY['store'], true, true),
  ('warehouse_manager', 'Warehouse Manager', 'Warehouse manager scoped to assigned warehouse inventory, FEFO batches, and WMS operations.', 'warehouse', ARRAY['warehouse'], true, true),
  ('warehouse_operator', 'Warehouse Operator', 'Warehouse floor operator limited to assigned picklists, putaway, and packing scans.', 'warehouse', ARRAY['warehouse'], true, true),
  ('relay_manager', 'Relay Manager', 'Manages inter-store relay routing, relay rider allocation, and consolidation SLA tracking.', 'dispatch', ARRAY['dispatch','store'], true, true),
  ('relay_rider', 'Relay Rider', 'Dedicated store-to-store relay courier isolated strictly to assigned relay tasks.', 'delivery', ARRAY['delivery'], true, true),
  ('delivery_manager', 'Delivery Manager', 'Manages last-mile rider fleet, delivery assignments, and delivery SLA exceptions.', 'dispatch', ARRAY['dispatch','delivery'], true, true),
  ('final_delivery_rider', 'Final Delivery Rider', 'Last-mile delivery courier isolated strictly to assigned rider_pickup_ready customer orders.', 'delivery', ARRAY['delivery'], true, true),
  ('customer_support', 'Customer Support', 'Customer support agent handling order status lookup, support tickets, and cancellation requests.', 'marketing', ARRAY['marketing','store'], true, true)
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 2. LINK LEGACY ORDERS TO CENTRALIZED CUSTOMER ORDER GROUPS & FULFILMENT ORDERS
-- ------------------------------------------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS customer_group_id VARCHAR(80),
  ADD COLUMN IF NOT EXISTS fulfilment_order_id VARCHAR(80),
  ADD COLUMN IF NOT EXISTS payment_transaction_id VARCHAR(80);

CREATE INDEX IF NOT EXISTS idx_orders_customer_group_id
  ON public.orders (customer_group_id) WHERE customer_group_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_fulfilment_order_id
  ON public.orders (fulfilment_order_id) WHERE fulfilment_order_id IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 3. FULFILMENT ORDERS: COMPLETE STATE MACHINE, HASHED OTP, POD, COD & SLA
-- ------------------------------------------------------------------------------
ALTER TABLE public.fulfilment_orders
  ADD COLUMN IF NOT EXISTS final_delivery_id VARCHAR(80),
  ADD COLUMN IF NOT EXISTS payment_transaction_id VARCHAR(80),
  ADD COLUMN IF NOT EXISTS delivery_mode VARCHAR(24) NOT NULL DEFAULT 'delivery',
  ADD COLUMN IF NOT EXISTS order_type VARCHAR(24) NOT NULL DEFAULT 'b2c',
  ADD COLUMN IF NOT EXISTS city VARCHAR(80) NOT NULL DEFAULT 'Mumbai MMR',
  ADD COLUMN IF NOT EXISTS warehouse_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS delivery_otp_hash VARCHAR(128),
  ADD COLUMN IF NOT EXISTS delivery_otp_salt VARCHAR(64),
  ADD COLUMN IF NOT EXISTS delivery_otp_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivery_otp_attempts SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS delivery_otp_locked_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivery_otp_last_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pod_photo_url TEXT,
  ADD COLUMN IF NOT EXISTS pod_note TEXT,
  ADD COLUMN IF NOT EXISTS pod_captured_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cod_expected_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cod_collected_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cod_reconciled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS packing_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS packing_completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pickup_confirmed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sla_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS referral_code VARCHAR(64),
  ADD COLUMN IF NOT EXISTS affiliate_influencer_id VARCHAR(80);

CREATE UNIQUE INDEX IF NOT EXISTS idx_fulfilment_orders_final_delivery_id
  ON public.fulfilment_orders (final_delivery_id) WHERE final_delivery_id IS NOT NULL;

ALTER TABLE public.fulfilment_orders
  DROP CONSTRAINT IF EXISTS fulfilment_orders_workflow_status_check;

ALTER TABLE public.fulfilment_orders
  ADD CONSTRAINT fulfilment_orders_workflow_status_check CHECK (
    workflow_status IN (
      -- Core Lifecycle States
      'placed',
      'store_accepted',
      'packing_assigned',
      'packing_completed',
      'ready_at_counter',
      'counter_handover_confirmed',
      'rider_pickup_ready',
      'relay_in_transit',
      'consolidated_at_counter',
      'out_for_delivery',
      'delivered',
      -- Controlled Exception & Lifecycle States
      'payment_pending',
      'payment_failed',
      'allocation_failed',
      'stock_reserved',
      'packing_in_progress',
      'packing_exception',
      'collection_failed',
      'delivery_failed',
      'cancellation_requested',
      'cancelled',
      'refund_pending',
      'refunded',
      'return_requested',
      'returned'
    )
  );

-- ------------------------------------------------------------------------------
-- 4. FEFO INVENTORY BATCHES & PRODUCT SUBSTITUTION POLICIES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_inventory_batches (
  id VARCHAR(80) PRIMARY KEY,
  store_id VARCHAR(64) NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  product_id VARCHAR(80) NOT NULL,
  sku VARCHAR(80) NOT NULL,
  batch_code VARCHAR(64) NOT NULL,
  expiry_date DATE,
  on_hand INTEGER NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
  reserved INTEGER NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  substitution_allowed BOOLEAN NOT NULL DEFAULT FALSE,
  substitute_product_id VARCHAR(80),
  substitute_sku VARCHAR(80),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (store_id, product_id, batch_code)
);

CREATE INDEX IF NOT EXISTS idx_store_inventory_batches_fefo
  ON public.store_inventory_batches (store_id, product_id, expiry_date ASC NULLS LAST);

-- ------------------------------------------------------------------------------
-- 5. SERVER-VERIFIED PAYMENT LEDGER, WEBHOOKS, REFUNDS, CANCELLATIONS & RETURNS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id VARCHAR(80) PRIMARY KEY,
  idempotency_key VARCHAR(140) NOT NULL UNIQUE,
  customer_group_id VARCHAR(80) REFERENCES public.customer_order_groups(id) ON DELETE SET NULL,
  fulfilment_order_id VARCHAR(80) REFERENCES public.fulfilment_orders(id) ON DELETE SET NULL,
  customer_id VARCHAR(120) NOT NULL,
  provider VARCHAR(40) NOT NULL,
  payment_method VARCHAR(40) NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  currency VARCHAR(8) NOT NULL DEFAULT 'INR',
  gateway_order_id VARCHAR(120),
  gateway_payment_id VARCHAR(120),
  utr_number VARCHAR(64),
  verification_status VARCHAR(32) NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verifying', 'verified_paid', 'failed', 'expired', 'partially_refunded', 'refunded')),
  verified_by VARCHAR(120),
  verified_at TIMESTAMPTZ,
  status_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_group
  ON public.payment_transactions (customer_group_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider VARCHAR(40) NOT NULL,
  webhook_event_id VARCHAR(140) NOT NULL,
  payment_transaction_id VARCHAR(80) REFERENCES public.payment_transactions(id) ON DELETE SET NULL,
  signature_valid BOOLEAN NOT NULL DEFAULT FALSE,
  payload_hash VARCHAR(64) NOT NULL,
  processing_status VARCHAR(32) NOT NULL DEFAULT 'processed'
    CHECK (processing_status IN ('processed', 'duplicate_ignored', 'rejected_signature', 'failed')),
  received_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (provider, webhook_event_id)
);

CREATE TABLE IF NOT EXISTS public.order_cancellations (
  id VARCHAR(80) PRIMARY KEY,
  customer_group_id VARCHAR(80) NOT NULL REFERENCES public.customer_order_groups(id) ON DELETE CASCADE,
  fulfilment_order_id VARCHAR(80) NOT NULL REFERENCES public.fulfilment_orders(id) ON DELETE CASCADE,
  requested_by VARCHAR(120) NOT NULL,
  requested_by_role VARCHAR(64) NOT NULL,
  reason TEXT NOT NULL,
  previous_status VARCHAR(40) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'approved'
    CHECK (status IN ('requested', 'approved', 'rejected')),
  inventory_released BOOLEAN NOT NULL DEFAULT FALSE,
  approved_by VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.order_returns (
  id VARCHAR(80) PRIMARY KEY,
  customer_group_id VARCHAR(80) NOT NULL REFERENCES public.customer_order_groups(id) ON DELETE CASCADE,
  fulfilment_order_id VARCHAR(80) NOT NULL REFERENCES public.fulfilment_orders(id) ON DELETE CASCADE,
  requested_by VARCHAR(120) NOT NULL,
  reason TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  qc_status VARCHAR(24) NOT NULL DEFAULT 'pending'
    CHECK (qc_status IN ('pending', 'passed', 'failed')),
  status VARCHAR(24) NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'approved', 'pickup_scheduled', 'returned', 'rejected')),
  approved_by VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.refund_transactions (
  id VARCHAR(80) PRIMARY KEY,
  idempotency_key VARCHAR(140) NOT NULL UNIQUE,
  payment_transaction_id VARCHAR(80) REFERENCES public.payment_transactions(id) ON DELETE SET NULL,
  customer_group_id VARCHAR(80) NOT NULL REFERENCES public.customer_order_groups(id) ON DELETE CASCADE,
  fulfilment_order_id VARCHAR(80) NOT NULL REFERENCES public.fulfilment_orders(id) ON DELETE CASCADE,
  cancellation_id VARCHAR(80) REFERENCES public.order_cancellations(id) ON DELETE SET NULL,
  return_id VARCHAR(80) REFERENCES public.order_returns(id) ON DELETE SET NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  reason TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval', 'approved', 'processed', 'rejected', 'failed')),
  initiated_by VARCHAR(120) NOT NULL,
  approved_by VARCHAR(120),
  gateway_refund_ref VARCHAR(120),
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_refund_transactions_order
  ON public.refund_transactions (fulfilment_order_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 6. UNIFIED IMMUTABLE ORDER AUDIT EVENTS & SLA ESCALATION ENGINE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_audit_events (
  id VARCHAR(96) PRIMARY KEY,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  user_id VARCHAR(120) NOT NULL,
  user_name VARCHAR(160) NOT NULL DEFAULT '',
  role VARCHAR(64) NOT NULL,
  store_id VARCHAR(64),
  warehouse_id VARCHAR(64),
  module VARCHAR(64) NOT NULL DEFAULT 'orders',
  action VARCHAR(120) NOT NULL,
  record_id VARCHAR(120) NOT NULL,
  previous_value JSONB,
  new_value JSONB,
  reason TEXT,
  ip_address VARCHAR(64),
  device_info VARCHAR(220),
  request_id VARCHAR(96),
  correlation_id VARCHAR(96),
  approval_details JSONB,
  confirmation_outcome VARCHAR(24) NOT NULL DEFAULT 'confirmed'
    CHECK (confirmation_outcome IN ('confirmed', 'rejected', 'system')),
  integrity_hash VARCHAR(64) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_audit_events_record
  ON public.order_audit_events (record_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_audit_events_user
  ON public.order_audit_events (user_id, occurred_at DESC);

CREATE OR REPLACE FUNCTION public.prevent_order_audit_event_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'order_audit_events is immutable and cannot be updated or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_order_audit_events_immutable ON public.order_audit_events;
CREATE TRIGGER trg_order_audit_events_immutable
  BEFORE UPDATE OR DELETE ON public.order_audit_events
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_order_audit_event_mutation();

-- Expand notification types to include exception_alert
ALTER TABLE public.order_audio_notifications
  DROP CONSTRAINT IF EXISTS order_audio_notifications_notification_type_check;

ALTER TABLE public.order_audio_notifications
  ADD CONSTRAINT order_audio_notifications_notification_type_check CHECK (
    notification_type IN (
      'new_order',
      'packing_task',
      'ready_at_counter',
      'rider_pickup',
      'relay_task_assigned',
      'package_ready_collection',
      'package_received_counter',
      'final_delivery_assigned',
      'exception_alert'
    )
  );

-- Expand packer barcode scan results to include unauthorized_scan
ALTER TABLE public.packer_barcode_scans
  DROP CONSTRAINT IF EXISTS packer_barcode_scans_scan_result_check;

ALTER TABLE public.packer_barcode_scans
  ADD CONSTRAINT packer_barcode_scans_scan_result_check CHECK (
    scan_result IN (
      'success',
      'failed_decode',
      'wrong_product',
      'duplicate_scan',
      'quantity_mismatch',
      'unauthorized_scan',
      'pending_validation'
    )
  );

CREATE TABLE IF NOT EXISTS public.sla_escalation_rules (
  id VARCHAR(64) PRIMARY KEY,
  event_code VARCHAR(64) NOT NULL UNIQUE,
  label VARCHAR(160) NOT NULL,
  threshold_minutes INTEGER NOT NULL CHECK (threshold_minutes >= 1),
  escalate_to_roles TEXT[] NOT NULL DEFAULT ARRAY['operations_manager', 'admin', 'super_admin']::TEXT[],
  audio_alert_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by VARCHAR(120),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

INSERT INTO public.sla_escalation_rules (id, event_code, label, threshold_minutes, escalate_to_roles)
VALUES
  ('sla_unaccepted', 'unaccepted_order', 'Unaccepted Store Order', 3, ARRAY['store_manager','order_management_team','operations_manager']),
  ('sla_packing_delay', 'packing_delay', 'Packing Delay Exceeded', 10, ARRAY['store_supervisor','store_manager','operations_manager']),
  ('sla_missing_pkg', 'missing_package', 'Missing Package at Consolidation/Pickup', 1, ARRAY['relay_manager','store_manager','operations_manager']),
  ('sla_relay_fail', 'failed_relay_collection', 'Failed Relay Collection', 1, ARRAY['relay_manager','operations_manager']),
  ('sla_pickup_delay', 'rider_pickup_delay', 'Final Rider Pickup Delay', 8, ARRAY['delivery_manager','operations_manager']),
  ('sla_delivery_fail', 'delivery_failure', 'Customer Delivery Failed', 1, ARRAY['delivery_manager','customer_support','operations_manager']),
  ('sla_payment_mismatch', 'payment_discrepancy', 'Payment Verification Discrepancy', 1, ARRAY['finance_manager','admin']),
  ('sla_inventory_mismatch', 'inventory_mismatch', 'Inventory Reservation / Stock Mismatch', 1, ARRAY['warehouse_manager','store_manager','operations_manager'])
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.sla_exception_events (
  id VARCHAR(96) PRIMARY KEY,
  event_code VARCHAR(64) NOT NULL,
  fulfilment_order_id VARCHAR(80),
  store_id VARCHAR(64),
  severity VARCHAR(16) NOT NULL DEFAULT 'high' CHECK (severity IN ('medium', 'high', 'critical')),
  summary TEXT NOT NULL,
  escalated_to_roles TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  status VARCHAR(24) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
  resolved_by VARCHAR(120),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 7. ATOMIC INVENTORY RESERVATION TRANSACTION FUNCTION
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reserve_store_inventory_atomic(
  p_customer_group_id VARCHAR,
  p_fulfilment_order_id VARCHAR,
  p_allocations JSONB,
  p_ttl_minutes INTEGER DEFAULT 15
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_store_id VARCHAR;
  v_product_id VARCHAR;
  v_qty INTEGER;
  v_batch RECORD;
  v_remaining INTEGER;
  v_take INTEGER;
  v_res_id VARCHAR;
BEGIN
  IF p_allocations IS NULL OR jsonb_array_length(p_allocations) = 0 THEN
    RAISE EXCEPTION 'Allocations array cannot be empty';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_allocations)
  LOOP
    v_store_id := v_item->>'storeId';
    v_product_id := v_item->>'productId';
    v_qty := COALESCE((v_item->>'quantity')::INTEGER, 0);

    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Invalid reservation quantity for product %', v_product_id;
    END IF;

    v_remaining := v_qty;

    -- FEFO row-locked allocation across non-expired batches
    FOR v_batch IN
      SELECT id, on_hand, reserved
      FROM public.store_inventory_batches
      WHERE store_id = v_store_id
        AND product_id = v_product_id
        AND (expiry_date IS NULL OR expiry_date >= CURRENT_DATE)
        AND (on_hand - reserved) > 0
      ORDER BY expiry_date ASC NULLS LAST, id ASC
      FOR UPDATE
    LOOP
      EXIT WHEN v_remaining <= 0;
      v_take := LEAST(v_remaining, v_batch.on_hand - v_batch.reserved);
      UPDATE public.store_inventory_batches
      SET reserved = reserved + v_take,
          updated_at = timezone('utc'::text, now())
      WHERE id = v_batch.id;
      v_remaining := v_remaining - v_take;
    END LOOP;

    IF v_remaining > 0 THEN
      RAISE EXCEPTION 'Insufficient non-expired stock for product % at store % (short by %)', v_product_id, v_store_id, v_remaining;
    END IF;

    v_res_id := 'RES-' || encode(gen_random_bytes(6), 'hex');
    INSERT INTO public.inventory_reservations (
      id, customer_group_id, fulfilment_order_id, store_id, product_id, quantity, status, expires_at
    ) VALUES (
      v_res_id,
      p_customer_group_id,
      p_fulfilment_order_id,
      v_store_id,
      v_product_id,
      v_qty,
      'reserved',
      timezone('utc'::text, now()) + make_interval(mins => GREATEST(1, p_ttl_minutes))
    );
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'reserved', true);
END;
$$;

-- ------------------------------------------------------------------------------
-- 8. HARDENED FORCE RLS & LEAST-PRIVILEGE POLICIES
-- ------------------------------------------------------------------------------
ALTER TABLE public.store_inventory_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_inventory_batches FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.order_cancellations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_cancellations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.order_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_returns FORCE ROW LEVEL SECURITY;
ALTER TABLE public.refund_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refund_transactions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.order_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_audit_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.sla_escalation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sla_escalation_rules FORCE ROW LEVEL SECURITY;
ALTER TABLE public.sla_exception_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sla_exception_events FORCE ROW LEVEL SECURITY;

-- Tighten public.orders RLS: enforce branch isolation for store roles and block direct customer UPDATE
DROP POLICY IF EXISTS orders_select_owner_or_staff ON public.orders;
CREATE POLICY orders_select_owner_or_staff ON public.orders
  FOR SELECT TO authenticated
  USING (
    auth.uid() IS NOT NULL AND (
      customer_id = auth.uid()::text
      OR assigned_rider_id = auth.uid()::text
      OR public.rbac_is_super_admin()
      OR COALESCE(auth.jwt() ->> 'role', '') IN ('admin', 'operations_manager', 'order_management_team', 'finance_admin', 'finance_manager', 'customer_support', 'service_role')
      OR (
        public.current_user_branch_id() IS NOT NULL
        AND branch_id = public.current_user_branch_id()
      )
    )
  );

DROP POLICY IF EXISTS orders_update_owner_or_staff ON public.orders;
CREATE POLICY orders_update_owner_or_staff ON public.orders
  FOR UPDATE TO authenticated
  USING (
    auth.uid() IS NOT NULL AND (
      public.rbac_is_super_admin()
      OR COALESCE(auth.jwt() ->> 'role', '') IN ('admin', 'operations_manager', 'service_role')
      OR (
        public.current_user_branch_id() IS NOT NULL
        AND branch_id = public.current_user_branch_id()
        AND COALESCE(auth.jwt() ->> 'role', '') IN ('store_manager', 'store_supervisor', 'outlet_owner')
      )
    )
  )
  WITH CHECK (
    auth.uid() IS NOT NULL AND (
      public.rbac_is_super_admin()
      OR COALESCE(auth.jwt() ->> 'role', '') IN ('admin', 'operations_manager', 'service_role')
      OR (
        public.current_user_branch_id() IS NOT NULL
        AND branch_id = public.current_user_branch_id()
      )
    )
  );

-- Scoped read policies for fulfilment/relay/payment/refund/audit tables
DROP POLICY IF EXISTS customer_groups_scoped_read ON public.customer_order_groups;
CREATE POLICY customer_groups_scoped_read ON public.customer_order_groups
  FOR SELECT TO authenticated USING (
    customer_id = auth.uid()::text OR public.rbac_is_super_admin()
    OR COALESCE(auth.jwt() ->> 'role', '') IN ('admin', 'operations_manager', 'order_management_team', 'finance_manager', 'customer_support')
  );

DROP POLICY IF EXISTS relay_tasks_scoped_read ON public.relay_tasks;
CREATE POLICY relay_tasks_scoped_read ON public.relay_tasks
  FOR SELECT TO authenticated USING (
    public.rbac_is_super_admin()
    OR assigned_relay_rider_id = auth.uid()::text
    OR COALESCE(auth.jwt() ->> 'role', '') IN ('admin', 'operations_manager', 'relay_manager', 'dispatch_manager')
    OR (public.current_user_branch_id() IS NOT NULL AND (consolidation_store_id = public.current_user_branch_id() OR public.current_user_branch_id() = ANY(source_store_ids)))
  );

DROP POLICY IF EXISTS payment_transactions_finance_or_owner_read ON public.payment_transactions;
CREATE POLICY payment_transactions_finance_or_owner_read ON public.payment_transactions
  FOR SELECT TO authenticated USING (
    customer_id = auth.uid()::text
    OR public.rbac_is_super_admin()
    OR COALESCE(auth.jwt() ->> 'role', '') IN ('finance_admin', 'finance_manager', 'finance_staff')
  );

DROP POLICY IF EXISTS refund_transactions_finance_or_owner_read ON public.refund_transactions;
CREATE POLICY refund_transactions_finance_or_owner_read ON public.refund_transactions
  FOR SELECT TO authenticated USING (
    public.rbac_is_super_admin()
    OR COALESCE(auth.jwt() ->> 'role', '') IN ('finance_admin', 'finance_manager', 'finance_staff')
    OR EXISTS (
      SELECT 1 FROM public.fulfilment_orders fo
      WHERE fo.id = fulfilment_order_id AND fo.customer_id = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS order_audit_events_authorized_read ON public.order_audit_events;
CREATE POLICY order_audit_events_authorized_read ON public.order_audit_events
  FOR SELECT TO authenticated USING (
    public.rbac_is_super_admin()
    OR COALESCE(auth.jwt() ->> 'role', '') IN ('admin', 'operations_manager', 'finance_manager')
    OR (store_id IS NOT NULL AND store_id = public.current_user_branch_id())
  );

-- Explicitly revoke anonymous access on all enterprise fulfilment, payment, and audit tables
REVOKE ALL ON public.customer_order_groups FROM anon;
REVOKE ALL ON public.fulfilment_orders FROM anon;
REVOKE ALL ON public.fulfilment_order_items FROM anon;
REVOKE ALL ON public.inventory_reservations FROM anon;
REVOKE ALL ON public.relay_tasks FROM anon;
REVOKE ALL ON public.relay_legs FROM anon;
REVOKE ALL ON public.relay_packages FROM anon;
REVOKE ALL ON public.package_scans FROM anon;
REVOKE ALL ON public.rider_assignments FROM anon;
REVOKE ALL ON public.store_handover_records FROM anon;
REVOKE ALL ON public.delivery_charges FROM anon;
REVOKE ALL ON public.order_status_history FROM anon;
REVOKE ALL ON public.order_audio_notifications FROM anon;
REVOKE ALL ON public.packer_barcode_scans FROM anon;
REVOKE ALL ON public.store_inventory_batches FROM anon;
REVOKE ALL ON public.payment_transactions FROM anon;
REVOKE ALL ON public.payment_webhook_events FROM anon;
REVOKE ALL ON public.order_cancellations FROM anon;
REVOKE ALL ON public.order_returns FROM anon;
REVOKE ALL ON public.refund_transactions FROM anon;
REVOKE ALL ON public.order_audit_events FROM anon;
REVOKE ALL ON public.sla_escalation_rules FROM anon;
REVOKE ALL ON public.sla_exception_events FROM anon;

COMMIT;
