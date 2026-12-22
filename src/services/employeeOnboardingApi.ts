// ============================================================================
// CLIENT API HELPER: OPERATIONAL EMPLOYEE REGISTRATION (ZERO SELF-ROLE),
// PRIVATE KYC DOCUMENT VAULT, RESTRICTED BANK/PAYOUT & TWO-STEP TRANSFERS
// ============================================================================

import { getAdminAuthHeaders } from '../utils/adminServerAuth';
import { getOrCreateInstallationDeviceId, getStoredDeviceSessionToken } from '../utils/deviceDetection';
import type {
  EmployeeAssignmentSnapshot,
  EmployeeBankDetailRecord,
  EmployeeKycDocumentRecord,
  EmployeeProfileFullResponse,
  EmployeeTransferRequestRecord,
  EmploymentType,
  KycDocumentCategory,
  KycDocumentType,
  OperationalEmployeeRecord,
  OperationalEmployeeRegistrationInput,
  TransferChangeType,
} from '../types/employeeOnboarding';

function buildHeaders(includeJson = true): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...getAdminAuthHeaders(),
  };
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  const deviceToken = getStoredDeviceSessionToken();
  if (deviceToken) {
    headers['X-Device-Session-Token'] = deviceToken;
  }
  try {
    const devInfo = getOrCreateInstallationDeviceId();
    if (devInfo?.deviceId) headers['X-Device-Id'] = devInfo.deviceId;
  } catch {
    // ignore
  }
  return headers;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      ...buildHeaders(Boolean(init?.body)),
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      code?: string;
      rejectedFields?: string[];
    };
    err.status = res.status;
    err.code = data?.code;
    err.rejectedFields = data?.rejectedFields;
    throw err;
  }
  return data as T;
}

// ----------------------------------------------------------------------------
// 1. PUBLIC ROLE-FREE EMPLOYEE REGISTRATION & CONTACT VERIFICATION
// ----------------------------------------------------------------------------

export async function sendEmployeeRegistrationOtpApi(payload: {
  channel: 'mobile' | 'email';
  target: string;
}): Promise<{
  ok: boolean;
  maskedTarget: string;
  expiresAt: string;
  verificationHintCode?: string;
}> {
  return requestJson('/api/employees/register/send-otp', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function verifyEmployeeRegistrationOtpApi(payload: {
  channel: 'mobile' | 'email';
  target: string;
  otp: string;
}): Promise<{ ok: boolean; verified: boolean }> {
  return requestJson('/api/employees/register/verify-otp', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function registerOperationalEmployeeApi(
  payload: OperationalEmployeeRegistrationInput
): Promise<{
  ok: boolean;
  employee: OperationalEmployeeRecord;
  documents: EmployeeKycDocumentRecord[];
  bankDetail?: EmployeeBankDetailRecord;
  message: string;
}> {
  return requestJson('/api/employees/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginOperationalEmployeeApi(payload: {
  identifier: string;
  password: string;
}): Promise<{
  ok: boolean;
  token: string;
  employee: OperationalEmployeeRecord;
  assignedRoles: string[];
  assignedStoreIds: string[];
  assignedWarehouseIds: string[];
}> {
  return requestJson('/api/employees/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ----------------------------------------------------------------------------
// 2. HR / ADMIN APPROVAL, ROLE REGISTRY & SEARCH
// ----------------------------------------------------------------------------

export interface RoleRegistryOption {
  id: string;
  name: string;
  department: string;
  description: string;
  isHighPrivilege: boolean;
}

export async function fetchEmployeeRolesRegistryApi(): Promise<{
  ok: boolean;
  roles: RoleRegistryOption[];
}> {
  return requestJson('/api/employees/roles-registry');
}

export async function searchOperationalEmployeesApi(filters?: {
  q?: string;
  status?: string;
  kycStatus?: string;
  bankStatus?: string;
}): Promise<{ ok: boolean; employees: OperationalEmployeeRecord[] }> {
  const qs = new URLSearchParams();
  if (filters?.q) qs.set('q', filters.q);
  if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
  if (filters?.kycStatus && filters.kycStatus !== 'all') qs.set('kycStatus', filters.kycStatus);
  if (filters?.bankStatus && filters.bankStatus !== 'all') qs.set('bankStatus', filters.bankStatus);
  return requestJson(`/api/employees/search?${qs.toString()}`);
}

export async function fetchEmployeeProfileFullApi(
  employeeId: string
): Promise<{ ok: boolean; profile: EmployeeProfileFullResponse }> {
  return requestJson(`/api/employees/${encodeURIComponent(employeeId)}/profile`);
}

export async function approveOrRejectEmployeeApi(
  employeeId: string,
  payload: {
    decision: 'approved' | 'rejected' | 'suspended' | 'inactive';
    employeeCode?: string;
    department?: string;
    designation?: string;
    officialRoleId?: string;
    additionalRoleIds?: string[];
    reportingManagerId?: string;
    reportingManagerName?: string;
    assignedCity?: string;
    assignedZone?: string;
    assignedStoreIds?: string[];
    assignedWarehouseIds?: string[];
    employmentType?: EmploymentType;
    joiningDate?: string;
    remarks?: string;
  }
): Promise<{ ok: boolean; employee: OperationalEmployeeRecord }> {
  return requestJson(`/api/employees/${encodeURIComponent(employeeId)}/approval`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ----------------------------------------------------------------------------
// 3. PRIVATE KYC DOCUMENT UPLOAD, SIGNED VIEWING & VERIFICATION
// ----------------------------------------------------------------------------

export async function uploadEmployeeKycDocumentApi(
  employeeId: string,
  payload: {
    documentCategory: KycDocumentCategory;
    documentType: KycDocumentType;
    fileName: string;
    mimeType: string;
    base64Content: string;
    resubmissionOfDocumentId?: string;
  }
): Promise<{ ok: boolean; document: EmployeeKycDocumentRecord; employee: OperationalEmployeeRecord }> {
  return requestJson(`/api/employees/${encodeURIComponent(employeeId)}/documents`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchSignedDocumentUrlApi(
  docId: string
): Promise<{ ok: boolean; signedUrl: string; expiresAt: string; document: EmployeeKycDocumentRecord }> {
  return requestJson(`/api/employees/documents/${encodeURIComponent(docId)}/signed-url`);
}

export async function verifyEmployeeKycDocumentApi(
  docId: string,
  payload: {
    decision: 'verified' | 'rejected' | 'resubmission_required';
    remarks?: string;
  }
): Promise<{ ok: boolean; document: EmployeeKycDocumentRecord; employee: OperationalEmployeeRecord }> {
  return requestJson(`/api/employees/documents/${encodeURIComponent(docId)}/verify`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ----------------------------------------------------------------------------
// 4. RESTRICTED BANK & PAYOUT MANAGEMENT
// ----------------------------------------------------------------------------

export async function submitEmployeeBankChangeRequestApi(
  employeeId: string,
  payload: {
    accountHolderName: string;
    accountNumber: string;
    confirmAccountNumber: string;
    ifscCode: string;
    bankName: string;
    branchName: string;
    changeReason: string;
    proofDocumentId?: string;
    proofUpload?: {
      documentType: KycDocumentType;
      fileName: string;
      mimeType: string;
      base64Content: string;
    };
  }
): Promise<{ ok: boolean; bankDetail: EmployeeBankDetailRecord; employee: OperationalEmployeeRecord }> {
  return requestJson(`/api/employees/${encodeURIComponent(employeeId)}/bank/change-request`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function verifyEmployeeBankDetailApi(
  bankDetailId: string,
  payload: {
    decision: 'verified' | 'rejected' | 'verification_failed';
    remarks?: string;
    verificationMethod?: string;
  }
): Promise<{ ok: boolean; bankDetail: EmployeeBankDetailRecord; employee: OperationalEmployeeRecord }> {
  return requestJson(`/api/employees/bank/${encodeURIComponent(bankDetailId)}/verify`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ----------------------------------------------------------------------------
// 5. TWO-STEP EMPLOYEE ROLE & LOCATION TRANSFER SYSTEM
// ----------------------------------------------------------------------------

export async function fetchEmployeeTransferRequestsApi(filters?: {
  status?: string;
  employeeId?: string;
}): Promise<{ ok: boolean; transferRequests: EmployeeTransferRequestRecord[] }> {
  const qs = new URLSearchParams();
  if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
  if (filters?.employeeId) qs.set('employeeId', filters.employeeId);
  return requestJson(`/api/employees/transfers?${qs.toString()}`);
}

export async function initiateEmployeeTransferApi(
  employeeId: string,
  payload: {
    changeTypes: TransferChangeType[];
    proposed: Partial<EmployeeAssignmentSnapshot>;
    effectiveDate: string;
    reason: string;
    supportingDocumentId?: string;
  }
): Promise<{ ok: boolean; transferRequest: EmployeeTransferRequestRecord }> {
  return requestJson(`/api/employees/${encodeURIComponent(employeeId)}/transfers`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function reviewEmployeeTransferApi(
  transferId: string,
  payload: { decision: 'approve' | 'reject'; remarks?: string }
): Promise<{ ok: boolean; transferRequest: EmployeeTransferRequestRecord; employee?: OperationalEmployeeRecord }> {
  return requestJson(`/api/employees/transfers/${encodeURIComponent(transferId)}/review`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ----------------------------------------------------------------------------
// 6. SELF-SERVICE OPERATIONAL PROFILE, PHOTO, PASSWORD & EVENT DISPATCHER
// ----------------------------------------------------------------------------

export type OperationalProfileTab = 'profile' | 'password' | 'mpin';
export const OPERATIONAL_PROFILE_EVENT = 'je-operational-profile-event';

export function dispatchOperationalProfileAction(tab: OperationalProfileTab = 'profile'): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPERATIONAL_PROFILE_EVENT, { detail: { tab } }));
}

export interface SelfServiceProfilePatch {
  fullName?: string;
  mobileNumber?: string;
  alternatePhone?: string;
  isMobileOnWhatsapp?: boolean;
  whatsappNumber?: string;
  dateOfBirth?: string;
  residentialAddress?: string;
  state?: string;
  district?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bloodGroup?: string;
  bio?: string;
  avatarUrl?: string | null;
}

export async function fetchMyEmployeeProfileApi(): Promise<{
  ok: boolean;
  employee: OperationalEmployeeRecord;
}> {
  return requestJson('/api/employees/me/profile');
}

export async function updateMyEmployeeProfileApi(
  patch: SelfServiceProfilePatch
): Promise<{
  ok: boolean;
  employee: OperationalEmployeeRecord;
}> {
  return requestJson('/api/employees/me/profile', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function changeMyEmployeePasswordApi(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  return requestJson('/api/employees/me/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

