import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  RefreshCw,
  ShoppingBag,
  Truck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useRealtimeFulfilment } from '../../context/RealtimeFulfilmentContext';
import { useStore } from '../../context/StoreContext';
import {
  acceptRelayTaskApi,
  acceptStoreFulfilmentOrder,
  confirmCounterHandoverApi,
  confirmFinalRiderPickupApi,
} from '../../services/realtimeFulfilmentApi';
import type { OrderAudioNotificationRecord } from '../../types/realtimeFulfilment';

function formatTime(iso?: string): string {
  if (!iso) return '--:--';
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const OperationalAudioAlertOverlay: React.FC = () => {
  const { currentUser, isOperationalView } = useStore();
  const {
    isOperationalSession,
    audioPermissionState,
    audioEnabled,
    audioVolume,
    activeAlerts,
    enableAudio,
    disableAudio,
    setVolume,
    acknowledgeAlert,
    retryBlockedAudio,
    hasBlockedAutoplayAlert,
    showActivationModal,
    dismissActivationModal,
    refreshPending,
  } = useRealtimeFulfilment();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [trayMinimized, setTrayMinimized] = useState(false);

  if (!isOperationalView || !isOperationalSession) return null;

  const permissionLabel =
    audioPermissionState === 'enabled'
      ? 'Audio Enabled'
      : audioPermissionState === 'disabled'
        ? 'Audio Disabled'
        : 'Browser Permission Required';

  const handlePrimaryAction = async (alert: OrderAudioNotificationRecord) => {
    setBusyId(alert.id);
    setActionError(null);
    try {
      const fId = alert.fulfilmentOrderId || alert.payload.fulfilmentOrderId || alert.orderId;
      const storeId = alert.targetStoreId || alert.payload.storeId || 'out-1';

      if (alert.notificationType === 'new_order' && alert.fulfilmentOrderId) {
        await acceptStoreFulfilmentOrder(fId, {
          storeId,
          packerId: currentUser.id,
          packerName: currentUser.name,
          priority: alert.priority,
        });
      } else if (alert.notificationType === 'ready_at_counter' && alert.fulfilmentOrderId) {
        await confirmCounterHandoverApi(fId, { storeId });
      } else if (alert.notificationType === 'relay_task_assigned' && alert.payload.relayTaskId) {
        await acceptRelayTaskApi(alert.payload.relayTaskId, {
          riderId: currentUser.id,
          riderName: currentUser.name,
        });
      } else if (
        (alert.notificationType === 'rider_pickup' || alert.notificationType === 'final_delivery_assigned') &&
        alert.fulfilmentOrderId &&
        Array.isArray(alert.payload.packageIds) &&
        alert.payload.packageIds.length > 0
      ) {
        await confirmFinalRiderPickupApi(fId, alert.payload.packageIds);
      }

      await acknowledgeAlert(alert.id);
      await refreshPending();
    } catch (err: any) {
      setActionError(err?.message || 'Unable to execute workflow action.');
    } finally {
      setBusyId(null);
    }
  };

  const renderCardMeta = (alert: OrderAudioNotificationRecord) => {
    const p = alert.payload;
    switch (alert.notificationType) {
      case 'new_order':
        return {
          title: 'New Order Received!',
          accent: 'border-emerald-200 bg-white',
          headerBg: 'bg-emerald-600 text-white',
          icon: <ShoppingBag className="h-4 w-4" />,
          ctaLabel: 'Accept Order',
          rows: [
            { label: 'Order ID', value: alert.orderId },
            { label: 'Customer', value: p.customerName || 'Customer' },
            { label: 'Order Value', value: p.orderValue !== undefined ? `₹${p.orderValue.toLocaleString('en-IN')}` : '--' },
            { label: 'Items', value: `${p.itemCount ?? 1} item(s)` },
            { label: 'Placed', value: formatTime(p.placedAt || alert.sentAt) },
          ],
        };
      case 'packing_task':
        return {
          title: 'New Packing Task!',
          accent: 'border-amber-200 bg-white',
          headerBg: 'bg-amber-600 text-white',
          icon: <Package className="h-4 w-4" />,
          ctaLabel: 'Start Packing',
          rows: [
            { label: 'Order ID', value: alert.orderId },
            { label: 'Items', value: `${p.itemCount ?? 1} item(s)` },
            { label: 'Priority', value: (p.priority || alert.priority).toUpperCase() },
            { label: 'Instructions', value: p.pickingInstructions || 'Verify barcode before sealing' },
          ],
        };
      case 'ready_at_counter':
      case 'package_received_counter':
        return {
          title: alert.notificationType === 'package_received_counter' ? 'Consolidated Package Verified' : 'Order Ready at Counter!',
          accent: 'border-sky-200 bg-white',
          headerBg: 'bg-sky-600 text-white',
          icon: <CheckCircle2 className="h-4 w-4" />,
          ctaLabel: alert.notificationType === 'ready_at_counter' ? 'Confirm Handover' : 'Acknowledge',
          rows: [
            { label: 'Order ID', value: alert.orderId },
            { label: 'Packer', value: p.packerName || alert.recipientLabel },
            { label: 'Packed At', value: formatTime(p.packingCompletedAt || alert.sentAt) },
            { label: 'Status', value: p.counterHandoverStatus || 'Awaiting Counter Handover' },
          ],
        };
      case 'relay_task_assigned':
        return {
          title: 'New Store-to-Store Relay Task!',
          accent: 'border-indigo-200 bg-white',
          headerBg: 'bg-indigo-600 text-white',
          icon: <RefreshCw className="h-4 w-4" />,
          ctaLabel: 'Accept Relay Task',
          rows: [
            { label: 'Order ID', value: alert.orderId },
            { label: 'Route', value: p.storeLocation || 'Multi-Store Pickup' },
            { label: 'Consolidation Hub', value: p.destinationStoreName || 'Hub Counter' },
            { label: 'Instructions', value: p.pickupInstructions || 'Scan package barcodes at each store' },
          ],
        };
      default:
        return {
          title: 'Order Waiting for Pickup!',
          accent: 'border-rose-200 bg-white',
          headerBg: 'bg-rose-600 text-white',
          icon: <Truck className="h-4 w-4" />,
          ctaLabel: 'Confirm Pickup',
          rows: [
            { label: 'Order ID', value: alert.orderId },
            { label: 'Store Location', value: p.storeLocation || p.storeName || 'Store Counter' },
            { label: 'Delivery Area', value: p.customerDeliveryArea || 'Assigned Zone' },
            { label: 'Pickup Note', value: p.pickupInstructions || 'Scan parcel barcode at counter' },
          ],
        };
    }
  };

  return (
    <>
      {/* 1. First-Login Operational Audio Permission Activation Modal */}
      {showActivationModal && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="enable-audio-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <Volume2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 id="enable-audio-title" className="text-lg font-semibold text-slate-900">
                    Enable Audio Notifications
                  </h2>
                  <p className="text-xs font-medium text-amber-700 mt-0.5">{permissionLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissActivationModal}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-4 text-sm text-slate-600 leading-relaxed">
              Activate sound alerts for incoming orders, packing tasks, counter handovers, and rider pickups on this terminal.
            </p>

            <div className="mt-5 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span className="text-xs font-medium text-slate-600">Alert Volume</span>
              <div className="flex items-center gap-2.5">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(audioVolume * 100)}
                  onChange={(e) => setVolume(Number(e.target.value) / 100)}
                  className="h-1.5 w-28 accent-emerald-600"
                  aria-label="Alert Volume"
                />
                <span className="w-9 text-right text-xs font-semibold tabular-nums text-slate-800">
                  {Math.round(audioVolume * 100)}%
                </span>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  disableAudio();
                  dismissActivationModal();
                }}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Keep Muted
              </button>
              <button
                type="button"
                onClick={() => {
                  void enableAudio().then((ok) => {
                    if (ok) dismissActivationModal();
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
              >
                <Bell className="h-3.5 w-3.5" />
                Enable Audio Notifications
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Browser Autoplay Blocked Warning + Retry Bar */}
      {hasBlockedAutoplayAlert && activeAlerts.length > 0 && (
        <div className="fixed top-3 left-1/2 z-[115] -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-lg rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 shadow-lg flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-amber-950">Browser Permission Required</p>
              <p className="text-xs text-amber-800 truncate">
                Audio playback was blocked by browser autoplay policy. Tap retry to play active alerts.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void retryBlockedAudio()}
            className="shrink-0 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 whitespace-nowrap"
          >
            Enable & Retry
          </button>
        </div>
      )}

      {/* 3. Persistent Compact Audio Status Control & Live Alert Stack */}
      <div className="fixed bottom-4 right-4 z-[110] flex flex-col items-end gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none">
        {actionError && (
          <div className="pointer-events-auto w-full rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 flex items-center justify-between gap-2 shadow">
            <span>{actionError}</span>
            <button type="button" onClick={() => setActionError(null)} className="text-rose-600 hover:text-rose-800">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Active Unacknowledged Role-Scoped Order Alert Cards */}
        {!trayMinimized &&
          activeAlerts.slice(0, 3).map((alert) => {
            const meta = renderCardMeta(alert);
            const isBusy = busyId === alert.id;
            return (
              <div
                key={alert.id}
                className={`pointer-events-auto w-full overflow-hidden rounded-xl border shadow-xl ${meta.accent}`}
              >
                <div className={`flex items-center justify-between px-3.5 py-2.5 ${meta.headerBg}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    {meta.icon}
                    <span className="text-xs font-bold tracking-tight truncate">{meta.title}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[11px] font-medium opacity-95">
                    <Clock className="h-3 w-3" />
                    <span className="tabular-nums">{formatTime(alert.sentAt)}</span>
                  </div>
                </div>
                <div className="p-3.5 space-y-2">
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                    {meta.rows.map((r) => (
                      <div key={r.label} className={r.label === 'Instructions' || r.label === 'Pickup Note' ? 'col-span-2' : ''}>
                        <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 block">
                          {r.label}
                        </span>
                        <span className="font-semibold text-slate-800 break-words">{r.value}</span>
                      </div>
                    ))}
                  </div>
                  {alert.payload.storeName && (
                    <div className="flex items-center gap-1 text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{alert.payload.storeName}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 pt-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePrimaryAction(alert)}
                      className="flex-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                    >
                      {isBusy ? 'Processing...' : meta.ctaLabel}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void acknowledgeAlert(alert.id)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      Acknowledge
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

        {/* Compact Operational Audio Controls Dock */}
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur">
          <button
            type="button"
            onClick={() => {
              if (audioPermissionState === 'enabled') {
                disableAudio();
              } else {
                void enableAudio();
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
              audioPermissionState === 'enabled'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : audioPermissionState === 'disabled'
                  ? 'bg-slate-100 text-slate-700 border border-slate-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
            title={permissionLabel}
          >
            {audioPermissionState === 'enabled' ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : audioPermissionState === 'disabled' ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <BellOff className="h-3.5 w-3.5" />
            )}
            <span>{permissionLabel}</span>
          </button>

          {activeAlerts.length > 0 && (
            <button
              type="button"
              onClick={() => setTrayMinimized((v) => !v)}
              className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 tabular-nums whitespace-nowrap"
            >
              {activeAlerts.length} Alert{activeAlerts.length > 1 ? 's' : ''}
            </button>
          )}
        </div>
      </div>
    </>
  );
};
