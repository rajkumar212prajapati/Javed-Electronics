import { createClient, SupabaseClient } from '@supabase/supabase-js';

const env =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env
    : typeof process !== 'undefined'
    ? process.env
    : ({} as Record<string, string>);

export const DEFAULT_PUBLISHABLE_KEY = '';

function isLikelyServiceRoleKey(key: string): boolean {
  const trimmed = String(key || '').trim();
  if (!trimmed) return false;
  if (/service[_-]?role|sb_secret_/i.test(trimmed)) return true;
  // Inspect JWT payload safely without trusting signature
  const parts = trimmed.split('.');
  if (parts.length === 3 && typeof atob === 'function') {
    try {
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (payload && String(payload.role || '').toLowerCase() === 'service_role') {
        return true;
      }
    } catch {
      // Non-JWT publishable key format
    }
  }
  return false;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export function getStoredSupabaseConfig(): SupabaseConfig {
  let storedUrl = '';
  let storedKey = '';

  if (typeof localStorage !== 'undefined') {
    try {
      storedUrl = localStorage.getItem('je_supabase_url') || '';
      storedKey = localStorage.getItem('je_supabase_anon_key') || '';
    } catch {}
  }

  const url = storedUrl || env.VITE_SUPABASE_URL || '';
  const rawKey = storedKey || env.VITE_SUPABASE_ANON_KEY || DEFAULT_PUBLISHABLE_KEY;
  const anonKey = isLikelyServiceRoleKey(rawKey) ? '' : rawKey;

  return { url, anonKey };
}

let activeClient: SupabaseClient | null = null;
let currentClientUrl = '';
let currentClientKey = '';

function getCrossSubdomainCookieDomain(): string | null {
  if (typeof window === 'undefined') return null;
  const host = String(window.location.hostname || '').toLowerCase();
  const rootDomain = String(env.VITE_PRIMARY_ROOT_DOMAIN || 'javedelectronics.in')
    .trim()
    .toLowerCase();
  const supportedRoots = Array.from(new Set([rootDomain, 'jemart.co.in'].filter(Boolean)));
  for (const root of supportedRoots) {
    if (host === root || host.endsWith(`.${root}`)) {
      return `.${root}`;
    }
  }
  return null;
}

function readCookieValue(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${encodeURIComponent(name)}=`;
  const parts = document.cookie ? document.cookie.split('; ') : [];
  for (const part of parts) {
    if (part.startsWith(prefix)) {
      try {
        return decodeURIComponent(part.slice(prefix.length));
      } catch {
        return part.slice(prefix.length);
      }
    }
  }
  return null;
}

function writeCookieValue(name: string, value: string, cookieDomain: string, maxAgeSec: number): void {
  if (typeof document === 'undefined') return;
  const secureFlag = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; Path=/; Domain=${cookieDomain}; Max-Age=${maxAgeSec}; SameSite=Lax${secureFlag}`;
}

function deleteCookieValue(name: string, cookieDomain: string): void {
  if (typeof document === 'undefined') return;
  const secureFlag = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${encodeURIComponent(name)}=; Path=/; Domain=${cookieDomain}; Max-Age=0; SameSite=Lax${secureFlag}`;
}

/**
 * Cross-subdomain Supabase auth storage adapter:
 * - On *.javedelectronics.in, mirrors auth keys across subdomains via Secure SameSite=Lax cookies
 *   (chunked if >3500 bytes) + localStorage cache so users stay logged in across admin/store/warehouse/finance/ops/rider.
 * - On localhost / preview (.run.app / .vercel.app), uses standard localStorage with zero disruption.
 */
function createDomainAwareSupabaseStorage() {
  const CHUNK_SIZE = 3200;
  return {
    getItem(key: string): string | null {
      const cookieDomain = getCrossSubdomainCookieDomain();
      if (cookieDomain) {
        const chunkCountRaw = readCookieValue(`${key}.chunks`);
        if (chunkCountRaw) {
          const count = Number(chunkCountRaw);
          if (Number.isInteger(count) && count > 0 && count <= 10) {
            let combined = '';
            for (let i = 0; i < count; i++) {
              const part = readCookieValue(`${key}.${i}`);
              if (part === null) return null;
              combined += part;
            }
            return combined;
          }
        }
        const single = readCookieValue(key);
        if (single !== null) return single;
      }
      try {
        return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
      } catch {
        return null;
      }
    },
    setItem(key: string, value: string): void {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(key, value);
        }
      } catch {
        // Ignore quota errors
      }
      const cookieDomain = getCrossSubdomainCookieDomain();
      if (cookieDomain) {
        const ttlSec = 60 * 60 * 24 * 7; // 7 days
        if (value.length <= CHUNK_SIZE) {
          deleteCookieValue(`${key}.chunks`, cookieDomain);
          writeCookieValue(key, value, cookieDomain, ttlSec);
        } else {
          deleteCookieValue(key, cookieDomain);
          const chunks = Math.ceil(value.length / CHUNK_SIZE);
          writeCookieValue(`${key}.chunks`, String(chunks), cookieDomain, ttlSec);
          for (let i = 0; i < chunks; i++) {
            writeCookieValue(
              `${key}.${i}`,
              value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
              cookieDomain,
              ttlSec
            );
          }
        }
      }
    },
    removeItem(key: string): void {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(key);
        }
      } catch {
        // Ignore storage errors
      }
      const cookieDomain = getCrossSubdomainCookieDomain();
      if (cookieDomain) {
        deleteCookieValue(key, cookieDomain);
        const chunkCountRaw = readCookieValue(`${key}.chunks`);
        const count = Number(chunkCountRaw || 0);
        for (let i = 0; i < Math.min(count, 10); i++) {
          deleteCookieValue(`${key}.${i}`, cookieDomain);
        }
        deleteCookieValue(`${key}.chunks`, cookieDomain);
      }
    },
  };
}

export function getSupabaseClient(): SupabaseClient | null {
  const { url, anonKey } = getStoredSupabaseConfig();

  if (!url || !anonKey || !url.startsWith('https://') || url === 'https://your-project.supabase.co') {
    return null;
  }

  if (activeClient && currentClientUrl === url && currentClientKey === anonKey) {
    return activeClient;
  }

  try {
    activeClient = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: createDomainAwareSupabaseStorage(),
      },
      db: {
        schema: 'public',
      },
    });
    currentClientUrl = url;
    currentClientKey = anonKey;
    return activeClient;
  } catch (err) {
    console.warn('Failed to initialize Supabase client:', err);
    return null;
  }
}

export const isSupabaseConfigured = Boolean(
  getStoredSupabaseConfig().url &&
  getStoredSupabaseConfig().url.startsWith('https://') &&
  getStoredSupabaseConfig().url !== 'https://your-project.supabase.co'
);

export const supabase = getSupabaseClient();

/**
 * Save credentials and update active client
 */
export function saveSupabaseCredentials(url: string, anonKey: string): { success: boolean; message: string } {
  try {
    const cleanUrl = url.trim();
    const cleanKey = anonKey.trim();

    if (cleanUrl && !cleanUrl.startsWith('https://')) {
      return { success: false, message: 'Supabase Project URL must start with https://.' };
    }
    if (isLikelyServiceRoleKey(cleanKey)) {
      return {
        success: false,
        message: 'Security block: Service-role or secret keys must never be saved in the browser. Use the public anon/publishable key only.',
      };
    }

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('je_supabase_url', cleanUrl);
      localStorage.setItem('je_supabase_anon_key', cleanKey);
    }

    // Reset client to reinitialize
    activeClient = null;
    currentClientUrl = '';
    currentClientKey = '';
    getSupabaseClient();

    return { success: true, message: 'Supabase credentials saved successfully.' };
  } catch (err: any) {
    return { success: false, message: `Failed to save: ${err.message}` };
  }
}

/**
 * Health check helper for database connection
 */
export async function testSupabaseConnection(
  customUrl?: string,
  customKey?: string
): Promise<{ ok: boolean; message: string; tableExists?: boolean }> {
  let clientToTest: SupabaseClient | null = null;

  if (customUrl && customKey) {
    const cleanCustomUrl = customUrl.trim();
    const cleanCustomKey = customKey.trim();

    if (!cleanCustomUrl.startsWith('https://')) {
      return { ok: false, message: 'Supabase Project URL must start with https://.' };
    }
    if (isLikelyServiceRoleKey(cleanCustomKey)) {
      return {
        ok: false,
        message:
          'Security block: Service-role or secret keys must never be used in the browser. Use the public anon/publishable key only.',
      };
    }

    try {
      clientToTest = createClient(cleanCustomUrl, cleanCustomKey);
    } catch (err: any) {
      return { ok: false, message: `Invalid client parameters: ${err.message}` };
    }
  } else {
    clientToTest = getSupabaseClient();
  }

  if (!clientToTest) {
    return {
      ok: false,
      message: 'Supabase Project URL not configured. Enter your project URL (e.g. https://[id].supabase.co).',
    };
  }

  try {
    const { data, error } = await clientToTest
      .from('festival_campaigns')
      .select('id')
      .limit(1);

    if (error) {
      if (error.code === '42P01') {
        // relation does not exist
        return {
          ok: false,
          tableExists: false,
          message: 'Connected to Supabase project, but "festival_campaigns" table is not created yet. Please execute the SQL migration.',
        };
      }
      return {
        ok: false,
        message: `Database responded with error: ${error.message} (${error.code})`,
      };
    }

    return {
      ok: true,
      tableExists: true,
      message: 'Successfully connected to Supabase! Table "festival_campaigns" is ready and active.',
    };
  } catch (err: any) {
    return {
      ok: false,
      message: `Failed to reach Supabase API: ${err.message}. Check your Project URL and network.`,
    };
  }
}
