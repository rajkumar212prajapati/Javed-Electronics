import type { Role } from './index';

export type InternalRegistrationStatus =
  | 'pending_hr_approval'
  | 'approved'
  | 'rejected';

export type InternalGender = 'male' | 'female' | 'other' | 'prefer_not_to_say';
export type InternalMaritalStatus = 'single' | 'married' | 'divorced' | 'widowed';

export interface InternalAccessModuleOption {
  id: string;
  label: string;
  description: string;
}

export const INTERNAL_ACCESS_MODULES: InternalAccessModuleOption[] = [
  { id: 'orders', label: 'Orders & View Panel', description: 'View and track assigned store orders' },
  { id: 'pos', label: 'POS Billing Terminal', description: 'Operate retail store counter billing' },
  { id: 'warehouse_wms', label: 'Warehouse & WMS', description: 'Picking, packing, and inventory ops' },
  { id: 'delivery_dispatch', label: 'Dispatch & Rider Control', description: 'Assign riders, verify OTP & dispatch' },
  { id: 'finance_accounting', label: 'Finance & COD Desk', description: 'Ledger, payouts, and COD verification' },
  { id: 'catalogue', label: 'Catalogue & Pricing', description: 'Products, stock, and categories' },
  { id: 'marketing_studio', label: 'StudioOS & Marketing', description: 'Campaigns, coupons, SEO & live chat' },
  { id: 'employee_hr', label: 'HR & Staff Directory', description: 'Employee onboarding, reviews & transfers' },
  { id: 'crm_support', label: 'CRM & Customer Support', description: 'Tickets, escalations, and live chat' },
];

export interface InternalOperationalRoleOption {
  role: Role;
  label: string;
  department:
    | 'dispatch'
    | 'finance'
    | 'store'
    | 'catalogue'
    | 'marketing'
    | 'warehouse'
    | 'service'
    | 'hr'
    | 'executive'
    | 'delivery';
  defaultModules: string[];
}

export const INTERNAL_OPERATIONAL_ROLE_OPTIONS: InternalOperationalRoleOption[] = [
  {
    role: 'store_manager',
    label: 'Store Manager',
    department: 'store',
    defaultModules: ['orders', 'pos', 'catalogue', 'delivery_dispatch'],
  },
  {
    role: 'outlet_owner',
    label: 'Outlet / Franchise Owner',
    department: 'store',
    defaultModules: ['orders', 'pos', 'catalogue', 'finance_accounting'],
  },
  {
    role: 'franchise_manager',
    label: 'Franchise Operations Manager',
    department: 'store',
    defaultModules: ['orders', 'catalogue', 'delivery_dispatch'],
  },
  {
    role: 'pos_user',
    label: 'POS Billing User',
    department: 'store',
    defaultModules: ['pos', 'orders'],
  },
  {
    role: 'inventory_manager',
    label: 'Inventory / Warehouse Manager',
    department: 'warehouse',
    defaultModules: ['warehouse_wms', 'catalogue', 'orders'],
  },
  {
    role: 'mother_hub_admin',
    label: 'Mother Hub Admin',
    department: 'warehouse',
    defaultModules: ['warehouse_wms', 'catalogue', 'delivery_dispatch', 'orders'],
  },
  {
    role: 'mother_hub_user',
    label: 'Mother Hub / WMS Operator',
    department: 'warehouse',
    defaultModules: ['warehouse_wms', 'orders'],
  },
  {
    role: 'dispatch_manager',
    label: 'Dispatch Manager',
    department: 'dispatch',
    defaultModules: ['delivery_dispatch', 'orders'],
  },
  {
    role: 'dispatch_staff',
    label: 'Dispatch Staff',
    department: 'dispatch',
    defaultModules: ['delivery_dispatch', 'orders'],
  },
  {
    role: 'delivery_staff',
    label: 'Delivery Rider (In-House)',
    department: 'delivery',
    defaultModules: ['delivery_dispatch'],
  },
  {
    role: 'finance_admin',
    label: 'Finance Admin',
    department: 'finance',
    defaultModules: ['finance_accounting', 'orders'],
  },
  {
    role: 'finance_manager',
    label: 'Finance Manager',
    department: 'finance',
    defaultModules: ['finance_accounting', 'orders'],
  },
  {
    role: 'finance_staff',
    label: 'Finance Staff',
    department: 'finance',
    defaultModules: ['finance_accounting'],
  },
  {
    role: 'catalogue_manager',
    label: 'Catalogue Manager',
    department: 'catalogue',
    defaultModules: ['catalogue'],
  },
  {
    role: 'category_manager',
    label: 'Category Manager',
    department: 'catalogue',
    defaultModules: ['catalogue'],
  },
  {
    role: 'marketing_manager',
    label: 'Marketing / StudioOS Manager',
    department: 'marketing',
    defaultModules: ['marketing_studio', 'crm_support'],
  },
  {
    role: 'marketing_staff',
    label: 'Marketing Staff / Customer Executive',
    department: 'marketing',
    defaultModules: ['marketing_studio', 'crm_support'],
  },
  {
    role: 'hr_manager',
    label: 'HR Manager',
    department: 'hr',
    defaultModules: ['employee_hr'],
  },
  {
    role: 'crm_manager',
    label: 'CRM Manager',
    department: 'executive',
    defaultModules: ['crm_support', 'orders'],
  },
  {
    role: 'crm_agent',
    label: 'CRM Support Agent',
    department: 'executive',
    defaultModules: ['crm_support', 'orders'],
  },
  {
    role: 'service_provider',
    label: 'Service Provider Lead',
    department: 'service',
    defaultModules: ['orders'],
  },
  {
    role: 'service_man',
    label: 'Service Technician',
    department: 'service',
    defaultModules: ['orders'],
  },
];

export interface InternalStaffRegistrationApplication {
  id: string;
  applicationRef: string;
  createdAt: string;
  status: InternalRegistrationStatus;

  // Step 1: Identity, Contact & Address
  fullName: string;
  email: string;
  mobileNumber: string;
  mobileVerified: boolean;
  mobileVerifiedE164?: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;

  // Step 2: KYC, Personal & Credentials
  aadhaarNumber: string;
  aadhaarDocName?: string;
  aadhaarDocDataUrl?: string;
  panNumber: string;
  panDocName?: string;
  panDocDataUrl?: string;
  gender: InternalGender;
  dateOfBirth: string;
  maritalStatus: InternalMaritalStatus;
  alternateEmail: string;
  confirmMobileNumber: string;
  passwordHash: string;

  // Consent metadata
  consentAcceptedAt: string;
  consentAcknowledgementText: string;

  // HR Approval / Assignment fields
  assignedEmployeeId?: string;
  assignedStoreId?: string;
  assignedStoreName?: string;
  assignedRole?: Role;
  assignedDepartment?: string;
  assignedAccessModules?: string[];
  linkedAccountId?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewRemarks?: string;
}

export interface SubmitInternalStaffApplicationPayload {
  fullName: string;
  email: string;
  mobileNumber: string;
  mobileVerified: boolean;
  mobileVerifiedE164?: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  aadhaarNumber: string;
  aadhaarDocName?: string;
  aadhaarDocDataUrl?: string;
  panNumber: string;
  panDocName?: string;
  panDocDataUrl?: string;
  gender: InternalGender;
  dateOfBirth: string;
  maritalStatus: InternalMaritalStatus;
  alternateEmail: string;
  confirmMobileNumber: string;
  password: string;
  consentAcknowledgementText: string;
}

export function maskAadhaar(num?: string): string {
  const digits = String(num || '').replace(/\D/g, '');
  if (digits.length < 4) return digits || '—';
  return `XXXX XXXX ${digits.slice(-4)}`;
}

export function maskPan(pan?: string): string {
  const clean = String(pan || '').trim().toUpperCase();
  if (clean.length < 4) return clean || '—';
  return `${clean.slice(0, 2)}XXXXX${clean.slice(-3)}`;
}
