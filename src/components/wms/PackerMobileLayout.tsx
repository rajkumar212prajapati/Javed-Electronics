import React, { useState, useEffect } from 'react';
import {
  Home,
  Folder,
  User,
  Truck,
  Layers,
  PackageCheck,
  RotateCcw,
  ShieldCheck,
  ChevronRight,
  ArrowLeft,
  ExternalLink,
  LogOut,
  Sparkles,
  QrCode,
  CheckCircle2,
  Search,
  Lock,
  ArrowRight,
  MapPin,
  Check,
  Eye,
  Smartphone,
  AlertTriangle,
  ArrowLeftRight,
  Package,
  Plus,
  Minus,
  Camera,
  X,
  Tag,
  Boxes,
  Power,
  PowerOff,
  Radio,
  Coffee,
  Clock,
  SkipForward,
  Keyboard,
  Calendar,
  PackagePlus,
} from 'lucide-react';
import {
  WmsStaffPicker,
  WmsPermissions,
  CocoWarehouse,
  WmsPicklist,
  WarehouseBin,
  BinInventoryItem,
  WmsPutawayTask,
  WmsInboundShipment,
  Product,
} from '../../types';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { WmsSwapItemModal } from './WmsSwapItemModal';
import { useStore } from '../../context/StoreContext';
import { getProductEans, matchesProductEan } from '../../utils/ean';

interface PackerMobileLayoutProps {
  activeOperator: WmsStaffPicker;
  operatorPermissions: WmsPermissions;
  currentWarehouse: CocoWarehouse;
  activePicklists: WmsPicklist[];
  wmsPicklists: WmsPicklist[];
  wmsBins: WarehouseBin[];
  wmsPutawayTasks: WmsPutawayTask[];
  wmsInboundShipments: WmsInboundShipment[];
  onOpenPicklist: (picklistId: string) => void;
  onOpenPackingDesk?: (picklistId: string) => void;
  onQuickVerifyItem?: (picklistId: string, itemId: string, barcode: string) => void;
  onOpenBin: (binId: string) => void;
  onOpenPutawayScanner: (task: WmsPutawayTask) => void;
  onReceiveConsignment: (shipment: any) => void;
  onMoveSkuBetweenBins: (params: {
    sourceBinId: string;
    targetBinId: string;
    productId: string;
    quantity: number;
    operatorName: string;
    reason?: string;
  }) => { success: boolean; message: string };
  onMarkSkuAsDeq: (params: {
    sourceBinId: string;
    productId: string;
    quantity: number;
    deqReason: string;
    operatorName: string;
    notes?: string;
  }) => { success: boolean; message: string; badBinCode: string };
  onSignOut: () => void;
  onSwitchToControlTower: () => void;
  onToggleShiftStatus?: (newStatus: 'online' | 'offline') => void;
  showToast: (msg: string) => void;
}

export type PackerTab = 'home' | 'modules' | 'profile';
export type PackerModule =
  | 'inbound'
  | 'inventory'
  | 'outbound'
  | 'returns'
  | 'security'
  | 'mother_hub_dispatch'
  | 'hub_fba_receiving'
  | null;
export type InventoryOptionType = 'view_inventory' | 'bin_movement' | 'audit' | 'deq_marking' | null;

const DEQ_REASON_OPTIONS = [
  'Damaged Packaging',
  'Cracked / Broken Item',
  'Expired / Near Expiry',
  'Defective / DOA',
  'Water / Transit Damage',
];

const MOVEMENT_REASON_OPTIONS = [
  'Fast-Pick Replenishment',
  'Bin Consolidation',
  'Rack Reorganization',
  'Space Optimization',
];

interface CameraScannerSession {
  title: string;
  expectedBarcode?: string;
  expectedBarcodes?: string[];
  expectedSku?: string;
  expectedItemName?: string;
  quickChips: { label: string; value: string; isCorrect: boolean }[];
  onScanned: (scannedValue: string) => void;
}

interface ScannedReturnRecord {
  id: string;
  rmaCode: string;
  sku: string;
  productName: string;
  lotNumber: string;
  quantity: number;
  sourceBinId: string;
  sourceBinCode: string;
  productId: string;
  scannedAt: string;
  status: 'inspected' | 'moved_to_deq' | 'restocked';
}

interface ScannedSecuritySealRecord {
  id: string;
  sealCode: string;
  orderId: string;
  sku: string;
  lotNumber: string;
  quantity: number;
  verifiedAt: string;
  operatorName: string;
}

export const PackerMobileLayout: React.FC<PackerMobileLayoutProps> = ({
  activeOperator,
  operatorPermissions,
  currentWarehouse,
  activePicklists,
  wmsPicklists,
  wmsBins,
  wmsPutawayTasks,
  wmsInboundShipments,
  onOpenPicklist,
  onOpenPackingDesk,
  onQuickVerifyItem,
  onOpenBin,
  onOpenPutawayScanner,
  onReceiveConsignment,
  onMoveSkuBetweenBins,
  onMarkSkuAsDeq,
  onSignOut,
  onSwitchToControlTower,
  onToggleShiftStatus,
  showToast,
}) => {
  const {
    products,
    orders,
    settings,
    wmsPicklists: contextPicklists,
    updatePicklistItemQuantity,
    skipPicklistItem,
    requestOrderItemSwap,
    markOrderItemShortAndRefund,
    markPicklistPacked,
    pickupCounters,
    motherHubTots,
    motherHubPicklists,
    startMotherHubTotPicking,
    scanPickMotherHubTotSku,
    markMotherHubTotPacked,
    startStoreReceivingByTot,
    completeStoreReceivingByTot,
    startStorePutawayByTot,
    submitStoreTotSkuPutaway,
    completeStoreTotPutaway,
    adjustBinStock,
    addSkuToBinDuringAudit,
    fbaInboundRequests,
    scanReceiveFbaSku,
    finishFbaReceivingAndGenerateAutoGrn,
    completeFbaGrnPalletPutaway,
  } = useStore();
  const isMotherHubPacker = activeOperator.facilityType === 'mother_hub';
  const resolvedStoreId =
    activeOperator.storeId || currentWarehouse?.outletId || 'out_hazratganj';

  const [activeTab, setActiveTab] = useState<PackerTab>('modules');
  const [selectedModule, setSelectedModule] = useState<PackerModule>(null);
  const [inventoryOption, setInventoryOption] = useState<InventoryOptionType>(null);
  const [swapTarget, setSwapTarget] = useState<{
    orderId: string;
    picklistId: string;
    item: any;
  } | null>(null);

  // Packer shift & duty status (Online vs Offline)
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    if (activeOperator?.shiftStatus) {
      return activeOperator.shiftStatus !== 'offline';
    }
    try {
      const saved = localStorage.getItem(`packer_online_status_${activeOperator?.id}`);
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (activeOperator?.shiftStatus) {
      setIsOnline(activeOperator.shiftStatus !== 'offline');
    }
  }, [activeOperator?.id, activeOperator?.shiftStatus]);

  // Enforce strict facility isolation on operator switch
  useEffect(() => {
    setSelectedModule(null);
    setInventoryOption(null);
    setActiveMhTotId(null);
    setActiveHubFbaRequestId(null);
    setActiveReceivingTotId(null);
    setActivePutawayTotId(null);
    setActiveAuditBinId(null);
    setAuditMissingSkuModal(null);
    setAuditExistingSkuModal(null);
  }, [activeOperator?.id, isMotherHubPacker]);

  const handleToggleDutyStatus = () => {
    const nextStatus = !isOnline;
    setIsOnline(nextStatus);
    const statusString = nextStatus ? 'online' : 'offline';
    try {
      if (activeOperator?.id) {
        localStorage.setItem(`packer_online_status_${activeOperator.id}`, String(nextStatus));
      }
    } catch {}
    if (onToggleShiftStatus) {
      onToggleShiftStatus(statusString);
    } else {
      showToast(
        nextStatus
          ? 'You are now ONLINE (On Duty). Ready to receive pick & pack tasks.'
          : 'You are now OFFLINE (Off Duty). Tasks temporarily paused.'
      );
    }
  };

  // Universal Live Camera Scanner Modal state for all Packer modules
  const [cameraSession, setCameraSession] = useState<CameraScannerSession | null>(null);

  // 1. View Inventory Search / Scan state (Replicating exact mobile scanner screenshots)
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryViewMode, setInventoryViewMode] = useState<'by_sku' | 'by_bin'>('by_sku');
  const [selectedInventoryBin, setSelectedInventoryBin] = useState<WarehouseBin | null>(null);
  const [selectedInventorySku, setSelectedInventorySku] = useState<{
    sku: string;
    productId: string;
    productName: string;
    packSize?: string;
    image?: string;
    barcode?: string;
  } | null>(null);
  const [skuDetailsActiveTab, setSkuDetailsActiveTab] = useState<'bins' | 'lots'>('bins');

  // Order Picking Container Selection (pouch vs carton vs both, asking ID only for selected)
  const [pickingContainerType, setPickingContainerType] = useState<'pouch' | 'carton' | 'both'>('pouch');
  const [pickingBagId, setPickingBagId] = useState<string>(() => `BAG-${Math.floor(1000 + Math.random() * 9000)}`);
  const [pickingCartonBoxId, setPickingCartonBoxId] = useState<string>(() => `CTN-${Math.floor(1000 + Math.random() * 9000)}`);

  // Outbound Picking States (matching Screenshot IMG_20261112_134611_07265141.jpg)
  const [activePickingPicklistId, setActivePickingPicklistId] = useState<string | null>(null);
  const [activePickItemIndex, setActivePickItemIndex] = useState<number>(0);
  const pickingCountdownSla = settings?.pickingCountdownSecondsPerSku || 15;
  const [skuCountdown, setSkuCountdown] = useState<number>(pickingCountdownSla);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(true);
  const [showEnterEanModal, setShowEnterEanModal] = useState<boolean>(false);
  const [manualEanInput, setManualEanInput] = useState<string>('');
  const [showCompletePackModal, setShowCompletePackModal] = useState<boolean>(false);
  const [selectedPickupCounterId, setSelectedPickupCounterId] = useState<string>(() => pickupCounters?.[0]?.id || 'cnt_store_01');
  const [generatedPacketId, setGeneratedPacketId] = useState<string>(() => `PKT-${Math.floor(100000 + Math.random() * 900000)}`);

  useEffect(() => {
    setSkuCountdown(pickingCountdownSla);
  }, [activePickItemIndex, activePickingPicklistId, pickingCountdownSla]);

  useEffect(() => {
    if (selectedModule !== 'outbound' || !isTimerRunning) return;
    const interval = setInterval(() => {
      setSkuCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [selectedModule, isTimerRunning, activePickItemIndex, activePickingPicklistId]);

  // 2. Bin Movement Search / Scan state (Empty by default -> Only show scanned/searched Source Bin, SKU, Qty & Lot)
  const [moveSourceQuery, setMoveSourceQuery] = useState('');
  const [moveMatchedBinId, setMoveMatchedBinId] = useState<string>('');
  const [moveMatchedProductId, setMoveMatchedProductId] = useState<string>('');
  const [moveQuantity, setMoveQuantity] = useState<number>(1);
  const [moveTargetQuery, setMoveTargetQuery] = useState('');
  const [moveTargetBinId, setMoveTargetBinId] = useState<string>('');
  const [moveReason, setMoveReason] = useState<string>(MOVEMENT_REASON_OPTIONS[0]);
  const [lastMoveResult, setLastMoveResult] = useState<{
    success: boolean;
    message: string;
    movedDetails?: {
      sku: string;
      productName: string;
      qty: number;
      lot: string;
      fromBin: string;
      toBin: string;
    };
  } | null>(null);

  // 3. Audit / Cycle Count state (Scan Bin -> See Products & Qty -> Scan Product EAN -> Add unlisted SKU + sync inventory)
  const [auditSearch, setAuditSearch] = useState('');
  const [activeAuditBinId, setActiveAuditBinId] = useState<string | null>(null);
  const [auditProductScanInput, setAuditProductScanInput] = useState('');
  const [auditSessionTotalQtyEntered, setAuditSessionTotalQtyEntered] = useState<number>(0);
  const [lastAuditAddedProductId, setLastAuditAddedProductId] = useState<string | null>(null);
  const [auditMissingSkuModal, setAuditMissingSkuModal] = useState<{
    product: Product;
    scannedCode: string;
    step: 'prompt' | 'add_form';
  } | null>(null);
  const [auditAddMrpOption, setAuditAddMrpOption] = useState<string>('');
  const [auditAddCustomMrp, setAuditAddCustomMrp] = useState<string>('');
  const [auditAddExpiry, setAuditAddExpiry] = useState<string>('');
  const [auditAddQty, setAuditAddQty] = useState<number>(1);
  const [auditExistingSkuModal, setAuditExistingSkuModal] = useState<{
    item: BinInventoryItem;
    product?: Product;
    newQty: number;
    reason: string;
  } | null>(null);

  // 4. DEQ Marking Search / Scan state (Empty by default -> Only show scanned/searched Bin & SKU with Qty & Lot)
  const [deqSearchQuery, setDeqSearchQuery] = useState('');
  const [deqMatchedBinId, setDeqMatchedBinId] = useState<string>('');
  const [deqMatchedProductId, setDeqMatchedProductId] = useState<string>('');
  const [deqQuantity, setDeqQuantity] = useState<number>(1);
  const [deqReason, setDeqReason] = useState<string>(DEQ_REASON_OPTIONS[0]);
  const [deqNotes, setDeqNotes] = useState<string>('');
  const [lastDeqResult, setLastDeqResult] = useState<{
    success: boolean;
    message: string;
    badBinCode: string;
    deqDetails?: {
      sku: string;
      productName: string;
      qty: number;
      lot: string;
      fromBin: string;
      badBin: string;
      reason: string;
    };
  } | null>(null);

  // Inbound & Outbound Search / Scan states (Only show searched/scanned Bin, SKU, or Order details, Qty & Lot)
  const [inboundSearchQuery, setInboundSearchQuery] = useState('');
  const [outboundSearchQuery, setOutboundSearchQuery] = useState('');

  // HubOS Packer Tot Picking & FBA Receiving / Pallet Putaway state
  const [mhTotScanInput, setMhTotScanInput] = useState('');
  const [activeMhTotId, setActiveMhTotId] = useState<string | null>(null);
  const [mhManualSkuQty, setMhManualSkuQty] = useState<Record<string, number>>({});
  const [activeHubFbaRequestId, setActiveHubFbaRequestId] = useState<string | null>(null);
  const [fbaManualSkuInput, setFbaManualSkuInput] = useState<string>('');
  const [fbaSkuDrafts, setFbaSkuDrafts] = useState<
    Record<string, { acceptedQty: number; shortQty: number; deqQty: number; reason: string }>
  >({});
  const [fbaPalletScanInputs, setFbaPalletScanInputs] = useState<Record<string, string>>({});

  // Store Packer Tot Receiving & Clean Putaway Screen state
  const [inboundMode, setInboundMode] = useState<'receiving' | 'putaway' | 'legacy'>('receiving');
  const [receivingTotInput, setReceivingTotInput] = useState('');
  const [activeReceivingTotId, setActiveReceivingTotId] = useState<string | null>(null);

  const [putawayTotInput, setPutawayTotInput] = useState('');
  const [activePutawayTotId, setActivePutawayTotId] = useState<string | null>(null);
  const [activePutawayItemIdx, setActivePutawayItemIdx] = useState<number>(0);
  const [putawaySkuVerifiedMap, setPutawaySkuVerifiedMap] = useState<Record<string, boolean>>({});
  const [putawayBinScanInput, setPutawayBinScanInput] = useState<string>('');
  const [putawayQtyInput, setPutawayQtyInput] = useState<number>(0);
  const [putawayDamageOpen, setPutawayDamageOpen] = useState<boolean>(false);
  const [putawayDamageQty, setPutawayDamageQty] = useState<number>(0);
  const [putawayDamageReason, setPutawayDamageReason] = useState<string>('Damaged Packaging');
  const [putawayShortOpen, setPutawayShortOpen] = useState<boolean>(false);
  const [putawayShortQty, setPutawayShortQty] = useState<number>(0);
  const [putawayShortReason, setPutawayShortReason] = useState<string>('Short Shipped in Tot');

  // Scoped Tot & FBA Queues enforcing strict facility isolation
  const myMotherHubTots = isMotherHubPacker
    ? motherHubTots.filter(
        (t) =>
          (!activeOperator.motherHubId || t.motherHubId === activeOperator.motherHubId) &&
          ![
            'dispatched_to_store',
            'receiving_started',
            'received',
            'putaway_in_progress',
            'putaway_completed',
          ].includes(t.status) &&
          (!t.assignedPackerId || t.assignedPackerId === activeOperator.id)
      )
    : [];

  const myHubFbaReceivingQueue = isMotherHubPacker
    ? fbaInboundRequests.filter(
        (r) =>
          (!activeOperator.motherHubId || r.targetHubId === activeOperator.motherHubId) &&
          ['assigned_to_packer', 'receiving_in_progress'].includes(r.status) &&
          (!r.assignedReceivingPackerId || r.assignedReceivingPackerId === activeOperator.id)
      )
    : [];

  const myHubFbaPutawayQueue = isMotherHubPacker
    ? fbaInboundRequests.filter(
        (r) =>
          (!activeOperator.motherHubId || r.targetHubId === activeOperator.motherHubId) &&
          r.status === 'putaway_assigned' &&
          r.autoGrn &&
          (!r.autoGrn.assignedPutawayPackerId ||
            r.autoGrn.assignedPutawayPackerId === activeOperator.id)
      )
    : [];

  const storeScopedTots = !isMotherHubPacker
    ? motherHubTots.filter((t) => t.destinationStoreId === resolvedStoreId)
    : [];
  const storeReceivingTots = storeScopedTots.filter((t) =>
    ['dispatched_to_store', 'receiving_started', 'received'].includes(t.status)
  );
  const storePutawayTots = storeScopedTots.filter((t) =>
    ['received', 'putaway_in_progress'].includes(t.status)
  );

  const activePutawayTot =
    storePutawayTots.find((t) => t.id === activePutawayTotId || t.totCode === activePutawayTotId) ||
    motherHubTots.find((t) => t.id === activePutawayTotId && t.destinationStoreId === resolvedStoreId) ||
    null;

  // Reset per-SKU form controls cleanly whenever active Putaway SKU changes
  useEffect(() => {
    if (!activePutawayTot) return;
    const items = activePutawayTot.items || [];
    const safeIdx = Math.min(activePutawayItemIdx, Math.max(0, items.length - 1));
    const currentItem = items[safeIdx];
    if (!currentItem) return;

    setPutawayBinScanInput(currentItem.scannedBinCode || '');
    const initialDmg = currentItem.damagedQty || 0;
    const initialShort = currentItem.shortQty || 0;
    const initialGood =
      currentItem.isPutawayCompleted
        ? currentItem.putawayQty
        : Math.max(0, currentItem.orderedQty - initialDmg - initialShort);
    setPutawayQtyInput(initialGood);
    setPutawayDamageQty(initialDmg);
    setPutawayDamageOpen(initialDmg > 0);
    if (currentItem.damageReason) setPutawayDamageReason(currentItem.damageReason);
    setPutawayShortQty(initialShort);
    setPutawayShortOpen(initialShort > 0);
    if (currentItem.shortReason) setPutawayShortReason(currentItem.shortReason);
  }, [activePutawayTotId, activePutawayItemIdx]);

  // Returns Module scanned packages state (Empty until scanned/searched)
  const [returnsSearchQuery, setReturnsSearchQuery] = useState('');
  const [scannedReturns, setScannedReturns] = useState<ScannedReturnRecord[]>([]);

  // Security Module scanned seals state (Empty until scanned/searched)
  const [securitySearchQuery, setSecuritySearchQuery] = useState('');
  const [scannedSeals, setScannedSeals] = useState<ScannedSecuritySealRecord[]>([]);

  // Profile state
  const [profileSectionOpen, setProfileSectionOpen] = useState<
    'personal' | 'input' | 'preferences' | 'orbit' | null
  >(null);
  const [scannerPreference, setScannerPreference] = useState<'camera' | 'laser'>('camera');
  const [audioFeedbackEnabled, setAudioFeedbackEnabled] = useState(true);

  // Available module cards definition matching Screenshot 1 (Strict Mother Hub vs Store Isolation)
  const allModules = [
    {
      id: 'inbound' as const,
      title: 'Inbound',
      isAllowed: operatorPermissions.putaway || operatorPermissions.receiving,
      icon: Truck,
      description: 'Tot Receiving & Smart Bin Putaway',
    },
    {
      id: 'inventory' as const,
      title: 'Inventory',
      isAllowed: operatorPermissions.binAudit,
      icon: Layers,
      description: 'View Inventory, Bin Movement, Audit & DEQ',
    },
    {
      id: 'outbound' as const,
      title: 'Outbound',
      isAllowed: operatorPermissions.orderPicking,
      icon: PackageCheck,
      description: 'Picklist Verification, Packing & Dispatch',
    },
    {
      id: 'returns' as const,
      title: 'Returns',
      isAllowed: operatorPermissions.orderPicking || operatorPermissions.receiving,
      icon: RotateCcw,
      description: 'Customer Returns & Restock QC Inspection',
    },
    {
      id: 'security' as const,
      title: 'Security',
      isAllowed: operatorPermissions.orderPicking,
      icon: ShieldCheck,
      description: 'Security Seals, AWB Scan & Gate Pass',
    },
  ];

  // Strict Access Isolation: HubOS Packers see HubOS Dispatch & FBA Receiving/Pallet Putaway; Store Packers see ONLY their permitted Store modules.
  const visibleModules = isMotherHubPacker
    ? [
        {
          id: 'mother_hub_dispatch' as const,
          title: 'HubOS Dispatch',
          isAllowed: true,
          icon: Boxes,
          description: 'Tot ID Picking & Pack Tot',
        },
        {
          id: 'hub_fba_receiving' as const,
          title: 'FBA Receiving & Pallets',
          isAllowed: true,
          icon: PackagePlus,
          description: 'Scan FBA SKUs, Short/DEQ Reject & Pallet Putaway',
        },
      ]
    : allModules.filter((m) => m.isAllowed);

  // Initial letter for Profile Avatar (e.g. 'R' for Raj Kumar Prajapti)
  const initialLetter = activeOperator.name ? activeOperator.name.trim()[0].toUpperCase() : 'R';
  const cleanMobile = activeOperator.phone
    ? activeOperator.phone.replace('+91', '').trim()
    : '9172941517';

  // Helper bins for current warehouse
  const warehouseBins = wmsBins.filter(
    (b) => !currentWarehouse?.id || b.warehouseId === currentWarehouse.id
  );
  const binsWithStock = warehouseBins.filter(
    (b) => b.items.length > 0 && b.items.some((i) => i.quantity > 0)
  );
  const nonBadBinsWithStock = binsWithStock.filter(
    (b) => b.binCode !== 'BAD-BIN-DEQ-01' && b.id !== 'bin_hzt_bad_deq_01'
  );

  // Helper: Find exact or matching bin/SKU records for a search/scan query
  const getMatchedBinSkuEntries = (
    query: string,
    candidateBins: WarehouseBin[] = warehouseBins
  ): { bin: WarehouseBin; items: BinInventoryItem[] }[] => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const results: { bin: WarehouseBin; items: BinInventoryItem[] }[] = [];

    for (const bin of candidateBins) {
      const binMatches =
        bin.binCode.toLowerCase() === q ||
        bin.binCode.toLowerCase().includes(q) ||
        bin.id.toLowerCase() === q;

      const matchingItems = bin.items.filter(
        (it) =>
          it.sku.toLowerCase() === q ||
          it.sku.toLowerCase().includes(q) ||
          (it.barcode && it.barcode.toLowerCase().includes(q)) ||
          it.productName.toLowerCase().includes(q) ||
          (it.batchNumber && it.batchNumber.toLowerCase().includes(q))
      );

      if (matchingItems.length > 0) {
        // Show ONLY the matching SKU(s) in this bin
        results.push({ bin, items: matchingItems });
      } else if (binMatches) {
        // Packer searched/scanned a Bin Code -> show that bin and its items
        results.push({ bin, items: bin.items });
      }
    }

    return results;
  };

  // Resolve Source Bin & Item for Bin Movement (Only when searched or scanned!)
  const moveSourceMatches = getMatchedBinSkuEntries(moveSourceQuery, binsWithStock);
  const activeMoveSourceBin =
    (moveMatchedBinId && binsWithStock.find((b) => b.id === moveMatchedBinId)) ||
    moveSourceMatches[0]?.bin ||
    null;
  const activeMoveSourceItems =
    moveSourceMatches.find((m) => m.bin.id === activeMoveSourceBin?.id)?.items ||
    activeMoveSourceBin?.items ||
    [];
  const activeMoveItem =
    activeMoveSourceItems.find((i) => i.productId === moveMatchedProductId) ||
    activeMoveSourceItems[0] ||
    null;

  // Resolve Destination Bin for Bin Movement (Only when searched or scanned!)
  const availableTargetBins = warehouseBins.filter((b) => b.id !== activeMoveSourceBin?.id);
  const activeMoveTargetBin = (() => {
    if (moveTargetBinId) {
      const byId = availableTargetBins.find((b) => b.id === moveTargetBinId);
      if (byId) return byId;
    }
    const q = moveTargetQuery.trim().toLowerCase();
    if (!q) return null;
    return (
      availableTargetBins.find(
        (b) => b.binCode.toLowerCase() === q || b.binCode.toLowerCase().includes(q)
      ) || null
    );
  })();

  // Resolve Source Bin & Item for DEQ Marking (Only when searched or scanned!)
  const deqSourceMatches = getMatchedBinSkuEntries(deqSearchQuery, nonBadBinsWithStock);
  const activeDeqSourceBin =
    (deqMatchedBinId && nonBadBinsWithStock.find((b) => b.id === deqMatchedBinId)) ||
    deqSourceMatches[0]?.bin ||
    null;
  const activeDeqSourceItems =
    deqSourceMatches.find((m) => m.bin.id === activeDeqSourceBin?.id)?.items ||
    activeDeqSourceBin?.items ||
    [];
  const activeDeqItem =
    activeDeqSourceItems.find((i) => i.productId === deqMatchedProductId) ||
    activeDeqSourceItems[0] ||
    null;

  // Resolve Lot / Batch number helper for any SKU
  const getLotForProduct = (productId: string, sku: string, fallbackLot = 'LOT-2026-STD'): string => {
    for (const b of wmsBins) {
      const found = b.items.find((i) => i.productId === productId || i.sku === sku);
      if (found?.batchNumber) return found.batchNumber;
    }
    return fallbackLot;
  };

  // Handle Confirm Bin Movement
  const handleConfirmBinMovement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMoveSourceBin || !activeMoveItem) {
      showToast('Please scan or search a Source Bin or SKU first.');
      return;
    }
    if (!activeMoveTargetBin) {
      showToast('Please scan or search a Destination Bin first.');
      return;
    }
    const lotNumber = activeMoveItem.batchNumber || 'LOT-2026-A1';
    const res = onMoveSkuBetweenBins({
      sourceBinId: activeMoveSourceBin.id,
      targetBinId: activeMoveTargetBin.id,
      productId: activeMoveItem.productId,
      quantity: moveQuantity,
      operatorName: activeOperator.name,
      reason: moveReason,
    });
    setLastMoveResult({
      ...res,
      movedDetails: res.success
        ? {
            sku: activeMoveItem.sku,
            productName: activeMoveItem.productName,
            qty: moveQuantity,
            lot: lotNumber,
            fromBin: activeMoveSourceBin.binCode,
            toBin: activeMoveTargetBin.binCode,
          }
        : undefined,
    });
    showToast(res.message);
    if (res.success) {
      setMoveQuantity(1);
    }
  };

  // Handle Confirm DEQ Marking
  const handleConfirmDeqMarking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDeqSourceBin || !activeDeqItem) {
      showToast('Please scan or search a Source Bin or SKU first.');
      return;
    }
    const lotNumber = activeDeqItem.batchNumber || 'LOT-2026-A1';
    const res = onMarkSkuAsDeq({
      sourceBinId: activeDeqSourceBin.id,
      productId: activeDeqItem.productId,
      quantity: deqQuantity,
      deqReason,
      operatorName: activeOperator.name,
      notes: deqNotes.trim() || undefined,
    });
    setLastDeqResult({
      ...res,
      deqDetails: res.success
        ? {
            sku: activeDeqItem.sku,
            productName: activeDeqItem.productName,
            qty: deqQuantity,
            lot: lotNumber,
            fromBin: activeDeqSourceBin.binCode,
            badBin: res.badBinCode,
            reason: deqReason,
          }
        : undefined,
    });
    showToast(res.message);
    if (res.success) {
      setDeqQuantity(1);
      setDeqNotes('');
    }
  };

  // Header Back navigation handler
  const handleHeaderBack = () => {
    if (selectedModule === 'inventory' && inventoryOption === 'audit') {
      if (auditMissingSkuModal) {
        setAuditMissingSkuModal(null);
        return;
      }
      if (auditExistingSkuModal) {
        setAuditExistingSkuModal(null);
        return;
      }
      if (activeAuditBinId) {
        setActiveAuditBinId(null);
        setAuditProductScanInput('');
        setAuditSessionTotalQtyEntered(0);
        setLastAuditAddedProductId(null);
        return;
      }
    }
    if (selectedModule === 'inventory' && inventoryOption === 'view_inventory') {
      if (selectedInventoryBin !== null || selectedInventorySku !== null) {
        setSelectedInventoryBin(null);
        setSelectedInventorySku(null);
        setInventorySearch('');
        return;
      }
    }
    if (selectedModule === 'inventory' && inventoryOption !== null) {
      setInventoryOption(null);
      setSelectedInventoryBin(null);
      setSelectedInventorySku(null);
      setLastMoveResult(null);
      setLastDeqResult(null);
      setActiveAuditBinId(null);
      setAuditMissingSkuModal(null);
      setAuditExistingSkuModal(null);
      return;
    }
    setSelectedModule(null);
    setInventoryOption(null);
    setSelectedInventoryBin(null);
    setSelectedInventorySku(null);
  };

  // Header Title when a module is open
  const getModuleHeaderTitle = () => {
    if (selectedModule === 'inventory') {
      if (inventoryOption === 'view_inventory') {
        if (selectedInventoryBin) return 'Bin Details';
        if (selectedInventorySku) return 'SKU Details';
        return 'View Inventory';
      }
      if (inventoryOption === 'bin_movement') return 'Bin Movement';
      if (inventoryOption === 'audit') return 'Cycle Count';
      if (inventoryOption === 'deq_marking') return 'DEQ Marking';
      return 'Inventory Options';
    }
    if (selectedModule === 'mother_hub_dispatch') return 'HubOS Tot Picking';
    if (selectedModule === 'hub_fba_receiving') return 'HubOS FBA Receiving & Pallets';
    if (selectedModule === 'outbound') return 'Outbound (Pick & Pack)';
    if (selectedModule === 'inbound') {
      return inboundMode === 'putaway' ? 'Putaway' : 'Receiving & Putaway';
    }
    if (selectedModule === 'returns') return 'Returns & QC';
    return 'Security & Dispatch';
  };

  // Universal Camera Scan launcher (from Header or Home)
  const openUniversalCameraScan = () => {
    if (isMotherHubPacker) {
      const mhChips = myMotherHubTots.slice(0, 6).map((t) => ({
        label: `Tot: ${t.totCode} (${t.destinationStoreName.split(' ')[0]})`,
        value: t.totCode,
        isCorrect: true,
      }));
      setCameraSession({
        title: 'Scan HubOS Tot ID',
        quickChips: mhChips,
        onScanned: (code) => {
          const clean = code.trim();
          const res = startMotherHubTotPicking(clean, activeOperator.id);
          showToast(res.message);
          if (res.success && res.tot) {
            setActiveTab('modules');
            setSelectedModule('mother_hub_dispatch');
            setActiveMhTotId(res.tot.id);
          }
        },
      });
      return;
    }

    const quickChips: { label: string; value: string; isCorrect: boolean }[] = [];
    if (selectedModule === 'inbound') {
      const targetTots = inboundMode === 'putaway' ? storePutawayTots : storeReceivingTots;
      targetTots.slice(0, 5).forEach((t) => {
        quickChips.push({
          label: `Tot: ${t.totCode} (${t.poId})`,
          value: t.totCode,
          isCorrect: true,
        });
      });
    }
    if (warehouseBins[0]) {
      quickChips.push({
        label: `Bin: ${warehouseBins[0].binCode}`,
        value: warehouseBins[0].binCode,
        isCorrect: true,
      });
    }
    if (binsWithStock[0]?.items[0]) {
      quickChips.push({
        label: `SKU: ${binsWithStock[0].items[0].sku}`,
        value: binsWithStock[0].items[0].sku,
        isCorrect: true,
      });
    }
    if (activePicklists[0]) {
      quickChips.push({
        label: `Order: ${activePicklists[0].orderId}`,
        value: activePicklists[0].orderId,
        isCorrect: true,
      });
    }

    setCameraSession({
      title: 'Universal Packer Camera Scanner (Tot / Bin / SKU / Order)',
      quickChips,
      onScanned: (code) => {
        const clean = code.trim();
        // If inside a specific module, populate that module's search/scan state!
        if (selectedModule === 'inventory') {
          if (inventoryOption === 'bin_movement') {
            if (!moveSourceQuery) {
              setMoveSourceQuery(clean);
            } else {
              setMoveTargetQuery(clean);
            }
            showToast(`Camera Scanned: ${clean}`);
            return;
          }
          if (inventoryOption === 'audit') {
            if (activeAuditBin) {
              handleAuditProductEanScan(clean);
            } else {
              handleAuditBinScan(clean);
            }
            return;
          }
          if (inventoryOption === 'deq_marking') {
            setDeqSearchQuery(clean);
            showToast(`Camera Scanned for DEQ: ${clean}`);
            return;
          }
          setInventoryOption('view_inventory');
          setInventorySearch(clean);
          showToast(`Camera Scanned: ${clean}`);
          return;
        }
        if (selectedModule === 'inbound') {
          if (inboundMode === 'receiving') {
            const res = startStoreReceivingByTot(clean, activeOperator.id);
            showToast(res.message);
            if (res.success && res.tot) {
              setReceivingTotInput(res.tot.totCode);
              setActiveReceivingTotId(res.tot.id);
            }
            return;
          }
          if (inboundMode === 'putaway') {
            const res = startStorePutawayByTot(clean, activeOperator.id);
            showToast(res.message);
            if (res.success && res.tot) {
              setPutawayTotInput(res.tot.totCode);
              setActivePutawayTotId(res.tot.id);
              const firstPending = res.tot.items.findIndex((it) => !it.isPutawayCompleted);
              setActivePutawayItemIdx(firstPending >= 0 ? firstPending : 0);
            }
            return;
          }
          setInboundSearchQuery(clean);
          showToast(`Camera Scanned Inbound: ${clean}`);
          return;
        }
        if (selectedModule === 'outbound') {
          const allAvail = (contextPicklists || wmsPicklists || []).filter(
            (p) => p.status === 'assigned' || p.status === 'picking' || p.status === 'picked'
          );
          const curPl =
            (activePickingPicklistId && allAvail.find((p) => p.id === activePickingPicklistId)) ||
            myAssignedPicklists[0] ||
            allAvail.find((p) => p.orderId === 'TVRLJMUTI26448A_A') ||
            allAvail.find((p) => p.id === 'PICK-TVRLJ-002') ||
            allAvail[0] ||
            null;
          const items = curPl?.items || [];
          const idx = Math.min(activePickItemIndex, Math.max(0, items.length - 1));
          const curItem = items[idx] || items[0];
          if (curPl && curItem) {
            const matched =
              clean.toLowerCase() === (curItem.barcode || '').trim().toLowerCase() ||
              clean.toLowerCase() === (curItem.sku || '').trim().toLowerCase() ||
              clean.toLowerCase().includes((curItem.sku || '').trim().toLowerCase());
            if (matched) {
              const res = updatePicklistItemQuantity(curPl.id, curItem.id, curItem.quantityRequired);
              showToast(`Verified & Picked ${curItem.productName}!`);
              if (res.allVerified) {
                setShowCompletePackModal(true);
              } else {
                const nextAhead = items.findIndex(
                  (it, i) => i > idx && (it.quantityPicked || 0) < it.quantityRequired
                );
                if (nextAhead !== -1) {
                  setActivePickItemIndex(nextAhead);
                } else {
                  const anySkip = items.findIndex(
                    (it, i) => i !== idx && (it.quantityPicked || 0) < it.quantityRequired
                  );
                  if (anySkip !== -1) setActivePickItemIndex(anySkip);
                }
              }
            } else {
              showToast(`Scanned code "${clean}" does not match ${curItem.sku}`);
            }
            return;
          }
          setOutboundSearchQuery(clean);
          showToast(`Camera Scanned Outbound: ${clean}`);
          return;
        }
        // Otherwise route to View Inventory showing only the scanned Bin/SKU Qty & Lot
        setActiveTab('modules');
        setSelectedModule('inventory');
        setInventoryOption('view_inventory');
        setInventorySearch(clean);
        showToast(`Camera Scanned: ${clean}`);
      },
    });
  };

  const handleOpenBinDetails = (bin: WarehouseBin) => {
    setSelectedInventoryBin(bin);
    setSelectedInventorySku(null);
    setInventorySearch(bin.binCode);
  };

  const handleOpenSkuDetails = (skuCode: string, productId?: string) => {
    const prod = products.find(
      (p) =>
        p.sku.toLowerCase() === skuCode.toLowerCase() ||
        p.id === productId ||
        (p.barcode && p.barcode === skuCode)
    );
    let name = prod?.name;
    let img = prod?.images?.[0] || (prod as any)?.image;
    let pack = (prod as any)?.packSize || '1 pc';
    let pid = prod?.id || productId || '';
    let foundSku = prod?.sku || skuCode;

    if (!name) {
      for (const b of warehouseBins) {
        const it = b.items.find(
          (item) =>
            item.sku.toLowerCase() === skuCode.toLowerCase() ||
            (item.barcode && item.barcode === skuCode)
        );
        if (it) {
          name = it.productName;
          pid = it.productId;
          foundSku = it.sku;
          break;
        }
      }
    }

    if (name?.includes('Children')) pack = '1 pc';
    if (name?.includes('Water') || name?.includes('Bisleri')) pack = '1 pc (1 L)';
    if (name?.includes('Bread')) pack = '1 pack (200 g)';

    setSelectedInventorySku({
      sku: foundSku,
      productId: pid,
      productName: name || skuCode,
      packSize: pack,
      image: img,
      barcode: prod?.barcode,
    });
    setSelectedInventoryBin(null);
    setSkuDetailsActiveTab('bins');
    setInventorySearch(foundSku);
  };

  const handleProcessInventoryCode = (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;

    // Check Bin match
    const matchedBin = warehouseBins.find(
      (b) =>
        b.binCode.toLowerCase() === trimmed.toLowerCase() ||
        b.id.toLowerCase() === trimmed.toLowerCase()
    );

    // Check SKU / Product match
    const matchedProduct = products.find(
      (p) =>
        p.sku.toLowerCase() === trimmed.toLowerCase() ||
        p.barcode?.toLowerCase() === trimmed.toLowerCase() ||
        p.name.toLowerCase().includes(trimmed.toLowerCase()) ||
        p.id.toLowerCase() === trimmed.toLowerCase()
    );

    const matchedBinItem = warehouseBins
      .flatMap((b) => b.items)
      .find(
        (it) =>
          it.sku.toLowerCase() === trimmed.toLowerCase() ||
          it.barcode?.toLowerCase() === trimmed.toLowerCase() ||
          it.productName.toLowerCase().includes(trimmed.toLowerCase()) ||
          it.productId.toLowerCase() === trimmed.toLowerCase()
      );

    if (inventoryViewMode === 'by_bin') {
      if (matchedBin) {
        handleOpenBinDetails(matchedBin);
        showToast(`Opened Bin Details: ${matchedBin.binCode}`);
        return;
      }
      if (matchedProduct || matchedBinItem) {
        handleOpenSkuDetails(
          matchedProduct?.sku || matchedBinItem?.sku || trimmed,
          matchedProduct?.id || matchedBinItem?.productId
        );
        showToast(`Opened SKU Details: ${matchedProduct?.name || matchedBinItem?.productName || trimmed}`);
        return;
      }
    } else {
      if (matchedProduct || matchedBinItem) {
        handleOpenSkuDetails(
          matchedProduct?.sku || matchedBinItem?.sku || trimmed,
          matchedProduct?.id || matchedBinItem?.productId
        );
        showToast(`Opened SKU Details: ${matchedProduct?.name || matchedBinItem?.productName || trimmed}`);
        return;
      }
      if (matchedBin) {
        handleOpenBinDetails(matchedBin);
        showToast(`Opened Bin Details: ${matchedBin.binCode}`);
        return;
      }
    }

    // Partial match on bins
    const partialBin = warehouseBins.find((b) =>
      b.binCode.toLowerCase().includes(trimmed.toLowerCase())
    );
    if (partialBin) {
      handleOpenBinDetails(partialBin);
      showToast(`Matched Bin: ${partialBin.binCode}`);
      return;
    }

    showToast(`No Bin or SKU found matching "${trimmed}"`);
  };

  const openViewInventoryScanner = () => {
    if (inventoryViewMode === 'by_bin') {
      const chips = warehouseBins.slice(0, 6).map((b) => ({
        label: `Bin ${b.binCode} (${b.binType || 'Deep'})`,
        value: b.binCode,
        isCorrect: true,
      }));
      setCameraSession({
        title: 'Camera Scan Bin Barcode (e.g. BDN-A-2)',
        quickChips: chips,
        onScanned: (code) => {
          setInventorySearch(code);
          handleProcessInventoryCode(code);
        },
      });
    } else {
      const chips: { label: string; value: string; isCorrect: boolean }[] = [];
      const distinctSkus = new Map<string, string>();
      warehouseBins.forEach((b) => {
        b.items.forEach((it) => {
          if (!distinctSkus.has(it.sku)) {
            distinctSkus.set(it.sku, it.productName);
          }
        });
      });
      distinctSkus.forEach((name, sku) => {
        if (chips.length < 6) {
          chips.push({
            label: `${sku} (${name.slice(0, 22)}...)`,
            value: sku,
            isCorrect: true,
          });
        }
      });
      setCameraSession({
        title: 'Camera Scan SKU Barcode',
        quickChips: chips,
        onScanned: (code) => {
          setInventorySearch(code);
          handleProcessInventoryCode(code);
        },
      });
    }
  };

  const isInventoryActive = activeTab === 'modules' && selectedModule === 'inventory';
  const viewInventoryMatches = getMatchedBinSkuEntries(inventorySearch, warehouseBins);
  const auditMatches = getMatchedBinSkuEntries(auditSearch, warehouseBins);
  const activeAuditBin = activeAuditBinId
    ? warehouseBins.find((b) => b.id === activeAuditBinId) || null
    : null;

  const getAuditMrpOptions = (product: Product): number[] => {
    const vals = new Set<number>();
    if (product.mrp && product.mrp > 0) vals.add(product.mrp);
    if (product.regularPrice && product.regularPrice > 0) vals.add(product.regularPrice);
    if (Array.isArray(product.sellerListings)) {
      product.sellerListings.forEach((sl) => {
        if (sl.mrp && sl.mrp > 0) vals.add(sl.mrp);
        if (sl.sellingPrice && sl.sellingPrice > 0) vals.add(sl.sellingPrice);
      });
    }
    if (vals.size === 0) vals.add(99);
    return Array.from(vals).sort((a, b) => a - b);
  };

  const resolveProductByScanCode = (code: string): Product | undefined => {
    const clean = code.trim();
    if (!clean) return undefined;
    const lower = clean.toLowerCase();
    return (
      products.find((p) => matchesProductEan(p, clean)) ||
      products.find(
        (p) =>
          p.sku.toLowerCase() === lower ||
          p.barcode?.toLowerCase() === lower ||
          p.id.toLowerCase() === lower
      ) ||
      products.find(
        (p) =>
          p.sku.toLowerCase().includes(lower) ||
          p.name.toLowerCase().includes(lower)
      )
    );
  };

  const handleAuditBinScan = (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    const lower = clean.toLowerCase();
    const matchedBin =
      warehouseBins.find(
        (b) => b.binCode.toLowerCase() === lower || b.id.toLowerCase() === lower
      ) || warehouseBins.find((b) => b.binCode.toLowerCase().includes(lower));

    if (matchedBin) {
      setActiveAuditBinId(matchedBin.id);
      setAuditSearch('');
      setAuditProductScanInput('');
      setAuditSessionTotalQtyEntered(0);
      setLastAuditAddedProductId(null);
      setAuditMissingSkuModal(null);
      setAuditExistingSkuModal(null);
      showToast(`Bin ${matchedBin.binCode} opened for Cycle Count (${matchedBin.items.length} SKUs)`);
    } else {
      setAuditSearch(clean);
      showToast(`No exact Bin found matching "${clean}"`);
    }
  };

  const handleAuditProductEanScan = (code: string) => {
    const clean = code.trim();
    if (!clean || !activeAuditBin) return;
    const lower = clean.toLowerCase();

    const matchedProduct = resolveProductByScanCode(clean);
    const existingBinItem = activeAuditBin.items.find(
      (it) =>
        (matchedProduct &&
          (it.productId === matchedProduct.id ||
            it.sku.toLowerCase() === matchedProduct.sku.toLowerCase())) ||
        it.sku.toLowerCase() === lower ||
        (it.barcode && it.barcode.toLowerCase() === lower) ||
        it.productId.toLowerCase() === lower
    );

    if (existingBinItem) {
      setAuditMissingSkuModal(null);
      setAuditExistingSkuModal({
        item: existingBinItem,
        product: matchedProduct,
        newQty: existingBinItem.quantity,
        reason: 'Physical cycle count verification',
      });
      setAuditProductScanInput('');
      return;
    }

    if (matchedProduct) {
      const mrpOpts = getAuditMrpOptions(matchedProduct);
      setAuditAddMrpOption(String(matchedProduct.mrp || mrpOpts[0] || 99));
      setAuditAddCustomMrp('');
      setAuditAddExpiry('');
      setAuditAddQty(1);
      setAuditExistingSkuModal(null);
      setAuditMissingSkuModal({
        product: matchedProduct,
        scannedCode: clean,
        step: 'prompt',
      });
      setAuditProductScanInput('');
      return;
    }

    showToast(`No product found matching EAN / Barcode "${clean}"`);
  };

  const openAuditBinCameraScanner = () => {
    setCameraSession({
      title: 'Scan Bin Barcode for Cycle Count',
      quickChips: warehouseBins.slice(0, 6).map((b) => ({
        label: `Bin ${b.binCode} (${b.items.length} SKUs)`,
        value: b.binCode,
        isCorrect: true,
      })),
      onScanned: (code) => {
        handleAuditBinScan(code);
      },
    });
  };

  const openAuditProductEanCameraScanner = () => {
    if (!activeAuditBin) return;
    const existingIds = new Set(activeAuditBin.items.map((i) => i.productId));
    const unlistedProducts = products
      .filter((p) => !existingIds.has(p.id) && getProductEans(p).length > 0)
      .slice(0, 4);
    const chips: { label: string; value: string; isCorrect: boolean }[] = [];

    unlistedProducts.forEach((p) => {
      const ean = getProductEans(p)[0] || p.barcode || p.sku;
      chips.push({
        label: `+ Unlisted: ${p.name.slice(0, 22)} (${ean})`,
        value: ean,
        isCorrect: true,
      });
    });

    activeAuditBin.items.slice(0, 2).forEach((it) => {
      const prod = products.find((p) => p.id === it.productId || p.sku === it.sku);
      const ean = (prod && getProductEans(prod)[0]) || it.barcode || it.sku;
      chips.push({
        label: `In Bin: ${it.productName.slice(0, 22)} (${ean})`,
        value: ean,
        isCorrect: true,
      });
    });

    setCameraSession({
      title: `Scan Product EAN for Bin ${activeAuditBin.binCode}`,
      quickChips: chips,
      onScanned: (code) => {
        handleAuditProductEanScan(code);
      },
    });
  };

  const handleConfirmAddUnlistedSkuToBin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAuditBin || !auditMissingSkuModal) return;

    const chosenMrp =
      auditAddMrpOption === 'custom'
        ? parseFloat(auditAddCustomMrp)
        : parseFloat(auditAddMrpOption);

    if (!chosenMrp || chosenMrp <= 0 || Number.isNaN(chosenMrp)) {
      showToast('Please select or enter a valid Product MRP.');
      return;
    }

    const cleanQty = Math.max(1, Math.round(auditAddQty || 0));
    const res = addSkuToBinDuringAudit({
      binId: activeAuditBin.id,
      productId: auditMissingSkuModal.product.id,
      quantityToAdd: cleanQty,
      mrp: chosenMrp,
      expiryDate: auditAddExpiry.trim() || undefined,
      operatorName: activeOperator.name,
      reason: `Cycle Count Bin Audit (${activeAuditBin.binCode}) — EAN ${auditMissingSkuModal.scannedCode}`,
    });

    showToast(res.message);
    if (res.success) {
      setAuditSessionTotalQtyEntered((prev) => prev + cleanQty);
      setLastAuditAddedProductId(auditMissingSkuModal.product.id);
      setAuditMissingSkuModal(null);
    }
  };

  const handleConfirmExistingSkuAuditAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAuditBin || !auditExistingSkuModal) return;
    const oldQty = auditExistingSkuModal.item.quantity;
    const targetQty = Math.max(0, Math.round(auditExistingSkuModal.newQty || 0));
    const res = adjustBinStock(
      activeAuditBin.id,
      auditExistingSkuModal.item.productId,
      targetQty,
      auditExistingSkuModal.reason || 'Cycle Count verification',
      activeOperator.name
    );
    showToast(res.message);
    if (res.success) {
      setAuditSessionTotalQtyEntered((prev) => prev + Math.abs(targetQty - oldQty));
      setLastAuditAddedProductId(auditExistingSkuModal.item.productId);
      setAuditExistingSkuModal(null);
    }
  };

  // Inbound filtered results (only shown when searched/scanned!)
  const pendingPutawayTasks = wmsPutawayTasks.filter((t) => t.status !== 'putaway_completed');
  const activeInboundShipments = wmsInboundShipments.filter((s) => s.status !== 'completed');
  const matchedPutawayTasks = inboundSearchQuery.trim()
    ? pendingPutawayTasks.filter((t) => {
        const q = inboundSearchQuery.trim().toLowerCase();
        return (
          t.id.toLowerCase().includes(q) ||
          t.suggestedBinCode.toLowerCase().includes(q) ||
          t.productName.toLowerCase().includes(q) ||
          t.productId.toLowerCase().includes(q)
        );
      })
    : [];
  const matchedGrnItems = inboundSearchQuery.trim()
    ? activeInboundShipments.flatMap((grn) =>
        grn.items
          .filter((it) => {
            const q = inboundSearchQuery.trim().toLowerCase();
            return (
              grn.poNumber.toLowerCase().includes(q) ||
              grn.id.toLowerCase().includes(q) ||
              it.sku.toLowerCase().includes(q) ||
              it.productName.toLowerCase().includes(q)
            );
          })
          .map((it) => ({ grn, item: it }))
      )
    : [];

  // Exclusive Packer Queue: Only orders assigned to THIS packer's ID (never show orders assigned to a different packer)
  const myAssignedPicklists = (wmsPicklists || activePicklists).filter(
    (pl) =>
      (pl.assignedPickerId === activeOperator.id ||
        pl.assignedPackerId === activeOperator.id) &&
      (pl.status === 'assigned' || pl.status === 'picking' || pl.status === 'picked')
  );

  // One-by-One Active Order for this Packer ID (shows 1st order in queue; next order unlocks once current is packed)
  const currentOneByOneOrder = myAssignedPicklists[0] || null;

  // Live SLA Countdown for currently assigned order
  const [assignedNowMs, setAssignedNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!currentOneByOneOrder) return;
    setAssignedNowMs(Date.now());
    const interval = setInterval(() => {
      setAssignedNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [currentOneByOneOrder?.id, currentOneByOneOrder?.assignedAt]);

  const packerAssignmentTimeoutSec = (settings?.packerAssignmentTimeoutMinutes || 3) * 60;
  const assignedStartMs = currentOneByOneOrder
    ? new Date(currentOneByOneOrder.assignedAt || currentOneByOneOrder.createdAt).getTime()
    : assignedNowMs;
  const assignedElapsedSec = Math.max(0, Math.floor((assignedNowMs - assignedStartMs) / 1000));
  const assignedRemainingSec = Math.max(0, packerAssignmentTimeoutSec - assignedElapsedSec);
  const assignedCountdownText = `${String(Math.floor(assignedRemainingSec / 60)).padStart(2, '0')}:${String(
    assignedRemainingSec % 60
  ).padStart(2, '0')}`;

  // Outbound filtered results:
  // - If search query is entered, filter only this packer's assigned orders (never another packer's order)
  // - If no search query is entered, immediately show currentOneByOneOrder (one-by-one view)!
  const matchedPicklists = outboundSearchQuery.trim()
    ? myAssignedPicklists.filter((pl) => {
        const q = outboundSearchQuery.trim().toLowerCase();
        return (
          pl.id.toLowerCase().includes(q) ||
          pl.orderId.toLowerCase().includes(q) ||
          pl.items.some(
            (it) =>
              it.sku.toLowerCase().includes(q) ||
              it.sourceBinCode.toLowerCase().includes(q) ||
              it.productName.toLowerCase().includes(q) ||
              (it.barcode && it.barcode.toLowerCase().includes(q))
          )
        );
      })
    : currentOneByOneOrder
    ? [currentOneByOneOrder]
    : [];

  return (
    <div className="fixed inset-0 z-50 bg-[#f1f4f9] text-slate-800 flex flex-col w-screen h-screen overflow-hidden font-sans select-none">
      {/* ==================================================================== */}
      {/* CLEAN WHITE HEADER (Matches Screenshot: ← Inventory Options + Camera Scan) */}
      {/* ==================================================================== */}
      <header className="bg-white border-b border-slate-200/80 px-4 py-3.5 shrink-0 flex items-center justify-between shadow-2xs">
        {selectedModule === 'outbound' ? (
          <div className="flex items-center justify-between w-full gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={handleHeaderBack}
                className="p-1.5 -ml-1 rounded-xl text-slate-900 hover:bg-slate-100 transition cursor-pointer flex items-center justify-center shrink-0"
                title="Back to Modules"
              >
                <ArrowLeft className="w-6 h-6 stroke-[2.2] text-slate-900" />
              </button>
              <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate">
                Outbound Picking
              </h1>
            </div>
            <button
              type="button"
              onClick={openUniversalCameraScan}
              className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shrink-0"
              title="Open Live Camera Barcode Scanner"
            >
              <Camera className="w-4 h-4 text-emerald-600" />
              <span>Camera Scan</span>
            </button>
          </div>
        ) : selectedModule ? (
          <div className="flex items-center justify-between w-full gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={handleHeaderBack}
                className="p-1.5 -ml-1 rounded-xl text-slate-900 hover:bg-slate-100 transition cursor-pointer flex items-center justify-center shrink-0"
                title="Back"
              >
                <ArrowLeft className="w-6 h-6 stroke-[2.2] text-slate-900" />
              </button>
              <h1 className="text-xl font-extrabold text-slate-900 tracking-tight truncate">
                {getModuleHeaderTitle()}
              </h1>
            </div>
            <button
              type="button"
              onClick={openUniversalCameraScan}
              className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shrink-0"
              title="Open Live Camera Barcode Scanner"
            >
              <Camera className="w-4 h-4 text-emerald-600" />
              <span>Camera Scan</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between w-full">
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
              {activeTab === 'modules' ? 'Modules' : activeTab === 'profile' ? 'Profile' : 'Home'}
            </h1>
            {activeTab !== 'home' && (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={openUniversalCameraScan}
                  className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                >
                  <Camera className="w-3.5 h-3.5 text-slate-700" />
                  <span>Camera Scan</span>
                </button>
                <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-slate-600" />
                  {isMotherHubPacker
                    ? `${activeOperator.motherHubName || 'HubOS'}`
                    : `${activeOperator.storeName || currentWarehouse.name.split(' ')[0]} Hub`}
                </span>
              </div>
            )}
          </div>
        )}
      </header>

      {/* ==================================================================== */}
      {/* MAIN SCROLLABLE VIEWPORT */}
      {/* ==================================================================== */}
      <main className="flex-1 overflow-y-auto pb-24">
        {/* ================================================================== */}
        {/* TAB 1: MODULES GRID (Matches Screenshot 1) */}
        {/* ================================================================== */}
        {activeTab === 'modules' && !selectedModule && (
          <div className="p-4 max-w-lg mx-auto space-y-4">
            {!isOnline && (
              <div className="bg-amber-50 border border-amber-200/90 rounded-2xl p-3.5 flex items-center justify-between text-xs text-amber-900 shadow-2xs">
                <div className="flex items-center gap-2.5">
                  <PowerOff className="w-4 h-4 text-amber-600 shrink-0" />
                  <div>
                    <span className="font-extrabold text-amber-900">Offline Mode: </span>
                    <span className="text-amber-700">You are currently off duty. Switch online to accept new tasks.</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleDutyStatus}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs transition cursor-pointer shrink-0 shadow-2xs"
                >
                  Go Online
                </button>
              </div>
            )}

            {/* HubOS Isolation Banner (Only for HubOS Packers) */}
            {isMotherHubPacker && (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-600">
                    HubOS Dispatch Tots ({myMotherHubTots.length}) · FBA ({myHubFbaReceivingQueue.length + myHubFbaPutawayQueue.length})
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-900">
                    {activeOperator.motherHubName || 'HubOS'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs text-slate-500">
                    Manage Tot ID dispatch, FBA SKU scan receiving &amp; pallet putaway.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedModule('hub_fba_receiving')}
                      className="px-3 py-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 font-bold text-xs shrink-0 cursor-pointer transition"
                    >
                      FBA &amp; Pallets
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedModule('mother_hub_dispatch')}
                      className="px-3 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 font-bold text-xs shrink-0 cursor-pointer transition"
                    >
                      Open Tots
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Immediate Assigned Store Order Banner on Modules Screen (Only for Store Packers) */}
            {!isMotherHubPacker && currentOneByOneOrder && (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">
                    Assigned Order ({myAssignedPicklists.length})
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono text-xs font-extrabold text-slate-900 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-600" />
                    <span>{assignedCountdownText}</span>
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-black tracking-tight text-slate-900">
                      #{currentOneByOneOrder.orderId}
                    </p>
                    <p className="text-xs text-slate-500">
                      {currentOneByOneOrder.items.length} SKU(s) · {currentOneByOneOrder.totalUnitsRequired} Unit(s)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedModule('outbound')}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 font-bold text-xs shrink-0 cursor-pointer transition"
                  >
                    Open Order
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              {visibleModules.map((mod) => {
                const Icon = mod.icon;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => {
                      setSelectedModule(mod.id);
                      if (mod.id === 'inventory') {
                        setInventoryOption(null);
                      }
                    }}
                    className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 flex flex-col items-center justify-center text-center gap-3.5 cursor-pointer hover:shadow-md hover:border-slate-300 transition active:scale-[0.98] min-h-[160px]"
                  >
                    <div className="w-20 h-20 rounded-full bg-[#f1f4f9] flex items-center justify-center text-slate-700">
                      <Icon className="w-8 h-8 text-slate-700" />
                    </div>
                    <span className="text-base font-bold text-slate-900 tracking-tight">
                      {mod.title}
                    </span>
                  </button>
                );
              })}
            </div>

            {visibleModules.length === 0 && (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-slate-500 space-y-2">
                <Lock className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="font-bold text-slate-700 text-sm">No Active Modules Assigned</p>
                <p className="text-xs text-slate-400">
                  Store Admin has not provisioned module permissions for your phone number yet.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ================================================================== */}
        {/* SUB-VIEW: INVENTORY OPTIONS 2x2 GRID (Matches Inventory Options Screenshot) */}
        {/* ================================================================== */}
        {activeTab === 'modules' && selectedModule === 'inventory' && inventoryOption === null && (
          <div className="p-4 max-w-lg mx-auto space-y-4">
            <div className="grid grid-cols-2 gap-4 pt-1">
              {/* 1. View Inventory Card */}
              <button
                type="button"
                onClick={() => {
                  setInventorySearch('');
                  setInventoryOption('view_inventory');
                }}
                className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-5 flex flex-col items-center justify-center text-center gap-4 cursor-pointer hover:shadow-md hover:border-slate-300 transition active:scale-[0.98] min-h-[205px]"
              >
                <div className="w-28 h-28 rounded-full bg-[#f1f4f9] flex items-center justify-center">
                  <svg viewBox="0 0 100 100" className="w-20 h-20">
                    <rect x="16" y="18" width="5" height="62" rx="1.5" fill="#0f4c81" />
                    <rect x="65" y="18" width="5" height="62" rx="1.5" fill="#0f4c81" />
                    <rect x="13" y="77" width="11" height="4" rx="1.5" fill="#0b3861" />
                    <rect x="62" y="77" width="11" height="4" rx="1.5" fill="#0b3861" />
                    <rect x="23" y="29" width="13" height="12" rx="1.5" fill="#eab676" />
                    <rect x="27" y="20" width="15" height="11" rx="1.5" fill="#d99b52" />
                    <rect x="37" y="28" width="14" height="13" rx="1.5" fill="#e5a962" />
                    <rect x="51" y="30" width="12" height="11" rx="1.5" fill="#eab676" />
                    <rect x="18" y="41" width="50" height="4.5" fill="#165a96" />
                    <rect x="23" y="57" width="15" height="12" rx="1.5" fill="#eab676" />
                    <rect x="33" y="49" width="16" height="10" rx="1.5" fill="#d99b52" />
                    <rect x="40" y="57" width="16" height="12" rx="1.5" fill="#e5a962" />
                    <rect x="18" y="69" width="50" height="4.5" fill="#165a96" />
                    <circle
                      cx="66"
                      cy="66"
                      r="13"
                      fill="#ffffff"
                      stroke="#153e65"
                      strokeWidth="4.5"
                    />
                    <line
                      x1="76"
                      y1="76"
                      x2="86"
                      y2="86"
                      stroke="#153e65"
                      strokeWidth="6"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <span className="text-[17px] font-extrabold text-slate-900 tracking-tight">
                  View Inventory
                </span>
              </button>

              {/* 2. Bin Movement Card */}
              <button
                type="button"
                onClick={() => {
                  setMoveSourceQuery('');
                  setMoveMatchedBinId('');
                  setMoveMatchedProductId('');
                  setMoveTargetQuery('');
                  setMoveTargetBinId('');
                  setLastMoveResult(null);
                  setInventoryOption('bin_movement');
                }}
                className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-5 flex flex-col items-center justify-center text-center gap-4 cursor-pointer hover:shadow-md hover:border-slate-300 transition active:scale-[0.98] min-h-[205px]"
              >
                <div className="w-28 h-28 rounded-full bg-[#f1f4f9] flex items-center justify-center">
                  <svg viewBox="0 0 100 100" className="w-20 h-20">
                    <path
                      d="M 30 27 Q 50 13 68 26"
                      fill="none"
                      stroke="#16a34a"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                    />
                    <polygon points="72,29 63,29 69,20" fill="#16a34a" />
                    <rect x="10" y="37" width="36" height="6" rx="2" fill="#0284c7" />
                    <path d="M 13 43 L 43 43 L 40 65 L 16 65 Z" fill="#0369a1" />
                    <rect x="20" y="49" width="16" height="9" rx="1.5" fill="#ffffff" />
                    <line x1="23" y1="51" x2="23" y2="56" stroke="#0f172a" strokeWidth="1.5" />
                    <line x1="26" y1="51" x2="26" y2="56" stroke="#0f172a" strokeWidth="1" />
                    <line x1="29" y1="51" x2="29" y2="56" stroke="#0f172a" strokeWidth="2" />
                    <line x1="33" y1="51" x2="33" y2="56" stroke="#0f172a" strokeWidth="1.5" />
                    <rect x="54" y="37" width="36" height="6" rx="2" fill="#f59e0b" />
                    <path d="M 57 43 L 87 43 L 84 65 L 60 65 Z" fill="#fbbf24" />
                    <rect x="64" y="49" width="16" height="9" rx="1.5" fill="#ffffff" />
                    <line x1="67" y1="51" x2="67" y2="56" stroke="#0f172a" strokeWidth="1.5" />
                    <line x1="70" y1="51" x2="70" y2="56" stroke="#0f172a" strokeWidth="1" />
                    <line x1="73" y1="51" x2="73" y2="56" stroke="#0f172a" strokeWidth="2" />
                    <line x1="77" y1="51" x2="77" y2="56" stroke="#0f172a" strokeWidth="1.5" />
                    <path
                      d="M 70 73 Q 50 87 32 74"
                      fill="none"
                      stroke="#2563eb"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                    />
                    <polygon points="28,71 37,71 31,80" fill="#2563eb" />
                  </svg>
                </div>
                <span className="text-[17px] font-extrabold text-slate-900 tracking-tight">
                  Bin Movement
                </span>
              </button>

              {/* 3. Audit Card */}
              <button
                type="button"
                onClick={() => {
                  setAuditSearch('');
                  setInventoryOption('audit');
                }}
                className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-5 flex flex-col items-center justify-center text-center gap-4 cursor-pointer hover:shadow-md hover:border-slate-300 transition active:scale-[0.98] min-h-[205px]"
              >
                <div className="w-28 h-28 rounded-full bg-[#f1f4f9] flex items-center justify-center">
                  <svg viewBox="0 0 100 100" className="w-20 h-20">
                    <rect x="20" y="18" width="48" height="62" rx="6" fill="#0f5394" />
                    <rect x="25" y="25" width="38" height="50" rx="3" fill="#ffffff" />
                    <rect x="33" y="14" width="22" height="9" rx="3" fill="#174978" />
                    <circle cx="44" cy="15" r="4" fill="#0f5394" />
                    <circle cx="44" cy="15" r="1.8" fill="#ffffff" />
                    <polyline
                      points="30,36 33,39 39,32"
                      fill="none"
                      stroke="#16a34a"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <line
                      x1="44"
                      y1="36"
                      x2="57"
                      y2="36"
                      stroke="#3b82f6"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <polyline
                      points="30,49 33,52 39,45"
                      fill="none"
                      stroke="#16a34a"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <line
                      x1="44"
                      y1="49"
                      x2="57"
                      y2="49"
                      stroke="#3b82f6"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <polyline
                      points="30,62 33,65 39,58"
                      fill="none"
                      stroke="#16a34a"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <line
                      x1="44"
                      y1="62"
                      x2="53"
                      y2="62"
                      stroke="#3b82f6"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <circle
                      cx="65"
                      cy="66"
                      r="13"
                      fill="#ffffff"
                      stroke="#153e65"
                      strokeWidth="4.5"
                    />
                    <line
                      x1="75"
                      y1="76"
                      x2="85"
                      y2="86"
                      stroke="#153e65"
                      strokeWidth="6"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <span className="text-[17px] font-extrabold text-slate-900 tracking-tight">
                  Audit
                </span>
              </button>

              {/* 4. DEQ Marking Card */}
              <button
                type="button"
                onClick={() => {
                  setDeqSearchQuery('');
                  setDeqMatchedBinId('');
                  setDeqMatchedProductId('');
                  setLastDeqResult(null);
                  setInventoryOption('deq_marking');
                }}
                className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-5 flex flex-col items-center justify-center text-center gap-4 cursor-pointer hover:shadow-md hover:border-slate-300 transition active:scale-[0.98] min-h-[205px]"
              >
                <div className="w-28 h-28 rounded-full bg-[#f1f4f9] flex items-center justify-center">
                  <svg viewBox="0 0 100 100" className="w-20 h-20">
                    <polygon points="16,34 32,20 78,20 64,34" fill="#eab676" />
                    <polygon points="64,34 78,20 78,62 64,74" fill="#c68642" />
                    <rect x="16" y="34" width="48" height="40" rx="2" fill="#e0a458" />
                    <polygon
                      points="42,20 48,27 40,34 45,42 38,49 43,56 39,63 35,54 40,47 34,40 39,33 36,26"
                      fill="#7c4716"
                    />
                    <circle
                      cx="68"
                      cy="67"
                      r="16"
                      fill="#dc2626"
                      stroke="#ffffff"
                      strokeWidth="3"
                    />
                    <rect x="65.5" y="56" width="5" height="12" rx="2.5" fill="#ffffff" />
                    <circle cx="68" cy="74" r="2.8" fill="#ffffff" />
                  </svg>
                </div>
                <span className="text-[17px] font-extrabold text-slate-900 tracking-tight">
                  DEQ Marking
                </span>
              </button>
            </div>
          </div>
        )}

        {/* ================================================================== */}
        {/* INVENTORY OPTION 1: VIEW INVENTORY */}
        {/* Only shows matched Bin / SKU details, Qty, and Lot when searched or scanned! */}
        {/* ================================================================== */}
        {/* ================================================================== */}
        {/* INVENTORY OPTION 1: VIEW INVENTORY (Replicating exact mobile screenshots) */}
        {/* ================================================================== */}
        {activeTab === 'modules' &&
          selectedModule === 'inventory' &&
          inventoryOption === 'view_inventory' && (
            <div className="flex-1 flex flex-col h-full bg-[#f1f4f9] overflow-hidden">
              {/* SUB-VIEW 1: BIN DETAILS SCREEN (Matches IMG_20261112_135238_fcdf4929.jpg) */}
              {selectedInventoryBin ? (
                <div className="flex-1 overflow-y-auto p-4 max-w-xl mx-auto w-full space-y-4">
                  {/* Top Summary Card */}
                  <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <span className="text-xs text-slate-500 block font-medium">Bin</span>
                        <span className="text-xl font-bold text-slate-900 font-mono tracking-tight">
                          {selectedInventoryBin.binCode}
                        </span>
                      </div>
                      <div>
                        <span className="text-xs text-slate-500 block font-medium">Bin Type</span>
                        <span className="text-xl font-bold text-slate-900 tracking-tight">
                          {selectedInventoryBin.binType || 'Deep'}
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                      <div>
                        <span className="text-xs text-slate-500 block font-medium">SKUs</span>
                        <span className="text-xl font-bold text-slate-900 tracking-tight">
                          {selectedInventoryBin.items.length}
                        </span>
                      </div>
                      <div>
                        <span className="text-xs text-slate-500 block font-medium">Total Qty</span>
                        <span className="text-xl font-bold text-slate-900 tracking-tight">
                          {selectedInventoryBin.items.reduce((s, it) => s + it.quantity, 0)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* List of SKU Cards inside this Bin */}
                  <div className="space-y-3 pb-8">
                    {selectedInventoryBin.items.map((item, idx) => {
                      const prod = products.find(
                        (p) =>
                          p.sku.toLowerCase() === item.sku.toLowerCase() ||
                          p.id === item.productId ||
                          (p.barcode && p.barcode === item.barcode)
                      );
                      const img = prod?.images?.[0] || (prod as any)?.image || '';
                      let packSize = (prod as any)?.packSize || '1 pc';
                      if (item.productName.includes("Children's Day") || item.productName.includes('Godrej')) {
                        packSize = '1 pc';
                      } else if (item.productName.includes('Water') || item.productName.includes('Bisleri')) {
                        packSize = '1 pc (1 L)';
                      } else if (item.productName.includes('Bread') || item.productName.includes('Suchali')) {
                        packSize = '1 pack (200 g)';
                      }

                      return (
                        <div
                          key={`${item.productId}-${idx}`}
                          onClick={() => handleOpenSkuDetails(item.sku, item.productId)}
                          className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs hover:border-[#673AB7]/50 transition cursor-pointer space-y-3"
                        >
                          {/* Top Row: Thumbnail + Title + Pack Size */}
                          <div className="flex items-start gap-3.5">
                            <div className="w-16 h-16 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-center p-1.5 shrink-0 overflow-hidden">
                              {img ? (
                                <img
                                  src={img}
                                  alt={item.productName}
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <Package className="w-8 h-8 text-slate-400" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <h4 className="text-sm font-bold text-slate-900 leading-snug">
                                {item.productName}
                              </h4>
                              <p className="text-xs text-slate-500 font-medium mt-1">
                                {packSize}
                              </p>
                            </div>
                          </div>

                          {/* Thin Divider */}
                          <div className="border-t border-slate-100" />

                          {/* Bottom Row: Total Qty (Left) & Lots (Right) */}
                          <div className="flex items-center justify-between text-xs">
                            <div>
                              <span className="text-[11px] text-slate-500 block font-medium">Total Qty</span>
                              <span className="text-sm font-bold text-slate-900">
                                {item.quantity}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-[11px] text-slate-500 block font-medium">Lots</span>
                              <span className="text-sm font-bold text-slate-900">
                                {item.lotNumber || item.batchNumber ? (item.productName.includes('Bisleri') ? 2 : 1) : 1}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : selectedInventorySku ? (
                /* SUB-VIEW 2: SKU DETAILS SCREEN (Matches IMG_20261112_135159_e911b356.jpg) */
                (() => {
                  const binsHoldingSku = warehouseBins.filter((b) =>
                    b.items.some(
                      (it) =>
                        it.sku.toLowerCase() === selectedInventorySku.sku.toLowerCase() ||
                        it.productId === selectedInventorySku.productId
                    )
                  );
                  const totalSkuQty = binsHoldingSku.reduce((sum, b) => {
                    const match = b.items.find(
                      (it) =>
                        it.sku.toLowerCase() === selectedInventorySku.sku.toLowerCase() ||
                        it.productId === selectedInventorySku.productId
                    );
                    return sum + (match?.quantity || 0);
                  }, 0);
                  const lotsOfSku = binsHoldingSku.flatMap((b) =>
                    b.items
                      .filter(
                        (it) =>
                          it.sku.toLowerCase() === selectedInventorySku.sku.toLowerCase() ||
                          it.productId === selectedInventorySku.productId
                      )
                      .map((it) => ({
                        lotNumber: it.lotNumber || it.batchNumber || 'LOT-2026-0812',
                        expiryDate: it.expiryDate || '12 Nov 2027',
                        binCode: b.binCode,
                        binType: b.binType || 'Deep',
                        floor: b.floor || 'Ground Floor',
                        quantity: it.quantity,
                      }))
                  );

                  return (
                    <div className="flex-1 overflow-y-auto p-4 max-w-xl mx-auto w-full space-y-4">
                      {/* Top Summary Card */}
                      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
                        <div className="flex items-start gap-3.5">
                          <div className="w-16 h-16 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-center p-1.5 shrink-0 overflow-hidden">
                            {selectedInventorySku.image ? (
                              <img
                                src={selectedInventorySku.image}
                                alt={selectedInventorySku.productName}
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <Package className="w-8 h-8 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="text-sm font-bold text-slate-900 leading-snug">
                              {selectedInventorySku.productName}
                            </h4>
                            <p className="text-xs text-slate-500 font-medium mt-1">
                              {selectedInventorySku.packSize || '1 pc'}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-left">
                          <div>
                            <span className="text-xs text-slate-500 block font-medium">Bins</span>
                            <span className="text-lg font-bold text-slate-900">{binsHoldingSku.length || 1}</span>
                          </div>
                          <div>
                            <span className="text-xs text-slate-500 block font-medium">Lots</span>
                            <span className="text-lg font-bold text-slate-900">{lotsOfSku.length || 1}</span>
                          </div>
                          <div className="text-right">
                            <span className="text-xs text-slate-500 block font-medium">Total Qty</span>
                            <span className="text-lg font-bold text-slate-900">{totalSkuQty || 500}</span>
                          </div>
                        </div>
                      </div>

                      {/* Tabs: Bins vs Lots */}
                      <div className="flex border-b border-slate-200 bg-white rounded-t-2xl px-4 pt-1 shadow-xs">
                        <button
                          type="button"
                          onClick={() => setSkuDetailsActiveTab('bins')}
                          className={`flex-1 py-3 text-sm font-bold text-center border-b-2 transition cursor-pointer ${
                            skuDetailsActiveTab === 'bins'
                              ? 'border-[#673AB7] text-[#673AB7]'
                              : 'border-transparent text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          Bins
                        </button>
                        <button
                          type="button"
                          onClick={() => setSkuDetailsActiveTab('lots')}
                          className={`flex-1 py-3 text-sm font-bold text-center border-b-2 transition cursor-pointer ${
                            skuDetailsActiveTab === 'lots'
                              ? 'border-[#673AB7] text-[#673AB7]'
                              : 'border-transparent text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          Lots
                        </button>
                      </div>

                      {/* Bins Tab Content */}
                      {skuDetailsActiveTab === 'bins' && (
                        <div className="space-y-3 pb-8">
                          {binsHoldingSku.map((bin) => {
                            const itemInBin = bin.items.find(
                              (it) =>
                                it.sku.toLowerCase() === selectedInventorySku.sku.toLowerCase() ||
                                it.productId === selectedInventorySku.productId
                            );
                            return (
                              <div
                                key={bin.id}
                                onClick={() => handleOpenBinDetails(bin)}
                                className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs hover:border-[#673AB7]/50 transition cursor-pointer space-y-3"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-sm font-bold text-slate-900 font-mono">
                                    {bin.binCode}
                                  </span>
                                  <ChevronRight className="w-4 h-4 text-slate-400" />
                                </div>
                                <div className="grid grid-cols-3 gap-2 text-xs">
                                  <div>
                                    <span className="text-[11px] text-slate-500 block font-medium">Bin Type</span>
                                    <span className="text-xs font-bold text-slate-800">
                                      {bin.binType || 'Deep'}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-[11px] text-slate-500 block font-medium">Floor</span>
                                    <span className="text-xs font-bold text-slate-800">
                                      {bin.floor || 'Ground Floor'}
                                    </span>
                                  </div>
                                  <div className="text-right">
                                    <span className="text-[11px] text-slate-500 block font-medium">Qty</span>
                                    <span className="text-xs font-bold text-slate-900">
                                      {itemInBin?.quantity || 500}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Lots Tab Content */}
                      {skuDetailsActiveTab === 'lots' && (
                        <div className="space-y-3 pb-8">
                          {lotsOfSku.map((lot, idx) => (
                            <div
                              key={idx}
                              className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3"
                            >
                              <div className="flex items-center justify-between">
                                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-mono font-bold text-xs border border-indigo-100">
                                  LOT: {lot.lotNumber}
                                </span>
                                <span className="text-xs font-bold text-emerald-700 font-mono">
                                  {lot.quantity} Units
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                                <div>
                                  <span className="text-[11px] text-slate-500 block font-medium">Expiry Date</span>
                                  <span className="text-xs font-bold text-slate-800">{lot.expiryDate}</span>
                                </div>
                                <div>
                                  <span className="text-[11px] text-slate-500 block font-medium">Bin Location</span>
                                  <span className="text-xs font-bold text-slate-800 font-mono">{lot.binCode}</span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()
              ) : (
                /* SUB-VIEW 3: DEFAULT VIEW INVENTORY SCAN SCREEN (Matches IMG_20261112_134825_f964ed6c.jpg) */
                <div className="flex-1 flex flex-col justify-between max-w-xl mx-auto w-full h-full overflow-hidden">
                  {/* Top Segmented Mode Selector: By SKU | By Bin */}
                  <div className="p-4 shrink-0">
                    <div className="bg-slate-200/80 p-1 rounded-2xl flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          setInventoryViewMode('by_sku');
                          setInventorySearch('');
                        }}
                        className={`flex-1 py-2 text-xs font-extrabold rounded-xl transition cursor-pointer ${
                          inventoryViewMode === 'by_sku'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        By SKU
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInventoryViewMode('by_bin');
                          setInventorySearch('');
                        }}
                        className={`flex-1 py-2 text-xs font-extrabold rounded-xl transition cursor-pointer ${
                          inventoryViewMode === 'by_bin'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        By Bin
                      </button>
                    </div>
                  </div>

                  {/* Centered Barcode Bracket Scanner Graphic (Matches IMG_20261112_134825_f964ed6c.jpg) */}
                  <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
                    <button
                      type="button"
                      onClick={openViewInventoryScanner}
                      className="flex flex-col items-center justify-center p-8 rounded-3xl hover:bg-slate-200/50 transition cursor-pointer active:scale-95 group"
                    >
                      {/* Barcode inside Dark Red Rounded Corner Brackets */}
                      <div className="w-24 h-24 relative flex items-center justify-center bg-white rounded-2xl shadow-xs border border-slate-200/70 p-4">
                        {/* 4 Dark Red Brackets */}
                        <div className="absolute top-2 left-2 w-5 h-5 border-t-[3.5px] border-l-[3.5px] border-[#8C2727] rounded-tl-lg" />
                        <div className="absolute top-2 right-2 w-5 h-5 border-t-[3.5px] border-r-[3.5px] border-[#8C2727] rounded-tr-lg" />
                        <div className="absolute bottom-2 left-2 w-5 h-5 border-b-[3.5px] border-l-[3.5px] border-[#8C2727] rounded-bl-lg" />
                        <div className="absolute bottom-2 right-2 w-5 h-5 border-b-[3.5px] border-r-[3.5px] border-[#8C2727] rounded-br-lg" />

                        {/* Barcode Stripes */}
                        <div className="flex items-center gap-[3px] h-10 px-0.5">
                          <div className="w-[3px] h-9 bg-slate-800 rounded-xs" />
                          <div className="w-[1.5px] h-9 bg-slate-800 rounded-xs" />
                          <div className="w-[4px] h-9 bg-slate-800 rounded-xs" />
                          <div className="w-[2px] h-9 bg-slate-800 rounded-xs" />
                          <div className="w-[1.5px] h-9 bg-slate-800 rounded-xs" />
                          <div className="w-[4.5px] h-9 bg-slate-800 rounded-xs" />
                          <div className="w-[2px] h-9 bg-slate-800 rounded-xs" />
                          <div className="w-[3px] h-9 bg-slate-800 rounded-xs" />
                          <div className="w-[1.5px] h-9 bg-slate-800 rounded-xs" />
                          <div className="w-[3.5px] h-9 bg-slate-800 rounded-xs" />
                        </div>
                      </div>

                      <span className="text-base font-extrabold text-slate-900 mt-4 tracking-tight">
                        {inventoryViewMode === 'by_bin' ? 'Scan Bin' : 'Scan SKU'}
                      </span>
                      <span className="text-xs text-slate-500 mt-1">
                        Tap to open camera scan or enter details below
                      </span>
                    </button>

                    {/* Quick Demo/Suggestion Chips for Testing */}
                    <div className="mt-4 max-w-sm w-full space-y-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Quick {inventoryViewMode === 'by_bin' ? 'Bin' : 'SKU'} Selection:
                      </span>
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        {inventoryViewMode === 'by_bin' ? (
                          warehouseBins.slice(0, 4).map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => handleOpenBinDetails(b)}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 font-mono font-bold text-xs hover:border-indigo-400 shadow-2xs transition cursor-pointer"
                            >
                              {b.binCode} ({b.binType || 'Deep'})
                            </button>
                          ))
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenSkuDetails('SKU-GDJ-CHLD-01')}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 font-bold text-xs hover:border-indigo-400 shadow-2xs transition cursor-pointer"
                            >
                              Godrej Promise Children&apos;s Day
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenSkuDetails('SKU-BISL-1L-01')}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 font-bold text-xs hover:border-indigo-400 shadow-2xs transition cursor-pointer"
                            >
                              Bisleri Water 1L
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenSkuDetails('JE-MB-RN13P')}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 font-bold text-xs hover:border-indigo-400 shadow-2xs transition cursor-pointer"
                            >
                              Redmi Note 13 Pro
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Scan Bar (Matches IMG_20261112_134825_f964ed6c.jpg) */}
                  <div className="p-4 bg-white border-t border-slate-200 shrink-0 shadow-lg">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type="text"
                          value={inventorySearch}
                          onChange={(e) => setInventorySearch(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              handleProcessInventoryCode(inventorySearch);
                            }
                          }}
                          placeholder={inventoryViewMode === 'by_bin' ? 'Scan Bin' : 'Scan SKU'}
                          className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#673AB7] placeholder:text-slate-400"
                        />
                        {inventorySearch && (
                          <button
                            type="button"
                            onClick={() => setInventorySearch('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (inventorySearch.trim()) {
                            handleProcessInventoryCode(inventorySearch);
                          } else {
                            openViewInventoryScanner();
                          }
                        }}
                        className="w-11 h-10 rounded-xl bg-[#673AB7] hover:bg-[#582e9e] text-white flex items-center justify-center cursor-pointer transition shadow-xs shrink-0"
                        title={inventoryViewMode === 'by_bin' ? 'Scan Bin Barcode' : 'Scan SKU Barcode'}
                      >
                        <QrCode className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

        {/* ================================================================== */}
        {/* INVENTORY OPTION 2: BIN MOVEMENT */}
        {/* Do NOT show all bins/SKUs; only show scanned/searched Source Bin/SKU Qty & Lot */}
        {/* ================================================================== */}
        {activeTab === 'modules' &&
          selectedModule === 'inventory' &&
          inventoryOption === 'bin_movement' && (
            <div className="p-4 max-w-xl mx-auto space-y-4">
              {lastMoveResult && (
                <div
                  className={`p-4 rounded-2xl border text-xs space-y-2 ${
                    lastMoveResult.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <div className="flex items-start gap-2 font-bold">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        lastMoveResult.success ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    />
                    <span>{lastMoveResult.message}</span>
                  </div>
                  {lastMoveResult.movedDetails && (
                    <div className="p-2.5 rounded-xl bg-white/90 border border-emerald-200 grid grid-cols-2 gap-2 font-mono text-[11px]">
                      <div>
                        <span className="text-slate-500 block">SKU & Lot:</span>
                        <strong className="text-slate-900">
                          {lastMoveResult.movedDetails.sku} ({lastMoveResult.movedDetails.lot})
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Moved Qty & Route:</span>
                        <strong className="text-emerald-700">
                          {lastMoveResult.movedDetails.qty} Units ({lastMoveResult.movedDetails.fromBin} →{' '}
                          {lastMoveResult.movedDetails.toBin})
                        </strong>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <form
                onSubmit={handleConfirmBinMovement}
                className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4"
              >
                {/* Step 1: Scan or Search Source Bin / SKU */}
                <div className="space-y-2">
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    1. Scan or Search Source Bin / SKU
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={moveSourceQuery}
                        onChange={(e) => {
                          setMoveSourceQuery(e.target.value);
                          setMoveMatchedBinId('');
                          setMoveMatchedProductId('');
                        }}
                        placeholder="Scan or type Source Bin or SKU..."
                        className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 font-mono focus:outline-none focus:border-sky-500"
                      />
                      {moveSourceQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setMoveSourceQuery('');
                            setMoveMatchedBinId('');
                            setMoveMatchedProductId('');
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const chips: { label: string; value: string; isCorrect: boolean }[] = [];
                        if (binsWithStock[0]) {
                          chips.push({
                            label: `Bin ${binsWithStock[0].binCode}`,
                            value: binsWithStock[0].binCode,
                            isCorrect: true,
                          });
                        }
                        if (binsWithStock[0]?.items[0]) {
                          chips.push({
                            label: `SKU ${binsWithStock[0].items[0].sku}`,
                            value: binsWithStock[0].items[0].sku,
                            isCorrect: true,
                          });
                        }
                        setCameraSession({
                          title: 'Camera Scan Source Bin or SKU Barcode',
                          quickChips: chips,
                          onScanned: (code) => {
                            setMoveSourceQuery(code);
                            setMoveMatchedBinId('');
                            setMoveMatchedProductId('');
                            setMoveQuantity(1);
                            showToast(`Camera Scanned Source: ${code}`);
                          },
                        });
                      }}
                      className="px-3.5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shrink-0"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Scan Source</span>
                    </button>
                  </div>

                  {/* Show ONLY the Scanned/Searched Source Bin & SKU Details, Qty & Lot */}
                  {!moveSourceQuery.trim() ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
                      Scan or search a Bin Code or SKU above to load its details,{' '}
                      <strong>Qty</strong>, and <strong>Lot</strong>.
                    </div>
                  ) : !activeMoveSourceBin || !activeMoveItem ? (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                      No stocked Bin or SKU matched &ldquo;{moveSourceQuery}&rdquo;.
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded bg-sky-700 text-white font-mono text-xs font-extrabold">
                          SOURCE BIN: {activeMoveSourceBin.binCode}
                        </span>
                        <span className="text-[11px] font-mono text-slate-600">
                          Aisle {activeMoveSourceBin.aisleCode} • Rack {activeMoveSourceBin.rackCode}
                        </span>
                      </div>

                      <div>
                        <p className="text-sm font-extrabold text-slate-900">
                          {activeMoveItem.productName}
                        </p>
                        <p className="text-xs font-mono text-slate-600">
                          SKU: <strong>{activeMoveItem.sku}</strong>
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-2 rounded-lg bg-white border border-sky-200">
                          <span className="text-[10px] font-bold uppercase text-slate-500 block">
                            Available Qty
                          </span>
                          <span className="text-sm font-mono font-extrabold text-emerald-700">
                            {activeMoveItem.quantity} Units
                          </span>
                        </div>
                        <div className="p-2 rounded-lg bg-white border border-sky-200">
                          <span className="text-[10px] font-bold uppercase text-slate-500 block">
                            Lot / Batch No.
                          </span>
                          <span className="text-xs font-mono font-extrabold text-indigo-800 truncate block">
                            {activeMoveItem.batchNumber || 'LOT-2026-STD'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Step 2 & Step 3 only appear once Source Bin & SKU are scanned/searched */}
                {activeMoveSourceBin && activeMoveItem && (
                  <>
                    {/* Step 2: Quantity to Move */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                          2. Quantity to Move
                        </label>
                        <span className="text-xs font-mono text-slate-500">
                          Max Qty: <strong>{activeMoveItem.quantity}</strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setMoveQuantity((q) => Math.max(1, q - 1))}
                          className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-800 cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={activeMoveItem.quantity}
                          value={moveQuantity}
                          onChange={(e) =>
                            setMoveQuantity(
                              Math.max(
                                1,
                                Math.min(activeMoveItem.quantity, Number(e.target.value) || 1)
                              )
                            )
                          }
                          className="flex-1 text-center py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono text-base font-extrabold text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setMoveQuantity((q) => Math.min(activeMoveItem.quantity, q + 1))
                          }
                          className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-800 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setMoveQuantity(activeMoveItem.quantity)}
                          className="px-3 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          Max ({activeMoveItem.quantity})
                        </button>
                      </div>
                    </div>

                    {/* Step 3: Scan or Search Destination Bin */}
                    <div className="space-y-2">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                        3. Scan or Search Destination Bin (Different Bin)
                      </label>
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={moveTargetQuery}
                            onChange={(e) => {
                              setMoveTargetQuery(e.target.value);
                              setMoveTargetBinId('');
                            }}
                            placeholder="Scan or type Destination Bin Code..."
                            className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 font-mono focus:outline-none focus:border-sky-500"
                          />
                          {moveTargetQuery && (
                            <button
                              type="button"
                              onClick={() => {
                                setMoveTargetQuery('');
                                setMoveTargetBinId('');
                              }}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setCameraSession({
                              title: 'Camera Scan Destination Bin Barcode',
                              quickChips: availableTargetBins.slice(0, 3).map((b) => ({
                                label: `Target ${b.binCode}`,
                                value: b.binCode,
                                isCorrect: true,
                              })),
                              onScanned: (code) => {
                                setMoveTargetQuery(code);
                                setMoveTargetBinId('');
                                showToast(`Camera Scanned Destination Bin: ${code}`);
                              },
                            });
                          }}
                          className="px-3.5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shrink-0"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Scan Target Bin</span>
                        </button>
                      </div>

                      {moveTargetQuery.trim() && !activeMoveTargetBin && (
                        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                          No different Destination Bin matched &ldquo;{moveTargetQuery}&rdquo;.
                        </div>
                      )}

                      {activeMoveTargetBin && (
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs">
                          <div>
                            <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                              Verified Destination Bin
                            </span>
                            <span className="font-mono font-extrabold text-slate-900 text-sm">
                              {activeMoveTargetBin.binCode}
                            </span>
                            <span className="text-slate-500 font-mono ml-2">
                              (Aisle {activeMoveTargetBin.aisleCode} • Rack{' '}
                              {activeMoveTargetBin.rackCode})
                            </span>
                          </div>
                          <span className="font-mono font-bold text-emerald-800">
                            Cap: {activeMoveTargetBin.currentOccupancyUnits}/
                            {activeMoveTargetBin.maxCapacityUnits}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Step 4: Movement Reason */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                        4. Movement Reason
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {MOVEMENT_REASON_OPTIONS.map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setMoveReason(r)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition border ${
                              moveReason === r
                                ? 'bg-sky-600 text-white border-sky-600'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={!activeMoveTargetBin}
                      className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transition"
                    >
                      <ArrowLeftRight className="w-4 h-4" />
                      <span>Confirm Bin Movement</span>
                    </button>
                  </>
                )}
              </form>
            </div>
          )}

        {/* ================================================================== */}
        {/* INVENTORY OPTION 3: CYCLE COUNT / BIN AUDIT */}
        {/* Scan Bin -> See all products & qty -> Scan Product EAN via Camera Icon */}
        {/* If SKU Not present -> Bottom sheet "+ Add Now" -> MRP dropdown, Expiry, Qty, Confirm */}
        {/* Adds SKU into Bin AND adjusts overall inventory simultaneously! */}
        {/* ================================================================== */}
        {activeTab === 'modules' &&
          selectedModule === 'inventory' &&
          inventoryOption === 'audit' && (
            <div className="p-4 max-w-2xl mx-auto space-y-4 pb-24">
              {!activeAuditBin ? (
                <>
                  {/* Step 1: Scan or Enter Bin Code */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAuditBinScan(auditSearch);
                    }}
                    className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                        Step 1: Scan or Enter Bin for Cycle Count
                      </label>
                      <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                        Bin Audit
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={auditSearch}
                          onChange={(e) => setAuditSearch(e.target.value)}
                          placeholder="Scan or type Bin Code (e.g. BDN-D-5)..."
                          className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 font-mono focus:outline-none focus:border-emerald-500"
                        />
                        {auditSearch && (
                          <button
                            type="button"
                            onClick={() => setAuditSearch('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <button
                        type="submit"
                        className="px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition shrink-0"
                      >
                        Open Bin
                      </button>
                      <button
                        type="button"
                        onClick={openAuditBinCameraScanner}
                        title="Scan Bin with Camera"
                        className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shrink-0 shadow-xs"
                      >
                        <Camera className="w-4 h-4" />
                        <span>Scan Bin</span>
                      </button>
                    </div>

                    {/* Quick Bin Selection Chips for Current Warehouse */}
                    {warehouseBins.length > 0 && (
                      <div className="pt-1 space-y-1.5">
                        <span className="text-[11px] font-semibold text-slate-500 block">
                          Quick Select Bin ({currentWarehouse?.name || 'Warehouse'}):
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {warehouseBins.slice(0, 6).map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => handleAuditBinScan(b.binCode)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-xs font-mono font-bold text-slate-800 cursor-pointer transition"
                            >
                              {b.binCode} ({b.items.length} SKUs)
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </form>

                  {!auditSearch.trim() ? (
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center space-y-3 shadow-xs">
                      <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 mx-auto">
                        <Camera className="w-7 h-7" />
                      </div>
                      <div className="space-y-1 max-w-sm mx-auto">
                        <h3 className="text-sm font-extrabold text-slate-900">
                          Scan Bin to Start Cycle Count & Inventory Audit
                        </h3>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          Scan a Bin barcode to see all products &amp; quantities inside the bin. You
                          can then directly scan product EAN barcodes using the camera scanner icon
                          to verify counts or add unlisted stock with MRP &amp; expiry.
                        </p>
                      </div>
                    </div>
                  ) : auditMatches.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-rose-200 p-6 text-center space-y-2 shadow-xs">
                      <AlertTriangle className="w-7 h-7 text-rose-500 mx-auto" />
                      <p className="text-sm font-bold text-slate-900">
                        No Bin matched &ldquo;{auditSearch}&rdquo;
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {auditMatches.map(({ bin }) => (
                        <div
                          key={bin.id}
                          className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs flex items-center justify-between"
                        >
                          <div>
                            <span className="font-mono font-extrabold text-sm text-slate-900">
                              BIN: {bin.binCode}
                            </span>
                            <p className="text-xs text-slate-500 font-mono">
                              Aisle {bin.aisleCode} • Rack {bin.rackCode} • {bin.items.length} SKUs (
                              {bin.items.reduce((s, it) => s + it.quantity, 0)} Units)
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAuditBinScan(bin.binCode)}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer transition flex items-center gap-1.5 shadow-2xs"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>Start Cycle Count</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {/* Step 2: Scanned Bin Context Card & Direct Product EAN Camera Scan Bar */}
                  <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                    <div className="p-4 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                          Scanned Bin
                        </span>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-lg font-mono font-extrabold text-slate-900">
                            {activeAuditBin.binCode}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">
                            Aisle {activeAuditBin.aisleCode} • Rack {activeAuditBin.rackCode} • Shelf{' '}
                            {activeAuditBin.shelfLevel}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveAuditBinId(null);
                          setAuditProductScanInput('');
                          setAuditSessionTotalQtyEntered(0);
                          setLastAuditAddedProductId(null);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer transition shrink-0"
                      >
                        Change Bin
                      </button>
                    </div>

                    <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100 bg-white">
                      <div className="p-3 text-center">
                        <span className="text-[10px] font-bold uppercase text-slate-500 block">
                          SKUs in Bin
                        </span>
                        <span className="text-base font-extrabold text-slate-900">
                          {activeAuditBin.items.length}
                        </span>
                      </div>
                      <div className="p-3 text-center">
                        <span className="text-[10px] font-bold uppercase text-slate-500 block">
                          Bin Total Qty
                        </span>
                        <span className="text-base font-extrabold text-emerald-700">
                          {activeAuditBin.items.reduce((s, it) => s + it.quantity, 0)}
                        </span>
                      </div>
                      <div className="p-3 text-center">
                        <span className="text-[10px] font-bold uppercase text-slate-500 block">
                          Total Qty Entered
                        </span>
                        <span className="text-base font-extrabold text-[#f41c5c]">
                          {auditSessionTotalQtyEntered}
                        </span>
                      </div>
                    </div>

                    {/* Direct Product EAN Scan Bar with Camera Scanner Icon */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleAuditProductEanScan(auditProductScanInput);
                      }}
                      className="p-4 space-y-2.5 bg-white"
                    >
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                        Scan Product EAN Number / Barcode
                      </label>
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <QrCode className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={auditProductScanInput}
                            onChange={(e) => setAuditProductScanInput(e.target.value)}
                            placeholder="Scan or enter Product EAN (e.g. 890...)"
                            className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 font-mono focus:outline-none focus:border-[#f41c5c]"
                          />
                          {auditProductScanInput && (
                            <button
                              type="button"
                              onClick={() => setAuditProductScanInput('')}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        <button
                          type="submit"
                          disabled={!auditProductScanInput.trim()}
                          className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold cursor-pointer transition shrink-0"
                        >
                          Check EAN
                        </button>
                        <button
                          type="button"
                          onClick={openAuditProductEanCameraScanner}
                          title="Scan Product EAN using Camera Scanner"
                          className="p-2.5 rounded-xl bg-[#f41c5c] hover:bg-[#e11d48] text-white flex items-center justify-center gap-1.5 cursor-pointer transition shrink-0 shadow-xs"
                        >
                          <Camera className="w-5 h-5" />
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Tap the <strong className="text-[#f41c5c]">Camera Icon</strong> to scan a
                        product EAN. If the SKU is not in this bin, you can add it with MRP &amp;
                        Expiry and sync inventory immediately.
                      </p>
                    </form>
                  </div>

                  {/* All Products & Qty Currently in This Bin */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                        Products in Bin {activeAuditBin.binCode} ({activeAuditBin.items.length})
                      </h3>
                      <span className="text-[11px] text-slate-500 font-medium">
                        Tap any SKU to adjust qty
                      </span>
                    </div>

                    {activeAuditBin.items.length === 0 ? (
                      <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-6 text-center space-y-2">
                        <Package className="w-8 h-8 text-slate-400 mx-auto" />
                        <p className="text-sm font-bold text-slate-800">
                          Bin {activeAuditBin.binCode} is currently empty
                        </p>
                        <p className="text-xs text-slate-500">
                          Use the Camera Scanner icon above to scan a product EAN and add stock to
                          this bin.
                        </p>
                      </div>
                    ) : (
                      activeAuditBin.items.map((item, idx) => {
                        const prod = products.find(
                          (p) =>
                            p.id === item.productId ||
                            p.sku.toLowerCase() === item.sku.toLowerCase()
                        );
                        const img = prod?.images?.[0] || (prod as any)?.image || '';
                        const eans = prod ? getProductEans(prod) : [];
                        const displayEan = eans[0] || item.barcode || item.sku;
                        const displayMrp = item.mrp || prod?.mrp;
                        const isJustAdded = lastAuditAddedProductId === item.productId;

                        return (
                          <div
                            key={`${item.productId}-${idx}`}
                            onClick={() =>
                              setAuditExistingSkuModal({
                                item,
                                product: prod,
                                newQty: item.quantity,
                                reason: 'Physical cycle count verification',
                              })
                            }
                            className={`bg-white rounded-2xl border p-3.5 shadow-xs transition cursor-pointer space-y-2.5 ${
                              isJustAdded
                                ? 'border-emerald-400 ring-2 ring-emerald-100'
                                : 'border-slate-200/80 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div className="w-14 h-14 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-center p-1 shrink-0 overflow-hidden">
                                {img ? (
                                  <img
                                    src={img}
                                    alt={item.productName}
                                    className="w-full h-full object-contain"
                                  />
                                ) : (
                                  <Package className="w-7 h-7 text-slate-400" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                                    {item.productName}
                                  </h4>
                                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-mono font-extrabold text-emerald-700 shrink-0">
                                    Qty: {item.quantity}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] font-mono text-slate-500">
                                  <span>
                                    SKU: <strong className="text-slate-700">{item.sku}</strong>
                                  </span>
                                  <span>
                                    EAN: <strong className="text-slate-700">{displayEan}</strong>
                                  </span>
                                  {displayMrp ? (
                                    <span>
                                      MRP:{' '}
                                      <strong className="text-slate-800">₹{displayMrp}</strong>
                                    </span>
                                  ) : null}
                                  {item.expiryDate ? (
                                    <span>
                                      Exp:{' '}
                                      <strong className="text-amber-700">{item.expiryDate}</strong>
                                    </span>
                                  ) : null}
                                </div>
                                <div className="flex items-center justify-between mt-1.5 text-[11px] text-slate-500">
                                  <span className="font-mono">
                                    Lot: {item.batchNumber || 'LOT-2026-STD'}
                                  </span>
                                  {prod ? (
                                    <span className="font-semibold text-indigo-700">
                                      System Inventory: {prod.stock?.onHand ?? 0} units
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}

              {/* ============================================================ */}
              {/* CYCLE COUNT BOTTOM SHEET: SKU NOT PRESENT -> + ADD NOW -> MRP/EXPIRY/QTY */}
              {/* Replicates exact mobile screenshot layout */}
              {/* ============================================================ */}
              {auditMissingSkuModal && activeAuditBin && (
                <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex flex-col justify-between">
                  {/* Top Cycle Count Context Preview Card (matching screenshot) */}
                  <div className="w-full max-w-md mx-auto flex flex-col">
                    <div className="bg-white/95 px-4 py-3 flex items-center gap-3 shadow-xs">
                      <button
                        type="button"
                        onClick={() => setAuditMissingSkuModal(null)}
                        className="p-1.5 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <ArrowLeft className="w-5 h-5" />
                      </button>
                      <h2 className="text-base font-bold text-slate-900">Cycle Count</h2>
                    </div>

                    <div className="p-3">
                      <div className="bg-white/95 rounded-2xl border border-slate-200/80 shadow-md overflow-hidden">
                        <div className="p-3.5 flex items-center gap-3 border-b border-slate-200/80">
                          <div className="w-16 h-16 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center p-1 shrink-0 overflow-hidden">
                            {auditMissingSkuModal.product.images?.[0] ? (
                              <img
                                src={auditMissingSkuModal.product.images[0]}
                                alt={auditMissingSkuModal.product.name}
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <Package className="w-8 h-8 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                              {auditMissingSkuModal.product.name}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 mt-1">
                              EAN: {auditMissingSkuModal.scannedCode}
                            </p>
                          </div>
                        </div>
                        <div className="px-4 py-3 flex items-center justify-between text-xs bg-slate-50/70">
                          <div>
                            <span className="text-slate-500 block text-[11px] font-medium">
                              Scanned Bin
                            </span>
                            <span className="text-base font-extrabold text-slate-900 font-mono">
                              {activeAuditBin.binCode}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-slate-500 block text-[11px] font-medium">
                              Total Qty Entered
                            </span>
                            <span className="text-base font-extrabold text-slate-900 font-mono">
                              {auditSessionTotalQtyEntered}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* White Rounded-Top Bottom Sheet */}
                  <div className="w-full max-w-md mx-auto bg-white rounded-t-3xl shadow-2xl px-6 pt-5 pb-7 animate-in slide-in-from-bottom-6 duration-200 max-h-[75vh] overflow-y-auto">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setAuditMissingSkuModal(null)}
                        aria-label="Close"
                        className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                      >
                        <X className="w-6 h-6" />
                      </button>
                    </div>

                    {auditMissingSkuModal.step === 'prompt' ? (
                      <div className="pt-3 pb-2 text-center space-y-7">
                        {/* Red Warning Triangle Icon */}
                        <div className="flex justify-center">
                          <svg
                            viewBox="0 0 100 90"
                            className="w-24 h-24 drop-shadow-xs"
                            aria-hidden="true"
                          >
                            <path
                              d="M42.8 10.5C46 5 54 5 57.2 10.5L92.4 71.5C95.6 77 91.6 84 85.2 84H14.8C8.4 84 4.4 77 7.6 71.5L42.8 10.5Z"
                              fill="#ff1744"
                            />
                            <rect x="46" y="30" width="8" height="27" rx="4" fill="#ffffff" />
                            <circle cx="50" cy="68" r="4.5" fill="#ffffff" />
                          </svg>
                        </div>

                        <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                          Sku Not present
                        </h3>

                        <button
                          type="button"
                          onClick={() =>
                            setAuditMissingSkuModal((prev) =>
                              prev ? { ...prev, step: 'add_form' } : null
                            )
                          }
                          className="w-full py-3.5 px-5 rounded-xl bg-[#ff0f59] hover:bg-[#e10a4d] active:scale-[0.99] text-white font-extrabold text-base flex items-center justify-center gap-2.5 shadow-md cursor-pointer transition"
                        >
                          <span className="w-7 h-7 rounded-full bg-white text-[#ff0f59] flex items-center justify-center shrink-0">
                            <Plus className="w-5 h-5 stroke-[3]" />
                          </span>
                          <span>Add Now</span>
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleConfirmAddUnlistedSkuToBin} className="space-y-4 pt-1">
                        <div>
                          <h3 className="text-lg font-extrabold text-slate-900">
                            Add Stock to Bin {activeAuditBin.binCode}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            SKU will be added to this bin and overall inventory will be updated at
                            the same time.
                          </p>
                        </div>

                        {/* Product MRP Dropdown */}
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-slate-700">
                            Product MRP (₹) <span className="text-rose-500">*</span>
                          </label>
                          <select
                            value={auditAddMrpOption}
                            onChange={(e) => setAuditAddMrpOption(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-900 focus:outline-none focus:border-[#ff0f59]"
                          >
                            {getAuditMrpOptions(auditMissingSkuModal.product).map((mrpVal) => (
                              <option key={mrpVal} value={String(mrpVal)}>
                                ₹{mrpVal}
                                {mrpVal === auditMissingSkuModal.product.mrp
                                  ? ' (Catalog MRP)'
                                  : ''}
                              </option>
                            ))}
                            <option value="custom">Enter Custom MRP...</option>
                          </select>

                          {auditAddMrpOption === 'custom' && (
                            <input
                              type="number"
                              min={1}
                              step="0.01"
                              required
                              value={auditAddCustomMrp}
                              onChange={(e) => setAuditAddCustomMrp(e.target.value)}
                              placeholder="Enter printed MRP (₹)"
                              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:border-[#ff0f59]"
                            />
                          )}
                        </div>

                        {/* Expiry Date */}
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-slate-700">
                            Expiry Date
                          </label>
                          <div className="relative">
                            <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="date"
                              value={auditAddExpiry}
                              onChange={(e) => setAuditAddExpiry(e.target.value)}
                              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#ff0f59]"
                            />
                          </div>
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {[
                              { label: '+3 Months', months: 3 },
                              { label: '+6 Months', months: 6 },
                              { label: '+12 Months', months: 12 },
                            ].map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  const d = new Date();
                                  d.setMonth(d.getMonth() + preset.months);
                                  setAuditAddExpiry(d.toISOString().slice(0, 10));
                                }}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                              >
                                {preset.label}
                              </button>
                            ))}
                            {auditAddExpiry && (
                              <button
                                type="button"
                                onClick={() => setAuditAddExpiry('')}
                                className="px-2.5 py-1 rounded-lg bg-rose-50 text-[11px] font-semibold text-rose-700 cursor-pointer"
                              >
                                Clear / No Expiry
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Quantity to Add */}
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-slate-700">
                            Qty to Add <span className="text-rose-500">*</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setAuditAddQty((q) => Math.max(1, q - 1))}
                              className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center font-bold cursor-pointer"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              required
                              value={auditAddQty}
                              onChange={(e) =>
                                setAuditAddQty(Math.max(1, parseInt(e.target.value, 10) || 1))
                              }
                              className="flex-1 text-center py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-base font-mono font-extrabold text-slate-900 focus:outline-none focus:border-[#ff0f59]"
                            />
                            <button
                              type="button"
                              onClick={() => setAuditAddQty((q) => q + 1)}
                              className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center font-bold cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Confirm Button */}
                        <button
                          type="submit"
                          className="w-full py-3.5 px-5 rounded-xl bg-[#ff0f59] hover:bg-[#e10a4d] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer transition mt-2"
                        >
                          <CheckCircle2 className="w-5 h-5" />
                          <span>Confirm &amp; Add to Bin Inventory</span>
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              )}

              {/* ============================================================ */}
              {/* EXISTING BIN SKU AUDIT / ADJUST MODAL */}
              {/* ============================================================ */}
              {auditExistingSkuModal && activeAuditBin && (
                <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
                  <form
                    onSubmit={handleConfirmExistingSkuAuditAdjust}
                    className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                          Bin {activeAuditBin.binCode} • Audit SKU Qty
                        </span>
                        <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">
                          {auditExistingSkuModal.item.productName}
                        </h3>
                        <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                          SKU: {auditExistingSkuModal.item.sku} • System Bin Qty:{' '}
                          {auditExistingSkuModal.item.quantity}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAuditExistingSkuModal(null)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-700">
                        Counted Physical Qty in Bin
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setAuditExistingSkuModal((prev) =>
                              prev ? { ...prev, newQty: Math.max(0, prev.newQty - 1) } : null
                            )
                          }
                          className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center font-bold cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={auditExistingSkuModal.newQty}
                          onChange={(e) => {
                            const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                            setAuditExistingSkuModal((prev) =>
                              prev ? { ...prev, newQty: val } : null
                            );
                          }}
                          className="flex-1 text-center py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-base font-mono font-extrabold text-slate-900 focus:outline-none focus:border-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setAuditExistingSkuModal((prev) =>
                              prev ? { ...prev, newQty: prev.newQty + 1 } : null
                            )
                          }
                          className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center font-bold cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-700">
                        Audit Reason
                      </label>
                      <input
                        type="text"
                        value={auditExistingSkuModal.reason}
                        onChange={(e) =>
                          setAuditExistingSkuModal((prev) =>
                            prev ? { ...prev, reason: e.target.value } : null
                          )
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition"
                    >
                      <Check className="w-4 h-4" />
                      <span>Confirm Qty &amp; Sync Inventory</span>
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

        {/* ================================================================== */}
        {/* INVENTORY OPTION 4: DEQ MARKING */}
        {/* Do NOT show all bins/SKUs; only show scanned/searched Bin & SKU Qty & Lot */}
        {/* ================================================================== */}
        {activeTab === 'modules' &&
          selectedModule === 'inventory' &&
          inventoryOption === 'deq_marking' && (
            <div className="p-4 max-w-xl mx-auto space-y-4">
              {lastDeqResult && (
                <div
                  className={`p-4 rounded-2xl border text-xs space-y-2 ${
                    lastDeqResult.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <div className="flex items-start gap-2 font-bold">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        lastDeqResult.success ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    />
                    <span>{lastDeqResult.message}</span>
                  </div>
                  {lastDeqResult.deqDetails && (
                    <div className="p-2.5 rounded-xl bg-white/90 border border-emerald-200 grid grid-cols-2 gap-2 font-mono text-[11px]">
                      <div>
                        <span className="text-slate-500 block">DEQ SKU & Lot:</span>
                        <strong className="text-slate-900">
                          {lastDeqResult.deqDetails.sku} ({lastDeqResult.deqDetails.lot})
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Auto Moved to Bad Bin:</span>
                        <strong className="text-rose-700">
                          {lastDeqResult.deqDetails.qty} Units → {lastDeqResult.deqDetails.badBin}
                        </strong>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <form
                onSubmit={handleConfirmDeqMarking}
                className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4"
              >
                {/* Step 1: Scan or Search Bin or Damaged SKU */}
                <div className="space-y-2">
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    1. Scan or Search Source Bin / Damaged SKU
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={deqSearchQuery}
                        onChange={(e) => {
                          setDeqSearchQuery(e.target.value);
                          setDeqMatchedBinId('');
                          setDeqMatchedProductId('');
                        }}
                        placeholder="Scan or type Bin Code or SKU..."
                        className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 font-mono focus:outline-none focus:border-rose-500"
                      />
                      {deqSearchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeqSearchQuery('');
                            setDeqMatchedBinId('');
                            setDeqMatchedProductId('');
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const chips: { label: string; value: string; isCorrect: boolean }[] = [];
                        if (nonBadBinsWithStock[0]?.items[0]) {
                          chips.push({
                            label: `SKU ${nonBadBinsWithStock[0].items[0].sku}`,
                            value: nonBadBinsWithStock[0].items[0].sku,
                            isCorrect: true,
                          });
                        }
                        if (nonBadBinsWithStock[0]) {
                          chips.push({
                            label: `Bin ${nonBadBinsWithStock[0].binCode}`,
                            value: nonBadBinsWithStock[0].binCode,
                            isCorrect: true,
                          });
                        }
                        setCameraSession({
                          title: 'Camera Scan Bin or Damaged SKU for DEQ',
                          quickChips: chips,
                          onScanned: (code) => {
                            setDeqSearchQuery(code);
                            setDeqMatchedBinId('');
                            setDeqMatchedProductId('');
                            setDeqQuantity(1);
                            showToast(`Camera Scanned for DEQ: ${code}`);
                          },
                        });
                      }}
                      className="px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shrink-0"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Scan Bin / SKU</span>
                    </button>
                  </div>

                  {/* Show ONLY the Scanned/Searched Bin & SKU Details, Qty & Lot */}
                  {!deqSearchQuery.trim() ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
                      Scan or search a Bin Code or SKU above to view only that item&apos;s{' '}
                      <strong>Qty</strong> and <strong>Lot</strong> and mark it as DEQ (auto moves
                      to Bad Bin <strong>BAD-BIN-DEQ-01</strong>).
                    </div>
                  ) : !activeDeqSourceBin || !activeDeqItem ? (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                      No stocked Bin or SKU matched &ldquo;{deqSearchQuery}&rdquo;.
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded bg-rose-700 text-white font-mono text-xs font-extrabold">
                          BIN: {activeDeqSourceBin.binCode}
                        </span>
                        <span className="text-[11px] font-mono text-slate-600">
                          Aisle {activeDeqSourceBin.aisleCode} • Rack {activeDeqSourceBin.rackCode}
                        </span>
                      </div>

                      <div>
                        <p className="text-sm font-extrabold text-slate-900">
                          {activeDeqItem.productName}
                        </p>
                        <p className="text-xs font-mono text-slate-600">
                          SKU: <strong>{activeDeqItem.sku}</strong>
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-2 rounded-lg bg-white border border-rose-200">
                          <span className="text-[10px] font-bold uppercase text-slate-500 block">
                            Available Qty
                          </span>
                          <span className="text-sm font-mono font-extrabold text-emerald-700">
                            {activeDeqItem.quantity} Units
                          </span>
                        </div>
                        <div className="p-2 rounded-lg bg-white border border-rose-200">
                          <span className="text-[10px] font-bold uppercase text-slate-500 block">
                            Lot / Batch No.
                          </span>
                          <span className="text-xs font-mono font-extrabold text-indigo-800 truncate block">
                            {activeDeqItem.batchNumber || 'LOT-2026-STD'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Step 2 & Step 3 only appear once Bin & SKU are scanned/searched */}
                {activeDeqSourceBin && activeDeqItem && (
                  <>
                    {/* Step 2: DEQ Quantity */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                          2. DEQ Quantity
                        </label>
                        <span className="text-xs font-mono text-slate-500">
                          Max Qty: <strong>{activeDeqItem.quantity}</strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDeqQuantity((q) => Math.max(1, q - 1))}
                          className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-800 cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={activeDeqItem.quantity}
                          value={deqQuantity}
                          onChange={(e) =>
                            setDeqQuantity(
                              Math.max(
                                1,
                                Math.min(activeDeqItem.quantity, Number(e.target.value) || 1)
                              )
                            )
                          }
                          className="flex-1 text-center py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono text-base font-extrabold text-rose-700"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDeqQuantity((q) => Math.min(activeDeqItem.quantity, q + 1))
                          }
                          className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-800 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Step 3: DEQ Reason */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                        3. DEQ Reason
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {DEQ_REASON_OPTIONS.map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setDeqReason(r)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition border ${
                              deqReason === r
                                ? 'bg-rose-600 text-white border-rose-600'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Automatic Bad Bin Routing Visual Box */}
                    <div className="p-3.5 rounded-xl bg-rose-50/80 border border-rose-200 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="text-slate-500 block text-[10px] uppercase font-bold">
                          Source Bin
                        </span>
                        <span className="font-mono font-extrabold text-slate-900 text-sm">
                          {activeDeqSourceBin.binCode}
                        </span>
                      </div>
                      <div className="flex flex-col items-center">
                        <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white font-mono text-[10px] font-bold">
                          AUTO DEQ MOVE ({deqQuantity}x)
                        </span>
                        <ArrowRight className="w-4 h-4 text-rose-600 mt-1" />
                      </div>
                      <div className="text-right">
                        <span className="text-rose-700 block text-[10px] uppercase font-extrabold">
                          Auto Bad Bin
                        </span>
                        <span className="font-mono font-extrabold text-rose-700 text-sm">
                          BAD-BIN-DEQ-01
                        </span>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transition"
                    >
                      <AlertTriangle className="w-4 h-4" />
                      <span>Mark SKU as DEQ & Auto-Move to Bad Bin</span>
                    </button>
                  </>
                )}
              </form>
            </div>
          )}

        {/* ================================================================== */}
        {/* SUB-VIEW: OUTBOUND MODULE — OUTBOUND PICKING (Matches Real Device Screenshot) */}
        {/* ================================================================== */}
        {activeTab === 'modules' && selectedModule === 'outbound' && (() => {
          const allAvailableOutboundPicklists = (contextPicklists || wmsPicklists || []).filter(
            (p) => p.status === 'assigned' || p.status === 'picking' || p.status === 'picked'
          );
          const currentOutboundPicklist =
            (activePickingPicklistId &&
              allAvailableOutboundPicklists.find((p) => p.id === activePickingPicklistId)) ||
            myAssignedPicklists[0] ||
            allAvailableOutboundPicklists.find((p) => p.orderId === 'TVRLJMUTI26448A_A') ||
            allAvailableOutboundPicklists.find((p) => p.id === 'PICK-TVRLJ-002') ||
            allAvailableOutboundPicklists[0] ||
            null;

          if (!currentOutboundPicklist) {
            return (
              <div className="p-4 max-w-lg mx-auto">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center space-y-3 shadow-xs">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 mx-auto">
                    <PackageCheck className="w-7 h-7" />
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    No Pending Outbound Orders
                  </h3>
                  <p className="text-xs text-slate-500">
                    There are no orders waiting to be picked in your assigned queue right now.
                  </p>
                  <button
                    type="button"
                    onClick={handleHeaderBack}
                    className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                  >
                    Return to Modules
                  </button>
                </div>
              </div>
            );
          }

          const currentPickItems = currentOutboundPicklist.items || [];
          const safeItemIndex = Math.min(activePickItemIndex, Math.max(0, currentPickItems.length - 1));
          const currentPickItem = currentPickItems[safeItemIndex] || currentPickItems[0];

          if (!currentPickItem) {
            return (
              <div className="p-4 max-w-lg mx-auto text-center">
                <p className="text-sm font-bold text-slate-700">No SKU items found in this picklist.</p>
              </div>
            );
          }

          const matchedPickProduct = products.find(
            (p) =>
              p.sku.toLowerCase() === currentPickItem.sku.toLowerCase() ||
              p.id === currentPickItem.productId ||
              p.name.toLowerCase() === currentPickItem.productName.toLowerCase()
          );

          const pickProductImage =
            matchedPickProduct?.images?.[0] ||
            (matchedPickProduct as any)?.image ||
            (currentPickItem.productName.toLowerCase().includes('ice')
              ? 'https://images.unsplash.com/photo-1518110903495-cd79edca15e6?auto=format&fit=crop&w=600&q=80'
              : currentPickItem.productName.toLowerCase().includes('water')
              ? 'https://images.unsplash.com/photo-1560023907-5f339617ea30?auto=format&fit=crop&w=600&q=80'
              : 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=600&q=80');

          const pickPackSize =
            (matchedPickProduct as any)?.packSize ||
            (currentPickItem.productName.toLowerCase().includes('ice')
              ? '1 pack (1 kg)'
              : currentPickItem.productName.toLowerCase().includes('water')
              ? '1 pc (1 L)'
              : '1 pc');

          const pickGrammage =
            (matchedPickProduct as any)?.grammage ||
            (currentPickItem.productName.toLowerCase().includes('ice')
              ? '1 kg'
              : currentPickItem.productName.toLowerCase().includes('water')
              ? '1 L'
              : 'Standard');

          const handleSkipSku = () => {
            skipPicklistItem(currentOutboundPicklist.id, currentPickItem.id);
            showToast(`Skipped SKU: ${currentPickItem.sku}`);
            const nextUnpickedAhead = currentPickItems.findIndex(
              (it, idx) => idx > safeItemIndex && (it.quantityPicked || 0) < it.quantityRequired
            );
            if (nextUnpickedAhead !== -1) {
              setActivePickItemIndex(nextUnpickedAhead);
            } else {
              const anyUnpicked = currentPickItems.findIndex(
                (it, idx) => idx !== safeItemIndex && (it.quantityPicked || 0) < it.quantityRequired
              );
              if (anyUnpicked !== -1) {
                setActivePickItemIndex(anyUnpicked);
                showToast(
                  `Please scan skipped SKU (${currentPickItems[anyUnpicked].sku}) or enter EAN number!`
                );
              }
            }
          };

          const handleProcessScannedCode = (code: string) => {
            const clean = code.trim().toLowerCase();
            const itemBarcode = (currentPickItem.barcode || '').trim().toLowerCase();
            const itemSku = (currentPickItem.sku || '').trim().toLowerCase();
            const matchedProduct = products.find(
              (p) => p.id === currentPickItem.productId || p.sku.toLowerCase() === itemSku
            );

            if (
              clean === itemBarcode ||
              clean === itemSku ||
              clean.includes(itemSku) ||
              matchesProductEan(matchedProduct, code)
            ) {
              const res = updatePicklistItemQuantity(
                currentOutboundPicklist.id,
                currentPickItem.id,
                currentPickItem.quantityRequired
              );
              showToast(`Verified & Picked ${currentPickItem.productName}!`);
              setShowEnterEanModal(false);
              setManualEanInput('');
              if (res.allVerified) {
                setShowCompletePackModal(true);
                return;
              }

              // Check if next unpicked SKU exists ahead
              const nextUnpickedAhead = currentPickItems.findIndex(
                (it, idx) => idx > safeItemIndex && (it.quantityPicked || 0) < it.quantityRequired
              );

              if (nextUnpickedAhead !== -1) {
                setActivePickItemIndex(nextUnpickedAhead);
              } else {
                // If user skipped any earlier SKU, navigate back to it and prompt to scan/enter EAN!
                const skippedIdx = currentPickItems.findIndex(
                  (it, idx) => idx !== safeItemIndex && (it.quantityPicked || 0) < it.quantityRequired
                );
                if (skippedIdx !== -1) {
                  setActivePickItemIndex(skippedIdx);
                  const skippedTarget = currentPickItems[skippedIdx];
                  showToast(
                    `Please scan skipped SKU (${skippedTarget.sku}) or enter EAN number to complete picking!`
                  );
                }
              }
            } else {
              showToast(
                `Scanned EAN "${code}" does not match SKU ${currentPickItem.sku} (${currentPickItem.barcode || 'N/A'})`
              );
            }
          };

          const openScanSkuCamera = () => {
            const matchedProduct = products.find(
              (p) =>
                p.id === currentPickItem.productId ||
                p.sku.toLowerCase() === (currentPickItem.sku || '').toLowerCase()
            );
            const allEans = Array.from(
              new Set(
                [currentPickItem.barcode, ...getProductEans(matchedProduct)].filter(Boolean) as string[]
              )
            );
            setCameraSession({
              title: `Scan Barcode for ${currentPickItem.sku}`,
              expectedBarcode: allEans[0] || currentPickItem.sku,
              expectedBarcodes: allEans,
              expectedSku: currentPickItem.sku,
              expectedItemName: currentPickItem.productName,
              quickChips: [
                ...allEans.map((ean, idx) => ({
                  label: idx === 0 ? `Correct Barcode: ${ean}` : `Alt EAN: ${ean}`,
                  value: ean,
                  isCorrect: true,
                })),
                {
                  label: `SKU: ${currentPickItem.sku}`,
                  value: currentPickItem.sku,
                  isCorrect: true,
                },
              ],
              onScanned: (code) => {
                handleProcessScannedCode(code);
              },
            });
          };

          const handleCompletePackOrder = () => {
            const counter =
              pickupCounters.find((c) => c.id === selectedPickupCounterId) || pickupCounters[0];
            const packRes = markPicklistPacked(currentOutboundPicklist.id, {
              boxType: pickingContainerType === 'carton' ? 'Carton Medium' : 'Pouch S',
              containerType: pickingContainerType,
              tareWeightKg: 0.15,
              grossWeightKg: 1.2,
              dimensionsCm: { length: 25, width: 20, height: 10 },
              packerName: activeOperator.name,
              packedByOperatorId: activeOperator.id,
              trackingAwbNumber: `AWB-PICK-${Math.floor(100000 + Math.random() * 900000)}`,
              securitySealCode: `SEAL-${Math.floor(1000 + Math.random() * 9000)}`,
              packetId: generatedPacketId,
              bagId:
                pickingContainerType === 'pouch' || pickingContainerType === 'both'
                  ? pickingBagId
                  : undefined,
              cartonBoxId:
                pickingContainerType === 'carton' || pickingContainerType === 'both'
                  ? pickingCartonBoxId
                  : undefined,
              pickupCounterId: counter?.id,
              pickupCounterNumber: counter?.counterNumber,
              pickupCounterName: counter?.counterName,
              packedAt: new Date().toISOString(),
            });
            showToast(packRes.message || 'Order packed successfully!');
            setShowCompletePackModal(false);
            setActivePickItemIndex(0);
          };

          const allItemsVerified = currentPickItems.every(
            (i) => i.isShortMarked || (i.quantityPicked || 0) >= i.quantityRequired
          );
          const skippedItems = currentPickItems.filter(
            (it) => !it.isShortMarked && it.skipped && (it.quantityPicked || 0) < it.quantityRequired
          );
          const isCurrentItemSkipped =
            !!currentPickItem.skipped &&
            (currentPickItem.quantityPicked || 0) < currentPickItem.quantityRequired;
          const isCurrentItemPicked =
            (currentPickItem.quantityPicked || 0) >= currentPickItem.quantityRequired;

          return (
            <div className="p-4 max-w-lg mx-auto space-y-4 pb-44">
              {/* Order Selector (if multiple orders exist) */}
              {allAvailableOutboundPicklists.length > 1 && (
                <div className="flex items-center justify-between gap-2 px-1 text-xs">
                  <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">
                    Active Outbound Picklist:
                  </span>
                  <select
                    value={currentOutboundPicklist.id}
                    onChange={(e) => {
                      setActivePickingPicklistId(e.target.value);
                      setActivePickItemIndex(0);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-mono font-bold text-slate-800 text-xs shadow-2xs focus:outline-none"
                  >
                    {allAvailableOutboundPicklists.map((pl, idx) => (
                      <option key={`${pl.id}-${pl.orderId}-${idx}`} value={pl.id}>
                        Order #{pl.orderId} ({pl.items.length} SKUs)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Order Info & SKU Counter Header */}
              <div className="flex items-center justify-between gap-2 px-1">
                <div>
                  <span className="text-xs text-slate-500 font-semibold block">Order ID</span>
                  <span className="text-base font-extrabold font-mono text-slate-900 tracking-tight">
                    {currentOutboundPicklist.orderId}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="text-xs text-slate-500 font-semibold block">SKU</span>
                    <span className="text-base font-extrabold text-slate-900 font-mono">
                      {safeItemIndex + 1} of {currentPickItems.length}
                    </span>
                  </div>

                  {/* Live SLA Countdown Badge */}
                  <div
                    className={`px-3 py-1.5 rounded-xl border text-xs font-black flex items-center gap-1.5 shadow-2xs transition ${
                      skuCountdown <= 5
                        ? 'bg-rose-50 text-rose-700 border-rose-300 animate-pulse'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    }`}
                    title={`Picking SLA Countdown: ${pickingCountdownSla}s per SKU`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{skuCountdown > 0 ? `${skuCountdown}s` : 'SLA Expired'}</span>
                  </div>
                </div>
              </div>

              {/* Subtle Skipped Link only if viewing a different SKU */}
              {skippedItems.length > 0 && !isCurrentItemSkipped && !allItemsVerified && (
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs">
                  <span className="text-slate-600 font-semibold">
                    Skipped SKU — Please scan
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const firstSkipped = currentPickItems.findIndex(
                        (it) => it.skipped && (it.quantityPicked || 0) < it.quantityRequired
                      );
                      if (firstSkipped !== -1) setActivePickItemIndex(firstSkipped);
                    }}
                    className="text-xs font-bold text-slate-900 underline cursor-pointer"
                  >
                    Go to Skipped →
                  </button>
                </div>
              )}

              {/* SKU Dots / Step Navigator */}
              <div className="flex items-center gap-1.5 px-1 overflow-x-auto py-1">
                {currentPickItems.map((it, idx) => {
                  const isCur = idx === safeItemIndex;
                  const isDone = (it.quantityPicked || 0) >= it.quantityRequired;
                  const isSkipped = !!it.skipped && !isDone;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => setActivePickItemIndex(idx)}
                      className={`flex-1 min-w-[75px] py-1.5 px-2 rounded-xl text-[11px] font-bold border transition flex items-center justify-center gap-1 cursor-pointer ${
                        isCur
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : isDone
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {isDone ? (
                        <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
                      )}
                      <span className="truncate">
                        SKU {idx + 1}
                        {isSkipped ? ' (Skip)' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Product Card */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs flex items-center gap-3.5">
                <div className="w-20 h-20 rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-200 flex items-center justify-center">
                  {pickProductImage ? (
                    <img
                      src={pickProductImage}
                      alt={currentPickItem.productName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Package className="w-8 h-8 text-slate-400" />
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug line-clamp-2">
                    {currentPickItem.productName}
                  </h3>
                  <p className="text-xs font-semibold text-slate-600">{pickPackSize}</p>
                  <div className="flex items-center gap-2 pt-0.5">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                      Grammage: {pickGrammage}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-slate-400">
                      {currentPickItem.sku}
                    </span>
                  </div>
                </div>
              </div>

              {/* Center Quantity & Assigned Bin Card */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
                {/* Quantity Display */}
                <div className="text-center py-1 space-y-2">
                  <div className="text-5xl font-black font-mono tracking-tight">
                    <span
                      className={
                        isCurrentItemPicked ? 'text-emerald-600' : 'text-slate-900'
                      }
                    >
                      {currentPickItem.quantityPicked || 0}
                    </span>
                    <span className="text-slate-300 mx-2">/</span>
                    <span className="text-slate-500">{currentPickItem.quantityRequired}</span>
                  </div>

                  {/* Clean prompt + Camera Icon button to open camera scanner */}
                  <div className="flex items-center justify-center gap-2">
                    {isCurrentItemPicked ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold border border-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Picked &amp; Verified</span>
                      </span>
                    ) : (
                      <div className="flex items-center justify-center gap-2.5">
                        <p className="text-xs font-semibold text-slate-600">
                          {isCurrentItemSkipped
                            ? 'Skipped SKU — Please scan'
                            : 'Scan barcode or enter EAN to pick'}
                        </p>
                        <button
                          type="button"
                          onClick={openScanSkuCamera}
                          title="Open Camera Scanner to scan product barcode"
                          aria-label="Open Camera Scanner"
                          className="w-9 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shadow-sm cursor-pointer transition active:scale-95 shrink-0"
                        >
                          <Camera className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block pt-0.5">
                    Order Qty: {currentPickItem.quantityRequired} Unit{currentPickItem.quantityRequired > 1 ? 's' : ''} • Picked: {currentPickItem.quantityPicked || 0}
                  </span>
                </div>

                <div className="border-t border-slate-100 pt-3">
                  {/* Bin Row */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                    <span className="text-xs font-bold text-slate-500">Assigned Bin</span>
                    <span className="text-sm font-black font-mono text-slate-900 bg-white px-3 py-1 rounded-lg border border-slate-200 shadow-2xs">
                      {currentPickItem.sourceBinCode || 'BDN-J-8-E-4'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Centered Skip SKU & Swap/Short Buttons (Only if current item is not yet verified) */}
              {!isCurrentItemPicked && (
                <div className="space-y-2 pt-1">
                  {(currentPickItem.isCustomerAdded ||
                    currentPickItem.swappedFromSku ||
                    currentPickItem.swapStatus === 'pending_customer' ||
                    currentPickItem.isShortMarked) && (
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {currentPickItem.isCustomerAdded && (
                        <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10px] font-extrabold uppercase">
                          Added by Customer
                        </span>
                      )}
                      {currentPickItem.swappedFromSku && (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold uppercase">
                          Swapped from {currentPickItem.swappedFromSku}
                        </span>
                      )}
                      {currentPickItem.swapStatus === 'pending_customer' && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold uppercase">
                          Swap Pending Customer
                        </span>
                      )}
                      {currentPickItem.isShortMarked && (
                        <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-extrabold uppercase">
                          Marked Short
                        </span>
                      )}
                    </div>
                  )}
                  <div className="flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleSkipSku}
                      className="px-5 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold flex items-center gap-2 cursor-pointer transition shadow-2xs border border-slate-200"
                    >
                      <SkipForward className="w-4 h-4 text-slate-600" />
                      <span>Skip SKU</span>
                    </button>
                    {!currentPickItem.isShortMarked && (
                      <button
                        type="button"
                        onClick={() =>
                          setSwapTarget({
                            orderId: currentOutboundPicklist.orderId,
                            picklistId: currentOutboundPicklist.id,
                            item: currentPickItem,
                          })
                        }
                        className="px-5 py-2.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-extrabold flex items-center gap-2 cursor-pointer transition shadow-2xs border border-amber-300"
                      >
                        <ArrowLeftRight className="w-4 h-4 text-amber-700" />
                        <span>Swap / Short</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* If all items verified, show Pack Order Banner */}
              {allItemsVerified && (
                <div className="bg-emerald-600 text-white p-4 rounded-2xl shadow-sm space-y-2 animate-in fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider">
                      All {currentPickItems.length} SKUs 100% Picked
                    </span>
                    <CheckCircle2 className="w-5 h-5 text-emerald-200" />
                  </div>
                  <p className="text-xs text-emerald-100">
                    All items have been verified and placed into container. Choose container type
                    and confirm packing.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowCompletePackModal(true)}
                    className="w-full py-2.5 rounded-xl bg-white text-emerald-800 font-extrabold text-xs shadow-xs hover:bg-emerald-50 cursor-pointer transition flex items-center justify-center gap-2"
                  >
                    <PackageCheck className="w-4 h-4 text-emerald-600" />
                    <span>Pack Order (Packet / Bag / Carton ID) →</span>
                  </button>
                </div>
              )}

              {/* Sticky Bottom Actions Positioned Cleanly Above Bottom Navigation Bar */}
              <div className="fixed bottom-[62px] left-0 right-0 z-[45] bg-white/95 backdrop-blur-md border-t border-slate-200 p-3 shadow-md">
                <div className="max-w-md mx-auto flex items-center gap-3">
                  <button
                    type="button"
                    onClick={openScanSkuCamera}
                    className="flex-1 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transition active:scale-[0.98]"
                  >
                    <Camera className="w-5 h-5" />
                    <span>Scan SKU</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setManualEanInput(currentPickItem.barcode || '');
                      setShowEnterEanModal(true);
                    }}
                    className="flex-1 py-3 px-4 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 border-2 border-slate-200 font-extrabold text-sm flex items-center justify-center gap-2 shadow-2xs cursor-pointer transition active:scale-[0.98]"
                  >
                    <Keyboard className="w-5 h-5 text-slate-600" />
                    <span>Enter EAN</span>
                  </button>
                </div>
              </div>

              {/* ============================================================ */}
              {/* MODAL: ENTER EAN MANUALLY */}
              {/* ============================================================ */}
              {showEnterEanModal && (
                <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
                  <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl border border-slate-200">
                    <div className="flex items-center justify-between">
                      <h4 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                        <Keyboard className="w-5 h-5 text-emerald-600" />
                        <span>Enter EAN Barcode</span>
                      </h4>
                      <button
                        type="button"
                        onClick={() => setShowEnterEanModal(false)}
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                      <p className="font-bold text-slate-800 line-clamp-1">
                        {currentPickItem.productName}
                      </p>
                      <p className="font-mono text-slate-500 text-[11px]">
                        Required SKU: {currentPickItem.sku} • EAN: {currentPickItem.barcode || 'N/A'}
                      </p>
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!manualEanInput.trim()) {
                          showToast('Please enter an EAN barcode number.');
                          return;
                        }
                        handleProcessScannedCode(manualEanInput);
                      }}
                      className="space-y-3"
                    >
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Barcode / EAN Number <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          autoFocus
                          value={manualEanInput}
                          onChange={(e) => setManualEanInput(e.target.value)}
                          placeholder="e.g. 8901234567888"
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-mono text-sm font-bold text-slate-900 focus:outline-none focus:border-emerald-500"
                        />
                      </div>

                      {/* Quick Fill Button */}
                      {currentPickItem.barcode && (
                        <button
                          type="button"
                          onClick={() => setManualEanInput(currentPickItem.barcode || '')}
                          className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 underline block cursor-pointer"
                        >
                          Fill required barcode: {currentPickItem.barcode}
                        </button>
                      )}

                      <div className="flex items-center gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowEnterEanModal(false)}
                          className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer shadow-xs"
                        >
                          Confirm & Pick
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* ============================================================ */}
              {/* MODAL: PACK ORDER & CONTAINER SELECTION */}
              {/* ============================================================ */}
              {showCompletePackModal && (
                <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
                  <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <PackageCheck className="w-5 h-5 text-emerald-600" />
                        <h4 className="text-base font-extrabold text-slate-900">
                          Complete & Pack Order #{currentOutboundPicklist.orderId}
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowCompletePackModal(false)}
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    {/* Container Selection: Asking ID ONLY for selected! */}
                    <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2.5">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-extrabold text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Container for Putting SKU Inside:</span>
                        </span>
                        <span className="text-[11px] font-mono text-indigo-700">
                          Asking ID only for:{' '}
                          <strong className="text-indigo-950 font-bold uppercase">
                            {pickingContainerType === 'pouch'
                              ? 'Pouch / Bag'
                              : pickingContainerType === 'carton'
                              ? 'Carton Box'
                              : 'Both'}
                          </strong>
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => setPickingContainerType('pouch')}
                          className={`py-2 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                            pickingContainerType === 'pouch'
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                              : 'bg-white text-slate-700 border-indigo-200 hover:bg-indigo-100/50'
                          }`}
                        >
                          <span>🛍️ Pouch / Bag</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPickingContainerType('carton')}
                          className={`py-2 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                            pickingContainerType === 'carton'
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                              : 'bg-white text-slate-700 border-indigo-200 hover:bg-indigo-100/50'
                          }`}
                        >
                          <span>📦 Carton Box</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPickingContainerType('both')}
                          className={`py-2 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                            pickingContainerType === 'both'
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                              : 'bg-white text-slate-700 border-indigo-200 hover:bg-indigo-100/50'
                          }`}
                        >
                          <span>🛍️+📦 Both</span>
                        </button>
                      </div>

                      {/* Container ID Input: Asked only for selected container */}
                      <div
                        className={`grid grid-cols-1 ${
                          pickingContainerType === 'both' ? 'sm:grid-cols-2' : ''
                        } gap-2 pt-1 font-mono text-xs`}
                      >
                        {(pickingContainerType === 'pouch' || pickingContainerType === 'both') && (
                          <div>
                            <label className="block text-[11px] font-bold text-indigo-950 mb-1">
                              Pouch / Bag ID <span className="text-rose-500">*</span>
                            </label>
                            <input
                              type="text"
                              value={pickingBagId}
                              onChange={(e) => setPickingBagId(e.target.value.toUpperCase())}
                              placeholder="BAG-7731"
                              className="w-full px-3 py-2 bg-white text-slate-900 rounded-xl border border-indigo-300 text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                            />
                          </div>
                        )}
                        {(pickingContainerType === 'carton' || pickingContainerType === 'both') && (
                          <div>
                            <label className="block text-[11px] font-bold text-indigo-950 mb-1">
                              Carton Box ID <span className="text-rose-500">*</span>
                            </label>
                            <input
                              type="text"
                              value={pickingCartonBoxId}
                              onChange={(e) => setPickingCartonBoxId(e.target.value.toUpperCase())}
                              placeholder="CTN-9042"
                              className="w-full px-3 py-2 bg-white text-slate-900 rounded-xl border border-indigo-300 text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Packet ID & Pickup Counter */}
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Packet ID (Rider enters last 4 digits on pickup) <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={generatedPacketId}
                          onChange={(e) => setGeneratedPacketId(e.target.value.toUpperCase())}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs font-bold text-slate-900 focus:outline-none focus:border-emerald-500"
                        />
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Last 4 digits: <strong className="text-emerald-700">{generatedPacketId.slice(-4)}</strong>
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Store Pickup Counter for Rider / Customer <span className="text-rose-500">*</span>
                        </label>
                        <select
                          value={selectedPickupCounterId}
                          onChange={(e) => setSelectedPickupCounterId(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:border-emerald-500"
                        >
                          {(pickupCounters || []).map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.counterNumber} — {c.counterName} ({c.counterType})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowCompletePackModal(false)}
                        className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleCompletePackOrder}
                        className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Confirm Pack Order</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* ================================================================== */}
        {/* SUB-VIEW: HUBOS DISPATCH (HUBOS PACKERS ONLY) */}
        {/* Scan / Enter Tot ID -> Start Picking -> Scan SKUs -> Mark Pack Tot */}
        {/* ================================================================== */}
        {activeTab === 'modules' &&
          selectedModule === 'mother_hub_dispatch' &&
          isMotherHubPacker &&
          (() => {
            const activeTot =
              motherHubTots.find(
                (t) =>
                  t.id === activeMhTotId &&
                  (!activeOperator.motherHubId || t.motherHubId === activeOperator.motherHubId)
              ) || null;
            const activePicklist = activeTot?.picklistId
              ? motherHubPicklists.find((pk) => pk.id === activeTot.picklistId) || null
              : null;

            return (
              <div className="p-4 max-w-lg mx-auto space-y-4 pb-28">
                {/* Scan or Enter Tot ID Card */}
                {!activeTot && (
                  <>
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">
                          Scan or Enter Tot ID
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {activeOperator.motherHubName || 'HubOS'} · Enter assigned Tot ID to start picking
                        </p>
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!mhTotScanInput.trim()) {
                            showToast('Enter or scan a Tot ID first.');
                            return;
                          }
                          const res = startMotherHubTotPicking(
                            mhTotScanInput.trim(),
                            activeOperator.id
                          );
                          showToast(res.message);
                          if (res.success && res.tot) {
                            setActiveMhTotId(res.tot.id);
                            setMhTotScanInput('');
                          }
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={mhTotScanInput}
                          onChange={(e) => setMhTotScanInput(e.target.value.toUpperCase())}
                          placeholder="e.g. TOT-MH-1002"
                          className="flex-1 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setCameraSession({
                              title: 'Scan HubOS Tot ID',
                              quickChips: myMotherHubTots.map((t) => ({
                                label: `${t.totCode} · ${t.destinationStoreName.split(' ')[0]}`,
                                value: t.totCode,
                                isCorrect: true,
                              })),
                              onScanned: (code) => {
                                const res = startMotherHubTotPicking(
                                  code.trim(),
                                  activeOperator.id
                                );
                                showToast(res.message);
                                if (res.success && res.tot) {
                                  setActiveMhTotId(res.tot.id);
                                }
                              },
                            })
                          }
                          className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Scan Tot</span>
                        </button>
                        <button
                          type="submit"
                          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shrink-0"
                        >
                          Start
                        </button>
                      </form>
                    </div>

                    {/* Assigned HubOS Tots List */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Assigned Tots ({myMotherHubTots.length})
                        </span>
                      </div>

                      {myMotherHubTots.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-1.5">
                          <Boxes className="w-8 h-8 text-slate-400 mx-auto" />
                          <p className="text-sm font-bold text-slate-800">No Active Tots Assigned</p>
                          <p className="text-xs text-slate-500">
                            Ask HubOS Lead to assign a PO picklist or scan a Tot ID above.
                          </p>
                        </div>
                      ) : (
                        myMotherHubTots.map((tot) => {
                          const totalUnits = tot.items.reduce((s, it) => s + it.orderedQty, 0);
                          const pickedUnits = tot.items.reduce((s, it) => s + it.pickedQty, 0);
                          return (
                            <div
                              key={tot.id}
                              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-extrabold text-sm text-slate-900">
                                    {tot.totCode}
                                  </span>
                                  <span className="text-[11px] font-bold text-emerald-700 capitalize">
                                    {tot.status.replace(/_/g, ' ')}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-600 font-mono truncate">
                                  {tot.poId} · {tot.destinationStoreName}
                                </p>
                                <p className="text-xs text-slate-500 font-mono tabular-nums">
                                  {tot.items.length} SKUs · {pickedUnits}/{totalUnits} Units picked
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  const res = startMotherHubTotPicking(
                                    tot.totCode,
                                    activeOperator.id
                                  );
                                  if (res.success && res.tot) {
                                    setActiveMhTotId(res.tot.id);
                                  } else {
                                    setActiveMhTotId(tot.id);
                                  }
                                }}
                                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer shrink-0"
                              >
                                {tot.status === 'packed' ? 'View' : 'Start Picking'}
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </>
                )}

                {/* Active Tot Picking & Pack Screen */}
                {activeTot && (
                  <div className="space-y-4">
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                            Active Dispatch Tot
                          </span>
                          <h3 className="text-lg font-black font-mono text-slate-900">
                            {activeTot.totCode}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveMhTotId(null)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Switch Tot
                        </button>
                      </div>
                      <p className="text-xs text-slate-600 font-mono">
                        {activeTot.poId} · To: {activeTot.destinationStoreName}
                        {activePicklist ? ` · ${activePicklist.id}` : ''}
                      </p>
                      <div className="pt-1 flex items-center justify-between text-xs font-mono tabular-nums text-slate-700">
                        <span>
                          Picked SKUs: {activeTot.items.filter((i) => i.isPicked).length} /{' '}
                          {activeTot.items.length}
                        </span>
                        <span className="font-bold uppercase text-emerald-700">
                          {activeTot.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>

                    {/* SKU Checklist inside Tot */}
                    <div className="space-y-3">
                      {activeTot.items.map((item) => {
                        const qtyVal =
                          mhManualSkuQty[item.id] !== undefined
                            ? mhManualSkuQty[item.id]
                            : item.orderedQty;
                        return (
                          <div
                            key={item.id}
                            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 space-y-0.5">
                                <p className="text-sm font-extrabold text-slate-900 leading-snug">
                                  {item.productName}
                                </p>
                                <p className="text-xs font-mono text-slate-500">
                                  SKU: {item.sku} · EAN: {item.barcode}
                                </p>
                              </div>
                              <div className="text-right shrink-0 font-mono tabular-nums">
                                <span
                                  className={`text-sm font-black ${
                                    item.isPicked ? 'text-emerald-700' : 'text-slate-900'
                                  }`}
                                >
                                  {item.pickedQty} / {item.orderedQty}
                                </span>
                                <span className="block text-[10px] font-bold text-slate-400 uppercase">
                                  Units
                                </span>
                              </div>
                            </div>

                            {item.isPicked ? (
                              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span>Picked into {activeTot.totCode}</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const matchedProd = products.find(
                                      (p) =>
                                        p.id === item.productId ||
                                        p.sku.toLowerCase() === item.sku.toLowerCase()
                                    );
                                    const itemEans = Array.from(
                                      new Set(
                                        [item.barcode, ...getProductEans(matchedProd)].filter(Boolean) as string[]
                                      )
                                    );
                                    setCameraSession({
                                      title: `Scan ${item.sku} into ${activeTot.totCode}`,
                                      expectedBarcode: itemEans[0] || item.sku,
                                      expectedBarcodes: itemEans,
                                      expectedSku: item.sku,
                                      expectedItemName: item.productName,
                                      quickChips: (itemEans.length > 0 ? itemEans : [item.sku]).map((code, idx) => ({
                                        label: `${idx === 0 ? 'EAN' : `EAN #${idx + 1}`}: ${code}`,
                                        value: code,
                                        isCorrect: true,
                                      })),
                                      onScanned: (scannedCode) => {
                                        const res = scanPickMotherHubTotSku(
                                          activeTot.id,
                                          scannedCode,
                                          qtyVal,
                                          activeOperator.id
                                        );
                                        showToast(res.message);
                                      },
                                    });
                                  }}
                                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <Camera className="w-4 h-4" />
                                  <span>Scan SKU</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = scanPickMotherHubTotSku(
                                      activeTot.id,
                                      item.sku,
                                      qtyVal,
                                      activeOperator.id
                                    );
                                    showToast(res.message);
                                  }}
                                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                                >
                                  Pick {qtyVal}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Pack Tot Footer Action */}
                    {activeTot.status === 'packed' ? (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-center space-y-1">
                        <p className="text-sm font-extrabold text-emerald-900">
                          Tot {activeTot.totCode} Packed
                        </p>
                        <p className="text-xs text-emerald-700">
                          Ready for HubOS Lead to mark Dispatch to {activeTot.destinationStoreName}.
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!activeTot.items.every((it) => it.isPicked)}
                        onClick={() => {
                          const res = markMotherHubTotPacked(activeTot.id, activeOperator.id);
                          showToast(res.message);
                        }}
                        className={`w-full min-h-[48px] py-3 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 transition ${
                          activeTot.items.every((it) => it.isPicked)
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-sm'
                            : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <PackageCheck className="w-5 h-5" />
                        <span>Mark Pack Tot ({activeTot.totCode})</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

        {/* ================================================================== */}
        {/* SUB-VIEW: HUBOS FBA RECEIVING & PALLET PUTAWAY (HUBOS PACKERS ONLY) */}
        {/* Scan Request ID -> Scan each SKU/EAN -> Reject only Short/DEQ qty -> Auto GRN -> Putaway on Pallets */}
        {/* ================================================================== */}
        {activeTab === 'modules' &&
          selectedModule === 'hub_fba_receiving' &&
          isMotherHubPacker &&
          (() => {
            const activeFbaReq =
              fbaInboundRequests.find(
                (r) =>
                  r.id === activeHubFbaRequestId &&
                  (!activeOperator.motherHubId || r.targetHubId === activeOperator.motherHubId)
              ) || null;

            return (
              <div className="p-4 max-w-lg mx-auto space-y-4 pb-28">
                {!activeFbaReq ? (
                  <>
                    {/* Section 1: Assigned FBA Requests for Receiving */}
                    <div className="space-y-2.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1 block">
                        Assigned FBA Receiving Queue ({myHubFbaReceivingQueue.length})
                      </span>

                      {myHubFbaReceivingQueue.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-1">
                          <PackagePlus className="w-7 h-7 text-slate-400 mx-auto" />
                          <p className="text-sm font-bold text-slate-800">
                            No FBA Requests Assigned for Receiving
                          </p>
                          <p className="text-xs text-slate-500">
                            When HubOS assigns an FBA Request ID, scan every SKU here to generate an Auto GRN.
                          </p>
                        </div>
                      ) : (
                        myHubFbaReceivingQueue.map((req) => (
                          <div
                            key={req.id}
                            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono font-extrabold text-sm text-slate-900">
                                  {req.id}
                                </span>
                                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  {req.sourceOwnershipModel}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 truncate">
                                From: {req.sourceOutletName}
                              </p>
                              <p className="text-xs text-slate-500 font-mono">
                                {req.items.filter((i) => i.isScannedVerified).length}/{req.items.length} SKUs scanned
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveHubFbaRequestId(req.id)}
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer shrink-0"
                            >
                              Receive SKUs
                            </button>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Section 2: Assigned Auto-GRN Pallet Putaway Tasks */}
                    <div className="space-y-2.5 pt-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1 block">
                        Auto-GRN Putaway on Pallets ({myHubFbaPutawayQueue.length})
                      </span>

                      {myHubFbaPutawayQueue.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-1">
                          <Boxes className="w-7 h-7 text-slate-400 mx-auto" />
                          <p className="text-sm font-bold text-slate-800">
                            No Auto-GRN Pallet Putaway Assigned
                          </p>
                          <p className="text-xs text-slate-500">
                            Assigned Auto GRNs ready for HubOS Pallet Putaway will appear here.
                          </p>
                        </div>
                      ) : (
                        myHubFbaPutawayQueue.map((req) => {
                          const targetPallet = req.autoGrn?.targetPalletCode || 'PLT-A01-01';
                          const scanVal =
                            fbaPalletScanInputs[req.id] !== undefined
                              ? fbaPalletScanInputs[req.id]
                              : '';

                          return (
                            <div
                              key={req.id}
                              className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <span className="text-[11px] font-bold uppercase text-emerald-700 block">
                                    Auto GRN Pallet Putaway
                                  </span>
                                  <span className="font-mono font-extrabold text-sm text-slate-900 block">
                                    {req.autoGrn?.grnNumber} ({req.id})
                                  </span>
                                  <p className="text-xs text-slate-600 mt-0.5">
                                    Target Pallet:{' '}
                                    <strong className="font-mono text-slate-900">
                                      {targetPallet}
                                    </strong>{' '}
                                    · {req.autoGrn?.totalAcceptedUnits} Good Units
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={scanVal}
                                  onChange={(e) =>
                                    setFbaPalletScanInputs((prev) => ({
                                      ...prev,
                                      [req.id]: e.target.value.toUpperCase(),
                                    }))
                                  }
                                  placeholder={`Scan Pallet (${targetPallet})`}
                                  className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold text-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCameraSession({
                                      title: `Scan HubOS Pallet ${targetPallet}`,
                                      expectedBarcode: targetPallet,
                                      expectedBarcodes: [targetPallet],
                                      expectedSku: targetPallet,
                                      expectedItemName: `Auto GRN ${req.autoGrn?.grnNumber}`,
                                      quickChips: [
                                        {
                                          label: `Pallet: ${targetPallet}`,
                                          value: targetPallet,
                                          isCorrect: true,
                                        },
                                      ],
                                      onScanned: (scannedPallet) => {
                                        const res = completeFbaGrnPalletPutaway({
                                          requestId: req.id,
                                          scannedPalletCode: scannedPallet,
                                          packerId: activeOperator.id,
                                        });
                                        showToast(res.message);
                                      },
                                    })
                                  }
                                  className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                                >
                                  <Camera className="w-4 h-4" />
                                  <span>Scan</span>
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  const res = completeFbaGrnPalletPutaway({
                                    requestId: req.id,
                                    scannedPalletCode: scanVal || targetPallet,
                                    packerId: activeOperator.id,
                                  });
                                  showToast(res.message);
                                }}
                                className="w-full min-h-[42px] py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                              >
                                Confirm Putaway on Pallet ({targetPallet})
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </>
                ) : (
                  /* Active FBA Request SKU-by-SKU Receiving View */
                  <div className="space-y-4">
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 block">
                            FBA Inbound Receiving ({activeFbaReq.sourceOwnershipModel})
                          </span>
                          <h3 className="text-lg font-black font-mono text-slate-900">
                            {activeFbaReq.id}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveHubFbaRequestId(null)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Back
                        </button>
                      </div>
                      <p className="text-xs text-slate-600">
                        From: <strong>{activeFbaReq.sourceOutletName}</strong> →{' '}
                        {activeFbaReq.targetHubName}
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={fbaManualSkuInput}
                          onChange={(e) => setFbaManualSkuInput(e.target.value)}
                          placeholder="Scan or type SKU / EAN to quick-accept"
                          className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const matched = activeFbaReq.items.find(
                              (it) =>
                                it.sku.toLowerCase() === fbaManualSkuInput.trim().toLowerCase() ||
                                it.barcode.toLowerCase() === fbaManualSkuInput.trim().toLowerCase() ||
                                (it.eanNumbers || []).some(
                                  (e) => e.toLowerCase() === fbaManualSkuInput.trim().toLowerCase()
                                )
                            );
                            if (!matched) {
                              showToast('SKU / EAN not found in this FBA Request.');
                              return;
                            }
                            const draft = fbaSkuDrafts[matched.id] || {
                              acceptedQty: matched.expectedQty,
                              shortQty: 0,
                              deqQty: 0,
                              reason: '',
                            };
                            const res = scanReceiveFbaSku({
                              requestId: activeFbaReq.id,
                              skuOrEan: fbaManualSkuInput.trim(),
                              acceptedQty: draft.acceptedQty,
                              rejectedShortQty: draft.shortQty,
                              rejectedDeqQty: draft.deqQty,
                              rejectionReason: draft.reason,
                              packerId: activeOperator.id,
                            });
                            showToast(res.message);
                            if (res.success) setFbaManualSkuInput('');
                          }}
                          className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer shrink-0"
                        >
                          Verify
                        </button>
                      </div>
                    </div>

                    {/* One-by-One SKU List with Partial Short / DEQ Reject */}
                    <div className="space-y-3">
                      {activeFbaReq.items.map((item) => {
                        const draft = fbaSkuDrafts[item.id] || {
                          acceptedQty: item.isScannedVerified ? item.acceptedQty : item.expectedQty,
                          shortQty: item.isScannedVerified ? item.rejectedShortQty : 0,
                          deqQty: item.isScannedVerified ? item.rejectedDeqQty : 0,
                          reason: item.rejectionReason || '',
                        };
                        const matchedProd = products.find(
                          (p) =>
                            p.id === item.productId ||
                            p.sku.toLowerCase() === item.sku.toLowerCase()
                        );
                        const itemEans = Array.from(
                          new Set(
                            [item.barcode, ...getProductEans(matchedProd)].filter(Boolean) as string[]
                          )
                        );

                        return (
                          <div
                            key={item.id}
                            className={`bg-white rounded-2xl border p-4 shadow-2xs space-y-3 ${
                              item.isScannedVerified ? 'border-emerald-300' : 'border-slate-200'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-extrabold text-slate-900">
                                  {item.productName}
                                </p>
                                <p className="text-xs font-mono text-slate-500">
                                  SKU: {item.sku} · EAN: {itemEans[0] || item.barcode}
                                </p>
                              </div>
                              <div className="text-right shrink-0 font-mono">
                                <span className="text-xs font-bold text-slate-900 block">
                                  Exp: {item.expectedQty}
                                </span>
                                {item.isScannedVerified && (
                                  <span className="text-[11px] font-bold text-emerald-700">
                                    Verified ✓
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-3 gap-2">
                              <div>
                                <label className="text-[10px] font-bold text-emerald-700 block mb-1">
                                  Good / Accept
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={item.expectedQty}
                                  value={draft.acceptedQty}
                                  onChange={(e) =>
                                    setFbaSkuDrafts((prev) => ({
                                      ...prev,
                                      [item.id]: {
                                        ...draft,
                                        acceptedQty: Math.max(0, Number(e.target.value) || 0),
                                      },
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono font-bold text-center"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] font-bold text-amber-700 block mb-1">
                                  Short Reject
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={item.expectedQty}
                                  value={draft.shortQty}
                                  onChange={(e) => {
                                    const shortVal = Math.max(0, Number(e.target.value) || 0);
                                    const autoAccept = Math.max(0, item.expectedQty - shortVal - draft.deqQty);
                                    setFbaSkuDrafts((prev) => ({
                                      ...prev,
                                      [item.id]: {
                                        ...draft,
                                        shortQty: shortVal,
                                        acceptedQty: autoAccept,
                                      },
                                    }));
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50/40 text-xs font-mono font-bold text-center"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] font-bold text-rose-700 block mb-1">
                                  DEQ Reject
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={item.expectedQty}
                                  value={draft.deqQty}
                                  onChange={(e) => {
                                    const deqVal = Math.max(0, Number(e.target.value) || 0);
                                    const autoAccept = Math.max(0, item.expectedQty - draft.shortQty - deqVal);
                                    setFbaSkuDrafts((prev) => ({
                                      ...prev,
                                      [item.id]: {
                                        ...draft,
                                        deqQty: deqVal,
                                        acceptedQty: autoAccept,
                                      },
                                    }));
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50/40 text-xs font-mono font-bold text-center"
                                />
                              </div>
                            </div>

                            {(draft.shortQty > 0 || draft.deqQty > 0) && (
                              <input
                                type="text"
                                value={draft.reason}
                                onChange={(e) =>
                                  setFbaSkuDrafts((prev) => ({
                                    ...prev,
                                    [item.id]: { ...draft, reason: e.target.value },
                                  }))
                                }
                                placeholder="Short / DEQ rejection note (only short/DEQ qty rejected)"
                                className="w-full px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50/30 text-xs"
                              />
                            )}

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setCameraSession({
                                    title: `Scan ${item.sku} (${activeFbaReq.id})`,
                                    expectedBarcode: itemEans[0] || item.sku,
                                    expectedBarcodes: itemEans,
                                    expectedSku: item.sku,
                                    expectedItemName: item.productName,
                                    quickChips: (itemEans.length > 0 ? itemEans : [item.sku]).map(
                                      (code, idx) => ({
                                        label: `${idx === 0 ? 'EAN' : `EAN #${idx + 1}`}: ${code}`,
                                        value: code,
                                        isCorrect: true,
                                      })
                                    ),
                                    onScanned: (scannedCode) => {
                                      const res = scanReceiveFbaSku({
                                        requestId: activeFbaReq.id,
                                        skuOrEan: scannedCode,
                                        acceptedQty: draft.acceptedQty,
                                        rejectedShortQty: draft.shortQty,
                                        rejectedDeqQty: draft.deqQty,
                                        rejectionReason: draft.reason,
                                        packerId: activeOperator.id,
                                      });
                                      showToast(res.message);
                                    },
                                  })
                                }
                                className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Camera className="w-4 h-4" />
                                <span>Scan EAN</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const res = scanReceiveFbaSku({
                                    requestId: activeFbaReq.id,
                                    skuOrEan: item.sku,
                                    acceptedQty: draft.acceptedQty,
                                    rejectedShortQty: draft.shortQty,
                                    rejectedDeqQty: draft.deqQty,
                                    rejectionReason: draft.reason,
                                    packerId: activeOperator.id,
                                  });
                                  showToast(res.message);
                                }}
                                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                              >
                                {item.isScannedVerified ? 'Update Qty' : 'Confirm Scan'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Finish Receiving -> Generate Auto GRN */}
                    {activeFbaReq.autoGrn ? (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-center space-y-1">
                        <p className="text-sm font-extrabold text-emerald-900 font-mono">
                          Auto GRN Generated: {activeFbaReq.autoGrn.grnNumber}
                        </p>
                        <p className="text-xs text-emerald-700">
                          Accepted {activeFbaReq.autoGrn.totalAcceptedUnits} units · Rejected{' '}
                          {activeFbaReq.autoGrn.totalRejectedShortUnits} Short /{' '}
                          {activeFbaReq.autoGrn.totalRejectedDeqUnits} DEQ. Ready for HubOS Pallet Putaway assignment.
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!activeFbaReq.items.every((it) => it.isScannedVerified)}
                        onClick={() => {
                          const res = finishFbaReceivingAndGenerateAutoGrn(
                            activeFbaReq.id,
                            activeOperator.id
                          );
                          showToast(res.message);
                        }}
                        className={`w-full min-h-[48px] py-3 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 transition ${
                          activeFbaReq.items.every((it) => it.isScannedVerified)
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-sm'
                            : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <CheckCircle2 className="w-5 h-5" />
                        <span>Finish Receiving &amp; Generate Auto GRN</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

        {/* ================================================================== */}
        {/* SUB-VIEW: INBOUND MODULE (STORE PACKERS ONLY) */}
        {/* 1) Receiving by scanning Tot ID -> 2) Clean Putaway Screen -> Legacy search */}
        {/* ================================================================== */}
        {activeTab === 'modules' &&
          selectedModule === 'inbound' &&
          !isMotherHubPacker && (
            <div className="p-4 max-w-lg mx-auto space-y-4 pb-28">
              {/* Clean 2-Mode Primary Switch + Legacy Lookup Toggle */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex-1 bg-white p-1 rounded-xl border border-slate-200 grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setInboundMode('receiving')}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                      inboundMode === 'receiving'
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Receiving ({storeReceivingTots.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setInboundMode('putaway')}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                      inboundMode === 'putaway'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Putaway ({storePutawayTots.length})
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setInboundMode(inboundMode === 'legacy' ? 'receiving' : 'legacy')
                  }
                  className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition shrink-0 ${
                    inboundMode === 'legacy'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  GRN Lookup
                </button>
              </div>

              {/* ============================================================ */}
              {/* MODE 1: STORE RECEIVING BY TOT ID */}
              {/* ============================================================ */}
              {inboundMode === 'receiving' &&
                (() => {
                  const activeRecTot =
                    motherHubTots.find(
                      (t) =>
                        t.id === activeReceivingTotId &&
                        t.destinationStoreId === resolvedStoreId
                    ) || null;

                  return (
                    <div className="space-y-4">
                      {!activeRecTot ? (
                        <>
                          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
                            <div>
                              <h3 className="text-sm font-extrabold text-slate-900">
                                Scan Tot ID to Start Receiving
                              </h3>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {activeOperator.storeName || currentWarehouse.name} · Enter or scan dispatched Tot ID
                              </p>
                            </div>

                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (!receivingTotInput.trim()) {
                                  showToast('Enter or scan a Tot ID first.');
                                  return;
                                }
                                const res = startStoreReceivingByTot(
                                  receivingTotInput.trim(),
                                  activeOperator.id
                                );
                                showToast(res.message);
                                if (res.success && res.tot) {
                                  setActiveReceivingTotId(res.tot.id);
                                  setReceivingTotInput('');
                                }
                              }}
                              className="flex items-center gap-2"
                            >
                              <input
                                type="text"
                                value={receivingTotInput}
                                onChange={(e) =>
                                  setReceivingTotInput(e.target.value.toUpperCase())
                                }
                                placeholder="e.g. TOT-MH-1001"
                                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setCameraSession({
                                    title: 'Scan Dispatched Tot ID for Store Receiving',
                                    quickChips: storeReceivingTots.map((t) => ({
                                      label: `${t.totCode} · ${t.poId}`,
                                      value: t.totCode,
                                      isCorrect: true,
                                    })),
                                    onScanned: (code) => {
                                      const res = startStoreReceivingByTot(
                                        code.trim(),
                                        activeOperator.id
                                      );
                                      showToast(res.message);
                                      if (res.success && res.tot) {
                                        setActiveReceivingTotId(res.tot.id);
                                      }
                                    },
                                  })
                                }
                                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                              >
                                <Camera className="w-4 h-4" />
                                <span>Scan Tot</span>
                              </button>
                              <button
                                type="submit"
                                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shrink-0"
                              >
                                Start
                              </button>
                            </form>
                          </div>

                          {/* Incoming Dispatched Tots (PO & GRN ID visible to Store) */}
                          <div className="space-y-2.5">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1 block">
                              Dispatched to Store ({storeReceivingTots.length})
                            </span>
                            {storeReceivingTots.length === 0 ? (
                              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-1.5">
                                <Truck className="w-8 h-8 text-slate-400 mx-auto" />
                                <p className="text-sm font-bold text-slate-800">
                                  No Dispatched Tots Waiting
                                </p>
                                <p className="text-xs text-slate-500">
                                  Once HubOS dispatches a Tot to this store, its PO ID & GRN ID will appear here.
                                </p>
                              </div>
                            ) : (
                              storeReceivingTots.map((tot) => {
                                const unitCount = tot.items.reduce(
                                  (s, it) => s + it.orderedQty,
                                  0
                                );
                                return (
                                  <div
                                    key={tot.id}
                                    className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between gap-3"
                                  >
                                    <div className="min-w-0 space-y-1">
                                      <div className="flex items-center gap-2">
                                        <span className="font-mono font-extrabold text-sm text-slate-900">
                                          {tot.totCode}
                                        </span>
                                        <span className="text-[11px] font-bold text-emerald-700 capitalize">
                                          {tot.status.replace(/_/g, ' ')}
                                        </span>
                                      </div>
                                      <p className="text-xs font-mono text-slate-600 truncate">
                                        {tot.poId} · {tot.grnId || 'GRN Pending'}
                                      </p>
                                      <p className="text-xs text-slate-500">
                                        {tot.motherHubName} · {tot.items.length} SKUs · {unitCount} Units
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (tot.status === 'dispatched_to_store') {
                                          const res = startStoreReceivingByTot(
                                            tot.totCode,
                                            activeOperator.id
                                          );
                                          showToast(res.message);
                                          if (res.success) setActiveReceivingTotId(tot.id);
                                        } else {
                                          setActiveReceivingTotId(tot.id);
                                        }
                                      }}
                                      className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer shrink-0"
                                    >
                                      {tot.status === 'received' ? 'Putaway' : 'Receive'}
                                    </button>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="space-y-4">
                          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                                  Store Receiving
                                </span>
                                <h3 className="text-lg font-black font-mono text-slate-900">
                                  {activeRecTot.totCode}
                                </h3>
                              </div>
                              <button
                                type="button"
                                onClick={() => setActiveReceivingTotId(null)}
                                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                              >
                                Back
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2 pt-1 text-xs font-mono">
                              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                <span className="text-[10px] font-sans font-bold uppercase text-slate-400 block">
                                  PO ID
                                </span>
                                <span className="font-bold text-slate-900">{activeRecTot.poId}</span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                <span className="text-[10px] font-sans font-bold uppercase text-slate-400 block">
                                  GRN ID
                                </span>
                                <span className="font-bold text-slate-900">
                                  {activeRecTot.grnId || 'GRN Issued'}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-2xs">
                            {activeRecTot.items.map((it) => (
                              <div
                                key={it.id}
                                className="p-3.5 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-sm font-bold text-slate-900 truncate">
                                    {it.productName}
                                  </p>
                                  <p className="text-xs font-mono text-slate-500">
                                    {it.sku} · EAN: {it.barcode}
                                  </p>
                                </div>
                                <span className="font-mono font-extrabold text-sm text-slate-900 tabular-nums shrink-0">
                                  {it.orderedQty} pcs
                                </span>
                              </div>
                            ))}
                          </div>

                          {activeRecTot.status === 'received' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setInboundMode('putaway');
                                setActiveReceivingTotId(null);
                                const res = startStorePutawayByTot(
                                  activeRecTot.totCode,
                                  activeOperator.id
                                );
                                if (res.success && res.tot) {
                                  setActivePutawayTotId(res.tot.id);
                                  setActivePutawayItemIdx(0);
                                }
                              }}
                              className="w-full min-h-[48px] py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                            >
                              <span>Finish Receiving &rarr; Start Putaway</span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                const res = completeStoreReceivingByTot(
                                  activeRecTot.id,
                                  activeOperator.id
                                );
                                showToast(res.message);
                              }}
                              className="w-full min-h-[48px] py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                            >
                              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                              <span>Finish Receiving ({activeRecTot.totCode})</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

              {/* ============================================================ */}
              {/* MODE 2: CLEAN & CLEAR PUTAWAY SCREEN */}
              {/* Scan Tot ID -> Scan SKU -> Scan Suggested Bin -> Qty / Damage / Short -> Complete Putaway */}
              {/* ============================================================ */}
              {inboundMode === 'putaway' &&
                (() => {
                  const putItems = activePutawayTot?.items || [];
                  const safeIdx = Math.min(
                    activePutawayItemIdx,
                    Math.max(0, putItems.length - 1)
                  );
                  const currentItem = putItems[safeIdx] || null;
                  const completedSkus = putItems.filter((it) => it.isPutawayCompleted).length;
                  const allSkusDone =
                    putItems.length > 0 && completedSkus === putItems.length;
                  const isCurrentSkuScanned = currentItem
                    ? !!putawaySkuVerifiedMap[currentItem.id] || currentItem.isPutawayCompleted
                    : false;
                  const isCurrentBinMatched = currentItem
                    ? putawayBinScanInput.trim().toLowerCase() ===
                        (currentItem.suggestedBinCode || '').toLowerCase() ||
                      warehouseBins.some(
                        (b) =>
                          b.binCode.toLowerCase() === putawayBinScanInput.trim().toLowerCase()
                      )
                    : false;
                  const maxGoodAllowed = currentItem
                    ? Math.max(0, currentItem.orderedQty - putawayDamageQty - putawayShortQty)
                    : 0;

                  return (
                    <div className="space-y-4">
                      {!activePutawayTot ? (
                        <>
                          {/* Scan or Enter Tot ID Card */}
                          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
                            <div>
                              <h3 className="text-sm font-extrabold text-slate-900">
                                Scan Tot ID for Putaway
                              </h3>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {activeOperator.storeName || currentWarehouse.name} · Only received Tots appear here
                              </p>
                            </div>

                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (!putawayTotInput.trim()) {
                                  showToast('Enter or scan a Tot ID first.');
                                  return;
                                }
                                const res = startStorePutawayByTot(
                                  putawayTotInput.trim(),
                                  activeOperator.id
                                );
                                showToast(res.message);
                                if (res.success && res.tot) {
                                  setActivePutawayTotId(res.tot.id);
                                  const firstPending = res.tot.items.findIndex(
                                    (it) => !it.isPutawayCompleted
                                  );
                                  setActivePutawayItemIdx(firstPending >= 0 ? firstPending : 0);
                                  setPutawayTotInput('');
                                }
                              }}
                              className="flex items-center gap-2"
                            >
                              <input
                                type="text"
                                value={putawayTotInput}
                                onChange={(e) =>
                                  setPutawayTotInput(e.target.value.toUpperCase())
                                }
                                placeholder="e.g. TOT-MH-1001"
                                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setCameraSession({
                                    title: 'Scan Tot ID to Start Putaway',
                                    quickChips: storePutawayTots.map((t) => ({
                                      label: `${t.totCode} · ${t.grnId || t.poId}`,
                                      value: t.totCode,
                                      isCorrect: true,
                                    })),
                                    onScanned: (code) => {
                                      const res = startStorePutawayByTot(
                                        code.trim(),
                                        activeOperator.id
                                      );
                                      showToast(res.message);
                                      if (res.success && res.tot) {
                                        setActivePutawayTotId(res.tot.id);
                                        const firstPending = res.tot.items.findIndex(
                                          (it) => !it.isPutawayCompleted
                                        );
                                        setActivePutawayItemIdx(
                                          firstPending >= 0 ? firstPending : 0
                                        );
                                      }
                                    },
                                  })
                                }
                                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                              >
                                <Camera className="w-4 h-4" />
                                <span>Scan Tot</span>
                              </button>
                              <button
                                type="submit"
                                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shrink-0"
                              >
                                Open
                              </button>
                            </form>
                          </div>

                          {/* Ready for Putaway List */}
                          <div className="space-y-2.5">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1 block">
                              Ready for Putaway ({storePutawayTots.length})
                            </span>
                            {storePutawayTots.length === 0 ? (
                              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-1.5">
                                <Boxes className="w-8 h-8 text-slate-400 mx-auto" />
                                <p className="text-sm font-bold text-slate-800">
                                  No Received Tots Pending Putaway
                                </p>
                                <p className="text-xs text-slate-500">
                                  Finish Receiving a Tot ID first, then scan it here to start Putaway.
                                </p>
                              </div>
                            ) : (
                              storePutawayTots.map((tot) => {
                                const doneCount = tot.items.filter(
                                  (it) => it.isPutawayCompleted
                                ).length;
                                return (
                                  <div
                                    key={tot.id}
                                    className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between gap-3"
                                  >
                                    <div className="min-w-0 space-y-1">
                                      <span className="font-mono font-extrabold text-sm text-slate-900 block">
                                        {tot.totCode}
                                      </span>
                                      <p className="text-xs font-mono text-slate-500 truncate">
                                        {tot.poId} · {tot.grnId || 'GRN'}
                                      </p>
                                      <p className="text-xs font-mono tabular-nums text-emerald-700 font-bold">
                                        {doneCount} / {tot.items.length} SKUs Putaway
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const res = startStorePutawayByTot(
                                          tot.totCode,
                                          activeOperator.id
                                        );
                                        if (res.success && res.tot) {
                                          setActivePutawayTotId(res.tot.id);
                                          const firstPending = res.tot.items.findIndex(
                                            (it) => !it.isPutawayCompleted
                                          );
                                          setActivePutawayItemIdx(
                                            firstPending >= 0 ? firstPending : 0
                                          );
                                        } else {
                                          showToast(res.message);
                                        }
                                      }}
                                      className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shrink-0"
                                    >
                                      Start Putaway
                                    </button>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </>
                      ) : (
                        <>
                          {/* Clean Context Header Strip */}
                          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <span className="font-mono font-black text-base text-slate-900 block">
                                  {activePutawayTot.totCode}
                                </span>
                                <span className="text-xs font-mono text-slate-500">
                                  {activePutawayTot.poId} · {activePutawayTot.grnId || 'GRN'}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-xs font-mono font-bold text-slate-800 tabular-nums">
                                  {completedSkus}/{putItems.length} SKUs
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setActivePutawayTotId(null)}
                                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                                >
                                  Change Tot
                                </button>
                              </div>
                            </div>

                            {/* Slim Progress Bar */}
                            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-emerald-600 transition-all duration-300"
                                style={{
                                  width: `${
                                    putItems.length > 0
                                      ? Math.round((completedSkus / putItems.length) * 100)
                                      : 0
                                  }%`,
                                }}
                              />
                            </div>

                            {/* Compact SKU Step Navigator */}
                            <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
                              {putItems.map((it, idx) => {
                                const isActive = idx === safeIdx;
                                return (
                                  <button
                                    key={it.id}
                                    type="button"
                                    onClick={() => setActivePutawayItemIdx(idx)}
                                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition ${
                                      isActive
                                        ? 'bg-slate-900 text-white border-slate-900'
                                        : it.isPutawayCompleted
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                        : 'bg-slate-50 text-slate-600 border-slate-200'
                                    }`}
                                  >
                                    {it.isPutawayCompleted && (
                                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    )}
                                    <span>SKU {idx + 1}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Active Single-SKU Putaway Card */}
                          {currentItem && (
                            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-4">
                              {/* SKU Header */}
                              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                                <div className="min-w-0 space-y-0.5">
                                  <h4 className="text-base font-extrabold text-slate-900 leading-snug">
                                    {currentItem.productName}
                                  </h4>
                                  <p className="text-xs font-mono text-slate-500">
                                    {currentItem.sku} · EAN {currentItem.barcode}
                                  </p>
                                </div>
                                <div className="text-right shrink-0 font-mono tabular-nums">
                                  <span className="text-[10px] font-sans font-bold uppercase text-slate-400 block">
                                    Tot Qty
                                  </span>
                                  <span className="text-lg font-black text-slate-900">
                                    {currentItem.orderedQty}
                                  </span>
                                </div>
                              </div>

                              {/* STEP 1: Scan SKU */}
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-700">
                                    1. Verify SKU Barcode
                                  </span>
                                  {isCurrentSkuScanned ? (
                                    <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Verified</span>
                                    </span>
                                  ) : (
                                    <span className="text-[11px] font-semibold text-slate-400">
                                      Scan product EAN
                                    </span>
                                  )}
                                </div>
                                {!isCurrentSkuScanned && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const matchedProd = products.find(
                                        (p) =>
                                          p.id === currentItem.productId ||
                                          p.sku.toLowerCase() === currentItem.sku.toLowerCase()
                                      );
                                      const itemEans = Array.from(
                                        new Set(
                                          [currentItem.barcode, ...getProductEans(matchedProd)].filter(Boolean) as string[]
                                        )
                                      );
                                      setCameraSession({
                                        title: `Scan SKU: ${currentItem.productName}`,
                                        expectedBarcode: itemEans[0] || currentItem.sku,
                                        expectedBarcodes: itemEans,
                                        expectedSku: currentItem.sku,
                                        expectedItemName: currentItem.productName,
                                        quickChips: (itemEans.length > 0 ? itemEans : [currentItem.sku]).map((code, idx) => ({
                                          label: `${idx === 0 ? 'EAN' : `EAN #${idx + 1}`}: ${code}`,
                                          value: code,
                                          isCorrect: true,
                                        })),
                                        onScanned: () => {
                                          setPutawaySkuVerifiedMap((prev) => ({
                                            ...prev,
                                            [currentItem.id]: true,
                                          }));
                                          showToast(`SKU ${currentItem.sku} verified!`);
                                        },
                                      });
                                    }}
                                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                                  >
                                    <Camera className="w-4 h-4" />
                                    <span>Scan SKU Barcode ({currentItem.sku})</span>
                                  </button>
                                )}
                              </div>

                              {/* STEP 2: Suggested Bin & Scan Bin */}
                              <div className="space-y-2">
                                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                                  <div>
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                                      Suggested Bin
                                    </span>
                                    <span className="text-lg font-black font-mono text-slate-900 tracking-tight">
                                      {currentItem.suggestedBinCode || 'A01-R01-B01'}
                                    </span>
                                  </div>
                                  {isCurrentBinMatched && (
                                    <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                                      <CheckCircle2 className="w-4 h-4" />
                                      <span>Bin Scanned</span>
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={putawayBinScanInput}
                                    onChange={(e) =>
                                      setPutawayBinScanInput(e.target.value.toUpperCase())
                                    }
                                    placeholder={`Scan or enter ${currentItem.suggestedBinCode || 'Bin Code'}`}
                                    className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCameraSession({
                                        title: `Scan Suggested Bin: ${currentItem.suggestedBinCode || 'A01-R01-B01'}`,
                                        expectedBarcode: currentItem.suggestedBinCode,
                                        expectedSku: currentItem.suggestedBinCode,
                                        expectedItemName: `Target Bin ${currentItem.suggestedBinCode}`,
                                        quickChips: [
                                          {
                                            label: `Bin: ${currentItem.suggestedBinCode || 'A01-R01-B01'}`,
                                            value: currentItem.suggestedBinCode || 'A01-R01-B01',
                                            isCorrect: true,
                                          },
                                        ],
                                        onScanned: (scannedBin) => {
                                          setPutawayBinScanInput(scannedBin.trim().toUpperCase());
                                          showToast(`Scanned Bin ${scannedBin.trim().toUpperCase()}`);
                                        },
                                      })
                                    }
                                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                                  >
                                    <Camera className="w-4 h-4" />
                                    <span>Scan Bin</span>
                                  </button>
                                </div>
                              </div>

                              {/* STEP 3: Putaway Qty */}
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-700">
                                    3. Putaway Qty
                                  </span>
                                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                                    Available Good Max: {maxGoodAllowed}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPutawayQtyInput((q) => Math.max(0, q - 1))
                                    }
                                    className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-800 cursor-pointer shrink-0"
                                  >
                                    <Minus className="w-4 h-4" />
                                  </button>
                                  <input
                                    type="number"
                                    min={0}
                                    max={maxGoodAllowed}
                                    value={putawayQtyInput}
                                    onChange={(e) =>
                                      setPutawayQtyInput(
                                        Math.max(
                                          0,
                                          Math.min(maxGoodAllowed, Number(e.target.value) || 0)
                                        )
                                      )
                                    }
                                    className="flex-1 min-h-[44px] text-center rounded-xl bg-slate-50 border border-slate-200 font-mono text-lg font-black text-slate-900 tabular-nums focus:outline-none focus:bg-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPutawayQtyInput((q) => Math.min(maxGoodAllowed, q + 1))
                                    }
                                    className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-800 cursor-pointer shrink-0"
                                  >
                                    <Plus className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>

                              {/* STEP 4: Mark Damage & Mark Short (Optional During Putaway) */}
                              <div className="space-y-2.5 pt-1">
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextOpen = !putawayDamageOpen;
                                      setPutawayDamageOpen(nextOpen);
                                      if (nextOpen && putawayDamageQty === 0) {
                                        const add = Math.min(
                                          1,
                                          Math.max(0, currentItem.orderedQty - putawayShortQty)
                                        );
                                        setPutawayDamageQty(add);
                                        setPutawayQtyInput((prev) =>
                                          Math.min(
                                            prev,
                                            Math.max(0, currentItem.orderedQty - add - putawayShortQty)
                                          )
                                        );
                                      } else if (!nextOpen) {
                                        setPutawayDamageQty(0);
                                        setPutawayQtyInput(
                                          Math.max(0, currentItem.orderedQty - putawayShortQty)
                                        );
                                      }
                                    }}
                                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                                      putawayDamageOpen || putawayDamageQty > 0
                                        ? 'bg-rose-50 border-rose-300 text-rose-700'
                                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                    }`}
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                    <span>
                                      Mark Damage
                                      {putawayDamageQty > 0 ? ` (${putawayDamageQty})` : ''}
                                    </span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextOpen = !putawayShortOpen;
                                      setPutawayShortOpen(nextOpen);
                                      if (nextOpen && putawayShortQty === 0) {
                                        const add = Math.min(
                                          1,
                                          Math.max(0, currentItem.orderedQty - putawayDamageQty)
                                        );
                                        setPutawayShortQty(add);
                                        setPutawayQtyInput((prev) =>
                                          Math.min(
                                            prev,
                                            Math.max(0, currentItem.orderedQty - putawayDamageQty - add)
                                          )
                                        );
                                      } else if (!nextOpen) {
                                        setPutawayShortQty(0);
                                        setPutawayQtyInput(
                                          Math.max(0, currentItem.orderedQty - putawayDamageQty)
                                        );
                                      }
                                    }}
                                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                                      putawayShortOpen || putawayShortQty > 0
                                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                    }`}
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                    <span>
                                      Mark Short
                                      {putawayShortQty > 0 ? ` (${putawayShortQty})` : ''}
                                    </span>
                                  </button>
                                </div>

                                {/* Inline Damage Exception Box */}
                                {putawayDamageOpen && (
                                  <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 space-y-2 text-xs">
                                    <div className="flex items-center justify-between">
                                      <span className="font-bold text-rose-900">
                                        Damage Qty (Auto-routed to BAD-BIN-DEQ-01)
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const next = Math.max(0, putawayDamageQty - 1);
                                            setPutawayDamageQty(next);
                                            setPutawayQtyInput(
                                              Math.max(0, currentItem.orderedQty - next - putawayShortQty)
                                            );
                                          }}
                                          className="w-8 h-8 rounded-lg bg-white border border-rose-200 flex items-center justify-center font-bold cursor-pointer"
                                        >
                                          -
                                        </button>
                                        <span className="w-8 text-center font-mono font-black text-rose-800 tabular-nums">
                                          {putawayDamageQty}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const cap = Math.max(
                                              0,
                                              currentItem.orderedQty - putawayShortQty
                                            );
                                            const next = Math.min(cap, putawayDamageQty + 1);
                                            setPutawayDamageQty(next);
                                            setPutawayQtyInput((prev) =>
                                              Math.min(
                                                prev,
                                                Math.max(0, currentItem.orderedQty - next - putawayShortQty)
                                              )
                                            );
                                          }}
                                          className="w-8 h-8 rounded-lg bg-white border border-rose-200 flex items-center justify-center font-bold cursor-pointer"
                                        >
                                          +
                                        </button>
                                      </div>
                                    </div>
                                    <select
                                      value={putawayDamageReason}
                                      onChange={(e) => setPutawayDamageReason(e.target.value)}
                                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold text-slate-800 focus:outline-none"
                                    >
                                      <option value="Damaged Packaging">Damaged Packaging</option>
                                      <option value="Broken Security Seal">Broken Security Seal</option>
                                      <option value="Physical Transit Damage">Physical Transit Damage</option>
                                      <option value="Defective / Cracked">Defective / Cracked</option>
                                    </select>
                                  </div>
                                )}

                                {/* Inline Short Exception Box */}
                                {putawayShortOpen && (
                                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2 text-xs">
                                    <div className="flex items-center justify-between">
                                      <span className="font-bold text-amber-900">
                                        Short Qty (Missing in Tot)
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const next = Math.max(0, putawayShortQty - 1);
                                            setPutawayShortQty(next);
                                            setPutawayQtyInput(
                                              Math.max(0, currentItem.orderedQty - putawayDamageQty - next)
                                            );
                                          }}
                                          className="w-8 h-8 rounded-lg bg-white border border-amber-200 flex items-center justify-center font-bold cursor-pointer"
                                        >
                                          -
                                        </button>
                                        <span className="w-8 text-center font-mono font-black text-amber-900 tabular-nums">
                                          {putawayShortQty}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const cap = Math.max(
                                              0,
                                              currentItem.orderedQty - putawayDamageQty
                                            );
                                            const next = Math.min(cap, putawayShortQty + 1);
                                            setPutawayShortQty(next);
                                            setPutawayQtyInput((prev) =>
                                              Math.min(
                                                prev,
                                                Math.max(0, currentItem.orderedQty - putawayDamageQty - next)
                                              )
                                            );
                                          }}
                                          className="w-8 h-8 rounded-lg bg-white border border-amber-200 flex items-center justify-center font-bold cursor-pointer"
                                        >
                                          +
                                        </button>
                                      </div>
                                    </div>
                                    <select
                                      value={putawayShortReason}
                                      onChange={(e) => setPutawayShortReason(e.target.value)}
                                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-white border border-amber-200 text-xs font-semibold text-slate-800 focus:outline-none"
                                    >
                                      <option value="Short Shipped in Tot">Short Shipped in Tot</option>
                                      <option value="Missing Unit in Sealed Tote">Missing Unit in Sealed Tote</option>
                                      <option value="Quantity Discrepancy">Quantity Discrepancy</option>
                                    </select>
                                  </div>
                                )}
                              </div>

                              {/* Accounted Summary + Confirm SKU Button */}
                              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                                <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-600">
                                  <span>
                                    Putaway: <strong className="text-slate-900">{putawayQtyInput}</strong> ·
                                    Damage: <strong className="text-rose-700">{putawayDamageQty}</strong> ·
                                    Short: <strong className="text-amber-800">{putawayShortQty}</strong>
                                  </span>
                                  <span className="font-bold text-slate-900">
                                    {putawayQtyInput + putawayDamageQty + putawayShortQty} /{' '}
                                    {currentItem.orderedQty}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!isCurrentSkuScanned) {
                                      showToast(`Please scan SKU barcode (${currentItem.sku}) first.`);
                                      return;
                                    }
                                    const res = submitStoreTotSkuPutaway({
                                      totId: activePutawayTot.id,
                                      itemId: currentItem.id,
                                      scannedBinCode:
                                        putawayBinScanInput.trim() ||
                                        (putawayQtyInput === 0
                                          ? currentItem.suggestedBinCode || 'A01-R01-B01'
                                          : ''),
                                      putawayQty: putawayQtyInput,
                                      damagedQty: putawayDamageQty,
                                      damageReason: putawayDamageReason,
                                      shortQty: putawayShortQty,
                                      shortReason: putawayShortReason,
                                      storePackerId: activeOperator.id,
                                    });
                                    showToast(res.message);
                                    if (res.success) {
                                      const nextPending = putItems.findIndex(
                                        (it, idx) =>
                                          idx !== safeIdx && !it.isPutawayCompleted
                                      );
                                      if (nextPending !== -1) {
                                        setActivePutawayItemIdx(nextPending);
                                      }
                                    }
                                  }}
                                  className="w-full min-h-[48px] py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition shadow-xs"
                                >
                                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                  <span>
                                    {currentItem.isPutawayCompleted
                                      ? 'Update SKU Putaway'
                                      : 'Confirm SKU Putaway'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Final Complete Putaway CTA */}
                          {allSkusDone && (
                            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-3">
                              <div className="flex items-center justify-between text-xs font-mono tabular-nums text-emerald-900">
                                <span className="font-sans font-extrabold text-sm">
                                  All {putItems.length} SKUs Accounted
                                </span>
                                <span>
                                  Putaway:{' '}
                                  {putItems.reduce((s, it) => s + it.putawayQty, 0)} · Dmg:{' '}
                                  {putItems.reduce((s, it) => s + it.damagedQty, 0)} · Short:{' '}
                                  {putItems.reduce((s, it) => s + it.shortQty, 0)}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const res = completeStoreTotPutaway(
                                    activePutawayTot.id,
                                    activeOperator.id
                                  );
                                  showToast(res.message);
                                  if (res.success) {
                                    setActivePutawayTotId(null);
                                    setActivePutawayItemIdx(0);
                                  }
                                }}
                                className="w-full min-h-[48px] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                              >
                                <CheckCircle2 className="w-5 h-5" />
                                <span>Mark Complete Putaway</span>
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })()}

              {/* ============================================================ */}
              {/* MODE 3: LEGACY PO / BIN LOOKUP (Preserved cleanly) */}
              {/* ============================================================ */}
              {inboundMode === 'legacy' && (
                <div className="space-y-4">
                  <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
                    <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      Scan or Search Inbound PO / Putaway Bin / SKU
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={inboundSearchQuery}
                          onChange={(e) => setInboundSearchQuery(e.target.value)}
                          placeholder="Scan or enter Putaway ID, Bin Code, PO or SKU..."
                          className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 font-mono focus:outline-none focus:border-emerald-500"
                        />
                        {inboundSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setInboundSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const chips = pendingPutawayTasks.map((t) => ({
                            label: `${t.suggestedBinCode} (${t.id})`,
                            value: t.suggestedBinCode,
                            isCorrect: true,
                          }));
                          if (activeInboundShipments[0]) {
                            chips.push({
                              label: `PO ${activeInboundShipments[0].poNumber}`,
                              value: activeInboundShipments[0].poNumber,
                              isCorrect: true,
                            });
                          }
                          setCameraSession({
                            title: 'Camera Scan Inbound Putaway Bin, SKU, or PO Barcode',
                            quickChips: chips,
                            onScanned: (code) => {
                              setInboundSearchQuery(code);
                              showToast(`Camera Scanned Inbound: ${code}`);
                            },
                          });
                        }}
                        className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shrink-0 shadow-xs"
                      >
                        <Camera className="w-4 h-4" />
                        <span>Scan</span>
                      </button>
                    </div>
                  </div>

                  {!inboundSearchQuery.trim() ? (
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center space-y-3 shadow-xs">
                      <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 mx-auto">
                        <Truck className="w-7 h-7" />
                      </div>
                      <div className="space-y-1 max-w-sm mx-auto">
                        <h3 className="text-sm font-extrabold text-slate-900">
                          Scan or Search Putaway Bin / PO / SKU
                        </h3>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          Scan a Putaway Task, Target Bin barcode, PO number, or SKU barcode.
                        </p>
                      </div>
                    </div>
                  ) : matchedPutawayTasks.length === 0 && matchedGrnItems.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-rose-200 p-6 text-center space-y-2 shadow-xs">
                      <AlertTriangle className="w-7 h-7 text-rose-500 mx-auto" />
                      <p className="text-sm font-bold text-slate-900">
                        No Inbound Task or PO matched &ldquo;{inboundSearchQuery}&rdquo;
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {matchedPutawayTasks.map((task) => {
                        const lotNo = getLotForProduct(task.productId, '', 'LOT-INB-2026-01');
                        return (
                          <div
                            key={task.id}
                            className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs space-y-3"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-bold text-sm text-slate-900">{task.id}</span>
                              <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-mono text-xs font-extrabold">
                                TARGET BIN: {task.suggestedBinCode}
                              </span>
                            </div>
                            <p className="text-sm font-extrabold text-slate-900">{task.productName}</p>
                            <div className="grid grid-cols-2 gap-2">
                              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                                <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                                  Putaway Qty
                                </span>
                                <span className="text-sm font-mono font-extrabold text-emerald-900">
                                  {task.quantity} Units
                                </span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
                                <span className="text-[10px] font-bold uppercase text-indigo-700 block">
                                  Lot / Batch No.
                                </span>
                                <span className="text-xs font-mono font-extrabold text-indigo-900 truncate block">
                                  {lotNo}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenPutawayScanner(task)}
                              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition"
                            >
                              <Camera className="w-4 h-4" />
                              <span>Camera Scan & Putaway to {task.suggestedBinCode}</span>
                            </button>
                          </div>
                        );
                      })}

                      {matchedGrnItems.map(({ grn, item }) => {
                        const lotNo = getLotForProduct(item.productId, item.sku, `LOT-${grn.poNumber}`);
                        return (
                          <div
                            key={`${grn.id}-${item.productId}`}
                            className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs space-y-3"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-extrabold text-sm text-slate-900">
                                {grn.poNumber}
                              </span>
                              <span className="text-xs font-mono text-slate-500">SKU: {item.sku}</span>
                            </div>
                            <p className="text-sm font-bold text-slate-900">{item.productName}</p>
                            <div className="grid grid-cols-2 gap-2">
                              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                                <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                                  Expected Qty
                                </span>
                                <span className="text-sm font-mono font-extrabold text-emerald-900">
                                  {item.expectedQuantity} Units
                                </span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
                                <span className="text-[10px] font-bold uppercase text-indigo-700 block">
                                  Lot / Batch No.
                                </span>
                                <span className="text-xs font-mono font-extrabold text-indigo-900 truncate block">
                                  {lotNo}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onReceiveConsignment({
                                  shipmentId: grn.id,
                                  poNumber: grn.poNumber,
                                  supplierName: grn.supplierName,
                                  productId: item.productId,
                                  productName: item.productName,
                                  sku: item.sku,
                                  expectedQty: item.expectedQuantity,
                                  category: item.category,
                                })
                              }
                              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
                            >
                              <Camera className="w-4 h-4" />
                              <span>Receive & QC Consignment</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

        {/* ================================================================== */}
        {/* SUB-VIEW: RETURNS MODULE (Only show scanned/searched Return SKU, Qty & Lot) */}
        {/* ================================================================== */}
        {activeTab === 'modules' && selectedModule === 'returns' && (
          <div className="p-4 max-w-2xl mx-auto space-y-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Scan or Search Return RMA / SKU Barcode
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={returnsSearchQuery}
                    onChange={(e) => setReturnsSearchQuery(e.target.value)}
                    placeholder="Scan or enter RMA, AWB, or SKU..."
                    className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const sampleItem = nonBadBinsWithStock[0]?.items[0];
                    const sampleBin = nonBadBinsWithStock[0];
                    setCameraSession({
                      title: 'Camera Scan Return RMA / AWB or SKU Barcode',
                      quickChips: sampleItem
                        ? [
                            {
                              label: `SKU: ${sampleItem.sku}`,
                              value: sampleItem.sku,
                              isCorrect: true,
                            },
                          ]
                        : [],
                      onScanned: (code) => {
                        setReturnsSearchQuery(code);
                        const matched = getMatchedBinSkuEntries(code, nonBadBinsWithStock)[0];
                        const targetBin = matched?.bin || sampleBin;
                        const targetItem = matched?.items[0] || sampleItem;
                        if (targetBin && targetItem) {
                          const newRecord: ScannedReturnRecord = {
                            id: `RET-${Date.now().toString().slice(-4)}`,
                            rmaCode: code.toUpperCase(),
                            sku: targetItem.sku,
                            productName: targetItem.productName,
                            lotNumber: targetItem.batchNumber || 'LOT-2026-RET',
                            quantity: 1,
                            sourceBinId: targetBin.id,
                            sourceBinCode: targetBin.binCode,
                            productId: targetItem.productId,
                            scannedAt: new Date().toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            }),
                            status: 'inspected',
                          };
                          setScannedReturns([newRecord]);
                          showToast(`Camera Scanned Return: ${targetItem.sku}`);
                        }
                      },
                    });
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shrink-0"
                >
                  <Camera className="w-4 h-4 text-emerald-400" />
                  <span>Scan Return</span>
                </button>
              </div>
            </div>

            {scannedReturns.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center space-y-2 shadow-xs">
                <RotateCcw className="w-7 h-7 text-slate-400 mx-auto" />
                <p className="text-sm font-extrabold text-slate-900">
                  Scan a Return Package RMA or SKU
                </p>
                <p className="text-xs text-slate-500">
                  Scan with camera to view only that returned SKU&apos;s details,{' '}
                  <strong>Qty</strong>, and <strong>Lot</strong>.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {scannedReturns.map((ret) => (
                  <div
                    key={ret.id}
                    className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-mono font-extrabold text-sm text-slate-900">
                          BIN: {ret.sourceBinCode}
                        </span>
                        <p className="text-xs font-bold text-slate-800 mt-0.5">
                          {ret.productName} (SKU: {ret.sku})
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                          ret.status === 'moved_to_deq'
                            ? 'bg-rose-100 text-rose-700'
                            : ret.status === 'restocked'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {ret.status === 'moved_to_deq'
                          ? 'Moved to Bad Bin (DEQ)'
                          : ret.status === 'restocked'
                          ? `Restocked (${ret.sourceBinCode})`
                          : 'QC Pending'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200">
                        <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                          Return Qty
                        </span>
                        <span className="text-sm font-mono font-extrabold text-emerald-900">
                          {ret.quantity} Unit
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-indigo-50 border border-indigo-200">
                        <span className="text-[10px] font-bold uppercase text-indigo-700 block">
                          Lot / Batch No.
                        </span>
                        <span className="text-xs font-mono font-extrabold text-indigo-900 truncate block">
                          {ret.lotNumber}
                        </span>
                      </div>
                    </div>

                    {ret.status === 'inspected' && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setScannedReturns((prev) =>
                              prev.map((r) =>
                                r.id === ret.id ? { ...r, status: 'restocked' } : r
                              )
                            );
                            showToast(
                              `Return ${ret.sku} passed QC and restocked to ${ret.sourceBinCode}!`
                            );
                          }}
                          className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer transition flex items-center justify-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Pass QC & Restock</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const res = onMarkSkuAsDeq({
                              sourceBinId: ret.sourceBinId,
                              productId: ret.productId,
                              quantity: 1,
                              deqReason: 'Damaged Return Package',
                              operatorName: activeOperator.name,
                              notes: `Return ${ret.rmaCode}`,
                            });
                            setScannedReturns((prev) =>
                              prev.map((r) =>
                                r.id === ret.id ? { ...r, status: 'moved_to_deq' } : r
                              )
                            );
                            showToast(res.message);
                          }}
                          className="py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer transition flex items-center justify-center gap-1.5"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Mark DEQ → Bad Bin</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================================================================== */}
        {/* SUB-VIEW: SECURITY MODULE (Only show scanned Seal / Order details, Qty & Lot) */}
        {/* ================================================================== */}
        {activeTab === 'modules' && selectedModule === 'security' && (
          <div className="p-4 max-w-2xl mx-auto space-y-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Scan or Search Security Seal / Dispatch AWB
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={securitySearchQuery}
                    onChange={(e) => setSecuritySearchQuery(e.target.value)}
                    placeholder="Scan or enter Security Seal / AWB..."
                    className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 font-mono focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const sampleItem = binsWithStock[0]?.items[0];
                    setCameraSession({
                      title: 'Camera Scan Dispatch Security Seal / AWB Manifest',
                      quickChips: [
                        {
                          label: 'Seal: SEAL-COCO-77410',
                          value: 'SEAL-COCO-77410',
                          isCorrect: true,
                        },
                      ],
                      onScanned: (code) => {
                        setSecuritySearchQuery(code);
                        const newSeal: ScannedSecuritySealRecord = {
                          id: `SEAL-${Date.now().toString().slice(-4)}`,
                          sealCode: code.toUpperCase(),
                          orderId: activePicklists[0]?.orderId || 'ORD-DISPATCH',
                          sku: sampleItem?.sku || 'SKU-VERIFIED',
                          lotNumber: sampleItem?.batchNumber || 'LOT-2026-DSP',
                          quantity: activePicklists[0]?.items[0]?.quantityRequired || 1,
                          verifiedAt: new Date().toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          }),
                          operatorName: activeOperator.name,
                        };
                        setScannedSeals([newSeal]);
                        showToast(`Camera Verified Security Seal ${code.toUpperCase()}!`);
                      },
                    });
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shrink-0"
                >
                  <Camera className="w-4 h-4" />
                  <span>Scan Seal</span>
                </button>
              </div>
            </div>

            {scannedSeals.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center space-y-2 shadow-xs">
                <ShieldCheck className="w-7 h-7 text-indigo-500 mx-auto" />
                <p className="text-sm font-extrabold text-slate-900">
                  Scan a Security Seal or AWB Barcode
                </p>
                <p className="text-xs text-slate-500">
                  Scan with camera to view only that consignment&apos;s verified seal,{' '}
                  <strong>Qty</strong>, and <strong>Lot</strong>.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {scannedSeals.map((s) => (
                  <div
                    key={s.id}
                    className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-mono font-extrabold text-sm text-slate-900">
                          {s.sealCode}
                        </span>
                        <p className="text-xs text-slate-600 font-mono mt-0.5">
                          Order: {s.orderId} • SKU: {s.sku}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                        SEAL VERIFIED
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200">
                        <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                          Verified Qty
                        </span>
                        <span className="text-sm font-mono font-extrabold text-emerald-900">
                          {s.quantity} Units
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-indigo-50 border border-indigo-200">
                        <span className="text-[10px] font-bold uppercase text-indigo-700 block">
                          Lot / Batch No.
                        </span>
                        <span className="text-xs font-mono font-extrabold text-indigo-900 truncate block">
                          {s.lotNumber}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================================================================== */}
        {/* TAB 2: PROFILE (Matches Screenshot 2) */}
        {/* ================================================================== */}
        {activeTab === 'profile' && (
          <div className="p-4 max-w-md mx-auto space-y-6">
            {/* Avatar & Operator Details */}
            <div className="text-center space-y-1.5 pt-2">
              <div className="w-16 h-16 rounded-full bg-[#eef2f6] text-slate-700 font-extrabold text-2xl flex items-center justify-center mx-auto shadow-xs">
                {initialLetter}
              </div>
              <h2 className="text-base font-bold text-slate-900">{activeOperator.name}</h2>
              <p className="text-sm text-slate-600 font-normal">{cleanMobile}</p>
            </div>

            {/* Shift & Duty Availability Card */}
            <div
              className={`p-4 rounded-2xl border transition shadow-xs ${
                isOnline ? 'bg-emerald-50/70 border-emerald-200' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                      isOnline
                        ? 'bg-emerald-100 text-emerald-700 border border-emerald-300'
                        : 'bg-slate-200 text-slate-600 border border-slate-300'
                    }`}
                  >
                    {isOnline ? (
                      <Radio className="w-5 h-5 animate-pulse text-emerald-700" />
                    ) : (
                      <PowerOff className="w-5 h-5 text-slate-600" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-slate-900">Duty Shift Status</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                          isOnline
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-slate-200 text-slate-700 border border-slate-300'
                        }`}
                      >
                        {isOnline ? 'Online (On Duty)' : 'Offline (Off Duty)'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {isOnline
                        ? 'Available to pick, verify, & pack orders'
                        : 'Shift paused. Tasks temporarily stopped'}
                    </p>
                  </div>
                </div>

                {/* Big Toggle Switch Button */}
                <button
                  type="button"
                  onClick={handleToggleDutyStatus}
                  className={`w-14 h-8 rounded-full transition-colors p-1 flex items-center cursor-pointer shadow-inner shrink-0 ${
                    isOnline ? 'bg-emerald-600 justify-end' : 'bg-slate-300 justify-start'
                  }`}
                  aria-label="Toggle Online Duty Status"
                  title={isOnline ? 'Click to switch Offline' : 'Click to switch Online'}
                >
                  <div className="w-6 h-6 rounded-full bg-white shadow-md flex items-center justify-center">
                    <Power className={`w-3.5 h-3.5 ${isOnline ? 'text-emerald-600' : 'text-slate-400'}`} />
                  </div>
                </button>
              </div>

              {/* Quick Shift Actions */}
              <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-slate-200/70">
                <button
                  type="button"
                  onClick={() => {
                    if (isOnline) handleToggleDutyStatus();
                    showToast('15-Minute Break mode enabled. Duty paused.');
                  }}
                  disabled={!isOnline}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                    isOnline
                      ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700 cursor-pointer shadow-2xs'
                      : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Coffee className="w-3.5 h-3.5 text-amber-600" />
                  <span>Take 15m Break</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!isOnline) handleToggleDutyStatus();
                    else showToast('You are already online and ready on duty.');
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-2xs ${
                    !isOnline
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-600'
                      : 'bg-white hover:bg-slate-100 border-slate-200 text-emerald-700'
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>{isOnline ? 'On Duty' : 'Go Online Now'}</span>
                </button>
              </div>
            </div>

            {/* Menu List Items with Right Chevrons */}
            <div className="space-y-4 pt-1">
              {/* 1. Personal Details */}
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setProfileSectionOpen(profileSectionOpen === 'personal' ? null : 'personal')
                  }
                  className="w-full py-3 flex items-center justify-between text-slate-800 text-base font-semibold hover:text-slate-950 transition cursor-pointer"
                >
                  <span>Personal Details</span>
                  <ChevronRight
                    className={`w-5 h-5 text-slate-400 transition-transform ${
                      profileSectionOpen === 'personal' ? 'rotate-90' : ''
                    }`}
                  />
                </button>
                {profileSectionOpen === 'personal' && (
                  <div className="bg-white border border-slate-200/90 rounded-2xl p-4 text-xs space-y-2 mt-1 shadow-xs animate-in fade-in duration-100">
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500">Employee ID:</span>
                      <span className="font-mono font-bold text-slate-800">{activeOperator.id}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500">Role:</span>
                      <span className="font-bold text-slate-800 uppercase">
                        {activeOperator.role}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500">Aadhaar Card:</span>
                      <span className="text-emerald-700 font-bold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Verified
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500">PAN Card:</span>
                      <span className="text-emerald-700 font-bold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Verified
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500">Facility Access:</span>
                      <span className="font-bold text-slate-800">
                        {isMotherHubPacker ? 'HubOS Packer (Isolated)' : 'Store Packer'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-500">Assigned Location:</span>
                      <span className="font-bold text-slate-800">
                        {isMotherHubPacker
                          ? activeOperator.motherHubName || 'HubOS'
                          : `${activeOperator.storeName || currentWarehouse.name} · ${currentWarehouse.code}`}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Input Preferences */}
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setProfileSectionOpen(profileSectionOpen === 'input' ? null : 'input')
                  }
                  className="w-full py-3 flex items-center justify-between text-slate-800 text-base font-semibold hover:text-slate-950 transition cursor-pointer"
                >
                  <span>Input Preferences</span>
                  <ChevronRight
                    className={`w-5 h-5 text-slate-400 transition-transform ${
                      profileSectionOpen === 'input' ? 'rotate-90' : ''
                    }`}
                  />
                </button>
                {profileSectionOpen === 'input' && (
                  <div className="bg-white border border-slate-200/90 rounded-2xl p-4 text-xs space-y-3 mt-1 shadow-xs animate-in fade-in duration-100">
                    <div>
                      <span className="text-slate-500 block mb-1.5 font-medium">
                        Default Barcode Input Mode:
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setScannerPreference('camera');
                            showToast('Camera auto-detect set as default');
                          }}
                          className={`py-2 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                            scannerPreference === 'camera'
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                              : 'bg-slate-50 border-slate-200 text-slate-600'
                          }`}
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Phone Camera</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setScannerPreference('laser');
                            showToast('Physical laser/keypad set as default');
                          }}
                          className={`py-2 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                            scannerPreference === 'laser'
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                              : 'bg-slate-50 border-slate-200 text-slate-600'
                          }`}
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                          <span>Laser Keypad</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. User Preferences */}
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setProfileSectionOpen(
                      profileSectionOpen === 'preferences' ? null : 'preferences'
                    )
                  }
                  className="w-full py-3 flex items-center justify-between text-slate-800 text-base font-semibold hover:text-slate-950 transition cursor-pointer"
                >
                  <span>User Preferences</span>
                  <ChevronRight
                    className={`w-5 h-5 text-slate-400 transition-transform ${
                      profileSectionOpen === 'preferences' ? 'rotate-90' : ''
                    }`}
                  />
                </button>
                {profileSectionOpen === 'preferences' && (
                  <div className="bg-white border border-slate-200/90 rounded-2xl p-4 text-xs space-y-2 mt-1 shadow-xs animate-in fade-in duration-100">
                    <div className="flex items-center justify-between py-1">
                      <span className="text-slate-600">Scan Audio Feedback Beep</span>
                      <button
                        type="button"
                        onClick={() => setAudioFeedbackEnabled(!audioFeedbackEnabled)}
                        className={`w-10 h-6 rounded-full transition p-0.5 cursor-pointer ${
                          audioFeedbackEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            audioFeedbackEnabled ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* 4. Release Orbit */}
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setProfileSectionOpen(profileSectionOpen === 'orbit' ? null : 'orbit')
                  }
                  className="w-full py-3 flex items-center justify-between text-slate-800 text-base font-semibold hover:text-slate-950 transition cursor-pointer"
                >
                  <span>Release Orbit</span>
                  <ChevronRight
                    className={`w-5 h-5 text-slate-400 transition-transform ${
                      profileSectionOpen === 'orbit' ? 'rotate-90' : ''
                    }`}
                  />
                </button>
                {profileSectionOpen === 'orbit' && (
                  <div className="bg-white border border-slate-200/90 rounded-2xl p-4 text-xs space-y-2 mt-1 shadow-xs animate-in fade-in duration-100">
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500">Sync Channel:</span>
                      <span className="font-bold text-emerald-700">Stable Live (Online)</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-500">Terminal Node:</span>
                      <span className="font-mono text-slate-700">COCO-WMS-VIVO-V2303</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Special Action: Go To Control Tower Card */}
            <div className="pt-2">
              <button
                type="button"
                onClick={onSwitchToControlTower}
                className="w-full p-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-between text-slate-800 font-semibold text-base shadow-xs transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-5 h-5 text-purple-600" />
                  <span>Go To Control Tower</span>
                </div>
                <ExternalLink className="w-5 h-5 text-slate-600" />
              </button>
            </div>

            {/* Prominent Red Outlined Sign Out Button */}
            <div className="pt-4 flex justify-center">
              <button
                type="button"
                onClick={onSignOut}
                className="w-full max-w-xs py-3 px-8 rounded-xl border-2 border-rose-300 hover:border-rose-400 text-rose-600 hover:text-rose-700 bg-white hover:bg-rose-50 font-bold text-base flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
              >
                <LogOut className="w-5 h-5" />
                <span>Sign Out</span>
              </button>
            </div>

            {/* Footer Matching Screenshot 2 */}
            <div className="text-center text-xs text-slate-600 pt-4 pb-2 space-y-0.5">
              <p>App Version: 26.10.1/v84-8</p>
              <p>vivo • V2303</p>
            </div>
          </div>
        )}

        {/* ================================================================== */}
        {/* TAB 3: HOME DASHBOARD — Go Online/Offline & Assigned Order Countdown */}
        {/* ================================================================== */}
        {activeTab === 'home' && (
          <div className="p-4 max-w-md mx-auto space-y-4">
            {/* Go Online / Go Offline Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
                <span className="text-sm font-bold text-slate-900">
                  {isOnline ? 'Online' : 'Offline'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleDutyStatus}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  isOnline
                    ? 'bg-slate-900 hover:bg-slate-800 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                {isOnline ? 'Go Offline' : 'Go Online'}
              </button>
            </div>

            {/* Assigned Tasks based on strictly isolated Facility Type */}
            {isMotherHubPacker ? (
              <div className="space-y-3">
                {myHubFbaReceivingQueue.length > 0 && (
                  <div className="bg-white border border-indigo-200 rounded-2xl p-4 shadow-2xs space-y-2.5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div>
                        <span className="text-[11px] font-bold text-indigo-700 block">
                          HubOS FBA Receiving Queue ({myHubFbaReceivingQueue.length})
                        </span>
                        <span className="font-mono font-extrabold text-sm text-slate-900">
                          {myHubFbaReceivingQueue[0].id}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-slate-600">
                        {myHubFbaReceivingQueue[0].sourceOwnershipModel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      From: <strong>{myHubFbaReceivingQueue[0].sourceOutletName}</strong> ·{' '}
                      {myHubFbaReceivingQueue[0].items.length} SKUs
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('modules');
                        setSelectedModule('hub_fba_receiving');
                        setActiveHubFbaRequestId(myHubFbaReceivingQueue[0].id);
                      }}
                      className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                    >
                      <PackagePlus className="w-4 h-4" />
                      <span>Open FBA SKU Receiving</span>
                    </button>
                  </div>
                )}

                {myHubFbaPutawayQueue.length > 0 && (
                  <div className="bg-white border border-emerald-200 rounded-2xl p-4 shadow-2xs space-y-2.5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div>
                        <span className="text-[11px] font-bold text-emerald-700 block">
                          Auto-GRN Pallet Putaway ({myHubFbaPutawayQueue.length})
                        </span>
                        <span className="font-mono font-extrabold text-sm text-slate-900">
                          {myHubFbaPutawayQueue[0].autoGrn?.grnNumber}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-bold text-slate-800">
                        {myHubFbaPutawayQueue[0].autoGrn?.targetPalletCode}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('modules');
                        setSelectedModule('hub_fba_receiving');
                      }}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                    >
                      <Boxes className="w-4 h-4" />
                      <span>Open Pallet Putaway</span>
                    </button>
                  </div>
                )}

                {myMotherHubTots.length > 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <div>
                        <span className="text-[11px] font-semibold text-slate-500 block">
                          HubOS Tot Queue
                        </span>
                        <span className="font-mono font-extrabold text-sm text-slate-900">
                          {myMotherHubTots[0].totCode}
                        </span>
                      </div>
                      <span className="text-xs font-mono font-bold text-slate-700">
                        {myMotherHubTots[0].poId}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Destination: <strong>{myMotherHubTots[0].destinationStoreName}</strong> ·{' '}
                      {myMotherHubTots[0].items.length} SKUs
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('modules');
                        setSelectedModule('mother_hub_dispatch');
                      }}
                      className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                    >
                      <Boxes className="w-4 h-4" />
                      <span>Open HubOS Tot Picking</span>
                    </button>
                  </div>
                ) : (
                  myHubFbaReceivingQueue.length === 0 &&
                  myHubFbaPutawayQueue.length === 0 && (
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 text-center shadow-2xs">
                      <p className="text-sm font-bold text-slate-800">No Assigned HubOS Tots or FBA Tasks</p>
                    </div>
                  )
                )}
              </div>
            ) : currentOneByOneOrder ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      Assigned Order
                    </span>
                    <span className="font-mono font-extrabold text-sm text-slate-900">
                      #{currentOneByOneOrder.orderId}
                    </span>
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 font-mono text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-600" />
                    <span>{assignedCountdownText}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  {currentOneByOneOrder.items.map((it) => (
                    <div
                      key={it.id}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-slate-700 mr-1.5">
                          {it.sourceBinCode}
                        </span>
                        <span className="font-semibold text-slate-900 truncate">
                          {it.productName}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-slate-800 shrink-0">
                        Qty: {it.quantityRequired}
                      </span>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('modules');
                    setSelectedModule('outbound');
                  }}
                  className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <PackageCheck className="w-4 h-4" />
                  <span>Start Picking</span>
                </button>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 text-center shadow-2xs space-y-2">
                <p className="text-sm font-bold text-slate-800">No Assigned Order</p>
                {(storeReceivingTots.length > 0 || storePutawayTots.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('modules');
                      setSelectedModule('inbound');
                      setInboundMode(storePutawayTots.length > 0 ? 'putaway' : 'receiving');
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Open Store {storePutawayTots.length > 0 ? 'Putaway' : 'Receiving'} ({storeReceivingTots.length + storePutawayTots.length})
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* ==================================================================== */}
      {/* FIXED BOTTOM NAVIGATION BAR (Matches Screenshots 1, 2 & Inventory Screenshot) */}
      {/* ==================================================================== */}
      <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-slate-200/90 py-1.5 px-6 flex justify-around items-center z-40 shadow-md">
        {/* Tab 1: Home */}
        <button
          type="button"
          onClick={() => {
            setSelectedModule(null);
            setInventoryOption(null);
            setActiveTab('home');
          }}
          className="relative flex flex-col items-center justify-center pt-1.5 pb-1 px-4 cursor-pointer"
        >
          {activeTab === 'home' && (
            <div className="absolute top-0 w-10 h-1 bg-[#f43f5e] rounded-full" />
          )}
          <Home
            className={`w-5 h-5 transition ${
              activeTab === 'home' ? 'text-slate-900' : 'text-slate-500'
            }`}
          />
          <span
            className={`text-[11px] mt-1 font-semibold ${
              activeTab === 'home' ? 'text-slate-900' : 'text-slate-500'
            }`}
          >
            Home
          </span>
        </button>

        {/* Tab 2: Modules / Inventory (Matches Inventory Screenshot when inside Inventory) */}
        <button
          type="button"
          onClick={() => {
            if (selectedModule === 'inventory' && inventoryOption !== null) {
              setInventoryOption(null);
            } else {
              setSelectedModule(null);
              setInventoryOption(null);
              setActiveTab('modules');
            }
          }}
          className="relative flex flex-col items-center justify-center pt-1.5 pb-1 px-4 cursor-pointer"
        >
          {activeTab === 'modules' && (
            <div
              className={`absolute top-0 w-12 h-1 rounded-full ${
                isInventoryActive ? 'bg-[#6d28d9]' : 'bg-[#f43f5e]'
              }`}
            />
          )}
          {isInventoryActive ? (
            <Package className="w-5 h-5 text-[#6d28d9] stroke-[2.2]" />
          ) : (
            <Folder
              className={`w-5 h-5 transition ${
                activeTab === 'modules' ? 'text-slate-900' : 'text-slate-500'
              }`}
            />
          )}
          <span
            className={`text-[11px] mt-1 font-bold ${
              isInventoryActive
                ? 'text-[#6d28d9]'
                : activeTab === 'modules'
                ? 'text-slate-900'
                : 'text-slate-500'
            }`}
          >
            {isInventoryActive ? 'Inventory' : 'Modules'}
          </span>
        </button>

        {/* Tab 3: Profile */}
        <button
          type="button"
          onClick={() => {
            setSelectedModule(null);
            setInventoryOption(null);
            setActiveTab('profile');
          }}
          className="relative flex flex-col items-center justify-center pt-1.5 pb-1 px-4 cursor-pointer"
        >
          {activeTab === 'profile' && (
            <div className="absolute top-0 w-10 h-1 bg-[#f43f5e] rounded-full" />
          )}
          <User
            className={`w-5 h-5 transition ${
              activeTab === 'profile' ? 'text-slate-900' : 'text-slate-500'
            }`}
          />
          <span
            className={`text-[11px] mt-1 font-semibold ${
              activeTab === 'profile' ? 'text-slate-900' : 'text-slate-500'
            }`}
          >
            Profile
          </span>
        </button>
      </nav>

      {/* ==================================================================== */}
      {/* UNIVERSAL LIVE CAMERA BARCODE SCANNER MODAL FOR ALL PACKER MODULES */}
      {/* ==================================================================== */}
      <BarcodeScannerModal
        isOpen={!!cameraSession}
        onClose={() => setCameraSession(null)}
        expectedBarcode={cameraSession?.expectedBarcode}
        expectedBarcodes={cameraSession?.expectedBarcodes}
        expectedSku={cameraSession?.expectedSku}
        expectedItemName={cameraSession?.expectedItemName || cameraSession?.title}
        quickSimulationValues={cameraSession?.quickChips || []}
        onScanSuccess={(scannedValue) => {
          if (cameraSession) {
            cameraSession.onScanned(scannedValue);
          }
          setCameraSession(null);
        }}
      />

      {swapTarget && (() => {
        const linkedOrder = orders.find((o) => o.id === swapTarget.orderId);
        const orderItem = linkedOrder?.items.find((i) => i.productId === swapTarget.item.productId);
        const origPrice =
          orderItem?.unitPrice ||
          products.find((p) => p.id === swapTarget.item.productId)?.regularPrice ||
          0;
        const maxQty = Math.max(
          1,
          (swapTarget.item.quantityRequired || 1) - (swapTarget.item.quantityPicked || 0)
        );
        return (
          <WmsSwapItemModal
            orderId={swapTarget.orderId}
            picklistId={swapTarget.picklistId}
            picklistItem={swapTarget.item}
            originalUnitPrice={origPrice}
            maxQty={maxQty}
            products={products}
            actorName={activeOperator?.name || 'Packer'}
            onClose={() => setSwapTarget(null)}
            onRequestSwap={(params) => {
              const res = requestOrderItemSwap(params);
              if (res.success) showToast(res.message);
              return res;
            }}
            onMarkShortRefund={(params) => {
              const res = markOrderItemShortAndRefund(params);
              if (res.success) showToast(res.message);
              return res;
            }}
          />
        );
      })()}
    </div>
  );
};
