import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import {
  DEFAULT_VERIFICATION_POLICY,
  fetchAdminVerificationPolicy,
  updateAdminVerificationPolicy,
  type VerificationPolicy,
} from '../../services/verificationPolicyService';
import { ServerAdminSessionUnlockCard } from './ServerAdminSessionUnlockCard';

export const VerificationPolicyCard: React.FC = () => {
  const { confirmAction } = useActionConfirmation();
  const [policy, setPolicy] = useState<VerificationPolicy>(DEFAULT_VERIFICATION_POLICY);
  const [loading, setLoading] = useState(false);
  const [savingKey, setSavingKey] = useState<'email' | 'mobile' | null>(null);
  const [needsServerUnlock, setNeedsServerUnlock] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const unlockRetryCountRef = useRef(0);

  const loadPolicy = useCallback(async (fromUnlock = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchAdminVerificationPolicy();
      setPolicy(data);
      setNeedsServerUnlock(false);
      unlockRetryCountRef.current = 0;
    } catch (err: any) {
      const status = Number(err?.status || 0);
      const msg = String(err?.message || '');
      if (status === 403) {
        setNeedsServerUnlock(false);
        setErrorMsg(msg || 'Your current server session does not have permission to view verification settings.');
      } else if (status === 401 || (!status && msg.toLowerCase().includes('authentication'))) {
        if (fromUnlock && unlockRetryCountRef.current >= 2) {
          setNeedsServerUnlock(false);
          setErrorMsg(msg || 'Server admin session could not be verified. Please refresh and sign in again.');
        } else {
          if (fromUnlock) unlockRetryCountRef.current += 1;
          setNeedsServerUnlock(true);
        }
      } else {
        setErrorMsg(msg || 'Failed to load verification policy settings.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPolicy(false);
  }, [loadPolicy]);

  const handleToggle = (channel: 'email' | 'mobile') => {
    if (needsServerUnlock) {
      setErrorMsg('Unlock the Server Admin Session above before changing verification toggles.');
      return;
    }
    const isEmail = channel === 'email';
    const currentValue = isEmail
      ? policy.requireEmailVerification
      : policy.requireMobileVerification;
    const nextValue = !currentValue;
    const channelLabel = isEmail ? 'Email Verification' : 'Mobile SMS OTP Verification';

    void confirmAction({
      action: `${nextValue ? 'RE-ENABLE' : 'TEMPORARILY BYPASS'} ${channelLabel} across customer & operational registration`,
      module: 'system_settings',
      targetId: isEmail ? 'require_email_verification' : 'require_mobile_verification',
      variant: nextValue ? 'default' : 'danger',
      onConfirm: async () => {
        setErrorMsg(null);
        setSuccessMsg(null);
        setSavingKey(channel);
        try {
          const updated = await updateAdminVerificationPolicy(
            isEmail
              ? { requireEmailVerification: nextValue }
              : { requireMobileVerification: nextValue }
          );
          setPolicy(updated);
          setSuccessMsg(
            updated.persistenceMode === 'ephemeral'
              ? `${channelLabel} is now ${nextValue ? 'ENABLED' : 'BYPASSED'} in temporary memory only. Connect Supabase on Vercel (SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY) so changes persist after refresh.`
              : `${channelLabel} is now ${nextValue ? 'ENABLED (required)' : 'BYPASSED (temporarily disabled)'} and saved.`
          );
          return {
            success: true,
            message: `${channelLabel} ${nextValue ? 'enabled' : 'bypassed'}.`,
          };
        } catch (err: any) {
          setErrorMsg(err?.message || 'Unable to update verification toggle.');
          throw err;
        } finally {
          setSavingKey(null);
        }
      },
    });
  };

  const anyBypassActive =
    !policy.requireEmailVerification || !policy.requireMobileVerification;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 mb-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0F7652]" />
            <span>Verification Bypass Controls (Email &amp; Mobile)</span>
          </h3>
          <p className="text-xs text-slate-500">
            Temporarily bypass email or mobile OTP verification during registration when needed.
            Changes take effect immediately and are recorded in the server audit log.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadPolicy(false)}
          disabled={loading}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {needsServerUnlock && (
        <ServerAdminSessionUnlockCard
          title="Verification Bypass Controls"
          onUnlocked={() => {
            setNeedsServerUnlock(false);
            void loadPolicy(true);
          }}
        />
      )}

      {policy.persistenceMode === 'ephemeral' && (
        <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 text-xs text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            <strong>Not permanently saved on this server.</strong> Your deployment is running in
            temporary serverless memory without a connected database, so toggling these switches
            resets to ON after a refresh or new server instance. Add{' '}
            <code className="font-mono text-[11px]">SUPABASE_URL</code> and{' '}
            <code className="font-mono text-[11px]">SUPABASE_SERVICE_ROLE_KEY</code> in your
            Vercel project settings and run the{' '}
            <code className="font-mono text-[11px]">verification_policy_settings</code> SQL
            migration to persist changes permanently.
          </span>
        </div>
      )}

      {anyBypassActive && (
        <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            <strong>Temporary bypass active.</strong> New registrations can skip{' '}
            {!policy.requireEmailVerification && !policy.requireMobileVerification
              ? 'both email and mobile verification'
              : !policy.requireEmailVerification
              ? 'email verification'
              : 'mobile SMS OTP verification'}
            . Re-enable verification once finished.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Email Verification Toggle */}
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-4 ${
            policy.requireEmailVerification
              ? 'border-slate-200 bg-slate-50/60'
              : 'border-amber-300 bg-amber-50/50'
          }`}
        >
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="text-xs font-semibold text-slate-900">
                Email Verification
              </span>
            </div>
            <p className="text-[11px] text-slate-600">
              {policy.requireEmailVerification
                ? 'Required — users must click the Firebase verification link.'
                : 'Bypassed — users can register with an email without verifying.'}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={policy.requireEmailVerification}
            disabled={savingKey === 'email' || loading}
            onClick={() => handleToggle('email')}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
              policy.requireEmailVerification ? 'bg-[#0F7652]' : 'bg-amber-500'
            }`}
            title={
              policy.requireEmailVerification
                ? 'Click to temporarily bypass email verification'
                : 'Click to re-enable email verification'
            }
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                policy.requireEmailVerification ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Mobile Verification Toggle */}
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-4 ${
            policy.requireMobileVerification
              ? 'border-slate-200 bg-slate-50/60'
              : 'border-amber-300 bg-amber-50/50'
          }`}
        >
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="text-xs font-semibold text-slate-900">
                Mobile SMS OTP Verification
              </span>
            </div>
            <p className="text-[11px] text-slate-600">
              {policy.requireMobileVerification
                ? 'Required — users must verify their mobile number via SMS OTP.'
                : 'Bypassed — users can register with a mobile number without OTP.'}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={policy.requireMobileVerification}
            disabled={savingKey === 'mobile' || loading}
            onClick={() => handleToggle('mobile')}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
              policy.requireMobileVerification ? 'bg-[#0F7652]' : 'bg-amber-500'
            }`}
            title={
              policy.requireMobileVerification
                ? 'Click to temporarily bypass mobile verification'
                : 'Click to re-enable mobile verification'
            }
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                policy.requireMobileVerification ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {policy.updatedAt && (
        <div className="text-[11px] text-slate-400">
          Last updated: {new Date(policy.updatedAt).toLocaleString()}
          {policy.updatedBy ? ` by ${policy.updatedBy}` : ''}
          {policy.persistenceMode === 'supabase'
            ? ' · Saved in Supabase'
            : policy.persistenceMode === 'disk'
            ? ' · Saved on server disk'
            : policy.persistenceMode === 'ephemeral'
            ? ' · Temporary memory only (not persistent)'
            : ''}
        </div>
      )}
    </div>
  );
};
