-- ============================================================================
-- ORDER SECURITY, CUSTOMER DATA ISOLATION & RLS HARDENING MIGRATION
-- Additive migration — preserves all existing tables, columns, and policies.
-- ============================================================================

-- 1. Add opaque non-guessable tracking reference column on public.orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS opaque_access_ref TEXT UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex');

CREATE INDEX IF NOT EXISTS idx_orders_opaque_access_ref
  ON public.orders (opaque_access_ref)
  WHERE opaque_access_ref IS NOT NULL;

-- 2. Harden public.orders RLS policies (strict authenticated customer isolation + RBAC ops)
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS orders_select_owner_or_staff ON public.orders;
CREATE POLICY orders_select_owner_or_staff ON public.orders
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() IS NOT NULL AND (
      customer_id = auth.uid()::text
      OR assigned_rider_id = auth.uid()::text
      OR COALESCE(auth.jwt() ->> 'role', '') IN (
        'super_admin',
        'store_manager',
        'outlet_owner',
        'dispatch_manager',
        'dispatch_staff',
        'finance_admin',
        'finance_manager',
        'finance_staff',
        'warehouse_manager',
        'warehouse_staff',
        'mother_hub_admin',
        'pos_user',
        'crm_manager',
        'crm_agent',
        'service_role'
      )
    )
  );

DROP POLICY IF EXISTS orders_insert_authenticated_owner ON public.orders;
CREATE POLICY orders_insert_authenticated_owner ON public.orders
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL AND (
      customer_id = auth.uid()::text
      OR COALESCE(auth.jwt() ->> 'role', '') IN (
        'super_admin',
        'store_manager',
        'outlet_owner',
        'pos_user',
        'service_role'
      )
    )
  );

DROP POLICY IF EXISTS orders_update_owner_or_staff ON public.orders;
CREATE POLICY orders_update_owner_or_staff ON public.orders
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() IS NOT NULL AND (
      customer_id = auth.uid()::text
      OR assigned_rider_id = auth.uid()::text
      OR COALESCE(auth.jwt() ->> 'role', '') IN (
        'super_admin',
        'store_manager',
        'outlet_owner',
        'dispatch_manager',
        'dispatch_staff',
        'finance_admin',
        'finance_manager',
        'warehouse_manager',
        'service_role'
      )
    )
  )
  WITH CHECK (
    auth.uid() IS NOT NULL AND (
      customer_id = auth.uid()::text
      OR assigned_rider_id = auth.uid()::text
      OR COALESCE(auth.jwt() ->> 'role', '') IN (
        'super_admin',
        'store_manager',
        'outlet_owner',
        'dispatch_manager',
        'dispatch_staff',
        'finance_admin',
        'finance_manager',
        'warehouse_manager',
        'service_role'
      )
    )
  );

-- 3. Add missing strict RLS policies on public.order_items (previously FORCE RLS with zero policies)
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS order_items_select_parent_owner_or_staff ON public.order_items;
CREATE POLICY order_items_select_parent_owner_or_staff ON public.order_items
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() IS NOT NULL AND EXISTS (
      SELECT 1
      FROM public.orders o
      WHERE o.id = order_items.order_id
        AND (
          o.customer_id = auth.uid()::text
          OR o.assigned_rider_id = auth.uid()::text
          OR COALESCE(auth.jwt() ->> 'role', '') IN (
            'super_admin',
            'store_manager',
            'outlet_owner',
            'dispatch_manager',
            'dispatch_staff',
            'finance_admin',
            'finance_manager',
            'finance_staff',
            'warehouse_manager',
            'warehouse_staff',
            'mother_hub_admin',
            'pos_user',
            'crm_manager',
            'crm_agent',
            'service_role'
          )
        )
    )
  );

DROP POLICY IF EXISTS order_items_insert_parent_owner_or_staff ON public.order_items;
CREATE POLICY order_items_insert_parent_owner_or_staff ON public.order_items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL AND EXISTS (
      SELECT 1
      FROM public.orders o
      WHERE o.id = order_items.order_id
        AND (
          o.customer_id = auth.uid()::text
          OR COALESCE(auth.jwt() ->> 'role', '') IN (
            'super_admin',
            'store_manager',
            'outlet_owner',
            'pos_user',
            'service_role'
          )
        )
    )
  );

-- Explicitly revoke anonymous (logged-out) access to orders and order_items
REVOKE ALL ON public.orders FROM anon;
REVOKE ALL ON public.order_items FROM anon;
