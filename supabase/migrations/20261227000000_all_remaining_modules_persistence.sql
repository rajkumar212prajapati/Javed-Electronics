-- ==============================================================================
-- Migration: 20261227000000_all_remaining_modules_persistence.sql
-- Description: Standalone, idempotent Supabase PostgreSQL schema covering all
--              remaining business modules previously stored only in browser
--              localStorage:
--                - Service Store (categories, listings, requests)
--                - Homepage & Promotions (homepageSettings, promotionalPages,
--                  promotionTypes, promotionSlots, storeSlotProductBanners,
--                  storePromoRequests, mahaSale*, campaigns, festivalCampaigns)
--                - Combos, Rules & Store Config (buyTogetherCombos,
--                  smartSuggestionRules, bulkDiscountRules, return policies,
--                  businessRules, businessCategories, deliveryZones,
--                  jeAssuredSopConfig, cost guardrails/overrides, docs, settings)
--                - Payments, Wallets & POS (gateways, transactions, audit logs,
--                  jeCashTransactions, posStaffMembers)
--                - Delivery Riders & SLA (riders, partners, earning structure,
--                  payouts, remittances, slots, carrier settlements, SOP SLA)
--                - Referrals, Growth & CRM (referral config/records, segments,
--                  abandoned cart tracker, WhatsApp submissions, chatbot config,
--                  customer executive chats, store notifications, FBA inbound)
--                - Trust, RBAC & Audit (rbac roles/logs, staff applications,
--                  packer OTP sessions, trust profiles/appeals, shop performance,
--                  fraud incident logs, transaction retention stats)
-- Strategy: Zero foreign-key dependencies on prior migrations; safe to run
--           directly in Supabase SQL Editor.
-- Security: FORCE ROW LEVEL SECURITY enabled; all privileges revoked from
--           anon/authenticated roles. All reads/writes run exclusively through
--           the Express server using SUPABASE_SERVICE_ROLE_KEY with RBAC checks.
-- ==============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.app_module_records (
  record_type VARCHAR(80) NOT NULL,
  id VARCHAR(160) NOT NULL,
  scope_id VARCHAR(120),
  status VARCHAR(64) NOT NULL DEFAULT '',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_by VARCHAR(160),
  PRIMARY KEY (record_type, id)
);

CREATE INDEX IF NOT EXISTS idx_app_module_records_type_scope
  ON public.app_module_records (record_type, scope_id);

CREATE INDEX IF NOT EXISTS idx_app_module_records_type_status
  ON public.app_module_records (record_type, status);

CREATE INDEX IF NOT EXISTS idx_app_module_records_type_updated
  ON public.app_module_records (record_type, updated_at DESC);

ALTER TABLE public.app_module_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_module_records FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_module_records FROM anon, authenticated;

COMMIT;
