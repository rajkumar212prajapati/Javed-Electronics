import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, KeyRound, Lock, Unlock } from 'lucide-react';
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
  skipAutoUnlockOnMount?: boolean;
}

/**
 * Inline Server Admin Session Unlock / First-Run Setup Card.
 * Resolves "Authentication required. Valid server Bearer token missing or expired."
 * right inside protected Admin workspaces without redirecting to another tab.
 */
export const ServerAdminSessionUnlockCard: React.FC<ServerAdminSessionUnlockCardProps> = ({
  onUnlocked,
  title = 'Server Session',
  description,
  skipAutoUnlockOnMount = false,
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
        if (skipAutoUnlockOnMount) return;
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
  }, [skipAutoUnlockOnMount]);

  if (authenticated) return null;

  const isFirstRun = authMode === 'unclaimed' && !superAdminFallback;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = passcode.trim();
    if (!trimmed) {
      setStatusError(isFirstRun ? 'Enter a passcode (minimum 8 characters).' : 'Enter your passcode.');
      return;
    }
    if (isFirstRun && trimmed.length < 8) {
      setStatusError('Passcode must be at least 8 characters.');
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
    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
      <div className="flex items-center gap-2.5">
        <Lock className="w-4 h-4 text-slate-600 shrink-0" />
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
          {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="relative flex-1">
          <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="password"
            value={passcode}
            onChange={(e) => {
              setPasscode(e.target.value);
              setStatusError(null);
            }}
            placeholder={isFirstRun ? 'Set passcode (min 8 characters)' : 'Enter passcode'}
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
            autoComplete="current-password"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Unlock className="w-3.5 h-3.5" />
          <span>{busy ? 'Verifying...' : isFirstRun ? 'Set Passcode & Unlock' : 'Unlock'}</span>
        </button>
      </form>

      {statusError && (
        <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
          {statusError}
        </div>
      )}
      {statusSuccess && (
        <div className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{statusSuccess}</span>
        </div>
      )}
    </div>
  );
};
