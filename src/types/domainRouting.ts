import type { RbacModuleId } from './rbac.ts';

export type DomainModuleId =
  | 'storefront'
  | 'admin'
  | 'warehouse'
  | 'store'
  | 'rider'
  | 'ops'
  | 'finance';

export type DomainEnvironment = 'production' | 'staging' | 'development';

export type DomainLoginMode =
  | 'customer_auth'
  | 'operational_auth'
  | 'warehouse_packer_or_operational';

export type DomainDnsRecordType = 'A' | 'CNAME' | 'TXT';

export type DomainVerificationStatus = 'verified' | 'pending_dns' | 'custom_unverified';

export interface DomainMappingRecord {
  id: string;
  hostname: string;
  aliases?: string[];
  module: DomainModuleId;
  modules?: DomainModuleId[];
  label: string;
  description: string;
  environment: DomainEnvironment | 'all';
  isSystemDefault: boolean;
  isCustomDomain: boolean;
  isActive: boolean;
  requiresAuth: boolean;
  loginMode: DomainLoginMode;
  requiredRbacModules: RbacModuleId[];
  allowedRoles: string[];
  defaultAdminTab?: string;
  dnsRecordType: DomainDnsRecordType;
  dnsTarget: string;
  verificationStatus: DomainVerificationStatus;
  sslEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DomainRuntimeConfig {
  environment: DomainEnvironment;
  primaryRootDomain: string;
  cookieDomain: string | null;
  strictUnknownDomain404: boolean;
  allowDevDomainSimulation: boolean;
  devPassthroughHostSuffixes: string[];
  mappings: DomainMappingRecord[];
}

export interface ResolvedDomainContext {
  rawHostname: string;
  normalizedHostname: string;
  effectiveHostname: string;
  isSimulated: boolean;
  environment: DomainEnvironment;
  resolutionStatus: 'matched' | 'dev_unified' | 'unknown_domain';
  mapping: DomainMappingRecord | null;
  module: DomainModuleId | null;
  modules?: DomainModuleId[];
  canonicalOrigin: string | null;
}

export interface DomainAccessDecision {
  allowed: boolean;
  reason: string;
  requiresLogin: boolean;
  loginMode: DomainLoginMode;
  requiredModuleLabel: string;
  recommendedHostname: string | null;
  recommendedUrl: string | null;
}
