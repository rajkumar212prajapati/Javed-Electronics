import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../../context/StoreContext';
import { INDIAN_STATES_AND_UTS } from '../../utils/indiaStates';
import {
  fetchPublishedLegalDocuments,
  submitUserLegalConsent,
} from '../../services/legalService';
import type { PublishedLegalDocumentView } from '../../types/legal';
import { recordUserGranularConsent } from '../../services/complianceService';
import { LegalDocumentRenderer } from './LegalDocumentRenderer';
import {
  X,
  Lock,
  Mail,
  User,
  Phone,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ShoppingBag,
  MessageCircle,
  Smartphone,
} from 'lucide-react';
import { FirebaseMobileVerificationBox } from './FirebaseMobileVerificationBox';
import { FirebaseEmailVerificationBox } from './FirebaseEmailVerificationBox';
import { useVerificationPolicy } from '../../services/verificationPolicyService';
import type { VerifiedFirebasePhoneResult } from '../../services/firebasePhoneAuth';
import type { VerifiedFirebaseEmailResult } from '../../services/firebaseEmailAuth';

/**
 * Dedicated Customer Login & Customer Registration Page / Modal.
 * Strictly separated from Operational Login & Operational Registration.
 */
export const AuthModal: React.FC = () => {
  const {
    activeModal,
    setActiveModal,
    authInitialMode,
    loginUser,
    loginCustomerByVerifiedPhone,
    registerCustomer,
    accounts,
    postLoginRedirectTarget,
    setPostLoginRedirectTarget,
    orderSecurityNotice,
    setOrderSecurityNotice,
  } = useStore();

  const [authMode, setAuthMode] = useState<'customer_login' | 'customer_register'>(
    authInitialMode === 'customer_register' ? 'customer_register' : 'customer_login'
  );
  const { policy: verificationPolicy } = useVerificationPolicy();
  const [loginMethod, setLoginMethod] = useState<'password' | 'firebase_mobile'>('password');
  const [mobileLoginPhone, setMobileLoginPhone] = useState('');
  const [mobileLoginVerified, setMobileLoginVerified] = useState(false);
  const [mobileLoginE164, setMobileLoginE164] = useState<string | null>(null);

  const [showPassword, setShowPassword] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Customer Login form fields
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Customer Registration form fields & verification state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regEmailVerified, setRegEmailVerified] = useState(false);
  const [regEmailVerifiedLabel, setRegEmailVerifiedLabel] = useState<string | null>(null);
  const [, setRegEmailProofToken] = useState<string | null>(null);
  const [regPhone, setRegPhone] = useState('');
  const [regPhoneVerified, setRegPhoneVerified] = useState(false);
  const [regPhoneE164, setRegPhoneE164] = useState<string | null>(null);
  const [, setRegPhoneProofToken] = useState<string | null>(null);
  const [isMobileOnWhatsapp, setIsMobileOnWhatsapp] = useState(false);
  const [regWhatsappNumber, setRegWhatsappNumber] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regCity, setRegCity] = useState('Nalasopara');
  const [regState, setRegState] = useState('Maharashtra');
  const [regDistrict, setRegDistrict] = useState('');
  const [regPincode, setRegPincode] = useState('401209');
  const [regAddress, setRegAddress] = useState('');

  // Mandatory Legal Terms & Privacy Policy consent state (ALWAYS unchecked by default)
  const [acceptedMandatoryTerms, setAcceptedMandatoryTerms] = useState(false);
  // Optional Marketing & Promotional Alerts consent state (ALWAYS separate & unchecked by default)
  const [acceptedMarketingConsent, setAcceptedMarketingConsent] = useState(false);
  const [mandatoryLegalDocs, setMandatoryLegalDocs] = useState<PublishedLegalDocumentView[]>([]);
  const [previewLegalDoc, setPreviewLegalDoc] = useState<PublishedLegalDocumentView | null>(null);
  const modalBodyRef = useRef<HTMLDivElement | null>(null);

  const setActiveModalRef = useRef(setActiveModal);
  setActiveModalRef.current = setActiveModal;

  // If staff_login was ever requested on 'auth', redirect immediately to the separate Operational Login page
  useEffect(() => {
    if (activeModal === 'auth') {
      if (authInitialMode === 'staff_login') {
        setActiveModalRef.current('operational_login');
        return;
      }
      setAuthMode(authInitialMode === 'customer_register' ? 'customer_register' : 'customer_login');
      setStatusMessage(null);
      setAcceptedMandatoryTerms(false);
      setAcceptedMarketingConsent(false);
      fetchPublishedLegalDocuments({ mandatoryOnly: true, role: 'customer' })
        .then((docs) => setMandatoryLegalDocs(docs))
        .catch(() => {
          // Will retry on submit if needed
        });
    }
  }, [activeModal, authInitialMode]);

  if (activeModal !== 'auth') return null;

  const handleClose = () => {
    setActiveModal(null);
    setStatusMessage(null);
    setMobileLoginVerified(false);
    setMobileLoginE164(null);
    setRegPhoneVerified(false);
    setRegPhoneE164(null);
    setRegPhoneProofToken(null);
    setRegEmailVerified(false);
    setRegEmailVerifiedLabel(null);
    setRegEmailProofToken(null);
  };

  const switchAuthMode = (mode: 'customer_login' | 'customer_register') => {
    setAuthMode(mode);
    setStatusMessage(null);
    if (modalBodyRef.current) {
      modalBodyRef.current.scrollTop = 0;
    }
  };

  const handleFirebaseCustomerPhoneLogin = async (result: VerifiedFirebasePhoneResult) => {
    setStatusMessage(null);

    // Block operational staff from signing in on Customer Login modal
    const matchedStaff = accounts.find(
      (acc) =>
        acc.role !== 'customer' &&
        acc.phone.replace(/\D/g, '').slice(-10) === result.mobile10.slice(-10)
    );
    if (matchedStaff) {
      setStatusMessage({
        type: 'error',
        text: 'Operational & Staff accounts must sign in from the separate Operational Login page.',
      });
      return;
    }

    const localLoginRes = loginCustomerByVerifiedPhone(result.mobile10, result.firebaseUid);
    if (!localLoginRes.success) {
      setMobileLoginVerified(false);
      setStatusMessage({ type: 'error', text: localLoginRes.message });
      return;
    }

    // Establish server customer RBAC session cookie (non-blocking if local demo customer)
    void fetch('/api/auth/firebase-phone/customer-login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'include',
      body: JSON.stringify({
        idToken: result.idToken,
        mobileNumber: result.mobile10,
        displayName: localLoginRes.user?.name,
      }),
    }).catch(() => {
      // ignore non-blocking fallback
    });

    setMobileLoginVerified(true);
    setMobileLoginE164(result.phoneNumberE164);
    setStatusMessage({ type: 'success', text: localLoginRes.message });
    const redirectAfterLogin = postLoginRedirectTarget;
    setPostLoginRedirectTarget(null);
    setOrderSecurityNotice(null);
    setTimeout(() => {
      if (redirectAfterLogin === 'order_tracking' || redirectAfterLogin === 'customer_account') {
        setActiveModal(redirectAfterLogin);
      } else {
        handleClose();
      }
    }, 700);
  };

  // Submit Customer Login (strictly Customer role only)
  const handleCustomerLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    if (!loginIdentifier.trim() || !loginPassword.trim()) {
      setStatusMessage({ type: 'error', text: 'Please enter your email or phone and password.' });
      return;
    }

    // Verify account is a Customer account before signing in
    const cleanId = loginIdentifier.trim().toLowerCase();
    const matchedAcc = accounts.find((acc) => {
      const emailMatch = acc.email.toLowerCase() === cleanId;
      const phoneMatch = acc.phone.replace(/[^0-9]/g, '') === cleanId.replace(/[^0-9]/g, '');
      const idMatch = acc.id.toLowerCase() === cleanId;
      const prefixMatch = acc.email.toLowerCase().split('@')[0] === cleanId;
      return emailMatch || phoneMatch || idMatch || prefixMatch;
    });

    if (matchedAcc && matchedAcc.role !== 'customer') {
      setStatusMessage({
        type: 'error',
        text: 'Operational & Staff accounts must sign in from the separate Operational Login page.',
      });
      return;
    }

    const res = loginUser(loginIdentifier, loginPassword);
    if (res.success) {
      setStatusMessage({ type: 'success', text: res.message });
      const redirectAfterLogin = postLoginRedirectTarget;
      setPostLoginRedirectTarget(null);
      setOrderSecurityNotice(null);
      setTimeout(() => {
        if (redirectAfterLogin === 'order_tracking' || redirectAfterLogin === 'customer_account') {
          setActiveModal(redirectAfterLogin);
        } else {
          handleClose();
        }
      }, 650);
    } else {
      setStatusMessage({ type: 'error', text: res.message });
    }
  };

  // Complete Customer Registration after real Firebase Email & Mobile verification
  const handleCustomerRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    if (!regName.trim() || !regEmail.trim() || !regPhone.trim() || !regPassword.trim()) {
      setStatusMessage({ type: 'error', text: 'Please fill in all required registration fields.' });
      return;
    }

    if (regPassword.length < 6) {
      setStatusMessage({ type: 'error', text: 'Password should be at least 6 characters long.' });
      return;
    }

    if (!acceptedMandatoryTerms) {
      setStatusMessage({
        type: 'error',
        text: 'You must read and agree to the Terms & Conditions and Privacy Policy of Javed Electronics before registering.',
      });
      return;
    }

    if (verificationPolicy.requireEmailVerification && !regEmailVerified) {
      setStatusMessage({
        type: 'error',
        text: 'Please verify your email address via Firebase Email Verification before registering.',
      });
      return;
    }

    if (verificationPolicy.requireMobileVerification && !regPhoneVerified) {
      setStatusMessage({
        type: 'error',
        text: 'Please verify your mobile number via Firebase SMS OTP before continuing.',
      });
      return;
    }

    const res = registerCustomer({
      name: regName,
      email: regEmail,
      phone: regPhone,
      isMobileOnWhatsapp,
      whatsappNumber: isMobileOnWhatsapp ? regPhone : regWhatsappNumber.trim() || undefined,
      password: regPassword,
      state: regState,
      district: regDistrict,
      city: regCity,
      pincode: regPincode,
      addressLine: regAddress,
    });

    if (res.success) {
      // Record authoritative server-timestamped legal consent for newly registered customer
      if (res.user && acceptedMandatoryTerms) {
        const versionIds = mandatoryLegalDocs.map((d) => d.versionId);
        if (versionIds.length > 0) {
          void submitUserLegalConsent({
            userId: res.user.id,
            userName: res.user.name,
            userIdentifier: res.user.email || regEmail,
            userRole: res.user.role || 'customer',
            versionIds,
            explicitlyChecked: true,
          }).catch(() => {
            // If offline/transient failure, LegalConsentGateModal will prompt cleanly
          });
        }
        void recordUserGranularConsent({
          userId: res.user.id,
          userRole: res.user.role || 'customer',
          purpose: 'registration_terms',
          isMandatory: true,
          sourceForm: 'customer_registration_modal',
          policyType: 'terms',
          policyVersionId: mandatoryLegalDocs.find((d) => d.documentType === 'terms')?.versionId || null,
          policyVersionLabel: String(
            mandatoryLegalDocs.find((d) => d.documentType === 'terms')?.versionNumber || '1.0'
          ),
          explicitlyChecked: true,
        }).catch(() => {});
        if (acceptedMarketingConsent) {
          void recordUserGranularConsent({
            userId: res.user.id,
            userRole: res.user.role || 'customer',
            purpose: 'marketing_whatsapp',
            isMandatory: false,
            sourceForm: 'customer_registration_modal',
            policyType: 'privacy',
            policyVersionId: mandatoryLegalDocs.find((d) => d.documentType === 'privacy')?.versionId || null,
            policyVersionLabel: String(
              mandatoryLegalDocs.find((d) => d.documentType === 'privacy')?.versionNumber || '1.0'
            ),
            explicitlyChecked: true,
          }).catch(() => {});
        }
      }
      setStatusMessage({
        type: 'success',
        text: `Email and mobile verified! Welcome, ${res.user?.name || regName}.`,
      });
      setTimeout(() => {
        handleClose();
      }, 900);
    } else {
      setStatusMessage({ type: 'error', text: res.message });
    }
  };

  return (
    <div className="fixed inset-0 z-[120] overflow-y-auto bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 relative my-auto max-h-[90dvh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* Customer Portal Top Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50/80 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black shadow-sm">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                {authMode === 'customer_login' ? 'Customer Sign In' : 'Create Customer Account'}
              </h3>
              <p className="text-xs text-slate-500">
                {authMode === 'customer_login'
                  ? 'Access your orders, wishlist & fast doorstep delivery'
                  : 'Register for quick checkout, warranty tracking & rewards'}
              </p>
            </div>
          </div>

          <button
            onClick={handleClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 bg-white hover:bg-slate-100 rounded-lg border border-slate-200 cursor-pointer transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Redirect Notice when gated from Orders / Tracking */}
        {orderSecurityNotice && !statusMessage && (
          <div className="mx-4 sm:mx-6 mt-4 p-3 rounded-xl text-xs font-semibold flex items-center gap-2 bg-blue-50 text-blue-800 border border-blue-200">
            <Lock className="w-4 h-4 text-blue-600 shrink-0" />
            <span>{orderSecurityNotice}</span>
          </div>
        )}

        {/* Status Alert Notification */}
        {statusMessage && (
          <div
            className={`mx-4 sm:mx-6 mt-4 p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
              statusMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span className="break-words flex-1">{statusMessage.text}</span>
          </div>
        )}

        {/* Scrollable Form Body */}
        <div ref={modalBodyRef} className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
          {/* TAB 1: CUSTOMER LOGIN */}
          {authMode === 'customer_login' && (
            <div className="space-y-3.5">
              {/* Login Method Switcher */}
              <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('password');
                    setStatusMessage(null);
                  }}
                  className={`py-1.5 px-2 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    loginMethod === 'password'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Login with Password</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('firebase_mobile');
                    setStatusMessage(null);
                  }}
                  className={`py-1.5 px-2 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    loginMethod === 'firebase_mobile'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Login with OTP</span>
                </button>
              </div>

              {loginMethod === 'firebase_mobile' ? (
                <div className="space-y-3">
                  <FirebaseMobileVerificationBox
                    purpose="customer_login"
                    role="customer"
                    label="Sign In with Registered Mobile Number"
                    actionButtonText="Verify & Sign In"
                    mobileNumber={mobileLoginPhone}
                    onMobileNumberChange={(val) => {
                      setMobileLoginPhone(val);
                      setMobileLoginVerified(false);
                      setMobileLoginE164(null);
                    }}
                    isVerified={mobileLoginVerified}
                    verifiedPhoneLabel={mobileLoginE164}
                    onVerified={(res) => {
                      void handleFirebaseCustomerPhoneLogin(res);
                    }}
                    onInvalidateVerification={() => {
                      setMobileLoginVerified(false);
                      setMobileLoginE164(null);
                    }}
                    onError={(msg) => setStatusMessage({ type: 'error', text: msg })}
                  />

                  <div className="text-center pt-1">
                    <span className="text-xs text-slate-500">Don&apos;t have an account yet? </span>
                    <button
                      type="button"
                      onClick={() => switchAuthMode('customer_register')}
                      className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      Register here
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleCustomerLoginSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address or Mobile Phone
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="e.g. sameer.siddiqui@example.com or 9839277102"
                        className="w-full text-xs pl-9 pr-3 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your customer password"
                        className="w-full text-xs pl-9 pr-10 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 mt-2"
                  >
                    <span>Sign In as Customer</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <div className="text-center pt-2">
                    <span className="text-xs text-slate-500">Don&apos;t have an account yet? </span>
                    <button
                      type="button"
                      onClick={() => switchAuthMode('customer_register')}
                      className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      Register here
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* TAB 2: CUSTOMER SELF-REGISTRATION WITH REAL FIREBASE EMAIL & MOBILE VERIFICATION */}
          {authMode === 'customer_register' && (
            <div>
              <form onSubmit={handleCustomerRegisterSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="e.g. Rahul Sharma"
                        className="w-full text-xs pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    {verificationPolicy.requireEmailVerification ? (
                      <FirebaseEmailVerificationBox
                        purpose="customer_registration"
                        label="Email Address Verification *"
                        email={regEmail}
                        onEmailChange={(val) => {
                          setRegEmail(val);
                          setRegEmailVerified(false);
                          setRegEmailVerifiedLabel(null);
                          setRegEmailProofToken(null);
                        }}
                        password={regPassword}
                        onPasswordChange={setRegPassword}
                        showInlinePasswordIfEmpty={true}
                        isVerified={regEmailVerified}
                        verifiedEmailLabel={regEmailVerifiedLabel}
                        onVerified={(res: VerifiedFirebaseEmailResult) => {
                          setRegEmailVerified(true);
                          setRegEmailVerifiedLabel(res.email);
                          setRegEmail(res.email);
                          setRegEmailProofToken(res.emailVerificationProofToken);
                          setStatusMessage({
                            type: 'success',
                            text: `Email ${res.email} verified via Firebase Auth.`,
                          });
                        }}
                        onInvalidateVerification={() => {
                          setRegEmailVerified(false);
                          setRegEmailVerifiedLabel(null);
                          setRegEmailProofToken(null);
                        }}
                        onError={(msg) => setStatusMessage({ type: 'error', text: msg })}
                      />
                    ) : (
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label className="block text-xs font-semibold text-slate-700">
                            Email Address <span className="text-rose-500">*</span>
                          </label>
                          <span className="text-[10.5px] font-medium text-amber-700">
                            Verification bypassed by Admin
                          </span>
                        </div>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="email"
                            value={regEmail}
                            onChange={(e) => setRegEmail(e.target.value)}
                            placeholder="name@example.com"
                            className="w-full text-xs pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                            required
                          />
                        </div>
                      </div>
                    )}

                    {verificationPolicy.requireMobileVerification ? (
                      <FirebaseMobileVerificationBox
                        purpose="customer_registration"
                        role="customer"
                        displayName={regName}
                        email={regEmail}
                        label="Mobile Phone Verification *"
                        actionButtonText="Verify Mobile OTP"
                        mobileNumber={regPhone}
                        onMobileNumberChange={(val) => {
                          setRegPhone(val);
                          setRegPhoneVerified(false);
                          setRegPhoneE164(null);
                          setRegPhoneProofToken(null);
                        }}
                        isVerified={regPhoneVerified}
                        verifiedPhoneLabel={regPhoneE164}
                        onVerified={(res) => {
                          setRegPhoneVerified(true);
                          setRegPhoneE164(res.phoneNumberE164);
                          setRegPhoneProofToken(res.phoneVerificationProofToken);
                          setStatusMessage({
                            type: 'success',
                            text: `Mobile ${res.phoneNumberE164} verified via Firebase Phone Auth.`,
                          });
                        }}
                        onInvalidateVerification={() => {
                          setRegPhoneVerified(false);
                          setRegPhoneE164(null);
                          setRegPhoneProofToken(null);
                        }}
                        onError={(msg) => setStatusMessage({ type: 'error', text: msg })}
                      />
                    ) : (
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label className="block text-xs font-semibold text-slate-700">
                            Mobile Number <span className="text-rose-500">*</span>
                          </label>
                          <span className="text-[10.5px] font-medium text-amber-700">
                            OTP bypassed by Admin
                          </span>
                        </div>
                        <div className="relative">
                          <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="tel"
                            value={regPhone}
                            onChange={(e) => setRegPhone(e.target.value)}
                            placeholder="+91 98390 12345"
                            className="w-full text-xs pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                            required
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* WhatsApp Number Availability Checkbox + Optional Separate WhatsApp Number */}
                  <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/90 space-y-2.5">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={isMobileOnWhatsapp}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setIsMobileOnWhatsapp(checked);
                          if (checked) {
                            setRegWhatsappNumber('');
                          }
                        }}
                        className="mt-0.5 w-4 h-4 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                      />
                      <div className="flex-1 min-w-0">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Is this mobile number on WhatsApp?</span>
                        </span>
                        <p className="text-[10px] text-slate-600 mt-0.5">
                          {isMobileOnWhatsapp
                            ? 'Great! We will use your mobile number for WhatsApp order & support updates.'
                            : 'Leave unchecked to enter a different WhatsApp number below (optional).'}
                        </p>
                      </div>
                    </label>

                    {!isMobileOnWhatsapp && (
                      <div className="pt-1 border-t border-emerald-200/70">
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          WhatsApp Number{' '}
                          <span className="text-slate-400 font-normal">(Optional)</span>
                        </label>
                        <div className="relative">
                          <MessageCircle className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="tel"
                            value={regWhatsappNumber}
                            onChange={(e) => setRegWhatsappNumber(e.target.value)}
                            placeholder="+91 98390 12345 (Optional)"
                            className="w-full text-xs pl-9 pr-3 py-2 bg-white border border-emerald-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Create Password (minimum 6 characters) <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Create a secure password"
                        className="w-full text-xs pl-9 pr-10 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        State Name <span className="text-rose-500">*</span>
                      </label>
                      <select
                        required
                        value={regState}
                        onChange={(e) => setRegState(e.target.value)}
                        className="w-full text-xs px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                      >
                        {INDIAN_STATES_AND_UTS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        District Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={regDistrict}
                        onChange={(e) => setRegDistrict(e.target.value)}
                        placeholder="e.g. Palghar"
                        className="w-full text-xs px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">City</label>
                      <input
                        type="text"
                        value={regCity}
                        onChange={(e) => setRegCity(e.target.value)}
                        placeholder="Nalasopara"
                        className="w-full text-xs px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">PIN Code</label>
                      <input
                        type="text"
                        value={regPincode}
                        onChange={(e) => setRegPincode(e.target.value)}
                        placeholder="401209"
                        className="w-full text-xs px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Street / Building Address
                    </label>
                    <input
                      type="text"
                      value={regAddress}
                      onChange={(e) => setRegAddress(e.target.value)}
                      placeholder="House / Flat No., Landmark"
                      className="w-full text-xs px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>

                  {/* Mandatory Terms & Conditions + Privacy Policy Consent Checkbox (Unchecked by Default) */}
                  <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200/90">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={acceptedMandatoryTerms}
                        onChange={(e) => {
                          setAcceptedMandatoryTerms(e.target.checked);
                          setStatusMessage(null);
                        }}
                        className="mt-0.5 w-4 h-4 rounded border-blue-400 text-blue-700 focus:ring-blue-600 cursor-pointer shrink-0"
                        required
                      />
                      <span className="text-[11px] sm:text-xs text-slate-800 leading-relaxed">
                        I have read and agree to the{' '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            const doc =
                              mandatoryLegalDocs.find((d) => d.documentType === 'terms') ||
                              mandatoryLegalDocs[0] ||
                              null;
                            if (doc) setPreviewLegalDoc(doc);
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
                            const doc =
                              mandatoryLegalDocs.find((d) => d.documentType === 'privacy') ||
                              mandatoryLegalDocs[1] ||
                              mandatoryLegalDocs[0] ||
                              null;
                            if (doc) setPreviewLegalDoc(doc);
                          }}
                          className="font-bold text-blue-700 underline hover:text-blue-900 cursor-pointer"
                        >
                          Privacy and Policy
                        </button>{' '}
                        of Javed Electronics.
                      </span>
                    </label>
                  </div>

                  {/* Separate Optional Marketing & Promotional Updates Consent (Unchecked by Default - DPDP Sec. 6) */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={acceptedMarketingConsent}
                        onChange={(e) => setAcceptedMarketingConsent(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 cursor-pointer shrink-0"
                      />
                      <span className="text-[11px] text-slate-600 leading-relaxed">
                        <strong className="text-slate-800">Optional:</strong> Send me promotional
                        offers, festival deals, and newsletter updates via WhatsApp/Email. You can
                        withdraw this optional consent anytime from your Privacy &amp; Data settings.
                      </span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      !acceptedMandatoryTerms ||
                      (verificationPolicy.requireEmailVerification && !regEmailVerified) ||
                      (verificationPolicy.requireMobileVerification && !regPhoneVerified)
                    }
                    className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 mt-2"
                  >
                    <span>
                      {verificationPolicy.requireEmailVerification ||
                      verificationPolicy.requireMobileVerification
                        ? 'Create Verified Account'
                        : 'Create Account'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <div className="text-center pt-1">
                    <span className="text-xs text-slate-500">Already have an account? </span>
                    <button
                      type="button"
                      onClick={() => switchAuthMode('customer_login')}
                      className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      Sign In here
                    </button>
                  </div>
                </form>
            </div>
          )}
        </div>
      </div>

      {/* Inline Published Legal Document Preview Overlay (Preserves Registration Form State) */}
      {previewLegalDoc && (
        <div className="fixed inset-0 z-[130] bg-slate-900/75 flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  {previewLegalDoc.title}{' '}
                  <span className="font-mono text-blue-700">(v{previewLegalDoc.versionNumber})</span>
                </h4>
                <p className="text-[11px] text-slate-500">
                  Effective Date: {previewLegalDoc.effectiveDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewLegalDoc(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
                aria-label="Close document preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              <LegalDocumentRenderer html={previewLegalDoc.contentHtml} />
              <div className="mt-5 pt-3 border-t border-slate-200 text-[10px] font-mono text-slate-400 break-all">
                Document Verification Hash (SHA-256): {previewLegalDoc.contentHash}
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewLegalDoc(null)}
                className="px-4 py-1.5 bg-slate-900 text-white text-xs font-bold rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Return to Registration
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
