-- ============================================================================
-- PER-STORE DELIVERY POLYGON BOUNDARIES & RADIUS CONFIGURATION
-- Durable cross-device storage for separate store delivery maps.
-- Public read enabled so storefront customers can evaluate serviceability;
-- writes are strictly restricted to server-side service_role (Super Admin API).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.store_delivery_boundaries (
  outlet_id TEXT PRIMARY KEY,
  boundary_mode TEXT NOT NULL DEFAULT 'radius' CHECK (boundary_mode IN ('radius', 'polygon')),
  delivery_radius_km INTEGER NOT NULL DEFAULT 15 CHECK (delivery_radius_km BETWEEN 1 AND 50),
  center_lat DOUBLE PRECISION,
  center_lng DOUBLE PRECISION,
  polygons JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL DEFAULT 'system'
);

ALTER TABLE public.store_delivery_boundaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_delivery_boundaries FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS store_delivery_boundaries_public_read ON public.store_delivery_boundaries;
CREATE POLICY store_delivery_boundaries_public_read
  ON public.store_delivery_boundaries
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS store_delivery_boundaries_service_role_all ON public.store_delivery_boundaries;
CREATE POLICY store_delivery_boundaries_service_role_all
  ON public.store_delivery_boundaries
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_store_delivery_boundaries_mode
  ON public.store_delivery_boundaries (boundary_mode);
