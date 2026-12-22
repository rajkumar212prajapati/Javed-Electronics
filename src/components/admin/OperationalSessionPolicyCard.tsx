import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  fetchAdminOperationalSessionPolicy,
  updateAdminOperationalSessionPolicy,
  type OperationalSessionPolicyAdmin,
} from '../../services/operationalSessionService';
import { useStore } from '../../context/StoreContext';
import { ServerAdminSessionUnlockCard } from './ServerAdminSessionUnlockCard';

export const OperationalSessionPolicyCard: React.FC = () => {
  const { updateOperationalSessionPolicyLocal } = useStore();
  const [policy, setPolicy] = useState<OperationalSessionPolicyAdmin | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [needsUnlock, setNeedsUnlock] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const unlockRetryCountRef = useRef(0);

  const loadPolicy = useCallback(async (fromUnlock = false) => {
    setLoading(true);
    setFeedback(null);
    try {
      const data = await fetchAdminOperationalSessionPolicy();
      unlockRetryCountRef.current = 0;
      setPolicy(data);
      setNeedsUnlock(false);
      updateOperationalSessionPolicyLocal({
        mpinLockAfterMinutes: data.mpinLockAfterMinutes,
        mpinReturnGraceSeconds: data.mpinReturnGraceSeconds,
        sessionMaxHours: data.sessionMaxHours,
        enforceSingleDevice: data.enforceSingleDevice,
        requireMpinAfterSecondDeviceLogin: data.requireMpinAfterSecondDeviceLogin,
        updatedAt: data.updatedAt,
      });
    } catch (err: any) {
      if (err?.status === 401 && (!fromUnlock || unlockRetryCountRef.current < 1)) {
        if (fromUnlock) unlockRetryCountRef.current += 1;
        setNeedsUnlock(true);
      } else {
        setFeedback({ type: 'error', text: err?.message || 'Unable to load session policy.' });
      }
    } finally {
      setLoading(false);
    }
  }, [updateOperationalSessionPolicyLocal]);

  useEffect(() => {
    void loadPolicy(false);
  }, [loadPolicy]);

  const applyPatch = async (
    patch: Partial<{
      mpinLockAfterMinutes: number;
      mpinReturnGraceSeconds: number;
      sessionMaxHours: number;
      enforceSingleDevice: boolean;
      requireMpinAfterSecondDeviceLogin: boolean;
    }>
  ) => {
    if (!policy || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await updateAdminOperationalSessionPolicy(patch);
      setPolicy(updated);
      updateOperationalSessionPolicyLocal({
        mpinLockAfterMinutes: updated.mpinLockAfterMinutes,
        mpinReturnGraceSeconds: updated.mpinReturnGraceSeconds,
        sessionMaxHours: updated.sessionMaxHours,
        enforceSingleDevice: updated.enforceSingleDevice,
        requireMpinAfterSecondDeviceLogin: updated.requireMpinAfterSecondDeviceLogin,
        updatedAt: updated.updatedAt,
      });
      setFeedback({
        type: 'success',
        text:
          updated.persistenceMode === 'ephemeral'
            ? 'Updated for this server instance. Add Supabase credentials for permanent persistence.'
            : `Saved (${updated.persistenceMode}). Changes apply to operational logins immediately.`,
      });
    } catch (err: any) {
      if (err?.status === 401) {
        setNeedsUnlock(true);
      } else {
        setFeedback({ type: 'error', text: err?.message || 'Could not update session policy.' });
      }
    } finally {
      setSaving(false);
    }
  };

  if (needsUnlock) {
    return (
      <ServerAdminSessionUnlockCard
        title="Unlock Session & M-PIN Policy"
        description="Verify your Super Admin server session to adjust M-PIN lock timeouts and single-device enforcement."
        onUnlocked={() => void loadPolicy(true)}
      />
    );
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0F7652]" />
            <h3 className="text-sm font-bold text-slate-900">
              Operational Session, M-PIN & Single-Device Policy
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Returning within the allowed window asks for M-PIN instead of logging out. Logging in on a second device signs out the first device and prompts M-PIN.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadPolicy(false)}
          disabled={loading || saving}
          className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {policy?.persistenceMode === 'ephemeral' && (
        <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>
            Running in temporary server memory (Supabase service keys not configured). Changes may reset after a serverless restart.
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {loading && !policy ? (
        <div className="py-6 flex items-center justify-center text-xs text-slate-500 gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#0F7652]" />
          <span>Loading session policy...</span>
        </div>
      ) : policy ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="block rounded-lg border border-slate-200 p-3 space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>Idle M-PIN Lock</span>
              </span>
              <select
                value={policy.mpinLockAfterMinutes}
                disabled={saving}
                onChange={(e) => void applyPatch({ mpinLockAfterMinutes: Number(e.target.value) })}
                className="w-full h-8 px-2 rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:border-[#0F7652]"
              >
                <option value={1}>After 1 minute</option>
                <option value={2}>After 2 minutes</option>
                <option value={5}>After 5 minutes</option>
                <option value={10}>After 10 minutes</option>
                <option value={15}>After 15 minutes</option>
                <option value={30}>After 30 minutes</option>
                <option value={60}>After 1 hour</option>
              </select>
            </label>

            <label className="block rounded-lg border border-slate-200 p-3 space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>Return From Leave Grace</span>
              </span>
              <select
                value={policy.mpinReturnGraceSeconds}
                disabled={saving}
                onChange={(e) => void applyPatch({ mpinReturnGraceSeconds: Number(e.target.value) })}
                className="w-full h-8 px-2 rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:border-[#0F7652]"
              >
                <option value={0}>Ask M-PIN immediately</option>
                <option value={15}>After 15 seconds away</option>
                <option value={30}>After 30 seconds away</option>
                <option value={60}>After 1 minute away</option>
                <option value={300}>After 5 minutes away</option>
              </select>
            </label>

            <label className="block rounded-lg border border-slate-200 p-3 space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>Max Away Before Full Login</span>
              </span>
              <select
                value={policy.sessionMaxHours}
                disabled={saving}
                onChange={(e) => void applyPatch({ sessionMaxHours: Number(e.target.value) })}
                className="w-full h-8 px-2 rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:border-[#0F7652]"
              >
                <option value={1}>1 hour</option>
                <option value={4}>4 hours</option>
                <option value={8}>8 hours</option>
                <option value={12}>12 hours</option>
                <option value={24}>24 hours</option>
                <option value={48}>48 hours</option>
                <option value={72}>3 days (72 hours)</option>
                <option value={168}>7 days (168 hours)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Smartphone className="w-3.5 h-3.5 text-[#0F7652]" />
                  <span>Single-Device Login</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Logging in on a second device signs out the first device automatically.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={policy.enforceSingleDevice}
                disabled={saving}
                onClick={() => void applyPatch({ enforceSingleDevice: !policy.enforceSingleDevice })}
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 ${
                  policy.enforceSingleDevice ? 'bg-[#0F7652]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    policy.enforceSingleDevice ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0F7652]" />
                  <span>Ask M-PIN on 2nd Device</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Require M-PIN verification right after logging in on a new device.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={policy.requireMpinAfterSecondDeviceLogin}
                disabled={saving}
                onClick={() =>
                  void applyPatch({
                    requireMpinAfterSecondDeviceLogin: !policy.requireMpinAfterSecondDeviceLogin,
                  })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 ${
                  policy.requireMpinAfterSecondDeviceLogin ? 'bg-[#0F7652]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    policy.requireMpinAfterSecondDeviceLogin ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="text-[11px] text-slate-400">
            Last updated: {new Date(policy.updatedAt).toLocaleString()} by {policy.updatedBy} · Storage:{' '}
            {policy.persistenceMode}
          </div>
        </div>
      ) : null}
    </div>
  );
};
