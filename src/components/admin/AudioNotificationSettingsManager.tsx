import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  History,
  Play,
  RefreshCw,
  Save,
  Search,
  Settings,
  Volume2,
} from 'lucide-react';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { AudioNotificationService } from '../../services/AudioNotificationService';
import {
  acknowledgeServerAudioNotification,
  fetchAudioNotificationHistory,
  fetchAudioSettings,
  fetchStoresAndInventory,
  updateAudioSettings,
} from '../../services/realtimeFulfilmentApi';
import type {
  AudioNotificationSettings,
  AudioToneProfile,
  NotificationPriority,
  OrderAudioEventType,
  OrderAudioNotificationRecord,
  StoreNodeConfig,
} from '../../types/realtimeFulfilment';

const EVENT_LABELS: Record<OrderAudioEventType, string> = {
  new_order: 'Store — New Order Received',
  packing_task: 'Packer — New Packing Task',
  ready_at_counter: 'Counter — Order Ready at Counter',
  rider_pickup: 'Rider — Order Waiting for Pickup',
  relay_task_assigned: 'Relay Rider — Relay Task Assigned',
  package_ready_collection: 'Relay Rider — Package Ready for Collection',
  package_received_counter: 'Consolidation Counter — Package Received',
  final_delivery_assigned: 'Final Rider — Final Delivery Assigned',
  exception_alert: 'Operations / SLA — Exception & Escalation Alert',
};

const TONE_OPTIONS: Array<{ value: AudioToneProfile; label: string }> = [
  { value: 'chime_bright', label: 'Bright Triple Chime' },
  { value: 'pulse_urgent', label: 'Urgent Dual Pulse' },
  { value: 'bell_counter', label: 'Service Counter Bell' },
  { value: 'dispatch_dual', label: 'Dispatch Dual Tone' },
  { value: 'relay_beacon', label: 'Relay Beacon Sweep' },
  { value: 'harp_clean', label: 'Clean Harp' },
  { value: 'radar_ping', label: 'Radar Ping' },
];

const ROLE_LIST = [
  'super_admin',
  'outlet_owner',
  'store_manager',
  'store_staff',
  'pos_user',
  'warehouse_manager',
  'warehouse_staff',
  'dispatch_manager',
  'dispatch_staff',
  'delivery_staff',
];

export const AudioNotificationSettingsManager: React.FC = () => {
  const { confirmAction } = useActionConfirmation();

  const [tab, setTab] = useState<'settings' | 'history'>('settings');
  const [settings, setSettings] = useState<AudioNotificationSettings | null>(null);
  const [stores, setStores] = useState<StoreNodeConfig[]>([]);
  const [history, setHistory] = useState<OrderAudioNotificationRecord[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    acknowledged: 0,
    played: 0,
    blockedAutoplay: 0,
  });

  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, histRes, storesRes] = await Promise.all([
        fetchAudioSettings(),
        fetchAudioNotificationHistory({
          notificationType: typeFilter,
          status: statusFilter,
          search,
          limit: 150,
        }),
        fetchStoresAndInventory(),
      ]);
      setSettings(settingsRes.audioSettings);
      setHistory(histRes.records || []);
      setSummary(histRes.summary);
      setStores(storesRes.stores || []);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Unable to load audio notification data.' });
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter, search]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveSettings = () => {
    if (!settings) return;
    void confirmAction({
      action: 'update global real-time audio notification settings',
      module: 'settings_config',
      onConfirm: async () => {
        setSaving(true);
        setFeedback(null);
        try {
          const res = await updateAudioSettings(settings);
          setSettings(res.audioSettings);
          AudioNotificationService.applyServerSoundProfiles(res.audioSettings.soundProfiles);
          AudioNotificationService.setNotificationVolume(res.audioSettings.volume);
          setFeedback({ type: 'success', text: 'Audio notification settings saved and broadcast live.' });
        } catch (err: any) {
          setFeedback({ type: 'error', text: err?.message || 'Failed to save audio settings.' });
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleAcknowledgeRow = async (id: string) => {
    try {
      await acknowledgeServerAudioNotification(id);
      AudioNotificationService.acknowledgeNotification(id);
      await loadAll();
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & KPI Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Real-Time Order Audio Notifications</h2>
          <p className="text-xs text-slate-500">
            Stage-specific sound alerts, repeat intervals, role/store routing, and audit history
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 gap-1">
            <button
              type="button"
              onClick={() => setTab('settings')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                tab === 'settings' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Audio Settings</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                tab === 'history' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>Notification History ({summary.total})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void loadAll()}
            className="rounded-xl border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50"
            title="Refresh"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total Alerts', value: summary.total, tone: 'text-slate-900' },
          { label: 'Active Unacknowledged', value: summary.active, tone: 'text-rose-700' },
          { label: 'Acknowledged', value: summary.acknowledged, tone: 'text-emerald-700' },
          { label: 'Audio Played', value: summary.played, tone: 'text-sky-700' },
          { label: 'Autoplay Blocked', value: summary.blockedAutoplay, tone: 'text-amber-700' },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-3.5">
            <span className="text-[11px] font-semibold text-slate-500 block">{kpi.label}</span>
            <span className={`mt-1 block text-2xl font-bold tabular-nums ${kpi.tone}`}>
              {kpi.value}
            </span>
          </div>
        ))}
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* TAB 1: ADMIN AUDIO SETTINGS */}
      {tab === 'settings' && settings && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <Bell className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Global Sound & Repeat Rules</h3>
                  <p className="text-xs text-slate-500">
                    Controls real-time audio alerts across Store, Packer, Counter & Rider terminals
                  </p>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.globalEnabled}
                  onChange={(e) => setSettings({ ...settings, globalEnabled: e.target.checked })}
                  className="h-4 w-4 accent-emerald-600"
                />
                <span>Global Audio Enabled</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                <label className="text-xs font-bold text-slate-700 block">
                  Repeat Interval Until Acknowledged (seconds)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={3}
                    max={120}
                    value={settings.repeatIntervalSec}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        repeatIntervalSec: Math.min(120, Math.max(3, Number(e.target.value) || 10)),
                      })
                    }
                    className="w-24 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold tabular-nums"
                  />
                  <span className="text-xs text-slate-500">Default: 10 seconds (min 3s, max 120s)</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Default Alert Volume</span>
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(settings.volume * 100)}
                    onChange={(e) =>
                      setSettings({ ...settings, volume: Number(e.target.value) / 100 })
                    }
                    className="flex-1 accent-emerald-600"
                  />
                  <span className="w-10 text-right text-sm font-bold tabular-nums text-slate-900">
                    {Math.round(settings.volume * 100)}%
                  </span>
                </div>
              </div>
            </div>

            {/* Stage Sound Profiles & Priorities */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Stage Sound Profiles, Priorities & Preview
              </h4>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                {(Object.keys(EVENT_LABELS) as OrderAudioEventType[]).map((eventKey) => (
                  <div
                    key={eventKey}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white hover:bg-slate-50/70 text-xs"
                  >
                    <span className="font-semibold text-slate-900 min-w-[240px]">
                      {EVENT_LABELS[eventKey]}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={settings.soundProfiles[eventKey]}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            soundProfiles: {
                              ...settings.soundProfiles,
                              [eventKey]: e.target.value as AudioToneProfile,
                            },
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                      >
                        {TONE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <select
                        value={settings.priorityByEvent[eventKey]}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            priorityByEvent: {
                              ...settings.priorityByEvent,
                              [eventKey]: e.target.value as NotificationPriority,
                            },
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold uppercase"
                      >
                        <option value="normal">Normal</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          void AudioNotificationService.previewTone(
                            settings.soundProfiles[eventKey],
                            settings.volume
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                      >
                        <Play className="h-3 w-3" />
                        <span>Preview</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Role & Store Audio Enable Toggles */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Enable / Disable Audio by Role
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  {ROLE_LIST.map((role) => {
                    const checked = settings.enabledByRole[role] !== false;
                    return (
                      <label
                        key={role}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs cursor-pointer"
                      >
                        <span className="font-medium text-slate-800">{role.replace(/_/g, ' ')}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              enabledByRole: { ...settings.enabledByRole, [role]: e.target.checked },
                            })
                          }
                          className="accent-emerald-600"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Enable / Disable Audio by Store
                </h4>
                <div className="space-y-2">
                  {stores.map((st) => {
                    const checked = settings.enabledByStore[st.storeId] !== false;
                    return (
                      <label
                        key={st.storeId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs cursor-pointer"
                      >
                        <span className="font-medium text-slate-800">
                          {st.storeName} <span className="font-mono text-slate-400">({st.storeId})</span>
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              enabledByStore: {
                                ...settings.enabledByStore,
                                [st.storeId]: e.target.checked,
                              },
                            })
                          }
                          className="accent-emerald-600"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSettings}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                <Save className="h-4 w-4" />
                <span>{saving ? 'Saving...' : 'Save Audio Notification Settings'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: NOTIFICATION AUDIT HISTORY */}
      {tab === 'history' && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 p-3.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Event ID, Order ID, Recipient..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="all">All Event Types</option>
              {(Object.keys(EVENT_LABELS) as OrderAudioEventType[]).map((k) => (
                <option key={k} value={k}>
                  {EVENT_LABELS[k]}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="acknowledged">Acknowledged</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-2.5">Event ID</th>
                  <th className="px-3.5 py-2.5">Order ID</th>
                  <th className="px-3.5 py-2.5">Type</th>
                  <th className="px-3.5 py-2.5">Recipient</th>
                  <th className="px-3.5 py-2.5">Sent</th>
                  <th className="px-3.5 py-2.5">Delivered</th>
                  <th className="px-3.5 py-2.5">Acknowledged</th>
                  <th className="px-3.5 py-2.5">Audio Playback</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-slate-500">
                      No order audio notifications recorded yet.
                    </td>
                  </tr>
                ) : (
                  history.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600 max-w-[160px] truncate">
                        {row.eventId}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono font-bold text-slate-900">
                        {row.orderId}
                      </td>
                      <td className="px-3.5 py-2.5 font-medium text-slate-800 whitespace-nowrap">
                        {row.notificationType.replace(/_/g, ' ')}
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-700">{row.recipientLabel}</td>
                      <td className="px-3.5 py-2.5 tabular-nums text-slate-600 whitespace-nowrap">
                        {new Date(row.sentAt).toLocaleTimeString('en-IN')}
                      </td>
                      <td className="px-3.5 py-2.5 tabular-nums text-slate-600 whitespace-nowrap">
                        {row.deliveredAt ? new Date(row.deliveredAt).toLocaleTimeString('en-IN') : '--'}
                      </td>
                      <td className="px-3.5 py-2.5 tabular-nums text-slate-600 whitespace-nowrap">
                        {row.acknowledgedAt ? new Date(row.acknowledgedAt).toLocaleTimeString('en-IN') : '--'}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-[11px] font-bold ${
                            row.audioPlaybackStatus === 'played'
                              ? 'bg-emerald-50 text-emerald-700'
                              : row.audioPlaybackStatus === 'blocked_autoplay'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {row.audioPlaybackStatus}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-[11px] font-bold ${
                            row.currentStatus === 'active'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {row.currentStatus}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        {row.currentStatus === 'active' ? (
                          <button
                            type="button"
                            onClick={() => void handleAcknowledgeRow(row.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Acknowledge
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Done</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
