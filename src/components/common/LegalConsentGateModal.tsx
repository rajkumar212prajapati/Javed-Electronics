import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileCheck2,
  FileText,
  LogOut,
  ShieldCheck,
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
      }
    } catch {
      // Do not falsely lock UI if network temporarily blips; backend enforces on protected actions
    }
  }, [isAuthenticated, currentUser?.id, currentUser?.role]);

  useEffect(() => {
    void checkConsent();
  }, [checkConsent]);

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
      setErrorMsg(
        'Please check the box confirming you have read and agree to the latest Terms & Conditions and Privacy Policy.'
      );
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
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save your legal consent. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-consent-gate-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-slate-200 text-slate-900 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
              <FileCheck2 className="w-5 h-5 text-[#0F7652]" />
            </div>
            <div>
              <h3 id="legal-consent-gate-title" className="text-sm sm:text-base font-semibold text-slate-900">
                Updated Legal Terms Require Your Acceptance
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Please review and accept the latest active legal documents to continue using Javed Electronics.
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Missing Mandatory Documents Summary */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active Mandatory Documents Pending Acceptance ({missingDocs.length})
            </div>
            <div className="space-y-2">
              {missingDocs.map((doc) => (
                <div
                  key={doc.versionId}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span>{doc.title}</span>
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-mono font-bold">
                        v{doc.versionNumber}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Effective Date: <strong>{doc.effectiveDate}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReadingDoc(doc)}
                    className="px-3 py-1.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Read Document
                  </button>
                </div>
              ))}
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Mandatory Unchecked-by-Default Consent Form */}
          <form onSubmit={handleAcceptSubmit} className="space-y-4">
            <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-blue-50/60 border border-blue-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => {
                  setChecked(e.target.checked);
                  setErrorMsg(null);
                }}
                className="mt-0.5 w-4 h-4 rounded border-blue-400 text-blue-700 focus:ring-blue-600 cursor-pointer shrink-0"
              />
              <span className="text-xs text-slate-800 leading-relaxed">
                I have read and agree to the{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setReadingDoc(termsDoc);
                  }}
                  className="font-bold text-blue-700 underline hover:text-blue-900 cursor-pointer"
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
                  className="font-bold text-blue-700 underline hover:text-blue-900 cursor-pointer"
                >
                  Privacy and Policy
                </button>{' '}
                of Javed Electronics.
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => logoutUser()}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>

              <button
                type="submit"
                disabled={!checked || submitting}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>{submitting ? 'Recording Acceptance...' : 'Accept & Continue'}</span>
              </button>
            </div>
          </form>
        </div>

        <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 text-[10px] text-slate-500 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>
            Acceptance timestamp, exact document version, and SHA-256 verification hash are recorded securely on the server.
          </span>
        </div>
      </div>

      {/* Inline Document Reader Overlay */}
      {readingDoc && (
        <div className="fixed inset-0 z-[80] bg-slate-900/75 flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  {readingDoc.title}{' '}
                  <span className="font-mono text-blue-700">(v{readingDoc.versionNumber})</span>
                </h4>
                <p className="text-[11px] text-slate-500">
                  Effective Date: {readingDoc.effectiveDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReadingDoc(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              <LegalDocumentRenderer html={readingDoc.contentHtml} />
              <div className="mt-5 pt-3 border-t border-slate-200 text-[10px] font-mono text-slate-400 break-all">
                Document SHA-256 Hash: {readingDoc.contentHash}
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setReadingDoc(null)}
                className="px-4 py-1.5 bg-slate-900 text-white text-xs font-bold rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Back to Acceptance
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
