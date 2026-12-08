import React from 'react';
import {
  WarrantyPolicyState,
  WarrantyProvidedBy,
  WarrantyClaimType,
  buildWarrantyDescriptionBlock,
} from '../../utils/warrantyPolicy';
import {
  ShieldCheck,
  ShieldOff,
  RotateCcw,
  Ban,
  Home,
  Building2,
  MapPin,
  Phone,
  Lock,
  PackageCheck,
  AlertTriangle,
  FileText,
  Sparkles,
} from 'lucide-react';

interface WarrantyPolicyFormSectionProps {
  value: WarrantyPolicyState;
  onChange: (next: WarrantyPolicyState) => void;
  brandName?: string;
  error?: string | null;
  autoSyncDescription?: boolean;
  onToggleAutoSyncDescription?: (enabled: boolean) => void;
  onSyncNowToDescription?: () => void;
}

const TIME_FRAME_PRESETS = ['3 Months', '6 Months', '1 Year', '18 Months', '2 Years', '3 Years', '5 Years'];

export const WarrantyPolicyFormSection: React.FC<WarrantyPolicyFormSectionProps> = ({
  value,
  onChange,
  brandName,
  error,
  autoSyncDescription = true,
  onToggleAutoSyncDescription,
  onSyncNowToDescription,
}) => {
  const updateField = <K extends keyof WarrantyPolicyState>(
    field: K,
    fieldVal: WarrantyPolicyState[K]
  ) => {
    const next: WarrantyPolicyState = { ...value, [field]: fieldVal };

    // Enforce Open-Box Delivery rule: auto-close return/replacement & force brand-only warranty
    if (field === 'openBoxDeliveryEnabled' && fieldVal === true) {
      next.isReturnable = false;
      next.returnEligibleDays = 0;
      if (next.isWarrantyApplicable) {
        next.warrantyProvidedBy = 'brand';
      }
    }

    if (field === 'isWarrantyApplicable' && fieldVal === true) {
      if (!next.warrantyTimeFrame.trim()) {
        next.warrantyTimeFrame = '1 Year';
      }
      if (next.openBoxDeliveryEnabled) {
        next.warrantyProvidedBy = 'brand';
      } else if (!next.warrantyProvidedBy) {
        next.warrantyProvidedBy = 'brand';
      }
      if (!next.warrantyClaimType) {
        next.warrantyClaimType = 'visit_service_center';
      }
    }

    if (field === 'isReturnable') {
      if (fieldVal === true && !next.openBoxDeliveryEnabled) {
        next.returnEligibleDays = Math.max(1, next.returnEligibleDays || 7);
      } else {
        next.returnEligibleDays = 0;
      }
    }

    onChange(next);
  };

  const descriptionPreview = buildWarrantyDescriptionBlock(value, brandName);

  return (
    <div className="bg-white rounded-2xl border-2 border-indigo-200/80 p-5 shadow-xs space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Warranty, Return Policy &amp; Open-Box Delivery Rules
            </h2>
            <p className="text-[11px] text-slate-500">
              Warranty status, claim method, service center details, and return eligibility automatically appear in the product description.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border ${
              value.isWarrantyApplicable
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-100 text-slate-700 border-slate-300'
            }`}
          >
            {value.isWarrantyApplicable ? 'Warranty' : 'Non-Warranty'}
          </span>
          <span
            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border ${
              value.openBoxDeliveryEnabled
                ? 'bg-amber-50 text-amber-900 border-amber-300'
                : value.isReturnable
                ? 'bg-blue-50 text-blue-800 border-blue-200'
                : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}
          >
            {value.openBoxDeliveryEnabled
              ? 'Open-Box • Return Auto-Closed'
              : value.isReturnable
              ? `Returnable (${value.returnEligibleDays || 7}d)`
              : 'Non-Returnable'}
          </span>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Row 1: Warranty Applicable (Yes / No) + Returnable / Non-Returnable */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Is Warranty Applicable? */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <label className="text-xs font-extrabold text-slate-800 block">
            1. Is Warranty Applicable? <span className="text-rose-600">*</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => updateField('isWarrantyApplicable', true)}
              className={`py-2.5 px-3 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                value.isWarrantyApplicable
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Yes (Warranty)</span>
            </button>
            <button
              type="button"
              onClick={() => updateField('isWarrantyApplicable', false)}
              className={`py-2.5 px-3 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                !value.isWarrantyApplicable
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
              }`}
            >
              <ShieldOff className="w-4 h-4" />
              <span>No (Non-Warranty)</span>
            </button>
          </div>
        </div>

        {/* Returnable vs Non-Returnable */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-extrabold text-slate-800 block">
              2. Product Return Policy <span className="text-rose-600">*</span>
            </label>
            {value.openBoxDeliveryEnabled && (
              <span className="text-[10px] font-bold text-amber-800 flex items-center gap-1">
                <Lock className="w-3 h-3" /> Auto-closed by Open-Box
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={value.openBoxDeliveryEnabled}
              onClick={() => updateField('isReturnable', true)}
              className={`py-2.5 px-3 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                value.openBoxDeliveryEnabled
                  ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                  : value.isReturnable
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs cursor-pointer'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300 cursor-pointer'
              }`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Returnable</span>
            </button>
            <button
              type="button"
              onClick={() => updateField('isReturnable', false)}
              className={`py-2.5 px-3 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                !value.isReturnable || value.openBoxDeliveryEnabled
                  ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-rose-300'
              }`}
            >
              <Ban className="w-4 h-4" />
              <span>Non-Returnable</span>
            </button>
          </div>

          {value.isReturnable && !value.openBoxDeliveryEnabled && (
            <div className="flex items-center gap-2 pt-1">
              <label className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                Return Window (Days):
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={value.returnEligibleDays || 7}
                onChange={(e) =>
                  updateField('returnEligibleDays', Math.max(1, Number(e.target.value) || 7))
                }
                className="w-20 px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Open-Box Delivery Auto-Close Toggle */}
      <div
        className={`p-4 rounded-xl border-2 transition-all ${
          value.openBoxDeliveryEnabled
            ? 'bg-amber-50/90 border-amber-300'
            : 'bg-slate-50 border-slate-200'
        }`}
      >
        <label className="flex items-start justify-between gap-3 cursor-pointer">
          <div className="flex items-start gap-2.5">
            <PackageCheck
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                value.openBoxDeliveryEnabled ? 'text-amber-700' : 'text-slate-500'
              }`}
            />
            <div>
              <div className="text-xs font-extrabold text-slate-900">
                Open-Box Delivery Enabled (Auto-Closes Return &amp; Replacement)
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                When enabled, doorstep Open-Box verification automatically closes post-delivery Return &amp; Replacement. Any warranty claim will be applicable <strong>only by the Brand</strong>.
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={value.openBoxDeliveryEnabled}
            onChange={(e) => updateField('openBoxDeliveryEnabled', e.target.checked)}
            className="w-5 h-5 mt-0.5 rounded border-amber-400 text-amber-600 focus:ring-amber-500 shrink-0 cursor-pointer"
          />
        </label>
      </div>

      {/* Conditional Warranty Fields (Shown & Mandatory when Warranty = YES) */}
      {value.isWarrantyApplicable && (
        <div className="space-y-4 p-4 rounded-2xl bg-emerald-50/40 border border-emerald-200">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-xs font-black text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Mandatory Warranty Details</span>
            </span>
            <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
              All fields below are required for Warranty products
            </span>
          </div>

          {/* Time Frame + Provided By */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* Warranty Time Frame */}
            <div className="space-y-1.5">
              <label className="font-bold text-slate-800 block">
                Warranty Time Frame <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={value.warrantyTimeFrame}
                onChange={(e) => updateField('warrantyTimeFrame', e.target.value)}
                placeholder="e.g., 1 Year, 6 Months, 2 Years"
                required={value.isWarrantyApplicable}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {TIME_FRAME_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updateField('warrantyTimeFrame', preset)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer transition-colors ${
                      value.warrantyTimeFrame.toLowerCase() === preset.toLowerCase()
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-400'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Warranty Provided By (Mandatory; locked to Brand if Open-Box) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-800">
                  Warranty Provided By <span className="text-rose-600">*</span>
                </label>
                {value.openBoxDeliveryEnabled && (
                  <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100 px-2 py-0.5 rounded border border-amber-300 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Locked to Brand Only
                  </span>
                )}
              </div>
              <select
                value={value.openBoxDeliveryEnabled ? 'brand' : value.warrantyProvidedBy}
                disabled={value.openBoxDeliveryEnabled}
                onChange={(e) =>
                  updateField('warrantyProvidedBy', e.target.value as WarrantyProvidedBy)
                }
                required={value.isWarrantyApplicable}
                className={`w-full px-3 py-2 border rounded-xl font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                  value.openBoxDeliveryEnabled
                    ? 'bg-amber-50 border-amber-300 text-amber-950 cursor-not-allowed'
                    : 'bg-white border-slate-300 text-slate-900 cursor-pointer'
                }`}
              >
                <option value="brand">Brand / Manufacturer Official Warranty</option>
                <option value="seller">Seller Warranty</option>
                <option value="store">Store Warranty</option>
                <option value="third_party">Third-Party Authorized Warranty</option>
              </select>

              <input
                type="text"
                value={value.warrantyProviderName}
                onChange={(e) => updateField('warrantyProviderName', e.target.value)}
                placeholder={
                  brandName
                    ? `Provider / Brand name (e.g., ${brandName} India)`
                    : 'Provider / Brand name (e.g., Samsung India, boAt)'
                }
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Warranty Claim Type: Home Service vs Visit to Service Center */}
          <div className="space-y-2 text-xs">
            <label className="font-bold text-slate-800 block">
              Warranty Claim Type <span className="text-rose-600">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  {
                    id: 'home_service' as WarrantyClaimType,
                    title: 'Home Service',
                    subtitle: 'Brand / technician visits customer doorstep for repair or inspection',
                    icon: Home,
                  },
                  {
                    id: 'visit_service_center' as WarrantyClaimType,
                    title: 'Visit to Service Center',
                    subtitle: 'Customer carries product & GST invoice to authorized service center',
                    icon: Building2,
                  },
                ] as const
              ).map((option) => {
                const IconComp = option.icon;
                const active = value.warrantyClaimType === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => updateField('warrantyClaimType', option.id)}
                    className={`p-3 rounded-xl border-2 text-left flex items-start gap-3 cursor-pointer transition-all ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-white text-slate-800 border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    <div
                      className={`p-2 rounded-lg shrink-0 ${
                        active ? 'bg-white/20 text-white' : 'bg-indigo-50 text-indigo-600'
                      }`}
                    >
                      <IconComp className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-extrabold text-xs">{option.title}</div>
                      <p
                        className={`text-[11px] mt-0.5 leading-snug ${
                          active ? 'text-indigo-100' : 'text-slate-500'
                        }`}
                      >
                        {option.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Service Center Address & Contact Info (Required) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="font-bold text-slate-800 flex items-center gap-1 mb-1">
                <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                <span>
                  Service Center Address <span className="text-rose-600">*</span>
                </span>
              </label>
              <textarea
                rows={2}
                value={value.serviceCenterAddress}
                onChange={(e) => updateField('serviceCenterAddress', e.target.value)}
                placeholder="Enter authorized service center address, city, pincode (or Pan-India nearest center info)"
                className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="font-bold text-slate-800 flex items-center gap-1 mb-1">
                <Phone className="w-3.5 h-3.5 text-emerald-700" />
                <span>
                  Service Center Contact Info <span className="text-rose-600">*</span>
                </span>
              </label>
              <textarea
                rows={2}
                value={value.serviceCenterContact}
                onChange={(e) => updateField('serviceCenterContact', e.target.value)}
                placeholder="Toll-free phone, WhatsApp support, or support email (e.g., 1800-123-4567 / support@brand.in)"
                className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                At least Service Center Address or Contact Info is mandatory when warranty applies.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Live Preview of Warranty Details Included in Product Description */}
      <div className="p-3.5 rounded-xl bg-slate-900 text-slate-100 space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
            <FileText className="w-3.5 h-3.5" />
            <span>Warranty Details Auto-Included in Product Description</span>
          </div>

          <div className="flex items-center gap-2">
            {onToggleAutoSyncDescription && (
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSyncDescription}
                  onChange={(e) => onToggleAutoSyncDescription(e.target.checked)}
                  className="rounded border-slate-500 text-emerald-500 focus:ring-emerald-400"
                />
                <span>Auto-sync to Description</span>
              </label>
            )}
            {onSyncNowToDescription && (
              <button
                type="button"
                onClick={onSyncNowToDescription}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Sparkles className="w-3 h-3" />
                <span>Sync to Description Now</span>
              </button>
            )}
          </div>
        </div>

        <pre className="text-[11px] font-mono text-slate-200 whitespace-pre-wrap leading-relaxed bg-slate-950/70 p-3 rounded-lg border border-slate-700/80">
          {descriptionPreview}
        </pre>
      </div>
    </div>
  );
};
