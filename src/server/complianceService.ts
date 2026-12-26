/**
 * Server-Side Indian Legal, DPDP Privacy, Cookie Consent, Grievance Redressal,
 * Third-Party Integration Registry & Automated Compliance Monitoring Engine.
 *
 * - Persists to Supabase PostgreSQL via getServerSupabaseAdmin() when configured.
 * - Maintains synchronized server state for preview/test environments without losing records.
 * - Never invents unverified business or officer details as "verified".
 * - Never displays a "100% Compliant" badge unless every mandatory check is genuinely verified.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { resolveWritableDataFile } from './runtimePaths.ts';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';
import { PRIMARY_BRANCH } from '../config/branches.ts';
import { legalService } from './legalService.ts';
import {
  auditImageCopyrightUrl,
  detectUnsupportedAdvertisingClaims,
  maskContactIdentifier,
} from '../utils/complianceGuards.ts';
import type {
  AdvertisingClaimWarning,
  BusinessComplianceProfile,
  ComplianceAuditLogEntry,
  ComplianceIssueRecord,
  ComplianceMonitorSummary,
  ConsentPurpose,
  CookieConsentAction,
  CookiePreferencesRecord,
  DataDeletionRequestRecord,
  DataDeletionStatus,
  GrievanceCategory,
  GrievanceComplaintRecord,
  GrievanceStatus,
  GrievanceStatusHistoryEntry,
  ImageCopyrightAuditItem,
  ReviewReportRecord,
  ThirdPartyIntegrationRecord,
  UserGranularConsentRecord,
} from '../types/compliance.ts';

const STATE_FILE = resolveWritableDataFile('indian_compliance_state.json');

export interface ComplianceActor {
  id: string;
  name: string;
  role: string;
  ipAddress?: string;
}

interface PersistedComplianceState {
  profile: BusinessComplianceProfile;
  cookiePreferences: CookiePreferencesRecord[];
  userConsents: UserGranularConsentRecord[];
  grievances: GrievanceComplaintRecord[];
  dataDeletionRequests: DataDeletionRequestRecord[];
  integrations: ThirdPartyIntegrationRecord[];
  issues: ComplianceIssueRecord[];
  auditLogs: ComplianceAuditLogEntry[];
  reviewReports: ReviewReportRecord[];
}

const VALID_PURPOSES = new Set<ConsentPurpose>([
  'registration_terms',
  'privacy_notice',
  'checkout_order',
  'marketing_whatsapp',
  'marketing_email',
  'newsletter',
  'vendor_onboarding',
  'rider_kyc',
  'employee_onboarding',
  'service_enquiry',
  'grievance_submission',
]);

const VALID_GRIEVANCE_CATEGORIES = new Set<GrievanceCategory>([
  'defective_or_spurious_product',
  'refund_or_cancellation_delay',
  'delivery_or_open_box_dispute',
  'service_warranty_dispute',
  'privacy_or_dpdp_data_request',
  'seller_or_pricing_complaint',
  'other',
]);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function buildDefaultIntegrations(now: string): ThirdPartyIntegrationRecord[] {
  return [
    {
      id: 'int-supabase',
      name: 'Supabase PostgreSQL & Authentication',
      category: 'essential',
      provider: 'Supabase Inc.',
      dataShared: 'Account profile, orders, legal consents, device sessions, grievances, CRM records.',
      purpose: 'Primary cloud database, Row Level Security enforcement, and authentication.',
      processingLocation: 'Configured Supabase cloud region (verify India/ap-south-1 for production).',
      consentRequired: false,
      securityImplications: 'Service-role key restricted to backend server; RLS forced on all tables.',
      dataRetention: 'Active account lifecycle; GST invoices retained 72 months per CGST Sec. 36.',
      privacyPolicyUrl: 'https://supabase.com/privacy',
      isActive: true,
      reviewedBy: null,
      reviewedAt: null,
      updatedAt: now,
    },
    {
      id: 'int-gemini',
      name: 'Google Gemini AI API (@google/genai)',
      category: 'functional',
      provider: 'Google LLC',
      dataShared: 'Customer support chat prompts, product description text, and WhatsApp Copilot draft context (server-side only).',
      purpose: 'AI support Q&A, admin alt-text suggestions, and human-reviewed WhatsApp reply drafts.',
      processingLocation: 'Google Cloud AI endpoints (server-side proxy; no client API key exposure).',
      consentRequired: true,
      securityImplications: 'API key stored strictly in server process.env; AI never auto-sends customer messages.',
      dataRetention: 'Processed transiently per API call; avoid sharing Aadhaar/PAN/bank numbers in chat.',
      privacyPolicyUrl: 'https://ai.google.dev/gemini-api/terms',
      isActive: true,
      reviewedBy: null,
      reviewedAt: null,
      updatedAt: now,
    },
    {
      id: 'int-whatsapp-meta',
      name: 'Meta WhatsApp Business Cloud API',
      category: 'marketing',
      provider: 'Meta Platforms, Inc.',
      dataShared: 'Customer phone number (E.164), order update templates, and support chat messages.',
      purpose: 'Order status notifications (essential/transactional) and opt-in marketing campaigns.',
      processingLocation: 'Meta WhatsApp Cloud servers (US/Global).',
      consentRequired: true,
      securityImplications: 'Access token & App Secret encrypted at rest; webhooks HMAC-SHA256 verified; STOP keyword auto-suppresses sends.',
      dataRetention: 'CRM messages retained per business retention policy; suppression list retained indefinitely to honor opt-outs.',
      privacyPolicyUrl: 'https://www.whatsapp.com/legal/business-data-processing-terms',
      isActive: true,
      reviewedBy: null,
      reviewedAt: null,
      updatedAt: now,
    },
    {
      id: 'int-shiprocket',
      name: 'Shiprocket Courier Logistics',
      category: 'essential',
      provider: 'Bigfoot Retail Solutions Pvt. Ltd. (India)',
      dataShared: 'Recipient name, phone number, delivery address, PIN code, order weight, invoice value.',
      purpose: 'Courier AWB generation, shipment pickup, and live parcel tracking.',
      processingLocation: 'India.',
      consentRequired: false,
      securityImplications: 'Credentials stored server-side only; used strictly when courier dispatch is triggered.',
      dataRetention: 'Retained per courier shipment & GST audit rules.',
      privacyPolicyUrl: 'https://www.shiprocket.in/privacy-policy/',
      isActive: true,
      reviewedBy: null,
      reviewedAt: null,
      updatedAt: now,
    },
    {
      id: 'int-mappls',
      name: 'Mappls (MapmyIndia) Geocoding & Routing',
      category: 'functional',
      provider: 'CE Info Systems Ltd. (India)',
      dataShared: 'Delivery latitude/longitude coordinates and address queries (proxied server-side).',
      purpose: 'Pin-drop address verification and local rider route estimation.',
      processingLocation: 'India.',
      consentRequired: true,
      securityImplications: 'API keys kept server-side; coordinates shared only when user opens location picker or live tracking.',
      dataRetention: 'Transient geocoding/routing lookup.',
      privacyPolicyUrl: 'https://about.mappls.com/about/privacy-policy',
      isActive: true,
      reviewedBy: null,
      reviewedAt: null,
      updatedAt: now,
    },
    {
      id: 'int-osm-carto',
      name: 'OpenStreetMap / Nominatim / CartoDB Map Tiles',
      category: 'functional',
      provider: 'OpenStreetMap Foundation / CARTO',
      dataShared: 'Visitor IP address, browser User-Agent, and requested map tile coordinates.',
      purpose: 'Interactive map rendering when Mappls tiles are unavailable.',
      processingLocation: 'EU / Global CDN.',
      consentRequired: true,
      securityImplications: 'Client browser connects to external tile hosts; gated behind Functional Cookie consent.',
      dataRetention: 'Per OpenStreetMap / CARTO standard access log retention.',
      privacyPolicyUrl: 'https://osmfoundation.org/wiki/Privacy_Policy',
      isActive: true,
      reviewedBy: null,
      reviewedAt: null,
      updatedAt: now,
    },
    {
      id: 'int-google-fonts',
      name: 'Google Fonts CDN',
      category: 'functional',
      provider: 'Google LLC',
      dataShared: 'Visitor IP address and browser headers when loading Plus Jakarta Sans & JetBrains Mono fonts.',
      purpose: 'Typography rendering.',
      processingLocation: 'Google global edge CDN.',
      consentRequired: false,
      securityImplications: 'Standard read-only stylesheet/font fetch; no cookies set by Google Fonts CSS API.',
      dataRetention: 'Aggregated font request telemetry only per Google Fonts privacy FAQ.',
      privacyPolicyUrl: 'https://developers.google.com/fonts/faq/privacy',
      isActive: true,
      reviewedBy: null,
      reviewedAt: null,
      updatedAt: now,
    },
    {
      id: 'int-upi-apps',
      name: 'Direct UPI Intent Payment Apps (GPay / PhonePe / Paytm / BHIM)',
      category: 'essential',
      provider: 'NPCI / Customer-selected PSP App',
      dataShared: 'Merchant VPA, exact server-locked payable amount, and unique order reference ID.',
      purpose: 'Direct customer-initiated UPI payment for order checkout.',
      processingLocation: 'India (NPCI UPI network).',
      consentRequired: false,
      securityImplications: 'No card numbers, CVV, or UPI PINs ever touch Javed Electronics servers; UTR verified independently by Finance.',
      dataRetention: 'Payment intent & UTR audit records retained 72 months for GST & RBI reconciliation.',
      privacyPolicyUrl: 'https://www.npci.org.in/privacy-policy',
      isActive: true,
      reviewedBy: null,
      reviewedAt: null,
      updatedAt: now,
    },
    {
      id: 'int-unsplash',
      name: 'Unsplash External Stock Image CDN',
      category: 'functional',
      provider: 'Unsplash Inc. (Getty Images)',
      dataShared: 'Visitor IP address and browser headers when loading stock placeholder images.',
      purpose: 'Catalog & banner placeholder imagery (flagged for replacement with owned/brand-authorized photos).',
      processingLocation: 'Global CDN.',
      consentRequired: false,
      securityImplications: 'Copyright/trademark review required before using external stock photos on commercial product pages.',
      dataRetention: 'Per Unsplash CDN access logs.',
      privacyPolicyUrl: 'https://unsplash.com/privacy',
      isActive: true,
      reviewedBy: null,
      reviewedAt: null,
      updatedAt: now,
    },
  ];
}

function buildInitialState(): PersistedComplianceState {
  const now = new Date().toISOString();
  // IMPORTANT: Uses existing project configuration defaults ONLY and explicitly keeps
  // verification flags FALSE until the store owner enters & verifies real statutory details.
  return {
    profile: {
      legalBusinessName: '',
      brandName: 'Javed Electronics',
      registeredAddress: `${PRIMARY_BRANCH.addressLine}, ${PRIMARY_BRANCH.city}, ${PRIMARY_BRANCH.state} - ${PRIMARY_BRANCH.pincode}`,
      supportEmail: PRIMARY_BRANCH.email,
      supportPhone: PRIMARY_BRANCH.phone,
      gstin: PRIMARY_BRANCH.gstin,
      websiteDomain: '',
      privacyContactEmail: '',
      grievanceOfficerName: '',
      grievanceOfficerDesignation: 'Grievance Redressal Officer (E-Commerce Rules, 2020)',
      grievanceOfficerEmail: '',
      grievanceOfficerPhone: '',
      grievanceWorkingHours: 'Monday to Saturday, 10:00 AM - 6:30 PM IST (Excluding Public Holidays)',
      acknowledgmentSlaHours: 48,
      resolutionSlaDays: 30,
      nchHelpline: '1915 / 1800-11-4000',
      isBusinessIdentityVerified: false,
      isGrievanceOfficerVerified: false,
      legalCounselReviewed: false,
      updatedBy: null,
      updatedAt: now,
    },
    cookiePreferences: [],
    userConsents: [],
    grievances: [],
    dataDeletionRequests: [],
    integrations: buildDefaultIntegrations(now),
    issues: [],
    auditLogs: [],
    reviewReports: [],
  };
}

let cachedState: PersistedComplianceState | null = null;

function ensureDirExists(filePath: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function loadState(): PersistedComplianceState {
  if (cachedState) return cachedState;
  if (process.env.COMPLIANCE_TEST_ISOLATED === '1') {
    cachedState = buildInitialState();
    return cachedState;
  }
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedComplianceState>;
      const base = buildInitialState();
      cachedState = {
        profile: { ...base.profile, ...(parsed.profile || {}) },
        cookiePreferences: Array.isArray(parsed.cookiePreferences) ? parsed.cookiePreferences : [],
        userConsents: Array.isArray(parsed.userConsents) ? parsed.userConsents : [],
        grievances: Array.isArray(parsed.grievances) ? parsed.grievances : [],
        dataDeletionRequests: Array.isArray(parsed.dataDeletionRequests) ? parsed.dataDeletionRequests : [],
        integrations:
          Array.isArray(parsed.integrations) && parsed.integrations.length > 0
            ? parsed.integrations
            : base.integrations,
        issues: Array.isArray(parsed.issues) ? parsed.issues : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        reviewReports: Array.isArray(parsed.reviewReports) ? parsed.reviewReports : [],
      };
      return cachedState;
    }
  } catch {
    // Fall back to clean initial state
  }
  cachedState = buildInitialState();
  return cachedState;
}

function saveState(state: PersistedComplianceState): void {
  cachedState = state;
  if (process.env.COMPLIANCE_TEST_ISOLATED === '1') return;
  try {
    ensureDirExists(STATE_FILE);
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // Keep in-memory state if filesystem is read-only
  }
}

function appendComplianceAudit(
  state: PersistedComplianceState,
  actor: ComplianceActor,
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown>
): ComplianceAuditLogEntry {
  const entry: ComplianceAuditLogEntry = {
    id: makeId('CMPAUD'),
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    entityType,
    entityId,
    details,
    ipAddress: actor.ipAddress || null,
    createdAt: new Date().toISOString(),
  };
  state.auditLogs.unshift(entry);
  if (state.auditLogs.length > 1000) {
    state.auditLogs = state.auditLogs.slice(0, 1000);
  }
  const sb = getServerSupabaseAdmin();
  if (sb) {
    void sb
      .from('compliance_audit_logs')
      .insert({
        id: entry.id,
        actor_id: entry.actorId,
        actor_name: entry.actorName,
        actor_role: entry.actorRole,
        action: entry.action,
        entity_type: entry.entityType,
        entity_id: entry.entityId,
        details_json: entry.details,
        ip_address: entry.ipAddress,
        created_at: entry.createdAt,
      })
      .then(() => undefined, () => undefined);
  }
  return entry;
}

// ============================================================================
// 1. BUSINESS IDENTITY & GRIEVANCE OFFICER PROFILE
// ============================================================================

let profileHydratedAt = 0;
const PROFILE_HYDRATE_TTL_MS = 60_000;

function isMissingTableErr(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    /could not find the table|relation .* does not exist/i.test(String(err.message || ''))
  );
}

function rowToComplianceProfile(
  row: Record<string, unknown>,
  fallback: BusinessComplianceProfile
): BusinessComplianceProfile {
  return {
    legalBusinessName: String(row.legal_business_name ?? fallback.legalBusinessName),
    brandName: String(row.brand_name ?? fallback.brandName) || 'Javed Electronics',
    registeredAddress: String(row.registered_address ?? fallback.registeredAddress),
    supportEmail: String(row.support_email ?? fallback.supportEmail),
    supportPhone: String(row.support_phone ?? fallback.supportPhone),
    gstin: String(row.gstin ?? fallback.gstin).toUpperCase(),
    websiteDomain: String(row.website_domain ?? fallback.websiteDomain),
    privacyContactEmail: String(row.privacy_contact_email ?? fallback.privacyContactEmail),
    grievanceOfficerName: String(row.grievance_officer_name ?? fallback.grievanceOfficerName),
    grievanceOfficerDesignation: String(
      row.grievance_officer_designation ?? fallback.grievanceOfficerDesignation
    ),
    grievanceOfficerEmail: String(row.grievance_officer_email ?? fallback.grievanceOfficerEmail),
    grievanceOfficerPhone: String(row.grievance_officer_phone ?? fallback.grievanceOfficerPhone),
    grievanceWorkingHours: String(row.grievance_working_hours ?? fallback.grievanceWorkingHours),
    acknowledgmentSlaHours: Number(row.acknowledgment_sla_hours ?? fallback.acknowledgmentSlaHours),
    resolutionSlaDays: Number(row.resolution_sla_days ?? fallback.resolutionSlaDays),
    nchHelpline: String(row.nch_helpline ?? fallback.nchHelpline),
    isBusinessIdentityVerified: Boolean(row.is_business_identity_verified),
    isGrievanceOfficerVerified: Boolean(row.is_grievance_officer_verified),
    legalCounselReviewed: Boolean(row.legal_counsel_reviewed),
    updatedBy: row.updated_by ? String(row.updated_by) : fallback.updatedBy,
    updatedAt: row.updated_at ? String(row.updated_at) : fallback.updatedAt,
  };
}

function complianceProfileToRow(next: BusinessComplianceProfile) {
  return {
    id: 1,
    legal_business_name: next.legalBusinessName,
    brand_name: next.brandName,
    registered_address: next.registeredAddress,
    support_email: next.supportEmail,
    support_phone: next.supportPhone,
    gstin: next.gstin,
    website_domain: next.websiteDomain,
    privacy_contact_email: next.privacyContactEmail,
    grievance_officer_name: next.grievanceOfficerName,
    grievance_officer_designation: next.grievanceOfficerDesignation,
    grievance_officer_email: next.grievanceOfficerEmail,
    grievance_officer_phone: next.grievanceOfficerPhone,
    grievance_working_hours: next.grievanceWorkingHours,
    acknowledgment_sla_hours: next.acknowledgmentSlaHours,
    resolution_sla_days: next.resolutionSlaDays,
    nch_helpline: next.nchHelpline,
    is_business_identity_verified: next.isBusinessIdentityVerified,
    is_grievance_officer_verified: next.isGrievanceOfficerVerified,
    legal_counsel_reviewed: next.legalCounselReviewed,
    updated_by: next.updatedBy,
    updated_at: next.updatedAt,
  };
}

export function getPublicComplianceProfile(): BusinessComplianceProfile {
  return { ...loadState().profile };
}

export async function getPublicComplianceProfileAsync(): Promise<BusinessComplianceProfile> {
  const state = loadState();
  const sb = getServerSupabaseAdmin();
  if (sb && Date.now() - profileHydratedAt > PROFILE_HYDRATE_TTL_MS) {
    profileHydratedAt = Date.now();
    try {
      const { data: row, error } = await sb
        .from('business_compliance_profile')
        .select('*')
        .eq('id', 1)
        .maybeSingle();
      if (error) {
        if (isMissingTableErr(error)) {
          console.warn(
            '[complianceService] Table "public.business_compliance_profile" not found in Supabase. ' +
              'Run supabase/migrations/20261225000000_store_branding_and_identity.sql.'
          );
        } else {
          console.error('[complianceService] Failed to load compliance profile from Supabase:', error.message);
        }
      } else if (row) {
        state.profile = rowToComplianceProfile(row as Record<string, unknown>, state.profile);
        saveState(state);
      }
    } catch (err) {
      console.error('[complianceService] Unexpected error loading compliance profile:', err);
    }
  }
  return { ...state.profile };
}

export function updateBusinessComplianceProfile(
  patch: Partial<BusinessComplianceProfile>,
  actor: ComplianceActor
): BusinessComplianceProfile {
  const state = loadState();
  const prev = { ...state.profile };
  const next: BusinessComplianceProfile = {
    ...prev,
    legalBusinessName:
      patch.legalBusinessName !== undefined ? String(patch.legalBusinessName).trim().slice(0, 180) : prev.legalBusinessName,
    brandName: patch.brandName !== undefined ? String(patch.brandName).trim().slice(0, 120) || 'Javed Electronics' : prev.brandName,
    registeredAddress:
      patch.registeredAddress !== undefined ? String(patch.registeredAddress).trim().slice(0, 350) : prev.registeredAddress,
    supportEmail: patch.supportEmail !== undefined ? String(patch.supportEmail).trim().slice(0, 160) : prev.supportEmail,
    supportPhone: patch.supportPhone !== undefined ? String(patch.supportPhone).trim().slice(0, 40) : prev.supportPhone,
    gstin: patch.gstin !== undefined ? String(patch.gstin).trim().toUpperCase().slice(0, 20) : prev.gstin,
    websiteDomain: patch.websiteDomain !== undefined ? String(patch.websiteDomain).trim().slice(0, 180) : prev.websiteDomain,
    privacyContactEmail:
      patch.privacyContactEmail !== undefined ? String(patch.privacyContactEmail).trim().slice(0, 160) : prev.privacyContactEmail,
    grievanceOfficerName:
      patch.grievanceOfficerName !== undefined ? String(patch.grievanceOfficerName).trim().slice(0, 140) : prev.grievanceOfficerName,
    grievanceOfficerDesignation:
      patch.grievanceOfficerDesignation !== undefined
        ? String(patch.grievanceOfficerDesignation).trim().slice(0, 140)
        : prev.grievanceOfficerDesignation,
    grievanceOfficerEmail:
      patch.grievanceOfficerEmail !== undefined ? String(patch.grievanceOfficerEmail).trim().slice(0, 160) : prev.grievanceOfficerEmail,
    grievanceOfficerPhone:
      patch.grievanceOfficerPhone !== undefined ? String(patch.grievanceOfficerPhone).trim().slice(0, 40) : prev.grievanceOfficerPhone,
    grievanceWorkingHours:
      patch.grievanceWorkingHours !== undefined ? String(patch.grievanceWorkingHours).trim().slice(0, 160) : prev.grievanceWorkingHours,
    acknowledgmentSlaHours:
      patch.acknowledgmentSlaHours !== undefined
        ? Math.min(48, Math.max(1, Number(patch.acknowledgmentSlaHours) || 48))
        : prev.acknowledgmentSlaHours,
    resolutionSlaDays:
      patch.resolutionSlaDays !== undefined
        ? Math.min(30, Math.max(1, Number(patch.resolutionSlaDays) || 30))
        : prev.resolutionSlaDays,
    nchHelpline: patch.nchHelpline !== undefined ? String(patch.nchHelpline).trim().slice(0, 60) : prev.nchHelpline,
    isBusinessIdentityVerified:
      patch.isBusinessIdentityVerified !== undefined
        ? Boolean(patch.isBusinessIdentityVerified)
        : prev.isBusinessIdentityVerified,
    isGrievanceOfficerVerified:
      patch.isGrievanceOfficerVerified !== undefined
        ? Boolean(patch.isGrievanceOfficerVerified)
        : prev.isGrievanceOfficerVerified,
    legalCounselReviewed:
      patch.legalCounselReviewed !== undefined ? Boolean(patch.legalCounselReviewed) : prev.legalCounselReviewed,
    updatedBy: actor.name,
    updatedAt: new Date().toISOString(),
  };

  // Prevent falsely marking business identity verified if mandatory fields are blank
  if (
    next.isBusinessIdentityVerified &&
    (!next.legalBusinessName || !next.registeredAddress || !next.supportEmail || !next.supportPhone)
  ) {
    throw new Error(
      'Cannot mark Business Identity as verified until Legal Business Name, Registered Address, Support Email, and Support Phone are completed.'
    );
  }
  if (
    next.isGrievanceOfficerVerified &&
    (!next.grievanceOfficerName || !next.grievanceOfficerEmail || !next.grievanceOfficerPhone)
  ) {
    throw new Error(
      'Cannot mark Grievance Officer as verified until Officer Name, Official Email, and Contact Number are completed.'
    );
  }

  state.profile = next;
  profileHydratedAt = Date.now();
  appendComplianceAudit(state, actor, 'compliance.profile_updated', 'business_compliance_profile', '1', {
    isBusinessIdentityVerified: next.isBusinessIdentityVerified,
    isGrievanceOfficerVerified: next.isGrievanceOfficerVerified,
    legalCounselReviewed: next.legalCounselReviewed,
    gstin: next.gstin,
  });
  saveState(state);

  const sb = getServerSupabaseAdmin();
  if (sb) {
    void sb
      .from('business_compliance_profile')
      .upsert(complianceProfileToRow(next), { onConflict: 'id' })
      .then(
        ({ error }) => {
          if (error) {
            console.error('[complianceService] Supabase upsert failed for business_compliance_profile:', error.message);
          }
        },
        (err) => {
          console.error('[complianceService] Supabase upsert threw for business_compliance_profile:', err);
        }
      );
  }

  return next;
}

export async function updateBusinessComplianceProfileAsync(
  patch: Partial<BusinessComplianceProfile>,
  actor: ComplianceActor
): Promise<{ profile: BusinessComplianceProfile; persistenceMode: 'supabase' | 'local' }> {
  const next = updateBusinessComplianceProfile(patch, actor);
  const sb = getServerSupabaseAdmin();
  if (!sb) {
    return { profile: next, persistenceMode: 'local' };
  }
  const { error } = await sb
    .from('business_compliance_profile')
    .upsert(complianceProfileToRow(next), { onConflict: 'id' });
  if (error) {
    if (isMissingTableErr(error)) {
      console.warn(
        '[complianceService] Table "public.business_compliance_profile" not found in Supabase; saved locally.'
      );
      return { profile: next, persistenceMode: 'local' };
    }
    throw new Error(`Failed to save business identity profile to Supabase: ${error.message}`);
  }
  return { profile: next, persistenceMode: 'supabase' };
}

// ============================================================================
// 2. COOKIE CONSENT PREFERENCES
// ============================================================================

export function saveCookiePreferences(input: {
  visitorId: string;
  userId?: string | null;
  analytics: boolean;
  functional: boolean;
  marketing: boolean;
  consentAction: CookieConsentAction;
  policyVersion?: string;
  ipAddress?: string;
}): CookiePreferencesRecord {
  const visitorId = String(input.visitorId || '').trim();
  if (!visitorId || visitorId.length < 6 || visitorId.length > 120) {
    throw new Error('Valid visitorId is required to save cookie preferences.');
  }
  const allowedActions: CookieConsentAction[] = ['accept_all', 'reject_non_essential', 'customize'];
  if (!allowedActions.includes(input.consentAction)) {
    throw new Error('Invalid cookie consent action.');
  }

  const state = loadState();
  const now = new Date().toISOString();
  const analytics = input.consentAction === 'accept_all' ? true : input.consentAction === 'reject_non_essential' ? false : Boolean(input.analytics);
  const functional = input.consentAction === 'accept_all' ? true : input.consentAction === 'reject_non_essential' ? false : Boolean(input.functional);
  const marketing = input.consentAction === 'accept_all' ? true : input.consentAction === 'reject_non_essential' ? false : Boolean(input.marketing);

  const record: CookiePreferencesRecord = {
    id: makeId('CKP'),
    visitorId,
    userId: input.userId ? String(input.userId).trim() : null,
    essential: true,
    analytics,
    functional,
    marketing,
    consentAction: input.consentAction,
    policyVersion: String(input.policyVersion || 'v1').trim().slice(0, 40),
    ipAddress: input.ipAddress || null,
    createdAt: now,
    updatedAt: now,
  };

  state.cookiePreferences.unshift(record);
  if (state.cookiePreferences.length > 5000) {
    state.cookiePreferences = state.cookiePreferences.slice(0, 5000);
  }
  saveState(state);

  const sb = getServerSupabaseAdmin();
  if (sb) {
    void sb
      .from('cookie_preferences')
      .insert({
        id: record.id,
        visitor_id: record.visitorId,
        user_id: record.userId,
        essential: true,
        analytics: record.analytics,
        functional: record.functional,
        marketing: record.marketing,
        consent_action: record.consentAction,
        policy_version: record.policyVersion,
        ip_address: record.ipAddress,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
      })
      .then(() => undefined, () => undefined);
  }

  return record;
}

export function getLatestCookiePreference(visitorId?: string, userId?: string): CookiePreferencesRecord | null {
  const state = loadState();
  if (userId) {
    const byUser = state.cookiePreferences.find((c) => c.userId === userId);
    if (byUser) return byUser;
  }
  if (visitorId) {
    const byVisitor = state.cookiePreferences.find((c) => c.visitorId === visitorId);
    if (byVisitor) return byVisitor;
  }
  return null;
}

export function listCookiePreferences(limit = 200): CookiePreferencesRecord[] {
  return loadState().cookiePreferences.slice(0, Math.min(500, Math.max(1, limit)));
}

// ============================================================================
// 3. GRANULAR PURPOSE-SPECIFIC USER CONSENTS & WITHDRAWAL
// ============================================================================

export function recordGranularConsent(input: {
  userId: string;
  userRole?: string;
  purpose: ConsentPurpose;
  isMandatory?: boolean;
  sourceForm: string;
  policyType?: string;
  policyVersionId?: string | null;
  policyVersionLabel?: string;
  explicitlyChecked: boolean;
  ipAddress?: string;
}): UserGranularConsentRecord {
  if (!input.explicitlyChecked) {
    throw new Error('Explicit user consent checkbox confirmation is required.');
  }
  const userId = String(input.userId || '').trim();
  if (!userId) {
    throw new Error('userId is required to record granular consent.');
  }
  if (!VALID_PURPOSES.has(input.purpose)) {
    throw new Error(`Unsupported consent purpose: ${input.purpose}`);
  }
  const sourceForm = String(input.sourceForm || '').trim().slice(0, 80);
  if (!sourceForm) {
    throw new Error('sourceForm is required.');
  }

  const state = loadState();
  const now = new Date().toISOString();
  const record: UserGranularConsentRecord = {
    id: makeId('CNS'),
    userId,
    userRole: String(input.userRole || 'customer').trim().slice(0, 40),
    purpose: input.purpose,
    isMandatory: Boolean(input.isMandatory),
    sourceForm,
    policyType: String(input.policyType || 'privacy').trim().slice(0, 40),
    policyVersionId: input.policyVersionId || null,
    policyVersionLabel: String(input.policyVersionLabel || 'v1').trim().slice(0, 40),
    consentStatus: 'granted',
    grantedAt: now,
    withdrawnAt: null,
    withdrawalReason: null,
    ipAddress: input.ipAddress || null,
  };

  state.userConsents.unshift(record);
  if (state.userConsents.length > 10000) {
    state.userConsents = state.userConsents.slice(0, 10000);
  }
  saveState(state);

  const sb = getServerSupabaseAdmin();
  if (sb) {
    void sb
      .from('user_consents')
      .insert({
        id: record.id,
        user_id: record.userId,
        user_role: record.userRole,
        purpose: record.purpose,
        is_mandatory: record.isMandatory,
        source_form: record.sourceForm,
        policy_type: record.policyType,
        policy_version_id: record.policyVersionId,
        policy_version_label: record.policyVersionLabel,
        consent_status: record.consentStatus,
        granted_at: record.grantedAt,
        ip_address: record.ipAddress,
      })
      .then(() => undefined, () => undefined);
  }

  return record;
}

export function withdrawGranularConsent(params: {
  consentId?: string;
  userId: string;
  purpose?: ConsentPurpose;
  reason?: string;
  ipAddress?: string;
}): UserGranularConsentRecord {
  const state = loadState();
  const userId = String(params.userId || '').trim();
  if (!userId) throw new Error('userId is required to withdraw consent.');

  const target = state.userConsents.find(
    (c) =>
      c.userId === userId &&
      c.consentStatus === 'granted' &&
      (params.consentId ? c.id === params.consentId : params.purpose ? c.purpose === params.purpose : false)
  );
  if (!target) {
    throw new Error('No active matching consent record found to withdraw.');
  }
  if (target.isMandatory && target.purpose === 'checkout_order') {
    throw new Error('Completed order contractual records cannot be withdrawn retroactively; you may request DPDP erasure for non-statutory personal data.');
  }

  target.consentStatus = 'withdrawn';
  target.withdrawnAt = new Date().toISOString();
  target.withdrawalReason = String(params.reason || 'Withdrawn by Data Principal under DPDP Act 2023').trim().slice(0, 300);

  appendComplianceAudit(
    state,
    { id: userId, name: userId, role: target.userRole, ipAddress: params.ipAddress },
    'consent.withdrawn',
    'user_consents',
    target.id,
    { purpose: target.purpose, reason: target.withdrawalReason }
  );
  saveState(state);

  const sb = getServerSupabaseAdmin();
  if (sb) {
    void sb
      .from('user_consents')
      .update({
        consent_status: 'withdrawn',
        withdrawn_at: target.withdrawnAt,
        withdrawal_reason: target.withdrawalReason,
      })
      .eq('id', target.id)
      .then(() => undefined, () => undefined);
  }

  return target;
}

export function listUserGranularConsents(filters?: {
  userId?: string;
  purpose?: string;
  status?: string;
  limit?: number;
}): UserGranularConsentRecord[] {
  const state = loadState();
  let rows = [...state.userConsents];
  if (filters?.userId) {
    rows = rows.filter((r) => r.userId === filters.userId);
  }
  if (filters?.purpose && filters.purpose !== 'all') {
    rows = rows.filter((r) => r.purpose === filters.purpose);
  }
  if (filters?.status && filters.status !== 'all') {
    rows = rows.filter((r) => r.consentStatus === filters.status);
  }
  return rows.slice(0, Math.min(500, Math.max(1, filters?.limit || 200)));
}

// ============================================================================
// 4. CONSUMER GRIEVANCE REDRESSAL (48-HOUR ACK / 30-DAY RESOLUTION SLA)
// ============================================================================

export function createGrievanceComplaint(input: {
  userId?: string | null;
  complainantName: string;
  complainantPhone: string;
  complainantEmail?: string;
  orderOrServiceRef?: string;
  category: GrievanceCategory;
  description: string;
  consentAccepted: boolean;
  ipAddress?: string;
}): GrievanceComplaintRecord {
  if (!input.consentAccepted) {
    throw new Error('Please confirm the privacy acknowledgment checkbox before submitting your grievance.');
  }
  const name = String(input.complainantName || '').trim();
  const phone = String(input.complainantPhone || '').trim();
  const description = String(input.description || '').trim();
  if (!name || name.length < 2) {
    throw new Error('Please enter your full name.');
  }
  if (phone.replace(/\D/g, '').length < 10) {
    throw new Error('Please enter a valid 10-digit mobile number.');
  }
  if (!VALID_GRIEVANCE_CATEGORIES.has(input.category)) {
    throw new Error('Invalid grievance category.');
  }
  if (description.length < 15 || description.length > 4000) {
    throw new Error('Please describe your complaint clearly (15 to 4000 characters).');
  }

  const state = loadState();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const ackHours = state.profile.acknowledgmentSlaHours || 48;
  const resDays = state.profile.resolutionSlaDays || 30;
  const ackDueIso = new Date(nowMs + ackHours * 3600 * 1000).toISOString();
  const resDueIso = new Date(nowMs + resDays * 86400 * 1000).toISOString();
  const seq = String(state.grievances.length + 1001).padStart(4, '0');
  const ticketNumber = `GRV-${new Date(nowMs).getFullYear()}-${seq}`;
  const id = makeId('GRV');

  const recordedCopyHash = sha256Hex(
    JSON.stringify({
      ticketNumber,
      name,
      phone,
      category: input.category,
      orderOrServiceRef: input.orderOrServiceRef || '',
      description,
      createdAt: nowIso,
    })
  );

  const initialHistory: GrievanceStatusHistoryEntry = {
    id: makeId('GRVH'),
    grievanceId: id,
    previousStatus: null,
    newStatus: 'acknowledged',
    actorId: input.userId || 'customer',
    actorName: name,
    actorRole: 'customer',
    note: `Complaint registered & auto-acknowledged with ticket ${ticketNumber}. Statutory 48h ack / 30d resolution SLA active.`,
    createdAt: nowIso,
  };

  const complaint: GrievanceComplaintRecord = {
    id,
    ticketNumber,
    userId: input.userId ? String(input.userId).trim() : null,
    complainantName: name.slice(0, 120),
    complainantPhone: phone.slice(0, 30),
    complainantEmail: input.complainantEmail ? String(input.complainantEmail).trim().slice(0, 140) : null,
    orderOrServiceRef: input.orderOrServiceRef ? String(input.orderOrServiceRef).trim().slice(0, 80) : null,
    category: input.category,
    description,
    status: 'acknowledged',
    assignedToId: null,
    assignedToName: null,
    acknowledgedAt: nowIso,
    acknowledgeDueAt: ackDueIso,
    resolveDueAt: resDueIso,
    resolvedAt: null,
    resolutionNotes: null,
    recordedCopyHash,
    createdAt: nowIso,
    updatedAt: nowIso,
    history: [initialHistory],
  };

  state.grievances.unshift(complaint);
  appendComplianceAudit(
    state,
    { id: input.userId || 'customer', name, role: 'customer', ipAddress: input.ipAddress },
    'grievance.created',
    'grievance_complaints',
    complaint.id,
    { ticketNumber, category: complaint.category, resolveDueAt: resDueIso }
  );
  saveState(state);

  const sb = getServerSupabaseAdmin();
  if (sb) {
    void sb
      .from('grievance_complaints')
      .insert({
        id: complaint.id,
        ticket_number: complaint.ticketNumber,
        user_id: complaint.userId,
        complainant_name: complaint.complainantName,
        complainant_phone: complaint.complainantPhone,
        complainant_email: complaint.complainantEmail,
        order_or_service_ref: complaint.orderOrServiceRef,
        category: complaint.category,
        description: complaint.description,
        status: complaint.status,
        acknowledged_at: complaint.acknowledgedAt,
        acknowledge_due_at: complaint.acknowledgeDueAt,
        resolve_due_at: complaint.resolveDueAt,
        recorded_copy_hash: complaint.recordedCopyHash,
        ip_address: input.ipAddress || null,
        created_at: complaint.createdAt,
        updated_at: complaint.updatedAt,
      })
      .then(() => undefined, () => undefined);
  }

  return complaint;
}

export function trackGrievanceByTicket(ticketNumber: string): GrievanceComplaintRecord | null {
  const clean = String(ticketNumber || '').trim().toUpperCase();
  if (!clean) return null;
  const found = loadState().grievances.find((g) => g.ticketNumber.toUpperCase() === clean);
  if (!found) return null;
  // Minimize PII returned on public ticket lookup (mask phone/email)
  return {
    ...found,
    complainantPhone: maskContactIdentifier(found.complainantPhone, null),
    complainantEmail: found.complainantEmail ? maskContactIdentifier(null, found.complainantEmail) : null,
  };
}

export function listGrievancesForUser(userId: string): GrievanceComplaintRecord[] {
  const clean = String(userId || '').trim();
  if (!clean) return [];
  return loadState().grievances.filter((g) => g.userId === clean);
}

export function listAllGrievancesAdmin(filters?: {
  status?: string;
  category?: string;
  search?: string;
}): GrievanceComplaintRecord[] {
  let rows = [...loadState().grievances];
  if (filters?.status && filters.status !== 'all') {
    rows = rows.filter((g) => g.status === filters.status);
  }
  if (filters?.category && filters.category !== 'all') {
    rows = rows.filter((g) => g.category === filters.category);
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    rows = rows.filter(
      (g) =>
        g.ticketNumber.toLowerCase().includes(q) ||
        g.complainantName.toLowerCase().includes(q) ||
        g.complainantPhone.toLowerCase().includes(q) ||
        (g.orderOrServiceRef || '').toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q)
    );
  }
  return rows;
}

export function updateGrievanceAdmin(
  grievanceId: string,
  patch: {
    status?: GrievanceStatus;
    assignedToId?: string | null;
    assignedToName?: string | null;
    resolutionNotes?: string;
    note?: string;
  },
  actor: ComplianceActor
): GrievanceComplaintRecord {
  const state = loadState();
  const target = state.grievances.find((g) => g.id === grievanceId || g.ticketNumber === grievanceId);
  if (!target) {
    throw new Error('Grievance complaint not found.');
  }
  const nowIso = new Date().toISOString();
  const prevStatus = target.status;

  if (patch.assignedToId !== undefined) target.assignedToId = patch.assignedToId;
  if (patch.assignedToName !== undefined) target.assignedToName = patch.assignedToName;
  if (patch.resolutionNotes !== undefined) {
    target.resolutionNotes = String(patch.resolutionNotes).trim().slice(0, 4000);
  }
  if (patch.status) {
    target.status = patch.status;
    if (patch.status === 'acknowledged' && !target.acknowledgedAt) {
      target.acknowledgedAt = nowIso;
    }
    if ((patch.status === 'resolved' || patch.status === 'closed') && !target.resolvedAt) {
      target.resolvedAt = nowIso;
    }
  }
  target.updatedAt = nowIso;

  const historyEntry: GrievanceStatusHistoryEntry = {
    id: makeId('GRVH'),
    grievanceId: target.id,
    previousStatus: prevStatus,
    newStatus: target.status,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    note:
      String(patch.note || '').trim() ||
      `Updated status from ${prevStatus} to ${target.status}${target.assignedToName ? ` (Assigned: ${target.assignedToName})` : ''}.`,
    createdAt: nowIso,
  };
  target.history.unshift(historyEntry);

  appendComplianceAudit(state, actor, 'grievance.updated', 'grievance_complaints', target.id, {
    ticketNumber: target.ticketNumber,
    previousStatus: prevStatus,
    newStatus: target.status,
    assignedToName: target.assignedToName,
  });
  saveState(state);

  const sb = getServerSupabaseAdmin();
  if (sb) {
    void sb
      .from('grievance_complaints')
      .update({
        status: target.status,
        assigned_to_id: target.assignedToId,
        assigned_to_name: target.assignedToName,
        acknowledged_at: target.acknowledgedAt,
        resolved_at: target.resolvedAt,
        resolution_notes: target.resolutionNotes,
        updated_at: target.updatedAt,
      })
      .eq('id', target.id)
      .then(() => undefined, () => undefined);
  }

  return target;
}

// ============================================================================
// 5. DPDP ACT DATA DELETION / ANONYMIZATION REQUESTS
// ============================================================================

export function createDataDeletionRequest(input: {
  userId: string;
  userName: string;
  userPhone?: string;
  userEmail?: string;
  reason?: string;
  ipAddress?: string;
}): DataDeletionRequestRecord {
  const userId = String(input.userId || '').trim();
  if (!userId) throw new Error('userId is required to submit a data erasure request.');

  const state = loadState();
  const existingOpen = state.dataDeletionRequests.find(
    (r) => r.userId === userId && (r.status === 'pending' || r.status === 'in_review')
  );
  if (existingOpen) {
    return existingOpen;
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const dueIso = new Date(nowMs + 15 * 86400 * 1000).toISOString();
  const seq = String(state.dataDeletionRequests.length + 1001).padStart(4, '0');
  const requestNumber = `ERASURE-${new Date(nowMs).getFullYear()}-${seq}`;

  const record: DataDeletionRequestRecord = {
    id: makeId('DEL'),
    requestNumber,
    userId,
    userName: String(input.userName || 'Customer').trim().slice(0, 120),
    userContactMasked: maskContactIdentifier(input.userPhone, input.userEmail),
    reason:
      String(input.reason || '').trim().slice(0, 1000) ||
      'Data Principal requested personal data erasure/anonymization under DPDP Act, 2023 Section 12.',
    status: 'pending',
    statutoryRetentionNote:
      'Non-statutory personal profile & marketing preferences will be erased/anonymized. GST tax invoices & financial transaction records are retained for 72 months as mandated by CGST Act, 2017 Section 36.',
    requestedAt: nowIso,
    dueAt: dueIso,
    processedById: null,
    processedByName: null,
    processedAt: null,
    adminNotes: null,
  };

  state.dataDeletionRequests.unshift(record);
  appendComplianceAudit(
    state,
    { id: userId, name: record.userName, role: 'customer', ipAddress: input.ipAddress },
    'dpdp.erasure_requested',
    'data_deletion_requests',
    record.id,
    { requestNumber: record.requestNumber }
  );
  saveState(state);

  const sb = getServerSupabaseAdmin();
  if (sb) {
    void sb
      .from('data_deletion_requests')
      .insert({
        id: record.id,
        request_number: record.requestNumber,
        user_id: record.userId,
        user_name: record.userName,
        user_contact_masked: record.userContactMasked,
        reason: record.reason,
        status: record.status,
        statutory_retention_note: record.statutoryRetentionNote,
        requested_at: record.requestedAt,
        due_at: record.dueAt,
      })
      .then(() => undefined, () => undefined);
  }

  return record;
}

export function listDataDeletionRequests(userId?: string): DataDeletionRequestRecord[] {
  const rows = loadState().dataDeletionRequests;
  if (userId) return rows.filter((r) => r.userId === userId);
  return [...rows];
}

export function processDataDeletionRequestAdmin(
  requestId: string,
  patch: { status: DataDeletionStatus; adminNotes?: string },
  actor: ComplianceActor
): DataDeletionRequestRecord {
  const state = loadState();
  const target = state.dataDeletionRequests.find((r) => r.id === requestId || r.requestNumber === requestId);
  if (!target) throw new Error('Data deletion request not found.');

  const nowIso = new Date().toISOString();
  target.status = patch.status;
  target.adminNotes = patch.adminNotes ? String(patch.adminNotes).trim().slice(0, 1500) : target.adminNotes;
  target.processedById = actor.id;
  target.processedByName = actor.name;
  target.processedAt = nowIso;

  // If completed/anonymized, also withdraw all optional marketing consents for this user
  if (patch.status === 'anonymized' || patch.status === 'completed') {
    for (const c of state.userConsents) {
      if (c.userId === target.userId && !c.isMandatory && c.consentStatus === 'granted') {
        c.consentStatus = 'withdrawn';
        c.withdrawnAt = nowIso;
        c.withdrawalReason = `Automatically withdrawn via DPDP erasure request ${target.requestNumber}`;
      }
    }
  }

  appendComplianceAudit(state, actor, 'dpdp.erasure_processed', 'data_deletion_requests', target.id, {
    requestNumber: target.requestNumber,
    status: target.status,
  });
  saveState(state);

  const sb = getServerSupabaseAdmin();
  if (sb) {
    void sb
      .from('data_deletion_requests')
      .update({
        status: target.status,
        admin_notes: target.adminNotes,
        processed_by_id: target.processedById,
        processed_by_name: target.processedByName,
        processed_at: target.processedAt,
      })
      .eq('id', target.id)
      .then(() => undefined, () => undefined);
  }

  return target;
}

// ============================================================================
// 6. THIRD-PARTY INTEGRATIONS REGISTRY & REVIEW REPORTS
// ============================================================================

export function listThirdPartyIntegrations(): ThirdPartyIntegrationRecord[] {
  return [...loadState().integrations];
}

export function updateThirdPartyIntegrationAdmin(
  integrationId: string,
  patch: Partial<Pick<ThirdPartyIntegrationRecord, 'isActive' | 'consentRequired' | 'dataRetention' | 'securityImplications'>>,
  actor: ComplianceActor
): ThirdPartyIntegrationRecord {
  const state = loadState();
  const target = state.integrations.find((i) => i.id === integrationId);
  if (!target) throw new Error('Third-party integration not found.');
  const nowIso = new Date().toISOString();
  if (patch.isActive !== undefined) target.isActive = Boolean(patch.isActive);
  if (patch.consentRequired !== undefined) target.consentRequired = Boolean(patch.consentRequired);
  if (patch.dataRetention !== undefined) target.dataRetention = String(patch.dataRetention).trim().slice(0, 400);
  if (patch.securityImplications !== undefined) {
    target.securityImplications = String(patch.securityImplications).trim().slice(0, 500);
  }
  target.reviewedBy = actor.name;
  target.reviewedAt = nowIso;
  target.updatedAt = nowIso;

  appendComplianceAudit(state, actor, 'integration.reviewed', 'third_party_integrations', target.id, {
    name: target.name,
    isActive: target.isActive,
    consentRequired: target.consentRequired,
  });
  saveState(state);
  return target;
}

export function reportReviewCompliance(input: {
  reviewId: string;
  productId: string;
  reportedByUserId?: string | null;
  reason: ReviewReportRecord['reason'];
  details?: string;
}): ReviewReportRecord {
  const state = loadState();
  const rec: ReviewReportRecord = {
    id: makeId('RVR'),
    reviewId: String(input.reviewId || '').trim(),
    productId: String(input.productId || '').trim(),
    reportedByUserId: input.reportedByUserId || null,
    reason: input.reason,
    details: input.details ? String(input.details).trim().slice(0, 600) : null,
    status: 'open',
    moderatedBy: null,
    moderatedAt: null,
    createdAt: new Date().toISOString(),
  };
  state.reviewReports.unshift(rec);
  saveState(state);
  return rec;
}

export function listReviewReportsAdmin(): ReviewReportRecord[] {
  return [...loadState().reviewReports];
}

// ============================================================================
// 7. AUTOMATED COMPLIANCE MONITORING & CLAIMS / COPYRIGHT SCANNERS
// ============================================================================

export function scanCatalogAndContentClaims(payload: {
  texts?: Array<{ label: string; text: string }>;
  imageUrls?: Array<{ label: string; url: string; license?: 'owned' | 'brand_authorized' | 'licensed_stock' | 'unverified' }>;
}): {
  claimWarnings: Array<{ label: string; warning: AdvertisingClaimWarning }>;
  imageAudits: Array<{ label: string; audit: ImageCopyrightAuditItem }>;
} {
  const claimWarnings: Array<{ label: string; warning: AdvertisingClaimWarning }> = [];
  for (const item of payload.texts || []) {
    const found = detectUnsupportedAdvertisingClaims(item.text);
    for (const warning of found) {
      claimWarnings.push({ label: item.label, warning });
    }
  }
  const imageAudits: Array<{ label: string; audit: ImageCopyrightAuditItem }> = [];
  for (const img of payload.imageUrls || []) {
    const audit = auditImageCopyrightUrl(img.url, img.license);
    if (audit.riskLevel !== 'safe') {
      imageAudits.push({ label: img.label, audit });
    }
  }
  return { claimWarnings, imageAudits };
}

export async function runAutomatedComplianceMonitor(
  actor?: ComplianceActor,
  clientContext?: {
    totalProducts?: number;
    productsMissingCountryOfOrigin?: number;
    productsWithExternalStockImages?: number;
    productsMissingAltText?: number;
    productsWithRiskyClaims?: number;
  }
): Promise<ComplianceMonitorSummary> {
  const state = loadState();
  const nowIso = new Date().toISOString();
  const publishedDocs = legalService.getPublishedDocuments();
  const publishedTypes = new Set(publishedDocs.map((d) => d.documentType));

  const existingByCode = new Map(state.issues.map((i) => [i.code, i]));
  const detected: ComplianceIssueRecord[] = [];

  const upsertCheck = (
    code: string,
    failed: boolean,
    meta: Omit<ComplianceIssueRecord, 'id' | 'code' | 'status' | 'detectedAt' | 'resolvedAt' | 'updatedAt'>
  ) => {
    const prev = existingByCode.get(code);
    if (failed) {
      detected.push({
        id: prev?.id || makeId('CMPISS'),
        code,
        ...meta,
        status: prev?.status === 'in_progress' ? 'in_progress' : 'open',
        responsibleAdmin: prev?.responsibleAdmin || null,
        dueDate: prev?.dueDate || null,
        remediationNotes: prev?.remediationNotes || null,
        detectedAt: prev?.detectedAt || nowIso,
        resolvedAt: null,
        updatedAt: nowIso,
      });
    } else if (prev) {
      detected.push({
        ...prev,
        ...meta,
        status: 'resolved',
        resolvedAt: prev.resolvedAt || nowIso,
        updatedAt: nowIso,
      });
    }
  };

  // Check 1: Verified Business Identity
  upsertCheck('BUSINESS_IDENTITY_UNVERIFIED', !state.profile.isBusinessIdentityVerified || !state.profile.legalBusinessName, {
    category: 'Business Identity',
    title: 'Registered Business Identity & GSTIN Pending Owner Verification',
    detail:
      'Enter your exact Legal Business Name, GSTIN, Registered Address, and Support Email/Phone in Business & Grievance Officer Settings and confirm verification.',
    severity: 'critical',
    isMandatoryLaw: true,
    legalReference: 'Consumer Protection (E-Commerce) Rules, 2020 — Rule 4(2)',
  });

  // Check 2: Verified Grievance Officer
  upsertCheck('GRIEVANCE_OFFICER_UNVERIFIED', !state.profile.isGrievanceOfficerVerified || !state.profile.grievanceOfficerName || !state.profile.grievanceOfficerEmail, {
    category: 'Grievance Redressal',
    title: 'Designated Grievance Officer Details Pending Verification',
    detail:
      'Enter your real appointed Grievance Officer Name, Designation, Official Email, and Phone Number so consumers can exercise 48-hour acknowledgment and 30-day resolution rights.',
    severity: 'critical',
    isMandatoryLaw: true,
    legalReference: 'Consumer Protection (E-Commerce) Rules, 2020 — Rule 4(4) & 2026 Amendments',
  });

  // Check 3: Required Legal Pages Published
  const requiredTypes = ['privacy', 'terms', 'refund', 'shipping', 'cookie'] as const;
  const missingPolicies = requiredTypes.filter((t) => !publishedTypes.has(t));
  upsertCheck('MISSING_PUBLISHED_POLICIES', missingPolicies.length > 0, {
    category: 'Legal Policies',
    title: `Missing Published Legal Policies (${missingPolicies.join(', ') || 'None'})`,
    detail: 'All five core public policies (Privacy, Terms, Refund & Cancellation, Shipping, Cookie Policy) must be published and accessible from the storefront footer.',
    severity: 'critical',
    isMandatoryLaw: true,
    legalReference: 'IT Act Sec. 43A, DPDP Act 2023 Sec. 5, E-Commerce Rules 2020',
  });

  // Check 4: Outdated Legal Policies (> 365 days old)
  const staleDocs = publishedDocs.filter((d) => {
    const pubMs = new Date(d.publishedAt || d.effectiveDate).getTime();
    return Number.isFinite(pubMs) && Date.now() - pubMs > 365 * 86400 * 1000;
  });
  upsertCheck('OUTDATED_LEGAL_DOCUMENTS', staleDocs.length > 0, {
    category: 'Legal Policies',
    title: `${staleDocs.length} Published Legal Document(s) Older Than 12 Months`,
    detail: 'Review legal documents annually against Indian statutory amendments (DPDP Rules 2025 & E-Commerce Amendment Rules 2026).',
    severity: 'medium',
    isMandatoryLaw: false,
    legalReference: 'DPDP Act 2023 & Governance Best Practice',
  });

  // Check 5: Overdue Grievance Complaints (48h ack / 30d resolution)
  const nowMs = Date.now();
  const overdueGrievances = state.grievances.filter(
    (g) => g.status !== 'resolved' && g.status !== 'closed' && new Date(g.resolveDueAt).getTime() < nowMs
  );
  upsertCheck('OVERDUE_GRIEVANCE_SLA', overdueGrievances.length > 0, {
    category: 'Grievance Redressal',
    title: `${overdueGrievances.length} Consumer Grievance(s) Past Statutory 30-Day Resolution Deadline`,
    detail: 'Resolve overdue grievances immediately and record resolution notes in the Grievance Desk.',
    severity: 'critical',
    isMandatoryLaw: true,
    legalReference: 'Consumer Protection (E-Commerce) Rules, 2020 — Rule 4(5)',
  });

  // Check 6: Overdue DPDP Data Deletion Requests
  const overdueErasures = state.dataDeletionRequests.filter(
    (d) => (d.status === 'pending' || d.status === 'in_review') && new Date(d.dueAt).getTime() < nowMs
  );
  upsertCheck('OVERDUE_DPDP_ERASURE', overdueErasures.length > 0, {
    category: 'DPDP Data Rights',
    title: `${overdueErasures.length} Data Erasure Request(s) Past SLA Deadline`,
    detail: 'Review and anonymize non-statutory personal data while retaining mandatory 72-month GST invoices.',
    severity: 'high',
    isMandatoryLaw: true,
    legalReference: 'DPDP Act, 2023 — Section 12',
  });

  // Check 7: Unreviewed Third-Party Integrations
  const unreviewedIntegrations = state.integrations.filter((i) => i.isActive && !i.reviewedAt);
  upsertCheck('UNREVIEWED_THIRD_PARTY_EMBEDS', unreviewedIntegrations.length > 0, {
    category: 'Third-Party Integrations',
    title: `${unreviewedIntegrations.length} Active Third-Party Integration(s) Awaiting Admin Privacy Review`,
    detail: 'Audit data shared, processing location, and consent gating for every external SDK/API in the Third-Party Integrations tab.',
    severity: 'medium',
    isMandatoryLaw: true,
    legalReference: 'DPDP Act, 2023 — Section 8 (Data Processor Safeguards)',
  });

  // Check 8: Legal Counsel Sign-Off
  upsertCheck('LEGAL_COUNSEL_REVIEW_PENDING', !state.profile.legalCounselReviewed, {
    category: 'Legal Governance',
    title: 'Independent Indian Legal Counsel Review Not Yet Confirmed',
    detail: 'AI-generated policies and automated scans cannot substitute for review by a qualified Indian lawyer before claiming full compliance.',
    severity: 'high',
    isMandatoryLaw: false,
    legalReference: 'Mandatory Pre-Launch Legal Governance',
  });

  // Check 9–12: Storefront Catalog Checks (when passed from Admin Dashboard live catalog)
  if (clientContext && (clientContext.totalProducts || 0) > 0) {
    upsertCheck('PRODUCT_LEGAL_METROLOGY_MISSING', (clientContext.productsMissingCountryOfOrigin || 0) > 0, {
      category: 'Legal Metrology',
      title: `${clientContext.productsMissingCountryOfOrigin} Product(s) Missing Explicit Country of Origin or Manufacturer`,
      detail: 'Update SKU records with real Country of Origin, Manufacturer/Importer, and Net Quantity rather than generic defaults.',
      severity: 'high',
      isMandatoryLaw: true,
      legalReference: 'Legal Metrology (Packaged Commodities) Rules, 2011 & E-Commerce Rules Rule 6(5)',
    });
    upsertCheck('EXTERNAL_STOCK_IMAGES_UNVERIFIED', (clientContext.productsWithExternalStockImages || 0) > 0, {
      category: 'Copyright & Licensing',
      title: `${clientContext.productsWithExternalStockImages} Product(s) Use Unverified External Stock Images`,
      detail: 'Replace third-party Unsplash/stock URLs with owned product photography or brand-authorized assets and record license source.',
      severity: 'high',
      isMandatoryLaw: true,
      legalReference: 'Copyright Act, 1957 & Trade Marks Act, 1999',
    });
    upsertCheck('UNSUPPORTED_PROMO_CLAIMS', (clientContext.productsWithRiskyClaims || 0) > 0, {
      category: 'Advertising Compliance',
      title: `${clientContext.productsWithRiskyClaims} Product(s) Contain Potentially Unsupported Promotional Claims`,
      detail: 'Review flagged superlative or absolute guarantee wording ("100% genuine", "lowest price", "No. 1", "authorized dealer").',
      severity: 'high',
      isMandatoryLaw: true,
      legalReference: 'Consumer Protection Act, 2019 & CCPA Guidelines',
    });
    upsertCheck('PRODUCT_ALT_TEXT_GAPS', (clientContext.productsMissingAltText || 0) > 0, {
      category: 'Accessibility',
      title: `${clientContext.productsMissingAltText} Product(s) Missing Descriptive Image Alt Text`,
      detail: 'Add meaningful alt text (or review AI suggestions) for product images to improve accessibility.',
      severity: 'low',
      isMandatoryLaw: false,
      legalReference: 'RPwD Act Accessibility & WCAG 2.1 Best Practice',
    });
  }

  state.issues = detected;
  if (actor) {
    appendComplianceAudit(state, actor, 'compliance.monitor_scan_run', 'compliance_issues', null, {
      totalChecks: detected.length,
      openCount: detected.filter((i) => i.status !== 'resolved').length,
    });
  }
  saveState(state);

  const openIssues = detected.filter((i) => i.status === 'open' || i.status === 'in_progress');
  const criticalOpenCount = openIssues.filter((i) => i.severity === 'critical').length;
  const highOpenCount = openIssues.filter((i) => i.severity === 'high').length;
  const mediumOpenCount = openIssues.filter((i) => i.severity === 'medium').length;
  const lowOpenCount = openIssues.filter((i) => i.severity === 'low' || i.severity === 'best_practice').length;
  const totalChecksCount = Math.max(8, detected.length);
  const verifiedChecksCount = Math.max(0, totalChecksCount - openIssues.length);

  // Strictly refuse to display "verified_ready" / 100% badge unless EVERY mandatory check AND owner/counsel verification passed
  const canShowVerifiedBadge =
    openIssues.length === 0 &&
    state.profile.isBusinessIdentityVerified &&
    state.profile.isGrievanceOfficerVerified &&
    state.profile.legalCounselReviewed;

  const overallStatus: ComplianceMonitorSummary['overallStatus'] =
    criticalOpenCount > 0 || highOpenCount > 0
      ? 'action_required'
      : canShowVerifiedBadge
      ? 'verified_ready'
      : 'pending_verification';

  return {
    overallStatus,
    verifiedChecksCount,
    totalChecksCount,
    criticalOpenCount,
    highOpenCount,
    mediumOpenCount,
    lowOpenCount,
    pendingTasksCount: openIssues.length,
    canShowVerifiedBadge,
    disclaimer:
      'Automated compliance checks assist operational readiness and do not constitute formal legal certification under Indian law. Review with qualified Indian legal counsel.',
    scannedAt: nowIso,
    issues: detected,
  };
}

export function updateComplianceIssueAdmin(
  issueId: string,
  patch: {
    status?: ComplianceIssueRecord['status'];
    responsibleAdmin?: string;
    dueDate?: string | null;
    remediationNotes?: string;
  },
  actor: ComplianceActor
): ComplianceIssueRecord {
  const state = loadState();
  const target = state.issues.find((i) => i.id === issueId || i.code === issueId);
  if (!target) throw new Error('Compliance issue not found.');
  const nowIso = new Date().toISOString();
  if (patch.status) {
    target.status = patch.status;
    target.resolvedAt = patch.status === 'resolved' ? nowIso : null;
  }
  if (patch.responsibleAdmin !== undefined) {
    target.responsibleAdmin = String(patch.responsibleAdmin).trim().slice(0, 120) || null;
  }
  if (patch.dueDate !== undefined) {
    target.dueDate = patch.dueDate ? String(patch.dueDate).slice(0, 10) : null;
  }
  if (patch.remediationNotes !== undefined) {
    target.remediationNotes = String(patch.remediationNotes).trim().slice(0, 1500) || null;
  }
  target.updatedAt = nowIso;

  appendComplianceAudit(state, actor, 'compliance.issue_updated', 'compliance_issues', target.id, {
    code: target.code,
    status: target.status,
    responsibleAdmin: target.responsibleAdmin,
    dueDate: target.dueDate,
  });
  saveState(state);
  return target;
}

export function listComplianceAuditLogs(limit = 150): ComplianceAuditLogEntry[] {
  return loadState().auditLogs.slice(0, Math.min(500, Math.max(1, limit)));
}
