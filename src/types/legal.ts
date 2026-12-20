export type LegalDocumentType =
  | 'terms'
  | 'privacy'
  | 'refund'
  | 'cancellation'
  | 'shipping'
  | 'cookie'
  | 'other';

export type LegalDocumentStatus = 'draft' | 'published' | 'unpublished' | 'archived';

export interface LegalDocumentTypeMeta {
  id: LegalDocumentType;
  label: string;
  shortLabel: string;
  defaultMandatory: boolean;
  policyModalKey: string;
}

export const LEGAL_DOCUMENT_TYPES: LegalDocumentTypeMeta[] = [
  {
    id: 'terms',
    label: 'Terms & Conditions',
    shortLabel: 'Terms',
    defaultMandatory: true,
    policyModalKey: 'terms',
  },
  {
    id: 'privacy',
    label: 'Privacy and Policy',
    shortLabel: 'Privacy',
    defaultMandatory: true,
    policyModalKey: 'privacy',
  },
  {
    id: 'refund',
    label: 'Refund Policy',
    shortLabel: 'Refund',
    defaultMandatory: false,
    policyModalKey: 'returns',
  },
  {
    id: 'cancellation',
    label: 'Cancellation Policy',
    shortLabel: 'Cancellation',
    defaultMandatory: false,
    policyModalKey: 'returns',
  },
  {
    id: 'shipping',
    label: 'Shipping & Delivery Policy',
    shortLabel: 'Shipping',
    defaultMandatory: false,
    policyModalKey: 'shipping',
  },
  {
    id: 'cookie',
    label: 'Cookie Policy',
    shortLabel: 'Cookies',
    defaultMandatory: false,
    policyModalKey: 'cookie',
  },
  {
    id: 'other',
    label: 'Other Legal Document',
    shortLabel: 'Other',
    defaultMandatory: false,
    policyModalKey: 'about',
  },
];

export interface LegalDocumentVersion {
  id: string;
  documentId: string;
  versionNumber: number;
  title: string;
  documentType: LegalDocumentType;
  contentHtml: string;
  contentText: string;
  contentHash: string;
  effectiveDate: string; // YYYY-MM-DD
  status: LegalDocumentStatus;
  restoredFromVersionId?: string | null;
  createdBy: string;
  createdAt: string;
  publishedAt?: string | null;
  publishedBy?: string | null;
  archivedAt?: string | null;
  archivedBy?: string | null;
  acceptanceCount?: number;
}

export interface LegalDocument {
  id: string;
  slug: string;
  documentType: LegalDocumentType;
  title: string;
  isMandatory: boolean;
  applicableRoles: string[];
  activeVersionId?: string | null;
  currentVersionNumber: number;
  status: LegalDocumentStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  activeVersion?: LegalDocumentVersion | null;
  versions?: LegalDocumentVersion[];
}

export interface PublishedLegalDocumentView {
  documentId: string;
  slug: string;
  documentType: LegalDocumentType;
  title: string;
  isMandatory: boolean;
  applicableRoles: string[];
  versionId: string;
  versionNumber: number;
  contentHtml: string;
  contentText: string;
  contentHash: string;
  effectiveDate: string;
  publishedAt: string;
  publishedBy: string;
}

export interface TermsAcceptanceLog {
  id: string;
  userId: string;
  userName: string;
  userIdentifier: string;
  userRole: string;
  documentId: string;
  documentVersionId: string;
  documentType: LegalDocumentType;
  documentTitle?: string;
  acceptedVersion: number;
  documentContentHash: string;
  acceptanceStatus: 'accepted' | 'superseded' | 'pending';
  acceptedAt: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  legalHold: boolean;
  legalHoldReason?: string | null;
  retentionEligibleAt?: string | null;
}

export interface UserConsentStatusResponse {
  ok: boolean;
  compliant: boolean;
  requiredDocuments: PublishedLegalDocumentView[];
  missingDocuments: PublishedLegalDocumentView[];
  acceptedHistory: TermsAcceptanceLog[];
}

export interface LegalDocumentAuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  documentId?: string | null;
  versionId?: string | null;
  details: Record<string, unknown>;
  ipAddress?: string | null;
  createdAt: string;
}

export interface LegalExportLog {
  id: string;
  exportedById: string;
  exportedByName: string;
  exportedByRole: string;
  exportedAt: string;
  recordCount: number;
  filters: Record<string, unknown>;
  status: 'success' | 'failed';
  errorMessage?: string | null;
  fileName?: string | null;
}

export interface LegalRetentionSettings {
  retentionDays: number;
  autoCleanupEnabled: boolean;
  preserveActiveVersionConsents: boolean;
  preserveLegalHold: boolean;
  dpdpReviewAcknowledged: boolean;
  dpdpReviewNotes: string;
  lastCleanupAt?: string | null;
  lastDeletedCount: number;
  updatedBy?: string | null;
  updatedAt: string;
}

export interface LegalRetentionRunLog {
  id: string;
  triggeredById: string;
  triggeredByName: string;
  triggerMode: 'scheduled' | 'manual';
  startedAt: string;
  completedAt?: string | null;
  retentionDaysApplied: number;
  eligibleCount: number;
  deletedCount: number;
  preservedCount: number;
  status: 'success' | 'skipped' | 'failed';
  errorMessage?: string | null;
}

export interface ConsentTrackerStats {
  totalRegisteredUsers: number;
  totalAcceptedUsers: number;
  pendingUsers: number;
  acceptancePercentage: number;
  totalConsentRecords: number;
  recentlyAcceptedCount24h: number;
}

export interface ConsentTrackerRow {
  rowId: string;
  userId: string;
  userName: string;
  email: string;
  role: string;
  documentId: string;
  documentType: LegalDocumentType;
  documentTitle: string;
  versionId?: string;
  versionNumber: number;
  documentContentHash: string;
  status: 'accepted' | 'pending' | 'superseded';
  acceptedAt: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  legalHold: boolean;
  legalHoldReason?: string | null;
  retentionEligibleAt?: string | null;
}
