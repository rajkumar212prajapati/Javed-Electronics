import { getAdminAuthHeaders, setAdminServerToken } from '../utils/adminServerAuth';
import { readClientSimulatedDomain } from '../utils/domainRouter';
import type {
  DomainMappingRecord,
  DomainModuleId,
  DomainRuntimeConfig,
  ResolvedDomainContext,
} from '../types/domainRouting';

export interface DomainResolveResponse {
  ok: boolean;
  domainContext: ResolvedDomainContext;
  environment: DomainRuntimeConfig['environment'];
  primaryRootDomain: string;
  cookieDomain: string | null;
  mappings: DomainMappingRecord[];
}

export interface VercelDnsBlueprint {
  rootDomain: string;
  provider: string;
  sslAutoProvisioning: string;
  records: Array<{
    type: string;
    host: string;
    fqdn: string;
    value: string;
    ttl: string;
    purpose: string;
  }>;
}

export interface DomainAdminConfigResponse {
  ok: boolean;
  config: DomainRuntimeConfig;
  dnsBlueprint: VercelDnsBlueprint;
  currentDomainContext: ResolvedDomainContext;
}

function buildDomainRequestHeaders(includeAdminAuth = false): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  const simulated = readClientSimulatedDomain();
  if (simulated) {
    headers['X-Simulated-Host'] = simulated;
  }
  if (includeAdminAuth) {
    Object.assign(headers, getAdminAuthHeaders());
  }
  return headers;
}

export async function fetchResolvedDomain(): Promise<DomainResolveResponse> {
  const res = await fetch('/api/domains/resolve', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildDomainRequestHeaders(false),
  });
  const data = await res.json();
  return data as DomainResolveResponse;
}

export async function fetchAdminDomainConfig(): Promise<DomainAdminConfigResponse> {
  const res = await fetch('/api/domains/config', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildDomainRequestHeaders(true),
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};
  if (!res.ok || !data?.ok) {
    const err = new Error(
      data?.error || `Failed to load domain configuration (${res.status}).`
    ) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as DomainAdminConfigResponse;
}

export async function saveCustomDomainMapping(payload: {
  hostname: string;
  module: DomainModuleId;
  modules?: DomainModuleId[];
  label?: string;
  description?: string;
  aliases?: string[];
  isActive?: boolean;
  dnsRecordType?: 'A' | 'CNAME' | 'TXT';
  dnsTarget?: string;
}): Promise<{ record: DomainMappingRecord; dnsBlueprint: VercelDnsBlueprint }> {
  const res = await fetch('/api/domains/custom', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...buildDomainRequestHeaders(true),
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Failed to save custom domain.');
  }
  return { record: data.record, dnsBlueprint: data.dnsBlueprint };
}

export async function updateDomainMapping(
  id: string,
  patch: {
    hostname?: string;
    module?: DomainModuleId;
    modules?: DomainModuleId[];
    label?: string;
    description?: string;
    isActive?: boolean;
    verificationStatus?: DomainMappingRecord['verificationStatus'];
    aliases?: string[];
    dnsRecordType?: 'A' | 'CNAME' | 'TXT';
    dnsTarget?: string;
    sslEnabled?: boolean;
  }
): Promise<DomainMappingRecord> {
  const res = await fetch(`/api/domains/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...buildDomainRequestHeaders(true),
    },
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Failed to update domain mapping.');
  }
  return data.record as DomainMappingRecord;
}

export async function removeCustomDomainMapping(id: string): Promise<void> {
  const res = await fetch(`/api/domains/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildDomainRequestHeaders(true),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Failed to remove custom domain.');
  }
}

export async function exchangeSupabaseTokenForDomainSession(accessToken: string): Promise<boolean> {
  try {
    const res = await fetch('/api/domains/session/supabase', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({}),
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    if (data?.ok && typeof data?.token === 'string' && data.token.length > 0) {
      setAdminServerToken(data.token);
    }
    return true;
  } catch {
    return false;
  }
}
