import type { PermissionAction, RbacModuleId } from './rbac';

export type OperationalModuleId =
  | 'admin_dashboard'
  | 'warehouse_wms'
  | 'inventory'
  | 'dark_store'
  | 'order_management'
  | 'purchase_management'
  | 'vendor_management'
  | 'seller_management'
  | 'rider_management'
  | 'delivery_dispatch'
  | 'finance_accounting'
  | 'returns_refunds'
  | 'crm_support'
  | 'employee_hr'
  | 'franchise_management'
  | 'campaign_management'
  | 'referral_influencer'
  | 'settings_config'
  | 'roles_permissions'
  | 'reports_data';

export type ActionConfirmationVariant = 'default' | 'danger';

export interface ActionConsentAuditRecord {
  id: string;
  userId: string;
  userName: string;
  role: string;
  module: string;
  actionName: string;
  targetRecordId: string | null;
  confirmationStatus: 'confirmed';
  timestamp: string;
  apiExecutionStatus: 'success' | 'failed';
  errorMessage?: string;
  ipAddress: string;
  deviceInfo: string;
  integrityHash: string;
  authSource: 'server_rbac_session' | 'device_session';
}

export interface ConfirmActionOptions<T = unknown> {
  /**
   * Human-readable verb phrase rendered in:
   * "You are going to {action}."
   * Example: "delete this product", "approve this order", "update inventory"
   */
  action: string;
  /** Operational module identifier or display label for audit trail */
  module?: OperationalModuleId | string;
  /** Target record ID or reference for audit logging */
  targetId?: string | number | null;
  /** Optional visual severity. Destructive keywords auto-default to 'danger'. */
  variant?: ActionConfirmationVariant;
  /** Optional RBAC permission check executed before invoking onConfirm */
  requiredPermission?: {
    module: RbacModuleId;
    action: PermissionAction;
  };
  /** Custom success toast message (optional) */
  successMessage?: string;
  /** Custom failure toast message fallback (optional) */
  errorMessage?: string;
  /** Suppress success toast if the caller already renders an inline banner (errors still surface) */
  silentSuccess?: boolean;
  /** Optional mandatory acknowledgement checkbox text shown before YES can be clicked */
  acknowledgementText?: string;
  /** Async or sync mutation handler executed ONLY after YES is clicked */
  onConfirm: () => Promise<T> | T;
  /** Optional callback executed immediately when user clicks NO / Escape / backdrop */
  onCancel?: () => void;
}

export interface ConfirmActionResult<T = unknown> {
  confirmed: boolean;
  succeeded: boolean;
  data?: T;
  error?: string;
}
