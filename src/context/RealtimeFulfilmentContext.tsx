import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from './StoreContext';
import { getSupabaseClient } from '../services/supabaseClient';
import { AudioNotificationService } from '../services/AudioNotificationService';
import {
  acknowledgeServerAudioNotification,
  buildRealtimeSseUrl,
  fetchPendingAudioNotifications,
  reportAudioNotificationTelemetry,
} from '../services/realtimeFulfilmentApi';
import type {
  AudioNotificationSettings,
  BrowserAudioPermissionState,
  OrderAudioNotificationRecord,
  PackerAudioSettings,
} from '../types/realtimeFulfilment';

const OPERATIONAL_ROLES = new Set([
  'super_admin',
  'admin',
  'outlet_owner',
  'store_manager',
  'store_staff',
  'pos_user',
  'warehouse_manager',
  'warehouse_staff',
  'dispatch_manager',
  'dispatch_staff',
  'delivery_staff',
]);

interface RealtimeFulfilmentContextValue {
  isOperationalSession: boolean;
  connectionStatus: 'connected' | 'reconnecting' | 'disconnected';
  audioPermissionState: BrowserAudioPermissionState;
  audioEnabled: boolean;
  audioVolume: number;
  activeAlerts: OrderAudioNotificationRecord[];
  audioSettings: AudioNotificationSettings | null;
  packerAudioSettings: PackerAudioSettings | null;
  lastOrderUpdateAt: number;
  enableAudio: () => Promise<boolean>;
  disableAudio: () => void;
  setVolume: (vol: number) => void;
  acknowledgeAlert: (notificationId: string) => Promise<void>;
  silenceAllLocal: () => void;
  refreshPending: () => Promise<void>;
  retryBlockedAudio: () => Promise<void>;
  hasBlockedAutoplayAlert: boolean;
  dismissActivationModal: () => void;
  showActivationModal: boolean;
}

const RealtimeFulfilmentContext = createContext<RealtimeFulfilmentContextValue | null>(null);

export const RealtimeFulfilmentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, currentRole, currentUser, isOperationalView } = useStore();
  const isOperationalSession = Boolean(
    isOperationalView && isAuthenticated && OPERATIONAL_ROLES.has(currentRole)
  );

  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'reconnecting' | 'disconnected'>('disconnected');
  const [audioStatus, setAudioStatus] = useState(() => AudioNotificationService.getAudioStatus());
  const [activeAlerts, setActiveAlerts] = useState<OrderAudioNotificationRecord[]>([]);
  const [audioSettings, setAudioSettings] = useState<AudioNotificationSettings | null>(null);
  const [packerAudioSettings, setPackerAudioSettings] = useState<PackerAudioSettings | null>(null);
  const [lastOrderUpdateAt, setLastOrderUpdateAt] = useState<number>(0);
  const [hasBlockedAutoplayAlert, setHasBlockedAutoplayAlert] = useState(false);
  const [activationModalDismissed, setActivationModalDismissed] = useState(false);

  const seenEventIdsRef = useRef<Set<string>>(new Set());
  const sseRef = useRef<EventSource | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Subscribe to AudioNotificationService status updates
  useEffect(() => {
    return AudioNotificationService.subscribeStatus((snap) => {
      setAudioStatus(snap);
      if (snap.permissionState === 'enabled') {
        setHasBlockedAutoplayAlert(false);
      }
    });
  }, []);

  // Reset activation prompt visibility when switching operational accounts
  useEffect(() => {
    if (isOperationalSession) {
      setActivationModalDismissed(false);
    }
  }, [isOperationalSession, currentUser?.id, currentRole]);

  const handleIncomingNotification = useCallback(async (notif: OrderAudioNotificationRecord) => {
    if (!notif || !notif.id) return;

    if (notif.currentStatus !== 'active') {
      AudioNotificationService.acknowledgeNotification(notif.id);
      setActiveAlerts((prev) => prev.filter((item) => item.id !== notif.id && item.eventId !== notif.eventId));
      setLastOrderUpdateAt(Date.now());
      return;
    }

    // Strict client-side deduplication by unique eventId
    const isDuplicate = seenEventIdsRef.current.has(notif.eventId);
    seenEventIdsRef.current.add(notif.eventId);

    setActiveAlerts((prev) => {
      const idx = prev.findIndex((p) => p.id === notif.id || p.eventId === notif.eventId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = notif;
        return copy;
      }
      return [notif, ...prev].slice(0, 40);
    });
    setLastOrderUpdateAt(Date.now());

    if (isDuplicate) return;

    // Report delivery receipt independently from audio playback status
    void reportAudioNotificationTelemetry(notif.id, { markDelivered: true }).catch(() => {});

    // Start repeating stage-specific audio alert
    const playbackStatus = await AudioNotificationService.startRepeatingAlert({
      notificationId: notif.id,
      eventType: notif.notificationType,
      repeatIntervalSec: notif.repeatIntervalSec || 10,
    });

    if (playbackStatus === 'blocked_autoplay') {
      setHasBlockedAutoplayAlert(true);
    }

    // Report actual browser audio playback status separately
    void reportAudioNotificationTelemetry(notif.id, {
      audioPlaybackStatus: playbackStatus,
    }).catch(() => {});
  }, []);

  const syncPendingAlerts = useCallback(async () => {
    if (!isOperationalSession) return;
    try {
      const res = await fetchPendingAudioNotifications();
      if (res.audioSettings) {
        setAudioSettings(res.audioSettings);
        AudioNotificationService.applyServerSoundProfiles(res.audioSettings.soundProfiles);
      }
      if (res.packerAudioSettings) {
        setPackerAudioSettings(res.packerAudioSettings);
      }
      const pending = Array.isArray(res.pending) ? res.pending : [];
      const activeIdSet = new Set(pending.map((p) => p.id));

      // Stop repeating sounds for alerts that were already acknowledged elsewhere
      for (const id of AudioNotificationService.getAudioStatus().activeRepeatingIds) {
        if (!activeIdSet.has(id)) {
          AudioNotificationService.stopRepeatingAlert(id);
        }
      }

      setActiveAlerts(pending);
      for (const item of pending) {
        await handleIncomingNotification(item);
      }
    } catch {
      // Auth token may still be warming up
    }
  }, [isOperationalSession, handleIncomingNotification]);

  // Manage SSE + Supabase Realtime subscriptions cleanly across login/logout
  useEffect(() => {
    if (!isOperationalSession) {
      // Logout / non-operational cleanup: stop all audio loops and close subscriptions
      AudioNotificationService.stopNotificationSound();
      if (sseRef.current) {
        sseRef.current.close();
        sseRef.current = null;
      }
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      seenEventIdsRef.current.clear();
      setActiveAlerts([]);
      setConnectionStatus('disconnected');
      return;
    }

    let cancelled = false;
    const storeId = (currentUser as unknown as { outletId?: string; storeId?: string })?.outletId ||
      (currentUser as unknown as { storeId?: string })?.storeId ||
      undefined;

    const connectSse = () => {
      if (cancelled) return;
      if (sseRef.current) {
        sseRef.current.close();
        sseRef.current = null;
      }

      const sseUrl = buildRealtimeSseUrl(storeId);
      const es = new EventSource(sseUrl, { withCredentials: true });
      sseRef.current = es;

      es.onopen = () => {
        if (!cancelled) {
          setConnectionStatus('connected');
        }
      };

      es.addEventListener('pending_sync', (evt: MessageEvent) => {
        try {
          const data = JSON.parse(evt.data);
          if (data?.audioSettings) {
            setAudioSettings(data.audioSettings);
            AudioNotificationService.applyServerSoundProfiles(data.audioSettings.soundProfiles);
          }
          if (data?.packerAudioSettings) {
            setPackerAudioSettings(data.packerAudioSettings);
          }
          if (Array.isArray(data?.pending)) {
            setActiveAlerts(data.pending);
            for (const item of data.pending) {
              void handleIncomingNotification(item);
            }
          }
        } catch {
          // ignore malformed event
        }
      });

      es.addEventListener('notification', (evt: MessageEvent) => {
        try {
          const notif = JSON.parse(evt.data) as OrderAudioNotificationRecord;
          void handleIncomingNotification(notif);
        } catch {
          // ignore
        }
      });

      es.addEventListener('notification_updated', (evt: MessageEvent) => {
        try {
          const notif = JSON.parse(evt.data) as OrderAudioNotificationRecord;
          void handleIncomingNotification(notif);
        } catch {
          // ignore
        }
      });

      es.addEventListener('settings_updated', (evt: MessageEvent) => {
        try {
          const data = JSON.parse(evt.data);
          if (data?.audioSettings) {
            setAudioSettings(data.audioSettings);
            AudioNotificationService.applyServerSoundProfiles(data.audioSettings.soundProfiles);
          }
          if (data?.packerAudioSettings) {
            setPackerAudioSettings(data.packerAudioSettings);
          }
        } catch {
          // ignore
        }
      });

      es.onerror = () => {
        if (cancelled) return;
        setConnectionStatus('reconnecting');
        es.close();
        sseRef.current = null;
        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = setTimeout(() => {
          if (!cancelled) {
            void syncPendingAlerts();
            connectSse();
          }
        }, 4500);
      };
    };

    connectSse();
    void syncPendingAlerts();

    // Also attach Supabase Realtime channel when Supabase is configured (Postgres Changes)
    const supa = getSupabaseClient();
    const channel = supa
      ? supa
          .channel(`jemart-ops-audio-${currentUser?.id || 'anon'}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'order_audio_notifications' },
            () => {
              void syncPendingAlerts();
            }
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'fulfilment_orders' },
            () => {
              setLastOrderUpdateAt(Date.now());
            }
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'relay_tasks' },
            () => {
              setLastOrderUpdateAt(Date.now());
            }
          )
          .subscribe()
      : null;

    const handleOnline = () => {
      void syncPendingAlerts();
      connectSse();
    };
    window.addEventListener('online', handleOnline);

    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (sseRef.current) {
        sseRef.current.close();
        sseRef.current = null;
      }
      if (channel && supa) {
        void supa.removeChannel(channel);
      }
      AudioNotificationService.stopNotificationSound();
    };
  }, [isOperationalSession, currentUser?.id, currentRole, handleIncomingNotification, syncPendingAlerts]);

  const enableAudio = useCallback(async () => {
    const res = await AudioNotificationService.enableAudioNotifications();
    if (res.ok) {
      setHasBlockedAutoplayAlert(false);
      // Immediately replay any active alerts that were blocked while waiting for user gesture
      for (const alert of activeAlerts) {
        if (alert.currentStatus === 'active') {
          const status = await AudioNotificationService.startRepeatingAlert({
            notificationId: alert.id,
            eventType: alert.notificationType,
            repeatIntervalSec: alert.repeatIntervalSec || 10,
          });
          void reportAudioNotificationTelemetry(alert.id, { audioPlaybackStatus: status }).catch(() => {});
        }
      }
    }
    return res.ok;
  }, [activeAlerts]);

  const disableAudio = useCallback(() => {
    AudioNotificationService.disableAudioNotifications();
  }, []);

  const setVolume = useCallback((vol: number) => {
    AudioNotificationService.setNotificationVolume(vol);
  }, []);

  const acknowledgeAlert = useCallback(async (notificationId: string) => {
    AudioNotificationService.acknowledgeNotification(notificationId);
    setActiveAlerts((prev) => prev.filter((item) => item.id !== notificationId));
    try {
      await acknowledgeServerAudioNotification(notificationId);
    } catch {
      // Alert may already be acknowledged/superseded by a workflow mutation
    }
  }, []);

  const silenceAllLocal = useCallback(() => {
    AudioNotificationService.stopNotificationSound();
  }, []);

  const showActivationModal =
    isOperationalSession &&
    audioStatus.permissionState === 'permission_required' &&
    !activationModalDismissed;

  const value = useMemo<RealtimeFulfilmentContextValue>(
    () => ({
      isOperationalSession,
      connectionStatus,
      audioPermissionState: audioStatus.permissionState,
      audioEnabled: audioStatus.enabled,
      audioVolume: audioStatus.volume,
      activeAlerts,
      audioSettings,
      packerAudioSettings,
      lastOrderUpdateAt,
      enableAudio,
      disableAudio,
      setVolume,
      acknowledgeAlert,
      silenceAllLocal,
      refreshPending: syncPendingAlerts,
      retryBlockedAudio: async () => {
        await enableAudio();
      },
      hasBlockedAutoplayAlert,
      dismissActivationModal: () => setActivationModalDismissed(true),
      showActivationModal,
    }),
    [
      isOperationalSession,
      connectionStatus,
      audioStatus,
      activeAlerts,
      audioSettings,
      packerAudioSettings,
      lastOrderUpdateAt,
      enableAudio,
      disableAudio,
      setVolume,
      acknowledgeAlert,
      silenceAllLocal,
      syncPendingAlerts,
      hasBlockedAutoplayAlert,
      showActivationModal,
    ]
  );

  return (
    <RealtimeFulfilmentContext.Provider value={value}>
      {children}
    </RealtimeFulfilmentContext.Provider>
  );
};

export function useRealtimeFulfilment(): RealtimeFulfilmentContextValue {
  const ctx = useContext(RealtimeFulfilmentContext);
  if (!ctx) {
    throw new Error('useRealtimeFulfilment must be used within RealtimeFulfilmentProvider');
  }
  return ctx;
}
