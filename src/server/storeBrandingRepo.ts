// ============================================================================
// STORE BRANDING & FOOTER SETTINGS — SERVER REPOSITORY
// Server-only persistence backed by Supabase PostgreSQL (SUPABASE_SERVICE_ROLE_KEY)
// with local JSON fallback when Supabase is unconfigured or table not migrated yet.
// ============================================================================

import fs from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveWritableDataFile } from './runtimePaths.ts';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';
import { INITIAL_BRANDING_SETTINGS, INITIAL_BRANDING_HISTORY } from '../data/marketplacePaymentsData.ts';
import type { BrandingHistoryEntry, BrandingSettings } from '../types/marketplacePayments.ts';

const STATE_FILE = resolveWritableDataFile('store_branding_state.json');
const MISSING_TABLE_RETRY_MS = 30_000;
const missingTableAt = new Map<string, number>();
const loggedMissingTables = new Set<string>();

export type StoreBrandingPersistenceMode = 'supabase' | 'local';

interface PersistedBrandingState {
  settings: BrandingSettings;
  history: BrandingHistoryEntry[];
}

function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    /could not find the table|relation .* does not exist/i.test(String(err.message || ''))
  );
}

function getReadyClient(table: string): SupabaseClient | null {
  const client = getServerSupabaseAdmin();
  if (!client) return null;
  const ts = missingTableAt.get(table);
  if (ts && Date.now() - ts < MISSING_TABLE_RETRY_MS) {
    return null;
  }
  return client;
}

function markTableMissing(table: string, err: { code?: string; message?: string }): void {
  missingTableAt.set(table, Date.now());
  if (!loggedMissingTables.has(table)) {
    loggedMissingTables.add(table);
    console.warn(
      `[storeBrandingRepo] Table "public.${table}" not found in Supabase. ` +
        'Run supabase/migrations/20261225000000_store_branding_and_identity.sql to enable persistent storage.',
      err.code || err.message
    );
  }
}

function markTableAvailable(table: string): void {
  missingTableAt.delete(table);
}

function safeText(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLen);
}

function safeUrlOrDataImage(value: unknown, fallback: string, allowDataImage: boolean): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length > 2_800_000) return fallback;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return trimmed;
  if (
    allowDataImage &&
    /^data:image\/(png|jpe?g|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=]+$/i.test(
      trimmed
    )
  ) {
    return trimmed;
  }
  return fallback;
}

function safeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : fallback;
}

function normalizeSettings(raw: Partial<BrandingSettings>, base: BrandingSettings): BrandingSettings {
  const rawTheme = raw.theme && typeof raw.theme === 'object' ? raw.theme : ({} as Partial<BrandingSettings['theme']>);
  const rawSocial =
    raw.socialLinks && typeof raw.socialLinks === 'object'
      ? raw.socialLinks
      : ({} as Partial<BrandingSettings['socialLinks']>);

  return {
    id: safeText(raw.id, base.id || 'brand_setting_001', 64) || 'brand_setting_001',
    brandName: safeText(raw.brandName, base.brandName, 160) || base.brandName,
    tagline: safeText(raw.tagline, base.tagline, 300),
    logoUrl: safeUrlOrDataImage(raw.logoUrl, base.logoUrl, true),
    faviconUrl: safeUrlOrDataImage(raw.faviconUrl, base.faviconUrl || '', true),
    supportPhone: safeText(raw.supportPhone, base.supportPhone, 40),
    supportWhatsApp: safeText(raw.supportWhatsApp, base.supportWhatsApp, 40),
    supportEmail: safeText(raw.supportEmail, base.supportEmail, 160),
    businessAddress: safeText(raw.businessAddress, base.businessAddress, 600),
    gstin: safeText(raw.gstin, base.gstin, 32).toUpperCase(),
    pan: safeText(raw.pan, base.pan, 20).toUpperCase(),
    theme: {
      primaryColor: safeHexColor(rawTheme.primaryColor, base.theme.primaryColor),
      secondaryColor: safeHexColor(rawTheme.secondaryColor, base.theme.secondaryColor),
      accentColor: safeHexColor(rawTheme.accentColor, base.theme.accentColor),
      fontFamily: (['Inter', 'Plus Jakarta Sans', 'Poppins', 'Roboto'].includes(
        String(rawTheme.fontFamily || '')
      )
        ? rawTheme.fontFamily
        : base.theme.fontFamily) as BrandingSettings['theme']['fontFamily'],
      borderRadius: (['rounded-md', 'rounded-lg', 'rounded-xl', 'rounded-2xl'].includes(
        String(rawTheme.borderRadius || '')
      )
        ? rawTheme.borderRadius
        : base.theme.borderRadius) as BrandingSettings['theme']['borderRadius'],
      mode: rawTheme.mode === 'dark' ? 'dark' : 'light',
    },
    promotionalTicker: safeText(raw.promotionalTicker, base.promotionalTicker, 400),
    heroHeadline: safeText(raw.heroHeadline, base.heroHeadline, 200),
    heroSubheadline: safeText(raw.heroSubheadline, base.heroSubheadline, 500),
    footerAbout: safeText(raw.footerAbout, base.footerAbout, 1200),
    socialLinks: {
      instagram: safeUrlOrDataImage(rawSocial.instagram, base.socialLinks?.instagram || '', false),
      facebook: safeUrlOrDataImage(rawSocial.facebook, base.socialLinks?.facebook || '', false),
      youtube: safeUrlOrDataImage(rawSocial.youtube, base.socialLinks?.youtube || '', false),
      twitter: safeUrlOrDataImage(rawSocial.twitter, base.socialLinks?.twitter || '', false),
    },
    businessHours: safeText(raw.businessHours, base.businessHours, 180),
    defaultCurrency: 'INR',
    defaultLanguage: raw.defaultLanguage === 'hi' ? 'hi' : 'en',
    version: typeof raw.version === 'number' && raw.version >= 1 ? Math.floor(raw.version) : base.version,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : new Date().toISOString(),
    updatedBy: safeText(raw.updatedBy, base.updatedBy || 'Super Admin', 160),
  };
}

function rowToSettings(row: Record<string, unknown>): BrandingSettings {
  return normalizeSettings(
    {
      id: row.setting_key as string,
      brandName: row.brand_name as string,
      tagline: row.tagline as string,
      logoUrl: row.logo_url as string,
      faviconUrl: row.favicon_url as string,
      supportPhone: row.support_phone as string,
      supportWhatsApp: row.support_whatsapp as string,
      supportEmail: row.support_email as string,
      businessAddress: row.business_address as string,
      gstin: row.gstin as string,
      pan: row.pan as string,
      theme: (row.theme as BrandingSettings['theme']) || INITIAL_BRANDING_SETTINGS.theme,
      promotionalTicker: row.promotional_ticker as string,
      heroHeadline: row.hero_headline as string,
      heroSubheadline: row.hero_subheadline as string,
      footerAbout: row.footer_about as string,
      socialLinks: (row.social_links as BrandingSettings['socialLinks']) || {},
      businessHours: row.business_hours as string,
      defaultCurrency: 'INR',
      defaultLanguage: row.default_language === 'hi' ? 'hi' : 'en',
      version: Number(row.version || 1),
      updatedAt: String(row.updated_at || new Date().toISOString()),
      updatedBy: String(row.updated_by || 'Super Admin'),
    },
    INITIAL_BRANDING_SETTINGS
  );
}

function settingsToRow(settings: BrandingSettings) {
  return {
    id: 1,
    setting_key: settings.id,
    brand_name: settings.brandName,
    tagline: settings.tagline,
    logo_url: settings.logoUrl,
    favicon_url: settings.faviconUrl,
    support_phone: settings.supportPhone,
    support_whatsapp: settings.supportWhatsApp,
    support_email: settings.supportEmail,
    business_address: settings.businessAddress,
    gstin: settings.gstin,
    pan: settings.pan,
    theme: settings.theme,
    promotional_ticker: settings.promotionalTicker,
    hero_headline: settings.heroHeadline,
    hero_subheadline: settings.heroSubheadline,
    footer_about: settings.footerAbout,
    social_links: settings.socialLinks,
    business_hours: settings.businessHours,
    default_currency: settings.defaultCurrency,
    default_language: settings.defaultLanguage,
    version: settings.version,
    updated_by: settings.updatedBy,
    updated_at: settings.updatedAt,
  };
}

function loadLocalState(): PersistedBrandingState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8')) as Partial<PersistedBrandingState>;
      const settings = parsed.settings
        ? normalizeSettings(parsed.settings, INITIAL_BRANDING_SETTINGS)
        : INITIAL_BRANDING_SETTINGS;
      const history = Array.isArray(parsed.history) && parsed.history.length > 0
        ? parsed.history
        : INITIAL_BRANDING_HISTORY;
      return { settings, history };
    }
  } catch {
    // fallback to defaults
  }
  return {
    settings: INITIAL_BRANDING_SETTINGS,
    history: INITIAL_BRANDING_HISTORY,
  };
}

function saveLocalState(state: PersistedBrandingState): void {
  try {
    const dir = path.dirname(STATE_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // Ignore read-only fs errors
  }
}

export async function loadStoreBranding(): Promise<{
  settings: BrandingSettings;
  history: BrandingHistoryEntry[];
  persistenceMode: StoreBrandingPersistenceMode;
}> {
  const local = loadLocalState();
  const sb = getReadyClient('store_branding_settings');
  if (!sb) {
    return { settings: local.settings, history: local.history, persistenceMode: 'local' };
  }

  const { data: row, error } = await sb
    .from('store_branding_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      markTableMissing('store_branding_settings', error);
    } else {
      console.error('[storeBrandingRepo] Failed to read store_branding_settings:', error.message);
    }
    return { settings: local.settings, history: local.history, persistenceMode: 'local' };
  }

  markTableAvailable('store_branding_settings');
  const settings = row ? rowToSettings(row as Record<string, unknown>) : local.settings;

  let history = local.history;
  const histSb = getReadyClient('store_branding_history');
  if (histSb) {
    const { data: hRows, error: hErr } = await histSb
      .from('store_branding_history')
      .select('id, version, settings_snapshot, changed_by, change_summary, created_at')
      .order('version', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(50);

    if (hErr) {
      if (isMissingTableError(hErr)) {
        markTableMissing('store_branding_history', hErr);
      }
    } else if (Array.isArray(hRows) && hRows.length > 0) {
      markTableAvailable('store_branding_history');
      history = hRows.map((h) => ({
        id: String(h.id),
        version: Number(h.version || 1),
        settingsSnapshot: normalizeSettings(
          (h.settings_snapshot as Partial<BrandingSettings>) || settings,
          INITIAL_BRANDING_SETTINGS
        ),
        changedBy: String(h.changed_by || 'Super Admin'),
        changeSummary: String(h.change_summary || ''),
        timestamp: String(h.created_at || new Date().toISOString()),
      }));
    }
  }

  if (row) {
    saveLocalState({ settings, history });
  }
  return { settings, history, persistenceMode: 'supabase' };
}

export async function saveStoreBranding(
  patch: Partial<BrandingSettings>,
  actorName: string,
  changeSummary: string
): Promise<
  | {
      ok: true;
      settings: BrandingSettings;
      history: BrandingHistoryEntry[];
      persistenceMode: StoreBrandingPersistenceMode;
    }
  | { ok: false; status: number; error: string }
> {
  const current = await loadStoreBranding();
  const nextVersion = Math.max(1, current.settings.version + 1);
  const now = new Date().toISOString();

  const updated = normalizeSettings(
    {
      ...patch,
      id: current.settings.id,
      version: nextVersion,
      updatedAt: now,
      updatedBy: actorName || 'Super Admin',
    },
    current.settings
  );

  if (!updated.brandName) {
    return { ok: false, status: 400, error: 'Brand name is required.' };
  }

  const historyEntry: BrandingHistoryEntry = {
    id: `bh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    version: nextVersion,
    settingsSnapshot: updated,
    changedBy: updated.updatedBy,
    changeSummary: safeText(changeSummary, 'Updated store branding & footer settings', 300),
    timestamp: now,
  };

  let persistenceMode: StoreBrandingPersistenceMode = 'local';
  const sb = getReadyClient('store_branding_settings');

  if (sb) {
    const { error: upsertErr } = await sb
      .from('store_branding_settings')
      .upsert(settingsToRow(updated), { onConflict: 'id' });

    if (upsertErr) {
      if (isMissingTableError(upsertErr)) {
        markTableMissing('store_branding_settings', upsertErr);
      } else {
        return {
          ok: false,
          status: 500,
          error: `Failed to save branding settings to Supabase: ${upsertErr.message}`,
        };
      }
    } else {
      markTableAvailable('store_branding_settings');
      persistenceMode = 'supabase';

      const histSb = getReadyClient('store_branding_history');
      if (histSb) {
        const { error: histErr } = await histSb.from('store_branding_history').insert({
          id: historyEntry.id,
          version: historyEntry.version,
          settings_snapshot: historyEntry.settingsSnapshot,
          changed_by: historyEntry.changedBy,
          change_summary: historyEntry.changeSummary,
          created_at: historyEntry.timestamp,
        });
        if (histErr) {
          if (isMissingTableError(histErr)) {
            markTableMissing('store_branding_history', histErr);
          } else {
            console.error('[storeBrandingRepo] Failed to insert branding history:', histErr.message);
          }
        } else {
          markTableAvailable('store_branding_history');
        }
      }
    }
  }

  const nextHistory = [historyEntry, ...current.history].slice(0, 50);
  saveLocalState({ settings: updated, history: nextHistory });
  return { ok: true, settings: updated, history: nextHistory, persistenceMode };
}

export async function rollbackStoreBranding(
  targetVersion: number,
  actorName: string
): Promise<
  | {
      ok: true;
      settings: BrandingSettings;
      history: BrandingHistoryEntry[];
      persistenceMode: StoreBrandingPersistenceMode;
    }
  | { ok: false; status: number; error: string }
> {
  const current = await loadStoreBranding();
  const entry = current.history.find((h) => h.version === targetVersion);
  if (!entry) {
    return { ok: false, status: 404, error: `Branding version v${targetVersion} not found.` };
  }
  return saveStoreBranding(
    entry.settingsSnapshot,
    `${actorName || 'Super Admin'} (Rollback)`,
    `Rolled back branding settings to v${targetVersion}`
  );
}
