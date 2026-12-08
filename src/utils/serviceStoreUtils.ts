import {
  ServiceCategoryItem,
  ServiceListing,
  ServiceRequest,
  ServiceRequestStatus,
} from '../types/serviceStore';
import { getTrustedNowMs, MAX_SERVICE_WARRANTY_REOPENS } from './fraudGuards';

export const DEFAULT_SERVICE_TERMS = `1. Basic Inspection / Visit Charge is payable for technician visit & fault diagnosis.
2. If you approve the post-inspection quotation, repair labor & spare parts will be billed strictly as per the accepted quotation.
3. Spare parts replaced during servicing are covered under the Service Warranty duration stated in the quotation (if applicable).
4. Warranty reopen is valid ONLY within the active service warranty timeframe for the same diagnosed issue.
5. Physical damage, liquid damage, voltage surges, or third-party tampering voids service warranty.`;

export const DEFAULT_SERVICE_CATEGORIES: ServiceCategoryItem[] = [
  {
    id: 'srv_cat_ac',
    name: 'AC & Cooling Appliances',
    description: 'Split AC, Window AC, Refrigerator & Cooler servicing, gas refilling and installation',
    adminCommissionPercent: 12,
    adminFixedFee: 0,
    subCategories: [
      { id: 'srv_sub_ac_repair', name: 'AC Repair & Cooling Check', defaultBasicCharge: 249 },
      { id: 'srv_sub_ac_gas', name: 'AC Gas Refill & Leak Fix', defaultBasicCharge: 299 },
      { id: 'srv_sub_ac_service', name: 'Jet Pump Foam AC Servicing', defaultBasicCharge: 199 },
      { id: 'srv_sub_ac_install', name: 'AC Installation / Uninstallation', defaultBasicCharge: 299 },
      { id: 'srv_sub_fridge_repair', name: 'Refrigerator Repair & Thermostat', defaultBasicCharge: 199 },
    ],
  },
  {
    id: 'srv_cat_mobile',
    name: 'Smartphones & Tablets',
    description: 'Doorstep screen replacement, battery swap, charging port & speaker repair',
    adminCommissionPercent: 10,
    adminFixedFee: 0,
    subCategories: [
      { id: 'srv_sub_mobile_screen', name: 'Display / Touch Glass Replacement', defaultBasicCharge: 149 },
      { id: 'srv_sub_mobile_battery', name: 'Battery Replacement & Calibration', defaultBasicCharge: 149 },
      { id: 'srv_sub_mobile_charging', name: 'Charging Port / IC Repair', defaultBasicCharge: 149 },
      { id: 'srv_sub_mobile_software', name: 'Software Diagnostics & Data Recovery', defaultBasicCharge: 199 },
    ],
  },
  {
    id: 'srv_cat_tv',
    name: 'Smart TV & Home Audio',
    description: 'LED/QLED TV wall mounting, backlight repair, motherboard & soundbar servicing',
    adminCommissionPercent: 12,
    adminFixedFee: 0,
    subCategories: [
      { id: 'srv_sub_tv_repair', name: 'LED / Smart TV Display & Backlight Repair', defaultBasicCharge: 249 },
      { id: 'srv_sub_tv_mount', name: 'TV Wall Mount Installation', defaultBasicCharge: 199 },
      { id: 'srv_sub_audio_repair', name: 'Soundbar / Home Theater Repair', defaultBasicCharge: 199 },
    ],
  },
  {
    id: 'srv_cat_appliances',
    name: 'Washing Machine & Kitchen Appliances',
    description: 'Front/Top load washing machines, microwaves, RO water purifiers & induction cooktops',
    adminCommissionPercent: 10,
    adminFixedFee: 0,
    subCategories: [
      { id: 'srv_sub_wm_repair', name: 'Washing Machine Drum / Motor Repair', defaultBasicCharge: 199 },
      { id: 'srv_sub_microwave', name: 'Microwave Oven Magnetron / Heating Fix', defaultBasicCharge: 199 },
      { id: 'srv_sub_ro_service', name: 'RO Water Purifier Filter & Membrane Service', defaultBasicCharge: 149 },
      { id: 'srv_sub_mixer_iron', name: 'Small Appliances (Mixer / Kettle / Induction)', defaultBasicCharge: 129 },
    ],
  },
  {
    id: 'srv_cat_laptop',
    name: 'Laptops & Computers',
    description: 'SSD/RAM upgrades, screen & keyboard replacement, thermal pasting & OS setup',
    adminCommissionPercent: 12,
    adminFixedFee: 0,
    subCategories: [
      { id: 'srv_sub_laptop_repair', name: 'Laptop Motherboard / Power Repair', defaultBasicCharge: 249 },
      { id: 'srv_sub_laptop_upgrade', name: 'SSD / RAM Upgrade & Speed Tune-up', defaultBasicCharge: 199 },
      { id: 'srv_sub_printer_repair', name: 'Printer & Scanner Maintenance', defaultBasicCharge: 199 },
    ],
  },
  {
    id: 'srv_cat_electrical',
    name: 'Electrical, Inverter & CCTV',
    description: 'Home inverter battery setup, stabilizer repair, smart switches & CCTV installation',
    adminCommissionPercent: 15,
    adminFixedFee: 0,
    subCategories: [
      { id: 'srv_sub_inverter', name: 'Inverter & Battery Setup / Repair', defaultBasicCharge: 199 },
      { id: 'srv_sub_cctv', name: 'CCTV Camera Installation & DVR Setup', defaultBasicCharge: 299 },
      { id: 'srv_sub_wiring', name: 'Switchboard, Fan & Home Electrical Repair', defaultBasicCharge: 149 },
    ],
  },
];

export interface ServiceCommissionCalculation {
  commissionPercent: number;
  fixedFee: number;
  commissionAmount: number;
  providerNetPayout: number;
}

export function resolveServiceCategoryCommission(
  categories: ServiceCategoryItem[],
  categoryId: string,
  subCategoryId: string | undefined,
  grossAmount: number
): ServiceCommissionCalculation {
  const cat = categories.find((c) => c.id === categoryId);
  const sub = subCategoryId
    ? cat?.subCategories.find((s) => s.id === subCategoryId)
    : undefined;
  const commissionPercent = Math.max(
    0,
    Math.min(
      100,
      Number(
        sub?.adminCommissionPercent !== undefined
          ? sub.adminCommissionPercent
          : cat?.adminCommissionPercent ?? 10
      ) || 0
    )
  );
  const fixedFee = Math.max(0, Number(cat?.adminFixedFee) || 0);
  const safeGross = Math.max(0, Number(grossAmount) || 0);
  const commissionAmount = Math.min(
    safeGross,
    Math.round((safeGross * commissionPercent) / 100) + fixedFee
  );
  const providerNetPayout = Math.max(0, safeGross - commissionAmount);

  return {
    commissionPercent,
    fixedFee,
    commissionAmount,
    providerNetPayout,
  };
}

export const INITIAL_SERVICE_LISTINGS: ServiceListing[] = [
  {
    id: 'srv_list_ac_repair',
    providerId: 'acc_admin',
    providerName: 'Javed Electronics Official Service Center',
    providerPhone: '+91 98390 12345',
    outletId: 'outlet_hazratganj',
    outletName: 'Nalasopara & Lucknow Flagship Service Hub',
    categoryId: 'srv_cat_ac',
    categoryName: 'AC & Cooling Appliances',
    subCategoryId: 'srv_sub_ac_repair',
    subCategoryName: 'AC Repair & Cooling Check',
    title: 'Split & Window AC Complete Cooling Diagnosis & Repair',
    description:
      'Certified HVAC technicians inspect compressor, PCB, capacitor, drainage, and refrigerant pressure at your doorstep with genuine OEM spare parts.',
    basicCharge: 249,
    warrantyDays: 90,
    termsAndConditions: DEFAULT_SERVICE_TERMS,
    serviceArea: 'Nalasopara, Vasai, Virar, Mumbai MMR & Lucknow',
    estimatedVisitTime: 'Within 2–4 Hours',
    isActive: true,
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-01T09:00:00.000Z',
  },
  {
    id: 'srv_list_mobile_screen',
    providerId: 'acc_admin',
    providerName: 'Javed Electronics Official Service Center',
    providerPhone: '+91 98390 12345',
    outletId: 'outlet_hazratganj',
    outletName: 'Nalasopara & Lucknow Flagship Service Hub',
    categoryId: 'srv_cat_mobile',
    categoryName: 'Smartphones & Tablets',
    subCategoryId: 'srv_sub_mobile_screen',
    subCategoryName: 'Display / Touch Glass Replacement',
    title: 'Express Doorstep Smartphone Display & Touch Repair',
    description:
      'Original-grade AMOLED/LCD display assembly replacement for Samsung, Xiaomi, OnePlus, Realme, Vivo & iPhone with dust-free seal test.',
    basicCharge: 149,
    warrantyDays: 60,
    termsAndConditions: DEFAULT_SERVICE_TERMS,
    serviceArea: 'Nalasopara, Vasai, Virar & Lucknow',
    estimatedVisitTime: 'Within 90 Minutes',
    isActive: true,
    createdAt: '2026-11-02T10:00:00.000Z',
    updatedAt: '2026-11-02T10:00:00.000Z',
  },
  {
    id: 'srv_list_tv_repair',
    providerId: 'acc_mgr_gomtinagar',
    providerName: 'Gomti Nagar Tech Care & Repair Partner',
    providerPhone: '+91 98390 22222',
    outletId: 'outlet_gomtinagar',
    outletName: 'Gomti Nagar Tech Hub',
    categoryId: 'srv_cat_tv',
    categoryName: 'Smart TV & Home Audio',
    subCategoryId: 'srv_sub_tv_repair',
    subCategoryName: 'LED / Smart TV Display & Backlight Repair',
    title: 'Smart LED / 4K TV Backlight, Power Board & Sound Repair',
    description:
      'Specialist diagnosis for no-display, flickering backlight, Wi-Fi board, HDMI port, and speaker distortion issues across all TV sizes (32" to 75").',
    basicCharge: 249,
    warrantyDays: 90,
    termsAndConditions: DEFAULT_SERVICE_TERMS,
    serviceArea: 'Lucknow & Mumbai MMR',
    estimatedVisitTime: 'Same Day Visit',
    isActive: true,
    createdAt: '2026-11-03T11:00:00.000Z',
    updatedAt: '2026-11-03T11:00:00.000Z',
  },
  {
    id: 'srv_list_wm_repair',
    providerId: 'acc_mgr_gomtinagar',
    providerName: 'Gomti Nagar Tech Care & Repair Partner',
    providerPhone: '+91 98390 22222',
    outletId: 'outlet_gomtinagar',
    outletName: 'Gomti Nagar Tech Hub',
    categoryId: 'srv_cat_appliances',
    categoryName: 'Washing Machine & Kitchen Appliances',
    subCategoryId: 'srv_sub_wm_repair',
    subCategoryName: 'Washing Machine Drum / Motor Repair',
    title: 'Front & Top Load Washing Machine Repair & Descaling',
    description:
      'Fixes spin errors, drain pump blockage, inlet valve faults, drum noise, and PCB error codes for LG, Samsung, Bosch, IFB & Whirlpool.',
    basicCharge: 199,
    warrantyDays: 60,
    termsAndConditions: DEFAULT_SERVICE_TERMS,
    serviceArea: 'All Serviceable Store Zones',
    estimatedVisitTime: 'Within 3 Hours',
    isActive: true,
    createdAt: '2026-11-04T12:00:00.000Z',
    updatedAt: '2026-11-04T12:00:00.000Z',
  },
  {
    id: 'srv_list_ro_service',
    providerId: 'acc_admin',
    providerName: 'Javed Electronics Official Service Center',
    providerPhone: '+91 98390 12345',
    outletId: 'outlet_hazratganj',
    outletName: 'Nalasopara & Lucknow Flagship Service Hub',
    categoryId: 'srv_cat_appliances',
    categoryName: 'Washing Machine & Kitchen Appliances',
    subCategoryId: 'srv_sub_ro_service',
    subCategoryName: 'RO Water Purifier Filter & Membrane Service',
    title: 'RO + UV Water Purifier TDS Check & Filter Replacement',
    description:
      'Complete sediment, carbon, membrane & UV lamp inspection with live digital TDS water purity check.',
    basicCharge: 149,
    warrantyDays: 30,
    termsAndConditions: DEFAULT_SERVICE_TERMS,
    serviceArea: 'Nalasopara, Vasai, Virar & Lucknow',
    estimatedVisitTime: 'Within 2 Hours',
    isActive: true,
    createdAt: '2026-11-05T08:30:00.000Z',
    updatedAt: '2026-11-05T08:30:00.000Z',
  },
  {
    id: 'srv_list_laptop_repair',
    providerId: 'acc_admin',
    providerName: 'Javed Electronics Official Service Center',
    providerPhone: '+91 98390 12345',
    outletId: 'outlet_hazratganj',
    outletName: 'Nalasopara & Lucknow Flagship Service Hub',
    categoryId: 'srv_cat_laptop',
    categoryName: 'Laptops & Computers',
    subCategoryId: 'srv_sub_laptop_repair',
    subCategoryName: 'Laptop Motherboard / Power Repair',
    title: 'Laptop No-Power, Hinge, Keyboard & Cooling Fan Service',
    description:
      'Chip-level diagnostics, thermal paste overhaul, battery & keyboard swap for HP, Dell, Lenovo, Asus, Acer & MacBook.',
    basicCharge: 249,
    warrantyDays: 90,
    termsAndConditions: DEFAULT_SERVICE_TERMS,
    serviceArea: 'All Serviceable Store Zones',
    estimatedVisitTime: 'Same Day Visit',
    isActive: true,
    createdAt: '2026-11-06T09:15:00.000Z',
    updatedAt: '2026-11-06T09:15:00.000Z',
  },
];

export function buildInitialServiceRequests(): ServiceRequest[] {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const closedActiveWarrantyAt = new Date(now - 5 * dayMs).toISOString();
  const activeWarrantyExpiry = new Date(now + 85 * dayMs).toISOString();
  const closedExpiredAt = new Date(now - 45 * dayMs).toISOString();
  const expiredWarrantyAt = new Date(now - 15 * dayMs).toISOString();

  return [
    {
      id: 'SRV-2026-1001',
      serviceListingId: 'srv_list_ac_repair',
      serviceTitle: 'Split & Window AC Complete Cooling Diagnosis & Repair',
      categoryId: 'srv_cat_ac',
      categoryName: 'AC & Cooling Appliances',
      subCategoryId: 'srv_sub_ac_repair',
      subCategoryName: 'AC Repair & Cooling Check',
      productName: 'LG 1.5 Ton Dual Inverter Split AC',
      issueDescription: 'Indoor unit turns on but cooling is weak after 20 minutes and shows CH-38 alert.',
      basicCharge: 249,
      termsAccepted: true,
      termsAcceptedAt: new Date(now - 6 * dayMs).toISOString(),
      termsTextSnapshot: DEFAULT_SERVICE_TERMS,
      customerId: 'user_cust_1',
      customerName: 'Aarav Sharma',
      customerPhone: '+91 98390 11223',
      customerEmail: 'aarav.sharma@example.com',
      customerAddress: 'Flat 402, Sai Dham Apt, Vijaynagar, Nalasopara East',
      customerPincode: '401209',
      providerId: 'acc_admin',
      providerName: 'Javed Electronics Official Service Center',
      providerPhone: '+91 98390 12345',
      outletId: 'outlet_hazratganj',
      status: 'closed',
      quotation: {
        items: [
          { id: 'qi_1', label: 'Capacitor & Flare Nut Replacement', amount: 650, type: 'part' },
          { id: 'qi_2', label: 'R32 Refrigerant Top-Up & Pressure Test', amount: 1150, type: 'labor' },
        ],
        basicChargeAdjusted: true,
        totalAmount: 1800,
        warrantyDays: 90,
        notes: 'Includes 90-day leak & cooling warranty on repaired joint and replaced capacitor.',
        createdAt: new Date(now - 5.5 * dayMs).toISOString(),
        createdBy: 'Javed Electronics Official Service Center',
        acceptedAt: new Date(now - 5.4 * dayMs).toISOString(),
      },
      payment: {
        amount: 1800,
        method: 'upi',
        referenceId: 'UTR432198765432',
        paidByCustomerAt: new Date(now - 5.1 * dayMs).toISOString(),
        collectedByProviderAt: closedActiveWarrantyAt,
        collectedByName: 'Javed Electronics Official Service Center',
      },
      warrantyDays: 90,
      closedAt: closedActiveWarrantyAt,
      warrantyExpiresAt: activeWarrantyExpiry,
      reopenCount: 0,
      reopenHistory: [],
      timeline: [
        {
          id: 'tl_1',
          status: 'submitted',
          title: 'Service Request Submitted',
          note: 'Basic visit charge ₹249 and Terms & Conditions accepted.',
          actorName: 'Aarav Sharma',
          actorRole: 'Customer',
          timestamp: new Date(now - 6 * dayMs).toISOString(),
        },
        {
          id: 'tl_2',
          status: 'accepted',
          title: 'Request Accepted by Service Provider',
          note: 'Technician scheduled doorstep visit.',
          actorName: 'Javed Electronics Official Service Center',
          actorRole: 'Service Provider',
          timestamp: new Date(now - 5.8 * dayMs).toISOString(),
        },
        {
          id: 'tl_3',
          status: 'quotation_sent',
          title: 'Quotation Created (₹1,800 · 90 Days Warranty)',
          note: 'Includes R32 top-up and flare nut replacement.',
          actorName: 'Javed Electronics Official Service Center',
          actorRole: 'Service Provider',
          timestamp: new Date(now - 5.5 * dayMs).toISOString(),
        },
        {
          id: 'tl_4',
          status: 'quotation_accepted',
          title: 'Customer Accepted Quotation',
          actorName: 'Aarav Sharma',
          actorRole: 'Customer',
          timestamp: new Date(now - 5.4 * dayMs).toISOString(),
        },
        {
          id: 'tl_5',
          status: 'service_completed',
          title: 'Service Marked Completed',
          note: 'Cooling tested at 17°C vent output.',
          actorName: 'Javed Electronics Official Service Center',
          actorRole: 'Service Provider',
          timestamp: new Date(now - 5.2 * dayMs).toISOString(),
        },
        {
          id: 'tl_6',
          status: 'closed',
          title: 'Payment Collected & Request Closed',
          note: '₹1,800 collected via UPI. 90-day service warranty activated.',
          actorName: 'Javed Electronics Official Service Center',
          actorRole: 'Service Provider',
          timestamp: closedActiveWarrantyAt,
        },
      ],
      createdAt: new Date(now - 6 * dayMs).toISOString(),
      updatedAt: closedActiveWarrantyAt,
    },
    {
      id: 'SRV-2026-1002',
      serviceListingId: 'srv_list_ro_service',
      serviceTitle: 'RO + UV Water Purifier TDS Check & Filter Replacement',
      categoryId: 'srv_cat_appliances',
      categoryName: 'Washing Machine & Kitchen Appliances',
      subCategoryId: 'srv_sub_ro_service',
      subCategoryName: 'RO Water Purifier Filter & Membrane Service',
      productName: 'Kent Grand Plus RO Purifier',
      issueDescription: 'Water flow very slow and sediment filter needs replacement.',
      basicCharge: 149,
      termsAccepted: true,
      termsAcceptedAt: new Date(now - 46 * dayMs).toISOString(),
      termsTextSnapshot: DEFAULT_SERVICE_TERMS,
      customerId: 'user_cust_1',
      customerName: 'Aarav Sharma',
      customerPhone: '+91 98390 11223',
      customerEmail: 'aarav.sharma@example.com',
      customerAddress: 'Flat 402, Sai Dham Apt, Vijaynagar, Nalasopara East',
      customerPincode: '401209',
      providerId: 'acc_admin',
      providerName: 'Javed Electronics Official Service Center',
      providerPhone: '+91 98390 12345',
      outletId: 'outlet_hazratganj',
      status: 'permanently_closed',
      quotation: {
        items: [
          { id: 'qi_ro_1', label: 'Sediment + Carbon Inline Filter Set', amount: 850, type: 'part' },
          { id: 'qi_ro_2', label: 'Service & TDS Calibration', amount: 250, type: 'labor' },
        ],
        basicChargeAdjusted: true,
        totalAmount: 1100,
        warrantyDays: 30,
        notes: '30-day warranty on filter seals and flow.',
        createdAt: new Date(now - 45.5 * dayMs).toISOString(),
        createdBy: 'Javed Electronics Official Service Center',
        acceptedAt: new Date(now - 45.4 * dayMs).toISOString(),
      },
      payment: {
        amount: 1100,
        method: 'cash',
        paidByCustomerAt: closedExpiredAt,
        collectedByProviderAt: closedExpiredAt,
        collectedByName: 'Javed Electronics Official Service Center',
      },
      warrantyDays: 30,
      closedAt: closedExpiredAt,
      warrantyExpiresAt: expiredWarrantyAt,
      reopenCount: 0,
      reopenHistory: [],
      timeline: [
        {
          id: 'tl_ro_1',
          status: 'closed',
          title: 'Payment Collected & Request Closed',
          note: '₹1,100 collected in Cash. 30-day service warranty started.',
          actorName: 'Javed Electronics Official Service Center',
          actorRole: 'Service Provider',
          timestamp: closedExpiredAt,
        },
        {
          id: 'tl_ro_2',
          status: 'permanently_closed',
          title: 'Warranty Expired — Permanently Closed',
          note: '30-day service warranty timeframe expired; request locked permanently.',
          actorName: 'System Warranty Engine',
          actorRole: 'System',
          timestamp: expiredWarrantyAt,
        },
      ],
      createdAt: new Date(now - 46 * dayMs).toISOString(),
      updatedAt: expiredWarrantyAt,
    },
  ];
}

export function resolveEffectiveServiceStatus(
  req: ServiceRequest,
  nowMs: number = getTrustedNowMs()
): ServiceRequestStatus {
  if (req.status === 'permanently_closed') {
    return 'permanently_closed';
  }
  if (req.status === 'closed') {
    if (!req.warrantyDays || req.warrantyDays <= 0) {
      return 'permanently_closed';
    }
    if (req.warrantyExpiresAt) {
      const expMs = new Date(req.warrantyExpiresAt).getTime();
      if (Number.isFinite(expMs) && nowMs > expMs) {
        return 'permanently_closed';
      }
    }
  }
  return req.status;
}

export interface ServiceWarrantyEvaluation {
  hasWarranty: boolean;
  isActive: boolean;
  isExpired: boolean;
  daysRemaining: number;
  expiresAtLabel: string | null;
  canReopen: boolean;
  reason: string;
}

export function evaluateServiceWarranty(
  req: ServiceRequest,
  nowMs: number = getTrustedNowMs()
): ServiceWarrantyEvaluation {
  const effectiveStatus = resolveEffectiveServiceStatus(req, nowMs);
  const warrantyDays = Number(req.warrantyDays) || 0;

  if (warrantyDays <= 0) {
    return {
      hasWarranty: false,
      isActive: false,
      isExpired: true,
      daysRemaining: 0,
      expiresAtLabel: null,
      canReopen: false,
      reason: 'No service warranty included on this request (Permanently Closed).',
    };
  }

  if (!req.warrantyExpiresAt) {
    return {
      hasWarranty: true,
      isActive: false,
      isExpired: false,
      daysRemaining: warrantyDays,
      expiresAtLabel: null,
      canReopen: false,
      reason: `${warrantyDays}-day service warranty starts once service is closed.`,
    };
  }

  const expDate = new Date(req.warrantyExpiresAt);
  const expMs = expDate.getTime();
  const expiresAtLabel = expDate.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  if (nowMs > expMs || effectiveStatus === 'permanently_closed') {
    return {
      hasWarranty: true,
      isActive: false,
      isExpired: true,
      daysRemaining: 0,
      expiresAtLabel,
      canReopen: false,
      reason: `Service warranty expired on ${expiresAtLabel}. Request is permanently closed.`,
    };
  }

  const daysRemaining = Math.max(1, Math.ceil((expMs - nowMs) / (24 * 60 * 60 * 1000)));
  const reopenCount = req.reopenCount || 0;
  const hitReopenCap = reopenCount >= MAX_SERVICE_WARRANTY_REOPENS;
  const canReopen = effectiveStatus === 'closed' && !hitReopenCap;

  return {
    hasWarranty: true,
    isActive: true,
    isExpired: false,
    daysRemaining,
    expiresAtLabel,
    canReopen,
    reason: hitReopenCap
      ? `Maximum warranty reopen limit (${MAX_SERVICE_WARRANTY_REOPENS} times) reached for this ticket. Contact support for further assistance.`
      : canReopen
      ? `Warranty active (${daysRemaining} day${daysRemaining === 1 ? '' : 's'} left until ${expiresAtLabel}; ${
          MAX_SERVICE_WARRANTY_REOPENS - reopenCount
        } reopen${MAX_SERVICE_WARRANTY_REOPENS - reopenCount === 1 ? '' : 's'} remaining).`
      : `Covered under ${warrantyDays}-day service warranty until ${expiresAtLabel}.`,
  };
}

export const SERVICE_STATUS_META: Record<
  ServiceRequestStatus,
  { label: string; badgeClass: string; stepIndex: number }
> = {
  submitted: {
    label: 'Submitted · Awaiting Acceptance',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    stepIndex: 0,
  },
  accepted: {
    label: 'Accepted · Technician Assigned',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
    stepIndex: 1,
  },
  rejected: {
    label: 'Rejected by Service Provider',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    stepIndex: 0,
  },
  quotation_sent: {
    label: 'Quotation Sent · Awaiting Your Approval',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
    stepIndex: 2,
  },
  quotation_accepted: {
    label: 'Quotation Approved · Servicing in Progress',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    stepIndex: 3,
  },
  service_completed: {
    label: 'Service Completed · Payment Due',
    badgeClass: 'bg-teal-100 text-teal-800 border-teal-200',
    stepIndex: 4,
  },
  customer_paid: {
    label: 'Payment Sent · Awaiting Provider Collection',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    stepIndex: 5,
  },
  closed: {
    label: 'Closed · Warranty Active',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    stepIndex: 6,
  },
  reopened: {
    label: 'Reopened Under Warranty',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
    stepIndex: 3,
  },
  permanently_closed: {
    label: 'Permanently Closed',
    badgeClass: 'bg-slate-200 text-slate-700 border-slate-300',
    stepIndex: 6,
  },
};
