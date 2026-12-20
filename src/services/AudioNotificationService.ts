// ============================================================================
// CENTRALIZED REUSABLE AUDIO NOTIFICATION SERVICE (WEB AUDIO API)
// Used across Store, Packer (Alerts + Barcode Scan Feedback), Counter & Rider
// ============================================================================

import type {
  AudioPlaybackStatus,
  AudioToneProfile,
  BrowserAudioPermissionState,
  OrderAudioEventType,
  PackerAudioSettings,
} from '../types/realtimeFulfilment';

export type PackerScanAudioCue =
  | 'scan_success'
  | 'scan_failed'
  | 'wrong_product'
  | 'duplicate_scan'
  | 'quantity_mismatch'
  | 'unauthorized_scan';

export type PlayableSoundKey = OrderAudioEventType | AudioToneProfile | PackerScanAudioCue;

interface ToneStep {
  freq: number;
  durationMs: number;
  delayMs: number;
  type: OscillatorType;
  gainMultiplier?: number;
}

const STORAGE_KEYS = {
  ENABLED: 'jemart_audio_notifications_enabled_v1',
  VOLUME: 'jemart_audio_notifications_volume_v1',
  USER_GESTURE_UNLOCKED: 'jemart_audio_gesture_unlocked_v1',
} as const;

const TONE_PATTERNS: Record<AudioToneProfile | PackerScanAudioCue, ToneStep[]> = {
  // Store New Order: bright ascending quick-commerce triple chime
  chime_bright: [
    { freq: 880, durationMs: 130, delayMs: 0, type: 'sine', gainMultiplier: 1.0 },
    { freq: 1174.66, durationMs: 130, delayMs: 145, type: 'sine', gainMultiplier: 1.0 },
    { freq: 1567.98, durationMs: 240, delayMs: 290, type: 'triangle', gainMultiplier: 1.05 },
  ],
  // Packer Task: urgent dual pulse
  pulse_urgent: [
    { freq: 740, durationMs: 120, delayMs: 0, type: 'triangle', gainMultiplier: 1.0 },
    { freq: 987.77, durationMs: 120, delayMs: 155, type: 'triangle', gainMultiplier: 1.0 },
    { freq: 740, durationMs: 120, delayMs: 320, type: 'triangle', gainMultiplier: 0.95 },
    { freq: 987.77, durationMs: 180, delayMs: 475, type: 'triangle', gainMultiplier: 1.05 },
  ],
  // Counter Ready: clear metallic service bell
  bell_counter: [
    { freq: 1318.51, durationMs: 280, delayMs: 0, type: 'sine', gainMultiplier: 1.0 },
    { freq: 1975.53, durationMs: 340, delayMs: 110, type: 'sine', gainMultiplier: 0.85 },
  ],
  // Rider Pickup: unmistakable high-low dispatch siren ping
  dispatch_dual: [
    { freq: 1046.5, durationMs: 140, delayMs: 0, type: 'square', gainMultiplier: 0.65 },
    { freq: 1396.91, durationMs: 140, delayMs: 170, type: 'square', gainMultiplier: 0.7 },
    { freq: 1046.5, durationMs: 140, delayMs: 350, type: 'square', gainMultiplier: 0.65 },
    { freq: 1567.98, durationMs: 220, delayMs: 520, type: 'square', gainMultiplier: 0.75 },
  ],
  // Relay Task: futuristic beacon sweep
  relay_beacon: [
    { freq: 659.25, durationMs: 120, delayMs: 0, type: 'triangle', gainMultiplier: 0.95 },
    { freq: 880, durationMs: 120, delayMs: 135, type: 'triangle', gainMultiplier: 1.0 },
    { freq: 1318.51, durationMs: 220, delayMs: 270, type: 'sine', gainMultiplier: 1.0 },
  ],
  // Clean harp confirmation
  harp_clean: [
    { freq: 523.25, durationMs: 110, delayMs: 0, type: 'sine', gainMultiplier: 0.85 },
    { freq: 659.25, durationMs: 110, delayMs: 115, type: 'sine', gainMultiplier: 0.9 },
    { freq: 783.99, durationMs: 180, delayMs: 230, type: 'sine', gainMultiplier: 0.95 },
  ],
  // Final Delivery Radar Ping
  radar_ping: [
    { freq: 1244.51, durationMs: 120, delayMs: 0, type: 'sine', gainMultiplier: 1.0 },
    { freq: 1661.22, durationMs: 240, delayMs: 160, type: 'sine', gainMultiplier: 1.05 },
  ],
  // PACKER BARCODE SCAN CUES (5 DISTINCT SOUNDS)
  // 1. Scan Successful: short crisp high beep
  scan_success: [
    { freq: 1480, durationMs: 95, delayMs: 0, type: 'sine', gainMultiplier: 0.95 },
    { freq: 1975, durationMs: 110, delayMs: 95, type: 'sine', gainMultiplier: 0.85 },
  ],
  // 2. Scan Failed / Unreadable: distinct low buzz
  scan_failed: [
    { freq: 185, durationMs: 260, delayMs: 0, type: 'sawtooth', gainMultiplier: 0.75 },
  ],
  // 3. Wrong Product Scanned: loud unmistakable 3-pulse warning alarm
  wrong_product: [
    { freq: 310, durationMs: 140, delayMs: 0, type: 'sawtooth', gainMultiplier: 1.0 },
    { freq: 220, durationMs: 140, delayMs: 165, type: 'sawtooth', gainMultiplier: 1.0 },
    { freq: 180, durationMs: 240, delayMs: 330, type: 'sawtooth', gainMultiplier: 1.05 },
  ],
  // 4. Duplicate Scan: separate descending double tone
  duplicate_scan: [
    { freq: 620, durationMs: 110, delayMs: 0, type: 'triangle', gainMultiplier: 0.95 },
    { freq: 440, durationMs: 150, delayMs: 135, type: 'triangle', gainMultiplier: 0.95 },
  ],
  // 5. Quantity Mismatch: distinct high-low-high warning cadence
  quantity_mismatch: [
    { freq: 520, durationMs: 130, delayMs: 0, type: 'square', gainMultiplier: 0.72 },
    { freq: 340, durationMs: 130, delayMs: 155, type: 'square', gainMultiplier: 0.72 },
    { freq: 520, durationMs: 190, delayMs: 310, type: 'square', gainMultiplier: 0.78 },
  ],
  // 6. Unauthorized Scan: harsh double low buzzer
  unauthorized_scan: [
    { freq: 150, durationMs: 200, delayMs: 0, type: 'sawtooth', gainMultiplier: 0.9 },
    { freq: 120, durationMs: 280, delayMs: 230, type: 'sawtooth', gainMultiplier: 0.95 },
  ],
};

const DEFAULT_EVENT_TO_PROFILE: Record<OrderAudioEventType, AudioToneProfile> = {
  new_order: 'chime_bright',
  packing_task: 'pulse_urgent',
  ready_at_counter: 'bell_counter',
  rider_pickup: 'dispatch_dual',
  relay_task_assigned: 'relay_beacon',
  package_ready_collection: 'dispatch_dual',
  package_received_counter: 'bell_counter',
  final_delivery_assigned: 'radar_ping',
  exception_alert: 'pulse_urgent',
};

interface RepeatingLoopEntry {
  notificationId: string;
  eventType: OrderAudioEventType;
  intervalMs: number;
  timerId: ReturnType<typeof setInterval>;
}

type StatusListener = (status: {
  permissionState: BrowserAudioPermissionState;
  enabled: boolean;
  volume: number;
  activeRepeatingIds: string[];
}) => void;

class AudioNotificationServiceImpl {
  private audioCtx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.85;
  private isUnlocked = false;
  private isPlayingLock = false;
  private activeOscillators = new Set<OscillatorNode>();
  private activeTimeouts = new Set<ReturnType<typeof setTimeout>>();
  private repeatingLoops = new Map<string, RepeatingLoopEntry>();
  private customEventProfiles: Partial<Record<OrderAudioEventType, AudioToneProfile>> = {};
  private listeners = new Set<StatusListener>();
  private broadcastChannel: BroadcastChannel | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const storedEnabled = window.localStorage.getItem(STORAGE_KEYS.ENABLED);
        if (storedEnabled === 'false') this.enabled = false;
        const storedVol = Number(window.localStorage.getItem(STORAGE_KEYS.VOLUME));
        if (Number.isFinite(storedVol) && storedVol >= 0 && storedVol <= 1) {
          this.volume = storedVol;
        }
      } catch {
        // Ignore private browsing storage restrictions
      }

      if (typeof BroadcastChannel !== 'undefined') {
        try {
          this.broadcastChannel = new BroadcastChannel('jemart_audio_sync');
          this.broadcastChannel.onmessage = (evt) => {
            const msg = evt.data;
            if (!msg || typeof msg !== 'object') return;
            if (msg.type === 'acknowledge' && typeof msg.notificationId === 'string') {
              this.stopRepeatingAlert(msg.notificationId);
              this.notifyListeners();
            } else if (msg.type === 'stop_all') {
              this.stopNotificationSound();
            }
          };
        } catch {
          this.broadcastChannel = null;
        }
      }
    }
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtxCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return null;
    if (!this.audioCtx) {
      this.audioCtx = new AudioCtxCtor();
    }
    return this.audioCtx;
  }

  public getAudioStatus(): {
    permissionState: BrowserAudioPermissionState;
    enabled: boolean;
    volume: number;
    activeRepeatingIds: string[];
  } {
    let permissionState: BrowserAudioPermissionState = 'permission_required';
    if (!this.enabled) {
      permissionState = 'disabled';
    } else if (this.audioCtx && this.audioCtx.state === 'running') {
      permissionState = 'enabled';
    } else if (this.isUnlocked) {
      permissionState = 'enabled';
    } else {
      permissionState = 'permission_required';
    }
    return {
      permissionState,
      enabled: this.enabled,
      volume: this.volume,
      activeRepeatingIds: Array.from(this.repeatingLoops.keys()),
    };
  }

  public subscribeStatus(listener: StatusListener): () => void {
    this.listeners.add(listener);
    listener(this.getAudioStatus());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    const snap = this.getAudioStatus();
    for (const cb of this.listeners) {
      try {
        cb(snap);
      } catch {
        // ignore listener errors
      }
    }
  }

  public applyServerSoundProfiles(profiles?: Partial<Record<OrderAudioEventType, AudioToneProfile>>): void {
    if (profiles) {
      this.customEventProfiles = { ...this.customEventProfiles, ...profiles };
    }
  }

  /**
   * Required API: enableAudioNotifications()
   * Must be invoked from a user click/tap gesture to unlock browser AudioContext cleanly.
   */
  public async enableAudioNotifications(): Promise<{ ok: boolean; permissionState: BrowserAudioPermissionState }> {
    this.enabled = true;
    try {
      window.localStorage.setItem(STORAGE_KEYS.ENABLED, 'true');
    } catch {
      // ignore
    }

    const ctx = this.ensureAudioContext();
    if (!ctx) {
      this.notifyListeners();
      return { ok: false, permissionState: 'permission_required' };
    }

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (ctx.state === 'running') {
        this.isUnlocked = true;
        try {
          window.localStorage.setItem(STORAGE_KEYS.USER_GESTURE_UNLOCKED, 'true');
        } catch {
          // ignore
        }
        // Play subtle verification confirmation chime
        await this.playToneSteps(
          [{ freq: 1046.5, durationMs: 90, delayMs: 0, type: 'sine', gainMultiplier: 0.6 }],
          Math.max(0.25, this.volume * 0.6),
          true
        );
        this.notifyListeners();
        return { ok: true, permissionState: 'enabled' };
      }
    } catch {
      // Autoplay blocked
    }
    this.notifyListeners();
    return { ok: false, permissionState: 'permission_required' };
  }

  /**
   * Required API: disableAudioNotifications()
   */
  public disableAudioNotifications(): void {
    this.enabled = false;
    this.stopNotificationSound();
    try {
      window.localStorage.setItem(STORAGE_KEYS.ENABLED, 'false');
    } catch {
      // ignore
    }
    this.notifyListeners();
  }

  /**
   * Required API: setNotificationVolume(volume: 0..1)
   */
  public setNotificationVolume(volume: number): void {
    const clamped = Math.min(Math.max(Number(volume) || 0, 0), 1);
    this.volume = clamped;
    try {
      window.localStorage.setItem(STORAGE_KEYS.VOLUME, String(clamped));
    } catch {
      // ignore
    }
    this.notifyListeners();
  }

  private resolvePattern(key: PlayableSoundKey): ToneStep[] {
    if (key in TONE_PATTERNS) {
      return TONE_PATTERNS[key as AudioToneProfile | PackerScanAudioCue];
    }
    const eventKey = key as OrderAudioEventType;
    const profile = this.customEventProfiles[eventKey] || DEFAULT_EVENT_TO_PROFILE[eventKey] || 'chime_bright';
    return TONE_PATTERNS[profile] || TONE_PATTERNS.chime_bright;
  }

  private async playToneSteps(
    steps: ToneStep[],
    effectiveVolume: number,
    bypassPlayingLock = false
  ): Promise<AudioPlaybackStatus> {
    if (!this.enabled) return 'disabled';
    if (effectiveVolume <= 0.005) return 'muted';

    const ctx = this.ensureAudioContext();
    if (!ctx) return 'blocked_autoplay';

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        this.notifyListeners();
        return 'blocked_autoplay';
      }
    }

    if (ctx.state !== 'running') {
      this.notifyListeners();
      return 'blocked_autoplay';
    }

    // Prevent overlapping chaotic audio playback
    if (this.isPlayingLock && !bypassPlayingLock) {
      return 'played';
    }

    this.isUnlocked = true;
    this.isPlayingLock = true;
    let maxEndMs = 0;

    for (const step of steps) {
      const endMs = step.delayMs + step.durationMs;
      if (endMs > maxEndMs) maxEndMs = endMs;

      const t = setTimeout(() => {
        this.activeTimeouts.delete(t);
        if (!this.audioCtx || this.audioCtx.state !== 'running') return;
        try {
          const osc = this.audioCtx.createOscillator();
          const gain = this.audioCtx.createGain();
          osc.type = step.type;
          osc.frequency.setValueAtTime(step.freq, this.audioCtx.currentTime);

          const peak = Math.min(0.65, effectiveVolume * (step.gainMultiplier ?? 1) * 0.45);
          const now = this.audioCtx.currentTime;
          const durSec = step.durationMs / 1000;
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), now + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

          osc.connect(gain);
          gain.connect(this.audioCtx.destination);

          this.activeOscillators.add(osc);
          osc.onended = () => {
            this.activeOscillators.delete(osc);
            try {
              osc.disconnect();
              gain.disconnect();
            } catch {
              // ignore
            }
          };

          osc.start(now);
          osc.stop(now + durSec + 0.015);
        } catch {
          // Ignore oscillator failures
        }
      }, step.delayMs);
      this.activeTimeouts.add(t);
    }

    const releaseTimer = setTimeout(() => {
      this.activeTimeouts.delete(releaseTimer);
      this.isPlayingLock = false;
    }, maxEndMs + 40);
    this.activeTimeouts.add(releaseTimer);

    return 'played';
  }

  /**
   * Required API: playNotificationSound(soundKey, options)
   */
  public async playNotificationSound(
    soundKey: PlayableSoundKey,
    options?: { volumeOverride?: number; force?: boolean }
  ): Promise<AudioPlaybackStatus> {
    const pattern = this.resolvePattern(soundKey);
    const vol = options?.volumeOverride !== undefined ? options.volumeOverride : this.volume;
    return this.playToneSteps(pattern, vol, Boolean(options?.force));
  }

  /**
   * Packer Barcode Scan Feedback — routes strictly through AudioNotificationService
   * obeying admin-configured PackerAudioSettings (no duplicate audio engine!).
   */
  public async playPackerScanFeedback(
    cue: PackerScanAudioCue,
    packerSettings?: Partial<PackerAudioSettings> | null
  ): Promise<AudioPlaybackStatus> {
    if (packerSettings) {
      if (cue === 'scan_success' && packerSettings.successSoundEnabled === false) return 'disabled';
      if (cue === 'scan_failed' && packerSettings.failedScanSoundEnabled === false) return 'disabled';
      if (cue === 'wrong_product' && packerSettings.wrongProductWarningEnabled === false) return 'disabled';
      if (cue === 'duplicate_scan' && packerSettings.duplicateScanWarningEnabled === false) return 'disabled';
      if (cue === 'quantity_mismatch' && packerSettings.quantityMismatchWarningEnabled === false) return 'disabled';
    }
    const vol =
      packerSettings && typeof packerSettings.volume === 'number'
        ? packerSettings.volume
        : this.volume;
    // Barcode feedback is instant interactive confirmation -> allow immediate crisp cue
    return this.playToneSteps(this.resolvePattern(cue), vol, true);
  }

  public async previewTone(soundKey: PlayableSoundKey, volumeOverride?: number): Promise<AudioPlaybackStatus> {
    return this.playToneSteps(this.resolvePattern(soundKey), volumeOverride ?? this.volume, true);
  }

  /**
   * Start repeating sound loop for an active unacknowledged operational notification.
   */
  public async startRepeatingAlert(params: {
    notificationId: string;
    eventType: OrderAudioEventType;
    repeatIntervalSec: number;
  }): Promise<AudioPlaybackStatus> {
    if (this.repeatingLoops.has(params.notificationId)) {
      return this.getAudioStatus().permissionState === 'enabled' ? 'played' : 'blocked_autoplay';
    }

    const firstResult = await this.playNotificationSound(params.eventType);
    const intervalMs = Math.min(Math.max((Number(params.repeatIntervalSec) || 10) * 1000, 3000), 120000);

    const timerId = setInterval(() => {
      if (!this.enabled) return;
      void this.playNotificationSound(params.eventType);
    }, intervalMs);

    this.repeatingLoops.set(params.notificationId, {
      notificationId: params.notificationId,
      eventType: params.eventType,
      intervalMs,
      timerId,
    });
    this.notifyListeners();
    return firstResult;
  }

  public stopRepeatingAlert(notificationId: string): void {
    const entry = this.repeatingLoops.get(notificationId);
    if (entry) {
      clearInterval(entry.timerId);
      this.repeatingLoops.delete(notificationId);
      this.notifyListeners();
    }
  }

  /**
   * Required API: acknowledgeNotification(notificationId)
   * Stops repeating sound immediately across this tab and sibling tabs.
   */
  public acknowledgeNotification(notificationId: string): void {
    this.stopRepeatingAlert(notificationId);
    if (this.repeatingLoops.size === 0) {
      this.stopActiveOscillators();
    }
    try {
      this.broadcastChannel?.postMessage({ type: 'acknowledge', notificationId });
    } catch {
      // ignore
    }
    this.notifyListeners();
  }

  /**
   * Required API: stopNotificationSound(notificationId?)
   * Stops one alert or all active repeating alerts & currently playing oscillators.
   */
  public stopNotificationSound(notificationId?: string): void {
    if (notificationId) {
      this.stopRepeatingAlert(notificationId);
      return;
    }
    for (const entry of this.repeatingLoops.values()) {
      clearInterval(entry.timerId);
    }
    this.repeatingLoops.clear();
    this.stopActiveOscillators();
    try {
      this.broadcastChannel?.postMessage({ type: 'stop_all' });
    } catch {
      // ignore
    }
    this.notifyListeners();
  }

  private stopActiveOscillators(): void {
    for (const t of this.activeTimeouts) {
      clearTimeout(t);
    }
    this.activeTimeouts.clear();
    for (const osc of this.activeOscillators) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeOscillators.clear();
    this.isPlayingLock = false;
  }
}

export const AudioNotificationService = new AudioNotificationServiceImpl();

// Named method exports matching exact required contract
export const playNotificationSound = AudioNotificationService.playNotificationSound.bind(AudioNotificationService);
export const stopNotificationSound = AudioNotificationService.stopNotificationSound.bind(AudioNotificationService);
export const acknowledgeNotification = AudioNotificationService.acknowledgeNotification.bind(AudioNotificationService);
export const setNotificationVolume = AudioNotificationService.setNotificationVolume.bind(AudioNotificationService);
export const enableAudioNotifications = AudioNotificationService.enableAudioNotifications.bind(AudioNotificationService);
export const disableAudioNotifications = AudioNotificationService.disableAudioNotifications.bind(AudioNotificationService);
