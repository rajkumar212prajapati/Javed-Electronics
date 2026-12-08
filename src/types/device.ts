export type DeviceCategory =
  | 'Android'
  | 'iPhone'
  | 'iPad'
  | 'Windows'
  | 'macOS'
  | 'Linux'
  | 'ChromeOS'
  | 'Other';

export type DeviceFormFactor = 'Mobile' | 'Tablet' | 'Desktop';

export type DeviceStatus = 'active' | 'inactive' | 'deactivated';

export type DeviceAccountStatus = 'active' | 'removed' | 'suspended';

export type DeviceSessionStatus = 'active' | 'logged_out' | 'expired' | 'revoked';

export type DeviceRiskLevel = 'normal' | 'attention_required' | 'high_risk';

export type DeviceActivityEventType =
  | 'device_registered'
  | 'login_success'
  | 'login_failed'
  | 'logout'
  | 'session_expired'
  | 'token_refreshed'
  | 'new_device_login'
  | 'account_switched'
  | 'device_deactivated'
  | 'device_reactivated'
  | 'device_association_removed'
  | 'session_revoked'
  | 'suspicious_activity';

export const DEVICE_CATEGORIES: DeviceCategory[] = [
  'Android',
  'iPhone',
  'iPad',
  'Windows',
  'macOS',
  'Linux',
  'ChromeOS',
  'Other',
];

export interface DetectedDeviceInfo {
  deviceId: string;
  deviceName: string;
  deviceCategory: DeviceCategory;
  deviceType: DeviceFormFactor;
  operatingSystem: string;
  osVersion: string;
  browser: string;
  browserVersion: string;
  browserEngine: string;
  screenResolution?: string;
  browserLanguage?: string;
  timezone?: string;
  userAgent: string;
  isPrivateOrEphemeral?: boolean;
}

export interface UserDeviceRecord {
  id: string;
  deviceId: string;
  deviceName: string;
  deviceCategory: DeviceCategory;
  deviceType: DeviceFormFactor;
  operatingSystem: string;
  osVersion: string;
  browser: string;
  browserVersion: string;
  browserEngine: string;
  screenResolution: string | null;
  browserLanguage: string | null;
  timezone: string | null;
  userAgent: string;
  lastIpAddress: string | null;
  firstRegisteredAt: string;
  lastSeenAt: string;
  deviceStatus: DeviceStatus;
  deactivatedAt: string | null;
  deactivatedBy: string | null;
  deactivationReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserDeviceAccountRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  deviceId: string;
  firstLoginAt: string;
  lastLoginAt: string;
  lastLogoutAt: string | null;
  totalLogins: number;
  accountStatus: DeviceAccountStatus;
  removedAt: string | null;
  removedBy: string | null;
}

export interface DeviceSessionRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  deviceId: string;
  sessionId: string;
  loginAt: string;
  lastActivityAt: string;
  expiresAt: string;
  logoutAt: string | null;
  sessionStatus: DeviceSessionStatus;
  revokedBy: string | null;
  revocationReason: string | null;
  ipAddress: string | null;
  browser: string;
  operatingSystem: string;
}

export interface DeviceActivityLogRecord {
  id: string;
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
  userRole: string | null;
  deviceId: string;
  sessionId: string | null;
  eventType: DeviceActivityEventType;
  riskLevel: DeviceRiskLevel;
  browser: string;
  operatingSystem: string;
  ipAddress: string | null;
  eventMetadata: Record<string, unknown>;
  createdAt: string;
}

export interface DeviceRiskAssessment {
  riskLevel: DeviceRiskLevel;
  indicators: string[];
  simultaneousUsersDetected: boolean;
  simultaneousUserIds: string[];
}

export interface DeviceRiskConfig {
  multiDeviceAttentionThreshold: number;
  sharedDeviceAttentionThreshold: number;
  accountSwitchWindowMinutes: number;
  accountSwitchHighRiskCount: number;
  failedLoginWindowMinutes: number;
  failedLoginHighRiskCount: number;
  rapidSessionWindowMinutes: number;
  rapidSessionHighRiskCount: number;
  activityLogRetentionDays: number;
  updatedBy: string | null;
  updatedAt: string;
}

export interface AdminDeviceRegistryRow {
  device: UserDeviceRecord;
  associatedUsers: UserDeviceAccountRecord[];
  activeSessionCount: number;
  totalSessionCount: number;
  simultaneousActiveUsers: number;
  risk: DeviceRiskAssessment;
}

export interface AdminDeviceDashboardStats {
  totalRegisteredDevices: number;
  activeDevices: number;
  inactiveDevices: number;
  totalDeviceSessions: number;
  activeSessions: number;
  usersWithMultipleDevices: number;
  devicesSharedByMultipleUsers: number;
  suspiciousDeviceActivities: number;
}

export interface UserDeviceSummaryView {
  device: Omit<UserDeviceRecord, 'lastIpAddress'>;
  association: UserDeviceAccountRecord;
  activeSessions: Array<Omit<DeviceSessionRecord, 'ipAddress'>>;
  recentSessions: Array<Omit<DeviceSessionRecord, 'ipAddress'>>;
  isCurrentDevice: boolean;
}
