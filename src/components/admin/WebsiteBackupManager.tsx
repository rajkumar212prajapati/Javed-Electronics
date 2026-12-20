import React, { useState, useRef, useMemo } from 'react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import {
  WebsiteBackupPayload,
  collectFullWebsiteBackup,
  downloadWebsiteBackupJson,
  parseAndValidateBackupFile,
  restoreWebsiteBackup,
  deleteAllWebsiteData,
} from '../../utils/websiteBackup';
import {
  Database,
  Download,
  Upload,
  Trash2,
  RotateCcw,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  HardDrive,
  FileJson,
  RefreshCw,
} from 'lucide-react';

export const WebsiteBackupManager: React.FC = () => {
  const { brandingSettings, currentUser } = useStore();
  const { confirmAction } = useActionConfirmation();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [snapshotTick, setSnapshotTick] = useState(0);
  const [lastBackupFile, setLastBackupFile] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<WebsiteBackupPayload | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Two-step safe wipe confirmation state (never uses window.confirm)
  const [deleteMode, setDeleteMode] = useState<'wipe_empty' | 'factory_reset' | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const liveSnapshot = useMemo(() => {
    void snapshotTick;
    return collectFullWebsiteBackup({
      appName: brandingSettings.brandName,
      exportedBy: currentUser.name || 'Super Admin',
    });
  }, [brandingSettings.brandName, currentUser.name, snapshotTick]);

  const handleDownloadFullBackup = () => {
    const freshBackup = collectFullWebsiteBackup({
      appName: brandingSettings.brandName,
      exportedBy: currentUser.name || 'Super Admin',
    });
    const filename = downloadWebsiteBackupJson(freshBackup);
    setLastBackupFile(filename);
    setStatusBanner({
      type: 'success',
      text: `Full website backup downloaded (${filename} · ${freshBackup.summary.totalKeys} modules · ${freshBackup.summary.totalSizeKb} KB).`,
    });
  };

  const handleBackupFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreError(null);
    setPendingRestore(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const rawText = typeof reader.result === 'string' ? reader.result : '';
      const result = parseAndValidateBackupFile(rawText);
      if (!result.valid || !result.backup) {
        setRestoreError(result.error || 'Invalid backup file.');
      } else {
        setPendingRestore(result.backup);
      }
    };
    reader.onerror = () => {
      setRestoreError('Failed to read the selected file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmRestore = () => {
    if (!pendingRestore) return;
    const backupToRestore = pendingRestore;
    void confirmAction({
      action: `restore website backup (${backupToRestore.summary.totalKeys} storage modules) and overwrite current operational data`,
      module: 'system_settings',
      targetId: 'website_backup_restore',
      variant: 'danger',
      onConfirm: () => {
        const res = restoreWebsiteBackup(backupToRestore);
        if (res.success) {
          setStatusBanner({ type: 'success', text: res.message });
          setPendingRestore(null);
          setTimeout(() => {
            window.location.reload();
          }, 900);
        } else {
          setRestoreError(res.message);
        }
        return res;
      },
    });
  };

  const handleExecuteDeleteAll = () => {
    if (!deleteMode || deleteConfirmText.trim().toUpperCase() !== 'DELETE ALL DATA') {
      return;
    }
    const modeToRun = deleteMode;
    void confirmAction({
      action:
        modeToRun === 'wipe_empty'
          ? 'wipe all website operational data permanently'
          : 'factory reset all website data to initial defaults',
      module: 'system_settings',
      targetId: modeToRun,
      variant: 'danger',
      onConfirm: () => {
        const res = deleteAllWebsiteData(modeToRun);
        if (res.success) {
          setStatusBanner({ type: 'success', text: res.message });
          setDeleteMode(null);
          setDeleteConfirmText('');
          setTimeout(() => {
            window.location.reload();
          }, 900);
        } else {
          setStatusBanner({ type: 'error', text: res.message });
        }
        return res;
      },
    });
  };

  const counts = liveSnapshot.summary.counts;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="rounded-xl bg-white text-slate-900 p-4 sm:p-5 border border-slate-200/90">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900">
              Backup &amp; Restore
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setSnapshotTick((t) => t + 1)}
            className="px-3 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium flex items-center gap-1.5 self-start cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
            <span>Refresh Live Stats</span>
          </button>
        </div>

        {/* Live Data Snapshot Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-4 pt-4 border-t border-slate-100">
          {[
            { label: 'Products', value: counts.products },
            { label: 'Orders', value: counts.orders },
            { label: 'Service Listings', value: counts.serviceListings },
            { label: 'Service Requests', value: counts.serviceRequests },
            { label: 'Storage Modules', value: `${liveSnapshot.summary.totalKeys} (${liveSnapshot.summary.totalSizeKb} KB)` },
          ].map((stat) => (
            <div key={stat.label} className="bg-slate-50/80 rounded-lg px-3 py-2 border border-slate-200/80">
              <span className="text-[11px] text-slate-500 font-medium block">
                {stat.label}
              </span>
              <span className="text-sm sm:text-base font-semibold text-slate-900 tabular-nums mt-0.5 block">
                {stat.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      {statusBanner && (
        <div
          className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold flex items-center gap-2.5 border ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          {statusBanner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      {/* 2-Column Backup & Restore Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. EXPORT FULL WEBSITE BACKUP */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
              <Download className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                1. Take Full Website Backup (.JSON)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Exports every single stored module on the website into a portable JSON snapshot. Store it safely on your computer or cloud drive before making major updates.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs grid grid-cols-2 gap-2">
            <div>
              <span className="text-slate-500">Categories:</span>{' '}
              <strong className="text-slate-900">{counts.categories}</strong>
            </div>
            <div>
              <span className="text-slate-500">Users &amp; Staff:</span>{' '}
              <strong className="text-slate-900">{counts.accounts}</strong>
            </div>
            <div>
              <span className="text-slate-500">Store Outlets:</span>{' '}
              <strong className="text-slate-900">{counts.outlets}</strong>
            </div>
            <div>
              <span className="text-slate-500">Campaigns &amp; Coupons:</span>{' '}
              <strong className="text-slate-900">
                {counts.campaigns} / {counts.coupons}
              </strong>
            </div>
          </div>

          {lastBackupFile && (
            <p className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1.5">
              <FileJson className="w-3.5 h-3.5" />
              Last exported: <code className="font-mono">{lastBackupFile}</code>
            </p>
          )}

          <button
            type="button"
            onClick={handleDownloadFullBackup}
            className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Download Complete Website Backup (.json)</span>
          </button>
        </div>

        {/* 2. RESTORE WEBSITE FROM BACKUP */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center shrink-0">
              <Upload className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                2. Restore Entire Website from Backup
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Upload a previously exported website backup <code className="font-mono">.json</code> file. We validate all keys and show you a preview before replacing current data.
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleBackupFileSelected}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-3 px-4 rounded-xl border-2 border-dashed border-indigo-300 hover:border-indigo-500 bg-indigo-50/40 hover:bg-indigo-50 text-indigo-900 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Upload className="w-4 h-4 text-indigo-600" />
            <span>Select Website Backup File (.json)</span>
          </button>

          {restoreError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{restoreError}</span>
            </div>
          )}

          {pendingRestore && (
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-emerald-950 flex items-center gap-1.5">
                  <HardDrive className="w-4 h-4 text-emerald-700" />
                  Valid Backup Ready to Restore
                </span>
                <span className="text-[10px] font-mono text-emerald-800">
                  v{pendingRestore.schemaVersion} · {pendingRestore.summary.totalSizeKb} KB
                </span>
              </div>
              <p className="text-[11px] text-emerald-900">
                Exported on <strong>{new Date(pendingRestore.exportedAt).toLocaleString('en-IN')}</strong> by{' '}
                <strong>{pendingRestore.exportedBy}</strong> ({pendingRestore.summary.totalKeys} modules:
                {' '}{pendingRestore.summary.counts.products} products, {pendingRestore.summary.counts.orders} orders,
                {' '}{pendingRestore.summary.counts.serviceListings} services, {pendingRestore.summary.counts.serviceRequests} service requests).
              </p>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingRestore(null)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRestore}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Confirm &amp; Restore Website</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. DANGER ZONE: DELETE ALL DATA ANY TIME */}
      <div className="bg-white rounded-2xl border-2 border-rose-200 shadow-2xs p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5 text-rose-600" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-rose-950">
              3. Danger Zone — Delete Operational Website Data (Statutory Retention Lock Active)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              Clears operational catalog/storefront state. Under <strong>CGST Act Sec 36</strong> (6-year accounting retention) &amp; <strong>CERT-In Directive (28 Apr 2022)</strong> (180-day ICT log retention), Immutable Audit Logs, CGST Sec 34 Credit Notes, Fraud Incident Logs &amp; Consumer Grievance Tickets are automatically protected from deletion. Always download a full JSON tax archive first.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 flex flex-col justify-between gap-3">
            <div>
              <h4 className="text-xs font-extrabold text-rose-950">Delete All Store &amp; Service Data (Empty Website)</h4>
              <p className="text-[11px] text-slate-600 mt-1">
                Clears all products, orders, Service Store listings, service requests, campaigns, coupons, payouts &amp; chats to zero. Preserves your Super Admin login so you stay signed in.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDeleteMode('wipe_empty');
                setDeleteConfirmText('');
              }}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete All Website Data</span>
            </button>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 flex flex-col justify-between gap-3">
            <div>
              <h4 className="text-xs font-extrabold text-amber-950">Factory Reset Website to Clean Defaults</h4>
              <p className="text-[11px] text-slate-600 mt-1">
                Wipes every saved browser record completely and reloads the website back to its fresh initial installation state.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDeleteMode('factory_reset');
                setDeleteConfirmText('');
              }}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Factory Reset All Data</span>
            </button>
          </div>
        </div>

        {/* Inline Two-Step Destructive Confirmation Box */}
        {deleteMode && (
          <div className="rounded-xl bg-rose-950 text-white p-4 space-y-3 border border-rose-700">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-extrabold text-sm">
                  Confirm Permanent Action:{' '}
                  {deleteMode === 'wipe_empty' ? 'Delete All Operational Website Data' : 'Factory Reset Everything'}
                </p>
                <p className="text-rose-200">
                  Type <code className="px-1.5 py-0.5 rounded bg-rose-900 font-mono font-bold text-white">DELETE ALL DATA</code> below to confirm. This action cannot be undone unless you downloaded a backup file.
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="Type DELETE ALL DATA"
                className="flex-1 px-3 py-2 rounded-xl bg-white text-slate-900 font-mono text-xs font-bold focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setDeleteMode(null);
                  setDeleteConfirmText('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteConfirmText.trim().toUpperCase() !== 'DELETE ALL DATA'}
                onClick={handleExecuteDeleteAll}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-rose-900/50 disabled:text-rose-300/60 disabled:cursor-not-allowed text-white text-xs font-extrabold cursor-pointer"
              >
                Permanently Delete Now
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
