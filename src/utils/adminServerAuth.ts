import { getSupabaseClient } from '../services/supabaseClient';

/**
 * In-memory server admin session manager.
 * Holds the server-issued Authorization: Bearer token strictly in JS memory
 * (never persisted in localStorage or sessionStorage).
 */

let inMemoryAdminToken: string | null = null;

export function getAdminServerToken(): string | null {
  return inMemoryAdminToken;
}

export function setAdminServerToken(token: string | null): void {
  inMemoryAdminToken = token;
}

export function getAdminAuthHeaders(): Record<string, string> {
  if (!inMemoryAdminToken) return {};
  return { Authorization: `Bearer ${inMemoryAdminToken}` };
}

async function readActiveSupabaseAccessToken(): Promise<string | undefined> {
  try {
    const client = getSupabaseClient();
    if (!client) return undefined;
    const { data } = await client.auth.getSession();
    return data?.session?.access_token || undefined;
  } catch {
    return undefined;
  }
}

export async function fetchAdminServerAuthStatus(): Promise<{
  mode: 'env_configured' | 'claimed' | 'unclaimed';
  envConfigured: boolean;
  isClaimed: boolean;
  superAdminFallbackAvailable: boolean;
  authenticated: boolean;
}> {
  const res = await fetch('/api/admin/auth/status', {
    cache: 'no-store',
    credentials: 'include',
    headers: getAdminAuthHeaders(),
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json().catch(() => null) : null;
  if (!res.ok || !data || data.ok !== true || !['env_configured', 'claimed', 'unclaimed'].includes(data.mode)) {
    throw new Error(
      data?.error ||
        `Admin auth API returned an unexpected response (${res.status}). Check serverless API routing.`
    );
  }
  return {
    mode: data.mode,
    envConfigured: Boolean(data.envConfigured),
    isClaimed: Boolean(data.isClaimed),
    superAdminFallbackAvailable: Boolean(data.superAdminFallbackAvailable),
    authenticated: Boolean(data.authenticated),
  };
}

export async function tryUnlockAdminWithActiveSession(): Promise<{
  ok: boolean;
  message: string;
}> {
  try {
    const supabaseAccessToken = await readActiveSupabaseAccessToken();
    const res = await fetch('/api/admin/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...getAdminAuthHeaders(),
      },
      body: JSON.stringify({
        useActiveSession: true,
        ...(supabaseAccessToken ? { supabaseAccessToken } : {}),
      }),
    });
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};
    if (res.ok && data?.ok && data?.token) {
      setAdminServerToken(String(data.token));
      return { ok: true, message: data.message || 'Server admin session unlocked.' };
    }
    return { ok: false, message: data?.error || 'No active Super Admin server session found.' };
  } catch {
    return { ok: false, message: 'Unable to verify active Super Admin session.' };
  }
}

export async function claimOrLoginAdminServer(
  mode: 'claim' | 'login',
  passcode: string,
  options?: { email?: string }
): Promise<{
  ok: boolean;
  message: string;
  status?: number;
  mode?: 'env_configured' | 'claimed' | 'unclaimed';
}> {
  const endpoint = mode === 'claim' ? '/api/admin/auth/claim' : '/api/admin/auth/login';
  const supabaseAccessToken = await readActiveSupabaseAccessToken();
  const res = await fetch(endpoint, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...getAdminAuthHeaders(),
    },
    body: JSON.stringify({
      passcode,
      ...(options?.email ? { email: options.email } : {}),
      ...(supabaseAccessToken ? { supabaseAccessToken } : {}),
    }),
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};
  if (!res.ok || !data?.ok || !data?.token) {
    return {
      ok: false,
      status: res.status,
      mode: data?.mode,
      message:
        data?.error ||
        (res.status === 405
          ? 'API POST route rejected (405). Verify Vercel /api/* rewrite rules.'
          : res.status === 404
            ? 'Admin auth API route not found (404). Verify Vercel serverless deployment.'
            : res.status >= 500
              ? `Server error (${res.status}) while verifying admin session.`
              : `Server admin verification failed (${res.status}).`),
    };
  }
  setAdminServerToken(String(data.token));
  return { ok: true, status: res.status, message: data.message || 'Server admin session unlocked.' };
}

export async function logoutAdminServer(): Promise<void> {
  try {
    await fetch('/api/admin/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: {
        ...getAdminAuthHeaders(),
        'X-Requested-With': 'XMLHttpRequest',
      },
    });
  } catch {
    // Ignore network errors during logout
  }
  setAdminServerToken(null);
}
