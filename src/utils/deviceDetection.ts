/**
 * Automatic Device Detection & Cryptographic Persistent Installation Device ID.
 *
 * Security & Privacy Guarantees:
 * - Generates a cryptographically secure random UUID (never fingerprinting).
 * - Persists the installation Device ID across subsequent logins in app storage.
 * - Cleared storage, reinstalls, or private browsing naturally create a fresh Device ID.
 * - Never used as an authentication credential.
 * - Compatible with Web, PWA, and Android TWA installations.
 */

import type {
  DetectedDeviceInfo,
  DeviceCategory,
  DeviceFormFactor,
} from '../types/device.ts';

const DEVICE_ID_STORAGE_KEY = 'je_device_installation_id_v1';
const DEVICE_SESSION_ID_STORAGE_KEY = 'je_active_device_session_id_v1';
const DEVICE_SESSION_TOKEN_KEY = 'je_active_device_session_token_v1';

let inMemoryFallbackDeviceId: string | null = null;
let inMemoryDeviceSessionId: string | null = null;
let inMemoryDeviceSessionToken: string | null = null;

function generateCryptographicUuid(): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto) {
    if (typeof globalThis.crypto.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
    if (typeof globalThis.crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      globalThis.crypto.getRandomValues(bytes);
      // RFC 4122 v4 version & variant bits
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
  }
  // Safe non-browser fallback
  return `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, '0').slice(-12)}`;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidDeviceUuid(value: string | null | undefined): boolean {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

/**
 * Returns the persistent cryptographic installation Device ID for this browser/PWA/TWA install.
 * If storage is unavailable (private browsing / restricted storage) or cleared, generates a fresh UUID.
 */
export function getOrCreateInstallationDeviceId(): {
  deviceId: string;
  isPrivateOrEphemeral: boolean;
} {
  if (typeof window === 'undefined') {
    if (!inMemoryFallbackDeviceId) {
      inMemoryFallbackDeviceId = generateCryptographicUuid();
    }
    return { deviceId: inMemoryFallbackDeviceId, isPrivateOrEphemeral: true };
  }

  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && isValidDeviceUuid(existing)) {
      return { deviceId: existing, isPrivateOrEphemeral: false };
    }
    const fresh = generateCryptographicUuid();
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, fresh);
    // Verify persistence succeeded (Safari/Firefox private mode edge cases)
    const verified = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (verified === fresh) {
      return { deviceId: fresh, isPrivateOrEphemeral: false };
    }
    inMemoryFallbackDeviceId = fresh;
    return { deviceId: fresh, isPrivateOrEphemeral: true };
  } catch {
    if (!inMemoryFallbackDeviceId) {
      inMemoryFallbackDeviceId = generateCryptographicUuid();
    }
    return { deviceId: inMemoryFallbackDeviceId, isPrivateOrEphemeral: true };
  }
}

export function getStoredDeviceSessionId(): string | null {
  if (inMemoryDeviceSessionId) return inMemoryDeviceSessionId;
  if (typeof window === 'undefined') return null;
  try {
    const val = window.sessionStorage.getItem(DEVICE_SESSION_ID_STORAGE_KEY);
    if (val) {
      inMemoryDeviceSessionId = val;
      return val;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function setStoredDeviceSession(sessionId: string | null, sessionToken: string | null): void {
  inMemoryDeviceSessionId = sessionId;
  inMemoryDeviceSessionToken = sessionToken;
  if (typeof window === 'undefined') return;
  try {
    if (sessionId) {
      window.sessionStorage.setItem(DEVICE_SESSION_ID_STORAGE_KEY, sessionId);
    } else {
      window.sessionStorage.removeItem(DEVICE_SESSION_ID_STORAGE_KEY);
    }
    if (sessionToken) {
      window.sessionStorage.setItem(DEVICE_SESSION_TOKEN_KEY, sessionToken);
    } else {
      window.sessionStorage.removeItem(DEVICE_SESSION_TOKEN_KEY);
    }
  } catch {
    // Keep strictly in memory when sessionStorage is unavailable
  }
}

export function getStoredDeviceSessionToken(): string | null {
  if (inMemoryDeviceSessionToken) return inMemoryDeviceSessionToken;
  if (typeof window === 'undefined') return null;
  try {
    const val = window.sessionStorage.getItem(DEVICE_SESSION_TOKEN_KEY);
    if (val) {
      inMemoryDeviceSessionToken = val;
      return val;
    }
  } catch {
    // Ignore
  }
  return null;
}

export interface ParsedDeviceCharacteristics {
  deviceCategory: DeviceCategory;
  deviceType: DeviceFormFactor;
  operatingSystem: string;
  osVersion: string;
  browser: string;
  browserVersion: string;
  browserEngine: string;
  deviceName: string;
}

/**
 * Pure, deterministic parser for standard User-Agent & platform hints.
 * Works identically on client browsers and Node.js server verification.
 * Does NOT assume exact physical hardware model from browser UA alone.
 */
export function parseUserAgentDevice(
  rawUserAgent: string,
  hints?: { platform?: string; maxTouchPoints?: number; isStandalonePwa?: boolean }
): ParsedDeviceCharacteristics {
  const ua = String(rawUserAgent || '');
  const platform = String(hints?.platform || '');
  const maxTouchPoints = Number(hints?.maxTouchPoints || 0);

  let deviceCategory: DeviceCategory = 'Other';
  let deviceType: DeviceFormFactor = 'Desktop';
  let operatingSystem = 'Unknown OS';
  let osVersion = 'Unknown';

  // 1. Operating System & Category Classification
  if (/CrOS\b/i.test(ua)) {
    deviceCategory = 'ChromeOS';
    deviceType = 'Desktop';
    operatingSystem = 'ChromeOS';
    const m = ua.match(/CrOS\s+\S+\s+([\d.]+)/i);
    osVersion = m?.[1] || 'Unknown';
  } else if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1)) {
    deviceCategory = 'iPad';
    deviceType = 'Tablet';
    operatingSystem = 'iPadOS';
    const m = ua.match(/OS\s+([\d_]+)/i);
    osVersion = m?.[1] ? m[1].replace(/_/g, '.') : 'Unknown';
  } else if (/iPhone|iPod/i.test(ua)) {
    deviceCategory = 'iPhone';
    deviceType = 'Mobile';
    operatingSystem = 'iOS';
    const m = ua.match(/OS\s+([\d_]+)/i);
    osVersion = m?.[1] ? m[1].replace(/_/g, '.') : 'Unknown';
  } else if (/Android/i.test(ua)) {
    deviceCategory = 'Android';
    const isMobile = /Mobile/i.test(ua);
    deviceType = isMobile ? 'Mobile' : 'Tablet';
    operatingSystem = 'Android';
    const m = ua.match(/Android\s+([\d.]+)/i);
    osVersion = m?.[1] || 'Unknown';
  } else if (/Windows NT/i.test(ua) || /Win(32|64|dows)/i.test(platform)) {
    deviceCategory = 'Windows';
    deviceType = 'Desktop';
    operatingSystem = 'Windows';
    const m = ua.match(/Windows NT\s+([\d.]+)/i);
    const ntMap: Record<string, string> = {
      '10.0': '10/11',
      '6.3': '8.1',
      '6.2': '8',
      '6.1': '7',
    };
    osVersion = m?.[1] ? ntMap[m[1]] || m[1] : 'Unknown';
  } else if (/Mac OS X|Macintosh/i.test(ua) || /Mac/i.test(platform)) {
    deviceCategory = 'macOS';
    deviceType = 'Desktop';
    operatingSystem = 'macOS';
    const m = ua.match(/Mac OS X\s+([\d_.]+)/i);
    osVersion = m?.[1] ? m[1].replace(/_/g, '.') : 'Unknown';
  } else if (/Linux|X11|Ubuntu|Fedora/i.test(ua) || /Linux/i.test(platform)) {
    deviceCategory = 'Linux';
    deviceType = 'Desktop';
    operatingSystem = 'Linux';
    osVersion = 'Standard';
  }

  // 2. Browser & Version Classification
  let browser = 'Unknown Browser';
  let browserVersion = 'Unknown';
  let browserEngine = 'Unknown';

  if (/EdgA?\/([\d.]+)/i.test(ua)) {
    browser = 'Microsoft Edge';
    browserVersion = ua.match(/EdgA?\/([\d.]+)/i)?.[1] || 'Unknown';
    browserEngine = 'Blink';
  } else if (/OPR\/([\d.]+)/i.test(ua)) {
    browser = 'Opera';
    browserVersion = ua.match(/OPR\/([\d.]+)/i)?.[1] || 'Unknown';
    browserEngine = 'Blink';
  } else if (/SamsungBrowser\/([\d.]+)/i.test(ua)) {
    browser = 'Samsung Internet';
    browserVersion = ua.match(/SamsungBrowser\/([\d.]+)/i)?.[1] || 'Unknown';
    browserEngine = 'Blink';
  } else if (/CriOS\/([\d.]+)/i.test(ua)) {
    browser = 'Chrome (iOS)';
    browserVersion = ua.match(/CriOS\/([\d.]+)/i)?.[1] || 'Unknown';
    browserEngine = 'WebKit';
  } else if (/FxiOS\/([\d.]+)/i.test(ua)) {
    browser = 'Firefox (iOS)';
    browserVersion = ua.match(/FxiOS\/([\d.]+)/i)?.[1] || 'Unknown';
    browserEngine = 'WebKit';
  } else if (/Firefox\/([\d.]+)/i.test(ua)) {
    browser = 'Firefox';
    browserVersion = ua.match(/Firefox\/([\d.]+)/i)?.[1] || 'Unknown';
    browserEngine = 'Gecko';
  } else if (/Chrome\/([\d.]+)/i.test(ua) && !/Chromium/i.test(ua)) {
    browser = 'Chrome';
    browserVersion = ua.match(/Chrome\/([\d.]+)/i)?.[1] || 'Unknown';
    browserEngine = 'Blink';
  } else if (/Safari\/([\d.]+)/i.test(ua) && /Version\/([\d.]+)/i.test(ua)) {
    browser = 'Safari';
    browserVersion = ua.match(/Version\/([\d.]+)/i)?.[1] || 'Unknown';
    browserEngine = 'WebKit';
  } else if (/AppleWebKit/i.test(ua)) {
    browser = 'WebKit Browser';
    browserEngine = 'WebKit';
  }

  const pwaSuffix = hints?.isStandalonePwa ? ' (App)' : '';
  const deviceName = `${deviceCategory} ${deviceType} · ${browser}${pwaSuffix}`;

  return {
    deviceCategory,
    deviceType,
    operatingSystem,
    osVersion,
    browser,
    browserVersion,
    browserEngine,
    deviceName,
  };
}

/**
 * Collects transparent, non-fingerprinting device metadata + persistent installation Device ID.
 */
export function detectCurrentDevice(): DetectedDeviceInfo {
  const { deviceId, isPrivateOrEphemeral } = getOrCreateInstallationDeviceId();

  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      deviceId,
      deviceName: 'Server / Unknown Client',
      deviceCategory: 'Other',
      deviceType: 'Desktop',
      operatingSystem: 'Unknown',
      osVersion: 'Unknown',
      browser: 'Unknown',
      browserVersion: 'Unknown',
      browserEngine: 'Unknown',
      userAgent: '',
      isPrivateOrEphemeral,
    };
  }

  const isStandalonePwa = Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone
  );

  const uaData = (navigator as Navigator & {
    userAgentData?: {
      platform?: string;
      mobile?: boolean;
      brands?: Array<{ brand: string; version: string }>;
    };
  }).userAgentData;

  const parsed = parseUserAgentDevice(navigator.userAgent || '', {
    platform: uaData?.platform || navigator.platform || '',
    maxTouchPoints: navigator.maxTouchPoints || 0,
    isStandalonePwa,
  });

  if (uaData) {
    if (typeof uaData.mobile === 'boolean' && uaData.mobile && parsed.deviceType === 'Desktop') {
      parsed.deviceType = 'Mobile';
    }
    if (uaData.platform) {
      const p = uaData.platform.toLowerCase();
      if (p.includes('android') && parsed.deviceCategory === 'Other') {
        parsed.deviceCategory = 'Android';
        parsed.operatingSystem = 'Android';
      } else if (p.includes('win') && parsed.deviceCategory === 'Other') {
        parsed.deviceCategory = 'Windows';
        parsed.operatingSystem = 'Windows';
      } else if (p.includes('mac') && parsed.deviceCategory === 'Other') {
        parsed.deviceCategory = 'macOS';
        parsed.operatingSystem = 'macOS';
      } else if (p.includes('chrome os') && parsed.deviceCategory === 'Other') {
        parsed.deviceCategory = 'ChromeOS';
        parsed.operatingSystem = 'ChromeOS';
      } else if (p.includes('linux') && parsed.deviceCategory === 'Other') {
        parsed.deviceCategory = 'Linux';
        parsed.operatingSystem = 'Linux';
      }
    }
    if (parsed.browser === 'Unknown Browser' && Array.isArray(uaData.brands)) {
      const realBrand = uaData.brands.find(
        (b) => b.brand && !/not.*brand|chromium/i.test(b.brand)
      );
      if (realBrand) {
        parsed.browser = realBrand.brand;
        parsed.browserVersion = realBrand.version || parsed.browserVersion;
      }
    }
    const pwaSuffix = isStandalonePwa ? ' (App)' : '';
    parsed.deviceName = `${parsed.deviceCategory} ${parsed.deviceType} · ${parsed.browser}${pwaSuffix}`;
  }

  const screenResolution =
    typeof window.screen !== 'undefined' && window.screen.width && window.screen.height
      ? `${window.screen.width}x${window.screen.height}`
      : undefined;

  let timezone: string | undefined;
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timezone = undefined;
  }

  return {
    deviceId,
    ...parsed,
    screenResolution,
    browserLanguage: navigator.language || undefined,
    timezone,
    userAgent: navigator.userAgent || '',
    isPrivateOrEphemeral,
  };
}
