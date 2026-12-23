import ExcelJS from 'exceljs';
import { getAdminAuthHeaders } from '../utils/adminServerAuth';
import type {
  ConsentTrackerRow,
  ConsentTrackerStats,
  LegalDocument,
  LegalDocumentAuditLog,
  LegalDocumentType,
  LegalDocumentVersion,
  LegalExportLog,
  LegalRetentionRunLog,
  LegalRetentionSettings,
  PublishedLegalDocumentView,
  TermsAcceptanceLog,
  UserConsentStatusResponse,
} from '../types/legal';

export interface RegisteredUserBrief {
  id: string;
  name: string;
  email: string;
  role: string;
}

const DEFAULT_CONSENT_TRACKER_STATS: ConsentTrackerStats = {
  totalRegisteredUsers: 0,
  totalAcceptedUsers: 0,
  pendingUsers: 0,
  acceptancePercentage: 100,
  totalConsentRecords: 0,
  recentlyAcceptedCount24h: 0,
};

const DEFAULT_RETENTION_SETTINGS: LegalRetentionSettings = {
  retentionDays: 30,
  autoCleanupEnabled: false,
  preserveActiveVersionConsents: true,
  preserveLegalHold: true,
  dpdpReviewAcknowledged: false,
  dpdpReviewNotes: '',
  lastCleanupAt: null,
  lastDeletedCount: 0,
  updatedAt: '',
  updatedBy: '',
};

async function parseJsonResponse<T>(res: Response): Promise<T & { ok?: boolean; error?: string }> {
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
  return data as T & { ok?: boolean; error?: string };
}

function adminHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...getAdminAuthHeaders(),
    ...(extra || {}),
  };
}

function fetchWithCredentials(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetch(input, { ...init, credentials: 'include' });
}

// ============================================================================
// PUBLIC / USER LEGAL ENDPOINTS
// ============================================================================

export async function fetchPublishedLegalDocuments(options?: {
  type?: LegalDocumentType;
  mandatoryOnly?: boolean;
  role?: string;
}): Promise<PublishedLegalDocumentView[]> {
  const params = new URLSearchParams();
  if (options?.type) params.set('type', options.type);
  if (options?.mandatoryOnly) params.set('mandatory', 'true');
  if (options?.role) params.set('role', options.role);
  const qs = params.toString();
  const res = await fetch(`/api/legal/documents/published${qs ? `?${qs}` : ''}`, {
    cache: 'no-store',
  });
  const data = await parseJsonResponse<{ documents: PublishedLegalDocumentView[] }>(res);
  return Array.isArray(data.documents) ? data.documents : [];
}

export async function fetchUserLegalConsentStatus(params: {
  userId: string;
  role?: string;
}): Promise<UserConsentStatusResponse> {
  const qs = new URLSearchParams({
    userId: params.userId,
    role: params.role || 'customer',
  });
  const res = await fetchWithCredentials(`/api/legal/consent/status?${qs.toString()}`, {
    cache: 'no-store',
    headers: getAdminAuthHeaders(),
  });
  return parseJsonResponse<UserConsentStatusResponse>(res);
}

export async function submitUserLegalConsent(payload: {
  userId: string;
  userName: string;
  userIdentifier: string;
  userRole: string;
  versionIds: string[];
  explicitlyChecked: boolean;
}): Promise<{ recorded: TermsAcceptanceLog[]; skippedDuplicateCount: number }> {
  const res = await fetchWithCredentials('/api/legal/consent/accept', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ recorded: TermsAcceptanceLog[]; skippedDuplicateCount: number }>(res);
}

// ============================================================================
// ADMIN LEGAL CMS ENDPOINTS
// ============================================================================

export async function fetchAdminLegalDocuments(): Promise<LegalDocument[]> {
  const res = await fetchWithCredentials('/api/admin/legal/documents', {
    cache: 'no-store',
    headers: getAdminAuthHeaders(),
  });
  const data = await parseJsonResponse<{ documents: LegalDocument[] }>(res);
  return Array.isArray(data.documents) ? data.documents : [];
}

export async function fetchAdminLegalVersion(versionId: string): Promise<LegalDocumentVersion> {
  const res = await fetchWithCredentials(`/api/admin/legal/versions/${encodeURIComponent(versionId)}`, {
    cache: 'no-store',
    headers: getAdminAuthHeaders(),
  });
  const data = await parseJsonResponse<{ version: LegalDocumentVersion }>(res);
  return data.version;
}

export async function createAdminLegalDocumentDraft(payload: {
  title: string;
  documentType: LegalDocumentType;
  contentHtml: string;
  effectiveDate: string;
  isMandatory?: boolean;
  applicableRoles?: string[];
}): Promise<{ document: LegalDocument; version: LegalDocumentVersion }> {
  const res = await fetchWithCredentials('/api/admin/legal/documents', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ document: LegalDocument; version: LegalDocumentVersion }>(res);
}

export async function createAdminDraftFromDocument(
  documentId: string,
  payload?: {
    title?: string;
    contentHtml?: string;
    effectiveDate?: string;
    isMandatory?: boolean;
    applicableRoles?: string[];
  }
): Promise<{ document: LegalDocument; version: LegalDocumentVersion }> {
  const res = await fetchWithCredentials(`/api/admin/legal/documents/${encodeURIComponent(documentId)}/drafts`, {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(payload || {}),
  });
  return parseJsonResponse<{ document: LegalDocument; version: LegalDocumentVersion }>(res);
}

export async function updateAdminLegalDraft(
  versionId: string,
  payload: {
    title?: string;
    contentHtml?: string;
    effectiveDate?: string;
    isMandatory?: boolean;
    applicableRoles?: string[];
  }
): Promise<{ document: LegalDocument; version: LegalDocumentVersion }> {
  const res = await fetchWithCredentials(`/api/admin/legal/versions/${encodeURIComponent(versionId)}`, {
    method: 'PUT',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ document: LegalDocument; version: LegalDocumentVersion }>(res);
}

export async function publishAdminLegalVersion(
  versionId: string
): Promise<{ document: LegalDocument; version: LegalDocumentVersion }> {
  const res = await fetchWithCredentials(`/api/admin/legal/versions/${encodeURIComponent(versionId)}/publish`, {
    method: 'POST',
    headers: adminHeaders(),
  });
  return parseJsonResponse<{ document: LegalDocument; version: LegalDocumentVersion }>(res);
}

export async function unpublishAdminLegalVersion(
  versionId: string
): Promise<{ document: LegalDocument; version: LegalDocumentVersion }> {
  const res = await fetchWithCredentials(`/api/admin/legal/versions/${encodeURIComponent(versionId)}/unpublish`, {
    method: 'POST',
    headers: adminHeaders(),
  });
  return parseJsonResponse<{ document: LegalDocument; version: LegalDocumentVersion }>(res);
}

export async function archiveAdminLegalVersion(
  versionId: string
): Promise<{ document: LegalDocument; version: LegalDocumentVersion }> {
  const res = await fetchWithCredentials(`/api/admin/legal/versions/${encodeURIComponent(versionId)}/archive`, {
    method: 'POST',
    headers: adminHeaders(),
  });
  return parseJsonResponse<{ document: LegalDocument; version: LegalDocumentVersion }>(res);
}

export async function restoreAdminLegalVersion(
  versionId: string,
  effectiveDate?: string
): Promise<{ document: LegalDocument; version: LegalDocumentVersion }> {
  const res = await fetchWithCredentials(`/api/admin/legal/versions/${encodeURIComponent(versionId)}/restore`, {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify({ effectiveDate }),
  });
  return parseJsonResponse<{ document: LegalDocument; version: LegalDocumentVersion }>(res);
}

export async function deleteAdminLegalDraft(
  versionId: string
): Promise<{ deletedVersionId: string; documentDeleted: boolean }> {
  const res = await fetchWithCredentials(`/api/admin/legal/versions/${encodeURIComponent(versionId)}`, {
    method: 'DELETE',
    headers: adminHeaders(),
  });
  return parseJsonResponse<{ deletedVersionId: string; documentDeleted: boolean }>(res);
}

// ============================================================================
// ADMIN CONSENT TRACKER, EXPORT LOGS, AUDIT LOGS & RETENTION
// ============================================================================

export async function queryAdminConsentTracker(params: {
  registeredUsers?: RegisteredUserBrief[];
  search?: string;
  role?: string;
  documentType?: string;
  versionNumber?: number;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}): Promise<{
  stats: ConsentTrackerStats;
  rows: ConsentTrackerRow[];
  totalRows: number;
  page: number;
  pageSize: number;
}> {
  const res = await fetchWithCredentials('/api/admin/legal/consents/query', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(params),
  });
  const data = await parseJsonResponse<{
    stats?: ConsentTrackerStats;
    rows?: ConsentTrackerRow[];
    totalRows?: number;
    page?: number;
    pageSize?: number;
  }>(res);
  return {
    stats: data.stats ? { ...DEFAULT_CONSENT_TRACKER_STATS, ...data.stats } : { ...DEFAULT_CONSENT_TRACKER_STATS },
    rows: Array.isArray(data.rows) ? data.rows : [],
    totalRows: typeof data.totalRows === 'number' ? data.totalRows : 0,
    page: typeof data.page === 'number' ? data.page : params.page || 1,
    pageSize: typeof data.pageSize === 'number' ? data.pageSize : params.pageSize || 20,
  };
}

export async function fetchAdminUserConsentHistory(
  userId: string,
  role?: string
): Promise<{
  userId: string;
  compliant: boolean;
  missingDocuments: PublishedLegalDocumentView[];
  history: TermsAcceptanceLog[];
}> {
  const qs = role ? `?role=${encodeURIComponent(role)}` : '';
  const res = await fetchWithCredentials(`/api/admin/legal/consents/user/${encodeURIComponent(userId)}${qs}`, {
    cache: 'no-store',
    headers: getAdminAuthHeaders(),
  });
  const data = await parseJsonResponse<{
    userId?: string;
    compliant?: boolean;
    missingDocuments?: PublishedLegalDocumentView[];
    history?: TermsAcceptanceLog[];
  }>(res);
  return {
    userId: data.userId || userId,
    compliant: Boolean(data.compliant),
    missingDocuments: Array.isArray(data.missingDocuments) ? data.missingDocuments : [],
    history: Array.isArray(data.history) ? data.history : [],
  };
}

export async function toggleAdminConsentLegalHold(
  consentId: string,
  legalHold: boolean,
  reason?: string
): Promise<{ record: TermsAcceptanceLog }> {
  const res = await fetchWithCredentials(
    `/api/admin/legal/consents/${encodeURIComponent(consentId)}/legal-hold`,
    {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({ legalHold, reason }),
    }
  );
  return parseJsonResponse<{ record: TermsAcceptanceLog }>(res);
}

export async function logAdminLegalExportAttempt(payload: {
  recordCount: number;
  filters: Record<string, unknown>;
  status: 'success' | 'failed';
  errorMessage?: string;
  fileName?: string;
}): Promise<{ exportLog: LegalExportLog }> {
  const res = await fetchWithCredentials('/api/admin/legal/consents/export-log', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ exportLog: LegalExportLog }>(res);
}

export async function fetchAdminLegalExportLogs(limit = 100): Promise<LegalExportLog[]> {
  const res = await fetchWithCredentials(`/api/admin/legal/exports?limit=${limit}`, {
    cache: 'no-store',
    headers: getAdminAuthHeaders(),
  });
  const data = await parseJsonResponse<{ exports: LegalExportLog[] }>(res);
  return Array.isArray(data.exports) ? data.exports : [];
}

export async function fetchAdminLegalAuditLogs(limit = 150): Promise<LegalDocumentAuditLog[]> {
  const res = await fetchWithCredentials(`/api/admin/legal/audit-logs?limit=${limit}`, {
    cache: 'no-store',
    headers: getAdminAuthHeaders(),
  });
  const data = await parseJsonResponse<{ auditLogs: LegalDocumentAuditLog[] }>(res);
  return Array.isArray(data.auditLogs) ? data.auditLogs : [];
}

export interface RetentionStateResponse {
  settings: LegalRetentionSettings;
  runs: LegalRetentionRunLog[];
  eligiblePreviewCount: number;
  protectedCount: number;
}

function normalizeRetentionResponse(data: Partial<RetentionStateResponse>): RetentionStateResponse {
  return {
    settings: data.settings ? { ...DEFAULT_RETENTION_SETTINGS, ...data.settings } : { ...DEFAULT_RETENTION_SETTINGS },
    runs: Array.isArray(data.runs) ? data.runs : [],
    eligiblePreviewCount: typeof data.eligiblePreviewCount === 'number' ? data.eligiblePreviewCount : 0,
    protectedCount: typeof data.protectedCount === 'number' ? data.protectedCount : 0,
  };
}

export async function fetchAdminLegalRetention(): Promise<RetentionStateResponse> {
  const res = await fetchWithCredentials('/api/admin/legal/retention', {
    cache: 'no-store',
    headers: getAdminAuthHeaders(),
  });
  const data = await parseJsonResponse<Partial<RetentionStateResponse>>(res);
  return normalizeRetentionResponse(data);
}

export async function updateAdminLegalRetention(
  payload: Partial<
    Pick<
      LegalRetentionSettings,
      | 'retentionDays'
      | 'autoCleanupEnabled'
      | 'preserveActiveVersionConsents'
      | 'preserveLegalHold'
      | 'dpdpReviewAcknowledged'
      | 'dpdpReviewNotes'
    >
  >
): Promise<RetentionStateResponse> {
  const res = await fetchWithCredentials('/api/admin/legal/retention', {
    method: 'PUT',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<Partial<RetentionStateResponse>>(res);
  return normalizeRetentionResponse(data);
}

export async function runAdminLegalRetentionCleanup(): Promise<
  RetentionStateResponse & { run: LegalRetentionRunLog }
> {
  const res = await fetchWithCredentials('/api/admin/legal/retention/run', {
    method: 'POST',
    headers: adminHeaders(),
  });
  const data = await parseJsonResponse<Partial<RetentionStateResponse> & { run: LegalRetentionRunLog }>(res);
  return {
    ...normalizeRetentionResponse(data),
    run: data.run,
  };
}

// ============================================================================
// REAL EXCEL (.XLSX) EXPORT WITH DATE FORMATTING & METADATA SHEET
// ============================================================================

export async function exportConsentsToXlsx(params: {
  rows: ConsentTrackerRow[];
  filters: Record<string, unknown>;
  adminId: string;
  adminName: string;
}): Promise<{ fileName: string; recordCount: number }> {
  const now = new Date();
  const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const fileName = `javed-electronics-legal-consents-${stamp}.xlsx`;

  try {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = params.adminName || 'Javed Electronics Admin';
    workbook.created = now;

    // Sheet 1: Consent Records
    const ws = workbook.addWorksheet('Consent Records');
    ws.columns = [
      { header: 'User ID', key: 'userId', width: 22 },
      { header: 'Full Name', key: 'userName', width: 24 },
      { header: 'Email / Username', key: 'email', width: 28 },
      { header: 'Role', key: 'role', width: 16 },
      { header: 'Document Type', key: 'documentType', width: 18 },
      { header: 'Document Title', key: 'documentTitle', width: 32 },
      { header: 'Accepted Version', key: 'versionNumber', width: 16 },
      { header: 'Acceptance Status', key: 'status', width: 16 },
      { header: 'Accepted Timestamp (UTC)', key: 'acceptedAt', width: 24 },
      { header: 'Document Hash (SHA-256)', key: 'documentContentHash', width: 42 },
      { header: 'IP Address', key: 'ipAddress', width: 18 },
      { header: 'Device / Browser', key: 'userAgent', width: 34 },
      { header: 'Legal Hold', key: 'legalHold', width: 12 },
      { header: 'Retention Eligible Date (UTC)', key: 'retentionEligibleAt', width: 24 },
    ];

    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F172A' },
    };

    for (const row of params.rows) {
      const added = ws.addRow({
        userId: row.userId,
        userName: row.userName,
        email: row.email,
        role: row.role,
        documentType: row.documentType,
        documentTitle: row.documentTitle,
        versionNumber: `v${row.versionNumber}`,
        status: row.status.toUpperCase(),
        acceptedAt: row.acceptedAt ? new Date(row.acceptedAt) : 'PENDING',
        documentContentHash: row.documentContentHash || '',
        ipAddress: row.ipAddress || '',
        userAgent: row.userAgent || '',
        legalHold: row.legalHold ? 'YES' : 'NO',
        retentionEligibleAt: row.retentionEligibleAt ? new Date(row.retentionEligibleAt) : '',
      });

      if (row.acceptedAt) {
        added.getCell('acceptedAt').numFmt = 'yyyy-mm-dd hh:mm:ss';
      }
      if (row.retentionEligibleAt) {
        added.getCell('retentionEligibleAt').numFmt = 'yyyy-mm-dd hh:mm:ss';
      }
    }

    ws.views = [{ state: 'frozen', ySplit: 1 }];

    // Sheet 2: Export Metadata
    const metaWs = workbook.addWorksheet('Export Metadata');
    metaWs.columns = [
      { header: 'Field', key: 'field', width: 28 },
      { header: 'Value', key: 'value', width: 64 },
    ];
    metaWs.getRow(1).font = { bold: true };
    const metaRows = [
      { field: 'Organization', value: 'Javed Electronics Quick Commerce' },
      { field: 'Export File Name', value: fileName },
      { field: 'Export Timestamp (UTC)', value: now },
      { field: 'Exported By Admin ID', value: params.adminId },
      { field: 'Exported By Admin Name', value: params.adminName },
      { field: 'Total Records Exported', value: params.rows.length },
      { field: 'Applied Filters (JSON)', value: JSON.stringify(params.filters) },
      {
        field: 'Retention Notice',
        value: 'Exporting records does NOT delete consents or reset data retention deadlines.',
      },
    ];
    for (const mr of metaRows) {
      const r = metaWs.addRow(mr);
      if (mr.value instanceof Date) {
        r.getCell('value').numFmt = 'yyyy-mm-dd hh:mm:ss';
      }
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(url), 1500);

    // Log successful export separately (never deletes or modifies consents)
    await logAdminLegalExportAttempt({
      recordCount: params.rows.length,
      filters: params.filters,
      status: 'success',
      fileName,
    });

    return { fileName, recordCount: params.rows.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate Excel (.xlsx) export.';
    // Log failed export without touching any consent records
    try {
      await logAdminLegalExportAttempt({
        recordCount: params.rows.length,
        filters: params.filters,
        status: 'failed',
        errorMessage: message,
        fileName,
      });
    } catch {
      // Ignore secondary logging error
    }
    throw new Error(message);
  }
}
