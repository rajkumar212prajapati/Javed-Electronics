import React, { useState, useEffect, useCallback } from 'react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { WmsPackerRequest, WmsPermissions } from '../../types';
import { PackerFacilityType } from '../../types/wms';
import {
  HandwrittenCaptcha,
  generateCaptchaCode,
  validateCaptchaInput,
} from '../common/HandwrittenCaptcha';
import {
  UserPlus,
  CheckCircle2,
  XCircle,
  Clock,
  Phone,
  FileText,
  Eye,
  Sliders,
  Sparkles,
  X,
  Check,
  AlertTriangle,
  Upload,
  User,
  Search,
  CreditCard,
  KeyRound,
  Copy,
} from 'lucide-react';

const PACKER_REG_TIMEOUT_SEC = 15 * 60;

function formatPackerTimerMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface PackerOnboardingManagerProps {
  onClose?: () => void;
  initialMode?: 'requests' | 'new_request' | 'staff_permissions';
}

export const PackerOnboardingManager: React.FC<PackerOnboardingManagerProps> = ({
  onClose,
  initialMode = 'requests',
}) => {
  const {
    wmsPackerRequests,
    wmsStaff,
    wmsWarehouses,
    outlets,
    activeOutletId,
    activeWmsWarehouseId,
    motherHubs,
    currentUser,
    currentRole,
    requestPackerCreation,
    approvePackerRequest,
    rejectPackerRequest,
    updatePackerPermissions,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  const [activeTab, setActiveTab] = useState<'requests' | 'new_request' | 'staff_permissions'>(
    initialMode
  );

  // New Request Form State
  const [packerName, setPackerName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [aadharNumber, setAadharNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');

  // Uploaded KYC Documents (Base64 / Data URLs + file names)
  const [aadharFrontUrl, setAadharFrontUrl] = useState('');
  const [aadharFrontName, setAadharFrontName] = useState('');
  const [aadharBackUrl, setAadharBackUrl] = useState('');
  const [aadharBackName, setAadharBackName] = useState('');
  const [panCardUrl, setPanCardUrl] = useState('');
  const [panCardName, setPanCardName] = useState('');

  // Submission Congratulations Screen State
  const [submittedSuccess, setSubmittedSuccess] = useState<{
    packerName: string;
    requestId: string;
    storeOtp: string;
  } | null>(null);

  // 6-Digit Store Generated OTP State
  const [storeGeneratedOtp, setStoreGeneratedOtp] = useState<string>(() =>
    Math.floor(100000 + Math.random() * 900000).toString()
  );
  const [otpCopied, setOtpCopied] = useState(false);

  const [facilityType, setFacilityType] = useState<PackerFacilityType>('store');
  const [selectedMotherHubId, setSelectedMotherHubId] = useState(
    motherHubs[0]?.id || 'hub_lucknow_central'
  );
  const [selectedOutletId, setSelectedOutletId] = useState(
    activeOutletId || outlets[0]?.id || 'out_hazratganj'
  );
  const [selectedWarehouseId, setSelectedWarehouseId] = useState(
    activeWmsWarehouseId || wmsWarehouses[0]?.id || 'wh_hazratganj_coco'
  );
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Operational Registration 15.00-minute Timer & Handwritten CAPTCHA
  const [regSecondsLeft, setRegSecondsLeft] = useState<number>(PACKER_REG_TIMEOUT_SEC);
  const [regTimeoutNotice, setRegTimeoutNotice] = useState<string | null>(null);
  const [captchaCode, setCaptchaCode] = useState<string>(() => generateCaptchaCode(6));
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaError, setCaptchaError] = useState<string | null>(null);

  const clearPackerRegFields = useCallback(() => {
    setPackerName('');
    setMobileNumber('');
    setAadharNumber('');
    setPanNumber('');
    setAadharFrontUrl('');
    setAadharFrontName('');
    setAadharBackUrl('');
    setAadharBackName('');
    setPanCardUrl('');
    setPanCardName('');
    setCaptchaCode(generateCaptchaCode(6));
    setCaptchaInput('');
    setCaptchaError(null);
  }, []);

  // Reset timer & captcha whenever entering new_request tab
  useEffect(() => {
    if (activeTab === 'new_request' && !submittedSuccess) {
      setRegSecondsLeft(PACKER_REG_TIMEOUT_SEC);
      setRegTimeoutNotice(null);
      setCaptchaCode(generateCaptchaCode(6));
      setCaptchaInput('');
      setCaptchaError(null);
    }
  }, [activeTab, submittedSuccess]);

  // 15.00-minute live countdown during Packer Registration
  useEffect(() => {
    if (activeTab !== 'new_request' || submittedSuccess) return;
    const interval = setInterval(() => {
      setRegSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimeout(() => {
            clearPackerRegFields();
            setFeedback(null);
            setRegTimeoutNotice(
              'Registration time limit (15:00) expired. All entered information has been cleared — please re-enter all details to continue.'
            );
          }, 0);
          return PACKER_REG_TIMEOUT_SEC;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [activeTab, submittedSuccess, clearPackerRegFields]);

  // Admin Approval Modal State
  const [reviewingRequest, setReviewingRequest] = useState<WmsPackerRequest | null>(null);
  const [reviewingDocTab, setReviewingDocTab] = useState<'aadhar_front' | 'aadhar_back' | 'pan'>(
    'aadhar_front'
  );
  const [permissionsState, setPermissionsState] = useState<WmsPermissions>({
    orderPicking: true,
    binAudit: false,
    putaway: false,
    receiving: false,
  });
  const [rejectModalReq, setRejectModalReq] = useState<WmsPackerRequest | null>(null);
  const [rejectionReason, setRejectionReason] = useState(
    'Incomplete Aadhaar card back side image or mismatched PAN card name'
  );

  // Fullscreen Document Zoom Modal
  const [zoomedDoc, setZoomedDoc] = useState<{
    url: string;
    title: string;
    documentType: string;
  } | null>(null);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');

  const handleDocumentUpload = (
    file: File | undefined,
    docType: 'aadhar_front' | 'aadhar_back' | 'pan'
  ) => {
    if (!file) return;
    setFeedback(null);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      if (docType === 'aadhar_front') {
        setAadharFrontUrl(result);
        setAadharFrontName(file.name);
      } else if (docType === 'aadhar_back') {
        setAadharBackUrl(result);
        setAadharBackName(file.name);
      } else {
        setPanCardUrl(result);
        setPanCardName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateNewStoreOtp = () => {
    const newOtp = Math.floor(100000 + Math.random() * 900000).toString();
    setStoreGeneratedOtp(newOtp);
    setOtpCopied(false);
  };

  const handleCopyOtp = (otpText: string) => {
    navigator.clipboard?.writeText?.(otpText);
    setOtpCopied(true);
    setTimeout(() => setOtpCopied(false), 2000);
  };

  const scopedPackerRequests = wmsPackerRequests.filter(
    (req) =>
      req.storeId === activeOutletId ||
      req.warehouseId === activeWmsWarehouseId ||
      (!req.storeId && !req.warehouseId && activeOutletId === 'out_hazratganj')
  );

  const scopedWmsStaff = wmsStaff.filter(
    (s) =>
      s.storeId === activeOutletId ||
      s.assignedWarehouseId === activeWmsWarehouseId ||
      (!s.storeId && !s.assignedWarehouseId && activeOutletId === 'out_hazratganj')
  );

  const filteredRequests = scopedPackerRequests.filter((req) => {
    const matchesSearch =
      req.packerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      req.mobileNumber.includes(searchQuery) ||
      req.storeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      req.id.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || req.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleSubmitRequest = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setRegTimeoutNotice(null);

    if (!validateCaptchaInput(captchaInput, captchaCode)) {
      setCaptchaCode(generateCaptchaCode(6));
      setCaptchaInput('');
      setCaptchaError(
        'Incorrect verification text entered. A new handwritten code has been generated — please try again.'
      );
      return;
    }
    setCaptchaError(null);

    if (!aadharFrontUrl.trim() || !aadharBackUrl.trim() || !panCardUrl.trim()) {
      setFeedback({
        type: 'error',
        message: 'Please upload Aadhaar Front, Aadhaar Back, and PAN Card documents.',
      });
      return;
    }

    const store = outlets.find((o) => o.id === selectedOutletId);
    const wh = wmsWarehouses.find((w) => w.id === selectedWarehouseId);
    const hub = motherHubs.find((h) => h.id === selectedMotherHubId);

    const submittedOtp = storeGeneratedOtp.trim();
    const res = requestPackerCreation({
      packerName: packerName.trim(),
      mobileNumber: mobileNumber.trim(),
      aadharFrontUrl: aadharFrontUrl.trim(),
      aadharBackUrl: aadharBackUrl.trim(),
      panCardUrl: panCardUrl.trim(),
      aadharNumber: aadharNumber.trim(),
      panNumber: panNumber.trim(),
      storeGeneratedOtp: submittedOtp,
      facilityType,
      motherHubId: facilityType === 'mother_hub' ? selectedMotherHubId : undefined,
      motherHubName:
        facilityType === 'mother_hub'
          ? hub?.shortName || 'Amausi Central HubOS'
          : undefined,
      storeId: facilityType === 'store' ? selectedOutletId : undefined,
      storeName:
        facilityType === 'mother_hub'
          ? hub?.shortName || 'Amausi Central HubOS'
          : store?.name || 'COCO Store Outlet',
      warehouseId: facilityType === 'mother_hub' ? selectedMotherHubId : selectedWarehouseId,
      warehouseName:
        facilityType === 'mother_hub'
          ? hub?.name || 'HubOS'
          : wh?.name || 'COCO Warehouse Hub',
      requestedBy: currentUser?.name ? `${currentUser.name} (${currentRole})` : 'Operations Manager',
    });

    if (res.success) {
      setSubmittedSuccess({
        packerName: res.request?.packerName || packerName.trim(),
        requestId: res.request?.id || '',
        storeOtp: res.request?.storeGeneratedOtp || submittedOtp,
      });
      setPackerName('');
      setMobileNumber('');
      setAadharNumber('');
      setPanNumber('');
      setAadharFrontUrl('');
      setAadharFrontName('');
      setAadharBackUrl('');
      setAadharBackName('');
      setPanCardUrl('');
      setPanCardName('');
      setCaptchaCode(generateCaptchaCode(6));
      setCaptchaInput('');
      handleGenerateNewStoreOtp();
    } else {
      setCaptchaCode(generateCaptchaCode(6));
      setCaptchaInput('');
      setFeedback({ type: 'error', message: res.message });
    }
  };

  const handleOpenReview = (req: WmsPackerRequest) => {
    setReviewingRequest(req);
    setReviewingDocTab('aadhar_front');
    setPermissionsState({
      orderPicking: req.assignedPermissions?.orderPicking ?? true,
      binAudit: req.assignedPermissions?.binAudit ?? false,
      putaway: req.assignedPermissions?.putaway ?? false,
      receiving: req.assignedPermissions?.receiving ?? false,
    });
  };

  const handleConfirmApproval = () => {
    if (!reviewingRequest) return;
    const req = reviewingRequest;
    void confirmAction({
      action: `approve packer onboarding for "${req.packerName}"`,
      module: 'warehouse_wms',
      targetId: req.id,
      onConfirm: () => {
        const res = approvePackerRequest(req.id, permissionsState);
        setReviewingRequest(null);
        setFeedback({ type: 'success', message: res.message });
        setTimeout(() => setFeedback(null), 3000);
        return res;
      },
    });
  };

  const handleConfirmReject = () => {
    if (!rejectModalReq) return;
    const req = rejectModalReq;
    void confirmAction({
      action: `reject packer onboarding for "${req.packerName}"`,
      module: 'warehouse_wms',
      targetId: req.id,
      variant: 'danger',
      onConfirm: () => {
        const res = rejectPackerRequest(req.id, rejectionReason);
        setRejectModalReq(null);
        setFeedback({ type: 'success', message: res.message });
        setTimeout(() => setFeedback(null), 3000);
        return res;
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-white w-screen h-screen flex flex-col overflow-hidden text-slate-800">
      <div className="bg-white text-slate-800 w-full h-full overflow-hidden flex flex-col">
        {/* Top Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700">
              <UserPlus className="w-4 h-4" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Packer Onboarding
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        {!submittedSuccess && (
          <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'requests'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Packer Requests ({scopedPackerRequests.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('new_request')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'new_request'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>+ Onboard Packer</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('staff_permissions')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'staff_permissions'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Active Staff ({scopedWmsStaff.length})</span>
            </button>
          </div>
        )}

        {/* Notification Feedback Toast */}
        {feedback && (
          <div
            className={`px-5 py-2.5 text-xs font-semibold flex items-center justify-between border-b ${
              feedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-700">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-slate-50">
          {/* ================================================================ */}
          {/* CONGRATULATIONS SCREEN AFTER SUBMISSION */}
          {/* ================================================================ */}
          {submittedSuccess ? (
            <div className="max-w-md mx-auto my-8 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center space-y-5 shadow-xs">
              <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-600">
                <CheckCircle2 className="w-9 h-9" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-xl font-bold text-slate-900">Congratulations!</h3>
                <p className="text-xs sm:text-sm text-slate-600">
                  Packer onboarding request for{' '}
                  <strong className="text-slate-900">{submittedSuccess.packerName}</strong> has been submitted successfully.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs text-left">
                {submittedSuccess.requestId && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Request ID</span>
                    <span className="font-mono font-bold text-slate-900">{submittedSuccess.requestId}</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Store 6-Digit OTP</span>
                  <span className="font-mono font-bold text-emerald-700 tracking-wider">
                    {submittedSuccess.storeOtp}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSubmittedSuccess(null);
                  if (onClose) {
                    onClose();
                  } else {
                    setActiveTab('requests');
                  }
                }}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold cursor-pointer transition"
              >
                Close Tab
              </button>
            </div>
          ) : (
            <>
              {/* ================================================================ */}
              {/* TAB 1: REQUESTS LIST (ADMIN APPROVAL / REJECT) */}
              {/* ================================================================ */}
              {activeTab === 'requests' && (
                <div className="space-y-4">
                  {/* Search & Filters */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="relative w-full sm:w-72">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        placeholder="Search packer name, mobile or store..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto">
                      <span className="text-xs text-slate-500 shrink-0">Status:</span>
                      <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs shrink-0">
                        {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
                          <button
                            key={st}
                            onClick={() => setStatusFilter(st)}
                            className={`px-2.5 py-1 rounded-md capitalize font-medium transition cursor-pointer whitespace-nowrap ${
                              statusFilter === st
                                ? 'bg-white text-slate-900 font-bold shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Requests List (Clean & Clear) */}
                  {filteredRequests.length === 0 ? (
                    <div className="text-center py-12 bg-white rounded-2xl border border-slate-200 shadow-2xs">
                      <UserPlus className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                      <p className="text-sm font-semibold text-slate-700">No packer requests found</p>
                      <button
                        onClick={() => setActiveTab('new_request')}
                        className="mt-3 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                      >
                        + Onboard Packer
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                      {filteredRequests.map((req) => (
                        <div
                          key={req.id}
                          className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <h3 className="font-bold text-slate-900 text-sm truncate">
                                {req.packerName}
                              </h3>
                              <span
                                className={`text-xs font-semibold capitalize ${
                                  req.status === 'approved'
                                    ? 'text-emerald-700'
                                    : req.status === 'rejected'
                                    ? 'text-rose-600'
                                    : 'text-slate-500'
                                }`}
                              >
                                • {req.status}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                              <span className="font-mono text-slate-600">{req.id}</span>
                              <span>·</span>
                              <span className="font-medium text-slate-700">
                                {req.facilityType === 'mother_hub' ? 'HubOS' : 'Store'}
                              </span>
                              <span>·</span>
                              <span className="text-slate-600 truncate max-w-[180px]">
                                {req.facilityType === 'mother_hub' ? (req.motherHubName || req.storeName) : req.storeName}
                              </span>
                              <span>·</span>
                              <span className="font-mono text-slate-700 whitespace-nowrap">
                                {req.mobileNumber}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenReview(req)}
                            className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ================================================================ */}
              {/* TAB 2: STORE ONBOARDING REQUEST (NAME, MOBILE, UPLOAD DOCS, OTP) */}
              {/* ================================================================ */}
              {activeTab === 'new_request' && (
                <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-2xs">
                  <div className="border-b border-slate-200 pb-3 flex items-center gap-2">
                    <UserPlus className="w-5 h-5 text-emerald-600" />
                    <h3 className="font-bold text-slate-900 text-base">
                      Onboard New Packer
                    </h3>
                  </div>

                  {/* 15.00-Minute Operational Registration Countdown Timer */}
                  {(() => {
                    const regProgressPct = Math.max(
                      0,
                      Math.min(100, (regSecondsLeft / PACKER_REG_TIMEOUT_SEC) * 100)
                    );
                    const isCriticalRegTime = regSecondsLeft <= 30;
                    const isWarningRegTime = regSecondsLeft <= 120 && regSecondsLeft > 30;
                    return (
                      <div
                        className={`rounded-xl px-4 py-2.5 border transition-colors ${
                          isCriticalRegTime
                            ? 'bg-rose-600 text-white border-rose-700'
                            : isWarningRegTime
                              ? 'bg-amber-500 text-slate-950 border-amber-600'
                              : 'bg-slate-900 text-white border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-1.5 font-bold">
                            <Clock className={`w-3.5 h-3.5 ${isCriticalRegTime ? 'animate-pulse' : ''}`} />
                            <span>Operational Registration Timer</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] opacity-80 hidden sm:inline">Max 15.00 min</span>
                            <span className="font-mono font-black text-xs sm:text-sm px-2 py-0.5 rounded-lg bg-black/25">
                              {formatPackerTimerMMSS(regSecondsLeft)}
                            </span>
                          </div>
                        </div>
                        <div className="w-full h-1.5 bg-black/20 rounded-full overflow-hidden mt-1.5">
                          <div
                            className={`h-full transition-all duration-1000 ease-linear ${
                              isCriticalRegTime
                                ? 'bg-white'
                                : isWarningRegTime
                                  ? 'bg-slate-950'
                                  : 'bg-emerald-400'
                            }`}
                            style={{ width: `${regProgressPct}%` }}
                          />
                        </div>
                        <p className="text-[10px] opacity-85 mt-1">
                          Complete registration within 15:00 minutes, otherwise all entered fields will reset.
                        </p>
                      </div>
                    );
                  })()}

                  {regTimeoutNotice && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold flex items-start gap-2">
                      <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{regTimeoutNotice}</span>
                    </div>
                  )}

                  <form onSubmit={handleSubmitRequest} className="space-y-4">
                    {/* 1. Packer Name & Mobile */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Packer Full Name <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                          <input
                            type="text"
                            required
                            placeholder="e.g. Ramesh Kumar Verma"
                            value={packerName}
                            onChange={(e) => setPackerName(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-600"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Mobile Number <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                          <input
                            type="text"
                            required
                            placeholder="+91 98765 43210"
                            value={mobileNumber}
                            onChange={(e) => setMobileNumber(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 font-mono focus:bg-white focus:outline-none focus:border-emerald-600"
                          />
                        </div>
                      </div>
                    </div>

                    {/* 2. Facility Type & Location Selection */}
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Facility Type <span className="text-rose-500">*</span>
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setFacilityType('store')}
                            className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                              facilityType === 'store'
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            Store Packer
                          </button>
                          <button
                            type="button"
                            onClick={() => setFacilityType('mother_hub')}
                            className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                              facilityType === 'mother_hub'
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            HubOS Packer
                          </button>
                        </div>
                      </div>

                      {facilityType === 'store' ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Store Outlet
                            </label>
                            <select
                              value={selectedOutletId}
                              onChange={(e) => setSelectedOutletId(e.target.value)}
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-600"
                            >
                              {outlets.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.name} ({o.city})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Warehouse Hub
                            </label>
                            <select
                              value={selectedWarehouseId}
                              onChange={(e) => setSelectedWarehouseId(e.target.value)}
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-600"
                            >
                              {wmsWarehouses.map((wh) => (
                                <option key={wh.id} value={wh.id}>
                                  {wh.name} ({wh.code})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            HubOS Location <span className="text-rose-500">*</span>
                          </label>
                          <select
                            value={selectedMotherHubId}
                            onChange={(e) => setSelectedMotherHubId(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-600"
                          >
                            {motherHubs.map((hub) => (
                              <option key={hub.id} value={hub.id}>
                                {hub.shortName} ({hub.code} · {hub.city})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {/* 3. Document Uploads (Aadhaar Front, Aadhaar Back, PAN Card) */}
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
                      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                        <CreditCard className="w-4 h-4 text-emerald-600" />
                        <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                          Document Details & Upload
                        </h4>
                      </div>

                      {/* ID Numbers */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Aadhaar Number (12 Digits) <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="XXXX XXXX XXXX"
                            value={aadharNumber}
                            onChange={(e) => setAadharNumber(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 font-mono focus:outline-none focus:border-emerald-600"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            PAN Card Number (10 Characters) <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="ABCDE1234F"
                            value={panNumber}
                            onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                            className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 font-mono focus:outline-none focus:border-emerald-600"
                          />
                        </div>
                      </div>

                      {/* 3 Real File Upload Controls */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {/* Doc 1: Aadhaar Front */}
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-bold text-slate-700">
                            1. Aadhaar Card (Front Side) <span className="text-rose-500">*</span>
                          </label>
                          {aadharFrontUrl ? (
                            <div className="rounded-xl border border-slate-300 bg-white overflow-hidden shadow-2xs">
                              <div className="relative group aspect-video flex items-center justify-center bg-slate-100">
                                {aadharFrontUrl.startsWith('data:application/pdf') ? (
                                  <div className="flex flex-col items-center gap-1 p-2 text-center">
                                    <FileText className="w-6 h-6 text-emerald-600" />
                                    <span className="text-[10px] font-semibold text-slate-700 truncate max-w-full px-2">
                                      {aadharFrontName || 'Aadhaar_Front.pdf'}
                                    </span>
                                  </div>
                                ) : (
                                  <img
                                    src={aadharFrontUrl}
                                    alt="Aadhaar Front"
                                    className="w-full h-full object-cover"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setZoomedDoc({
                                      url: aadharFrontUrl,
                                      title: 'Aadhaar Card (Front Side)',
                                      documentType: `Aadhaar No: ${aadharNumber || 'Uploaded'}`,
                                    })
                                  }
                                  className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-1.5 text-xs text-white font-medium transition cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View</span>
                                </button>
                              </div>
                              <div className="p-2 flex items-center justify-between gap-2 border-t border-slate-200 text-[11px]">
                                <label className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer inline-flex items-center gap-1">
                                  <Upload className="w-3 h-3" />
                                  <span>Change</span>
                                  <input
                                    type="file"
                                    accept="image/*,.pdf"
                                    className="hidden"
                                    onChange={(e) => handleDocumentUpload(e.target.files?.[0], 'aadhar_front')}
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAadharFrontUrl('');
                                    setAadharFrontName('');
                                  }}
                                  className="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 font-semibold cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          ) : (
                            <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-500 bg-white p-4 aspect-video cursor-pointer transition text-center">
                              <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
                                <Upload className="w-4 h-4" />
                              </div>
                              <div>
                                <span className="block text-xs font-bold text-slate-800">
                                  Upload Document
                                </span>
                                <span className="block text-[10px] text-slate-500 mt-0.5">
                                  JPG, PNG or PDF
                                </span>
                              </div>
                              <input
                                type="file"
                                accept="image/*,.pdf"
                                className="hidden"
                                onChange={(e) => handleDocumentUpload(e.target.files?.[0], 'aadhar_front')}
                              />
                            </label>
                          )}
                        </div>

                        {/* Doc 2: Aadhaar Back */}
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-bold text-slate-700">
                            2. Aadhaar Card (Back Side) <span className="text-rose-500">*</span>
                          </label>
                          {aadharBackUrl ? (
                            <div className="rounded-xl border border-slate-300 bg-white overflow-hidden shadow-2xs">
                              <div className="relative group aspect-video flex items-center justify-center bg-slate-100">
                                {aadharBackUrl.startsWith('data:application/pdf') ? (
                                  <div className="flex flex-col items-center gap-1 p-2 text-center">
                                    <FileText className="w-6 h-6 text-emerald-600" />
                                    <span className="text-[10px] font-semibold text-slate-700 truncate max-w-full px-2">
                                      {aadharBackName || 'Aadhaar_Back.pdf'}
                                    </span>
                                  </div>
                                ) : (
                                  <img
                                    src={aadharBackUrl}
                                    alt="Aadhaar Back"
                                    className="w-full h-full object-cover"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setZoomedDoc({
                                      url: aadharBackUrl,
                                      title: 'Aadhaar Card (Back Side)',
                                      documentType: `Aadhaar No: ${aadharNumber || 'Uploaded'}`,
                                    })
                                  }
                                  className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-1.5 text-xs text-white font-medium transition cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View</span>
                                </button>
                              </div>
                              <div className="p-2 flex items-center justify-between gap-2 border-t border-slate-200 text-[11px]">
                                <label className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer inline-flex items-center gap-1">
                                  <Upload className="w-3 h-3" />
                                  <span>Change</span>
                                  <input
                                    type="file"
                                    accept="image/*,.pdf"
                                    className="hidden"
                                    onChange={(e) => handleDocumentUpload(e.target.files?.[0], 'aadhar_back')}
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAadharBackUrl('');
                                    setAadharBackName('');
                                  }}
                                  className="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 font-semibold cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          ) : (
                            <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-500 bg-white p-4 aspect-video cursor-pointer transition text-center">
                              <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
                                <Upload className="w-4 h-4" />
                              </div>
                              <div>
                                <span className="block text-xs font-bold text-slate-800">
                                  Upload Document
                                </span>
                                <span className="block text-[10px] text-slate-500 mt-0.5">
                                  JPG, PNG or PDF
                                </span>
                              </div>
                              <input
                                type="file"
                                accept="image/*,.pdf"
                                className="hidden"
                                onChange={(e) => handleDocumentUpload(e.target.files?.[0], 'aadhar_back')}
                              />
                            </label>
                          )}
                        </div>

                        {/* Doc 3: PAN Card */}
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-bold text-slate-700">
                            3. PAN Card <span className="text-rose-500">*</span>
                          </label>
                          {panCardUrl ? (
                            <div className="rounded-xl border border-slate-300 bg-white overflow-hidden shadow-2xs">
                              <div className="relative group aspect-video flex items-center justify-center bg-slate-100">
                                {panCardUrl.startsWith('data:application/pdf') ? (
                                  <div className="flex flex-col items-center gap-1 p-2 text-center">
                                    <FileText className="w-6 h-6 text-emerald-600" />
                                    <span className="text-[10px] font-semibold text-slate-700 truncate max-w-full px-2">
                                      {panCardName || 'PAN_Card.pdf'}
                                    </span>
                                  </div>
                                ) : (
                                  <img
                                    src={panCardUrl}
                                    alt="PAN Card"
                                    className="w-full h-full object-cover"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setZoomedDoc({
                                      url: panCardUrl,
                                      title: 'PAN Card',
                                      documentType: `PAN No: ${panNumber || 'Uploaded'}`,
                                    })
                                  }
                                  className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-1.5 text-xs text-white font-medium transition cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View</span>
                                </button>
                              </div>
                              <div className="p-2 flex items-center justify-between gap-2 border-t border-slate-200 text-[11px]">
                                <label className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer inline-flex items-center gap-1">
                                  <Upload className="w-3 h-3" />
                                  <span>Change</span>
                                  <input
                                    type="file"
                                    accept="image/*,.pdf"
                                    className="hidden"
                                    onChange={(e) => handleDocumentUpload(e.target.files?.[0], 'pan')}
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPanCardUrl('');
                                    setPanCardName('');
                                  }}
                                  className="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 font-semibold cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          ) : (
                            <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-500 bg-white p-4 aspect-video cursor-pointer transition text-center">
                              <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
                                <Upload className="w-4 h-4" />
                              </div>
                              <div>
                                <span className="block text-xs font-bold text-slate-800">
                                  Upload Document
                                </span>
                                <span className="block text-[10px] text-slate-500 mt-0.5">
                                  JPG, PNG or PDF
                                </span>
                              </div>
                              <input
                                type="file"
                                accept="image/*,.pdf"
                                className="hidden"
                                onChange={(e) => handleDocumentUpload(e.target.files?.[0], 'pan')}
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 4. 6-Digit Store OTP Section */}
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <KeyRound className="w-4 h-4 text-slate-700" />
                          <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                            6-Digit Store OTP
                          </h4>
                        </div>

                        <button
                          type="button"
                          onClick={handleGenerateNewStoreOtp}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Generate New OTP</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-slate-200 shadow-2xs">
                        <div className="flex items-center gap-1.5">
                          {storeGeneratedOtp.split('').map((digit, idx) => (
                            <div
                              key={idx}
                              className="w-8 h-10 sm:w-10 sm:h-12 rounded-lg bg-slate-50 border border-slate-300 flex items-center justify-center font-mono font-extrabold text-base sm:text-xl text-slate-900"
                            >
                              {digit}
                            </div>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCopyOtp(storeGeneratedOtp)}
                          className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium flex items-center gap-1.5 cursor-pointer border border-slate-300"
                        >
                          {otpCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-600" />}
                          <span>{otpCopied ? 'Copied' : 'Copy OTP'}</span>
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
                      onRefresh={() => {
                        setCaptchaCode(generateCaptchaCode(6));
                        setCaptchaInput('');
                        setCaptchaError(null);
                      }}
                      error={captchaError}
                    />

                    <div className="pt-2 flex items-center justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveTab('requests')}
                        className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition border border-slate-200"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition flex items-center gap-2 cursor-pointer"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>Submit Packer Request</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}

          {/* ================================================================ */}
          {/* TAB 3: ACTIVE STAFF PERMISSIONS (CLEAN LIST) */}
          {/* ================================================================ */}
          {activeTab === 'staff_permissions' && (
            <div className="divide-y divide-slate-200 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              {scopedWmsStaff.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-xs">
                  No active warehouse staff assigned to this store yet.
                </div>
              ) : (
                scopedWmsStaff.map((staff) => {
                const perms: WmsPermissions = staff.permissions || {
                  orderPicking: true,
                  binAudit: true,
                  putaway: true,
                  receiving: true,
                };
                return (
                  <div key={staff.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">{staff.name}</h4>
                      <p className="text-xs text-slate-500 mt-0.5 font-mono">
                        {staff.phone || '+91 98390 11223'} · {staff.facilityType === 'mother_hub' ? 'HubOS' : 'Store'} · {staff.facilityType === 'mother_hub' ? (staff.motherHubName || staff.assignedWarehouseId) : (staff.storeId || staff.assignedWarehouseId)}
                      </p>
                    </div>

                    {/* Permission Switches */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { key: 'orderPicking' as const, label: 'Order Picking' },
                        { key: 'binAudit' as const, label: 'Bin Audit' },
                        { key: 'putaway' as const, label: 'Putaway' },
                        { key: 'receiving' as const, label: 'Receiving' },
                      ].map((item) => {
                        const enabled = perms[item.key];
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => {
                              const updated = {
                                ...perms,
                                [item.key]: !enabled,
                              };
                              updatePackerPermissions(staff.id, updated);
                            }}
                            className={`px-3 py-2 rounded-xl border text-left transition flex items-center justify-between gap-2 cursor-pointer ${
                              enabled
                                ? 'bg-white border-slate-900 text-slate-900'
                                : 'bg-slate-50 border-slate-200 text-slate-400'
                            }`}
                          >
                            <span className="text-[11px] font-semibold">{item.label}</span>
                            <div
                              className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                                enabled ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-500'
                              }`}
                            >
                              {enabled ? <Check className="w-2.5 h-2.5" /> : <X className="w-2.5 h-2.5" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              }))}
            </div>
          )}
            </>
          )}
        </div>
      </div>

      {/* ==================================================================== */}
      {/* MODAL: VIEW & APPROVE PACKER REQUEST */}
      {/* ==================================================================== */}
      {reviewingRequest && (
        <div className="fixed inset-0 z-60 bg-white w-screen h-screen flex flex-col overflow-y-auto p-4 sm:p-6">
          <div className="bg-white w-full max-w-3xl mx-auto p-2 sm:p-4 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-bold text-slate-900 text-base">
                {reviewingRequest.packerName}
              </h3>
              <button
                onClick={() => setReviewingRequest(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer p-1"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Numbered Request Details */}
            <ol className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-1.5 text-xs text-slate-700">
              <li>
                <span className="font-semibold text-slate-900">1. Request ID:</span>{' '}
                <span className="font-mono">{reviewingRequest.id}</span>
              </li>
              <li>
                <span className="font-semibold text-slate-900">2. Mobile:</span>{' '}
                <span className="font-mono">{reviewingRequest.mobileNumber}</span>
              </li>
              <li>
                <span className="font-semibold text-slate-900">3. Status:</span>{' '}
                <span className="capitalize font-semibold">{reviewingRequest.status}</span>
              </li>
              <li>
                <span className="font-semibold text-slate-900">4. Facility Type:</span>{' '}
                {reviewingRequest.facilityType === 'mother_hub' ? 'HubOS' : 'Store'}
              </li>
              <li>
                <span className="font-semibold text-slate-900">5. Location:</span>{' '}
                {reviewingRequest.facilityType === 'mother_hub'
                  ? reviewingRequest.motherHubName || reviewingRequest.warehouseName
                  : `${reviewingRequest.storeName} · ${reviewingRequest.warehouseName}`}
              </li>
              <li>
                <span className="font-semibold text-slate-900">6. OTP:</span>{' '}
                <span className="font-mono font-bold text-slate-900">{reviewingRequest.storeGeneratedOtp}</span>
              </li>
              <li>
                <span className="font-semibold text-slate-900">7. Requested By:</span>{' '}
                {reviewingRequest.requestedBy} ({new Date(reviewingRequest.requestedAt).toLocaleDateString()})
              </li>
              <li>
                <span className="font-semibold text-slate-900">8. Aadhaar No:</span>{' '}
                <span className="font-mono">{reviewingRequest.aadharNumber || 'Attached'}</span>
              </li>
              <li>
                <span className="font-semibold text-slate-900">9. PAN No:</span>{' '}
                <span className="font-mono">{reviewingRequest.panNumber || 'Attached'}</span>
              </li>
              {reviewingRequest.rejectionReason && (
                <li className="text-rose-600">
                  <span className="font-semibold">10. Rejection Reason:</span>{' '}
                  {reviewingRequest.rejectionReason}
                </li>
              )}
            </ol>

            {/* KYC Document Viewer */}
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold text-slate-800">
                  Uploaded Documents
                </span>
                <div className="flex items-center gap-1">
                  {(['aadhar_front', 'aadhar_back', 'pan'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setReviewingDocTab(tab)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold transition cursor-pointer ${
                        reviewingDocTab === tab
                          ? 'bg-slate-900 text-white'
                          : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
                      }`}
                    >
                      {tab === 'aadhar_front'
                        ? 'Aadhaar Front'
                        : tab === 'aadhar_back'
                        ? 'Aadhaar Back'
                        : 'PAN Card'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative rounded-xl border border-slate-300 bg-white overflow-hidden aspect-video flex items-center justify-center shadow-2xs">
                {(() => {
                  const activeDocUrl =
                    reviewingDocTab === 'aadhar_front'
                      ? reviewingRequest.aadharFrontUrl
                      : reviewingDocTab === 'aadhar_back'
                      ? reviewingRequest.aadharBackUrl
                      : reviewingRequest.panCardUrl;
                  return activeDocUrl.startsWith('data:application/pdf') ? (
                    <iframe
                      src={activeDocUrl}
                      title="KYC Document Preview"
                      className="w-full h-full bg-white"
                    />
                  ) : (
                    <img
                      src={activeDocUrl}
                      alt="KYC Document Preview"
                      className="w-full h-full object-contain"
                    />
                  );
                })()}
                <button
                  type="button"
                  onClick={() =>
                    setZoomedDoc({
                      url:
                        reviewingDocTab === 'aadhar_front'
                          ? reviewingRequest.aadharFrontUrl
                          : reviewingDocTab === 'aadhar_back'
                          ? reviewingRequest.aadharBackUrl
                          : reviewingRequest.panCardUrl,
                      title: `${reviewingRequest.packerName} — ${
                        reviewingDocTab === 'aadhar_front'
                          ? 'Aadhaar Front'
                          : reviewingDocTab === 'aadhar_back'
                          ? 'Aadhaar Back'
                          : 'PAN Card'
                      }`,
                      documentType:
                        reviewingDocTab === 'pan'
                          ? `PAN: ${reviewingRequest.panNumber || 'Verified'}`
                          : `Aadhaar: ${reviewingRequest.aadharNumber || 'Verified'}`,
                    })
                  }
                  className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-black/70 hover:bg-black/90 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Full View</span>
                </button>
              </div>
            </div>

            {/* Permissions */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-800">Permissions</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { key: 'orderPicking' as const, label: '1. Order Picking' },
                  { key: 'binAudit' as const, label: '2. Bin Audit' },
                  { key: 'putaway' as const, label: '3. Putaway' },
                  { key: 'receiving' as const, label: '4. Receiving' },
                ].map((item) => {
                  const enabled = permissionsState[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() =>
                        setPermissionsState((prev) => ({ ...prev, [item.key]: !enabled }))
                      }
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-between gap-2 cursor-pointer ${
                        enabled
                          ? 'bg-white border-slate-900 text-slate-900'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                      }`}
                    >
                      <span>{item.label}</span>
                      {enabled ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-200 flex-wrap">
              {reviewingRequest.status === 'pending' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = reviewingRequest;
                    setReviewingRequest(null);
                    setRejectModalReq(target);
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer transition"
                >
                  Reject
                </button>
              )}
              <button
                type="button"
                onClick={() => setReviewingRequest(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition border border-slate-200"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleConfirmApproval}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition flex items-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{reviewingRequest.status === 'pending' ? 'Approve & Activate' : 'Save Permissions'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: ADMIN REJECT PACKER REQUEST */}
      {/* ==================================================================== */}
      {rejectModalReq && (
        <div className="fixed inset-0 z-60 bg-white w-screen h-screen flex flex-col items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="font-bold text-rose-600 text-sm flex items-center gap-2">
                <XCircle className="w-4 h-4" />
                Reject Packer Onboarding Request
              </h3>
              <button
                onClick={() => setRejectModalReq(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-700">
              Are you sure you want to reject the packer onboarding request for{' '}
              <strong className="text-slate-900">{rejectModalReq.packerName}</strong> (
              {rejectModalReq.mobileNumber}) from{' '}
              <strong className="text-slate-800">{rejectModalReq.storeName}</strong>?
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Rejection Reason</label>
              <textarea
                rows={3}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 text-slate-900 rounded-xl border border-slate-300 text-xs focus:bg-white focus:outline-none focus:border-rose-500"
                placeholder="State reason for rejecting request..."
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRejectModalReq(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-bold cursor-pointer transition border border-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shadow-xs transition"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: FULLSCREEN KYC DOCUMENT VIEWER */}
      {/* ==================================================================== */}
      {zoomedDoc && (
        <div className="fixed inset-0 z-70 bg-white w-screen h-screen flex flex-col overflow-y-auto p-4 sm:p-6">
          <div className="max-w-4xl w-full mx-auto bg-white space-y-3 p-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-600" />
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">{zoomedDoc.title}</h4>
                  <p className="text-[11px] text-slate-500 font-mono">{zoomedDoc.documentType}</p>
                </div>
              </div>
              <button
                onClick={() => setZoomedDoc(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-h-[70vh] overflow-hidden rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center p-2">
              {zoomedDoc.url.startsWith('data:application/pdf') ? (
                <iframe
                  src={zoomedDoc.url}
                  title={zoomedDoc.title}
                  className="w-full h-[65vh] rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={zoomedDoc.url}
                  alt="Document Full"
                  className="max-h-[65vh] object-contain w-auto rounded-lg shadow-xs"
                />
              )}
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Verified Government Document & Identity Stamp</span>
              <button
                onClick={() => setZoomedDoc(null)}
                className="px-3.5 py-1.5 rounded-lg bg-slate-100 text-slate-800 hover:bg-slate-200 text-xs font-bold cursor-pointer border border-slate-200 transition"
              >
                Close Viewer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
