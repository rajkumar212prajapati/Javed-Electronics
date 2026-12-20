import React, { useEffect, useId, useRef, useState } from 'react';
import type { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  clearRecaptchaVerifier,
  confirmFirebaseMobileOtp,
  sendFirebaseMobileOtp,
  type PhoneVerificationPurpose,
  type RecaptchaMode,
  type VerifiedFirebasePhoneResult,
} from '../../services/firebasePhoneAuth';

interface FirebaseMobileVerificationBoxProps {
  purpose: PhoneVerificationPurpose;
  mobileNumber: string;
  onMobileNumberChange?: (value: string) => void;
  readOnlyPhone?: boolean;
  displayName?: string;
  email?: string;
  role?: 'customer' | 'applicant';
  isVerified: boolean;
  verifiedPhoneLabel?: string | null;
  onVerified: (result: VerifiedFirebasePhoneResult) => void;
  onInvalidateVerification?: () => void;
  onError?: (message: string) => void;
  label?: string;
  actionButtonText?: string;
  disabled?: boolean;
  canSendOtp?: () => boolean;
}

export const FirebaseMobileVerificationBox: React.FC<FirebaseMobileVerificationBoxProps> = ({
  purpose,
  mobileNumber,
  onMobileNumberChange,
  readOnlyPhone = false,
  displayName,
  email,
  role = 'customer',
  isVerified,
  verifiedPhoneLabel,
  onVerified,
  onInvalidateVerification,
  onError,
  label = 'Mobile Verification (Firebase SMS OTP)',
  actionButtonText = 'Verify Mobile',
  disabled = false,
  canSendOtp,
}) => {
  const reactId = useId().replace(/[:]/g, '_');
  const recaptchaContainerId = `fb-recaptcha-${purpose}-${reactId}`;

  const verifierRef = useRef<RecaptchaVerifier | null>(null);
  const confirmationRef = useRef<ConfirmationResult | null>(null);

  const [recaptchaMode, setRecaptchaMode] = useState<RecaptchaMode>('invisible');
  const [otpSent, setOtpSent] = useState(false);
  const [sentToE164, setSentToE164] = useState<string>('');
  const [otpCode, setOtpCode] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [localError, setLocalError] = useState<string | null>(null);

  const isEmbeddedIframe =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  useEffect(() => {
    if (resendTimer <= 0) return;
    const timer = setInterval(() => {
      setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendTimer]);

  useEffect(() => {
    return () => {
      clearRecaptchaVerifier(verifierRef.current, recaptchaContainerId);
      verifierRef.current = null;
      confirmationRef.current = null;
    };
  }, [recaptchaContainerId]);

  const reportError = (msg: string) => {
    setLocalError(msg);
    if (onError) onError(msg);
  };

  const handleSendOtp = async (overrideMode?: RecaptchaMode) => {
    if (disabled || sending) return;
    if (canSendOtp && !canSendOtp()) return;

    const modeToUse = overrideMode || recaptchaMode;
    setLocalError(null);
    setSending(true);
    try {
      const res = await sendFirebaseMobileOtp({
        phoneInput: mobileNumber,
        recaptchaContainerId,
        recaptchaMode: modeToUse,
        existingVerifier: verifierRef.current,
      });
      verifierRef.current = res.verifier;
      confirmationRef.current = res.confirmationResult;
      setSentToE164(res.e164);
      setOtpSent(true);
      setOtpCode('');
      setResendTimer(60);
    } catch (err: any) {
      reportError(err?.message || 'Unable to send Firebase SMS OTP.');
    } finally {
      setSending(false);
    }
  };

  const handleConfirmOtp = async () => {
    if (!confirmationRef.current || verifying) return;
    setLocalError(null);
    setVerifying(true);
    try {
      const result = await confirmFirebaseMobileOtp({
        confirmationResult: confirmationRef.current,
        otpCode,
        purpose,
        expectedMobileInput: mobileNumber,
        displayName,
        email,
        role,
      });
      clearRecaptchaVerifier(verifierRef.current, recaptchaContainerId);
      verifierRef.current = null;
      confirmationRef.current = null;
      setOtpSent(false);
      setOtpCode('');
      onVerified(result);
    } catch (err: any) {
      reportError(err?.message || 'Unable to verify Firebase SMS OTP.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5">
          <Smartphone className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span>{label}</span>
        </span>
        <span className="text-[10px] font-semibold text-slate-500 inline-flex items-center gap-1">
          <ShieldCheck className="w-3 h-3 text-emerald-600" />
          Firebase Auth
        </span>
      </div>

      {/* Mobile input + Send OTP */}
      <div className="flex flex-wrap gap-2">
        <input
          type="tel"
          value={mobileNumber}
          readOnly={readOnlyPhone}
          disabled={disabled}
          onChange={(e) => {
            if (onMobileNumberChange) onMobileNumberChange(e.target.value);
            if (isVerified && onInvalidateVerification) {
              onInvalidateVerification();
            }
            setOtpSent(false);
            setOtpCode('');
            setLocalError(null);
          }}
          placeholder="+91 98390 12345"
          className={`flex-1 min-w-[165px] px-3 py-2 text-xs rounded-lg border font-mono ${
            readOnlyPhone
              ? 'bg-slate-100 border-slate-200 text-slate-700'
              : 'bg-white border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600'
          }`}
        />

        {!isVerified && (
          <button
            type="button"
            disabled={disabled || sending || (otpSent && resendTimer > 0)}
            onClick={() => {
              void handleSendOtp();
            }}
            className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-600 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shrink-0"
          >
            {sending ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{recaptchaMode === 'normal' ? 'Complete Check...' : 'Sending...'}</span>
              </>
            ) : otpSent ? (
              resendTimer > 0 ? (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  <span>Resend ({resendTimer}s)</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Resend OTP</span>
                </>
              )
            ) : (
              <span>Send SMS OTP</span>
            )}
          </button>
        )}
      </div>

      {/* Visible reCAPTCHA / Standalone tab toggle for mobile & iframe reliability */}
      {!isVerified && !otpSent && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={recaptchaMode === 'normal'}
              onChange={(e) => {
                const nextMode: RecaptchaMode = e.target.checked ? 'normal' : 'invisible';
                setRecaptchaMode(nextMode);
                clearRecaptchaVerifier(verifierRef.current, recaptchaContainerId);
                verifierRef.current = null;
                setLocalError(null);
              }}
              className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 cursor-pointer"
            />
            <span>Use visible reCAPTCHA checkbox (recommended on mobile/preview)</span>
          </label>

          {isEmbeddedIframe && typeof window !== 'undefined' && (
            <a
              href={window.location.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
            >
              <span>Open in new tab</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {/* Verified badge */}
      {isVerified && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Mobile Verified ({verifiedPhoneLabel || sentToE164 || mobileNumber})
            </span>
          </span>
          {!readOnlyPhone && onInvalidateVerification && (
            <button
              type="button"
              onClick={() => {
                onInvalidateVerification();
                setOtpSent(false);
                setOtpCode('');
              }}
              className="text-[11px] font-semibold text-emerald-700 underline hover:text-emerald-900 cursor-pointer"
            >
              Change
            </button>
          )}
        </div>
      )}

      {/* OTP Entry Row */}
      {otpSent && !isVerified && (
        <div className="space-y-2 pt-1">
          <p className="text-[11px] text-slate-600">
            Enter the 6-digit SMS code sent by Firebase to{' '}
            <span className="font-mono font-bold text-slate-900">{sentToE164}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="6-digit SMS OTP"
              className="w-40 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-mono tracking-widest text-center font-bold focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <button
              type="button"
              disabled={verifying || otpCode.length !== 6}
              onClick={() => {
                void handleConfirmOtp();
              }}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
            >
              {verifying ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{actionButtonText}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {localError && (
        <div className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-2 space-y-1.5">
          <p>{localError}</p>
          {!otpSent && recaptchaMode === 'invisible' && (
            <button
              type="button"
              onClick={() => {
                setRecaptchaMode('normal');
                void handleSendOtp('normal');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-700 text-white text-[11px] font-bold hover:bg-rose-800 cursor-pointer"
            >
              Retry with Visible reCAPTCHA Checkbox
            </button>
          )}
        </div>
      )}

      {/* reCAPTCHA mount container */}
      <div id={recaptchaContainerId} className="overflow-x-auto" />
    </div>
  );
};
