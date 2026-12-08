export const LEGAL_POLICY_VERSION = '2.0 (CPA 2019 · E-Commerce Rules 2020 · DPDP Act 2023)';
export const LEGAL_EFFECTIVE_DATE = 'November 2026';

export interface StatutoryEntityDisclosure {
  legalEntityName: string;
  registeredAddress: string;
  cityStatePincode: string;
  grievanceOfficerName: string;
  grievanceOfficerDesignation: string;
  grievanceOfficerEmail: string;
  grievanceOfficerPhone: string;
  grievanceWorkingHours: string;
  acknowledgmentSlaHours: number;
  resolutionSlaDays: number;
  nchHelplineNumber: string;
  nchPortalUrl: string;
  sameDayDispatchCutoff: string;
}

export const STATUTORY_DISCLOSURE: StatutoryEntityDisclosure = {
  legalEntityName: 'Javed Electronics Retail & Authorized Services',
  registeredAddress: 'Shop 09, Sai Dham Apartment, Vijaynagar, Nalasopara East',
  cityStatePincode: 'Palghar, Mumbai MMR, Maharashtra - 401209, India',
  grievanceOfficerName: 'Javed Ahmed (Designated Grievance & Nodal Officer)',
  grievanceOfficerDesignation: 'Grievance Redressal Officer (Consumer Protection E-Commerce Rules, 2020)',
  grievanceOfficerEmail: 'grievance@javedelectronics.in',
  grievanceOfficerPhone: '+91 98390 12345',
  grievanceWorkingHours: 'Monday to Saturday, 10:00 AM – 6:30 PM IST (Excluding Public Holidays)',
  acknowledgmentSlaHours: 48,
  resolutionSlaDays: 30,
  nchHelplineNumber: '1915 / 1800-11-4000',
  nchPortalUrl: 'https://consumerhelpline.gov.in',
  sameDayDispatchCutoff: '5:00 PM',
};

export interface ConsumerGrievanceTicket {
  id: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  orderOrServiceRef?: string;
  category:
    | 'defective_or_spurious_product'
    | 'refund_or_cancellation_delay'
    | 'delivery_or_open_box_dispute'
    | 'service_warranty_dispute'
    | 'privacy_or_dpdp_data_request'
    | 'seller_or_pricing_complaint';
  description: string;
  status: 'acknowledged' | 'under_review' | 'resolved';
  createdAt: string;
  acknowledgeBy: string;
  resolveBy: string;
}

export interface PrivacyConsentPreferences {
  essentialOrderProcessing: true; // Always required for GST billing & fulfillment
  marketingWhatsAppAndSms: boolean; // Must default to false (opt-in only)
  analyticsAndPersonalization: boolean; // Must default to false (opt-in only)
  policyVersionAccepted: string;
  updatedAt: string;
}

export interface AccountDeletionRequestRecord {
  id: string;
  userId: string;
  userName: string;
  userPhone: string;
  userEmail?: string;
  reason: string;
  status: 'scheduled_for_erasure';
  requestedAt: string;
  scheduledCompletionAt: string;
}

const GRIEVANCE_STORAGE_KEY = 'je_consumer_grievance_tickets_v1';
const PRIVACY_PREFS_STORAGE_KEY = 'je_dpdp_privacy_preferences_v1';
const DELETION_REQ_STORAGE_KEY = 'je_dpdp_deletion_requests_v1';

export function loadGrievanceTickets(): ConsumerGrievanceTicket[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(GRIEVANCE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function submitGrievanceTicket(input: {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  orderOrServiceRef?: string;
  category: ConsumerGrievanceTicket['category'];
  description: string;
}): { success: boolean; message: string; ticket?: ConsumerGrievanceTicket } {
  const name = input.customerName.trim();
  const phone = input.customerPhone.trim();
  const desc = input.description.trim();

  if (!name || phone.replace(/\D/g, '').length < 10) {
    return { success: false, message: 'Please enter your full name and a valid 10-digit mobile number.' };
  }
  if (desc.length < 15) {
    return {
      success: false,
      message: 'Please describe your consumer grievance in at least 15 characters so our Grievance Officer can investigate promptly.',
    };
  }

  const now = Date.now();
  const existing = loadGrievanceTickets();
  const ticketNum = 1001 + existing.length + Math.floor(Math.random() * 89);
  const ticket: ConsumerGrievanceTicket = {
    id: `GRV-${new Date(now).getFullYear()}-${String(ticketNum).padStart(4, '0')}`,
    customerName: name,
    customerPhone: phone,
    customerEmail: input.customerEmail?.trim() || undefined,
    orderOrServiceRef: input.orderOrServiceRef?.trim() || undefined,
    category: input.category,
    description: desc,
    status: 'acknowledged',
    createdAt: new Date(now).toISOString(),
    acknowledgeBy: new Date(now + STATUTORY_DISCLOSURE.acknowledgmentSlaHours * 3600 * 1000).toISOString(),
    resolveBy: new Date(now + STATUTORY_DISCLOSURE.resolutionSlaDays * 86400 * 1000).toISOString(),
  };

  try {
    localStorage.setItem(GRIEVANCE_STORAGE_KEY, JSON.stringify([ticket, ...existing].slice(0, 100)));
  } catch {
    // Ignore storage quota errors
  }

  return {
    success: true,
    message: `Grievance Ticket ${ticket.id} registered and acknowledged! Statutory resolution deadline: ${new Date(
      ticket.resolveBy
    ).toLocaleDateString('en-IN')}.`,
    ticket,
  };
}

export function loadPrivacyPreferences(): PrivacyConsentPreferences {
  const defaults: PrivacyConsentPreferences = {
    essentialOrderProcessing: true,
    marketingWhatsAppAndSms: false,
    analyticsAndPersonalization: false,
    policyVersionAccepted: LEGAL_POLICY_VERSION,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(PRIVACY_PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      essentialOrderProcessing: true,
      marketingWhatsAppAndSms: Boolean(parsed?.marketingWhatsAppAndSms),
      analyticsAndPersonalization: Boolean(parsed?.analyticsAndPersonalization),
      policyVersionAccepted: parsed?.policyVersionAccepted || LEGAL_POLICY_VERSION,
      updatedAt: parsed?.updatedAt || defaults.updatedAt,
    };
  } catch {
    return defaults;
  }
}

export function savePrivacyPreferences(
  prefs: Pick<PrivacyConsentPreferences, 'marketingWhatsAppAndSms' | 'analyticsAndPersonalization'>
): PrivacyConsentPreferences {
  const next: PrivacyConsentPreferences = {
    essentialOrderProcessing: true,
    marketingWhatsAppAndSms: Boolean(prefs.marketingWhatsAppAndSms),
    analyticsAndPersonalization: Boolean(prefs.analyticsAndPersonalization),
    policyVersionAccepted: LEGAL_POLICY_VERSION,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PRIVACY_PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function loadAccountDeletionRequests(): AccountDeletionRequestRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(DELETION_REQ_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function submitAccountDeletionRequest(input: {
  userId: string;
  userName: string;
  userPhone: string;
  userEmail?: string;
  reason: string;
}): AccountDeletionRequestRecord {
  const now = Date.now();
  const record: AccountDeletionRequestRecord = {
    id: `ERASURE-${new Date(now).getFullYear()}-${String(Math.floor(1000 + Math.random() * 8999))}`,
    userId: input.userId,
    userName: input.userName,
    userPhone: input.userPhone,
    userEmail: input.userEmail,
    reason: input.reason.trim() || 'User requested personal data erasure under DPDP Act, 2023',
    status: 'scheduled_for_erasure',
    requestedAt: new Date(now).toISOString(),
    scheduledCompletionAt: new Date(now + 7 * 86400 * 1000).toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      const existing = loadAccountDeletionRequests();
      localStorage.setItem(DELETION_REQ_STORAGE_KEY, JSON.stringify([record, ...existing].slice(0, 20)));
    } catch {
      // Ignore storage quota errors
    }
  }
  return record;
}
