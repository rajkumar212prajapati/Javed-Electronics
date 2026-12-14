import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, KeyRound, Lock, ShieldCheck, Unlock } from 'lucide-react';
import {
  claimOrLoginAdminServer,
  fetchAdminServerAuthStatus,
  getAdminServerToken,
  tryUnlockAdminWithActiveSession,
} from '../../utils/adminServerAuth';

interface ServerAdminSessionUnlockCardProps {
  onUnlocked: () => void;
  title?: string;
  description?: string;
}

/**
 * Inline Server Admin Session Unlock / First-Run Setup Card.
 * Resolves "Authentication required. Valid server Bearer token missing or expired."
 * right inside protected Admin workspaces without redirecting to another tab.
 */
export const ServerAdminSessionUnlockCard: React.FC<ServerAdminSessionUnlockCardProps> = ({
  onUnlocked,
  title = 'Unlock Server Admin Session',
  description = 'Protected backend compliance and security APIs require an active in-memory server Bearer session. Enter your server admin passcode below to unlock this workspace.',
}) => {
  const [authMode, setAuthMode] = useState<'env_configured' | 'claimed' | 'unclaimed'>('claimed');
  const [superAdminFallback, setSuperAdminFallback] = useState<boolean>(false);
  const [authenticated, setAuthenticated] = useState<boolean>(() => Boolean(getAdminServerToken()));
  const [passcode, setPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);
  const onUnlockedRef = useRef(onUnlocked);
  onUnlockedRef.current = onUnlocked;

  useEffect(() => {
    let active = true;
    fetchAdminServerAuthStatus()
      .then(async (st) => {
        if (!active) return;
        setAuthMode(st.mode);
        setSuperAdminFallback(st.superAdminFallbackAvailable);
        if (st.authenticated) {
          if (!getAdminServerToken()) {
            await tryUnlockAdminWithActiveSession();
          }
          if (!active) return;
          setAuthenticated(true);
          onUnlockedRef.current();
          return;
        }
        // Attempt seamless unlock if caller already holds a verified Supabase Super Admin session
        const autoRes = await tryUnlockAdminWithActiveSession();
        if (!active) return;
        if (autoRes.ok) {
          setAuthenticated(true);
          onUnlockedRef.current();
        }
      })
      .catch(() => {
        // Keep defaults if offline
      });
    return () => {
      active = false;
    };
  }, []);

  if (authenticated) return null;

  // Only show First-Run Setup when no env passcode, no claimed hash, AND no Super Admin fallback is available
  const isFirstRun = authMode === 'unclaimed' && !superAdminFallback;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = passcode.trim();
    if (!trimmed) {
      setStatusError(
        isFirstRun
          ? 'Create a strong server admin passcode (minimum 8 characters).'
          : 'Enter your server admin passcode (or Super Admin password if ADMIN_API_PASSCODE is unset).'
      );
      return;
    }
    if (isFirstRun && trimmed.length < 8) {
      setStatusError('First-run server admin passcode must be at least 8 characters.');
      return;
    }

    setBusy(true);
    setStatusError(null);
    setStatusSuccess(null);
    try {
      const result = await claimOrLoginAdminServer(isFirstRun ? 'claim' : 'login', trimmed);
      if (result.ok) {
        setAuthenticated(true);
        setPasscode('');
        setStatusSuccess(result.message);
        onUnlocked();
      } else {
        if (result.status === 409 && isFirstRun) {
          setAuthMode(result.mode || 'env_configured');
        }
        setStatusError(result.message);
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to reach admin auth server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-amber-50/90 border border-amber-300 rounded-xl p-4 sm:p-5 space-y-3 shadow-xs">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0 mt-0.5">
          <Lock className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-extrabold text-amber-950">{title}</h4>
            <span className="px-2 py-0.5 rounded bg-white border border-amber-300 text-[10px] font-bold text-amber-900 uppercase">
              {isFirstRun ? 'First-Run Setup' : 'Server Session Locked'}
            </span>
          </div>
          <p className="text-xs text-amber-900/90 mt-1 leading-relaxed">{description}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="relative flex-1">
          <KeyRound className="w-4 h-4 text-amber-700 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="password"
            value={passcode}
            onChange={(e) => {
              setPasscode(e.target.value);
              setStatusError(null);
            }}
            placeholder={
              isFirstRun
                ? 'Create server admin passcode (min 8 characters)...'
                : superAdminFallback
                  ? 'Enter ADMIN_API_PASSCODE or Super Admin password...'
                  : 'Enter server admin passcode...'
            }
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-amber-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-600"
            autoComplete="current-password"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Unlock className="w-3.5 h-3.5 text-emerald-400" />
          <span>{busy ? 'Verifying...' : isFirstRun ? 'Set Passcode & Unlock' : 'Unlock Server Session'}</span>
        </button>
      </form>

      {statusError && (
        <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
          {statusError}
        </div>
      )}
      {statusSuccess && (
        <div className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{statusSuccess}</span>
        </div>
      )}

      <div className="text-[11px] text-amber-900/80 flex items-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-amber-700 shrink-0" />
        <span>
          Server Bearer tokens are stored strictly in browser memory (never in localStorage) and expire automatically after 8 hours or page reload.
        </span>
      </div>
    </div>
  );
};
