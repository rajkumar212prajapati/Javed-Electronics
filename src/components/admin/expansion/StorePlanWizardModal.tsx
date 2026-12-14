import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import {
  createDefaultResponsibilityMatrix,
  type BusinessResponsibilityMatrix,
  type DarkStoreBusinessModelType,
  type DarkStorePlan,
  type ResponsibilityParty,
} from '../../../types/darkStoreExpansion';
import { sqftToSqm } from '../../../utils/darkStoreMath';

interface StorePlanWizardModalProps {
  initialPlan?: DarkStorePlan | null;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: Partial<DarkStorePlan> & {
    proposedStoreName: string;
    city: string;
    state: string;
    pincode: string;
    proposedTotalAreaSqft: number;
  }) => Promise<void>;
}

const RESPONSIBILITY_FIELDS: Array<{
  key: keyof Pick<
    BusinessResponsibilityMatrix,
    | 'assetOwnership'
    | 'leaseResponsibility'
    | 'setupInvestmentResponsibility'
    | 'openingInventoryFunding'
    | 'manpowerResponsibility'
    | 'dailyOperationsResponsibility'
    | 'technologyResponsibility'
    | 'marketingResponsibility'
    | 'maintenanceResponsibility'
    | 'utilitiesResponsibility'
    | 'revenueCollectionParty'
  >;
  label: string;
}> = [
  { key: 'assetOwnership', label: 'Fixed Asset Ownership' },
  { key: 'leaseResponsibility', label: 'Property Lease & Deposit' },
  { key: 'setupInvestmentResponsibility', label: 'One-Time Setup / CAPEX' },
  { key: 'openingInventoryFunding', label: 'Opening Inventory Funding' },
  { key: 'manpowerResponsibility', label: 'Store Manpower & Payroll' },
  { key: 'dailyOperationsResponsibility', label: 'Daily Operations & Working Capital' },
  { key: 'technologyResponsibility', label: 'WMS / POS Technology' },
  { key: 'marketingResponsibility', label: 'Hyperlocal Marketing' },
  { key: 'maintenanceResponsibility', label: 'Store Maintenance & AMC' },
  { key: 'utilitiesResponsibility', label: 'Utilities (Power / Internet / Water)' },
  { key: 'revenueCollectionParty', label: 'Customer Revenue Collection' },
];

export const StorePlanWizardModal: React.FC<StorePlanWizardModalProps> = ({
  initialPlan,
  submitting,
  onClose,
  onSubmit,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [error, setError] = useState('');

  // Step 1: Store Profile & Location
  const [proposedStoreName, setProposedStoreName] = useState(initialPlan?.proposedStoreName || '');
  const [storeCode, setStoreCode] = useState(initialPlan?.storeCode || '');
  const [city, setCity] = useState(initialPlan?.city || '');
  const [stateName, setStateName] = useState(initialPlan?.state || '');
  const [district, setDistrict] = useState(initialPlan?.district || '');
  const [pincode, setPincode] = useState(initialPlan?.pincode || '');
  const [completeAddress, setCompleteAddress] = useState(initialPlan?.completeAddress || '');
  const [latitude, setLatitude] = useState(initialPlan?.latitude != null ? String(initialPlan.latitude) : '');
  const [longitude, setLongitude] = useState(initialPlan?.longitude != null ? String(initialPlan.longitude) : '');
  const [storeManagerName, setStoreManagerName] = useState(initialPlan?.storeManagerName || '');
  const [proposedOpeningDate, setProposedOpeningDate] = useState(
    initialPlan?.proposedOpeningDate || new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)
  );
  const [storeCategory, setStoreCategory] = useState(initialPlan?.storeCategory || 'electronics_superstore');
  const [operatingHoursOpen, setOperatingHoursOpen] = useState(initialPlan?.operatingHoursOpen || '07:00');
  const [operatingHoursClose, setOperatingHoursClose] = useState(initialPlan?.operatingHoursClose || '23:00');
  const [operatingHoursPerDay, setOperatingHoursPerDay] = useState(initialPlan?.operatingHoursPerDay || 16);
  const [operatingDaysPerWeek, setOperatingDaysPerWeek] = useState(initialPlan?.operatingDaysPerWeek || 7);
  const [numberOfShifts, setNumberOfShifts] = useState(initialPlan?.numberOfShifts || 2);
  const [deliveryServiceRadiusKm, setDeliveryServiceRadiusKm] = useState(initialPlan?.deliveryServiceRadiusKm || 5);
  const [expectedDailyOrders, setExpectedDailyOrders] = useState(initialPlan?.expectedDailyOrders || 0);
  const [expectedMonthlyOrders, setExpectedMonthlyOrders] = useState(initialPlan?.expectedMonthlyOrders || 0);
  const [expectedAov, setExpectedAov] = useState(initialPlan?.expectedAov || 0);
  const [expectedMonthlySales, setExpectedMonthlySales] = useState(initialPlan?.expectedMonthlySales || 0);
  const [proposedTotalAreaSqft, setProposedTotalAreaSqft] = useState(initialPlan?.proposedTotalAreaSqft || 0);
  const [proposedUsableAreaSqft, setProposedUsableAreaSqft] = useState(initialPlan?.proposedUsableAreaSqft || 0);

  // Step 2: Business Ownership & Commercial Matrix
  const [businessModelType, setBusinessModelType] = useState<DarkStoreBusinessModelType>(
    initialPlan?.businessModelType || 'COCO'
  );
  const [customModelLabel, setCustomModelLabel] = useState(initialPlan?.customModelLabel || '');
  const [matrix, setMatrix] = useState<BusinessResponsibilityMatrix>(
    initialPlan?.responsibilityMatrix || createDefaultResponsibilityMatrix('COCO')
  );

  const handleDailyOrdersChange = (daily: number) => {
    const clean = Math.max(0, Math.floor(daily || 0));
    setExpectedDailyOrders(clean);
    const monthly = clean * 30;
    setExpectedMonthlyOrders(monthly);
    setExpectedMonthlySales(Math.round(monthly * expectedAov * 100) / 100);
  };

  const handleAovChange = (aov: number) => {
    const clean = Math.max(0, Number(aov) || 0);
    setExpectedAov(clean);
    setExpectedMonthlySales(Math.round(expectedMonthlyOrders * clean * 100) / 100);
  };

  const handleModelSwitch = (nextModel: DarkStoreBusinessModelType) => {
    setBusinessModelType(nextModel);
    const defaults = createDefaultResponsibilityMatrix(nextModel);
    setMatrix((prev) => ({
      ...defaults,
      royaltyPercentOnSales: nextModel === 'COCO' ? 0 : prev.royaltyPercentOnSales,
      platformTechFeePercent: nextModel === 'COCO' ? 0 : prev.platformTechFeePercent,
      monthlyFixedPlatformFee: nextModel === 'COCO' ? 0 : prev.monthlyFixedPlatformFee,
      franchiseFeeOneTime: nextModel === 'COCO' ? 0 : prev.franchiseFeeOneTime,
      refundableSecurityDeposit: nextModel === 'COCO' ? 0 : prev.refundableSecurityDeposit,
      agreementDurationMonths: prev.agreementDurationMonths || defaults.agreementDurationMonths,
    }));
  };

  const validateStep1 = (): boolean => {
    if (proposedStoreName.trim().length < 3) {
      setError('Proposed store name must be at least 3 characters.');
      return false;
    }
    if (!city.trim() || !stateName.trim() || !pincode.trim()) {
      setError('City, State, and PIN code are required.');
      return false;
    }
    if (proposedTotalAreaSqft <= 0) {
      setError('Proposed total store area (sq.ft) must be greater than zero.');
      return false;
    }
    const usable = proposedUsableAreaSqft > 0 ? proposedUsableAreaSqft : proposedTotalAreaSqft;
    if (usable > proposedTotalAreaSqft) {
      setError('Usable store area cannot exceed total store area.');
      return false;
    }
    setError('');
    return true;
  };

  const handleSave = async () => {
    if (!validateStep1()) {
      setStep(1);
      return;
    }
    const profitSum = Number(matrix.profitSharingCompanyPercent) + Number(matrix.profitSharingFranchiseePercent);
    if (Math.abs(profitSum - 100) > 0.01) {
      setError(`Profit sharing split must total 100% (currently ${profitSum.toFixed(2)}%).`);
      return;
    }
    setError('');
    const usable = proposedUsableAreaSqft > 0 ? proposedUsableAreaSqft : proposedTotalAreaSqft;
    await onSubmit({
      proposedStoreName: proposedStoreName.trim(),
      storeCode: storeCode.trim(),
      city: city.trim(),
      state: stateName.trim(),
      district: district.trim(),
      pincode: pincode.trim(),
      completeAddress: completeAddress.trim(),
      latitude: latitude.trim() ? Number(latitude) : null,
      longitude: longitude.trim() ? Number(longitude) : null,
      storeManagerName: storeManagerName.trim(),
      proposedOpeningDate,
      storeCategory,
      operatingHoursOpen,
      operatingHoursClose,
      operatingHoursPerDay,
      operatingDaysPerWeek,
      numberOfShifts,
      deliveryServiceRadiusKm,
      expectedDailyOrders,
      expectedMonthlyOrders,
      expectedAov,
      expectedMonthlySales,
      proposedTotalAreaSqft,
      proposedUsableAreaSqft: usable,
      businessModelType,
      customModelLabel: customModelLabel.trim(),
      responsibilityMatrix: matrix,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {initialPlan ? `Edit Store Profile — ${initialPlan.planningId}` : 'New Dark Store Expansion Plan'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Step {step} of 2 · {step === 1 ? 'Store Location, Area & Demand Targets' : 'Business Model (COCO / FOFO / FOCO / Custom) & Responsibility Matrix'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-4 text-xs">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`font-semibold ${step === 1 ? 'text-slate-900 underline underline-offset-4' : 'text-slate-500'}`}
          >
            1. Store Information & Targets
          </button>
          <span className="text-slate-300">→</span>
          <button
            type="button"
            onClick={() => {
              if (validateStep1()) setStep(2);
            }}
            className={`font-semibold ${step === 2 ? 'text-slate-900 underline underline-offset-4' : 'text-slate-500'}`}
          >
            2. Business Model & Commercial Terms
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 font-medium">
              {error}
            </div>
          )}

          {step === 1 ? (
            <div className="space-y-5">
              {/* Identity & Location */}
              <div>
                <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider mb-3">
                  Store Identity & Location
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block space-y-1 sm:col-span-2">
                    <span className="text-xs font-medium text-slate-700">Proposed Store Name *</span>
                    <input
                      type="text"
                      value={proposedStoreName}
                      onChange={(e) => setProposedStoreName(e.target.value)}
                      placeholder="e.g. Javed Electronics Dark Store — Thane West"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-slate-500"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Store Code (auto if blank)</span>
                    <input
                      type="text"
                      value={storeCode}
                      onChange={(e) => setStoreCode(e.target.value)}
                      placeholder="DS-THN-01"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md font-mono focus:outline-none focus:border-slate-500"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">City *</span>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Thane"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">State *</span>
                    <input
                      type="text"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="Maharashtra"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">District</span>
                    <input
                      type="text"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      placeholder="Thane"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">PIN Code *</span>
                    <input
                      type="text"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      placeholder="400601"
                      maxLength={6}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Latitude (optional)</span>
                    <input
                      type="number"
                      step="any"
                      value={latitude}
                      onChange={(e) => setLatitude(e.target.value)}
                      placeholder="19.2183"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Longitude (optional)</span>
                    <input
                      type="number"
                      step="any"
                      value={longitude}
                      onChange={(e) => setLongitude(e.target.value)}
                      placeholder="72.9781"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="block space-y-1 sm:col-span-2">
                    <span className="text-xs font-medium text-slate-700">Complete Site Address</span>
                    <input
                      type="text"
                      value={completeAddress}
                      onChange={(e) => setCompleteAddress(e.target.value)}
                      placeholder="Plot / Gala number, street, landmark"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Proposed Store Manager</span>
                    <input
                      type="text"
                      value={storeManagerName}
                      onChange={(e) => setStoreManagerName(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                    />
                  </label>
                </div>
              </div>

              {/* Operations & Area */}
              <div className="border-t border-slate-100 pt-4">
                <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider mb-3">
                  Store Format, Area & Operating Parameters
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Proposed Opening Date</span>
                    <input
                      type="date"
                      value={proposedOpeningDate}
                      onChange={(e) => setProposedOpeningDate(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Store Category</span>
                    <select
                      value={storeCategory}
                      onChange={(e) => setStoreCategory(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white"
                    >
                      <option value="electronics_superstore">Electronics & Gadgets Dark Store</option>
                      <option value="hybrid_quick_commerce">Hybrid Quick Commerce (Electronics + FMCG)</option>
                      <option value="express_micro_pod">Express Micro-Fulfillment Pod</option>
                      <option value="regional_dark_hub">Regional Multi-Category Dark Hub</option>
                      <option value="custom_format">Custom Configurable Format</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Total Store Area (sq.ft) *</span>
                    <input
                      type="number"
                      min={0}
                      value={proposedTotalAreaSqft || ''}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setProposedTotalAreaSqft(val);
                        if (!proposedUsableAreaSqft || proposedUsableAreaSqft > val) {
                          setProposedUsableAreaSqft(val);
                        }
                      }}
                      placeholder="e.g. 2500"
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md font-mono"
                    />
                    <span className="text-[11px] text-slate-500 font-mono">{sqftToSqm(proposedTotalAreaSqft)} sq.m</span>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Usable Area (sq.ft) *</span>
                    <input
                      type="number"
                      min={0}
                      value={proposedUsableAreaSqft || ''}
                      onChange={(e) => setProposedUsableAreaSqft(Math.max(0, Number(e.target.value) || 0))}
                      placeholder="e.g. 2200"
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md font-mono"
                    />
                    <span className="text-[11px] text-slate-500 font-mono">{sqftToSqm(proposedUsableAreaSqft)} sq.m</span>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Open Time</span>
                    <input
                      type="time"
                      value={operatingHoursOpen}
                      onChange={(e) => setOperatingHoursOpen(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Close Time</span>
                    <input
                      type="time"
                      value={operatingHoursClose}
                      onChange={(e) => setOperatingHoursClose(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Hours/Day · Shifts</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        min={1}
                        max={24}
                        value={operatingHoursPerDay}
                        onChange={(e) => setOperatingHoursPerDay(Number(e.target.value) || 16)}
                        title="Operating Hours Per Day"
                        className="w-full px-2 py-2 text-xs border border-slate-200 rounded-md font-mono"
                      />
                      <input
                        type="number"
                        min={1}
                        max={4}
                        value={numberOfShifts}
                        onChange={(e) => setNumberOfShifts(Number(e.target.value) || 2)}
                        title="Number of Operating Shifts"
                        className="w-full px-2 py-2 text-xs border border-slate-200 rounded-md font-mono"
                      />
                    </div>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Days/Week · Radius (km)</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        min={1}
                        max={7}
                        value={operatingDaysPerWeek}
                        onChange={(e) => setOperatingDaysPerWeek(Number(e.target.value) || 7)}
                        title="Operating Days Per Week"
                        className="w-full px-2 py-2 text-xs border border-slate-200 rounded-md font-mono"
                      />
                      <input
                        type="number"
                        min={0.5}
                        step={0.5}
                        value={deliveryServiceRadiusKm}
                        onChange={(e) => setDeliveryServiceRadiusKm(Number(e.target.value) || 5)}
                        title="Delivery Service Radius (km)"
                        className="w-full px-2 py-2 text-xs border border-slate-200 rounded-md font-mono"
                      />
                    </div>
                  </label>
                </div>
              </div>

              {/* Expected Demand & Revenue */}
              <div className="border-t border-slate-100 pt-4">
                <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider mb-3">
                  Expected Order Volume & Sales Assumptions
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Expected Daily Orders</span>
                    <input
                      type="number"
                      min={0}
                      value={expectedDailyOrders || ''}
                      onChange={(e) => handleDailyOrdersChange(Number(e.target.value))}
                      placeholder="e.g. 250"
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Expected Monthly Orders</span>
                    <input
                      type="number"
                      min={0}
                      value={expectedMonthlyOrders || ''}
                      onChange={(e) => {
                        const mo = Math.max(0, Math.floor(Number(e.target.value) || 0));
                        setExpectedMonthlyOrders(mo);
                        setExpectedMonthlySales(Math.round(mo * expectedAov * 100) / 100);
                      }}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Expected AOV (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={expectedAov || ''}
                      onChange={(e) => handleAovChange(Number(e.target.value))}
                      placeholder="e.g. 650"
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Expected Monthly Sales (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={expectedMonthlySales || ''}
                      onChange={(e) => setExpectedMonthlySales(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md font-mono bg-slate-50"
                    />
                  </label>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Ownership Model Selection */}
              <div>
                <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider mb-2.5">
                  Operating & Ownership Model
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {([
                    { id: 'COCO', title: 'COCO', desc: 'Company-Owned, Company-Operated' },
                    { id: 'FOFO', title: 'FOFO', desc: 'Franchise-Owned, Franchise-Operated' },
                    { id: 'FOCO', title: 'FOCO', desc: 'Franchise-Owned, Company-Operated' },
                    { id: 'CUSTOM', title: 'CUSTOM', desc: 'Configurable JV / Hybrid Partnership' },
                  ] as Array<{ id: DarkStoreBusinessModelType; title: string; desc: string }>).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleModelSwitch(opt.id)}
                      className={`p-3 rounded-lg border text-left transition-colors ${
                        businessModelType === opt.id
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.title}</div>
                      <div className={`text-[11px] mt-0.5 ${businessModelType === opt.id ? 'text-slate-300' : 'text-slate-500'}`}>
                        {opt.desc}
                      </div>
                    </button>
                  ))}
                </div>
                {businessModelType === 'CUSTOM' && (
                  <label className="block space-y-1 mt-3">
                    <span className="text-xs font-medium text-slate-700">Custom Partnership Model Name</span>
                    <input
                      type="text"
                      value={customModelLabel}
                      onChange={(e) => setCustomModelLabel(e.target.value)}
                      placeholder="e.g. COFO — Company-Owned Franchise-Operated / 60-40 Revenue Share"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                    />
                  </label>
                )}
              </div>

              {/* Responsibility Matrix */}
              <div className="border-t border-slate-100 pt-4">
                <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider mb-2.5">
                  Configurable Responsibility Matrix (All Fields Editable)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {RESPONSIBILITY_FIELDS.map((field) => (
                    <label key={field.key} className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-600">{field.label}</span>
                      <select
                        value={matrix[field.key]}
                        onChange={(e) =>
                          setMatrix((prev) => ({
                            ...prev,
                            [field.key]: e.target.value as ResponsibilityParty,
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      >
                        <option value="company">Company</option>
                        <option value="franchisee">Franchisee</option>
                        <option value="shared">Shared</option>
                      </select>
                    </label>
                  ))}
                </div>
              </div>

              {/* Commercial Terms */}
              <div className="border-t border-slate-100 pt-4">
                <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider mb-2.5">
                  Commercial & Franchise Terms (Zero Hardcoded Assumptions)
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Company Profit Share (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={matrix.profitSharingCompanyPercent}
                      onChange={(e) => {
                        const c = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                        setMatrix((prev) => ({
                          ...prev,
                          profitSharingCompanyPercent: c,
                          profitSharingFranchiseePercent: Math.round((100 - c) * 100) / 100,
                        }));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Franchisee Profit Share (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={matrix.profitSharingFranchiseePercent}
                      onChange={(e) => {
                        const f = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                        setMatrix((prev) => ({
                          ...prev,
                          profitSharingFranchiseePercent: f,
                          profitSharingCompanyPercent: Math.round((100 - f) * 100) / 100,
                        }));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Royalty on Sales (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step={0.25}
                      value={matrix.royaltyPercentOnSales}
                      onChange={(e) => setMatrix((prev) => ({ ...prev, royaltyPercentOnSales: Number(e.target.value) || 0 }))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Platform / Tech Fee (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step={0.25}
                      value={matrix.platformTechFeePercent}
                      onChange={(e) => setMatrix((prev) => ({ ...prev, platformTechFeePercent: Number(e.target.value) || 0 }))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Fixed Monthly Platform Fee (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={matrix.monthlyFixedPlatformFee}
                      onChange={(e) => setMatrix((prev) => ({ ...prev, monthlyFixedPlatformFee: Number(e.target.value) || 0 }))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">One-Time Franchise Fee (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={matrix.franchiseFeeOneTime}
                      onChange={(e) => setMatrix((prev) => ({ ...prev, franchiseFeeOneTime: Number(e.target.value) || 0 }))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Refundable Security Deposit (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={matrix.refundableSecurityDeposit}
                      onChange={(e) => setMatrix((prev) => ({ ...prev, refundableSecurityDeposit: Number(e.target.value) || 0 }))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Agreement Duration (Months)</span>
                    <input
                      type="number"
                      min={1}
                      max={240}
                      value={matrix.agreementDurationMonths}
                      onChange={(e) => setMatrix((prev) => ({ ...prev, agreementDurationMonths: Number(e.target.value) || 60 }))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                </div>
                <label className="block space-y-1 mt-3">
                  <span className="text-[11px] font-medium text-slate-600">Commercial Notes / Lock-In Clauses</span>
                  <textarea
                    rows={2}
                    value={matrix.customNotes}
                    onChange={(e) => setMatrix((prev) => ({ ...prev, customNotes: e.target.value }))}
                    placeholder="Optional agreement notes, minimum guarantee terms, renewal clauses..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <div>
            {step === 2 && (
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Store Details
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Cancel
            </button>
            {step === 1 ? (
              <button
                type="button"
                onClick={() => {
                  if (validateStep1()) setStep(2);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Next: Business Model
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                {submitting ? 'Saving...' : initialPlan ? 'Update Store Plan' : 'Create Dark Store Plan'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
