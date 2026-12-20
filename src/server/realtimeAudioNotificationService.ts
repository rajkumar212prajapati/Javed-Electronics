import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type express from 'express';
import { getRuntimeDataDir } from './runtimePaths.ts';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';
import type {
  AudioNotificationSettings,
  AudioPlaybackStatus,
  NotificationPriority,
  OrderAudioEventType,
  OrderAudioNotificationPayload,
  OrderAudioNotificationRecord,
  PackerAudioSettings,
} from '../types/realtimeFulfilment.ts';

interface RealtimeClientSubscription {
  id: string;
  res: express.Response;
  userId: string;
  role: string;
  storeIds: string[];
  connectedAt: string;
}

interface PersistedAudioNotificationState {
  notifications: OrderAudioNotificationRecord[];
  audioSettings: AudioNotificationSettings;
  packerAudioSettings: PackerAudioSettings;
}

const MAX_NOTIFICATIONS = 2500;

export const DEFAULT_AUDIO_NOTIFICATION_SETTINGS: AudioNotificationSettings = {
  globalEnabled: true,
  volume: 0.85,
  repeatIntervalSec: 10,
  soundProfiles: {
    new_order: 'chime_bright',
    packing_task: 'pulse_urgent',
    ready_at_counter: 'bell_counter',
    rider_pickup: 'dispatch_dual',
    relay_task_assigned: 'relay_beacon',
    package_ready_collection: 'dispatch_dual',
    package_received_counter: 'bell_counter',
    final_delivery_assigned: 'radar_ping',
    exception_alert: 'pulse_urgent',
  },
  priorityByEvent: {
    new_order: 'urgent',
    packing_task: 'high',
    ready_at_counter: 'high',
    rider_pickup: 'urgent',
    relay_task_assigned: 'high',
    package_ready_collection: 'high',
    package_received_counter: 'normal',
    final_delivery_assigned: 'urgent',
    exception_alert: 'urgent',
  },
  enabledByRole: {
    super_admin: true,
    admin: true,
    operations_manager: true,
    order_management_team: true,
    store_manager: true,
    store_supervisor: true,
    store_packer: true,
    store_counter_staff: true,
    outlet_owner: true,
    store_staff: true,
    pos_user: true,
    warehouse_manager: true,
    warehouse_operator: true,
    warehouse_staff: true,
    relay_manager: true,
    relay_rider: true,
    delivery_manager: true,
    final_delivery_rider: true,
    dispatch_manager: true,
    dispatch_staff: true,
    delivery_staff: true,
  },
  enabledByStore: {},
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_PACKER_AUDIO_SETTINGS: PackerAudioSettings = {
  successSoundEnabled: true,
  failedScanSoundEnabled: true,
  wrongProductWarningEnabled: true,
  duplicateScanWarningEnabled: true,
  quantityMismatchWarningEnabled: true,
  volume: 0.9,
  updatedAt: new Date().toISOString(),
};

function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

class RealtimeAudioNotificationService {
  private state: PersistedAudioNotificationState | null = null;
  private sseClients = new Map<string, RealtimeClientSubscription>();

  private getStorePath(): string {
    const baseDir = path.resolve(getRuntimeDataDir());
    const target = path.resolve(baseDir, 'realtime-audio-notifications.json');
    if (!target.startsWith(baseDir + path.sep) && target !== baseDir) {
      throw new Error('Invalid notification persistence path.');
    }
    return target;
  }

  private loadState(): PersistedAudioNotificationState {
    if (this.state) return this.state;
    const filePath = this.getStorePath();
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (parsed && Array.isArray(parsed.notifications)) {
          this.state = {
            notifications: parsed.notifications.slice(0, MAX_NOTIFICATIONS),
            audioSettings: {
              ...DEFAULT_AUDIO_NOTIFICATION_SETTINGS,
              ...(parsed.audioSettings || {}),
              soundProfiles: {
                ...DEFAULT_AUDIO_NOTIFICATION_SETTINGS.soundProfiles,
                ...(parsed.audioSettings?.soundProfiles || {}),
              },
              priorityByEvent: {
                ...DEFAULT_AUDIO_NOTIFICATION_SETTINGS.priorityByEvent,
                ...(parsed.audioSettings?.priorityByEvent || {}),
              },
              enabledByRole: {
                ...DEFAULT_AUDIO_NOTIFICATION_SETTINGS.enabledByRole,
                ...(parsed.audioSettings?.enabledByRole || {}),
              },
              enabledByStore: {
                ...(parsed.audioSettings?.enabledByStore || {}),
              },
            },
            packerAudioSettings: {
              ...DEFAULT_PACKER_AUDIO_SETTINGS,
              ...(parsed.packerAudioSettings || {}),
            },
          };
          return this.state;
        }
      }
    } catch {
      // Fallback cleanly to default state
    }

    this.state = {
      notifications: [],
      audioSettings: { ...DEFAULT_AUDIO_NOTIFICATION_SETTINGS },
      packerAudioSettings: { ...DEFAULT_PACKER_AUDIO_SETTINGS },
    };
    return this.state;
  }

  private persist(): void {
    if (!this.state) return;
    const filePath = this.getStorePath();
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(this.state, null, 2), 'utf8');
    } catch {
      // Serverless / read-only fallback
    }
  }

  public resetForTests(): void {
    this.state = {
      notifications: [],
      audioSettings: {
        ...DEFAULT_AUDIO_NOTIFICATION_SETTINGS,
        soundProfiles: { ...DEFAULT_AUDIO_NOTIFICATION_SETTINGS.soundProfiles },
        priorityByEvent: { ...DEFAULT_AUDIO_NOTIFICATION_SETTINGS.priorityByEvent },
        enabledByRole: { ...DEFAULT_AUDIO_NOTIFICATION_SETTINGS.enabledByRole },
        enabledByStore: {},
      },
      packerAudioSettings: { ...DEFAULT_PACKER_AUDIO_SETTINGS },
    };
    this.persist();
  }

  // --------------------------------------------------------------------------
  // SSE REAL-TIME CHANNEL MANAGEMENT (ROLE & STORE ISOLATED)
  // --------------------------------------------------------------------------
  public registerSseClient(params: {
    res: express.Response;
    userId: string;
    role: string;
    storeIds: string[];
  }): string {
    const id = `sse-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const sub: RealtimeClientSubscription = {
      id,
      res: params.res,
      userId: params.userId,
      role: params.role,
      storeIds: params.storeIds,
      connectedAt: new Date().toISOString(),
    };
    this.sseClients.set(id, sub);

    this.writeSseFrame(sub.res, 'connected', {
      clientId: id,
      serverTime: new Date().toISOString(),
      audioSettings: this.getAudioSettings(),
      packerAudioSettings: this.getPackerAudioSettings(),
    });

    return id;
  }

  public unregisterSseClient(clientId: string): void {
    this.sseClients.delete(clientId);
  }

  private writeSseFrame(res: express.Response, eventName: string, data: unknown): void {
    try {
      if (res.writableEnded) return;
      res.write(`event: ${eventName}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    } catch {
      // Client disconnected
    }
  }

  private doesNotificationMatchTarget(
    notif: OrderAudioNotificationRecord,
    viewer: { userId: string; role: string; storeIds: string[] }
  ): boolean {
    const viewerRole = viewer.role.toLowerCase();
    const targetRole = notif.targetRole.toLowerCase();

    const globalOversightRoles = new Set([
      'super_admin',
      'admin',
      'operations_manager',
      'order_management_team',
      'delivery_manager',
      'relay_manager',
      'finance_manager',
      'finance_admin',
    ]);

    // Strict store isolation: if notification is targeted to a specific store,
    // other stores MUST NEVER receive it (global oversight roles with empty storeIds receive exception_alert/monitor traffic)
    if (notif.targetStoreId) {
      if (globalOversightRoles.has(viewerRole) && viewer.storeIds.length === 0) {
        // Global escalation / oversight viewer without store scope restriction
      } else if (!viewer.storeIds.includes(notif.targetStoreId)) {
        return false;
      }
    }

    // Strict user assignment check (e.g., specific packer or specific rider)
    if (notif.targetUserId) {
      if (viewerRole !== 'super_admin' && viewerRole !== 'admin' && viewer.userId !== notif.targetUserId) {
        return false;
      }
    }

    if (viewerRole === 'super_admin') {
      return true;
    }

    const roleGroupMap: Record<string, string[]> = {
      store: ['store_manager', 'store_supervisor', 'outlet_owner', 'store_staff', 'pos_user', 'super_admin', 'admin'],
      packer: ['store_packer', 'warehouse_operator', 'warehouse_staff', 'warehouse_manager', 'store_supervisor', 'store_staff', 'super_admin'],
      counter: ['store_counter_staff', 'pos_user', 'store_staff', 'store_supervisor', 'store_manager', 'outlet_owner', 'super_admin'],
      rider: ['delivery_staff', 'relay_rider', 'final_delivery_rider', 'delivery_manager', 'dispatch_manager', 'dispatch_staff', 'super_admin'],
      relay_rider: ['relay_rider', 'delivery_staff', 'relay_manager', 'dispatch_manager', 'dispatch_staff', 'super_admin'],
      final_rider: ['final_delivery_rider', 'delivery_staff', 'delivery_manager', 'dispatch_manager', 'dispatch_staff', 'super_admin'],
      operations_manager: ['operations_manager', 'order_management_team', 'admin', 'super_admin', 'delivery_manager', 'relay_manager'],
    };

    const allowedRoles = roleGroupMap[targetRole] || [targetRole];
    return allowedRoles.includes(viewerRole);
  }

  private broadcastToEligibleClients(
    eventName: 'notification' | 'notification_updated' | 'settings_updated',
    payload: unknown,
    notifForRouting?: OrderAudioNotificationRecord
  ): void {
    const now = new Date().toISOString();
    let deliveredAny = false;

    for (const [id, client] of this.sseClients.entries()) {
      if (client.res.writableEnded) {
        this.sseClients.delete(id);
        continue;
      }
      if (notifForRouting && !this.doesNotificationMatchTarget(notifForRouting, client)) {
        continue;
      }
      this.writeSseFrame(client.res, eventName, payload);
      deliveredAny = true;
    }

    if (deliveredAny && notifForRouting && !notifForRouting.deliveredAt) {
      notifForRouting.deliveredAt = now;
      this.persist();
      void this.syncNotificationToSupabase(notifForRouting);
    }
  }

  // --------------------------------------------------------------------------
  // NOTIFICATION CREATION (IDEMPOTENT BY UNIQUE eventId)
  // --------------------------------------------------------------------------
  public emitNotification(input: {
    eventId?: string;
    orderId: string;
    fulfilmentOrderId?: string;
    notificationType: OrderAudioEventType;
    targetRole: 'store' | 'packer' | 'counter' | 'rider' | 'relay_rider' | 'final_rider' | string;
    targetStoreId?: string | null;
    targetUserId?: string | null;
    recipientLabel: string;
    priority?: NotificationPriority;
    payload: OrderAudioNotificationPayload;
  }): { created: boolean; notification: OrderAudioNotificationRecord } {
    const state = this.loadState();
    const cleanEventId =
      sanitizeText(input.eventId, 120) ||
      `evt-${input.notificationType}-${input.orderId}-${input.targetStoreId || 'any'}-${input.targetUserId || 'any'}-${Date.now()}`;

    // Strict idempotency: duplicate eventId NEVER creates a duplicate alert or sound
    const existing = state.notifications.find((n) => n.eventId === cleanEventId);
    if (existing) {
      return { created: false, notification: existing };
    }

    const settings = state.audioSettings;
    const isStoreDisabled =
      Boolean(input.targetStoreId) &&
      settings.enabledByStore[String(input.targetStoreId)] === false;
    const isRoleDisabled = settings.enabledByRole[input.targetRole] === false;
    const audioDisabled = !settings.globalEnabled || isStoreDisabled || isRoleDisabled;

    const now = new Date().toISOString();
    const record: OrderAudioNotificationRecord = {
      id: `notif-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      eventId: cleanEventId,
      orderId: sanitizeText(input.orderId, 80),
      fulfilmentOrderId: input.fulfilmentOrderId
        ? sanitizeText(input.fulfilmentOrderId, 80)
        : undefined,
      notificationType: input.notificationType,
      targetRole: sanitizeText(input.targetRole, 48),
      targetStoreId: input.targetStoreId ? sanitizeText(input.targetStoreId, 64) : null,
      targetUserId: input.targetUserId ? sanitizeText(input.targetUserId, 120) : null,
      recipientLabel: sanitizeText(input.recipientLabel || input.targetRole, 160),
      priority:
        input.priority ||
        settings.priorityByEvent[input.notificationType] ||
        'high',
      repeatIntervalSec: Math.min(Math.max(Number(settings.repeatIntervalSec) || 10, 3), 120),
      payload: {
        ...input.payload,
        orderId: sanitizeText(input.orderId, 80),
      },
      sentAt: now,
      deliveredAt: null,
      acknowledgedAt: null,
      acknowledgedBy: null,
      audioPlaybackStatus: audioDisabled ? 'disabled' : 'pending',
      currentStatus: 'active',
    };

    state.notifications.unshift(record);
    if (state.notifications.length > MAX_NOTIFICATIONS) {
      state.notifications.length = MAX_NOTIFICATIONS;
    }
    this.persist();
    void this.syncNotificationToSupabase(record);

    this.broadcastToEligibleClients('notification', record, record);
    return { created: true, notification: record };
  }

  // --------------------------------------------------------------------------
  // ACKNOWLEDGE, SUPERSEDE & AUDIO PLAYBACK TELEMETRY (SEPARATE FROM DELIVERY)
  // --------------------------------------------------------------------------
  public acknowledgeNotification(params: {
    notificationIdOrEventId: string;
    actorId: string;
    actorName: string;
  }): { ok: boolean; notification?: OrderAudioNotificationRecord; error?: string } {
    const state = this.loadState();
    const target = state.notifications.find(
      (n) =>
        n.id === params.notificationIdOrEventId ||
        n.eventId === params.notificationIdOrEventId
    );
    if (!target) {
      return { ok: false, error: 'Notification not found.' };
    }

    const now = new Date().toISOString();
    if (target.currentStatus === 'active') {
      target.currentStatus = 'acknowledged';
      target.acknowledgedAt = now;
      target.acknowledgedBy = `${params.actorName} (${params.actorId})`;
      target.audioPlaybackStatus =
        target.audioPlaybackStatus === 'pending' ? 'stopped' : target.audioPlaybackStatus;
      this.persist();
      void this.syncNotificationToSupabase(target);
      this.broadcastToEligibleClients('notification_updated', target, target);
    }

    return { ok: true, notification: target };
  }

  /**
   * Automatically stop/supersede active alerts for an order & optional stage/store
   * whenever the order moves forward in the workflow (or is cancelled).
   */
  public supersedeOrderAlerts(params: {
    orderId: string;
    fulfilmentOrderId?: string;
    notificationTypes?: OrderAudioEventType[];
    storeId?: string;
    actorLabel: string;
  }): OrderAudioNotificationRecord[] {
    const state = this.loadState();
    const now = new Date().toISOString();
    const updated: OrderAudioNotificationRecord[] = [];

    for (const n of state.notifications) {
      if (n.currentStatus !== 'active') continue;
      const orderMatches =
        n.orderId === params.orderId ||
        (params.fulfilmentOrderId && n.fulfilmentOrderId === params.fulfilmentOrderId);
      if (!orderMatches) continue;
      if (
        params.notificationTypes &&
        params.notificationTypes.length > 0 &&
        !params.notificationTypes.includes(n.notificationType)
      ) {
        continue;
      }
      if (params.storeId && n.targetStoreId && n.targetStoreId !== params.storeId) {
        continue;
      }

      n.currentStatus = 'acknowledged';
      n.acknowledgedAt = n.acknowledgedAt || now;
      n.acknowledgedBy = n.acknowledgedBy || params.actorLabel;
      if (n.audioPlaybackStatus === 'pending') {
        n.audioPlaybackStatus = 'stopped';
      }
      updated.push(n);
      void this.syncNotificationToSupabase(n);
      this.broadcastToEligibleClients('notification_updated', n, n);
    }

    if (updated.length > 0) {
      this.persist();
    }
    return updated;
  }

  /**
   * Records delivery receipt and actual browser audio playback outcome separately
   * (never conflating network delivery with actual audio playback!).
   */
  public recordDeliveryAndPlayback(params: {
    notificationIdOrEventId: string;
    markDelivered?: boolean;
    audioPlaybackStatus?: AudioPlaybackStatus;
  }): { ok: boolean; notification?: OrderAudioNotificationRecord } {
    const state = this.loadState();
    const target = state.notifications.find(
      (n) =>
        n.id === params.notificationIdOrEventId ||
        n.eventId === params.notificationIdOrEventId
    );
    if (!target) return { ok: false };

    let changed = false;
    if (params.markDelivered && !target.deliveredAt) {
      target.deliveredAt = new Date().toISOString();
      changed = true;
    }
    if (params.audioPlaybackStatus) {
      target.audioPlaybackStatus = params.audioPlaybackStatus;
      changed = true;
    }

    if (changed) {
      this.persist();
      void this.syncNotificationToSupabase(target);
    }
    return { ok: true, notification: target };
  }

  // --------------------------------------------------------------------------
  // SCOPED QUERIES: RECONNECT RECOVERY & ADMIN HISTORY
  // --------------------------------------------------------------------------
  public getPendingForViewer(viewer: {
    userId: string;
    role: string;
    storeIds: string[];
  }): OrderAudioNotificationRecord[] {
    const state = this.loadState();
    const now = new Date().toISOString();
    const matching = state.notifications.filter(
      (n) => n.currentStatus === 'active' && this.doesNotificationMatchTarget(n, viewer)
    );

    let markedAny = false;
    for (const item of matching) {
      if (!item.deliveredAt) {
        item.deliveredAt = now;
        markedAny = true;
        void this.syncNotificationToSupabase(item);
      }
    }
    if (markedAny) {
      this.persist();
    }
    return matching;
  }

  public listNotificationHistory(filters?: {
    orderId?: string;
    notificationType?: string;
    status?: string;
    storeId?: string;
    search?: string;
    limit?: number;
  }): {
    records: OrderAudioNotificationRecord[];
    total: number;
    summary: {
      total: number;
      active: number;
      acknowledged: number;
      played: number;
      blockedAutoplay: number;
    };
  } {
    const state = this.loadState();
    const orderId = sanitizeText(filters?.orderId, 80).toLowerCase();
    const typeFilter = sanitizeText(filters?.notificationType, 48).toLowerCase();
    const statusFilter = sanitizeText(filters?.status, 32).toLowerCase();
    const storeId = sanitizeText(filters?.storeId, 64);
    const search = sanitizeText(filters?.search, 120).toLowerCase();
    const limit = Math.min(Math.max(Number(filters?.limit) || 150, 1), 500);

    const filtered = state.notifications.filter((n) => {
      if (orderId && !n.orderId.toLowerCase().includes(orderId)) return false;
      if (typeFilter && typeFilter !== 'all' && n.notificationType.toLowerCase() !== typeFilter) {
        return false;
      }
      if (statusFilter && statusFilter !== 'all' && n.currentStatus.toLowerCase() !== statusFilter) {
        return false;
      }
      if (storeId && storeId !== 'all' && n.targetStoreId !== storeId) return false;
      if (search) {
        const hay = `${n.eventId} ${n.orderId} ${n.notificationType} ${n.recipientLabel} ${n.targetStoreId || ''} ${n.audioPlaybackStatus} ${n.currentStatus}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    let active = 0;
    let acknowledged = 0;
    let played = 0;
    let blockedAutoplay = 0;
    for (const n of state.notifications) {
      if (n.currentStatus === 'active') active += 1;
      if (n.currentStatus === 'acknowledged') acknowledged += 1;
      if (n.audioPlaybackStatus === 'played') played += 1;
      if (n.audioPlaybackStatus === 'blocked_autoplay') blockedAutoplay += 1;
    }

    return {
      records: filtered.slice(0, limit),
      total: filtered.length,
      summary: {
        total: state.notifications.length,
        active,
        acknowledged,
        played,
        blockedAutoplay,
      },
    };
  }

  // --------------------------------------------------------------------------
  // ADMIN AUDIO SETTINGS & PACKER AUDIO SETTINGS
  // --------------------------------------------------------------------------
  public getAudioSettings(): AudioNotificationSettings {
    return this.loadState().audioSettings;
  }

  public updateAudioSettings(
    patch: Partial<AudioNotificationSettings>,
    actorLabel: string
  ): AudioNotificationSettings {
    const state = this.loadState();
    const current = state.audioSettings;
    const nextVolume =
      typeof patch.volume === 'number' && Number.isFinite(patch.volume)
        ? Math.min(Math.max(patch.volume, 0), 1)
        : current.volume;
    const nextRepeat =
      typeof patch.repeatIntervalSec === 'number' && Number.isFinite(patch.repeatIntervalSec)
        ? Math.min(Math.max(Math.round(patch.repeatIntervalSec), 3), 120)
        : current.repeatIntervalSec;

    state.audioSettings = {
      ...current,
      globalEnabled:
        typeof patch.globalEnabled === 'boolean' ? patch.globalEnabled : current.globalEnabled,
      volume: nextVolume,
      repeatIntervalSec: nextRepeat,
      soundProfiles: {
        ...current.soundProfiles,
        ...(patch.soundProfiles || {}),
      },
      priorityByEvent: {
        ...current.priorityByEvent,
        ...(patch.priorityByEvent || {}),
      },
      enabledByRole: {
        ...current.enabledByRole,
        ...(patch.enabledByRole || {}),
      },
      enabledByStore: {
        ...current.enabledByStore,
        ...(patch.enabledByStore || {}),
      },
      updatedBy: actorLabel,
      updatedAt: new Date().toISOString(),
    };
    this.persist();
    void this.syncSettingsToSupabase();
    this.broadcastToEligibleClients('settings_updated', {
      audioSettings: state.audioSettings,
      packerAudioSettings: state.packerAudioSettings,
    });
    return state.audioSettings;
  }

  public getPackerAudioSettings(): PackerAudioSettings {
    return this.loadState().packerAudioSettings;
  }

  /**
   * Wrong Product and Quantity Mismatch warnings remain enabled by default;
   * ONLY authorized administrators can disable those two critical warnings.
   */
  public updatePackerAudioSettings(
    patch: Partial<PackerAudioSettings>,
    actor: { label: string; isAuthorizedAdmin: boolean }
  ): { ok: true; settings: PackerAudioSettings } | { ok: false; status: number; error: string } {
    const state = this.loadState();
    const current = state.packerAudioSettings;

    if (
      !actor.isAuthorizedAdmin &&
      (patch.wrongProductWarningEnabled === false ||
        patch.quantityMismatchWarningEnabled === false)
    ) {
      return {
        ok: false,
        status: 403,
        error:
          'Only authorized administrators can disable critical Wrong Product or Quantity Mismatch audio warnings.',
      };
    }

    const nextVolume =
      typeof patch.volume === 'number' && Number.isFinite(patch.volume)
        ? Math.min(Math.max(patch.volume, 0), 1)
        : current.volume;

    state.packerAudioSettings = {
      ...current,
      successSoundEnabled:
        typeof patch.successSoundEnabled === 'boolean'
          ? patch.successSoundEnabled
          : current.successSoundEnabled,
      failedScanSoundEnabled:
        typeof patch.failedScanSoundEnabled === 'boolean'
          ? patch.failedScanSoundEnabled
          : current.failedScanSoundEnabled,
      wrongProductWarningEnabled:
        typeof patch.wrongProductWarningEnabled === 'boolean'
          ? patch.wrongProductWarningEnabled
          : current.wrongProductWarningEnabled,
      duplicateScanWarningEnabled:
        typeof patch.duplicateScanWarningEnabled === 'boolean'
          ? patch.duplicateScanWarningEnabled
          : current.duplicateScanWarningEnabled,
      quantityMismatchWarningEnabled:
        typeof patch.quantityMismatchWarningEnabled === 'boolean'
          ? patch.quantityMismatchWarningEnabled
          : current.quantityMismatchWarningEnabled,
      volume: nextVolume,
      updatedBy: actor.label,
      updatedAt: new Date().toISOString(),
    };
    this.persist();
    void this.syncSettingsToSupabase();
    this.broadcastToEligibleClients('settings_updated', {
      audioSettings: state.audioSettings,
      packerAudioSettings: state.packerAudioSettings,
    });
    return { ok: true, settings: state.packerAudioSettings };
  }

  // --------------------------------------------------------------------------
  // NON-BLOCKING SUPABASE POSTGRESQL SYNC (TRIGGERS SUPABASE REALTIME)
  // --------------------------------------------------------------------------
  private async syncNotificationToSupabase(record: OrderAudioNotificationRecord): Promise<void> {
    const supa = getServerSupabaseAdmin();
    if (!supa) return;
    try {
      await supa.from('order_audio_notifications').upsert(
        {
          id: record.id,
          event_id: record.eventId,
          order_id: record.orderId,
          fulfilment_order_id: record.fulfilmentOrderId || null,
          notification_type: record.notificationType,
          target_role: record.targetRole,
          target_store_id: record.targetStoreId || null,
          target_user_id: record.targetUserId || null,
          recipient_label: record.recipientLabel,
          priority: record.priority,
          repeat_interval_sec: record.repeatIntervalSec,
          payload: record.payload,
          sent_at: record.sentAt,
          delivered_at: record.deliveredAt || null,
          acknowledged_at: record.acknowledgedAt || null,
          acknowledged_by: record.acknowledgedBy || null,
          audio_playback_status: record.audioPlaybackStatus,
          current_status: record.currentStatus,
        },
        { onConflict: 'event_id' }
      );
    } catch {
      // Non-blocking fallback when migration hasn't been executed yet
    }
  }

  private async syncSettingsToSupabase(): Promise<void> {
    const supa = getServerSupabaseAdmin();
    if (!supa || !this.state) return;
    try {
      await supa.from('audio_notification_settings').upsert(
        {
          id: 'default',
          config: {
            audioSettings: this.state.audioSettings,
            packerAudioSettings: this.state.packerAudioSettings,
          },
          updated_by: this.state.audioSettings.updatedBy || 'admin',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
    } catch {
      // Non-blocking fallback
    }
  }
}

export const realtimeAudioNotificationService = new RealtimeAudioNotificationService();
