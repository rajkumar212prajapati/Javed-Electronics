import { getAdminAuthHeaders } from '../utils/adminServerAuth';
import type {
  AdvertisingClaimWarning,
  BusinessComplianceProfile,
  ComplianceAuditLogEntry,
  ComplianceIssueRecord,
  ComplianceMonitorSummary,
  ConsentPurpose,
  CookieConsentAction,
  CookiePreferencesRecord,
  DataDeletionRequestRecord,
  DataDeletionStatus,
  GrievanceCategory,
  GrievanceComplaintRecord,
  GrievanceStatus,
  ImageCopyrightAuditItem,
  ReviewReportRecord,
  ThirdPartyIntegrationRecord,
  UserGranularConsentRecord,
} from '../types/compliance';

async function parseJson<T>(res: Response): Promise<T> {
  let data: any = null;
  let parsedOk = false;
  try {
    data = await res.json();
    parsedOk = data !== null && typeof data === 'object';
  } catch {
    parsedOk = false;
  }
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  if (!parsedOk) {
    throw new Error('Server returned an unexpected non-JSON response. Please refresh and try again.');
  }
  return data as T;
}

function adminHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...getAdminAuthHeaders(),
  };
}

function fetchWithCredentials(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetch(input, { ...init, credentials: 'include' });
}

// ============================================================================
// PUBLIC / CUSTOMER COMPLIANCE APIs
// ============================================================================

export async function fetchPublicComplianceProfile(): Promise<BusinessComplianceProfile> {
  const res = await fetch('/api/compliance/public-profile', { cache: 'no-store' });
  const data = await parseJson<{ profile: BusinessComplianceProfile }>(res);
  return data.profile;
}

export async function fetchPublicThirdPartyIntegrations(): Promise<ThirdPartyIntegrationRecord[]> {
  const res = await fetch('/api/compliance/integrations', { cache: 'no-store' });
  const data = await parseJson<{ integrations: ThirdPartyIntegrationRecord[] }>(res);
  return Array.isArray(data.integrations) ? data.integrations : [];
}

export async function fetchSavedCookiePreference(params: {
  visitorId?: string;
  userId?: string;
}): Promise<CookiePreferencesRecord | null> {
  const qs = new URLSearchParams();
  if (params.visitorId) qs.set('visitorId', params.visitorId);
  if (params.userId) qs.set('userId', params.userId);
  const res = await fetch(`/api/compliance/cookies?${qs.toString()}`, { cache: 'no-store' });
  const data = await parseJson<{ preference: CookiePreferencesRecord | null }>(res);
  return data.preference || null;
}

export async function saveCookiePreferenceApi(payload: {
  visitorId: string;
  userId?: string | null;
  analytics: boolean;
  functional: boolean;
  marketing: boolean;
  consentAction: CookieConsentAction;
  policyVersion?: string;
}): Promise<CookiePreferencesRecord> {
  const res = await fetch('/api/compliance/cookies', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ preference: CookiePreferencesRecord }>(res);
  return data.preference;
}

export async function recordUserGranularConsent(payload: {
  userId: string;
  userRole?: string;
  purpose: ConsentPurpose;
  isMandatory?: boolean;
  sourceForm: string;
  policyType?: string;
  policyVersionId?: string | null;
  policyVersionLabel?: string;
  explicitlyChecked: boolean;
}): Promise<UserGranularConsentRecord> {
  const res = await fetch('/api/compliance/consents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ consent: UserGranularConsentRecord }>(res);
  return data.consent;
}

export async function fetchMyGranularConsents(userId: string): Promise<UserGranularConsentRecord[]> {
  const res = await fetch(`/api/compliance/consents/me?userId=${encodeURIComponent(userId)}`, {
    cache: 'no-store',
  });
  const data = await parseJson<{ consents: UserGranularConsentRecord[] }>(res);
  return Array.isArray(data.consents) ? data.consents : [];
}

export async function withdrawUserGranularConsent(payload: {
  consentId?: string;
  userId: string;
  purpose?: ConsentPurpose;
  reason?: string;
}): Promise<UserGranularConsentRecord> {
  const res = await fetch('/api/compliance/consents/withdraw', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ consent: UserGranularConsentRecord }>(res);
  return data.consent;
}

export async function submitGrievanceComplaintApi(payload: {
  userId?: string | null;
  complainantName: string;
  complainantPhone: string;
  complainantEmail?: string;
  orderOrServiceRef?: string;
  category: GrievanceCategory;
  description: string;
  consentAccepted: boolean;
}): Promise<GrievanceComplaintRecord> {
  const res = await fetch('/api/compliance/grievances', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ complaint: GrievanceComplaintRecord }>(res);
  return data.complaint;
}

export async function trackGrievanceTicketApi(ticketNumber: string): Promise<GrievanceComplaintRecord> {
  const res = await fetch(`/api/compliance/grievances/track/${encodeURIComponent(ticketNumber.trim())}`, {
    cache: 'no-store',
  });
  const data = await parseJson<{ complaint: GrievanceComplaintRecord }>(res);
  return data.complaint;
}

export async function fetchMyGrievancesApi(userId: string): Promise<GrievanceComplaintRecord[]> {
  const res = await fetch(`/api/compliance/grievances/me?userId=${encodeURIComponent(userId)}`, {
    cache: 'no-store',
  });
  const data = await parseJson<{ complaints: GrievanceComplaintRecord[] }>(res);
  return Array.isArray(data.complaints) ? data.complaints : [];
}

export async function submitDataDeletionRequestApi(payload: {
  userId: string;
  userName: string;
  userPhone?: string;
  userEmail?: string;
  reason?: string;
}): Promise<DataDeletionRequestRecord> {
  const res = await fetch('/api/compliance/data-deletion', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ request: DataDeletionRequestRecord }>(res);
  return data.request;
}

export async function fetchMyDataDeletionRequestsApi(userId: string): Promise<DataDeletionRequestRecord[]> {
  const res = await fetch(`/api/compliance/data-deletion/me?userId=${encodeURIComponent(userId)}`, {
    cache: 'no-store',
  });
  const data = await parseJson<{ requests: DataDeletionRequestRecord[] }>(res);
  return Array.isArray(data.requests) ? data.requests : [];
}

export async function reportProductReviewApi(payload: {
  reviewId: string;
  productId: string;
  reportedByUserId?: string | null;
  reason: ReviewReportRecord['reason'];
  details?: string;
}): Promise<ReviewReportRecord> {
  const res = await fetch('/api/compliance/reviews/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ report: ReviewReportRecord }>(res);
  return data.report;
}

// ============================================================================
// ADMIN RBAC-PROTECTED COMPLIANCE GOVERNANCE APIs
// ============================================================================

export async function fetchAdminComplianceProfile(): Promise<BusinessComplianceProfile> {
  const res = await fetchWithCredentials('/api/admin/compliance/profile', {
    cache: 'no-store',
    headers: getAdminAuthHeaders(),
  });
  const data = await parseJson<{ profile: BusinessComplianceProfile }>(res);
  return data.profile;
}

export async function updateAdminComplianceProfile(
  patch: Partial<BusinessComplianceProfile>
): Promise<BusinessComplianceProfile> {
  const res = await fetchWithCredentials('/api/admin/compliance/profile', {
    method: 'PUT',
    headers: adminHeaders(),
    body: JSON.stringify(patch),
  });
  const data = await parseJson<{ profile: BusinessComplianceProfile }>(res);
  if (typeof window !== 'undefined' && data.profile) {
    window.dispatchEvent(new CustomEvent('jemart:compliance-profile-updated', { detail: data.profile }));
  }
  return data.profile;
}

export async function fetchAdminGrievances(filters?: {
  status?: string;
  category?: string;
  search?: string;
}): Promise<GrievanceComplaintRecord[]> {
  const qs = new URLSearchParams();
  if (filters?.status) qs.set('status', filters.status);
  if (filters?.category) qs.set('category', filters.category);
  if (filters?.search) qs.set('search', filters.search);
  const res = await fetchWithCredentials(`/api/admin/compliance/grievances?${qs.toString()}`, {
    cache: 'no-store',
    headers: getAdminAuthHeaders(),
  });
  const data = await parseJson<{ complaints: GrievanceComplaintRecord[] }>(res);
  return Array.isArray(data.complaints) ? data.complaints : [];
}

export async function updateAdminGrievance(
  id: string,
  patch: {
    status?: GrievanceStatus;
    assignedToId?: string | null;
    assignedToName?: string | null;
    resolutionNotes?: string;
    note?: string;
  }
): Promise<GrievanceComplaintRecord> {
  const res = await fetchWithCredentials(`/api/admin/compliance/grievances/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: adminHeaders(),
    body: JSON.stringify(patch),
  });
  const data = await parseJson<{ complaint: GrievanceComplaintRecord }>(res);
  return data.complaint;
}

export async function fetchAdminDataDeletions(): Promise<DataDeletionRequestRecord[]> {
  const res = await fetchWithCredentials('/api/admin/compliance/data-deletions', {
    cache: 'no-store',
    headers: getAdminAuthHeaders(),
  });
  const data = await parseJson<{ requests: DataDeletionRequestRecord[] }>(res);
  return Array.isArray(data.requests) ? data.requests : [];
}

export async function processAdminDataDeletion(
  id: string,
  patch: { status: DataDeletionStatus; adminNotes?: string }
): Promise<DataDeletionRequestRecord> {
  const res = await fetchWithCredentials(`/api/admin/compliance/data-deletions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: adminHeaders(),
    body: JSON.stringify(patch),
  });
  const data = await parseJson<{ request: DataDeletionRequestRecord }>(res);
  return data.request;
}

export async function fetchAdminGranularConsents(filters?: {
  purpose?: string;
  status?: string;
}): Promise<UserGranularConsentRecord[]> {
  const qs = new URLSearchParams();
  if (filters?.purpose) qs.set('purpose', filters.purpose);
  if (filters?.status) qs.set('status', filters.status);
  const res = await fetchWithCredentials(`/api/admin/compliance/consents?${qs.toString()}`, {
    cache: 'no-store',
    headers: getAdminAuthHeaders(),
  });
  const data = await parseJson<{ consents: UserGranularConsentRecord[] }>(res);
  return Array.isArray(data.consents) ? data.consents : [];
}

export async function fetchAdminCookiePreferences(): Promise<CookiePreferencesRecord[]> {
  const res = await fetchWithCredentials('/api/admin/compliance/cookies', {
    cache: 'no-store',
    headers: getAdminAuthHeaders(),
  });
  const data = await parseJson<{ preferences: CookiePreferencesRecord[] }>(res);
  return Array.isArray(data.preferences) ? data.preferences : [];
}

export async function fetchAdminThirdPartyIntegrations(): Promise<ThirdPartyIntegrationRecord[]> {
  const res = await fetchWithCredentials('/api/admin/compliance/integrations', {
    cache: 'no-store',
    headers: getAdminAuthHeaders(),
  });
  const data = await parseJson<{ integrations: ThirdPartyIntegrationRecord[] }>(res);
  return Array.isArray(data.integrations) ? data.integrations : [];
}

export async function updateAdminThirdPartyIntegration(
  id: string,
  patch: Partial<Pick<ThirdPartyIntegrationRecord, 'isActive' | 'consentRequired' | 'dataRetention' | 'securityImplications'>>
): Promise<ThirdPartyIntegrationRecord> {
  const res = await fetchWithCredentials(`/api/admin/compliance/integrations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: adminHeaders(),
    body: JSON.stringify(patch),
  });
  const data = await parseJson<{ integration: ThirdPartyIntegrationRecord }>(res);
  return data.integration;
}

export async function runAdminComplianceMonitorScan(catalogMetrics?: {
  totalProducts: number;
  productsMissingCountryOfOrigin: number;
  productsWithExternalStockImages: number;
  productsMissingAltText: number;
  productsWithRiskyClaims: number;
}): Promise<ComplianceMonitorSummary> {
  const res = await fetchWithCredentials('/api/admin/compliance/monitor/scan', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify({ catalogMetrics }),
  });
  const data = await parseJson<{ summary: ComplianceMonitorSummary }>(res);
  return data.summary;
}

export async function updateAdminComplianceIssue(
  id: string,
  patch: {
    status?: ComplianceIssueRecord['status'];
    responsibleAdmin?: string;
    dueDate?: string | null;
    remediationNotes?: string;
  }
): Promise<ComplianceIssueRecord> {
  const res = await fetchWithCredentials(`/api/admin/compliance/issues/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: adminHeaders(),
    body: JSON.stringify(patch),
  });
  const data = await parseJson<{ issue: ComplianceIssueRecord }>(res);
  return data.issue;
}

export async function scanAdminContentClaims(payload: {
  texts: Array<{ label: string; text: string }>;
  imageUrls: Array<{ label: string; url: string; license?: 'owned' | 'brand_authorized' | 'licensed_stock' | 'unverified' }>;
}): Promise<{
  claimWarnings: Array<{ label: string; warning: AdvertisingClaimWarning }>;
  imageAudits: Array<{ label: string; audit: ImageCopyrightAuditItem }>;
}> {
  const res = await fetchWithCredentials('/api/admin/compliance/scan-claims', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchAdminComplianceAuditLogs(limit = 150): Promise<ComplianceAuditLogEntry[]> {
  const res = await fetchWithCredentials(`/api/admin/compliance/audit-logs?limit=${limit}`, {
    cache: 'no-store',
    headers: getAdminAuthHeaders(),
  });
  const data = await parseJson<{ logs: ComplianceAuditLogEntry[] }>(res);
  return Array.isArray(data.logs) ? data.logs : [];
}

export async function fetchAdminReviewReports(): Promise<ReviewReportRecord[]> {
  const res = await fetchWithCredentials('/api/admin/compliance/review-reports', {
    cache: 'no-store',
    headers: getAdminAuthHeaders(),
  });
  const data = await parseJson<{ reports: ReviewReportRecord[] }>(res);
  return Array.isArray(data.reports) ? data.reports : [];
}

export async function suggestProductAltTextApi(payload: {
  productName: string;
  brand?: string;
  category?: string;
  keySpec?: string;
}): Promise<{ altText: string; source: string }> {
  const res = await fetchWithCredentials('/api/admin/compliance/alt-text-suggest', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}
