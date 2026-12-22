import { useEffect, useState } from 'react';
import { getAdminAuthHeaders } from '../utils/adminServerAuth';

export type VerificationPolicyPersistenceMode = 'supabase' | 'disk' | 'ephemeral';

export interface VerificationPolicy {
  requireEmailVerification: boolean;
  requireMobileVerification: boolean;
  updatedAt?: string;
  updatedBy?: string;
  persistenceMode?: VerificationPolicyPersistenceMode;
  persistedDurably?: boolean;
}

export const DEFAULT_VERIFICATION_POLICY: VerificationPolicy = {
  requireEmailVerification: true,
  requireMobileVerification: true,
};

export const VERIFICATION_POLICY_EVENT = 'je-verification-policy-changed';

export async function fetchVerificationPolicy(): Promise<VerificationPolicy> {
  try {
    const res = await fetch('/api/auth/verification-policy', {
      cache: 'no-store',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
      },
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      return DEFAULT_VERIFICATION_POLICY;
    }
    return {
      requireEmailVerification: data.requireEmailVerification !== false,
      requireMobileVerification: data.requireMobileVerification !== false,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
    };
  } catch {
    // Fail-closed: if unreachable, keep verification required
    return DEFAULT_VERIFICATION_POLICY;
  }
}

function createPolicyApiError(message: string, status: number): Error & { status: number } {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}

export async function fetchAdminVerificationPolicy(): Promise<VerificationPolicy> {
  const res = await fetch('/api/admin/verification-policy', {
    cache: 'no-store',
    credentials: 'include',
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
      ...getAdminAuthHeaders(),
    },
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};
  if (!res.ok || !data?.ok) {
    throw createPolicyApiError(
      data?.error || `Failed to load verification policy (${res.status}).`,
      res.status
    );
  }
  return {
    requireEmailVerification: data.requireEmailVerification !== false,
    requireMobileVerification: data.requireMobileVerification !== false,
    updatedAt: data.updatedAt,
    updatedBy: data.updatedBy,
    persistenceMode: data.persistenceMode,
    persistedDurably: typeof data.persistedDurably === 'boolean' ? data.persistedDurably : undefined,
  };
}

export async function updateAdminVerificationPolicy(patch: {
  requireEmailVerification?: boolean;
  requireMobileVerification?: boolean;
}): Promise<VerificationPolicy> {
  const res = await fetch('/api/admin/verification-policy', {
    method: 'PATCH',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...getAdminAuthHeaders(),
    },
    body: JSON.stringify(patch),
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};
  if (!res.ok || !data?.ok) {
    throw createPolicyApiError(
      data?.error || `Failed to update verification policy (${res.status}).`,
      res.status
    );
  }
  const updated: VerificationPolicy = {
    requireEmailVerification: data.requireEmailVerification !== false,
    requireMobileVerification: data.requireMobileVerification !== false,
    updatedAt: data.updatedAt,
    updatedBy: data.updatedBy,
    persistenceMode: data.persistenceMode,
    persistedDurably: typeof data.persistedDurably === 'boolean' ? data.persistedDurably : undefined,
  };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(VERIFICATION_POLICY_EVENT, { detail: updated }));
  }
  return updated;
}

export function useVerificationPolicy(): {
  policy: VerificationPolicy;
  loading: boolean;
  refresh: () => Promise<void>;
} {
  const [policy, setPolicy] = useState<VerificationPolicy>(DEFAULT_VERIFICATION_POLICY);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    const next = await fetchVerificationPolicy();
    setPolicy(next);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    void fetchVerificationPolicy().then((next) => {
      if (!active) return;
      setPolicy(next);
      setLoading(false);
    });

    const handleChange = (ev: Event) => {
      const detail = (ev as CustomEvent<VerificationPolicy>).detail;
      if (detail) {
        setPolicy(detail);
      } else {
        void fetchVerificationPolicy().then((next) => {
          if (active) setPolicy(next);
        });
      }
    };

    window.addEventListener(VERIFICATION_POLICY_EVENT, handleChange);
    return () => {
      active = false;
      window.removeEventListener(VERIFICATION_POLICY_EVENT, handleChange);
    };
  }, []);

  return { policy, loading, refresh };
}
