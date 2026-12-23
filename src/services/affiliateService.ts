// ============================================================================
// INFLUENCER & AFFILIATE MANAGEMENT SYSTEM — FRONTEND API CLIENT
// Typed REST helpers, Super Admin preview scope support, binary XLSX/CSV download,
// and storefront ?ref= attribution tracking
// ============================================================================

import { getAdminAuthHeaders } from '../utils/adminServerAuth';
import type {
  AffiliateChartSeries,
  AffiliateDashboardKpis,
  AffiliateReportType,
  AttributedOrderItem,
  CommissionRuleRecord,
  CommissionRuleVersionRecord,
  CommissionTransactionRecord,
  DeductionRuleTemplate,
  DeductionType,
  FraudFlagRecord,
  FraudFlagStatus,
  InfluencerAuditLogRecord,
  InfluencerCampaignRecord,
  InfluencerGlobalSettings,
  InfluencerManagerRecord,
  InfluencerNotificationRecord,
  InfluencerRecord,
  InfluencerWalletRecord,
  LeaderboardEntry,
  PayoutMethod,
  PayoutRequestRecord,
  ReferralAttributionRecord,
  ReferralLinkRecord,
  WalletLedgerEntry,
} from '../types/influencerAffiliate';

export interface AffiliatePreviewScope {
  role?: 'influencer' | 'influencer_manager';
  userId?: string;
  email?: string;
}

export interface AffiliateDashboardResponse {
  ok: boolean;
  actor: {
    role: string;
    name: string;
    email?: string;
    influencerId?: string;
    managerId?: string;
  };
  settings: InfluencerGlobalSettings;
  kpis: AffiliateDashboardKpis;
  charts: AffiliateChartSeries;
  attributions: ReferralAttributionRecord[];
  commissionTransactions: CommissionTransactionRecord[];
  walletLedger: WalletLedgerEntry[];
  payoutRequests: PayoutRequestRecord[];
}

export interface InfluencerListItem extends InfluencerRecord {
  assignedManagerName: string;
  wallet: InfluencerWalletRecord;
  metrics: {
    totalClicks: number;
    totalOrders: number;
    deliveredOrders: number;
    revenue: number;
    commissionEarned: number;
    availableBalance: number;
  };
}

export interface CampaignWithPerf extends InfluencerCampaignRecord {
  performance: {
    clicks: number;
    orders: number;
    sales: number;
    commission: number;
    roi: number;
  };
}

export interface FinancialLiabilitySummary {
  totalPendingLiability: number;
  totalAvailableLiability: number;
  totalLockedInPayouts: number;
  totalOutstandingLiability: number;
  totalPaidToDate: number;
  totalGrossCommissions: number;
  totalDeductionsReversals: number;
  totalTdsWithheld: number;
  totalSampleExpenses: number;
  totalAttributedRevenue: number;
  netProfitabilityContribution: number;
  highValuePendingApprovals: number;
  openFraudFlagsCount: number;
}

function buildHeaders(preview?: AffiliatePreviewScope, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...getAdminAuthHeaders(),
    ...(extra || {}),
  };
  if (preview?.role) {
    headers['X-Affiliate-Preview-Role'] = preview.role;
    if (preview.userId) headers['X-Affiliate-Preview-User-Id'] = preview.userId;
    if (preview.email) headers['X-Affiliate-Preview-Email'] = preview.email;
  }
  return headers;
}

function fetchWithCredentials(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetch(input, { ...init, credentials: 'include' });
}

async function handleJson<T>(res: Response): Promise<T> {
  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  if (!res.ok) {
    throw new Error(payload?.error || `Affiliate API error (${res.status})`);
  }
  return payload as T;
}

function toQueryString(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '' && String(v) !== 'all') {
      sp.set(k, String(v));
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export const affiliateApi = {
  // Dashboard & Analytics
  async getDashboard(
    filters: {
      datePreset?: string;
      from?: string;
      to?: string;
      campaignId?: string;
      category?: string;
      linkId?: string;
      influencerId?: string;
    } = {},
    preview?: AffiliatePreviewScope
  ): Promise<AffiliateDashboardResponse> {
    const res = await fetchWithCredentials(`/api/affiliate/dashboard${toQueryString(filters)}`, {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<AffiliateDashboardResponse>(res);
  },

  async getLeaderboard(
    params: { sortBy?: string; period?: string } = {},
    preview?: AffiliatePreviewScope
  ): Promise<{ leaderboard: LeaderboardEntry[] }> {
    const res = await fetchWithCredentials(`/api/affiliate/leaderboard${toQueryString(params)}`, {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<{ leaderboard: LeaderboardEntry[] }>(res);
  },

  async getLiability(preview?: AffiliatePreviewScope): Promise<{ liability: FinancialLiabilitySummary }> {
    const res = await fetchWithCredentials('/api/affiliate/liability', {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<{ liability: FinancialLiabilitySummary }>(res);
  },

  async listNotifications(preview?: AffiliatePreviewScope): Promise<{ notifications: InfluencerNotificationRecord[] }> {
    const res = await fetchWithCredentials('/api/affiliate/notifications', {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<{ notifications: InfluencerNotificationRecord[] }>(res);
  },

  async markNotificationRead(id: string, preview?: AffiliatePreviewScope): Promise<{ ok: boolean }> {
    const res = await fetchWithCredentials(`/api/affiliate/notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
      headers: buildHeaders(preview),
    });
    return handleJson<{ ok: boolean }>(res);
  },

  async listAuditLogs(limit = 150, preview?: AffiliatePreviewScope): Promise<{ logs: InfluencerAuditLogRecord[] }> {
    const res = await fetchWithCredentials(`/api/affiliate/audit-logs?limit=${limit}`, {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<{ logs: InfluencerAuditLogRecord[] }>(res);
  },

  // Global Settings
  async getSettings(preview?: AffiliatePreviewScope): Promise<{ settings: InfluencerGlobalSettings }> {
    const res = await fetchWithCredentials('/api/affiliate/settings', {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<{ settings: InfluencerGlobalSettings }>(res);
  },

  async updateSettings(
    patch: Partial<InfluencerGlobalSettings>,
    preview?: AffiliatePreviewScope
  ): Promise<{ settings: InfluencerGlobalSettings }> {
    const res = await fetchWithCredentials('/api/affiliate/settings', {
      method: 'PUT',
      headers: buildHeaders(preview),
      body: JSON.stringify(patch),
    });
    return handleJson<{ settings: InfluencerGlobalSettings }>(res);
  },

  // Managers
  async listManagers(preview?: AffiliatePreviewScope): Promise<{ managers: InfluencerManagerRecord[] }> {
    const res = await fetchWithCredentials('/api/affiliate/managers', {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<{ managers: InfluencerManagerRecord[] }>(res);
  },

  async createManager(
    payload: Partial<InfluencerManagerRecord>,
    preview?: AffiliatePreviewScope
  ): Promise<{ manager: InfluencerManagerRecord }> {
    const res = await fetchWithCredentials('/api/affiliate/managers', {
      method: 'POST',
      headers: buildHeaders(preview),
      body: JSON.stringify(payload),
    });
    return handleJson<{ manager: InfluencerManagerRecord }>(res);
  },

  async updateManager(
    managerId: string,
    patch: Partial<InfluencerManagerRecord>,
    preview?: AffiliatePreviewScope
  ): Promise<{ manager: InfluencerManagerRecord }> {
    const res = await fetchWithCredentials(`/api/affiliate/managers/${encodeURIComponent(managerId)}`, {
      method: 'PATCH',
      headers: buildHeaders(preview),
      body: JSON.stringify(patch),
    });
    return handleJson<{ manager: InfluencerManagerRecord }>(res);
  },

  // Influencers
  async listInfluencers(
    query: { search?: string; status?: string; managerId?: string } = {},
    preview?: AffiliatePreviewScope
  ): Promise<{ influencers: InfluencerListItem[] }> {
    const res = await fetchWithCredentials(`/api/affiliate/influencers${toQueryString(query)}`, {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<{ influencers: InfluencerListItem[] }>(res);
  },

  async getInfluencerDetail(id: string, preview?: AffiliatePreviewScope): Promise<{ detail: any }> {
    const res = await fetchWithCredentials(`/api/affiliate/influencers/${encodeURIComponent(id)}`, {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<{ detail: any }>(res);
  },

  async createInfluencer(
    payload: Partial<InfluencerRecord>,
    preview?: AffiliatePreviewScope
  ): Promise<{ influencer: InfluencerRecord }> {
    const res = await fetchWithCredentials('/api/affiliate/influencers', {
      method: 'POST',
      headers: buildHeaders(preview),
      body: JSON.stringify(payload),
    });
    return handleJson<{ influencer: InfluencerRecord }>(res);
  },

  async updateInfluencer(
    id: string,
    patch: Partial<InfluencerRecord>,
    preview?: AffiliatePreviewScope
  ): Promise<{ influencer: InfluencerRecord }> {
    const res = await fetchWithCredentials(`/api/affiliate/influencers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: buildHeaders(preview),
      body: JSON.stringify(patch),
    });
    return handleJson<{ influencer: InfluencerRecord }>(res);
  },

  async assignManager(
    influencerId: string,
    managerId: string,
    reason: string,
    preview?: AffiliatePreviewScope
  ): Promise<{ influencer: InfluencerRecord }> {
    const res = await fetchWithCredentials(`/api/affiliate/influencers/${encodeURIComponent(influencerId)}/assign-manager`, {
      method: 'POST',
      headers: buildHeaders(preview),
      body: JSON.stringify({ managerId, reason }),
    });
    return handleJson<{ influencer: InfluencerRecord }>(res);
  },

  async addInfluencerNote(
    influencerId: string,
    note: string,
    preview?: AffiliatePreviewScope
  ): Promise<{ influencer: InfluencerRecord }> {
    const res = await fetchWithCredentials(`/api/affiliate/influencers/${encodeURIComponent(influencerId)}/notes`, {
      method: 'POST',
      headers: buildHeaders(preview),
      body: JSON.stringify({ note }),
    });
    return handleJson<{ influencer: InfluencerRecord }>(res);
  },

  // Referral Links
  async listLinks(influencerId?: string, preview?: AffiliatePreviewScope): Promise<{ links: ReferralLinkRecord[] }> {
    const res = await fetchWithCredentials(`/api/affiliate/links${toQueryString({ influencerId })}`, {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<{ links: ReferralLinkRecord[] }>(res);
  },

  async createLink(
    payload: Partial<ReferralLinkRecord> & {
      influencerId?: string;
      sourceUrl?: string;
      baseOrigin?: string;
    },
    preview?: AffiliatePreviewScope
  ): Promise<{ link: ReferralLinkRecord }> {
    const res = await fetchWithCredentials('/api/affiliate/links', {
      method: 'POST',
      headers: buildHeaders(preview),
      body: JSON.stringify(payload),
    });
    return handleJson<{ link: ReferralLinkRecord }>(res);
  },

  async updateLink(
    linkId: string,
    patch: Partial<ReferralLinkRecord>,
    preview?: AffiliatePreviewScope
  ): Promise<{ link: ReferralLinkRecord }> {
    const res = await fetchWithCredentials(`/api/affiliate/links/${encodeURIComponent(linkId)}`, {
      method: 'PATCH',
      headers: buildHeaders(preview),
      body: JSON.stringify(patch),
    });
    return handleJson<{ link: ReferralLinkRecord }>(res);
  },

  // Commission Rules
  async listCommissionRules(preview?: AffiliatePreviewScope): Promise<{ rules: CommissionRuleRecord[] }> {
    const res = await fetchWithCredentials('/api/affiliate/commission-rules', {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<{ rules: CommissionRuleRecord[] }>(res);
  },

  async listCommissionRuleVersions(
    ruleId?: string,
    preview?: AffiliatePreviewScope
  ): Promise<{ versions: CommissionRuleVersionRecord[] }> {
    const res = await fetchWithCredentials(`/api/affiliate/commission-rules/versions${toQueryString({ ruleId })}`, {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<{ versions: CommissionRuleVersionRecord[] }>(res);
  },

  async saveCommissionRule(
    payload: Partial<CommissionRuleRecord> & { changeReason?: string },
    preview?: AffiliatePreviewScope
  ): Promise<{ rule: CommissionRuleRecord }> {
    const isUpdate = Boolean(payload.id);
    const url = isUpdate
      ? `/api/affiliate/commission-rules/${encodeURIComponent(payload.id!)}`
      : '/api/affiliate/commission-rules';
    const res = await fetchWithCredentials(url, {
      method: isUpdate ? 'PUT' : 'POST',
      headers: buildHeaders(preview),
      body: JSON.stringify(payload),
    });
    return handleJson<{ rule: CommissionRuleRecord }>(res);
  },

  async previewCommission(
    payload: {
      influencerId: string;
      items: AttributedOrderItem[];
      orderTotal: number;
      isFirstCustomerOrder?: boolean;
      campaignId?: string;
      branchId?: string;
    },
    preview?: AffiliatePreviewScope
  ): Promise<{ preview: any }> {
    const res = await fetchWithCredentials('/api/affiliate/commission-rules/preview', {
      method: 'POST',
      headers: buildHeaders(preview),
      body: JSON.stringify(payload),
    });
    return handleJson<{ preview: any }>(res);
  },

  // Order Lifecycle
  async processOrderLifecycle(payload: Record<string, unknown>, preview?: AffiliatePreviewScope): Promise<any> {
    const res = await fetchWithCredentials('/api/affiliate/orders/lifecycle', {
      method: 'POST',
      headers: buildHeaders(preview),
      body: JSON.stringify(payload),
    });
    return handleJson<any>(res);
  },

  // Deductions & Bonuses
  async listDeductionRules(preview?: AffiliatePreviewScope): Promise<{ deductionRules: DeductionRuleTemplate[] }> {
    const res = await fetchWithCredentials('/api/affiliate/deduction-rules', {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<{ deductionRules: DeductionRuleTemplate[] }>(res);
  },

  async createAdjustment(
    payload: {
      influencerId: string;
      deductionType: DeductionType;
      direction: 'debit' | 'credit';
      calcMode: 'fixed' | 'percentage';
      value: number;
      baseAmount?: number;
      relatedOrderId?: string;
      reason: string;
      notes?: string;
    },
    preview?: AffiliatePreviewScope
  ): Promise<{ transaction: CommissionTransactionRecord; wallet: InfluencerWalletRecord }> {
    const res = await fetchWithCredentials('/api/affiliate/adjustments', {
      method: 'POST',
      headers: buildHeaders(preview),
      body: JSON.stringify(payload),
    });
    return handleJson<{ transaction: CommissionTransactionRecord; wallet: InfluencerWalletRecord }>(res);
  },

  // Campaigns
  async listCampaigns(preview?: AffiliatePreviewScope): Promise<{ campaigns: CampaignWithPerf[] }> {
    const res = await fetchWithCredentials('/api/affiliate/campaigns', {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<{ campaigns: CampaignWithPerf[] }>(res);
  },

  async saveCampaign(
    payload: Partial<InfluencerCampaignRecord>,
    preview?: AffiliatePreviewScope
  ): Promise<{ campaign: InfluencerCampaignRecord }> {
    const isUpdate = Boolean(payload.id);
    const url = isUpdate
      ? `/api/affiliate/campaigns/${encodeURIComponent(payload.id!)}`
      : '/api/affiliate/campaigns';
    const res = await fetchWithCredentials(url, {
      method: isUpdate ? 'PUT' : 'POST',
      headers: buildHeaders(preview),
      body: JSON.stringify(payload),
    });
    return handleJson<{ campaign: InfluencerCampaignRecord }>(res);
  },

  // Payouts
  async listPayouts(status?: string, preview?: AffiliatePreviewScope): Promise<{ payouts: PayoutRequestRecord[] }> {
    const res = await fetchWithCredentials(`/api/affiliate/payouts${toQueryString({ status })}`, {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<{ payouts: PayoutRequestRecord[] }>(res);
  },

  async requestPayout(
    payload: { influencerId?: string; amount: number; payoutMethod?: PayoutMethod; idempotencyKey?: string },
    preview?: AffiliatePreviewScope
  ): Promise<{ request: PayoutRequestRecord; wallet: InfluencerWalletRecord }> {
    const res = await fetchWithCredentials('/api/affiliate/payouts/request', {
      method: 'POST',
      headers: buildHeaders(preview),
      body: JSON.stringify(payload),
    });
    return handleJson<{ request: PayoutRequestRecord; wallet: InfluencerWalletRecord }>(res);
  },

  async reviewPayout(
    payoutId: string,
    payload: {
      action: 'manager_approve' | 'admin_approve' | 'reject' | 'mark_processing' | 'mark_paid' | 'mark_failed' | 'retry';
      utrNumber?: string;
      payoutReference?: string;
      receiptUrl?: string;
      reason?: string;
    },
    preview?: AffiliatePreviewScope
  ): Promise<{ request: PayoutRequestRecord; wallet: InfluencerWalletRecord }> {
    const res = await fetchWithCredentials(`/api/affiliate/payouts/${encodeURIComponent(payoutId)}/review`, {
      method: 'POST',
      headers: buildHeaders(preview),
      body: JSON.stringify(payload),
    });
    return handleJson<{ request: PayoutRequestRecord; wallet: InfluencerWalletRecord }>(res);
  },

  // Fraud Flags
  async listFraudFlags(preview?: AffiliatePreviewScope): Promise<{ flags: FraudFlagRecord[] }> {
    const res = await fetchWithCredentials('/api/affiliate/fraud-flags', {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    return handleJson<{ flags: FraudFlagRecord[] }>(res);
  },

  async resolveFraudFlag(
    flagId: string,
    payload: { status: FraudFlagStatus; resolutionNotes: string },
    preview?: AffiliatePreviewScope
  ): Promise<{ flag: FraudFlagRecord }> {
    const res = await fetchWithCredentials(`/api/affiliate/fraud-flags/${encodeURIComponent(flagId)}/resolve`, {
      method: 'POST',
      headers: buildHeaders(preview),
      body: JSON.stringify(payload),
    });
    return handleJson<{ flag: FraudFlagRecord }>(res);
  },

  // Binary Report Download (XLSX / CSV)
  async downloadReport(
    params: {
      reportType: AffiliateReportType;
      format: 'xlsx' | 'csv';
      datePreset?: string;
      from?: string;
      to?: string;
      influencerId?: string;
      category?: string;
      campaignId?: string;
    },
    preview?: AffiliatePreviewScope
  ): Promise<void> {
    const res = await fetchWithCredentials(`/api/affiliate/reports/export${toQueryString(params)}`, {
      cache: 'no-store',
      headers: buildHeaders(preview),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `Export failed (${res.status})` }));
      throw new Error(err?.error || `Export failed (${res.status})`);
    }
    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/i);
    const filename = match?.[1] || `je-${params.reportType}.${params.format}`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  },
};

// ============================================================================
// STOREFRONT REFERRAL TRACKING (?ref=CODE)
// ============================================================================
const STORAGE_KEY_REF = 'je_active_affiliate_ref';
const STORAGE_KEY_VISITOR = 'je_affiliate_visitor_id';

export function getStoredAffiliateAttribution(): {
  referralCode: string;
  visitorHash: string;
  sessionId: string;
  productId?: string;
  category?: string;
  landingUrl?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  capturedAt: string;
} | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY_REF) || localStorage.getItem(STORAGE_KEY_REF);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.referralCode) return null;
    // Enforce 30-day client attribution window safety check (server also validates authoritative window)
    if (parsed.capturedAt) {
      const ageMs = Date.now() - new Date(parsed.capturedAt).getTime();
      if (Number.isFinite(ageMs) && ageMs > 30 * 24 * 60 * 60 * 1000) {
        localStorage.removeItem(STORAGE_KEY_REF);
        sessionStorage.removeItem(STORAGE_KEY_REF);
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function captureStorefrontReferralFromUrl(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = (params.get('ref') || params.get('aff') || '').trim().toUpperCase();
    if (!ref) return;

    let visitorHash = localStorage.getItem(STORAGE_KEY_VISITOR);
    if (!visitorHash) {
      visitorHash = `vis_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(STORAGE_KEY_VISITOR, visitorHash);
    }

    const sessionId =
      sessionStorage.getItem('je_affiliate_session_id') ||
      `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem('je_affiliate_session_id', sessionId);

    const productId = (params.get('product') || params.get('productId') || params.get('sku') || '').trim() || undefined;
    const category = (params.get('category') || params.get('cat') || '').trim() || undefined;

    const payload = {
      referralCode: ref,
      visitorHash,
      sessionId,
      productId,
      category,
      deviceFingerprint: `${navigator.language || 'en'}_${screen.width}x${screen.height}`,
      referrerUrl: document.referrer || undefined,
      landingUrl: window.location.href,
      utmSource: params.get('utm_source') || 'influencer',
      utmMedium: params.get('utm_medium') || 'affiliate',
      utmCampaign: params.get('utm_campaign') || undefined,
      capturedAt: new Date().toISOString(),
    };

    sessionStorage.setItem(STORAGE_KEY_REF, JSON.stringify(payload));
    localStorage.setItem(STORAGE_KEY_REF, JSON.stringify(payload));

    await fetchWithCredentials('/api/affiliate/track/click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  } catch {
    // Non-blocking storefront attribution capture
  }
}

export function trackStorefrontAffiliateFunnel(eventType: 'add_to_cart' | 'checkout'): void {
  const attr = getStoredAffiliateAttribution();
  if (!attr?.referralCode) return;
  void fetch('/api/affiliate/track/funnel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ referralCode: attr.referralCode, eventType }),
  }).catch(() => {});
}

export async function recordStorefrontAffiliateConversion(order: {
  orderId: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  orderTotal: number;
  paymentMethod: string;
  couponCode?: string;
  isFirstCustomerOrder?: boolean;
  branchId?: string;
  orderTimestamp?: string;
  items: Array<{
    productId: string;
    productName: string;
    category: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}): Promise<{ attributed: boolean; referralCode?: string; grossCommission?: number; netCommission?: number }> {
  try {
    const attr = getStoredAffiliateAttribution();
    if (!attr?.referralCode && !order.couponCode) {
      return { attributed: false };
    }
    const res = await fetchWithCredentials('/api/affiliate/track/conversion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...order,
        referralCode: attr?.referralCode,
        visitorHash: attr?.visitorHash,
        sessionId: attr?.sessionId,
      }),
    });
    if (!res.ok) return { attributed: false };
    const data = await res.json().catch(() => ({}));
    return {
      attributed: Boolean(data?.attributed),
      referralCode: data?.referralCode,
      grossCommission: typeof data?.grossCommission === 'number' ? data.grossCommission : undefined,
      netCommission: typeof data?.netCommission === 'number' ? data.netCommission : undefined,
    };
  } catch {
    return { attributed: false };
  }
}

export async function syncStorefrontAffiliateOrderStatus(
  orderId: string,
  status: 'delivered' | 'cancelled' | 'returned'
): Promise<void> {
  try {
    await fetchWithCredentials('/api/affiliate/orders/lifecycle', {
      method: 'POST',
      headers: buildHeaders(),
      body: JSON.stringify({
        idempotencyKey: `${status}:${orderId}`,
        eventType: status,
        orderId,
      }),
    });
  } catch {
    // Non-blocking order status sync
  }
}
