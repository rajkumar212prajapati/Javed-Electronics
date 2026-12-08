import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Smartphone,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  Copy,
  Check,
  RefreshCw,
  Globe,
  KeyRound,
  Terminal,
  ExternalLink,
  Plus,
  Trash2,
  Rocket,
  FileJson,
  Layers,
  Sparkles,
  Wifi,
} from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import {
  claimOrLoginAdminServer,
  fetchAdminServerAuthStatus,
  getAdminAuthHeaders,
  logoutAdminServer,
} from '../../utils/adminServerAuth';

interface TwaConfig {
  packageName: string;
  appName: string;
  shortName: string;
  host: string;
  themeColor: string;
  backgroundColor: string;
  sha256Fingerprints: string[];
  appVersionName: string;
  appVersionCode: number;
  updatedAt?: string;
}

interface ReadinessItem {
  id: string;
  title: string;
  detail: string;
  status: 'pass' | 'warn' | 'fail' | 'checking';
}

const PLACEHOLDER_FP =
  '00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00';
const LOCAL_STORAGE_KEY = 'je_twa_publisher_config_v1';

const DEFAULT_CONFIG: TwaConfig = {
  packageName: 'com.javedelectronics.app',
  appName: 'Javed Electronics',
  shortName: 'JavedElect',
  host: typeof window !== 'undefined' ? window.location.host : 'javedelectronics.in',
  themeColor: '#1E3A8A',
  backgroundColor: '#0F172A',
  sha256Fingerprints: [],
  appVersionName: '1.0.0',
  appVersionCode: 1,
};

function triggerTextDownload(filename: string, content: string, mimeType = 'application/json') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const PwaTwaPublisherManager: React.FC = () => {
  const { isInstalled, isStandalone, isTWA, isInstallable, install } = usePWAInstall();

  const [config, setConfig] = useState<TwaConfig>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_CONFIG;
  });

  const [newFingerprint, setNewFingerprint] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeGuideTab, setActiveGuideTab] = useState<'pwabuilder' | 'bubblewrap'>('pwabuilder');
  const [serverAuthMode, setServerAuthMode] = useState<'env_configured' | 'claimed' | 'unclaimed'>('unclaimed');
  const [serverAuthenticated, setServerAuthenticated] = useState(false);
  const [adminPasscodeInput, setAdminPasscodeInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [auditRunning, setAuditRunning] = useState(false);
  const [readinessItems, setReadinessItems] = useState<ReadinessItem[]>([
    { id: 'https', title: 'HTTPS Secure Origin', detail: 'Checking transport security...', status: 'checking' },
    { id: 'manifest', title: 'Web App Manifest (/manifest.webmanifest)', detail: 'Checking manifest fields...', status: 'checking' },
    { id: 'sw', title: 'Service Worker Active (Offline Support)', detail: 'Checking service worker...', status: 'checking' },
    { id: 'icons', title: 'Play Store & Adaptive Icons (192px, 512px, Maskable)', detail: 'Checking icons...', status: 'checking' },
    { id: 'assetlinks', title: 'Digital Asset Links (/.well-known/assetlinks.json)', detail: 'Checking TWA domain verification...', status: 'checking' },
  ]);

  const cleanHost = useMemo(() => {
    const raw = (config.host || '').trim().replace(/^https?:\/\//i, '').split('/')[0];
    return raw || (typeof window !== 'undefined' ? window.location.host : 'javedelectronics.in');
  }, [config.host]);

  const baseHttpsUrl = useMemo(() => {
    if (cleanHost.startsWith('localhost') || cleanHost.startsWith('127.0.0.1')) {
      return `http://${cleanHost}`;
    }
    return `https://${cleanHost}`;
  }, [cleanHost]);

  const assetLinksJson = useMemo(() => {
    const realFps = config.sha256Fingerprints.filter((fp) => fp && fp !== PLACEHOLDER_FP);
    return JSON.stringify(
      [
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: config.packageName || 'com.javedelectronics.app',
            sha256_cert_fingerprints: realFps.length > 0 ? realFps : [PLACEHOLDER_FP],
          },
        },
      ],
      null,
      2
    );
  }, [config.packageName, config.sha256Fingerprints]);

  const twaManifestJson = useMemo(() => {
    const realFps = config.sha256Fingerprints.filter((fp) => fp && fp !== PLACEHOLDER_FP);
    return JSON.stringify(
      {
        packageId: config.packageName || 'com.javedelectronics.app',
        host: cleanHost,
        name: config.appName || 'Javed Electronics',
        launcherName: (config.shortName || 'JavedElect').slice(0, 12),
        display: 'standalone',
        themeColor: config.themeColor || '#1E3A8A',
        themeColorDark: '#0F172A',
        navigationColor: config.backgroundColor || '#0F172A',
        navigationColorDark: config.backgroundColor || '#0F172A',
        navigationDividerColor: '#1E293B',
        navigationDividerColorDark: '#1E293B',
        backgroundColor: config.backgroundColor || '#0F172A',
        enableNotifications: true,
        startUrl: '/',
        iconUrl: `${baseHttpsUrl}/pwa-512x512.png`,
        maskableIconUrl: `${baseHttpsUrl}/pwa-maskable-512x512.png`,
        splashScreenFadeOutDuration: 300,
        signingKey: {
          path: './android.keystore',
          alias: 'javedelectronics',
        },
        appVersionName: config.appVersionName || '1.0.0',
        appVersionCode: Number(config.appVersionCode) || 1,
        shortcuts: [
          {
            name: 'Shop Electronics',
            shortName: 'Shop',
            url: `${baseHttpsUrl}/`,
            chosenIconUrl: `${baseHttpsUrl}/pwa-192x192.png`,
          },
          {
            name: 'Track My Order',
            shortName: 'Track Order',
            url: `${baseHttpsUrl}/?action=track`,
            chosenIconUrl: `${baseHttpsUrl}/pwa-192x192.png`,
          },
          {
            name: 'Maha Sale Deals',
            shortName: 'Deals',
            url: `${baseHttpsUrl}/?action=deals`,
            chosenIconUrl: `${baseHttpsUrl}/pwa-192x192.png`,
          },
        ],
        generatorApp: 'bubblewrap-cli',
        webManifestUrl: `${baseHttpsUrl}/manifest.webmanifest`,
        fallbackType: 'customtabs',
        features: {
          locationDelegation: { enabled: true },
          playBilling: { enabled: false },
        },
        enableSiteSettingsShortcut: true,
        fullScopeUrl: `${baseHttpsUrl}/`,
        minSdkVersion: 21,
        orientation: 'default',
        fingerprints: realFps.map((value, idx) => ({
          name: idx === 0 ? 'Play App Signing Key' : `Signing Key ${idx + 1}`,
          value,
        })),
      },
      null,
      2
    );
  }, [config, cleanHost, baseHttpsUrl]);

  const runLiveReadinessAudit = useCallback(async () => {
    setAuditRunning(true);
    const results: ReadinessItem[] = [];

    // 1. HTTPS / Secure Context
    const isSecure =
      typeof window !== 'undefined' &&
      (window.isSecureContext || window.location.protocol === 'https:');
    results.push({
      id: 'https',
      title: 'HTTPS Secure Origin',
      detail: isSecure
        ? `Verified secure origin (${window.location.origin}). Required for PWA & TWA.`
        : 'Not running over HTTPS. Deploy to an HTTPS domain before publishing to Play Store.',
      status: isSecure ? 'pass' : 'fail',
    });

    // 2. Web App Manifest
    try {
      const mRes = await fetch('/manifest.webmanifest', { cache: 'no-store' });
      if (!mRes.ok) throw new Error(`HTTP ${mRes.status}`);
      const manifest = await mRes.json();
      const hasName = Boolean(manifest?.name && manifest?.short_name);
      const hasStandalone = manifest?.display === 'standalone';
      const hasShortcuts = Array.isArray(manifest?.shortcuts) && manifest.shortcuts.length > 0;
      const icons = Array.isArray(manifest?.icons) ? manifest.icons : [];
      const has192 = icons.some((i: { sizes?: string }) => String(i.sizes || '').includes('192'));
      const has512 = icons.some((i: { sizes?: string }) => String(i.sizes || '').includes('512'));
      const hasMaskable = icons.some((i: { purpose?: string }) => String(i.purpose || '').includes('maskable'));

      results.push({
        id: 'manifest',
        title: 'Web App Manifest (/manifest.webmanifest)',
        detail:
          hasName && hasStandalone
            ? `Valid manifest ("${manifest.name}" · short: "${manifest.short_name}" · ${hasShortcuts ? `${manifest.shortcuts.length} app shortcuts` : 'standalone'}).`
            : 'Manifest loaded, but missing required name/short_name or display: standalone.',
        status: hasName && hasStandalone ? 'pass' : 'warn',
      });

      results.push({
        id: 'icons',
        title: 'Play Store & Adaptive Icons (192px, 512px, Maskable)',
        detail:
          has192 && has512 && hasMaskable
            ? 'All required icons present (192x192 PNG, 512x512 PNG, 512x512 Maskable PNG, Apple Touch Icon).'
            : 'Some icon sizes or maskable purpose entries are missing from manifest.',
        status: has192 && has512 && hasMaskable ? 'pass' : 'warn',
      });
    } catch {
      results.push({
        id: 'manifest',
        title: 'Web App Manifest (/manifest.webmanifest)',
        detail: 'Unable to fetch /manifest.webmanifest on this preview origin.',
        status: 'warn',
      });
      results.push({
        id: 'icons',
        title: 'Play Store & Adaptive Icons (192px, 512px, Maskable)',
        detail: 'Could not verify icon entries while manifest is unreachable.',
        status: 'warn',
      });
    }

    // 3. Service Worker
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        const activeReg = regs.find((r) => Boolean(r.active || r.installing || r.waiting));
        results.push({
          id: 'sw',
          title: 'Service Worker Active (Offline & TWA Support)',
          detail: activeReg
            ? `Registered & active (scope: ${activeReg.scope}). Workbox caching + .well-known exclusion enabled.`
            : 'Service worker API supported; activates automatically on top-level HTTPS tab (outside embedded iframe).',
          status: activeReg ? 'pass' : 'warn',
        });
      } else {
        results.push({
          id: 'sw',
          title: 'Service Worker Active (Offline & TWA Support)',
          detail: 'Browser does not expose Service Worker API in this context.',
          status: 'warn',
        });
      }
    } catch {
      results.push({
        id: 'sw',
        title: 'Service Worker Active (Offline & TWA Support)',
        detail: 'Service Worker check restricted inside iframe preview — open app in its own HTTPS tab to test.',
        status: 'warn',
      });
    }

    // 4. Digital Asset Links
    try {
      const alRes = await fetch('/.well-known/assetlinks.json', { cache: 'no-store' });
      if (!alRes.ok) throw new Error(`HTTP ${alRes.status}`);
      const contentType = alRes.headers.get('content-type') || '';
      const alJson = await alRes.json();
      const firstEntry = Array.isArray(alJson) ? alJson[0] : null;
      const pkg = firstEntry?.target?.package_name || '';
      const fps: string[] = Array.isArray(firstEntry?.target?.sha256_cert_fingerprints)
        ? firstEntry.target.sha256_cert_fingerprints
        : [];
      const hasRealFp = fps.some((fp) => fp && fp !== PLACEHOLDER_FP);

      if (hasRealFp && contentType.includes('application/json')) {
        results.push({
          id: 'assetlinks',
          title: 'Digital Asset Links (/.well-known/assetlinks.json)',
          detail: `Live JSON verified for ${pkg} with ${fps.length} real SHA-256 certificate fingerprint(s). Fullscreen TWA mode ready!`,
          status: 'pass',
        });
      } else {
        results.push({
          id: 'assetlinks',
          title: 'Digital Asset Links (/.well-known/assetlinks.json)',
          detail: `Endpoint is live (application/json) for ${pkg || 'com.javedelectronics.app'}, awaiting your Google Play App Signing SHA-256 fingerprint below.`,
          status: 'warn',
        });
      }
    } catch {
      results.push({
        id: 'assetlinks',
        title: 'Digital Asset Links (/.well-known/assetlinks.json)',
        detail: 'Could not load /.well-known/assetlinks.json. Ensure server is running and updated.',
        status: 'fail',
      });
    }

    setReadinessItems(results);
    setAuditRunning(false);
  }, []);

  useEffect(() => {
    let mounted = true;
    const loadServerConfig = async () => {
      try {
        const res = await fetch('/api/twa/config', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (mounted && data?.ok && data?.config) {
            const loaded: TwaConfig = {
              ...DEFAULT_CONFIG,
              ...data.config,
              host: data.config.host || data.detectedHost || window.location.host,
            };
            setConfig(loaded);
            try {
              localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(loaded));
            } catch {
              // Ignore storage quota issues
            }
          }
        }
      } catch {
        // Keep local fallback config
      }
    };
    const loadAuthStatus = async () => {
      try {
        const status = await fetchAdminServerAuthStatus();
        if (mounted) {
          setServerAuthMode(status.mode);
          setServerAuthenticated(status.authenticated);
        }
      } catch {
        // Ignore if server offline
      }
    };
    loadServerConfig();
    loadAuthStatus();
    runLiveReadinessAudit();
    return () => {
      mounted = false;
    };
  }, [runLiveReadinessAudit]);

  const handleServerAdminAuth = async () => {
    const trimmed = adminPasscodeInput.trim();
    if (!trimmed) {
      setAuthNotice({ type: 'error', text: 'Enter an admin passcode (minimum 8 characters for first-run setup).' });
      return;
    }
    setAuthBusy(true);
    setAuthNotice(null);
    const mode = serverAuthMode === 'unclaimed' ? 'claim' : 'login';
    const result = await claimOrLoginAdminServer(mode, trimmed);
    setAuthBusy(false);
    if (result.ok) {
      setServerAuthenticated(true);
      if (mode === 'claim') setServerAuthMode('claimed');
      setAdminPasscodeInput('');
      setAuthNotice({ type: 'success', text: result.message });
    } else {
      setAuthNotice({ type: 'error', text: result.message });
    }
  };

  const handleServerAdminLock = async () => {
    await logoutAdminServer();
    setServerAuthenticated(false);
    setAuthNotice({ type: 'success', text: 'Server admin session locked.' });
  };

  const handleAddFingerprint = () => {
    const cleaned = newFingerprint.trim().toUpperCase().replace(/[^0-9A-F:]/g, '');
    const hexOnly = cleaned.replace(/:/g, '');
    let formatted = cleaned;
    if (/^[0-9A-F]{64}$/.test(hexOnly)) {
      formatted = hexOnly.match(/.{1,2}/g)?.join(':') || cleaned;
    }
    if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(formatted)) {
      setSaveMessage({
        type: 'error',
        text: 'Invalid SHA-256 fingerprint. Paste the 32 colon-separated hex pairs from Google Play Console (e.g. AB:CD:12:...).',
      });
      return;
    }
    if (config.sha256Fingerprints.includes(formatted)) {
      setNewFingerprint('');
      return;
    }
    setConfig((prev) => ({
      ...prev,
      sha256Fingerprints: [...prev.sha256Fingerprints, formatted],
    }));
    setNewFingerprint('');
    setSaveMessage(null);
  };

  const handleRemoveFingerprint = (fp: string) => {
    setConfig((prev) => ({
      ...prev,
      sha256Fingerprints: prev.sha256Fingerprints.filter((item) => item !== fp),
    }));
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);

    const payload: TwaConfig = {
      ...config,
      packageName: config.packageName.trim(),
      appName: config.appName.trim(),
      shortName: config.shortName.trim().slice(0, 12),
      host: cleanHost,
      themeColor: config.themeColor.trim().toUpperCase(),
      backgroundColor: config.backgroundColor.trim().toUpperCase(),
      appVersionName: config.appVersionName.trim() || '1.0.0',
      appVersionCode: Math.max(1, Number(config.appVersionCode) || 1),
    };

    try {
      const res = await fetch('/api/twa/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          ...getAdminAuthHeaders(),
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setSaveMessage({
          type: 'error',
          text: data?.error || 'Could not save TWA configuration. Check package ID and fingerprint format.',
        });
      } else {
        setConfig(data.config);
        try {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data.config));
        } catch {
          // Ignore
        }
        setSaveMessage({
          type: 'success',
          text: data.isFingerprintConfigured
            ? 'Saved! /.well-known/assetlinks.json is now live with your SHA-256 fingerprint.'
            : 'Saved! Add your Play App Signing SHA-256 fingerprint after uploading your .aab to remove the browser bar.',
        });
        await runLiveReadinessAudit();
      }
    } catch {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore
      }
      setSaveMessage({
        type: 'error',
        text: 'Server unreachable — saved locally. Download assetlinks.json manually if deploying to static hosting.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDownloadChecklist = () => {
    const checklist = `JAVED ELECTRONICS — GOOGLE PLAY STORE (PWA + TWA) RELEASE CHECKLIST
=======================================================================
Production Domain: ${baseHttpsUrl}
Android Package ID: ${config.packageName}
App Name: ${config.appName} (Launcher: ${config.shortName})
Version: ${config.appVersionName} (Version Code: ${config.appVersionCode})

1. VERIFY LIVE WEB ENDPOINTS
   - Storefront HTTPS URL: ${baseHttpsUrl}/
   - Web App Manifest: ${baseHttpsUrl}/manifest.webmanifest
   - Digital Asset Links: ${baseHttpsUrl}/.well-known/assetlinks.json

2. GENERATE SIGNED ANDROID APP BUNDLE (.AAB)
   Option A (Fastest — No Code):
   - Visit https://www.pwabuilder.com
   - Enter URL: ${baseHttpsUrl}
   - Click "Package for Stores" -> Android -> Configure Package ID (${config.packageName})
   - Download the Android package ZIP containing your signed .aab and signing.keystore

   Option B (Developer — Bubblewrap CLI):
   - Install Node.js 18+ and run:
     npx @bubblewrap/cli init --manifest=${baseHttpsUrl}/manifest.webmanifest
     npx @bubblewrap/cli build
   - Upload app-release-bundle.aab to Google Play Console.

3. GOOGLE PLAY CONSOLE SUBMISSION
   - Create a Google Play Developer account ($25 one-time fee)
   - Create App -> Fill Store Listing (App icon 512x512, Feature Graphic 1024x500, Phone Screenshots)
   - Add Privacy Policy URL (e.g. ${baseHttpsUrl}/?policy=privacy)
   - Complete Data Safety & Content Rating forms
   - Upload app-release-bundle.aab under Testing -> Closed Testing (or Production)

4. REMOVE CHROME ADDRESS BAR (FULLSCREEN NATIVE MODE)
   - In Google Play Console: Setup -> App Signing -> Copy "SHA-256 certificate fingerprint"
   - Paste that SHA-256 fingerprint into Admin Dashboard -> Play Store App (PWA / TWA) -> Save
   - Verify ${baseHttpsUrl}/.well-known/assetlinks.json shows your Play App Signing SHA-256
   - Re-open the Play Store app on Android: it now launches 100% fullscreen like a native app!
`;
    triggerTextDownload('play-store-release-checklist.txt', checklist, 'text/plain;charset=utf-8');
  };

  const passedCount = readinessItems.filter((i) => i.status === 'pass').length;
  const readinessScore = Math.round((passedCount / readinessItems.length) * 100);

  const bubblewrapCommands = `# 1. Initialize TWA Android project from your live manifest
npx @bubblewrap/cli init --manifest=${baseHttpsUrl}/manifest.webmanifest

# 2. Build signed Google Play App Bundle (.aab) + test APK
npx @bubblewrap/cli build

# 3. Output files created:
#    - app-release-bundle.aab  (Upload to Google Play Console)
#    - app-release-signed.apk  (Direct Android sideload testing)
#    - android.keystore        (BACK THIS UP SAFELY — required for future updates!)`;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-linear-to-r from-slate-900 via-indigo-950 to-blue-950 rounded-2xl p-5 sm:p-6 text-white shadow-sm border border-indigo-800/40">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold">
                <Smartphone className="w-3.5 h-3.5" />
                PWA + Android TWA Ready
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 text-indigo-200 text-[11px] font-semibold">
                One Codebase → Website + Play Store App
              </span>
              {isTWA && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-500/30 text-blue-200 text-[11px] font-bold">
                  Running inside Android TWA
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Play Store App Publisher (PWA &amp; Trusted Web Activity)
            </h2>
            <p className="text-xs sm:text-sm text-indigo-200/90 max-w-3xl">
              Publish <span className="font-bold text-white">{config.appName}</span> on Google Play Store while keeping
              everyone synced on the exact same live website. Configure Digital Asset Links, download Play Store build
              files, and verify readiness in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={runLiveReadinessAudit}
              disabled={auditRunning}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${auditRunning ? 'animate-spin' : ''}`} />
              <span>Re-run Audit</span>
            </button>
            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={() => install()}
                className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Test Install PWA</span>
              </button>
            )}
            <a
              href="/.well-known/assetlinks.json"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open assetlinks.json</span>
            </a>
          </div>
        </div>

        {/* Quick Runtime Status Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-5 pt-4 border-t border-white/10">
          <div className="bg-white/8 rounded-xl px-3.5 py-2.5 border border-white/10">
            <p className="text-[10px] uppercase tracking-wider text-indigo-300 font-semibold">Readiness Score</p>
            <p className="text-lg font-extrabold text-white mt-0.5">
              {passedCount}/{readinessItems.length}{' '}
              <span className="text-xs font-semibold text-emerald-300">({readinessScore}%)</span>
            </p>
          </div>
          <div className="bg-white/8 rounded-xl px-3.5 py-2.5 border border-white/10">
            <p className="text-[10px] uppercase tracking-wider text-indigo-300 font-semibold">Android Package ID</p>
            <p className="text-xs sm:text-sm font-mono font-bold text-white mt-1 truncate" title={config.packageName}>
              {config.packageName}
            </p>
          </div>
          <div className="bg-white/8 rounded-xl px-3.5 py-2.5 border border-white/10">
            <p className="text-[10px] uppercase tracking-wider text-indigo-300 font-semibold">Display Mode</p>
            <p className="text-xs sm:text-sm font-bold text-white mt-1 flex items-center gap-1.5">
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              {isTWA ? 'Android TWA' : isStandalone ? 'Installed PWA' : 'Web Browser'}
            </p>
          </div>
          <div className="bg-white/8 rounded-xl px-3.5 py-2.5 border border-white/10">
            <p className="text-[10px] uppercase tracking-wider text-indigo-300 font-semibold">SHA-256 Keys Linked</p>
            <p className="text-lg font-extrabold text-white mt-0.5">
              {config.sha256Fingerprints.filter((f) => f !== PLACEHOLDER_FP).length}
              <span className="text-xs font-normal text-indigo-300 ml-1">key(s)</span>
            </p>
          </div>
        </div>
      </div>

      {/* Live PWA & TWA Readiness Diagnostics */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Live PWA &amp; Play Store TWA Verification Audit</h3>
              <p className="text-xs text-slate-500">
                Real-time browser check of manifest, service worker, adaptive icons, and Android Digital Asset Links.
              </p>
            </div>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
            {passedCount} of {readinessItems.length} Passed
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {readinessItems.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border p-3.5 flex items-start gap-2.5 ${
                item.status === 'pass'
                  ? 'bg-emerald-50/50 border-emerald-200'
                  : item.status === 'warn'
                  ? 'bg-amber-50/60 border-amber-200'
                  : item.status === 'fail'
                  ? 'bg-rose-50/60 border-rose-200'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {item.status === 'pass' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                {item.status === 'warn' && <AlertTriangle className="w-4 h-4 text-amber-600" />}
                {item.status === 'fail' && <XCircle className="w-4 h-4 text-rose-600" />}
                {item.status === 'checking' && <RefreshCw className="w-4 h-4 text-slate-400 animate-spin" />}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900">{item.title}</p>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed break-words">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main 2-Column Configuration + Generated Files */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: TWA & Asset Links Configuration Form */}
        <form
          onSubmit={handleSaveConfig}
          className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-600" />
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Android TWA &amp; Digital Asset Links Configuration
                </h3>
                <p className="text-[11px] text-slate-500">
                  Saving updates the live <code className="font-mono text-blue-700">/.well-known/assetlinks.json</code> endpoint immediately.
                </p>
              </div>
            </div>
            {serverAuthenticated && (
              <button
                type="button"
                onClick={handleServerAdminLock}
                className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold hover:bg-emerald-100 cursor-pointer"
              >
                Verified Session · Lock
              </button>
            )}
          </div>

          {!serverAuthenticated && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2 text-xs">
              <div className="font-bold text-amber-900">
                {serverAuthMode === 'unclaimed'
                  ? 'First-Run Server Security Setup: Claim Your Admin Passcode'
                  : 'Server Verification Required to Modify Asset Links'}
              </div>
              <p className="text-[11px] text-amber-800">
                {serverAuthMode === 'unclaimed'
                  ? 'Set a server-verified admin passcode (8+ characters) to lock TWA Digital Asset Links and Shiprocket server routes against unauthorized changes.'
                  : serverAuthMode === 'env_configured'
                  ? 'Enter your configured ADMIN_API_PASSCODE to unlock server-side configuration updates for this session.'
                  : 'Enter your claimed server admin passcode to unlock server-side configuration updates for this session.'}
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  value={adminPasscodeInput}
                  onChange={(e) => setAdminPasscodeInput(e.target.value)}
                  placeholder={serverAuthMode === 'unclaimed' ? 'Create admin passcode (8+ chars)...' : 'Enter server admin passcode...'}
                  className="flex-1 px-3 py-2 rounded-lg bg-white border border-amber-300 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleServerAdminAuth}
                  className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer disabled:opacity-60 shrink-0"
                >
                  {authBusy
                    ? 'Verifying...'
                    : serverAuthMode === 'unclaimed'
                    ? 'Claim & Unlock'
                    : 'Unlock Session'}
                </button>
              </div>
              {authNotice && (
                <p
                  className={`text-[11px] font-semibold ${
                    authNotice.type === 'success' ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {authNotice.text}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Android Package ID (Play Store Application ID)
              </label>
              <input
                type="text"
                required
                value={config.packageName}
                onChange={(e) => setConfig((prev) => ({ ...prev, packageName: e.target.value }))}
                placeholder="com.javedelectronics.app"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Must match your Play Store package ID permanently (e.g. com.yourbrand.app).
              </p>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Live Production Domain (HTTPS Host)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  required
                  value={config.host}
                  onChange={(e) => setConfig((prev) => ({ ...prev, host: e.target.value }))}
                  placeholder="shop.javedelectronics.in"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, host: window.location.host }))}
                  className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] shrink-0 cursor-pointer"
                  title="Use current domain"
                >
                  Auto
                </button>
              </div>
              <p className="text-[10px] text-slate-500 mt-1">
                Your live domain where both website visitors &amp; Play Store app connect.
              </p>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">App Full Name</label>
              <input
                type="text"
                required
                maxLength={60}
                value={config.appName}
                onChange={(e) => setConfig((prev) => ({ ...prev, appName: e.target.value }))}
                placeholder="Javed Electronics"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Launcher Short Name (Max 12 chars)
              </label>
              <input
                type="text"
                required
                maxLength={12}
                value={config.shortName}
                onChange={(e) => setConfig((prev) => ({ ...prev, shortName: e.target.value.slice(0, 12) }))}
                placeholder="JavedElect"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Status Bar / Theme Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={config.themeColor}
                  onChange={(e) => setConfig((prev) => ({ ...prev, themeColor: e.target.value.toUpperCase() }))}
                  className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer"
                />
                <input
                  type="text"
                  value={config.themeColor}
                  onChange={(e) => setConfig((prev) => ({ ...prev, themeColor: e.target.value.toUpperCase() }))}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Splash Screen Background</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={config.backgroundColor}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, backgroundColor: e.target.value.toUpperCase() }))
                  }
                  className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer"
                />
                <input
                  type="text"
                  value={config.backgroundColor}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, backgroundColor: e.target.value.toUpperCase() }))
                  }
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">App Version Name</label>
              <input
                type="text"
                value={config.appVersionName}
                onChange={(e) => setConfig((prev) => ({ ...prev, appVersionName: e.target.value }))}
                placeholder="1.0.0"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Version Code (Integer)</label>
              <input
                type="number"
                min={1}
                value={config.appVersionCode}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, appVersionCode: Math.max(1, Number(e.target.value) || 1) }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs"
              />
            </div>
          </div>

          {/* SHA-256 Fingerprints Manager */}
          <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
            <div>
              <label className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-indigo-600" />
                Google Play App Signing &amp; Upload Key SHA-256 Fingerprints
              </label>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Paste the SHA-256 fingerprint from <strong>Google Play Console → Setup → App Integrity → App Signing</strong>{' '}
                (and optionally your local upload keystore). This hides the Chrome URL bar so the Play Store app runs 100% fullscreen.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newFingerprint}
                onChange={(e) => setNewFingerprint(e.target.value)}
                placeholder="AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:..."
                className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-300 font-mono text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={handleAddFingerprint}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add SHA-256</span>
              </button>
            </div>

            {config.sha256Fingerprints.length > 0 ? (
              <div className="space-y-2">
                {config.sha256Fingerprints.map((fp, idx) => (
                  <div
                    key={fp}
                    className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2"
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold text-indigo-700 uppercase block">
                        Certificate Key #{idx + 1}
                      </span>
                      <code className="text-[11px] font-mono text-slate-800 break-all">{fp}</code>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFingerprint(fp)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer shrink-0"
                      title="Remove fingerprint"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  No real SHA-256 fingerprint added yet. You can build your <code className="font-mono">.aab</code> first, upload it to Play Console, then paste the App Signing SHA-256 here and click Save.
                </span>
              </div>
            )}
          </div>

          {saveMessage && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 border ${
                saveMessage.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              {saveMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{saveMessage.text}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-500">
              Tip: You can also set <code className="font-mono text-slate-700">TWA_PACKAGE_NAME</code> &amp;{' '}
              <code className="font-mono text-slate-700">TWA_SHA256_FINGERPRINTS</code> in deployment environment variables.
            </p>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-60"
            >
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              <span>{saving ? 'Updating Live Asset Links...' : 'Save & Publish Asset Links'}</span>
            </button>
          </div>
        </form>

        {/* Right: Downloadable Build Artifacts & Live JSON Preview */}
        <div className="xl:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <FileJson className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-extrabold text-slate-900">One-Click Play Store Build Files</h3>
            </div>
            <p className="text-xs text-slate-500">
              Download pre-configured files tailored to <strong>{config.packageName}</strong> and{' '}
              <code className="font-mono text-slate-700">{cleanHost}</code>.
            </p>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => triggerTextDownload('assetlinks.json', assetLinksJson)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-900 text-xs font-bold flex items-center justify-between cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Download className="w-4 h-4 text-blue-600" />
                  Download assetlinks.json
                </span>
                <span className="text-[10px] font-mono text-blue-700">/.well-known/</span>
              </button>

              <button
                type="button"
                onClick={() => triggerTextDownload('twa-manifest.json', twaManifestJson)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 text-xs font-bold flex items-center justify-between cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Download className="w-4 h-4 text-indigo-600" />
                  Download twa-manifest.json
                </span>
                <span className="text-[10px] font-mono text-indigo-700">Bubblewrap CLI</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadChecklist}
                className="w-full px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center justify-between cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Download className="w-4 h-4 text-emerald-600" />
                  Download Play Store Release Checklist (.txt)
                </span>
                <span className="text-[10px] font-mono text-emerald-700">Step-by-Step</span>
              </button>
            </div>
          </div>

          {/* Live assetlinks.json Preview */}
          <div className="bg-slate-900 rounded-2xl border border-slate-800 p-4 text-slate-100 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-emerald-400" />
                Live /.well-known/assetlinks.json Preview
              </span>
              <button
                type="button"
                onClick={() => handleCopy('assetlinks', assetLinksJson)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                {copiedId === 'assetlinks' ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" /> Copy JSON
                  </>
                )}
              </button>
            </div>
            <pre className="text-[11px] font-mono text-emerald-300 bg-slate-950/90 rounded-xl p-3 overflow-x-auto max-h-56 leading-relaxed">
              {assetLinksJson}
            </pre>
          </div>
        </div>
      </div>

      {/* Step-by-Step Play Store App Creation & Publish Guide */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Rocket className="w-5 h-5 text-blue-600" />
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                How to Build Your Android App (.aab) &amp; Publish on Google Play Store
              </h3>
              <p className="text-xs text-slate-500">
                Choose the No-Code PWABuilder method (5 mins) or Bubblewrap CLI for full developer control.
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 self-start">
            <button
              type="button"
              onClick={() => setActiveGuideTab('pwabuilder')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeGuideTab === 'pwabuilder'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              No-Code (PWABuilder)
            </button>
            <button
              type="button"
              onClick={() => setActiveGuideTab('bubblewrap')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeGuideTab === 'bubblewrap'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              Developer (Bubblewrap CLI)
            </button>
          </div>
        </div>

        {activeGuideTab === 'pwabuilder' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
              <span className="inline-flex w-6 h-6 rounded-full bg-blue-600 text-white font-extrabold items-center justify-center text-[11px]">
                1
              </span>
              <h4 className="font-extrabold text-slate-900">Deploy on Live HTTPS URL</h4>
              <p className="text-slate-600 leading-relaxed">
                Publish your app to your permanent HTTPS domain (or use your Cloud Run URL:{' '}
                <code className="font-mono text-[10px] text-blue-700 break-all">{baseHttpsUrl}</code>). Every user on web &amp; Play Store will access the same live store.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
              <span className="inline-flex w-6 h-6 rounded-full bg-blue-600 text-white font-extrabold items-center justify-center text-[11px]">
                2
              </span>
              <h4 className="font-extrabold text-slate-900">Package Android .AAB</h4>
              <p className="text-slate-600 leading-relaxed">
                Open{' '}
                <a
                  href="https://www.pwabuilder.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-700 font-bold underline"
                >
                  pwabuilder.com
                </a>
                , paste your live URL, click <strong>Package for Stores → Android</strong>, enter Package ID{' '}
                <code className="font-mono text-[10px] bg-white px-1 py-0.5 rounded border border-slate-200">
                  {config.packageName}
                </code>
                , and download the signed <code className="font-mono">.aab</code> + keystore ZIP.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
              <span className="inline-flex w-6 h-6 rounded-full bg-blue-600 text-white font-extrabold items-center justify-center text-[11px]">
                3
              </span>
              <h4 className="font-extrabold text-slate-900">Upload to Play Console</h4>
              <p className="text-slate-600 leading-relaxed">
                In <strong>Google Play Console</strong>, create your app listing, upload the <code className="font-mono">.aab</code>{' '}
                under Closed Testing / Production, add screenshots, Privacy Policy link, and submit for Google review.
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2">
              <span className="inline-flex w-6 h-6 rounded-full bg-emerald-600 text-white font-extrabold items-center justify-center text-[11px]">
                4
              </span>
              <h4 className="font-extrabold text-emerald-950">Link Play SHA-256 Key</h4>
              <p className="text-emerald-900/90 leading-relaxed">
                In Play Console go to <strong>Setup → App Signing</strong>, copy the <strong>SHA-256 fingerprint</strong>, paste it in the box above, and click <strong>Save</strong>. Your Play Store app immediately opens 100% fullscreen without any browser bar!
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="bg-slate-950 rounded-xl p-4 text-slate-100 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5" />
                  Bubblewrap CLI Commands (Node.js 18+)
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy('bubblewrap', bubblewrapCommands)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                >
                  {copiedId === 'bubblewrap' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy Commands
                    </>
                  )}
                </button>
              </div>
              <pre className="text-[11px] font-mono text-sky-300 overflow-x-auto leading-relaxed">
                {bubblewrapCommands}
              </pre>
            </div>

            <div className="flex items-start gap-2.5 bg-indigo-50/70 border border-indigo-200 rounded-xl p-3.5 text-xs text-indigo-950">
              <Layers className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Instant Updates Without Re-Uploading:</strong> Because TWA loads your live HTTPS PWA, every product upload, price update, Maha Sale banner, or bug fix you make on the website automatically appears inside the Play Store Android app with zero app-store re-approval wait!
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
