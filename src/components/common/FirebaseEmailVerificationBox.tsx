import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  confirmFirebaseEmailVerified,
  sendFirebaseVerificationEmail,
  type EmailVerificationPurpose,
  type VerifiedFirebaseEmailResult,
} from '../../services/firebaseEmailAuth';
import { auth } from '../../firebase';

interface FirebaseEmailVerificationBoxProps {
  purpose: EmailVerificationPurpose;
  email: string;
  onEmailChange: (value: string) => void;
  password?: string;
  onPasswordChange?: (value: string) => void;
  showInlinePasswordIfEmpty?: boolean;
  isVerified: boolean;
  verifiedEmailLabel?: string | null;
  onVerified: (result: VerifiedFirebaseEmailResult) => void;
  onInvalidateVerification?: () => void;
  onError?: (message: string) => void;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
}

export const FirebaseEmailVerificationBox: React.FC<FirebaseEmailVerificationBoxProps> = ({
  purpose,
  email,
  onEmailChange,
  password = '',
  onPasswordChange,
  showInlinePasswordIfEmpty = false,
  isVerified,
  verifiedEmailLabel,
  onVerified,
  onInvalidateVerification,
  onError,
  label = 'Email Verification (Firebase Auth)',
  placeholder = 'name@example.com',
  disabled = false,
  required = true,
}) => {
  const [linkSent, setLinkSent] = useState(false);
  const [sentToEmail, setSentToEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localNote, setLocalNote] = useState<string | null>(null);
  const [inlinePassword, setInlinePassword] = useState('');

  useEffect(() => {
    if (resendTimer <= 0) return;
    const timer = setInterval(() => {
      setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendTimer]);

  const effectivePassword = password || inlinePassword;
  const hasSignedInFirebaseSession = Boolean(auth.currentUser);
  const needsPasswordPrompt =
    showInlinePasswordIfEmpty && !hasSignedInFirebaseSession && effectivePassword.trim().length < 6;

  const reportError = (msg: string) => {
    setLocalError(msg);
    setLocalNote(null);
    if (onError) onError(msg);
  };

  const handleSendLink = async () => {
    if (disabled || sending) return;
    setLocalError(null);
    setLocalNote(null);
    setSending(true);
    try {
      const res = await sendFirebaseVerificationEmail({
        emailInput: email,
        passwordInput: effectivePassword,
      });

      if (res.alreadyVerified) {
        const verified = await confirmFirebaseEmailVerified({
          expectedEmailInput: res.email,
          purpose,
        });
        setLinkSent(false);
        setSentToEmail(verified.email);
        onVerified(verified);
        return;
      }

      setSentToEmail(res.email);
      setLinkSent(true);
      setResendTimer(60);
      setLocalNote(
        `Verification link sent to ${res.email}. Open your inbox (check Spam/Junk too), click the link, then click "I’ve Verified My Email".`
      );
    } catch (err: any) {
      reportError(err?.message || 'Unable to send email verification link.');
    } finally {
      setSending(false);
    }
  };

  const handleConfirmVerified = async () => {
    if (checking) return;
    setLocalError(null);
    setChecking(true);
    try {
      const result = await confirmFirebaseEmailVerified({
        expectedEmailInput: sentToEmail || email,
        purpose,
      });
      setLinkSent(false);
      setLocalNote(null);
      onVerified(result);
    } catch (err: any) {
      reportError(err?.message || 'Email verification could not be confirmed yet.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5">
          <Mail className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span>{label}</span>
        </span>
        <span className="text-[10px] font-semibold text-slate-500 inline-flex items-center gap-1">
          <ShieldCheck className="w-3 h-3 text-emerald-600" />
          Firebase Auth
        </span>
      </div>

      {/* Email input + Send Verification Link */}
      <div className="flex flex-wrap gap-2">
        <input
          type="email"
          required={required}
          disabled={disabled}
          value={email}
          onChange={(e) => {
            onEmailChange(e.target.value);
            if (isVerified && onInvalidateVerification) {
              onInvalidateVerification();
            }
            setLinkSent(false);
            setSentToEmail('');
            setLocalError(null);
            setLocalNote(null);
          }}
          placeholder={placeholder}
          className="flex-1 min-w-[180px] px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />

        {!isVerified && (
          <button
            type="button"
            disabled={disabled || sending || !email.trim() || (linkSent && resendTimer > 0)}
            onClick={() => {
              void handleSendLink();
            }}
            className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-600 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shrink-0"
          >
            {sending ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Sending...</span>
              </>
            ) : linkSent ? (
              resendTimer > 0 ? (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  <span>Resend ({resendTimer}s)</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Resend Link</span>
                </>
              )
            ) : (
              <span>Send Verification Link</span>
            )}
          </button>
        )}
      </div>

      {/* Optional inline password prompt (e.g. Employee Step 1 when mobile isn't verified yet) */}
      {!isVerified && !linkSent && needsPasswordPrompt && (
        <div className="space-y-1">
          <div className="relative">
            <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              value={effectivePassword}
              onChange={(e) => {
                setInlinePassword(e.target.value);
                if (onPasswordChange) onPasswordChange(e.target.value);
                setLocalError(null);
              }}
              placeholder="Set password (min 6 chars) to send email link"
              className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <p className="text-[10.5px] text-slate-500">
            Or verify your mobile number above first to send the email verification link without entering a password yet.
          </p>
        </div>
      )}

      {/* Sent state + Check verification status button */}
      {linkSent && !isVerified && (
        <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 space-y-2">
          {localNote && (
            <p className="text-[11px] text-blue-900 leading-relaxed">{localNote}</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={checking}
              onClick={() => {
                void handleConfirmVerified();
              }}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
            >
              {checking ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Checking...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>I’ve Verified My Email</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Verified badge */}
      {isVerified && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Email Verified ({verifiedEmailLabel || sentToEmail || email})</span>
          </span>
          {onInvalidateVerification && (
            <button
              type="button"
              onClick={() => {
                onInvalidateVerification();
                setLinkSent(false);
                setSentToEmail('');
                setLocalNote(null);
              }}
              className="text-[11px] font-semibold text-emerald-700 underline hover:text-emerald-900 cursor-pointer"
            >
              Change
            </button>
          )}
        </div>
      )}

      {localError && (
        <div className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-2">
          {localError}
        </div>
      )}
    </div>
  );
};
