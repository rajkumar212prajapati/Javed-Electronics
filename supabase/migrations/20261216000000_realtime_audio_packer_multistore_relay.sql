-- ==============================================================================
-- Migration: 20261216000000_realtime_audio_packer_multistore_relay.sql
-- Description:
--   1. Real-Time Order Audio Notification System & Admin Audio Settings
--   2. Packer Barcode Scan Validation & Scan Audit History
--   3. Multi-Store Order Splitting (Hard 2-Source-Store Cap), Atomic Inventory
--      Reservations, Relay Delivery Tasks/Legs/Packages & Handover Traceability
--   4. Supabase Realtime Publications & Strict Branch-Scoped FORCE RLS Policies
-- Strategy: Additive, idempotent, reuses existing branches/products/orders tables
-- ==============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. MULTI-STORE FULFILMENT SETTINGS (HARD SERVER CAP: MAX 2 SOURCE STORES)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.multi_store_fulfilment_settings (
  id VARCHAR(48) PRIMARY KEY DEFAULT 'default',
  max_stores_per_fulfilment SMALLINT NOT NULL DEFAULT 2
    CHECK (max_stores_per_fulfilment >= 1 AND max_stores_per_fulfilment <= 2),
  auto_order_splitting_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  relay_fulfilment_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  direct_collection_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  default_strategy VARCHAR(32) NOT NULL DEFAULT 'store_to_store_relay'
    CHECK (default_strategy IN ('direct_collection', 'store_to_store_relay')),
  consolidation_store_id VARCHAR(64) REFERENCES public.branches(id) ON DELETE SET NULL,
  relay_distance_limit_km NUMERIC(6, 2) NOT NULL DEFAULT 15.00 CHECK (relay_distance_limit_km > 0),
  max_relay_wait_minutes INTEGER NOT NULL DEFAULT 25 CHECK (max_relay_wait_minutes >= 5),
  base_delivery_charge NUMERIC(10, 2) NOT NULL DEFAULT 49.00 CHECK (base_delivery_charge >= 0),
  relay_surcharge NUMERIC(10, 2) NOT NULL DEFAULT 25.00 CHECK (relay_surcharge >= 0),
  free_delivery_threshold NUMERIC(10, 2) NOT NULL DEFAULT 999.00 CHECK (free_delivery_threshold >= 0),
  store_priority_order TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  rider_assignment_mode VARCHAR(32) NOT NULL DEFAULT 'nearest_available'
    CHECK (rider_assignment_mode IN ('nearest_available', 'round_robin', 'manual')),
  inventory_allocation_priority VARCHAR(32) NOT NULL DEFAULT 'distance_then_stock'
    CHECK (inventory_allocation_priority IN ('distance_then_stock', 'highest_stock', 'store_priority')),
  updated_by VARCHAR(120),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

INSERT INTO public.multi_store_fulfilment_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 2. CUSTOMER ORDER GROUPS (PARENT CART CHECKOUT -> 1..N CUSTOMER-FACING ORDERS)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_order_groups (
  id VARCHAR(80) PRIMARY KEY,
  idempotency_key VARCHAR(140) NOT NULL UNIQUE,
  customer_id VARCHAR(120) NOT NULL,
  customer_name VARCHAR(160) NOT NULL,
  customer_phone VARCHAR(32) NOT NULL,
  delivery_pincode VARCHAR(16) NOT NULL,
  delivery_address JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_source_stores INTEGER NOT NULL CHECK (total_source_stores >= 1),
  total_fulfilment_orders INTEGER NOT NULL CHECK (total_fulfilment_orders >= 1),
  total_items_amount NUMERIC(12, 2) NOT NULL CHECK (total_items_amount >= 0),
  total_delivery_charges NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_delivery_charges >= 0),
  total_tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_tax_amount >= 0),
  grand_total NUMERIC(12, 2) NOT NULL CHECK (grand_total >= 0),
  payment_method VARCHAR(32) NOT NULL,
  payment_status VARCHAR(32) NOT NULL DEFAULT 'pending',
  split_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_customer_order_groups_customer
  ON public.customer_order_groups (customer_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 3. FULFILMENT ORDERS (STRICT MAX 2 SOURCE STORES PER FULFILMENT ORDER)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fulfilment_orders (
  id VARCHAR(80) PRIMARY KEY,
  customer_order_id VARCHAR(80) NOT NULL UNIQUE,
  customer_group_id VARCHAR(80) NOT NULL REFERENCES public.customer_order_groups(id) ON DELETE CASCADE,
  tracking_id VARCHAR(80) NOT NULL UNIQUE,
  customer_id VARCHAR(120) NOT NULL,
  customer_name VARCHAR(160) NOT NULL,
  customer_phone VARCHAR(32) NOT NULL,
  delivery_area VARCHAR(160) NOT NULL DEFAULT '',
  delivery_pincode VARCHAR(16) NOT NULL DEFAULT '',
  source_store_ids TEXT[] NOT NULL,
  consolidation_store_id VARCHAR(64) REFERENCES public.branches(id) ON DELETE SET NULL,
  strategy VARCHAR(32) NOT NULL DEFAULT 'single_store'
    CHECK (strategy IN ('single_store', 'direct_collection', 'store_to_store_relay')),
  workflow_status VARCHAR(40) NOT NULL DEFAULT 'placed'
    CHECK (workflow_status IN (
      'placed',
      'store_accepted',
      'packing_assigned',
      'packing_completed',
      'counter_handover_confirmed',
      'relay_in_transit',
      'consolidated_at_counter',
      'rider_pickup_ready',
      'out_for_delivery',
      'delivered',
      'cancelled'
    )),
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  delivery_charge NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (delivery_charge >= 0),
  relay_cost NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (relay_cost >= 0),
  final_total NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (final_total >= 0),
  estimated_delivery_mins INTEGER NOT NULL DEFAULT 30 CHECK (estimated_delivery_mins > 0),
  assigned_packer_id VARCHAR(120),
  assigned_relay_rider_id VARCHAR(120),
  assigned_final_rider_id VARCHAR(120),
  cancellation_reason TEXT,
  refund_status VARCHAR(32) DEFAULT 'none'
    CHECK (refund_status IN ('none', 'initiated', 'processed', 'failed')),
  refund_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (refund_amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT chk_fulfilment_max_two_source_stores CHECK (
    array_length(source_store_ids, 1) >= 1 AND array_length(source_store_ids, 1) <= 2
  )
);

CREATE INDEX IF NOT EXISTS idx_fulfilment_orders_group ON public.fulfilment_orders (customer_group_id);
CREATE INDEX IF NOT EXISTS idx_fulfilment_orders_status ON public.fulfilment_orders (workflow_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fulfilment_orders_stores_gin ON public.fulfilment_orders USING GIN (source_store_ids);
CREATE INDEX IF NOT EXISTS idx_fulfilment_orders_final_rider ON public.fulfilment_orders (assigned_final_rider_id, workflow_status);

-- ------------------------------------------------------------------------------
-- 4. FULFILMENT ORDER ITEMS (STORE-SCOPED ITEM ALLOCATIONS)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fulfilment_order_items (
  id VARCHAR(80) PRIMARY KEY,
  fulfilment_order_id VARCHAR(80) NOT NULL REFERENCES public.fulfilment_orders(id) ON DELETE CASCADE,
  source_store_id VARCHAR(64) NOT NULL REFERENCES public.branches(id),
  product_id VARCHAR(80) NOT NULL,
  sku VARCHAR(80) NOT NULL,
  barcode VARCHAR(64) NOT NULL,
  product_name VARCHAR(240) NOT NULL,
  variant_label VARCHAR(120),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  packed_quantity INTEGER NOT NULL DEFAULT 0 CHECK (packed_quantity >= 0 AND packed_quantity <= quantity),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18.00,
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  line_total NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0),
  store_task_status VARCHAR(32) NOT NULL DEFAULT 'pending_store_accept'
    CHECK (store_task_status IN (
      'pending_store_accept',
      'store_accepted',
      'packing',
      'packed',
      'handed_to_counter',
      'collected',
      'cancelled'
    )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_fulfilment_items_order_store
  ON public.fulfilment_order_items (fulfilment_order_id, source_store_id);

-- ------------------------------------------------------------------------------
-- 5. INVENTORY RESERVATIONS (ATOMIC STOCK LOCKING)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory_reservations (
  id VARCHAR(80) PRIMARY KEY,
  customer_group_id VARCHAR(80) NOT NULL REFERENCES public.customer_order_groups(id) ON DELETE CASCADE,
  fulfilment_order_id VARCHAR(80) REFERENCES public.fulfilment_orders(id) ON DELETE CASCADE,
  store_id VARCHAR(64) NOT NULL REFERENCES public.branches(id),
  product_id VARCHAR(80) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  status VARCHAR(24) NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved', 'committed', 'released', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_inventory_reservations_store_product
  ON public.inventory_reservations (store_id, product_id, status);

-- ------------------------------------------------------------------------------
-- 6. RELAY TASKS, RELAY LEGS (MAX 2 STORES PER LEG) & TRACEABLE RELAY PACKAGES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.relay_tasks (
  id VARCHAR(80) PRIMARY KEY,
  fulfilment_order_id VARCHAR(80) NOT NULL REFERENCES public.fulfilment_orders(id) ON DELETE CASCADE,
  customer_order_id VARCHAR(80) NOT NULL,
  assigned_relay_rider_id VARCHAR(120),
  assigned_relay_rider_name VARCHAR(160),
  consolidation_store_id VARCHAR(64) NOT NULL REFERENCES public.branches(id),
  source_store_ids TEXT[] NOT NULL,
  expected_package_count INTEGER NOT NULL DEFAULT 1 CHECK (expected_package_count >= 1),
  collected_package_count INTEGER NOT NULL DEFAULT 0 CHECK (collected_package_count >= 0),
  verified_package_count INTEGER NOT NULL DEFAULT 0 CHECK (verified_package_count >= 0),
  status VARCHAR(32) NOT NULL DEFAULT 'available'
    CHECK (status IN (
      'available',
      'assigned',
      'collecting_store_1',
      'collecting_store_2',
      'en_route_consolidation',
      'handed_over_pending_verify',
      'completed',
      'failed',
      'cancelled'
    )),
  failure_reason TEXT,
  accepted_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT chk_relay_task_max_two_sources CHECK (
    array_length(source_store_ids, 1) >= 1 AND array_length(source_store_ids, 1) <= 2
  )
);

CREATE INDEX IF NOT EXISTS idx_relay_tasks_rider_status ON public.relay_tasks (assigned_relay_rider_id, status);

CREATE TABLE IF NOT EXISTS public.relay_legs (
  id VARCHAR(80) PRIMARY KEY,
  relay_task_id VARCHAR(80) NOT NULL REFERENCES public.relay_tasks(id) ON DELETE CASCADE,
  fulfilment_order_id VARCHAR(80) NOT NULL REFERENCES public.fulfilment_orders(id) ON DELETE CASCADE,
  sequence_no SMALLINT NOT NULL CHECK (sequence_no >= 1),
  from_store_id VARCHAR(64) NOT NULL REFERENCES public.branches(id),
  to_store_id VARCHAR(64) NOT NULL REFERENCES public.branches(id),
  distance_km NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (distance_km >= 0),
  transfer_cost NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (transfer_cost >= 0),
  status VARCHAR(24) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'completed', 'failed', 'cancelled')),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  UNIQUE (relay_task_id, sequence_no),
  CONSTRAINT chk_relay_leg_distinct_two_locations CHECK (from_store_id <> to_store_id)
);

CREATE TABLE IF NOT EXISTS public.relay_packages (
  id VARCHAR(80) PRIMARY KEY,
  package_barcode VARCHAR(80) NOT NULL UNIQUE,
  customer_order_id VARCHAR(80) NOT NULL,
  fulfilment_order_id VARCHAR(80) NOT NULL REFERENCES public.fulfilment_orders(id) ON DELETE CASCADE,
  relay_task_id VARCHAR(80) REFERENCES public.relay_tasks(id) ON DELETE SET NULL,
  source_store_id VARCHAR(64) NOT NULL REFERENCES public.branches(id),
  destination_store_id VARCHAR(64) NOT NULL REFERENCES public.branches(id),
  packer_id VARCHAR(120),
  packer_name VARCHAR(160),
  item_count INTEGER NOT NULL DEFAULT 1 CHECK (item_count > 0),
  status VARCHAR(36) NOT NULL DEFAULT 'packed'
    CHECK (status IN (
      'packed',
      'at_source_counter',
      'collected_by_relay',
      'received_at_consolidation',
      'ready_for_final_rider',
      'picked_by_final_rider',
      'delivered',
      'cancelled'
    )),
  packed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_relay_packages_order ON public.relay_packages (fulfilment_order_id, source_store_id);

CREATE TABLE IF NOT EXISTS public.package_scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id VARCHAR(80) NOT NULL REFERENCES public.relay_packages(id) ON DELETE CASCADE,
  package_barcode VARCHAR(80) NOT NULL,
  fulfilment_order_id VARCHAR(80) NOT NULL REFERENCES public.fulfilment_orders(id) ON DELETE CASCADE,
  scan_stage VARCHAR(36) NOT NULL
    CHECK (scan_stage IN (
      'packer_seal',
      'source_counter_receive',
      'relay_rider_pickup',
      'consolidation_counter_receive',
      'final_rider_pickup',
      'customer_delivery'
    )),
  actor_id VARCHAR(120) NOT NULL,
  actor_role VARCHAR(64) NOT NULL,
  store_id VARCHAR(64),
  device_id VARCHAR(120),
  result VARCHAR(24) NOT NULL CHECK (result IN ('verified', 'rejected')),
  note TEXT,
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_package_scans_package ON public.package_scans (package_id, scanned_at DESC);

-- ------------------------------------------------------------------------------
-- 7. RIDER ASSIGNMENTS, STORE HANDOVERS, DELIVERY CHARGES & STATUS HISTORY
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rider_assignments (
  id VARCHAR(80) PRIMARY KEY,
  fulfilment_order_id VARCHAR(80) NOT NULL REFERENCES public.fulfilment_orders(id) ON DELETE CASCADE,
  relay_task_id VARCHAR(80) REFERENCES public.relay_tasks(id) ON DELETE SET NULL,
  rider_id VARCHAR(120) NOT NULL,
  rider_name VARCHAR(160) NOT NULL,
  assignment_type VARCHAR(24) NOT NULL CHECK (assignment_type IN ('relay', 'final_delivery')),
  status VARCHAR(24) NOT NULL DEFAULT 'assigned'
    CHECK (status IN ('assigned', 'accepted', 'picked_up', 'completed', 'failed', 'cancelled')),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  pickup_confirmed_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_rider_assignments_rider ON public.rider_assignments (rider_id, assignment_type, status);

CREATE TABLE IF NOT EXISTS public.store_handover_records (
  id VARCHAR(80) PRIMARY KEY,
  fulfilment_order_id VARCHAR(80) NOT NULL REFERENCES public.fulfilment_orders(id) ON DELETE CASCADE,
  store_id VARCHAR(64) NOT NULL REFERENCES public.branches(id),
  handover_type VARCHAR(32) NOT NULL
    CHECK (handover_type IN ('packer_to_counter', 'counter_to_relay', 'relay_to_consolidation', 'counter_to_final_rider')),
  from_actor_id VARCHAR(120) NOT NULL,
  to_actor_id VARCHAR(120),
  package_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  status VARCHAR(24) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'refused', 'incomplete')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  verified_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.delivery_charges (
  id VARCHAR(80) PRIMARY KEY,
  customer_order_id VARCHAR(80) NOT NULL,
  fulfilment_order_id VARCHAR(80) NOT NULL REFERENCES public.fulfilment_orders(id) ON DELETE CASCADE,
  base_fee NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (base_fee >= 0),
  relay_surcharge NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (relay_surcharge >= 0),
  tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_charge NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (total_charge >= 0),
  refunded_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0),
  status VARCHAR(24) NOT NULL DEFAULT 'charged' CHECK (status IN ('charged', 'partially_refunded', 'refunded', 'waived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fulfilment_order_id VARCHAR(80) NOT NULL REFERENCES public.fulfilment_orders(id) ON DELETE CASCADE,
  from_status VARCHAR(40),
  to_status VARCHAR(40) NOT NULL,
  actor_id VARCHAR(120) NOT NULL,
  actor_role VARCHAR(64) NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order ON public.order_status_history (fulfilment_order_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 8. REAL-TIME ORDER AUDIO NOTIFICATIONS & SETTINGS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_audio_notifications (
  id VARCHAR(96) PRIMARY KEY,
  event_id VARCHAR(128) NOT NULL UNIQUE,
  order_id VARCHAR(80) NOT NULL,
  fulfilment_order_id VARCHAR(80),
  notification_type VARCHAR(48) NOT NULL CHECK (notification_type IN (
    'new_order',
    'packing_task',
    'ready_at_counter',
    'rider_pickup',
    'relay_task_assigned',
    'package_ready_collection',
    'package_received_counter',
    'final_delivery_assigned'
  )),
  target_role VARCHAR(48) NOT NULL,
  target_store_id VARCHAR(64),
  target_user_id VARCHAR(120),
  recipient_label VARCHAR(160) NOT NULL DEFAULT '',
  priority VARCHAR(16) NOT NULL DEFAULT 'high' CHECK (priority IN ('normal', 'high', 'urgent')),
  repeat_interval_sec INTEGER NOT NULL DEFAULT 10 CHECK (repeat_interval_sec >= 3 AND repeat_interval_sec <= 120),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  delivered_at TIMESTAMPTZ,
  acknowledged_at TIMESTAMPTZ,
  acknowledged_by VARCHAR(120),
  audio_playback_status VARCHAR(32) NOT NULL DEFAULT 'pending'
    CHECK (audio_playback_status IN ('pending', 'played', 'blocked_autoplay', 'muted', 'disabled', 'stopped')),
  current_status VARCHAR(24) NOT NULL DEFAULT 'active'
    CHECK (current_status IN ('active', 'acknowledged', 'superseded', 'expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_audio_notif_active_target
  ON public.order_audio_notifications (current_status, target_role, target_store_id, target_user_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_audio_notif_order
  ON public.order_audio_notifications (order_id, sent_at DESC);

CREATE TABLE IF NOT EXISTS public.audio_notification_settings (
  id VARCHAR(48) PRIMARY KEY DEFAULT 'default',
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by VARCHAR(120),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

INSERT INTO public.audio_notification_settings (id, config)
VALUES ('default', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 9. PACKER BARCODE SCAN AUDIT HISTORY
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.packer_barcode_scans (
  id VARCHAR(96) PRIMARY KEY,
  idempotency_key VARCHAR(128) UNIQUE,
  order_id VARCHAR(80) NOT NULL,
  fulfilment_order_id VARCHAR(80),
  store_id VARCHAR(64),
  packer_id VARCHAR(120) NOT NULL,
  packer_name VARCHAR(160),
  expected_sku VARCHAR(80) NOT NULL,
  expected_product_name VARCHAR(240),
  scanned_barcode VARCHAR(120) NOT NULL,
  scanned_product_name VARCHAR(240),
  product_variant VARCHAR(120),
  required_quantity INTEGER NOT NULL DEFAULT 1,
  scanned_quantity_after INTEGER NOT NULL DEFAULT 0,
  scan_result VARCHAR(32) NOT NULL CHECK (scan_result IN (
    'success',
    'failed_decode',
    'wrong_product',
    'duplicate_scan',
    'quantity_mismatch',
    'pending_validation'
  )),
  failure_reason TEXT,
  device_id VARCHAR(120),
  supervisor_approved_by VARCHAR(120),
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_packer_barcode_scans_order
  ON public.packer_barcode_scans (order_id, scanned_at DESC);
CREATE INDEX IF NOT EXISTS idx_packer_barcode_scans_packer
  ON public.packer_barcode_scans (packer_id, scanned_at DESC);

-- ------------------------------------------------------------------------------
-- 10. ENABLE SUPABASE REALTIME PUBLICATION ON LIVE EVENT TABLES
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.order_audio_notifications; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.fulfilment_orders; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.relay_tasks; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.relay_packages; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.packer_barcode_scans; EXCEPTION WHEN duplicate_object THEN NULL; END;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 11. STRICT BRANCH & ROLE-SCOPED FORCE ROW LEVEL SECURITY
-- ------------------------------------------------------------------------------
ALTER TABLE public.multi_store_fulfilment_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.multi_store_fulfilment_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.customer_order_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_order_groups FORCE ROW LEVEL SECURITY;
ALTER TABLE public.fulfilment_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fulfilment_orders FORCE ROW LEVEL SECURITY;
ALTER TABLE public.fulfilment_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fulfilment_order_items FORCE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_reservations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.relay_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relay_tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE public.relay_legs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relay_legs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.relay_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relay_packages FORCE ROW LEVEL SECURITY;
ALTER TABLE public.package_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_scans FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rider_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rider_assignments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.store_handover_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_handover_records FORCE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_charges FORCE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history FORCE ROW LEVEL SECURITY;
ALTER TABLE public.order_audio_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_audio_notifications FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audio_notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audio_notification_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.packer_barcode_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packer_barcode_scans FORCE ROW LEVEL SECURITY;

-- Store-isolated fulfilment order visibility (Store A cannot see Store B's tasks)
DROP POLICY IF EXISTS "fulfilment_orders_scoped_read" ON public.fulfilment_orders;
CREATE POLICY "fulfilment_orders_scoped_read" ON public.fulfilment_orders
FOR SELECT TO authenticated USING (
  customer_id = auth.uid()::text
  OR public.rbac_is_super_admin()
  OR assigned_final_rider_id = auth.uid()::text
  OR assigned_relay_rider_id = auth.uid()::text
  OR (
    public.current_user_branch_id() IS NOT NULL
    AND (
      public.current_user_branch_id() = ANY(source_store_ids)
      OR consolidation_store_id = public.current_user_branch_id()
    )
  )
);

-- Store-isolated fulfilment items (each store sees ONLY its own allocated items)
DROP POLICY IF EXISTS "fulfilment_items_store_isolation" ON public.fulfilment_order_items;
CREATE POLICY "fulfilment_items_store_isolation" ON public.fulfilment_order_items
FOR SELECT TO authenticated USING (
  public.rbac_is_super_admin()
  OR source_store_id = public.current_user_branch_id()
  OR EXISTS (
    SELECT 1 FROM public.fulfilment_orders fo
    WHERE fo.id = fulfilment_order_id AND fo.customer_id = auth.uid()::text
  )
);

-- Audio notifications scoped strictly to target user/store or Super Admin
DROP POLICY IF EXISTS "audio_notifications_scoped_read" ON public.order_audio_notifications;
CREATE POLICY "audio_notifications_scoped_read" ON public.order_audio_notifications
FOR SELECT TO authenticated USING (
  public.rbac_is_super_admin()
  OR target_user_id = auth.uid()::text
  OR (target_store_id IS NOT NULL AND target_store_id = public.current_user_branch_id())
);

-- Packer barcode scan history scoped to packer, store branch, or Super Admin
DROP POLICY IF EXISTS "packer_scans_scoped_read" ON public.packer_barcode_scans;
CREATE POLICY "packer_scans_scoped_read" ON public.packer_barcode_scans
FOR SELECT TO authenticated USING (
  public.rbac_is_super_admin()
  OR packer_id = auth.uid()::text
  OR (store_id IS NOT NULL AND store_id = public.current_user_branch_id())
);

-- Settings readable by authenticated staff, editable via server/super admin
DROP POLICY IF EXISTS "audio_settings_auth_read" ON public.audio_notification_settings;
CREATE POLICY "audio_settings_auth_read" ON public.audio_notification_settings
FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "multistore_settings_auth_read" ON public.multi_store_fulfilment_settings;
CREATE POLICY "multistore_settings_auth_read" ON public.multi_store_fulfilment_settings
FOR SELECT TO authenticated USING (TRUE);

COMMIT;
