import { getAdminAuthHeaders, getAdminServerToken } from '../utils/adminServerAuth';
import type {
  WhatsAppAgentRecord,
  WhatsAppAiAssistResult,
  WhatsAppAuditLogRecord,
  WhatsAppAutomationAction,
  WhatsAppAutomationCondition,
  WhatsAppAutomationLogRecord,
  WhatsAppAutomationRecord,
  WhatsAppAutomationTrigger,
  WhatsAppCampaignRecipientRecord,
  WhatsAppCampaignRecord,
  WhatsAppContactRecord,
  WhatsAppConversationListItem,
  WhatsAppDashboardAnalytics,
  WhatsAppIntegrationPublicView,
  WhatsAppMessageRecord,
  WhatsAppSegmentFilterRules,
  WhatsAppSegmentRecord,
  WhatsAppSuppressionRecord,
  WhatsAppTagRecord,
  WhatsAppTaskRecord,
  WhatsAppTemplateRecord,
} from '../types/whatsappCrm';

function hasActiveAdminServerToken(): boolean {
  return Boolean(getAdminServerToken());
}

function authHeaders(isJson = true): Record<string, string> {
  const base: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...getAdminAuthHeaders(),
  };
  if (isJson) {
    base['Content-Type'] = 'application/json';
  }
  return base;
}

function fetchWithCredentials(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetch(input, { ...init, credentials: 'include' });
}

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }
  return data as T;
}

export function isWhatsAppSessionReady(): boolean {
  return hasActiveAdminServerToken();
}

// ---------------------------------------------------------------------------
// 1. Integration Settings & Connection Test
// ---------------------------------------------------------------------------
export async function fetchWhatsAppIntegration(): Promise<WhatsAppIntegrationPublicView> {
  const res = await fetchWithCredentials('/api/whatsapp/integration', {
    headers: authHeaders(false),
  });
  const data = await handleJson<{ ok: true; integration: WhatsAppIntegrationPublicView }>(res);
  return data.integration;
}

export async function saveWhatsAppIntegration(payload: {
  businessAccountName?: string;
  wabaId?: string;
  phoneNumberId?: string;
  displayPhoneNumber?: string;
  apiVersion?: string;
  accessToken?: string;
  appSecret?: string;
  webhookVerifyToken?: string;
  webhookUrl?: string;
  aiAutoSuggestionsEnabled?: boolean;
  isActive?: boolean;
}): Promise<WhatsAppIntegrationPublicView> {
  const res = await fetchWithCredentials('/api/whatsapp/integration', {
    method: 'PUT',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ ok: true; integration: WhatsAppIntegrationPublicView }>(res);
  return data.integration;
}

export async function testWhatsAppMetaConnection(): Promise<{
  ok: boolean;
  message?: string;
  error?: string;
  details?: Record<string, unknown>;
  integration: WhatsAppIntegrationPublicView;
}> {
  const res = await fetchWithCredentials('/api/whatsapp/integration/test', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data.integration) {
    throw new Error(data?.error || `Connection test failed (${res.status})`);
  }
  return data;
}

// ---------------------------------------------------------------------------
// 2. Dashboard Analytics, Reports & Audit Logs
// ---------------------------------------------------------------------------
export async function fetchWhatsAppAnalytics(params?: {
  preset?: string;
  from?: string;
  to?: string;
}): Promise<WhatsAppDashboardAnalytics> {
  const qs = new URLSearchParams();
  if (params?.preset) qs.set('preset', params.preset);
  if (params?.from) qs.set('from', params.from);
  if (params?.to) qs.set('to', params.to);
  const res = await fetchWithCredentials(`/api/whatsapp/analytics/dashboard?${qs.toString()}`, {
    headers: authHeaders(false),
  });
  const data = await handleJson<{ ok: true; analytics: WhatsAppDashboardAnalytics }>(res);
  return data.analytics;
}

export async function exportWhatsAppReport(payload: {
  reportType:
    | 'agent_performance'
    | 'campaign_performance'
    | 'customer_engagement'
    | 'message_delivery'
    | 'failed_messages';
  format: 'xlsx' | 'csv';
  preset?: string;
  from?: string;
  to?: string;
}): Promise<{ filename: string; blob: Blob }> {
  const res = await fetchWithCredentials('/api/whatsapp/reports/export', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Export failed (${res.status})`);
  }
  const blob = await res.blob();
  const cd = res.headers.get('content-disposition') || '';
  const match = cd.match(/filename="([^"]+)"/i);
  const filename = match?.[1] || `whatsapp-${payload.reportType}.${payload.format}`;
  return { filename, blob };
}

export async function fetchWhatsAppAuditLogs(limit = 100): Promise<WhatsAppAuditLogRecord[]> {
  const res = await fetchWithCredentials(`/api/whatsapp/audit-logs?limit=${limit}`, {
    headers: authHeaders(false),
  });
  const data = await handleJson<{ ok: true; logs: WhatsAppAuditLogRecord[] }>(res);
  return data.logs;
}

// ---------------------------------------------------------------------------
// 3. Agents, Tags, Team Inbox & Messaging
// ---------------------------------------------------------------------------
export async function fetchWhatsAppAgents(): Promise<WhatsAppAgentRecord[]> {
  const res = await fetchWithCredentials('/api/whatsapp/agents', { headers: authHeaders(false) });
  const data = await handleJson<{ ok: true; agents: WhatsAppAgentRecord[] }>(res);
  return data.agents;
}

export async function upsertWhatsAppAgent(payload: {
  userId: string;
  name: string;
  email?: string;
  crmRole: 'crm_manager' | 'crm_agent' | 'crm_viewer';
  isOnline?: boolean;
  maxConcurrentChats?: number;
}): Promise<WhatsAppAgentRecord> {
  const res = await fetchWithCredentials('/api/whatsapp/agents', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ ok: true; agent: WhatsAppAgentRecord }>(res);
  return data.agent;
}

export async function fetchWhatsAppTags(): Promise<WhatsAppTagRecord[]> {
  const res = await fetchWithCredentials('/api/whatsapp/tags', { headers: authHeaders(false) });
  const data = await handleJson<{ ok: true; tags: WhatsAppTagRecord[] }>(res);
  return data.tags;
}

export async function fetchWhatsAppConversations(params?: {
  view?: 'my' | 'unassigned' | 'all';
  status?: string;
  priority?: string;
  search?: string;
  tag?: string;
}): Promise<WhatsAppConversationListItem[]> {
  const qs = new URLSearchParams();
  if (params?.view) qs.set('view', params.view);
  if (params?.status) qs.set('status', params.status);
  if (params?.priority) qs.set('priority', params.priority);
  if (params?.search) qs.set('search', params.search);
  if (params?.tag) qs.set('tag', params.tag);
  const res = await fetchWithCredentials(`/api/whatsapp/conversations?${qs.toString()}`, {
    headers: authHeaders(false),
  });
  const data = await handleJson<{ ok: true; conversations: WhatsAppConversationListItem[] }>(res);
  return data.conversations;
}

export async function openConversationForContact(
  contactId: string
): Promise<WhatsAppConversationListItem> {
  const res = await fetchWithCredentials('/api/whatsapp/conversations/open', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({ contactId }),
  });
  const data = await handleJson<{ ok: true; conversation: WhatsAppConversationListItem }>(res);
  return data.conversation;
}

export async function fetchConversationDetail(
  conversationId: string,
  markAsRead = true
): Promise<{
  conversation: WhatsAppConversationListItem;
  messages: WhatsAppMessageRecord[];
  tasks: WhatsAppTaskRecord[];
}> {
  const res = await fetchWithCredentials(
    `/api/whatsapp/conversations/${encodeURIComponent(conversationId)}?markAsRead=${markAsRead ? 'true' : 'false'}`,
    { headers: authHeaders(false) }
  );
  return handleJson(res);
}

export async function updateConversationMetadata(
  conversationId: string,
  payload: {
    status?: 'open' | 'pending_reply' | 'resolved' | 'closed';
    priority?: 'low' | 'normal' | 'high' | 'urgent';
    tags?: string[];
  }
): Promise<WhatsAppConversationListItem> {
  const res = await fetchWithCredentials(`/api/whatsapp/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'PATCH',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ ok: true; conversation: WhatsAppConversationListItem }>(res);
  return data.conversation;
}

export async function assignWhatsAppConversation(
  conversationId: string,
  toAgentId: string | null,
  reason?: string
): Promise<WhatsAppConversationListItem> {
  const res = await fetchWithCredentials(
    `/api/whatsapp/conversations/${encodeURIComponent(conversationId)}/assign`,
    {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ toAgentId, reason }),
    }
  );
  const data = await handleJson<{ ok: true; conversation: WhatsAppConversationListItem }>(res);
  return data.conversation;
}

export async function addConversationInternalNote(
  conversationId: string,
  body: string
): Promise<WhatsAppMessageRecord> {
  const res = await fetchWithCredentials(
    `/api/whatsapp/conversations/${encodeURIComponent(conversationId)}/notes`,
    {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ body }),
    }
  );
  const data = await handleJson<{ ok: true; message: WhatsAppMessageRecord }>(res);
  return data.message;
}

export async function sendConversationMessage(
  conversationId: string,
  payload: {
    messageType: 'text' | 'image' | 'video' | 'document' | 'audio' | 'template';
    body?: string;
    mediaUrl?: string;
    mediaCaption?: string;
    mediaFilename?: string;
    templateId?: string;
    templateVariables?: string[];
    isAiAssisted?: boolean;
  }
): Promise<WhatsAppMessageRecord> {
  const res = await fetchWithCredentials(
    `/api/whatsapp/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify(payload),
    }
  );
  const data = await handleJson<{ ok: true; message: WhatsAppMessageRecord }>(res);
  return data.message;
}

export async function fetchWhatsAppMediaBlobUrl(mediaId: string): Promise<string> {
  const res = await fetchWithCredentials(`/api/whatsapp/media/${encodeURIComponent(mediaId)}`, {
    headers: authHeaders(false),
  });
  if (!res.ok) {
    throw new Error(`Unable to fetch media (${res.status})`);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

// ---------------------------------------------------------------------------
// 4. Contacts, Storefront Sync, Import, Opt-In, Suppression & Segments
// ---------------------------------------------------------------------------
export async function fetchWhatsAppContacts(params?: {
  search?: string;
  category?: string;
  consentStatus?: string;
  segmentId?: string;
}): Promise<WhatsAppContactRecord[]> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.category) qs.set('category', params.category);
  if (params?.consentStatus) qs.set('consentStatus', params.consentStatus);
  if (params?.segmentId) qs.set('segmentId', params.segmentId);
  const res = await fetchWithCredentials(`/api/whatsapp/contacts?${qs.toString()}`, {
    headers: authHeaders(false),
  });
  const data = await handleJson<{ ok: true; contacts: WhatsAppContactRecord[] }>(res);
  return data.contacts;
}

export async function createWhatsAppContact(payload: {
  phone: string;
  name: string;
  email?: string;
  tags?: string[];
  notes?: string;
  consentStatus?: 'opted_in' | 'not_opted_in' | 'opted_out';
  customerCategory?: 'new' | 'returning' | 'vip' | 'inactive' | 'lead';
}): Promise<WhatsAppContactRecord> {
  const res = await fetchWithCredentials('/api/whatsapp/contacts', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ ok: true; contact: WhatsAppContactRecord }>(res);
  return data.contact;
}

export async function syncStorefrontToWhatsApp(payload: {
  customers: Array<{
    id: string;
    name: string;
    phone?: string;
    email?: string;
    whatsappOptIn?: boolean;
  }>;
  orders: Array<{
    id: string;
    customerId?: string;
    customerName?: string;
    customerPhone?: string;
    total: number;
    status: string;
    createdAt: string;
  }>;
}): Promise<{ syncedCount: number; linkedOrdersCount: number; totalContacts: number }> {
  const res = await fetchWithCredentials('/api/whatsapp/contacts/sync-customers', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function importWhatsAppContactsBatch(
  rows: Array<{
    name?: string;
    phone: string;
    email?: string;
    tags?: string[];
    optIn?: boolean;
    notes?: string;
  }>
): Promise<{ imported: number; skipped: number; errors: string[] }> {
  const res = await fetchWithCredentials('/api/whatsapp/contacts/import', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({ rows }),
  });
  return handleJson(res);
}

export async function recordWhatsAppContactOptIn(
  contactId: string,
  status: 'opted_in' | 'opted_out',
  source = 'admin_crm',
  evidenceNote?: string
): Promise<WhatsAppContactRecord> {
  const res = await fetchWithCredentials(`/api/whatsapp/contacts/${encodeURIComponent(contactId)}/opt-in`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({ status, source, evidenceNote }),
  });
  const data = await handleJson<{ ok: true; contact: WhatsAppContactRecord }>(res);
  return data.contact;
}

export async function fetchSuppressionList(): Promise<WhatsAppSuppressionRecord[]> {
  const res = await fetchWithCredentials('/api/whatsapp/suppression', { headers: authHeaders(false) });
  const data = await handleJson<{ ok: true; list: WhatsAppSuppressionRecord[] }>(res);
  return data.list;
}

export async function addSuppressionNumber(
  phone: string,
  reason?: string
): Promise<WhatsAppSuppressionRecord> {
  const res = await fetchWithCredentials('/api/whatsapp/suppression', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({ phone, reason }),
  });
  const data = await handleJson<{ ok: true; record: WhatsAppSuppressionRecord }>(res);
  return data.record;
}

export async function removeSuppressionNumber(phone: string): Promise<void> {
  const res = await fetchWithCredentials(`/api/whatsapp/suppression/${encodeURIComponent(phone)}`, {
    method: 'DELETE',
    headers: authHeaders(false),
  });
  await handleJson(res);
}

export async function fetchWhatsAppSegments(): Promise<WhatsAppSegmentRecord[]> {
  const res = await fetchWithCredentials('/api/whatsapp/segments', { headers: authHeaders(false) });
  const data = await handleJson<{ ok: true; segments: WhatsAppSegmentRecord[] }>(res);
  return data.segments;
}

export async function createWhatsAppSegment(payload: {
  name: string;
  description?: string;
  filterRules: WhatsAppSegmentFilterRules;
}): Promise<WhatsAppSegmentRecord> {
  const res = await fetchWithCredentials('/api/whatsapp/segments', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ ok: true; segment: WhatsAppSegmentRecord }>(res);
  return data.segment;
}

export async function previewWhatsAppSegment(
  filterRules: WhatsAppSegmentFilterRules
): Promise<{ count: number; sample: WhatsAppContactRecord[] }> {
  const res = await fetchWithCredentials('/api/whatsapp/segments/preview', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({ filterRules }),
  });
  return handleJson(res);
}

// ---------------------------------------------------------------------------
// 5. Templates & Live Meta Sync
// ---------------------------------------------------------------------------
export async function fetchWhatsAppTemplates(params?: {
  category?: string;
  status?: string;
}): Promise<WhatsAppTemplateRecord[]> {
  const qs = new URLSearchParams();
  if (params?.category) qs.set('category', params.category);
  if (params?.status) qs.set('status', params.status);
  const res = await fetchWithCredentials(`/api/whatsapp/templates?${qs.toString()}`, {
    headers: authHeaders(false),
  });
  const data = await handleJson<{ ok: true; templates: WhatsAppTemplateRecord[] }>(res);
  return data.templates;
}

export async function createWhatsAppTemplateDraft(payload: {
  name: string;
  language?: string;
  category: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
  headerType?: 'NONE' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT';
  headerText?: string;
  bodyText: string;
  footerText?: string;
  buttons?: Array<{
    type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER';
    text: string;
    url?: string;
    phoneNumber?: string;
  }>;
}): Promise<WhatsAppTemplateRecord> {
  const res = await fetchWithCredentials('/api/whatsapp/templates', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ ok: true; template: WhatsAppTemplateRecord }>(res);
  return data.template;
}

export async function deleteWhatsAppTemplate(templateId: string): Promise<void> {
  const res = await fetchWithCredentials(`/api/whatsapp/templates/${encodeURIComponent(templateId)}`, {
    method: 'DELETE',
    headers: authHeaders(false),
  });
  await handleJson(res);
}

export async function syncWhatsAppTemplatesFromMeta(): Promise<{
  syncedCount: number;
  approvedCount: number;
  templates: WhatsAppTemplateRecord[];
}> {
  const res = await fetchWithCredentials('/api/whatsapp/templates/sync-meta', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({}),
  });
  return handleJson(res);
}

// ---------------------------------------------------------------------------
// 6. Campaigns
// ---------------------------------------------------------------------------
export async function fetchWhatsAppCampaigns(): Promise<WhatsAppCampaignRecord[]> {
  const res = await fetchWithCredentials('/api/whatsapp/campaigns', { headers: authHeaders(false) });
  const data = await handleJson<{ ok: true; campaigns: WhatsAppCampaignRecord[] }>(res);
  return data.campaigns;
}

export async function fetchWhatsAppCampaignDetail(campaignId: string): Promise<{
  campaign: WhatsAppCampaignRecord;
  recipients: WhatsAppCampaignRecipientRecord[];
}> {
  const res = await fetchWithCredentials(`/api/whatsapp/campaigns/${encodeURIComponent(campaignId)}`, {
    headers: authHeaders(false),
  });
  return handleJson(res);
}

export async function createWhatsAppCampaign(payload: {
  name: string;
  description?: string;
  templateId: string;
  targetMode: 'segment' | 'contacts' | 'uploaded_list';
  segmentId?: string | null;
  targetContactIds?: string[];
  uploadedPhones?: Array<{ name?: string; phone: string }>;
  variableMapping?: Record<string, string>;
  scheduledAt?: string | null;
  rateLimitPerMinute?: number;
}): Promise<WhatsAppCampaignRecord> {
  const res = await fetchWithCredentials('/api/whatsapp/campaigns', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ ok: true; campaign: WhatsAppCampaignRecord }>(res);
  return data.campaign;
}

export async function sendWhatsAppCampaignNow(campaignId: string): Promise<{
  campaign: WhatsAppCampaignRecord;
  recipients: WhatsAppCampaignRecipientRecord[];
}> {
  const res = await fetchWithCredentials(`/api/whatsapp/campaigns/${encodeURIComponent(campaignId)}/send`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({}),
  });
  return handleJson(res);
}

export async function scheduleWhatsAppCampaign(
  campaignId: string,
  scheduledAt: string
): Promise<WhatsAppCampaignRecord> {
  const res = await fetchWithCredentials(`/api/whatsapp/campaigns/${encodeURIComponent(campaignId)}/schedule`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({ scheduledAt }),
  });
  const data = await handleJson<{ ok: true; campaign: WhatsAppCampaignRecord }>(res);
  return data.campaign;
}

export async function pauseWhatsAppCampaign(campaignId: string): Promise<WhatsAppCampaignRecord> {
  const res = await fetchWithCredentials(`/api/whatsapp/campaigns/${encodeURIComponent(campaignId)}/pause`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({}),
  });
  const data = await handleJson<{ ok: true; campaign: WhatsAppCampaignRecord }>(res);
  return data.campaign;
}

export async function cancelWhatsAppCampaign(campaignId: string): Promise<WhatsAppCampaignRecord> {
  const res = await fetchWithCredentials(`/api/whatsapp/campaigns/${encodeURIComponent(campaignId)}/cancel`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({}),
  });
  const data = await handleJson<{ ok: true; campaign: WhatsAppCampaignRecord }>(res);
  return data.campaign;
}

export async function sendWhatsAppCampaignTest(
  campaignId: string,
  testPhone: string
): Promise<WhatsAppMessageRecord> {
  const res = await fetchWithCredentials(`/api/whatsapp/campaigns/${encodeURIComponent(campaignId)}/test-send`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({ testPhone }),
  });
  const data = await handleJson<{ ok: true; message: WhatsAppMessageRecord }>(res);
  return data.message;
}

// ---------------------------------------------------------------------------
// 7. Automations & Storefront Order Trigger Hook
// ---------------------------------------------------------------------------
export async function fetchWhatsAppAutomations(): Promise<WhatsAppAutomationRecord[]> {
  const res = await fetchWithCredentials('/api/whatsapp/automations', { headers: authHeaders(false) });
  const data = await handleJson<{ ok: true; automations: WhatsAppAutomationRecord[] }>(res);
  return data.automations;
}

export async function fetchWhatsAppAutomationLogs(
  limit = 100
): Promise<WhatsAppAutomationLogRecord[]> {
  const res = await fetchWithCredentials(`/api/whatsapp/automations/logs?limit=${limit}`, {
    headers: authHeaders(false),
  });
  const data = await handleJson<{ ok: true; logs: WhatsAppAutomationLogRecord[] }>(res);
  return data.logs;
}

export async function createWhatsAppAutomation(payload: {
  name: string;
  description?: string;
  triggerEvent: WhatsAppAutomationTrigger;
  conditionLogic?: 'AND' | 'OR';
  conditions?: WhatsAppAutomationCondition[];
  actions: WhatsAppAutomationAction[];
  isEnabled?: boolean;
}): Promise<WhatsAppAutomationRecord> {
  const res = await fetchWithCredentials('/api/whatsapp/automations', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ ok: true; automation: WhatsAppAutomationRecord }>(res);
  return data.automation;
}

export async function updateWhatsAppAutomation(
  automationId: string,
  payload: Partial<WhatsAppAutomationRecord>
): Promise<WhatsAppAutomationRecord> {
  const res = await fetchWithCredentials(`/api/whatsapp/automations/${encodeURIComponent(automationId)}`, {
    method: 'PATCH',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ ok: true; automation: WhatsAppAutomationRecord }>(res);
  return data.automation;
}

export async function deleteWhatsAppAutomation(automationId: string): Promise<void> {
  const res = await fetchWithCredentials(`/api/whatsapp/automations/${encodeURIComponent(automationId)}`, {
    method: 'DELETE',
    headers: authHeaders(false),
  });
  await handleJson(res);
}

export async function triggerWhatsAppAutomationEvent(payload: {
  triggerType: WhatsAppAutomationTrigger;
  phone?: string;
  contactId?: string;
  conversationId?: string;
  customerName?: string;
  orderId?: string;
  orderValue?: number;
  paymentStatus?: string;
  messageText?: string;
  metadata?: Record<string, unknown>;
}): Promise<{ matched: number; logs: WhatsAppAutomationLogRecord[] }> {
  if (!hasActiveAdminServerToken()) {
    return { matched: 0, logs: [] };
  }
  const res = await fetchWithCredentials('/api/whatsapp/automations/trigger', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({
      ...payload,
      triggerEvent: payload.triggerType,
    }),
  });
  return handleJson(res);
}

// ---------------------------------------------------------------------------
// 8. CRM Tasks & Follow-Ups
// ---------------------------------------------------------------------------
export async function fetchWhatsAppTasks(params?: {
  status?: string;
  assignedAgentId?: string;
  taskType?: string;
}): Promise<WhatsAppTaskRecord[]> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.assignedAgentId) qs.set('assignedAgentId', params.assignedAgentId);
  if (params?.taskType) qs.set('taskType', params.taskType);
  const res = await fetchWithCredentials(`/api/whatsapp/tasks?${qs.toString()}`, {
    headers: authHeaders(false),
  });
  const data = await handleJson<{ ok: true; tasks: WhatsAppTaskRecord[] }>(res);
  return data.tasks;
}

export async function createWhatsAppTask(payload: {
  title: string;
  description?: string;
  taskType?: 'follow_up' | 'sales' | 'callback' | 'complaint' | 'support_case';
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  contactId?: string | null;
  conversationId?: string | null;
  orderId?: string | null;
  assignedAgentId?: string | null;
  dueAt?: string | null;
}): Promise<WhatsAppTaskRecord> {
  const res = await fetchWithCredentials('/api/whatsapp/tasks', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ ok: true; task: WhatsAppTaskRecord }>(res);
  return data.task;
}

export async function updateWhatsAppTask(
  taskId: string,
  payload: {
    status?: 'open' | 'in_progress' | 'completed' | 'cancelled';
    priority?: 'low' | 'normal' | 'high' | 'urgent';
    assignedAgentId?: string | null;
    dueAt?: string | null;
    title?: string;
    description?: string;
  }
): Promise<WhatsAppTaskRecord> {
  const res = await fetchWithCredentials(`/api/whatsapp/tasks/${encodeURIComponent(taskId)}`, {
    method: 'PATCH',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ ok: true; task: WhatsAppTaskRecord }>(res);
  return data.task;
}

// ---------------------------------------------------------------------------
// 9. Gemini AI WhatsApp CRM Assistant (Human-in-the-loop only)
// ---------------------------------------------------------------------------
export async function requestWhatsAppAiAssistance(payload: {
  conversationId: string;
  customerOrders?: Array<{
    id: string;
    status: string;
    paymentMethod?: string;
    paymentStatus?: string;
    total: number;
  }>;
  catalogProducts?: Array<{
    name: string;
    brand?: string;
    price: number;
    stock?: number;
  }>;
}): Promise<WhatsAppAiAssistResult> {
  const res = await fetchWithCredentials('/api/whatsapp/ai/assist', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ ok: true; assistance: WhatsAppAiAssistResult }>(res);
  return data.assistance;
}

// ---------------------------------------------------------------------------
// 10. Authenticated SSE Real-Time Subscription (Bearer Header, zero token in URL)
// ---------------------------------------------------------------------------
export function subscribeWhatsAppEvents(
  onEvent: (eventType: string, payload: Record<string, unknown>) => void
): () => void {
  const controller = new AbortController();
  let stopped = false;

  const start = async () => {
    while (!stopped) {
      if (!hasActiveAdminServerToken()) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      try {
        const res = await fetchWithCredentials('/api/whatsapp/events/stream', {
          headers: {
            Accept: 'text/event-stream',
            ...getAdminAuthHeaders(),
          },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          await new Promise((r) => setTimeout(r, 4000));
          continue;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let currentEvent = 'message';
        while (!stopped) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || line.startsWith(':')) continue;
            if (line.startsWith('event:')) {
              currentEvent = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              const jsonStr = line.slice(5).trim();
              try {
                const parsed = JSON.parse(jsonStr);
                onEvent(currentEvent, parsed);
              } catch {
                // ignore malformed chunk
              }
            }
          }
        }
      } catch {
        if (stopped) break;
        await new Promise((r) => setTimeout(r, 4000));
      }
    }
  };

  void start();
  return () => {
    stopped = true;
    controller.abort();
  };
}
