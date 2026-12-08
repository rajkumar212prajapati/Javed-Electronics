export type WhatsAppConnectionStatus = 'not_connected' | 'connected' | 'error';

export type WhatsAppConversationStatus = 'open' | 'pending_reply' | 'resolved' | 'closed';
export type WhatsAppPriority = 'low' | 'normal' | 'high' | 'urgent';
export type WhatsAppMessageDirection = 'inbound' | 'outbound' | 'internal';
export type WhatsAppMessageType =
  | 'text'
  | 'image'
  | 'video'
  | 'document'
  | 'audio'
  | 'template'
  | 'interactive'
  | 'internal_note';

export type WhatsAppMessageDeliveryStatus =
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed'
  | 'received'
  | 'internal';

export type WhatsAppTemplateCategory = 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
export type WhatsAppTemplateHeaderType = 'NONE' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT';
export type WhatsAppTemplateMetaStatus =
  | 'DRAFT'
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'PAUSED'
  | 'DISABLED';

export type WhatsAppCampaignStatus =
  | 'draft'
  | 'scheduled'
  | 'processing'
  | 'completed'
  | 'partially_failed'
  | 'failed'
  | 'cancelled'
  | 'paused';

export type WhatsAppCampaignRecipientStatus =
  | 'queued'
  | 'processing'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed'
  | 'skipped_no_opt_in'
  | 'skipped_suppressed'
  | 'cancelled';

export type WhatsAppContactSource =
  | 'inbound_whatsapp'
  | 'storefront_sync'
  | 'order_checkout'
  | 'manual'
  | 'csv_xlsx_import'
  | 'campaign_upload';

export type WhatsAppCustomerCategory =
  | 'new'
  | 'returning'
  | 'vip'
  | 'high_value'
  | 'inactive'
  | 'lead';

export type WhatsAppConsentStatus = 'opted_in' | 'opted_out' | 'unknown' | 'suppressed';

export type WhatsAppAutomationTrigger =
  | 'customer_registered'
  | 'order_placed'
  | 'payment_succeeded'
  | 'payment_failed'
  | 'order_packed'
  | 'order_dispatched'
  | 'order_delivered'
  | 'order_cancelled'
  | 'inbound_message'
  | 'customer_inactive';

export type WhatsAppAutomationActionType =
  | 'send_template'
  | 'assign_agent'
  | 'add_tag'
  | 'create_task'
  | 'update_contact_category'
  | 'notify_admin'
  | 'internal_note';

export type WhatsAppTaskType =
  | 'follow_up'
  | 'sales_task'
  | 'callback'
  | 'complaint'
  | 'support_case';

export type WhatsAppTaskStatus = 'open' | 'in_progress' | 'completed' | 'cancelled';

export type WhatsAppCrmRole =
  | 'super_admin'
  | 'admin'
  | 'crm_manager'
  | 'crm_agent'
  | 'marketing_manager'
  | 'viewer';

export interface WhatsAppIntegrationPublicView {
  id: string;
  businessAccountName: string;
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string;
  apiVersion: string;
  webhookUrl: string;
  hasAccessToken: boolean;
  accessTokenMasked: string | null;
  hasAppSecret: boolean;
  hasWebhookVerifyToken: boolean;
  credentialSource: 'environment' | 'server_encrypted_store' | 'unconfigured';
  connectionStatus: WhatsAppConnectionStatus;
  lastHealthCheckAt: string | null;
  lastError: string | null;
  updatedAt: string;
}

export interface WhatsAppAgentRecord {
  id: string;
  userId: string;
  name: string;
  email: string;
  crmRole: WhatsAppCrmRole;
  branchId: string | null;
  isAvailable: boolean;
  maxConcurrentChats: number;
  activeChatsCount: number;
  createdAt: string;
}

export interface WhatsAppTagRecord {
  id: string;
  name: string;
  color: string;
  description?: string;
}

export interface WhatsAppContactRecord {
  id: string;
  phoneE164: string;
  customerUserId: string | null;
  branchId: string | null;
  name: string;
  email: string | null;
  source: WhatsAppContactSource;
  customerCategory: WhatsAppCustomerCategory;
  assignedAgentId: string | null;
  totalOrders: number;
  totalPurchaseValue: number;
  lastOrderAt: string | null;
  lastInteractionAt: string | null;
  hasAbandonedCart: boolean;
  abandonedCartValue: number;
  pendingOrdersCount: number;
  cancelledOrdersCount: number;
  deliveredOrdersCount: number;
  consentStatus: WhatsAppConsentStatus;
  marketingOptInAt: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppConversationRecord {
  id: string;
  contactId: string;
  branchId: string | null;
  assignedAgentId: string | null;
  status: WhatsAppConversationStatus;
  priority: WhatsAppPriority;
  unreadCount: number;
  lastMessagePreview: string;
  lastMessageDirection: WhatsAppMessageDirection | null;
  lastMessageAt: string | null;
  lastInboundAt: string | null;
  customerServiceWindowExpiresAt: string | null;
  aiIntent: string | null;
  aiSentiment: 'positive' | 'neutral' | 'frustrated' | 'angry' | null;
  aiCategory: string | null;
  aiSummary: string | null;
  tags: string[];
  resolvedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppConversationListItem extends WhatsAppConversationRecord {
  contact: WhatsAppContactRecord;
  assignedAgent: WhatsAppAgentRecord | null;
  isWindowOpen: boolean;
}

export interface WhatsAppMessageRecord {
  id: string;
  conversationId: string;
  contactId: string;
  metaMessageId: string | null;
  idempotencyKey: string | null;
  direction: WhatsAppMessageDirection;
  messageType: WhatsAppMessageType;
  body: string;
  mediaId: string | null;
  mediaMimeType: string | null;
  mediaFilename: string | null;
  mediaCaption: string | null;
  templateName: string | null;
  templateLanguage: string | null;
  templateVariables: string[] | null;
  senderAgentId: string | null;
  senderName: string | null;
  status: WhatsAppMessageDeliveryStatus;
  errorCode: string | null;
  errorMessage: string | null;
  isAiAssisted: boolean;
  campaignId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppMessageStatusRecord {
  id: string;
  messageId: string | null;
  metaMessageId: string;
  status: 'queued' | 'sent' | 'delivered' | 'read' | 'failed';
  recipientPhone: string | null;
  errorCode: string | null;
  errorTitle: string | null;
  createdAt: string;
}

export interface WhatsAppTemplateButton {
  type: 'URL' | 'QUICK_REPLY' | 'PHONE_NUMBER';
  text: string;
  url?: string;
  phoneNumber?: string;
}

export interface WhatsAppTemplateRecord {
  id: string;
  metaTemplateId: string | null;
  name: string;
  language: string;
  category: WhatsAppTemplateCategory;
  headerType: WhatsAppTemplateHeaderType;
  headerText: string | null;
  bodyText: string;
  footerText: string | null;
  variables: string[];
  buttons: WhatsAppTemplateButton[];
  metaStatus: WhatsAppTemplateMetaStatus;
  rejectionReason: string | null;
  lastSyncedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppSegmentFilterRules {
  customerCategories?: WhatsAppCustomerCategory[];
  consentStatuses?: WhatsAppConsentStatus[];
  minOrders?: number;
  maxOrders?: number;
  minPurchaseValue?: number;
  hasPendingOrders?: boolean;
  hasCancelledOrders?: boolean;
  hasDeliveredOrders?: boolean;
  hasAbandonedCart?: boolean;
  inactiveDays?: number; // 30 / 60 / 90+ days since last order or interaction
  tags?: string[];
  assignedAgentId?: string;
}

export interface WhatsAppSegmentRecord {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  systemKey: string | null;
  filterRules: WhatsAppSegmentFilterRules;
  matchedCount?: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppCampaignRecord {
  id: string;
  name: string;
  description: string;
  templateId: string;
  templateName?: string;
  templateCategory?: WhatsAppTemplateCategory;
  segmentId: string | null;
  targetMode: 'segment' | 'contacts' | 'uploaded_list';
  targetContactIds: string[];
  variableMapping: Record<string, string>;
  status: WhatsAppCampaignStatus;
  scheduledAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  rateLimitPerMinute: number;
  totalRecipients: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  failedCount: number;
  skippedOptOutCount: number;
  convertedOrdersCount: number;
  attributedRevenue: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppCampaignRecipientRecord {
  id: string;
  campaignId: string;
  contactId: string;
  contactName?: string;
  phoneE164: string;
  personalizedVariables: string[];
  idempotencyKey: string;
  metaMessageId: string | null;
  status: WhatsAppCampaignRecipientStatus;
  retryCount: number;
  maxRetries: number;
  nextRetryAt: string | null;
  errorMessage: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppAutomationCondition {
  field:
    | 'order_total'
    | 'payment_method'
    | 'order_status'
    | 'message_text'
    | 'customer_category'
    | 'consent_status'
    | 'inactive_days';
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains';
  value: string;
}

export interface WhatsAppAutomationAction {
  type: WhatsAppAutomationActionType;
  templateId?: string;
  templateVariables?: string[];
  agentId?: string;
  tag?: string;
  taskTitle?: string;
  taskType?: WhatsAppTaskType;
  taskPriority?: WhatsAppPriority;
  contactCategory?: WhatsAppCustomerCategory;
  noteText?: string;
}

export interface WhatsAppAutomationRecord {
  id: string;
  name: string;
  description: string;
  triggerEvent: WhatsAppAutomationTrigger;
  conditionLogic: 'AND' | 'OR';
  conditions: WhatsAppAutomationCondition[];
  actions: WhatsAppAutomationAction[];
  isEnabled: boolean;
  allowAiAutoReply: boolean;
  maxRetries: number;
  executionCount: number;
  lastExecutedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppAutomationLogRecord {
  id: string;
  automationId: string;
  automationName?: string;
  triggerEvent: WhatsAppAutomationTrigger;
  contactId: string | null;
  conversationId: string | null;
  orderId: string | null;
  status: 'executed' | 'skipped' | 'retrying' | 'failed';
  retryAttempt: number;
  actionsSummary: string[];
  errorMessage: string | null;
  createdAt: string;
}

export interface WhatsAppTaskRecord {
  id: string;
  contactId: string | null;
  contactName?: string;
  contactPhone?: string;
  conversationId: string | null;
  orderId: string | null;
  title: string;
  description: string;
  taskType: WhatsAppTaskType;
  priority: WhatsAppPriority;
  status: WhatsAppTaskStatus;
  assignedAgentId: string | null;
  assignedAgentName?: string | null;
  dueAt: string | null;
  completedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppSuppressionRecord {
  id: string;
  phoneE164: string;
  contactId: string | null;
  reason: string;
  triggerKeyword: string | null;
  source: string;
  createdBy: string | null;
  createdAt: string;
}

export interface WhatsAppAuditLogRecord {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  ipAddress: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface WhatsAppDashboardAnalytics {
  dateRange: { preset: string; from: string; to: string };
  kpis: {
    totalContacts: number;
    totalConversations: number;
    activeConversations: number;
    unreadMessages: number;
    pendingCustomerReplies: number;
    resolvedConversations: number;
    totalMessagesSent: number;
    totalMessagesReceived: number;
    campaignDeliveryRate: number;
    readRate: number;
    failedMessages: number;
    customerConversionRate: number;
    optedInContacts: number;
    suppressedContacts: number;
    attributedRevenue: number;
  };
  dailyTrend: Array<{
    date: string;
    sent: number;
    received: number;
    delivered: number;
    read: number;
    failed: number;
  }>;
  agentPerformance: Array<{
    agentId: string;
    agentName: string;
    crmRole: WhatsAppCrmRole;
    assignedConversations: number;
    resolvedConversations: number;
    messagesSent: number;
    openTasks: number;
    completedTasks: number;
  }>;
  campaignSummary: Array<{
    id: string;
    name: string;
    status: WhatsAppCampaignStatus;
    totalRecipients: number;
    sentCount: number;
    deliveredCount: number;
    readCount: number;
    failedCount: number;
    deliveryRate: number;
    readRate: number;
    attributedRevenue: number;
  }>;
}

export interface WhatsAppAiAssistResult {
  summary: string;
  intent: string;
  category: string;
  sentiment: 'positive' | 'neutral' | 'frustrated' | 'angry';
  isComplaint: boolean;
  hasPurchaseInterest: boolean;
  suggestedReplies: string[];
  recommendedProducts: Array<{
    name: string;
    sku?: string;
    price?: number;
    reason: string;
  }>;
  suggestedOffers: string[];
  followUpSuggestions: string[];
  requiresHumanReview: boolean;
}
