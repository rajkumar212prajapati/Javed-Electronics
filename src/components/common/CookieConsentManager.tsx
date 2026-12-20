import React, { useEffect, useState, useCallback } from 'react';
import { Cookie, ShieldCheck, SlidersHorizontal, X, Check, ExternalLink } from 'lucide-react';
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

export const CookieConsentManager: React.FC = () => {
  const { currentUser, isAuthenticated, isOperationalView, currentRole, openPolicyModal } = useStore();
  const [savedPrefs, setSavedPrefs] = useState<LocalCookieConsentState | null>(() =>
    getCookieConsentPreferences()
  );
  const [showBanner, setShowBanner] = useState(false);
  const [showCustomizeModal, setShowCustomizeModal] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);
  const [functionalEnabled, setFunctionalEnabled] = useState(false);
  const [marketingEnabled, setMarketingEnabled] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const isDashboardView = isOperationalView && isAuthenticated && currentRole !== 'customer';

  const hydrateFromRecord = useCallback((record: CookiePreferencesRecord) => {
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
    setSavedPrefs(next);
    setAnalyticsEnabled(next.analytics);
    setFunctionalEnabled(next.functional);
    setMarketingEnabled(next.marketing);
    persistLocalPrefs(next);
    setShowBanner(false);
  }, []);

  useEffect(() => {
    const visitorId = getOrCreateVisitorId();
    const local = getCookieConsentPreferences();
    if (local) {
      setSavedPrefs(local);
      setAnalyticsEnabled(local.analytics);
      setFunctionalEnabled(local.functional);
      setMarketingEnabled(local.marketing);
      setShowBanner(false);
    } else {
      setShowBanner(true);
    }

    // Sync with server record if available
    void fetchSavedCookiePreference({
      visitorId,
      userId: isAuthenticated && currentUser?.id ? currentUser.id : undefined,
    })
      .then((serverRecord) => {
        if (serverRecord) {
          hydrateFromRecord(serverRecord);
        }
      })
      .catch(() => {
        // Keep local preference state cleanly
      });
  }, [isAuthenticated, currentUser?.id, hydrateFromRecord]);

  useEffect(() => {
    const handleOpenPreferences = () => {
      const current = getCookieConsentPreferences();
      setAnalyticsEnabled(Boolean(current?.analytics));
      setFunctionalEnabled(Boolean(current?.functional));
      setMarketingEnabled(Boolean(current?.marketing));
      setSaveNotice(null);
      setShowCustomizeModal(true);
    };
    window.addEventListener('open-cookie-preferences', handleOpenPreferences);
    return () => window.removeEventListener('open-cookie-preferences', handleOpenPreferences);
  }, []);

  const commitPreferences = async (
    action: CookieConsentAction,
    opts: { analytics: boolean; functional: boolean; marketing: boolean }
  ) => {
    const visitorId = getOrCreateVisitorId();
    setIsSaving(true);
    setSaveNotice(null);
    const optimistic: LocalCookieConsentState = {
      visitorId,
      essential: true,
      analytics: opts.analytics,
      functional: opts.functional,
      marketing: opts.marketing,
      consentAction: action,
      policyVersion: COOKIE_POLICY_VERSION,
      updatedAt: new Date().toISOString(),
    };
    persistLocalPrefs(optimistic);
    setSavedPrefs(optimistic);
    setAnalyticsEnabled(opts.analytics);
    setFunctionalEnabled(opts.functional);
    setMarketingEnabled(opts.marketing);

    try {
      const saved = await saveCookiePreferenceApi({
        visitorId,
        userId: isAuthenticated && currentUser?.id ? currentUser.id : null,
        analytics: opts.analytics,
        functional: opts.functional,
        marketing: opts.marketing,
        consentAction: action,
        policyVersion: COOKIE_POLICY_VERSION,
      });
      hydrateFromRecord(saved);
    } catch {
      // Local preference remains persisted even if network is offline
    } finally {
      setIsSaving(false);
      setShowBanner(false);
      setShowCustomizeModal(false);
    }
  };

  return (
    <>
      {/* Cookie Consent Bottom Banner (Storefront only when no decision saved yet) */}
      {showBanner && !isDashboardView && !showCustomizeModal && (
        <div
          role="dialog"
          aria-label="Cookie and privacy preferences"
          className="fixed bottom-16 md:bottom-4 left-3 right-3 md:left-6 md:right-6 z-40 max-w-5xl mx-auto bg-slate-950 text-white rounded-2xl border border-slate-700/90 shadow-2xl p-4 sm:p-5 no-print"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/30 text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                <Cookie className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h3 className="text-xs sm:text-sm font-extrabold text-white">
                  We Respect Your Privacy &amp; Cookie Choices
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
                  We use essential storage to keep your cart, login session, and checkout security
                  working. Non-essential analytics, map/functional, and marketing cookies remain
                  disabled unless you opt in. Read our{' '}
                  <button
                    type="button"
                    onClick={() => openPolicyModal('cookie')}
                    className="underline text-amber-300 hover:text-amber-200 font-bold cursor-pointer"
                  >
                    Cookie Policy
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={() => openPolicyModal('privacy')}
                    className="underline text-amber-300 hover:text-amber-200 font-bold cursor-pointer"
                  >
                    Privacy and Policy
                  </button>
                  .
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isSaving}
                onClick={() =>
                  void commitPreferences('reject_non_essential', {
                    analytics: false,
                    functional: false,
                    marketing: false,
                  })
                }
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Reject Non-Essential
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setShowCustomizeModal(true)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Customize</span>
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() =>
                  void commitPreferences('accept_all', {
                    analytics: true,
                    functional: true,
                    marketing: true,
                  })
                }
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition-colors cursor-pointer"
              >
                Accept All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customize Cookie Preferences Modal */}
      {showCustomizeModal && (
        <div className="fixed inset-0 z-[65] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 no-print">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-white border-b border-slate-200 text-slate-900 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#0F7652] shrink-0" />
                <div>
                  <h3 className="text-sm sm:text-base font-semibold text-slate-900">Cookie &amp; Storage Preferences</h3>
                  <p className="text-xs text-slate-500">
                    Policy Version v{COOKIE_POLICY_VERSION} · DPDP Act, 2023 Consent Control
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomizeModal(false)}
                className="p-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-900 border border-slate-200 cursor-pointer transition-colors"
                aria-label="Close cookie preferences"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3.5 flex-1">
              <p className="text-xs text-slate-600 leading-relaxed">
                Choose which categories of optional cookies and browser storage you allow on Javed
                Electronics. You can change or withdraw optional consent at any time.
              </p>

              {/* Essential */}
              <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-900">
                      Essential / Strictly Necessary
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                      Always Active
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Required for authentication, device session security, shopping cart persistence,
                    checkout totals, and saving your cookie consent choice.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={true}
                  disabled
                  aria-label="Essential cookies always active"
                  className="mt-1 w-4 h-4 accent-emerald-600 cursor-not-allowed"
                />
              </div>

              {/* Functional */}
              <label className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 flex items-start justify-between gap-3 cursor-pointer">
                <div className="space-y-1">
                  <span className="text-xs font-extrabold text-slate-900 block">
                    Functional (Maps &amp; Saved Convenience)
                  </span>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Enables interactive Mappls delivery pin-drop maps, recently viewed preferences,
                    and optional storefront convenience tools.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={functionalEnabled}
                  onChange={(e) => setFunctionalEnabled(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-blue-600 cursor-pointer"
                />
              </label>

              {/* Analytics */}
              <label className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 flex items-start justify-between gap-3 cursor-pointer">
                <div className="space-y-1">
                  <span className="text-xs font-extrabold text-slate-900 block">
                    Analytics &amp; Performance
                  </span>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Helps us understand storefront performance and page load reliability without
                    selling personal data to third parties.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={analyticsEnabled}
                  onChange={(e) => setAnalyticsEnabled(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-blue-600 cursor-pointer"
                />
              </label>

              {/* Marketing */}
              <label className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 flex items-start justify-between gap-3 cursor-pointer">
                <div className="space-y-1">
                  <span className="text-xs font-extrabold text-slate-900 block">
                    Marketing &amp; Promotional Offers
                  </span>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Optional campaign tracking and promotional alerts. Disabled by default unless
                    you explicitly opt in.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={marketingEnabled}
                  onChange={(e) => setMarketingEnabled(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-blue-600 cursor-pointer"
                />
              </label>

              {savedPrefs && (
                <div className="text-[11px] text-slate-500 bg-slate-100 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Last saved:{' '}
                    <strong className="text-slate-700">
                      {new Date(savedPrefs.updatedAt).toLocaleString('en-IN')}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCustomizeModal(false);
                      openPolicyModal('cookie');
                    }}
                    className="text-blue-700 hover:underline font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Read Full Cookie Policy</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              )}

              {saveNotice && (
                <p className="text-xs text-emerald-700 font-semibold">{saveNotice}</p>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() =>
                  void commitPreferences('reject_non_essential', {
                    analytics: false,
                    functional: false,
                    marketing: false,
                  })
                }
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
              >
                Reject Non-Essential
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() =>
                    void commitPreferences('customize', {
                      analytics: analyticsEnabled,
                      functional: functionalEnabled,
                      marketing: marketingEnabled,
                    })
                  }
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save Preferences</span>
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() =>
                    void commitPreferences('accept_all', {
                      analytics: true,
                      functional: true,
                      marketing: true,
                    })
                  }
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  Accept All
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
