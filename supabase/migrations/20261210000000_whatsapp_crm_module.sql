-- ==============================================================================
-- Migration: 20261210000000_whatsapp_crm_module.sql
-- Description: Production-ready WhatsApp CRM Module for Javed Electronics
--   - Official Meta WhatsApp Business Platform Cloud API integration settings
--   - Centralized WhatsApp contacts auto-linked by normalized E.164 phone
--   - Team inbox conversations, messages, delivery/read/failure status ledger
--   - Meta-synced templates (strictly separating local DRAFT from APPROVED)
--   - Dynamic customer segments, tags, campaigns & deduplicated recipient queue
--   - Agent registry, conversation assignment history & CRM tasks/follow-ups
--   - Event-driven automation workflows & execution logs
--   - Opt-in consent ledger, STOP/UNSUBSCRIBE suppression list & immutable audit
-- Target: Supabase (PostgreSQL 15+)
-- Strategy: Additive, idempotent, zero impact on existing production data
-- ==============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. WHATSAPP CLOUD API INTEGRATIONS (CREDENTIALS ENCRYPTED AT REST ON SERVER)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id VARCHAR(64) REFERENCES public.branches(id) ON DELETE SET NULL,
  business_account_name VARCHAR(160) NOT NULL DEFAULT 'Javed Electronics',
  waba_id VARCHAR(80),
  phone_number_id VARCHAR(80),
  display_phone_number VARCHAR(32),
  api_version VARCHAR(16) NOT NULL DEFAULT 'v21.0',
  access_token_encrypted TEXT,
  app_secret_encrypted TEXT,
  webhook_verify_token_hash TEXT,
  webhook_url TEXT,
  connection_status VARCHAR(24) NOT NULL DEFAULT 'not_connected'
    CHECK (connection_status IN ('not_connected', 'connected', 'error')),
  last_health_check_at TIMESTAMPTZ,
  last_error TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wa_integrations_active ON public.whatsapp_integrations (is_active, connection_status);

-- ------------------------------------------------------------------------------
-- 2. WHATSAPP AGENTS & TEAM CAPACITY
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(120) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(160) NOT NULL,
  crm_role VARCHAR(32) NOT NULL DEFAULT 'crm_agent'
    CHECK (crm_role IN ('super_admin', 'admin', 'crm_manager', 'crm_agent', 'marketing_manager', 'viewer')),
  branch_id VARCHAR(64) REFERENCES public.branches(id) ON DELETE SET NULL,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  max_concurrent_chats INTEGER NOT NULL DEFAULT 15 CHECK (max_concurrent_chats > 0),
  active_chats_count INTEGER NOT NULL DEFAULT 0 CHECK (active_chats_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wa_agents_role_avail ON public.whatsapp_agents (crm_role, is_available);

-- ------------------------------------------------------------------------------
-- 3. WHATSAPP CONTACTS (AUTO-LINKED & DEDUPLICATED BY NORMALIZED E.164 PHONE)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_e164 VARCHAR(24) NOT NULL UNIQUE,
  customer_user_id VARCHAR(120) REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  branch_id VARCHAR(64) REFERENCES public.branches(id) ON DELETE SET NULL,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(160),
  source VARCHAR(48) NOT NULL DEFAULT 'inbound_whatsapp'
    CHECK (source IN ('inbound_whatsapp', 'storefront_sync', 'order_checkout', 'manual', 'csv_xlsx_import', 'campaign_upload')),
  customer_category VARCHAR(32) NOT NULL DEFAULT 'new'
    CHECK (customer_category IN ('new', 'returning', 'vip', 'high_value', 'inactive', 'lead')),
  assigned_agent_id UUID REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL,
  total_orders INTEGER NOT NULL DEFAULT 0 CHECK (total_orders >= 0),
  total_purchase_value NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (total_purchase_value >= 0),
  last_order_at TIMESTAMPTZ,
  last_interaction_at TIMESTAMPTZ,
  has_abandoned_cart BOOLEAN NOT NULL DEFAULT FALSE,
  abandoned_cart_value NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  consent_status VARCHAR(24) NOT NULL DEFAULT 'unknown'
    CHECK (consent_status IN ('opted_in', 'opted_out', 'unknown', 'suppressed')),
  marketing_opt_in_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wa_contacts_customer_id ON public.whatsapp_contacts (customer_user_id);
CREATE INDEX IF NOT EXISTS idx_wa_contacts_category_consent ON public.whatsapp_contacts (customer_category, consent_status);
CREATE INDEX IF NOT EXISTS idx_wa_contacts_assigned_agent ON public.whatsapp_contacts (assigned_agent_id);
CREATE INDEX IF NOT EXISTS idx_wa_contacts_last_interaction ON public.whatsapp_contacts (last_interaction_at DESC);

-- ------------------------------------------------------------------------------
-- 4. TAGS & CONTACT-TAG MAPPING
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(64) NOT NULL UNIQUE,
  color VARCHAR(24) NOT NULL DEFAULT 'slate',
  description VARCHAR(240),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.whatsapp_contact_tags (
  contact_id UUID NOT NULL REFERENCES public.whatsapp_contacts(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES public.whatsapp_tags(id) ON DELETE CASCADE,
  added_by VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  PRIMARY KEY (contact_id, tag_id)
);

-- ------------------------------------------------------------------------------
-- 5. WHATSAPP CONVERSATIONS (TEAM INBOX + 24-HOUR SERVICE WINDOW TRACKING)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id UUID NOT NULL REFERENCES public.whatsapp_contacts(id) ON DELETE CASCADE,
  branch_id VARCHAR(64) REFERENCES public.branches(id) ON DELETE SET NULL,
  assigned_agent_id UUID REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'pending_reply', 'resolved', 'closed')),
  priority VARCHAR(16) NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  unread_count INTEGER NOT NULL DEFAULT 0 CHECK (unread_count >= 0),
  last_message_preview TEXT,
  last_message_direction VARCHAR(16) CHECK (last_message_direction IN ('inbound', 'outbound', 'internal')),
  last_message_at TIMESTAMPTZ,
  last_inbound_at TIMESTAMPTZ,
  customer_service_window_expires_at TIMESTAMPTZ,
  ai_intent VARCHAR(64),
  ai_sentiment VARCHAR(24) CHECK (ai_sentiment IS NULL OR ai_sentiment IN ('positive', 'neutral', 'frustrated', 'angry')),
  ai_category VARCHAR(64),
  ai_summary TEXT,
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  resolved_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wa_conv_contact ON public.whatsapp_conversations (contact_id);
CREATE INDEX IF NOT EXISTS idx_wa_conv_agent_status ON public.whatsapp_conversations (assigned_agent_id, status);
CREATE INDEX IF NOT EXISTS idx_wa_conv_last_msg ON public.whatsapp_conversations (last_message_at DESC);

-- ------------------------------------------------------------------------------
-- 6. WHATSAPP MESSAGES & APPEND-ONLY DELIVERY/READ STATUS LEDGER
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES public.whatsapp_contacts(id) ON DELETE CASCADE,
  meta_message_id VARCHAR(160) UNIQUE,
  idempotency_key VARCHAR(160) UNIQUE,
  direction VARCHAR(16) NOT NULL CHECK (direction IN ('inbound', 'outbound', 'internal')),
  message_type VARCHAR(24) NOT NULL DEFAULT 'text'
    CHECK (message_type IN ('text', 'image', 'video', 'document', 'audio', 'template', 'interactive', 'internal_note')),
  body TEXT NOT NULL DEFAULT '',
  media_id VARCHAR(160),
  media_mime_type VARCHAR(120),
  media_filename VARCHAR(240),
  media_caption TEXT,
  template_name VARCHAR(120),
  template_language VARCHAR(16),
  template_variables JSONB,
  sender_agent_id UUID REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL,
  sender_name VARCHAR(160),
  status VARCHAR(24) NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'received', 'internal')),
  error_code VARCHAR(48),
  error_message TEXT,
  is_ai_assisted BOOLEAN NOT NULL DEFAULT FALSE,
  campaign_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wa_msgs_conv_created ON public.whatsapp_messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_wa_msgs_contact ON public.whatsapp_messages (contact_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wa_msgs_status ON public.whatsapp_messages (status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.whatsapp_message_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID REFERENCES public.whatsapp_messages(id) ON DELETE CASCADE,
  meta_message_id VARCHAR(160) NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('queued', 'sent', 'delivered', 'read', 'failed')),
  recipient_phone VARCHAR(24),
  error_code VARCHAR(48),
  error_title TEXT,
  raw_timestamp TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wa_msg_status_meta_id ON public.whatsapp_message_status (meta_message_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 7. WHATSAPP TEMPLATES (META APPROVAL STATUS STRICTLY ENFORCED)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meta_template_id VARCHAR(120),
  name VARCHAR(128) NOT NULL,
  language VARCHAR(16) NOT NULL DEFAULT 'en_IN',
  category VARCHAR(24) NOT NULL CHECK (category IN ('MARKETING', 'UTILITY', 'AUTHENTICATION')),
  header_type VARCHAR(16) NOT NULL DEFAULT 'NONE' CHECK (header_type IN ('NONE', 'TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT')),
  header_text TEXT,
  body_text TEXT NOT NULL,
  footer_text VARCHAR(120),
  variables JSONB NOT NULL DEFAULT '[]'::jsonb,
  buttons JSONB NOT NULL DEFAULT '[]'::jsonb,
  meta_status VARCHAR(24) NOT NULL DEFAULT 'DRAFT'
    CHECK (meta_status IN ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'PAUSED', 'DISABLED')),
  rejection_reason TEXT,
  last_synced_at TIMESTAMPTZ,
  created_by VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (name, language)
);

CREATE INDEX IF NOT EXISTS idx_wa_templates_status_cat ON public.whatsapp_templates (meta_status, category);

-- ------------------------------------------------------------------------------
-- 8. DYNAMIC CUSTOMER SEGMENTS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_segments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  system_key VARCHAR(64) UNIQUE,
  filter_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 9. WHATSAPP CAMPAIGNS & DEDUPLICATED RECIPIENT DELIVERY QUEUE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  description TEXT,
  template_id UUID NOT NULL REFERENCES public.whatsapp_templates(id) ON DELETE RESTRICT,
  segment_id UUID REFERENCES public.whatsapp_segments(id) ON DELETE SET NULL,
  target_mode VARCHAR(24) NOT NULL DEFAULT 'segment'
    CHECK (target_mode IN ('segment', 'contacts', 'uploaded_list')),
  variable_mapping JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(24) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'scheduled', 'processing', 'completed', 'partially_failed', 'failed', 'cancelled', 'paused')),
  scheduled_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  rate_limit_per_minute INTEGER NOT NULL DEFAULT 40 CHECK (rate_limit_per_minute BETWEEN 1 AND 1000),
  total_recipients INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  delivered_count INTEGER NOT NULL DEFAULT 0,
  read_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  skipped_opt_out_count INTEGER NOT NULL DEFAULT 0,
  converted_orders_count INTEGER NOT NULL DEFAULT 0,
  attributed_revenue NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
  created_by VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wa_campaigns_status_sched ON public.whatsapp_campaigns (status, scheduled_at);

CREATE TABLE IF NOT EXISTS public.whatsapp_campaign_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES public.whatsapp_campaigns(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES public.whatsapp_contacts(id) ON DELETE CASCADE,
  phone_e164 VARCHAR(24) NOT NULL,
  personalized_variables JSONB NOT NULL DEFAULT '[]'::jsonb,
  idempotency_key VARCHAR(160) NOT NULL UNIQUE,
  meta_message_id VARCHAR(160),
  status VARCHAR(24) NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'processing', 'sent', 'delivered', 'read', 'failed', 'skipped_no_opt_in', 'skipped_suppressed', 'cancelled')),
  retry_count INTEGER NOT NULL DEFAULT 0,
  max_retries INTEGER NOT NULL DEFAULT 3,
  next_retry_at TIMESTAMPTZ,
  error_message TEXT,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (campaign_id, contact_id)
);

CREATE INDEX IF NOT EXISTS idx_wa_camp_rec_queue ON public.whatsapp_campaign_recipients (campaign_id, status, next_retry_at);

-- ------------------------------------------------------------------------------
-- 10. CONVERSATION ASSIGNMENTS & CRM TASKS / FOLLOW-UPS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,
  from_agent_id UUID REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL,
  to_agent_id UUID REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL,
  assigned_by VARCHAR(120) NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wa_assignments_conv ON public.whatsapp_assignments (conversation_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.whatsapp_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id UUID REFERENCES public.whatsapp_contacts(id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES public.whatsapp_conversations(id) ON DELETE SET NULL,
  order_id VARCHAR(80),
  title VARCHAR(200) NOT NULL,
  description TEXT,
  task_type VARCHAR(32) NOT NULL DEFAULT 'follow_up'
    CHECK (task_type IN ('follow_up', 'sales_task', 'callback', 'complaint', 'support_case')),
  priority VARCHAR(16) NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status VARCHAR(24) NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')),
  assigned_agent_id UUID REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL,
  due_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_by VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wa_tasks_agent_status ON public.whatsapp_tasks (assigned_agent_id, status, due_at);

-- ------------------------------------------------------------------------------
-- 11. AUTOMATION WORKFLOWS & EXECUTION LOGS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_automations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  description TEXT,
  trigger_event VARCHAR(48) NOT NULL
    CHECK (trigger_event IN (
      'customer_registered',
      'order_placed',
      'payment_succeeded',
      'payment_failed',
      'order_packed',
      'order_dispatched',
      'order_delivered',
      'order_cancelled',
      'inbound_message',
      'customer_inactive'
    )),
  condition_logic VARCHAR(8) NOT NULL DEFAULT 'AND' CHECK (condition_logic IN ('AND', 'OR')),
  conditions JSONB NOT NULL DEFAULT '[]'::jsonb,
  actions JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  allow_ai_auto_reply BOOLEAN NOT NULL DEFAULT FALSE,
  max_retries INTEGER NOT NULL DEFAULT 2,
  execution_count INTEGER NOT NULL DEFAULT 0,
  last_executed_at TIMESTAMPTZ,
  created_by VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wa_automations_trigger ON public.whatsapp_automations (trigger_event, is_enabled);

CREATE TABLE IF NOT EXISTS public.whatsapp_automation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  automation_id UUID NOT NULL REFERENCES public.whatsapp_automations(id) ON DELETE CASCADE,
  trigger_event VARCHAR(48) NOT NULL,
  contact_id UUID REFERENCES public.whatsapp_contacts(id) ON DELETE SET NULL,
  conversation_id UUID REFERENCES public.whatsapp_conversations(id) ON DELETE SET NULL,
  order_id VARCHAR(80),
  status VARCHAR(24) NOT NULL CHECK (status IN ('executed', 'skipped', 'retrying', 'failed')),
  retry_attempt INTEGER NOT NULL DEFAULT 0,
  actions_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wa_auto_logs_auto ON public.whatsapp_automation_logs (automation_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 12. OPT-IN CONSENT LEDGER, SUPPRESSION LIST & IMMUTABLE AUDIT LOGS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_opt_ins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id UUID NOT NULL REFERENCES public.whatsapp_contacts(id) ON DELETE CASCADE,
  phone_e164 VARCHAR(24) NOT NULL,
  consent_action VARCHAR(16) NOT NULL CHECK (consent_action IN ('opted_in', 'opted_out')),
  channel_source VARCHAR(64) NOT NULL,
  proof_reference TEXT,
  recorded_by VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wa_opt_ins_contact ON public.whatsapp_opt_ins (contact_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.whatsapp_suppression_list (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_e164 VARCHAR(24) NOT NULL UNIQUE,
  contact_id UUID REFERENCES public.whatsapp_contacts(id) ON DELETE SET NULL,
  reason VARCHAR(64) NOT NULL DEFAULT 'customer_stop_request',
  trigger_keyword VARCHAR(48),
  source VARCHAR(48) NOT NULL DEFAULT 'inbound_whatsapp',
  created_by VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.whatsapp_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id VARCHAR(120) NOT NULL,
  actor_name VARCHAR(160) NOT NULL,
  actor_role VARCHAR(64) NOT NULL,
  action VARCHAR(80) NOT NULL,
  resource_type VARCHAR(48) NOT NULL,
  resource_id VARCHAR(120),
  ip_address VARCHAR(64),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wa_audit_created ON public.whatsapp_audit_logs (created_at DESC);

-- Enforce strict append-only immutability on whatsapp_audit_logs
CREATE OR REPLACE FUNCTION public.prevent_whatsapp_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'whatsapp_audit_logs is strictly append-only and cannot be modified or deleted.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_whatsapp_audit_logs_append_only ON public.whatsapp_audit_logs;
CREATE TRIGGER trg_whatsapp_audit_logs_append_only
BEFORE UPDATE OR DELETE ON public.whatsapp_audit_logs
FOR EACH ROW EXECUTE FUNCTION public.prevent_whatsapp_audit_mutation();

-- ------------------------------------------------------------------------------
-- 13. ROW LEVEL SECURITY (FORCE RLS — STRICT BACKEND SERVICE_ROLE & RBAC ISOLATION)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'whatsapp_integrations',
    'whatsapp_agents',
    'whatsapp_contacts',
    'whatsapp_tags',
    'whatsapp_contact_tags',
    'whatsapp_conversations',
    'whatsapp_messages',
    'whatsapp_message_status',
    'whatsapp_templates',
    'whatsapp_segments',
    'whatsapp_campaigns',
    'whatsapp_campaign_recipients',
    'whatsapp_assignments',
    'whatsapp_tasks',
    'whatsapp_automations',
    'whatsapp_automation_logs',
    'whatsapp_opt_ins',
    'whatsapp_suppression_list',
    'whatsapp_audit_logs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', 'service_role_all_' || tbl, tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
      'service_role_all_' || tbl,
      tbl
    );
  END LOOP;
END $$;

COMMIT;

-- ==============================================================================
-- ROLLBACK NOTES (MANUAL — ONLY IF REVERTING WHATSAPP CRM MODULE)
-- DROP TABLE IF EXISTS
--   public.whatsapp_audit_logs, public.whatsapp_suppression_list, public.whatsapp_opt_ins,
--   public.whatsapp_automation_logs, public.whatsapp_automations, public.whatsapp_tasks,
--   public.whatsapp_assignments, public.whatsapp_campaign_recipients, public.whatsapp_campaigns,
--   public.whatsapp_segments, public.whatsapp_templates, public.whatsapp_message_status,
--   public.whatsapp_messages, public.whatsapp_conversations, public.whatsapp_contact_tags,
--   public.whatsapp_tags, public.whatsapp_contacts, public.whatsapp_agents,
--   public.whatsapp_integrations CASCADE;
-- ==============================================================================
