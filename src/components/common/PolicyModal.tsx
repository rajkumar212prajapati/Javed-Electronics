import React, { useEffect, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { STATUTORY_DISCLOSURE } from '../../utils/legalCompliance';
import { fetchPublishedLegalDocuments } from '../../services/legalService';
import {
  fetchMyGrievancesApi,
  fetchPublicComplianceProfile,
  submitGrievanceComplaintApi,
  trackGrievanceTicketApi,
} from '../../services/complianceService';
import type { PublishedLegalDocumentView } from '../../types/legal';
import type {
  BusinessComplianceProfile,
  GrievanceCategory,
  GrievanceComplaintRecord,
} from '../../types/compliance';
import { LegalDocumentRenderer } from './LegalDocumentRenderer';
import {
  X,
  ShieldCheck,
  Truck,
  RotateCcw,
  FileText,
  Scale,
  Lock,
  AlertTriangle,
  CheckCircle2,
  Phone,
  Mail,
  MapPin,
  Clock,
  ExternalLink,
  Building2,
  Cookie,
  Download,
  Search,
  ArrowLeft,
} from 'lucide-react';

const POLICY_TABS = [
  { id: 'privacy', label: 'Privacy and Policy' },
  { id: 'terms', label: 'Terms & Conditions' },
  { id: 'cookie', label: 'Cookie Policy' },
  { id: 'returns', label: 'Returns, Refunds & Cancellation' },
  { id: 'grievance', label: 'Grievance Officer & Ticket' },
  { id: 'shipping', label: 'Shipping & Delivery' },
  { id: 'warranty', label: 'Warranty & Service' },
  { id: 'about', label: 'About & Entity Info' },
] as const;

function downloadRecordedComplaintCopy(complaint: GrievanceComplaintRecord, brandName: string) {
  const lines = [
    `${brandName.toUpperCase()} — RECORDED CONSUMER GRIEVANCE COPY`,
    `============================================================`,
    `Ticket Number       : ${complaint.ticketNumber}`,
    `Filed At (IST)      : ${new Date(complaint.createdAt).toLocaleString('en-IN')}`,
    `Current Status      : ${complaint.status.toUpperCase()}`,
    `Category            : ${complaint.category}`,
    `Complainant Name    : ${complaint.complainantName}`,
    `Contact Phone       : ${complaint.complainantPhone}`,
    `Contact Email       : ${complaint.complainantEmail || 'Not provided'}`,
    `Order / Service Ref : ${complaint.orderOrServiceRef || 'Not provided'}`,
    `Acknowledge SLA By  : ${new Date(complaint.acknowledgeDueAt).toLocaleString('en-IN')} (48 hours)`,
    `Resolution SLA By   : ${new Date(complaint.resolveDueAt).toLocaleString('en-IN')} (30 days)`,
    `Recorded Copy Hash  : ${complaint.recordedCopyHash}`,
    `------------------------------------------------------------`,
    `COMPLAINT DESCRIPTION:`,
    complaint.description,
    `------------------------------------------------------------`,
    `National Consumer Helpline (NCH): 1915 | https://consumerhelpline.gov.in`,
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `grievance-copy-${complaint.ticketNumber}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

export const PolicyModal: React.FC = () => {
  const {
    activeModal,
    setActiveModal,
    selectedPolicyType,
    openPolicyModal,
    settings,
    brandingSettings,
    currentUser,
    isAuthenticated,
  } = useStore();

  const [complianceProfile, setComplianceProfile] = useState<BusinessComplianceProfile | null>(null);
  const [serverTickets, setServerTickets] = useState<GrievanceComplaintRecord[]>([]);
  const [latestSubmittedTicket, setLatestSubmittedTicket] = useState<GrievanceComplaintRecord | null>(null);
  const [trackInput, setTrackInput] = useState('');
  const [trackedTicket, setTrackedTicket] = useState<GrievanceComplaintRecord | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [isTracking, setIsTracking] = useState(false);

  const [gName, setGName] = useState(
    currentUser?.name && currentUser.name !== 'Guest User' ? currentUser.name : ''
  );
  const [gPhone, setGPhone] = useState(currentUser?.phone || '');
  const [gEmail, setGEmail] = useState(currentUser?.email || '');
  const [gOrderRef, setGOrderRef] = useState('');
  const [gCategory, setGCategory] = useState<GrievanceCategory>('defective_or_spurious_product');
  const [gDescription, setGDescription] = useState('');
  const [gConsentAccepted, setGConsentAccepted] = useState(false);
  const [gSubmitting, setGSubmitting] = useState(false);
  const [gFeedback, setGFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [publishedDocs, setPublishedDocs] = useState<PublishedLegalDocumentView[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docsError, setDocsError] = useState<string | null>(null);

  useEffect(() => {
    if (activeModal !== 'policy') return;
    let active = true;
    setDocsLoading(true);
    setDocsError(null);

    void fetchPublishedLegalDocuments()
      .then((docs) => {
        if (active) setPublishedDocs(docs);
      })
      .catch((err) => {
        if (active) {
          setDocsError(
            err instanceof Error ? err.message : 'Unable to load published legal documents.'
          );
        }
      })
      .finally(() => {
        if (active) setDocsLoading(false);
      });

    void fetchPublicComplianceProfile()
      .then((profile) => {
        if (active) setComplianceProfile(profile);
      })
      .catch(() => {});

    if (isAuthenticated && currentUser?.id) {
      void fetchMyGrievancesApi(currentUser.id)
        .then((list) => {
          if (active) setServerTickets(list);
        })
        .catch(() => {});
    }

    const onProfileUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<BusinessComplianceProfile>).detail;
      if (active && detail) setComplianceProfile(detail);
    };
    window.addEventListener('jemart:compliance-profile-updated', onProfileUpdated);

    return () => {
      active = false;
      window.removeEventListener('jemart:compliance-profile-updated', onProfileUpdated);
    };
  }, [activeModal, selectedPolicyType, isAuthenticated, currentUser?.id]);

  useEffect(() => {
    if (activeModal !== 'policy') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveModal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeModal, setActiveModal]);

  if (activeModal !== 'policy' || !selectedPolicyType) return null;

  const brandName = complianceProfile?.brandName || brandingSettings.brandName || 'Javed Electronics';
  const gstin = complianceProfile?.gstin?.trim() || brandingSettings.gstin || settings.gstin;
  const businessAddress =
    complianceProfile?.registeredAddress?.trim() ||
    brandingSettings.businessAddress ||
    `${settings.address}, ${settings.city}, ${settings.state} - ${settings.pincode}`;
  const supportPhone =
    complianceProfile?.supportPhone?.trim() || brandingSettings.supportPhone || settings.phone;
  const supportEmail =
    complianceProfile?.supportEmail?.trim() || brandingSettings.supportEmail || settings.email;
  const privacyEmail = complianceProfile?.privacyContactEmail?.trim() || supportEmail;

  const handleSubmitGrievance = async (e: React.FormEvent) => {
    e.preventDefault();
    setGFeedback(null);
    if (!gConsentAccepted) {
      setGFeedback({
        type: 'error',
        text: 'Please tick the privacy acknowledgment box before filing your grievance.',
      });
      return;
    }
    setGSubmitting(true);
    try {
      const complaint = await submitGrievanceComplaintApi({
        userId: isAuthenticated && currentUser?.id ? currentUser.id : null,
        complainantName: gName.trim(),
        complainantPhone: gPhone.trim(),
        complainantEmail: gEmail.trim() || undefined,
        orderOrServiceRef: gOrderRef.trim() || undefined,
        category: gCategory,
        description: gDescription.trim(),
        consentAccepted: true,
      });
      setLatestSubmittedTicket(complaint);
      setServerTickets((prev) => [complaint, ...prev.filter((t) => t.id !== complaint.id)]);
      setGOrderRef('');
      setGDescription('');
      setGConsentAccepted(false);
      setGFeedback({
        type: 'success',
        text: `Grievance ticket ${complaint.ticketNumber} registered. Acknowledgment SLA: 48 hours; Resolution SLA: 30 days.`,
      });
    } catch (err) {
      setGFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to register grievance ticket.',
      });
    } finally {
      setGSubmitting(false);
    }
  };

  const handleTrackTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    setTrackedTicket(null);
    if (!trackInput.trim()) return;
    setIsTracking(true);
    try {
      const found = await trackGrievanceTicketApi(trackInput.trim());
      setTrackedTicket(found);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Ticket not found.');
    } finally {
      setIsTracking(false);
    }
  };

  const renderContent = () => {
    switch (selectedPolicyType) {
      case 'about':
        return (
          <div className="space-y-4 text-xs text-slate-700 leading-relaxed">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-600" />
              About {brandName} — Statutory Entity Disclosure
            </h3>
            <p>
              In accordance with{' '}
              <strong>Rule 4(2) of the Consumer Protection (E-Commerce) Rules, 2020</strong>, below
              are the business entity and contact disclosures for this platform:
            </p>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-slate-800">
              <p>
                <strong>Legal Entity Name:</strong>{' '}
                {complianceProfile?.legalBusinessName?.trim() || brandName}
              </p>
              <p>
                <strong>Brand / Trade Name:</strong> {brandName}
              </p>
              <p>
                <strong>Registered Principal Address:</strong> {businessAddress}
              </p>
              <p>
                <strong>GSTIN:</strong>{' '}
                <span className="font-mono font-bold">{gstin || 'Pending Verification'}</span>
              </p>
              <p>
                <strong>Customer Care Helpline:</strong> {supportPhone} | <strong>Email:</strong>{' '}
                {supportEmail}
              </p>
              <p>
                <strong>Privacy &amp; DPDP Contact Email:</strong> {privacyEmail}
              </p>
              <p>
                <strong>Serviceable Operations:</strong> Nalasopara East &amp; West, Vasai, Virar
                &amp; Palghar (Mumbai MMR, Maharashtra)
              </p>
            </div>
            <p>
              Every order fulfilled carries a GST Tax Invoice, applicable manufacturer warranty
              terms, and transparent pre-checkout disclosures.
            </p>
          </div>
        );

      case 'shipping':
      case 'returns':
      case 'privacy':
      case 'terms':
      case 'cookie': {
        const targetTypes =
          selectedPolicyType === 'returns'
            ? ['refund', 'cancellation']
            : [selectedPolicyType];
        const matchedDocs = publishedDocs.filter((d) => targetTypes.includes(d.documentType));

        if (docsLoading && matchedDocs.length === 0) {
          return (
            <div className="py-10 text-center text-xs text-slate-500">
              Loading latest published legal document...
            </div>
          );
        }

        if (docsError && matchedDocs.length === 0) {
          return (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{docsError}</span>
            </div>
          );
        }

        if (matchedDocs.length === 0) {
          return (
            <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-2 text-xs text-slate-600">
              <FileText className="w-6 h-6 text-slate-400 mx-auto" />
              <div className="font-bold text-slate-800">
                No Active Published Document Available
              </div>
              <p>
                This policy is currently being updated by {brandName}. Draft and archived versions
                are never shown publicly.
              </p>
            </div>
          );
        }

        return (
          <div className="space-y-6">
            {selectedPolicyType === 'cookie' && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-amber-950 font-semibold">
                  <Cookie className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Manage your active cookie &amp; browser storage categories anytime.</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    window.dispatchEvent(new CustomEvent('open-cookie-preferences'));
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                >
                  Open Cookie Preferences
                </button>
              </div>
            )}

            {matchedDocs.map((doc) => (
              <article key={doc.versionId} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    {doc.documentType === 'privacy' ? (
                      <Lock className="w-4 h-4 text-indigo-600 shrink-0" />
                    ) : doc.documentType === 'cookie' ? (
                      <Cookie className="w-4 h-4 text-amber-600 shrink-0" />
                    ) : doc.documentType === 'shipping' ? (
                      <Truck className="w-4 h-4 text-blue-600 shrink-0" />
                    ) : doc.documentType === 'refund' || doc.documentType === 'cancellation' ? (
                      <RotateCcw className="w-4 h-4 text-amber-600 shrink-0" />
                    ) : (
                      <FileText className="w-4 h-4 text-slate-800 shrink-0" />
                    )}
                    <h3 className="text-base font-extrabold text-slate-900">{doc.title}</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                      Version v{doc.versionNumber}
                    </span>
                    <span className="font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                      Effective {doc.effectiveDate}
                    </span>
                  </div>
                </div>

                <LegalDocumentRenderer html={doc.contentHtml} />

                <div className="pt-2.5 border-t border-slate-100 text-[10px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Published:{' '}
                    {doc.publishedAt
                      ? new Date(doc.publishedAt).toLocaleDateString('en-IN', {
                          year: 'numeric',
                          month: 'short',
                          day: '2-digit',
                        })
                      : doc.effectiveDate}
                  </span>
                  <span className="font-mono truncate max-w-full" title={doc.contentHash}>
                    SHA-256: {doc.contentHash.slice(0, 24)}...
                  </span>
                </div>
              </article>
            ))}
          </div>
        );
      }

      case 'warranty':
        return (
          <div className="space-y-4 text-xs text-slate-700 leading-relaxed">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              Manufacturer Warranty &amp; Doorstep Service Warranty Policy
            </h3>
            <p>
              Eligible brand-new electronics sold on {brandName} carry applicable manufacturer
              warranty backed by a GST Tax Invoice:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Smartphones &amp; Tablets:</strong> Brand warranty as per official OEM
                warranty card and GST invoice.
              </li>
              <li>
                <strong>Audio &amp; Wearables:</strong> Brand warranty via authorized service
                centers as listed on the product specification.
              </li>
              <li>
                <strong>Smart TVs &amp; Large Appliances:</strong> Comprehensive + Panel/Compressor
                warranty as stated on the product page &amp; GST invoice.
              </li>
              <li>
                <strong>Service Store Doorstep Repairs:</strong> Carry the exact post-service
                warranty duration (in days) specified on your accepted quotation and service
                invoice.
              </li>
            </ul>
            <p>
              Our local support desk at <strong>{businessAddress}</strong> assists customers with
              warranty guidance. Helpline: <strong>{settings.warrantySupportPhone || supportPhone}</strong>.
            </p>
          </div>
        );

      case 'grievance':
      default:
        return (
          <div className="space-y-4 text-xs text-slate-700 leading-relaxed">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Scale className="w-5 h-5 text-rose-600" />
              Statutory Consumer Grievance Officer &amp; Ticket Portal
            </h3>

            <div className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-xl space-y-2 text-rose-950">
              <div className="font-extrabold text-xs flex items-center justify-between gap-2 flex-wrap">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-rose-700" />
                  Designated Grievance Redressal Officer (E-Commerce Rules, 2020 — Rule 4(4))
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <p>
                  <strong>Officer:</strong>{' '}
                  {complianceProfile?.grievanceOfficerName?.trim() ||
                    `${brandName} Grievance Desk`}
                </p>
                <p>
                  <strong>Designation:</strong>{' '}
                  {complianceProfile?.grievanceOfficerDesignation?.trim() ||
                    'Grievance & Compliance Officer'}
                </p>
                <p className="flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                  <span>{complianceProfile?.grievanceOfficerEmail?.trim() || supportEmail}</span>
                </p>
                <p className="flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                  <span>{complianceProfile?.grievanceOfficerPhone?.trim() || supportPhone}</span>
                </p>
                <p className="sm:col-span-2 flex items-start gap-1">
                  <MapPin className="w-3.5 h-3.5 text-rose-700 shrink-0 mt-0.5" />
                  <span>{businessAddress}</span>
                </p>
                <p className="sm:col-span-2 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                  <span>
                    {complianceProfile?.grievanceWorkingHours?.trim() ||
                      'Mon - Sat, 10:00 AM - 7:00 PM IST'}
                  </span>
                </p>
              </div>
              <div className="pt-2 border-t border-rose-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span>
                  <strong>Mandatory SLA:</strong> Acknowledged within{' '}
                  <strong>{complianceProfile?.acknowledgmentSlaHours || 48} hours</strong> · Resolved
                  within <strong>{complianceProfile?.resolutionSlaDays || 30} days</strong>.
                </span>
                <a
                  href={STATUTORY_DISCLOSURE.nchPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-extrabold text-rose-800 hover:underline"
                >
                  <span>
                    National Consumer Helpline: {complianceProfile?.nchHelpline || '1915'}
                  </span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            {/* Track Existing Ticket */}
            <form
              onSubmit={handleTrackTicket}
              className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-2.5"
            >
              <label className="block text-xs font-extrabold text-slate-900">
                Track Existing Grievance Ticket
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={trackInput}
                  onChange={(e) => setTrackInput(e.target.value)}
                  placeholder="Enter Ticket ID (e.g. GRV-2026-1001)"
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                />
                <button
                  type="submit"
                  disabled={isTracking}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{isTracking ? 'Checking...' : 'Track'}</span>
                </button>
              </div>
              {trackError && <p className="text-[11px] text-rose-700 font-semibold">{trackError}</p>}
              {trackedTicket && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-mono font-extrabold text-slate-900">
                      {trackedTicket.ticketNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 font-bold uppercase text-[10px]">
                      {trackedTicket.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-slate-600">{trackedTicket.description}</p>
                  {trackedTicket.resolutionNotes && (
                    <p className="text-emerald-800 font-semibold">
                      Resolution Notes: {trackedTicket.resolutionNotes}
                    </p>
                  )}
                  <p className="text-[10px] text-slate-500">
                    Ack SLA: {new Date(trackedTicket.acknowledgeDueAt).toLocaleString('en-IN')} ·
                    Resolve SLA: {new Date(trackedTicket.resolveDueAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
              )}
            </form>

            {/* Live Server-Persisted Grievance Submission Form */}
            <form
              onSubmit={handleSubmitGrievance}
              className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
            >
              <h4 className="font-extrabold text-slate-900">
                File a Formal Consumer Grievance (Instant Tracked Ticket + Recorded Copy)
              </h4>

              {gFeedback && (
                <div
                  className={`p-2.5 rounded-lg text-[11px] font-semibold flex items-start gap-2 border ${
                    gFeedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                      : 'bg-rose-50 text-rose-900 border-rose-200'
                  }`}
                >
                  {gFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1 space-y-1.5">
                    <span>{gFeedback.text}</span>
                    {gFeedback.type === 'success' && latestSubmittedTicket && (
                      <div className="pt-1 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            downloadRecordedComplaintCopy(latestSubmittedTicket, brandName)
                          }
                          className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>Download Recorded Complaint Copy (.txt)</span>
                        </button>
                        <span className="font-mono text-[10px] text-emerald-800">
                          Hash: {latestSubmittedTicket.recordedCopyHash.slice(0, 16)}...
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={gName}
                  onChange={(e) => setGName(e.target.value)}
                  placeholder="Your Full Name *"
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                />
                <input
                  type="tel"
                  required
                  value={gPhone}
                  onChange={(e) => setGPhone(e.target.value)}
                  placeholder="10-Digit Mobile Number *"
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                />
                <input
                  type="email"
                  value={gEmail}
                  onChange={(e) => setGEmail(e.target.value)}
                  placeholder="Email Address (optional)"
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                />
                <input
                  type="text"
                  value={gOrderRef}
                  onChange={(e) => setGOrderRef(e.target.value)}
                  placeholder="Order ID / Service Request ID (if any)"
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                />
              </div>

              <select
                value={gCategory}
                onChange={(e) => setGCategory(e.target.value as GrievanceCategory)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
              >
                <option value="defective_or_spurious_product">
                  Defective, Damaged, DOA or Spurious Product
                </option>
                <option value="refund_or_cancellation_delay">
                  Refund Delay / Cancellation Issue
                </option>
                <option value="delivery_or_open_box_dispute">
                  Delivery / Open-Box Inspection Dispute
                </option>
                <option value="service_warranty_dispute">
                  Service Store Quotation / Warranty Dispute
                </option>
                <option value="privacy_or_dpdp_data_request">
                  Privacy / DPDP Personal Data Request
                </option>
                <option value="seller_or_pricing_complaint">
                  Seller Misrepresentation / MRP Violation
                </option>
                <option value="other">Other Consumer Complaint</option>
              </select>

              <textarea
                required
                rows={3}
                value={gDescription}
                onChange={(e) => setGDescription(e.target.value)}
                placeholder="Describe your issue clearly (dates, item/service details, expected resolution) *"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
              />

              <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={gConsentAccepted}
                  onChange={(e) => setGConsentAccepted(e.target.checked)}
                  required
                  className="mt-0.5 w-4 h-4 accent-rose-600 cursor-pointer shrink-0"
                />
                <span className="text-[11px] text-slate-700 leading-relaxed">
                  I consent to {brandName} recording and processing my complaint details under the{' '}
                  <strong>Privacy and Policy</strong> strictly for statutory grievance redressal and
                  compliance audit tracking.
                </span>
              </label>

              <button
                type="submit"
                disabled={gSubmitting || !gConsentAccepted}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-extrabold cursor-pointer"
              >
                {gSubmitting ? 'Registering Ticket...' : 'Register Grievance & Generate Ticket ID'}
              </button>
            </form>

            {/* Submitted Tickets Tracker */}
            {serverTickets.length > 0 && (
              <div className="space-y-2">
                <h4 className="font-extrabold text-slate-900">
                  Your Registered Grievance Tickets ({serverTickets.length})
                </h4>
                <div className="space-y-2 max-h-52 overflow-y-auto">
                  {serverTickets.map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-xl border border-slate-200 bg-white space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-mono font-extrabold text-slate-900">
                          {t.ticketNumber}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold uppercase">
                            {t.status.replace(/_/g, ' ')} · Resolve by{' '}
                            {new Date(t.resolveDueAt).toLocaleDateString('en-IN')}
                          </span>
                          <button
                            type="button"
                            onClick={() => downloadRecordedComplaintCopy(t, brandName)}
                            className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>Copy</span>
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-600">{t.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${brandName} Statutory Policies & Consumer Rights`}
      className="fixed inset-0 z-50 bg-slate-50 flex flex-col w-full h-[100dvh] overflow-hidden"
    >
      {/* Full-Screen Top Header */}
      <header className="bg-white border-b border-slate-200 shrink-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-3.5 pb-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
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
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 block truncate">
                  Consumer Protection &amp; Privacy Legal Center
                </span>
                <h2 className="text-sm sm:text-lg font-extrabold text-slate-900 truncate">
                  {brandName} — Statutory Policies &amp; Consumer Rights
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Close legal policy view"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Mobile & Tablet Horizontal Tab Strip */}
          <nav
            aria-label="Legal policy sections"
            className="flex lg:hidden items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
          >
            {POLICY_TABS.map((tab) => {
              const active = selectedPolicyType === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => openPolicyModal(tab.id)}
                  className={`px-3 py-2 rounded-lg text-xs font-bold shrink-0 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Full-Screen Content Area (Sidebar on Desktop + Scrollable Document Body) */}
      <div className="flex-1 min-h-0 flex max-w-6xl w-full mx-auto overflow-hidden">
        {/* Desktop Left Navigation Rail */}
        <aside className="hidden lg:flex lg:flex-col w-68 shrink-0 border-r border-slate-200 bg-white overflow-y-auto p-4 gap-1">
          <div className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Policy Documents
          </div>
          {POLICY_TABS.map((tab) => {
            const active = selectedPolicyType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => openPolicyModal(tab.id)}
                className={`w-full text-left px-3.5 py-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </aside>

        {/* Scrollable Policy Body */}
        <div className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-8 py-5 sm:py-7">
          <div className="max-w-3xl mx-auto bg-white rounded-xl border border-slate-200 p-4 sm:p-7">
            {renderContent()}
          </div>
        </div>
      </div>

      {/* Full-Screen Sticky Footer */}
      <footer className="bg-white border-t border-slate-200 shrink-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            Aligned with Consumer Protection Act 2019 · E-Commerce Rules 2020 · DPDP Act 2023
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
