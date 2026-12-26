import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  FileText,
  LogOut,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { PublishedLegalDocumentView } from '../../types/legal';
import {
  fetchUserLegalConsentStatus,
  submitUserLegalConsent,
} from '../../services/legalService';
import { LegalDocumentRenderer } from './LegalDocumentRenderer';

/**
 * Blocking Mandatory Legal Consent & Re-Acceptance Gate.
 * - Triggers automatically for signed-in users who have not accepted the latest active
 *   published mandatory Terms & Conditions / Privacy Policy versions.
 * - Non-mandatory document updates never trigger this modal.
 */
export const LegalConsentGateModal: React.FC = () => {
  const { isAuthenticated, currentUser, logoutUser } = useStore();

  const [missingDocs, setMissingDocs] = useState<PublishedLegalDocumentView[]>([]);
  const [checked, setChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [readingDoc, setReadingDoc] = useState<PublishedLegalDocumentView | null>(null);

  const checkConsent = useCallback(async () => {
    if (!isAuthenticated || !currentUser?.id || currentUser.id === 'guest') {
      setMissingDocs([]);
      return;
    }
    // Never lock out Super Admin from opening Legal Compliance Settings to manage documents
    if (currentUser.role === 'super_admin') {
      setMissingDocs([]);
      return;
    }

    try {
      const status = await fetchUserLegalConsentStatus({
        userId: currentUser.id,
        role: currentUser.role || 'customer',
      });
      if (!status.compliant && status.missingDocuments.length > 0) {
        setMissingDocs(status.missingDocuments);
        setChecked(false);
        setErrorMsg(null);
      } else {
        setMissingDocs([]);
        setReadingDoc(null);
        setErrorMsg(null);
      }
    } catch {
      // Do not falsely lock UI if network temporarily blips; backend enforces on protected actions
    }
  }, [isAuthenticated, currentUser?.id, currentUser?.role]);

  useEffect(() => {
    if (!isAuthenticated || !currentUser?.id || currentUser.id === 'guest') {
      setMissingDocs([]);
      return;
    }
    // Slight delay lets newly registered accounts finish submitting their consent first
    const timer = window.setTimeout(() => {
      void checkConsent();
    }, 650);
    const onConsentUpdated = () => {
      void checkConsent();
    };
    window.addEventListener('jemart:legal-consent-updated', onConsentUpdated);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('jemart:legal-consent-updated', onConsentUpdated);
    };
  }, [isAuthenticated, currentUser?.id, checkConsent]);

  if (!isAuthenticated || missingDocs.length === 0) return null;

  const termsDoc = missingDocs.find((d) => d.documentType === 'terms') || missingDocs[0];
  const privacyDoc =
    missingDocs.find((d) => d.documentType === 'privacy') ||
    missingDocs[1] ||
    missingDocs[0];

  const handleAcceptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!checked) {
      setErrorMsg('Please confirm that you agree to the Terms & Conditions and Privacy Policy.');
      return;
    }

    setSubmitting(true);
    try {
      await submitUserLegalConsent({
        userId: currentUser.id,
        userName: currentUser.name,
        userIdentifier: currentUser.email || currentUser.phone || currentUser.id,
        userRole: currentUser.role || 'customer',
        versionIds: missingDocs.map((d) => d.versionId),
        explicitlyChecked: true,
      });
      setMissingDocs([]);
      setReadingDoc(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      // If consent was already recorded (e.g. during registration), re-verify and close cleanly
      if (/already accepted|duplicate consent/i.test(msg)) {
        const status = await fetchUserLegalConsentStatus({
          userId: currentUser.id,
          role: currentUser.role || 'customer',
        }).catch(() => null);
        if (!status || status.compliant || status.missingDocuments.length === 0) {
          setMissingDocs([]);
          setReadingDoc(null);
          setErrorMsg(null);
          return;
        }
        setMissingDocs(status.missingDocuments);
        setChecked(false);
        return;
      }
      setErrorMsg(msg || 'Unable to save your acceptance. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[140] bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-consent-gate-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md max-h-[88dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 id="legal-consent-gate-title" className="text-base font-bold text-slate-900">
            Updated Legal Terms
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Please review and accept the latest documents to continue.
          </p>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {missingDocs.map((doc) => (
              <div
                key={doc.versionId}
                className="px-3.5 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{doc.title}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 pl-5">
                    v{doc.versionNumber} · Effective {doc.effectiveDate}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReadingDoc(doc)}
                  className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-medium shrink-0 cursor-pointer"
                >
                  Read
                </button>
              </div>
            ))}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Mandatory Unchecked-by-Default Consent Form */}
          <form onSubmit={handleAcceptSubmit} className="space-y-4">
            <label className="flex items-start gap-2.5 cursor-pointer select-none pt-0.5">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => {
                  setChecked(e.target.checked);
                  setErrorMsg(null);
                }}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900 cursor-pointer shrink-0"
              />
              <span className="text-xs text-slate-600 leading-relaxed">
                I agree to the{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setReadingDoc(termsDoc);
                  }}
                  className="font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  Terms &amp; Conditions
                </button>{' '}
                and{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setReadingDoc(privacyDoc);
                  }}
                  className="font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  Privacy Policy
                </button>
                .
              </span>
            </label>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => logoutUser()}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>

              <button
                type="submit"
                disabled={!checked || submitting}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Accept & Continue'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Inline Document Reader Overlay */}
      {readingDoc && (
        <div className="fixed inset-0 z-[150] bg-slate-900/75 flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[88dvh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  {readingDoc.title}
                </h4>
                <p className="text-[11px] text-slate-500">
                  v{readingDoc.versionNumber} · Effective {readingDoc.effectiveDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReadingDoc(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              <LegalDocumentRenderer html={readingDoc.contentHtml} />
            </div>
            <div className="px-5 py-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setReadingDoc(null)}
                className="px-4 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
