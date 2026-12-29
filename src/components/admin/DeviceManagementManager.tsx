import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  Filter,
  Globe,
  Laptop,
  LogOut,
  Monitor,
  Power,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  deactivateAdminDevice,
  fetchAdminDeviceDetail,
  fetchAdminSuspiciousActivities,
  fetchAdminUserDevices,
  queryAdminDeviceRegistry,
  reactivateAdminDevice,
  removeAdminDeviceAssociation,
  revokeAdminDeviceSession,
  revokeAllAdminUserSessions,
  updateAdminDeviceRiskConfig,
} from '../../services/deviceService';
import type {
  AdminDeviceDashboardStats,
  AdminDeviceRegistryRow,
  DeviceActivityLogRecord,
  DeviceCategory,
  DeviceRiskConfig,
  DeviceSessionRecord,
  UserDeviceAccountRecord,
  UserDeviceRecord,
} from '../../types/device';
import { getAdminServerToken } from '../../utils/adminServerAuth';
import { detectCurrentDevice } from '../../utils/deviceDetection';
import { ServerAdminSessionUnlockCard } from './ServerAdminSessionUnlockCard';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';

const DEVICE_CATEGORIES: Array<'all' | DeviceCategory> = [
  'all',
  'Android',
  'iPhone',
  'iPad',
  'Windows',
  'macOS',
  'Linux',
  'ChromeOS',
  'Other',
];

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function DeviceCategoryIcon({
  category,
  formFactor,
  className = 'w-4 h-4',
}: {
  category: DeviceCategory;
  formFactor?: string;
  className?: string;
}) {
  if (formFactor === 'Mobile' || category === 'iPhone' || category === 'Android') {
    if (formFactor === 'Tablet') return <Tablet className={className} />;
    return <Smartphone className={className} />;
  }
  if (formFactor === 'Tablet' || category === 'iPad') {
    return <Tablet className={className} />;
  }
  if (category === 'macOS' || category === 'ChromeOS') {
    return <Laptop className={className} />;
  }
  return <Monitor className={className} />;
}

function RiskBadge({ level }: { level: 'normal' | 'attention_required' | 'high_risk' }) {
  if (level === 'high_risk') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold uppercase">
        <ShieldAlert className="w-3 h-3" />
        High Risk
      </span>
    );
  }
  if (level === 'attention_required') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold uppercase">
        <AlertTriangle className="w-3 h-3" />
        Attention
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
      <ShieldCheck className="w-3 h-3" />
      Normal
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (status === 'active') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
        Active
      </span>
    );
  }
  if (status === 'deactivated' || status === 'revoked') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold uppercase">
        <XCircle className="w-3 h-3" />
        {status}
      </span>
    );
  }
  if (status === 'expired') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold uppercase">
        <Clock className="w-3 h-3" />
        Expired
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export const DeviceManagementManager: React.FC = () => {
  const { confirmAction } = useActionConfirmation();
  const [innerTab, setInnerTab] = useState<'registry' | 'suspicious'>('registry');
  const [serverUnlocked, setServerUnlocked] = useState<boolean>(() =>
    Boolean(getAdminServerToken())
  );
  const [currentDeviceInfo] = useState(() => detectCurrentDevice());
  const [copiedCurrentId, setCopiedCurrentId] = useState(false);

  const handleCopyCurrentDeviceId = () => {
    try {
      void navigator.clipboard?.writeText(currentDeviceInfo.deviceId);
      setCopiedCurrentId(true);
      window.setTimeout(() => setCopiedCurrentId(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  // Registry filters & state
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | DeviceCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'deactivated'>(
    'all'
  );
  const [riskFilter, setRiskFilter] = useState<'all' | 'normal' | 'attention_required' | 'high_risk'>(
    'all'
  );
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [multipleUsersOnly, setMultipleUsersOnly] = useState(false);
  const [multipleDevicesOnly, setMultipleDevicesOnly] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [stats, setStats] = useState<AdminDeviceDashboardStats>({
    totalRegisteredDevices: 0,
    activeDevices: 0,
    inactiveDevices: 0,
    totalDeviceSessions: 0,
    activeSessions: 0,
    usersWithMultipleDevices: 0,
    devicesSharedByMultipleUsers: 0,
    suspiciousDeviceActivities: 0,
  });
  const [rows, setRows] = useState<AdminDeviceRegistryRow[]>([]);
  const [totalRows, setTotalRows] = useState(0);
  const [riskConfig, setRiskConfig] = useState<DeviceRiskConfig | null>(null);

  // Suspicious activities view
  const [suspiciousEvents, setSuspiciousEvents] = useState<DeviceActivityLogRecord[]>([]);
  const [savingConfig, setSavingConfig] = useState(false);

  // Modals
  const [deviceDetail, setDeviceDetail] = useState<{
    device: UserDeviceRecord;
    associatedUsers: UserDeviceAccountRecord[];
    sessions: DeviceSessionRecord[];
    activityLogs: DeviceActivityLogRecord[];
    risk: AdminDeviceRegistryRow['risk'];
  } | null>(null);
  const [loadingDeviceDetail, setLoadingDeviceDetail] = useState(false);

  const [userDevicesModal, setUserDevicesModal] = useState<{
    userId: string;
    userName?: string;
    devices: Array<{
      device: UserDeviceRecord;
      association: UserDeviceAccountRecord;
      activeSessions: DeviceSessionRecord[];
      sessionHistory: DeviceSessionRecord[];
    }>;
    activityLogs: DeviceActivityLogRecord[];
  } | null>(null);
  const [loadingUserDevices, setLoadingUserDevices] = useState(false);

  // Inline confirmation state (zero window.confirm)
  const [pendingAction, setPendingAction] = useState<{
    kind:
      | 'deactivate_device'
      | 'reactivate_device'
      | 'revoke_session'
      | 'revoke_all_user'
      | 'remove_association';
    label: string;
    targetId: string;
    secondaryId?: string;
    reasonInput?: string;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const loadRegistry = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await queryAdminDeviceRegistry({
        search: search.trim() || undefined,
        category: category === 'all' ? undefined : category,
        status: statusFilter === 'all' ? undefined : statusFilter,
        riskLevel: riskFilter === 'all' ? undefined : riskFilter,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        multipleUsersOnly,
        multipleDevicesOnly,
        page,
        pageSize,
      });
      setStats(res.stats);
      setRows(res.rows);
      setTotalRows(res.totalRows);
      setRiskConfig(res.riskConfig);
      setServerUnlocked(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load device registry.';
      if (msg.toLowerCase().includes('bearer token') || msg.toLowerCase().includes('authentication required')) {
        setServerUnlocked(false);
        setErrorMsg(null);
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [
    search,
    category,
    statusFilter,
    riskFilter,
    dateFrom,
    dateTo,
    multipleUsersOnly,
    multipleDevicesOnly,
    page,
  ]);

  const loadSuspicious = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminSuspiciousActivities(150);
      setSuspiciousEvents(res.activities);
      setRiskConfig(res.riskConfig);
      setServerUnlocked(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load suspicious activities.';
      if (msg.toLowerCase().includes('bearer token') || msg.toLowerCase().includes('authentication required')) {
        setServerUnlocked(false);
        setErrorMsg(null);
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (innerTab === 'registry') {
      void loadRegistry();
    } else {
      void loadSuspicious();
    }
  }, [innerTab, loadRegistry, loadSuspicious]);

  const openDeviceDetail = async (deviceId: string) => {
    setLoadingDeviceDetail(true);
    setErrorMsg(null);
    try {
      const detail = await fetchAdminDeviceDetail(deviceId);
      setDeviceDetail(detail);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load device details.');
    } finally {
      setLoadingDeviceDetail(false);
    }
  };

  const openUserDevices = async (userId: string, userName?: string) => {
    setLoadingUserDevices(true);
    setErrorMsg(null);
    try {
      const data = await fetchAdminUserDevices(userId);
      setUserDevicesModal({ ...data, userName });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load user devices.');
    } finally {
      setLoadingUserDevices(false);
    }
  };

  const executePendingAction = () => {
    if (!pendingAction) return;
    const actionSnapshot = { ...pendingAction };
    const actionTextMap: Record<typeof actionSnapshot.kind, string> = {
      deactivate_device: `deactivate device ${actionSnapshot.targetId.slice(0, 12)} and revoke all active sessions`,
      reactivate_device: `reactivate device ${actionSnapshot.targetId.slice(0, 12)}`,
      revoke_session: `revoke device session ${actionSnapshot.targetId.slice(0, 12)}`,
      revoke_all_user: `revoke all active device sessions for user ${actionSnapshot.targetId}`,
      remove_association: `remove user-device association for device ${actionSnapshot.targetId.slice(0, 12)}`,
    };

    confirmAction({
      action: actionTextMap[actionSnapshot.kind],
      module: 'device_security',
      targetId: actionSnapshot.targetId,
      variant: actionSnapshot.kind === 'reactivate_device' ? 'default' : 'danger',
      onConfirm: async () => {
        setActionBusy(true);
        setErrorMsg(null);
        setSuccessMsg(null);
        try {
          if (actionSnapshot.kind === 'deactivate_device') {
            const res = await deactivateAdminDevice(
              actionSnapshot.targetId,
              actionSnapshot.reasonInput?.trim() || 'Deactivated by security administrator.'
            );
            setSuccessMsg(
              `Device deactivated (${res.revokedSessionsCount} active session(s) immediately invalidated).`
            );
            if (deviceDetail?.device.deviceId === actionSnapshot.targetId) {
              await openDeviceDetail(actionSnapshot.targetId);
            }
          } else if (actionSnapshot.kind === 'reactivate_device') {
            await reactivateAdminDevice(actionSnapshot.targetId);
            setSuccessMsg('Device reactivated and eligible for login again.');
            if (deviceDetail?.device.deviceId === actionSnapshot.targetId) {
              await openDeviceDetail(actionSnapshot.targetId);
            }
          } else if (actionSnapshot.kind === 'revoke_session') {
            await revokeAdminDeviceSession(
              actionSnapshot.targetId,
              actionSnapshot.reasonInput?.trim() || 'Session revoked by security administrator.'
            );
            setSuccessMsg('Device session revoked immediately on the server.');
            if (deviceDetail) {
              await openDeviceDetail(deviceDetail.device.deviceId);
            }
            if (userDevicesModal) {
              await openUserDevices(userDevicesModal.userId, userDevicesModal.userName);
            }
          } else if (actionSnapshot.kind === 'revoke_all_user') {
            const res = await revokeAllAdminUserSessions(
              actionSnapshot.targetId,
              actionSnapshot.reasonInput?.trim() || 'All user sessions revoked by security administrator.'
            );
            setSuccessMsg(`Revoked ${res.revokedCount} active session(s) across all devices for this user.`);
            if (userDevicesModal?.userId === actionSnapshot.targetId) {
              await openUserDevices(userDevicesModal.userId, userDevicesModal.userName);
            }
            if (deviceDetail) {
              await openDeviceDetail(deviceDetail.device.deviceId);
            }
          } else if (actionSnapshot.kind === 'remove_association' && actionSnapshot.secondaryId) {
            const res = await removeAdminDeviceAssociation(
              actionSnapshot.targetId,
              actionSnapshot.secondaryId
            );
            setSuccessMsg(
              `Removed user-device association (${res.revokedCount} active session(s) closed).`
            );
            if (deviceDetail?.device.deviceId === actionSnapshot.targetId) {
              await openDeviceDetail(actionSnapshot.targetId);
            }
          }
          setPendingAction(null);
          await loadRegistry();
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Security action failed.';
          setErrorMsg(msg);
          throw err;
        } finally {
          setActionBusy(false);
        }
      },
    });
  };

  const handleSaveRiskConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!riskConfig) return;
    const configSnapshot = { ...riskConfig };
    confirmAction({
      action: 'update suspicious device risk thresholds',
      module: 'device_security',
      targetId: 'device_risk_config',
      onConfirm: async () => {
        setSavingConfig(true);
        setErrorMsg(null);
        setSuccessMsg(null);
        try {
          const res = await updateAdminDeviceRiskConfig(configSnapshot);
          setRiskConfig(res.riskConfig);
          setSuccessMsg('Suspicious activity risk thresholds updated.');
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Failed to update risk configuration.';
          setErrorMsg(msg);
          throw err;
        } finally {
          setSavingConfig(false);
        }
      },
    });
  };

  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Device Security
            </h3>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setInnerTab('registry')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              innerTab === 'registry'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            Device Registry
          </button>
          <button
            type="button"
            onClick={() => setInnerTab('suspicious')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              innerTab === 'suspicious'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Suspicious Activity &amp; Risk Rules
            {stats.suspiciousDeviceActivities > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px]">
                {stats.suspiciousDeviceActivities}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => (innerTab === 'registry' ? void loadRegistry() : void loadSuspicious())}
            disabled={loading}
            className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Live Current Browser Detection Strip */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="min-w-0 space-y-0.5">
          <div className="font-semibold text-slate-900">
            This Device: {currentDeviceInfo.operatingSystem} {currentDeviceInfo.osVersion} ·{' '}
            {currentDeviceInfo.browser} {currentDeviceInfo.browserVersion} ({currentDeviceInfo.deviceType})
            {currentDeviceInfo.screenResolution ? ` · ${currentDeviceInfo.screenResolution}` : ''}
          </div>
          <div className="font-mono text-[11px] text-slate-600 break-all">
            Device ID: {currentDeviceInfo.deviceId}
            {currentDeviceInfo.isPrivateOrEphemeral ? ' (temporary)' : ''}
            {currentDeviceInfo.timezone ? ` · ${currentDeviceInfo.timezone}` : ''}
          </div>
        </div>
        <button
          type="button"
          onClick={handleCopyCurrentDeviceId}
          className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          {copiedCurrentId ? (
            <Check className="w-3.5 h-3.5 text-emerald-600" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          <span>{copiedCurrentId ? 'Copied' : 'Copy ID'}</span>
        </button>
      </div>

      {!serverUnlocked && (
        <ServerAdminSessionUnlockCard
          title="Device Security"
          onUnlocked={() => {
            setServerUnlocked(true);
            setErrorMsg(null);
            if (innerTab === 'registry') {
              void loadRegistry();
            } else {
              void loadSuspicious();
            }
          }}
        />
      )}

      {/* Alerts */}
      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-700 hover:text-rose-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Security Action Reason Card */}
      {pendingAction && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-3 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-extrabold text-amber-950">Security Action Details</h4>
                <p className="text-xs text-amber-900 mt-0.5">{pendingAction.label}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPendingAction(null)}
              className="text-amber-800 hover:text-amber-950 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {(pendingAction.kind === 'deactivate_device' ||
            pendingAction.kind === 'revoke_session' ||
            pendingAction.kind === 'revoke_all_user') && (
            <input
              type="text"
              value={pendingAction.reasonInput || ''}
              onChange={(e) =>
                setPendingAction((prev) =>
                  prev ? { ...prev, reasonInput: e.target.value } : null
                )
              }
              placeholder="Optional security reason shown to user upon session revocation..."
              className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-xs text-slate-900"
            />
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setPendingAction(null)}
              disabled={actionBusy}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={() => executePendingAction()}
              disabled={actionBusy}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {actionBusy ? 'Applying...' : 'Continue'}
            </button>
          </div>
        </div>
      )}

      {/* 7 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {[
          {
            label: 'Registered Devices',
            value: stats.totalRegisteredDevices,
            sub: 'Unique installation UUIDs',
            accent: 'text-slate-900',
          },
          {
            label: 'Active Devices',
            value: stats.activeDevices,
            sub: `${stats.activeSessions} live sessions`,
            accent: 'text-emerald-700',
          },
          {
            label: 'Inactive Devices',
            value: stats.inactiveDevices,
            sub: 'Idle or deactivated',
            accent: 'text-slate-600',
          },
          {
            label: 'Total Sessions',
            value: stats.totalDeviceSessions,
            sub: 'Logged across all devices',
            accent: 'text-blue-700',
          },
          {
            label: 'Multi-Device Users',
            value: stats.usersWithMultipleDevices,
            sub: '2+ registered devices',
            accent: 'text-indigo-700',
          },
          {
            label: 'Shared Devices',
            value: stats.devicesSharedByMultipleUsers,
            sub: '2+ accounts on device',
            accent: 'text-amber-700',
          },
          {
            label: 'Suspicious Events',
            value: stats.suspiciousDeviceActivities,
            sub: 'Attention / High Risk',
            accent: stats.suspiciousDeviceActivities > 0 ? 'text-rose-700' : 'text-emerald-700',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              {card.label}
            </p>
            <p className={`text-2xl font-black mt-1 ${card.accent}`}>{card.value}</p>
            <p className="text-[10px] text-slate-500 mt-0.5 truncate">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Category Distribution Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1">
          Detected Platforms:
        </span>
        {(['Android', 'iPhone', 'iPad', 'Windows', 'macOS', 'Linux', 'ChromeOS', 'Other'] as DeviceCategory[]).map(
          (cat) => {
            const catCount = rows.filter((r) => r.device.deviceCategory === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(category === cat ? 'all' : cat);
                  setPage(1);
                  setInnerTab('registry');
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer flex items-center gap-1.5 ${
                  category === cat
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <DeviceCategoryIcon category={cat} className="w-3 h-3" />
                <span>{cat}</span>
                {catCount > 0 && <span className="opacity-75">({catCount})</span>}
              </button>
            );
          }
        )}
      </div>

      {/* ================================================================= */}
      {/* SUB-VIEW 1: DEVICE REGISTRY TABLE & FILTERS                       */}
      {/* ================================================================= */}
      {innerTab === 'registry' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div className="relative lg:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search user name, email, Device ID, OS, browser, IP..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as 'all' | DeviceCategory);
                  setPage(1);
                }}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-800 font-medium"
              >
                {DEVICE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'all' ? 'All Device Categories' : cat}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'all' | 'active' | 'inactive' | 'deactivated');
                  setPage(1);
                }}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-800 font-medium"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="deactivated">Deactivated</option>
              </select>

              <select
                value={riskFilter}
                onChange={(e) => {
                  setRiskFilter(
                    e.target.value as 'all' | 'normal' | 'attention_required' | 'high_risk'
                  );
                  setPage(1);
                }}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-800 font-medium"
              >
                <option value="all">All Risk Levels</option>
                <option value="normal">Normal</option>
                <option value="attention_required">Attention Required</option>
                <option value="high_risk">High Risk</option>
              </select>

              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setPage(1);
                  }}
                  title="Last active from date"
                  className="w-1/2 px-2 py-2 text-[11px] border border-slate-200 rounded-lg bg-white"
                />
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPage(1);
                  }}
                  title="Last active to date"
                  className="w-1/2 px-2 py-2 text-[11px] border border-slate-200 rounded-lg bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                  <Filter className="w-3.5 h-3.5" /> Quick Filters:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMultipleUsersOnly((v) => !v);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    multipleUsersOnly
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Shared by Multiple Users
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMultipleDevicesOnly((v) => !v);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    multipleDevicesOnly
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Users with Multiple Devices
                </button>
                {(search ||
                  category !== 'all' ||
                  statusFilter !== 'all' ||
                  riskFilter !== 'all' ||
                  dateFrom ||
                  dateTo ||
                  multipleUsersOnly ||
                  multipleDevicesOnly) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setCategory('all');
                      setStatusFilter('all');
                      setRiskFilter('all');
                      setDateFrom('');
                      setDateTo('');
                      setMultipleUsersOnly(false);
                      setMultipleDevicesOnly(false);
                      setPage(1);
                    }}
                    className="text-[11px] font-bold text-rose-700 hover:underline px-2 cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
              <span className="text-[11px] text-slate-500 font-medium">
                Showing {rows.length} of {totalRows} registered device(s)
              </span>
            </div>
          </div>

          {/* Registry Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3.5 py-3 font-bold">Device &amp; ID</th>
                    <th className="px-3.5 py-3 font-bold">Category &amp; OS</th>
                    <th className="px-3.5 py-3 font-bold">Browser</th>
                    <th className="px-3.5 py-3 font-bold">Associated Users</th>
                    <th className="px-3.5 py-3 font-bold">Registration / Last Active</th>
                    <th className="px-3.5 py-3 font-bold">Status &amp; Risk</th>
                    <th className="px-3.5 py-3 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading && rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        Loading registered devices...
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        {serverUnlocked
                          ? 'No registered devices match your current filter criteria.'
                          : 'Unlock your server admin session above to view the Device Registry.'}
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => {
                      const d = row.device;
                      return (
                        <tr key={d.deviceId} className="hover:bg-slate-50/80 align-top">
                          <td className="px-3.5 py-3">
                            <div className="flex items-start gap-2">
                              <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                                <DeviceCategoryIcon
                                  category={d.deviceCategory}
                                  formFactor={d.deviceType}
                                  className="w-4 h-4"
                                />
                              </div>
                              <div>
                                <p className="font-bold text-slate-900">{d.deviceName}</p>
                                <p className="text-[10px] font-mono text-slate-500">
                                  {d.deviceId.slice(0, 18)}…
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  {d.deviceType} • {row.activeSessionCount} active / {row.totalSessionCount} total sessions
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3.5 py-3">
                            <p className="font-bold text-slate-800">{d.deviceCategory}</p>
                            <p className="text-[11px] text-slate-600">
                              {d.operatingSystem} {d.osVersion !== 'Unknown' ? d.osVersion : ''}
                            </p>
                            {d.lastIpAddress && (
                              <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                                IP: {d.lastIpAddress}
                              </p>
                            )}
                          </td>
                          <td className="px-3.5 py-3">
                            <p className="font-semibold text-slate-800">
                              {d.browser} {d.browserVersion !== 'Unknown' ? d.browserVersion : ''}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              Engine: {d.browserEngine || 'Unknown'}
                            </p>
                            {d.timezone && (
                              <p className="text-[10px] text-slate-400">{d.timezone}</p>
                            )}
                          </td>
                          <td className="px-3.5 py-3">
                            {row.associatedUsers.length === 0 ? (
                              <span className="text-slate-400">No linked users</span>
                            ) : (
                              <div className="space-y-1">
                                {row.associatedUsers.slice(0, 3).map((u) => (
                                  <button
                                    key={u.id}
                                    type="button"
                                    onClick={() => void openUserDevices(u.userId, u.userName)}
                                    className="block text-left group cursor-pointer"
                                    title="Inspect all devices for this user"
                                  >
                                    <span className="font-bold text-blue-700 group-hover:underline">
                                      {u.userName}
                                    </span>
                                    <span className="text-[10px] text-slate-500 ml-1">
                                      ({u.userRole} • {u.totalLogins} logins)
                                    </span>
                                  </button>
                                ))}
                                {row.associatedUsers.length > 3 && (
                                  <span className="text-[10px] font-bold text-slate-500">
                                    +{row.associatedUsers.length - 3} more account(s)
                                  </span>
                                )}
                                {row.associatedUsers.length > 1 && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                                    <Users className="w-3 h-3" />
                                    Shared ({row.associatedUsers.length} users)
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-3 whitespace-nowrap">
                            <p className="text-[11px] text-slate-800 font-semibold">
                              Last: {formatDateTime(d.lastSeenAt)}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              First: {formatDateTime(d.firstRegisteredAt)}
                            </p>
                          </td>
                          <td className="px-3.5 py-3 space-y-1">
                            <div>
                              <StatusBadge status={d.deviceStatus} />
                            </div>
                            <div>
                              <RiskBadge level={row.risk.riskLevel} />
                            </div>
                          </td>
                          <td className="px-3.5 py-3 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              onClick={() => void openDeviceDetail(d.deviceId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Inspect
                            </button>
                            {d.deviceStatus !== 'deactivated' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingAction({
                                    kind: 'deactivate_device',
                                    targetId: d.deviceId,
                                    label: `Deactivate "${d.deviceName}" (${d.deviceId.slice(0, 12)}…)? All active sessions on this device will be revoked immediately and future logins blocked until reactivated.`,
                                    reasonInput: '',
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                                title="Deactivate device & revoke sessions"
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingAction({
                                    kind: 'reactivate_device',
                                    targetId: d.deviceId,
                                    label: `Reactivate "${d.deviceName}" so authorized users can sign in on this device again?`,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold cursor-pointer"
                                title="Reactivate device"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">
                  Page {page} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 disabled:opacity-40 cursor-pointer flex items-center gap-1 font-bold"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 disabled:opacity-40 cursor-pointer flex items-center gap-1 font-bold"
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-VIEW 2: SUSPICIOUS ACTIVITIES & CONFIGURABLE RISK RULES       */}
      {/* ================================================================= */}
      {innerTab === 'suspicious' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Suspicious Event Stream */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  Flagged Device Events &amp; Security Alerts
                </h4>
              </div>
              <span className="text-xs font-bold text-slate-600">
                {suspiciousEvents.length} event(s)
              </span>
            </div>

            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {suspiciousEvents.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No attention-required or high-risk device activities recorded yet.
                </div>
              ) : (
                suspiciousEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="px-4 py-3 hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <RiskBadge level={ev.riskLevel} />
                        <span className="font-mono font-bold text-slate-900">{ev.eventType}</span>
                        <span className="text-[11px] text-slate-500">
                          {formatDateTime(ev.createdAt)}
                        </span>
                      </div>
                      <p className="text-slate-700">
                        <span className="font-semibold">{ev.userName || ev.userEmail || 'Unknown'}</span>
                        {' • '}Device{' '}
                        <button
                          type="button"
                          onClick={() => void openDeviceDetail(ev.deviceId)}
                          className="font-mono text-blue-700 hover:underline cursor-pointer"
                        >
                          {ev.deviceId.slice(0, 14)}…
                        </button>
                        {ev.ipAddress ? ` • IP ${ev.ipAddress}` : ''}
                      </p>
                      {Array.isArray(ev.eventMetadata?.indicators) && (
                        <ul className="list-disc list-inside text-[11px] text-amber-900 space-y-0.5">
                          {(ev.eventMetadata.indicators as string[]).map((ind, idx) => (
                            <li key={idx}>{ind}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void openDeviceDetail(ev.deviceId)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      Inspect Device
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Configurable Risk Thresholds */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
            <div className="flex items-center gap-2">
              <Settings className="w-4 h-4 text-slate-700" />
              <h4 className="text-sm font-extrabold text-slate-900">Configurable Risk Rules</h4>
            </div>

            {riskConfig ? (
              <form onSubmit={handleSaveRiskConfig} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Multi-Device Attention Threshold (devices/user)
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={50}
                    value={riskConfig.multiDeviceAttentionThreshold}
                    onChange={(e) =>
                      setRiskConfig({
                        ...riskConfig,
                        multiDeviceAttentionThreshold: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Shared Device Attention Threshold (users/device)
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={25}
                    value={riskConfig.sharedDeviceAttentionThreshold}
                    onChange={(e) =>
                      setRiskConfig({
                        ...riskConfig,
                        sharedDeviceAttentionThreshold: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Switch High-Risk Count
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={50}
                      value={riskConfig.accountSwitchHighRiskCount}
                      onChange={(e) =>
                        setRiskConfig({
                          ...riskConfig,
                          accountSwitchHighRiskCount: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Window (min)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={1440}
                      value={riskConfig.accountSwitchWindowMinutes}
                      onChange={(e) =>
                        setRiskConfig({
                          ...riskConfig,
                          accountSwitchWindowMinutes: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Failed Login High-Risk
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={50}
                      value={riskConfig.failedLoginHighRiskCount}
                      onChange={(e) =>
                        setRiskConfig({
                          ...riskConfig,
                          failedLoginHighRiskCount: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Window (min)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={1440}
                      value={riskConfig.failedLoginWindowMinutes}
                      onChange={(e) =>
                        setRiskConfig({
                          ...riskConfig,
                          failedLoginWindowMinutes: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Activity Log Retention (days)
                  </label>
                  <input
                    type="number"
                    min={7}
                    max={730}
                    value={riskConfig.activityLogRetentionDays}
                    onChange={(e) =>
                      setRiskConfig({
                        ...riskConfig,
                        activityLogRetentionDays: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingConfig}
                  className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingConfig ? 'Saving...' : 'Save Risk Thresholds'}
                </button>
              </form>
            ) : (
              <p className="text-xs text-slate-400">Unlock server session to edit risk settings.</p>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 1: DEVICE DETAILS MODAL                                     */}
      {/* ================================================================= */}
      {(deviceDetail || loadingDeviceDetail) && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Shield className="w-5 h-5 text-emerald-400" />
                <div>
                  <h4 className="text-sm font-extrabold">
                    {deviceDetail ? deviceDetail.device.deviceName : 'Loading Device Details...'}
                  </h4>
                  {deviceDetail && (
                    <p className="text-[11px] font-mono text-slate-300">
                      Device ID: {deviceDetail.device.deviceId}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeviceDetail(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingDeviceDetail || !deviceDetail ? (
              <div className="p-10 text-center text-xs text-slate-500">
                Loading full device metadata, sessions, and activity timeline...
              </div>
            ) : (
              <div className="p-5 overflow-y-auto space-y-5 text-xs">
                {/* Metadata Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Category', value: deviceDetail.device.deviceCategory },
                    { label: 'Form Factor', value: deviceDetail.device.deviceType },
                    {
                      label: 'Operating System',
                      value: `${deviceDetail.device.operatingSystem} ${deviceDetail.device.osVersion}`,
                    },
                    {
                      label: 'Browser & Engine',
                      value: `${deviceDetail.device.browser} ${deviceDetail.device.browserVersion} (${deviceDetail.device.browserEngine})`,
                    },
                    {
                      label: 'Resolution',
                      value: deviceDetail.device.screenResolution || 'Not reported',
                    },
                    {
                      label: 'Language / Timezone',
                      value: `${deviceDetail.device.browserLanguage || '—'} · ${deviceDetail.device.timezone || '—'}`,
                    },
                    {
                      label: 'Last Server IP (Admin)',
                      value: deviceDetail.device.lastIpAddress || 'Unavailable',
                    },
                    {
                      label: 'First / Last Active',
                      value: `${formatDateTime(deviceDetail.device.firstRegisteredAt)} → ${formatDateTime(deviceDetail.device.lastSeenAt)}`,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-3"
                    >
                      <p className="text-[10px] font-bold uppercase text-slate-500">{item.label}</p>
                      <p className="font-semibold text-slate-900 mt-0.5 break-words">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Risk Banner + Device Controls */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={deviceDetail.device.deviceStatus} />
                      <RiskBadge level={deviceDetail.risk.riskLevel} />
                      {deviceDetail.risk.simultaneousUsersDetected && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                          Simultaneous Active Accounts
                        </span>
                      )}
                    </div>
                    {deviceDetail.risk.indicators.length > 0 ? (
                      <ul className="list-disc list-inside text-[11px] text-slate-700">
                        {deviceDetail.risk.indicators.map((ind, idx) => (
                          <li key={idx}>{ind}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        No suspicious activity indicators flagged on this device.
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {deviceDetail.device.deviceStatus !== 'deactivated' ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAction({
                            kind: 'deactivate_device',
                            targetId: deviceDetail.device.deviceId,
                            label: `Deactivate device "${deviceDetail.device.deviceName}" and immediately revoke all active sessions?`,
                            reasonInput: '',
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer flex items-center gap-1.5"
                      >
                        <Power className="w-3.5 h-3.5" />
                        Deactivate Device
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAction({
                            kind: 'reactivate_device',
                            targetId: deviceDetail.device.deviceId,
                            label: `Reactivate "${deviceDetail.device.deviceName}"?`,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Reactivate Device
                      </button>
                    )}
                  </div>
                </div>

                {/* Associated User Accounts */}
                <div>
                  <h5 className="font-extrabold text-slate-900 mb-2 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-slate-600" />
                    Associated User Accounts ({deviceDetail.associatedUsers.length})
                  </h5>
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-bold">User</th>
                          <th className="px-3 py-2 font-bold">Role</th>
                          <th className="px-3 py-2 font-bold">First / Last Login</th>
                          <th className="px-3 py-2 font-bold">Total Logins</th>
                          <th className="px-3 py-2 font-bold">Status</th>
                          <th className="px-3 py-2 font-bold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {deviceDetail.associatedUsers.map((assoc) => (
                          <tr key={assoc.id}>
                            <td className="px-3 py-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setDeviceDetail(null);
                                  void openUserDevices(assoc.userId, assoc.userName);
                                }}
                                className="font-bold text-blue-700 hover:underline cursor-pointer"
                              >
                                {assoc.userName}
                              </button>
                              <p className="text-[10px] text-slate-500">{assoc.userEmail}</p>
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px]">{assoc.userRole}</td>
                            <td className="px-3 py-2 text-[11px]">
                              <div>First: {formatDateTime(assoc.firstLoginAt)}</div>
                              <div>Last: {formatDateTime(assoc.lastLoginAt)}</div>
                            </td>
                            <td className="px-3 py-2 font-bold">{assoc.totalLogins}</td>
                            <td className="px-3 py-2">
                              <StatusBadge status={assoc.accountStatus} />
                            </td>
                            <td className="px-3 py-2 text-right">
                              {assoc.accountStatus === 'active' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingAction({
                                      kind: 'remove_association',
                                      targetId: deviceDetail.device.deviceId,
                                      secondaryId: assoc.userId,
                                      label: `Remove "${assoc.userName}" from this device and close their active sessions on it?`,
                                    })
                                  }
                                  className="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[10px] cursor-pointer inline-flex items-center gap-1"
                                >
                                  <Trash2 className="w-3 h-3" /> Remove
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Sessions */}
                <div>
                  <h5 className="font-extrabold text-slate-900 mb-2 flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-slate-600" />
                    Device Sessions ({deviceDetail.sessions.length})
                  </h5>
                  <div className="border border-slate-200 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                        <tr>
                          <th className="px-3 py-2 font-bold">Session ID &amp; User</th>
                          <th className="px-3 py-2 font-bold">Login / Last Activity</th>
                          <th className="px-3 py-2 font-bold">Status</th>
                          <th className="px-3 py-2 font-bold text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {deviceDetail.sessions.map((s) => (
                          <tr key={s.id}>
                            <td className="px-3 py-2">
                              <p className="font-bold text-slate-900">{s.userName}</p>
                              <p className="text-[10px] font-mono text-slate-500">{s.sessionId}</p>
                            </td>
                            <td className="px-3 py-2 text-[11px]">
                              <div>In: {formatDateTime(s.loginAt)}</div>
                              <div>Last: {formatDateTime(s.lastActivityAt)}</div>
                            </td>
                            <td className="px-3 py-2">
                              <StatusBadge status={s.sessionStatus} />
                              {s.revocationReason && (
                                <p className="text-[10px] text-rose-700 mt-0.5 max-w-[180px] truncate">
                                  {s.revocationReason}
                                </p>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {s.sessionStatus === 'active' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingAction({
                                      kind: 'revoke_session',
                                      targetId: s.sessionId,
                                      label: `Revoke active session ${s.sessionId} for ${s.userName}?`,
                                      reasonInput: '',
                                    })
                                  }
                                  className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] cursor-pointer inline-flex items-center gap-1"
                                >
                                  <LogOut className="w-3 h-3" /> Revoke
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Activity Timeline */}
                <div>
                  <h5 className="font-extrabold text-slate-900 mb-2 flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-slate-600" />
                    Append-Only Device Activity Timeline ({deviceDetail.activityLogs.length})
                  </h5>
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-60 overflow-y-auto">
                    {deviceDetail.activityLogs.map((log) => (
                      <div
                        key={log.id}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900">
                              {log.eventType}
                            </span>
                            <RiskBadge level={log.riskLevel} />
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            {log.userName || log.userEmail || 'System'}
                            {log.ipAddress ? ` • IP ${log.ipAddress}` : ''}
                            {log.browser ? ` • ${log.browser}` : ''}
                          </p>
                        </div>
                        <span className="text-[11px] text-slate-500">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: USER DEVICE DETAILS MODAL                                */}
      {/* ================================================================= */}
      {(userDevicesModal || loadingUserDevices) && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <UserCheck className="w-5 h-5 text-emerald-400" />
                <div>
                  <h4 className="text-sm font-extrabold">
                    User Device Details — {userDevicesModal?.userName || userDevicesModal?.userId}
                  </h4>
                  {userDevicesModal && (
                    <p className="text-[11px] text-slate-300 font-mono">
                      User ID: {userDevicesModal.userId} • {userDevicesModal.devices.length}{' '}
                      registered device(s)
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUserDevicesModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingUserDevices || !userDevicesModal ? (
              <div className="p-10 text-center text-xs text-slate-500">
                Loading all registered devices for this user...
              </div>
            ) : (
              <div className="p-5 overflow-y-auto space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <p className="text-slate-700 font-medium">
                    Inspecting all devices, active sessions, and login history linked to this
                    account.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingAction({
                        kind: 'revoke_all_user',
                        targetId: userDevicesModal.userId,
                        label: `Revoke ALL active sessions across every device for ${userDevicesModal.userName || userDevicesModal.userId}?`,
                        reasonInput: '',
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Revoke All User Sessions
                  </button>
                </div>

                {userDevicesModal.devices.length === 0 ? (
                  <p className="text-center text-slate-500 py-6">
                    No devices registered for this user yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {userDevicesModal.devices.map((item) => (
                      <div
                        key={item.device.deviceId}
                        className="border border-slate-200 rounded-xl p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                              <DeviceCategoryIcon
                                category={item.device.deviceCategory}
                                formFactor={item.device.deviceType}
                                className="w-4 h-4"
                              />
                            </div>
                            <div>
                              <p className="font-bold text-slate-900">{item.device.deviceName}</p>
                              <p className="text-[10px] font-mono text-slate-500">
                                {item.device.deviceId}
                              </p>
                              <p className="text-[11px] text-slate-600 mt-0.5">
                                {item.device.deviceCategory} • {item.device.operatingSystem}{' '}
                                {item.device.osVersion} • {item.device.browser}{' '}
                                {item.device.browserVersion}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusBadge status={item.device.deviceStatus} />
                            <StatusBadge status={item.association.accountStatus} />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 pt-1 border-t border-slate-100">
                          <span>
                            First login: {formatDateTime(item.association.firstLoginAt)} • Last
                            login: {formatDateTime(item.association.lastLoginAt)} (
                            {item.association.totalLogins} total logins)
                          </span>
                          <span className="font-bold text-emerald-700">
                            {item.activeSessions.length} active session(s)
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
