import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Upload,
  User,
  UserPlus,
  AlertCircle,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import {
  type InternalGender,
  type InternalMaritalStatus,
  type InternalStaffRegistrationApplication,
  maskAadhaar,
  maskPan,
} from '../../types/internalRegistration';
import { FirebaseMobileVerificationBox } from '../common/FirebaseMobileVerificationBox';
import { FirebaseEmailVerificationBox } from '../common/FirebaseEmailVerificationBox';
import { useVerificationPolicy } from '../../services/verificationPolicyService';
import type { VerifiedFirebasePhoneResult } from '../../services/firebasePhoneAuth';
import type { VerifiedFirebaseEmailResult } from '../../services/firebaseEmailAuth';

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
  'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
  'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

const MAX_DOC_BYTES = 900 * 1024; // ~900KB limit so localStorage stays healthy

function isAtLeast18(dobStr: string): boolean {
  if (!dobStr) return false;
  const dob = new Date(dobStr);
  if (Number.isNaN(dob.getTime())) return false;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age >= 18;
}

export const InternalOperationalRegistrationPage: React.FC = () => {
  const {
    activeModal,
    setActiveModal,
    submitInternalStaffApplication,
    brandingSettings,
    isAuthenticated,
  } = useStore();
  const { confirmAction } = useActionConfirmation();
  const { policy: verificationPolicy } = useVerificationPolicy();

  const isOpen = activeModal === 'operational_register';

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Step 1 fields
  const [email, setEmail] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [emailVerifiedLabel, setEmailVerifiedLabel] = useState<string | null>(null);
  const [, setEmailProofToken] = useState<string | null>(null);
  const [mobileNumber, setMobileNumber] = useState('');
  const [mobileVerified, setMobileVerified] = useState(false);
  const [mobileVerifiedE164, setMobileVerifiedE164] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Maharashtra');
  const [pincode, setPincode] = useState('');

  // Step 2 fields
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [aadhaarDocName, setAadhaarDocName] = useState('');
  const [aadhaarDocDataUrl, setAadhaarDocDataUrl] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [panDocName, setPanDocName] = useState('');
  const [panDocDataUrl, setPanDocDataUrl] = useState('');
  const [gender, setGender] = useState<InternalGender>('male');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [maritalStatus, setMaritalStatus] = useState<InternalMaritalStatus>('single');
  const [alternateEmail, setAlternateEmail] = useState('');
  const [confirmMobileNumber, setConfirmMobileNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Step 3 submitted result
  const [submittedApp, setSubmittedApp] =
    useState<InternalStaffRegistrationApplication | null>(null);

  if (!isOpen) return null;

  const resetForm = () => {
    setStep(1);
    setErrorMsg(null);
    setEmail('');
    setEmailVerified(false);
    setEmailVerifiedLabel(null);
    setEmailProofToken(null);
    setMobileNumber('');
    setMobileVerified(false);
    setMobileVerifiedE164(null);
    setFullName('');
    setAddressLine('');
    setCity('');
    setStateName('Maharashtra');
    setPincode('');
    setAadhaarNumber('');
    setAadhaarDocName('');
    setAadhaarDocDataUrl('');
    setPanNumber('');
    setPanDocName('');
    setPanDocDataUrl('');
    setGender('male');
    setDateOfBirth('');
    setMaritalStatus('single');
    setAlternateEmail('');
    setConfirmMobileNumber('');
    setPassword('');
    setConfirmPassword('');
    setSubmittedApp(null);
  };

  const handleClose = () => {
    resetForm();
    setActiveModal(null);
  };

  const handleBackToLogin = () => {
    resetForm();
    setActiveModal('operational_login');
  };

  const handleMobileVerified = (result: VerifiedFirebasePhoneResult) => {
    setMobileVerified(true);
    setMobileVerifiedE164(result.phoneNumberE164);
    setMobileNumber(result.mobile10);
    setConfirmMobileNumber((prev) => prev || result.mobile10);
    setErrorMsg(null);
  };

  const handleEmailVerified = (result: VerifiedFirebaseEmailResult) => {
    setEmailVerified(true);
    setEmailVerifiedLabel(result.email);
    setEmail(result.email);
    setEmailProofToken(result.emailVerificationProofToken);
    setErrorMsg(null);
  };

  const handleDocUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'aadhaar' | 'pan'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_DOC_BYTES) {
      setErrorMsg(`${target.toUpperCase()} document must be smaller than 900 KB.`);
      e.target.value = '';
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setErrorMsg('Please upload a JPG, PNG, WebP, or PDF file.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (target === 'aadhaar') {
        setAadhaarDocName(file.name);
        setAadhaarDocDataUrl(dataUrl);
      } else {
        setPanDocName(file.name);
        setPanDocDataUrl(dataUrl);
      }
      setErrorMsg(null);
    };
    reader.readAsDataURL(file);
  };

  const validateStep1 = (): boolean => {
    setErrorMsg(null);
    const cleanEmail = email.trim().toLowerCase();
    const digits = mobileNumber.replace(/\D/g, '').slice(-10);
    const pin = pincode.replace(/\D/g, '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid primary Email ID.');
      return false;
    }
    if (verificationPolicy.requireEmailVerification && !emailVerified) {
      setErrorMsg('Please verify your primary Email ID using the verification link before continuing to Step 2.');
      return false;
    }
    if (digits.length !== 10) {
      setErrorMsg('Please enter a valid 10-digit mobile number.');
      return false;
    }
    if (verificationPolicy.requireMobileVerification && !mobileVerified) {
      setErrorMsg('Please verify your mobile number via SMS OTP before continuing to Step 2.');
      return false;
    }
    if (!fullName.trim() || fullName.trim().length < 2) {
      setErrorMsg('Please enter your Full Name.');
      return false;
    }
    if (!addressLine.trim() || addressLine.trim().length < 6) {
      setErrorMsg('Please enter your complete residential address.');
      return false;
    }
    if (!city.trim()) {
      setErrorMsg('Please enter your city / town.');
      return false;
    }
    if (!stateName.trim()) {
      setErrorMsg('Please select your state.');
      return false;
    }
    if (pin.length !== 6) {
      setErrorMsg('Please enter a valid 6-digit pincode.');
      return false;
    }
    return true;
  };

  const handleContinueToStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep1()) return;
    if (!confirmMobileNumber) {
      setConfirmMobileNumber(mobileNumber.replace(/\D/g, '').slice(-10));
    }
    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanAadhaar = aadhaarNumber.replace(/\D/g, '');
    const cleanPan = panNumber.trim().toUpperCase();
    const cleanAltEmail = alternateEmail.trim().toLowerCase();
    const cleanConfirmDigits = confirmMobileNumber.replace(/\D/g, '').slice(-10);

    if (cleanAadhaar.length !== 12) {
      setErrorMsg('Aadhaar Card Number must be exactly 12 digits.');
      return;
    }
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      setErrorMsg('PAN Card Number must follow format ABCDE1234F (5 letters, 4 digits, 1 letter).');
      return;
    }
    if (!dateOfBirth) {
      setErrorMsg('Please select your Date of Birth.');
      return;
    }
    if (!isAtLeast18(dateOfBirth)) {
      setErrorMsg('Applicant must be at least 18 years old.');
      return;
    }
    if (cleanAltEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanAltEmail)) {
      setErrorMsg('Please enter a valid Alternate Email ID.');
      return;
    }
    if (cleanConfirmDigits.length !== 10) {
      setErrorMsg('Please enter a valid 10-digit Mobile Number.');
      return;
    }
    if (password.trim().length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Password and Confirm Password do not match.');
      return;
    }

    const ackText =
      'I consent and acknowledge that all personal, identity (Aadhaar/PAN), and contact details submitted are accurate, and I understand my account remains locked until reviewed and approved by HR.';

    void confirmAction({
      action: `submit internal operational user registration for "${fullName.trim()}"`,
      module: 'employee_hr',
      targetId: email.trim().toLowerCase(),
      acknowledgementText: ackText,
      onConfirm: () => {
        const res = submitInternalStaffApplication({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          mobileNumber: mobileNumber.replace(/\D/g, '').slice(-10),
          mobileVerified,
          mobileVerifiedE164: mobileVerifiedE164 || undefined,
          addressLine: addressLine.trim(),
          city: city.trim(),
          state: stateName.trim(),
          pincode: pincode.replace(/\D/g, '').slice(0, 6),
          aadhaarNumber: cleanAadhaar,
          aadhaarDocName: aadhaarDocName || undefined,
          aadhaarDocDataUrl: aadhaarDocDataUrl || undefined,
          panNumber: cleanPan,
          panDocName: panDocName || undefined,
          panDocDataUrl: panDocDataUrl || undefined,
          gender,
          dateOfBirth,
          maritalStatus,
          alternateEmail: cleanAltEmail,
          confirmMobileNumber: cleanConfirmDigits,
          password: password.trim(),
          consentAcknowledgementText: ackText,
        });

        if (!res.success || !res.application) {
          setErrorMsg(res.message);
          return { success: false, message: res.message };
        }

        setSubmittedApp(res.application);
        setStep(3);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return { success: true, message: res.message };
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 overflow-y-auto flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={step === 2 ? () => setStep(1) : handleBackToLogin}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">{step === 2 ? 'Back to Step 1' : 'Operational Login'}</span>
          </button>
          <span className="text-slate-300">|</span>
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              <UserPlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                {brandingSettings?.brandName || 'Javed Electronics'} · Internal Staff Registration
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClose}
          className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
        >
          {isAuthenticated ? 'Back to Workspace' : 'Close'}
        </button>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-6 sm:py-8 space-y-5">
        {/* Title & Single-Source Notice */}
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Internal Operational User Registration
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Single official registration portal for all internal operational staff. Applications are reviewed and approved by HR before Employee ID, store, role, and login access are issued.
          </p>
        </div>

        {/* 3-Step Progress Indicator */}
        <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 grid grid-cols-3 gap-2">
          {[
            { num: 1, label: 'Basic & Verify' },
            { num: 2, label: 'KYC & Credentials' },
            { num: 3, label: 'HR Approval' },
          ].map((s) => {
            const isActive = step === s.num;
            const isDone = step > s.num;
            return (
              <div
                key={s.num}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-bold transition ${
                  isDone
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : isActive
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] shrink-0 ${
                    isDone
                      ? 'bg-emerald-600 text-white'
                      : isActive
                      ? 'bg-white text-slate-900'
                      : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  {isDone ? <CheckCircle2 className="w-3.5 h-3.5" /> : s.num}
                </span>
                <span className="truncate">{s.label}</span>
              </div>
            );
          })}
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* STEP 1: EMAIL, MOBILE + VERIFICATION, FULL NAME, ADDRESS + PINCODE */}
        {step === 1 && (
          <form
            onSubmit={handleContinueToStep2}
            className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <User className="w-4 h-4 text-slate-800" />
              <h2 className="text-sm font-bold text-slate-900">
                Step 1: Contact, Verification &amp; Address
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name as per Aadhaar"
                    className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div className="sm:col-span-2 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-700" />
                    <span>
                      {verificationPolicy.requireEmailVerification
                        ? 'Primary Email ID & Verification *'
                        : 'Primary Email ID *'}
                    </span>
                  </label>
                  {verificationPolicy.requireEmailVerification ? (
                    emailVerified && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verified
                      </span>
                    )
                  ) : (
                    <span className="text-[11px] font-medium text-amber-700">
                      Verification bypassed by Admin
                    </span>
                  )}
                </div>

                {verificationPolicy.requireEmailVerification ? (
                  <FirebaseEmailVerificationBox
                    purpose="employee_registration"
                    email={email}
                    onEmailChange={(val) => {
                      setEmail(val);
                      if (emailVerified) {
                        setEmailVerified(false);
                        setEmailVerifiedLabel(null);
                        setEmailProofToken(null);
                      }
                    }}
                    password={password}
                    onPasswordChange={(val) => {
                      setPassword(val);
                      if (!confirmPassword) setConfirmPassword('');
                    }}
                    showInlinePasswordIfEmpty={true}
                    isVerified={emailVerified}
                    verifiedEmailLabel={emailVerifiedLabel}
                    onVerified={handleEmailVerified}
                    onInvalidateVerification={() => {
                      setEmailVerified(false);
                      setEmailVerifiedLabel(null);
                      setEmailProofToken(null);
                    }}
                    onError={(msg) => setErrorMsg(msg)}
                    label="Verify email via Firebase verification link"
                    placeholder="name@example.com"
                  />
                ) : (
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                )}
                <p className="text-[11px] text-slate-500">
                  This email will be used as your operational login ID once approved by HR.
                </p>
              </div>
            </div>

            {/* Mobile Number + SMS OTP Verification */}
            <div className="space-y-2 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-700" />
                  <span>
                    {verificationPolicy.requireMobileVerification
                      ? 'Mobile Number & OTP Verification *'
                      : 'Mobile Number *'}
                  </span>
                </label>
                {verificationPolicy.requireMobileVerification ? (
                  mobileVerified && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified
                    </span>
                  )
                ) : (
                  <span className="text-[11px] font-medium text-amber-700">
                    OTP bypassed by Admin
                  </span>
                )}
              </div>

              {verificationPolicy.requireMobileVerification ? (
                <FirebaseMobileVerificationBox
                  purpose="employee_registration"
                  role="applicant"
                  mobileNumber={mobileNumber}
                  onMobileNumberChange={(val) => {
                    setMobileNumber(val);
                    if (mobileVerified) {
                      setMobileVerified(false);
                      setMobileVerifiedE164(null);
                    }
                  }}
                  displayName={fullName || undefined}
                  email={email || undefined}
                  isVerified={mobileVerified}
                  verifiedPhoneLabel={mobileVerifiedE164}
                  onVerified={handleMobileVerified}
                  onInvalidateVerification={() => {
                    setMobileVerified(false);
                    setMobileVerifiedE164(null);
                  }}
                  onError={(msg) => setErrorMsg(msg)}
                  label="Enter 10-digit mobile number and verify via SMS OTP"
                  actionButtonText="Send OTP & Verify Mobile"
                />
              ) : (
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm font-mono border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              )}
            </div>

            {/* Address including Pincode */}
            <div className="space-y-3 pt-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <MapPin className="w-3.5 h-3.5 text-slate-700" />
                <span>Residential Address (Including Pincode) *</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Street Address / Flat / Landmark *
                </label>
                <textarea
                  required
                  rows={2}
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  placeholder="House/Flat No., Building, Street, Area, Landmark"
                  className="w-full px-3 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    City / District *
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Palghar"
                    className="w-full px-3 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    State *
                  </label>
                  <select
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pincode (6 Digits) *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="e.g. 401209"
                    className="w-full px-3 py-2.5 text-xs sm:text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleBackToLogin}
                className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                <span>Next: KYC &amp; Account Setup</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: AADHAAR, PAN, GENDER, DOB, MARITAL STATUS, ALT EMAIL, MOBILE, PASSWORD & SUBMIT */}
        {step === 2 && (
          <form
            onSubmit={handleFinalSubmit}
            className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <h2 className="text-sm font-bold text-slate-900">
                  Step 2: Identity (KYC), Personal Details &amp; Password
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Mobile Verified
              </span>
            </div>

            {/* Aadhaar & PAN */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <label className="block text-xs font-bold text-slate-800">
                  Aadhaar Card Number *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={12}
                  value={aadhaarNumber}
                  onChange={(e) => setAadhaarNumber(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  placeholder="12-digit Aadhaar number"
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-dashed border-slate-300 text-[11px] font-semibold text-slate-600 hover:border-slate-500 cursor-pointer">
                  <span className="flex items-center gap-1.5 truncate">
                    {aadhaarDocName ? (
                      <>
                        <FileText className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate text-emerald-700">{aadhaarDocName}</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span>Upload Aadhaar (optional)</span>
                      </>
                    )}
                  </span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => handleDocUpload(e, 'aadhaar')}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="space-y-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <label className="block text-xs font-bold text-slate-800">
                  PAN Card Number *
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={panNumber}
                  onChange={(e) =>
                    setPanNumber(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))
                  }
                  placeholder="ABCDE1234F"
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono uppercase bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-dashed border-slate-300 text-[11px] font-semibold text-slate-600 hover:border-slate-500 cursor-pointer">
                  <span className="flex items-center gap-1.5 truncate">
                    {panDocName ? (
                      <>
                        <FileText className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate text-emerald-700">{panDocName}</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span>Upload PAN (optional)</span>
                      </>
                    )}
                  </span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => handleDocUpload(e, 'pan')}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {/* Gender, DOB, Marital Status */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gender *
                </label>
                <select
                  required
                  value={gender}
                  onChange={(e) => setGender(e.target.value as InternalGender)}
                  className="w-full px-3 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Date of Birth *
                </label>
                <input
                  type="date"
                  required
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Marital Status *
                </label>
                <select
                  required
                  value={maritalStatus}
                  onChange={(e) => setMaritalStatus(e.target.value as InternalMaritalStatus)}
                  className="w-full px-3 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                >
                  <option value="single">Single</option>
                  <option value="married">Married</option>
                  <option value="divorced">Divorced</option>
                  <option value="widowed">Widowed</option>
                </select>
              </div>
            </div>

            {/* Alternate Email & Mobile Number */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alternate Email ID
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={alternateEmail}
                    onChange={(e) => setAlternateEmail(e.target.value)}
                    placeholder="alternate@example.com"
                    className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mobile Number (Confirm / Alternate) *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={10}
                    value={confirmMobileNumber}
                    onChange={(e) =>
                      setConfirmMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    placeholder="10-digit mobile number"
                    className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Set Password & Confirm Password */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Set Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-9 pr-10 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full pl-9 pr-10 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {confirmPassword && password !== confirmPassword && (
                  <p className="text-[11px] font-semibold text-rose-600 mt-1">
                    Passwords do not match.
                  </p>
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                After submission, your application will be sent to the <strong>HR Dashboard</strong> with status <strong>Waiting for Approval</strong>. Once approved, HR will auto-assign your <strong>Employee ID</strong>, store, role, and portal access.
              </span>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setStep(1);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Previous Step</span>
              </button>

              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Submit Registration</span>
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: WAITING FOR APPROVAL */}
        {step === 3 && submittedApp && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
              <Clock className="w-8 h-8 text-amber-600" />
            </div>

            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold">
                <span>Waiting for HR Approval</span>
              </div>
              <h2 className="text-xl font-extrabold text-slate-900">
                Registration Submitted Successfully
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                Your application has been recorded in the HR Dashboard. You will receive your auto-assigned <strong>Employee ID</strong>, assigned store, role, and login access once HR reviews and approves your profile.
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-left text-xs space-y-2 max-w-md mx-auto">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <span className="text-slate-500 font-semibold">Application Ref ID</span>
                <span className="font-mono font-extrabold text-slate-900">
                  {submittedApp.applicationRef}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Full Name</span>
                <span className="font-semibold text-slate-900">{submittedApp.fullName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Login Email</span>
                <span className="font-mono text-slate-900">{submittedApp.email}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Verified Mobile</span>
                <span className="font-mono text-emerald-700 font-semibold">
                  {submittedApp.mobileNumber} (Verified)
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Address</span>
                <span className="text-slate-900 text-right">
                  {submittedApp.city}, {submittedApp.state} - {submittedApp.pincode}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Aadhaar / PAN</span>
                <span className="font-mono text-slate-900">
                  {maskAadhaar(submittedApp.aadhaarNumber)} · {maskPan(submittedApp.panNumber)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Submitted At</span>
                <span className="text-slate-700">
                  {new Date(submittedApp.createdAt).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleBackToLogin}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                Go to Operational Login
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Register Another Staff
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
