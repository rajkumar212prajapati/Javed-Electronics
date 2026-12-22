import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  fetchMyMpinStatus,
  setupMyMpin,
  verifyMyMpin,
} from '../../services/operationalSessionService';

function PinDigitInputs(props: {
  length: 4 | 6;
  value: string;
  onChange: (next: string) => void;
  showPin: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  onComplete?: (code: string) => void;
  inputPrefix: string;
}) {
  const { length, value, onChange, showPin, disabled, autoFocus, onComplete, inputPrefix } = props;
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (autoFocus && !disabled) {
      const t = window.setTimeout(() => {
        refs.current[0]?.focus();
      }, 80);
      return () => window.clearTimeout(t);
    }
  }, [autoFocus, disabled, length]);

  const digits = Array.from({ length }, (_, idx) => value[idx] || '');

  const handleInput = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean && raw !== '') return;

    const chars = digits.slice();
    chars[idx] = clean.slice(-1);
    const next = chars.join('').slice(0, length);
    onChange(next);

    if (clean && idx < length - 1) {
      refs.current[idx + 1]?.focus();
    }
    if (clean && idx === length - 1 && next.length === length && onComplete) {
      onComplete(next);
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      refs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      refs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < length - 1) {
      refs.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    onChange(pasted);
    const focusIdx = Math.min(pasted.length, length - 1);
    refs.current[focusIdx]?.focus();
    if (pasted.length === length && onComplete) {
      onComplete(pasted);
    }
  };

  return (
    <div className="flex items-center justify-center gap-2 sm:gap-2.5">
      {digits.map((d, idx) => (
        <input
          key={`${inputPrefix}-${idx}`}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          type={showPin ? 'text' : 'password'}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          maxLength={1}
          disabled={disabled}
          value={d}
          aria-label={`M-PIN digit ${idx + 1}`}
          onChange={(e) => handleInput(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          className="w-11 h-12 sm:w-12 sm:h-13 rounded-lg border border-slate-300 bg-white text-center text-lg font-mono font-semibold text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15 disabled:opacity-50 transition-colors"
        />
      ))}
    </div>
  );
}

export const OperationalMpinGate: React.FC = () => {
  const {
    isAuthenticated,
    currentRole,
    currentUser,
    operationalMpinGate,
    operationalSessionPolicy,
    unlockOperationalSession,
    completeOperationalMpinSetup,
    lockOperationalSession,
    logoutUser,
    setActiveModal,
    openOperationalMpinSettings,
    setOpenOperationalMpinSettings,
  } = useStore();

  const isOperational = isAuthenticated && currentRole !== 'customer' && currentUser?.id && currentUser.id !== 'guest';

  // Gate overlay state
  const [localModeOverride, setLocalModeOverride] = useState<'setup' | 'verify' | null>(null);
  const [pinLength, setPinLength] = useState<4 | 6>(4);
  const [pinValue, setPinValue] = useState('');
  const [confirmPinValue, setConfirmPinValue] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [isPinLockedOut, setIsPinLockedOut] = useState(false);

  // Manage M-PIN modal state
  const [manageHasMpin, setManageHasMpin] = useState<boolean | null>(null);
  const [manageCurrentPin, setManageCurrentPin] = useState('');
  const [manageNewPin, setManageNewPin] = useState('');
  const [manageConfirmPin, setManageConfirmPin] = useState('');
  const [managePinLength, setManagePinLength] = useState<4 | 6>(4);
  const [manageShowPin, setManageShowPin] = useState(false);
  const [manageBusy, setManageBusy] = useState(false);
  const [manageMsg, setManageMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const activeGateMode = localModeOverride || (operationalMpinGate?.mode === 'setup' ? 'setup' : operationalMpinGate?.mode === 'verify' ? 'verify' : null);

  useEffect(() => {
    if (operationalMpinGate) {
      setPinLength(operationalMpinGate.expectedPinLength === 6 ? 6 : 4);
      setLocalModeOverride(null);
      setPinValue('');
      setConfirmPinValue('');
      setErrorMsg(null);
      setInfoMsg(null);
      setIsPinLockedOut(false);
    }
  }, [operationalMpinGate?.mode, operationalMpinGate?.reason, operationalMpinGate?.expectedPinLength]);

  useEffect(() => {
    if (!openOperationalMpinSettings || !isOperational) return;
    setManageMsg(null);
    setManageCurrentPin('');
    setManageNewPin('');
    setManageConfirmPin('');
    let active = true;
    void fetchMyMpinStatus(currentUser.id).then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setManageHasMpin(res.data.hasMpin);
        setManagePinLength(res.data.pinLength === 6 ? 6 : 4);
      } else {
        setManageHasMpin(false);
      }
    });
    return () => {
      active = false;
    };
  }, [openOperationalMpinSettings, isOperational, currentUser?.id]);

  if (!isOperational) return null;

  const handleUsePasswordInstead = () => {
    logoutUser();
    setActiveModal('operational_login');
  };

  const handleSetupSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setInfoMsg(null);

    if (pinValue.length !== pinLength) {
      setErrorMsg(`Please enter a ${pinLength}-digit numeric M-PIN.`);
      return;
    }
    if (confirmPinValue !== pinValue) {
      setErrorMsg('M-PIN confirmation does not match. Please re-enter.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await setupMyMpin({
        userId: currentUser.id,
        newPin: pinValue,
      });
      if (!res.ok) {
        if (res.status === 401 && !res.code) {
          setErrorMsg('Your login session expired on the server. Please sign in again with your password.');
          return;
        }
        setErrorMsg(res.error || 'Could not save your M-PIN.');
        return;
      }
      setPinValue('');
      setConfirmPinValue('');
      setLocalModeOverride(null);
      completeOperationalMpinSetup(pinLength);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifySubmit = async (pinOverride?: string) => {
    if (submitting || isPinLockedOut) return;
    const candidate = (pinOverride !== undefined ? pinOverride : pinValue).replace(/\D/g, '');
    setErrorMsg(null);
    setInfoMsg(null);

    if (candidate.length !== pinLength) {
      setErrorMsg(`Enter your ${pinLength}-digit M-PIN.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await verifyMyMpin({
        userId: currentUser.id,
        pin: candidate,
      });
      if (res.ok) {
        setPinValue('');
        setLocalModeOverride(null);
        unlockOperationalSession();
        return;
      }

      if (res.code === 'MPIN_NOT_SET') {
        setLocalModeOverride('setup');
        setPinValue('');
        setConfirmPinValue('');
        setInfoMsg('Please create a new M-PIN for this account to continue.');
        return;
      }

      if (res.code === 'MPIN_LOCKED') {
        setIsPinLockedOut(true);
        setErrorMsg(res.error || 'Too many failed attempts. Please sign in with your password.');
        setPinValue('');
        return;
      }

      if (res.status === 401 && !res.code) {
        setErrorMsg('Your session ended on the server (for example, logged in on another device). Please sign in again.');
        return;
      }

      setErrorMsg(res.error || 'Incorrect M-PIN. Please try again.');
      setPinValue('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleManageSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (manageBusy) return;
    setManageMsg(null);

    if (manageHasMpin && manageCurrentPin.length !== 4 && manageCurrentPin.length !== 6) {
      setManageMsg({ type: 'error', text: 'Enter your current M-PIN.' });
      return;
    }
    if (manageNewPin.length !== managePinLength) {
      setManageMsg({ type: 'error', text: `New M-PIN must be ${managePinLength} digits.` });
      return;
    }
    if (manageConfirmPin !== manageNewPin) {
      setManageMsg({ type: 'error', text: 'New M-PIN and confirmation do not match.' });
      return;
    }

    setManageBusy(true);
    try {
      const res = await setupMyMpin({
        userId: currentUser.id,
        newPin: manageNewPin,
        ...(manageHasMpin ? { currentPin: manageCurrentPin } : {}),
      });
      if (!res.ok) {
        setManageMsg({ type: 'error', text: res.error || 'Failed to update M-PIN.' });
        return;
      }
      setManageHasMpin(true);
      setManageCurrentPin('');
      setManageNewPin('');
      setManageConfirmPin('');
      setManageMsg({
        type: 'success',
        text:
          res.persistenceMode === 'ephemeral'
            ? 'M-PIN updated for the current server session (temporary storage).'
            : 'M-PIN updated securely.',
      });
    } finally {
      setManageBusy(false);
    }
  };

  const reasonBanner = (() => {
    if (activeGateMode === 'setup') {
      return {
        badge: 'First-Time M-PIN Setup',
        title: 'Create Your Quick-Unlock M-PIN',
        subtitle:
          'When you leave the dashboard and return within the active time window, you will enter this M-PIN instead of logging in again.',
        isSecondDevice: false,
      };
    }
    if (operationalMpinGate?.reason === 'second_device') {
      return {
        badge: 'New Device Verified',
        title: 'Enter Your M-PIN to Continue',
        subtitle:
          'Your previous device has been signed out automatically. Enter your M-PIN to open the dashboard on this device.',
        isSecondDevice: true,
      };
    }
    if (operationalMpinGate?.reason === 'idle') {
      return {
        badge: 'Session Locked',
        title: 'Welcome Back — Enter M-PIN',
        subtitle: `Dashboard locked after ${operationalSessionPolicy.mpinLockAfterMinutes} min of inactivity. You are still signed in.`,
        isSecondDevice: false,
      };
    }
    if (operationalMpinGate?.reason === 'manual') {
      return {
        badge: 'Dashboard Locked',
        title: 'Enter M-PIN to Unlock',
        subtitle: 'Enter your M-PIN to resume your workspace right where you left off.',
        isSecondDevice: false,
      };
    }
    return {
      badge: 'Welcome Back',
      title: 'Enter Your M-PIN to Resume',
      subtitle:
        'Your session is still active. Enter your M-PIN to return to your dashboard without logging in again.',
      isSecondDevice: false,
    };
  })();

  return (
    <>
      {/* Full-Screen Operational M-PIN Lock / Setup Overlay */}
      {activeGateMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={reasonBanner.title}
          className="fixed inset-0 z-[90] bg-[#0E1714]/92 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-6 pt-6 pb-4 border-b border-slate-100">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                    reasonBanner.isSecondDevice
                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                      : 'bg-[#E6EFEA] text-[#0F5A3F] border border-[#0F7652]/25'
                  }`}
                >
                  {reasonBanner.isSecondDevice ? (
                    <Smartphone className="w-3.5 h-3.5" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  <span>{reasonBanner.badge}</span>
                </span>
                <span className="text-[11px] font-medium text-slate-400 truncate max-w-[160px]">
                  {(currentRole || '').replace(/_/g, ' ')}
                </span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 tracking-[-0.01em]">
                {reasonBanner.title}
              </h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                {reasonBanner.subtitle}
              </p>
              <div className="mt-3 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-800 truncate">{currentUser.name}</span>
                <span className="text-slate-400 truncate">{currentUser.email || currentUser.phone}</span>
              </div>
            </div>

            <div className="p-6 space-y-5">
              {infoMsg && (
                <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0F7652] shrink-0 mt-0.5" />
                  <span>{infoMsg}</span>
                </div>
              )}

              {errorMsg && (
                <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {activeGateMode === 'setup' ? (
                <form onSubmit={handleSetupSubmit} className="space-y-4">
                  <div className="flex items-center justify-center gap-2">
                    {([4, 6] as const).map((len) => (
                      <button
                        key={len}
                        type="button"
                        onClick={() => {
                          setPinLength(len);
                          setPinValue('');
                          setConfirmPinValue('');
                          setErrorMsg(null);
                        }}
                        className={`px-3 py-1.5 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                          pinLength === len
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {len}-Digit M-PIN
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <label className="font-medium">Enter new M-PIN</label>
                      <button
                        type="button"
                        onClick={() => setShowPin((s) => !s)}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{showPin ? 'Hide' : 'Show'}</span>
                      </button>
                    </div>
                    <PinDigitInputs
                      length={pinLength}
                      value={pinValue}
                      onChange={setPinValue}
                      showPin={showPin}
                      disabled={submitting}
                      autoFocus
                      inputPrefix="setup-pin"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-slate-600">
                      Confirm M-PIN
                    </label>
                    <PinDigitInputs
                      length={pinLength}
                      value={confirmPinValue}
                      onChange={setConfirmPinValue}
                      showPin={showPin}
                      disabled={submitting}
                      inputPrefix="setup-confirm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || pinValue.length !== pinLength || confirmPinValue.length !== pinLength}
                    className="w-full h-10 rounded-lg bg-[#0F7652] hover:bg-[#0D6546] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Saving M-PIN...</span>
                      </>
                    ) : (
                      <>
                        <KeyRound className="w-4 h-4" />
                        <span>Save M-PIN & Open Dashboard</span>
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <label className="font-medium">Enter your {pinLength}-digit M-PIN</label>
                      <button
                        type="button"
                        onClick={() => setShowPin((s) => !s)}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{showPin ? 'Hide' : 'Show'}</span>
                      </button>
                    </div>
                    <PinDigitInputs
                      length={pinLength}
                      value={pinValue}
                      onChange={setPinValue}
                      showPin={showPin}
                      disabled={submitting || isPinLockedOut}
                      autoFocus
                      onComplete={(code) => {
                        void handleVerifySubmit(code);
                      }}
                      inputPrefix="verify-pin"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={submitting || isPinLockedOut || pinValue.length !== pinLength}
                    onClick={() => void handleVerifySubmit()}
                    className="w-full h-10 rounded-lg bg-[#0F7652] hover:bg-[#0D6546] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>Unlock Dashboard</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11.5px]">
                <button
                  type="button"
                  onClick={handleUsePasswordInstead}
                  className="text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
                >
                  {activeGateMode === 'verify' ? 'Forgot M-PIN? Sign in again' : 'Back to login'}
                </button>
                <button
                  type="button"
                  onClick={() => logoutUser()}
                  className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-medium cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manage M-PIN & Session Info Modal (opened from Account menu) */}
      {openOperationalMpinSettings && !activeGateMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="M-PIN and Session Lock Settings"
          className="fixed inset-0 z-[80] bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#0F7652]" />
                <h3 className="text-sm font-bold text-slate-900">M-PIN & Session Lock</h3>
              </div>
              <button
                type="button"
                onClick={() => setOpenOperationalMpinSettings(false)}
                aria-label="Close"
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 text-[11.5px] text-slate-600 space-y-1">
                <div>
                  Locks with M-PIN after{' '}
                  <strong className="text-slate-900">{operationalSessionPolicy.mpinLockAfterMinutes} min</strong> idle
                  or returning after leaving for{' '}
                  <strong className="text-slate-900">{operationalSessionPolicy.mpinReturnGraceSeconds}s</strong>.
                </div>
                <div>
                  Full login required after{' '}
                  <strong className="text-slate-900">{operationalSessionPolicy.sessionMaxHours}h</strong> away.
                  Single-device mode:{' '}
                  <strong className="text-slate-900">
                    {operationalSessionPolicy.enforceSingleDevice ? 'Active' : 'Off'}
                  </strong>.
                </div>
              </div>

              {manageMsg && (
                <div
                  className={`px-3 py-2 rounded-lg border text-xs flex items-start gap-2 ${
                    manageMsg.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {manageMsg.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{manageMsg.text}</span>
                </div>
              )}

              <form onSubmit={handleManageSave} className="space-y-3.5">
                {manageHasMpin && (
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">Current M-PIN</label>
                    <input
                      type={manageShowPin ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={6}
                      value={manageCurrentPin}
                      onChange={(e) => setManageCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter current M-PIN"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm font-mono tracking-widest focus:outline-none focus:border-[#0F7652]"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700">New M-PIN length</span>
                  <div className="flex items-center gap-1.5">
                    {([4, 6] as const).map((len) => (
                      <button
                        key={len}
                        type="button"
                        onClick={() => {
                          setManagePinLength(len);
                          setManageNewPin('');
                          setManageConfirmPin('');
                        }}
                        className={`px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer ${
                          managePinLength === len
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        {len} digits
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-700">New M-PIN</label>
                    <button
                      type="button"
                      onClick={() => setManageShowPin((s) => !s)}
                      className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      {manageShowPin ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  <input
                    type={manageShowPin ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={managePinLength}
                    value={manageNewPin}
                    onChange={(e) =>
                      setManageNewPin(e.target.value.replace(/\D/g, '').slice(0, managePinLength))
                    }
                    placeholder={`Enter ${managePinLength}-digit M-PIN`}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm font-mono tracking-widest focus:outline-none focus:border-[#0F7652]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Confirm New M-PIN</label>
                  <input
                    type={manageShowPin ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={managePinLength}
                    value={manageConfirmPin}
                    onChange={(e) =>
                      setManageConfirmPin(e.target.value.replace(/\D/g, '').slice(0, managePinLength))
                    }
                    placeholder={`Re-enter ${managePinLength}-digit M-PIN`}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm font-mono tracking-widest focus:outline-none focus:border-[#0F7652]"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenOperationalMpinSettings(false);
                      lockOperationalSession('manual');
                    }}
                    className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Lock Now</span>
                  </button>
                  <button
                    type="submit"
                    disabled={manageBusy}
                    className="h-9 px-4 rounded-lg bg-[#0F7652] hover:bg-[#0D6546] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {manageBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{manageHasMpin ? 'Update M-PIN' : 'Create M-PIN'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
