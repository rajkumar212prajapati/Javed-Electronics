-- ==============================================================================
-- JEmart Storefront Dynamic Category Navigation Fields (Additive & Idempotent)
-- Extends public.categories with image_url, icon_name, description, sort_order,
-- and metadata JSONB to support storefront mega-menus, sorting, and images.
-- ==============================================================================

ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS icon_name VARCHAR(64),
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_categories_active_sort_parent
  ON public.categories (is_active, sort_order, parent_id);
