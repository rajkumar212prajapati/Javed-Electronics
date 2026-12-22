// ============================================================================
// SHARED TYPES: OPERATIONAL EMPLOYEE REGISTRATION, KYC, BANK & TRANSFER SYSTEM
// ============================================================================

export type EmploymentType = 'permanent' | 'contract' | 'temporary';

export type EmployeeAccountApprovalStatus =
  | 'draft'
  | 'pending_hr_approval'
  | 'approved'
  | 'rejected'
  | 'suspended'
  | 'inactive';

export type EmployeeKycStatus =
  | 'not_submitted'
  | 'pending_verification'
  | 'verified'
  | 'rejected'
  | 'resubmission_required';

export type EmployeeBankVerificationStatus =
  | 'pending'
  | 'verified'
  | 'rejected'
  | 'verification_failed';

export type KycDocumentCategory =
  | 'kyc'
  | 'identity'
  | 'address'
  | 'bank'
  | 'profile'
  | 'transfer_support'
  | 'other';

export type KycDocumentType =
  | 'aadhaar_card'
  | 'pan_card'
  | 'driving_licence'
  | 'voter_id'
  | 'passport'
  | 'address_proof'
  | 'bank_passbook'
  | 'cancelled_cheque'
  | 'bank_statement'
  | 'profile_photo'
  | 'other_hr_approved';

export type TransferChangeType =
  | 'change_working_role'
  | 'change_department'
  | 'change_designation'
  | 'change_city'
  | 'change_zone'
  | 'transfer_store_warehouse'
  | 'change_reporting_manager'
  | 'add_additional_role'
  | 'remove_existing_role'
  | 'add_additional_store_access'
  | 'remove_store_access'
  | 'change_employment_status';

export type TransferApprovalStatus =
  | 'pending_approval'
  | 'approved_scheduled'
  | 'applied'
  | 'rejected'
  | 'cancelled';

export interface EmployeeKycDocumentRecord {
  id: string;
  employeeId: string;
  documentCategory: KycDocumentCategory;
  documentType: KycDocumentType;
  fileName: string;
  mimeType: 'image/jpeg' | 'image/jpg' | 'image/png' | 'application/pdf';
  fileSizeBytes: number;
  storageBucket: string;
  storageObjectPath: string; // Private path only (never public URL)
  sha256Checksum: string;
  verificationStatus: EmployeeKycStatus;
  rejectionReason?: string;
  resubmissionOfDocumentId?: string;
  uploadedBy: string;
  uploadedAt: string;
  verifiedBy?: string;
  verifiedAt?: string;
}

export interface EmployeeDocumentVerificationRecord {
  id: string;
  documentId: string;
  employeeId: string;
  previousStatus: EmployeeKycStatus;
  newStatus: EmployeeKycStatus;
  remarks?: string;
  verifiedBy: string;
  verifiedByRole: string;
  verifiedAt: string;
}

export interface EmployeeBankDetailRecord {
  id: string;
  employeeId: string;
  accountHolderName: string;
  accountNumberMasked: string; // Always masked in standard views (e.g. XXXXXXXX4821)
  accountNumberHash: string;
  ifscCode: string;
  bankName: string;
  branchName: string;
  proofDocumentId?: string;
  verificationStatus: EmployeeBankVerificationStatus;
  isActive: boolean;
  isChangeRequest: boolean;
  supersedesBankDetailId?: string;
  changeReason?: string;
  submittedBy: string;
  submittedAt: string;
  verifiedBy?: string;
  verifiedAt?: string;
  rejectionReason?: string;
}

export interface EmployeeBankVerificationRecord {
  id: string;
  bankDetailId: string;
  employeeId: string;
  previousStatus: EmployeeBankVerificationStatus;
  newStatus: EmployeeBankVerificationStatus;
  verificationMethod: string;
  remarks?: string;
  reviewedBy: string;
  reviewedByRole: string;
  reviewedAt: string;
}

export interface EmployeeAssignmentSnapshot {
  employeeCode?: string;
  department?: string;
  designation?: string;
  officialRoleId?: string;
  additionalRoleIds: string[];
  reportingManagerId?: string;
  reportingManagerName?: string;
  assignedCity?: string;
  assignedZone?: string;
  assignedStoreIds: string[];
  assignedWarehouseIds: string[];
  accountApprovalStatus: EmployeeAccountApprovalStatus;
  employmentType: EmploymentType;
}

export interface EmployeeTransferRequestRecord {
  id: string;
  requestCode: string;
  employeeId: string;
  employeeCode?: string;
  employeeName: string;
  changeTypes: TransferChangeType[];
  existingAssignment: EmployeeAssignmentSnapshot;
  proposedAssignment: EmployeeAssignmentSnapshot;
  effectiveDate: string; // YYYY-MM-DD
  reason: string;
  supportingDocumentId?: string;
  requiresHigherAuthority: boolean;
  initiatedBy: string;
  initiatedByRole: string;
  initiatedAt: string;
  approvalStatus: TransferApprovalStatus;
  reviewedBy?: string;
  reviewedByRole?: string;
  reviewedAt?: string;
  reviewRemarks?: string;
  appliedAt?: string;
}

export interface EmployeeTransferHistoryRecord {
  id: string;
  transferRequestId: string;
  employeeId: string;
  changeTypes: TransferChangeType[];
  previousAssignment: EmployeeAssignmentSnapshot;
  newAssignment: EmployeeAssignmentSnapshot;
  effectiveDate: string;
  reason: string;
  initiatedBy: string;
  approvedBy: string;
  approvedByRole: string;
  permissionsRecalculated: boolean;
  outdatedAccessRevoked: boolean;
  appliedAt: string;
}

export interface EmployeeRoleHistoryRecord {
  id: string;
  employeeId: string;
  previousPrimaryRole?: string;
  newPrimaryRole?: string;
  previousAdditionalRoles: string[];
  newAdditionalRoles: string[];
  changeSource: 'hr_approval' | 'transfer_approved' | 'admin_update' | 'revocation';
  referenceId?: string;
  reason?: string;
  changedBy: string;
  changedByRole: string;
  changedAt: string;
}

export interface EmployeeLocationHistoryRecord {
  id: string;
  employeeId: string;
  previousCity?: string;
  newCity?: string;
  previousZone?: string;
  newZone?: string;
  previousStoreIds: string[];
  newStoreIds: string[];
  previousWarehouseIds: string[];
  newWarehouseIds: string[];
  changeSource: 'hr_approval' | 'transfer_approved' | 'admin_update';
  referenceId?: string;
  reason?: string;
  changedBy: string;
  changedByRole: string;
  changedAt: string;
}

export interface EmployeeEmploymentHistoryRecord {
  id: string;
  employeeId: string;
  eventType: string;
  previousState?: Record<string, unknown>;
  newState?: Record<string, unknown>;
  reason?: string;
  actorId: string;
  actorRole: string;
  occurredAt: string;
}

export interface EmployeeApprovalHistoryRecord {
  id: string;
  employeeId: string;
  workflowType: 'account_approval' | 'kyc_verification' | 'bank_verification' | 'transfer_approval';
  decision: 'approved' | 'rejected' | 'resubmission_required' | 'suspended' | 'reactivated';
  assignedSnapshot: Record<string, unknown>;
  remarks?: string;
  decidedBy: string;
  decidedByRole: string;
  decidedAt: string;
}

export interface OperationalEmployeeRecord {
  id: string;
  employeeCode?: string; // Assigned/verified by HR
  fullName: string;
  mobileNumber: string;
  mobileVerified: boolean;
  email: string;
  emailVerified: boolean;
  dateOfBirth?: string;
  profilePhotoDocumentId?: string;
  avatarUrl?: string;
  alternatePhone?: string;
  isMobileOnWhatsapp?: boolean;
  whatsappNumber?: string;
  residentialAddress: string;
  state?: string;
  district?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bloodGroup?: string;
  bio?: string;
  // Work Information (Requested at Registration)
  companyEntity: string;
  requestedCity: string;
  requestedZone: string;
  preferredStoreId?: string;
  employmentType: EmploymentType;
  joiningDate?: string;
  // HR-Assigned Official Placement (Null/empty until HR approves)
  department?: string;
  designation?: string;
  officialRoleId?: string;
  additionalRoleIds: string[];
  reportingManagerId?: string;
  reportingManagerName?: string;
  assignedCity?: string;
  assignedZone?: string;
  assignedStoreIds: string[];
  assignedWarehouseIds: string[];
  customPermissions?: Record<string, string[]>;
  // Three Independent Status Workflows
  accountApprovalStatus: EmployeeAccountApprovalStatus;
  kycStatus: EmployeeKycStatus;
  bankVerificationStatus: EmployeeBankVerificationStatus;
  payoutEligible: boolean;
  dashboardAccessEnabled: boolean;
  // Masked Sensitive IDs (never raw Aadhaar/PAN in standard UI)
  aadhaarMasked?: string;
  panMasked?: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OperationalEmployeeRegistrationInput {
  fullName: string;
  mobileNumber: string;
  mobileVerificationOtp?: string;
  firebasePhoneProofToken?: string;
  email: string;
  emailVerificationOtp?: string;
  password: string;
  dateOfBirth?: string;
  residentialAddress: string;
  companyEntity: string;
  requestedCity: string;
  requestedZone: string;
  preferredStoreId?: string;
  employmentType?: EmploymentType;
  joiningDate?: string;
  hrProvidedEmployeeId?: string;
  aadhaarNumber?: string;
  panNumber?: string;
  bankDetails?: {
    accountHolderName: string;
    accountNumber: string;
    confirmAccountNumber: string;
    ifscCode: string;
    bankName: string;
    branchName: string;
  };
  documents?: Array<{
    documentCategory: KycDocumentCategory;
    documentType: KycDocumentType;
    fileName: string;
    mimeType: 'image/jpeg' | 'image/jpg' | 'image/png' | 'application/pdf';
    base64Content: string;
  }>;
  // NOTE: Role/department/permissions are intentionally OMITTED and rejected if injected!
}

export interface EmployeeProfileFullResponse {
  employee: OperationalEmployeeRecord;
  documents: EmployeeKycDocumentRecord[];
  documentVerifications: EmployeeDocumentVerificationRecord[];
  bankDetails: EmployeeBankDetailRecord[];
  bankVerifications: EmployeeBankVerificationRecord[];
  transferRequests: EmployeeTransferRequestRecord[];
  transferHistory: EmployeeTransferHistoryRecord[];
  roleHistory: EmployeeRoleHistoryRecord[];
  locationHistory: EmployeeLocationHistoryRecord[];
  employmentHistory: EmployeeEmploymentHistoryRecord[];
  approvalHistory: EmployeeApprovalHistoryRecord[];
  canViewBankDetails: boolean;
  canApproveKyc: boolean;
  canApproveBank: boolean;
  canApproveAccount: boolean;
  canInitiateTransfer: boolean;
  canApproveTransfer: boolean;
}
