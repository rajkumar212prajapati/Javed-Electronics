import React, { useState, useMemo, useEffect } from 'react';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/currency';
import {
  DEFAULT_SERVICE_TERMS,
  SERVICE_STATUS_META,
  evaluateServiceWarranty,
  resolveEffectiveServiceStatus,
} from '../../utils/serviceStoreUtils';
import { ServiceListing, ServiceRequest } from '../../types';
import { recordUserGranularConsent } from '../../services/complianceService';
import {
  Wrench,
  ClipboardList,
  PlusCircle,
  Search,
  Phone,
  ShieldCheck,
  Clock,
  MapPin,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Lock,
  RotateCcw,
  CreditCard,
  FileText,
  ChevronDown,
  ChevronUp,
  UserCheck,
  Sparkles,
  ShoppingBag,
} from 'lucide-react';

type ServiceStoreTab = 'browse' | 'raise_request' | 'all_requests';

const PROGRESS_STEPS = [
  'Submitted',
  'Accepted',
  'Quotation',
  'Servicing',
  'Completed',
  'Paid',
  'Closed',
];

export const ServiceStoreView: React.FC = () => {
  const {
    serviceCategories,
    serviceListings,
    serviceRequests,
    currentUser,
    isAuthenticated,
    setActiveStoreMode,
    submitServiceRequest,
    acceptServiceQuotation,
    submitCustomerServicePayment,
    reopenServiceRequestUnderWarranty,
    customerLocation,
    locationServiceability,
    setActiveModal,
  } = useStore();

  const isServiceAreaUnavailable = Boolean(customerLocation) && !locationServiceability.isServiceable;

  const [activeTab, setActiveTab] = useState<ServiceStoreTab>('browse');
  const [browseCategoryFilter, setBrowseCategoryFilter] = useState<string>('all');
  const [browseSearch, setBrowseSearch] = useState('');

  // 2-Step Raise Request Wizard State
  const [wizardStep, setWizardStep] = useState<1 | 2>(1);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    serviceCategories[0]?.id || ''
  );
  const [selectedSubCategoryId, setSelectedSubCategoryId] = useState<string>(
    serviceCategories[0]?.subCategories[0]?.id || ''
  );
  const [selectedListingId, setSelectedListingId] = useState<string>('');
  const [productName, setProductName] = useState('');
  const [issueDescription, setIssueDescription] = useState('');

  const defaultAddr = currentUser.savedAddresses?.[0];
  const [customerName, setCustomerName] = useState(currentUser.name || '');
  const [customerPhone, setCustomerPhone] = useState(currentUser.phone || '');
  const [customerEmail, setCustomerEmail] = useState(currentUser.email || '');
  const [customerAddress, setCustomerAddress] = useState(
    defaultAddr
      ? [defaultAddr.addressLine, defaultAddr.area, defaultAddr.city, defaultAddr.state]
          .filter(Boolean)
          .join(', ')
      : ''
  );
  const [customerPincode, setCustomerPincode] = useState(defaultAddr?.pincode || '401209');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // All Requests Section State
  const [requestStatusFilter, setRequestStatusFilter] = useState<string>('all');
  const [highlightedRequestId, setHighlightedRequestId] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [expandedTimelineId, setExpandedTimelineId] = useState<string | null>(null);

  // Payment inline state
  const [payingRequestId, setPayingRequestId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'cash' | 'card' | 'online'>('upi');
  const [paymentRef, setPaymentRef] = useState('');

  // Reopen inline state
  const [reopeningRequestId, setReopeningRequestId] = useState<string | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  // Keep customer details synced when logged-in user changes
  useEffect(() => {
    if (isAuthenticated && currentUser.name) {
      setCustomerName((prev) => prev || currentUser.name);
      setCustomerPhone((prev) => prev || currentUser.phone);
      setCustomerEmail((prev) => prev || currentUser.email);
    }
  }, [isAuthenticated, currentUser]);

  const activeListings = useMemo(
    () => serviceListings.filter((s) => s.isActive),
    [serviceListings]
  );

  const filteredBrowseListings = useMemo(() => {
    const q = browseSearch.trim().toLowerCase();
    return activeListings.filter((item) => {
      if (browseCategoryFilter !== 'all' && item.categoryId !== browseCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q) ||
        item.subCategoryName.toLowerCase().includes(q) ||
        item.providerName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [activeListings, browseCategoryFilter, browseSearch]);

  const currentCategoryObj = useMemo(
    () => serviceCategories.find((c) => c.id === selectedCategoryId) || serviceCategories[0],
    [serviceCategories, selectedCategoryId]
  );

  const availableSubCategories = currentCategoryObj?.subCategories || [];

  const matchingListingsForSelection = useMemo(() => {
    const exact = activeListings.filter(
      (s) => s.categoryId === selectedCategoryId && s.subCategoryId === selectedSubCategoryId
    );
    if (exact.length > 0) return exact;
    return activeListings.filter((s) => s.categoryId === selectedCategoryId);
  }, [activeListings, selectedCategoryId, selectedSubCategoryId]);

  const activeSelectedListing: ServiceListing | undefined = useMemo(() => {
    if (selectedListingId) {
      const found = activeListings.find((s) => s.id === selectedListingId);
      if (found) return found;
    }
    return matchingListingsForSelection[0];
  }, [activeListings, selectedListingId, matchingListingsForSelection]);

  const currentSubCategoryObj = availableSubCategories.find(
    (s) => s.id === selectedSubCategoryId
  );

  const effectiveBasicCharge =
    activeSelectedListing?.basicCharge ?? currentSubCategoryObj?.defaultBasicCharge ?? 199;
  const effectiveTerms = activeSelectedListing?.termsAndConditions || DEFAULT_SERVICE_TERMS;
  const effectiveWarrantyDays = activeSelectedListing?.warrantyDays ?? 30;

  const customerRequests = useMemo(() => {
    // Show requests belonging to the current customer (or all local browser requests when guest/demo)
    return serviceRequests
      .filter((req) => {
        if (!isAuthenticated || currentUser.role === 'super_admin') return true;
        return (
          req.customerId === currentUser.id ||
          req.customerId === 'guest_customer' ||
          req.customerId === 'user_cust_1' ||
          (currentUser.phone && req.customerPhone === currentUser.phone)
        );
      })
      .filter((req) => {
        if (requestStatusFilter === 'all') return true;
        const eff = resolveEffectiveServiceStatus(req);
        if (requestStatusFilter === 'active') {
          return ['submitted', 'accepted', 'quotation_sent', 'quotation_accepted', 'service_completed', 'customer_paid', 'reopened'].includes(eff);
        }
        return eff === requestStatusFilter;
      });
  }, [serviceRequests, isAuthenticated, currentUser, requestStatusFilter]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedbackToast({ type, text });
    setTimeout(() => setFeedbackToast(null), 4500);
  };

  const handleCategoryChange = (catId: string) => {
    setSelectedCategoryId(catId);
    const nextCat = serviceCategories.find((c) => c.id === catId);
    const firstSub = nextCat?.subCategories[0]?.id || '';
    setSelectedSubCategoryId(firstSub);
    setSelectedListingId('');
  };

  const handleSubCategoryChange = (subId: string) => {
    setSelectedSubCategoryId(subId);
    setSelectedListingId('');
  };

  const handleStartRequestFromListing = (listing: ServiceListing) => {
    setSelectedCategoryId(listing.categoryId);
    setSelectedSubCategoryId(listing.subCategoryId);
    setSelectedListingId(listing.id);
    setWizardStep(1);
    setTermsAccepted(false);
    setFormError(null);
    setActiveTab('raise_request');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleProceedToStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (isServiceAreaUnavailable) {
      setFormError('We are not available in your area. Please change your location to book a service.');
      return;
    }
    if (!selectedCategoryId || !selectedSubCategoryId) {
      setFormError('Please select both a Service Category and Subcategory.');
      return;
    }
    if (!productName.trim()) {
      setFormError('Please enter your Product Name (e.g., Samsung Split AC, Redmi Note 13).');
      return;
    }
    if (!issueDescription.trim() || issueDescription.trim().length < 6) {
      setFormError('Please describe the product issue clearly so the technician can prepare.');
      return;
    }
    if (!customerName.trim() || !customerPhone.trim() || !customerAddress.trim()) {
      setFormError('Please provide your name, phone number, and service visit address.');
      return;
    }
    setWizardStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinalSubmitRequest = () => {
    setFormError(null);
    if (isServiceAreaUnavailable) {
      setFormError('We are not available in your area. Please change your location to book a service.');
      return;
    }
    if (!termsAccepted) {
      setFormError('You must accept the Service Terms & Conditions and Basic Visit Charge to submit.');
      return;
    }

    const res = submitServiceRequest({
      serviceListingId: activeSelectedListing?.id,
      categoryId: selectedCategoryId,
      subCategoryId: selectedSubCategoryId,
      productName,
      issueDescription,
      basicCharge: effectiveBasicCharge,
      termsAccepted: true,
      termsTextSnapshot: effectiveTerms,
      customerName,
      customerPhone,
      customerEmail,
      customerAddress,
      customerPincode,
    });

    if (!res.success || !res.request) {
      setFormError(res.message);
      return;
    }

    // Record granular service enquiry privacy & terms consent on server
    void recordUserGranularConsent({
      userId: currentUser?.id || `guest-svc-${customerPhone.replace(/\D/g, '').slice(-10) || Date.now()}`,
      userRole: currentUser?.role || 'customer',
      purpose: 'service_enquiry',
      isMandatory: true,
      sourceForm: 'service_store_booking',
      policyType: 'privacy',
      policyVersionLabel: '1.0',
      explicitlyChecked: true,
    }).catch(() => {});

    // Reset wizard inputs and immediately redirect customer to All Requests section
    setProductName('');
    setIssueDescription('');
    setTermsAccepted(false);
    setWizardStep(1);
    setHighlightedRequestId(res.request.id);
    setRequestStatusFilter('all');
    setActiveTab('all_requests');
    showToast('success', `Service Request ${res.request.id} submitted! Track status below.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAcceptQuotation = (req: ServiceRequest) => {
    const res = acceptServiceQuotation(req.id);
    showToast(res.success ? 'success' : 'error', res.message);
  };

  const handleConfirmCustomerPayment = (req: ServiceRequest) => {
    const res = submitCustomerServicePayment(req.id, {
      method: paymentMethod,
      referenceId: paymentRef,
    });
    if (res.success) {
      setPayingRequestId(null);
      setPaymentRef('');
    }
    showToast(res.success ? 'success' : 'error', res.message);
  };

  const handleSubmitReopen = (req: ServiceRequest) => {
    const res = reopenServiceRequestUnderWarranty(req.id, reopenReason);
    if (res.success) {
      setReopeningRequestId(null);
      setReopenReason('');
    }
    showToast(res.success ? 'success' : 'error', res.message);
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
      {/* Service Store Header Card */}
      <section className="rounded-xl bg-white text-slate-900 p-4 sm:p-5 border border-slate-200/90">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900">
              Doorstep Electronics Repair &amp; Service
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setWizardStep(1);
                setActiveTab('raise_request');
              }}
              className="px-4 py-2 rounded-lg bg-[#0F7652] hover:bg-[#0D6546] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Raise Service Request</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('all_requests')}
              className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <ClipboardList className="w-4 h-4" />
              <span>All Requests ({customerRequests.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveStoreMode('sale')}
              className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Back to Sale Store</span>
            </button>
          </div>
        </div>
      </section>

      {/* Primary Service Store Tabs */}
      <div className="border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-5">
          <button
            type="button"
            onClick={() => setActiveTab('browse')}
            className={`px-1 py-2.5 text-xs sm:text-sm font-medium border-b-2 -mb-px flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'browse'
                ? 'border-[#0F7652] text-[#0F7652]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wrench className="w-4 h-4" />
            <span>Listed Services ({activeListings.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('raise_request')}
            className={`px-1 py-2.5 text-xs sm:text-sm font-medium border-b-2 -mb-px flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'raise_request'
                ? 'border-[#0F7652] text-[#0F7652]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <PlusCircle className="w-4 h-4" />
            <span>Raise Service Request</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('all_requests')}
            className={`px-1 py-2.5 text-xs sm:text-sm font-medium border-b-2 -mb-px flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'all_requests'
                ? 'border-[#0F7652] text-[#0F7652]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>All Requests</span>
            <span className="text-xs text-slate-400 font-normal">({customerRequests.length})</span>
          </button>
        </div>
      </div>

      {/* Feedback Toast */}
      {feedbackToast && (
        <div
          className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold flex items-center gap-2.5 border shadow-xs ${
            feedbackToast.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          {feedbackToast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{feedbackToast.text}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: BROWSE LISTED SERVICES                                         */}
      {/* ===================================================================== */}
      {activeTab === 'browse' && isServiceAreaUnavailable && (
        <div className="py-14 px-4 text-center bg-rose-50/70 rounded-2xl border border-rose-200">
          <div className="w-12 h-12 rounded-full bg-white border border-rose-200 flex items-center justify-center mx-auto mb-3 shadow-2xs">
            <MapPin className="w-6 h-6 text-rose-600" />
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-rose-900">
            We are not available in your area
          </h3>
          <p className="text-xs text-rose-800/80 mt-1 max-w-md mx-auto">
            Home services are currently available only inside our active store delivery map boundaries.
          </p>
          <button
            type="button"
            onClick={() => setActiveModal('pincode_check')}
            className="mt-4 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Change Location</span>
          </button>
        </div>
      )}

      {activeTab === 'browse' && !isServiceAreaUnavailable && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              <button
                type="button"
                onClick={() => setBrowseCategoryFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border transition-colors cursor-pointer ${
                  browseCategoryFilter === 'all'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                All Categories ({activeListings.length})
              </button>
              {serviceCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setBrowseCategoryFilter(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border transition-colors cursor-pointer ${
                    browseCategoryFilter === cat.id
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="relative md:w-72 shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={browseSearch}
                onChange={(e) => setBrowseSearch(e.target.value)}
                placeholder="Search AC, mobile, TV, RO service..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>
          </div>

          {filteredBrowseListings.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
              <Wrench className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">No matching services found</h3>
              <p className="text-xs text-slate-500">
                You can still raise a custom service request for any electronics product.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('raise_request')}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
              >
                Raise Service Request Now
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredBrowseListings.map((service) => (
                <div
                  key={service.id}
                  className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-md hover:border-blue-300 transition-all p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wide block">
                          {service.categoryName}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500">
                          {service.subCategoryName}
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold shrink-0">
                        {formatINR(service.basicCharge)} Visit
                      </span>
                    </div>

                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug">
                      {service.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                      {service.description}
                    </p>

                    <div className="pt-2 space-y-1.5 text-[11px] text-slate-600 border-t border-slate-100">
                      <div className="flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span className="font-semibold text-slate-800 truncate">{service.providerName}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          {service.estimatedVisitTime}
                        </span>
                        <span className="flex items-center gap-1 font-bold text-emerald-700">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          {service.warrantyDays > 0 ? `${service.warrantyDays}d Warranty` : 'No Warranty'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-500">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{service.serviceArea}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleStartRequestFromListing(service)}
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-blue-600 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>Raise Service Request</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: 2-STEP RAISE SERVICE REQUEST WIZARD                            */}
      {/* ===================================================================== */}
      {activeTab === 'raise_request' && isServiceAreaUnavailable && (
        <div className="max-w-xl mx-auto py-12 px-6 text-center bg-rose-50/70 rounded-2xl border border-rose-200">
          <div className="w-12 h-12 rounded-full bg-white border border-rose-200 flex items-center justify-center mx-auto mb-3 shadow-2xs">
            <MapPin className="w-6 h-6 text-rose-600" />
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-rose-900">
            We are not available in your area
          </h3>
          <p className="text-xs text-rose-800/80 mt-1">
            Move your pin inside an active store map area to raise a new service request.
          </p>
          <button
            type="button"
            onClick={() => setActiveModal('pincode_check')}
            className="mt-4 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Change Location</span>
          </button>
        </div>
      )}

      {activeTab === 'raise_request' && !isServiceAreaUnavailable && (
        <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Wizard Step Indicator */}
          <div className="bg-slate-50 border-b border-slate-200 px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`flex items-center gap-2 text-xs font-extrabold ${
                  wizardStep === 1 ? 'text-blue-700' : 'text-emerald-700'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-white text-xs ${
                    wizardStep === 1 ? 'bg-blue-600' : 'bg-emerald-600'
                  }`}
                >
                  {wizardStep === 1 ? '1' : '✓'}
                </span>
                <span>Step 1: Product &amp; Issue Details</span>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400" />
              <div
                className={`flex items-center gap-2 text-xs font-extrabold ${
                  wizardStep === 2 ? 'text-blue-700' : 'text-slate-400'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${
                    wizardStep === 2 ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  2
                </span>
                <span>Step 2: Basic Charge, T&amp;C &amp; Submit</span>
              </div>
            </div>
          </div>

          {formError && (
            <div className="mx-5 mt-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {wizardStep === 1 ? (
            <form onSubmit={handleProceedToStep2} className="p-5 sm:p-6 space-y-4 text-xs sm:text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Category Dropdown */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Select Service Category <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={selectedCategoryId}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  >
                    {serviceCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Subcategory Dropdown */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Select Service Subcategory <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={selectedSubCategoryId}
                    onChange={(e) => handleSubCategoryChange(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  >
                    {availableSubCategories.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name} (Basic ₹{sub.defaultBasicCharge})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Matching Listed Service Provider Selector */}
              {matchingListingsForSelection.length > 0 && (
                <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5 space-y-2">
                  <label className="block text-xs font-bold text-blue-950">
                    Preferred Service Provider ({matchingListingsForSelection.length} available)
                  </label>
                  <select
                    value={activeSelectedListing?.id || ''}
                    onChange={(e) => setSelectedListingId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-blue-200 bg-white text-xs font-semibold text-slate-900"
                  >
                    {matchingListingsForSelection.map((listing) => (
                      <option key={listing.id} value={listing.id}>
                        {listing.providerName} — {listing.title} (Basic Visit: {formatINR(listing.basicCharge)} ·{' '}
                        {listing.warrantyDays > 0 ? `${listing.warrantyDays}d Warranty` : 'No Warranty'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Product Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Product Name &amp; Model <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="e.g., Samsung 1.5 Ton Split AC, Redmi Note 13 Pro, Sony 43 inch Smart TV"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
              </div>

              {/* Describe Product Issue */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Describe Product Issue <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={issueDescription}
                  onChange={(e) => setIssueDescription(e.target.value)}
                  placeholder="Describe what problem you are facing (e.g., AC not cooling, water leaking, display cracked, not powering on)..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
              </div>

              {/* Customer Contact & Service Location */}
              <div className="pt-2 border-t border-slate-100 space-y-3">
                <p className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
                  Customer Contact &amp; Visit Location
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Mobile Number (For Technician Call) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Complete Visit Address <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                      placeholder="Flat/Shop No., Building, Landmark, Area, City"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Pincode</label>
                    <input
                      type="text"
                      maxLength={6}
                      value={customerPincode}
                      onChange={(e) => setCustomerPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="401209"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-xs cursor-pointer"
                >
                  <span>Next: Basic Charge &amp; Terms</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          ) : (
            /* STEP 2: BASIC CHARGE, TERMS & CONDITIONS AND SUBMIT */
            <div className="p-5 sm:p-6 space-y-5">
              {/* Summary Box */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <span className="font-extrabold text-slate-900 text-sm">Request Summary</span>
                  <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 font-bold text-[11px]">
                    {currentCategoryObj?.name} → {currentSubCategoryObj?.name}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <div>
                    <span className="text-slate-500 block">Product Name</span>
                    <span className="font-bold text-slate-900">{productName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Assigned Service Provider</span>
                    <span className="font-bold text-slate-900">
                      {activeSelectedListing?.providerName || 'Javed Electronics Official Service Center'}
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-500 block">Reported Issue</span>
                    <span className="font-medium text-slate-800">{issueDescription}</span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-500 block">Visit Location &amp; Contact</span>
                    <span className="font-semibold text-slate-800">
                      {customerName} ({customerPhone}) — {customerAddress}
                      {customerPincode ? `, ${customerPincode}` : ''}
                    </span>
                  </div>
                </div>
              </div>

              {/* Basic Charge Highlight Card */}
              <div className="rounded-2xl bg-linear-to-r from-blue-50 via-indigo-50 to-sky-50 border-2 border-blue-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700">
                    Basic Visit &amp; Inspection Charge
                  </span>
                  <p className="text-2xl sm:text-3xl font-black text-slate-900">
                    {formatINR(effectiveBasicCharge)}
                  </p>
                  <p className="text-xs text-slate-600">
                    Technician visits your location, diagnoses the product, and sends a transparent quotation for your approval before repair.
                  </p>
                </div>
                <div className="rounded-xl bg-white border border-blue-200 px-3.5 py-2.5 text-xs shrink-0 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-700">
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {effectiveWarrantyDays > 0
                        ? `Up to ${effectiveWarrantyDays} Days Service Warranty`
                        : 'Final warranty stated on quotation'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Payable after service completion &amp; verification
                  </p>
                </div>
              </div>

              {/* Terms & Conditions Box */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-indigo-600" />
                  <span>Service Terms &amp; Conditions</span>
                </h4>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 max-h-40 overflow-y-auto text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                  {effectiveTerms}
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => {
                      setTermsAccepted(e.target.checked);
                      if (e.target.checked) setFormError(null);
                    }}
                    className="mt-0.5 w-4 h-4 rounded accent-blue-600 cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-slate-800 leading-relaxed">
                    I have reviewed the <strong>Basic Inspection Charge ({formatINR(effectiveBasicCharge)})</strong>,
                    accept all <strong>Service Terms &amp; Conditions</strong>, and consent to Javed
                    Electronics processing my name, phone, address, and appliance issue details under
                    the <strong>Privacy Policy</strong> strictly to fulfill this service request.
                  </span>
                </label>
              </div>

              {/* Actions */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setWizardStep(1)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Details</span>
                </button>
                <button
                  type="button"
                  onClick={handleFinalSubmitRequest}
                  disabled={!termsAccepted}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-sm cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Submit Service Request</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: ALL REQUESTS & LIVE STATUS TRACKING                            */}
      {/* ===================================================================== */}
      {activeTab === 'all_requests' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: 'All Requests' },
                { id: 'active', label: 'In Progress' },
                { id: 'quotation_sent', label: 'Quotation Pending' },
                { id: 'service_completed', label: 'Payment Due' },
                { id: 'closed', label: 'Closed (Warranty Active)' },
                { id: 'permanently_closed', label: 'Permanently Closed' },
              ].map((flt) => (
                <button
                  key={flt.id}
                  type="button"
                  onClick={() => setRequestStatusFilter(flt.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    requestStatusFilter === flt.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {flt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setWizardStep(1);
                setActiveTab('raise_request');
              }}
              className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>New Request</span>
            </button>
          </div>

          {customerRequests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
              <ClipboardList className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">No service requests found</h3>
              <p className="text-xs text-slate-500">
                Raise a service request to book doorstep repair with live tracking and warranty support.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('raise_request')}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
              >
                Raise Service Request
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {customerRequests.map((req) => {
                const effectiveStatus = resolveEffectiveServiceStatus(req);
                const statusMeta = SERVICE_STATUS_META[effectiveStatus];
                const warrantyEval = evaluateServiceWarranty(req);
                const isHighlighted = highlightedRequestId === req.id;
                const isTimelineOpen = expandedTimelineId === req.id;

                return (
                  <div
                    key={req.id}
                    className={`bg-white rounded-2xl border p-4 sm:p-5 space-y-4 transition-all ${
                      isHighlighted
                        ? 'border-blue-500 ring-2 ring-blue-500/20 shadow-md'
                        : 'border-slate-200 shadow-2xs'
                    }`}
                  >
                    {/* Header Row */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-extrabold text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg">
                            {req.id}
                          </span>
                          <span
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-extrabold ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                          {req.reopenCount > 0 && (
                            <span className="px-2 py-0.5 rounded-lg bg-orange-50 border border-orange-200 text-orange-800 text-[11px] font-bold">
                              Reopened ×{req.reopenCount}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                          {req.productName}{' '}
                          <span className="text-xs font-semibold text-slate-500">
                            · {req.categoryName} ({req.subCategoryName})
                          </span>
                        </h3>
                        <p className="text-xs text-slate-600">{req.issueDescription}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <a
                          href={`tel:${(req.assignedServiceManPhone || req.providerPhone).replace(/\s+/g, '')}`}
                          className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-1.5"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>
                            Call {req.assignedServiceManName ? `Service-Man (${req.assignedServiceManName})` : 'Provider'}
                          </span>
                        </a>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="grid grid-cols-7 gap-1 pt-1">
                      {PROGRESS_STEPS.map((label, idx) => {
                        const completed = idx <= statusMeta.stepIndex;
                        return (
                          <div key={label} className="space-y-1">
                            <div
                              className={`h-1.5 rounded-full ${
                                effectiveStatus === 'permanently_closed'
                                  ? 'bg-slate-400'
                                  : effectiveStatus === 'reopened' && idx >= 3
                                  ? 'bg-orange-400'
                                  : completed
                                  ? 'bg-blue-600'
                                  : 'bg-slate-200'
                              }`}
                            />
                            <span className="text-[10px] font-semibold text-slate-500 hidden sm:block truncate">
                              {label}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Meta Info Bar */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 font-bold block">Service Provider</span>
                        <span className="font-bold text-slate-800">{req.providerName}</span>
                        {req.assignedServiceManName && (
                          <span className="text-[11px] text-indigo-700 font-semibold block">
                            Service-Man: {req.assignedServiceManName}
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 font-bold block">Charges</span>
                        <span className="font-bold text-slate-800">
                          Basic Visit: {formatINR(req.basicCharge)}
                        </span>
                        {req.quotation && (
                          <span className="text-[11px] text-blue-700 font-extrabold block">
                            Quotation Total: {formatINR(req.quotation.totalAmount)}
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 font-bold block">Visit Location</span>
                        <span className="font-medium text-slate-700 line-clamp-2">
                          {req.customerAddress} ({req.customerPincode})
                        </span>
                      </div>
                    </div>

                    {/* REJECTED REASON BANNER */}
                    {effectiveStatus === 'rejected' && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
                        <p className="font-extrabold">Request Rejected by Service Provider</p>
                        <p className="mt-0.5">
                          Reason: {req.rejectionReason || 'Unable to service this request at the moment.'}
                        </p>
                      </div>
                    )}

                    {/* QUOTATION REVIEW & CUSTOMER ACCEPTANCE */}
                    {req.quotation && (
                      <div className="rounded-xl border border-purple-200 bg-purple-50/40 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-purple-600" />
                            <h4 className="text-xs sm:text-sm font-extrabold text-purple-950">
                              Inspection Quotation — {formatINR(req.quotation.totalAmount)}
                            </h4>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-lg bg-white border border-purple-200 text-purple-800 text-[11px] font-bold">
                            {req.quotation.warrantyDays > 0
                              ? `${req.quotation.warrantyDays} Days Service Warranty`
                              : 'No Warranty'}
                          </span>
                        </div>

                        <div className="bg-white rounded-lg border border-purple-100 divide-y divide-slate-100 text-xs">
                          {req.quotation.items.map((item) => (
                            <div key={item.id} className="px-3 py-2 flex items-center justify-between gap-2">
                              <span className="text-slate-700 font-medium">
                                {item.label}{' '}
                                <span className="text-[10px] uppercase text-slate-400">({item.type})</span>
                              </span>
                              <span className="font-bold text-slate-900">{formatINR(item.amount)}</span>
                            </div>
                          ))}
                          <div className="px-3 py-2 flex items-center justify-between bg-slate-50 font-extrabold text-slate-900">
                            <span>Total Payable Amount</span>
                            <span>{formatINR(req.quotation.totalAmount)}</span>
                          </div>
                        </div>

                        {req.quotation.notes && (
                          <p className="text-xs text-purple-900/90">
                            <strong>Technician Notes:</strong> {req.quotation.notes}
                          </p>
                        )}

                        {effectiveStatus === 'quotation_sent' && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className="text-xs font-semibold text-purple-800">
                              Approve this quotation so the Service Provider can start servicing.
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAcceptQuotation(req)}
                              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Accept Quotation ({formatINR(req.quotation.totalAmount)})</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* GENERATED SERVICE INVOICE SUMMARY */}
                    {req.invoice && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-extrabold text-emerald-950 block">
                            Service Invoice: {req.invoice.invoiceNumber}
                          </span>
                          <span className="text-[11px] text-emerald-800">
                            Subtotal {formatINR(req.invoice.subtotal)}
                            {req.invoice.taxPercent > 0
                              ? ` + GST (${req.invoice.taxPercent}%) ${formatINR(req.invoice.taxAmount)}`
                              : ''}{' '}
                            · Total {formatINR(req.invoice.totalAmount)} ·{' '}
                            {req.invoice.paymentStatus === 'paid' ? 'PAID' : 'UNPAID'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer shrink-0"
                        >
                          Print Invoice
                        </button>
                      </div>
                    )}

                    {/* CUSTOMER PAYMENT ACTION (WHEN SERVICE COMPLETED) */}
                    {effectiveStatus === 'service_completed' && (
                      <div className="rounded-xl border-2 border-teal-300 bg-teal-50/70 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs sm:text-sm font-extrabold text-teal-950 flex items-center gap-1.5">
                              <CreditCard className="w-4 h-4 text-teal-700" />
                              Service Completed — Payment Due: {formatINR(req.quotation?.totalAmount ?? req.basicCharge)}
                            </h4>
                            <p className="text-xs text-teal-800 mt-0.5">
                              Complete your payment so the Service Provider can mark payment collected &amp; activate your service warranty.
                            </p>
                          </div>
                          {payingRequestId !== req.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayingRequestId(req.id);
                                setPaymentMethod('upi');
                                setPaymentRef('');
                              }}
                              className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold cursor-pointer"
                            >
                              Pay {formatINR(req.quotation?.totalAmount ?? req.basicCharge)} Now
                            </button>
                          )}
                        </div>

                        {payingRequestId === req.id && (
                          <div className="bg-white rounded-xl border border-teal-200 p-3.5 space-y-3 text-xs">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              {(['upi', 'cash', 'card', 'online'] as const).map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setPaymentMethod(m)}
                                  className={`py-2 px-3 rounded-lg font-bold border uppercase cursor-pointer ${
                                    paymentMethod === m
                                      ? 'bg-teal-700 text-white border-teal-700'
                                      : 'bg-slate-50 text-slate-700 border-slate-200'
                                  }`}
                                >
                                  {m === 'cash' ? 'Cash to Tech' : m}
                                </button>
                              ))}
                            </div>
                            {paymentMethod !== 'cash' && (
                              <div className="space-y-1">
                                <input
                                  type="text"
                                  required
                                  value={paymentRef}
                                  onChange={(e) => setPaymentRef(e.target.value)}
                                  placeholder="12-Digit UPI UTR / Bank Ref Number (Required) *"
                                  className="w-full px-3 py-2 rounded-lg border border-amber-400 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                                />
                                <p className="text-[10px] text-slate-500">
                                  Enter your unique 10–24 char UPI UTR / Transaction Reference. Duplicate or invalid UTRs are rejected automatically.
                                </p>
                              </div>
                            )}
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setPayingRequestId(null)}
                                className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => handleConfirmCustomerPayment(req)}
                                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                              >
                                Confirm Payment ({formatINR(req.quotation?.totalAmount ?? req.basicCharge)})
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* WARRANTY STATUS & REOPEN / PERMANENTLY CLOSED LOCK */}
                    {(effectiveStatus === 'closed' || effectiveStatus === 'permanently_closed') && (
                      <div
                        className={`rounded-xl border p-4 space-y-3 ${
                          effectiveStatus === 'permanently_closed'
                            ? 'bg-slate-100 border-slate-300'
                            : 'bg-emerald-50/70 border-emerald-200'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            {effectiveStatus === 'permanently_closed' ? (
                              <Lock className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                            ) : (
                              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <p
                                className={`text-xs font-extrabold ${
                                  effectiveStatus === 'permanently_closed' ? 'text-slate-800' : 'text-emerald-900'
                                }`}
                              >
                                {effectiveStatus === 'permanently_closed'
                                  ? 'Permanently Closed — Reopen Disabled'
                                  : `Service Warranty Active · ${warrantyEval.daysRemaining} Day(s) Remaining`}
                              </p>
                              <p className="text-[11px] text-slate-600 mt-0.5">{warrantyEval.reason}</p>
                            </div>
                          </div>

                          {warrantyEval.canReopen ? (
                            <button
                              type="button"
                              onClick={() => {
                                setReopeningRequestId(reopeningRequestId === req.id ? null : req.id);
                                setReopenReason('');
                              }}
                              className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Reopen Request (Warranty)</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-200 text-slate-700 text-xs font-extrabold shrink-0">
                              <Lock className="w-3.5 h-3.5" />
                              Permanently Closed
                            </span>
                          )}
                        </div>

                        {reopeningRequestId === req.id && warrantyEval.canReopen && (
                          <div className="bg-white rounded-xl border border-orange-200 p-3 space-y-2.5 text-xs">
                            <label className="font-bold text-slate-800 block">
                              Describe why you are reopening under active warranty:
                            </label>
                            <textarea
                              rows={2}
                              value={reopenReason}
                              onChange={(e) => setReopenReason(e.target.value)}
                              placeholder="e.g., Same cooling issue returned within warranty period..."
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setReopeningRequestId(null)}
                                className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSubmitReopen(req)}
                                className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-extrabold cursor-pointer"
                              >
                                Confirm Reopen Under Warranty
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Collapsible Timeline */}
                    <div className="pt-1 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500">
                        Submitted on {new Date(req.createdAt).toLocaleString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedTimelineId(isTimelineOpen ? null : req.id)}
                        className="text-xs font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer"
                      >
                        <span>{isTimelineOpen ? 'Hide Timeline' : `View Timeline (${req.timeline.length})`}</span>
                        {isTimelineOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {isTimelineOpen && (
                      <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2.5">
                        {req.timeline.map((ev) => (
                          <div key={ev.id} className="flex items-start gap-2.5 text-xs">
                            <span className="w-2 h-2 rounded-full bg-blue-600 mt-1.5 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-1">
                                <span className="font-bold text-slate-900">{ev.title}</span>
                                <span className="text-[10px] text-slate-500">
                                  {new Date(ev.timestamp).toLocaleString('en-IN')}
                                </span>
                              </div>
                              {ev.note && <p className="text-[11px] text-slate-600 mt-0.5">{ev.note}</p>}
                              <span className="text-[10px] text-slate-400">
                                {ev.actorName} ({ev.actorRole})
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
