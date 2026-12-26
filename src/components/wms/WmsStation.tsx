import React, { useState, useMemo, useEffect } from 'react';
import {
  Boxes,
  MapPin,
  ClipboardList,
  PackageCheck,
  Truck,
  RotateCcw,
  ArrowLeft,
  QrCode,
  CheckCircle2,
  Search,
  Sparkles,
  Navigation,
  Printer,
  User,
  Eye,
  X,
  Check,
  Package,
  PackagePlus,
  Layers,
  ShieldCheck,
  Lock,
  Sliders,
  UserPlus,
  Edit,
  Smartphone,
  KeyRound,
  Copy,
  Phone,
  XCircle,
  Building2,
  FileText,
  History,
  UserX,
  Clock,
  MoreVertical,
  ChevronDown,
  FileSpreadsheet,
  Upload,
  Download,
  Plus,
  ArrowLeftRight,
  AlertTriangle,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { getProductEans } from '../../utils/ean';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { PackerBarcodeScanPanel } from './PackerBarcodeScanPanel';
import { PackerOnboardingManager } from './PackerOnboardingManager';
import { PackerMobileLayout } from './PackerMobileLayout';
import { WarehouseBinManagerModal } from './WarehouseBinManagerModal';
import { BulkBinExcelModal } from './BulkBinExcelModal';
import {
  exportBinsToExcel,
  downloadBinCreateExcelTemplate,
} from '../../utils/binExcelUtils';
import { WmsTransactionLogModal } from './WmsTransactionLogModal';
import { AdminOrderAutomationModal } from '../admin/AdminOrderAutomationModal';
import { ExpressShipmentAwbModal } from '../admin/ExpressShipmentAwbModal';
import { WmsSwapItemModal } from './WmsSwapItemModal';
import {
  WmsPicklist,
  WmsPicklistItem,
  WmsPackingDetails,
  WmsPutawayTask,
  WarehouseBin,
  ProductCategory,
  WmsPermissions,
  WmsTransactionCategory,
} from '../../types';

interface WmsStationProps {
  onBackToAdmin?: () => void;
  onBackToStore?: () => void;
  initialOrderId?: string | null;
  initialOpenPackerLogin?: boolean;
}

export const WmsStation: React.FC<WmsStationProps> = ({
  onBackToAdmin,
  onBackToStore,
  initialOrderId,
  initialOpenPackerLogin = false,
}) => {
  const {
    products,
    orders,
    outlets,
    activeOutletId,
    setActiveOutletId,
    currentUser,
    currentRole,
    isAuthenticated,
    wmsWarehouses,
    wmsAisles,
    wmsBins,
    wmsStaff,
    wmsPackerRequests,
    wmsPicklists,
    wmsInboundShipments,
    wmsPutawayTasks,
    activeWmsWarehouseId,
    setActiveWmsWarehouseId,
    routeOrderToWms,
    assignPicklist,
    scanVerifyPicklistItem,
    requestOrderItemSwap,
    markOrderItemShortAndRefund,
    markPicklistPacked,
    confirmPutaway,
    receiveInboundItem,
    adjustBinStock,
    moveSkuBetweenBins,
    markSkuAsDeq,
    packerLoginOtps,
    generatePackerLoginOtp,
    verifyPackerLoginOtp,
    wmsHierarchyRequests,
    wmsTransactionLogs,
    requestWarehouseHierarchyChange,
    toggleWarehouseBinStatus,
    reviewWarehouseHierarchyRequest,
    restoreWmsAndStoreToDefault,
    updateStaffShiftStatus,
    settings,
    rejectUpiPayment,
    pendingOrderConfirmation,
    setPendingOrderConfirmation,
    confirmOrderPayment,
    confirmOrderAcceptance,
    pendingExpressShipmentOrder,
    setPendingExpressShipmentOrder,
    createExpressShipmentAndAWB,
    onDutyPackers,
    supplyChainPOs,
    receiveSupplyChainPO,
    pickupCounters,
    assignPutawayTask,
    assignInboundShipment,
    assignSupplyChainPoOperator,
    motherHubTots,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  // Main 4 Tabs
  const [activeTab, setActiveTab] = useState<'picklists' | 'floormap' | 'putaway' | 'packing'>('picklists');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedAisleCode, setSelectedAisleCode] = useState<string>('all');
  const [showBulkBinExcelModal, setShowBulkBinExcelModal] = useState(false);

  // Full-Screen Modals inside WMS
  const [fullScreenPicklistId, setFullScreenPicklistId] = useState<string | null>(() => {
    if (initialOrderId) {
      const found = wmsPicklists.find((p) => p.orderId === initialOrderId);
      return found ? found.id : null;
    }
    return null;
  });
  const [fullScreenPackingPicklistId, setFullScreenPackingPicklistId] = useState<string | null>(null);
  const [viewingPackingTaskId, setViewingPackingTaskId] = useState<string | null>(null);
  const [viewingPutawayTaskId, setViewingPutawayTaskId] = useState<string | null>(null);
  const [viewingInboundGrnId, setViewingInboundGrnId] = useState<string | null>(null);
  const [viewingSupplyChainPoId, setViewingSupplyChainPoId] = useState<string | null>(null);
  const [fullScreenBinId, setFullScreenBinId] = useState<string | null>(null);
  const [showPackingSlipModal, setShowPackingSlipModal] = useState<WmsPicklist | null>(null);
  const [swapModalTarget, setSwapModalTarget] = useState<{
    picklist: WmsPicklist;
    item: WmsPicklistItem;
  } | null>(null);

  // Inbound Receiving Modal
  const [receivingConsignment, setReceivingConsignment] = useState<{
    shipmentId: string;
    poNumber: string;
    supplierName: string;
    productId: string;
    productName: string;
    sku: string;
    expectedQty: number;
    category: ProductCategory;
  } | null>(null);
  const [receivedCount, setReceivedCount] = useState<number>(10);
  const [qcCount, setQcCount] = useState<number>(10);

  // Packing Form State
  const [boxType, setBoxType] = useState<WmsPackingDetails['boxType']>('Carton Medium');
  const [grossWeightKg, setGrossWeightKg] = useState<number>(0.65);
  const [packerName, setPackerName] = useState<string>('Raju Verma (Packer)');
  const [securitySealCode, setSecuritySealCode] = useState<string>(
    `SEAL-${Math.floor(1000 + Math.random() * 9000)}`
  );
  const [trackingAwb, setTrackingAwb] = useState<string>(
    `AWB-JE-${Math.floor(100000 + Math.random() * 900000)}`
  );
  const [packetId, setPacketId] = useState<string>(
    `PKT-${Math.floor(100000 + Math.random() * 900000)}`
  );
  const [selectedContainerType, setSelectedContainerType] = useState<'pouch' | 'carton' | 'both'>('pouch');
  const [bagId, setBagId] = useState<string>(
    `BAG-${Math.floor(1000 + Math.random() * 9000)}`
  );
  const [cartonBoxId, setCartonBoxId] = useState<string>(
    `CTN-${Math.floor(1000 + Math.random() * 9000)}`
  );
  const [selectedPickupCounterId, setSelectedPickupCounterId] = useState<string>('CTR-01');

  // Camera / Barcode Scanner Modal State
  const [scannerModalState, setScannerModalState] = useState<{
    isOpen: boolean;
    picklistId?: string;
    itemId?: string;
    expectedBarcode?: string;
    expectedBarcodes?: string[];
    expectedSku?: string;
    expectedItemName?: string;
    putawayTaskId?: string;
    targetBinId?: string;
  }>({ isOpen: false });

  // Active Operator & Access Permissions Control
  const [activeOperatorId, setActiveOperatorId] = useState<string>(() => {
    const supervisor = wmsStaff.find((s) => s.role === 'supervisor');
    return supervisor ? supervisor.id : (wmsStaff[0]?.id || 'staff-picker-03');
  });
  const [showPackerManagerModal, setShowPackerManagerModal] = useState<boolean>(false);
  const [packerManagerInitialMode, setPackerManagerInitialMode] = useState<
    'requests' | 'new_request' | 'staff_permissions'
  >('requests');

  // Hierarchy Master & Transaction Log Modals State
  const [showHierarchyManagerModal, setShowHierarchyManagerModal] = useState<boolean>(false);
  const [showTransactionLogModal, setShowTransactionLogModal] = useState<boolean>(false);
  const [transactionLogInitialCategory, setTransactionLogInitialCategory] = useState<
    WmsTransactionCategory | 'all'
  >('all');

  // Packer Mobile + Store OTP Login & Store Desk OTP Viewer State
  const [showPackerLoginModal, setShowPackerLoginModal] = useState<boolean>(initialOpenPackerLogin);
  const [showStoreDeskOtpsModal, setShowStoreDeskOtpsModal] = useState<boolean>(false);
  const [showAdminMenu, setShowAdminMenu] = useState<boolean>(false);
  const [loginMobile, setLoginMobile] = useState<string>('');
  const [enteredOtp, setEnteredOtp] = useState<string>('');
  const [loginOtpRequested, setLoginOtpRequested] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [otpCopiedSessionId, setOtpCopiedSessionId] = useState<string | null>(null);

  // Bin Audit (Quantity Adjustment) State
  const [isAuditingBin, setIsAuditingBin] = useState<boolean>(false);
  const [auditSelectedProductId, setAuditSelectedProductId] = useState<string>('');
  const [auditNewQuantity, setAuditNewQuantity] = useState<number>(0);
  const [auditReason, setAuditReason] = useState<string>('Physical count reconciliation');

  // Restore to Default Modal & Toast
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const isSuperAdmin = currentRole === 'super_admin';

  // FulfillmentOS access is restricted strictly to COCO stores (Super Admin can inspect any COCO warehouse)
  const cocoWarehouses = useMemo(() => {
    const filtered = wmsWarehouses.filter((wh) => {
      const o = outlets.find((x) => x.id === wh.outletId);
      return !o || o.ownershipModel === 'COCO';
    });
    return filtered.length > 0 ? filtered : wmsWarehouses;
  }, [wmsWarehouses, outlets]);

  const activeUserOutlet = useMemo(() => {
    return outlets.find((o) => o.id === (currentUser?.storeId || activeOutletId));
  }, [outlets, currentUser?.storeId, activeOutletId]);

  const isNonCocoStoreBlocked = useMemo(() => {
    if (isSuperAdmin) return false;
    if (!activeUserOutlet) return false;
    return activeUserOutlet.ownershipModel !== 'COCO';
  }, [isSuperAdmin, activeUserOutlet]);

  // Current Warehouse & Operator
  const currentWarehouse = useMemo(() => {
    return (
      cocoWarehouses.find((w) => w.id === activeWmsWarehouseId) ||
      cocoWarehouses[0] ||
      wmsWarehouses[0]
    );
  }, [cocoWarehouses, wmsWarehouses, activeWmsWarehouseId]);

  const currentStoreId = useMemo(() => {
    return currentWarehouse?.outletId || activeOutletId || 'out_hazratganj';
  }, [currentWarehouse?.outletId, activeOutletId]);

  // Strictly isolate staff to the selected store / warehouse, ALWAYS guaranteeing a Store Desk Supervisor entry
  const activeStaff = useMemo(() => {
    const storeStaff = wmsStaff.filter(
      (s) =>
        (s.status === 'active' || !s.status) &&
        (s.assignedWarehouseId === currentWarehouse?.id || s.storeId === currentStoreId)
    );
    const hasSupervisor = storeStaff.some((s) => s.role === 'supervisor');
    if (hasSupervisor) return storeStaff;

    const fallbackSupervisor = {
      id: `staff_sup_${currentWarehouse?.id || 'default'}`,
      name: `${currentWarehouse?.name || 'Store'} Desk`,
      role: 'supervisor' as const,
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80',
      shiftStatus: 'online' as const,
      assignedWarehouseId: currentWarehouse?.id || 'wh_hazratganj_coco',
      storeId: currentStoreId,
      facilityType: 'store' as const,
      pickedOrdersToday: 0,
      packedOrdersToday: 0,
      avgPickTimeMinutes: 0,
      pickRatePerHour: 60,
      accuracyScore: 100,
      status: 'active' as const,
      permissions: {
        orderPicking: true,
        binAudit: true,
        putaway: true,
        receiving: true,
      },
    };
    return [fallbackSupervisor, ...storeStaff];
  }, [wmsStaff, currentWarehouse?.id, currentWarehouse?.name, currentStoreId]);

  const [isPackerLoggedIn, setIsPackerLoggedIn] = useState<boolean>(false);

  const activeOperator = useMemo(() => {
    if (isPackerLoggedIn) {
      const loggedInMatch =
        wmsStaff.find((s) => s.id === activeOperatorId) ||
        activeStaff.find((s) => s.id === activeOperatorId);
      if (loggedInMatch) return loggedInMatch;
    }
    return (
      activeStaff.find((s) => s.id === activeOperatorId) ||
      activeStaff.find((s) => s.role === 'supervisor') ||
      activeStaff[0]
    );
  }, [wmsStaff, activeStaff, activeOperatorId, isPackerLoggedIn]);

  const isPacker = useMemo(() => {
    return (
      isPackerLoggedIn ||
      Boolean(
        activeOperator &&
          (activeOperator.role === 'packer' || activeOperator.role === 'picker') &&
          activeOperator.id !== 'staff-picker-03'
      )
    );
  }, [isPackerLoggedIn, activeOperator]);

  const operatorPermissions: WmsPermissions = useMemo(() => {
    return (
      activeOperator?.permissions || {
        orderPicking: true,
        binAudit: false,
        putaway: false,
        receiving: false,
      }
    );
  }, [activeOperator]);

  const pendingHierarchyApprovalsCount = useMemo(() => {
    return wmsHierarchyRequests.filter(
      (r) => r.status === 'pending_admin_approval' && r.warehouseId === currentWarehouse?.id
    ).length;
  }, [wmsHierarchyRequests, currentWarehouse?.id]);

  const pendingPackerRequestsCount = useMemo(() => {
    return wmsPackerRequests.filter(
      (r) =>
        r.status === 'pending' &&
        (r.warehouseId === currentWarehouse?.id || r.storeId === currentStoreId)
    ).length;
  }, [wmsPackerRequests, currentWarehouse?.id, currentStoreId]);

  const activeStoreOtps = useMemo(() => {
    return packerLoginOtps.filter(
      (s) =>
        !s.isUsed &&
        ((s.warehouseId && s.warehouseId === currentWarehouse?.id) ||
          (s.storeId && s.storeId === currentStoreId) ||
          (!s.warehouseId && !s.storeId && currentWarehouse?.id === 'wh_hazratganj_coco'))
    );
  }, [packerLoginOtps, currentWarehouse?.id, currentStoreId]);

  const handleAskOtpToStore = () => {
    setLoginError(null);
    const mobileToUse = loginMobile.trim();
    if (!mobileToUse) {
      setLoginError('Please enter your mobile number');
      return;
    }
    const res = generatePackerLoginOtp(mobileToUse);
    if (res.success && res.otp) {
      setLoginOtpRequested(true);
      setEnteredOtp('');
      showToast('OTP requested from Store Desk.');
    } else {
      setLoginError(res.message);
    }
  };

  const handleVerifyPackerLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const res = verifyPackerLoginOtp(loginMobile, enteredOtp);
    if (res.success && res.staff) {
      setActiveOperatorId(res.staff.id);
      setPackerName(res.staff.name);
      setIsPackerLoggedIn(true);
      setShowPackerLoginModal(false);
      setLoginOtpRequested(false);
      setLoginMobile('');
      setEnteredOtp('');
      showToast(`Logged in as ${res.staff.name}`);
    } else {
      setLoginError(res.message);
    }
  };


  // Active Full-Screen Objects
  const activeFullScreenPicklist = useMemo(() => {
    if (!fullScreenPicklistId) return null;
    return wmsPicklists.find((p) => p.id === fullScreenPicklistId) || null;
  }, [wmsPicklists, fullScreenPicklistId]);

  const activeFullScreenPackingPicklist = useMemo(() => {
    if (!fullScreenPackingPicklistId) return null;
    return wmsPicklists.find((p) => p.id === fullScreenPackingPicklistId) || null;
  }, [wmsPicklists, fullScreenPackingPicklistId]);

  const activeFullScreenBin = useMemo(() => {
    if (!fullScreenBinId) return null;
    return wmsBins.find((b) => b.id === fullScreenBinId) || null;
  }, [wmsBins, fullScreenBinId]);

  const activeViewingPackingTask = useMemo(() => {
    if (!viewingPackingTaskId) return null;
    return wmsPicklists.find((p) => p.id === viewingPackingTaskId) || null;
  }, [wmsPicklists, viewingPackingTaskId]);

  const activeViewingPutawayTask = useMemo(() => {
    if (!viewingPutawayTaskId) return null;
    return wmsPutawayTasks.find((t) => t.id === viewingPutawayTaskId) || null;
  }, [wmsPutawayTasks, viewingPutawayTaskId]);

  const activeViewingInboundGrn = useMemo(() => {
    if (!viewingInboundGrnId) return null;
    return wmsInboundShipments.find((g) => g.id === viewingInboundGrnId) || null;
  }, [wmsInboundShipments, viewingInboundGrnId]);

  const activeViewingSupplyChainPo = useMemo(() => {
    if (!viewingSupplyChainPoId) return null;
    return supplyChainPOs.find((p) => p.id === viewingSupplyChainPoId) || null;
  }, [supplyChainPOs, viewingSupplyChainPoId]);

  // Strictly isolate picklists, putaways, inbound shipments & POs to currentWarehouse / currentStoreId
  const warehousePicklists = useMemo(() => {
    return wmsPicklists.filter((pl) => pl.warehouseId === currentWarehouse?.id);
  }, [wmsPicklists, currentWarehouse?.id]);

  const activePicklists = useMemo(() => {
    return warehousePicklists.filter(
      (pl) => pl.status === 'picking' || pl.status === 'assigned' || pl.status === 'unassigned'
    );
  }, [warehousePicklists]);

  const pastCompletedPicklistsCount = useMemo(() => {
    return warehousePicklists.filter(
      (pl) =>
        pl.status === 'picked' ||
        pl.status === 'packed' ||
        pl.status === 'ready_for_dispatch' ||
        pl.status === 'dispatched'
    ).length;
  }, [warehousePicklists]);

  // Filtered Picklists (Operates strictly on active picking & assigned orders for this store)
  const filteredPicklists = useMemo(() => {
    return activePicklists.filter((pl) => {
      if (statusFilter !== 'all' && pl.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          pl.id.toLowerCase().includes(q) ||
          pl.orderId.toLowerCase().includes(q) ||
          (pl.assignedPickerName || '').toLowerCase().includes(q) ||
          pl.items.some(
            (i) =>
              i.productName.toLowerCase().includes(q) ||
              i.sourceBinCode.toLowerCase().includes(q) ||
              i.sku.toLowerCase().includes(q)
          )
        );
      }
      return true;
    });
  }, [activePicklists, statusFilter, searchQuery]);

  const warehousePutawayTasks = useMemo(() => {
    return wmsPutawayTasks.filter((t) => {
      const matchesCurrentWhBin = wmsBins.some(
        (b) => b.warehouseId === currentWarehouse?.id && b.binCode === t.suggestedBinCode
      );
      if (currentWarehouse?.id === 'wh_hazratganj_coco') {
        return matchesCurrentWhBin || !t.id.includes('__wh_');
      }
      return t.id.includes(`__${currentWarehouse?.id}`) || false;
    });
  }, [wmsPutawayTasks, wmsBins, currentWarehouse?.id]);

  const activePutawayTasks = useMemo(() => {
    return warehousePutawayTasks.filter(
      (t) => t.status === 'suggested' || t.status === 'in_transit'
    );
  }, [warehousePutawayTasks]);

  const warehouseInboundShipments = useMemo(() => {
    return wmsInboundShipments.filter((s) => s.warehouseId === currentWarehouse?.id);
  }, [wmsInboundShipments, currentWarehouse?.id]);

  const activeInboundShipments = useMemo(() => {
    return warehouseInboundShipments.filter((s) => s.status !== 'completed');
  }, [warehouseInboundShipments]);

  const warehouseSupplyChainPOs = useMemo(() => {
    return supplyChainPOs.filter(
      (p) => (p.destinationId || 'out_hazratganj') === currentStoreId
    );
  }, [supplyChainPOs, currentStoreId]);

  // Filtered Bins
  const filteredBins = useMemo(() => {
    return wmsBins.filter((b) => {
      if (b.warehouseId !== currentWarehouse.id) return false;
      if (selectedAisleCode !== 'all' && b.aisleCode !== selectedAisleCode) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          b.binCode.toLowerCase().includes(q) ||
          b.aisleCode.toLowerCase().includes(q) ||
          b.items.some(
            (it) =>
              it.productName.toLowerCase().includes(q) ||
              it.sku.toLowerCase().includes(q)
          )
        );
      }
      return true;
    });
  }, [wmsBins, currentWarehouse.id, selectedAisleCode, searchQuery]);

  // Quick KPI Counts
  const stats = useMemo(() => {
    const pendingPicking = activePicklists.length;
    const readyForPacking = warehousePicklists.filter((p) => p.status === 'picked').length;
    const packedCount = warehousePicklists.filter(
      (p) => p.status === 'packed' || p.status === 'ready_for_dispatch' || p.status === 'dispatched'
    ).length;
    const pendingPutaway = activePutawayTasks.length;
    const totalBins = wmsBins.filter((b) => b.warehouseId === currentWarehouse.id).length;

    return { pendingPicking, readyForPacking, packedCount, pendingPutaway, totalBins };
  }, [activePicklists.length, warehousePicklists, activePutawayTasks.length, wmsBins, currentWarehouse.id]);

  // Dynamic modules provided by admin to this packer (or all 4 modules if Store Desk / Supervisor)
  const allowedTabs = useMemo(() => {
    if (!isPacker) {
      return [
        { id: 'picklists' as const, label: `1. Picklists (${activePicklists.length})`, icon: ClipboardList },
        { id: 'packing' as const, label: `2. Packing & Dispatch (${stats.readyForPacking})`, icon: PackageCheck },
        { id: 'floormap' as const, label: `3. Racks & Bins (${stats.totalBins})`, icon: Navigation },
        { id: 'putaway' as const, label: `4. Receiving & Putaway (${stats.pendingPutaway})`, icon: Truck },
      ];
    }

    const tabs: { id: 'picklists' | 'packing' | 'floormap' | 'putaway'; label: string; icon: any }[] = [];
    if (operatorPermissions.orderPicking) {
      tabs.push({ id: 'picklists', label: `1. Picklists (${activePicklists.length})`, icon: ClipboardList });
      tabs.push({ id: 'packing', label: `2. Packing & Dispatch (${stats.readyForPacking})`, icon: PackageCheck });
    }
    if (operatorPermissions.binAudit) {
      tabs.push({ id: 'floormap', label: `3. Racks & Bins (Audit) (${stats.totalBins})`, icon: Navigation });
    }
    if (operatorPermissions.putaway || operatorPermissions.receiving) {
      tabs.push({ id: 'putaway', label: `4. Receiving & Putaway (${stats.pendingPutaway})`, icon: Truck });
    }
    return tabs;
  }, [isPacker, operatorPermissions, wmsPicklists.length, stats]);

  // Automatically keep activeTab on a permitted module
  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.some((t) => t.id === activeTab)) {
      setActiveTab(allowedTabs[0].id);
    }
  }, [allowedTabs, activeTab]);

  // Orders not yet routed to WMS
  const unroutedOrders = useMemo(() => {
    const routedOrderIds = new Set(wmsPicklists.map((p) => p.orderId));
    return orders.filter(
      (o) =>
        !routedOrderIds.has(o.id) &&
        !['delivered', 'cancelled', 'returned', 'refunded'].includes(o.orderStatus)
    );
  }, [orders, wmsPicklists]);

  // Handlers
  const handleExecuteRestore = () => {
    void confirmAction({
      action: 'restore WMS and store data to default configuration',
      module: 'warehouse_wms',
      variant: 'danger',
      onConfirm: () => {
        const result = restoreWmsAndStoreToDefault();
        setShowRestoreModal(false);
        showToast(result.message);
        return result;
      },
    });
  };

  const handleOpenScannerForPickItem = (picklist: WmsPicklist, item: WmsPicklistItem) => {
    const matchedProd = products.find(
      (p) => p.id === item.productId || p.sku.toLowerCase() === item.sku.toLowerCase()
    );
    const eans = Array.from(
      new Set([item.barcode, ...getProductEans(matchedProd)].filter(Boolean) as string[])
    );
    setScannerModalState({
      isOpen: true,
      picklistId: picklist.id,
      itemId: item.id,
      expectedBarcode: eans[0] || item.barcode,
      expectedBarcodes: eans,
      expectedSku: item.sku,
      expectedItemName: item.productName,
    });
  };

  const handleQuickVerifyPickItem = (picklist: WmsPicklist, item: WmsPicklistItem) => {
    const res = scanVerifyPicklistItem(picklist.id, item.id, item.barcode || item.sku);
    showToast(res.message);
  };

  const handleOpenScannerForPutaway = (task: WmsPutawayTask) => {
    const matchedProd = products.find(
      (p) => p.id === task.productId || p.sku.toLowerCase() === task.sku.toLowerCase()
    );
    const eans = Array.from(
      new Set([task.barcode, ...getProductEans(matchedProd)].filter(Boolean) as string[])
    );
    setScannerModalState({
      isOpen: true,
      putawayTaskId: task.id,
      targetBinId: task.suggestedBinId,
      expectedBarcode: eans[0] || task.barcode,
      expectedBarcodes: eans,
      expectedSku: task.sku,
      expectedItemName: `Putaway: ${task.productName} → ${task.suggestedBinCode}`,
    });
  };

  const handleScanSuccess = (scannedCode: string) => {
    if (scannerModalState.picklistId && scannerModalState.itemId) {
      const res = scanVerifyPicklistItem(
        scannerModalState.picklistId,
        scannerModalState.itemId,
        scannedCode
      );
      showToast(res.message);
    } else if (scannerModalState.putawayTaskId && scannerModalState.targetBinId) {
      const res = confirmPutaway(
        scannerModalState.putawayTaskId,
        scannerModalState.targetBinId,
        scannedCode
      );
      showToast(res.message);
    }
  };

  const handleConfirmPacking = (picklist: WmsPicklist) => {
    const finalPacketId =
      packetId.trim() || `PKT-${Math.floor(100000 + Math.random() * 900000)}`;
    const finalBagId =
      selectedContainerType === 'pouch' || selectedContainerType === 'both'
        ? bagId.trim() || `BAG-${Math.floor(1000 + Math.random() * 9000)}`
        : undefined;
    const finalCartonBoxId =
      selectedContainerType === 'carton' || selectedContainerType === 'both'
        ? cartonBoxId.trim() || `CTN-${Math.floor(1000 + Math.random() * 9000)}`
        : undefined;
    const chosenCounter =
      pickupCounters.find((c) => c.id === selectedPickupCounterId) || pickupCounters[0];
    const nowIso = new Date().toISOString();

    const packingDetails: WmsPackingDetails = {
      boxType,
      containerType: selectedContainerType,
      tareWeightKg: selectedContainerType === 'pouch' ? 0.05 : 0.25,
      grossWeightKg: Number(grossWeightKg) || 0.65,
      dimensionsCm:
        selectedContainerType === 'pouch'
          ? { length: 20, width: 15, height: 4 }
          : { length: 30, width: 22, height: 14 },
      packerName,
      packedAt: nowIso,
      trackingAwbNumber: trackingAwb,
      securitySealCode,
      packetId: finalPacketId,
      bagId: finalBagId,
      cartonBoxId: finalCartonBoxId,
      pickupCounterId: chosenCounter?.id,
      pickupCounterNumber: chosenCounter?.counterNumber || 'Counter #1',
      pickupCounterName: chosenCounter?.counterName || 'Order Pickup Counter',
    };

    void confirmAction({
      action: `mark picklist ${picklist.id} as packed and generate packing slip`,
      module: 'warehouse_wms',
      targetId: picklist.id,
      onConfirm: () => {
        const res = markPicklistPacked(picklist.id, packingDetails);
        setFullScreenPackingPicklistId(null);
        showToast(res.message);
        setShowPackingSlipModal({ ...picklist, packingDetails, status: 'packed' });

        setPacketId(`PKT-${Math.floor(100000 + Math.random() * 900000)}`);
        setBagId(`BAG-${Math.floor(1000 + Math.random() * 9000)}`);
        setCartonBoxId(`CTN-${Math.floor(1000 + Math.random() * 9000)}`);
        setSecuritySealCode(`SEAL-${Math.floor(1000 + Math.random() * 9000)}`);
        setTrackingAwb(`AWB-JE-${Math.floor(100000 + Math.random() * 900000)}`);
        return res;
      },
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'packed':
      case 'ready_for_dispatch':
      case 'dispatched':
      case 'putaway_completed':
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase tracking-wide">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            {status.replace(/_/g, ' ')}
          </span>
        );
      case 'picked':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200 uppercase tracking-wide">
            <PackageCheck className="w-3.5 h-3.5 text-purple-600" />
            Picked (Ready to Pack)
          </span>
        );
      case 'picking':
      case 'putaway_in_progress':
      case 'in_transit':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 uppercase tracking-wide">
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            {status.replace(/_/g, ' ')}
          </span>
        );
      case 'assigned':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 uppercase tracking-wide">
            <User className="w-3.5 h-3.5 text-blue-600" />
            {status.replace(/_/g, ' ')}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200 uppercase tracking-wide">
            {status.replace(/_/g, ' ')}
          </span>
        );
    }
  };

  const handleCloseStation = () => {
    if (onBackToAdmin) onBackToAdmin();
    else if (onBackToStore) onBackToStore();
    else if (typeof window !== 'undefined' && window.history) window.history.back();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#f8fafc] text-slate-800 flex flex-col w-screen h-screen overflow-hidden font-sans select-none">
      {toastMessage && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[75] max-w-md w-[92%] bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg border border-slate-700 flex items-center justify-between gap-3 text-xs font-semibold animate-in fade-in duration-150">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>
      )}

      {isPacker ? (
        <PackerMobileLayout
          activeOperator={activeOperator}
          operatorPermissions={operatorPermissions}
          currentWarehouse={currentWarehouse}
          activePicklists={activePicklists}
          wmsPicklists={wmsPicklists}
          wmsBins={wmsBins}
          wmsPutawayTasks={wmsPutawayTasks}
          wmsInboundShipments={wmsInboundShipments}
          onOpenPicklist={(id) => setFullScreenPicklistId(id)}
          onOpenPackingDesk={(id) => setFullScreenPackingPicklistId(id)}
          onQuickVerifyItem={(picklistId, itemId, code) => {
            const res = scanVerifyPicklistItem(picklistId, itemId, code);
            showToast(res.message);
          }}
          onOpenBin={(id) => setFullScreenBinId(id)}
          onOpenPutawayScanner={(task) => handleOpenScannerForPutaway(task)}
          onReceiveConsignment={(s) => setReceivingConsignment(s)}
          onMoveSkuBetweenBins={moveSkuBetweenBins}
          onMarkSkuAsDeq={markSkuAsDeq}
          onSignOut={() => {
            const signedOutName = activeOperator?.name || 'Packer';
            setIsPackerLoggedIn(false);
            const supervisor =
              activeStaff.find((s) => s.role === 'supervisor') || activeStaff[0];
            if (supervisor) {
              setActiveOperatorId(supervisor.id);
            }
            setLoginMobile('');
            setEnteredOtp('');
            setLoginOtpRequested(false);
            setLoginError(null);

            const isStandalonePackerSession =
              initialOpenPackerLogin || !isAuthenticated || currentRole === 'customer';
            if (isStandalonePackerSession) {
              setShowPackerLoginModal(true);
            }
            showToast(`Signed out ${signedOutName} from Packer Station.`);
          }}
          onSwitchToControlTower={() => {
            setIsPackerLoggedIn(false);
            const supervisor =
              activeStaff.find((s) => s.role === 'supervisor') || activeStaff[0];
            if (supervisor) {
              setActiveOperatorId(supervisor.id);
            }
            showToast('Returned to Store Desk Control Tower');
          }}
          onToggleShiftStatus={(newStatus) => {
            if (activeOperator?.id) {
              const res = updateStaffShiftStatus(activeOperator.id, newStatus);
              showToast(res.message);
            }
          }}
          showToast={showToast}
        />
      ) : isNonCocoStoreBlocked ? (
        <div className="flex flex-col items-center justify-center flex-1 p-6 bg-slate-50">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-600">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-extrabold text-slate-900">
                FullfilmentOS is Restricted to COCO Stores
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                <strong>{activeUserOutlet?.name}</strong> operates under the{' '}
                <span className="font-mono font-bold text-slate-900">
                  {activeUserOutlet?.ownershipModel}
                </span>{' '}
                model. Direct FullfilmentOS access is available exclusively for company-owned COCO stores.
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                To sell inventory through FullfilmentOS, send your stock via an{' '}
                <strong>FBA Inbound Request to HubOS</strong> for SKU scan receiving, Auto-GRN, and pallet putaway.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={handleCloseStation}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Go Back &amp; Raise FBA Request in HubOS</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginError(null);
                  setShowPackerLoginModal(true);
                }}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Packer OTP Login</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* ==================================================================== */
        /* STORE DESK / SUPERVISOR VIEW (Clean Light Theme) */
        /* ==================================================================== */
        <div className="flex flex-col flex-1 overflow-hidden">
          {/* TOP FULL-SCREEN HEADER BAR - PRO ENTERPRISE WMS (NON-OVERLAPPING & RESPONSIVE) */}
          <header className="bg-white border-b border-slate-200 px-3 sm:px-6 py-2 shrink-0 shadow-2xs relative z-30">
            <div className="flex items-center justify-between gap-2 sm:gap-4 max-w-7xl mx-auto">
              {/* Left Brand & Warehouse Selector */}
              <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
                <button
                  type="button"
                  onClick={handleCloseStation}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold transition cursor-pointer shrink-0"
                  title="Exit FullfilmentOS"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-rose-600" />
                  <span className="hidden sm:inline">Exit</span>
                </button>

                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold shrink-0">
                    <Boxes className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-xs sm:text-sm font-extrabold text-slate-900 tracking-tight whitespace-nowrap">
                      FullfilmentOS
                    </h1>
                    <div className="flex items-center gap-1">
                      <MapPin className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-emerald-600 shrink-0" />
                      <select
                        aria-label="Select COCO Store Warehouse"
                        value={currentWarehouse?.id || activeWmsWarehouseId}
                        disabled={
                          currentUser?.role === 'store_manager' &&
                          currentRole !== 'super_admin'
                        }
                        onChange={(e) => {
                          const nextWhId = e.target.value;
                          setActiveWmsWarehouseId(nextWhId);
                          const matchedWh = cocoWarehouses.find((w) => w.id === nextWhId);
                          if (matchedWh?.outletId) {
                            setActiveOutletId(matchedWh.outletId);
                          }
                          const matchedOutlet = outlets.find(
                            (o) => o.id === matchedWh?.outletId
                          );
                          showToast(
                            `Switched Store to: ${
                              matchedOutlet?.name || matchedWh?.name || nextWhId
                            }`
                          );
                        }}
                        className="bg-transparent text-[10px] sm:text-[11px] font-bold text-slate-700 border-none p-0 focus:outline-none cursor-pointer truncate max-w-[130px] sm:max-w-xs"
                      >
                        {cocoWarehouses.map((wh) => {
                          const storeObj = outlets.find((o) => o.id === wh.outletId);
                          const label = storeObj
                            ? `${storeObj.name} (${storeObj.code || wh.code})`
                            : `${wh.name} (${wh.code})`;
                          return (
                            <option
                              key={wh.id}
                              value={wh.id}
                              className="bg-white text-slate-800"
                            >
                              {label}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Centralized Key Module - STORE OTP DESK BUTTON */}
              <div className="flex items-center justify-center flex-1 max-w-xs sm:max-w-sm px-1 min-w-0">
                <button
                  type="button"
                  onClick={() => setShowStoreDeskOtpsModal(true)}
                  className={`w-full py-1 sm:py-1.5 px-2.5 rounded-xl border flex items-center justify-between gap-1.5 sm:gap-2 transition cursor-pointer shadow-2xs ${
                    activeStoreOtps.length > 0
                      ? 'bg-amber-500 text-white border-amber-600 hover:bg-amber-600'
                      : 'bg-amber-50 hover:bg-amber-100/80 border-amber-200 text-amber-900'
                  }`}
                  title="Store Desk OTP Center: View active packer login codes"
                >
                  <div className="flex items-center gap-1.5 min-w-0 truncate">
                    <div
                      className={`w-5 h-5 sm:w-6 sm:h-6 rounded-md sm:rounded-lg flex items-center justify-center shrink-0 ${
                        activeStoreOtps.length > 0 ? 'bg-amber-600 text-white' : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      <KeyRound className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </div>
                    <div className="text-left min-w-0 truncate">
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wide truncate">
                          Store OTP Desk
                        </span>
                        {activeStoreOtps.length > 0 && (
                          <span className="px-1 py-0.2 rounded-full text-[9px] font-extrabold bg-white text-amber-700 shrink-0">
                            {activeStoreOtps.length}
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-[9px] sm:text-[10px] truncate hidden sm:block ${
                          activeStoreOtps.length > 0 ? 'text-amber-100' : 'text-amber-700'
                        }`}
                      >
                        {activeStoreOtps.length > 0
                          ? `Packer ${activeStoreOtps[0].packerName}`
                          : 'Packer Login OTP Queue'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {activeStoreOtps.length > 0 && (
                      <span className="font-mono font-extrabold text-[11px] sm:text-xs px-1.5 py-0.5 rounded bg-white text-slate-900 shadow-2xs">
                        {activeStoreOtps[0].otp}
                      </span>
                    )}
                    <span
                      className={`text-[10px] sm:text-[11px] font-bold whitespace-nowrap ${
                        activeStoreOtps.length > 0 ? 'text-white' : 'text-amber-800'
                      }`}
                    >
                      Open →
                    </span>
                  </div>
                </button>
              </div>

              {/* Right Controls - Desktop Quick Buttons & Mobile Overflow Dropdown */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {/* Desktop view buttons */}
                <button
                  type="button"
                  onClick={() => {
                    setLoginError(null);
                    setShowPackerLoginModal(true);
                  }}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer shadow-2xs shrink-0"
                  title="Packer enters mobile number and asks OTP to store"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Packer Portal</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowHierarchyManagerModal(true)}
                  className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-indigo-700 border border-slate-200 text-xs font-bold transition cursor-pointer shadow-2xs shrink-0"
                  title="Admin & Store: Add, edit, delete Warehouse, Floor/Aisles, and Bins"
                >
                  <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Bins & Floors</span>
                  {pendingHierarchyApprovalsCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500 text-white">
                      {pendingHierarchyApprovalsCount}
                    </span>
                  )}
                </button>

                {/* Supervisor Switcher */}
                <div className="hidden sm:flex items-center gap-1 pl-1.5 border-l border-slate-200">
                  <img
                    src={activeOperator?.avatar}
                    alt={activeOperator?.name}
                    className="w-6 h-6 rounded-full object-cover border border-slate-300 shrink-0"
                  />
                  <select
                    value={activeOperator?.id || activeOperatorId}
                    onChange={(e) => {
                      const newId = e.target.value;
                      setActiveOperatorId(newId);
                      const selectedStaff = activeStaff.find((s) => s.id === newId);
                      if (
                        selectedStaff &&
                        (selectedStaff.role === 'packer' || selectedStaff.role === 'picker')
                      ) {
                        setIsPackerLoggedIn(true);
                        showToast(
                          `Switched to Packer Station: ${selectedStaff.name} (Access limited to Admin-assigned modules)`
                        );
                      }
                    }}
                    className="bg-transparent text-slate-800 font-bold text-xs focus:outline-none cursor-pointer max-w-[90px] sm:max-w-[120px] truncate"
                  >
                    {activeStaff.map((s) => {
                      const isStaffOnline = s.shiftStatus !== 'offline';
                      const facilityTag = s.facilityType === 'mother_hub' ? 'HubOS' : 'Store';
                      return (
                        <option key={s.id} value={s.id} className="bg-white text-slate-900">
                          {isStaffOnline ? '●' : '○'} {s.name} ({facilityTag} {s.role} • {isStaffOnline ? 'Online' : 'Offline'})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Mobile & Tablet Dropdown Menu Button */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowAdminMenu(!showAdminMenu)}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer flex items-center gap-1 border border-slate-200"
                    title="More Admin Actions"
                  >
                    <MoreVertical className="w-4 h-4 text-slate-700" />
                    <span className="hidden sm:inline text-[11px]">Menu</span>
                  </button>

                  {/* Dropdown Menu Popover */}
                  {showAdminMenu && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setShowAdminMenu(false)}
                      />
                      <div className="absolute right-0 top-full mt-1.5 w-60 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 animate-in fade-in slide-in-from-top-1 text-slate-800 text-xs">
                        <div className="px-3 py-1.5 border-b border-slate-100 font-bold text-slate-500 text-[10px] uppercase tracking-wider">
                          WMS Administration
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setShowAdminMenu(false);
                            setShowPackerLoginModal(true);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer font-semibold"
                        >
                          <Smartphone className="w-4 h-4 text-emerald-600" />
                          <span>Packer OTP Login Portal</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowAdminMenu(false);
                            setShowHierarchyManagerModal(true);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer font-semibold"
                        >
                          <div className="flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-indigo-600" />
                            <span>Master Bins & Floors</span>
                          </div>
                          {pendingHierarchyApprovalsCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500 text-white">
                              {pendingHierarchyApprovalsCount}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowAdminMenu(false);
                            setTransactionLogInitialCategory('all');
                            setShowTransactionLogModal(true);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer font-semibold"
                        >
                          <FileText className="w-4 h-4 text-slate-600" />
                          <span>Transaction Log & History</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowAdminMenu(false);
                            setPackerManagerInitialMode('requests');
                            setShowPackerManagerModal(true);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer font-semibold"
                        >
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-emerald-600" />
                            <span>Packer User Requests</span>
                          </div>
                          {pendingPackerRequestsCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500 text-white">
                              {pendingPackerRequestsCount}
                            </span>
                          )}
                        </button>

                        <div className="border-t border-slate-100 my-1 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setShowAdminMenu(false);
                              setShowRestoreModal(true);
                            }}
                            className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer text-slate-500"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restore WMS to Default</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </header>

          {/* Toast Feedback Banner */}
          {toastMessage && (
            <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 flex items-center justify-between text-xs font-semibold text-emerald-800 shrink-0">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{toastMessage}</span>
              </div>
              <button onClick={() => setToastMessage(null)} className="text-emerald-700 hover:text-emerald-900 cursor-pointer">
                ✕
              </button>
            </div>
          )}

          {/* Module Navigation & Search Bar (HORIZONTALLY SCROLLABLE & RESPONSIVE) */}
          <div className="bg-white border-b border-slate-200 px-3 sm:px-6 py-2 flex flex-col md:flex-row md:items-center justify-between gap-2 shrink-0">
            {/* Scrollable Horizontal Tab Bar */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 max-w-full">
              {allowedTabs.map((tab) => {
                const Icon = tab.icon;
                const isTabActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setStatusFilter('all');
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      isTabActive
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Compact Search Bar */}
            <div className="relative w-full md:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Order, Bin, SKU..."
                className="w-full pl-8 pr-7 py-1.5 bg-slate-50 text-slate-900 placeholder-slate-400 text-xs rounded-xl border border-slate-200 focus:outline-none focus:bg-white focus:border-emerald-500"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

      {/* ==================================================================== */}
      {/* SCROLLABLE FULL-SCREEN BODY */}
      {/* ==================================================================== */}
      <main className="flex-1 overflow-y-auto p-3 sm:p-6">
        <div className="max-w-6xl mx-auto space-y-4">
          {/* ================================================================ */}
          {/* TAB 1: PICKLISTS — CLEAN & CLEAR LIST */}
          {/* Shows: Picklist / Order ID & Date | Status | Action Button */}
          {/* ================================================================ */}
          {activeTab === 'picklists' && (!isPacker || operatorPermissions.orderPicking) && (
            <div className="space-y-4">
              {/* Filter Bar: Only Picking & Assigned Active Queue */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white p-3 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold uppercase transition cursor-pointer ${
                      statusFilter === 'all'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Active Work ({activePicklists.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter('picking')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold uppercase transition cursor-pointer ${
                      statusFilter === 'picking'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Picking ({activePicklists.filter((p) => p.status === 'picking').length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter('assigned')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold uppercase transition cursor-pointer ${
                      statusFilter === 'assigned'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Assigned ({activePicklists.filter((p) => p.status === 'assigned').length})
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTransactionLogInitialCategory('order_picking');
                      setShowTransactionLogModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-emerald-800 border border-slate-200 text-xs font-bold transition cursor-pointer"
                    title="View completed & packed orders archived in Transaction Log"
                  >
                    <FileText className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Past & Packed Orders ({pastCompletedPicklistsCount}) in Log</span>
                  </button>
                </div>
              </div>

              {/* Clean Table / Card List — ID, Assign, Status, View Only */}
              <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
                <div className="hidden sm:grid sm:grid-cols-12 gap-4 px-5 py-3 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <div className="col-span-4">ID</div>
                  <div className="col-span-3">Assign</div>
                  <div className="col-span-3">Status</div>
                  <div className="col-span-2 text-right">View</div>
                </div>

                <div className="divide-y divide-slate-100">
                  {filteredPicklists.length === 0 ? (
                    <div className="p-10 text-center text-slate-500 text-sm">
                      No matching picklists found.
                    </div>
                  ) : (
                    filteredPicklists.map((pl, idx) => {
                      const isFinished = ['picked', 'packed', 'ready_for_dispatch', 'dispatched'].includes(pl.status);
                      const assigneeLabel = isFinished
                        ? pl.packingDetails?.packerName || pl.assignedPickerName || pl.assignedPackerName || 'Completed'
                        : pl.assignedPickerName || pl.assignedPackerName || 'Unassigned';
                      const isUnassigned = assigneeLabel === 'Unassigned';

                      return (
                        <div
                          key={`${pl.id}-${pl.orderId}-${idx}`}
                          className="p-4 sm:px-5 sm:py-3.5 flex flex-wrap sm:grid sm:grid-cols-12 gap-3 items-center justify-between hover:bg-slate-50/70 transition"
                        >
                          {/* 1. ID */}
                          <div className="sm:col-span-4 min-w-0">
                            <span className="font-mono font-extrabold text-sm text-slate-900 block truncate">
                              {pl.orderId}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 block">
                              {pl.id}
                            </span>
                          </div>

                          {/* 2. Assign / Performed By */}
                          <div className="sm:col-span-3 text-xs">
                            <span className="sm:hidden text-[10px] font-semibold text-slate-400 uppercase block">
                              {isFinished ? 'Performed By' : 'Assign'}
                            </span>
                            <span
                              className={`font-bold ${
                                isUnassigned ? 'text-slate-400' : 'text-slate-800'
                              }`}
                            >
                              {assigneeLabel}
                            </span>
                          </div>

                          {/* 3. Status */}
                          <div className="sm:col-span-3 flex items-center gap-1.5 flex-wrap">
                            {getStatusBadge(pl.status)}
                            {(() => {
                              const linkedOrder = orders.find((o) => o.id === pl.orderId);
                              const pendingSwaps = (linkedOrder?.swapRequests || []).filter(
                                (r) => r.status === 'pending_customer'
                              ).length;
                              const addedCount = pl.items.filter((i) => i.isCustomerAdded).length;
                              const shortCount = pl.items.filter(
                                (i) => i.isShortMarked || (i.shortQuantity || 0) > 0
                              ).length;
                              return (
                                <>
                                  {pendingSwaps > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold uppercase">
                                      Swap Pending ({pendingSwaps})
                                    </span>
                                  )}
                                  {addedCount > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10px] font-extrabold uppercase">
                                      +{addedCount} Added
                                    </span>
                                  )}
                                  {shortCount > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-extrabold uppercase">
                                      Short ({shortCount})
                                    </span>
                                  )}
                                </>
                              );
                            })()}
                          </div>

                          {/* 4. View Button */}
                          <div className="sm:col-span-2 flex justify-end shrink-0">
                            <button
                              type="button"
                              onClick={() => setFullScreenPicklistId(pl.id)}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-emerald-600" />
                              <span>View</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 2: PACKING & DISPATCH DESK — ID, Assign, Status, View Only */}
          {/* ================================================================ */}
          {activeTab === 'packing' && (!isPacker || operatorPermissions.orderPicking) && (
            <div className="space-y-4">
              <PackerBarcodeScanPanel activeStoreId={activeOutletId || undefined} />
              <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
                <div className="hidden sm:grid sm:grid-cols-12 gap-4 px-5 py-3 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <div className="col-span-4">ID</div>
                  <div className="col-span-3">Assign</div>
                  <div className="col-span-3">Status</div>
                  <div className="col-span-2 text-right">View</div>
                </div>

                <div className="divide-y divide-slate-100">
                  {warehousePicklists.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 text-xs">
                      No packing orders found for this store.
                    </div>
                  ) : (
                    warehousePicklists.map((pl, idx) => {
                      const isFinished = ['packed', 'ready_for_dispatch', 'dispatched'].includes(pl.status);
                      const assigneeLabel = isFinished
                        ? pl.packingDetails?.packerName || pl.assignedPackerName || pl.assignedPickerName || 'Completed'
                        : pl.assignedPackerName || pl.assignedPickerName || 'Unassigned';
                      const isUnassigned = assigneeLabel === 'Unassigned';

                      return (
                        <div
                          key={`${pl.id}-${pl.orderId}-${idx}`}
                          className="p-4 sm:px-5 sm:py-3.5 flex flex-wrap sm:grid sm:grid-cols-12 gap-3 items-center justify-between hover:bg-slate-50/70 transition"
                        >
                          {/* 1. ID */}
                          <div className="sm:col-span-4 min-w-0">
                            <span className="font-mono font-extrabold text-sm text-slate-900 block truncate">
                              {pl.orderId}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 block">
                              {pl.id}
                            </span>
                          </div>

                          {/* 2. Assign / Performed By */}
                          <div className="sm:col-span-3 text-xs">
                            <span className="sm:hidden text-[10px] font-semibold text-slate-400 uppercase block">
                              {isFinished ? 'Performed By' : 'Assign'}
                            </span>
                            <span
                              className={`font-bold ${
                                isUnassigned ? 'text-slate-400' : 'text-slate-800'
                              }`}
                            >
                              {assigneeLabel}
                            </span>
                          </div>

                          {/* 3. Status */}
                          <div className="sm:col-span-3 flex items-center">
                            {getStatusBadge(pl.status)}
                          </div>

                          {/* 4. View Button */}
                          <div className="sm:col-span-2 flex justify-end shrink-0">
                            <button
                              type="button"
                              onClick={() => setViewingPackingTaskId(pl.id)}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-emerald-600" />
                              <span>View</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 3: RACKS, AISLES & BINS — CLEAN & CLEAR LIST */}
          {/* Shows: Bin Code & Aisle/Rack | Product & Stock | Action Button */}
          {/* ================================================================ */}
          {activeTab === 'floormap' && (!isPacker || operatorPermissions.binAudit) && (
            <div className="space-y-4">
              {/* Bulk Bin Excel Import / Export & Master Action Bar */}
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-xs sm:text-sm font-black text-slate-900">
                      Store Racks & Bins Master — {currentWarehouse.name}
                    </h3>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black">
                      {wmsBins.filter((b) => b.warehouseId === currentWarehouse.id).length} Bins
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Bulk create or update bins via Excel (.xlsx / .csv), download sample template, or export live bin inventory
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBulkBinExcelModal(true)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Bulk Import / Create Bins (Excel)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadBinCreateExcelTemplate(currentWarehouse);
                      showToast('Downloaded Bin Bulk Create Excel Template (.xlsx)');
                    }}
                    className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Sample Format (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const storeBins = wmsBins.filter((b) => b.warehouseId === currentWarehouse.id);
                      exportBinsToExcel(storeBins, currentWarehouse);
                      showToast(`Exported ${storeBins.length} bins to Excel (.xlsx)`);
                    }}
                    className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Export Bins Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHierarchyManagerModal(true)}
                    className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Single Bin / Master</span>
                  </button>
                </div>
              </div>

              {/* Aisle Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto bg-white p-3 rounded-2xl border border-slate-200/80 shadow-xs">
                <button
                  onClick={() => setSelectedAisleCode('all')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    selectedAisleCode === 'all'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  All Aisles ({wmsBins.filter((b) => b.warehouseId === currentWarehouse.id).length} Bins)
                </button>
                {wmsAisles.map((aisle) => (
                  <button
                    key={aisle.code}
                    onClick={() => setSelectedAisleCode(aisle.code)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold font-mono whitespace-nowrap transition cursor-pointer ${
                      selectedAisleCode === aisle.code
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {aisle.code} • {aisle.categorySpecialty}
                  </button>
                ))}
              </div>

              {/* Clean Bins Table — Bin Code, Active/Inactive Status & View Button Only */}
              <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
                <div className="hidden sm:grid sm:grid-cols-12 gap-4 px-5 py-3 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <div className="col-span-5">Bin Code</div>
                  <div className="col-span-4">Bin Status</div>
                  <div className="col-span-3 text-right">Action</div>
                </div>

                <div className="divide-y divide-slate-100">
                  {filteredBins.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 text-xs">
                      No matching bins found.
                    </div>
                  ) : (
                    filteredBins.map((bin) => {
                      const isBinActive = (bin.status ?? 'active') !== 'inactive';
                      return (
                        <div
                          key={bin.id}
                          className="p-4 sm:px-5 sm:py-3.5 flex items-center justify-between sm:grid sm:grid-cols-12 gap-3 sm:items-center hover:bg-slate-50/70 transition"
                        >
                          {/* 1. Bin Code */}
                          <div className="sm:col-span-5 min-w-0">
                            <span className="font-mono font-extrabold text-sm sm:text-base text-slate-900 block truncate">
                              {bin.binCode}
                            </span>
                          </div>

                          {/* 2. Bin Status (Active or Inactive) */}
                          <div className="sm:col-span-4 flex items-center">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${
                                isBinActive
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isBinActive ? 'bg-emerald-500' : 'bg-rose-500'
                                }`}
                              />
                              {isBinActive ? 'Active' : 'Inactive'}
                            </span>
                          </div>

                          {/* 3. View Button */}
                          <div className="sm:col-span-3 flex justify-end shrink-0">
                            <button
                              type="button"
                              onClick={() => setFullScreenBinId(bin.id)}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-emerald-600" />
                              <span>View</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 4: INBOUND RECEIVING & SMART PUTAWAY — CLEAN & CLEAR */}
          {/* ================================================================ */}
          {activeTab === 'putaway' && (!isPacker || operatorPermissions.putaway || operatorPermissions.receiving) && (
            <div className="space-y-6">
              {/* Section A: Smart Putaway Queue (Only In-Progress / Suggested Tasks) */}
              <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Active Putaway Tasks ({activePutawayTasks.length})
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTransactionLogInitialCategory('putaway');
                        setShowTransactionLogModal(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-amber-800 border border-slate-200 text-xs font-bold transition cursor-pointer"
                      title="View completed putaways in Transaction Log"
                    >
                      <History className="w-3.5 h-3.5 text-amber-600" />
                      <span>Past Putaways ({warehousePutawayTasks.filter((t) => t.status === 'putaway_completed').length}) in Log</span>
                    </button>
                  </div>
                </div>

                <div className="hidden sm:grid sm:grid-cols-12 gap-4 px-5 py-2.5 bg-slate-50/70 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <div className="col-span-4">ID</div>
                  <div className="col-span-3">Assign</div>
                  <div className="col-span-3">Status</div>
                  <div className="col-span-2 text-right">View</div>
                </div>

                <div className="divide-y divide-slate-100">
                  {activePutawayTasks.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 text-sm">
                      <p className="font-semibold text-slate-700">All putaway tasks completed or stored in bins!</p>
                      <button
                        type="button"
                        onClick={() => {
                          setTransactionLogInitialCategory('putaway');
                          setShowTransactionLogModal(true);
                        }}
                        className="mt-3 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 border border-slate-200 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-amber-600" />
                        <span>Open Putaway History</span>
                      </button>
                    </div>
                  ) : (
                    activePutawayTasks.map((task) => {
                      const isFinished = task.status === 'putaway_completed';
                      const assigneeLabel = isFinished
                        ? task.performedByName || task.assignedOperator || 'Completed'
                        : task.assignedOperator?.trim()
                        ? task.assignedOperator
                        : 'Unassigned';
                      const isUnassigned = assigneeLabel === 'Unassigned';

                      return (
                        <div
                          key={task.id}
                          className="p-4 sm:px-5 sm:py-3.5 flex flex-wrap sm:grid sm:grid-cols-12 gap-3 items-center justify-between hover:bg-slate-50/70 transition"
                        >
                          <div className="sm:col-span-4 min-w-0">
                            <span className="font-mono font-extrabold text-sm text-slate-900 block truncate">
                              {task.id}
                            </span>
                          </div>

                          <div className="sm:col-span-3 text-xs">
                            <span className="sm:hidden text-[10px] font-semibold text-slate-400 uppercase block">
                              {isFinished ? 'Performed By' : 'Assign'}
                            </span>
                            <span className={`font-bold ${isUnassigned ? 'text-slate-400' : 'text-slate-800'}`}>
                              {assigneeLabel}
                            </span>
                          </div>

                          <div className="sm:col-span-3 flex items-center">
                            {getStatusBadge(task.status)}
                          </div>

                          <div className="sm:col-span-2 flex justify-end shrink-0">
                            <button
                              type="button"
                              onClick={() => setViewingPutawayTaskId(task.id)}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-emerald-600" />
                              <span>View</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Section A2: Dispatched HubOS & B2B Purchase Orders — ID, Assign, Status, View Only */}
              <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Boxes className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-sm font-bold text-slate-900">
                      HubOS & B2B Supply Chain POs ({warehouseSupplyChainPOs.filter((p) => p.status === 'dispatched').length})
                    </h3>
                  </div>
                </div>

                <div className="hidden sm:grid sm:grid-cols-12 gap-4 px-5 py-2.5 bg-slate-50/70 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <div className="col-span-4">ID</div>
                  <div className="col-span-3">Assign</div>
                  <div className="col-span-3">Status</div>
                  <div className="col-span-2 text-right">View</div>
                </div>

                <div className="divide-y divide-slate-100">
                  {warehouseSupplyChainPOs.filter((p) => p.status === 'dispatched').length === 0 ? (
                    <div className="p-6 text-center text-slate-500 text-xs">
                      No dispatched HubOS & B2B POs pending at dock.
                    </div>
                  ) : (
                    warehouseSupplyChainPOs
                      .filter((p) => p.status === 'dispatched')
                      .map((po) => {
                        const isFinished = po.status !== 'dispatched';
                        const assigneeLabel = isFinished
                          ? po.grnDetails?.receivedBy || po.assignedOperatorName || 'Completed'
                          : po.assignedOperatorName?.trim()
                          ? po.assignedOperatorName
                          : 'Unassigned';
                        const isUnassigned = assigneeLabel === 'Unassigned';

                        return (
                          <div
                            key={po.id}
                            className="p-4 sm:px-5 sm:py-3.5 flex flex-wrap sm:grid sm:grid-cols-12 gap-3 items-center justify-between hover:bg-slate-50/70 transition"
                          >
                            <div className="sm:col-span-4 min-w-0">
                              <span className="font-mono font-extrabold text-sm text-slate-900 block truncate">
                                {po.id}
                              </span>
                              <span className="text-[11px] font-mono text-slate-500 block truncate">
                                {po.grnId ? `GRN: ${po.grnId}` : 'GRN Pending'}
                                {po.totIds && po.totIds.length > 0
                                  ? ` · ${po.totIds
                                      .map((tid) => motherHubTots.find((t) => t.id === tid)?.totCode || tid)
                                      .join(', ')}`
                                  : ''}
                              </span>
                            </div>

                            <div className="sm:col-span-3 text-xs">
                              <span className="sm:hidden text-[10px] font-semibold text-slate-400 uppercase block">
                                Assign
                              </span>
                              <span className={`font-bold ${isUnassigned ? 'text-slate-400' : 'text-slate-800'}`}>
                                {assigneeLabel}
                              </span>
                            </div>

                            <div className="sm:col-span-3 flex items-center">
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border bg-amber-50 text-amber-800 border-amber-200">
                                {po.status}
                              </span>
                            </div>

                            <div className="sm:col-span-2 flex justify-end shrink-0">
                              <button
                                type="button"
                                onClick={() => setViewingSupplyChainPoId(po.id)}
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold transition cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 text-emerald-600" />
                                <span>View</span>
                              </button>
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              </div>

              {/* Section B: Dock Inbound Shipments (GRN) — ID, Assign, Status, View Only */}
              <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Inbound Purchase Orders / Dock GRN ({activeInboundShipments.length})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTransactionLogInitialCategory('inbound_receiving');
                      setShowTransactionLogModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-sky-800 border border-slate-200 text-xs font-bold transition cursor-pointer"
                    title="View completed GRNs in Transaction Log"
                  >
                    <History className="w-3.5 h-3.5 text-sky-600" />
                    <span>Past GRN Logs ({warehouseInboundShipments.filter((s) => s.status === 'completed').length}) in Log</span>
                  </button>
                </div>

                <div className="hidden sm:grid sm:grid-cols-12 gap-4 px-5 py-2.5 bg-slate-50/70 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <div className="col-span-4">ID</div>
                  <div className="col-span-3">Assign</div>
                  <div className="col-span-3">Status</div>
                  <div className="col-span-2 text-right">View</div>
                </div>

                <div className="divide-y divide-slate-100">
                  {activeInboundShipments.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 text-sm">
                      <p className="font-semibold text-slate-700">All inbound purchase orders received & QC passed!</p>
                      <button
                        type="button"
                        onClick={() => {
                          setTransactionLogInitialCategory('inbound_receiving');
                          setShowTransactionLogModal(true);
                        }}
                        className="mt-3 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 border border-slate-200 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Open GRN History</span>
                      </button>
                    </div>
                  ) : (
                    activeInboundShipments.map((grn) => {
                      const isFinished = grn.status === 'completed';
                      const assigneeLabel = isFinished
                        ? grn.performedByName || grn.assignedOperatorName || 'Completed'
                        : grn.assignedOperatorName?.trim()
                        ? grn.assignedOperatorName
                        : 'Unassigned';
                      const isUnassigned = assigneeLabel === 'Unassigned';

                      return (
                        <div
                          key={grn.id}
                          className="p-4 sm:px-5 sm:py-3.5 flex flex-wrap sm:grid sm:grid-cols-12 gap-3 items-center justify-between hover:bg-slate-50/70 transition"
                        >
                          <div className="sm:col-span-4 min-w-0">
                            <span className="font-mono font-extrabold text-sm text-slate-900 block truncate">
                              {grn.id}
                            </span>
                          </div>

                          <div className="sm:col-span-3 text-xs">
                            <span className="sm:hidden text-[10px] font-semibold text-slate-400 uppercase block">
                              {isFinished ? 'Performed By' : 'Assign'}
                            </span>
                            <span className={`font-bold ${isUnassigned ? 'text-slate-400' : 'text-slate-800'}`}>
                              {assigneeLabel}
                            </span>
                          </div>

                          <div className="sm:col-span-3 flex items-center">
                            {getStatusBadge(grn.status)}
                          </div>

                          <div className="sm:col-span-2 flex justify-end shrink-0">
                            <button
                              type="button"
                              onClick={() => setViewingInboundGrnId(grn.id)}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-emerald-600" />
                              <span>View</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
      </div>
      )}

      {/* ==================================================================== */}
      {/* ==================================================================== */}
      {/* FULL-SCREEN MODAL 1: PICKLIST WALKING & BARCODE SCANNER VIEW */}
      {/* ==================================================================== */}
      {activeFullScreenPicklist && (
        <div className="fixed inset-0 z-50 bg-[#f8fafc] text-slate-800 flex flex-col w-screen h-screen overflow-hidden animate-in fade-in duration-150">
          <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 shrink-0 shadow-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setFullScreenPicklistId(null)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer transition"
              >
                <ArrowLeft className="w-4 h-4 text-emerald-600" />
                <span>Back to Picklists</span>
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-extrabold text-slate-900 font-mono">
                    {activeFullScreenPicklist.id}
                  </h2>
                  <span className="text-xs font-mono text-emerald-700 font-bold">
                    Order #{activeFullScreenPicklist.orderId}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Picker: {activeFullScreenPicklist.assignedPickerName || 'Vikram Sen'} •{' '}
                  {activeFullScreenPicklist.warehouseName}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {getStatusBadge(activeFullScreenPicklist.status)}
              {activeFullScreenPicklist.items.every((i) => i.isVerified || i.isShortMarked) &&
                activeFullScreenPicklist.status !== 'packed' && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = activeFullScreenPicklist.id;
                      setFullScreenPicklistId(null);
                      setFullScreenPackingPicklistId(id);
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    <PackageCheck className="w-4 h-4" />
                    <span>Proceed to Pack</span>
                  </button>
                )}
              <button
                type="button"
                onClick={() => setFullScreenPicklistId(null)}
                className="flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition cursor-pointer"
                title="Exit Picklist Screen"
              >
                <X className="w-4 h-4 text-rose-600" />
                <span>Exit</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-4xl mx-auto space-y-4">
              {/* Assign Picker Selector (Exclusive 1-to-1 Packer Assignment) */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2 text-xs flex-wrap">
                  <User className="w-4 h-4 text-emerald-600" />
                  <span className="text-slate-600 font-medium">Assigned Packer ID:</span>
                  <select
                    value={activeFullScreenPicklist.assignedPickerId || ''}
                    disabled={Boolean(
                      activeFullScreenPicklist.assignedPickerId &&
                        activeStaff.find((s) => s.id === activeFullScreenPicklist.assignedPickerId)?.shiftStatus !== 'offline'
                    )}
                    onChange={(e) => {
                      const res = assignPicklist(activeFullScreenPicklist.id, e.target.value);
                      showToast(res.message);
                    }}
                    className="bg-slate-50 text-slate-800 font-bold px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none cursor-pointer disabled:opacity-80 disabled:cursor-not-allowed"
                  >
                    <option value="" disabled>
                      Select On-Duty Packer
                    </option>
                    {activeStaff
                      .filter((s) => (s.role === 'picker' || s.role === 'packer') && s.shiftStatus !== 'offline')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.id}) — ON DUTY
                        </option>
                      ))}
                  </select>
                  {activeFullScreenPicklist.assignedPickerId && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                      Exclusively Locked to {activeFullScreenPicklist.assignedPickerName || activeFullScreenPicklist.assignedPickerId}
                    </span>
                  )}
                </div>

                <div className="text-xs font-mono text-slate-600">
                  Progress:{' '}
                  <strong className="text-emerald-700">
                    {activeFullScreenPicklist.items.filter((i) => i.isVerified).length} /{' '}
                    {activeFullScreenPicklist.items.length} Verified
                  </strong>
                </div>
              </div>

              {/* Container Selection Banner for Putting SKU Inside during Order Picking */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-indigo-600" />
                  <span className="text-xs font-bold text-slate-800">
                    Putting SKU inside Container:
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedContainerType('pouch')}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                      selectedContainerType === 'pouch'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    🛍️ Pouch / Bag
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedContainerType('carton')}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                      selectedContainerType === 'carton'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    📦 Carton Box
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedContainerType('both')}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                      selectedContainerType === 'both'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    🛍️+📦 Both
                  </button>
                </div>
                <span className="text-[11px] font-mono text-indigo-700">
                  Asking ID only for: <strong className="text-indigo-950 font-bold uppercase">{selectedContainerType === 'pouch' ? 'Pouch / Bag' : selectedContainerType === 'carton' ? 'Carton Box' : 'Both Containers'}</strong>
                </span>
              </div>

              {/* Order Picking Permission Enforcement Warning */}
              {!operatorPermissions.orderPicking && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Lock className="w-5 h-5 text-amber-600 shrink-0" />
                    <div>
                      <p className="font-bold text-amber-800">
                        Order Picking Access Disabled by Admin
                      </p>
                      <p className="text-amber-700 mt-0.5">
                        Current station operator <strong>{activeOperator.name}</strong> has not been granted Order Picking access. Barcode scanning and item pick verification are locked.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPackerManagerInitialMode('staff_permissions');
                      setShowPackerManagerModal(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shrink-0 self-start sm:self-auto cursor-pointer"
                  >
                    Adjust Permissions
                  </button>
                </div>
              )}

              {/* Customer Added & Swap Operations Summary */}
              {(() => {
                const linkedOrder = orders.find((o) => o.id === activeFullScreenPicklist.orderId);
                const swaps = linkedOrder?.swapRequests || [];
                const addedItems = activeFullScreenPicklist.items.filter((i) => i.isCustomerAdded);
                if (swaps.length === 0 && addedItems.length === 0) return null;
                return (
                  <div className="space-y-2.5 mb-3">
                    {addedItems.length > 0 && (
                      <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-950 flex items-start gap-2">
                        <Plus className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-extrabold">
                            Customer added {addedItems.length} extra item(s) before packing
                          </p>
                          <p className="text-[11px] text-indigo-800">
                            {addedItems.map((i) => `${i.quantityRequired}× ${i.sku}`).join(', ')} — please pick and scan before packing.
                          </p>
                        </div>
                      </div>
                    )}
                    {swaps.map((sw) => (
                      <div
                        key={sw.id}
                        className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                          sw.status === 'pending_customer'
                            ? 'bg-amber-50 border-amber-300 text-amber-950'
                            : sw.status === 'accepted'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                            : 'bg-rose-50 border-rose-200 text-rose-950'
                        }`}
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="font-extrabold">
                              {sw.status === 'pending_customer'
                                ? 'Swap Pending Customer Approval'
                                : sw.status === 'accepted'
                                ? 'Customer Accepted Swap'
                                : 'Marked Short & Refunded'}{' '}
                              ({sw.id})
                            </p>
                            <p className="text-[11px]">
                              {sw.affectedQuantity}× {sw.originalProductName}
                              {sw.status === 'accepted' && sw.chosenProductName
                                ? ` → ${sw.chosenProductName}`
                                : sw.suggestedProductName
                                ? ` (Suggested: ${sw.suggestedProductName})`
                                : ''}
                            </p>
                          </div>
                        </div>
                        {sw.status === 'pending_customer' && (
                          <button
                            type="button"
                            onClick={() =>
                              markOrderItemShortAndRefund({
                                orderId: activeFullScreenPicklist.orderId,
                                originalProductId: sw.originalProductId,
                                affectedQuantity: sw.affectedQuantity,
                                reason: sw.reason,
                                swapRequestId: sw.id,
                                note: 'Marked short from WMS Picklist Desk',
                                actorName: currentUser?.name || 'WMS Operator',
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
                          >
                            Mark Short &amp; Refund
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })()}

              {/* Items to Pick (Bullet Numbering 1., 2., 3.) */}
              <ol className="space-y-3 list-none m-0 p-0">
                {activeFullScreenPicklist.items.map((item, idx) => (
                  <li
                    key={item.id}
                    className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition shadow-xs ${
                      item.isShortMarked
                        ? 'bg-rose-50/70 border-rose-200 opacity-80'
                        : item.isVerified
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : item.isCustomerAdded
                        ? 'bg-indigo-50/50 border-indigo-200'
                        : 'bg-white border-slate-200/80'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="w-6 h-6 rounded-full bg-slate-900 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                          {idx + 1}.
                        </span>
                        <span className="px-3 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-xs font-extrabold">
                          BIN: {item.sourceBinCode}
                        </span>
                        <span className="text-xs text-slate-500 font-mono">
                          Aisle {item.aisleCode} • Rack {item.rackCode}
                        </span>
                        {item.isCustomerAdded && (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-300 text-[10px] font-extrabold uppercase">
                            Customer Added
                          </span>
                        )}
                        {item.swappedFromSku && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-extrabold uppercase">
                            Swapped from {item.swappedFromSku}
                          </span>
                        )}
                        {item.swapStatus === 'pending_customer' && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold uppercase">
                            Swap Pending Customer
                          </span>
                        )}
                        {item.isShortMarked && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 text-[10px] font-extrabold uppercase">
                            Short / Replaced
                          </span>
                        )}
                      </div>

                      <h3
                        className={`text-base font-bold text-slate-900 ${
                          item.isShortMarked ? 'line-through text-slate-500' : ''
                        }`}
                      >
                        {item.productName}
                      </h3>

                      <div className="flex items-center gap-2 flex-wrap pt-0.5">
                        <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                          <span>Per-SKU SLA: {settings.pickingCountdownSecondsPerSku || 15}s</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-4 text-xs font-mono text-slate-500 flex-wrap">
                        <span>SKU: {item.sku}</span>
                        <span>Barcode: {item.barcode}</span>
                        <span className="text-emerald-700 font-extrabold">
                          Picked: {item.quantityPicked || 0} / {item.quantityRequired}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      {item.isShortMarked ? (
                        <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-100 text-rose-800 border border-rose-300 text-xs font-bold">
                          <XCircle className="w-4 h-4 text-rose-600" />
                          <span>Short Marked ({item.shortQuantity || 0})</span>
                        </div>
                      ) : item.isVerified ? (
                        <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>Picked & Scanned ({item.quantityPicked})</span>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={!operatorPermissions.orderPicking}
                            onClick={() =>
                              handleOpenScannerForPickItem(activeFullScreenPicklist, item)
                            }
                            className={`px-4 py-2.5 rounded-xl text-xs font-bold shadow-xs transition flex items-center gap-1.5 ${
                              operatorPermissions.orderPicking
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                                : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-50'
                            }`}
                            title={
                              !operatorPermissions.orderPicking
                                ? 'Order Picking disabled by Admin for this operator'
                                : 'Open Camera Barcode Scanner'
                            }
                          >
                            <QrCode className="w-4 h-4" />
                            <span>Camera Scan</span>
                          </button>
                          <button
                            type="button"
                            disabled={!operatorPermissions.orderPicking}
                            onClick={() =>
                              handleQuickVerifyPickItem(activeFullScreenPicklist, item)
                            }
                            className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold transition flex items-center gap-1 ${
                              operatorPermissions.orderPicking
                                ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200 cursor-pointer'
                                : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed opacity-50'
                            }`}
                            title={
                              !operatorPermissions.orderPicking
                                ? 'Order Picking disabled by Admin'
                                : '1-Tap Quick Verify'
                            }
                          >
                            <Check className="w-4 h-4 text-emerald-600" />
                            <span>Quick Pick</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSwapModalTarget({ picklist: activeFullScreenPicklist, item })
                            }
                            className="px-3 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                            title="Request product swap with customer or mark short & refund"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5 text-amber-700" />
                            <span>Swap / Short</span>
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* ==================================================================== */}
      {/* FULL-SCREEN MODAL 2: PACKING & DISPATCH DESK */}
      {/* ==================================================================== */}
      {activeFullScreenPackingPicklist && (
        <div className="fixed inset-0 z-50 bg-[#f8fafc] text-slate-800 flex flex-col w-screen h-screen overflow-hidden animate-in fade-in duration-150">
          <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between shrink-0 shadow-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setFullScreenPackingPicklistId(null)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer transition"
              >
                <ArrowLeft className="w-4 h-4 text-emerald-600" />
                <span>Back</span>
              </button>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Packing Desk — Order #{activeFullScreenPackingPicklist.orderId}
                </h2>
                <p className="text-xs text-slate-500 font-mono">
                  Picklist {activeFullScreenPackingPicklist.id} • {activeFullScreenPackingPicklist.warehouseName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFullScreenPackingPicklistId(null)}
              className="flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition cursor-pointer"
              title="Exit Packing Desk"
            >
              <X className="w-4 h-4 text-rose-600" />
              <span>Exit</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-2xl mx-auto bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Items Verified for Box
                </h3>
                <div className="divide-y divide-slate-100 bg-slate-50 rounded-xl border border-slate-200 px-4 py-2">
                  {activeFullScreenPackingPicklist.items.map((it) => (
                    <div key={it.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold text-slate-900">{it.productName}</p>
                        <p className="text-slate-500 font-mono">
                          Bin: {it.sourceBinCode} • SKU: {it.sku}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-emerald-700">
                        Qty: {it.quantityRequired}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Select Carton / Packaging Type
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['Pouch S', 'Carton Medium', 'Carton Large Heavy', 'Bubble Bag Eco'] as const).map(
                    (type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setBoxType(type)}
                        className={`p-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                          boxType === type
                            ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {type}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Container Selection: Pouch vs Carton vs Both (Ask ID only for selected!) */}
              <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-indigo-950">
                      Container & Packet Identification (Ask ID Only for Selected)
                    </h4>
                    <p className="text-[11px] text-indigo-700">
                      Select container for putting SKU inside. Only ID for the chosen container is required.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPacketId(`PKT-${Math.floor(100000 + Math.random() * 900000)}`);
                      setBagId(`BAG-${Math.floor(1000 + Math.random() * 9000)}`);
                      setCartonBoxId(`CTN-${Math.floor(1000 + Math.random() * 9000)}`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold transition cursor-pointer shrink-0"
                  >
                    Regenerate IDs
                  </button>
                </div>

                {/* Container Type Selector */}
                <div>
                  <label className="block text-xs font-bold text-indigo-950 mb-1.5">
                    Select Container for Putting SKU Inside:
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedContainerType('pouch')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                        selectedContainerType === 'pouch'
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-white text-slate-700 border-indigo-200 hover:bg-indigo-50/50'
                      }`}
                    >
                      <span>🛍️ Pouch / Bag</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedContainerType('carton')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                        selectedContainerType === 'carton'
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-white text-slate-700 border-indigo-200 hover:bg-indigo-50/50'
                      }`}
                    >
                      <span>📦 Carton Box</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedContainerType('both')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                        selectedContainerType === 'both'
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-white text-slate-700 border-indigo-200 hover:bg-indigo-50/50'
                      }`}
                    >
                      <span>🛍️+📦 Both</span>
                    </button>
                  </div>
                </div>

                <div className={`grid grid-cols-1 ${selectedContainerType === 'both' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
                  {/* Packet ID: Always required for rider last-4 handover */}
                  <div>
                    <label className="block text-xs text-indigo-950 mb-1 font-bold">
                      Packet ID <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={packetId}
                      onChange={(e) => setPacketId(e.target.value.toUpperCase())}
                      placeholder="PKT-482910"
                      className="w-full px-3 py-2.5 bg-white text-slate-900 rounded-xl border border-indigo-300 text-xs font-mono font-bold focus:outline-none focus:border-indigo-600"
                    />
                    <p className="text-[10px] text-indigo-700 mt-1 font-mono">
                      Rider Last 4 Key: <strong className="text-indigo-950 bg-indigo-100 px-1.5 py-0.5 rounded">{packetId.replace(/\D/g, '').slice(-4) || packetId.slice(-4)}</strong>
                    </p>
                  </div>

                  {/* Bag ID: Only asked if Pouch or Both selected */}
                  {(selectedContainerType === 'pouch' || selectedContainerType === 'both') && (
                    <div>
                      <label className="block text-xs text-indigo-950 mb-1 font-bold">
                        Pouch / Bag ID <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={bagId}
                        onChange={(e) => setBagId(e.target.value.toUpperCase())}
                        placeholder="BAG-7731"
                        className="w-full px-3 py-2.5 bg-white text-slate-900 rounded-xl border border-indigo-300 text-xs font-mono font-bold focus:outline-none focus:border-indigo-600"
                      />
                      <p className="text-[10px] text-emerald-700 mt-1 font-semibold">
                        SKUs packed inside this Pouch/Bag
                      </p>
                    </div>
                  )}

                  {/* Carton Box ID: Only asked if Carton or Both selected */}
                  {(selectedContainerType === 'carton' || selectedContainerType === 'both') && (
                    <div>
                      <label className="block text-xs text-indigo-950 mb-1 font-bold">
                        Carton Box ID <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={cartonBoxId}
                        onChange={(e) => setCartonBoxId(e.target.value.toUpperCase())}
                        placeholder="CTN-9042"
                        className="w-full px-3 py-2.5 bg-white text-slate-900 rounded-xl border border-indigo-300 text-xs font-mono font-bold focus:outline-none focus:border-indigo-600"
                      />
                      <p className="text-[10px] text-emerald-700 mt-1 font-semibold">
                        SKUs packed inside this Carton Box
                      </p>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs text-indigo-950 mb-1 font-bold">
                      Assign Order Pickup Counter (Rider / Customer)
                    </label>
                    <select
                      value={selectedPickupCounterId}
                      onChange={(e) => setSelectedPickupCounterId(e.target.value)}
                      className="w-full px-3 py-2.5 bg-white text-slate-900 rounded-xl border border-indigo-300 text-xs font-bold focus:outline-none focus:border-indigo-600"
                    >
                      {pickupCounters.map((ctr) => (
                        <option key={ctr.id} value={ctr.id}>
                          {ctr.counterNumber} — {ctr.counterName} ({ctr.counterType.replace('_', ' ').toUpperCase()})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-indigo-950 mb-1 font-bold">
                      Order Pack Timestamp
                    </label>
                    <div className="px-3 py-2.5 bg-white/80 text-slate-700 rounded-xl border border-indigo-200 text-xs font-mono flex items-center justify-between">
                      <span>{new Date().toLocaleString('en-IN')}</span>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">LIVE STAMP</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-600 mb-1 font-semibold">Gross Weight (kg)</label>
                  <input
                    type="number"
                    step="0.05"
                    value={grossWeightKg}
                    onChange={(e) => setGrossWeightKg(parseFloat(e.target.value) || 0.65)}
                    className="w-full px-3 py-2.5 bg-slate-50 text-slate-900 rounded-xl border border-slate-200 text-xs font-mono focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1 font-semibold">Security Seal Code</label>
                  <input
                    type="text"
                    value={securitySealCode}
                    onChange={(e) => setSecuritySealCode(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 text-slate-900 rounded-xl border border-slate-200 text-xs font-mono focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1 font-semibold">Tracking AWB</label>
                  <input
                    type="text"
                    value={trackingAwb}
                    onChange={(e) => setTrackingAwb(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 text-slate-900 rounded-xl border border-slate-200 text-xs font-mono focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-600 mb-1 font-semibold">Packer Name</label>
                <input
                  type="text"
                  value={packerName}
                  onChange={(e) => setPackerName(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 text-slate-900 rounded-xl border border-slate-200 text-xs focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => handleConfirmPacking(activeFullScreenPackingPicklist)}
                className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <PackageCheck className="w-5 h-5" />
                <span>
                  Mark Packed ({selectedContainerType === 'pouch' ? 'Save Packet & Pouch ID' : selectedContainerType === 'carton' ? 'Save Packet & Carton ID' : 'Save Packet, Bag & Carton IDs'})
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* FULL-SCREEN MODAL 3: BIN DETAIL VIEW */}
      {/* ==================================================================== */}
      {activeFullScreenBin && (
        <div className="fixed inset-0 z-50 bg-[#f8fafc] text-slate-800 flex flex-col w-screen h-screen overflow-hidden animate-in fade-in duration-150">
          <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between shrink-0 shadow-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setFullScreenBinId(null)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer transition"
              >
                <ArrowLeft className="w-4 h-4 text-emerald-600" />
                <span>Back to Bins</span>
              </button>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 font-mono">
                  BIN: {activeFullScreenBin.binCode}
                </h2>
                <p className="text-xs text-slate-500">
                  Aisle {activeFullScreenBin.aisleCode} • Rack {activeFullScreenBin.rackCode} • Shelf Level {activeFullScreenBin.shelfLevel}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFullScreenBinId(null)}
              className="flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition cursor-pointer"
              title="Exit Bin Detail"
            >
              <X className="w-4 h-4 text-rose-600" />
              <span>Exit</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-3xl mx-auto bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[11px] text-slate-500 font-medium">Bin Code</p>
                  <p className="text-sm font-mono font-bold text-slate-900 mt-0.5">
                    {activeFullScreenBin.binCode}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-slate-500 font-medium">Bin Status</p>
                    <p
                      className={`text-sm font-bold mt-0.5 ${
                        (activeFullScreenBin.status ?? 'active') !== 'inactive'
                          ? 'text-emerald-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {(activeFullScreenBin.status ?? 'active') !== 'inactive' ? 'Active' : 'Inactive'}
                    </p>
                  </div>
                  {!isPacker && (
                    <button
                      type="button"
                      onClick={() => {
                        const isCurrentlyActive = (activeFullScreenBin.status ?? 'active') !== 'inactive';
                        void confirmAction({
                          action: `${isCurrentlyActive ? 'deactivate' : 'activate'} warehouse bin ${activeFullScreenBin.binCode}`,
                          module: 'warehouse_wms',
                          targetId: activeFullScreenBin.id,
                          variant: isCurrentlyActive ? 'danger' : 'default',
                          onConfirm: () => {
                            const res = toggleWarehouseBinStatus(activeFullScreenBin.id, activeOperator.name);
                            showToast(res.message);
                            return res;
                          },
                        });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 transition cursor-pointer shrink-0"
                    >
                      {(activeFullScreenBin.status ?? 'active') !== 'inactive' ? 'Set Inactive' : 'Set Active'}
                    </button>
                  )}
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[11px] text-slate-500 font-medium">Occupancy</p>
                  <p className="text-sm font-mono font-bold text-emerald-700 mt-0.5">
                    {activeFullScreenBin.currentOccupancyUnits} / {activeFullScreenBin.maxCapacityUnits} Units
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[11px] text-slate-500 font-medium">Velocity Zone</p>
                  <p className="text-sm font-mono font-bold text-slate-900 uppercase mt-0.5">
                    {activeFullScreenBin.velocityTier}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Stored Products in {activeFullScreenBin.binCode} ({activeFullScreenBin.items.length})
                </h3>
                {activeFullScreenBin.items.length === 0 ? (
                  <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200 text-slate-500 text-xs">
                    This bin is currently empty and ready for inbound putaway.
                  </div>
                ) : (
                  <ol className="divide-y divide-slate-100 bg-slate-50 rounded-xl border border-slate-200 list-none m-0 p-0">
                    {activeFullScreenBin.items.map((item, idx) => (
                      <li key={idx} className="p-4 flex items-center justify-between gap-4">
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="w-6 h-6 rounded-full bg-slate-900 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {idx + 1}.
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900">{item.productName}</p>
                            <p className="text-xs font-mono text-slate-500 mt-0.5">
                              SKU: {item.sku} • Barcode: {item.barcode} • Batch: {item.batchNumber}
                            </p>
                          </div>
                        </div>
                        <span className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-300 font-mono text-xs font-bold shrink-0">
                          {item.quantity} Units
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              {/* ========================================================== */}
              {/* BIN AUDIT & QUANTITY ADJUSTMENT (ADMIN CONTROLLED ACCESS) */}
              {/* ========================================================== */}
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                      Bin Audit & Quantity Adjustment
                    </h3>
                  </div>
                  {operatorPermissions.binAudit ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                      Audit Access: ENABLED
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-600 border border-slate-300">
                      Audit Access: DISABLED (Admin Only)
                    </span>
                  )}
                </div>

                {!operatorPermissions.binAudit ? (
                  <div className="p-3.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-600 flex items-center gap-2.5">
                    <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                    <div>
                      <p className="font-semibold text-slate-800">
                        Bin Audit and Quantity Adjustments are locked for {activeOperator.name}.
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Admin must enable the "Bin Audit (qty adjustment)" permission for this packer user to authorize physical shelf count adjustments.
                      </p>
                    </div>
                  </div>
                ) : activeFullScreenBin.items.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    Bin is empty. Perform inbound putaway before auditing shelf inventory.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {!isAuditingBin ? (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-indigo-50/60 border border-indigo-100">
                        <div className="text-xs">
                          <p className="font-semibold text-indigo-900">
                            Physical Inventory Verification Ready
                          </p>
                          <p className="text-slate-600 text-[11px] mt-0.5">
                            Active Operator: <strong>{activeOperator.name}</strong> • Discrepancy logged in stock movements.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const firstItem = activeFullScreenBin.items[0];
                            setAuditSelectedProductId(firstItem?.productId || '');
                            setAuditNewQuantity(firstItem?.quantity || 0);
                            setIsAuditingBin(true);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>Run Bin Count Audit</span>
                        </button>
                      </div>
                    ) : (
                      <div className="p-4 rounded-xl bg-white border border-indigo-200 space-y-3 shadow-xs">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Adjust Physical Quantity for Bin {activeFullScreenBin.binCode}</span>
                          </h4>
                          <button
                            type="button"
                            onClick={() => setIsAuditingBin(false)}
                            className="text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] text-slate-600 mb-1 font-semibold">
                              Select Item in Bin
                            </label>
                            <select
                              value={auditSelectedProductId}
                              onChange={(e) => {
                                setAuditSelectedProductId(e.target.value);
                                const found = activeFullScreenBin.items.find(
                                  (i) => i.productId === e.target.value
                                );
                                if (found) setAuditNewQuantity(found.quantity);
                              }}
                              className="w-full px-3 py-1.5 bg-slate-50 text-slate-900 rounded-lg border border-slate-200 text-xs focus:bg-white focus:outline-none"
                            >
                              {activeFullScreenBin.items.map((it) => (
                                <option key={it.productId} value={it.productId}>
                                  {it.productName} (Current: {it.quantity})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] text-slate-600 mb-1 font-semibold">
                              New Counted Units (Physical Shelf Quantity)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={auditNewQuantity}
                              onChange={(e) =>
                                setAuditNewQuantity(Math.max(0, parseInt(e.target.value) || 0))
                              }
                              className="w-full px-3 py-1.5 bg-slate-50 text-slate-900 rounded-lg border border-slate-200 text-xs font-mono font-bold focus:bg-white focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1 font-semibold">
                            Reason for Adjustment
                          </label>
                          <input
                            type="text"
                            value={auditReason}
                            onChange={(e) => setAuditReason(e.target.value)}
                            placeholder="e.g. Physical count reconciliation / damaged removal"
                            className="w-full px-3 py-1.5 bg-slate-50 text-slate-900 rounded-lg border border-slate-200 text-xs focus:bg-white focus:outline-none"
                          />
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => setIsAuditingBin(false)}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const targetItem =
                                activeFullScreenBin.items.find(
                                  (i) => i.productId === auditSelectedProductId
                                ) || activeFullScreenBin.items[0];
                              if (!targetItem) return;
                              void confirmAction({
                                action: `update bin ${activeFullScreenBin.binCode} stock quantity to ${auditNewQuantity}`,
                                module: 'warehouse_wms',
                                targetId: activeFullScreenBin.id,
                                onConfirm: () => {
                                  const res = adjustBinStock(
                                    activeFullScreenBin.id,
                                    targetItem.productId,
                                    auditNewQuantity,
                                    auditReason,
                                    activeOperator.name
                                  );
                                  showToast(res.message);
                                  setIsAuditingBin(false);
                                  return res;
                                },
                              });
                            }}
                            className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Confirm Qty Adjustment</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* VIEW MODAL A: PACKING & DISPATCH TASK DETAIL (ASSIGN + BULLET LIST) */}
      {/* ==================================================================== */}
      {activeViewingPackingTask && (
        <div className="fixed inset-0 z-50 bg-[#f8fafc] text-slate-800 flex flex-col w-screen h-screen overflow-hidden animate-in fade-in duration-150">
          <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between shrink-0 shadow-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setViewingPackingTaskId(null)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer transition"
              >
                <ArrowLeft className="w-4 h-4 text-emerald-600" />
                <span>Back</span>
              </button>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 font-mono">
                  {activeViewingPackingTask.orderId} ({activeViewingPackingTask.id})
                </h2>
                <p className="text-xs text-slate-500">Task Assignment & Details</p>
              </div>
            </div>
            {getStatusBadge(activeViewingPackingTask.status)}
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-3xl mx-auto bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
              {/* Assign Staff Control */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <User className="w-4 h-4 text-emerald-600" />
                  <span className="font-bold text-slate-700">
                    {['packed', 'ready_for_dispatch', 'dispatched'].includes(activeViewingPackingTask.status)
                      ? 'Performed By:'
                      : 'Assign Operator:'}
                  </span>
                </div>
                {['packed', 'ready_for_dispatch', 'dispatched'].includes(activeViewingPackingTask.status) ? (
                  <span className="font-bold text-sm text-emerald-700">
                    {activeViewingPackingTask.packingDetails?.packerName ||
                      activeViewingPackingTask.assignedPackerName ||
                      activeViewingPackingTask.assignedPickerName ||
                      'Completed'}
                  </span>
                ) : (
                  <select
                    value={activeViewingPackingTask.assignedPackerId || activeViewingPackingTask.assignedPickerId || ''}
                    onChange={(e) => {
                      const res = assignPicklist(activeViewingPackingTask.id, e.target.value);
                      showToast(res.message);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value="">Unassigned — Select Staff</option>
                    {activeStaff
                      .filter((s) => s.shiftStatus !== 'offline')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.id})
                        </option>
                      ))}
                  </select>
                )}
              </div>

              {/* Other Details in Bullet Numbering */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Order & Packing Details
                </h3>
                <ol className="divide-y divide-slate-100 bg-slate-50 rounded-xl border border-slate-200 list-none m-0 p-0">
                  {[
                    `Order ID: ${activeViewingPackingTask.orderId} • Picklist ID: ${activeViewingPackingTask.id}`,
                    `Items (${activeViewingPackingTask.items.length}): ${activeViewingPackingTask.items
                      .map((i) => `${i.productName} (Bin: ${i.sourceBinCode}, Qty: ${i.quantityRequired})`)
                      .join('; ')}`,
                    `Tracking AWB: ${activeViewingPackingTask.packingDetails?.trackingAwbNumber || 'Not packed yet'}`,
                    `Packet ID: ${activeViewingPackingTask.packingDetails?.packetId || 'N/A'} • Bag ID: ${
                      activeViewingPackingTask.packingDetails?.bagId || 'N/A'
                    } • Carton Box ID: ${activeViewingPackingTask.packingDetails?.cartonBoxId || 'N/A'}`,
                    `Pickup Counter & Packaging: ${
                      activeViewingPackingTask.packingDetails?.pickupCounterNumber || 'N/A'
                    } • ${activeViewingPackingTask.packingDetails?.boxType || 'Pending'} (${
                      activeViewingPackingTask.packingDetails?.grossWeightKg || 0
                    } kg)`,
                  ].map((detail, idx) => (
                    <li key={idx} className="p-3.5 flex items-start gap-3 text-xs text-slate-800">
                      <span className="w-6 h-6 rounded-full bg-slate-900 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}.
                      </span>
                      <span className="pt-0.5 font-medium leading-relaxed">{detail}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    const id = activeViewingPackingTask.id;
                    setViewingPackingTaskId(null);
                    setFullScreenPicklistId(id);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold cursor-pointer"
                >
                  Open Picklist
                </button>
                {activeViewingPackingTask.status !== 'packed' ? (
                  <button
                    type="button"
                    onClick={() => {
                      const id = activeViewingPackingTask.id;
                      setViewingPackingTaskId(null);
                      setFullScreenPackingPicklistId(id);
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Mark Packed
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const pl = activeViewingPackingTask;
                      setViewingPackingTaskId(null);
                      setShowPackingSlipModal(pl);
                    }}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Print Label
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* VIEW MODAL B: PUTAWAY TASK DETAIL (ASSIGN + BULLET LIST) */}
      {/* ==================================================================== */}
      {activeViewingPutawayTask && (
        <div className="fixed inset-0 z-50 bg-[#f8fafc] text-slate-800 flex flex-col w-screen h-screen overflow-hidden animate-in fade-in duration-150">
          <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between shrink-0 shadow-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setViewingPutawayTaskId(null)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer transition"
              >
                <ArrowLeft className="w-4 h-4 text-emerald-600" />
                <span>Back</span>
              </button>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 font-mono">
                  Putaway: {activeViewingPutawayTask.id}
                </h2>
                <p className="text-xs text-slate-500">Task Assignment & Details</p>
              </div>
            </div>
            {getStatusBadge(activeViewingPutawayTask.status)}
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-3xl mx-auto bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <User className="w-4 h-4 text-emerald-600" />
                  <span className="font-bold text-slate-700">
                    {activeViewingPutawayTask.status === 'putaway_completed' ? 'Performed By:' : 'Assign Operator:'}
                  </span>
                </div>
                {activeViewingPutawayTask.status === 'putaway_completed' ? (
                  <span className="font-bold text-sm text-emerald-700">
                    {activeViewingPutawayTask.performedByName || activeViewingPutawayTask.assignedOperator || 'Completed'}
                  </span>
                ) : (
                  <select
                    value={activeViewingPutawayTask.assignedOperatorId || ''}
                    onChange={(e) => {
                      const res = assignPutawayTask(activeViewingPutawayTask.id, e.target.value);
                      showToast(res.message);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value="">
                      {activeViewingPutawayTask.assignedOperator?.trim()
                        ? `Current: ${activeViewingPutawayTask.assignedOperator}`
                        : 'Unassigned — Select Staff'}
                    </option>
                    {activeStaff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.id})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Putaway Task Details
                </h3>
                <ol className="divide-y divide-slate-100 bg-slate-50 rounded-xl border border-slate-200 list-none m-0 p-0">
                  {[
                    `Product: ${activeViewingPutawayTask.productName}`,
                    `SKU: ${activeViewingPutawayTask.sku} • Barcode: ${activeViewingPutawayTask.barcode}`,
                    `Quantity: ${activeViewingPutawayTask.quantity} Units`,
                    `Suggested Bin: ${activeViewingPutawayTask.suggestedBinCode}`,
                    `Source GRN: ${activeViewingPutawayTask.consignmentId || 'N/A'}`,
                    `Suggestion Reason: ${activeViewingPutawayTask.reasonForSuggestion}`,
                  ].map((detail, idx) => (
                    <li key={idx} className="p-3.5 flex items-start gap-3 text-xs text-slate-800">
                      <span className="w-6 h-6 rounded-full bg-slate-900 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}.
                      </span>
                      <span className="pt-0.5 font-medium leading-relaxed">{detail}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                {activeViewingPutawayTask.status === 'suggested' ? (
                  <button
                    type="button"
                    disabled={!operatorPermissions.putaway}
                    onClick={() => {
                      const task = activeViewingPutawayTask;
                      setViewingPutawayTaskId(null);
                      handleOpenScannerForPutaway(task);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold shadow-xs transition ${
                      operatorPermissions.putaway
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                        : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-50'
                    }`}
                  >
                    <QrCode className="w-4 h-4" />
                    <span>{operatorPermissions.putaway ? 'Scan & Putaway' : 'Putaway Disabled'}</span>
                  </button>
                ) : (
                  <span className="text-xs font-mono font-bold text-emerald-700">
                    Stored in {activeViewingPutawayTask.confirmedBinCode || activeViewingPutawayTask.suggestedBinCode}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* VIEW MODAL C: INBOUND DOCK GRN DETAIL (ASSIGN + BULLET LIST) */}
      {/* ==================================================================== */}
      {activeViewingInboundGrn && (
        <div className="fixed inset-0 z-50 bg-[#f8fafc] text-slate-800 flex flex-col w-screen h-screen overflow-hidden animate-in fade-in duration-150">
          <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between shrink-0 shadow-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setViewingInboundGrnId(null)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer transition"
              >
                <ArrowLeft className="w-4 h-4 text-emerald-600" />
                <span>Back</span>
              </button>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 font-mono">
                  GRN: {activeViewingInboundGrn.id}
                </h2>
                <p className="text-xs text-slate-500">Task Assignment & Details</p>
              </div>
            </div>
            {getStatusBadge(activeViewingInboundGrn.status)}
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-3xl mx-auto bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <User className="w-4 h-4 text-emerald-600" />
                  <span className="font-bold text-slate-700">
                    {activeViewingInboundGrn.status === 'completed' ? 'Performed By:' : 'Assign Operator:'}
                  </span>
                </div>
                {activeViewingInboundGrn.status === 'completed' ? (
                  <span className="font-bold text-sm text-emerald-700">
                    {activeViewingInboundGrn.performedByName || activeViewingInboundGrn.assignedOperatorName || 'Completed'}
                  </span>
                ) : (
                  <select
                    value={activeViewingInboundGrn.assignedOperatorId || ''}
                    onChange={(e) => {
                      const res = assignInboundShipment(activeViewingInboundGrn.id, e.target.value);
                      showToast(res.message);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value="">Unassigned — Select Staff</option>
                    {activeStaff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.id})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Inbound Shipment Details
                </h3>
                <ol className="divide-y divide-slate-100 bg-slate-50 rounded-xl border border-slate-200 list-none m-0 p-0">
                  <li className="p-3.5 flex items-start gap-3 text-xs text-slate-800">
                    <span className="w-6 h-6 rounded-full bg-slate-900 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      1.
                    </span>
                    <span className="pt-0.5 font-medium">
                      PO Number: {activeViewingInboundGrn.poNumber} • Expected: {activeViewingInboundGrn.expectedDate}
                    </span>
                  </li>
                  <li className="p-3.5 flex items-start gap-3 text-xs text-slate-800">
                    <span className="w-6 h-6 rounded-full bg-slate-900 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      2.
                    </span>
                    <span className="pt-0.5 font-medium">
                      Supplier: {activeViewingInboundGrn.supplierName}
                    </span>
                  </li>
                  {activeViewingInboundGrn.items.map((it, idx) => (
                    <li
                      key={`${it.productId}-${idx}`}
                      className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-800"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-slate-900 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                          {idx + 3}.
                        </span>
                        <div>
                          <p className="font-bold text-slate-900">{it.productName}</p>
                          <p className="font-mono text-slate-500 mt-0.5">
                            SKU: {it.sku} • Expected: {it.expectedQuantity} • Received: {it.receivedQuantity} • QC Passed: {it.qcPassedQuantity}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!operatorPermissions.receiving}
                        onClick={() => {
                          setViewingInboundGrnId(null);
                          setReceivingConsignment({
                            shipmentId: activeViewingInboundGrn.id,
                            poNumber: activeViewingInboundGrn.poNumber,
                            supplierName: activeViewingInboundGrn.supplierName,
                            productId: it.productId,
                            productName: it.productName,
                            sku: it.sku,
                            expectedQty: it.expectedQuantity,
                            category: it.category,
                          });
                          setReceivedCount(it.expectedQuantity);
                          setQcCount(it.expectedQuantity);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
                          operatorPermissions.receiving
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-600 cursor-pointer'
                            : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-50'
                        }`}
                      >
                        <Truck className="w-3.5 h-3.5" />
                        <span>{operatorPermissions.receiving ? 'Receive & QC' : 'Disabled'}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* VIEW MODAL D: MOTHER HUB & B2B SUPPLY CHAIN PO DETAIL */}
      {/* ==================================================================== */}
      {activeViewingSupplyChainPo && (
        <div className="fixed inset-0 z-50 bg-[#f8fafc] text-slate-800 flex flex-col w-screen h-screen overflow-hidden animate-in fade-in duration-150">
          <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between shrink-0 shadow-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setViewingSupplyChainPoId(null)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer transition"
              >
                <ArrowLeft className="w-4 h-4 text-emerald-600" />
                <span>Back</span>
              </button>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 font-mono">
                  PO: {activeViewingSupplyChainPo.id}
                </h2>
                <p className="text-xs text-slate-500">Task Assignment & Details</p>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border bg-amber-50 text-amber-800 border-amber-200">
              {activeViewingSupplyChainPo.status}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-3xl mx-auto bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <User className="w-4 h-4 text-emerald-600" />
                  <span className="font-bold text-slate-700">Assign Operator:</span>
                </div>
                <select
                  value={activeViewingSupplyChainPo.assignedOperatorId || ''}
                  onChange={(e) => {
                    const res = assignSupplyChainPoOperator(activeViewingSupplyChainPo.id, e.target.value);
                    showToast(res.message);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                >
                  <option value="">Unassigned — Select Staff</option>
                  {activeStaff
                    .filter((s) => s.facilityType !== 'mother_hub')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.id})
                      </option>
                    ))}
                </select>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  PO Shipment Details
                </h3>
                <ol className="divide-y divide-slate-100 bg-slate-50 rounded-xl border border-slate-200 list-none m-0 p-0">
                  {[
                    `PO ID: ${activeViewingSupplyChainPo.id}${
                      activeViewingSupplyChainPo.grnId
                        ? ` • GRN ID: ${activeViewingSupplyChainPo.grnId}`
                        : ''
                    }${
                      activeViewingSupplyChainPo.totIds && activeViewingSupplyChainPo.totIds.length > 0
                        ? ` • Tot ID(s): ${activeViewingSupplyChainPo.totIds
                            .map((tid) => motherHubTots.find((t) => t.id === tid)?.totCode || tid)
                            .join(', ')}`
                        : ''
                    }`,
                    `Source (${activeViewingSupplyChainPo.poType === 'mother_hub' ? 'HubOS' : 'B2B Dealer'}): ${
                      activeViewingSupplyChainPo.sourceName
                    }`,
                    `Vehicle: ${activeViewingSupplyChainPo.dispatchDetails?.vehicleNo || 'N/A'} • Driver: ${
                      activeViewingSupplyChainPo.dispatchDetails?.driverName || 'N/A'
                    } (${activeViewingSupplyChainPo.dispatchDetails?.driverPhone || 'N/A'}) • Challan: ${
                      activeViewingSupplyChainPo.dispatchDetails?.outwardChallanNo || 'N/A'
                    }`,
                    `Grand Total: ₹${activeViewingSupplyChainPo.grandTotal.toLocaleString('en-IN')} (${
                      activeViewingSupplyChainPo.totalQuantity
                    } total units)`,
                    ...activeViewingSupplyChainPo.items.map(
                      (i) => `Item: ${i.productName} • Ordered Qty: ${i.orderedQuantity}`
                    ),
                  ].map((detail, idx) => (
                    <li key={idx} className="p-3.5 flex items-start gap-3 text-xs text-slate-800">
                      <span className="w-6 h-6 rounded-full bg-slate-900 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}.
                      </span>
                      <span className="pt-0.5 font-medium leading-relaxed">{detail}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    const grnNum = `GRN-2026-${Math.floor(1000 + Math.random() * 9000)}`;
                    const res = receiveSupplyChainPO(activeViewingSupplyChainPo.id, {
                      grnNumber: grnNum,
                      receivedAt: new Date().toISOString(),
                      receivedBy: activeViewingSupplyChainPo.assignedOperatorName || 'WMS Dock Staff (Station Lead)',
                      dockNumber: 'Bay 1 WMS Dock',
                      totalUnitsOrdered: activeViewingSupplyChainPo.totalQuantity,
                      totalUnitsReceived: activeViewingSupplyChainPo.totalQuantity,
                      totalUnitsAccepted: activeViewingSupplyChainPo.totalQuantity,
                      totalUnitsDamaged: 0,
                      verifiedPayableAmount: activeViewingSupplyChainPo.grandTotal,
                      inspectorNotes: 'Directly received via WMS Inbound Dock. All cartons sealed.',
                    });
                    if (res.success) {
                      setViewingSupplyChainPoId(null);
                      showToast(res.message || `GRN ${grnNum} issued.`);
                    }
                  }}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Receive & Issue GRN</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 4: INBOUND GRN RECEIVING & QC (FULL SCREEN) */}
      {/* ==================================================================== */}
      {receivingConsignment && (
        <div className="fixed inset-0 z-50 bg-white w-screen h-screen flex flex-col overflow-y-auto p-4 sm:p-8 animate-in fade-in duration-100">
          <div className="w-full max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4 text-slate-800">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Truck className="w-4 h-4 text-emerald-600" />
                Receive Inbound Shipment ({receivingConsignment.shipmentId})
              </h3>
              <button
                onClick={() => setReceivingConsignment(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <p className="text-xs text-slate-500 font-mono">
                PO: {receivingConsignment.poNumber} • {receivingConsignment.supplierName}
              </p>
              <h4 className="font-bold text-slate-900 text-sm mt-1">
                {receivingConsignment.productName}
              </h4>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                Expected Quantity: {receivingConsignment.expectedQty}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 font-semibold mb-1">Received Units</label>
                <input
                  type="number"
                  value={receivedCount}
                  onChange={(e) => setReceivedCount(parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-slate-50 text-slate-900 rounded-xl border border-slate-200 text-xs font-mono focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 font-semibold mb-1">QC Passed Units</label>
                <input
                  type="number"
                  value={qcCount}
                  onChange={(e) => setQcCount(parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-slate-50 text-slate-900 rounded-xl border border-slate-200 text-xs font-mono focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setReceivingConsignment(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const shipmentId = receivingConsignment.shipmentId;
                  const productId = receivingConsignment.productId;
                  void confirmAction({
                    action: `confirm inbound GRN receipt (${receivedCount} units) for shipment ${shipmentId}`,
                    module: 'warehouse_wms',
                    targetId: shipmentId,
                    onConfirm: () => {
                      const res = receiveInboundItem(
                        shipmentId,
                        productId,
                        receivedCount,
                        qcCount
                      );
                      setReceivingConsignment(null);
                      showToast(res.message);
                      return res;
                    },
                  });
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs cursor-pointer"
              >
                Confirm GRN & Auto-Suggest Bin
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 5: RESTORE TO DEFAULT CONFIRMATION (FULL SCREEN) */}
      {/* ==================================================================== */}
      {showRestoreModal && (
        <div className="fixed inset-0 z-50 bg-white w-screen h-screen flex flex-col items-center justify-center p-4 sm:p-8 animate-in fade-in duration-100">
          <div className="w-full max-w-xl bg-white border border-amber-300 rounded-2xl p-6 shadow-sm space-y-4 text-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center border border-amber-200">
                <RotateCcw className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">Restore to Default?</h3>
                <p className="text-xs text-slate-500">Reset all WMS bins, picklists & orders</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              This will immediately restore all COCO warehouse aisles, racks, bins, picklists, putaway tasks, and store orders to their clean default state.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowRestoreModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteRestore}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs shadow-xs cursor-pointer"
              >
                Yes, Restore to Default
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 6: SHIPPING LABEL & PACKING SLIP (FULL SCREEN) */}
      {/* ==================================================================== */}
      {showPackingSlipModal && (
        <div className="fixed inset-0 z-50 bg-white w-screen h-screen flex flex-col items-center justify-center p-4 sm:p-8">
          <div className="w-full max-w-xl bg-white text-slate-900 border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">
                  FULFILLMENTOS DISPATCH LABEL
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  AWB: {showPackingSlipModal.packingDetails?.trackingAwbNumber}
                </p>
              </div>
              <button
                onClick={() => setShowPackingSlipModal(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 bg-slate-100 rounded-xl text-center space-y-1">
              <div className="font-mono text-2xl tracking-[0.25em] font-black">
                ||| |||| || ||| |||| |||
              </div>
              <p className="text-xs font-mono font-bold text-slate-700">
                {showPackingSlipModal.packingDetails?.trackingAwbNumber}
              </p>
            </div>

            <div className="space-y-1 text-xs text-slate-700">
              <p>
                <strong>Order ID:</strong> #{showPackingSlipModal.orderId}
              </p>
              <p>
                <strong>Picklist ID:</strong> {showPackingSlipModal.id}
              </p>
              <p>
                <strong>Packet ID:</strong>{' '}
                <span className="font-mono font-bold text-indigo-700">
                  {showPackingSlipModal.packingDetails?.packetId || 'N/A'}
                </span>
              </p>
              <p>
                <strong>Bag ID:</strong>{' '}
                <span className="font-mono font-bold text-amber-700">
                  {showPackingSlipModal.packingDetails?.bagId || 'N/A'}
                </span>{' '}
                • <strong>Carton Box ID:</strong>{' '}
                <span className="font-mono font-bold text-sky-700">
                  {showPackingSlipModal.packingDetails?.cartonBoxId || 'N/A'}
                </span>
              </p>
              <p>
                <strong>Assigned Counter:</strong>{' '}
                <span className="font-bold text-emerald-700">
                  {showPackingSlipModal.packingDetails?.pickupCounterNumber || 'Counter #1'} (
                  {showPackingSlipModal.packingDetails?.pickupCounterName || 'Pickup Desk'})
                </span>
              </p>
              <p>
                <strong>Order Pack Time:</strong>{' '}
                {showPackingSlipModal.packingDetails?.packedAt
                  ? new Date(showPackingSlipModal.packingDetails.packedAt).toLocaleString('en-IN')
                  : 'Just now'}
              </p>
              <p>
                <strong>Warehouse:</strong> {showPackingSlipModal.warehouseName}
              </p>
              <p>
                <strong>Box & Weight:</strong> {showPackingSlipModal.packingDetails?.boxType} ({showPackingSlipModal.packingDetails?.grossWeightKg} kg)
              </p>
              <p>
                <strong>Seal:</strong> {showPackingSlipModal.packingDetails?.securitySealCode}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
              <button
                onClick={() => setShowPackingSlipModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 7: CAMERA BARCODE SCANNER */}
      {/* ==================================================================== */}
      <BarcodeScannerModal
        isOpen={scannerModalState.isOpen}
        onClose={() => setScannerModalState({ isOpen: false })}
        expectedBarcode={scannerModalState.expectedBarcode}
        expectedBarcodes={scannerModalState.expectedBarcodes}
        expectedSku={scannerModalState.expectedSku}
        expectedItemName={scannerModalState.expectedItemName}
        onScanSuccess={handleScanSuccess}
      />

      {/* ==================================================================== */}
      {/* MODAL 8: PACKER ONBOARDING & ACCESS CONTROL MANAGER */}
      {/* ==================================================================== */}
      {showPackerManagerModal && (
        <PackerOnboardingManager
          initialMode={packerManagerInitialMode}
          onClose={() => setShowPackerManagerModal(false)}
        />
      )}

      {/* ==================================================================== */}
      {/* MODAL 9: PACKER MOBILE + STORE OTP LOGIN (FULL SCREEN) */}
      {/* ==================================================================== */}
      {showPackerLoginModal && (
        <div className="fixed inset-0 z-60 bg-white w-screen h-screen flex flex-col items-center justify-center p-4 sm:p-8 overflow-y-auto animate-in fade-in duration-100">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-sm p-5 sm:p-6 space-y-5 text-slate-800">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700">
                  <Smartphone className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-900 text-base">Packer Login</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPackerLoginModal(false);
                  if (initialOpenPackerLogin && (!isAuthenticated || currentRole === 'customer')) {
                    handleCloseStation();
                  }
                }}
                className="text-slate-400 hover:text-slate-700 cursor-pointer p-1"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleVerifyPackerLogin} className="space-y-4">
              {/* Mobile Number Input + Ask OTP */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mobile Number <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      placeholder="Enter mobile number"
                      value={loginMobile}
                      onChange={(e) => {
                        setLoginMobile(e.target.value);
                        if (loginOtpRequested) setLoginOtpRequested(false);
                      }}
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-mono focus:bg-white focus:outline-none focus:border-slate-900"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleAskOtpToStore}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition shrink-0 cursor-pointer"
                  >
                    Ask OTP to Store
                  </button>
                </div>
              </div>

              {loginOtpRequested && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>OTP sent to Store Desk. Enter OTP below.</span>
                </div>
              )}

              {/* Enter OTP Input */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Enter OTP <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    placeholder="Enter 6-digit OTP"
                    value={enteredOtp}
                    onChange={(e) => setEnteredOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-base text-slate-900 font-mono font-bold tracking-widest text-center focus:bg-white focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              {loginError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{loginError}</span>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowPackerLoginModal(false);
                    if (initialOpenPackerLogin && (!isAuthenticated || currentRole === 'customer')) {
                      handleCloseStation();
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Submit</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 10: WMS STORE OTP DESK (FULL SCREEN) */}
      {/* ==================================================================== */}
      {showStoreDeskOtpsModal && (
        <div className="fixed inset-0 z-60 bg-white w-screen h-screen flex flex-col items-center justify-center p-4 sm:p-8 overflow-y-auto animate-in fade-in duration-100">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl shadow-sm p-5 sm:p-6 space-y-4 text-slate-800">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    WMS Store Desk: Packer Login OTP Queue
                  </h3>
                  <p className="text-xs text-slate-500">
                    6-digit random OTPs visible to Store / Admin for packer tablet logins
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowStoreDeskOtpsModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* List of active OTP sessions */}
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {activeStoreOtps.length === 0 ? (
                <div className="text-center py-8 bg-slate-50 rounded-xl border border-slate-200">
                  <KeyRound className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-700">No active login OTP requests</p>
                  <p className="text-[11px] text-slate-400 mt-1 max-w-xs mx-auto">
                    When a packer types their mobile number and clicks "Ask OTP to Store", their 6-digit OTP appears here instantly.
                  </p>
                </div>
              ) : (
                activeStoreOtps.map((session, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 bg-slate-50 rounded-xl border border-emerald-200 hover:border-emerald-400 transition space-y-2.5 shadow-2xs"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-slate-900 text-sm">{session.packerName}</h4>
                        <p className="text-xs text-slate-500 font-mono mt-0.5">
                          Mobile: {session.mobileNumber}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {session.facilityType === 'mother_hub' ? 'HubOS' : 'Store'} •{' '}
                          {session.facilityType === 'mother_hub'
                            ? session.motherHubName || session.warehouseId
                            : `${session.storeName} • ${session.warehouseId}`}
                        </p>
                      </div>

                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                        Active Now
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3 p-2 bg-white rounded-lg border border-slate-200">
                      <div>
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">
                          6-Digit Store OTP (Provide to Packer)
                        </span>
                        <span className="font-mono font-extrabold text-xl text-emerald-700 tracking-widest">
                          {session.otp}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText?.(session.otp);
                          setOtpCopiedSessionId(session.otp);
                          showToast(`Copied OTP ${session.otp} to clipboard!`);
                          setTimeout(() => setOtpCopiedSessionId(null), 2000);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                      >
                        {otpCopiedSessionId === session.otp ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{otpCopiedSessionId === session.otp ? 'Copied' : 'Copy OTP'}</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-500">
                OTPs expire automatically after 15 minutes
              </span>
              <button
                type="button"
                onClick={() => setShowStoreDeskOtpsModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 cursor-pointer"
              >
                Close Desk
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 10: MASTER WAREHOUSE, FLOOR & BIN MANAGER (ADMIN & STORE APPROVAL) */}
      {/* ==================================================================== */}
      {showHierarchyManagerModal && (
        <WarehouseBinManagerModal
          initialTab={pendingHierarchyApprovalsCount > 0 ? 'approvals' : 'bins'}
          onClose={() => setShowHierarchyManagerModal(false)}
        />
      )}

      {/* ==================================================================== */}
      {/* MODAL 10B: BULK BIN EXCEL IMPORT & EXPORT (.XLSX / .CSV)             */}
      {/* ==================================================================== */}
      <BulkBinExcelModal
        isOpen={showBulkBinExcelModal}
        onClose={() => setShowBulkBinExcelModal(false)}
        warehouseId={currentWarehouse?.id}
      />

      {/* ==================================================================== */}
      {/* MODAL 11: WMS TRANSACTION LOG & AUDIT TRAIL (MULTI-FILTER & ARCHIVE) */}
      {/* ==================================================================== */}
      {showTransactionLogModal && (
        <WmsTransactionLogModal
          initialCategory={transactionLogInitialCategory}
          onClose={() => setShowTransactionLogModal(false)}
        />
      )}

      {/* ==================================================================== */}
      {/* MODAL 12: WMS & ORDER AUTOMATION ENGINE POPUPS (DESK CONFIRMATION & EXPRESS AWB) */}
      {/* ==================================================================== */}
      {pendingOrderConfirmation && (
        <AdminOrderAutomationModal
          order={pendingOrderConfirmation.order}
          isOpen={Boolean(pendingOrderConfirmation)}
          step={pendingOrderConfirmation.step}
          onClose={() => setPendingOrderConfirmation(null)}
          onConfirmPayment={(orderId, utr, note) => confirmOrderPayment(orderId, utr, note)}
          onConfirmOrderAcceptance={(orderId, preferredPackerId) =>
            confirmOrderAcceptance(orderId, preferredPackerId)
          }
          onRejectOrder={(orderId, reason) => {
            rejectUpiPayment(orderId, reason);
            setPendingOrderConfirmation(null);
          }}
          onDutyPackers={onDutyPackers}
        />
      )}

      {pendingExpressShipmentOrder && (
        <ExpressShipmentAwbModal
          order={pendingExpressShipmentOrder}
          isOpen={Boolean(pendingExpressShipmentOrder)}
          onClose={() => setPendingExpressShipmentOrder(null)}
          onConfirmShipment={(params) => createExpressShipmentAndAWB(params)}
          defaultCarrier={settings.defaultExpressCarrier || 'BlueDart'}
        />
      )}

      {swapModalTarget && (() => {
        const linkedOrder = orders.find((o) => o.id === swapModalTarget.picklist.orderId);
        const orderItem = linkedOrder?.items.find(
          (i) => i.productId === swapModalTarget.item.productId
        );
        const origPrice =
          orderItem?.unitPrice ||
          products.find((p) => p.id === swapModalTarget.item.productId)?.regularPrice ||
          0;
        const maxQty = Math.max(
          1,
          swapModalTarget.item.quantityRequired - swapModalTarget.item.quantityPicked
        );
        return (
          <WmsSwapItemModal
            orderId={swapModalTarget.picklist.orderId}
            picklistId={swapModalTarget.picklist.id}
            picklistItem={swapModalTarget.item}
            originalUnitPrice={origPrice}
            maxQty={maxQty}
            products={products}
            actorName={currentUser?.name || 'WMS Operator'}
            onClose={() => setSwapModalTarget(null)}
            onRequestSwap={requestOrderItemSwap}
            onMarkShortRefund={markOrderItemShortAndRefund}
          />
        );
      })()}
    </div>
  );
};
