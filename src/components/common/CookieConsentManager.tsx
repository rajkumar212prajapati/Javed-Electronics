import React, { useEffect, useState, useCallback } from 'react';
import { useStore } from '../../context/StoreContext';
import {
  fetchSavedCookiePreference,
  saveCookiePreferenceApi,
} from '../../services/complianceService';
import type { CookieCategory, CookieConsentAction, CookiePreferencesRecord } from '../../types/compliance';

const VISITOR_ID_KEY = 'je_cookie_visitor_id';
const COOKIE_PREFS_KEY = 'je_cookie_preferences_v1';
const COOKIE_POLICY_VERSION = '1.0';

export interface LocalCookieConsentState {
  visitorId: string;
  essential: true;
  analytics: boolean;
  functional: boolean;
  marketing: boolean;
  consentAction: CookieConsentAction;
  policyVersion: string;
  updatedAt: string;
}

function getOrCreateVisitorId(): string {
  if (typeof window === 'undefined') return 'ssr-visitor';
  try {
    const existing = window.localStorage.getItem(VISITOR_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `vis-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VISITOR_ID_KEY, generated);
    return generated;
  } catch {
    return `vis-${Date.now()}`;
  }
}

export function getCookieConsentPreferences(): LocalCookieConsentState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(COOKIE_PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalCookieConsentState;
    if (parsed && typeof parsed.analytics === 'boolean') {
      return { ...parsed, essential: true };
    }
    return null;
  } catch {
    return null;
  }
}

export function hasCookieCategoryConsent(category: CookieCategory): boolean {
  if (category === 'essential') return true;
  const prefs = getCookieConsentPreferences();
  if (!prefs) return false;
  return Boolean(prefs[category]);
}

function persistLocalPrefs(state: LocalCookieConsentState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COOKIE_PREFS_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent('cookie-preferences-updated', { detail: state }));
  } catch {
    // Ignore storage quota errors
  }
}

function clearLocalPrefs() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(COOKIE_PREFS_KEY);
    window.dispatchEvent(new CustomEvent('cookie-preferences-updated', { detail: null }));
  } catch {
    // Ignore storage errors
  }
}

export const CookieConsentManager: React.FC = () => {
  const { currentUser, isAuthenticated, isOperationalView, currentRole, openPolicyModal, activeModal } =
    useStore();
  const [showPrompt, setShowPrompt] = useState(false);
  const [rejected, setRejected] = useState(false);

  const isDashboardView = isOperationalView && isAuthenticated && currentRole !== 'customer';

  const hydrateFromRecord = useCallback((record: CookiePreferencesRecord) => {
    if (record.consentAction !== 'accept_all') return;
    const next: LocalCookieConsentState = {
      visitorId: record.visitorId,
      essential: true,
      analytics: record.analytics,
      functional: record.functional,
      marketing: record.marketing,
      consentAction: record.consentAction,
      policyVersion: record.policyVersion || COOKIE_POLICY_VERSION,
      updatedAt: record.updatedAt,
    };
    persistLocalPrefs(next);
    setShowPrompt(false);
    setRejected(false);
  }, []);

  useEffect(() => {
    const visitorId = getOrCreateVisitorId();
    const local = getCookieConsentPreferences();
    if (local && local.consentAction === 'accept_all') {
      setShowPrompt(false);
    } else {
      setShowPrompt(true);
    }

    void fetchSavedCookiePreference({
      visitorId,
      userId: isAuthenticated && currentUser?.id ? currentUser.id : undefined,
    })
      .then((serverRecord) => {
        if (serverRecord && serverRecord.consentAction === 'accept_all') {
          hydrateFromRecord(serverRecord);
        }
      })
      .catch(() => {
        // Keep local preference state
      });
  }, [isAuthenticated, currentUser?.id, hydrateFromRecord]);

  useEffect(() => {
    const handleOpenPreferences = () => {
      setRejected(false);
      setShowPrompt(true);
    };
    window.addEventListener('open-cookie-preferences', handleOpenPreferences);
    return () => window.removeEventListener('open-cookie-preferences', handleOpenPreferences);
  }, []);

  const handleAccept = () => {
    const visitorId = getOrCreateVisitorId();
    const accepted: LocalCookieConsentState = {
      visitorId,
      essential: true,
      analytics: true,
      functional: true,
      marketing: true,
      consentAction: 'accept_all',
      policyVersion: COOKIE_POLICY_VERSION,
      updatedAt: new Date().toISOString(),
    };
    persistLocalPrefs(accepted);
    setShowPrompt(false);
    setRejected(false);

    void saveCookiePreferenceApi({
      visitorId,
      userId: isAuthenticated && currentUser?.id ? currentUser.id : null,
      analytics: true,
      functional: true,
      marketing: true,
      consentAction: 'accept_all',
      policyVersion: COOKIE_POLICY_VERSION,
    }).catch(() => {
      // Local acceptance stays saved even if offline
    });
  };

  const handleReject = () => {
    clearLocalPrefs();
    setShowPrompt(false);
    setRejected(true);
    if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back();
    }
  };

  if (rejected) {
    return (
      <div
        className="fixed inset-0 z-[9999] bg-white no-print"
        aria-hidden="true"
      />
    );
  }

  if (!showPrompt || isDashboardView || activeModal === 'policy') {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Terms and cookies agreement"
      className="fixed inset-0 z-[60] bg-slate-900/40 flex items-center justify-center p-4 no-print"
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-lg w-full max-w-sm p-5 text-center space-y-4">
        <p className="text-sm font-medium text-slate-900 leading-relaxed">
          Do you agree to our{' '}
          <button
            type="button"
            onClick={() => openPolicyModal('terms')}
            className="underline text-slate-900 hover:text-slate-600 cursor-pointer"
          >
            T&amp;C
          </button>{' '}
          and{' '}
          <button
            type="button"
            onClick={() => openPolicyModal('cookie')}
            className="underline text-slate-900 hover:text-slate-600 cursor-pointer"
          >
            Cookies
          </button>
          ?
        </p>

        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleReject}
            className="min-w-[96px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors cursor-pointer"
          >
            No
          </button>
          <button
            type="button"
            onClick={handleAccept}
            className="min-w-[96px] px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Yes
          </button>
        </div>
      </div>
    </div>
  );
};
