export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'assign'
  | 'accept'
  | 'reject'
  | 'process'
  | 'approve'
  | 'cancel'
  | 'refund'
  | 'export'
  | 'import'
  | 'override'
  | 'manage'
  | 'publish'
  | 'configure';

export const ALL_PERMISSION_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'delete',
  'assign',
  'accept',
  'reject',
  'process',
  'approve',
  'cancel',
  'refund',
  'export',
  'import',
  'override',
  'manage',
  'publish',
  'configure',
];

export const PERMISSION_ACTION_META: Record<
  PermissionAction,
  { label: string; shortLabel: string; description: string }
> = {
  view: { label: 'View', shortLabel: 'View', description: 'Can view records and screens' },
  create: { label: 'Create', shortLabel: 'Create', description: 'Can create new records' },
  edit: { label: 'Edit', shortLabel: 'Edit', description: 'Can modify existing records' },
  delete: { label: 'Delete', shortLabel: 'Delete', description: 'Can delete records' },
  assign: { label: 'Assign', shortLabel: 'Assign', description: 'Can assign tasks, orders, or users' },
  accept: { label: 'Accept', shortLabel: 'Accept', description: 'Can accept orders, packing, or relay tasks' },
  reject: { label: 'Reject', shortLabel: 'Reject', description: 'Can reject requests, handovers, or submissions' },
  process: { label: 'Process', shortLabel: 'Process', description: 'Can process fulfilment, packing, or delivery stages' },
  approve: { label: 'Approve', shortLabel: 'Approve', description: 'Can approve requests, transfers, or settlements' },
  cancel: { label: 'Cancel', shortLabel: 'Cancel', description: 'Can cancel eligible orders or tasks' },
  refund: { label: 'Refund', shortLabel: 'Refund', description: 'Can initiate or approve customer refunds' },
  export: { label: 'Export', shortLabel: 'Export', description: 'Can export CSV/XLSX/PDF reports' },
  import: { label: 'Import', shortLabel: 'Import', description: 'Can upload or bulk import data' },
  override: { label: 'Override', shortLabel: 'Override', description: 'Can execute audited supervisor or operational overrides' },
  manage: { label: 'Manage', shortLabel: 'Manage', description: 'Can manage module operations and policies' },
  publish: { label: 'Publish', shortLabel: 'Publish', description: 'Can publish campaigns, pages, or catalog items' },
  configure: { label: 'Configure', shortLabel: 'Config', description: 'Can change system or module configurations' },
};

export type RbacDepartment =
  | 'executive'
  | 'store'
  | 'catalogue'
  | 'warehouse'
  | 'dispatch'
  | 'finance'
  | 'marketing'
  | 'service'
  | 'vendor'
  | 'delivery'
  | 'hr'
  | 'customer';

export type RbacModuleId =
  | 'admin_overview'
  | 'orders'
  | 'returns_refunds'
  | 'pos'
  | 'catalogue'
  | 'inventory'
  | 'warehouse_wms'
  | 'dispatch'
  | 'rider_portal'
  | 'finance'
  | 'gst_taxation'
  | 'marketing_studio'
  | 'outlets'
  | 'service_store'
  | 'vendor_portal'
  | 'hr_staff'
  | 'users_governance'
  | 'rbac_security'
  | 'fraud_risk'
  | 'legal_compliance'
  | 'whatsapp_crm'
  | 'business_expansion'
  | 'influencer_affiliate'
  | 'system_settings';

export interface RbacModuleDefinition {
  id: RbacModuleId;
  name: string;
  department: RbacDepartment;
  submodules: string[];
  description: string;
  rlsProtected: boolean;
  apiProtected: boolean;
  isolationRequired: boolean;
}

export type RolePermissionMatrix = Partial<Record<RbacModuleId, PermissionAction[]>>;

export interface RbacRoleDefinition {
  id: string;
  name: string;
  description: string;
  department: RbacDepartment;
  allowedDepartments: RbacDepartment[];
  isSystem: boolean;
  isActive: boolean;
  isDeprecated?: boolean;
  canonicalRoleId?: string;
  permissions: RolePermissionMatrix;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface RbacTemporaryGrant {
  id: string;
  module: RbacModuleId;
  actions: PermissionAction[];
  expiresAt: string;
  grantedBy: string;
  grantedAt: string;
  reason: string;
  revokedAt?: string;
  revokedBy?: string;
  departmentOverride?: RbacDepartment;
}

export interface RbacResourceScope {
  department?: RbacDepartment;
  outletId?: string;
  warehouseId?: string;
  ownerRiderId?: string;
  ownerUserId?: string;
  ownerSellerId?: string;
}

export interface RbacSubject {
  id: string;
  name: string;
  email: string;
  role: string;
  additionalRoles?: string[];
  department?: RbacDepartment | string;
  allowedDepartments?: RbacDepartment[];
  outletId?: string;
  storeId?: string;
  allowedOutletIds?: string[];
  allowedWarehouseIds?: string[];
  isAuthenticated: boolean;
  isActive?: boolean;
  accountStatus?: string;
  adminApprovalStatus?: 'approved' | 'pending_admin_approval' | 'rejected';
  temporaryGrants?: RbacTemporaryGrant[];
  linkedRiderId?: string;
}

export interface RbacDecision {
  allowed: boolean;
  reason: string;
  matchedBy?: 'super_admin' | 'role_permission' | 'temporary_grant' | 'denied';
  matchedRoleId?: string;
  matchedGrantId?: string;
  module: RbacModuleId;
  action: PermissionAction;
}

export type RbacAuditEventType =
  | 'auth_login'
  | 'auth_logout'
  | 'auth_denied'
  | 'role_created'
  | 'role_updated'
  | 'role_duplicated'
  | 'role_status_changed'
  | 'permission_updated'
  | 'user_scope_updated'
  | 'temp_grant_issued'
  | 'temp_grant_revoked'
  | 'unauthorized_access'
  | 'data_create'
  | 'data_edit'
  | 'data_delete'
  | 'approval_action'
  | 'rejection_action'
  | 'export_action'
  | 'import_action'
  | 'config_change';

export interface RbacAuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  role: string;
  effectiveRoles: string[];
  eventType: RbacAuditEventType;
  action: string;
  module: RbacModuleId | 'auth' | 'routing' | 'api';
  recordRef?: string;
  department?: string;
  ipAddress: string;
  status: 'success' | 'denied' | 'error';
  detail: string;
  integrityHash: string;
}

export type AuditFindingClassification = 'KEEP' | 'CORRECT' | 'REMOVE' | 'ISOLATE' | 'MISSING';

export interface RbacPermissionConflict {
  id: string;
  severity: 'high' | 'medium' | 'low';
  classification: AuditFindingClassification;
  title: string;
  detail: string;
  affectedTarget: string;
}

export interface RbacSecurityHealthReport {
  healthScore: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  pendingApprovalUsers: number;
  totalRoles: number;
  activeRoles: number;
  deprecatedRoles: number;
  totalPermissionsGranted: number;
  excessivePrivilegeUsers: Array<{
    userId: string;
    name: string;
    email: string;
    role: string;
    reason: string;
    moduleCount: number;
  }>;
  unauthorizedAttempts24h: number;
  totalUnauthorizedAttempts: number;
  unprotectedModules: RbacModuleId[];
  rlsPolicyCoveragePct: number;
  apiPolicyCoveragePct: number;
  conflicts: RbacPermissionConflict[];
  computedAt: string;
}
