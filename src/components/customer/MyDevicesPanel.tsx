import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Laptop,
  LogOut,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  X,
} from 'lucide-react';
import {
  fetchMyDevices,
  registerDeviceLoginSession,
  removeMyDeviceAssociation,
  revokeAllMyOtherSessions,
  revokeMyDeviceSession,
} from '../../services/deviceService';
import type { DeviceCategory, UserDeviceSummaryView } from '../../types/device';
import {
  detectCurrentDevice,
  getStoredDeviceSessionToken,
  setStoredDeviceSession,
} from '../../utils/deviceDetection';

interface MyDevicesPanelProps {
  userId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  onForceLocalLogout?: () => void;
  onToast?: (text: string, type?: 'success' | 'error') => void;
}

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

function DeviceIcon({
  category,
  formFactor,
}: {
  category: DeviceCategory;
  formFactor: string;
}) {
  if (formFactor === 'Tablet' || category === 'iPad') {
    return <Tablet className="w-5 h-5" />;
  }
  if (formFactor === 'Mobile' || category === 'iPhone' || category === 'Android') {
    return <Smartphone className="w-5 h-5" />;
  }
  if (category === 'macOS' || category === 'ChromeOS') {
    return <Laptop className="w-5 h-5" />;
  }
  return <Monitor className="w-5 h-5" />;
}

export const MyDevicesPanel: React.FC<MyDevicesPanelProps> = ({
  userId,
  userName,
  userEmail,
  userRole,
  onForceLocalLogout,
  onToast,
}) => {
  const [devices, setDevices] = useState<UserDeviceSummaryView[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    kind: 'revoke_others' | 'remove_device' | 'revoke_session';
    label: string;
    targetId?: string;
    isCurrentSession?: boolean;
  } | null>(null);

  const [currentDeviceInfo] = useState(() => detectCurrentDevice());
  const [copiedDeviceId, setCopiedDeviceId] = useState(false);

  const handleCopyDeviceId = () => {
    try {
      void navigator.clipboard?.writeText(currentDeviceInfo.deviceId);
      setCopiedDeviceId(true);
      window.setTimeout(() => setCopiedDeviceId(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const loadDevices = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      // Ensure this authenticated browser has an active server device session token
      if (!getStoredDeviceSessionToken()) {
        await registerDeviceLoginSession({
          userId,
          userName,
          userEmail,
          userRole,
          eventKind: 'login',
        });
      }
      let res;
      try {
        res = await fetchMyDevices(userId);
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : '';
        if (/401|authentication required|expired|missing/i.test(msg)) {
          setStoredDeviceSession(null, null);
          await registerDeviceLoginSession({
            userId,
            userName,
            userEmail,
            userRole,
            eventKind: 'login',
          });
          res = await fetchMyDevices(userId);
        } else {
          throw firstErr;
        }
      }
      setDevices(res.devices);
      setCurrentSessionId(res.currentSessionId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load your registered devices right now.'
      );
    } finally {
      setLoading(false);
    }
  }, [userId, userName, userEmail, userRole]);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  const executeConfirmedAction = async () => {
    if (!confirmState) return;
    setBusyKey(confirmState.kind);
    setErrorMsg(null);
    try {
      if (confirmState.kind === 'revoke_others') {
        const res = await revokeAllMyOtherSessions({ userId });
        onToast?.(
          res.revokedCount > 0
            ? `Signed out ${res.revokedCount} active session(s) on other devices.`
            : 'No other active device sessions were found.',
          'success'
        );
      } else if (confirmState.kind === 'revoke_session' && confirmState.targetId) {
        await revokeMyDeviceSession({ userId, sessionId: confirmState.targetId });
        if (confirmState.isCurrentSession) {
          onToast?.('Signed out of your current device session.', 'success');
          onForceLocalLogout?.();
          return;
        }
        onToast?.('Device session signed out remotely.', 'success');
      } else if (confirmState.kind === 'remove_device' && confirmState.targetId) {
        const removingCurrent = devices.some(
          (d) => d.device.deviceId === confirmState.targetId && d.isCurrentDevice
        );
        await removeMyDeviceAssociation({ userId, deviceId: confirmState.targetId });
        onToast?.('Device removed from your account.', 'success');
        if (removingCurrent) {
          onForceLocalLogout?.();
          return;
        }
      }
      setConfirmState(null);
      await loadDevices();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete device security action.';
      setErrorMsg(msg);
      onToast?.(msg, 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const totalActiveSessions = devices.reduce((sum, item) => sum + item.activeSessions.length, 0);
  const hasOtherActiveSessions = devices.some((item) =>
    item.activeSessions.some((s) => s.sessionId !== currentSessionId)
  );

  return (
    <div className="space-y-4">
      {/* Security Summary Header */}
      <div className="bg-white text-slate-900 rounded-xl p-4 sm:p-5 border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200/80 text-[#0F7652] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900">My Registered Devices</h3>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasOtherActiveSessions && (
            <button
              type="button"
              onClick={() =>
                setConfirmState({
                  kind: 'revoke_others',
                  label:
                    'Sign out all active sessions on your other devices? Your current device will stay signed in.',
                })
              }
              className="px-3 py-2 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out Other Devices
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadDevices()}
            disabled={loading}
            className="px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer border border-slate-200 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Live Detected Current Device ID */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="min-w-0 space-y-0.5">
          <div className="font-semibold text-slate-900">
            This Device: {currentDeviceInfo.operatingSystem} {currentDeviceInfo.osVersion} · {currentDeviceInfo.browser} {currentDeviceInfo.browserVersion} ({currentDeviceInfo.deviceType})
          </div>
          <div className="font-mono text-[11px] text-slate-600 break-all">
            Device ID: {currentDeviceInfo.deviceId}
          </div>
        </div>
        <button
          type="button"
          onClick={handleCopyDeviceId}
          className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          {copiedDeviceId ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copiedDeviceId ? 'Copied' : 'Copy ID'}</span>
        </button>
      </div>

      {/* Inline Confirmation Card (zero window.confirm) */}
      {confirmState && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <p className="text-xs font-semibold text-amber-950">{confirmState.label}</p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmState(null)}
              className="text-amber-800 hover:text-amber-950 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmState(null)}
              disabled={busyKey !== null}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void executeConfirmedAction()}
              disabled={busyKey !== null}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {busyKey ? 'Updating...' : 'Confirm'}
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Quick Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <p className="text-[10px] font-bold uppercase text-slate-500">Registered Devices</p>
          <p className="text-xl font-black text-slate-900 mt-0.5">{devices.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <p className="text-[10px] font-bold uppercase text-slate-500">Active Sessions</p>
          <p className="text-xl font-black text-emerald-700 mt-0.5">{totalActiveSessions}</p>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-white border border-slate-200 rounded-xl p-3.5">
          <p className="text-[10px] font-bold uppercase text-slate-500">Privacy Standard</p>
          <p className="text-xs font-bold text-slate-800 mt-1">
            Random Installation UUID · Zero Fingerprinting
          </p>
        </div>
      </div>

      {/* Devices List */}
      {loading && devices.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
          Loading your registered devices...
        </div>
      ) : devices.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
          No registered devices found for your account yet.
        </div>
      ) : (
        <div className="space-y-3">
          {devices.map((item) => {
            const d = item.device;
            return (
              <div
                key={d.deviceId}
                className={`bg-white rounded-2xl border p-4 space-y-3 ${
                  item.isCurrentDevice
                    ? 'border-emerald-300 ring-1 ring-emerald-200'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        item.isCurrentDevice
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      <DeviceIcon category={d.deviceCategory} formFactor={d.deviceType} />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-extrabold text-slate-900">{d.deviceName}</h4>
                        {item.isCurrentDevice && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
                            <CheckCircle2 className="w-3 h-3" />
                            Current Device
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                          {d.deviceType}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {d.operatingSystem} {d.osVersion !== 'Unknown' ? d.osVersion : ''} ·{' '}
                        {d.browser} {d.browserVersion !== 'Unknown' ? d.browserVersion : ''}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 mt-1">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          Last active: {formatDateTime(d.lastSeenAt)}
                        </span>
                        <span>First login: {formatDateTime(item.association.firstLoginAt)}</span>
                        <span>{item.association.totalLogins} login(s)</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          kind: 'remove_device',
                          targetId: d.deviceId,
                          label: item.isCurrentDevice
                            ? 'Remove this current device from your account? This will also sign you out right now.'
                            : `Remove "${d.deviceName}" from your account and sign out all active sessions on it?`,
                        })
                      }
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 hover:border-rose-300 hover:bg-rose-50 text-slate-600 hover:text-rose-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove Device
                    </button>
                  </div>
                </div>

                {/* Active Sessions on this Device */}
                {item.activeSessions.length > 0 && (
                  <div className="pt-2.5 border-t border-slate-100 space-y-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Active Sessions ({item.activeSessions.length})
                    </p>
                    <div className="space-y-1.5">
                      {item.activeSessions.map((sess) => {
                        const isThisSession = sess.sessionId === currentSessionId;
                        return (
                          <div
                            key={sess.sessionId}
                            className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-semibold text-slate-800">
                                Signed in {formatDateTime(sess.loginAt)}
                              </span>
                              <span className="text-slate-500 ml-2 text-[11px]">
                                Last activity: {formatDateTime(sess.lastActivityAt)}
                              </span>
                              {isThisSession && (
                                <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                  This Session
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  kind: 'revoke_session',
                                  targetId: sess.sessionId,
                                  isCurrentSession: isThisSession,
                                  label: isThisSession
                                    ? 'Sign out of your current session?'
                                    : `Remotely sign out this session on "${d.deviceName}"?`,
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <LogOut className="w-3 h-3" />
                              Sign Out
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
