import React from 'react';

const CHUNK_RELOAD_KEY = 'je_chunk_reload_guard';

export function isChunkOrModuleLoadError(error: unknown): boolean {
  const msg = String((error as { message?: string })?.message || error || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk \d+ failed|error loading dynamically imported module|MIME type|text\/html|reading '(useState|useEffect|useContext|useRef|useMemo|useCallback)'|Invalid hook call/i.test(
    msg
  );
}

/**
 * Unregister stale PWA service workers and clear outdated Workbox/runtime caches
 * before reloading once so connected domains never get trapped on old chunk hashes.
 */
export async function clearStaleAppCachesAndReload(force = false): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  try {
    const lastReload = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
    if (!force && Date.now() - lastReload < 15000) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    // Continue even if sessionStorage is restricted
  }

  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((reg) => reg.unregister().catch(() => false)));
    }
  } catch {
    // Ignore SW errors
  }

  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key).catch(() => false)));
    }
  } catch {
    // Ignore Cache API errors
  }

  window.location.reload();
  return true;
}

/**
 * Drop-in replacement for React.lazy that automatically retries transient chunk
 * fetches and recovers from stale PWA service-worker / post-deploy chunk hash mismatches.
 */
export function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  chunkName?: string
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      return await importer();
    } catch (firstErr) {
      // Single short retry for transient network hiccups
      await new Promise((resolve) => setTimeout(resolve, 250));
      try {
        return await importer();
      } catch (secondErr) {
        if (isChunkOrModuleLoadError(secondErr)) {
          console.warn(
            `[lazyWithRetry${chunkName ? `:${chunkName}` : ''}] Stale chunk detected; clearing caches and reloading.`,
            secondErr
          );
          const reloaded = await clearStaleAppCachesAndReload(false);
          if (reloaded) {
            // Keep Suspense pending while browser reloads
            return new Promise<{ default: T }>(() => {});
          }
        }
        throw secondErr instanceof Error ? secondErr : firstErr;
      }
    }
  });
}
