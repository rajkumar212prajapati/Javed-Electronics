export type ConsentPurpose =
  | 'registration_terms'
  | 'privacy_notice'
  | 'checkout_order'
  | 'marketing_whatsapp'
  | 'marketing_email'
  | 'newsletter'
  | 'vendor_onboarding'
  | 'rider_kyc'
  | 'employee_onboarding'
  | 'service_enquiry'
  | 'grievance_submission';

export type CookieCategory = 'essential' | 'analytics' | 'functional' | 'marketing';

export type CookieConsentAction = 'accept_all' | 'reject_non_essential' | 'customize';

export interface CookiePreferencesRecord {
  id: string;
  visitorId: string;
  userId?: string | null;
  essential: true;
  analytics: boolean;
  functional: boolean;
  marketing: boolean;
  consentAction: CookieConsentAction;
  policyVersion: string;
  ipAddress?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserGranularConsentRecord {
  id: string;
  userId: string;
  userRole: string;
  purpose: ConsentPurpose;
  isMandatory: boolean;
  sourceForm: string;
  policyType: string;
  policyVersionId?: string | null;
  policyVersionLabel: string;
  consentStatus: 'granted' | 'withdrawn';
  grantedAt: string;
  withdrawnAt?: string | null;
  withdrawalReason?: string | null;
  ipAddress?: string | null;
}

export interface BusinessComplianceProfile {
  legalBusinessName: string;
  brandName: string;
  registeredAddress: string;
  supportEmail: string;
  supportPhone: string;
  gstin: string;
  websiteDomain: string;
  privacyContactEmail: string;
  grievanceOfficerName: string;
  grievanceOfficerDesignation: string;
  grievanceOfficerEmail: string;
  grievanceOfficerPhone: string;
  grievanceWorkingHours: string;
  acknowledgmentSlaHours: number;
  resolutionSlaDays: number;
  nchHelpline: string;
  isBusinessIdentityVerified: boolean;
  isGrievanceOfficerVerified: boolean;
  legalCounselReviewed: boolean;
  updatedBy?: string | null;
  updatedAt: string;
}

export type GrievanceCategory =
  | 'defective_or_spurious_product'
  | 'refund_or_cancellation_delay'
  | 'delivery_or_open_box_dispute'
  | 'service_warranty_dispute'
  | 'privacy_or_dpdp_data_request'
  | 'seller_or_pricing_complaint'
  | 'other';

export type GrievanceStatus =
  | 'open'
  | 'acknowledged'
  | 'in_progress'
  | 'resolved'
  | 'escalated'
  | 'closed';

export interface GrievanceStatusHistoryEntry {
  id: string;
  grievanceId: string;
  previousStatus?: GrievanceStatus | null;
  newStatus: GrievanceStatus;
  actorId: string;
  actorName: string;
  actorRole: string;
  note: string;
  createdAt: string;
}

export interface GrievanceComplaintRecord {
  id: string;
  ticketNumber: string;
  userId?: string | null;
  complainantName: string;
  complainantPhone: string;
  complainantEmail?: string | null;
  orderOrServiceRef?: string | null;
  category: GrievanceCategory;
  description: string;
  status: GrievanceStatus;
  assignedToId?: string | null;
  assignedToName?: string | null;
  acknowledgedAt?: string | null;
  acknowledgeDueAt: string;
  resolveDueAt: string;
  resolvedAt?: string | null;
  resolutionNotes?: string | null;
  recordedCopyHash: string;
  createdAt: string;
  updatedAt: string;
  history: GrievanceStatusHistoryEntry[];
}

export type DataDeletionStatus =
  | 'pending'
  | 'in_review'
  | 'anonymized'
  | 'completed'
  | 'rejected_statutory_hold';

export interface DataDeletionRequestRecord {
  id: string;
  requestNumber: string;
  userId: string;
  userName: string;
  userContactMasked: string;
  reason: string;
  status: DataDeletionStatus;
  statutoryRetentionNote: string;
  requestedAt: string;
  dueAt: string;
  processedById?: string | null;
  processedByName?: string | null;
  processedAt?: string | null;
  adminNotes?: string | null;
}

export interface ThirdPartyIntegrationRecord {
  id: string;
  name: string;
  category: CookieCategory;
  provider: string;
  dataShared: string;
  purpose: string;
  processingLocation: string;
  consentRequired: boolean;
  securityImplications: string;
  dataRetention: string;
  privacyPolicyUrl: string;
  isActive: boolean;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  updatedAt: string;
}

export type ComplianceSeverity = 'critical' | 'high' | 'medium' | 'low' | 'best_practice';

export interface ComplianceIssueRecord {
  id: string;
  code: string;
  category: string;
  title: string;
  detail: string;
  severity: ComplianceSeverity;
  isMandatoryLaw: boolean;
  legalReference: string;
  status: 'open' | 'in_progress' | 'resolved' | 'accepted_risk';
  responsibleAdmin?: string | null;
  dueDate?: string | null;
  remediationNotes?: string | null;
  detectedAt: string;
  resolvedAt?: string | null;
  updatedAt: string;
}

export interface ComplianceAuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  details: Record<string, unknown>;
  ipAddress?: string | null;
  createdAt: string;
}

export interface ReviewReportRecord {
  id: string;
  reviewId: string;
  productId: string;
  reportedByUserId?: string | null;
  reason: 'spam' | 'fake_or_unverified' | 'abusive' | 'irrelevant' | 'conflict_of_interest';
  details?: string | null;
  status: 'open' | 'dismissed' | 'removed';
  moderatedBy?: string | null;
  moderatedAt?: string | null;
  createdAt: string;
}

export interface AdvertisingClaimWarning {
  phrase: string;
  rule: string;
  severity: 'high' | 'medium';
  suggestion: string;
}

export interface ImageCopyrightAuditItem {
  url: string;
  sourceType: 'owned_upload' | 'brand_authorized' | 'stock_third_party' | 'unknown_external';
  riskLevel: 'safe' | 'warning' | 'high_risk';
  reason: string;
}

export interface ComplianceMonitorSummary {
  overallStatus: 'action_required' | 'pending_verification' | 'verified_ready';
  verifiedChecksCount: number;
  totalChecksCount: number;
  criticalOpenCount: number;
  highOpenCount: number;
  mediumOpenCount: number;
  lowOpenCount: number;
  pendingTasksCount: number;
  canShowVerifiedBadge: boolean;
  disclaimer: string;
  scannedAt: string;
  issues: ComplianceIssueRecord[];
}
