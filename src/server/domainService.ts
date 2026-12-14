import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { getRuntimeDataDir } from './runtimePaths.ts';
import {
  API_PREFIX_ALLOWED_DOMAIN_MODULES,
  DEFAULT_DOMAIN_MAPPINGS,
  DEV_PASSTHROUGH_HOST_SUFFIXES,
  PRIMARY_ROOT_DOMAIN,
  VERCEL_APEX_IP,
  VERCEL_CNAME_TARGET,
  buildDefaultRuntimeConfig,
  detectRuntimeEnvironment,
  isDevPassthroughHost,
  isValidHostname,
  normalizeHostname,
} from '../config/domains.ts';
import { resolveDomainFromHostname } from '../utils/domainRouter.ts';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';
import type {
  DomainMappingRecord,
  DomainModuleId,
  DomainRuntimeConfig,
  ResolvedDomainContext,
} from '../types/domainRouting.ts';
import type { RbacModuleId } from '../types/rbac.ts';

const DATA_DIR = getRuntimeDataDir();
const DOMAIN_CONFIG_FILE = path.resolve(DATA_DIR, 'domain-routing-config.json');

interface PersistedDomainState {
  primaryRootDomain: string;
  strictUnknownDomain404: boolean;
  mappings: DomainMappingRecord[];
  updatedAt: string;
}

const VALID_MODULES: DomainModuleId[] = [
  'storefront',
  'admin',
  'warehouse',
  'store',
  'rider',
  'ops',
  'finance',
];

const MODULE_DEFAULTS: Record<
  DomainModuleId,
  {
    requiresAuth: boolean;
    loginMode: DomainMappingRecord['loginMode'];
    requiredRbacModules: RbacModuleId[];
    allowedRoles: string[];
    defaultAdminTab?: string;
  }
> = {
  storefront: {
    requiresAuth: false,
    loginMode: 'customer_auth',
    requiredRbacModules: [],
    allowedRoles: ['customer', 'super_admin'],
  },
  admin: {
    requiresAuth: true,
    loginMode: 'operational_auth',
    requiredRbacModules: ['admin_overview', 'rbac_security', 'system_settings', 'catalogue', 'marketing_studio', 'influencer_affiliate'],
    allowedRoles: ['super_admin', 'catalogue_manager', 'catalogue_staff', 'marketing_manager', 'marketing_staff', 'hr_manager', 'hr_staff', 'support_manager', 'support_agent', 'influencer_manager', 'influencer'],
    defaultAdminTab: 'overview',
  },
  warehouse: {
    requiresAuth: true,
    loginMode: 'warehouse_packer_or_operational',
    requiredRbacModules: ['warehouse_wms'],
    allowedRoles: ['super_admin', 'warehouse_manager', 'warehouse_staff', 'mother_hub_admin', 'mother_hub_staff', 'store_manager'],
    defaultAdminTab: 'wms_coco',
  },
  store: {
    requiresAuth: true,
    loginMode: 'operational_auth',
    requiredRbacModules: ['orders', 'pos', 'inventory', 'returns_refunds', 'service_store'],
    allowedRoles: ['super_admin', 'outlet_owner', 'store_manager', 'store_staff', 'pos_user', 'service_provider', 'service_man', 'vendor', 'supplier', 'b2b_dealer_admin', 'b2b_dealer_staff'],
    defaultAdminTab: 'orders',
  },
  rider: {
    requiresAuth: true,
    loginMode: 'operational_auth',
    requiredRbacModules: ['rider_portal'],
    allowedRoles: ['super_admin', 'delivery_staff'],
  },
  ops: {
    requiresAuth: true,
    loginMode: 'operational_auth',
    requiredRbacModules: ['dispatch', 'orders'],
    allowedRoles: ['super_admin', 'dispatch_manager', 'dispatch_staff', 'store_manager', 'warehouse_manager', 'mother_hub_admin'],
    defaultAdminTab: 'sop_sla',
  },
  finance: {
    requiresAuth: true,
    loginMode: 'operational_auth',
    requiredRbacModules: ['finance', 'gst_taxation'],
    allowedRoles: ['super_admin', 'finance_admin', 'finance_manager', 'finance_staff'],
    defaultAdminTab: 'payouts',
  },
};

function isIsolatedTestMode(): boolean {
  return process.env.DOMAIN_TEST_ISOLATED === '1' || process.env.RBAC_TEST_MODE === '1';
}

function createInitialState(): PersistedDomainState {
  const rootDomain =
    normalizeHostname(process.env.PRIMARY_ROOT_DOMAIN || PRIMARY_ROOT_DOMAIN) || PRIMARY_ROOT_DOMAIN;

  return {
    primaryRootDomain: rootDomain,
    strictUnknownDomain404: true,
    mappings: DEFAULT_DOMAIN_MAPPINGS.map((m) => ({
      ...m,
      aliases: m.aliases ? [...m.aliases] : [],
      requiredRbacModules: [...m.requiredRbacModules],
      allowedRoles: [...m.allowedRoles],
    })),
    updatedAt: new Date().toISOString(),
  };
}

function loadStateFromDisk(): PersistedDomainState {
  if (isIsolatedTestMode()) {
    return createInitialState();
  }
  try {
    if (
      DOMAIN_CONFIG_FILE.startsWith(DATA_DIR + path.sep) &&
      fs.existsSync(DOMAIN_CONFIG_FILE)
    ) {
      const parsed = JSON.parse(fs.readFileSync(DOMAIN_CONFIG_FILE, 'utf-8')) as Partial<PersistedDomainState>;
      if (Array.isArray(parsed.mappings) && parsed.mappings.length > 0) {
        const expectedRoot =
          normalizeHostname(process.env.PRIMARY_ROOT_DOMAIN || PRIMARY_ROOT_DOMAIN) || PRIMARY_ROOT_DOMAIN;
        // If persisted file was from an older root domain, migrate system defaults cleanly while keeping non-conflicting custom domains
        const isLegacyRoot =
          parsed.primaryRootDomain &&
          normalizeHostname(parsed.primaryRootDomain) !== expectedRoot;

        if (isLegacyRoot) {
          const defaultHosts = new Set<string>();
          for (const def of DEFAULT_DOMAIN_MAPPINGS) {
            defaultHosts.add(normalizeHostname(def.hostname));
            for (const a of def.aliases || []) defaultHosts.add(normalizeHostname(a));
          }
          const preservedCustom = parsed.mappings.filter(
            (m) =>
              m.isCustomDomain &&
              !m.isSystemDefault &&
              !defaultHosts.has(normalizeHostname(m.hostname))
          );
          return {
            primaryRootDomain: expectedRoot,
            strictUnknownDomain404: parsed.strictUnknownDomain404 !== false,
            mappings: [
              ...DEFAULT_DOMAIN_MAPPINGS.map((m) => ({
                ...m,
                aliases: m.aliases ? [...m.aliases] : [],
                requiredRbacModules: [...m.requiredRbacModules],
                allowedRoles: [...m.allowedRoles],
              })),
              ...preservedCustom,
            ],
            updatedAt: new Date().toISOString(),
          };
        }

        // Ensure all 7 default mappings exist even if config file is older
        const merged = [...parsed.mappings];
        for (const def of DEFAULT_DOMAIN_MAPPINGS) {
          if (!merged.some((m) => m.id === def.id || normalizeHostname(m.hostname) === normalizeHostname(def.hostname))) {
            merged.push({ ...def });
          }
        }
        return {
          primaryRootDomain: normalizeHostname(parsed.primaryRootDomain || PRIMARY_ROOT_DOMAIN) || PRIMARY_ROOT_DOMAIN,
          strictUnknownDomain404: parsed.strictUnknownDomain404 !== false,
          mappings: merged,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
      }
    }
  } catch {
    // Fall back to canonical default state
  }
  return createInitialState();
}

let domainState: PersistedDomainState = loadStateFromDisk();

function persistState(): void {
  domainState.updatedAt = new Date().toISOString();
  if (isIsolatedTestMode()) return;
  try {
    if (DOMAIN_CONFIG_FILE.startsWith(DATA_DIR + path.sep)) {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DOMAIN_CONFIG_FILE, JSON.stringify(domainState, null, 2), 'utf-8');
    }
  } catch {
    // Ignore read-only filesystem (e.g. Vercel serverless)
  }
}

async function syncDomainRecordToSupabase(record: DomainMappingRecord): Promise<void> {
  if (isIsolatedTestMode()) return;
  const admin = getServerSupabaseAdmin();
  if (!admin) return;
  try {
    await admin.from('domain_routing_configs').upsert(
      {
        id: record.id,
        hostname: record.hostname,
        aliases: record.aliases || [],
        module: record.module,
        label: record.label,
        description: record.description,
        environment: record.environment,
        is_system_default: record.isSystemDefault,
        is_custom_domain: record.isCustomDomain,
        is_active: record.isActive,
        requires_auth: record.requiresAuth,
        login_mode: record.loginMode,
        required_rbac_modules: record.requiredRbacModules,
        allowed_roles: record.allowedRoles,
        default_admin_tab: record.defaultAdminTab || null,
        dns_record_type: record.dnsRecordType,
        dns_target: record.dnsTarget,
        verification_status: record.verificationStatus,
        ssl_enabled: record.sslEnabled,
        updated_at: record.updatedAt,
      },
      { onConflict: 'hostname' }
    );
  } catch {
    // Non-blocking sync when optional migration is not yet applied
  }
}

async function deleteDomainRecordFromSupabase(hostname: string): Promise<void> {
  if (isIsolatedTestMode()) return;
  const admin = getServerSupabaseAdmin();
  if (!admin) return;
  try {
    await admin.from('domain_routing_configs').delete().eq('hostname', hostname);
  } catch {
    // Non-blocking
  }
}

export function getRuntimeConfig(requestHostname?: string): DomainRuntimeConfig {
  const base = buildDefaultRuntimeConfig(requestHostname);
  const env = detectRuntimeEnvironment(requestHostname);
  const explicitCookieDomain = String(process.env.COOKIE_DOMAIN || '').trim();
  const rootDomain = domainState.primaryRootDomain || base.primaryRootDomain;
  const cookieDomain =
    explicitCookieDomain ||
    (env === 'production' || normalizeHostname(requestHostname).endsWith(`.${rootDomain}`) || normalizeHostname(requestHostname) === rootDomain
      ? `.${rootDomain}`
      : null);

  return {
    ...base,
    environment: env,
    primaryRootDomain: rootDomain,
    cookieDomain,
    strictUnknownDomain404: domainState.strictUnknownDomain404,
    mappings: domainState.mappings.map((m) => ({
      ...m,
      aliases: m.aliases ? [...m.aliases] : [],
      requiredRbacModules: [...m.requiredRbacModules],
      allowedRoles: [...m.allowedRoles],
    })),
  };
}

export function resolveRequestHost(
  rawHost: string,
  simulatedHostname?: string | null
): ResolvedDomainContext {
  const config = getRuntimeConfig(rawHost);
  return resolveDomainFromHostname(rawHost, {
    config,
    simulatedHostname,
  });
}

export function isAllowedCorsOrigin(origin: string | undefined | null): boolean {
  if (!origin) return true;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return false;
  }

  const host = normalizeHostname(parsed.hostname);
  if (!isValidHostname(host)) return false;

  // Allow all configured active domains & aliases
  for (const mapping of domainState.mappings) {
    if (!mapping.isActive) continue;
    if (normalizeHostname(mapping.hostname) === host) return true;
    if (mapping.aliases?.some((a) => normalizeHostname(a) === host)) return true;
  }

  // Allow this deployment's own Vercel/Cloud Run/APP_URL hostnames
  const ownDeploymentHosts = [
    process.env.VERCEL_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.APP_URL,
  ]
    .map((val) => {
      const s = String(val || '').trim();
      if (!s) return '';
      try {
        return normalizeHostname(s.includes('://') ? new URL(s).hostname : s);
      } catch {
        return normalizeHostname(s);
      }
    })
    .filter(Boolean);
  if (ownDeploymentHosts.includes(host)) {
    return true;
  }

  // Allow dev / preview passthrough suffixes ONLY outside strict production mode
  const explicitEnv = String(process.env.APP_ENV || process.env.VERCEL_ENV || '')
    .trim()
    .toLowerCase();
  const isStrictProduction = explicitEnv === 'production';
  if (!isStrictProduction && isDevPassthroughHost(host, DEV_PASSTHROUGH_HOST_SUFFIXES)) {
    return true;
  }

  // Allow explicit extra origins from env
  const extraOrigins = String(process.env.CORS_EXTRA_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (extraOrigins.includes(origin)) return true;

  return false;
}

export function isApiPathAllowedForModule(
  apiPath: string,
  module: DomainModuleId | null
): { allowed: boolean; allowedModules: DomainModuleId[] } {
  // Unified dev mode (null module) permits all APIs
  if (!module) {
    return { allowed: true, allowedModules: VALID_MODULES };
  }

  const cleanPath = String(apiPath || '').split('?')[0].toLowerCase();
  for (const rule of API_PREFIX_ALLOWED_DOMAIN_MODULES) {
    if (cleanPath.startsWith(rule.prefix)) {
      return {
        allowed: rule.modules.includes(module),
        allowedModules: rule.modules,
      };
    }
  }

  // Default: operational endpoints require an operational subdomain unless explicitly listed
  return {
    allowed: module !== 'storefront',
    allowedModules: ['admin', 'warehouse', 'store', 'rider', 'ops', 'finance'],
  };
}

export function upsertCustomDomain(input: {
  hostname: string;
  module: DomainModuleId;
  label?: string;
  description?: string;
  aliases?: string[];
  isActive?: boolean;
  dnsRecordType?: 'A' | 'CNAME' | 'TXT';
  dnsTarget?: string;
}): { ok: true; record: DomainMappingRecord } | { ok: false; error: string; status: number } {
  const cleanHost = normalizeHostname(input.hostname);
  if (!isValidHostname(cleanHost) || !cleanHost.includes('.')) {
    return {
      ok: false,
      status: 400,
      error: 'Enter a valid fully-qualified domain name (e.g., partner.example.com).',
    };
  }
  if (!VALID_MODULES.includes(input.module)) {
    return {
      ok: false,
      status: 400,
      error: `Invalid module "${String(input.module)}". Allowed: ${VALID_MODULES.join(', ')}.`,
    };
  }

  const cleanAliases = Array.isArray(input.aliases)
    ? Array.from(
        new Set(
          input.aliases
            .map((a) => normalizeHostname(a))
            .filter((a) => a && a !== cleanHost && isValidHostname(a) && a.includes('.'))
        )
      )
    : [];

  // Prevent aliasing another registered hostname
  for (const existing of domainState.mappings) {
    if (normalizeHostname(existing.hostname) === cleanHost) continue;
    const conflictHosts = [existing.hostname, ...(existing.aliases || [])].map(normalizeHostname);
    for (const candidate of [cleanHost, ...cleanAliases]) {
      if (conflictHosts.includes(candidate)) {
        return {
          ok: false,
          status: 409,
          error: `Hostname "${candidate}" is already mapped to "${existing.label}" (${existing.hostname}).`,
        };
      }
    }
  }

  const now = new Date().toISOString();
  const existingIdx = domainState.mappings.findIndex(
    (m) => normalizeHostname(m.hostname) === cleanHost
  );
  const defaults = MODULE_DEFAULTS[input.module];
  const isApex = cleanHost.split('.').length === 2;

  if (existingIdx !== -1) {
    const prev = domainState.mappings[existingIdx];
    const updated: DomainMappingRecord = {
      ...prev,
      module: input.module,
      label: String(input.label || prev.label).trim().slice(0, 80) || prev.label,
      description: String(input.description ?? prev.description).trim().slice(0, 280),
      aliases: cleanAliases,
      isActive: typeof input.isActive === 'boolean' ? input.isActive : prev.isActive,
      requiresAuth: defaults.requiresAuth,
      loginMode: defaults.loginMode,
      requiredRbacModules: [...defaults.requiredRbacModules],
      allowedRoles: [...defaults.allowedRoles],
      defaultAdminTab: defaults.defaultAdminTab,
      dnsRecordType: input.dnsRecordType || prev.dnsRecordType,
      dnsTarget: String(input.dnsTarget || prev.dnsTarget).trim() || (isApex ? VERCEL_APEX_IP : VERCEL_CNAME_TARGET),
      updatedAt: now,
    };
    domainState.mappings[existingIdx] = updated;
    persistState();
    void syncDomainRecordToSupabase(updated);
    return { ok: true, record: updated };
  }

  const created: DomainMappingRecord = {
    id: `dom-custom-${crypto.randomBytes(4).toString('hex')}`,
    hostname: cleanHost,
    aliases: cleanAliases,
    module: input.module,
    label: String(input.label || `${input.module.toUpperCase()} Custom Domain`).trim().slice(0, 80),
    description:
      String(input.description || `Custom domain mapped to ${input.module} module.`)
        .trim()
        .slice(0, 280),
    environment: 'all',
    isSystemDefault: false,
    isCustomDomain: true,
    isActive: input.isActive !== false,
    requiresAuth: defaults.requiresAuth,
    loginMode: defaults.loginMode,
    requiredRbacModules: [...defaults.requiredRbacModules],
    allowedRoles: [...defaults.allowedRoles],
    defaultAdminTab: defaults.defaultAdminTab,
    dnsRecordType: input.dnsRecordType || (isApex ? 'A' : 'CNAME'),
    dnsTarget:
      String(input.dnsTarget || '').trim() ||
      (isApex ? VERCEL_APEX_IP : VERCEL_CNAME_TARGET),
    verificationStatus: 'pending_dns',
    sslEnabled: true,
    createdAt: now,
    updatedAt: now,
  };

  domainState.mappings.push(created);
  persistState();
  void syncDomainRecordToSupabase(created);
  return { ok: true, record: created };
}

export function updateDomainMappingById(
  id: string,
  patch: {
    module?: DomainModuleId;
    label?: string;
    description?: string;
    isActive?: boolean;
    verificationStatus?: DomainMappingRecord['verificationStatus'];
    aliases?: string[];
  }
): { ok: true; record: DomainMappingRecord } | { ok: false; error: string; status: number } {
  const idx = domainState.mappings.findIndex((m) => m.id === id);
  if (idx === -1) {
    return { ok: false, status: 404, error: 'Domain mapping not found.' };
  }
  const current = domainState.mappings[idx];
  const nextModule = patch.module && VALID_MODULES.includes(patch.module) ? patch.module : current.module;
  const defaults = MODULE_DEFAULTS[nextModule];

  const updated: DomainMappingRecord = {
    ...current,
    module: nextModule,
    label: patch.label ? String(patch.label).trim().slice(0, 80) : current.label,
    description:
      typeof patch.description === 'string'
        ? patch.description.trim().slice(0, 280)
        : current.description,
    isActive: typeof patch.isActive === 'boolean' ? patch.isActive : current.isActive,
    verificationStatus: patch.verificationStatus || current.verificationStatus,
    aliases: Array.isArray(patch.aliases)
      ? patch.aliases.map(normalizeHostname).filter((a) => a && isValidHostname(a))
      : current.aliases,
    requiresAuth: defaults.requiresAuth,
    loginMode: defaults.loginMode,
    requiredRbacModules: [...defaults.requiredRbacModules],
    allowedRoles: [...defaults.allowedRoles],
    defaultAdminTab: defaults.defaultAdminTab,
    updatedAt: new Date().toISOString(),
  };

  domainState.mappings[idx] = updated;
  persistState();
  void syncDomainRecordToSupabase(updated);
  return { ok: true, record: updated };
}

export function deleteCustomDomainById(
  id: string
): { ok: true; deletedHostname: string } | { ok: false; error: string; status: number } {
  const idx = domainState.mappings.findIndex((m) => m.id === id);
  if (idx === -1) {
    return { ok: false, status: 404, error: 'Domain mapping not found.' };
  }
  const target = domainState.mappings[idx];
  if (target.isSystemDefault) {
    return {
      ok: false,
      status: 400,
      error: 'Core system domains cannot be deleted. You can disable or remap them instead.',
    };
  }
  domainState.mappings.splice(idx, 1);
  persistState();
  void deleteDomainRecordFromSupabase(target.hostname);
  return { ok: true, deletedHostname: target.hostname };
}

export function getVercelDnsBlueprint() {
  const root = domainState.primaryRootDomain || PRIMARY_ROOT_DOMAIN;
  return {
    rootDomain: root,
    provider: 'Vercel',
    sslAutoProvisioning: 'Let’s Encrypt Automatic TLS 1.3 (per domain)',
    records: [
      {
        type: 'A',
        host: '@',
        fqdn: root,
        value: VERCEL_APEX_IP,
        ttl: 'Auto / 300',
        purpose: `Apex redirect to www.${root} (Customer Storefront)`,
      },
      ...domainState.mappings.map((m) => {
        const sub = m.hostname.endsWith(`.${root}`)
          ? m.hostname.slice(0, -(root.length + 1))
          : m.hostname;
        return {
          type: m.dnsRecordType,
          host: sub || '@',
          fqdn: m.hostname,
          value: m.dnsTarget,
          ttl: 'Auto / 300',
          purpose: `${m.label} (${m.module})`,
        };
      }),
    ],
  };
}

export function resetDomainServiceForTests(): void {
  domainState = createInitialState();
}

export const domainService = {
  getRuntimeConfig,
  resolveRequestHost,
  isAllowedCorsOrigin,
  isApiPathAllowedForModule,
  upsertCustomDomain,
  updateDomainMappingById,
  deleteCustomDomainById,
  getVercelDnsBlueprint,
  resetDomainServiceForTests,
};
