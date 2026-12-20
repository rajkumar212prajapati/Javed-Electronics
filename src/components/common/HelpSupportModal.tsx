import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { getWhatsAppClickToChatUrl } from '../../utils/whatsapp';
import {
  HELP_SUPPORT_REASONS,
  SUGGESTION_REASONS,
  type PublicTrackedSupportInquiry,
  type SupportInquiryRecord,
  type SupportInquiryType,
} from '../../types/supportInquiry';
import {
  loadLocalSupportHistory,
  submitSupportInquiryApi,
  trackSupportInquiryApi,
} from '../../services/supportInquiryService';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Headphones,
  Lightbulb,
  Mail,
  MessageCircle,
  Phone,
  Search,
  Send,
  X,
  AlertCircle,
} from 'lucide-react';

export const HelpSupportModal: React.FC = () => {
  const {
    activeModal,
    setActiveModal,
    currentUser,
    isAuthenticated,
    orders,
    settings,
    brandingSettings,
  } = useStore();

  const [inquiryType, setInquiryType] = useState<SupportInquiryType>('help_support');
  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [orderId, setOrderId] = useState('');
  const [reason, setReason] = useState<string>(HELP_SUPPORT_REASONS[0]);
  const [message, setMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<SupportInquiryRecord | null>(null);
  const [copiedRef, setCopiedRef] = useState<string | null>(null);

  const [recentHistory, setRecentHistory] = useState<SupportInquiryRecord[]>([]);
  const [trackRefInput, setTrackRefInput] = useState('');
  const [tracking, setTracking] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackedResult, setTrackedResult] = useState<PublicTrackedSupportInquiry | null>(null);

  const isOpen = activeModal === 'help_support';

  // Sync defaults and history when opened
  useEffect(() => {
    if (!isOpen) return;
    setRecentHistory(loadLocalSupportHistory());
    if (isAuthenticated && currentUser) {
      if (!fullName && currentUser.name && currentUser.name !== 'Guest User') {
        setFullName(currentUser.name);
      }
      if (!mobileNumber && currentUser.phone) {
        setMobileNumber(currentUser.phone);
      }
      if (!email && currentUser.email) {
        setEmail(currentUser.email);
      }
    }
  }, [isOpen, isAuthenticated, currentUser]);

  // Body scroll lock + Escape key close
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, setActiveModal]);

  const reasonOptions = useMemo(
    () => (inquiryType === 'suggestion' ? SUGGESTION_REASONS : HELP_SUPPORT_REASONS),
    [inquiryType]
  );

  // Recent customer orders for one-tap Order ID fill (only for signed-in user)
  const customerRecentOrders = useMemo(() => {
    if (!isAuthenticated || !currentUser?.id) return [];
    return orders
      .filter(
        (o) =>
          o.userId === currentUser.id ||
          o.customer?.id === currentUser.id ||
          (currentUser.phone && o.customer?.phone === currentUser.phone)
      )
      .slice(0, 6);
  }, [isAuthenticated, currentUser, orders]);

  if (!isOpen) return null;

  const brandName = brandingSettings.brandName || 'Javed Electronics';
  const supportPhone = brandingSettings.supportPhone || settings.phone;
  const supportEmail = brandingSettings.supportEmail || settings.email;
  const businessHours = brandingSettings.businessHours || 'Mon - Sun: 10:00 AM - 09:30 PM';
  const whatsappUrl = getWhatsAppClickToChatUrl(
    brandingSettings.supportWhatsApp || settings.whatsappNumber,
    `Hello ${brandName}, I need help with an order or support inquiry.`
  );

  const handleSwitchType = (nextType: SupportInquiryType) => {
    setInquiryType(nextType);
    setReason(nextType === 'suggestion' ? SUGGESTION_REASONS[0] : HELP_SUPPORT_REASONS[0]);
    setErrorMsg(null);
  };

  const handleCopyRef = (refId: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(refId).catch(() => {});
    }
    setCopiedRef(refId);
    window.setTimeout(() => setCopiedRef((prev) => (prev === refId ? null : prev)), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = fullName.trim();
    const digits = mobileNumber.replace(/\D/g, '');
    const normalizedMobile =
      digits.length === 12 && digits.startsWith('91')
        ? digits.slice(2)
        : digits.length === 11 && digits.startsWith('0')
        ? digits.slice(1)
        : digits;

    if (trimmedName.length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(normalizedMobile)) {
      setErrorMsg('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setErrorMsg('Please enter a valid email address or leave it blank.');
      return;
    }
    if (message.trim().length < 5) {
      setErrorMsg('Please describe your query or suggestion in a few words.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitSupportInquiryApi({
        inquiryType,
        userId: isAuthenticated && currentUser?.id ? currentUser.id : null,
        fullName: trimmedName,
        mobileNumber: normalizedMobile,
        email: email.trim() || undefined,
        orderId: orderId.trim() || undefined,
        reason,
        message: message.trim(),
      });
      setSubmittedRecord(created);
      setRecentHistory(loadLocalSupportHistory());
      setOrderId('');
      setMessage('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not submit your request. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    setTrackedResult(null);
    if (!trackRefInput.trim()) return;
    setTracking(true);
    try {
      const found = await trackSupportInquiryApi(trackRefInput.trim());
      setTrackedResult(found);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Reference ID not found.');
    } finally {
      setTracking(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${brandName} Help, Support & Suggestions`}
      className="fixed inset-0 z-50 bg-slate-50 flex flex-col w-full h-[100dvh] overflow-hidden"
    >
      {/* Full-Screen Top Header */}
      <header className="bg-white border-b border-slate-200 shrink-0">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Back to store"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900 shrink-0 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 block truncate">
                Customer Care &amp; Feedback Desk
              </span>
              <h2 className="text-sm sm:text-lg font-extrabold text-slate-900 truncate">
                Help, Support &amp; Suggestions — {brandName}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label="Close help and support form"
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Full-Screen Scrollable Content */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Primary Form Column */}
          <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-4 sm:p-6 space-y-5">
            {submittedRecord ? (
              <div className="space-y-5 py-2">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                      {submittedRecord.inquiryType === 'suggestion'
                        ? 'Thank you for your suggestion'
                        : 'Your support request has been received'}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      Our support team has logged your request and will reach out on{' '}
                      <span className="font-semibold text-slate-900 tabular-nums">
                        +91 {submittedRecord.mobileNumber}
                      </span>
                      {submittedRecord.email ? ` or ${submittedRecord.email}` : ''}.
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap pb-2 border-b border-slate-200">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Reference ID</span>
                      <span className="text-sm font-mono font-extrabold text-slate-900">
                        {submittedRecord.referenceId}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyRef(submittedRecord.referenceId)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>
                        {copiedRef === submittedRecord.referenceId ? 'Copied' : 'Copy Reference'}
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
                    <div>
                      <span className="text-slate-500">Full Name: </span>
                      <span className="font-semibold text-slate-900">{submittedRecord.fullName}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Reason: </span>
                      <span className="font-semibold text-slate-900">{submittedRecord.reason}</span>
                    </div>
                    {submittedRecord.orderId && (
                      <div>
                        <span className="text-slate-500">Order ID: </span>
                        <span className="font-mono font-semibold text-slate-900">
                          {submittedRecord.orderId}
                        </span>
                      </div>
                    )}
                    <div>
                      <span className="text-slate-500">Submitted: </span>
                      <span className="font-medium text-slate-900 tabular-nums">
                        {new Date(submittedRecord.createdAt).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setSubmittedRecord(null)}
                    className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    Submit Another Request
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer transition-colors"
                  >
                    Back to Store
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div className="space-y-1">
                  <h3 className="text-base font-extrabold text-slate-900">
                    How can we help you today?
                  </h3>
                  <p className="text-xs text-slate-600">
                    Fill in your details below for order assistance, product support, or a store suggestion.
                  </p>
                </div>

                {/* Request Type Segmented Control */}
                <div
                  role="tablist"
                  aria-label="Contact request type"
                  className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100 border border-slate-200"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inquiryType === 'help_support'}
                    onClick={() => handleSwitchType('help_support')}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                      inquiryType === 'help_support'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    <Headphones className="w-4 h-4 shrink-0" />
                    <span>Help &amp; Support</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inquiryType === 'suggestion'}
                    onClick={() => handleSwitchType('suggestion')}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                      inquiryType === 'suggestion'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    <Lightbulb className="w-4 h-4 shrink-0" />
                    <span>Suggestion</span>
                  </button>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* Full Name & Mobile Number */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="support-full-name"
                      className="block text-xs font-bold text-slate-800"
                    >
                      Full Name <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="support-full-name"
                      type="text"
                      required
                      maxLength={100}
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="support-mobile"
                      className="block text-xs font-bold text-slate-800"
                    >
                      Mobile Number <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="support-mobile"
                      type="tel"
                      required
                      inputMode="numeric"
                      maxLength={15}
                      autoComplete="tel"
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-mono text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                    />
                  </div>
                </div>

                {/* Email Address (Optional) & Order ID (Optional) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="support-email"
                      className="block text-xs font-bold text-slate-800"
                    >
                      Email Address{' '}
                      <span className="font-normal text-slate-500">(if applicable)</span>
                    </label>
                    <input
                      id="support-email"
                      type="email"
                      maxLength={120}
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="support-order-id"
                      className="block text-xs font-bold text-slate-800"
                    >
                      Order ID{' '}
                      <span className="font-normal text-slate-500">(if applicable)</span>
                    </label>
                    <input
                      id="support-order-id"
                      type="text"
                      maxLength={50}
                      value={orderId}
                      onChange={(e) => setOrderId(e.target.value)}
                      placeholder="e.g. JE-2026-1042"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-mono text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                    />
                  </div>
                </div>

                {/* Optional quick-fill from signed-in customer's recent orders */}
                {customerRecentOrders.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-slate-500">
                      Tap a recent order to fill Order ID:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {customerRecentOrders.map((ord) => (
                        <button
                          key={ord.id}
                          type="button"
                          onClick={() => setOrderId(ord.id)}
                          className={`px-2.5 py-1.5 rounded-md border text-[11px] font-mono font-semibold cursor-pointer transition-colors ${
                            orderId === ord.id
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {ord.id}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Reason for Contact */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="support-reason"
                    className="block text-xs font-bold text-slate-800"
                  >
                    Reason for Contact <span className="text-rose-600">*</span>
                  </label>
                  <select
                    id="support-reason"
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                  >
                    {reasonOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Detailed Message */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="support-message"
                    className="block text-xs font-bold text-slate-800"
                  >
                    {inquiryType === 'suggestion'
                      ? 'Your Suggestion / Feedback'
                      : 'How can we help?'}{' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    id="support-message"
                    required
                    rows={4}
                    maxLength={2000}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={
                      inquiryType === 'suggestion'
                        ? 'Share your idea, product request, or feedback to help us serve you better...'
                        : 'Describe your question, order issue, or support requirement clearly...'
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 resize-y"
                  />
                  <div className="text-right text-[11px] text-slate-400 tabular-nums">
                    {message.length} / 2000
                  </div>
                </div>

                <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-500">
                    Typical response time: within 2–4 business hours
                  </span>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-bold cursor-pointer transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    <span>
                      {submitting
                        ? 'Submitting...'
                        : inquiryType === 'suggestion'
                        ? 'Submit Suggestion'
                        : 'Submit Support Request'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Secondary Utility Column: Track + Direct Contact + Recent Submissions */}
          <aside className="lg:col-span-5 space-y-4">
            {/* Track Status Card */}
            <form
              onSubmit={handleTrack}
              className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-3"
            >
              <label
                htmlFor="track-support-ref"
                className="block text-sm font-extrabold text-slate-900"
              >
                Track a Previous Request
              </label>
              <div className="flex gap-2">
                <input
                  id="track-support-ref"
                  type="text"
                  value={trackRefInput}
                  onChange={(e) => setTrackRefInput(e.target.value)}
                  placeholder="Reference ID (e.g. SUP-2026-1001)"
                  className="flex-1 min-w-0 px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-900 placeholder:font-sans"
                />
                <button
                  type="submit"
                  disabled={tracking}
                  className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{tracking ? 'Checking...' : 'Track'}</span>
                </button>
              </div>
              {trackError && (
                <p className="text-xs text-rose-700 font-medium">{trackError}</p>
              )}
              {trackedResult && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-extrabold text-slate-900">
                      {trackedResult.referenceId}
                    </span>
                    <span className="font-bold uppercase text-[11px] text-indigo-700">
                      {trackedResult.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-slate-700 font-medium">{trackedResult.reason}</p>
                  <p className="text-[11px] text-slate-500">
                    {trackedResult.fullNameInitials} · {trackedResult.maskedMobile}
                    {trackedResult.orderId ? ` · Order ${trackedResult.orderId}` : ''}
                  </p>
                  {trackedResult.adminNotes && (
                    <p className="text-[11px] text-emerald-800 font-medium pt-1 border-t border-slate-200">
                      Support update: {trackedResult.adminNotes}
                    </p>
                  )}
                </div>
              )}
            </form>

            {/* Direct Contact Channels */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900">Direct Support Channels</h3>
              <div className="space-y-2.5 text-xs text-slate-700">
                <a
                  href={`tel:${supportPhone}`}
                  className="flex items-center gap-2.5 hover:text-slate-950 font-medium"
                >
                  <Phone className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{supportPhone}</span>
                </a>
                <a
                  href={`mailto:${supportEmail}`}
                  className="flex items-center gap-2.5 hover:text-slate-950 font-medium break-all"
                >
                  <Mail className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{supportEmail}</span>
                </a>
                <div className="flex items-center gap-2.5 text-slate-600">
                  <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>{businessHours}</span>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp Support</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    window.dispatchEvent(new CustomEvent('open-customer-support-chat'));
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer transition-colors"
                >
                  <Headphones className="w-3.5 h-3.5" />
                  <span>Open Live Chat</span>
                </button>
              </div>
            </div>

            {/* Recent Submissions from This Browser */}
            {recentHistory.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-2.5">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Your Recent Submissions ({recentHistory.length})
                </h3>
                <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                  {recentHistory.slice(0, 5).map((item) => (
                    <div key={item.referenceId} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setTrackRefInput(item.referenceId);
                            handleCopyRef(item.referenceId);
                          }}
                          className="font-mono font-bold text-slate-900 hover:text-rose-700 cursor-pointer"
                          title="Click to copy reference ID"
                        >
                          {item.referenceId}
                        </button>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {new Date(item.createdAt).toLocaleDateString('en-IN')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 font-medium truncate">{item.reason}</p>
                      <p className="text-[11px] text-slate-500 line-clamp-1">{item.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>

      {/* Full-Screen Sticky Footer */}
      <footer className="bg-white border-t border-slate-200 shrink-0">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            {brandName} Customer Support · For formal statutory complaints, use the Grievance Portal.
          </span>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-slate-800 cursor-pointer transition-colors"
          >
            Back to Store
          </button>
        </div>
      </footer>
    </div>
  );
};
