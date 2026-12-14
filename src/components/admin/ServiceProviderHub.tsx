import React, { useState, useMemo, useEffect } from 'react';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/currency';
import {
  DEFAULT_SERVICE_TERMS,
  SERVICE_STATUS_META,
  evaluateServiceWarranty,
  resolveEffectiveServiceStatus,
  resolveServiceCategoryCommission,
} from '../../utils/serviceStoreUtils';
import {
  ServiceListing,
  ServiceQuotationLineItem,
  ServiceRequest,
  UserAccount,
} from '../../types';
import {
  Wrench,
  ClipboardList,
  Users,
  Plus,
  Phone,
  CheckCircle2,
  XCircle,
  FileText,
  Receipt,
  CreditCard,
  ShieldCheck,
  ShieldOff,
  Lock,
  Trash2,
  Pencil,
  UserPlus,
  MapPin,
  AlertTriangle,
  ToggleLeft,
  ToggleRight,
  RotateCcw,
  Printer,
  X,
  Percent,
} from 'lucide-react';

interface ServiceProviderHubProps {
  isStandaloneServiceManPortal?: boolean;
  scopedOutletName?: string;
  scopedOutletCode?: string;
}

export const ServiceProviderHub: React.FC<ServiceProviderHubProps> = ({
  isStandaloneServiceManPortal = false,
  scopedOutletName,
  scopedOutletCode,
}) => {
  const {
    currentUser,
    currentRole,
    outlets,
    accounts,
    serviceCategories,
    serviceListings,
    serviceRequests,
    addServiceListing,
    updateServiceListing,
    deleteServiceListing,
    toggleServiceListingActive,
    acceptServiceRequest,
    rejectServiceRequest,
    assignServiceManToRequest,
    createServiceQuotation,
    generateServiceInvoice,
    markServiceRequestCompleted,
    collectPaymentAndCloseServiceRequest,
    providerReopenServiceTicket,
    providerCloseServiceTicket,
    createServiceManStaff,
    updateServiceManStaff,
    deleteServiceManStaff,
  } = useStore();

  const isServiceManOnly = isStandaloneServiceManPortal || currentRole === 'service_man';
  const [activeTab, setActiveTab] = useState<'requests' | 'listings' | 'service_men'>('requests');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Assign Service-Man per request
  const [selectedServiceManByReq, setSelectedServiceManByReq] = useState<Record<string, string>>({});

  // Reject Request inline box
  const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');

  // Reopen Ticket inline box
  const [reopeningTicketId, setReopeningTicketId] = useState<string | null>(null);
  const [reopenTicketReason, setReopenTicketReason] = useState<string>('');

  // Quotation Builder State
  const [quotingRequestId, setQuotingRequestId] = useState<string | null>(null);
  const [quoteItems, setQuoteItems] = useState<Omit<ServiceQuotationLineItem, 'id'>[]>([
    { label: 'Technician Labor & Service Charge', amount: 350, type: 'labor' },
    { label: 'Replacement Spare Part', amount: 450, type: 'part' },
  ]);
  const [quoteBasicAdjusted, setQuoteBasicAdjusted] = useState(true);
  const [quoteWarrantyDays, setQuoteWarrantyDays] = useState<number>(60);
  const [quoteNotes, setQuoteNotes] = useState('');

  // Invoice Generation & Modal State
  const [invoiceTaxByReq, setInvoiceTaxByReq] = useState<Record<string, number>>({});
  const [viewingInvoiceReqId, setViewingInvoiceReqId] = useState<string | null>(null);

  // Payment Collection Mode per request
  const [collectMethodByReq, setCollectMethodByReq] = useState<
    Record<string, 'cash' | 'upi' | 'card' | 'online'>
  >({});

  // Completion Note State
  const [completionNotes, setCompletionNotes] = useState<Record<string, string>>({});

  // Create / Update Service Listing Form State
  const [editingListingId, setEditingListingId] = useState<string | null>(null);
  const [listingCatId, setListingCatId] = useState(serviceCategories[0]?.id || '');
  const [listingSubCatId, setListingSubCatId] = useState(
    serviceCategories[0]?.subCategories[0]?.id || ''
  );
  const [listingTitle, setListingTitle] = useState('');
  const [listingDesc, setListingDesc] = useState('');
  const [listingBasicCharge, setListingBasicCharge] = useState<number>(199);
  const [listingHasWarranty, setListingHasWarranty] = useState<boolean>(true);
  const [listingWarrantyDays, setListingWarrantyDays] = useState<number>(60);
  const [listingArea, setListingArea] = useState('Nalasopara, Vasai, Virar & Lucknow');
  const [listingVisitTime, setListingVisitTime] = useState('Within 2–4 Hours');
  const [listingTerms, setListingTerms] = useState(DEFAULT_SERVICE_TERMS);

  // Create / Update Service-Man Staff Form State
  const [editingServiceManId, setEditingServiceManId] = useState<string | null>(null);
  const [smName, setSmName] = useState('');
  const [smPhone, setSmPhone] = useState('');
  const [smEmail, setSmEmail] = useState('');
  const [smPassword, setSmPassword] = useState('');
  const [smSpecialization, setSmSpecialization] = useState('AC, TV & Multi-Appliance Technician');
  const [smOutletId, setSmOutletId] = useState(currentUser.storeId || outlets[0]?.id || '');
  const [confirmDeleteSmId, setConfirmDeleteSmId] = useState<string | null>(null);
  const [confirmDeleteListingId, setConfirmDeleteListingId] = useState<string | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const serviceManStaffList = useMemo(
    () => accounts.filter((acc) => acc.role === 'service_man'),
    [accounts]
  );

  const visibleRequests = useMemo(() => {
    return serviceRequests
      .filter((req) => {
        if (isServiceManOnly) {
          return !req.assignedServiceManId || req.assignedServiceManId === currentUser.id;
        }
        return true;
      })
      .filter((req) => {
        if (statusFilter === 'all') return true;
        const eff = resolveEffectiveServiceStatus(req);
        return eff === statusFilter;
      });
  }, [serviceRequests, isServiceManOnly, currentUser.id, statusFilter]);

  const counts = useMemo(() => {
    const submitted = serviceRequests.filter((r) => r.status === 'submitted').length;
    const active = serviceRequests.filter((r) =>
      ['accepted', 'quotation_sent', 'quotation_accepted', 'service_completed', 'customer_paid'].includes(
        resolveEffectiveServiceStatus(r)
      )
    ).length;
    const reopened = serviceRequests.filter((r) => r.status === 'reopened').length;
    const closed = serviceRequests.filter((r) =>
      ['closed', 'permanently_closed'].includes(resolveEffectiveServiceStatus(r))
    ).length;
    return { submitted, active, reopened, closed };
  }, [serviceRequests]);

  const selectedListingCat =
    serviceCategories.find((c) => c.id === listingCatId) || serviceCategories[0];

  useEffect(() => {
    if (serviceCategories.length === 0) return;
    const validCat = serviceCategories.find((c) => c.id === listingCatId) || serviceCategories[0];
    if (validCat.id !== listingCatId) {
      setListingCatId(validCat.id);
    }
    const validSub =
      validCat.subCategories.find((s) => s.id === listingSubCatId) || validCat.subCategories[0];
    if (validSub && validSub.id !== listingSubCatId) {
      setListingSubCatId(validSub.id);
    }
  }, [serviceCategories, listingCatId, listingSubCatId]);

  const selectedListingCommission = useMemo(
    () =>
      resolveServiceCategoryCommission(
        serviceCategories,
        selectedListingCat?.id || '',
        listingSubCatId,
        1000
      ),
    [serviceCategories, selectedListingCat?.id, listingSubCatId]
  );

  const resetListingForm = () => {
    setEditingListingId(null);
    setListingTitle('');
    setListingDesc('');
    setListingBasicCharge(199);
    setListingHasWarranty(true);
    setListingWarrantyDays(60);
    setListingArea('Nalasopara, Vasai, Virar & Lucknow');
    setListingVisitTime('Within 2–4 Hours');
    setListingTerms(DEFAULT_SERVICE_TERMS);
  };

  const handleStartEditListing = (srv: ServiceListing) => {
    setEditingListingId(srv.id);
    setListingCatId(srv.categoryId);
    setListingSubCatId(srv.subCategoryId);
    setListingTitle(srv.title);
    setListingDesc(srv.description);
    setListingBasicCharge(srv.basicCharge);
    setListingHasWarranty(srv.warrantyDays > 0);
    setListingWarrantyDays(srv.warrantyDays > 0 ? srv.warrantyDays : 0);
    setListingArea(srv.serviceArea);
    setListingVisitTime(srv.estimatedVisitTime);
    setListingTerms(srv.termsAndConditions || DEFAULT_SERVICE_TERMS);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveListing = (e: React.FormEvent) => {
    e.preventDefault();
    const sub = selectedListingCat?.subCategories.find((s) => s.id === listingSubCatId);
    const effectiveWarranty = listingHasWarranty ? Math.max(1, Number(listingWarrantyDays) || 30) : 0;

    if (editingListingId) {
      const res = updateServiceListing(editingListingId, {
        categoryId: listingCatId,
        categoryName: selectedListingCat?.name || '',
        subCategoryId: listingSubCatId,
        subCategoryName: sub?.name || '',
        title: listingTitle.trim(),
        description: listingDesc.trim(),
        basicCharge: Math.max(0, Number(listingBasicCharge) || 0),
        warrantyDays: effectiveWarranty,
        termsAndConditions: listingTerms.trim() || DEFAULT_SERVICE_TERMS,
        serviceArea: listingArea.trim(),
        estimatedVisitTime: listingVisitTime.trim(),
      });
      showToast(res.success ? 'success' : 'error', res.message);
      if (res.success) resetListingForm();
      return;
    }

    const res = addServiceListing({
      categoryId: listingCatId,
      categoryName: selectedListingCat?.name || '',
      subCategoryId: listingSubCatId,
      subCategoryName: sub?.name || '',
      title: listingTitle,
      description: listingDesc,
      basicCharge: listingBasicCharge,
      warrantyDays: effectiveWarranty,
      termsAndConditions: listingTerms,
      serviceArea: listingArea,
      estimatedVisitTime: listingVisitTime,
      isActive: true,
    });
    showToast(res.success ? 'success' : 'error', res.message);
    if (res.success) resetListingForm();
  };

  const handleOpenQuotationBuilder = (req: ServiceRequest) => {
    setQuotingRequestId(req.id);
    if (req.quotation) {
      setQuoteItems(
        req.quotation.items.map(({ label, amount, type }) => ({ label, amount, type }))
      );
      setQuoteBasicAdjusted(req.quotation.basicChargeAdjusted);
      setQuoteWarrantyDays(req.quotation.warrantyDays);
      setQuoteNotes(req.quotation.notes);
    } else {
      setQuoteItems([
        { label: 'Inspection & Basic Visit Charge', amount: req.basicCharge, type: 'visit' },
        { label: 'Repair Labor & Testing', amount: 350, type: 'labor' },
      ]);
      setQuoteBasicAdjusted(true);
      setQuoteWarrantyDays(req.warrantyDays || 60);
      setQuoteNotes('');
    }
  };

  const handleSendQuotation = (requestId: string) => {
    const res = createServiceQuotation(requestId, {
      items: quoteItems,
      basicChargeAdjusted: quoteBasicAdjusted,
      warrantyDays: quoteWarrantyDays,
      notes: quoteNotes,
    });
    showToast(res.success ? 'success' : 'error', res.message);
    if (res.success) {
      setQuotingRequestId(null);
    }
  };

  const resetServiceManForm = () => {
    setEditingServiceManId(null);
    setSmName('');
    setSmPhone('');
    setSmEmail('');
    setSmPassword('');
    setSmSpecialization('AC, TV & Multi-Appliance Technician');
  };

  const handleStartEditServiceMan = (sm: UserAccount) => {
    setEditingServiceManId(sm.id);
    setSmName(sm.name);
    setSmPhone(sm.phone || '');
    setSmEmail(sm.email);
    setSmPassword(sm.password || '');
    setSmSpecialization(sm.specialization || 'Multi-Appliance Field Technician');
    setSmOutletId(sm.outletId || currentUser.storeId || outlets[0]?.id || '');
  };

  const handleSaveServiceMan = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingServiceManId) {
      const res = updateServiceManStaff(editingServiceManId, {
        name: smName.trim(),
        phone: smPhone.trim(),
        email: smEmail.trim().toLowerCase(),
        ...(smPassword.trim() ? { password: smPassword.trim() } : {}),
        specialization: smSpecialization.trim(),
        outletId: smOutletId,
      });
      showToast(res.success ? 'success' : 'error', res.message);
      if (res.success) resetServiceManForm();
      return;
    }

    const res = createServiceManStaff({
      name: smName,
      phone: smPhone,
      email: smEmail,
      password: smPassword,
      specialization: smSpecialization,
      outletId: smOutletId,
    });
    showToast(res.success ? 'success' : 'error', res.message);
    if (res.success) resetServiceManForm();
  };

  const viewingInvoiceReq = viewingInvoiceReqId
    ? serviceRequests.find((r) => r.id === viewingInvoiceReqId) || null
    : null;

  return (
    <div className={isStandaloneServiceManPortal ? 'max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-5' : 'space-y-5'}>
      {/* Header Card */}
      <div className="rounded-xl bg-white text-slate-900 p-4 sm:p-5 border border-slate-200/90">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-700">
                {isServiceManOnly
                  ? 'Service-Man Field Technician Portal'
                  : 'Service Store Desk'}
              </span>
              {scopedOutletCode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] text-slate-500">{scopedOutletCode}</span>
                </>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 tracking-tight">
              {isServiceManOnly
                ? `Welcome, ${currentUser.name} (Service-Man)`
                : scopedOutletName
                ? `${scopedOutletName} — Service Desk`
                : 'Service Store Operations, Tickets, Quotations, Invoices & Service-Man'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-3xl">
              {isServiceManOnly
                ? 'Accept assigned customer service tickets, call customers, create & update quotations, generate invoice from quotation, complete service, and collect payment.'
                : 'Create/update/list services with basic charge, terms & warranty · Manage Service-Man staff · Accept/reject tickets · Create/update quotations · Generate invoices from quotations · Open/reopen/close tickets & collect payment.'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
            <div className="bg-slate-50/80 rounded-lg px-3 py-2 border border-slate-200/80">
              <span className="text-[11px] text-slate-500 font-medium block">New Tickets</span>
              <span className="text-lg font-semibold text-slate-900 tabular-nums">{counts.submitted}</span>
            </div>
            <div className="bg-slate-50/80 rounded-lg px-3 py-2 border border-slate-200/80">
              <span className="text-[11px] text-slate-500 font-medium block">Active Jobs</span>
              <span className="text-lg font-semibold text-slate-900 tabular-nums">{counts.active}</span>
            </div>
            <div className="bg-slate-50/80 rounded-lg px-3 py-2 border border-slate-200/80">
              <span className="text-[11px] text-slate-500 font-medium block">Reopened</span>
              <span className="text-lg font-semibold text-slate-900 tabular-nums">{counts.reopened}</span>
            </div>
            <div className="bg-slate-50/80 rounded-lg px-3 py-2 border border-slate-200/80">
              <span className="text-[11px] text-slate-500 font-medium block">Service-Man</span>
              <span className="text-lg font-semibold text-slate-900 tabular-nums">{serviceManStaffList.length}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs (Hidden when logged in strictly as Service-Man) */}
      {!isServiceManOnly && (
        <div className="flex flex-wrap items-center gap-1 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`px-3.5 py-2.5 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors border-b-2 -mb-px ${
              activeTab === 'requests'
                ? 'border-[#0F7652] text-[#0F7652]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Service Requests, Quotations &amp; Invoices ({serviceRequests.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('listings')}
            className={`px-3.5 py-2.5 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors border-b-2 -mb-px ${
              activeTab === 'listings'
                ? 'border-[#0F7652] text-[#0F7652]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Services, Basic Charge, T&amp;C &amp; Warranty ({serviceListings.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('service_men')}
            className={`px-3.5 py-2.5 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors border-b-2 -mb-px ${
              activeTab === 'service_men'
                ? 'border-[#0F7652] text-[#0F7652]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Service-Man Staff ({serviceManStaffList.length})</span>
          </button>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2 border ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: SERVICE REQUESTS, QUOTATIONS, INVOICES & TICKET LIFECYCLE      */}
      {/* ===================================================================== */}
      {(isServiceManOnly || activeTab === 'requests') && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: `All (${serviceRequests.length})` },
              { id: 'submitted', label: 'New / Pending' },
              { id: 'accepted', label: 'Accepted (Quote)' },
              { id: 'quotation_sent', label: 'Quotation Sent' },
              { id: 'quotation_accepted', label: 'Approved / Servicing' },
              { id: 'service_completed', label: 'Awaiting Payment' },
              { id: 'customer_paid', label: 'Collect & Close' },
              { id: 'reopened', label: 'Reopened' },
              { id: 'closed', label: 'Closed (Warranty)' },
              { id: 'rejected', label: 'Rejected' },
              { id: 'permanently_closed', label: 'Permanently Closed' },
            ].map((flt) => (
              <button
                key={flt.id}
                type="button"
                onClick={() => setStatusFilter(flt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                  statusFilter === flt.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {flt.label}
              </button>
            ))}
          </div>

          {visibleRequests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
              No service requests match this filter yet.
            </div>
          ) : (
            <div className="space-y-4">
              {visibleRequests.map((req) => {
                const effStatus = resolveEffectiveServiceStatus(req);
                const statusMeta = SERVICE_STATUS_META[effStatus];
                const warrantyEval = evaluateServiceWarranty(req);
                const quoteTotal = quoteItems.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
                const selectedCollectMethod = collectMethodByReq[req.id] || req.payment?.method || 'cash';
                const selectedTaxPct = invoiceTaxByReq[req.id] ?? req.invoice?.taxPercent ?? 0;

                return (
                  <div
                    key={req.id}
                    className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 sm:p-5 space-y-4"
                  >
                    {/* Top Row */}
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-extrabold bg-slate-100 text-slate-900 px-2.5 py-1 rounded-lg">
                            {req.id}
                          </span>
                          <span className={`px-2.5 py-1 rounded-lg border text-[11px] font-extrabold ${statusMeta.badgeClass}`}>
                            {statusMeta.label}
                          </span>
                          {effStatus === 'reopened' && (
                            <span className="px-2.5 py-1 rounded-lg bg-orange-600 text-white text-[11px] font-extrabold flex items-center gap-1">
                              <RotateCcw className="w-3 h-3" />
                              Reopen #{req.reopenCount}
                            </span>
                          )}
                          {req.invoice && (
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-mono font-bold">
                              Invoice: {req.invoice.invoiceNumber}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                          {req.productName}{' '}
                          <span className="text-xs font-semibold text-slate-500">
                            · {req.categoryName} → {req.subCategoryName}
                          </span>
                        </h3>
                        <p className="text-xs text-slate-700">{req.issueDescription}</p>
                      </div>

                      {/* Quick Action Buttons: Call Customer & View Invoice */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <a
                          href={`tel:${req.customerPhone.replace(/\s+/g, '')}`}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Call ({req.customerPhone})</span>
                        </a>
                        {req.invoice && (
                          <button
                            type="button"
                            onClick={() => setViewingInvoiceReqId(req.id)}
                            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            <span>View Invoice</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Customer & Assignment Details */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 rounded-xl p-3 border border-slate-100 text-xs">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Customer</span>
                        <span className="font-bold text-slate-900">{req.customerName}</span>
                        <span className="text-slate-600 block">{req.customerPhone}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Visit Address</span>
                        <span className="font-medium text-slate-800 flex items-start gap-1">
                          <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                          {req.customerAddress} ({req.customerPincode})
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Assigned Service-Man
                        </span>
                        {!isServiceManOnly &&
                        serviceManStaffList.length > 0 &&
                        effStatus !== 'permanently_closed' &&
                        effStatus !== 'rejected' ? (
                          <select
                            value={req.assignedServiceManId || selectedServiceManByReq[req.id] || ''}
                            onChange={(e) => {
                              const smId = e.target.value;
                              setSelectedServiceManByReq((prev) => ({ ...prev, [req.id]: smId }));
                              if (smId && effStatus !== 'submitted') {
                                const res = assignServiceManToRequest(req.id, smId);
                                showToast(res.success ? 'success' : 'error', res.message);
                              }
                            }}
                            className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                          >
                            <option value="">-- Assign Service-Man --</option>
                            {serviceManStaffList.map((sm) => (
                              <option key={sm.id} value={sm.id}>
                                {sm.name} ({sm.phone})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-bold text-indigo-700">
                            {req.assignedServiceManName || 'Provider Direct'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 1. SUBMITTED -> ACCEPT OR REJECT */}
                    {effStatus === 'submitted' && (
                      <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="text-xs text-amber-950">
                            <strong>New Ticket Received</strong> · Basic Visit Charge{' '}
                            <strong>{formatINR(req.basicCharge)}</strong> &amp; T&amp;C accepted by customer.
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const res = acceptServiceRequest(req.id, selectedServiceManByReq[req.id]);
                                showToast(res.success ? 'success' : 'error', res.message);
                              }}
                              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Accept Request</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingRequestId(rejectingRequestId === req.id ? null : req.id);
                                setRejectReason('');
                              }}
                              className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-700 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                            >
                              <XCircle className="w-4 h-4" />
                              <span>Reject Request</span>
                            </button>
                          </div>
                        </div>

                        {rejectingRequestId === req.id && (
                          <div className="bg-white rounded-xl border border-rose-200 p-3 flex flex-col sm:flex-row gap-2 text-xs">
                            <input
                              type="text"
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                              placeholder="Enter rejection reason (e.g., Out of serviceable area / Spare part unavailable)"
                              className="flex-1 px-3 py-2 rounded-lg border border-slate-300"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const res = rejectServiceRequest(req.id, rejectReason);
                                showToast(res.success ? 'success' : 'error', res.message);
                                if (res.success) {
                                  setRejectingRequestId(null);
                                  setRejectReason('');
                                }
                              }}
                              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-extrabold cursor-pointer shrink-0"
                            >
                              Confirm Reject
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* REJECTED BANNER + PROVIDER REOPEN */}
                    {effStatus === 'rejected' && (
                      <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="text-rose-900">
                          <span className="font-extrabold block">Request Rejected</span>
                          <span>Reason: {req.rejectionReason || 'Rejected by service desk'}</span>
                        </div>
                        {!isServiceManOnly && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = providerReopenServiceTicket(
                                req.id,
                                'Re-opened rejected ticket by Service Store'
                              );
                              showToast(res.success ? 'success' : 'error', res.message);
                            }}
                            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold flex items-center gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reopen Ticket</span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* 2. QUOTATION CREATE / UPDATE + INVOICE ACCORDING TO QUOTATION */}
                    {effStatus !== 'submitted' &&
                      effStatus !== 'rejected' &&
                      effStatus !== 'permanently_closed' && (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50/60 border border-blue-200 rounded-xl p-3.5">
                            <div className="text-xs text-blue-950">
                              {req.quotation ? (
                                <span>
                                  <strong>Quotation:</strong> {formatINR(req.quotation.totalAmount)} (
                                  {req.quotation.items.length} line item{req.quotation.items.length === 1 ? '' : 's'}) ·{' '}
                                  {req.quotation.warrantyDays > 0
                                    ? `${req.quotation.warrantyDays}d Warranty`
                                    : 'No Warranty'}
                                </span>
                              ) : (
                                'Visit customer location, inspect product, and create a quotation.'
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {(effStatus === 'accepted' ||
                                effStatus === 'quotation_sent' ||
                                effStatus === 'quotation_accepted' ||
                                effStatus === 'reopened') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    quotingRequestId === req.id
                                      ? setQuotingRequestId(null)
                                      : handleOpenQuotationBuilder(req)
                                  }
                                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>{req.quotation ? 'Update Quotation' : 'Create Quotation'}</span>
                                </button>
                              )}

                              {req.quotation && (
                                <div className="flex items-center gap-1.5 bg-white border border-blue-200 rounded-xl px-2 py-1">
                                  <select
                                    aria-label="Invoice GST Rate"
                                    value={selectedTaxPct}
                                    onChange={(e) =>
                                      setInvoiceTaxByReq((prev) => ({
                                        ...prev,
                                        [req.id]: Number(e.target.value),
                                      }))
                                    }
                                    className="text-[11px] font-bold text-slate-700 bg-transparent focus:outline-none cursor-pointer"
                                  >
                                    <option value={0}>GST 0%</option>
                                    <option value={5}>GST 5%</option>
                                    <option value={12}>GST 12%</option>
                                    <option value={18}>GST 18%</option>
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const res = generateServiceInvoice(req.id, {
                                        taxPercent: selectedTaxPct,
                                      });
                                      showToast(res.success ? 'success' : 'error', res.message);
                                      if (res.success) setViewingInvoiceReqId(req.id);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                                  >
                                    <Receipt className="w-3.5 h-3.5" />
                                    <span>
                                      {req.invoice ? 'Regenerate Invoice' : 'Create Invoice from Quotation'}
                                    </span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          {quotingRequestId === req.id && (
                            <div className="rounded-xl border-2 border-indigo-200 bg-indigo-50/40 p-4 space-y-3 text-xs">
                              <h4 className="font-extrabold text-indigo-950 text-sm">
                                {req.quotation ? 'Update Service Quotation' : 'Create On-Site Service Quotation'}
                              </h4>

                              <div className="space-y-2">
                                {quoteItems.map((item, idx) => (
                                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                                    <input
                                      type="text"
                                      value={item.label}
                                      onChange={(e) => {
                                        const next = [...quoteItems];
                                        next[idx] = { ...next[idx], label: e.target.value };
                                        setQuoteItems(next);
                                      }}
                                      placeholder="Spare part or labor description"
                                      className="col-span-6 px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                                    />
                                    <select
                                      value={item.type}
                                      onChange={(e) => {
                                        const next = [...quoteItems];
                                        next[idx] = {
                                          ...next[idx],
                                          type: e.target.value as 'labor' | 'part' | 'visit',
                                        };
                                        setQuoteItems(next);
                                      }}
                                      className="col-span-2 px-2 py-2 rounded-lg border border-slate-300 bg-white"
                                    >
                                      <option value="labor">Labor</option>
                                      <option value="part">Part</option>
                                      <option value="visit">Visit</option>
                                    </select>
                                    <input
                                      type="number"
                                      min={0}
                                      value={item.amount}
                                      onChange={(e) => {
                                        const next = [...quoteItems];
                                        next[idx] = {
                                          ...next[idx],
                                          amount: Math.max(0, Number(e.target.value) || 0),
                                        };
                                        setQuoteItems(next);
                                      }}
                                      className="col-span-3 px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono font-bold"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setQuoteItems(quoteItems.filter((_, i) => i !== idx))}
                                      className="col-span-1 p-2 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                                      title="Remove row"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setQuoteItems([...quoteItems, { label: '', amount: 0, type: 'part' }])
                                  }
                                  className="text-indigo-700 font-bold hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" /> Add Spare Part / Charge Line
                                </button>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-indigo-200/60">
                                <div>
                                  <label className="font-bold text-slate-800 block mb-1">
                                    Service Warranty Timeframe (Add / Edit / Remove)
                                  </label>
                                  <select
                                    value={quoteWarrantyDays}
                                    onChange={(e) => setQuoteWarrantyDays(Number(e.target.value))}
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                                  >
                                    <option value={0}>0 Days (No Warranty — Permanently Closes after Payment)</option>
                                    <option value={15}>15 Days Service Warranty</option>
                                    <option value={30}>30 Days Service Warranty</option>
                                    <option value={60}>60 Days Service Warranty</option>
                                    <option value={90}>90 Days Service Warranty</option>
                                    <option value={180}>180 Days (6 Months) Service Warranty</option>
                                    <option value={365}>365 Days (1 Year) Service Warranty</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="font-bold text-slate-800 block mb-1">
                                    Technician Diagnosis / Notes
                                  </label>
                                  <input
                                    type="text"
                                    value={quoteNotes}
                                    onChange={(e) => setQuoteNotes(e.target.value)}
                                    placeholder="e.g., Original OEM part with warranty seal"
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                                  />
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                                <span className="text-sm font-extrabold text-slate-900">
                                  Quotation Total: {formatINR(quoteTotal)}
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setQuotingRequestId(null)}
                                    className="px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSendQuotation(req.id)}
                                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer"
                                  >
                                    {req.quotation ? 'Update Quotation' : 'Send Quotation to Customer'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                    {/* 3. QUOTATION ACCEPTED OR REOPENED -> SERVICE & MARK COMPLETE */}
                    {(effStatus === 'quotation_accepted' || effStatus === 'reopened') && (
                      <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3.5 space-y-2.5 text-xs">
                        <div className="font-bold text-indigo-950">
                          {effStatus === 'reopened'
                            ? `Reopened Ticket: "${
                                req.reopenHistory?.[req.reopenHistory.length - 1]?.reason || 'Follow-up issue'
                              }"`
                            : `Customer approved quotation (${formatINR(req.quotation?.totalAmount || 0)}). Complete service and mark done below.`}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={completionNotes[req.id] || ''}
                            onChange={(e) =>
                              setCompletionNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Work completion note (e.g., Replaced part & tested cooling)"
                            className="flex-1 px-3 py-2 rounded-xl border border-indigo-200 bg-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const res = markServiceRequestCompleted(req.id, completionNotes[req.id]);
                              showToast(res.success ? 'success' : 'error', res.message);
                            }}
                            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              {effStatus === 'reopened'
                                ? 'Mark Reopened Service Completed'
                                : 'Mark Service Completed'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const res = providerCloseServiceTicket(req.id, completionNotes[req.id]);
                              showToast(res.success ? 'success' : 'error', res.message);
                            }}
                            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold shrink-0 cursor-pointer"
                          >
                            Close Ticket
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 4. COMPLETED / CUSTOMER PAID -> COLLECT PAYMENT & CLOSE TICKET */}
                    {(effStatus === 'service_completed' || effStatus === 'customer_paid') && (
                      <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-extrabold text-sky-950 flex items-center gap-1.5">
                            <CreditCard className="w-4 h-4 text-sky-700" />
                            {effStatus === 'customer_paid'
                              ? `Customer Paid: ${formatINR(req.payment?.amount || 0)} via ${req.payment?.method.toUpperCase()}${
                                  req.payment?.referenceId ? ` (Ref: ${req.payment.referenceId})` : ''
                                }`
                              : `Payment Due: ${formatINR(
                                  req.invoice?.totalAmount ?? req.quotation?.totalAmount ?? req.basicCharge
                                )} — Collect payment & close ticket.`}
                          </p>
                          <p className="text-[11px] text-sky-800 mt-0.5">
                            Closing starts the{' '}
                            {req.warrantyDays > 0
                              ? `${req.warrantyDays}-day service warranty countdown.`
                              : 'permanent closure (0-day warranty).'}
                          </p>
                          {(() => {
                            const billAmt =
                              req.payment?.amount ??
                              req.invoice?.totalAmount ??
                              req.quotation?.totalAmount ??
                              req.basicCharge;
                            const comm = resolveServiceCategoryCommission(
                              serviceCategories,
                              req.categoryId,
                              req.subCategoryId,
                              billAmt
                            );
                            return (
                              <p className="text-[11px] font-mono font-bold text-slate-700 mt-1">
                                Admin Commission ({comm.commissionPercent}%
                                {comm.fixedFee > 0 ? ` + ${formatINR(comm.fixedFee)}` : ''}):{' '}
                                <span className="text-emerald-700">
                                  {formatINR(comm.commissionAmount)}
                                </span>{' '}
                                · Provider Net:{' '}
                                <span className="text-indigo-700">
                                  {formatINR(comm.providerNetPayout)}
                                </span>
                              </p>
                            );
                          })()}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            aria-label="Payment collection mode"
                            value={selectedCollectMethod}
                            onChange={(e) =>
                              setCollectMethodByReq((prev) => ({
                                ...prev,
                                [req.id]: e.target.value as 'cash' | 'upi' | 'card' | 'online',
                              }))
                            }
                            className="px-2.5 py-2 rounded-xl border border-sky-300 bg-white text-xs font-bold text-slate-800"
                          >
                            <option value="cash">Cash</option>
                            <option value="upi">UPI / QR</option>
                            <option value="card">Card</option>
                            <option value="online">Online</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              const res = collectPaymentAndCloseServiceRequest(
                                req.id,
                                undefined,
                                selectedCollectMethod
                              );
                              showToast(res.success ? 'success' : 'error', res.message);
                            }}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold flex items-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Collect Payment &amp; Close Ticket</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 5. CLOSED / PERMANENTLY CLOSED SUMMARY + REOPEN TICKET */}
                    {(effStatus === 'closed' || effStatus === 'permanently_closed') && (
                      <div
                        className={`rounded-xl p-3 border text-xs space-y-2.5 ${
                          effStatus === 'permanently_closed'
                            ? 'bg-slate-100 border-slate-300 text-slate-700'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold flex items-center gap-1.5">
                            {effStatus === 'permanently_closed' ? (
                              <Lock className="w-4 h-4" />
                            ) : (
                              <ShieldCheck className="w-4 h-4 text-emerald-700" />
                            )}
                            {warrantyEval.reason}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            {req.payment && (
                              <span className="font-mono font-bold">
                                Collected {formatINR(req.payment.amount)} ({req.payment.method.toUpperCase()})
                                {(() => {
                                  const commAmt =
                                    req.payment.adminCommissionAmount ??
                                    resolveServiceCategoryCommission(
                                      serviceCategories,
                                      req.categoryId,
                                      req.subCategoryId,
                                      req.payment.amount
                                    ).commissionAmount;
                                  const commPct =
                                    req.payment.adminCommissionPercent ??
                                    resolveServiceCategoryCommission(
                                      serviceCategories,
                                      req.categoryId,
                                      req.subCategoryId,
                                      req.payment.amount
                                    ).commissionPercent;
                                  const netPayout =
                                    req.payment.providerNetPayout ??
                                    Math.max(0, req.payment.amount - commAmt);
                                  return ` · Admin Comm (${commPct}%): ${formatINR(commAmt)} · Net: ${formatINR(netPayout)}`;
                                })()}
                              </span>
                            )}
                            {!isServiceManOnly && effStatus === 'closed' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReopeningTicketId(reopeningTicketId === req.id ? null : req.id);
                                  setReopenTicketReason('');
                                }}
                                className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Reopen Ticket</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {reopeningTicketId === req.id && (
                          <div className="bg-white rounded-xl border border-orange-200 p-2.5 flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={reopenTicketReason}
                              onChange={(e) => setReopenTicketReason(e.target.value)}
                              placeholder="Reason for reopening ticket (e.g., Customer reported recurring cooling issue)"
                              className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const res = providerReopenServiceTicket(req.id, reopenTicketReason);
                                showToast(res.success ? 'success' : 'error', res.message);
                                if (res.success) {
                                  setReopeningTicketId(null);
                                  setReopenTicketReason('');
                                }
                              }}
                              className="px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-extrabold cursor-pointer shrink-0"
                            >
                              Confirm Reopen
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: CREATE, LIST, UPDATE SERVICES, BASIC CHARGE, T&C & WARRANTY    */}
      {/* ===================================================================== */}
      {!isServiceManOnly && activeTab === 'listings' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveListing}
            className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 text-xs shadow-2xs h-fit"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                {editingListingId ? (
                  <Pencil className="w-4 h-4 text-indigo-600" />
                ) : (
                  <Plus className="w-4 h-4 text-blue-600" />
                )}
                {editingListingId ? 'Update Service Listing' : 'Create New Service'}
              </h3>
              {editingListingId && (
                <button
                  type="button"
                  onClick={resetListingForm}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Service Category</label>
                <select
                  value={listingCatId}
                  onChange={(e) => {
                    setListingCatId(e.target.value);
                    const nextCat = serviceCategories.find((c) => c.id === e.target.value);
                    if (nextCat?.subCategories[0]) {
                      setListingSubCatId(nextCat.subCategories[0].id);
                      setListingBasicCharge(nextCat.subCategories[0].defaultBasicCharge);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  {serviceCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Subcategory</label>
                <select
                  value={listingSubCatId}
                  onChange={(e) => setListingSubCatId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  {(selectedListingCat?.subCategories || []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[11px] font-extrabold text-emerald-800 flex items-center gap-1">
                  <Percent className="w-3.5 h-3.5 text-emerald-600" />
                  Category Admin Commission: {selectedListingCommission.commissionPercent}%
                  {selectedListingCommission.fixedFee > 0
                    ? ` + ${formatINR(selectedListingCommission.fixedFee)} flat fee`
                    : ''}
                </span>
                <span className="text-[10px] font-semibold text-slate-500">
                  Set by Super Admin
                </span>
              </div>
              <p className="text-[10px] text-slate-500">
                Service Categories &amp; Subcategories can only be added, edited, deleted, or uploaded by Catalogue Manager.
              </p>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Service Title *</label>
              <input
                type="text"
                required
                value={listingTitle}
                onChange={(e) => setListingTitle(e.target.value)}
                placeholder="e.g., Split AC Foam Jet Service & Gas Check"
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Service Description *</label>
              <textarea
                required
                rows={2}
                value={listingDesc}
                onChange={(e) => setListingDesc(e.target.value)}
                placeholder="What is included during inspection and servicing..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>

            {/* Basic Charge & Warranty Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Set Basic Charge (₹) *</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={listingBasicCharge}
                  onChange={(e) => setListingBasicCharge(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700">Service Warranty</label>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !listingHasWarranty;
                      setListingHasWarranty(next);
                      setListingWarrantyDays(next ? Math.max(30, listingWarrantyDays || 60) : 0);
                    }}
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full cursor-pointer ${
                      listingHasWarranty
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {listingHasWarranty ? 'Warranty ON' : 'No Warranty'}
                  </button>
                </div>
                {listingHasWarranty ? (
                  <input
                    type="number"
                    min={1}
                    value={listingWarrantyDays}
                    onChange={(e) => setListingWarrantyDays(Math.max(1, Number(e.target.value) || 1))}
                    placeholder="Days (e.g., 60)"
                    className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50/30 font-mono font-bold"
                  />
                ) : (
                  <div className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 font-semibold">
                    0 Days (Warranty Removed)
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Serviceable Area</label>
                <input
                  type="text"
                  value={listingArea}
                  onChange={(e) => setListingArea(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Estimated Visit ETA</label>
                <input
                  type="text"
                  value={listingVisitTime}
                  onChange={(e) => setListingVisitTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Write Terms &amp; Conditions *
              </label>
              <textarea
                rows={4}
                required
                value={listingTerms}
                onChange={(e) => setListingTerms(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-[11px]"
              />
            </div>

            <button
              type="submit"
              className={`w-full py-2.5 rounded-xl text-white font-extrabold cursor-pointer ${
                editingListingId
                  ? 'bg-indigo-600 hover:bg-indigo-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {editingListingId ? 'Save Updated Service' : 'Create & List Service'}
            </button>
          </form>

          <div className="xl:col-span-7 space-y-3">
            {serviceListings.map((srv) => (
              <div
                key={srv.id}
                className={`bg-white rounded-2xl border p-4 space-y-3 shadow-2xs ${
                  editingListingId === srv.id ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold text-blue-700">{srv.categoryName}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-[11px] font-semibold text-slate-500">{srv.subCategoryName}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          srv.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {srv.isActive ? 'Live' : 'Paused'}
                      </span>
                    </div>
                    <h4 className="text-sm font-extrabold text-slate-900">{srv.title}</h4>
                    <p className="text-xs text-slate-600 line-clamp-2">{srv.description}</p>
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-bold">
                      <span className="text-slate-900">
                        Basic Charge: <span className="font-mono">{formatINR(srv.basicCharge)}</span>
                      </span>
                      <span
                        className={srv.warrantyDays > 0 ? 'text-emerald-700' : 'text-slate-500'}
                      >
                        {srv.warrantyDays > 0
                          ? `Warranty: ${srv.warrantyDays} Days`
                          : 'No Warranty'}
                      </span>
                      <span className="text-slate-500">{srv.estimatedVisitTime}</span>
                      {(() => {
                        const comm = resolveServiceCategoryCommission(
                          serviceCategories,
                          srv.categoryId,
                          srv.subCategoryId,
                          1000
                        );
                        return (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono text-[10px] font-extrabold">
                            Admin Comm: {comm.commissionPercent}%
                            {comm.fixedFee > 0 ? ` + ${formatINR(comm.fixedFee)}` : ''}
                          </span>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartEditListing(srv)}
                      className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    {srv.warrantyDays > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          const res = updateServiceListing(srv.id, { warrantyDays: 0 });
                          showToast(res.success ? 'success' : 'error', 'Warranty removed from service.');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="Remove warranty from this service"
                      >
                        <ShieldOff className="w-3.5 h-3.5" />
                        <span>Delete Warranty</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const res = updateServiceListing(srv.id, { warrantyDays: 60 });
                          showToast(res.success ? 'success' : 'error', '60-day warranty added to service.');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Add 60d Warranty</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleServiceListingActive(srv.id)}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                      title={srv.isActive ? 'Pause Service' : 'Activate Service'}
                    >
                      {srv.isActive ? (
                        <ToggleRight className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <ToggleLeft className="w-4 h-4 text-slate-400" />
                      )}
                    </button>

                    {confirmDeleteListingId === srv.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const res = deleteServiceListing(srv.id);
                            showToast(res.success ? 'success' : 'error', res.message);
                            setConfirmDeleteListingId(null);
                          }}
                          className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteListingId(null)}
                          className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-bold cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteListingId(srv.id)}
                        className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                        title="Delete Service"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {srv.termsAndConditions && (
                  <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 line-clamp-2">
                    <strong className="text-slate-700">T&amp;C:</strong> {srv.termsAndConditions}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: SERVICE-MAN STAFF (CREATE, UPDATE, DELETE)                     */}
      {/* ===================================================================== */}
      {!isServiceManOnly && activeTab === 'service_men' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveServiceMan}
            className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 text-xs shadow-2xs h-fit"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                {editingServiceManId ? (
                  <Pencil className="w-4 h-4 text-indigo-600" />
                ) : (
                  <UserPlus className="w-4 h-4 text-indigo-600" />
                )}
                {editingServiceManId ? 'Update Service-Man Account' : 'Create Staff · Role: Service-Man'}
              </h3>
              {editingServiceManId && (
                <button
                  type="button"
                  onClick={resetServiceManForm}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <p className="text-[11px] text-slate-600">
              Service-Man technicians can log in using Operational Login to view assigned tickets, call customers, create quotations, generate invoices, complete servicing, and collect payment.
            </p>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Service-Man Full Name *</label>
              <input
                type="text"
                required
                value={smName}
                onChange={(e) => setSmName(e.target.value)}
                placeholder="e.g., Imran Ansari"
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Mobile Number *</label>
                <input
                  type="tel"
                  required
                  value={smPhone}
                  onChange={(e) => setSmPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Login Email *</label>
                <input
                  type="email"
                  required
                  value={smEmail}
                  onChange={(e) => setSmEmail(e.target.value)}
                  placeholder="serviceman@store.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  {editingServiceManId ? 'New Password (Optional)' : 'Login Password *'}
                </label>
                <input
                  type="text"
                  required={!editingServiceManId}
                  value={smPassword}
                  onChange={(e) => setSmPassword(e.target.value)}
                  placeholder="e.g., service123"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Assigned Service Center</label>
                <select
                  value={smOutletId}
                  onChange={(e) => setSmOutletId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  {outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Skill / Specialization</label>
              <input
                type="text"
                value={smSpecialization}
                onChange={(e) => setSmSpecialization(e.target.value)}
                placeholder="e.g., Split AC, Smart TV & Washing Machine Repair"
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer"
            >
              {editingServiceManId ? 'Update Service-Man Staff' : 'Create Service-Man Staff'}
            </button>
          </form>

          <div className="xl:col-span-7 space-y-3">
            {serviceManStaffList.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                No Service-Man staff accounts created yet.
              </div>
            ) : (
              serviceManStaffList.map((sm) => (
                <div
                  key={sm.id}
                  className={`bg-white rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs ${
                    editingServiceManId === sm.id ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900">{sm.name}</span>
                      <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-extrabold">
                        Role: Service-Man
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          sm.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {sm.isActive ? 'Active' : 'Disabled'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {sm.email} · {sm.phone}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {sm.specialization || 'Field Service Technician'} · {sm.outletName || 'Service Hub'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartEditServiceMan(sm)}
                      className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const res = updateServiceManStaff(sm.id, { isActive: !sm.isActive });
                        showToast(
                          res.success ? 'success' : 'error',
                          `${sm.name} ${sm.isActive ? 'disabled' : 'activated'}.`
                        );
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      {sm.isActive ? 'Disable' : 'Activate'}
                    </button>

                    {confirmDeleteSmId === sm.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const res = deleteServiceManStaff(sm.id);
                            showToast(res.success ? 'success' : 'error', res.message);
                            setConfirmDeleteSmId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSmId(null)}
                          className="px-2 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSmId(sm.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PRINTABLE SERVICE INVOICE MODAL (ACCORDING TO QUOTATION)              */}
      {/* ===================================================================== */}
      {viewingInvoiceReq && viewingInvoiceReq.invoice && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto">
            <div className="bg-white border-b border-slate-200 text-slate-900 px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#0F7652]" />
                <span className="font-semibold text-sm text-slate-900">
                  Service Invoice · {viewingInvoiceReq.invoice.invoiceNumber}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-[#0F7652] hover:bg-[#0D6546] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingInvoiceReqId(null)}
                  className="p-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-900 cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-base font-black text-slate-900">
                    {viewingInvoiceReq.invoice.providerName}
                  </p>
                  <p className="text-slate-600">{viewingInvoiceReq.invoice.providerPhone}</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Ticket Ref: <span className="font-mono font-bold">{viewingInvoiceReq.id}</span>
                  </p>
                </div>
                <div className="text-right">
                  <span
                    className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase ${
                      viewingInvoiceReq.invoice.paymentStatus === 'paid'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {viewingInvoiceReq.invoice.paymentStatus === 'paid'
                      ? `Paid (${(viewingInvoiceReq.invoice.paymentMethod || 'cash').toUpperCase()})`
                      : 'Payment Pending'}
                  </span>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Date: {new Date(viewingInvoiceReq.invoice.generatedAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3.5 border border-slate-200">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Billed To</span>
                  <p className="font-extrabold text-slate-900">{viewingInvoiceReq.invoice.customerName}</p>
                  <p className="text-slate-600">{viewingInvoiceReq.invoice.customerPhone}</p>
                  <p className="text-slate-600">{viewingInvoiceReq.invoice.customerAddress}</p>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Serviced Product</span>
                  <p className="font-extrabold text-slate-900">{viewingInvoiceReq.invoice.productName}</p>
                  <p className="text-slate-600">
                    {viewingInvoiceReq.categoryName} → {viewingInvoiceReq.subCategoryName}
                  </p>
                  <p className="font-bold text-emerald-700 mt-1">
                    {viewingInvoiceReq.invoice.warrantyDays > 0
                      ? `Service Warranty: ${viewingInvoiceReq.invoice.warrantyDays} Days`
                      : 'No Service Warranty'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-100 text-[11px] uppercase text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3 font-bold">Description (As Per Quotation)</th>
                      <th className="py-2.5 px-3 font-bold">Type</th>
                      <th className="py-2.5 px-3 font-bold text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {viewingInvoiceReq.invoice.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{item.label}</td>
                        <td className="py-2.5 px-3 uppercase text-[10px] font-bold text-slate-500">
                          {item.type}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                          {formatINR(item.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 border-t border-slate-200">
                    <tr>
                      <td colSpan={2} className="py-2 px-3 text-right font-bold text-slate-600">
                        Quotation Subtotal
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                        {formatINR(viewingInvoiceReq.invoice.subtotal)}
                      </td>
                    </tr>
                    {viewingInvoiceReq.invoice.taxPercent > 0 && (
                      <tr>
                        <td colSpan={2} className="py-2 px-3 text-right font-bold text-slate-600">
                          GST ({viewingInvoiceReq.invoice.taxPercent}%)
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                          {formatINR(viewingInvoiceReq.invoice.taxAmount)}
                        </td>
                      </tr>
                    )}
                    <tr className="border-t border-slate-200 bg-slate-900 text-white">
                      <td colSpan={2} className="py-2.5 px-3 text-right font-extrabold text-sm">
                        Grand Total Payable
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-black text-sm">
                        {formatINR(viewingInvoiceReq.invoice.totalAmount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {(() => {
                const inv = viewingInvoiceReq.invoice!;
                const fallback = resolveServiceCategoryCommission(
                  serviceCategories,
                  viewingInvoiceReq.categoryId,
                  viewingInvoiceReq.subCategoryId,
                  inv.totalAmount
                );
                const commPct = inv.adminCommissionPercent ?? fallback.commissionPercent;
                const commAmt = inv.adminCommissionAmount ?? fallback.commissionAmount;
                const netPayout = inv.providerNetPayout ?? fallback.providerNetPayout;
                return (
                  <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-emerald-950">
                      Category Commission Breakdown ({viewingInvoiceReq.categoryName})
                    </span>
                    <div className="flex flex-wrap items-center gap-3 font-mono font-bold">
                      <span className="text-emerald-800">
                        Admin Commission ({commPct}%): {formatINR(commAmt)}
                      </span>
                      <span className="text-indigo-800">
                        Provider Net Payout: {formatINR(netPayout)}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {viewingInvoiceReq.invoice.notes && (
                <p className="text-[11px] text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <strong>Notes:</strong> {viewingInvoiceReq.invoice.notes}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
