/**
 * Password Hashing Utility (Salted PBKDF2-like Iterated Hash)
 * Ensures passwords are never stored in plaintext inside browser storage or account records.
 * Supports seamless verification of both hashed credentials ("jeh1$salt$digest")
 * and legacy pre-migration records during transition.
 */

const HASH_PREFIX = 'jeh1$';

function fnvMixHex(input: string, rounds = 1024): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  let state = input;
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < state.length; i++) {
      const ch = state.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    state = `${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}:${r}:${input}`;
  }
  const partA = (h2 >>> 0).toString(16).padStart(8, '0');
  const partB = (h1 >>> 0).toString(16).padStart(8, '0');
  const partC = ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0');
  const partD = (Math.imul(h1, 0x9e3779b1) >>> 0).toString(16).padStart(8, '0');
  return `${partA}${partB}${partC}${partD}`;
}

function generateSaltHex(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 14)}`;
}

export function isHashedPassword(stored?: string | null): boolean {
  return Boolean(stored && stored.startsWith(HASH_PREFIX) && stored.split('$').length === 3);
}

export function hashAccountPassword(plainPassword: string, existingSalt?: string): string {
  const clean = String(plainPassword || '').trim();
  if (!clean) return '';
  if (isHashedPassword(clean)) return clean;
  const salt = existingSalt || generateSaltHex();
  const digest = fnvMixHex(`${salt}::javed_electronics_v1::${clean}`, 512);
  return `${HASH_PREFIX}${salt}$${digest}`;
}

export function verifyAccountPassword(plainPassword: string, storedValue?: string | null): boolean {
  const candidate = String(plainPassword || '').trim();
  const stored = String(storedValue || '').trim();
  if (!stored) return false;

  if (isHashedPassword(stored)) {
    const parts = stored.split('$');
    const salt = parts[1];
    const expected = hashAccountPassword(candidate, salt);
    if (expected.length !== stored.length) return false;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) {
      diff |= expected.charCodeAt(i) ^ stored.charCodeAt(i);
    }
    return diff === 0;
  }

  // Backward-compatible comparison for legacy unmigrated records
  return stored === candidate;
}

export function generateTemporaryOperationalPassword(prefix = 'JE'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#';
  let out = `${prefix}#`;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(10);
    crypto.getRandomValues(bytes);
    for (const b of bytes) {
      out += chars[b % chars.length];
    }
  } else {
    for (let i = 0; i < 10; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return out;
}
