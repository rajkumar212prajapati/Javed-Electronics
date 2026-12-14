import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useStore } from '../../context/StoreContext';
import { UserAccount } from '../../types';
import {
  HandwrittenCaptcha,
  generateCaptchaCode,
  validateCaptchaInput,
} from './HandwrittenCaptcha';
import {
  Lock,
  Mail,
  ShieldCheck,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Clock,
  KeyRound,
  UserPlus,
  ChevronLeft,
} from 'lucide-react';

// Operational Login Session Window: 1.25 minutes = 75 seconds (01:15)
const OPERATIONAL_LOGIN_TIMEOUT_SEC = 75;

function formatTimerMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const OperationalAuthPage: React.FC = () => {
  const {
    activeModal,
    setActiveModal,
    setIsPartnerPortalOpen,
    loginUser,
    verifyAdminOtpAndLogin,
    brandingSettings,
    accounts,
  } = useStore();

  const isOpen = activeModal === 'operational_login';

  // Credentials state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Handwritten CAPTCHA state
  const [captchaCode, setCaptchaCode] = useState<string>(() => generateCaptchaCode(6));
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaError, setCaptchaError] = useState<string | null>(null);

  // Step 2: Silent 2FA OTP state (no authenticator app hints)
  const [pendingAccount, setPendingAccount] = useState<UserAccount | null>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Feedback & Timeout Banner
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error' | 'timeout';
    text: string;
  } | null>(null);

  // 1.25-minute (75-second) login countdown timer
  const [secondsLeft, setSecondsLeft] = useState<number>(OPERATIONAL_LOGIN_TIMEOUT_SEC);
  const [isLoginCompleted, setIsLoginCompleted] = useState(false);

  const resetAllLoginFields = useCallback((showTimeoutNotice = false) => {
    setIdentifier('');
    setPassword('');
    setShowPassword(false);
    setCaptchaInput('');
    setCaptchaError(null);
    setCaptchaCode(generateCaptchaCode(6));
    setPendingAccount(null);
    setOtpDigits(['', '', '', '', '', '']);
    setSecondsLeft(OPERATIONAL_LOGIN_TIMEOUT_SEC);
    setIsLoginCompleted(false);
    if (showTimeoutNotice) {
      setStatusMessage({
        type: 'timeout',
        text: 'Login time limit (01:15) expired. All entered information has been cleared — please re-enter all details to log in.',
      });
    } else {
      setStatusMessage(null);
    }
  }, []);

  // Reset session whenever Operational Login page opens
  useEffect(() => {
    if (isOpen) {
      resetAllLoginFields(false);
    }
  }, [isOpen, resetAllLoginFields]);

  // Live 1-second countdown strictly for Operational Login
  useEffect(() => {
    if (!isOpen || isLoginCompleted) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          // Time expired -> clear ALL information & restart 01:15 window
          setTimeout(() => resetAllLoginFields(true), 0);
          return OPERATIONAL_LOGIN_TIMEOUT_SEC;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isOpen, isLoginCompleted, resetAllLoginFields]);

  if (!isOpen) return null;

  const handleClose = () => {
    setActiveModal(null);
    resetAllLoginFields(false);
  };

  const handleGoToOperationalRegister = () => {
    setActiveModal(null);
    resetAllLoginFields(false);
    setIsPartnerPortalOpen(true);
  };

  const handleManualCaptchaRefresh = () => {
    setCaptchaCode(generateCaptchaCode(6));
    setCaptchaInput('');
    setCaptchaError(null);
  };

  // Step 1: Validate Handwritten CAPTCHA + Operational Credentials
  const handleCredentialsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setCaptchaError(null);

    if (!identifier.trim() || !password.trim()) {
      setStatusMessage({
        type: 'error',
        text: 'Please enter your operational ID / email and password.',
      });
      return;
    }

    // Verify human-written CAPTCHA first
    if (!validateCaptchaInput(captchaInput, captchaCode)) {
      setCaptchaCode(generateCaptchaCode(6));
      setCaptchaInput('');
      setCaptchaError(
        'Incorrect verification text entered. A new handwritten code has been generated — please try again.'
      );
      return;
    }

    // Enforce separation BEFORE calling loginUser: block customer accounts from Operational Login
    const cleanId = identifier.trim().toLowerCase();
    const matchedAcc = accounts.find((acc) => {
      const emailMatch = acc.email.toLowerCase() === cleanId;
      const phoneMatch = acc.phone.replace(/[^0-9]/g, '') === cleanId.replace(/[^0-9]/g, '');
      const idMatch = acc.id.toLowerCase() === cleanId;
      const prefixMatch = acc.email.toLowerCase().split('@')[0] === cleanId;
      return emailMatch || phoneMatch || idMatch || prefixMatch;
    });

    if (matchedAcc && matchedAcc.role === 'customer') {
      setCaptchaCode(generateCaptchaCode(6));
      setCaptchaInput('');
      setStatusMessage({
        type: 'error',
        text: 'Customer accounts cannot sign in here. Please use the separate Customer Login page.',
      });
      return;
    }

    const res = loginUser(identifier, password);

    if (res.requires2FA && res.account) {
      setPendingAccount(res.account);
      setOtpDigits(['', '', '', '', '', '']);
      setStatusMessage({
        type: 'success',
        text: 'Credentials verified. Enter your 6-digit OTP to complete sign in.',
      });
      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 150);
      return;
    }

    if (res.success) {
      setIsLoginCompleted(true);
      setStatusMessage({ type: 'success', text: res.message });
      setTimeout(() => {
        handleClose();
      }, 900);
    } else {
      // Auto-refresh captcha on failed credentials attempt
      setCaptchaCode(generateCaptchaCode(6));
      setCaptchaInput('');
      setStatusMessage({ type: 'error', text: res.message });
    }
  };

  // Step 2: OTP Digit Entry Handlers
  const handleDigitChange = (index: number, val: string) => {
    const clean = val.replace(/[^0-9]/g, '');
    if (!clean && val !== '') return;

    const nextDigits = [...otpDigits];
    nextDigits[index] = clean.slice(-1);
    setOtpDigits(nextDigits);

    if (clean && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }

    if (clean && index === 5) {
      const fullCode = nextDigits.join('');
      if (fullCode.length === 6) {
        submitOtpVerification(fullCode);
      }
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/[^0-9]/g, '').slice(0, 6);
    if (!pasted) return;

    const nextDigits = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      nextDigits[i] = pasted[i];
    }
    setOtpDigits(nextDigits);
    otpInputRefs.current[Math.min(pasted.length, 5)]?.focus();

    if (pasted.length === 6) {
      submitOtpVerification(pasted);
    }
  };

  const submitOtpVerification = (codeOverride?: string) => {
    if (!pendingAccount) return;
    setStatusMessage(null);

    const code = (codeOverride || otpDigits.join('')).trim();
    if (code.length < 6) {
      setStatusMessage({
        type: 'error',
        text: 'Please enter the 6-digit OTP.',
      });
      return;
    }

    const res = verifyAdminOtpAndLogin(pendingAccount.id, code);
    if (res.success) {
      setIsLoginCompleted(true);
      setStatusMessage({
        type: 'success',
        text: `Verification successful. Welcome, ${pendingAccount.name}.`,
      });
      setTimeout(() => {
        handleClose();
      }, 900);
    } else {
      setStatusMessage({
        type: 'error',
        text: 'Invalid or expired OTP. Please re-enter the 6-digit OTP.',
      });
      setOtpDigits(['', '', '', '', '', '']);
      otpInputRefs.current[0]?.focus();
    }
  };

  const progressPct = Math.max(0, Math.min(100, (secondsLeft / OPERATIONAL_LOGIN_TIMEOUT_SEC) * 100));
  const isCriticalTime = secondsLeft <= 15;
  const isWarningTime = secondsLeft <= 30 && secondsLeft > 15;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 overflow-y-auto flex flex-col">
      {/* Top Bar */}
      <header className="w-full bg-slate-900 border-b border-slate-800 px-4 sm:px-6 py-3.5 shrink-0">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-black shrink-0 shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black text-white tracking-tight truncate">
                {brandingSettings.brandName} · Operational Login
              </h1>
              <p className="text-[11px] text-slate-400 truncate">
                Dedicated Secure Access Portal for Staff, Managers, Partners &amp; Admins
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        </div>
      </header>

      {/* Main Centered Login Card */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
          {/* Countdown Session Timer Bar (1.25 Minutes = 01:15) */}
          <div
            className={`px-4 py-3 border-b transition-colors ${
              isCriticalTime
                ? 'bg-rose-600 text-white border-rose-700'
                : isWarningTime
                  ? 'bg-amber-500 text-slate-950 border-amber-600'
                  : 'bg-slate-900 text-white border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold">
                <Clock className={`w-4 h-4 ${isCriticalTime ? 'animate-pulse' : ''}`} />
                <span>Operational Login Timer</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] opacity-80 hidden sm:inline">Max 1.25 min</span>
                <span className="font-mono font-black text-sm px-2 py-0.5 rounded-lg bg-black/25">
                  {formatTimerMMSS(secondsLeft)}
                </span>
              </div>
            </div>
            <div className="w-full h-1.5 bg-black/20 rounded-full overflow-hidden mt-2">
              <div
                className={`h-full transition-all duration-1000 ease-linear ${
                  isCriticalTime ? 'bg-white' : isWarningTime ? 'bg-slate-950' : 'bg-emerald-400'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-[10px] opacity-85 mt-1.5">
              Complete login before the timer reaches 00:00, otherwise all entered details will reset.
            </p>
          </div>

          {/* Card Header */}
          <div className="px-5 pt-5 pb-3 border-b border-slate-100 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
              {pendingAccount ? <ShieldCheck className="w-5 h-5" /> : <KeyRound className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {pendingAccount ? '2-Step Verification' : 'Operational Sign In'}
              </h2>
              <p className="text-xs text-slate-500">
                {pendingAccount
                  ? 'Enter your 6-digit OTP to continue'
                  : 'Authorized operational accounts only'}
              </p>
            </div>
          </div>

          {/* Status Message */}
          {statusMessage && (
            <div
              className={`mx-5 mt-4 p-3 rounded-xl text-xs font-semibold flex items-start gap-2 ${
                statusMessage.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : statusMessage.type === 'timeout'
                    ? 'bg-amber-50 text-amber-900 border border-amber-300'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {statusMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <span className="flex-1 break-words">{statusMessage.text}</span>
            </div>
          )}

          {/* Body */}
          <div className="p-5">
            {pendingAccount ? (
              /* STEP 2: 2FA OTP ONLY — ZERO AUTHENTICATOR APP HINTS */
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitOtpVerification();
                }}
                className="space-y-5"
              >
                <div className="bg-slate-50/80 text-slate-900 border border-slate-200/90 p-3.5 rounded-xl flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#0F7652] text-white flex items-center justify-center font-semibold text-sm shrink-0">
                      {pendingAccount.name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-xs sm:text-sm text-slate-900 truncate">{pendingAccount.name}</div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">
                        {pendingAccount.email}
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#0F7652] border border-emerald-200 text-[10px] font-semibold uppercase shrink-0">
                    2FA
                  </span>
                </div>

                <div className="space-y-2.5">
                  <label className="block text-xs font-bold text-slate-800 text-center">
                    Enter 6-Digit OTP
                  </label>
                  <div className="flex items-center justify-center gap-2 sm:gap-2.5">
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpInputRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={1}
                        autoComplete="one-time-code"
                        value={digit}
                        onChange={(e) => handleDigitChange(idx, e.target.value)}
                        onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                        onPaste={handleOtpPaste}
                        className="w-10 h-12 sm:w-12 sm:h-14 text-center text-lg sm:text-xl font-bold font-mono bg-white border-2 border-slate-300 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 rounded-xl text-slate-900 outline-none transition"
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="submit"
                    className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>Verify OTP &amp; Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPendingAccount(null);
                      setOtpDigits(['', '', '', '', '', '']);
                      setCaptchaCode(generateCaptchaCode(6));
                      setCaptchaInput('');
                      setStatusMessage(null);
                    }}
                    className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Back to Credentials</span>
                  </button>
                </div>
              </form>
            ) : (
              /* STEP 1: CREDENTIALS + HANDWRITTEN CAPTCHA */
              <form onSubmit={handleCredentialsSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Operational Email or Login Username
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Enter staff / partner email or username"
                      autoComplete="username"
                      className="w-full text-xs pl-9 pr-3 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 font-mono"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter operational password"
                      autoComplete="current-password"
                      className="w-full text-xs pl-9 pr-10 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Human-Written CAPTCHA */}
                <HandwrittenCaptcha
                  captchaCode={captchaCode}
                  value={captchaInput}
                  onChange={(val) => {
                    setCaptchaInput(val);
                    if (captchaError) setCaptchaError(null);
                  }}
                  onRefresh={handleManualCaptchaRefresh}
                  error={captchaError}
                />

                <button
                  type="submit"
                  className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>Verify &amp; Proceed to Login</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">New operational partner?</span>
                  <button
                    type="button"
                    onClick={handleGoToOperationalRegister}
                    className="inline-flex items-center gap-1 font-bold text-slate-900 hover:text-blue-700 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Operational Registration</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
