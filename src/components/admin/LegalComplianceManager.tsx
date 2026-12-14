import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowUpDown,
  Building2,
  CheckCircle2,
  Clock,
  Cookie,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FilePlus2,
  FileSearch,
  FileText,
  History,
  Lock,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  LEGAL_DOCUMENT_TYPES,
  type ConsentTrackerRow,
  type ConsentTrackerStats,
  type LegalDocument,
  type LegalDocumentAuditLog,
  type LegalDocumentType,
  type LegalDocumentVersion,
  type LegalExportLog,
  type LegalRetentionRunLog,
  type LegalRetentionSettings,
  type TermsAcceptanceLog,
} from '../../types/legal';
import {
  archiveAdminLegalVersion,
  createAdminDraftFromDocument,
  createAdminLegalDocumentDraft,
  deleteAdminLegalDraft,
  exportConsentsToXlsx,
  fetchAdminLegalAuditLogs,
  fetchAdminLegalDocuments,
  fetchAdminLegalExportLogs,
  fetchAdminLegalRetention,
  fetchAdminLegalVersion,
  fetchAdminUserConsentHistory,
  publishAdminLegalVersion,
  queryAdminConsentTracker,
  restoreAdminLegalVersion,
  runAdminLegalRetentionCleanup,
  toggleAdminConsentLegalHold,
  unpublishAdminLegalVersion,
  updateAdminLegalDraft,
  updateAdminLegalRetention,
  type RegisteredUserBrief,
} from '../../services/legalService';
import { LegalRichTextEditor } from './LegalRichTextEditor';
import { LegalDocumentRenderer } from '../common/LegalDocumentRenderer';
import { ServerAdminSessionUnlockCard } from './ServerAdminSessionUnlockCard';
import {
  ComplianceGovernancePanels,
  type GovernancePanelTab,
} from './ComplianceGovernancePanels';

interface LegalComplianceManagerProps {
  currentAdminId: string;
  currentAdminName: string;
  registeredUsers: RegisteredUserBrief[];
  permissions: {
    canCreate: boolean;
    canEdit: boolean;
    canPublish: boolean;
    canDelete: boolean;
    canExport: boolean;
    canConfigure: boolean;
  };
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type ComplianceSubTab =
  | 'documents'
  | 'tracker'
  | 'exports'
  | 'retention'
  | GovernancePanelTab;

interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  tone: 'primary' | 'amber' | 'danger';
  onConfirm: () => Promise<void>;
}

const STATUS_BADGE: Record<string, string> = {
  published: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  draft: 'bg-amber-50 text-amber-800 border-amber-200',
  unpublished: 'bg-slate-100 text-slate-700 border-slate-300',
  archived: 'bg-slate-100 text-slate-500 border-slate-200',
  accepted: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  pending: 'bg-rose-50 text-rose-800 border-rose-200',
  superseded: 'bg-indigo-50 text-indigo-800 border-indigo-200',
};

const DOC_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  LEGAL_DOCUMENT_TYPES.map((t) => [t.id, t.label])
);

function formatUtc(iso: string | null | undefined): string {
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

export const LegalComplianceManager: React.FC<LegalComplianceManagerProps> = ({
  currentAdminId,
  currentAdminName,
  registeredUsers,
  permissions,
  onShowToast,
}) => {
  const [subTab, setSubTab] = useState<ComplianceSubTab>('documents');
  const [governanceRefreshSignal, setGovernanceRefreshSignal] = useState(0);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Confirm Dialog
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // =========================================================================
  // SUB-TAB 1: MANAGE LEGAL DOCUMENTS (CMS)
  // =========================================================================
  const [documents, setDocuments] = useState<LegalDocument[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docTypeFilter, setDocTypeFilter] = useState<string>('all');
  const [showAuditDrawer, setShowAuditDrawer] = useState(false);
  const [auditLogs, setAuditLogs] = useState<LegalDocumentAuditLog[]>([]);

  // Document Editor Modal State
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<'new' | 'edit_draft'>('new');
  const [editingVersionId, setEditingVersionId] = useState<string | null>(null);
  const [editingVersionNumber, setEditingVersionNumber] = useState<number>(1);
  const [editorTitle, setEditorTitle] = useState('');
  const [editorDocType, setEditorDocType] = useState<LegalDocumentType>('terms');
  const [editorEffectiveDate, setEditorEffectiveDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [editorIsMandatory, setEditorIsMandatory] = useState(true);
  const [editorContentHtml, setEditorContentHtml] = useState('');
  const [editorSaving, setEditorSaving] = useState(false);

  // Version History & Preview Modals
  const [historyDoc, setHistoryDoc] = useState<LegalDocument | null>(null);
  const [previewVersion, setPreviewVersion] = useState<LegalDocumentVersion | null>(null);

  // =========================================================================
  // SUB-TAB 2: CONSENT TRACKER
  // =========================================================================
  const [trackerLoading, setTrackerLoading] = useState(false);
  const [trackerStats, setTrackerStats] = useState<ConsentTrackerStats>({
    totalRegisteredUsers: 0,
    totalAcceptedUsers: 0,
    pendingUsers: 0,
    acceptancePercentage: 100,
    totalConsentRecords: 0,
    recentlyAcceptedCount24h: 0,
  });
  const [trackerRows, setTrackerRows] = useState<ConsentTrackerRow[]>([]);
  const [trackerTotalRows, setTrackerTotalRows] = useState(0);
  const [trackerSearch, setTrackerSearch] = useState('');
  const [trackerRole, setTrackerRole] = useState('all');
  const [trackerDocType, setTrackerDocType] = useState('all');
  const [trackerVersion, setTrackerVersion] = useState('');
  const [trackerStatus, setTrackerStatus] = useState('all');
  const [trackerDateFrom, setTrackerDateFrom] = useState('');
  const [trackerDateTo, setTrackerDateTo] = useState('');
  const [trackerSortDir, setTrackerSortDir] = useState<'desc' | 'asc'>('desc');
  const [trackerPage, setTrackerPage] = useState(1);
  const [exportingXlsx, setExportingXlsx] = useState(false);

  // User Consent History Modal
  const [userHistoryModal, setUserHistoryModal] = useState<{
    userId: string;
    userName: string;
    email: string;
    role: string;
    compliant: boolean;
    history: TermsAcceptanceLog[];
  } | null>(null);

  // =========================================================================
  // SUB-TAB 3: EXPORT HISTORY
  // =========================================================================
  const [exportLogs, setExportLogs] = useState<LegalExportLog[]>([]);
  const [exportsLoading, setExportsLoading] = useState(false);

  // =========================================================================
  // SUB-TAB 4: RETENTION SETTINGS
  // =========================================================================
  const [retentionLoading, setRetentionLoading] = useState(false);
  const [retentionSettings, setRetentionSettings] = useState<LegalRetentionSettings | null>(null);
  const [retentionRuns, setRetentionRuns] = useState<LegalRetentionRunLog[]>([]);
  const [eligiblePreviewCount, setEligiblePreviewCount] = useState(0);
  const [protectedCount, setProtectedCount] = useState(0);
  const [retDaysInput, setRetDaysInput] = useState(30);
  const [retAutoCleanupInput, setRetAutoCleanupInput] = useState(false);
  const [retPreserveActiveInput, setRetPreserveActiveInput] = useState(true);
  const [retPreserveHoldInput, setRetPreserveHoldInput] = useState(true);
  const [retDpdpAckInput, setRetDpdpAckInput] = useState(false);
  const [retDpdpNotesInput, setRetDpdpNotesInput] = useState('');
  const [retentionSaving, setRetentionSaving] = useState(false);

  const notify = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'success') => {
      if (type === 'error') {
        setBannerError(message);
        setBannerSuccess(null);
      } else {
        setBannerSuccess(message);
        setBannerError(null);
      }
      onShowToast?.(message, type);
    },
    [onShowToast]
  );

  // =========================================================================
  // DATA LOADERS
  // =========================================================================
  const loadDocuments = useCallback(async () => {
    setDocsLoading(true);
    setBannerError(null);
    try {
      const docs = await fetchAdminLegalDocuments();
      const safeDocs = Array.isArray(docs) ? docs : [];
      setDocuments(safeDocs);
      if (historyDoc) {
        const refreshed = safeDocs.find((d) => d.id === historyDoc.id) || null;
        setHistoryDoc(refreshed);
      }
    } catch (err) {
      setBannerError(
        err instanceof Error
          ? err.message
          : 'Unable to load legal documents. Ensure your server admin session is unlocked.'
      );
    } finally {
      setDocsLoading(false);
    }
  }, [historyDoc]);

  const loadAuditLogs = useCallback(async () => {
    try {
      const logs = await fetchAdminLegalAuditLogs(150);
      setAuditLogs(Array.isArray(logs) ? logs : []);
    } catch {
      // Non-blocking
    }
  }, []);

  const loadTracker = useCallback(async () => {
    setTrackerLoading(true);
    setBannerError(null);
    try {
      const res = await queryAdminConsentTracker({
        registeredUsers,
        search: trackerSearch,
        role: trackerRole,
        documentType: trackerDocType,
        versionNumber: trackerVersion ? Number(trackerVersion) : undefined,
        status: trackerStatus,
        dateFrom: trackerDateFrom || undefined,
        dateTo: trackerDateTo || undefined,
        sortDir: trackerSortDir,
        page: trackerPage,
        pageSize: 20,
      });
      if (res?.stats) {
        setTrackerStats(res.stats);
      }
      setTrackerRows(Array.isArray(res?.rows) ? res.rows : []);
      setTrackerTotalRows(typeof res?.totalRows === 'number' ? res.totalRows : 0);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Unable to load consent tracker records.'
      );
    } finally {
      setTrackerLoading(false);
    }
  }, [
    registeredUsers,
    trackerSearch,
    trackerRole,
    trackerDocType,
    trackerVersion,
    trackerStatus,
    trackerDateFrom,
    trackerDateTo,
    trackerSortDir,
    trackerPage,
  ]);

  const loadExportLogs = useCallback(async () => {
    setExportsLoading(true);
    try {
      const logs = await fetchAdminLegalExportLogs(100);
      setExportLogs(Array.isArray(logs) ? logs : []);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to load export history.');
    } finally {
      setExportsLoading(false);
    }
  }, []);

  const loadRetention = useCallback(async () => {
    setRetentionLoading(true);
    try {
      const res = await fetchAdminLegalRetention();
      if (res?.settings) {
        setRetentionSettings(res.settings);
        setRetDaysInput(res.settings.retentionDays ?? 30);
        setRetAutoCleanupInput(Boolean(res.settings.autoCleanupEnabled));
        setRetPreserveActiveInput(res.settings.preserveActiveVersionConsents !== false);
        setRetPreserveHoldInput(res.settings.preserveLegalHold !== false);
        setRetDpdpAckInput(Boolean(res.settings.dpdpReviewAcknowledged));
        setRetDpdpNotesInput(res.settings.dpdpReviewNotes || '');
      }
      setRetentionRuns(Array.isArray(res?.runs) ? res.runs : []);
      setEligiblePreviewCount(typeof res?.eligiblePreviewCount === 'number' ? res.eligiblePreviewCount : 0);
      setProtectedCount(typeof res?.protectedCount === 'number' ? res.protectedCount : 0);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to load retention settings.');
    } finally {
      setRetentionLoading(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === 'documents') {
      void loadDocuments();
    } else if (subTab === 'tracker') {
      void loadTracker();
    } else if (subTab === 'exports') {
      void loadExportLogs();
    } else if (subTab === 'retention') {
      void loadRetention();
    }
  }, [subTab, loadDocuments, loadTracker, loadExportLogs, loadRetention]);

  const filteredDocuments = useMemo(() => {
    const safeDocs = Array.isArray(documents) ? documents : [];
    if (docTypeFilter === 'all') return safeDocs;
    return safeDocs.filter((d) => d.documentType === docTypeFilter);
  }, [documents, docTypeFilter]);

  // =========================================================================
  // CMS ACTIONS
  // =========================================================================
  const openCreateDocumentModal = () => {
    setEditorMode('new');
    setEditingVersionId(null);
    setEditingVersionNumber(1);
    setEditorTitle('');
    setEditorDocType('terms');
    setEditorEffectiveDate(new Date().toISOString().slice(0, 10));
    setEditorIsMandatory(true);
    setEditorContentHtml(
      '<h2>Document Heading</h2>\n<p>Write the official legal clauses for Javed Electronics here.</p>\n<ul>\n  <li>Clause 1</li>\n  <li>Clause 2</li>\n</ul>'
    );
    setEditorOpen(true);
  };

  const openEditDraftModal = (doc: LegalDocument, version: LegalDocumentVersion) => {
    setEditorMode('edit_draft');
    setEditingVersionId(version.id);
    setEditingVersionNumber(version.versionNumber);
    setEditorTitle(version.title);
    setEditorDocType(doc.documentType);
    setEditorEffectiveDate(version.effectiveDate);
    setEditorIsMandatory(doc.isMandatory);
    setEditorContentHtml(version.contentHtml);
    setEditorOpen(true);
  };

  const handleCreateNewDraftFromDoc = async (doc: LegalDocument) => {
    try {
      const res = await createAdminDraftFromDocument(doc.id, {});
      notify(`Created Draft v${res.version.versionNumber} for "${doc.title}" (published version untouched).`);
      await loadDocuments();
      openEditDraftModal(res.document, res.version);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create draft version.', 'error');
    }
  };

  const handleSaveEditor = async (andPublish: boolean) => {
    if (!editorTitle.trim() || editorTitle.trim().length < 3) {
      notify('Document title must be at least 3 characters.', 'error');
      return;
    }
    setEditorSaving(true);
    try {
      let savedVersion: LegalDocumentVersion;
      if (editorMode === 'new') {
        const res = await createAdminLegalDocumentDraft({
          title: editorTitle.trim(),
          documentType: editorDocType,
          contentHtml: editorContentHtml,
          effectiveDate: editorEffectiveDate,
          isMandatory: editorIsMandatory,
        });
        savedVersion = res.version;
      } else if (editingVersionId) {
        const res = await updateAdminLegalDraft(editingVersionId, {
          title: editorTitle.trim(),
          contentHtml: editorContentHtml,
          effectiveDate: editorEffectiveDate,
          isMandatory: editorIsMandatory,
        });
        savedVersion = res.version;
      } else {
        throw new Error('Missing draft version identifier.');
      }

      if (andPublish) {
        const pub = await publishAdminLegalVersion(savedVersion.id);
        notify(`Published "${pub.version.title}" v${pub.version.versionNumber} live.`);
      } else {
        notify(`Saved Draft v${savedVersion.versionNumber} safely.`);
      }
      setEditorOpen(false);
      await loadDocuments();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save legal document.', 'error');
    } finally {
      setEditorSaving(false);
    }
  };

  const requestConfirmation = (config: ConfirmDialogState) => {
    setConfirmDialog(config);
  };

  const executeConfirmedAction = async () => {
    if (!confirmDialog) return;
    setConfirmBusy(true);
    try {
      await confirmDialog.onConfirm();
      setConfirmDialog(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setConfirmBusy(false);
    }
  };

  const handlePublishVersion = (doc: LegalDocument, version: LegalDocumentVersion) => {
    requestConfirmation({
      title: `Publish ${version.title} (v${version.versionNumber})?`,
      message: doc.isMandatory
        ? `Publishing v${version.versionNumber} will lock this content permanently with a SHA-256 hash, archive the previous published version, and require users to accept v${version.versionNumber} before continuing.`
        : `Publishing v${version.versionNumber} will make it live immediately and archive the previous version. Because this document is optional, existing users will not be forced to re-accept.`,
      confirmLabel: `Publish v${version.versionNumber} Now`,
      tone: 'primary',
      onConfirm: async () => {
        await publishAdminLegalVersion(version.id);
        notify(`Published "${version.title}" v${version.versionNumber}.`);
        await loadDocuments();
      },
    });
  };

  const handleUnpublishVersion = (version: LegalDocumentVersion) => {
    requestConfirmation({
      title: `Unpublish ${version.title} (v${version.versionNumber})?`,
      message:
        'This version will no longer appear to customers on legal pages. All historical user consent logs remain preserved.',
      confirmLabel: 'Unpublish Version',
      tone: 'amber',
      onConfirm: async () => {
        await unpublishAdminLegalVersion(version.id);
        notify(`Unpublished "${version.title}" v${version.versionNumber}.`, 'info');
        await loadDocuments();
      },
    });
  };

  const handleArchiveVersion = (version: LegalDocumentVersion) => {
    requestConfirmation({
      title: `Archive ${version.title} (v${version.versionNumber})?`,
      message:
        'Archiving marks this version as historical and read-only. Existing consent records referencing this version remain permanently intact.',
      confirmLabel: 'Archive Version',
      tone: 'amber',
      onConfirm: async () => {
        await archiveAdminLegalVersion(version.id);
        notify(`Archived "${version.title}" v${version.versionNumber}.`, 'info');
        await loadDocuments();
      },
    });
  };

  const handleRestoreVersion = (version: LegalDocumentVersion) => {
    requestConfirmation({
      title: `Restore v${version.versionNumber} as a New Published Version?`,
      message: `Restoring NEVER overwrites history. A brand-new immutable version (v+1) will be created with the exact text of v${version.versionNumber} and published live.`,
      confirmLabel: 'Restore & Publish New Version',
      tone: 'primary',
      onConfirm: async () => {
        const res = await restoreAdminLegalVersion(version.id);
        notify(
          `Restored content from v${version.versionNumber} as new live version v${res.version.versionNumber}.`
        );
        await loadDocuments();
      },
    });
  };

  const handleDeleteDraft = (version: LegalDocumentVersion) => {
    requestConfirmation({
      title: `Delete Draft v${version.versionNumber}?`,
      message:
        'Only unreferenced drafts can be deleted. Published versions and versions with user consent logs are permanently protected.',
      confirmLabel: 'Delete Draft Permanently',
      tone: 'danger',
      onConfirm: async () => {
        await deleteAdminLegalDraft(version.id);
        notify(`Deleted unreferenced draft v${version.versionNumber}.`, 'info');
        await loadDocuments();
      },
    });
  };

  // =========================================================================
  // CONSENT TRACKER ACTIONS
  // =========================================================================
  const handleInspectUserHistory = async (row: ConsentTrackerRow) => {
    try {
      const data = await fetchAdminUserConsentHistory(row.userId, row.role);
      setUserHistoryModal({
        userId: row.userId,
        userName: row.userName,
        email: row.email,
        role: row.role,
        compliant: Boolean(data?.compliant),
        history: Array.isArray(data?.history) ? data.history : [],
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to fetch user consent history.', 'error');
    }
  };

  const handleInspectVersionSnapshot = async (versionId: string) => {
    try {
      const ver = await fetchAdminLegalVersion(versionId);
      setPreviewVersion(ver);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load document snapshot.', 'error');
    }
  };

  const handleToggleLegalHold = async (consentId: string, nextHold: boolean) => {
    try {
      await toggleAdminConsentLegalHold(
        consentId,
        nextHold,
        nextHold ? 'Protected under compliance legal hold' : undefined
      );
      notify(
        nextHold
          ? 'Legal Hold enabled — record is permanently shielded from retention cleanup.'
          : 'Legal Hold removed from consent record.',
        'info'
      );
      await loadTracker();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update legal hold.', 'error');
    }
  };

  const handleExportXlsx = async () => {
    setExportingXlsx(true);
    try {
      // Fetch full filtered dataset (up to 200 per page or all matching rows)
      const fullRes = await queryAdminConsentTracker({
        registeredUsers,
        search: trackerSearch,
        role: trackerRole,
        documentType: trackerDocType,
        versionNumber: trackerVersion ? Number(trackerVersion) : undefined,
        status: trackerStatus,
        dateFrom: trackerDateFrom || undefined,
        dateTo: trackerDateTo || undefined,
        sortDir: trackerSortDir,
        page: 1,
        pageSize: 200,
      });

      const appliedFilters = {
        search: trackerSearch || null,
        role: trackerRole,
        documentType: trackerDocType,
        versionNumber: trackerVersion || null,
        status: trackerStatus,
        dateFrom: trackerDateFrom || null,
        dateTo: trackerDateTo || null,
      };

      const exported = await exportConsentsToXlsx({
        rows: fullRes.rows,
        filters: appliedFilters,
        adminId: currentAdminId,
        adminName: currentAdminName,
      });

      notify(
        `Exported ${exported.recordCount} record(s) to ${exported.fileName}. All database records remain untouched.`
      );
    } catch (err) {
      notify(
        err instanceof Error
          ? `Excel export failed: ${err.message}. No consent records were deleted or modified.`
          : 'Excel export failed. No consent records were modified.',
        'error'
      );
    } finally {
      setExportingXlsx(false);
    }
  };

  // =========================================================================
  // RETENTION ACTIONS
  // =========================================================================
  const handleSaveRetention = async () => {
    setRetentionSaving(true);
    try {
      const updated = await updateAdminLegalRetention({
        retentionDays: retDaysInput,
        autoCleanupEnabled: retAutoCleanupInput,
        preserveActiveVersionConsents: retPreserveActiveInput,
        preserveLegalHold: retPreserveHoldInput,
        dpdpReviewAcknowledged: retDpdpAckInput,
        dpdpReviewNotes: retDpdpNotesInput,
      });
      if (updated?.settings) setRetentionSettings(updated.settings);
      setRetentionRuns(Array.isArray(updated?.runs) ? updated.runs : []);
      setEligiblePreviewCount(typeof updated?.eligiblePreviewCount === 'number' ? updated.eligiblePreviewCount : 0);
      setProtectedCount(typeof updated?.protectedCount === 'number' ? updated.protectedCount : 0);
      notify('Retention & DPDP compliance settings saved.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save retention settings.', 'error');
    } finally {
      setRetentionSaving(false);
    }
  };

  const handleRunCleanupNow = () => {
    requestConfirmation({
      title: 'Run Safe Retention Cleanup Now?',
      message: `This will only remove expired, superseded consent records older than ${retDaysInput} days. Active-version consents, records on Legal Hold, and records before their retention deadline are strictly protected. Currently eligible: ${eligiblePreviewCount} record(s).`,
      confirmLabel: 'Execute Safe Cleanup',
      tone: 'amber',
      onConfirm: async () => {
        const res = await runAdminLegalRetentionCleanup();
        if (res?.settings) setRetentionSettings(res.settings);
        setRetentionRuns(Array.isArray(res?.runs) ? res.runs : []);
        setEligiblePreviewCount(typeof res?.eligiblePreviewCount === 'number' ? res.eligiblePreviewCount : 0);
        setProtectedCount(typeof res?.protectedCount === 'number' ? res.protectedCount : 0);
        if (res?.run?.status === 'skipped') {
          notify(res.run.errorMessage || 'Cleanup skipped pending DPDP review.', 'error');
        } else {
          notify(
            `Cleanup finished: ${res?.run?.deletedCount ?? 0} expired record(s) removed, ${res?.run?.preservedCount ?? 0} protected.`
          );
        }
      },
    });
  };

  const totalPages = Math.max(1, Math.ceil(trackerTotalRows / 20));

  return (
    <div className="space-y-4">
      {/* Header & Sub-Navigation */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                <FileCheck2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Legal Compliance &amp; User Consent Center
                </h3>
                <p className="text-xs text-slate-500">
                  Immutable legal document versioning, mandatory consent enforcement, XLSX audit exports, and DPDP-aware retention.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            {(
              [
                { id: 'monitor', label: 'Compliance Monitor', icon: ShieldCheck },
                { id: 'profile', label: 'Business & Officer', icon: Building2 },
                { id: 'grievances', label: 'Grievance Desk', icon: Scale },
                { id: 'deletions', label: 'DPDP Deletions', icon: Trash2 },
                { id: 'cookies_consents', label: 'Cookies & Consents', icon: Cookie },
                { id: 'integrations_scanners', label: '3P Registry & Scanners', icon: FileSearch },
                { id: 'documents', label: 'Manage Legal Documents', icon: FileText },
                { id: 'tracker', label: 'Consent Tracker', icon: Users },
                { id: 'exports', label: 'Export History', icon: Download },
                { id: 'retention', label: 'Retention Settings', icon: Clock },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Inline Server Admin Unlock Card when Bearer token is missing or expired */}
        <div className="mt-3">
          <ServerAdminSessionUnlockCard
            title="Unlock Server Admin Session for Legal Compliance"
            description="Legal documents, consent logs, grievances, DPDP deletion requests, and compliance scanners are protected by server-side RBAC. Unlock your server admin session once to load live data."
            onUnlocked={() => {
              setBannerError(null);
              if (subTab === 'documents') void loadDocuments();
              else if (subTab === 'tracker') void loadTracker();
              else if (subTab === 'exports') void loadExportLogs();
              else if (subTab === 'retention') void loadRetention();
              else setGovernanceRefreshSignal((s) => s + 1);
            }}
          />
        </div>

        {/* Inline Feedback Banners */}
        {bannerError && !bannerError.toLowerCase().includes('bearer token') && (
          <div className="mt-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="font-medium">{bannerError}</span>
            </div>
            <button type="button" onClick={() => setBannerError(null)} className="text-rose-500 hover:text-rose-700">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {bannerSuccess && (
          <div className="mt-3 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-medium">{bannerSuccess}</span>
            </div>
            <button type="button" onClick={() => setBannerSuccess(null)} className="text-emerald-500 hover:text-emerald-700">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* INDIAN COMPLIANCE GOVERNANCE SUB-TABS */}
      {(subTab === 'monitor' ||
        subTab === 'profile' ||
        subTab === 'grievances' ||
        subTab === 'deletions' ||
        subTab === 'cookies_consents' ||
        subTab === 'integrations_scanners') && (
        <ComplianceGovernancePanels
          activeTab={subTab}
          currentAdminId={currentAdminId}
          currentAdminName={currentAdminName}
          canConfigure={permissions.canConfigure || permissions.canEdit}
          onNotify={notify}
          refreshSignal={governanceRefreshSignal}
        />
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 1: MANAGE LEGAL DOCUMENTS (CMS)                            */}
      {/* ================================================================= */}
      {subTab === 'documents' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={docTypeFilter}
                onChange={(e) => setDocTypeFilter(e.target.value)}
                className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-700"
              >
                <option value="all">All Document Types ({documents.length})</option>
                {LEGAL_DOCUMENT_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => void loadDocuments()}
                className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${docsLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowAuditDrawer((prev) => !prev);
                  void loadAuditLogs();
                }}
                className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
              >
                <History className="w-3.5 h-3.5" />
                Audit Trail
              </button>
            </div>

            {permissions.canCreate && (
              <button
                type="button"
                onClick={openCreateDocumentModal}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 shadow-xs"
              >
                <FilePlus2 className="w-4 h-4" />
                Create New Legal Document
              </button>
            )}
          </div>

          {docsLoading && documents.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              Loading legal documents from server...
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              No legal documents match this filter. Click &ldquo;Create New Legal Document&rdquo; to author a draft.
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {filteredDocuments.map((doc) => {
                const versions = doc.versions || [];
                const activeVer = doc.activeVersion || versions.find((v) => v.status === 'published');
                const draftVer = versions.find((v) => v.status === 'draft');
                const latestVer = versions[0];

                return (
                  <div
                    key={doc.id}
                    className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase tracking-wide">
                              {DOC_TYPE_LABELS[doc.documentType] || doc.documentType}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${
                                STATUS_BADGE[doc.status] || STATUS_BADGE.draft
                              }`}
                            >
                              {doc.status}
                            </span>
                            {doc.isMandatory ? (
                              <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                                Mandatory Consent
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-slate-50 text-slate-500 border border-slate-200 text-[10px] font-semibold">
                                Informational
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm font-extrabold text-slate-900">{doc.title}</h4>
                        </div>
                        <span className="text-xs font-mono font-bold text-slate-600 bg-slate-50 px-2 py-1 rounded-lg border border-slate-200 shrink-0">
                          v{doc.currentVersionNumber}
                        </span>
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px] bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                        <div>
                          <span className="text-slate-400 block">Live Published Version</span>
                          <span className="font-bold text-slate-800">
                            {activeVer ? `v${activeVer.versionNumber} (Effective ${activeVer.effectiveDate})` : 'None published'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Versions / Acceptances</span>
                          <span className="font-bold text-slate-800">
                            {versions.length} version(s) &bull; {activeVer?.acceptanceCount ?? 0} active consent(s)
                          </span>
                        </div>
                        {activeVer && (
                          <div className="col-span-2">
                            <span className="text-slate-400 block">Immutable SHA-256 Hash</span>
                            <span className="font-mono text-[10px] text-slate-600 break-all">
                              {activeVer.contentHash}
                            </span>
                          </div>
                        )}
                      </div>

                      {draftVer && (
                        <div className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-center justify-between gap-2">
                          <span className="font-semibold">
                            Unpublished Draft v{draftVer.versionNumber} ready for review
                          </span>
                          <div className="flex items-center gap-1.5">
                            {permissions.canEdit && (
                              <button
                                type="button"
                                onClick={() => openEditDraftModal(doc, draftVer)}
                                className="px-2 py-0.5 bg-white border border-amber-300 rounded text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                              >
                                Edit Draft
                              </button>
                            )}
                            {permissions.canPublish && (
                              <button
                                type="button"
                                onClick={() => handlePublishVersion(doc, draftVer)}
                                className="px-2 py-0.5 bg-emerald-700 text-white rounded text-[11px] font-bold hover:bg-emerald-800"
                              >
                                Publish v{draftVer.versionNumber}
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Action Row */}
                    <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                      {(activeVer || latestVer) && (
                        <button
                          type="button"
                          onClick={() => setPreviewVersion((activeVer || latestVer) || null)}
                          className="px-2.5 py-1.5 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> Preview
                        </button>
                      )}

                      {permissions.canEdit && !draftVer && (
                        <button
                          type="button"
                          onClick={() => void handleCreateNewDraftFromDoc(doc)}
                          className="px-2.5 py-1.5 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> New Draft (v{doc.currentVersionNumber + 1})
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setHistoryDoc(doc)}
                        className="px-2.5 py-1.5 text-[11px] font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1"
                      >
                        <History className="w-3.5 h-3.5" /> History ({versions.length})
                      </button>

                      {permissions.canPublish && activeVer && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleUnpublishVersion(activeVer)}
                            className="px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg"
                          >
                            Unpublish
                          </button>
                          <button
                            type="button"
                            onClick={() => handleArchiveVersion(activeVer)}
                            className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1"
                          >
                            <Archive className="w-3 h-3" /> Archive
                          </button>
                        </>
                      )}

                      {permissions.canDelete && draftVer && (
                        <button
                          type="button"
                          onClick={() => handleDeleteDraft(draftVer)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg flex items-center gap-1 ml-auto"
                        >
                          <Trash2 className="w-3 h-3" /> Delete Draft
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Document Audit Trail Drawer */}
          {showAuditDrawer && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                  Legal Document &amp; Compliance Audit Log ({auditLogs.length})
                </h4>
                <button
                  type="button"
                  onClick={() => setShowAuditDrawer(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Timestamp</th>
                      <th className="py-2 px-3">Action</th>
                      <th className="py-2 px-3">Actor</th>
                      <th className="py-2 px-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3 whitespace-nowrap text-slate-500">
                          {formatUtc(log.createdAt)}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] font-bold text-slate-800">
                          {log.action}
                        </td>
                        <td className="py-2 px-3 text-slate-700">
                          {log.actorName} <span className="text-slate-400">({log.actorRole})</span>
                        </td>
                        <td className="py-2 px-3 font-mono text-[10px] text-slate-500 max-w-md truncate">
                          {JSON.stringify(log.details)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: CONSENT TRACKER                                         */}
      {/* ================================================================= */}
      {subTab === 'tracker' && (
        <div className="space-y-4">
          {/* 6 KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Registered Users', value: trackerStats?.totalRegisteredUsers ?? 0, accent: 'text-slate-900' },
              { label: 'Accepted Users', value: trackerStats?.totalAcceptedUsers ?? 0, accent: 'text-emerald-700' },
              { label: 'Pending Users', value: trackerStats?.pendingUsers ?? 0, accent: 'text-rose-700' },
              { label: 'Acceptance Rate', value: `${trackerStats?.acceptancePercentage ?? 100}%`, accent: 'text-blue-700' },
              { label: 'Total Consent Logs', value: trackerStats?.totalConsentRecords ?? 0, accent: 'text-indigo-700' },
              { label: 'Accepted (24h)', value: trackerStats?.recentlyAcceptedCount24h ?? 0, accent: 'text-teal-700' },
            ].map((card) => (
              <div
                key={card.label}
                className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs"
              >
                <div className="text-[11px] font-semibold text-slate-500">{card.label}</div>
                <div className={`text-xl font-black mt-1 ${card.accent}`}>{card.value}</div>
              </div>
            ))}
          </div>

          {/* Filters & Export Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="lg:col-span-2 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={trackerSearch}
                  onChange={(e) => {
                    setTrackerSearch(e.target.value);
                    setTrackerPage(1);
                  }}
                  placeholder="Search user name, email, or ID..."
                  className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <select
                value={trackerRole}
                onChange={(e) => {
                  setTrackerRole(e.target.value);
                  setTrackerPage(1);
                }}
                className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Roles</option>
                <option value="customer">Customer</option>
                <option value="super_admin">Super Admin</option>
                <option value="store_manager">Store Manager</option>
                <option value="finance_admin">Finance Admin</option>
                <option value="delivery_partner">Delivery Partner</option>
              </select>

              <select
                value={trackerDocType}
                onChange={(e) => {
                  setTrackerDocType(e.target.value);
                  setTrackerPage(1);
                }}
                className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Doc Types</option>
                {LEGAL_DOCUMENT_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>

              <select
                value={trackerStatus}
                onChange={(e) => {
                  setTrackerStatus(e.target.value);
                  setTrackerPage(1);
                }}
                className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="accepted">Accepted (Active)</option>
                <option value="pending">Pending</option>
                <option value="superseded">Superseded (Historical)</option>
              </select>

              <input
                type="number"
                min={1}
                value={trackerVersion}
                onChange={(e) => {
                  setTrackerVersion(e.target.value);
                  setTrackerPage(1);
                }}
                placeholder="Version (e.g. 1)"
                className="px-2.5 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-500">Date Range:</span>
                <input
                  type="date"
                  value={trackerDateFrom}
                  onChange={(e) => {
                    setTrackerDateFrom(e.target.value);
                    setTrackerPage(1);
                  }}
                  className="px-2 py-1 border border-slate-300 rounded-lg text-xs"
                />
                <span className="text-slate-400">to</span>
                <input
                  type="date"
                  value={trackerDateTo}
                  onChange={(e) => {
                    setTrackerDateTo(e.target.value);
                    setTrackerPage(1);
                  }}
                  className="px-2 py-1 border border-slate-300 rounded-lg text-xs"
                />
                <button
                  type="button"
                  onClick={() => setTrackerSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                  className="px-2.5 py-1 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  {trackerSortDir === 'desc' ? 'Newest First' : 'Oldest First'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadTracker()}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${trackerLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                {permissions.canExport && (
                  <button
                    type="button"
                    disabled={exportingXlsx}
                    onClick={() => void handleExportXlsx()}
                    className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {exportingXlsx ? 'Generating .xlsx...' : 'Download Excel (.xlsx)'}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Consent Tracker Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">User</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3">Document &amp; Version</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Accepted Timestamp</th>
                    <th className="py-2.5 px-3">IP / Device</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {trackerLoading ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        Loading consent compliance records...
                      </td>
                    </tr>
                  ) : (trackerRows || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No consent records match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    (trackerRows || []).map((row) => (
                      <tr key={row.rowId} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{row.userName}</div>
                          <div className="text-[11px] text-slate-500">{row.email}</div>
                          <div className="text-[10px] font-mono text-slate-400">{row.userId}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                            {row.role}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-800">{row.documentTitle}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {DOC_TYPE_LABELS[row.documentType] || row.documentType} &bull; v{row.versionNumber}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${
                              STATUS_BADGE[row.status] || STATUS_BADGE.pending
                            }`}
                          >
                            {row.status}
                          </span>
                          {row.legalHold && (
                            <span className="ml-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                              <Lock className="w-2.5 h-2.5" /> Hold
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                          {row.acceptedAt ? formatUtc(row.acceptedAt) : <span className="text-rose-600 font-semibold">Not Accepted</span>}
                        </td>
                        <td className="py-2.5 px-3 max-w-[180px]">
                          <div className="font-mono text-[11px] text-slate-600 truncate">
                            {row.ipAddress || '—'}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate" title={row.userAgent || ''}>
                            {row.userAgent || '—'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleInspectUserHistory(row)}
                              className="px-2 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded"
                              title="View User Consent History"
                            >
                              History
                            </button>
                            {row.versionId && (
                              <button
                                type="button"
                                onClick={() => void handleInspectVersionSnapshot(row.versionId!)}
                                className="px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded"
                                title="View Accepted Document Version"
                              >
                                View v{row.versionNumber}
                              </button>
                            )}
                            {permissions.canConfigure && row.status !== 'pending' && (
                              <button
                                type="button"
                                onClick={() => void handleToggleLegalHold(row.rowId, !row.legalHold)}
                                className={`p-1 rounded ${
                                  row.legalHold
                                    ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                    : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                                }`}
                                title={row.legalHold ? 'Release Legal Hold' : 'Place Legal Hold (Protect from cleanup)'}
                              >
                                {row.legalHold ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span>
                Showing {(trackerRows || []).length} of {trackerTotalRows ?? 0} record(s)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={trackerPage <= 1}
                  onClick={() => setTrackerPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 bg-white border border-slate-300 rounded font-semibold disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="font-mono font-bold px-2">
                  Page {trackerPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={trackerPage >= totalPages}
                  onClick={() => setTrackerPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 bg-white border border-slate-300 rounded font-semibold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 3: EXPORT HISTORY                                          */}
      {/* ================================================================= */}
      {subTab === 'exports' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">XLSX Export Audit Log</h4>
              <p className="text-xs text-slate-500">
                Every Excel export attempt (success or failure) is logged independently without altering or deleting consent data.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadExportLogs()}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${exportsLoading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Export Timestamp</th>
                  <th className="py-2.5 px-3">Exported By</th>
                  <th className="py-2.5 px-3">Records</th>
                  <th className="py-2.5 px-3">File Name</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Filters Applied</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(exportLogs || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No Excel exports recorded yet.
                    </td>
                  </tr>
                ) : (
                  (exportLogs || []).map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                        {formatUtc(exp.exportedAt)}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-slate-900">{exp.exportedByName}</span>{' '}
                        <span className="text-slate-400">({exp.exportedByRole})</span>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-800">
                        {exp.recordCount}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                        {exp.fileName || '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${
                            exp.status === 'success'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {exp.status}
                        </span>
                        {exp.errorMessage && (
                          <div className="text-[10px] text-rose-600 mt-0.5">{exp.errorMessage}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[10px] text-slate-500 max-w-xs truncate">
                        {JSON.stringify(exp.filters)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 4: RETENTION SETTINGS (DPDP ACT 2023 AWARE)                */}
      {/* ================================================================= */}
      {subTab === 'retention' && (
        <div className="space-y-4">
          {/* Indian Legal & DPDP Warning */}
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 space-y-1">
              <div className="font-extrabold">
                Indian DPDP Act 2023 &amp; Statutory Compliance Notice
              </div>
              <p className="leading-relaxed">
                Under the Digital Personal Data Protection (DPDP) Act, 2023 and Consumer Protection (E-Commerce) Rules, 2020, proof of user consent may be required for dispute resolution or regulatory audits beyond 30 days. Automatic deletion is <strong>disabled by default</strong> until your legal compliance review is explicitly acknowledged below. Active-version consents and records marked with Legal Hold are protected from automated deletion.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Retention Configuration Form */}
            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4 text-xs">
              <h4 className="text-sm font-extrabold text-slate-900">
                Data Retention &amp; Cleanup Policy
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Retention Period (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    disabled={!permissions.canConfigure || retentionLoading}
                    value={retDaysInput}
                    onChange={(e) => setRetDaysInput(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                  <span className="text-[11px] text-slate-400">
                    Default: 30 days. Exporting to Excel never resets this deadline.
                  </span>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <div className="text-[11px] font-bold text-slate-500">Current Eligibility Preview</div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Eligible for cleanup:</span>
                    <span className="font-mono font-black text-amber-700">{eligiblePreviewCount}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Protected records:</span>
                    <span className="font-mono font-black text-emerald-700">{protectedCount}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!permissions.canConfigure}
                    checked={retPreserveActiveInput}
                    onChange={(e) => setRetPreserveActiveInput(e.target.checked)}
                    className="mt-0.5 rounded text-slate-900"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block">
                      Protect Active-Version Consents (Recommended)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Never delete consent proofs that back currently published active legal documents.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!permissions.canConfigure}
                    checked={retPreserveHoldInput}
                    onChange={(e) => setRetPreserveHoldInput(e.target.checked)}
                    className="mt-0.5 rounded text-slate-900"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block">
                      Protect Legal Hold Records
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Records flagged with Legal Hold in the Consent Tracker are permanently exempt from cleanup.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50/70 border border-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!permissions.canConfigure}
                    checked={retDpdpAckInput}
                    onChange={(e) => {
                      setRetDpdpAckInput(e.target.checked);
                      if (!e.target.checked) setRetAutoCleanupInput(false);
                    }}
                    className="mt-0.5 rounded text-amber-700"
                  />
                  <div>
                    <span className="font-bold text-amber-950 block">
                      Acknowledge DPDP Act 2023 &amp; Statutory Retention Legal Review
                    </span>
                    <span className="text-[11px] text-amber-900">
                      Required before enabling automatic scheduled cleanup or running manual cleanup.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-white border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!permissions.canConfigure || !retDpdpAckInput}
                    checked={retAutoCleanupInput}
                    onChange={(e) => setRetAutoCleanupInput(e.target.checked)}
                    className="mt-0.5 rounded text-slate-900 disabled:opacity-40"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block">
                      Enable Automatic Scheduled Cleanup (OFF by default)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Automatically sweeps strictly eligible expired records after the retention deadline passes.
                    </span>
                  </div>
                </label>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Compliance Review Notes (Optional)
                  </label>
                  <input
                    type="text"
                    disabled={!permissions.canConfigure}
                    value={retDpdpNotesInput}
                    onChange={(e) => setRetDpdpNotesInput(e.target.value)}
                    placeholder="e.g. Reviewed by legal counsel on 2026-12-07; superseded logs purged after 30 days."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {permissions.canConfigure && (
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={retentionSaving}
                    onClick={() => void handleSaveRetention()}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg disabled:opacity-50"
                  >
                    {retentionSaving ? 'Saving...' : 'Save Retention Policy'}
                  </button>
                  <button
                    type="button"
                    onClick={handleRunCleanupNow}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg"
                  >
                    Run Safe Cleanup Now
                  </button>
                </div>
              )}
            </div>

            {/* Retention Status Summary */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs">
              <h4 className="text-sm font-extrabold text-slate-900">Cleanup Status</h4>
              <div className="space-y-2">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-[11px] text-slate-400 block">Last Cleanup Run</span>
                  <span className="font-bold text-slate-800">
                    {formatUtc(retentionSettings?.lastCleanupAt)}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-[11px] text-slate-400 block">Last Deleted Count</span>
                  <span className="font-mono font-black text-slate-900 text-base">
                    {retentionSettings?.lastDeletedCount ?? 0}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-[11px] text-slate-400 block">Auto-Cleanup Status</span>
                  <span
                    className={`inline-flex items-center gap-1 font-bold mt-0.5 ${
                      retentionSettings?.autoCleanupEnabled ? 'text-emerald-700' : 'text-slate-600'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {retentionSettings?.autoCleanupEnabled ? 'Active (DPDP Acknowledged)' : 'Disabled (Safe Default)'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Cleanup Execution Logs */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                Cleanup Execution History ({(retentionRuns || []).length})
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3">Completed At</th>
                    <th className="py-2 px-3">Mode</th>
                    <th className="py-2 px-3">Triggered By</th>
                    <th className="py-2 px-3">Retention Days</th>
                    <th className="py-2 px-3">Deleted</th>
                    <th className="py-2 px-3">Protected</th>
                    <th className="py-2 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(retentionRuns || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-400">
                        No retention cleanup runs executed yet.
                      </td>
                    </tr>
                  ) : (
                    (retentionRuns || []).map((run) => (
                      <tr key={run.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3 whitespace-nowrap text-slate-600">
                          {formatUtc(run.completedAt)}
                        </td>
                        <td className="py-2 px-3 uppercase font-bold text-[10px] text-slate-600">
                          {run.triggerMode}
                        </td>
                        <td className="py-2 px-3 text-slate-800">{run.triggeredByName}</td>
                        <td className="py-2 px-3 font-mono">{run.retentionDaysApplied}d</td>
                        <td className="py-2 px-3 font-mono font-bold text-amber-700">{run.deletedCount}</td>
                        <td className="py-2 px-3 font-mono font-bold text-emerald-700">{run.preservedCount}</td>
                        <td className="py-2 px-3">
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${
                              run.status === 'success'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : run.status === 'skipped'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-rose-50 text-rose-800 border-rose-200'
                            }`}
                          >
                            {run.status}
                          </span>
                          {run.errorMessage && (
                            <div className="text-[10px] text-slate-500 mt-0.5">{run.errorMessage}</div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CREATE / EDIT DRAFT DOCUMENT EDITOR                         */}
      {/* ================================================================= */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  {editorMode === 'new'
                    ? 'Create New Legal Document (Draft v1)'
                    : `Edit Draft Version v${editingVersionNumber}`}
                </h4>
                <p className="text-[11px] text-slate-500">
                  Drafts are invisible to customers until published. Published versions become immutable.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="lg:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">Document Title</label>
                  <input
                    type="text"
                    value={editorTitle}
                    onChange={(e) => setEditorTitle(e.target.value)}
                    placeholder="e.g. Terms & Conditions"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Document Type</label>
                  <select
                    disabled={editorMode === 'edit_draft'}
                    value={editorDocType}
                    onChange={(e) => setEditorDocType(e.target.value as LegalDocumentType)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                  >
                    {LEGAL_DOCUMENT_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Effective Date</label>
                  <input
                    type="date"
                    value={editorEffectiveDate}
                    onChange={(e) => setEditorEffectiveDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editorIsMandatory}
                  onChange={(e) => setEditorIsMandatory(e.target.checked)}
                  className="rounded text-slate-900"
                />
                <span className="font-bold text-slate-800">
                  Mandatory User Consent Required
                </span>
                <span className="text-[11px] text-slate-500">
                  (When published, new and existing users must accept this version before proceeding)
                </span>
              </label>

              <LegalRichTextEditor value={editorContentHtml} onChange={setEditorContentHtml} />
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={editorSaving}
                onClick={() => void handleSaveEditor(false)}
                className="px-4 py-2 text-xs font-bold text-slate-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg disabled:opacity-50"
              >
                {editorSaving ? 'Saving...' : 'Save as Draft'}
              </button>
              {permissions.canPublish && (
                <button
                  type="button"
                  disabled={editorSaving}
                  onClick={() => void handleSaveEditor(true)}
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50"
                >
                  Save &amp; Publish Live
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: VERSION HISTORY & RESTORE                                   */}
      {/* ================================================================= */}
      {historyDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  Version History — {historyDoc.title}
                </h4>
                <p className="text-[11px] text-slate-500">
                  Every published snapshot is immutable. Restoring an older version publishes a brand-new version (v+1).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryDoc(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              {(historyDoc.versions || []).map((ver) => (
                <div
                  key={ver.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-black text-slate-900">v{ver.versionNumber}</span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${
                          STATUS_BADGE[ver.status] || STATUS_BADGE.draft
                        }`}
                      >
                        {ver.status}
                      </span>
                      <span className="text-slate-600 font-semibold">
                        Effective: {ver.effectiveDate}
                      </span>
                      <span className="text-slate-400">
                        &bull; {ver.acceptanceCount ?? 0} acceptance(s)
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewVersion(ver)}
                        className="px-2.5 py-1 bg-white border border-slate-300 rounded font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Preview
                      </button>
                      {permissions.canEdit && ver.status === 'draft' && (
                        <button
                          type="button"
                          onClick={() => {
                            setHistoryDoc(null);
                            openEditDraftModal(historyDoc, ver);
                          }}
                          className="px-2.5 py-1 bg-blue-50 text-blue-700 rounded font-bold hover:bg-blue-100"
                        >
                          Edit Draft
                        </button>
                      )}
                      {permissions.canPublish && ver.status === 'draft' && (
                        <button
                          type="button"
                          onClick={() => handlePublishVersion(historyDoc, ver)}
                          className="px-2.5 py-1 bg-emerald-700 text-white rounded font-bold hover:bg-emerald-800"
                        >
                          Publish
                        </button>
                      )}
                      {permissions.canPublish &&
                        (ver.status === 'archived' || ver.status === 'unpublished') && (
                          <button
                            type="button"
                            onClick={() => handleRestoreVersion(ver)}
                            className="px-2.5 py-1 bg-slate-900 text-white rounded font-bold hover:bg-slate-800 flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" /> Restore as New Version
                          </button>
                        )}
                      {permissions.canDelete && ver.status === 'draft' && (ver.acceptanceCount ?? 0) === 0 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteDraft(ver)}
                          className="px-2 py-1 bg-rose-50 text-rose-700 rounded font-semibold hover:bg-rose-100"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                    <span>Created: {formatUtc(ver.createdAt)}</span>
                    {ver.publishedAt && <span>Published: {formatUtc(ver.publishedAt)}</span>}
                    {ver.restoredFromVersionId && (
                      <span className="text-indigo-700 font-semibold">
                        Restored from {ver.restoredFromVersionId}
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[10px] text-slate-400 break-all">
                    SHA-256: {ver.contentHash}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: DOCUMENT VERSION SNAPSHOT PREVIEW                           */}
      {/* ================================================================= */}
      {previewVersion && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  {previewVersion.title} — v{previewVersion.versionNumber}
                </h4>
                <div className="text-[11px] text-slate-500 flex flex-wrap gap-2 mt-0.5">
                  <span>Status: {previewVersion.status.toUpperCase()}</span>
                  <span>&bull; Effective: {previewVersion.effectiveDate}</span>
                  {previewVersion.publishedAt && (
                    <span>&bull; Published: {formatUtc(previewVersion.publishedAt)}</span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewVersion(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
              <LegalDocumentRenderer html={previewVersion.contentHtml} />
              <div className="mt-6 pt-3 border-t border-slate-200 text-[10px] font-mono text-slate-400 break-all">
                Document Verification Hash (SHA-256): {previewVersion.contentHash}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: INDIVIDUAL USER CONSENT HISTORY                             */}
      {/* ================================================================= */}
      {userHistoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  Consent History — {userHistoryModal.userName}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {userHistoryModal.email} &bull; Role: {userHistoryModal.role} &bull;{' '}
                  <strong className={userHistoryModal.compliant ? 'text-emerald-700' : 'text-rose-700'}>
                    {userHistoryModal.compliant ? 'Fully Compliant' : 'Acceptance Pending'}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUserHistoryModal(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-2.5 text-xs">
              {(userHistoryModal.history || []).length === 0 ? (
                <p className="text-slate-500 text-center py-6">
                  No recorded acceptances for this user yet.
                </p>
              ) : (
                (userHistoryModal.history || []).map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {item.documentTitle} (v{item.acceptedVersion})
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${
                            STATUS_BADGE[item.acceptanceStatus] || STATUS_BADGE.accepted
                          }`}
                        >
                          {item.acceptanceStatus}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleInspectVersionSnapshot(item.documentVersionId)}
                          className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded font-bold hover:bg-blue-100"
                        >
                          Read v{item.acceptedVersion}
                        </button>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Accepted: <strong>{formatUtc(item.acceptedAt)}</strong> &bull; IP:{' '}
                      <span className="font-mono">{item.ipAddress || '—'}</span>
                    </div>
                    <div className="font-mono text-[10px] text-slate-400 break-all">
                      Hash: {item.documentContentHash}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* INLINE CONFIRMATION DIALOG (ZERO window.confirm)                   */}
      {/* ================================================================= */}
      {confirmDialog && (
        <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-4">
            <h4 className="text-sm font-extrabold text-slate-900">{confirmDialog.title}</h4>
            <p className="text-xs text-slate-600 leading-relaxed">{confirmDialog.message}</p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void executeConfirmedAction()}
                className={`px-4 py-2 text-xs font-bold text-white rounded-lg disabled:opacity-50 ${
                  confirmDialog.tone === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : confirmDialog.tone === 'amber'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {confirmBusy ? 'Processing...' : confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
