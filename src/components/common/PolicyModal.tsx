import React, { useEffect, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import {
  ConsumerGrievanceTicket,
  STATUTORY_DISCLOSURE,
  loadGrievanceTickets,
  submitGrievanceTicket,
} from '../../utils/legalCompliance';
import { fetchPublishedLegalDocuments } from '../../services/legalService';
import type { PublishedLegalDocumentView } from '../../types/legal';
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
} from 'lucide-react';

const POLICY_TABS = [
  { id: 'privacy', label: 'Privacy Policy (DPDP)' },
  { id: 'terms', label: 'Terms & Conditions' },
  { id: 'returns', label: 'Returns, Refunds & Cancellation' },
  { id: 'grievance', label: 'Grievance Officer & Ticket' },
  { id: 'shipping', label: 'Shipping & Delivery' },
  { id: 'warranty', label: 'Warranty & Service' },
  { id: 'about', label: 'About & Entity Info' },
] as const;

export const PolicyModal: React.FC = () => {
  const { activeModal, setActiveModal, selectedPolicyType, openPolicyModal, settings, brandingSettings, currentUser } = useStore();

  const [tickets, setTickets] = useState<ConsumerGrievanceTicket[]>(() => loadGrievanceTickets());
  const [gName, setGName] = useState(currentUser?.name && currentUser.name !== 'Guest User' ? currentUser.name : '');
  const [gPhone, setGPhone] = useState(currentUser?.phone || '');
  const [gEmail, setGEmail] = useState(currentUser?.email || '');
  const [gOrderRef, setGOrderRef] = useState('');
  const [gCategory, setGCategory] = useState<ConsumerGrievanceTicket['category']>('defective_or_spurious_product');
  const [gDescription, setGDescription] = useState('');
  const [gFeedback, setGFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [publishedDocs, setPublishedDocs] = useState<PublishedLegalDocumentView[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docsError, setDocsError] = useState<string | null>(null);

  useEffect(() => {
    if (activeModal !== 'policy') return;
    let active = true;
    setDocsLoading(true);
    setDocsError(null);
    fetchPublishedLegalDocuments()
      .then((docs) => {
        if (active) setPublishedDocs(docs);
      })
      .catch((err) => {
        if (active) {
          setDocsError(err instanceof Error ? err.message : 'Unable to load published legal documents.');
        }
      })
      .finally(() => {
        if (active) setDocsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeModal, selectedPolicyType]);

  if (activeModal !== 'policy' || !selectedPolicyType) return null;

  const brandName = brandingSettings.brandName || 'Javed Electronics';
  const gstin = brandingSettings.gstin || settings.gstin;
  const businessAddress =
    brandingSettings.businessAddress ||
    `${STATUTORY_DISCLOSURE.registeredAddress}, ${STATUTORY_DISCLOSURE.cityStatePincode}`;
  const supportPhone = brandingSettings.supportPhone || settings.phone;
  const supportEmail = brandingSettings.supportEmail || settings.email;

  const handleSubmitGrievance = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitGrievanceTicket({
      customerName: gName,
      customerPhone: gPhone,
      customerEmail: gEmail,
      orderOrServiceRef: gOrderRef,
      category: gCategory,
      description: gDescription,
    });
    if (res.success && res.ticket) {
      setTickets(loadGrievanceTickets());
      setGOrderRef('');
      setGDescription('');
      setGFeedback({ type: 'success', text: res.message });
    } else {
      setGFeedback({ type: 'error', text: res.message });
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
              In accordance with <strong>Rule 4(2) of the Consumer Protection (E-Commerce) Rules, 2020</strong>, below are the verified legal entity details operating this platform:
            </p>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-slate-800">
              <p><strong>Legal Entity Name:</strong> {STATUTORY_DISCLOSURE.legalEntityName}</p>
              <p><strong>Registered Principal Address:</strong> {businessAddress}</p>
              <p><strong>GSTIN:</strong> <span className="font-mono font-bold">{gstin}</span></p>
              <p><strong>Customer Care Helpline:</strong> {supportPhone} | <strong>Email:</strong> {supportEmail}</p>
              <p><strong>Serviceable Operations:</strong> Nalasopara East &amp; West, Vasai, Virar &amp; Palghar (Mumbai MMR, Maharashtra)</p>
            </div>
            <p>
              Every product sold directly by our flagship or verified franchise/brand stores carries a compliant GST Tax Invoice, transparent Country of Origin &amp; Manufacturer/Importer details, and genuine manufacturer warranty.
            </p>
          </div>
        );

      case 'shipping':
      case 'returns':
      case 'privacy':
      case 'terms': {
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
                This policy is currently being updated by {brandName}. Draft and archived versions are never shown publicly.
              </p>
            </div>
          );
        }

        return (
          <div className="space-y-6">
            {matchedDocs.map((doc) => (
              <article key={doc.versionId} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    {doc.documentType === 'privacy' ? (
                      <Lock className="w-4 h-4 text-indigo-600 shrink-0" />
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
              All brand-new electronics sold on {brandName} carry official manufacturer warranty backed by a valid GST invoice:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Smartphones &amp; Tablets:</strong> 1 Year Brand Warranty + 6 Months Accessories Warranty (as per OEM card).</li>
              <li><strong>Audio &amp; Wearables:</strong> 1 Year Brand Warranty via authorized service centers.</li>
              <li><strong>Smart TVs &amp; Large Appliances:</strong> Comprehensive + Panel/Compressor warranty as stated on the product page &amp; GST invoice.</li>
              <li><strong>Service Store Doorstep Repairs:</strong> Carry the exact post-service warranty duration (in days) specified on your accepted quotation and service invoice. Customers can reopen a closed ticket free of charge within the active warranty period (up to the fair-use reopen cap) if the same repaired issue recurs.</li>
            </ul>
            <p>
              Our local support desk at <strong>{businessAddress}</strong> assists Nalasopara, Vasai, Virar &amp; Palghar (Mumbai MMR) customers with authorized brand service center claims. Warranty Helpline: <strong>{settings.warrantySupportPhone || supportPhone}</strong>.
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
              <div className="font-extrabold text-xs flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-rose-700" />
                Designated Grievance Redressal Officer (E-Commerce Rules, 2020 — Rule 4(4))
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <p><strong>Officer:</strong> {STATUTORY_DISCLOSURE.grievanceOfficerName}</p>
                <p><strong>Designation:</strong> Grievance &amp; Compliance Officer</p>
                <p className="flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                  <span>{STATUTORY_DISCLOSURE.grievanceOfficerEmail}</span>
                </p>
                <p className="flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                  <span>{STATUTORY_DISCLOSURE.grievanceOfficerPhone}</span>
                </p>
                <p className="sm:col-span-2 flex items-start gap-1">
                  <MapPin className="w-3.5 h-3.5 text-rose-700 shrink-0 mt-0.5" />
                  <span>{businessAddress}</span>
                </p>
                <p className="sm:col-span-2 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                  <span>{STATUTORY_DISCLOSURE.grievanceWorkingHours}</span>
                </p>
              </div>
              <div className="pt-2 border-t border-rose-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span>
                  <strong>Mandatory SLA:</strong> Ticket Acknowledged within <strong>{STATUTORY_DISCLOSURE.acknowledgmentSlaHours} hours</strong> · Resolved within <strong>{STATUTORY_DISCLOSURE.resolutionSlaDays} days</strong>.
                </span>
                <a
                  href={STATUTORY_DISCLOSURE.nchPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-extrabold text-rose-800 hover:underline"
                >
                  <span>National Consumer Helpline: {STATUTORY_DISCLOSURE.nchHelplineNumber}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            {/* Live Grievance Submission Form */}
            <form onSubmit={handleSubmitGrievance} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <h4 className="font-extrabold text-slate-900">File a Formal Consumer Grievance (Instant Ticket Number)</h4>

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
                  <span>{gFeedback.text}</span>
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
                onChange={(e) => setGCategory(e.target.value as ConsumerGrievanceTicket['category'])}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
              >
                <option value="defective_or_spurious_product">Defective, Damaged, DOA or Spurious Product</option>
                <option value="refund_or_cancellation_delay">Refund Delay / Cancellation Issue</option>
                <option value="delivery_or_open_box_dispute">Delivery / Open-Box Inspection Dispute</option>
                <option value="service_warranty_dispute">Service Store Quotation / Warranty Dispute</option>
                <option value="privacy_or_dpdp_data_request">Privacy / DPDP Personal Data Request</option>
                <option value="seller_or_pricing_complaint">Seller Misrepresentation / MRP Violation</option>
              </select>

              <textarea
                required
                rows={3}
                value={gDescription}
                onChange={(e) => setGDescription(e.target.value)}
                placeholder="Describe your issue clearly (dates, item/service details, expected resolution) *"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
              />

              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
              >
                Register Grievance &amp; Generate Ticket ID
              </button>
            </form>

            {/* Submitted Tickets Tracker */}
            {tickets.length > 0 && (
              <div className="space-y-2">
                <h4 className="font-extrabold text-slate-900">Your Registered Grievance Tickets ({tickets.length})</h4>
                <div className="space-y-2 max-h-44 overflow-y-auto">
                  {tickets.map((t) => (
                    <div key={t.id} className="p-3 rounded-xl border border-slate-200 bg-white space-y-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-mono font-extrabold text-slate-900">{t.id}</span>
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold uppercase">
                          {t.status} · Resolve by {new Date(t.resolveBy).toLocaleDateString('en-IN')}
                        </span>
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
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 relative max-h-[88vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Top Navigation Bar */}
        <div className="px-5 pt-4 pb-3 border-b border-slate-200 bg-slate-50/80 space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 block">
                Consumer Protection &amp; Privacy Legal Center
              </span>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                {brandName} — Statutory Policies &amp; Consumer Rights
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Close legal policy modal"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {POLICY_TABS.map((tab) => {
              const active = selectedPolicyType === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => openPolicyModal(tab.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 border transition cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1">{renderContent()}</div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[10px] text-slate-500">
            Aligned with Consumer Protection Act 2019 · E-Commerce Rules 2020 · DPDP Act 2023
          </span>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="px-4 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-slate-800 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
