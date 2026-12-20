import React, { useState } from 'react';
import {
  X,
  User,
  Building2,
  FileCheck2,
  Landmark,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Upload,
  Trash2,
  ArrowRight,
  ArrowLeft,
  Lock,
  Mail,
} from 'lucide-react';
import {
  registerOperationalEmployeeApi,
  sendEmployeeRegistrationOtpApi,
  verifyEmployeeRegistrationOtpApi,
} from '../../services/employeeOnboardingApi';
import { FirebaseMobileVerificationBox } from '../common/FirebaseMobileVerificationBox';
import type {
  EmploymentType,
  KycDocumentCategory,
  KycDocumentType,
  OperationalEmployeeRecord,
} from '../../types/employeeOnboarding';

interface PendingUploadItem {
  id: string;
  documentCategory: KycDocumentCategory;
  documentType: KycDocumentType;
  fileName: string;
  mimeType: 'image/jpeg' | 'image/jpg' | 'image/png' | 'application/pdf';
  fileSizeBytes: number;
  base64Content: string;
}

interface OperationalEmployeeRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  stores?: Array<{ id: string; name: string; city?: string }>;
}

const KYC_DOC_OPTIONS: Array<{ value: KycDocumentType; label: string; category: KycDocumentCategory }> = [
  { value: 'aadhaar_card', label: 'Aadhaar Card', category: 'kyc' },
  { value: 'pan_card', label: 'PAN Card', category: 'kyc' },
  { value: 'driving_licence', label: 'Driving Licence', category: 'identity' },
  { value: 'voter_id', label: 'Voter ID', category: 'identity' },
  { value: 'passport', label: 'Passport', category: 'identity' },
  { value: 'address_proof', label: 'Address Proof', category: 'address' },
  { value: 'profile_photo', label: 'Profile Photograph', category: 'profile' },
  { value: 'other_hr_approved', label: 'Other HR Approved Document', category: 'other' },
];

const BANK_PROOF_OPTIONS: Array<{ value: KycDocumentType; label: string }> = [
  { value: 'cancelled_cheque', label: 'Cancelled Cheque' },
  { value: 'bank_passbook', label: 'Bank Passbook (Front Page)' },
  { value: 'bank_statement', label: 'Bank Statement' },
];

const ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'application/pdf']);

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf('base64,');
      resolve(idx >= 0 ? result.slice(idx + 7) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export const OperationalEmployeeRegistrationModal: React.FC<OperationalEmployeeRegistrationModalProps> = ({
  isOpen,
  onClose,
  stores = [],
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Personal Info & Contact Verification (ZERO role fields!)
  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [mobileVerified, setMobileVerified] = useState(false);
  const [verifiedMobileE164, setVerifiedMobileE164] = useState<string | null>(null);
  const [firebasePhoneProofToken, setFirebasePhoneProofToken] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [emailOtp, setEmailOtp] = useState('');
  const [emailHint, setEmailHint] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [residentialAddress, setResidentialAddress] = useState('');

  // Step 2: Work Information (Requested location only — NO role, NO department, NO permissions)
  const [companyEntity, setCompanyEntity] = useState('Javed Electronics Retail Pvt Ltd');
  const [requestedCity, setRequestedCity] = useState('Mumbai / Palghar');
  const [requestedZone, setRequestedZone] = useState('');
  const [preferredStoreId, setPreferredStoreId] = useState(stores[0]?.id || 'STORE-MAIN-01');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('permanent');
  const [joiningDate, setJoiningDate] = useState('');
  const [hrProvidedEmployeeId, setHrProvidedEmployeeId] = useState('');

  // Step 3: KYC Information & Private Documents
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [selectedKycDocType, setSelectedKycDocType] = useState<KycDocumentType>('aadhaar_card');
  const [documents, setDocuments] = useState<PendingUploadItem[]>([]);

  // Step 4: Bank & Payout Details + Bank Proof
  const [accountHolderName, setAccountHolderName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [branchName, setBranchName] = useState('');
  const [selectedBankProofType, setSelectedBankProofType] = useState<KycDocumentType>('cancelled_cheque');

  // Step 5: Submitted Application Summary
  const [submittedEmployee, setSubmittedEmployee] = useState<OperationalEmployeeRecord | null>(null);

  if (!isOpen) return null;

  const handleSendOtp = async (channel: 'email') => {
    setError(null);
    const target = email;
    try {
      const res = await sendEmployeeRegistrationOtpApi({ channel, target });
      setEmailHint(res.verificationHintCode || null);
    } catch (err: any) {
      setError(err?.message || `Unable to send ${channel} verification code.`);
    }
  };

  const handleVerifyOtp = async (channel: 'email') => {
    setError(null);
    try {
      await verifyEmployeeRegistrationOtpApi({ channel, target: email, otp: emailOtp });
      setEmailVerified(true);
    } catch (err: any) {
      setError(err?.message || `Unable to verify ${channel} code.`);
    }
  };

  const handleAttachFile = async (
    file: File | undefined,
    docType: KycDocumentType,
    category: KycDocumentCategory
  ) => {
    setError(null);
    if (!file) return;
    const mime = file.type.toLowerCase();
    if (!ALLOWED_MIME.has(mime)) {
      setError('Unsupported file format. Only JPG, JPEG, PNG, and PDF files are allowed.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('File exceeds maximum allowed size of 10 MB.');
      return;
    }
    try {
      const base64Content = await readFileAsBase64(file);
      const item: PendingUploadItem = {
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        documentCategory: category,
        documentType: docType,
        fileName: file.name,
        mimeType: mime as PendingUploadItem['mimeType'],
        fileSizeBytes: file.size,
        base64Content,
      };
      setDocuments((prev) => [...prev, item]);
    } catch (err: any) {
      setError(err?.message || 'Unable to process selected document.');
    }
  };

  const removeDocument = (id: string) => {
    setDocuments((prev) => prev.filter((d) => d.id !== id));
  };

  const validateAndNext = () => {
    setError(null);
    if (step === 1) {
      if (fullName.trim().length < 2) return setError('Please enter your full name.');
      if (!/^\d{10}$/.test(mobileNumber.replace(/\D/g, '').slice(-10))) {
        return setError('Please enter a valid 10-digit mobile number.');
      }
      if (!mobileVerified || !firebasePhoneProofToken) {
        return setError('Please verify your mobile number via Firebase SMS OTP before continuing.');
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Please enter a valid email address.');
      if (password.length < 8) return setError('Password must be at least 8 characters.');
      if (password !== confirmPassword) return setError('Password and Confirm Password do not match.');
      if (residentialAddress.trim().length < 5) return setError('Please enter your residential address.');
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!requestedCity.trim() || !requestedZone.trim()) {
        return setError('Requested working city and zone are required.');
      }
      setStep(3);
      return;
    }
    if (step === 3) {
      const cleanAadhaar = aadhaarNumber.replace(/\D/g, '');
      if (cleanAadhaar && !/^\d{12}$/.test(cleanAadhaar)) {
        return setError('Aadhaar number must be 12 digits.');
      }
      const cleanPan = panNumber.trim().toUpperCase();
      if (cleanPan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(cleanPan)) {
        return setError('PAN number format is invalid (e.g., ABCDE1234F).');
      }
      setStep(4);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanAcc = accountNumber.replace(/\D/g, '');
    const cleanConfirmAcc = confirmAccountNumber.replace(/\D/g, '');
    const cleanIfsc = ifscCode.trim().toUpperCase();

    if (cleanAcc) {
      if (cleanAcc.length < 8 || cleanAcc.length > 20) {
        return setError('Bank account number must be 8–20 digits.');
      }
      if (cleanAcc !== cleanConfirmAcc) {
        return setError('Bank Account Number and Confirm Account Number do not match.');
      }
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
        return setError('Please enter a valid 11-character IFSC code.');
      }
      if (!accountHolderName.trim() || !bankName.trim()) {
        return setError('Account holder name and bank name are required.');
      }
    }

    setSubmitting(true);
    try {
      const res = await registerOperationalEmployeeApi({
        fullName: fullName.trim(),
        mobileNumber: mobileNumber.replace(/\D/g, '').slice(-10),
        firebasePhoneProofToken: firebasePhoneProofToken || undefined,
        email: email.trim().toLowerCase(),
        emailVerificationOtp: emailVerified ? undefined : emailOtp.trim() || undefined,
        password,
        dateOfBirth: dateOfBirth || undefined,
        residentialAddress: residentialAddress.trim(),
        companyEntity: companyEntity.trim(),
        requestedCity: requestedCity.trim(),
        requestedZone: requestedZone.trim(),
        preferredStoreId: preferredStoreId || undefined,
        employmentType,
        joiningDate: joiningDate || undefined,
        hrProvidedEmployeeId: hrProvidedEmployeeId.trim() || undefined,
        aadhaarNumber: aadhaarNumber.replace(/\D/g, '') || undefined,
        panNumber: panNumber.trim().toUpperCase() || undefined,
        bankDetails: cleanAcc
          ? {
              accountHolderName: accountHolderName.trim(),
              accountNumber: cleanAcc,
              confirmAccountNumber: cleanConfirmAcc,
              ifscCode: cleanIfsc,
              bankName: bankName.trim(),
              branchName: branchName.trim(),
            }
          : undefined,
        documents: documents.map((d) => ({
          documentCategory: d.documentCategory,
          documentType: d.documentType,
          fileName: d.fileName,
          mimeType: d.mimeType,
          base64Content: d.base64Content,
        })),
      });
      setSubmittedEmployee(res.employee);
      setStep(5);
    } catch (err: any) {
      setError(err?.message || 'Unable to submit employee registration.');
    } finally {
      setSubmitting(false);
    }
  };

  const stepLabels = [
    { num: 1, title: 'Personal & Contact', icon: User },
    { num: 2, title: 'Work Location', icon: Building2 },
    { num: 3, title: 'KYC & Docs', icon: FileCheck2 },
    { num: 4, title: 'Bank & Payout', icon: Landmark },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">Operational Employee Registration</h2>
              <p className="text-[11px] text-slate-300 truncate">
                Official role, department &amp; access permissions are assigned exclusively by HR/Admin during approval
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Close registration modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stepper */}
        {step < 5 && (
          <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-4 gap-2">
            {stepLabels.map(({ num, title, icon: Icon }) => {
              const active = step === num;
              const completed = step > num;
              return (
                <div
                  key={num}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-semibold ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : completed
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-white text-slate-500 border-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate hidden sm:inline">{title}</span>
                  <span className="sm:hidden">{num}</span>
                </div>
              );
            })}
          </div>
        )}

        {error && (
          <div className="mx-5 mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[72vh] overflow-y-auto">
          {/* STEP 1: PERSONAL INFORMATION & MOBILE/EMAIL VERIFICATION */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Legal full name as per ID"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              {/* Mobile Verification via Firebase Phone Auth */}
              <FirebaseMobileVerificationBox
                purpose="employee_registration"
                role="applicant"
                displayName={fullName}
                email={email}
                label="Mobile Number Verification *"
                actionButtonText="Verify Mobile OTP"
                mobileNumber={mobileNumber}
                onMobileNumberChange={(val) => {
                  setMobileNumber(val);
                  setMobileVerified(false);
                  setVerifiedMobileE164(null);
                  setFirebasePhoneProofToken(null);
                }}
                isVerified={mobileVerified}
                verifiedPhoneLabel={verifiedMobileE164}
                onVerified={(res) => {
                  setMobileVerified(true);
                  setVerifiedMobileE164(res.phoneNumberE164);
                  setFirebasePhoneProofToken(res.phoneVerificationProofToken);
                  setError(null);
                }}
                onInvalidateVerification={() => {
                  setMobileVerified(false);
                  setVerifiedMobileE164(null);
                  setFirebasePhoneProofToken(null);
                }}
                onError={(msg) => setError(msg)}
              />

              {/* Email + OTP */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-500" />
                    Email Address *
                  </span>
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setEmailVerified(false);
                    }}
                    placeholder="name@company.com"
                    className="flex-1 min-w-[180px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => handleSendOtp('email')}
                    className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                  >
                    Send OTP
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={emailOtp}
                    onChange={(e) => setEmailOtp(e.target.value)}
                    placeholder="Enter 6-digit email OTP"
                    className="w-44 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-mono"
                    disabled={emailVerified}
                  />
                  {!emailVerified ? (
                    <button
                      type="button"
                      onClick={() => handleVerifyOtp('email')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                    >
                      Verify Email
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Email Verified
                    </span>
                  )}
                  {emailHint && !emailVerified && (
                    <span className="text-[11px] font-mono text-slate-500">Code: {emailHint}</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Account Password *</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm Password *</label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Residential Address *</label>
                <textarea
                  rows={2}
                  value={residentialAddress}
                  onChange={(e) => setResidentialAddress(e.target.value)}
                  placeholder="House/Flat, Street, Locality, City, State, PIN"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                  required
                />
              </div>
            </div>
          )}

          {/* STEP 2: WORK INFORMATION (REQUESTED LOCATION ONLY — STRICTLY NO ROLE/PERMISSION SELECTOR) */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Working role, department, management level, and operational permissions are strictly controlled by HR/Admin and will be assigned during account approval.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Company / Business Entity *</label>
                  <input
                    type="text"
                    value={companyEntity}
                    onChange={(e) => setCompanyEntity(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Employee ID (Only if HR provided)</label>
                  <input
                    type="text"
                    value={hrProvidedEmployeeId}
                    onChange={(e) => setHrProvidedEmployeeId(e.target.value)}
                    placeholder="Optional — auto-assigned by HR"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Requested Working City *</label>
                  <input
                    type="text"
                    value={requestedCity}
                    onChange={(e) => setRequestedCity(e.target.value)}
                    placeholder="e.g., Mumbai / Palghar"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Requested Zone *</label>
                  <input
                    type="text"
                    value={requestedZone}
                    onChange={(e) => setRequestedZone(e.target.value)}
                    placeholder="e.g., Nalasopara East Zone A"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Preferred Store / Warehouse</label>
                  <select
                    value={preferredStoreId}
                    onChange={(e) => setPreferredStoreId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                  >
                    <option value="">Any Assigned Store</option>
                    {stores.length > 0 ? (
                      stores.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.id})
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="STORE-MAIN-01">Main Dark Store (STORE-MAIN-01)</option>
                        <option value="STORE-NORTH-02">North Dark Store (STORE-NORTH-02)</option>
                        <option value="STORE-SOUTH-03">South Express Hub (STORE-SOUTH-03)</option>
                      </>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Employee Type (Optional)</label>
                  <select
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                  >
                    <option value="permanent">Permanent</option>
                    <option value="contract">Contract</option>
                    <option value="temporary">Temporary</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Joining Date</label>
                  <input
                    type="date"
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: KYC INFORMATION & PRIVATE DOCUMENT UPLOAD */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Aadhaar Number (12 digits)</label>
                  <input
                    type="text"
                    maxLength={14}
                    value={aadhaarNumber}
                    onChange={(e) => setAadhaarNumber(e.target.value)}
                    placeholder="Stored encrypted & masked"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">PAN Number</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={panNumber}
                    onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                    placeholder="ABCDE1234F"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl font-mono uppercase"
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="flex-1 min-w-[180px]">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">KYC Document Type</label>
                    <select
                      value={selectedKycDocType}
                      onChange={(e) => setSelectedKycDocType(e.target.value as KycDocumentType)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                    >
                      {KYC_DOC_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload JPG / PNG / PDF</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const opt = KYC_DOC_OPTIONS.find((o) => o.value === selectedKycDocType);
                        void handleAttachFile(e.target.files?.[0], selectedKycDocType, opt?.category || 'kyc');
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {documents.filter((d) => d.documentCategory !== 'bank').length > 0 && (
                  <div className="space-y-1.5">
                    {documents
                      .filter((d) => d.documentCategory !== 'bank')
                      .map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-800">{doc.documentType.replace(/_/g, ' ')}</span>
                            <span className="text-slate-500 ml-2 truncate">{doc.fileName}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeDocument(doc.id)}
                            className="text-rose-600 hover:text-rose-800 cursor-pointer"
                            aria-label="Remove document"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 4: BANK & PAYOUT INFORMATION */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Account Holder Name</label>
                  <input
                    type="text"
                    value={accountHolderName}
                    onChange={(e) => setAccountHolderName(e.target.value)}
                    placeholder="As per bank passbook"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">IFSC Code</label>
                  <input
                    type="text"
                    maxLength={11}
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                    placeholder="e.g., HDFC0001234"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Account Number</label>
                  <input
                    type="password"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="Encrypted in private ledger"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm Bank Account Number</label>
                  <input
                    type="text"
                    value={confirmAccountNumber}
                    onChange={(e) => setConfirmAccountNumber(e.target.value)}
                    placeholder="Re-enter account number"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g., HDFC Bank"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Branch Name</label>
                  <input
                    type="text"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="Branch locality"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="flex-1 min-w-[180px]">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Proof Document</label>
                    <select
                      value={selectedBankProofType}
                      onChange={(e) => setSelectedBankProofType(e.target.value as KycDocumentType)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                    >
                      {BANK_PROOF_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Bank Proof</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        void handleAttachFile(e.target.files?.[0], selectedBankProofType, 'bank');
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {documents.filter((d) => d.documentCategory === 'bank').length > 0 && (
                  <div className="space-y-1.5">
                    {documents
                      .filter((d) => d.documentCategory === 'bank')
                      .map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs"
                        >
                          <span className="truncate font-semibold text-slate-800">{doc.fileName}</span>
                          <button
                            type="button"
                            onClick={() => removeDocument(doc.id)}
                            className="text-rose-600 hover:text-rose-800 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 5: APPLICATION SUBMITTED CONFIRMATION */}
          {step === 5 && submittedEmployee && (
            <div className="py-4 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">Application Submitted for HR Approval</h3>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  Reference <span className="font-mono font-bold text-slate-900">{submittedEmployee.id}</span> has been queued for HR/Admin review. Your official working role, store/warehouse access, KYC, and bank payout eligibility will be verified before dashboard access is activated.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 max-w-md mx-auto text-left">
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[10px] font-semibold text-amber-700 uppercase">Account</div>
                  <div className="text-xs font-bold text-amber-900">Pending HR</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">KYC Docs</div>
                  <div className="text-xs font-bold text-slate-800 capitalize">{submittedEmployee.kycStatus.replace(/_/g, ' ')}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">Payout Bank</div>
                  <div className="text-xs font-bold text-slate-800 capitalize">{submittedEmployee.bankVerificationStatus.replace(/_/g, ' ')}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
              >
                Done
              </button>
            </div>
          )}

          {/* Footer Navigation */}
          {step < 5 && (
            <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-slate-500 text-xs font-semibold hover:text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
              )}

              {step < 4 ? (
                <button
                  type="button"
                  onClick={validateAndNext}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submitting ? 'Submitting...' : 'Submit for HR Approval'}</span>
                </button>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
