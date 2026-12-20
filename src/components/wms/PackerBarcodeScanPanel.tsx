import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Camera,
  CheckCircle2,
  History,
  Lock,
  PackageCheck,
  RefreshCw,
  Settings,
  ShieldAlert,
  Volume2,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useRealtimeFulfilment } from '../../context/RealtimeFulfilmentContext';
import { AudioNotificationService, type PackerScanAudioCue } from '../../services/AudioNotificationService';
import {
  completeStorePackingApi,
  fetchMultiStoreOrders,
  fetchPackerAudioSettings,
  fetchPackerBarcodeScanHistory,
  syncOfflinePackerScansApi,
  updatePackerAudioSettings,
  validatePackerBarcodeScanApi,
} from '../../services/realtimeFulfilmentApi';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import type {
  FulfilmentOrderItemRecord,
  FulfilmentOrderRecord,
  PackerAudioSettings,
  PackerBarcodeScanRecord,
  PackerBarcodeScanValidationResponse,
} from '../../types/realtimeFulfilment';

interface PendingOfflineScan {
  idempotencyKey: string;
  orderId: string;
  fulfilmentOrderId: string;
  storeId: string;
  expectedSku: string;
  expectedProductId: string;
  expectedProductName: string;
  scannedBarcode: string;
  requiredQuantity: number;
  currentScannedQuantity: number;
  queuedAt: string;
}

const OFFLINE_QUEUE_KEY = 'jemart_packer_offline_scan_queue_v1';

export const PackerBarcodeScanPanel: React.FC<{ activeStoreId?: string }> = ({ activeStoreId }) => {
  const { currentUser } = useStore();
  const { lastOrderUpdateAt, refreshPending } = useRealtimeFulfilment();

  const [orders, setOrders] = useState<FulfilmentOrderRecord[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [supervisorCode, setSupervisorCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [sealing, setSealing] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<PackerBarcodeScanValidationResponse | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const [packerSettings, setPackerSettings] = useState<PackerAudioSettings | null>(null);
  const [canDisableCritical, setCanDisableCritical] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [scanHistory, setScanHistory] = useState<PackerBarcodeScanRecord[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<PendingOfflineScan[]>(() => {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const inputRef = useRef<HTMLInputElement | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [ordersRes, settingsRes, histRes] = await Promise.all([
        fetchMultiStoreOrders({ storeId: activeStoreId }),
        fetchPackerAudioSettings(),
        fetchPackerBarcodeScanHistory({ storeId: activeStoreId, limit: 40 }),
      ]);
      const packable = (ordersRes.orders || []).filter((o) =>
        ['placed', 'store_accepted', 'packing_assigned', 'packing_completed'].includes(o.workflowStatus)
      );
      setOrders(packable);
      if (packable.length > 0 && !packable.some((o) => o.id === selectedOrderId)) {
        setSelectedOrderId(packable[0].id);
      }
      if (settingsRes.settings) {
        setPackerSettings(settingsRes.settings);
        setCanDisableCritical(Boolean(settingsRes.canDisableCriticalWarnings));
      }
      setScanHistory(histRes.records || []);
    } catch {
      // ignore initial auth warmup
    }
  }, [activeStoreId, selectedOrderId]);

  useEffect(() => {
    void loadData();
  }, [loadData, lastOrderUpdateAt]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || orders[0] || null,
    [orders, selectedOrderId]
  );

  const storeItems = useMemo(() => {
    if (!selectedOrder) return [];
    if (!activeStoreId) return selectedOrder.items;
    const filtered = selectedOrder.items.filter((i) => i.sourceStoreId === activeStoreId);
    return filtered.length > 0 ? filtered : selectedOrder.items;
  }, [selectedOrder, activeStoreId]);

  const selectedItem: FulfilmentOrderItemRecord | null = useMemo(() => {
    if (storeItems.length === 0) return null;
    return (
      storeItems.find((i) => i.id === selectedItemId) ||
      storeItems.find((i) => i.packedQuantity < i.quantity) ||
      storeItems[0]
    );
  }, [storeItems, selectedItemId]);

  // Persist offline pending-validation queue
  useEffect(() => {
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(offlineQueue));
    } catch {
      // ignore
    }
  }, [offlineQueue]);

  // Sync queued offline scans strictly through server batch validation when back online
  const flushOfflineQueue = useCallback(async () => {
    if (offlineQueue.length === 0 || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    try {
      const res = await syncOfflinePackerScansApi(
        offlineQueue.map((q) => ({
          idempotencyKey: q.idempotencyKey,
          orderId: q.orderId,
          fulfilmentOrderId: q.fulfilmentOrderId,
          storeId: q.storeId,
          packerId: currentUser.id,
          packerName: currentUser.name,
          expectedSku: q.expectedSku,
          expectedProductId: q.expectedProductId,
          expectedProductName: q.expectedProductName,
          scannedBarcode: q.scannedBarcode,
          requiredQuantity: q.requiredQuantity,
          currentScannedQuantity: q.currentScannedQuantity,
        }))
      );
      setOfflineQueue([]);
      if (res.results.length > 0) {
        setLastFeedback(res.results[res.results.length - 1]);
      }
      setStatusMessage(`Synced ${res.count} offline scan(s) with server validation.`);
      void loadData();
    } catch {
      // retain queue until next reconnect retry
    }
  }, [offlineQueue, currentUser.id, currentUser.name, loadData]);

  useEffect(() => {
    const onOnline = () => void flushOfflineQueue();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [flushOfflineQueue]);

  const executeServerScan = useCallback(
    async (rawBarcode: string, options?: { decodeFailed?: boolean; increment?: number }) => {
      if (!selectedOrder || !selectedItem) return;
      const trimmed = rawBarcode.trim();
      const idempotencyKey = `scan-${selectedOrder.id}-${selectedItem.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      // Offline safeguard: queue as pending_validation and NEVER mark as successful offline
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await AudioNotificationService.playPackerScanFeedback('scan_failed', packerSettings);
        setOfflineQueue((prev) => [
          ...prev,
          {
            idempotencyKey,
            orderId: selectedOrder.customerOrderId,
            fulfilmentOrderId: selectedOrder.id,
            storeId: selectedItem.sourceStoreId,
            expectedSku: selectedItem.sku,
            expectedProductId: selectedItem.productId,
            expectedProductName: selectedItem.productName,
            scannedBarcode: trimmed,
            requiredQuantity: selectedItem.quantity,
            currentScannedQuantity: selectedItem.packedQuantity,
            queuedAt: new Date().toISOString(),
          },
        ]);
        setStatusMessage('Offline mode: scan saved as Pending Validation and will be server-verified on reconnect.');
        setBarcodeInput('');
        return;
      }

      setScanning(true);
      setStatusMessage(null);
      try {
        const res = await validatePackerBarcodeScanApi({
          idempotencyKey,
          orderId: selectedOrder.customerOrderId,
          fulfilmentOrderId: selectedOrder.id,
          storeId: selectedItem.sourceStoreId,
          packerId: currentUser.id,
          packerName: currentUser.name,
          expectedSku: selectedItem.sku,
          expectedProductId: selectedItem.productId,
          expectedProductName: selectedItem.productName,
          expectedBarcodes: [selectedItem.barcode, selectedItem.sku],
          expectedVariant: selectedItem.variantLabel,
          scannedBarcode: trimmed,
          requiredQuantity: selectedItem.quantity,
          currentScannedQuantity: selectedItem.packedQuantity,
          requestedIncrement: options?.increment ?? 1,
          currentOrderStatus: selectedOrder.workflowStatus,
          decodeFailed: Boolean(options?.decodeFailed),
          supervisorOverrideBy: supervisorCode.trim() || undefined,
        });

        setLastFeedback(res);
        // Play exact distinct server-validated audio cue through centralized AudioNotificationService
        await AudioNotificationService.playPackerScanFeedback(res.audioCue, packerSettings);
        setBarcodeInput('');
        if (res.scanResult === 'success') {
          setSupervisorCode('');
        }
        await loadData();
      } catch (err: any) {
        await AudioNotificationService.playPackerScanFeedback('scan_failed', packerSettings);
        setStatusMessage(err?.message || 'Scan validation failed.');
      } finally {
        setScanning(false);
        inputRef.current?.focus();
      }
    },
    [selectedOrder, selectedItem, currentUser.id, currentUser.name, packerSettings, supervisorCode, loadData]
  );

  const allStoreItemsPacked =
    storeItems.length > 0 && storeItems.every((item) => item.packedQuantity >= item.quantity);

  const handleCompletePacking = async () => {
    if (!selectedOrder || storeItems.length === 0) return;
    const storeId = storeItems[0].sourceStoreId;
    setSealing(true);
    setStatusMessage(null);
    try {
      const res = await completeStorePackingApi(selectedOrder.id, {
        storeId,
        packerId: currentUser.id,
        packerName: currentUser.name,
      });
      await AudioNotificationService.playPackerScanFeedback('scan_success', packerSettings);
      setStatusMessage(
        `Package ${res.packageRecord.packageBarcode} sealed and handed to counter. Counter alert dispatched.`
      );
      await loadData();
      await refreshPending();
    } catch (err: any) {
      await AudioNotificationService.playPackerScanFeedback('quantity_mismatch', packerSettings);
      setStatusMessage(err?.message || 'Unable to complete packing.');
    } finally {
      setSealing(false);
    }
  };

  const handleToggleSetting = async (field: keyof PackerAudioSettings, value: boolean | number) => {
    setSettingsError(null);
    try {
      const res = await updatePackerAudioSettings({ [field]: value });
      setPackerSettings(res.settings);
    } catch (err: any) {
      setSettingsError(err?.message || 'Permission denied.');
    }
  };

  const feedbackBannerClasses = useMemo(() => {
    if (!lastFeedback) return '';
    switch (lastFeedback.scanResult) {
      case 'success':
        return 'border-emerald-300 bg-emerald-50 text-emerald-950';
      case 'failed_decode':
        return 'border-amber-300 bg-amber-50 text-amber-950';
      case 'wrong_product':
        return 'border-rose-400 bg-rose-50 text-rose-950';
      case 'duplicate_scan':
        return 'border-orange-300 bg-orange-50 text-orange-950';
      case 'quantity_mismatch':
        return 'border-red-300 bg-red-50 text-red-950';
      case 'unauthorized_scan':
        return 'border-rose-500 bg-rose-100 text-rose-950';
      default:
        return 'border-slate-200 bg-slate-50 text-slate-800';
    }
  }, [lastFeedback]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Barcode className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Packer Barcode Verification & Relay Seal Station
            </h3>
            <p className="text-xs text-slate-500">
              USB, Bluetooth & camera scan validation with live audio feedback
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {offlineQueue.length > 0 && (
            <button
              type="button"
              onClick={() => void flushOfflineQueue()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 whitespace-nowrap"
            >
              <WifiOff className="h-3.5 w-3.5" />
              <span>{offlineQueue.length} Pending Sync</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
              showHistory
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Scan History ({scanHistory.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
              showSettings
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Audio Settings</span>
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
            title="Refresh orders"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Packer Audio Settings Drawer */}
      {showSettings && packerSettings && (
        <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Packer Barcode Audio Settings
              </h4>
              {!canDisableCritical && (
                <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                  <Lock className="h-3 w-3 text-amber-600" />
                  Wrong Product & Quantity Mismatch warnings can only be disabled by an administrator.
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-slate-600" />
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(packerSettings.volume * 100)}
                onChange={(e) => void handleToggleSetting('volume', Number(e.target.value) / 100)}
                className="w-28 accent-emerald-600"
              />
              <span className="text-xs font-semibold tabular-nums text-slate-800 w-9 text-right">
                {Math.round(packerSettings.volume * 100)}%
              </span>
            </div>
          </div>

          {settingsError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {settingsError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {(
              [
                {
                  key: 'successSoundEnabled',
                  label: 'Scan Success',
                  cue: 'scan_success',
                  critical: false,
                },
                {
                  key: 'failedScanSoundEnabled',
                  label: 'Scan Failed',
                  cue: 'scan_failed',
                  critical: false,
                },
                {
                  key: 'wrongProductWarningEnabled',
                  label: 'Wrong Product',
                  cue: 'wrong_product',
                  critical: true,
                },
                {
                  key: 'duplicateScanWarningEnabled',
                  label: 'Duplicate Scan',
                  cue: 'duplicate_scan',
                  critical: false,
                },
                {
                  key: 'quantityMismatchWarningEnabled',
                  label: 'Qty Mismatch',
                  cue: 'quantity_mismatch',
                  critical: true,
                },
              ] as Array<{
                key: keyof PackerAudioSettings;
                label: string;
                cue: PackerScanAudioCue;
                critical: boolean;
              }>
            ).map((item) => {
              const checked = Boolean(packerSettings[item.key]);
              const locked = item.critical && !canDisableCritical;
              return (
                <div
                  key={item.key}
                  className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">{item.label}</span>
                    {locked && <Lock className="h-3 w-3 text-amber-600 shrink-0" />}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={locked && checked}
                      onClick={() => void handleToggleSetting(item.key, !checked)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                        checked
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-600'
                      } disabled:opacity-60`}
                    >
                      {checked ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void AudioNotificationService.previewTone(item.cue, packerSettings.volume)}
                      className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline"
                    >
                      Preview
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Packing Body */}
      <div className="p-5 space-y-4">
        {orders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
            No active multi-store packing orders queued for this store yet. Place an order or accept an incoming store order to begin barcode verification.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Order Selector & Line Items */}
            <div className="lg:col-span-5 space-y-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Active Store Packing Order
                </label>
                <select
                  value={selectedOrder?.id || ''}
                  onChange={(e) => {
                    setSelectedOrderId(e.target.value);
                    setSelectedItemId('');
                    setLastFeedback(null);
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                >
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.customerOrderId} · {o.customerName} ({o.workflowStatus.replace(/_/g, ' ')})
                    </option>
                  ))}
                </select>
              </div>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                {storeItems.map((item) => {
                  const isSelected = selectedItem?.id === item.id;
                  const done = item.packedQuantity >= item.quantity;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedItemId(item.id);
                        setLastFeedback(null);
                        inputRef.current?.focus();
                      }}
                      className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 transition ${
                        isSelected ? 'bg-slate-900 text-white' : 'bg-white hover:bg-slate-50 text-slate-900'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{item.productName}</p>
                        <p className={`text-[11px] font-mono ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                          SKU: {item.sku} · EAN: {item.barcode}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-1 text-xs font-bold tabular-nums ${
                          done
                            ? 'bg-emerald-500/20 text-emerald-700'
                            : isSelected
                              ? 'bg-white/15 text-white'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {item.packedQuantity}/{item.quantity}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scanner Input, Audio Feedback Display & Seal Counter Handover */}
            <div className="lg:col-span-7 space-y-3">
              {selectedItem && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Expected Product
                      </span>
                      <h4 className="text-sm font-bold text-slate-900">{selectedItem.productName}</h4>
                      <p className="text-xs font-mono text-slate-600">
                        Expected SKU: {selectedItem.sku} · Barcode: {selectedItem.barcode}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                        Verified Qty
                      </span>
                      <span className="text-xl font-bold tabular-nums text-slate-900">
                        {selectedItem.packedQuantity} / {selectedItem.quantity}
                      </span>
                    </div>
                  </div>

                  {/* USB / Bluetooth Scanner Wedge Input */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void executeServerScan(barcodeInput);
                    }}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2"
                  >
                    <input
                      ref={inputRef}
                      type="text"
                      value={barcodeInput}
                      onChange={(e) => setBarcodeInput(e.target.value)}
                      placeholder="Scan barcode via USB / Bluetooth scanner or type EAN..."
                      className="flex-1 min-w-[200px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={scanning}
                      className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                    >
                      {scanning ? 'Validating...' : 'Validate Scan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCameraModal(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                    >
                      <Camera className="h-4 w-4" />
                      <span>Camera</span>
                    </button>
                  </form>

                  {/* Supervisor Override (only required if quantity mismatch occurs) */}
                  {lastFeedback?.requiresSupervisorApproval && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5">
                      <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0" />
                      <input
                        type="text"
                        value={supervisorCode}
                        onChange={(e) => setSupervisorCode(e.target.value)}
                        placeholder="Supervisor ID / Approval Name"
                        className="flex-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                  )}

                  {/* Server-Validated Visual Feedback Alert */}
                  {lastFeedback && (
                    <div className={`rounded-xl border p-3.5 flex items-start gap-3 ${feedbackBannerClasses}`}>
                      {lastFeedback.scanResult === 'success' ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                      ) : lastFeedback.scanResult === 'wrong_product' ? (
                        <XCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1 text-xs">
                        <p className="font-bold text-sm">{lastFeedback.message}</p>
                        {lastFeedback.scanResult === 'wrong_product' && (
                          <p className="mt-1 font-medium">
                            Scanned: <span className="font-bold">{lastFeedback.scannedProductName || 'Unknown Barcode'}</span> · Expected:{' '}
                            <span className="font-bold">{lastFeedback.expectedProductName}</span>
                          </p>
                        )}
                        <p className="mt-1 opacity-80 tabular-nums">
                          Verified Quantity: {lastFeedback.updatedScannedQuantity} / {lastFeedback.requiredQuantity}
                        </p>
                      </div>
                    </div>
                  )}

                  {statusMessage && (
                    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700">
                      {statusMessage}
                    </div>
                  )}

                  {/* Complete Packing & Handover to Counter */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                    <div className="text-xs text-slate-600">
                      {allStoreItemsPacked
                        ? 'All allocated items verified. Ready to seal package & alert Counter.'
                        : 'Verify every allocated item barcode before sealing.'}
                    </div>
                    <button
                      type="button"
                      disabled={!allStoreItemsPacked || sealing}
                      onClick={() => void handleCompletePacking()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                    >
                      <PackageCheck className="h-4 w-4" />
                      <span>{sealing ? 'Sealing...' : 'Seal Package & Handover to Counter'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Scan History Audit Table */}
        {showHistory && (
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 text-xs font-bold text-slate-700">
              Persisted Packer Barcode Scan History
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">Order ID</th>
                    <th className="px-3 py-2">Packer</th>
                    <th className="px-3 py-2">Expected SKU</th>
                    <th className="px-3 py-2">Scanned Barcode</th>
                    <th className="px-3 py-2">Result</th>
                    <th className="px-3 py-2">Reason</th>
                    <th className="px-3 py-2">Device</th>
                    <th className="px-3 py-2">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scanHistory.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                        No barcode scan records yet.
                      </td>
                    </tr>
                  ) : (
                    scanHistory.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/60">
                        <td className="px-3 py-2 font-mono font-semibold text-slate-900">{row.orderId}</td>
                        <td className="px-3 py-2 text-slate-700">{row.packerName || row.packerId}</td>
                        <td className="px-3 py-2 font-mono text-slate-700">{row.expectedSku}</td>
                        <td className="px-3 py-2 font-mono text-slate-700">{row.scannedBarcode || '--'}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-block rounded px-2 py-0.5 text-[11px] font-bold ${
                              row.scanResult === 'success'
                                ? 'bg-emerald-50 text-emerald-700'
                                : row.scanResult === 'wrong_product'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {row.scanResult}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-600 max-w-xs truncate">{row.failureReason || '--'}</td>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{row.deviceId}</td>
                        <td className="px-3 py-2 tabular-nums text-slate-500 whitespace-nowrap">
                          {new Date(row.scannedAt).toLocaleTimeString('en-IN')}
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

      {/* Mobile Camera Scanner Modal wired directly into server validation */}
      <BarcodeScannerModal
        isOpen={showCameraModal}
        onClose={() => setShowCameraModal(false)}
        expectedBarcode={selectedItem?.barcode}
        expectedSku={selectedItem?.sku}
        expectedItemName={selectedItem?.productName}
        onScanSuccess={(val) => void executeServerScan(val)}
        onScanInvalid={(val) => void executeServerScan(val)}
        onDecodeFailed={() => void executeServerScan('', { decodeFailed: true })}
      />
    </div>
  );
};
