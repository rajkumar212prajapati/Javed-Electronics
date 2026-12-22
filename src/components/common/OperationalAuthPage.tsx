import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useStore } from '../../context/StoreContext';
import { Role, UserAccount } from '../../types';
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
  KeyRound,
  UserPlus,
  ChevronLeft,
  Smartphone,
  Loader2,
} from 'lucide-react';
import { loginOperationalEmployeeApi } from '../../services/employeeOnboardingApi';
import { claimOrLoginAdminServer, setAdminServerToken } from '../../utils/adminServerAuth';
import { FirebaseMobileVerificationBox } from './FirebaseMobileVerificationBox';
import type { VerifiedFirebasePhoneResult } from '../../services/firebasePhoneAuth';

function getDashboardLabelForRole(role?: string): string {
  switch (String(role || '').toLowerCase() as Role) {
    case 'super_admin':
      return 'Super Admin Dashboard';
    case 'store_manager':
    case 'outlet_owner':
    case 'franchise_manager':
      return 'Store Manager Dashboard';
    case 'pos_user':
      return 'POS Billing Terminal';
    case 'delivery_staff':
      return 'Delivery Rider Portal';
    case 'dispatch_manager':
    case 'dispatch_staff':
      return 'Dispatch Dashboard';
    case 'finance_admin':
    case 'finance_manager':
    case 'finance_staff':
      return 'Finance Dashboard';
    case 'vendor':
    case 'supplier':
      return 'Vendor & Supplier Portal';
    case 'service_provider':
      return 'Service Provider Hub';
    case 'service_man':
      return 'Service Technician Portal';
    case 'influencer_manager':
      return 'Affiliate Manager Hub';
    case 'influencer':
      return 'Influencer Portal';
    case 'mother_hub_admin':
    case 'mother_hub_user':
      return 'Mother Hub Dashboard';
    case 'inventory_manager':
    case 'catalogue_manager':
    case 'catalogue_staff':
    case 'category_manager':
      return 'Catalogue & Inventory Dashboard';
    case 'marketing_manager':
    case 'marketing_staff':
      return 'Marketing Dashboard';
    case 'hr_manager':
      return 'HR Dashboard';
    case 'crm_manager':
    case 'crm_agent':
    case 'crm_viewer':
      return 'CRM Dashboard';
    case 'b2b_dealer_admin':
    case 'b2b_dealer_user':
      return 'B2B Dealer Portal';
    default:
      return 'Operational Dashboard';
  }
}

export const OperationalAuthPage: React.FC = () => {
  const {
    activeModal,
    setActiveModal,
    setIsPartnerPortalOpen,
    loginUser,
    verifyAdminOtpAndLogin,
    loginOperationalByVerifiedPhone,
    completeOperationalServerLogin,
    brandingSettings,
    accounts,
    outlets,
  } = useStore();

  const isOpen = activeModal === 'operational_login';

  // Credentials state
  const [loginMethod, setLoginMethod] = useState<'credentials' | 'firebase_mobile'>('credentials');
  const [mobileLoginPhone, setMobileLoginPhone] = useState('');
  const [mobileLoginVerified, setMobileLoginVerified] = useState(false);
  const [mobileLoginE164, setMobileLoginE164] = useState<string | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Handwritten CAPTCHA state
  const [captchaCode, setCaptchaCode] = useState<string>(() => generateCaptchaCode(6));
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaError, setCaptchaError] = useState<string | null>(null);

  // Step 2: 2FA OTP state (for accounts with 2FA enabled)
  const [pendingAccount, setPendingAccount] = useState<UserAccount | null>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const pendingAdminPassRef = useRef<string>('');

  // Feedback message
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const resetAllLoginFields = useCallback(() => {
    pendingAdminPassRef.current = '';
    setIdentifier('');
    setPassword('');
    setShowPassword(false);
    setMobileLoginPhone('');
    setMobileLoginVerified(false);
    setMobileLoginE164(null);
    setCaptchaInput('');
    setCaptchaError(null);
    setCaptchaCode(generateCaptchaCode(6));
    setPendingAccount(null);
    setOtpDigits(['', '', '', '', '', '']);
    setIsSubmitting(false);
    setStatusMessage(null);
  }, []);

  // Reset form whenever the page opens
  useEffect(() => {
    if (isOpen) {
      resetAllLoginFields();
    }
  }, [isOpen, resetAllLoginFields]);

  if (!isOpen) return null;

  const handleClose = () => {
    setActiveModal(null);
    resetAllLoginFields();
  };

  const handleOpenPartnerRegistration = () => {
    setActiveModal(null);
    resetAllLoginFields();
    setIsPartnerPortalOpen(true);
  };

  const handleManualCaptchaRefresh = () => {
    setCaptchaCode(generateCaptchaCode(6));
    setCaptchaInput('');
    setCaptchaError(null);
  };

  const finishAndOpenDashboard = (name: string, role?: string) => {
    const dashboardName = getDashboardLabelForRole(role);
    setStatusMessage({
      type: 'success',
      text: `Welcome, ${name}. Opening ${dashboardName}...`,
    });
    setTimeout(() => {
      handleClose();
    }, 600);
  };

  // Validate CAPTCHA + Operational Credentials -> Auto-route to role dashboard
  const handleCredentialsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setStatusMessage(null);
    setCaptchaError(null);

    if (!identifier.trim() || !password.trim()) {
      setStatusMessage({
        type: 'error',
        text: 'Please enter your email, mobile number, or login ID and password.',
      });
      return;
    }

    if (!validateCaptchaInput(captchaInput, captchaCode)) {
      setCaptchaCode(generateCaptchaCode(6));
      setCaptchaInput('');
      setCaptchaError('Incorrect verification code. A new code has been generated.');
      return;
    }

    // Block customer accounts from Operational Login
    const cleanId = identifier.trim().toLowerCase();
    const matchedAcc = accounts.find((acc) => {
      const emailMatch = acc.email.toLowerCase() === cleanId;
      const cleanPhone = cleanId.replace(/[^0-9]/g, '');
      const phoneMatch = cleanPhone.length >= 10 && acc.phone.replace(/[^0-9]/g, '').slice(-10) === cleanPhone.slice(-10);
      const idMatch = acc.id.toLowerCase() === cleanId;
      const prefixMatch = acc.email.toLowerCase().split('@')[0] === cleanId;
      return emailMatch || phoneMatch || idMatch || prefixMatch;
    });

    if (matchedAcc && matchedAcc.role === 'customer') {
      setCaptchaCode(generateCaptchaCode(6));
      setCaptchaInput('');
      setStatusMessage({
        type: 'error',
        text: 'Customer accounts must sign in from the Customer Login screen.',
      });
      return;
    }

    const res = loginUser(identifier, password);

    if (res.requires2FA && res.account) {
      pendingAdminPassRef.current = res.account.role === 'super_admin' ? password : '';
      setPendingAccount(res.account);
      setOtpDigits(['', '', '', '', '', '']);
      setStatusMessage({
        type: 'success',
        text: 'Credentials verified. Enter your 6-digit OTP to open your dashboard.',
      });
      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 150);
      return;
    }

    if (res.success && res.user) {
      if (res.user.role === 'super_admin' && password) {
        void claimOrLoginAdminServer('login', password, { email: res.user.email });
      }
      pendingAdminPassRef.current = '';
      finishAndOpenDashboard(res.user.name, res.user.role);
      return;
    }

    // Fallback: verify against server-authoritative Operational Employee registry
    setIsSubmitting(true);
    void loginOperationalEmployeeApi({ identifier: identifier.trim(), password })
      .then((empRes) => {
        if (empRes.ok && empRes.token && empRes.employee) {
          setAdminServerToken(empRes.token);
          const resolvedRole =
            empRes.employee.officialRoleId || empRes.assignedRoles?.[0] || 'store_manager';
          const sessionRes = completeOperationalServerLogin({
            id: empRes.employee.id,
            name: empRes.employee.fullName || empRes.employee.email || 'Team Member',
            email: empRes.employee.email,
            phone: empRes.employee.mobileNumber,
            role: resolvedRole,
            additionalRoles: empRes.assignedRoles,
            storeId: empRes.assignedStoreIds?.[0] || empRes.employee.assignedStoreIds?.[0],
          });
          if (sessionRes.success) {
            finishAndOpenDashboard(
              empRes.employee.fullName || 'Team Member',
              sessionRes.role || resolvedRole
            );
            return;
          }
          setStatusMessage({ type: 'error', text: sessionRes.message });
          return;
        }
        setCaptchaCode(generateCaptchaCode(6));
        setCaptchaInput('');
        setStatusMessage({ type: 'error', text: res.message });
      })
      .catch((err: any) => {
        setCaptchaCode(generateCaptchaCode(6));
        setCaptchaInput('');
        setStatusMessage({
          type: 'error',
          text: err?.code === 'ACCOUNT_NOT_APPROVED' ? err.message : res.message,
        });
      })
      .finally(() => {
        setIsSubmitting(false);
      });
  };

  const handleFirebaseOperationalPhoneLogin = async (res: VerifiedFirebasePhoneResult) => {
    setStatusMessage(null);

    const customerMatch = accounts.find(
      (acc) =>
        acc.role === 'customer' &&
        acc.phone.replace(/\D/g, '').slice(-10) === res.mobile10.slice(-10)
    );
    if (customerMatch) {
      setStatusMessage({
        type: 'error',
        text: 'Customer accounts must sign in from the Customer Login screen.',
      });
      return;
    }

    // Check server-authoritative Operational Employee registry first
    try {
      const serverResp = await fetch('/api/employees/login-phone', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({
          idToken: res.idToken,
          mobileNumber: res.mobile10,
        }),
      });
      const serverData = await serverResp.json().catch(() => ({}));
      if (serverResp.ok && serverData?.ok && serverData?.token) {
        setAdminServerToken(serverData.token);
        setMobileLoginVerified(true);
        setMobileLoginE164(res.phoneNumberE164);

        const localOp = loginOperationalByVerifiedPhone(res.mobile10);
        if (localOp.success && localOp.user) {
          finishAndOpenDashboard(localOp.user.name, localOp.user.role);
          return;
        }

        const emp = serverData.employee || {};
        const resolvedRole = emp.officialRoleId || serverData.assignedRoles?.[0] || 'store_manager';
        const sessionRes = completeOperationalServerLogin({
          id: emp.id || `emp-${res.mobile10}`,
          name: emp.fullName || emp.email || 'Team Member',
          email: emp.email || '',
          phone: emp.mobileNumber || res.mobile10,
          role: resolvedRole,
          additionalRoles: serverData.assignedRoles,
          storeId: serverData.assignedStoreIds?.[0] || emp.assignedStoreIds?.[0],
        });
        if (sessionRes.success) {
          finishAndOpenDashboard(emp.fullName || 'Team Member', sessionRes.role || resolvedRole);
          return;
        }
        setStatusMessage({ type: 'error', text: sessionRes.message });
        return;
      }
      if (serverResp.status === 403 && serverData?.code === 'ACCOUNT_NOT_APPROVED') {
        setStatusMessage({
          type: 'error',
          text: serverData.error || 'Account is pending HR/Admin approval.',
        });
        return;
      }
    } catch {
      // Fall through to local operational directory check
    }

    const localOp = loginOperationalByVerifiedPhone(res.mobile10);
    if (localOp.success && localOp.user) {
      setMobileLoginVerified(true);
      setMobileLoginE164(res.phoneNumberE164);
      finishAndOpenDashboard(localOp.user.name, localOp.user.role);
    } else {
      setStatusMessage({ type: 'error', text: localOp.message });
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
      const pwd = pendingAdminPassRef.current;
      pendingAdminPassRef.current = '';
      if (pendingAccount.role === 'super_admin' && pwd) {
        void claimOrLoginAdminServer('login', pwd, { email: pendingAccount.email });
      }
      finishAndOpenDashboard(pendingAccount.name, pendingAccount.role);
    } else {
      setStatusMessage({
        type: 'error',
        text: 'Invalid or expired OTP. Please re-enter the 6-digit OTP.',
      });
      setOtpDigits(['', '', '', '', '', '']);
      otpInputRefs.current[0]?.focus();
    }
  };

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950 overflow-y-auto flex flex-col">
      {/* Top Bar */}
      <header className="w-full bg-slate-900 border-b border-slate-800 px-4 sm:px-6 py-3.5 shrink-0">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-black shrink-0 shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black text-white tracking-tight truncate">
                {brandingSettings.brandName} · Operational Login
              </h1>
              <p className="text-[11px] text-slate-400 truncate">
                Single sign-in — your role-based dashboard opens automatically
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

      {/* Main Centered Single-Page Login Card */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
          {/* Card Header */}
          <div className="px-5 pt-5 pb-4 border-b border-slate-100 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
              {pendingAccount ? <ShieldCheck className="w-5 h-5" /> : <KeyRound className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900">
                {pendingAccount ? '2-Step Verification' : 'Sign In to Your Dashboard'}
              </h2>
              <p className="text-xs text-slate-500">
                {pendingAccount
                  ? 'Enter your 6-digit OTP to continue'
                  : 'Enter your credentials — access is routed by your assigned role'}
              </p>
            </div>
          </div>

          {/* Status Message */}
          {statusMessage && (
            <div
              className={`mx-5 mt-4 p-3 rounded-xl text-xs font-semibold flex items-start gap-2 ${
                statusMessage.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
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
                      <div className="font-semibold text-xs sm:text-sm text-slate-900 truncate">
                        {pendingAccount.name}
                      </div>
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
                    <span>Verify &amp; Open Dashboard</span>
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
                    <span>Back to Sign In</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod('credentials');
                      setStatusMessage(null);
                    }}
                    className={`py-2 px-2 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
                      loginMethod === 'credentials'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Login with Password</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod('firebase_mobile');
                      setStatusMessage(null);
                    }}
                    className={`py-2 px-2 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
                      loginMethod === 'firebase_mobile'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Login with OTP</span>
                  </button>
                </div>

                {loginMethod === 'firebase_mobile' ? (
                  <div className="space-y-4">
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

                    <FirebaseMobileVerificationBox
                      purpose="operational_login"
                      role="applicant"
                      label="Registered Mobile Number"
                      actionButtonText="Verify & Open Dashboard"
                      mobileNumber={mobileLoginPhone}
                      onMobileNumberChange={(val) => {
                        setMobileLoginPhone(val);
                        setMobileLoginVerified(false);
                        setMobileLoginE164(null);
                      }}
                      isVerified={mobileLoginVerified}
                      verifiedPhoneLabel={mobileLoginE164}
                      canSendOtp={() => {
                        if (!validateCaptchaInput(captchaInput, captchaCode)) {
                          setCaptchaCode(generateCaptchaCode(6));
                          setCaptchaInput('');
                          setCaptchaError('Incorrect verification code. A new code has been generated.');
                          return false;
                        }
                        setCaptchaError(null);
                        return true;
                      }}
                      onVerified={(res) => {
                        void handleFirebaseOperationalPhoneLogin(res);
                      }}
                      onInvalidateVerification={() => {
                        setMobileLoginVerified(false);
                        setMobileLoginE164(null);
                      }}
                      onError={(msg) => setStatusMessage({ type: 'error', text: msg })}
                    />
                  </div>
                ) : (
                  <form onSubmit={handleCredentialsSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Email, Mobile Number, or Login ID
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="Enter your email, mobile, or username"
                          autoComplete="username"
                          className="w-full text-xs pl-9 pr-3 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 font-mono"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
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
                      disabled={isSubmitting}
                      className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition cursor-pointer flex items-center justify-center gap-2"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Signing in...</span>
                        </>
                      ) : (
                        <>
                          <span>Sign In &amp; Open Dashboard</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </form>
                )}

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveModal('operational_register')}
                    className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Internal Staff Registration</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenPartnerRegistration}
                    className="inline-flex items-center gap-1 font-bold text-slate-700 hover:text-blue-700 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Partner Registration</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
