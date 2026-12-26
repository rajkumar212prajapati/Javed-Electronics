import type {
  DomainEnvironment,
  DomainMappingRecord,
  DomainModuleId,
  DomainRuntimeConfig,
} from '../types/domainRouting.ts';

export const PRIMARY_ROOT_DOMAIN = 'jemart.co.in';
export const VERCEL_APEX_IP = '76.76.21.21';
export const VERCEL_CNAME_TARGET = 'cname.vercel-dns.com';

const DEFAULT_TIMESTAMP = '2026-12-13T00:00:00.000Z';

/**
 * Canonical 7-domain mapping for Javed Electronics Quick Commerce.
 * Configurable at runtime via backend API & Admin Domain Routing console.
 */
export const DEFAULT_DOMAIN_MAPPINGS: DomainMappingRecord[] = [
  {
    id: 'dom-storefront',
    hostname: 'www.jemart.co.in',
    aliases: ['jemart.co.in'],
    module: 'storefront',
    label: 'Customer Storefront',
    description: 'Public quick-commerce storefront, product catalog, cart, checkout, and customer account.',
    environment: 'all',
    isSystemDefault: true,
    isCustomDomain: false,
    isActive: true,
    requiresAuth: false,
    loginMode: 'customer_auth',
    requiredRbacModules: [],
    allowedRoles: [
      'customer',
      'super_admin',
      'outlet_owner',
      'store_manager',
      'store_staff',
      'catalogue_manager',
      'catalogue_staff',
      'marketing_manager',
      'marketing_staff',
      'influencer_manager',
      'influencer',
    ],
    dnsRecordType: 'CNAME',
    dnsTarget: VERCEL_CNAME_TARGET,
    verificationStatus: 'verified',
    sslEnabled: true,
    createdAt: DEFAULT_TIMESTAMP,
    updatedAt: DEFAULT_TIMESTAMP,
  },
  {
    id: 'dom-admin',
    hostname: 'admin.jemart.co.in',
    aliases: [],
    module: 'admin',
    label: 'Admin Dashboard',
    description: 'Master executive console, RBAC governance, branches, legal compliance, dark store planning, and settings.',
    environment: 'all',
    isSystemDefault: true,
    isCustomDomain: false,
    isActive: true,
    requiresAuth: true,
    loginMode: 'operational_auth',
    requiredRbacModules: ['admin_overview', 'rbac_security', 'system_settings', 'catalogue', 'marketing_studio', 'influencer_affiliate'],
    allowedRoles: [
      'super_admin',
      'admin',
      'order_management_team',
      'catalogue_manager',
      'catalogue_staff',
      'marketing_manager',
      'marketing_staff',
      'hr_manager',
      'hr_staff',
      'support_manager',
      'support_agent',
      'customer_support',
      'influencer_manager',
      'influencer',
    ],
    defaultAdminTab: 'overview',
    dnsRecordType: 'CNAME',
    dnsTarget: VERCEL_CNAME_TARGET,
    verificationStatus: 'verified',
    sslEnabled: true,
    createdAt: DEFAULT_TIMESTAMP,
    updatedAt: DEFAULT_TIMESTAMP,
  },
  {
    id: 'dom-warehouse',
    hostname: 'warehouse.jemart.co.in',
    aliases: [],
    module: 'warehouse',
    label: 'Warehouse Management System',
    description: 'FullfilmentOS (WMS), bin floor map, picklists, packer desk OTP login, inbound GRN, and Mother Hub FBA.',
    environment: 'all',
    isSystemDefault: true,
    isCustomDomain: false,
    isActive: true,
    requiresAuth: true,
    loginMode: 'warehouse_packer_or_operational',
    requiredRbacModules: ['warehouse_wms'],
    allowedRoles: [
      'super_admin',
      'admin',
      'warehouse_manager',
      'warehouse_operator',
      'warehouse_staff',
      'mother_hub_admin',
      'mother_hub_staff',
      'store_manager',
    ],
    defaultAdminTab: 'wms_coco',
    dnsRecordType: 'CNAME',
    dnsTarget: VERCEL_CNAME_TARGET,
    verificationStatus: 'verified',
    sslEnabled: true,
    createdAt: DEFAULT_TIMESTAMP,
    updatedAt: DEFAULT_TIMESTAMP,
  },
  {
    id: 'dom-store',
    hostname: 'store.jemart.co.in',
    aliases: [],
    module: 'store',
    label: 'Store Operations',
    description: 'Branch orders, POS counter checkout terminal, store inventory, counter pickup, and service store operations.',
    environment: 'all',
    isSystemDefault: true,
    isCustomDomain: false,
    isActive: true,
    requiresAuth: true,
    loginMode: 'operational_auth',
    requiredRbacModules: ['orders', 'pos', 'inventory', 'returns_refunds', 'service_store'],
    allowedRoles: [
      'super_admin',
      'admin',
      'outlet_owner',
      'store_manager',
      'store_supervisor',
      'store_packer',
      'store_counter_staff',
      'store_staff',
      'pos_user',
      'service_provider',
      'service_man',
      'vendor',
      'supplier',
      'b2b_dealer_admin',
      'b2b_dealer_staff',
    ],
    defaultAdminTab: 'orders',
    dnsRecordType: 'CNAME',
    dnsTarget: VERCEL_CNAME_TARGET,
    verificationStatus: 'verified',
    sslEnabled: true,
    createdAt: DEFAULT_TIMESTAMP,
    updatedAt: DEFAULT_TIMESTAMP,
  },
  {
    id: 'dom-rider',
    hostname: 'rider.jemart.co.in',
    aliases: [],
    module: 'rider',
    label: 'Delivery Rider Application',
    description: 'Delivery partner portal, assigned orders, live route navigation, POD capture, dynamic QR COD, and earnings.',
    environment: 'all',
    isSystemDefault: true,
    isCustomDomain: false,
    isActive: true,
    requiresAuth: true,
    loginMode: 'operational_auth',
    requiredRbacModules: ['rider_portal'],
    allowedRoles: ['super_admin', 'admin', 'delivery_staff', 'relay_rider', 'final_delivery_rider'],
    dnsRecordType: 'CNAME',
    dnsTarget: VERCEL_CNAME_TARGET,
    verificationStatus: 'verified',
    sslEnabled: true,
    createdAt: DEFAULT_TIMESTAMP,
    updatedAt: DEFAULT_TIMESTAMP,
  },
  {
    id: 'dom-ops',
    hostname: 'ops.jemart.co.in',
    aliases: [],
    module: 'ops',
    label: 'Operations Dashboard',
    description: 'Live dispatch control tower, courier fleet, Shiprocket express AWB, RTO exceptions, and SLA monitoring.',
    environment: 'all',
    isSystemDefault: true,
    isCustomDomain: false,
    isActive: true,
    requiresAuth: true,
    loginMode: 'operational_auth',
    requiredRbacModules: ['dispatch', 'orders'],
    allowedRoles: [
      'super_admin',
      'admin',
      'operations_manager',
      'order_management_team',
      'relay_manager',
      'delivery_manager',
      'dispatch_manager',
      'dispatch_staff',
      'store_manager',
      'warehouse_manager',
      'mother_hub_admin',
    ],
    defaultAdminTab: 'sop_sla',
    dnsRecordType: 'CNAME',
    dnsTarget: VERCEL_CNAME_TARGET,
    verificationStatus: 'verified',
    sslEnabled: true,
    createdAt: DEFAULT_TIMESTAMP,
    updatedAt: DEFAULT_TIMESTAMP,
  },
  {
    id: 'dom-finance',
    hostname: 'finance.jemart.co.in',
    aliases: [],
    module: 'finance',
    label: 'Finance Dashboard',
    description: 'COD reconciliation, dynamic UPI verification, rider remittances, GST taxation, payouts, and treasury ledger.',
    environment: 'all',
    isSystemDefault: true,
    isCustomDomain: false,
    isActive: true,
    requiresAuth: true,
    loginMode: 'operational_auth',
    requiredRbacModules: ['finance', 'gst_taxation'],
    allowedRoles: ['super_admin', 'finance_admin', 'finance_manager', 'finance_staff'],
    defaultAdminTab: 'payouts',
    dnsRecordType: 'CNAME',
    dnsTarget: VERCEL_CNAME_TARGET,
    verificationStatus: 'verified',
    sslEnabled: true,
    createdAt: DEFAULT_TIMESTAMP,
    updatedAt: DEFAULT_TIMESTAMP,
  },
];

export const DEV_PASSTHROUGH_HOST_SUFFIXES: string[] = [
  'localhost',
  '127.0.0.1',
  '.localhost',
  '.local',
  '.run.app',
  '.vercel.app',
];

export const HOSTNAME_REGEX =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

export function normalizeHostname(rawHost: string | null | undefined): string {
  const firstPart = String(rawHost || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!firstPart) return '';
  // Strip protocol if someone accidentally passed a URL
  const withoutProto = firstPart.replace(/^https?:\/\//, '').split('/')[0];
  // Strip port (IPv4/hostname:port)
  const withoutPort = withoutProto.replace(/:\d+$/, '').replace(/\.$/, '');
  return withoutPort;
}

export function isValidHostname(hostname: string): boolean {
  const normalized = normalizeHostname(hostname);
  if (!normalized || normalized.length > 253) return false;
  return HOSTNAME_REGEX.test(normalized);
}

export function isDevPassthroughHost(
  hostname: string,
  suffixes: string[] = DEV_PASSTHROUGH_HOST_SUFFIXES
): boolean {
  const clean = normalizeHostname(hostname);
  if (!clean) return true;
  if (clean === 'localhost' || clean === '127.0.0.1' || clean === '0.0.0.0') return true;
  for (const suffix of suffixes) {
    const s = suffix.toLowerCase().trim();
    if (!s) continue;
    if (s.startsWith('.')) {
      if (clean.endsWith(s)) return true;
    } else if (clean === s) {
      return true;
    }
  }
  return false;
}

export function detectRuntimeEnvironment(hostname?: string): DomainEnvironment {
  const metaEnv =
    typeof import.meta !== 'undefined' && (import.meta as any).env
      ? (import.meta as any).env
      : undefined;
  const procEnv = typeof process !== 'undefined' && process.env ? process.env : undefined;

  const explicit = String(
    metaEnv?.VITE_APP_ENV || procEnv?.APP_ENV || procEnv?.VERCEL_ENV || ''
  )
    .trim()
    .toLowerCase();

  if (explicit === 'production') return 'production';
  if (explicit === 'staging' || explicit === 'preview') return 'staging';
  if (explicit === 'development') return 'development';

  const host = normalizeHostname(
    hostname || (typeof window !== 'undefined' ? window.location.hostname : '')
  );
  if (host === PRIMARY_ROOT_DOMAIN || host.endsWith(`.${PRIMARY_ROOT_DOMAIN}`)) {
    return 'production';
  }
  if (procEnv?.NODE_ENV === 'production' && !isDevPassthroughHost(host)) {
    return 'production';
  }
  return 'development';
}

export function buildDefaultRuntimeConfig(hostname?: string): DomainRuntimeConfig {
  const env = detectRuntimeEnvironment(hostname);
  const metaEnv =
    typeof import.meta !== 'undefined' && (import.meta as any).env
      ? (import.meta as any).env
      : undefined;
  const procEnv = typeof process !== 'undefined' && process.env ? process.env : undefined;

  const rootDomain =
    normalizeHostname(
      metaEnv?.VITE_PRIMARY_ROOT_DOMAIN || procEnv?.PRIMARY_ROOT_DOMAIN || PRIMARY_ROOT_DOMAIN
    ) || PRIMARY_ROOT_DOMAIN;

  const extraDevHosts = String(
    metaEnv?.VITE_DEV_ALLOWED_HOSTS || procEnv?.DEV_ALLOWED_HOSTS || ''
  )
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  return {
    environment: env,
    primaryRootDomain: rootDomain,
    cookieDomain: env === 'production' ? `.${rootDomain}` : null,
    strictUnknownDomain404: true,
    allowDevDomainSimulation:
      env !== 'production' ||
      String(metaEnv?.VITE_ENABLE_DOMAIN_SIMULATOR || procEnv?.ENABLE_DOMAIN_SIMULATOR || '') === 'true',
    devPassthroughHostSuffixes: [...DEV_PASSTHROUGH_HOST_SUFFIXES, ...extraDevHosts],
    mappings: DEFAULT_DOMAIN_MAPPINGS.map((m) => ({
      ...m,
      aliases: m.aliases ? [...m.aliases] : [],
      requiredRbacModules: [...m.requiredRbacModules],
      allowedRoles: [...m.allowedRoles],
    })),
  };
}

/**
 * Map API route prefixes to the domain modules permitted to call them.
 * Requests from `storefront` cannot invoke admin/finance/warehouse mutation routes directly.
 */
export const API_PREFIX_ALLOWED_DOMAIN_MODULES: Array<{
  prefix: string;
  modules: DomainModuleId[];
}> = [
  { prefix: '/api/domains', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/orders', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/health', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/auth', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/operational-session', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/store-delivery-boundaries', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/admin/auth', modules: ['admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/rbac', modules: ['admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/operational-consent', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/expansion', modules: ['admin', 'finance'] },
  { prefix: '/api/whatsapp', modules: ['admin', 'ops', 'store'] },
  { prefix: '/api/affiliate/track', modules: ['storefront', 'admin', 'store', 'ops'] },
  { prefix: '/api/affiliate', modules: ['admin', 'finance', 'storefront'] },
  { prefix: '/api/legal/public', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/legal', modules: ['admin', 'storefront', 'store', 'ops', 'finance'] },
  { prefix: '/api/store/branding', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/ops', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/admin/ops', modules: ['admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/admin/suppliers', modules: ['admin', 'warehouse', 'store', 'ops', 'finance'] },
  { prefix: '/api/compliance/public', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/compliance', modules: ['admin', 'storefront', 'store', 'finance'] },
  { prefix: '/api/devices', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/upi', modules: ['storefront', 'admin', 'store', 'rider', 'finance', 'ops'] },
  { prefix: '/api/shiprocket', modules: ['admin', 'ops', 'warehouse', 'store'] },
  { prefix: '/api/realtime', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/audio-notifications', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/packer-scans', modules: ['admin', 'warehouse', 'store', 'ops'] },
  { prefix: '/api/multistore', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/payments', modules: ['storefront', 'admin', 'store', 'rider', 'finance', 'ops'] },
  { prefix: '/api/employees', modules: ['storefront', 'admin', 'warehouse', 'store', 'rider', 'ops', 'finance'] },
  { prefix: '/api/hr', modules: ['admin', 'finance', 'ops'] },
  { prefix: '/api/audit', modules: ['admin', 'finance', 'ops', 'store', 'warehouse'] },
  { prefix: '/api/escalations', modules: ['admin', 'finance', 'ops', 'store', 'warehouse'] },
  { prefix: '/api/twa', modules: ['admin'] },
  { prefix: '/api/ai', modules: ['storefront', 'admin', 'store'] },
];
