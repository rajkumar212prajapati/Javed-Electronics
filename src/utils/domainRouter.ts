import {
  DEFAULT_DOMAIN_MAPPINGS,
  PRIMARY_ROOT_DOMAIN,
  buildDefaultRuntimeConfig,
  detectRuntimeEnvironment,
  isDevPassthroughHost,
  isValidHostname,
  normalizeHostname,
} from '../config/domains.ts';
import type {
  DomainAccessDecision,
  DomainMappingRecord,
  DomainModuleId,
  DomainRuntimeConfig,
  ResolvedDomainContext,
} from '../types/domainRouting.ts';
import type { RbacRoleDefinition, RbacSubject } from '../types/rbac.ts';
import { DEFAULT_RBAC_ROLES, evaluateAccess } from './rbacEngine.ts';

export const DOMAIN_SIMULATOR_QUERY_PARAM = '__domain';
export const DOMAIN_SIMULATOR_STORAGE_KEY = 'je_dev_simulated_domain';

/**
 * Return the deduplicated list of modules assigned to a domain mapping,
 * keeping the primary `module` first for deterministic fallback routing.
 */
export function getMappingModules(mapping: DomainMappingRecord): DomainModuleId[] {
  const ordered: DomainModuleId[] = [];
  if (mapping.module) ordered.push(mapping.module);
  if (Array.isArray(mapping.modules)) {
    for (const mod of mapping.modules) {
      if (mod && !ordered.includes(mod)) {
        ordered.push(mod);
      }
    }
  }
  return ordered;
}

/**
 * Determine the recommended operational hostname for a given user role.
 */
export function getRecommendedDomainForRole(
  role: string,
  mappings: DomainMappingRecord[] = DEFAULT_DOMAIN_MAPPINGS
): DomainMappingRecord | null {
  const activeMappings = mappings.filter((m) => m.isActive);
  const byModule = (mod: DomainModuleId) =>
    activeMappings.find((m) => m.module === mod) ||
    activeMappings.find((m) => getMappingModules(m).includes(mod)) ||
    null;

  switch (role) {
    case 'customer':
      return byModule('storefront');
    case 'delivery_staff':
    case 'relay_rider':
    case 'final_delivery_rider':
      return byModule('rider');
    case 'finance_admin':
    case 'finance_manager':
    case 'finance_staff':
      return byModule('finance');
    case 'warehouse_manager':
    case 'warehouse_staff':
    case 'mother_hub_admin':
    case 'mother_hub_staff':
      return byModule('warehouse');
    case 'dispatch_manager':
    case 'dispatch_staff':
      return byModule('ops');
    case 'outlet_owner':
    case 'store_manager':
    case 'store_staff':
    case 'pos_user':
    case 'vendor':
    case 'supplier':
    case 'service_provider':
    case 'service_man':
    case 'b2b_dealer_admin':
    case 'b2b_dealer_staff':
      return byModule('store');
    case 'super_admin':
    case 'catalogue_manager':
    case 'catalogue_staff':
    case 'marketing_manager':
    case 'marketing_staff':
    case 'hr_manager':
    case 'hr_staff':
    case 'support_manager':
    case 'support_agent':
    case 'influencer_manager':
    case 'influencer':
      return byModule('admin');
    default:
      return byModule('storefront');
  }
}

/**
 * Build a safe cross-domain URL only for registered active hostnames (prevents open redirect).
 */
export function buildSafeDomainUrl(
  targetHostname: string,
  options?: {
    mappings?: DomainMappingRecord[];
    currentOrigin?: string;
    isDevUnified?: boolean;
    path?: string;
  }
): string | null {
  const cleanHost = normalizeHostname(targetHostname);
  if (!isValidHostname(cleanHost)) return null;

  const mappings = options?.mappings || DEFAULT_DOMAIN_MAPPINGS;
  const known = mappings.some(
    (m) =>
      m.isActive &&
      (normalizeHostname(m.hostname) === cleanHost ||
        (m.aliases || []).some((a) => normalizeHostname(a) === cleanHost))
  );
  if (!known) return null;

  const safePath = options?.path && options.path.startsWith('/') && !options.path.startsWith('//')
    ? options.path
    : '/';

  if (options?.isDevUnified) {
    const baseOrigin =
      options.currentOrigin ||
      (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000');
    const url = new URL(safePath, baseOrigin);
    url.searchParams.set(DOMAIN_SIMULATOR_QUERY_PARAM, cleanHost);
    return url.toString();
  }

  return `https://${cleanHost}${safePath}`;
}

/**
 * Find the matching DomainMappingRecord for a normalized hostname (supports primary & aliases).
 */
export function findDomainMappingByHostname(
  hostname: string,
  mappings: DomainMappingRecord[] = DEFAULT_DOMAIN_MAPPINGS
): DomainMappingRecord | null {
  const clean = normalizeHostname(hostname);
  if (!clean || !isValidHostname(clean)) return null;

  for (const record of mappings) {
    if (!record.isActive) continue;
    if (normalizeHostname(record.hostname) === clean) {
      return record;
    }
    if (record.aliases && record.aliases.some((alias) => normalizeHostname(alias) === clean)) {
      return record;
    }
  }
  return null;
}

/**
 * Resolve the current hostname (and optional dev simulation override) to a DomainModuleId.
 */
export function resolveDomainFromHostname(
  rawHostname: string,
  options?: {
    config?: DomainRuntimeConfig;
    simulatedHostname?: string | null;
  }
): ResolvedDomainContext {
  const config = options?.config || buildDefaultRuntimeConfig(rawHostname);
  const normalizedHostname = normalizeHostname(rawHostname);
  const isDevHost = isDevPassthroughHost(normalizedHostname, config.devPassthroughHostSuffixes);

  // Allow simulated hostname ONLY in non-production / dev-passthrough environments
  const rawSim = normalizeHostname(options?.simulatedHostname || '');
  const canSimulate = Boolean(rawSim) && (config.allowDevDomainSimulation || isDevHost);
  const effectiveHostname = canSimulate ? rawSim : normalizedHostname;
  const isSimulated = canSimulate;

  const matched = findDomainMappingByHostname(effectiveHostname, config.mappings);
  if (matched) {
    const assignedModules = getMappingModules(matched);
    return {
      rawHostname,
      normalizedHostname,
      effectiveHostname,
      isSimulated,
      environment: config.environment,
      resolutionStatus: 'matched',
      mapping: matched,
      module: matched.module,
      modules: assignedModules,
      canonicalOrigin: `https://${matched.hostname}`,
    };
  }

  // In localhost / preview (.run.app / .vercel.app) without a simulated host, run unified dev mode
  if (!isSimulated && isDevHost) {
    return {
      rawHostname,
      normalizedHostname,
      effectiveHostname,
      isSimulated: false,
      environment: detectRuntimeEnvironment(normalizedHostname),
      resolutionStatus: 'dev_unified',
      mapping: null,
      module: null,
      modules: [],
      canonicalOrigin: null,
    };
  }

  // Any unrecognized hostname (or simulated unknown domain) returns 404 unknown_domain
  return {
    rawHostname,
    normalizedHostname,
    effectiveHostname,
    isSimulated,
    environment: config.environment,
    resolutionStatus: 'unknown_domain',
    mapping: null,
    module: null,
    modules: [],
    canonicalOrigin: null,
  };
}

/**
 * Evaluate whether the current RBAC subject is authorized to access the resolved domain's module.
 */
export function evaluateDomainModuleAccess(params: {
  domainContext: ResolvedDomainContext;
  subject: RbacSubject | null | undefined;
  isAuthenticated: boolean;
  rolesRegistry?: RbacRoleDefinition[];
  mappings?: DomainMappingRecord[];
}): DomainAccessDecision {
  const {
    domainContext,
    subject,
    isAuthenticated,
    rolesRegistry = DEFAULT_RBAC_ROLES,
    mappings = DEFAULT_DOMAIN_MAPPINGS,
  } = params;

  // Unified dev mode preserves 100% of existing single-host behavior
  if (domainContext.resolutionStatus === 'dev_unified') {
    return {
      allowed: true,
      reason: 'Unified development/preview hostname active.',
      requiresLogin: false,
      loginMode: 'customer_auth',
      requiredModuleLabel: 'Unified Preview',
      recommendedHostname: null,
      recommendedUrl: null,
    };
  }

  if (domainContext.resolutionStatus === 'unknown_domain' || !domainContext.mapping) {
    return {
      allowed: false,
      reason: `Hostname "${domainContext.effectiveHostname || 'unknown'}" is not registered for ${PRIMARY_ROOT_DOMAIN}.`,
      requiresLogin: false,
      loginMode: 'customer_auth',
      requiredModuleLabel: 'Unknown Domain',
      recommendedHostname: `www.${PRIMARY_ROOT_DOMAIN}`,
      recommendedUrl: `https://www.${PRIMARY_ROOT_DOMAIN}/`,
    };
  }

  const mapping = domainContext.mapping;
  const assignedModules = getMappingModules(mapping);

  // Any domain with storefront enabled (or explicitly marked public) allows anonymous storefront browsing
  if (assignedModules.includes('storefront') && !mapping.requiresAuth) {
    return {
      allowed: true,
      reason: 'Public customer storefront access allowed.',
      requiresLogin: false,
      loginMode: 'customer_auth',
      requiredModuleLabel: mapping.label,
      recommendedHostname: mapping.hostname,
      recommendedUrl: `https://${mapping.hostname}/`,
    };
  }

  // Operational subdomains require authentication
  if (!isAuthenticated || !subject || !subject.isAuthenticated) {
    return {
      allowed: false,
      reason: `Sign in with an authorized account to access ${mapping.label} (${mapping.hostname}).`,
      requiresLogin: true,
      loginMode: mapping.loginMode,
      requiredModuleLabel: mapping.label,
      recommendedHostname: mapping.hostname,
      recommendedUrl: null,
    };
  }

  // Super Admin has master governance access across all operational subdomains
  if (subject.role === 'super_admin' && subject.isActive !== false) {
    return {
      allowed: true,
      reason: 'Authorized via Super Admin master access.',
      requiresLogin: false,
      loginMode: mapping.loginMode,
      requiredModuleLabel: mapping.label,
      recommendedHostname: mapping.hostname,
      recommendedUrl: `https://${mapping.hostname}/`,
    };
  }

  // Check if role is explicitly permitted OR holds any required RBAC module view permission
  const effectiveRoles = [subject.role, ...(subject.additionalRoles || [])];
  const roleAllowed = effectiveRoles.some((r) => mapping.allowedRoles.includes(r as any));
  const rbacModuleAllowed =
    mapping.requiredRbacModules.length === 0 ||
    mapping.requiredRbacModules.some(
      (modId) => evaluateAccess(subject, modId, 'view', rolesRegistry).allowed
    );

  if (roleAllowed && rbacModuleAllowed) {
    return {
      allowed: true,
      reason: `Authorized for ${mapping.label} (${mapping.hostname}) under role "${subject.role}".`,
      requiresLogin: false,
      loginMode: mapping.loginMode,
      requiredModuleLabel: mapping.label,
      recommendedHostname: mapping.hostname,
      recommendedUrl: `https://${mapping.hostname}/`,
    };
  }

  const recommended = getRecommendedDomainForRole(subject.role, mappings);
  const recommendedUrl = recommended
    ? buildSafeDomainUrl(recommended.hostname, {
        mappings,
        isDevUnified: domainContext.isSimulated,
      })
    : null;

  return {
    allowed: false,
    reason: `Your account role (${subject.role.replace(/_/g, ' ')}) is not authorized for ${mapping.label} (${mapping.hostname}). Please open your assigned workspace domain instead.`,
    requiresLogin: false,
    loginMode: mapping.loginMode,
    requiredModuleLabel: mapping.label,
    recommendedHostname: recommended?.hostname || null,
    recommendedUrl,
  };
}

/**
 * Read active dev domain simulation parameter from URL query or sessionStorage (dev/preview only).
 */
export function readClientSimulatedDomain(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const queryDomain = params.get(DOMAIN_SIMULATOR_QUERY_PARAM);
    if (queryDomain !== null) {
      const trimmed = queryDomain.trim().toLowerCase();
      if (!trimmed || trimmed === 'reset' || trimmed === 'default') {
        sessionStorage.removeItem(DOMAIN_SIMULATOR_STORAGE_KEY);
        return null;
      }
      sessionStorage.setItem(DOMAIN_SIMULATOR_STORAGE_KEY, trimmed);
      return trimmed;
    }
    return sessionStorage.getItem(DOMAIN_SIMULATOR_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setClientSimulatedDomain(hostname: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (!hostname) {
      sessionStorage.removeItem(DOMAIN_SIMULATOR_STORAGE_KEY);
      url.searchParams.delete(DOMAIN_SIMULATOR_QUERY_PARAM);
    } else {
      const clean = normalizeHostname(hostname);
      sessionStorage.setItem(DOMAIN_SIMULATOR_STORAGE_KEY, clean);
      url.searchParams.set(DOMAIN_SIMULATOR_QUERY_PARAM, clean);
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // Ignore storage errors
  }
}
