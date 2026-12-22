import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  changeMyEmployeePasswordApi,
  fetchMyEmployeeProfileApi,
  updateMyEmployeeProfileApi,
  type OperationalProfileTab,
} from '../../services/employeeOnboardingApi';
import {
  fetchMyMpinStatus,
  setupMyMpin,
  type OperationalMpinStatus,
} from '../../services/operationalSessionService';

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const MAX_SOURCE_BYTES = 5 * 1024 * 1024;
const AVATAR_OUTPUT_SIZE = 256;
const MAX_DATA_URL_LENGTH = 250_000;

async function compressAvatarFile(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Please upload a PNG, JPEG, or WebP image (SVG is not supported).');
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('Please choose an image smaller than 5 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Selected file is not a valid image.'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_OUTPUT_SIZE;
  canvas.height = AVATAR_OUTPUT_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not process image in this browser.');
  }

  // White backdrop for transparent PNGs exported as JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);

  const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
  const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));
  ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);

  let output = canvas.toDataURL('image/jpeg', 0.84);
  if (output.length > MAX_DATA_URL_LENGTH) {
    output = canvas.toDataURL('image/jpeg', 0.68);
  }
  if (output.length > MAX_DATA_URL_LENGTH) {
    throw new Error('Compressed photo is still too large. Please try a simpler image.');
  }
  return output;
}

function getInitials(name: string): string {
  const parts = String(name || 'User')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function MpinDigitRow(props: {
  length: 4 | 6;
  value: string;
  onChange: (next: string) => void;
  showPin: boolean;
  disabled?: boolean;
  inputPrefix: string;
}) {
  const { length, value, onChange, showPin, disabled, inputPrefix } = props;
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] || '');

  const handleChange = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean && raw !== '') return;
    const chars = digits.slice();
    chars[idx] = clean.slice(-1);
    onChange(chars.join('').slice(0, length));
    if (clean && idx < length - 1) refs.current[idx + 1]?.focus();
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
    refs.current[Math.min(pasted.length, length - 1)]?.focus();
  };

  return (
    <div className="flex items-center gap-2">
      {digits.map((d, idx) => (
        <input
          key={`${inputPrefix}-${idx}`}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          type={showPin ? 'text' : 'password'}
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={1}
          disabled={disabled}
          value={d}
          aria-label={`M-PIN digit ${idx + 1}`}
          onChange={(e) => handleChange(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          className="w-10 h-11 rounded-lg border border-slate-300 bg-white text-center text-base font-mono font-semibold text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15 disabled:opacity-50"
        />
      ))}
    </div>
  );
}

export const OperationalProfileModal: React.FC = () => {
  const {
    isAuthenticated,
    currentRole,
    currentUser,
    outlets,
    activeOutlet,
    openOperationalProfile,
    setOpenOperationalProfile,
    operationalProfileTab,
    setOperationalProfileTab,
    operationalSessionPolicy,
    updateMyOperationalProfile,
    changeMyOperationalPassword,
    completeOperationalMpinSetup,
    lockOperationalSession,
  } = useStore();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Profile form state
  const [avatarUrl, setAvatarUrl] = useState<string>('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [alternatePhone, setAlternatePhone] = useState('');
  const [isMobileOnWhatsapp, setIsMobileOnWhatsapp] = useState(true);
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [residentialAddress, setResidentialAddress] = useState('');
  const [stateName, setStateName] = useState('');
  const [district, setDistrict] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [bio, setBio] = useState('');
  const [serverEmployeeMeta, setServerEmployeeMeta] = useState<{
    employeeCode?: string;
    department?: string;
    designation?: string;
    accountApprovalStatus?: string;
    emailVerified?: boolean;
    mobileVerified?: boolean;
  } | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [photoProcessing, setPhotoProcessing] = useState(false);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');

  // M-PIN form state
  const [mpinStatus, setMpinStatus] = useState<OperationalMpinStatus | null>(null);
  const [mpinLoading, setMpinLoading] = useState(false);
  const [mpinLength, setMpinLength] = useState<4 | 6>(4);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPins, setShowPins] = useState(false);
  const [mpinSaving, setMpinSaving] = useState(false);
  const [mpinError, setMpinError] = useState('');
  const [mpinSuccess, setMpinSuccess] = useState('');

  const isEligible =
    isAuthenticated &&
    currentRole !== 'customer' &&
    Boolean(currentUser?.id) &&
    currentUser?.id !== 'guest';

  // Hydrate profile form when opened
  useEffect(() => {
    if (!openOperationalProfile || !isEligible) return;
    setAvatarUrl(currentUser.avatarUrl || '');
    setAvatarFailed(false);
    setFullName(currentUser.name || '');
    setMobileNumber(currentUser.phone || '');
    setAlternatePhone(currentUser.alternatePhone || '');
    setIsMobileOnWhatsapp(currentUser.isMobileOnWhatsapp !== false);
    setWhatsappNumber(currentUser.whatsappNumber || '');
    setDateOfBirth(currentUser.dateOfBirth || '');
    setBloodGroup(currentUser.bloodGroup || '');
    setResidentialAddress(currentUser.residentialAddress || '');
    setStateName(currentUser.state || '');
    setDistrict(currentUser.district || '');
    setEmergencyContactName(currentUser.emergencyContactName || '');
    setEmergencyContactPhone(currentUser.emergencyContactPhone || '');
    setBio(currentUser.bio || '');
    setProfileError('');
    setProfileSuccess('');
    setPwdError('');
    setPwdSuccess('');
    setMpinError('');
    setMpinSuccess('');

    let cancelled = false;
    void fetchMyEmployeeProfileApi()
      .then((res) => {
        if (cancelled || !res?.employee) return;
        const emp = res.employee;
        setServerEmployeeMeta({
          employeeCode: emp.employeeCode,
          department: emp.department,
          designation: emp.designation,
          accountApprovalStatus: emp.accountApprovalStatus,
          emailVerified: emp.emailVerified,
          mobileVerified: emp.mobileVerified,
        });
        if (emp.avatarUrl && !currentUser.avatarUrl) setAvatarUrl(emp.avatarUrl);
        if (emp.fullName && !currentUser.name) setFullName(emp.fullName);
        if (emp.mobileNumber && !currentUser.phone) setMobileNumber(emp.mobileNumber);
        if (emp.alternatePhone && !currentUser.alternatePhone) setAlternatePhone(emp.alternatePhone);
        if (emp.whatsappNumber && !currentUser.whatsappNumber) setWhatsappNumber(emp.whatsappNumber);
        if (emp.dateOfBirth && !currentUser.dateOfBirth) setDateOfBirth(emp.dateOfBirth);
        if (emp.residentialAddress && !currentUser.residentialAddress) {
          setResidentialAddress(emp.residentialAddress);
        }
        if (emp.state && !currentUser.state) setStateName(emp.state);
        if (emp.district && !currentUser.district) setDistrict(emp.district);
        if (emp.emergencyContactName && !currentUser.emergencyContactName) {
          setEmergencyContactName(emp.emergencyContactName);
        }
        if (emp.emergencyContactPhone && !currentUser.emergencyContactPhone) {
          setEmergencyContactPhone(emp.emergencyContactPhone);
        }
        if (emp.bloodGroup && !currentUser.bloodGroup) setBloodGroup(emp.bloodGroup);
        if (emp.bio && !currentUser.bio) setBio(emp.bio);
      })
      .catch(() => {
        // Local-only operational account — no error needed
      });

    return () => {
      cancelled = true;
    };
  }, [openOperationalProfile, isEligible, currentUser?.id]);

  // Load M-PIN status when M-PIN tab opens
  useEffect(() => {
    if (!openOperationalProfile || !isEligible || operationalProfileTab !== 'mpin') return;
    let cancelled = false;
    setMpinLoading(true);
    setMpinError('');
    setMpinSuccess('');
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    void fetchMyMpinStatus(currentUser.id).then((res) => {
      if (cancelled) return;
      setMpinLoading(false);
      if (res.ok && res.data) {
        setMpinStatus(res.data);
        if (res.data.pinLength === 4 || res.data.pinLength === 6) {
          setMpinLength(res.data.pinLength);
        }
      } else {
        setMpinStatus({ hasMpin: false, pinLength: null, lockedUntil: null, updatedAt: null });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [openOperationalProfile, isEligible, operationalProfileTab, currentUser?.id]);

  // Escape key closes modal
  useEffect(() => {
    if (!openOperationalProfile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenOperationalProfile(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openOperationalProfile, setOpenOperationalProfile]);

  const assignedStoreLabel = useMemo(() => {
    if (currentUser?.storeId) {
      const matched = outlets.find((o) => o.id === currentUser.storeId);
      if (matched) return `${matched.name} (${matched.code})`;
    }
    if (activeOutlet) return `${activeOutlet.name} (${activeOutlet.code})`;
    return 'All / Global access';
  }, [currentUser?.storeId, outlets, activeOutlet]);

  if (!openOperationalProfile || !isEligible) return null;

  const passwordChecks = {
    length: newPassword.length >= 8,
    mixed: /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword),
    numOrSym: /[\d\W]/.test(newPassword),
    matches: newPassword.length > 0 && newPassword === confirmPassword,
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProfileError('');
    setProfileSuccess('');
    setPhotoProcessing(true);
    try {
      const compressed = await compressAvatarFile(file);
      setAvatarUrl(compressed);
      setAvatarFailed(false);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Could not process profile photo.');
    } finally {
      setPhotoProcessing(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');

    const cleanName = fullName.trim();
    if (cleanName.length < 2) {
      setProfileError('Full name must be at least 2 characters.');
      return;
    }

    const patch = {
      fullName: cleanName,
      mobileNumber: mobileNumber.trim(),
      alternatePhone: alternatePhone.trim(),
      isMobileOnWhatsapp,
      whatsappNumber: isMobileOnWhatsapp ? mobileNumber.trim() : whatsappNumber.trim(),
      dateOfBirth: dateOfBirth.trim(),
      bloodGroup,
      residentialAddress: residentialAddress.trim(),
      state: stateName.trim(),
      district: district.trim(),
      emergencyContactName: emergencyContactName.trim(),
      emergencyContactPhone: emergencyContactPhone.trim(),
      bio: bio.trim(),
      avatarUrl: avatarUrl ? avatarUrl : null,
    };

    setProfileSaving(true);
    let syncedToServer = false;
    try {
      const res = await updateMyEmployeeProfileApi(patch);
      if (res?.ok) {
        syncedToServer = true;
      }
    } catch (err: any) {
      const status = Number(err?.status || 0);
      const code = String(err?.code || '');
      // Surface real validation/security rejections from the server
      if (status === 400 || status === 403 || (status >= 400 && status !== 404 && status !== 401 && code !== 'EMPLOYEE_NOT_FOUND')) {
        setProfileSaving(false);
        setProfileError(err?.message || 'Could not update profile.');
        return;
      }
      // 404 / 401 for local-only seeded account falls back cleanly to local store update
    }

    const localRes = updateMyOperationalProfile(patch);
    setProfileSaving(false);
    if (!localRes.success) {
      setProfileError(localRes.message);
      return;
    }
    setProfileSuccess(
      syncedToServer
        ? 'Your profile and photo have been saved and synced.'
        : 'Your profile and photo have been saved.'
    );
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError('');
    setPwdSuccess('');

    if (!currentPassword) {
      setPwdError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setPwdError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('New password and confirmation do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setPwdError('New password must be different from your current password.');
      return;
    }

    setPwdSaving(true);
    let serverVerifiedAndUpdated = false;
    try {
      const serverRes = await changeMyEmployeePasswordApi({
        currentPassword,
        newPassword,
      });
      if (serverRes?.ok) {
        serverVerifiedAndUpdated = true;
      }
    } catch (err: any) {
      const status = Number(err?.status || 0);
      const code = String(err?.code || '');
      if (status === 401 && code === 'INVALID_CURRENT_PASSWORD') {
        setPwdSaving(false);
        setPwdError(err?.message || 'Current password is incorrect.');
        return;
      }
      if (status === 400 || status === 403) {
        setPwdSaving(false);
        setPwdError(err?.message || 'Could not update password.');
        return;
      }
      // 404 EMPLOYEE_NOT_FOUND or unlinked session falls back to local StoreContext password verification
    }

    const localRes = changeMyOperationalPassword(currentPassword, newPassword, {
      skipLocalCurrentCheck: serverVerifiedAndUpdated,
    });
    setPwdSaving(false);

    if (!serverVerifiedAndUpdated && !localRes.success) {
      setPwdError(localRes.message);
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPwdSuccess(
      serverVerifiedAndUpdated
        ? 'Login password updated securely across server and session.'
        : 'Login password updated successfully.'
    );
  };

  const handleSaveMpin = async (e: React.FormEvent) => {
    e.preventDefault();
    setMpinError('');
    setMpinSuccess('');

    const hasExisting = Boolean(mpinStatus?.hasMpin);
    const existingLen = mpinStatus?.pinLength || 4;
    if (hasExisting && currentPin.length !== existingLen) {
      setMpinError(`Enter your current ${existingLen}-digit M-PIN.`);
      return;
    }
    if (newPin.length !== mpinLength) {
      setMpinError(`Enter a ${mpinLength}-digit new M-PIN.`);
      return;
    }
    if (newPin !== confirmPin) {
      setMpinError('New M-PIN and confirmation do not match.');
      return;
    }

    setMpinSaving(true);
    const res = await setupMyMpin({
      userId: currentUser.id,
      newPin,
      currentPin: hasExisting ? currentPin : undefined,
    });
    setMpinSaving(false);
    if (!res.ok) {
      setMpinError(res.error || 'Could not update M-PIN.');
      return;
    }
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setMpinStatus({
      hasMpin: true,
      pinLength: mpinLength,
      lockedUntil: null,
      updatedAt: new Date().toISOString(),
    });
    completeOperationalMpinSetup(mpinLength);
    setMpinSuccess(
      hasExisting ? 'Your M-PIN has been changed.' : `Your ${mpinLength}-digit M-PIN is now active.`
    );
  };

  const tabs: Array<{ id: OperationalProfileTab; label: string; icon: React.ReactNode }> = [
    { id: 'profile', label: 'Profile & Info', icon: <User className="w-4 h-4" /> },
    { id: 'password', label: 'Password', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'mpin', label: 'M-PIN & Lock', icon: <ShieldCheck className="w-4 h-4" /> },
  ];

  const roleLabel = String(currentRole || 'staff').replace(/_/g, ' ');
  const userInitials = getInitials(fullName || currentUser.name);

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="My Profile and Security"
      onClick={() => setOpenOperationalProfile(false)}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 pt-5 pb-3 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-full bg-[#E6EFEA] text-[#0F5A3F] border border-[#0F7652]/20 flex items-center justify-center text-sm font-semibold overflow-hidden shrink-0">
              {avatarUrl && !avatarFailed ? (
                <img
                  src={avatarUrl}
                  alt={fullName || currentUser.name}
                  className="w-full h-full object-cover"
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <span>{userInitials}</span>
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
                My Account &amp; Security
              </h2>
              <p className="text-xs text-slate-500 capitalize truncate">
                {currentUser.name} &middot; {roleLabel}
                {(serverEmployeeMeta?.employeeCode || currentUser.employeeCode) &&
                  ` · ${serverEmployeeMeta?.employeeCode || currentUser.employeeCode}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpenOperationalProfile(false)}
            aria-label="Close profile dialog"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Underline Tabs */}
        <div className="px-5 sm:px-6 border-b border-slate-200 flex items-center gap-5 overflow-x-auto bg-slate-50/60">
          {tabs.map((tab) => {
            const active = operationalProfileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setOperationalProfileTab(tab.id)}
                className={`py-3 border-b-2 text-xs sm:text-[13px] font-medium flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0F7652] text-[#0F5A3F]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5">
          {/* TAB 1: PROFILE & PHOTO */}
          {operationalProfileTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-5">
              {/* Profile Photo Upload */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50/60">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full bg-[#E6EFEA] text-[#0F5A3F] border border-slate-200 flex items-center justify-center text-lg font-semibold overflow-hidden shrink-0">
                    {avatarUrl && !avatarFailed ? (
                      <img
                        src={avatarUrl}
                        alt="Profile preview"
                        className="w-full h-full object-cover"
                        onError={() => setAvatarFailed(true)}
                      />
                    ) : (
                      <span>{userInitials}</span>
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-900">Profile picture</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      PNG, JPEG, or WebP. Auto-cropped to 256&times;256 square.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handlePhotoSelected}
                  />
                  <button
                    type="button"
                    disabled={photoProcessing}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {photoProcessing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    <span>{avatarUrl ? 'Change photo' : 'Upload photo'}</span>
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarUrl('');
                        setAvatarFailed(false);
                      }}
                      className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-xs font-medium text-slate-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer"
                      aria-label="Remove profile photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Remove</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Personal & Contact Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mobile number
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit mobile number"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Alternate phone
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={alternatePhone}
                    onChange={(e) => setAlternatePhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="Optional 10-digit phone"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    WhatsApp contact
                  </label>
                  <div className="flex items-center gap-2.5 h-10">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={isMobileOnWhatsapp}
                        onChange={(e) => setIsMobileOnWhatsapp(e.target.checked)}
                        className="rounded border-slate-300 text-[#0F7652] focus:ring-[#0F7652]"
                      />
                      <span>Same as mobile</span>
                    </label>
                    {!isMobileOnWhatsapp && (
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={whatsappNumber}
                        onChange={(e) => setWhatsappNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="WhatsApp number"
                        className="flex-1 h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15"
                      />
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Date of birth
                  </label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Blood group
                  </label>
                  <select
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15"
                  >
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg || 'none'} value={bg}>
                        {bg || 'Not specified'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Residential address
                  </label>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={residentialAddress}
                    onChange={(e) => setResidentialAddress(e.target.value)}
                    placeholder="House/flat no., street, landmark, pincode"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">State</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="e.g. Maharashtra"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">District / City</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="e.g. Palghar"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Emergency contact name
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={emergencyContactName}
                    onChange={(e) => setEmergencyContactName(e.target.value)}
                    placeholder="Family member or guardian"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Emergency contact phone
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={emergencyContactPhone}
                    onChange={(e) =>
                      setEmergencyContactPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    placeholder="10-digit number"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Short bio / shift note
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Optional note visible on your profile"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15"
                  />
                </div>
              </div>

              {/* Read-Only HR-Controlled Work Info */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <p className="text-xs font-semibold text-slate-800 uppercase tracking-wider">
                    Work &amp; access details (read-only)
                  </p>
                  <span className="text-[11px] text-slate-500">Managed by HR / Admin</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 block">Login email</span>
                    <span className="font-medium text-slate-900 break-all">
                      {currentUser.email || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Employee code</span>
                    <span className="font-mono font-medium text-slate-900">
                      {serverEmployeeMeta?.employeeCode || currentUser.employeeCode || 'Not assigned'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Primary role</span>
                    <span className="font-medium text-slate-900 capitalize">{roleLabel}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Department</span>
                    <span className="font-medium text-slate-900 capitalize">
                      {String(
                        serverEmployeeMeta?.department || currentUser.department || 'Operations'
                      ).replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-500 block">Assigned store / outlet / hub</span>
                    <span className="font-medium text-slate-900">{assignedStoreLabel}</span>
                  </div>
                </div>
              </div>

              {profileError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{profileError}</span>
                </div>
              )}
              {profileSuccess && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{profileSuccess}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setOpenOperationalProfile(false)}
                  className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={profileSaving}
                  className="h-9 px-5 rounded-lg bg-[#0F7652] hover:bg-[#0B5C40] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {profileSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save profile</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: PASSWORD */}
          {operationalProfileTab === 'password' && (
            <form onSubmit={handleChangePassword} className="space-y-4 max-w-md mx-auto py-1">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Change login password</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Enter your current password to verify your identity, then choose a new password
                  with at least 8 characters.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Current password
                </label>
                <div className="relative">
                  <input
                    type={showCurrentPwd ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full h-10 pl-3 pr-10 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPwd((s) => !s)}
                    aria-label={showCurrentPwd ? 'Hide current password' : 'Show current password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showCurrentPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">New password</label>
                <div className="relative">
                  <input
                    type={showNewPwd ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full h-10 pl-3 pr-10 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPwd((s) => !s)}
                    aria-label={showNewPwd ? 'Hide new password' : 'Show new password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Confirm new password
                </label>
                <input
                  type={showNewPwd ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0F7652] focus:ring-2 focus:ring-[#0F7652]/15"
                />
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-1.5 text-xs">
                {[
                  { ok: passwordChecks.length, label: 'At least 8 characters' },
                  { ok: passwordChecks.mixed, label: 'Upper & lowercase letters (recommended)' },
                  { ok: passwordChecks.numOrSym, label: 'Number or symbol (recommended)' },
                  { ok: passwordChecks.matches, label: 'Passwords match' },
                ].map((rule) => (
                  <div
                    key={rule.label}
                    className={`flex items-center gap-2 ${
                      rule.ok ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    <Check
                      className={`w-3.5 h-3.5 ${rule.ok ? 'text-emerald-600' : 'text-slate-300'}`}
                    />
                    <span>{rule.label}</span>
                  </div>
                ))}
              </div>

              {pwdError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{pwdError}</span>
                </div>
              )}
              {pwdSuccess && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{pwdSuccess}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={pwdSaving}
                  className="h-9 px-5 rounded-lg bg-[#0F7652] hover:bg-[#0B5C40] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {pwdSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Update password</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: M-PIN & SESSION */}
          {operationalProfileTab === 'mpin' && (
            <div className="space-y-5 max-w-md mx-auto py-1">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {mpinStatus?.hasMpin ? 'Change your M-PIN' : 'Create your M-PIN'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Used to quickly unlock your operational session when you step away or sign in on
                    another device.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPins((s) => !s)}
                  className="text-xs text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {showPins ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPins ? 'Hide' : 'Show'}</span>
                </button>
              </div>

              {mpinLoading ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading M-PIN status…</span>
                </div>
              ) : (
                <form onSubmit={handleSaveMpin} className="space-y-4">
                  {mpinStatus?.hasMpin && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Current {mpinStatus.pinLength || 4}-digit M-PIN
                      </label>
                      <MpinDigitRow
                        length={mpinStatus.pinLength || 4}
                        value={currentPin}
                        onChange={setCurrentPin}
                        showPin={showPins}
                        disabled={mpinSaving}
                        inputPrefix="profile-cur-pin"
                      />
                    </div>
                  )}

                  <div>
                    <span className="block text-xs font-medium text-slate-700 mb-1.5">
                      New M-PIN length
                    </span>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                      {([4, 6] as const).map((len) => (
                        <button
                          key={len}
                          type="button"
                          onClick={() => {
                            setMpinLength(len);
                            setNewPin('');
                            setConfirmPin('');
                          }}
                          className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                            mpinLength === len
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {len} digits
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      New M-PIN
                    </label>
                    <MpinDigitRow
                      length={mpinLength}
                      value={newPin}
                      onChange={setNewPin}
                      showPin={showPins}
                      disabled={mpinSaving}
                      inputPrefix="profile-new-pin"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Confirm new M-PIN
                    </label>
                    <MpinDigitRow
                      length={mpinLength}
                      value={confirmPin}
                      onChange={setConfirmPin}
                      showPin={showPins}
                      disabled={mpinSaving}
                      inputPrefix="profile-cnf-pin"
                    />
                  </div>

                  {mpinError && (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{mpinError}</span>
                    </div>
                  )}
                  {mpinSuccess && (
                    <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{mpinSuccess}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenOperationalProfile(false);
                        lockOperationalSession('manual');
                      }}
                      className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Lock dashboard now</span>
                    </button>
                    <button
                      type="submit"
                      disabled={mpinSaving}
                      className="h-9 px-5 rounded-lg bg-[#0F7652] hover:bg-[#0B5C40] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {mpinSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{mpinStatus?.hasMpin ? 'Update M-PIN' : 'Save M-PIN'}</span>
                    </button>
                  </div>
                </form>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 space-y-1">
                <p className="font-medium text-slate-800">Active session policy</p>
                <p>
                  Idle lock after <strong>{operationalSessionPolicy.mpinLockAfterMinutes} min</strong>
                  {' '}&middot; Return grace{' '}
                  <strong>{operationalSessionPolicy.mpinReturnGraceSeconds}s</strong> &middot; Full
                  login after <strong>{operationalSessionPolicy.sessionMaxHours}h</strong> away
                </p>
                <p>
                  Single-device login:{' '}
                  <strong>{operationalSessionPolicy.enforceSingleDevice ? 'Enabled' : 'Disabled'}</strong>
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
