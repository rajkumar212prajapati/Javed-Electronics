import React, { useState } from 'react';
import { Product } from '../../types';
import { formatINR } from '../../utils/currency';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  X,
  Package,
  Award,
  Truck,
  RotateCcw,
  Sparkles,
  FileCheck,
  ChevronRight,
  ExternalLink,
  Info,
  Check,
  Send,
  Trash2,
} from 'lucide-react';

interface JeAssuredRequestFullScreenModalProps {
  product: Product;
  isOpen: boolean;
  onClose: () => void;
  onSaveProduct: (updated: Product) => void;
  onOpenEditInfo?: (product: Product) => void;
}

export const JeAssuredRequestFullScreenModal: React.FC<JeAssuredRequestFullScreenModalProps> = ({
  product,
  isOpen,
  onClose,
  onSaveProduct,
  onOpenEditInfo,
}) => {
  const isCurrentlyAssured = Boolean(product.isJeAssured);

  // 4-Pillar Checklist State
  const [checkGenuineOem, setCheckGenuineOem] = useState(true);
  const [checkFastDispatch, setCheckFastDispatch] = useState(true);
  const [checkDamageFreePackaging, setCheckDamageFreePackaging] = useState(true);
  const [checkWarrantyReplacement, setCheckWarrantyReplacement] = useState(true);

  // Store notes & serial tracking
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [distributorName, setDistributorName] = useState(product.brand ? `${product.brand} Authorized India Distributor` : '');
  const [storeNotes, setStoreNotes] = useState('');

  // Toast / feedback
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentPrice = product.dealPrice || product.regularPrice;
  const availableStock = Math.max(0, product.stock.onHand - product.stock.reserved);

  // Calculate live compliance score
  const checks = [checkGenuineOem, checkFastDispatch, checkDamageFreePackaging, checkWarrantyReplacement];
  const passedChecksCount = checks.filter(Boolean).length;
  const complianceScore = Math.round((passedChecksCount / 4) * 100);

  const handleApplyBadge = () => {
    if (passedChecksCount < 4) {
      setFeedback('Please confirm all 4 quality pillars to certify JE Assured status.');
      setTimeout(() => setFeedback(null), 3000);
      return;
    }

    const updated: Product = {
      ...product,
      isJeAssured: true,
      badge: 'JE Assured',
      approvalStatus: 'approved',
    };

    onSaveProduct(updated);
    setFeedback('🎉 Congratulations! JE Assured trust badge successfully activated on this product.');
    setTimeout(() => {
      setFeedback(null);
      onClose();
    }, 1500);
  };

  const handleRevokeBadge = () => {
    const updated: Product = {
      ...product,
      isJeAssured: false,
      badge: product.badge === 'JE Assured' ? undefined : product.badge,
    };

    onSaveProduct(updated);
    setFeedback('JE Assured badge removed from this product.');
    setTimeout(() => {
      setFeedback(null);
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 bg-white w-screen h-screen flex flex-col overflow-hidden animate-in fade-in duration-150">
      {/* Top Header */}
      <header className="bg-slate-900 text-white px-4 sm:px-6 py-3.5 border-b border-slate-800 flex items-center justify-between shrink-0 shadow-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-amber-400 text-slate-950 font-black shrink-0 shadow-sm">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-black tracking-tight text-white truncate">
                JE Assured Quality &amp; Trust Certification
              </h1>
              {isCurrentlyAssured ? (
                <span className="bg-emerald-500 text-white text-[10px] sm:text-xs font-black px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Certified Active</span>
                </span>
              ) : (
                <span className="bg-amber-400/20 text-amber-300 border border-amber-400/40 text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded-full">
                  Application / Audit
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              {product.name} • SKU: {product.sku}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenEditInfo && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenEditInfo(product);
              }}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
            >
              <span>Edit Product Info</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title="Close Full Screen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Feedback Alert */}
      {feedback && (
        <div className="bg-emerald-600 text-white px-4 py-2.5 text-xs font-bold flex items-center justify-center gap-2 shadow-inner">
          <CheckCircle2 className="w-4 h-4" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto bg-slate-50 p-4 sm:p-6 pb-24">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Product Spotlight Hero Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <img
                src={product.images[0] || 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=400&q=80'}
                alt={product.name}
                className="w-16 h-16 object-contain rounded-xl bg-slate-50 p-1 border border-slate-200 shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {product.brand}
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className="text-[10px] text-slate-500 capitalize">
                    {product.categoryId.replace(/_/g, ' ')}
                  </span>
                </div>
                <h2 className="text-sm sm:text-base font-black text-slate-900 truncate max-w-md">
                  {product.name}
                </h2>
                <div className="flex items-center gap-3 text-xs mt-1">
                  <span className="font-mono font-bold text-slate-900">
                    {formatINR(currentPrice)}
                  </span>
                  {product.mrp > currentPrice && (
                    <span className="font-mono text-slate-400 line-through text-[11px]">
                      {formatINR(product.mrp)}
                    </span>
                  )}
                  <span
                    className={`font-bold px-2 py-0.5 rounded-md text-[10px] ${
                      availableStock > 0
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {availableStock > 0 ? `${availableStock} units in stock` : 'Out of stock'}
                  </span>
                </div>
              </div>
            </div>

            {/* Compliance Gauge Card */}
            <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl shrink-0 w-full sm:w-auto text-center sm:text-right">
              <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                Audit Compliance Score
              </div>
              <div className="text-2xl font-black text-slate-900 font-mono">
                {complianceScore}%
              </div>
              <div className="text-[10px] text-emerald-600 font-bold">
                {passedChecksCount} of 4 Pillars Met
              </div>
            </div>
          </div>

          {/* 4-Pillar Quality Certification SOP */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-500" />
                  <span>The 4 Pillars of JE Assured Certification</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Every product carrying the JE Assured badge must strictly adhere to these SOP standards.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {/* Pillar 1 */}
              <label
                className={`flex items-start gap-3.5 p-4 rounded-xl border transition-all cursor-pointer ${
                  checkGenuineOem
                    ? 'bg-emerald-50/60 border-emerald-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checkGenuineOem}
                  onChange={(e) => setCheckGenuineOem(e.target.checked)}
                  className="mt-1 w-4 h-4 text-emerald-600 rounded cursor-pointer"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-slate-900">
                      Pillar 1: 100% Genuine &amp; Direct OEM / Authorized Sourcing
                    </span>
                    <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded">
                      Mandatory
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    Product is procured directly from official brand distributors with authentic GST tax invoice. No refurbished, replica, or grey-market goods allowed.
                  </p>
                </div>
              </label>

              {/* Pillar 2 */}
              <label
                className={`flex items-start gap-3.5 p-4 rounded-xl border transition-all cursor-pointer ${
                  checkFastDispatch
                    ? 'bg-emerald-50/60 border-emerald-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checkFastDispatch}
                  onChange={(e) => setCheckFastDispatch(e.target.checked)}
                  className="mt-1 w-4 h-4 text-emerald-600 rounded cursor-pointer"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-slate-900">
                      Pillar 2: Ready Stock &amp; Under 4-Hour Express Dispatch SLA
                    </span>
                    <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded">
                      Fast Fulfilment
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    Sufficient physical stock is maintained in store (recommended &ge; 5 units). Orders received before 6 PM are handed over to delivery partner or rider within 4 hours.
                  </p>
                </div>
              </label>

              {/* Pillar 3 */}
              <label
                className={`flex items-start gap-3.5 p-4 rounded-xl border transition-all cursor-pointer ${
                  checkDamageFreePackaging
                    ? 'bg-emerald-50/60 border-emerald-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checkDamageFreePackaging}
                  onChange={(e) => setCheckDamageFreePackaging(e.target.checked)}
                  className="mt-1 w-4 h-4 text-emerald-600 rounded cursor-pointer"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-slate-900">
                      Pillar 3: Tamper-Evident Packaging &amp; Pre-Dispatch Check
                    </span>
                    <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded">
                      Quality Seal
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    Item undergoes outer box visual inspection. Packaged with protective cushioning, branded security tape, and waterproof carry sleeve.
                  </p>
                </div>
              </label>

              {/* Pillar 4 */}
              <label
                className={`flex items-start gap-3.5 p-4 rounded-xl border transition-all cursor-pointer ${
                  checkWarrantyReplacement
                    ? 'bg-emerald-50/60 border-emerald-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checkWarrantyReplacement}
                  onChange={(e) => setCheckWarrantyReplacement(e.target.checked)}
                  className="mt-1 w-4 h-4 text-emerald-600 rounded cursor-pointer"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-slate-900">
                      Pillar 4: Valid Manufacturer Warranty &amp; Hassle-Free Replacement
                    </span>
                    <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded">
                      Customer Guarantee
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    Honors official brand service center support across India. Supports seamless 7-day store replacement for any DOA (dead on arrival) or defective unit.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Verification Details Form */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
            <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-slate-600" />
              <span>Audit Verification &amp; Invoicing Records</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Distributor / Brand Vendor Name
                </label>
                <input
                  type="text"
                  value={distributorName}
                  onChange={(e) => setDistributorName(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  placeholder="e.g. Ingram Micro India, Redington"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Purchase Invoice / Batch Ref Number
                </label>
                <input
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  placeholder="e.g. INV-2026-B981"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Store Manager Certification Statement
              </label>
              <textarea
                rows={2}
                value={storeNotes}
                onChange={(e) => setStoreNotes(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                placeholder="Declare serial batch inspection and assurance notes..."
              />
            </div>
          </div>

          {/* Action Footer Buttons */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-amber-500" />
              <span>
                {isCurrentlyAssured
                  ? 'Product is currently certified with JE Assured badge.'
                  : 'Submit to certify and activate the JE Assured badge instantly.'}
              </span>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              {isCurrentlyAssured && (
                <button
                  type="button"
                  onClick={handleRevokeBadge}
                  className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                >
                  Revoke Badge
                </button>
              )}

              <button
                type="button"
                onClick={handleApplyBadge}
                disabled={passedChecksCount < 4}
                className="flex-1 sm:flex-initial px-6 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-slate-950" />
                <span>
                  {isCurrentlyAssured
                    ? 'Re-Confirm & Update JE Assured'
                    : 'Grant & Activate JE Assured Badge'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
