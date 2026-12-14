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

export async function fetchAdminServerAuthStatus(): Promise<{
  mode: 'env_configured' | 'claimed' | 'unclaimed';
  isClaimed: boolean;
  authenticated: boolean;
}> {
  const res = await fetch('/api/admin/auth/status', {
    cache: 'no-store',
    credentials: 'include',
    headers: getAdminAuthHeaders(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Admin auth server unavailable (${res.status}).`);
  }
  return {
    mode: data?.mode || 'unclaimed',
    isClaimed: Boolean(data?.isClaimed),
    authenticated: Boolean(data?.authenticated),
  };
}

export async function claimOrLoginAdminServer(
  mode: 'claim' | 'login',
  passcode: string
): Promise<{ ok: boolean; message: string }> {
  const endpoint = mode === 'claim' ? '/api/admin/auth/claim' : '/api/admin/auth/login';
  const res = await fetch(endpoint, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify({ passcode }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok || !data?.token) {
    return {
      ok: false,
      message:
        data?.error ||
        (res.status >= 500
          ? `Server error (${res.status}) while verifying admin session.`
          : 'Server admin verification failed.'),
    };
  }
  setAdminServerToken(String(data.token));
  return { ok: true, message: data.message || 'Server admin session unlocked.' };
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
