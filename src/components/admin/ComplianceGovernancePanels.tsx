import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Cookie,
  FileSearch,
  Globe,
  History,
  Image as ImageIcon,
  RefreshCw,
  Save,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  fetchAdminComplianceAuditLogs,
  fetchAdminComplianceProfile,
  fetchAdminCookiePreferences,
  fetchAdminDataDeletions,
  fetchAdminGranularConsents,
  fetchAdminGrievances,
  fetchAdminReviewReports,
  fetchAdminThirdPartyIntegrations,
  processAdminDataDeletion,
  runAdminComplianceMonitorScan,
  scanAdminContentClaims,
  updateAdminComplianceIssue,
  updateAdminComplianceProfile,
  updateAdminGrievance,
  updateAdminThirdPartyIntegration,
} from '../../services/complianceService';
import {
  auditImageCopyrightUrl,
  detectUnsupportedAdvertisingClaims,
} from '../../utils/complianceGuards';
import type {
  AdvertisingClaimWarning,
  BusinessComplianceProfile,
  ComplianceAuditLogEntry,
  ComplianceIssueRecord,
  ComplianceMonitorSummary,
  CookiePreferencesRecord,
  DataDeletionRequestRecord,
  DataDeletionStatus,
  GrievanceComplaintRecord,
  GrievanceStatus,
  ImageCopyrightAuditItem,
  ReviewReportRecord,
  ThirdPartyIntegrationRecord,
  UserGranularConsentRecord,
} from '../../types/compliance';

export type GovernancePanelTab =
  | 'monitor'
  | 'profile'
  | 'grievances'
  | 'deletions'
  | 'cookies_consents'
  | 'integrations_scanners';

interface ComplianceGovernancePanelsProps {
  activeTab: GovernancePanelTab;
  currentAdminId: string;
  currentAdminName: string;
  canConfigure: boolean;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  refreshSignal?: number;
}

const SEVERITY_BADGE: Record<ComplianceIssueRecord['severity'], string> = {
  critical: 'bg-rose-100 text-rose-900 border-rose-300',
  high: 'bg-orange-100 text-orange-900 border-orange-300',
  medium: 'bg-amber-100 text-amber-900 border-amber-300',
  low: 'bg-sky-100 text-sky-900 border-sky-300',
  best_practice: 'bg-slate-100 text-slate-700 border-slate-300',
};

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export const ComplianceGovernancePanels: React.FC<ComplianceGovernancePanelsProps> = ({
  activeTab,
  currentAdminId,
  currentAdminName,
  canConfigure,
  onNotify,
  refreshSignal = 0,
}) => {
  const { products } = useStore();

  // Monitor & Audit state
  const [monitorSummary, setMonitorSummary] = useState<ComplianceMonitorSummary | null>(null);
  const [auditLogs, setAuditLogs] = useState<ComplianceAuditLogEntry[]>([]);
  const [monitorLoading, setMonitorLoading] = useState(false);
  const [issueEdits, setIssueEdits] = useState<
    Record<
      string,
      {
        status: ComplianceIssueRecord['status'];
        responsibleAdmin: string;
        dueDate: string;
        remediationNotes: string;
      }
    >
  >({});

  // Business Profile state
  const [profile, setProfile] = useState<BusinessComplianceProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);

  // Grievances state
  const [grievances, setGrievances] = useState<GrievanceComplaintRecord[]>([]);
  const [grievanceStatusFilter, setGrievanceStatusFilter] = useState<string>('');
  const [grievanceSearch, setGrievanceSearch] = useState('');
  const [grievancesLoading, setGrievancesLoading] = useState(false);
  const [grievanceDrafts, setGrievanceDrafts] = useState<
    Record<string, { status: GrievanceStatus; resolutionNotes: string }>
  >({});

  // DPDP Deletions state
  const [deletions, setDeletions] = useState<DataDeletionRequestRecord[]>([]);
  const [deletionsLoading, setDeletionsLoading] = useState(false);
  const [deletionDrafts, setDeletionDrafts] = useState<
    Record<string, { status: DataDeletionStatus; adminNotes: string }>
  >({});

  // Cookies & Granular Consents state
  const [cookieLogs, setCookieLogs] = useState<CookiePreferencesRecord[]>([]);
  const [granularConsents, setGranularConsents] = useState<UserGranularConsentRecord[]>([]);
  const [consentsLoading, setConsentsLoading] = useState(false);

  // Third-Party Integrations & Scanners state
  const [integrations, setIntegrations] = useState<ThirdPartyIntegrationRecord[]>([]);
  const [reviewReports, setReviewReports] = useState<ReviewReportRecord[]>([]);
  const [scanResult, setScanResult] = useState<{
    claimWarnings: Array<{ label: string; warning: AdvertisingClaimWarning }>;
    imageAudits: Array<{ label: string; audit: ImageCopyrightAuditItem }>;
  } | null>(null);
  const [scannerBusy, setScannerBusy] = useState(false);

  const catalogMetrics = useMemo(() => {
    let missingCountry = 0;
    let externalStock = 0;
    let missingAlt = 0;
    let riskyClaims = 0;
    for (const p of products) {
      if (!p.countryOfOrigin || !p.countryOfOrigin.trim()) missingCountry += 1;
      const urls = p.images || [];
      if (urls.some((u) => auditImageCopyrightUrl(u, p.imageLicenseSource).riskLevel !== 'safe')) {
        externalStock += 1;
      }
      if (!p.imageAltTexts || p.imageAltTexts.length === 0 || !p.imageAltTexts[0]?.trim()) {
        missingAlt += 1;
      }
      const claims = detectUnsupportedAdvertisingClaims(
        `${p.name} ${p.shortDescription || ''} ${p.description || ''}`
      );
      if (claims.length > 0) riskyClaims += 1;
    }
    return {
      totalProducts: products.length,
      productsMissingCountryOfOrigin: missingCountry,
      productsWithExternalStockImages: externalStock,
      productsMissingAltText: missingAlt,
      productsWithRiskyClaims: riskyClaims,
    };
  }, [products]);

  const loadMonitor = useCallback(async () => {
    setMonitorLoading(true);
    try {
      const [summary, logs] = await Promise.all([
        runAdminComplianceMonitorScan(catalogMetrics),
        fetchAdminComplianceAuditLogs(100),
      ]);
      setMonitorSummary(summary);
      setAuditLogs(logs);
      const nextEdits: typeof issueEdits = {};
      for (const issue of summary.issues) {
        nextEdits[issue.id] = {
          status: issue.status,
          responsibleAdmin: issue.responsibleAdmin || '',
          dueDate: issue.dueDate ? issue.dueDate.slice(0, 10) : '',
          remediationNotes: issue.remediationNotes || '',
        };
      }
      setIssueEdits(nextEdits);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to run compliance monitor scan.',
        'error'
      );
    } finally {
      setMonitorLoading(false);
    }
  }, [catalogMetrics, onNotify]);

  const loadProfile = useCallback(async () => {
    setProfileLoading(true);
    try {
      const p = await fetchAdminComplianceProfile();
      setProfile(p);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load business profile.', 'error');
    } finally {
      setProfileLoading(false);
    }
  }, [onNotify]);

  const loadGrievances = useCallback(async () => {
    setGrievancesLoading(true);
    try {
      const rows = await fetchAdminGrievances({
        status: grievanceStatusFilter || undefined,
        search: grievanceSearch.trim() || undefined,
      });
      setGrievances(rows);
      const nextDrafts: typeof grievanceDrafts = {};
      for (const r of rows) {
        nextDrafts[r.id] = {
          status: r.status,
          resolutionNotes: r.resolutionNotes || '',
        };
      }
      setGrievanceDrafts(nextDrafts);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load grievances.', 'error');
    } finally {
      setGrievancesLoading(false);
    }
  }, [grievanceStatusFilter, grievanceSearch, onNotify]);

  const loadDeletions = useCallback(async () => {
    setDeletionsLoading(true);
    try {
      const rows = await fetchAdminDataDeletions();
      setDeletions(rows);
      const nextDrafts: typeof deletionDrafts = {};
      for (const r of rows) {
        nextDrafts[r.id] = {
          status: r.status,
          adminNotes: r.adminNotes || '',
        };
      }
      setDeletionDrafts(nextDrafts);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load erasure requests.', 'error');
    } finally {
      setDeletionsLoading(false);
    }
  }, [onNotify]);

  const loadCookiesAndConsents = useCallback(async () => {
    setConsentsLoading(true);
    try {
      const [cookies, consents] = await Promise.all([
        fetchAdminCookiePreferences(),
        fetchAdminGranularConsents(),
      ]);
      setCookieLogs(cookies);
      setGranularConsents(consents);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to load cookie & granular consents.',
        'error'
      );
    } finally {
      setConsentsLoading(false);
    }
  }, [onNotify]);

  const loadIntegrationsAndReports = useCallback(async () => {
    setScannerBusy(true);
    try {
      const [ints, reports] = await Promise.all([
        fetchAdminThirdPartyIntegrations(),
        fetchAdminReviewReports(),
      ]);
      setIntegrations(ints);
      setReviewReports(reports);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to load integrations & review reports.',
        'error'
      );
    } finally {
      setScannerBusy(false);
    }
  }, [onNotify]);

  useEffect(() => {
    if (activeTab === 'monitor') void loadMonitor();
    else if (activeTab === 'profile') void loadProfile();
    else if (activeTab === 'grievances') void loadGrievances();
    else if (activeTab === 'deletions') void loadDeletions();
    else if (activeTab === 'cookies_consents') void loadCookiesAndConsents();
    else if (activeTab === 'integrations_scanners') void loadIntegrationsAndReports();
  }, [
    activeTab,
    refreshSignal,
    loadMonitor,
    loadProfile,
    loadGrievances,
    loadDeletions,
    loadCookiesAndConsents,
    loadIntegrationsAndReports,
  ]);

  const handleRunLiveCatalogScan = async () => {
    setScannerBusy(true);
    try {
      const texts = products.slice(0, 60).map((p) => ({
        label: `Product: ${p.name}`,
        text: `${p.name} ${p.shortDescription || ''} ${p.description || ''}`,
      }));
      const imageUrls = products.slice(0, 60).flatMap((p) =>
        (p.images || []).slice(0, 2).map((url, idx) => ({
          label: `${p.name} (Image #${idx + 1})`,
          url,
          license: p.imageLicenseSource,
        }))
      );
      const res = await scanAdminContentClaims({ texts, imageUrls });
      setScanResult(res);
      onNotify(
        `Scanned ${texts.length} product descriptions & ${imageUrls.length} images: ${res.claimWarnings.length} claim warning(s), ${res.imageAudits.filter((i) => i.audit.riskLevel !== 'safe').length} image licensing warning(s).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Scanner failed.', 'error');
    } finally {
      setScannerBusy(false);
    }
  };

  // =========================================================================
  // 1. AUTOMATED COMPLIANCE MONITOR & AUDIT LOGS
  // =========================================================================
  if (activeTab === 'monitor') {
    return (
      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-indigo-600" />
                <span>Automated Indian Legal &amp; Privacy Compliance Monitor</span>
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Scans live policies, business disclosures, grievance officer verification, SLA queues,
                and product catalog compliance without fabricating scores.
              </p>
            </div>
            <button
              type="button"
              disabled={monitorLoading}
              onClick={() => void loadMonitor()}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${monitorLoading ? 'animate-spin' : ''}`} />
              <span>{monitorLoading ? 'Scanning...' : 'Run Live Scan'}</span>
            </button>
          </div>

          {monitorSummary && (
            <>
              {/* Honest Overall Readiness Banner */}
              <div
                className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                  monitorSummary.canShowVerifiedBadge
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : monitorSummary.overallStatus === 'action_required'
                    ? 'bg-rose-50 border-rose-200 text-rose-950'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-extrabold uppercase tracking-wider">
                      Status:{' '}
                      {monitorSummary.canShowVerifiedBadge
                        ? 'Verified Ready (Owner + Counsel Confirmed)'
                        : monitorSummary.overallStatus === 'action_required'
                        ? 'Action Required — Mandatory Legal Items Open'
                        : 'Pending Owner / Legal Counsel Verification'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/80 border border-current/20 text-[11px] font-mono font-bold">
                      {monitorSummary.verifiedChecksCount} / {monitorSummary.totalChecksCount} checks verified
                    </span>
                  </div>
                  <p className="text-[11px] opacity-90">{monitorSummary.disclaimer}</p>
                </div>
                <div className="text-[10px] font-mono opacity-80">
                  Last scan: {fmtDateTime(monitorSummary.scannedAt)}
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-[10px] font-bold uppercase text-rose-700">Critical Open</div>
                  <div className="text-xl font-black text-rose-900">{monitorSummary.criticalOpenCount}</div>
                </div>
                <div className="p-3 rounded-xl bg-orange-50 border border-orange-200">
                  <div className="text-[10px] font-bold uppercase text-orange-700">High Open</div>
                  <div className="text-xl font-black text-orange-900">{monitorSummary.highOpenCount}</div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[10px] font-bold uppercase text-amber-700">Medium Open</div>
                  <div className="text-xl font-black text-amber-900">{monitorSummary.mediumOpenCount}</div>
                </div>
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-200">
                  <div className="text-[10px] font-bold uppercase text-sky-700">Low / Advisory</div>
                  <div className="text-xl font-black text-sky-900">{monitorSummary.lowOpenCount}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-600">Total Pending</div>
                  <div className="text-xl font-black text-slate-900">{monitorSummary.pendingTasksCount}</div>
                </div>
              </div>

              {/* Issues Action List */}
              <div className="space-y-2.5">
                <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Detected Compliance Issues &amp; Remediation Tracker ({monitorSummary.issues.length})
                </h5>
                {monitorSummary.issues.map((issue) => {
                  const edit = issueEdits[issue.id] || {
                    status: issue.status,
                    responsibleAdmin: issue.responsibleAdmin || '',
                    dueDate: issue.dueDate ? issue.dueDate.slice(0, 10) : '',
                    remediationNotes: issue.remediationNotes || '',
                  };
                  return (
                    <div
                      key={issue.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded border text-[10px] font-extrabold uppercase ${
                                SEVERITY_BADGE[issue.severity]
                              }`}
                            >
                              {issue.severity.replace('_', ' ')}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                issue.isMandatoryLaw
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {issue.isMandatoryLaw ? 'Mandatory Law' : 'Best Practice'}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500">{issue.code}</span>
                          </div>
                          <div className="text-xs font-extrabold text-slate-900">{issue.title}</div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">{issue.detail}</p>
                          <p className="text-[10px] text-indigo-700 font-semibold">
                            Reference: {issue.legalReference}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-1 rounded-lg text-[10px] font-extrabold uppercase shrink-0 ${
                            issue.status === 'resolved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : issue.status === 'in_progress'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {issue.status.replace('_', ' ')}
                        </span>
                      </div>

                      {canConfigure && (
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200/80">
                          <select
                            value={edit.status}
                            onChange={(e) =>
                              setIssueEdits((prev) => ({
                                ...prev,
                                [issue.id]: {
                                  ...edit,
                                  status: e.target.value as ComplianceIssueRecord['status'],
                                },
                              }))
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold"
                          >
                            <option value="open">Open</option>
                            <option value="in_progress">In Progress</option>
                            <option value="resolved">Resolved</option>
                            <option value="accepted_risk">Accepted Risk</option>
                          </select>
                          <input
                            type="text"
                            value={edit.responsibleAdmin}
                            onChange={(e) =>
                              setIssueEdits((prev) => ({
                                ...prev,
                                [issue.id]: { ...edit, responsibleAdmin: e.target.value },
                              }))
                            }
                            placeholder="Responsible admin"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px]"
                          />
                          <input
                            type="date"
                            value={edit.dueDate}
                            onChange={(e) =>
                              setIssueEdits((prev) => ({
                                ...prev,
                                [issue.id]: { ...edit, dueDate: e.target.value },
                              }))
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await updateAdminComplianceIssue(issue.id, {
                                  status: edit.status,
                                  responsibleAdmin: edit.responsibleAdmin,
                                  dueDate: edit.dueDate || null,
                                  remediationNotes: edit.remediationNotes,
                                });
                                onNotify(`Updated issue ${issue.code}.`);
                                void loadMonitor();
                              } catch (err) {
                                onNotify(
                                  err instanceof Error ? err.message : 'Failed to update issue.',
                                  'error'
                                );
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Save Status
                          </button>
                          <input
                            type="text"
                            value={edit.remediationNotes}
                            onChange={(e) =>
                              setIssueEdits((prev) => ({
                                ...prev,
                                [issue.id]: { ...edit, remediationNotes: e.target.value },
                              }))
                            }
                            placeholder="Remediation / counsel review notes..."
                            className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px]"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Compliance Audit Trail */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-xs">
          <h5 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600" />
            <span>Immutable Compliance Audit Log ({auditLogs.length})</span>
          </h5>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No compliance audit entries recorded yet.</p>
          ) : (
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-[11px]">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-slate-900">{log.action}</span>
                    <span className="text-slate-500 ml-2">
                      {log.entityType}
                      {log.entityId ? ` (${log.entityId})` : ''}
                    </span>
                    <span className="block text-[10px] text-slate-400">
                      By {log.actorName} ({log.actorRole})
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500">
                    {fmtDateTime(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. BUSINESS IDENTITY & GRIEVANCE OFFICER CONFIGURATION
  // =========================================================================
  if (activeTab === 'profile') {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-600" />
              <span>Verified Business Identity &amp; Grievance Officer Profile</span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Displayed in public Footer, About disclosures, and Grievance Portal under E-Commerce
              Rules, 2020 (Rule 4). Never enter unverified placeholder details.
            </p>
          </div>
          {profile && (
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                profile.isBusinessIdentityVerified && profile.isGrievanceOfficerVerified
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-900'
              }`}
            >
              {profile.isBusinessIdentityVerified && profile.isGrievanceOfficerVerified
                ? 'Owner Verified'
                : 'Verification Incomplete'}
            </span>
          )}
        </div>

        {profileLoading || !profile ? (
          <p className="text-xs text-slate-500 py-6">Loading compliance profile...</p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setProfileSaving(true);
              try {
                const updated = await updateAdminComplianceProfile(profile);
                setProfile(updated);
                onNotify('Business & Grievance Officer compliance profile saved.');
              } catch (err) {
                onNotify(
                  err instanceof Error ? err.message : 'Unable to save compliance profile.',
                  'error'
                );
              } finally {
                setProfileSaving(false);
              }
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Legal Business Entity Name *
                </label>
                <input
                  type="text"
                  value={profile.legalBusinessName}
                  onChange={(e) => setProfile({ ...profile, legalBusinessName: e.target.value })}
                  placeholder="Exact registered proprietor / firm / Pvt Ltd name"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Brand / Trade Name *</label>
                <input
                  type="text"
                  value={profile.brandName}
                  onChange={(e) => setProfile({ ...profile, brandName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Registered Principal Business Address *
                </label>
                <input
                  type="text"
                  value={profile.registeredAddress}
                  onChange={(e) => setProfile({ ...profile, registeredAddress: e.target.value })}
                  placeholder="Full verified shop / office address with PIN code"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">GSTIN</label>
                <input
                  type="text"
                  value={profile.gstin}
                  onChange={(e) => setProfile({ ...profile, gstin: e.target.value.toUpperCase() })}
                  placeholder="15-character GSTIN"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Website / App Domain</label>
                <input
                  type="text"
                  value={profile.websiteDomain}
                  onChange={(e) => setProfile({ ...profile, websiteDomain: e.target.value })}
                  placeholder="https://javedelectronics.in"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Customer Support Email *</label>
                <input
                  type="email"
                  value={profile.supportEmail}
                  onChange={(e) => setProfile({ ...profile, supportEmail: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Customer Support Phone *</label>
                <input
                  type="tel"
                  value={profile.supportPhone}
                  onChange={(e) => setProfile({ ...profile, supportPhone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Privacy &amp; DPDP Data Rights Email *
                </label>
                <input
                  type="email"
                  value={profile.privacyContactEmail}
                  onChange={(e) => setProfile({ ...profile, privacyContactEmail: e.target.value })}
                  placeholder="privacy@yourdomain.in"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-3">
              <h5 className="text-xs font-extrabold uppercase tracking-wider text-rose-800">
                Designated Indian Resident Grievance Officer (Rule 4(4), E-Commerce Rules, 2020)
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Grievance Officer Full Name *
                  </label>
                  <input
                    type="text"
                    value={profile.grievanceOfficerName}
                    onChange={(e) =>
                      setProfile({ ...profile, grievanceOfficerName: e.target.value })
                    }
                    placeholder="Real named Indian resident officer"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Designation *</label>
                  <input
                    type="text"
                    value={profile.grievanceOfficerDesignation}
                    onChange={(e) =>
                      setProfile({ ...profile, grievanceOfficerDesignation: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Grievance Email *</label>
                  <input
                    type="email"
                    value={profile.grievanceOfficerEmail}
                    onChange={(e) =>
                      setProfile({ ...profile, grievanceOfficerEmail: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Grievance Phone *</label>
                  <input
                    type="tel"
                    value={profile.grievanceOfficerPhone}
                    onChange={(e) =>
                      setProfile({ ...profile, grievanceOfficerPhone: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Working Hours</label>
                  <input
                    type="text"
                    value={profile.grievanceWorkingHours}
                    onChange={(e) =>
                      setProfile({ ...profile, grievanceWorkingHours: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profile.isBusinessIdentityVerified}
                  onChange={(e) =>
                    setProfile({ ...profile, isBusinessIdentityVerified: e.target.checked })
                  }
                  className="mt-0.5 w-4 h-4 accent-emerald-600"
                />
                <span>
                  <strong>Confirm Legal Business Identity Verified:</strong> Legal entity name,
                  registered address, support email, and support phone have been verified against
                  official registration records.
                </span>
              </label>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profile.isGrievanceOfficerVerified}
                  onChange={(e) =>
                    setProfile({ ...profile, isGrievanceOfficerVerified: e.target.checked })
                  }
                  className="mt-0.5 w-4 h-4 accent-emerald-600"
                />
                <span>
                  <strong>Confirm Grievance Officer Appointed &amp; Verified:</strong> Named Indian
                  resident Grievance Officer email and phone are active and monitored for 48-hour
                  acknowledgment SLA.
                </span>
              </label>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profile.legalCounselReviewed}
                  onChange={(e) =>
                    setProfile({ ...profile, legalCounselReviewed: e.target.checked })
                  }
                  className="mt-0.5 w-4 h-4 accent-indigo-600"
                />
                <span>
                  <strong>Indian Legal Counsel Reviewed:</strong> Published Terms, Privacy, Refund,
                  Shipping, and Cookie policies have been reviewed by qualified Indian legal counsel.
                </span>
              </label>
            </div>

            {canConfigure && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={profileSaving}
                  className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{profileSaving ? 'Saving...' : 'Save Compliance Profile'}</span>
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    );
  }

  // =========================================================================
  // 3. GRIEVANCE DESK (48h ACK / 30d RESOLUTION SLA)
  // =========================================================================
  if (activeTab === 'grievances') {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Scale className="w-5 h-5 text-rose-600" />
              <span>Consumer Grievance Redressal Desk (48h Ack / 30d Resolution SLA)</span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Server-persisted consumer complaints with SHA-256 recorded copy hash and immutable
              status timeline.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={grievanceSearch}
              onChange={(e) => setGrievanceSearch(e.target.value)}
              placeholder="Search ticket / phone / order..."
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
            />
            <select
              value={grievanceStatusFilter}
              onChange={(e) => setGrievanceStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
            >
              <option value="">All Statuses</option>
              <option value="open">Open</option>
              <option value="acknowledged">Acknowledged</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="escalated">Escalated</option>
              <option value="closed">Closed</option>
            </select>
            <button
              type="button"
              onClick={() => void loadGrievances()}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              Refresh
            </button>
          </div>
        </div>

        {grievancesLoading ? (
          <p className="text-xs text-slate-500 py-6">Loading grievance tickets...</p>
        ) : grievances.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-xl border border-slate-200">
            No consumer grievance complaints found for the selected filter.
          </p>
        ) : (
          <div className="space-y-3">
            {grievances.map((g) => {
              const draft = grievanceDrafts[g.id] || {
                status: g.status,
                resolutionNotes: g.resolutionNotes || '',
              };
              const ackBreached =
                !g.acknowledgedAt && new Date(g.acknowledgeDueAt).getTime() < Date.now();
              return (
                <div
                  key={g.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-extrabold text-slate-900">
                        {g.ticketNumber}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold">
                        {g.category.replace(/_/g, ' ')}
                      </span>
                      {ackBreached && (
                        <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-extrabold">
                          48h Ack SLA Overdue
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-slate-500">
                      Filed: {fmtDateTime(g.createdAt)} · Resolve by {fmtDateTime(g.resolveDueAt)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-700">
                    <strong>{g.complainantName}</strong> · {g.complainantPhone}
                    {g.complainantEmail ? ` · ${g.complainantEmail}` : ''}
                    {g.orderOrServiceRef ? ` · Ref: ${g.orderOrServiceRef}` : ''}
                  </div>
                  <p className="text-[11px] text-slate-800 bg-white p-2.5 rounded-lg border border-slate-200">
                    {g.description}
                  </p>

                  {canConfigure && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setGrievanceDrafts((prev) => ({
                            ...prev,
                            [g.id]: { ...draft, status: e.target.value as GrievanceStatus },
                          }))
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold"
                      >
                        <option value="open">Open</option>
                        <option value="acknowledged">Acknowledged</option>
                        <option value="in_progress">In Progress</option>
                        <option value="resolved">Resolved</option>
                        <option value="escalated">Escalated</option>
                        <option value="closed">Closed</option>
                      </select>
                      <input
                        type="text"
                        value={draft.resolutionNotes}
                        onChange={(e) =>
                          setGrievanceDrafts((prev) => ({
                            ...prev,
                            [g.id]: { ...draft, resolutionNotes: e.target.value },
                          }))
                        }
                        placeholder="Resolution / action note..."
                        className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await updateAdminGrievance(g.id, {
                              status: draft.status,
                              assignedToId: currentAdminId,
                              assignedToName: currentAdminName,
                              resolutionNotes: draft.resolutionNotes,
                              note: draft.resolutionNotes || `Status updated to ${draft.status}`,
                            });
                            onNotify(`Updated ticket ${g.ticketNumber}.`);
                            void loadGrievances();
                          } catch (err) {
                            onNotify(
                              err instanceof Error ? err.message : 'Unable to update grievance.',
                              'error'
                            );
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Update Ticket
                      </button>
                    </div>
                  )}

                  {g.history && g.history.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/70 space-y-1 text-[10px] text-slate-500">
                      <span className="font-bold uppercase text-slate-600">Status History:</span>
                      {g.history.map((h) => (
                        <div key={h.id}>
                          [{fmtDateTime(h.createdAt)}] <strong>{h.newStatus}</strong> by {h.actorName} —{' '}
                          {h.note}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // 4. DPDP DATA DELETION / ERASURE REQUESTS
  // =========================================================================
  if (activeTab === 'deletions') {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-rose-600" />
              <span>DPDP Right to Erasure / Data Deletion Queue</span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Marking a request as <strong>Anonymized</strong> or <strong>Completed</strong>{' '}
              automatically withdraws optional marketing consents while preserving mandatory 72-month
              CGST tax invoice retention notes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadDeletions()}
            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
          >
            Refresh Queue
          </button>
        </div>

        {deletionsLoading ? (
          <p className="text-xs text-slate-500 py-6">Loading deletion requests...</p>
        ) : deletions.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-xl border border-slate-200">
            No DPDP personal data deletion requests submitted yet.
          </p>
        ) : (
          <div className="space-y-3">
            {deletions.map((req) => {
              const draft = deletionDrafts[req.id] || {
                status: req.status,
                adminNotes: req.adminNotes || '',
              };
              return (
                <div
                  key={req.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-extrabold text-slate-900">
                      {req.requestNumber} · {req.userName} ({req.userContactMasked})
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-slate-300 text-[10px] font-bold uppercase">
                      {req.status.replace(/_/g, ' ')} · Due {fmtDateTime(req.dueAt)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-700">Reason: {req.reason}</p>
                  <p className="text-[10px] text-slate-500">{req.statutoryRetentionNote}</p>
                  {canConfigure && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setDeletionDrafts((prev) => ({
                            ...prev,
                            [req.id]: { ...draft, status: e.target.value as DataDeletionStatus },
                          }))
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold"
                      >
                        <option value="pending">Pending</option>
                        <option value="in_review">In Review</option>
                        <option value="anonymized">Anonymized (Profile Cleared)</option>
                        <option value="completed">Completed</option>
                        <option value="rejected_statutory_hold">Statutory Hold</option>
                      </select>
                      <input
                        type="text"
                        value={draft.adminNotes}
                        onChange={(e) =>
                          setDeletionDrafts((prev) => ({
                            ...prev,
                            [req.id]: { ...draft, adminNotes: e.target.value },
                          }))
                        }
                        placeholder="Processing / anonymization notes..."
                        className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await processAdminDataDeletion(req.id, draft);
                            onNotify(`Processed erasure request ${req.requestNumber}.`);
                            void loadDeletions();
                          } catch (err) {
                            onNotify(
                              err instanceof Error ? err.message : 'Unable to process request.',
                              'error'
                            );
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Save Decision
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // 5. COOKIE PREFERENCES & GRANULAR FORM CONSENTS
  // =========================================================================
  if (activeTab === 'cookies_consents') {
    return (
      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Cookie className="w-4 h-4 text-amber-600" />
              <span>Recorded Cookie Preferences ({cookieLogs.length})</span>
            </h4>
            <button
              type="button"
              onClick={() => void loadCookiesAndConsents()}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              Refresh
            </button>
          </div>
          {consentsLoading ? (
            <p className="text-xs text-slate-500">Loading consent records...</p>
          ) : cookieLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No cookie consent decisions logged yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 border-y border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-2">Visitor / User</th>
                    <th className="py-2 px-2">Action</th>
                    <th className="py-2 px-2">Analytics</th>
                    <th className="py-2 px-2">Functional</th>
                    <th className="py-2 px-2">Marketing</th>
                    <th className="py-2 px-2">Policy</th>
                    <th className="py-2 px-2">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cookieLogs.slice(0, 50).map((c) => (
                    <tr key={c.id}>
                      <td className="py-2 px-2 font-mono">{c.userId || c.visitorId.slice(0, 14)}</td>
                      <td className="py-2 px-2 font-semibold">{c.consentAction}</td>
                      <td className="py-2 px-2">{c.analytics ? 'ON' : 'OFF'}</td>
                      <td className="py-2 px-2">{c.functional ? 'ON' : 'OFF'}</td>
                      <td className="py-2 px-2">{c.marketing ? 'ON' : 'OFF'}</td>
                      <td className="py-2 px-2 font-mono">v{c.policyVersion}</td>
                      <td className="py-2 px-2">{fmtDateTime(c.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-xs">
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-600" />
            <span>Granular Form Consents &amp; DPDP Withdrawals ({granularConsents.length})</span>
          </h4>
          {granularConsents.length === 0 ? (
            <p className="text-xs text-slate-500">No granular form consents recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 border-y border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-2">User</th>
                    <th className="py-2 px-2">Purpose</th>
                    <th className="py-2 px-2">Source Form</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 px-2">Granted</th>
                    <th className="py-2 px-2">Withdrawn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {granularConsents.slice(0, 80).map((gc) => (
                    <tr key={gc.id}>
                      <td className="py-2 px-2 font-mono">{gc.userId}</td>
                      <td className="py-2 px-2 font-semibold">{gc.purpose}</td>
                      <td className="py-2 px-2">{gc.sourceForm}</td>
                      <td className="py-2 px-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            gc.consentStatus === 'granted'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {gc.consentStatus}
                        </span>
                      </td>
                      <td className="py-2 px-2">{fmtDateTime(gc.grantedAt)}</td>
                      <td className="py-2 px-2">{fmtDateTime(gc.withdrawnAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 6. THIRD-PARTY INTEGRATIONS REGISTRY + CLAIMS & IMAGE COPYRIGHT SCANNERS
  // =========================================================================
  return (
    <div className="space-y-4">
      {/* Live Advertising Claims & Image Copyright Scanner */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <FileSearch className="w-4 h-4 text-indigo-600" />
              <span>Advertising Claims &amp; Image Copyright Risk Scanner</span>
            </h4>
            <p className="text-xs text-slate-500">
              Scans live products for unsubstantiated superlative claims (Consumer Protection Act,
              2019 Sec. 2(28)) and third-party stock / external image licensing risks.
            </p>
          </div>
          <button
            type="button"
            disabled={scannerBusy}
            onClick={() => void handleRunLiveCatalogScan()}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{scannerBusy ? 'Scanning...' : 'Scan Live Product Catalog'}</span>
          </button>
        </div>

        {scanResult && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
              <div className="font-extrabold text-amber-950 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Advertising Claim Warnings ({scanResult.claimWarnings.length})</span>
              </div>
              {scanResult.claimWarnings.length === 0 ? (
                <p className="text-[11px] text-emerald-800 font-semibold">
                  No unsupported superlative or misleading advertising claims detected.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {scanResult.claimWarnings.map((item, i) => (
                    <div key={i} className="p-2 rounded bg-white border border-amber-200 text-[11px]">
                      <div className="font-bold text-slate-900">
                        {item.label} — matched &ldquo;{item.warning.phrase}&rdquo;
                      </div>
                      <p className="text-slate-600">{item.warning.suggestion}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-indigo-600" />
                <span>
                  Image Copyright Risk Flags (
                  {scanResult.imageAudits.filter((x) => x.audit.riskLevel !== 'safe').length})
                </span>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {scanResult.imageAudits
                  .filter((x) => x.audit.riskLevel !== 'safe')
                  .slice(0, 20)
                  .map((item, i) => (
                    <div key={i} className="p-2 rounded bg-white border border-slate-200 text-[11px]">
                      <div className="font-bold text-slate-900">{item.label}</div>
                      <p className="text-slate-600">{item.audit.reason}</p>
                    </div>
                  ))}
                {scanResult.imageAudits.filter((x) => x.audit.riskLevel !== 'safe').length === 0 && (
                  <p className="text-[11px] text-emerald-800 font-semibold">
                    All scanned product images are verified owned or brand-authorized.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Third-Party Integrations & Data Sharing Register */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-xs">
        <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
          <Globe className="w-4 h-4 text-blue-600" />
          <span>Third-Party Integrations &amp; Data-Sharing Registry ({integrations.length})</span>
        </h4>
        <div className="space-y-2">
          {integrations.map((item) => (
            <div
              key={item.id}
              className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-wrap items-start justify-between gap-3 text-[11px]"
            >
              <div className="space-y-1 flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-extrabold text-slate-900 text-xs">{item.name}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold uppercase">
                    {item.category}
                  </span>
                  {item.consentRequired && (
                    <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                      Consent Required
                    </span>
                  )}
                </div>
                <p className="text-slate-600">
                  <strong>Provider:</strong> {item.provider} · <strong>Location:</strong>{' '}
                  {item.processingLocation}
                </p>
                <p className="text-slate-600">
                  <strong>Data Shared:</strong> {item.dataShared}
                </p>
                <p className="text-slate-500">
                  <strong>Retention:</strong> {item.dataRetention}
                </p>
              </div>
              {canConfigure && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const updated = await updateAdminThirdPartyIntegration(item.id, {
                        isActive: !item.isActive,
                      });
                      setIntegrations((prev) =>
                        prev.map((x) => (x.id === updated.id ? updated : x))
                      );
                      onNotify(
                        `${updated.name} marked ${updated.isActive ? 'Active' : 'Inactive'}.`
                      );
                    } catch (err) {
                      onNotify(
                        err instanceof Error ? err.message : 'Unable to update integration.',
                        'error'
                      );
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                    item.isActive
                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      : 'bg-slate-200 text-slate-700 border border-slate-300'
                  }`}
                >
                  {item.isActive ? 'Active' : 'Inactive'}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Flagged Review Reports */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-2.5 shadow-xs">
        <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-600" />
          <span>Customer Review Abuse / Fake Review Reports ({reviewReports.length})</span>
        </h4>
        {reviewReports.length === 0 ? (
          <p className="text-xs text-slate-500">No flagged product reviews reported.</p>
        ) : (
          <div className="space-y-2 text-[11px]">
            {reviewReports.map((r) => (
              <div
                key={r.id}
                className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 flex-wrap"
              >
                <div>
                  <span className="font-mono font-bold text-slate-900">{r.reviewId}</span> ·{' '}
                  <span className="text-rose-700 font-semibold">{r.reason}</span>
                  {r.details ? <span className="text-slate-600"> — {r.details}</span> : null}
                </div>
                <span className="text-[10px] font-mono text-slate-500">
                  {fmtDateTime(r.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
