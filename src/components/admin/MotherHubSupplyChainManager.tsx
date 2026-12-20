import React, { useState, useMemo } from 'react';
import {
  Boxes,
  Truck,
  CheckCircle2,
  Clock,
  Receipt,
  CreditCard,
  Building2,
  Store,
  Search,
  Filter,
  Plus,
  Eye,
  Printer,
  X,
  Package,
  Layers,
  Check,
  ChevronRight,
  Maximize2,
  Minimize2,
  Trash2,
  Edit,
  KeyRound,
  Shield,
  CheckSquare,
  Square,
  ArrowRight,
  ExternalLink,
  AlertCircle,
  UserPlus,
  Copy,
  Upload,
  FileText,
  Phone,
  ShieldCheck,
  Home,
  ShoppingCart,
  Bell,
  User,
  LayoutGrid,
  ChevronDown,
  QrCode,
  IndianRupee,
  ClipboardList,
  Menu,
  Users,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import {
  SupplyChainPO,
  SupplyChainPOType,
  SupplyChainPOStatus,
  SupplyChainPOItem,
  SupplyChainPackingDetails,
  SupplyChainDispatchDetails,
  SupplyChainGRNDetails,
  SupplyChainSettlementDetails,
  MotherHub,
  B2BDealer,
  MotherHubPallet,
} from '../../types/supplyChain';
import { Role, UserAccount, ProductCategory } from '../../types';

interface MotherHubSupplyChainManagerProps {
  onCloseFullScreen?: () => void;
  initialFullScreen?: boolean;
}

export const MotherHubSupplyChainManager: React.FC<MotherHubSupplyChainManagerProps> = ({
  onCloseFullScreen,
  initialFullScreen = false,
}) => {
  const {
    motherHubs,
    b2bDealers,
    supplyChainPOs,
    supplyChainSettlements,
    motherHubPallets,
    products,
    outlets,
    activeOutlet,
    accounts,
    currentRole,
    currentUser,
    createSupplyChainPO,
    acceptSupplyChainPO,
    packSupplyChainPO,
    dispatchSupplyChainPO,
    receiveSupplyChainPO,
    settleSupplyChainPO,
    cancelSupplyChainPO,
    createMotherHub,
    updateMotherHub,
    deleteMotherHub,
    bulkDeleteMotherHubs,
    createB2BDealer,
    updateB2BDealer,
    deleteB2BDealer,
    bulkDeleteB2BDealers,
    createMotherHubPallet,
    updateMotherHubPallet,
    deleteMotherHubPallet,
    bulkDeleteMotherHubPallets,
    bulkUpdateMotherHubPalletsStatus,
    bulkAcceptSupplyChainPOs,
    bulkDispatchSupplyChainPOs,
    bulkSettleSupplyChainPOs,
    bulkCancelSupplyChainPOs,
    createHubOrDealerStaffAccount,
    deleteStoreStaffAccount,
    motherHubTots,
    motherHubPicklists,
    wmsStaff,
    createMotherHubTot,
    deleteMotherHubTot,
    createMotherHubPicklistFromPO,
    assignMotherHubPicklistToPacker,
    dispatchMotherHubTotToStore,
    createMotherHubPacker,
    wmsPackerRequests,
    approvePackerRequest,
    rejectPackerRequest,
    updatePackerPermissions,
    updateStaffShiftStatus,
    packerLoginOtps,
    generatePackerLoginOtp,
    fbaInboundRequests,
    createFbaInboundRequest,
    assignFbaRequestToPacker,
    assignFbaGrnPutawayToPacker,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  const isSuperAdmin = currentRole === 'super_admin';
  const isMotherHubRole = currentRole === 'mother_hub_admin' || currentRole === 'mother_hub_user';
  const isB2bDealerRole = currentRole === 'b2b_dealer_admin' || currentRole === 'b2b_dealer_user';
  const isStoreRole = !isSuperAdmin && !isMotherHubRole && !isB2bDealerRole;

  const currentSupplyAccount = useMemo(
    () => accounts.find((a) => a.id === currentUser.id || a.email === currentUser.email),
    [accounts, currentUser.id, currentUser.email]
  );

  const myMotherHub = useMemo(
    () => motherHubs.find((h) => h.id === currentSupplyAccount?.motherHubId) || motherHubs[0],
    [motherHubs, currentSupplyAccount?.motherHubId]
  );
  const myB2bDealer = useMemo(
    () => b2bDealers.find((d) => d.id === currentSupplyAccount?.b2bDealerId) || b2bDealers[0],
    [b2bDealers, currentSupplyAccount?.b2bDealerId]
  );
  const myStoreId =
    currentUser.storeId ||
    currentSupplyAccount?.outletId ||
    (currentRole === 'vendor' ? currentUser.id : activeOutlet?.id || 'out_hazratganj');

  // Full Screen & Header Popover States
  const [isFullScreen, setIsFullScreen] = useState(initialFullScreen);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showAlertsPopover, setShowAlertsPopover] = useState(false);
  const [showProfilePopover, setShowProfilePopover] = useState(false);

  // Active Tab
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'all_pos' | 'fba_inbound' | 'tot_picklists' | 'hub_packers' | 'mother_hubs' | 'pallets' | 'b2b_dealers' | 'dock_receiving' | 'settlements' | 'user_logins'
  >(() => (isMotherHubRole ? 'dashboard' : isStoreRole ? 'fba_inbound' : 'all_pos'));

  React.useEffect(() => {
    if (isStoreRole) {
      if (activeTab !== 'fba_inbound') {
        setActiveTab('fba_inbound');
      }
    } else if (isMotherHubRole) {
      if (['b2b_dealers', 'dock_receiving'].includes(activeTab)) {
        setActiveTab('dashboard');
      }
    } else if (isB2bDealerRole) {
      if (!['all_pos', 'settlements', 'user_logins'].includes(activeTab)) {
        setActiveTab('all_pos');
      }
    } else if (activeTab === 'dashboard') {
      setActiveTab('all_pos');
    }
  }, [isMotherHubRole, isStoreRole, isB2bDealerRole, activeTab]);

  // Tot & Picklist UI state
  const [selectedPoForPicklist, setSelectedPoForPicklist] = useState<string>(
    supplyChainPOs.find((p) => p.poType === 'mother_hub' && p.status !== 'cancelled')?.id || ''
  );
  const [customTotCodes, setCustomTotCodes] = useState<Record<string, string>>({});
  const [selectedPackerByPicklist, setSelectedPackerByPicklist] = useState<Record<string, string>>({});

  // Filters & Search
  const [streamFilter, setStreamFilter] = useState<'all' | 'mother_hub' | 'b2b_dealer'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedHubFilter, setSelectedHubFilter] = useState<string>('all');
  const [palletStatusFilter, setPalletStatusFilter] = useState<string>('all');

  // Bulk Selection States
  const [selectedPoIds, setSelectedPoIds] = useState<string[]>([]);
  const [selectedPalletIds, setSelectedPalletIds] = useState<string[]>([]);
  const [selectedUnpaidPoIds, setSelectedUnpaidPoIds] = useState<string[]>([]);
  const [selectedHubIds, setSelectedHubIds] = useState<string[]>([]);
  const [selectedDealerIds, setSelectedDealerIds] = useState<string[]>([]);

  // Modals state
  const [showCreatePoModal, setShowCreatePoModal] = useState(false);
  const [selectedPoForDetails, setSelectedPoForDetails] = useState<SupplyChainPO | null>(null);
  const [selectedPoForPacking, setSelectedPoForPacking] = useState<SupplyChainPO | null>(null);
  const [selectedPoForDispatch, setSelectedPoForDispatch] = useState<SupplyChainPO | null>(null);
  const [selectedPoForReceiving, setSelectedPoForReceiving] = useState<SupplyChainPO | null>(null);
  const [selectedPoForSettlement, setSelectedPoForSettlement] = useState<SupplyChainPO | null>(null);
  const [showPrintVoucherModal, setShowPrintVoucherModal] = useState<SupplyChainPO | null>(null);

  // Hub modals
  const [showHubModal, setShowHubModal] = useState(false);
  const [editingHub, setEditingHub] = useState<MotherHub | null>(null);
  const [hubModalError, setHubModalError] = useState<string | null>(null);

  // Dealer modals
  const [showDealerModal, setShowDealerModal] = useState(false);
  const [editingDealer, setEditingDealer] = useState<B2BDealer | null>(null);
  const [dealerModalError, setDealerModalError] = useState<string | null>(null);

  // Pallet modals
  const [showPalletModal, setShowPalletModal] = useState(false);
  const [editingPallet, setEditingPallet] = useState<MotherHubPallet | null>(null);

  // Staff Account modal
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [staffModalError, setStaffModalError] = useState<string | null>(null);

  // Create Mother Hub Packer modal
  const [showCreateHubPackerModal, setShowCreateHubPackerModal] = useState(false);
  const [hubPackerName, setHubPackerName] = useState('');
  const [hubPackerMobile, setHubPackerMobile] = useState('');
  const [hubPackerAadhar, setHubPackerAadhar] = useState('');
  const [hubPackerPan, setHubPackerPan] = useState('');
  const [hubPackerTargetHubId, setHubPackerTargetHubId] = useState('');
  const [hubPackerAadharFrontUrl, setHubPackerAadharFrontUrl] = useState('');
  const [hubPackerAadharBackUrl, setHubPackerAadharBackUrl] = useState('');
  const [hubPackerPanUrl, setHubPackerPanUrl] = useState('');
  const [hubPackerModalError, setHubPackerModalError] = useState<string | null>(null);
  const [hubPackerSuccess, setHubPackerSuccess] = useState<{
    packerName: string;
    hubName: string;
    initialOtp: string;
  } | null>(null);
  const [copiedHubOtp, setCopiedHubOtp] = useState<string | null>(null);

  // Bulk Settlement modal
  const [showBulkSettleModal, setShowBulkSettleModal] = useState(false);

  // FBA Inbound Request modal & HubOS Assignment UI state
  const myStoreOutlet = useMemo(() => outlets.find((o) => o.id === myStoreId), [outlets, myStoreId]);
  const isVendorOrNonCocoStore = useMemo(
    () => currentRole === 'vendor' || Boolean(myStoreOutlet && myStoreOutlet.ownershipModel !== 'COCO'),
    [currentRole, myStoreOutlet]
  );
  const nonCocoOutlets = useMemo(() => outlets.filter((o) => o.ownershipModel !== 'COCO'), [outlets]);
  const sortedHubsForSeller = useMemo(() => {
    const myState = (myStoreOutlet?.state || currentSupplyAccount?.state || '').toLowerCase();
    const myDistrict = (myStoreOutlet?.district || currentSupplyAccount?.district || '').toLowerCase();
    return [...motherHubs].sort((a, b) => {
      const aMatch =
        (myDistrict && (a.district?.toLowerCase() === myDistrict || a.city?.toLowerCase() === myDistrict) ? 2 : 0) +
        (myState && a.state?.toLowerCase() === myState ? 1 : 0);
      const bMatch =
        (myDistrict && (b.district?.toLowerCase() === myDistrict || b.city?.toLowerCase() === myDistrict) ? 2 : 0) +
        (myState && b.state?.toLowerCase() === myState ? 1 : 0);
      return bMatch - aMatch;
    });
  }, [motherHubs, myStoreOutlet?.state, myStoreOutlet?.district, currentSupplyAccount?.state, currentSupplyAccount?.district]);

  const [showCreateFbaModal, setShowCreateFbaModal] = useState(false);
  const [fbaSourceOutletId, setFbaSourceOutletId] = useState<string>(() => {
    if (currentRole === 'vendor') return myStoreId;
    const activeO = outlets.find((o) => o.id === myStoreId);
    if (activeO && activeO.ownershipModel !== 'COCO') return activeO.id;
    return outlets.find((o) => o.ownershipModel !== 'COCO')?.id || '';
  });
  React.useEffect(() => {
    if (isStoreRole && isVendorOrNonCocoStore) {
      setFbaSourceOutletId(myStoreOutlet?.id || myStoreId);
    }
  }, [isStoreRole, isVendorOrNonCocoStore, myStoreOutlet?.id, myStoreId]);
  const [fbaTargetHubId, setFbaTargetHubId] = useState<string>(() => sortedHubsForSeller[0]?.id || motherHubs[0]?.id || '');
  const [fbaNotes, setFbaNotes] = useState<string>('');
  const [fbaDraftItems, setFbaDraftItems] = useState<Array<{ productId: string; expectedQty: number }>>(() => [
    { productId: products[0]?.id || '', expectedQty: 5 },
  ]);
  const [fbaPackerSelect, setFbaPackerSelect] = useState<Record<string, string>>({});
  const [fbaPutawayPackerSelect, setFbaPutawayPackerSelect] = useState<Record<string, string>>({});
  const [fbaPutawayPalletSelect, setFbaPutawayPalletSelect] = useState<Record<string, string>>({});

  // Notice banner
  const [notice, setNotice] = useState<string | null>(null);
  const triggerNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  // Role-Scoped Data Slices
  const scopedPOs = useMemo(() => {
    if (isSuperAdmin) return supplyChainPOs;
    if (isMotherHubRole) {
      return supplyChainPOs.filter(
        (po) =>
          po.poType === 'mother_hub' &&
          (!myMotherHub ||
            po.sourceId === myMotherHub.id ||
            myMotherHub.serviceableOutlets.includes(po.destinationId))
      );
    }
    if (isB2bDealerRole) {
      return supplyChainPOs.filter(
        (po) => po.poType === 'b2b_dealer' && (!myB2bDealer || po.sourceId === myB2bDealer.id)
      );
    }
    return supplyChainPOs.filter((po) => po.destinationId === myStoreId);
  }, [supplyChainPOs, isSuperAdmin, isMotherHubRole, isB2bDealerRole, myMotherHub, myB2bDealer, myStoreId]);

  const scopedMotherHubs = useMemo(() => {
    if (isSuperAdmin) return motherHubs;
    if (isMotherHubRole) {
      return myMotherHub ? [myMotherHub] : motherHubs;
    }
    if (isStoreRole) {
      const assigned = motherHubs.filter((h) => h.serviceableOutlets?.includes(myStoreId));
      return assigned.length > 0 ? assigned : motherHubs;
    }
    return [];
  }, [motherHubs, isSuperAdmin, isMotherHubRole, isStoreRole, myMotherHub, myStoreId]);

  const scopedPicklists = useMemo(() => {
    if (isSuperAdmin) return motherHubPicklists;
    if (isMotherHubRole) {
      return motherHubPicklists.filter((pk) => !myMotherHub || pk.motherHubId === myMotherHub.id);
    }
    if (isStoreRole) {
      return motherHubPicklists.filter((pk) => pk.destinationStoreId === myStoreId);
    }
    return [];
  }, [motherHubPicklists, isSuperAdmin, isMotherHubRole, isStoreRole, myMotherHub, myStoreId]);

  const scopedTots = useMemo(() => {
    if (isSuperAdmin) return motherHubTots;
    if (isMotherHubRole) {
      return motherHubTots.filter((t) => !myMotherHub || t.motherHubId === myMotherHub.id);
    }
    if (isStoreRole) {
      return motherHubTots.filter((t) => t.destinationStoreId === myStoreId);
    }
    return [];
  }, [motherHubTots, isSuperAdmin, isMotherHubRole, isStoreRole, myMotherHub, myStoreId]);

  const scopedHubPackers = useMemo(() => {
    return wmsStaff.filter(
      (s) =>
        s.facilityType === 'mother_hub' &&
        (!isMotherHubRole || !myMotherHub || !s.motherHubId || s.motherHubId === myMotherHub.id)
    );
  }, [wmsStaff, isMotherHubRole, myMotherHub]);

  const scopedHubPendingPackerRequests = useMemo(() => {
    return wmsPackerRequests.filter(
      (r) =>
        r.facilityType === 'mother_hub' &&
        r.status === 'pending' &&
        (!isMotherHubRole || !myMotherHub || !r.motherHubId || r.motherHubId === myMotherHub.id)
    );
  }, [wmsPackerRequests, isMotherHubRole, myMotherHub]);

  const activeHubPackerOtps = useMemo(() => {
    return packerLoginOtps.filter(
      (s) =>
        !s.isUsed &&
        s.facilityType === 'mother_hub' &&
        (!isMotherHubRole || !myMotherHub || !s.motherHubId || s.motherHubId === myMotherHub.id)
    );
  }, [packerLoginOtps, isMotherHubRole, myMotherHub]);

  const scopedFbaRequests = useMemo(() => {
    if (isSuperAdmin) return fbaInboundRequests;
    if (isMotherHubRole) {
      return fbaInboundRequests.filter((r) => !myMotherHub || r.targetHubId === myMotherHub.id);
    }
    if (isStoreRole) {
      return fbaInboundRequests.filter((r) => r.sourceOutletId === myStoreId);
    }
    return [];
  }, [fbaInboundRequests, isSuperAdmin, isMotherHubRole, isStoreRole, myMotherHub, myStoreId]);

  const scopedSettlements = useMemo(() => {
    if (isSuperAdmin) return supplyChainSettlements;
    if (isMotherHubRole && myMotherHub) {
      return supplyChainSettlements.filter(
        (s) => s.entityId === myMotherHub.id || s.entityName === myMotherHub.name
      );
    }
    if (isB2bDealerRole && myB2bDealer) {
      return supplyChainSettlements.filter(
        (s) => s.entityId === myB2bDealer.id || s.entityName === myB2bDealer.name
      );
    }
    return supplyChainSettlements.filter((s) => s.payerStoreId === myStoreId);
  }, [supplyChainSettlements, isSuperAdmin, isMotherHubRole, isB2bDealerRole, myMotherHub, myB2bDealer, myStoreId]);

  // Metrics
  const metrics = useMemo(() => {
    const totalPOs = scopedPOs.length;
    const inTransit = scopedPOs.filter((p) => p.status === 'dispatched').length;
    const readyToSettle = scopedPOs.filter((p) => p.status === 'received' && p.paymentStatus !== 'settled').length;
    const settledAmount = scopedSettlements.reduce((s, r) => s + r.amount, 0);
    const relevantPallets = isMotherHubRole && myMotherHub
      ? motherHubPallets.filter((p) => p.hubId === myMotherHub.id)
      : motherHubPallets;
    const totalPallets = relevantPallets.length;
    const occupiedPallets = relevantPallets.filter((p) => p.status === 'partially_loaded' || p.status === 'full').length;
    return { totalPOs, inTransit, readyToSettle, settledAmount, totalPallets, occupiedPallets };
  }, [scopedPOs, scopedSettlements, motherHubPallets, isMotherHubRole, myMotherHub]);

  // Filtered POs
  const filteredPOs = useMemo(() => {
    return scopedPOs.filter((po) => {
      if (streamFilter !== 'all' && po.poType !== streamFilter) return false;
      if (statusFilter !== 'all' && po.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          po.id.toLowerCase().includes(q) ||
          po.sourceName.toLowerCase().includes(q) ||
          po.destinationName.toLowerCase().includes(q) ||
          po.items.some((i) => i.productName.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [scopedPOs, streamFilter, statusFilter, searchQuery]);

  // Filtered Pallets
  const filteredPallets = useMemo(() => {
    return motherHubPallets.filter((p) => {
      if (isMotherHubRole && myMotherHub && p.hubId !== myMotherHub.id) return false;
      if (selectedHubFilter !== 'all' && p.hubId !== selectedHubFilter) return false;
      if (palletStatusFilter !== 'all' && p.status !== palletStatusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          p.palletCode.toLowerCase().includes(q) ||
          p.zone.toLowerCase().includes(q) ||
          p.rackNumber.toLowerCase().includes(q) ||
          (p.notes && p.notes.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [motherHubPallets, isMotherHubRole, myMotherHub, selectedHubFilter, palletStatusFilter, searchQuery]);

  // Staff accounts for Hub & B2B Dealers
  const supplyChainAccounts = useMemo(() => {
    return accounts.filter((a) => {
      if (isMotherHubRole) {
        return (
          ['mother_hub_admin', 'mother_hub_user'].includes(a.role) &&
          (!myMotherHub || !a.motherHubId || a.motherHubId === myMotherHub.id)
        );
      }
      if (isB2bDealerRole) {
        return (
          ['b2b_dealer_admin', 'b2b_dealer_user'].includes(a.role) &&
          (!myB2bDealer || !a.b2bDealerId || a.b2bDealerId === myB2bDealer.id)
        );
      }
      return ['mother_hub_admin', 'mother_hub_user', 'b2b_dealer_admin', 'b2b_dealer_user'].includes(a.role);
    });
  }, [accounts, isMotherHubRole, isB2bDealerRole, myMotherHub, myB2bDealer]);

  // -------------------------------------------------------------
  // BULK ACTIONS: POs
  // -------------------------------------------------------------
  const toggleSelectAllPOs = () => {
    if (selectedPoIds.length === filteredPOs.length) {
      setSelectedPoIds([]);
    } else {
      setSelectedPoIds(filteredPOs.map((p) => p.id));
    }
  };

  const toggleSelectPo = (id: string) => {
    setSelectedPoIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  const handleBulkAcceptPOs = () => {
    if (selectedPoIds.length === 0) return;
    const ids = [...selectedPoIds];
    void confirmAction({
      action: `accept ${ids.length} selected purchase order(s)`,
      module: 'purchase_management',
      targetId: ids.join(', '),
      onConfirm: () => {
        const res = bulkAcceptSupplyChainPOs(ids, currentUser.name);
        triggerNotice(res.message);
        setSelectedPoIds([]);
        return res;
      },
    });
  };

  const handleBulkCancelPOs = () => {
    if (selectedPoIds.length === 0) return;
    const ids = [...selectedPoIds];
    void confirmAction({
      action: `cancel ${ids.length} selected purchase order(s)`,
      module: 'purchase_management',
      targetId: ids.join(', '),
      variant: 'danger',
      onConfirm: () => {
        const res = bulkCancelSupplyChainPOs(ids, 'Cancelled via batch operation');
        triggerNotice(res.message);
        setSelectedPoIds([]);
        return res;
      },
    });
  };

  // -------------------------------------------------------------
  // BULK ACTIONS: PALLETS
  // -------------------------------------------------------------
  const toggleSelectAllPallets = () => {
    if (selectedPalletIds.length === filteredPallets.length) {
      setSelectedPalletIds([]);
    } else {
      setSelectedPalletIds(filteredPallets.map((p) => p.id));
    }
  };

  const toggleSelectPallet = (id: string) => {
    setSelectedPalletIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  const handleBulkDeletePallets = () => {
    if (selectedPalletIds.length === 0) return;
    const ids = [...selectedPalletIds];
    void confirmAction({
      action: `delete ${ids.length} selected pallet(s)`,
      module: 'warehouse_wms',
      targetId: ids.join(', '),
      variant: 'danger',
      onConfirm: () => {
        const res = bulkDeleteMotherHubPallets(ids);
        triggerNotice(res.message);
        setSelectedPalletIds([]);
        return res;
      },
    });
  };

  const handleBulkSetPalletStatus = (status: MotherHubPallet['status']) => {
    if (selectedPalletIds.length === 0) return;
    const ids = [...selectedPalletIds];
    void confirmAction({
      action: `update status of ${ids.length} pallet(s) to "${status}"`,
      module: 'warehouse_wms',
      targetId: ids.join(', '),
      onConfirm: () => {
        const res = bulkUpdateMotherHubPalletsStatus(ids, status);
        triggerNotice(res.message);
        setSelectedPalletIds([]);
        return res;
      },
    });
  };

  // -------------------------------------------------------------
  // BULK ACTIONS: COMBINED SETTLEMENT
  // -------------------------------------------------------------
  const unpaidPOs = useMemo(() => {
    return scopedPOs.filter((p) => p.status === 'received' && p.paymentStatus !== 'settled');
  }, [scopedPOs]);

  const toggleSelectAllUnpaid = () => {
    if (selectedUnpaidPoIds.length === unpaidPOs.length) {
      setSelectedUnpaidPoIds([]);
    } else {
      setSelectedUnpaidPoIds(unpaidPOs.map((p) => p.id));
    }
  };

  const toggleSelectUnpaid = (id: string) => {
    setSelectedUnpaidPoIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  // -------------------------------------------------------------
  // CREATE / EDIT PO STATE
  // -------------------------------------------------------------
  const [newPoType, setNewPoType] = useState<SupplyChainPOType>('mother_hub');
  const [newPoSourceId, setNewPoSourceId] = useState(motherHubs[0]?.id || '');
  const [newPoDestId, setNewPoDestId] = useState(outlets[0]?.id || 'out_hazratganj');
  const [newPoPriority, setNewPoPriority] = useState<'standard' | 'urgent' | 'bulk'>('standard');
  const [newPoReqDate, setNewPoReqDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().split('T')[0];
  });
  const [newPoNotes, setNewPoNotes] = useState('');
  const [newPoItems, setNewPoItems] = useState<
    Array<{ productId: string; orderedQuantity: number; unitCost: number; gstRate: number }>
  >([
    {
      productId: products[0]?.id || 'prod_1',
      orderedQuantity: 10,
      unitCost: products[0]?.regularPrice ? Math.round(products[0].regularPrice * 0.82) : 15000,
      gstRate: 18,
    },
  ]);

  const handleCreatePoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPoItems.length === 0) return;

    const sourceName =
      newPoType === 'mother_hub'
        ? motherHubs.find((h) => h.id === newPoSourceId)?.name || 'Central HubOS'
        : b2bDealers.find((d) => d.id === newPoSourceId)?.name || 'B2B Dealer';

    const destOutlet = outlets.find((o) => o.id === newPoDestId);
    const destName = destOutlet ? destOutlet.name : 'Central Fulfillment Warehouse';
    const destAddress = destOutlet ? destOutlet.address : 'Logistics Bay';

    const lineItems = newPoItems.map((item) => {
      const prod = products.find((p) => p.id === item.productId);
      return {
        productId: item.productId,
        sku: prod?.sku || `SKU-${item.productId}`,
        barcode: prod?.sku ? `890${item.productId.slice(-5)}` : '8901234567890',
        productName: prod?.name || 'Stock Item',
        category: prod?.categoryId || 'Mobiles',
        orderedQuantity: Number(item.orderedQuantity),
        unitCost: Number(item.unitCost),
        gstRate: Number(item.gstRate || 18),
      };
    });

    const res = createSupplyChainPO({
      poType: newPoType,
      sourceId: newPoSourceId,
      sourceName,
      sourceType: newPoType,
      destinationType: newPoDestId.startsWith('wh_') ? 'warehouse' : 'store',
      destinationId: newPoDestId,
      destinationName: destName,
      destinationAddress: destAddress,
      items: lineItems,
      requiredDate: `${newPoReqDate}T18:00:00.000Z`,
      priority: newPoPriority,
      notes: newPoNotes,
      createdBy: currentUser.name,
    });

    if (res.success) {
      triggerNotice(res.message);
      setShowCreatePoModal(false);
    }
  };

  // -------------------------------------------------------------
  // HUB FORM
  // -------------------------------------------------------------
  const [hubCode, setHubCode] = useState('');
  const [hubName, setHubName] = useState('');
  const [hubShortName, setHubShortName] = useState('');
  const [hubCity, setHubCity] = useState('');
  const [hubAddress, setHubAddress] = useState('');
  const [hubGstin, setHubGstin] = useState('');
  const [hubPhone, setHubPhone] = useState('');
  const [hubManager, setHubManager] = useState('');
  const [hubCapacity, setHubCapacity] = useState(4000);
  const [hubVehicles, setHubVehicles] = useState(8);
  const [hubAssignedStoreIds, setHubAssignedStoreIds] = useState<string[]>([]);

  const openCreateHub = () => {
    setEditingHub(null);
    setHubModalError(null);
    setHubCode(`MH-${Math.floor(100 + Math.random() * 900)}`);
    setHubName('');
    setHubShortName('');
    setHubCity('Lucknow');
    setHubAddress('');
    setHubGstin('');
    setHubPhone('+91 ');
    setHubManager('');
    setHubCapacity(4000);
    setHubVehicles(8);
    setHubAssignedStoreIds(outlets[0]?.id ? [outlets[0].id] : []);
    setShowHubModal(true);
  };

  const openEditHub = (hub: MotherHub) => {
    setEditingHub(hub);
    setHubModalError(null);
    setHubCode(hub.code);
    setHubName(hub.name);
    setHubShortName(hub.shortName);
    setHubCity(hub.city);
    setHubAddress(hub.address);
    setHubGstin(hub.gstin);
    setHubPhone(hub.phone);
    setHubManager(hub.managerName);
    setHubCapacity(hub.totalCapacityPallets);
    setHubVehicles(hub.activeVehiclesCount);
    setHubAssignedStoreIds(hub.serviceableOutlets || []);
    setShowHubModal(true);
  };

  const handleSaveHub = (e: React.FormEvent) => {
    e.preventDefault();
    setHubModalError(null);
    const res = editingHub
      ? updateMotherHub({
          ...editingHub,
          code: hubCode,
          name: hubName,
          shortName: hubShortName,
          city: hubCity,
          address: hubAddress,
          gstin: hubGstin,
          phone: hubPhone,
          managerName: hubManager,
          totalCapacityPallets: Number(hubCapacity),
          activeVehiclesCount: Number(hubVehicles),
          serviceableOutlets: hubAssignedStoreIds,
        })
      : createMotherHub({
          code: hubCode,
          name: hubName,
          shortName: hubShortName,
          city: hubCity,
          address: hubAddress,
          gstin: hubGstin,
          pincode: '226008',
          phone: hubPhone,
          email: '',
          managerName: hubManager,
          totalCapacityPallets: Number(hubCapacity),
          occupiedPallets: 0,
          activeVehiclesCount: Number(hubVehicles),
          serviceableOutlets: hubAssignedStoreIds,
          bankDetails: {
            bankName: 'HDFC Bank',
            accountHolderName: hubName,
            accountNumber: '50200084920199',
            ifscCode: 'HDFC0000128',
            accountType: 'current',
            upiId: 'motherhub@hdfcbank',
          },
          settlementBalance: 0,
        });

    if (!res.success) {
      setHubModalError(res.message);
      return;
    }

    triggerNotice(res.message);
    setShowHubModal(false);
  };

  // -------------------------------------------------------------
  // PALLET FORM
  // -------------------------------------------------------------
  const [palletHubId, setPalletHubId] = useState(motherHubs[0]?.id || '');
  const [palletCode, setPalletCode] = useState('');
  const [palletZone, setPalletZone] = useState('Zone A - Mobiles');
  const [palletRack, setPalletRack] = useState('RACK-01');
  const [palletBay, setPalletBay] = useState('BAY-01');
  const [palletLevel, setPalletLevel] = useState(1);
  const [palletMaxKg, setPalletMaxKg] = useState(1000);
  const [palletLoadKg, setPalletLoadKg] = useState(0);
  const [palletStatus, setPalletStatus] = useState<MotherHubPallet['status']>('empty');
  const [palletCategory, setPalletCategory] = useState<ProductCategory>('Mobiles');
  const [palletNotes, setPalletNotes] = useState('');

  const openCreatePallet = () => {
    setEditingPallet(null);
    setPalletHubId(motherHubs[0]?.id || '');
    setPalletCode(`PLT-${Math.floor(100 + Math.random() * 900)}`);
    setPalletZone('Zone A - Mobiles');
    setPalletRack('RACK-01');
    setPalletBay('BAY-01');
    setPalletLevel(1);
    setPalletMaxKg(1000);
    setPalletLoadKg(0);
    setPalletStatus('empty');
    setPalletCategory('Mobiles');
    setPalletNotes('');
    setShowPalletModal(true);
  };

  const openEditPallet = (p: MotherHubPallet) => {
    setEditingPallet(p);
    setPalletHubId(p.hubId);
    setPalletCode(p.palletCode);
    setPalletZone(p.zone);
    setPalletRack(p.rackNumber);
    setPalletBay(p.bayNumber);
    setPalletLevel(p.level);
    setPalletMaxKg(p.maxCapacityKg);
    setPalletLoadKg(p.currentLoadKg);
    setPalletStatus(p.status);
    setPalletCategory(p.allocatedCategory || 'Mobiles');
    setPalletNotes(p.notes || '');
    setShowPalletModal(true);
  };

  const handleSavePallet = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingPallet) {
      updateMotherHubPallet({
        ...editingPallet,
        hubId: palletHubId,
        palletCode,
        zone: palletZone,
        rackNumber: palletRack,
        bayNumber: palletBay,
        level: Number(palletLevel),
        maxCapacityKg: Number(palletMaxKg),
        currentLoadKg: Number(palletLoadKg),
        status: palletStatus,
        allocatedCategory: palletCategory,
        notes: palletNotes,
        lastAuditedAt: new Date().toISOString(),
      });
      triggerNotice(`Pallet ${palletCode} updated.`);
    } else {
      createMotherHubPallet({
        hubId: palletHubId,
        palletCode,
        zone: palletZone,
        rackNumber: palletRack,
        bayNumber: palletBay,
        level: Number(palletLevel),
        maxCapacityKg: Number(palletMaxKg),
        currentLoadKg: Number(palletLoadKg),
        status: palletStatus,
        allocatedCategory: palletCategory,
        notes: palletNotes,
      });
      triggerNotice(`Pallet ${palletCode} created.`);
    }
    setShowPalletModal(false);
  };

  // -------------------------------------------------------------
  // B2B DEALER FORM
  // -------------------------------------------------------------
  const [dealerCode, setDealerCode] = useState('');
  const [dealerName, setDealerName] = useState('');
  const [dealerShortName, setDealerShortName] = useState('');
  const [dealerCity, setDealerCity] = useState('');
  const [dealerGstin, setDealerGstin] = useState('');
  const [dealerContact, setDealerContact] = useState('');
  const [dealerPhone, setDealerPhone] = useState('');
  const [dealerTerms, setDealerTerms] = useState(30);
  const [dealerMode, setDealerMode] = useState<B2BDealer['paymentModePreferred']>('rtgs_neft');

  const openCreateDealer = () => {
    setEditingDealer(null);
    setDealerModalError(null);
    setDealerCode(`B2B-${Math.floor(100 + Math.random() * 900)}`);
    setDealerName('');
    setDealerShortName('');
    setDealerCity('Lucknow');
    setDealerGstin('');
    setDealerContact('');
    setDealerPhone('+91 ');
    setDealerTerms(30);
    setDealerMode('rtgs_neft');
    setShowDealerModal(true);
  };

  const openEditDealer = (d: B2BDealer) => {
    setEditingDealer(d);
    setDealerModalError(null);
    setDealerCode(d.code);
    setDealerName(d.name);
    setDealerShortName(d.shortName);
    setDealerCity(d.city);
    setDealerGstin(d.gstin);
    setDealerContact(d.contactPerson);
    setDealerPhone(d.phone);
    setDealerTerms(d.creditTermDays);
    setDealerMode(d.paymentModePreferred);
    setShowDealerModal(true);
  };

  const handleSaveDealer = (e: React.FormEvent) => {
    e.preventDefault();
    setDealerModalError(null);
    const res = editingDealer
      ? updateB2BDealer({
          ...editingDealer,
          code: dealerCode,
          name: dealerName,
          shortName: dealerShortName,
          city: dealerCity,
          gstin: dealerGstin,
          contactPerson: dealerContact,
          phone: dealerPhone,
          creditTermDays: Number(dealerTerms),
          paymentModePreferred: dealerMode,
        })
      : createB2BDealer({
          code: dealerCode,
          name: dealerName,
          shortName: dealerShortName,
          categories: ['Mobiles', 'Televisions'],
          city: dealerCity,
          address: 'Wholesale Depot, Transport Nagar',
          gstin: dealerGstin,
          contactPerson: dealerContact,
          phone: dealerPhone,
          email: '',
          creditTermDays: Number(dealerTerms),
          paymentModePreferred: dealerMode,
          bankDetails: {
            bankName: 'State Bank of India',
            accountHolderName: dealerName,
            accountNumber: '38192019482',
            ifscCode: 'SBIN0000691',
            upiId: 'b2bdealer@sbi',
          },
          currentOutstanding: 0,
          status: 'active',
          rating: 4.8,
        });

    if (!res.success) {
      setDealerModalError(res.message);
      return;
    }

    triggerNotice(res.message);
    setShowDealerModal(false);
  };

  // -------------------------------------------------------------
  // STAFF LOGIN FORM
  // -------------------------------------------------------------
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPhone, setStaffPhone] = useState('+91 ');
  const [staffPassword, setStaffPassword] = useState('hub12345');
  const [staffRole, setStaffRole] = useState<Role>('mother_hub_admin');
  const [staffHubId, setStaffHubId] = useState(motherHubs[0]?.id || '');
  const [staffDealerId, setStaffDealerId] = useState(b2bDealers[0]?.id || '');

  const handleCreateStaff = (e: React.FormEvent) => {
    e.preventDefault();
    setStaffModalError(null);
    const res = createHubOrDealerStaffAccount({
      name: staffName,
      email: staffEmail,
      phone: staffPhone,
      password: staffPassword,
      role: staffRole,
      motherHubId: staffRole.startsWith('mother_hub') ? staffHubId : undefined,
      b2bDealerId: staffRole.startsWith('b2b_dealer') ? staffDealerId : undefined,
    });
    if (res.success) {
      triggerNotice(res.message);
      setStaffModalError(null);
      setShowStaffModal(false);
      setStaffName('');
      setStaffEmail('');
    } else {
      setStaffModalError(res.message);
    }
  };

  const openCreateHubPackerModal = () => {
    setHubPackerModalError(null);
    setHubPackerSuccess(null);
    setHubPackerName('');
    setHubPackerMobile('');
    setHubPackerAadhar('');
    setHubPackerPan('');
    setHubPackerAadharFrontUrl('');
    setHubPackerAadharBackUrl('');
    setHubPackerPanUrl('');
    setHubPackerTargetHubId(myMotherHub?.id || motherHubs[0]?.id || '');
    setShowCreateHubPackerModal(true);
  };

  const handleHubPackerDocUpload = (
    file: File | undefined,
    docType: 'aadhar_front' | 'aadhar_back' | 'pan'
  ) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      if (docType === 'aadhar_front') setHubPackerAadharFrontUrl(result);
      else if (docType === 'aadhar_back') setHubPackerAadharBackUrl(result);
      else setHubPackerPanUrl(result);
    };
    reader.readAsDataURL(file);
  };

  const handleCreateHubPackerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setHubPackerModalError(null);
    const chosenHubId = isMotherHubRole ? (myMotherHub?.id || hubPackerTargetHubId) : hubPackerTargetHubId;
    const matchedHub = motherHubs.find((h) => h.id === chosenHubId) || myMotherHub || motherHubs[0];
    const res = createMotherHubPacker({
      packerName: hubPackerName,
      mobileNumber: hubPackerMobile,
      aadharNumber: hubPackerAadhar,
      panNumber: hubPackerPan,
      aadharFrontUrl: hubPackerAadharFrontUrl,
      aadharBackUrl: hubPackerAadharBackUrl,
      panCardUrl: hubPackerPanUrl,
      motherHubId: matchedHub?.id,
    });
    if (!res.success) {
      setHubPackerModalError(res.message);
      return;
    }
    triggerNotice(res.message);
    setHubPackerSuccess({
      packerName: hubPackerName.trim(),
      hubName: matchedHub?.shortName || matchedHub?.name || 'HubOS',
      initialOtp: res.initialOtp || '123456',
    });
  };

  // -------------------------------------------------------------
  // COMBINED BATCH SETTLEMENT
  // -------------------------------------------------------------
  const [batchSettleMode, setBatchSettleMode] = useState<SupplyChainSettlementDetails['paymentMode']>('rtgs_neft');
  const [batchSettleUtr, setBatchSettleUtr] = useState(`UTR-HDFC${Date.now().toString().slice(-8)}`);
  const [batchSettleAccount, setBatchSettleAccount] = useState('Corporate Treasury Account');

  const handleExecuteBatchSettlement = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedUnpaidPoIds.length === 0) return;

    const res = bulkSettleSupplyChainPOs(selectedUnpaidPoIds, {
      paymentMode: batchSettleMode,
      transactionRef: batchSettleUtr,
      payerAccount: batchSettleAccount,
      settledBy: currentUser.name,
      notes: `Batch settlement of ${selectedUnpaidPoIds.length} POs`,
    });

    triggerNotice(res.message);
    setSelectedUnpaidPoIds([]);
    setShowBulkSettleModal(false);
  };

  // Status badge
  const renderBadge = (status: SupplyChainPOStatus) => {
    switch (status) {
      case 'submitted':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">Submitted</span>;
      case 'accepted':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">Accepted</span>;
      case 'packed':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">Packed</span>;
      case 'dispatched':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">In Transit</span>;
      case 'received':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">GRN Issued</span>;
      case 'settled':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">Settled</span>;
      case 'cancelled':
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">Cancelled</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700">{status}</span>;
    }
  };

  // HubOS Dashboard Derived Summaries
  const relevantHubPallets = useMemo(() => {
    if (isMotherHubRole && myMotherHub) {
      return motherHubPallets.filter((p) => p.hubId === myMotherHub.id);
    }
    return motherHubPallets;
  }, [motherHubPallets, isMotherHubRole, myMotherHub]);

  const palletStats = useMemo(() => {
    const total = relevantHubPallets.length;
    const inUse = relevantHubPallets.filter(
      (p) => p.status === 'partially_loaded' || p.status === 'full'
    ).length;
    const available = Math.max(0, total - inUse);
    const maxCapacityKg = relevantHubPallets.reduce(
      (sum, p) => sum + (Number(p.maxCapacityKg) || 0),
      0
    );
    return { total, inUse, available, maxCapacityKg };
  }, [relevantHubPallets]);

  const assignedStoresList = useMemo(() => {
    if (isMotherHubRole && myMotherHub) {
      return outlets.filter((o) => (myMotherHub.serviceableOutlets || []).includes(o.id));
    }
    const allAssignedIds = new Set(
      motherHubs.flatMap((h) => h.serviceableOutlets || [])
    );
    return outlets.filter((o) => allAssignedIds.has(o.id));
  }, [outlets, isMotherHubRole, myMotherHub, motherHubs]);

  const openFbaCount = useMemo(
    () => scopedFbaRequests.filter((r) => r.status !== 'putaway_completed').length,
    [scopedFbaRequests]
  );

  const hubAlertItems = useMemo(() => {
    const alerts: Array<{ id: string; title: string; detail: string; tab: typeof activeTab }> = [];
    scopedFbaRequests
      .filter((r) => r.status === 'pending_hub_assignment')
      .slice(0, 3)
      .forEach((r) =>
        alerts.push({
          id: `alert_fba_${r.id}`,
          title: `Assign FBA ${r.id}`,
          detail: `${r.sourceOutletName} → ${r.items.length} SKUs`,
          tab: 'fba_inbound',
        })
      );
    scopedPicklists
      .filter((pk) => pk.status === 'unassigned' || pk.status === 'assigned')
      .slice(0, 2)
      .forEach((pk) =>
        alerts.push({
          id: `alert_pk_${pk.id}`,
          title: `Picklist ${pk.id} Ready`,
          detail: `PO ${pk.poId} · ${pk.destinationStoreName}`,
          tab: 'tot_picklists',
        })
      );
    if (unpaidPOs.length > 0) {
      alerts.push({
        id: 'alert_unpaid',
        title: `${unpaidPOs.length} Settlement(s) Pending`,
        detail: 'Ready for voucher release',
        tab: 'settlements',
      });
    }
    return alerts;
  }, [scopedFbaRequests, scopedPicklists, unpaidPOs.length]);

  const openRaisePoModal = () => {
    if (isMotherHubRole && myMotherHub) {
      setNewPoType('mother_hub');
      setNewPoSourceId(myMotherHub.id);
      const firstAssigned = myMotherHub.serviceableOutlets?.[0] || outlets[0]?.id || '';
      if (firstAssigned) setNewPoDestId(firstAssigned);
    }
    setShowCreatePoModal(true);
  };

  return (
    <div
      className={
        isFullScreen
          ? 'fixed inset-0 z-50 bg-[#F4F5FA] flex flex-col overflow-hidden text-slate-900 select-none'
          : 'space-y-4 text-slate-900'
      }
    >
      {/* TOP HEADER: DEDICATED HUBOS DASHBOARD PORTAL ONLY FOR MOTHER HUB ROLE */}
      {isMotherHubRole ? (
        <div className="rounded-2xl overflow-hidden border border-indigo-950/15 shadow-sm bg-white">
          <header className="bg-linear-to-r from-[#1E1B4B] via-[#282068] to-[#1E1B4B] text-white px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setShowMoreMenu((prev) => !prev)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-white cursor-pointer shrink-0 transition"
                title="HubOS Menu"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="w-9 h-9 rounded-xl bg-linear-to-br from-[#7C3AED] to-[#4F46E5] flex items-center justify-center text-white shadow-sm shrink-0">
                <Boxes className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-bold tracking-tight truncate">
                  {myMotherHub?.name || 'Central Mother Hub'}
                </h1>
                <p className="text-[11px] text-indigo-200/90 truncate">
                  HubOS – Store Supply Portal
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 relative">
              <button
                type="button"
                onClick={() => {
                  if (isFullScreen && onCloseFullScreen) {
                    onCloseFullScreen();
                  } else {
                    setIsFullScreen(!isFullScreen);
                  }
                }}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition"
                title={isFullScreen ? 'Exit Full Screen' : 'Full Screen HubOS'}
              >
                {isFullScreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowProfilePopover(false);
                  setShowAlertsPopover((prev) => !prev);
                }}
                className="relative p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition"
                title="HubOS Notifications"
              >
                <Bell className="w-4 h-4" />
                {hubAlertItems.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-[10px] font-bold text-slate-950 flex items-center justify-center">
                    {hubAlertItems.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowAlertsPopover(false);
                  setShowProfilePopover((prev) => !prev);
                }}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-xs cursor-pointer transition"
                title={currentUser.name}
              >
                <User className="w-4 h-4" />
              </button>

              {showAlertsPopover && (
                <div className="absolute right-0 top-11 w-72 bg-white text-slate-900 rounded-xl border border-slate-200 shadow-xl z-40 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="font-bold text-slate-900">HubOS Action Alerts</span>
                    <button
                      type="button"
                      onClick={() => setShowAlertsPopover(false)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {hubAlertItems.length === 0 ? (
                    <p className="text-slate-500 py-2 text-center">All HubOS queues are up to date.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {hubAlertItems.map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(al.tab);
                            setShowAlertsPopover(false);
                          }}
                          className="w-full text-left p-2 rounded-lg bg-slate-50 hover:bg-indigo-50 transition flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">{al.title}</p>
                            <p className="text-[11px] text-slate-500 truncate">{al.detail}</p>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {showProfilePopover && (
                <div className="absolute right-0 top-11 w-60 bg-white text-slate-900 rounded-xl border border-slate-200 shadow-xl z-40 p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="font-bold text-slate-900 truncate">{currentUser.name}</span>
                    <button
                      type="button"
                      onClick={() => setShowProfilePopover(false)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">{currentUser.email}</p>
                  <p className="text-[11px] font-semibold text-indigo-700">
                    {myMotherHub?.shortName || 'HubOS'} · {myMotherHub?.city || 'Central Hub'}
                  </p>
                </div>
              )}
            </div>
          </header>

          {/* HORIZONTAL NAVIGATION STRIP */}
          <div className="bg-white px-3 sm:px-4 py-2 border-b border-slate-200/80 flex items-center justify-between gap-2 relative">
            <nav className="flex items-center gap-1.5 overflow-x-auto min-w-0 flex-1">
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  setActiveTab('dashboard');
                }}
                className={`px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${
                  activeTab === 'dashboard'
                    ? 'bg-linear-to-r from-[#6D28D9] to-[#5B21B6] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Home className="w-3.5 h-3.5" />
                <span>Dashboard</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  setActiveTab('all_pos');
                }}
                className={`px-3 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${
                  activeTab === 'all_pos'
                    ? 'bg-linear-to-r from-[#6D28D9] to-[#5B21B6] text-white shadow-xs font-bold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>POs</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  setActiveTab('fba_inbound');
                }}
                className={`px-3 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${
                  activeTab === 'fba_inbound'
                    ? 'bg-linear-to-r from-[#6D28D9] to-[#5B21B6] text-white shadow-xs font-bold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Truck className="w-3.5 h-3.5" />
                <span>Inbound (FBA)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  setActiveTab('tot_picklists');
                }}
                className={`px-3 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${
                  activeTab === 'tot_picklists'
                    ? 'bg-linear-to-r from-[#6D28D9] to-[#5B21B6] text-white shadow-xs font-bold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>Picklists</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  setActiveTab('pallets');
                }}
                className={`hidden sm:flex px-3 py-2 rounded-full text-xs font-semibold items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${
                  activeTab === 'pallets'
                    ? 'bg-linear-to-r from-[#6D28D9] to-[#5B21B6] text-white shadow-xs font-bold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Pallets</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  setActiveTab('hub_packers');
                }}
                className={`hidden md:flex px-3 py-2 rounded-full text-xs font-semibold items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${
                  activeTab === 'hub_packers'
                    ? 'bg-linear-to-r from-[#6D28D9] to-[#5B21B6] text-white shadow-xs font-bold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Packers</span>
              </button>

              <button
                type="button"
                onClick={() => setShowMoreMenu((prev) => !prev)}
                className={`px-3 py-2 rounded-full text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition ${
                  ['mother_hubs', 'settlements', 'user_logins', 'b2b_dealers', 'dock_receiving'].includes(activeTab)
                    ? 'bg-indigo-50 text-indigo-700 font-bold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>More</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </nav>

            <button
              type="button"
              onClick={openRaisePoModal}
              className="hidden sm:flex px-3.5 py-2 rounded-full bg-linear-to-r from-[#6D28D9] to-[#5B21B6] hover:opacity-95 text-white text-xs font-bold items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Raise PO</span>
            </button>

            {showMoreMenu && (
              <div className="absolute right-3 top-12 w-56 bg-white rounded-xl border border-slate-200 shadow-xl z-40 p-1.5 space-y-0.5 text-xs">
                {[
                  { id: 'mother_hubs' as const, label: isMotherHubRole ? `Assigned Stores (${assignedStoresList.length})` : `HubOS Facilities (${scopedMotherHubs.length})` },
                  { id: 'pallets' as const, label: `Pallets & Bays (${relevantHubPallets.length})` },
                  { id: 'hub_packers' as const, label: `HubOS Packers (${scopedHubPackers.length})` },
                  { id: 'settlements' as const, label: `Settlements & Vouchers (${scopedSettlements.length})` },
                  { id: 'user_logins' as const, label: isMotherHubRole ? `Hub Staff (${supplyChainAccounts.length})` : `Hub & Dealer Users (${supplyChainAccounts.length})` },
                  ...(isSuperAdmin
                    ? [
                        { id: 'b2b_dealers' as const, label: `B2B Dealers (${b2bDealers.length})` },
                        { id: 'dock_receiving' as const, label: `Dock Receiving (${metrics.inTransit})` },
                      ]
                    : []),
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setShowMoreMenu(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg font-semibold flex items-center justify-between cursor-pointer transition ${
                      activeTab === item.id
                        ? 'bg-indigo-50 text-indigo-700 font-bold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{item.label}</span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <header className="bg-white text-slate-900 px-5 py-3.5 flex items-center justify-between border border-slate-200/90 shrink-0 rounded-xl">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-[#0F7652]">
              <Boxes className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-semibold tracking-tight text-slate-900">
                {isStoreRole
                  ? `FBA Requests · ${myStoreOutlet?.name || 'Store'}`
                  : isB2bDealerRole
                  ? `${myB2bDealer?.shortName || 'B2B Dealer'} Portal`
                  : 'HubOS & B2B Supply Chain'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isStoreRole ? (
              <div className="hidden sm:flex items-center gap-4 text-xs pr-4 border-r border-slate-200">
                <div>
                  <span className="text-slate-500 block text-[11px]">My FBA Requests</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{scopedFbaRequests.length}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Auto GRNs</span>
                  <span className="font-semibold text-[#0F7652] tabular-nums">
                    {scopedFbaRequests.filter((r) => Boolean(r.autoGrn)).length}
                  </span>
                </div>
              </div>
            ) : (
              <div className="hidden lg:flex items-center gap-4 text-xs pr-4 border-r border-slate-200">
                <div>
                  <span className="text-slate-500 block text-[11px]">Active POs</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{metrics.totalPOs}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">In Transit</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{metrics.inTransit}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Unsettled GRNs</span>
                  <span className="font-semibold text-amber-700 tabular-nums">{metrics.readyToSettle}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Pallets</span>
                  <span className="font-semibold text-[#0F7652] tabular-nums">
                    {metrics.occupiedPallets}/{metrics.totalPallets}
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                if (isFullScreen && onCloseFullScreen) {
                  onCloseFullScreen();
                } else {
                  setIsFullScreen(!isFullScreen);
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 border border-slate-200 cursor-pointer transition-colors"
              title={isFullScreen ? 'Exit Full Screen' : 'Open Full Screen Portal'}
            >
              {isFullScreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Exit Full Screen</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Full Screen Portal</span>
                </>
              )}
            </button>
          </div>
        </header>
      )}

      {/* NOTICE BANNER */}
      {notice && (
        <div className="mx-1 sm:mx-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="text-emerald-700 hover:text-emerald-900 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ADMIN & B2B NAVIGATION TABS (EXCLUDING MOTHER HUB PORTAL & STORE ROLE) */}
      {!isMotherHubRole && !isStoreRole && (
        <div className="bg-white border-b border-slate-200 px-5 pt-2 flex items-center justify-between shrink-0 overflow-x-auto rounded-xl">
          <nav className="flex space-x-1 min-w-max">
            <button
              type="button"
              onClick={() => setActiveTab('all_pos')}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'all_pos'
                  ? 'border-indigo-600 text-indigo-700 font-bold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Boxes className="w-3.5 h-3.5" />
              <span>Purchase Orders ({scopedPOs.length})</span>
            </button>

            {isSuperAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('fba_inbound')}
                  className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'fba_inbound'
                      ? 'border-indigo-600 text-indigo-700 font-bold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>FBA Inbound ({scopedFbaRequests.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('tot_picklists')}
                  className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'tot_picklists'
                      ? 'border-indigo-600 text-indigo-700 font-bold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Tot IDs &amp; Picklists ({scopedTots.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('hub_packers')}
                  className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'hub_packers'
                      ? 'border-indigo-600 text-indigo-700 font-bold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>HubOS Packers ({scopedHubPackers.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('mother_hubs')}
                  className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'mother_hubs'
                      ? 'border-indigo-600 text-indigo-700 font-bold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>HubOS Facilities ({scopedMotherHubs.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('pallets')}
                  className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'pallets'
                      ? 'border-indigo-600 text-indigo-700 font-bold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Pallets &amp; Bays ({filteredPallets.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('b2b_dealers')}
                  className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'b2b_dealers'
                      ? 'border-indigo-600 text-indigo-700 font-bold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Store className="w-3.5 h-3.5" />
                  <span>B2B Dealers ({b2bDealers.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('dock_receiving')}
                  className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'dock_receiving'
                      ? 'border-indigo-600 text-indigo-700 font-bold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Dock Receiving ({metrics.inTransit})</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('settlements')}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'settlements'
                  ? 'border-indigo-600 text-indigo-700 font-bold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Settlements ({scopedSettlements.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('user_logins')}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'user_logins'
                  ? 'border-indigo-600 text-indigo-700 font-bold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{isB2bDealerRole ? 'Dealer Users' : 'Hub & Dealer Users'} ({supplyChainAccounts.length})</span>
            </button>
          </nav>
          <div className="py-1.5 pl-3">
            <button
              type="button"
              onClick={openRaisePoModal}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Raise PO</span>
            </button>
          </div>
        </div>
      )}

      {/* CONTENT BODY */}
      <div className={isFullScreen ? 'flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 pb-20' : 'space-y-4'}>
        {/* =================================================================== */}
        {/* HUBOS OVERVIEW DASHBOARD HOME (ONLY INSIDE HUBOS PORTAL)            */}
        {/* =================================================================== */}
        {activeTab === 'dashboard' && isMotherHubRole && (
          <div className="space-y-4">
            {/* Header */}
            <div className="bg-white rounded-xl p-4 sm:p-5 text-slate-900 border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold tracking-tight text-slate-900 truncate">
                  Mother Hub Overview
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('mother_hubs')}
                className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center transition-colors"
              >
                {assignedStoresList.length} Assigned Stores
              </button>
            </div>

            {/* 4 Pastel KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('all_pos')}
                className="text-left p-3.5 rounded-2xl bg-[#EFF6FF] hover:bg-[#E0F0FE] border border-[#DBEAFE] transition cursor-pointer flex items-center gap-3"
              >
                <div className="w-10 h-10 rounded-full bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center shrink-0">
                  <ShoppingCart className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-slate-700 block truncate">
                    Purchase Orders
                  </span>
                  <span className="text-xl font-extrabold text-slate-900 tabular-nums block leading-tight">
                    {metrics.totalPOs}
                  </span>
                  <span className="text-[11px] text-slate-500">Total POs</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('fba_inbound')}
                className="text-left p-3.5 rounded-2xl bg-[#ECFDF5] hover:bg-[#D1FAE5]/70 border border-[#D1FAE5] transition cursor-pointer flex items-center gap-3"
              >
                <div className="w-10 h-10 rounded-full bg-[#D1FAE5] text-[#047857] flex items-center justify-center shrink-0">
                  <Truck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-slate-700 block truncate">
                    FBA Inbound
                  </span>
                  <span className="text-xl font-extrabold text-slate-900 tabular-nums block leading-tight">
                    {scopedFbaRequests.length}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {openFbaCount} Open Request{openFbaCount === 1 ? '' : 's'}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('tot_picklists')}
                className="text-left p-3.5 rounded-2xl bg-[#F5F3FF] hover:bg-[#EDE9FE]/80 border border-[#EDE9FE] transition cursor-pointer flex items-center gap-3"
              >
                <div className="w-10 h-10 rounded-full bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-slate-700 block truncate">
                    Picklists / TOT IDs
                  </span>
                  <span className="text-xl font-extrabold text-slate-900 tabular-nums block leading-tight">
                    {scopedPicklists.length}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {scopedTots.length} Active Tots
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('pallets')}
                className="text-left p-3.5 rounded-2xl bg-[#FFF7ED] hover:bg-[#FFEDD5]/80 border border-[#FFEDD5] transition cursor-pointer flex items-center gap-3"
              >
                <div className="w-10 h-10 rounded-full bg-[#FFEDD5] text-[#C2410C] flex items-center justify-center shrink-0">
                  <Layers className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-slate-700 block truncate">
                    Pallets
                  </span>
                  <span className="text-xl font-extrabold text-slate-900 tabular-nums block leading-tight">
                    {palletStats.total}
                  </span>
                  <span className="text-[11px] text-slate-500">{palletStats.inUse} In Use</span>
                </div>
              </button>
            </div>

            {/* Quick Actions 5x2 Grid */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">Quick Actions</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('all_pos')}
                  className="text-xs font-bold text-[#6D28D9] hover:text-[#5B21B6] flex items-center gap-1 cursor-pointer"
                >
                  <span>View All</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                <button
                  type="button"
                  onClick={openRaisePoModal}
                  className="p-3 rounded-xl bg-[#EEF6FF] hover:bg-[#E0EFFE] border border-[#DBEAFE] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition"
                >
                  <ShoppingCart className="w-5 h-5 text-[#1D4ED8]" />
                  <span className="text-xs font-bold text-slate-800">Create PO</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (isSuperAdmin && nonCocoOutlets[0]) {
                      setFbaSourceOutletId(nonCocoOutlets[0].id);
                      setFbaTargetHubId(myMotherHub?.id || motherHubs[0]?.id || '');
                      setShowCreateFbaModal(true);
                    } else {
                      setActiveTab('fba_inbound');
                    }
                  }}
                  className="p-3 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5]/70 border border-[#D1FAE5] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition"
                >
                  <Truck className="w-5 h-5 text-[#059669]" />
                  <span className="text-xs font-bold text-slate-800">FBA Inbound Request</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('tot_picklists')}
                  className="p-3 rounded-xl bg-[#F5F3FF] hover:bg-[#EDE9FE] border border-[#EDE9FE] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition"
                >
                  <ClipboardList className="w-5 h-5 text-[#6D28D9]" />
                  <span className="text-xs font-bold text-slate-800">Create Picklist</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('tot_picklists')}
                  className="p-3 rounded-xl bg-[#FAF5FF] hover:bg-[#F3E8FF] border border-[#E9D5FF] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition"
                >
                  <QrCode className="w-5 h-5 text-[#7E22CE]" />
                  <span className="text-xs font-bold text-slate-800">Create TOT ID</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (myMotherHub) setPalletHubId(myMotherHub.id);
                    openCreatePallet();
                  }}
                  className="p-3 rounded-xl bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#FFEDD5] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition"
                >
                  <Layers className="w-5 h-5 text-[#EA580C]" />
                  <span className="text-xs font-bold text-slate-800">Add Pallet</span>
                </button>

                <button
                  type="button"
                  onClick={openCreateHubPackerModal}
                  className="p-3 rounded-xl bg-[#FEF6E7] hover:bg-[#FDEBC8] border border-[#FDE68A] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition"
                >
                  <UserPlus className="w-5 h-5 text-[#D97706]" />
                  <span className="text-xs font-bold text-slate-800">Add Hub Packer</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('mother_hubs')}
                  className="p-3 rounded-xl bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#DBEAFE] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition"
                >
                  <Store className="w-5 h-5 text-[#2563EB]" />
                  <span className="text-xs font-bold text-slate-800">Assign Stores</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('user_logins')}
                  className="p-3 rounded-xl bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FECDD3] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition"
                >
                  <KeyRound className="w-5 h-5 text-[#E11D48]" />
                  <span className="text-xs font-bold text-slate-800">Staff Logins</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('settlements')}
                  className="p-3 rounded-xl bg-[#FEFCE8] hover:bg-[#FEF08A]/50 border border-[#FEF08A] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition"
                >
                  <IndianRupee className="w-5 h-5 text-[#CA8A04]" />
                  <span className="text-xs font-bold text-slate-800">Settlements</span>
                </button>

                <button
                  type="button"
                  onClick={openRaisePoModal}
                  className="p-3 rounded-xl bg-[#EEF2FF] hover:bg-[#E0E7FF] border border-[#C7D2FE] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition"
                >
                  <FileText className="w-5 h-5 text-[#4338CA]" />
                  <span className="text-xs font-bold text-slate-800">Raise PO</span>
                </button>
              </div>
            </div>

            {/* 2-Column Recent FBA Inbound & Recent Picklists */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Recent FBA Inbound Requests */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                      <Truck className="w-4 h-4" />
                    </span>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Recent FBA Inbound Requests
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('fba_inbound')}
                    className="text-xs font-bold text-[#6D28D9] hover:text-[#5B21B6] flex items-center gap-1 cursor-pointer"
                  >
                    <span>View All</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {scopedFbaRequests.length === 0 ? (
                  <div className="p-6 rounded-xl bg-slate-50 border border-slate-200/80 text-center space-y-1.5">
                    <p className="text-xs font-semibold text-slate-700">No FBA requests queued</p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('fba_inbound')}
                      className="text-xs font-bold text-[#6D28D9] hover:underline cursor-pointer"
                    >
                      Open FBA Queue
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {scopedFbaRequests.slice(0, 2).map((req) => {
                      const expectedUnits = req.items.reduce((s, it) => s + it.expectedQty, 0);
                      return (
                        <button
                          key={req.id}
                          type="button"
                          onClick={() => setActiveTab('fba_inbound')}
                          className="w-full text-left p-3.5 rounded-xl bg-slate-50/70 hover:bg-indigo-50/40 border border-slate-200/80 flex items-center justify-between gap-3 cursor-pointer transition"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-extrabold text-xs sm:text-sm text-slate-900">
                                {req.id}
                              </span>
                              <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                                {req.sourceOwnershipModel}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 truncate">
                              From: <span className="font-semibold text-slate-800">{req.sourceOutletName}</span>
                            </p>
                            <p className="text-xs text-slate-600 truncate">
                              To: <span className="font-semibold text-slate-800">{req.targetHubName}</span>
                            </p>
                            <p className="text-[11px] font-bold text-slate-800 tabular-nums pt-0.5">
                              {req.items.length} SKUs · {expectedUnits} Expected
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent Picklists & TOT IDs */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                      <Package className="w-4 h-4" />
                    </span>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Recent Picklists &amp; TOT IDs
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('tot_picklists')}
                    className="text-xs font-bold text-[#6D28D9] hover:text-[#5B21B6] flex items-center gap-1 cursor-pointer"
                  >
                    <span>View All</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {scopedPicklists.length === 0 ? (
                  <div className="p-6 rounded-xl bg-slate-50 border border-slate-200/80 text-center space-y-1.5">
                    <p className="text-xs font-semibold text-slate-700">No picklists generated yet</p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('tot_picklists')}
                      className="text-xs font-bold text-[#6D28D9] hover:underline cursor-pointer"
                    >
                      Open Picklists &amp; TOTs
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {scopedPicklists.slice(0, 2).map((pk) => {
                      const linkedPo = supplyChainPOs.find((p) => p.id === pk.poId);
                      const pkTots = scopedTots.filter(
                        (t) => t.picklistId === pk.id || t.poId === pk.poId
                      );
                      const firstTot = pkTots[0]?.totCode;
                      return (
                        <button
                          key={pk.id}
                          type="button"
                          onClick={() => setActiveTab('tot_picklists')}
                          className="w-full text-left p-3.5 rounded-xl bg-slate-50/70 hover:bg-indigo-50/40 border border-slate-200/80 flex items-center justify-between gap-3 cursor-pointer transition"
                        >
                          <div className="space-y-1 min-w-0">
                            <span className="font-mono font-extrabold text-xs sm:text-sm text-slate-900 block">
                              {pk.id}
                            </span>
                            <p className="text-xs text-slate-600 font-mono truncate">
                              PO: <span className="font-semibold text-slate-800">{pk.poId}</span>
                            </p>
                            <div className="flex items-center gap-1.5 text-xs">
                              <span className="text-slate-600">Status:</span>
                              <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[11px] capitalize">
                                {pk.status.replace(/_/g, ' ')}
                              </span>
                            </div>
                            <p className="text-[11px] font-mono text-slate-500 pt-0.5 truncate">
                              {firstTot || 'Pending TOT'} {linkedPo?.grnId ? `· ${linkedPo.grnId}` : ''}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* 3-Column Operations Grid: Assigned Stores, HubOS Packers, Settlements */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Assigned Stores */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-col justify-between gap-3">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Store className="w-4 h-4 text-[#6D28D9]" />
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Assigned Stores ({assignedStoresList.length})
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('mother_hubs')}
                      className="text-xs font-bold text-[#6D28D9] hover:text-[#5B21B6] flex items-center gap-1 cursor-pointer"
                    >
                      <span>View All</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  {assignedStoresList.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">No stores assigned yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200/70 rounded-xl overflow-hidden">
                      {assignedStoresList.slice(0, 3).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setActiveTab('mother_hubs')}
                          className="w-full px-3 py-2.5 bg-white hover:bg-slate-50 flex items-center justify-between gap-2 text-left cursor-pointer transition"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-6 h-6 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                              <Store className="w-3.5 h-3.5" />
                            </span>
                            <span className="text-xs font-semibold text-slate-800 truncate">
                              {st.name}
                            </span>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {assignedStoresList.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('mother_hubs')}
                    className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer transition"
                  >
                    + {assignedStoresList.length - 3} more stores
                  </button>
                )}
              </div>

              {/* HubOS Packers */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#6D28D9]" />
                    <h3 className="text-sm font-extrabold text-slate-900">HubOS Packers</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('hub_packers')}
                    className="text-xs font-bold text-[#6D28D9] hover:text-[#5B21B6] cursor-pointer"
                  >
                    Manage
                  </button>
                </div>

                <div className="py-2 text-center space-y-1">
                  <span className="text-3xl font-extrabold text-slate-900 tabular-nums block">
                    {scopedHubPackers.length}
                  </span>
                  <span className="text-xs text-slate-500 block">
                    {scopedHubPackers.length === 0
                      ? 'No packers created'
                      : `${scopedHubPackers.filter((p) => p.shiftStatus !== 'offline').length} On Duty`}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={openCreateHubPackerModal}
                  className="w-full py-2.5 rounded-xl bg-linear-to-r from-[#6D28D9] to-[#5B21B6] hover:opacity-95 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Packer</span>
                </button>
              </div>

              {/* Settlements & Vouchers */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-col justify-between gap-3">
                <div className="flex items-center gap-2">
                  <IndianRupee className="w-4 h-4 text-[#6D28D9]" />
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Settlements &amp; Vouchers
                  </h3>
                </div>

                <div className="space-y-2.5 flex-1 flex flex-col justify-center">
                  <button
                    type="button"
                    onClick={() => setActiveTab('settlements')}
                    className="w-full p-3 rounded-xl bg-[#FEF6E7] hover:bg-[#FDEBC8] border border-[#FDE68A]/70 flex items-center justify-between gap-2 cursor-pointer transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-extrabold text-sm text-slate-900 tabular-nums">
                        {unpaidPOs.length}
                      </span>
                      <span className="text-xs font-semibold text-slate-800">
                        Invoices Pending
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-amber-700 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('settlements')}
                    className="w-full p-3 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0]/70 flex items-center justify-between gap-2 cursor-pointer transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-extrabold text-sm text-slate-900 tabular-nums">
                        {scopedSettlements.length}
                      </span>
                      <span className="text-xs font-semibold text-slate-800">
                        Settled Voucher{scopedSettlements.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-emerald-700 shrink-0" />
                  </button>
                </div>
              </div>
            </div>

            {/* Pallets & Bays Summary Card */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#6D28D9]" />
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Pallets &amp; Bays ({palletStats.total})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('pallets')}
                  className="text-xs font-bold text-[#6D28D9] hover:text-[#5B21B6] flex items-center gap-1 cursor-pointer"
                >
                  <span>View All</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-[#F3E8FF]/70 border border-[#E9D5FF] text-center space-y-1">
                  <span className="text-xs font-bold text-[#6D28D9] block">Total Pallets</span>
                  <span className="text-xl font-extrabold text-slate-900 tabular-nums block">
                    {palletStats.total}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-[#DCFCE7]/70 border border-[#BBF7D0] text-center space-y-1">
                  <span className="text-xs font-bold text-[#15803D] block">In Use</span>
                  <span className="text-xl font-extrabold text-slate-900 tabular-nums block">
                    {palletStats.inUse}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-[#E0F2FE]/70 border border-[#BAE6FD] text-center space-y-1">
                  <span className="text-xs font-bold text-[#0369A1] block">Available</span>
                  <span className="text-xl font-extrabold text-slate-900 tabular-nums block">
                    {palletStats.available}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-[#FEF9C3]/70 border border-[#FEF08A] text-center space-y-1">
                  <span className="text-xs font-bold text-slate-800 block">Max Capacity</span>
                  <span className="text-xl font-extrabold text-slate-900 tabular-nums block">
                    {palletStats.maxCapacityKg.toLocaleString('en-IN')} kg
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
        {/* =================================================================== */}
        {/* TAB 1: ALL PURCHASE ORDERS (WITH BULK SELECTION) */}
        {/* =================================================================== */}
        {activeTab === 'all_pos' && (
          <div className="space-y-3">
            {/* Filter and Search Bar */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 shadow-xs">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={streamFilter}
                  onChange={(e) => setStreamFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All Streams</option>
                  <option value="mother_hub">HubOS</option>
                  <option value="b2b_dealer">B2B Dealers</option>
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All Statuses</option>
                  <option value="submitted">Submitted</option>
                  <option value="accepted">Accepted</option>
                  <option value="packed">Packed</option>
                  <option value="dispatched">In Transit</option>
                  <option value="received">Received</option>
                  <option value="settled">Settled</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div className="relative min-w-[240px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter PO, supplier, SKU..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                />
              </div>
            </div>

            {/* STICKY BULK ACTIONS BAR */}
            {selectedPoIds.length > 0 && (
              <div className="p-3 bg-white text-slate-900 rounded-xl border border-slate-200/90 flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <CheckSquare className="w-4 h-4 text-[#0F7652]" />
                  <span className="font-semibold">{selectedPoIds.length} purchase order(s) selected</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleBulkAcceptPOs}
                    className="px-3 py-1.5 rounded-lg bg-[#0F7652] hover:bg-[#0D6546] text-white text-xs font-medium cursor-pointer"
                  >
                    Batch Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedPoIds.length === 0) return;
                      const res = bulkDispatchSupplyChainPOs(selectedPoIds, {
                        vehicleNo: 'UP-32-JE-4921',
                        driverName: 'Ramesh Chandra',
                        driverPhone: '+91 94150 99882',
                        carrierName: 'Javed Dedicated Fleet',
                        awbOrEwbNo: `EWB-${Math.floor(100000 + Math.random() * 900000)}`,
                        outwardChallanNo: `CHL-${Math.floor(1000 + Math.random() * 9000)}`,
                        dispatchedAt: new Date().toISOString(),
                        dispatchedBy: currentUser.name,
                        expectedArrivalDate: new Date(Date.now() + 86400000).toISOString(),
                      });
                      triggerNotice(res.message);
                      setSelectedPoIds([]);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Batch Dispatch
                  </button>
                  <button
                    type="button"
                    onClick={handleBulkCancelPOs}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Batch Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPoIds([])}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium cursor-pointer"
                  >
                    Clear Selection
                  </button>
                </div>
              </div>
            )}

            {/* POs Table */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 select-none">
                  <tr>
                    <th className="p-3 w-8 text-center">
                      <button
                        type="button"
                        onClick={toggleSelectAllPOs}
                        className="text-slate-500 hover:text-slate-900"
                      >
                        {selectedPoIds.length === filteredPOs.length && filteredPOs.length > 0 ? (
                          <CheckSquare className="w-4 h-4 text-indigo-600" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                    <th className="p-3">PO Number</th>
                    <th className="p-3">Stream</th>
                    <th className="p-3">Source Origin</th>
                    <th className="p-3">Destination</th>
                    <th className="p-3 text-center">Items / Units</th>
                    <th className="p-3 text-right">Grand Total</th>
                    <th className="p-3 text-center">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPOs.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-slate-500">
                        No purchase orders found matching criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredPOs.map((po) => {
                      const isSelected = selectedPoIds.includes(po.id);
                      return (
                        <tr key={po.id} className={isSelected ? 'bg-indigo-50/50' : 'hover:bg-slate-50/60'}>
                          <td className="p-3 text-center">
                            <button
                              type="button"
                              onClick={() => toggleSelectPo(po.id)}
                              className="text-slate-400 hover:text-slate-800"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-indigo-600" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                          <td className="p-3">
                            <div className="font-mono font-bold text-slate-900">{po.id}</div>
                            {(po.grnId || po.grnDetails?.grnNumber) && (
                              <div className="font-mono text-[11px] font-semibold text-emerald-700">
                                GRN: {po.grnId || po.grnDetails?.grnNumber}
                              </div>
                            )}
                            {po.totIds && po.totIds.length > 0 && (
                              <div className="font-mono text-[10px] text-slate-500">
                                {po.totIds
                                  .map((tid) => motherHubTots.find((t) => t.id === tid)?.totCode || tid)
                                  .join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="p-3">
                            <span className="text-[11px] font-semibold text-slate-700 capitalize">
                              {po.poType.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="p-3 font-medium text-slate-800">{po.sourceName}</td>
                          <td className="p-3 text-slate-600">{po.destinationName}</td>
                          <td className="p-3 text-center font-bold text-slate-800">
                            {po.totalQuantity} units ({po.items.length} line items)
                          </td>
                          <td className="p-3 text-right font-extrabold text-slate-900">
                            ₹{po.grandTotal.toLocaleString('en-IN')}
                          </td>
                          <td className="p-3 text-center">{renderBadge(po.status)}</td>
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {po.status === 'submitted' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void confirmAction({
                                      action: `accept purchase order ${po.id}`,
                                      module: 'purchase_management',
                                      targetId: po.id,
                                      onConfirm: () => {
                                        const res = acceptSupplyChainPO(po.id);
                                        triggerNotice(res.message);
                                        return res;
                                      },
                                    });
                                  }}
                                  className="px-2 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded font-bold text-[11px] cursor-pointer"
                                >
                                  Accept
                                </button>
                              )}
                              {po.status === 'accepted' && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedPoForPacking(po)}
                                  className="px-2 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded font-bold text-[11px] cursor-pointer"
                                >
                                  Pack
                                </button>
                              )}
                              {po.status === 'packed' && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedPoForDispatch(po)}
                                  className="px-2 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded font-bold text-[11px] cursor-pointer"
                                >
                                  Dispatch
                                </button>
                              )}
                              {po.status === 'dispatched' && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedPoForReceiving(po)}
                                  className="px-2 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded font-bold text-[11px] cursor-pointer"
                                >
                                  Receive
                                </button>
                              )}
                              {po.status === 'received' && po.paymentStatus !== 'settled' && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedPoForSettlement(po)}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-bold text-[11px] cursor-pointer"
                                >
                                  Settle
                                </button>
                              )}
                              {po.poType === 'mother_hub' && po.status !== 'cancelled' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedPoForPicklist(po.id);
                                    setActiveTab('tot_picklists');
                                  }}
                                  className="px-2 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded font-bold text-[11px] cursor-pointer"
                                >
                                  Tots
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedPoForDetails(po)}
                                className="p-1 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-100"
                                title="View Details"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowPrintVoucherModal(po)}
                                className="p-1 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-100"
                                title="Print Document"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 1A: FBA INBOUND REQUESTS TO HUBOS -> RECEIVING -> AUTO GRN -> PALLETS */}
        {/* =================================================================== */}
        {activeTab === 'fba_inbound' && !isB2bDealerRole && (
          <div className="space-y-4">
            {(!isStoreRole || isVendorOrNonCocoStore) && (
              <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                <h2 className="text-sm font-bold text-slate-900">
                  {isStoreRole ? 'FBA Requests' : 'FBA Inbound Requests'}
                </h2>
                {(isSuperAdmin || (isStoreRole && isVendorOrNonCocoStore)) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isStoreRole && isVendorOrNonCocoStore) {
                        setFbaSourceOutletId(myStoreOutlet?.id || myStoreId);
                      } else if (nonCocoOutlets[0]) {
                        setFbaSourceOutletId(nonCocoOutlets[0].id);
                      }
                      setFbaTargetHubId(sortedHubsForSeller[0]?.id || motherHubs[0]?.id || '');
                      setShowCreateFbaModal(true);
                    }}
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create FBA Request</span>
                  </button>
                )}
              </div>
            )}

            {scopedFbaRequests.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
                <Truck className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-xs font-bold text-slate-800">No FBA Requests Yet</p>
              </div>
            ) : (
              <div className="space-y-3">
                {scopedFbaRequests.map((req) => {
                  const hubPackers = wmsStaff.filter(
                    (s) =>
                      s.facilityType === 'mother_hub' &&
                      (s.status === 'active' || !s.status) &&
                      (!s.motherHubId || s.motherHubId === req.targetHubId)
                  );
                  const hubPallets = motherHubPallets.filter((p) => p.hubId === req.targetHubId);
                  const selectedPacker =
                    fbaPackerSelect[req.id] ||
                    req.assignedReceivingPackerId ||
                    hubPackers[0]?.id ||
                    '';
                  const selectedPutawayPacker =
                    fbaPutawayPackerSelect[req.id] ||
                    req.autoGrn?.assignedPutawayPackerId ||
                    hubPackers[0]?.id ||
                    '';
                  const selectedPalletCode =
                    fbaPutawayPalletSelect[req.id] ||
                    req.autoGrn?.targetPalletCode ||
                    hubPallets[0]?.palletCode ||
                    'PLT-A01-01';

                  const totalExpected = req.items.reduce((s, it) => s + it.expectedQty, 0);
                  const totalAccepted = req.items.reduce((s, it) => s + it.acceptedQty, 0);
                  const totalRejected = req.items.reduce(
                    (s, it) => s + it.rejectedShortQty + it.rejectedDeqQty,
                    0
                  );

                  return (
                    <div
                      key={req.id}
                      className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-extrabold text-sm text-slate-900">
                              {req.id}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
                              {req.sourceOwnershipModel}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                              {req.status.replace(/_/g, ' ')}
                            </span>
                            {req.autoGrn && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Auto GRN: {req.autoGrn.grnNumber}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600">
                            From: <strong>{req.sourceOutletName}</strong> → HubOS:{' '}
                            <strong>{req.targetHubName}</strong> · Created by {req.createdBy}
                          </p>
                        </div>

                        <div className="text-xs font-mono text-right shrink-0">
                          <span className="font-bold text-slate-900 block">
                            {req.items.length} SKUs · {totalExpected} Expected
                          </span>
                          {(totalAccepted > 0 || totalRejected > 0) && (
                            <span className="text-[11px] text-slate-500">
                              Accepted: {totalAccepted} · Rejected Short/DEQ: {totalRejected}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Items Table */}
                      <div className="overflow-x-auto border border-slate-200 rounded-lg">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                            <tr>
                              <th className="p-2.5">Product &amp; SKU</th>
                              <th className="p-2.5 text-center">Expected</th>
                              <th className="p-2.5 text-center">Accepted</th>
                              <th className="p-2.5 text-center">Short Rejected</th>
                              <th className="p-2.5 text-center">DEQ Rejected</th>
                              <th className="p-2.5">Scan Status / Reason</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {req.items.map((item) => (
                              <tr key={item.id}>
                                <td className="p-2.5">
                                  <span className="font-semibold text-slate-900 block">
                                    {item.productName}
                                  </span>
                                  <span className="font-mono text-[10px] text-slate-500">
                                    SKU: {item.sku} · EAN: {item.barcode}
                                  </span>
                                </td>
                                <td className="p-2.5 text-center font-mono font-bold">
                                  {item.expectedQty}
                                </td>
                                <td className="p-2.5 text-center font-mono font-bold text-emerald-700">
                                  {item.acceptedQty}
                                </td>
                                <td className="p-2.5 text-center font-mono font-bold text-amber-700">
                                  {item.rejectedShortQty}
                                </td>
                                <td className="p-2.5 text-center font-mono font-bold text-rose-700">
                                  {item.rejectedDeqQty}
                                </td>
                                <td className="p-2.5">
                                  {item.isScannedVerified ? (
                                    <span className="text-emerald-700 font-semibold">
                                      Scanned ✓{' '}
                                      {item.rejectionReason ? `(${item.rejectionReason})` : ''}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">Pending Packer Scan</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* HubOS Packer Assignment for Receiving */}
                      {(isSuperAdmin || isMotherHubRole) &&
                        ['pending_hub_assignment', 'assigned_to_packer', 'receiving_in_progress'].includes(req.status) && (
                          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="text-xs">
                              <span className="font-bold text-slate-800 block">
                                HubOS Receiving Packer Assignment
                              </span>
                              <span className="text-slate-500">
                                {req.assignedReceivingPackerName
                                  ? `Assigned to ${req.assignedReceivingPackerName} (Packer scans SKUs one-by-one & rejects only Short/DEQ qty)`
                                  : 'Assign this FBA Request ID to a HubOS Packer for SKU scan receiving.'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <select
                                value={selectedPacker}
                                onChange={(e) =>
                                  setFbaPackerSelect((prev) => ({
                                    ...prev,
                                    [req.id]: e.target.value,
                                  }))
                                }
                                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
                              >
                                {hubPackers.length === 0 ? (
                                  <option value="">No HubOS Packers</option>
                                ) : (
                                  hubPackers.map((hp) => (
                                    <option key={hp.id} value={hp.id}>
                                      {hp.name}
                                    </option>
                                  ))
                                )}
                              </select>
                              <button
                                type="button"
                                disabled={!selectedPacker}
                                onClick={() => {
                                  const res = assignFbaRequestToPacker(req.id, selectedPacker);
                                  triggerNotice(res.message);
                                }}
                                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold cursor-pointer shrink-0"
                              >
                                {req.assignedReceivingPackerId ? 'Reassign Packer' : 'Assign to Packer'}
                              </button>
                            </div>
                          </div>
                        )}

                      {/* Auto GRN & Pallet Putaway Assignment */}
                      {req.autoGrn && (
                        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <span className="font-mono font-extrabold text-emerald-900">
                                {req.autoGrn.grnNumber}
                              </span>
                              <span className="text-emerald-800 ml-2">
                                Generated by {req.autoGrn.generatedBy} · Accepted{' '}
                                <strong>{req.autoGrn.totalAcceptedUnits}</strong> units (Rejected:{' '}
                                {req.autoGrn.totalRejectedShortUnits} Short,{' '}
                                {req.autoGrn.totalRejectedDeqUnits} DEQ)
                              </span>
                            </div>
                            {req.status === 'putaway_completed' && (
                              <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[11px]">
                                Putaway Completed on {req.autoGrn.targetPalletCode}
                              </span>
                            )}
                          </div>

                          {(isSuperAdmin || isMotherHubRole) &&
                            req.status !== 'putaway_completed' && (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-emerald-200/80">
                                <span className="text-xs font-semibold text-emerald-900">
                                  {req.status === 'putaway_assigned'
                                    ? `Putaway assigned to ${req.autoGrn.assignedPutawayPackerName} -> Pallet ${req.autoGrn.targetPalletCode}`
                                    : 'Assign Auto GRN to Packer for Putaway on Pallets:'}
                                </span>
                                <div className="flex flex-wrap items-center gap-2">
                                  <select
                                    value={selectedPalletCode}
                                    onChange={(e) =>
                                      setFbaPutawayPalletSelect((prev) => ({
                                        ...prev,
                                        [req.id]: e.target.value,
                                      }))
                                    }
                                    className="px-2.5 py-1.5 text-xs border border-emerald-300 rounded-lg bg-white text-slate-900 font-mono"
                                  >
                                    {hubPallets.map((plt) => (
                                      <option key={plt.id} value={plt.palletCode}>
                                        {plt.palletCode} ({plt.zone})
                                      </option>
                                    ))}
                                  </select>
                                  <select
                                    value={selectedPutawayPacker}
                                    onChange={(e) =>
                                      setFbaPutawayPackerSelect((prev) => ({
                                        ...prev,
                                        [req.id]: e.target.value,
                                      }))
                                    }
                                    className="px-2.5 py-1.5 text-xs border border-emerald-300 rounded-lg bg-white text-slate-900"
                                  >
                                    {hubPackers.map((hp) => (
                                      <option key={hp.id} value={hp.id}>
                                        {hp.name}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    disabled={!selectedPutawayPacker || !selectedPalletCode}
                                    onClick={() => {
                                      const res = assignFbaGrnPutawayToPacker({
                                        requestId: req.id,
                                        packerId: selectedPutawayPacker,
                                        targetPalletCode: selectedPalletCode,
                                      });
                                      triggerNotice(res.message);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white text-xs font-bold cursor-pointer shrink-0"
                                  >
                                    {req.status === 'putaway_assigned'
                                      ? 'Update Putaway Assignment'
                                      : 'Assign Putaway on Pallet'}
                                  </button>
                                </div>
                              </div>
                            )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 1B: HUBOS TOT IDs & PO PICKLIST DISPATCH */}
        {/* =================================================================== */}
        {activeTab === 'tot_picklists' && (
          <div className="space-y-4">
            {/* Create Picklist as per PO + Quick Create Tot ID */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-end justify-between gap-3 shadow-xs">
              <div className="flex-1 min-w-[240px]">
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Select HubOS PO to Create Picklist / Tot ID
                </label>
                <select
                  value={selectedPoForPicklist}
                  onChange={(e) => setSelectedPoForPicklist(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-slate-50 focus:bg-white font-semibold text-slate-900"
                >
                  {scopedPOs
                    .filter((p) => p.poType === 'mother_hub' && p.status !== 'cancelled')
                    .map((po) => (
                      <option key={po.id} value={po.id}>
                        {po.id} · {po.destinationName} ({po.totalQuantity} units · {po.status})
                      </option>
                    ))}
                </select>
              </div>
              {!isStoreRole && (
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedPoForPicklist) return;
                      const res = createMotherHubPicklistFromPO(selectedPoForPicklist, currentUser.name);
                      triggerNotice(res.message);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Picklist for PO</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedPoForPicklist) return;
                      const customCode = customTotCodes[selectedPoForPicklist];
                      const res = createMotherHubTot({
                        poId: selectedPoForPicklist,
                        totCode: customCode,
                        createdBy: currentUser.name,
                      });
                      if (res.success) {
                        setCustomTotCodes((prev) => ({ ...prev, [selectedPoForPicklist]: '' }));
                      }
                      triggerNotice(res.message);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Tot ID</span>
                  </button>
                </div>
              )}
            </div>

            {/* Picklists & HubOS Packer Assignment */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-xs font-bold text-slate-900">
                  PO Picklists & HubOS Packer Assignment ({scopedPicklists.length})
                </h3>
                {(isSuperAdmin || isMotherHubRole) && (
                  <button
                    type="button"
                    onClick={openCreateHubPackerModal}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>+ Create HubOS Packer</span>
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-200">
                {scopedPicklists.map((pk) => {
                  const hubPackers = wmsStaff.filter(
                    (s) =>
                      s.facilityType === 'mother_hub' &&
                      s.status === 'active' &&
                      (!s.motherHubId || s.motherHubId === pk.motherHubId)
                  );
                  const pkTots = scopedTots.filter(
                    (t) => t.picklistId === pk.id || t.poId === pk.poId
                  );
                  const selectedPacker = selectedPackerByPicklist[pk.id] || pk.assignedPackerId || hubPackers[0]?.id || '';
                  const linkedPo = supplyChainPOs.find((p) => p.id === pk.poId);

                  return (
                    <div key={pk.id} className="p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-sm text-slate-900">{pk.id}</span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono text-xs font-semibold text-slate-700">{pk.poId}</span>
                            {linkedPo?.grnId && (
                              <>
                                <span className="text-slate-400">·</span>
                                <span className="font-mono text-xs font-bold text-emerald-700">
                                  {linkedPo.grnId}
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {pk.motherHubName} → {pk.destinationStoreName} · Status:{' '}
                            <span className="font-semibold text-slate-800 capitalize">
                              {pk.status.replace(/_/g, ' ')}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          <select
                            value={selectedPacker}
                            onChange={(e) =>
                              setSelectedPackerByPicklist((prev) => ({
                                ...prev,
                                [pk.id]: e.target.value,
                              }))
                            }
                            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-slate-50 text-slate-900"
                          >
                            {hubPackers.length === 0 ? (
                              <option value="">No HubOS Packers</option>
                            ) : (
                              hubPackers.map((hp) => (
                                <option key={hp.id} value={hp.id}>
                                  {hp.name} ({hp.motherHubName || 'HubOS'})
                                </option>
                              ))
                            )}
                          </select>
                          <button
                            type="button"
                            disabled={!selectedPacker}
                            onClick={() => {
                              const res = assignMotherHubPicklistToPacker(pk.id, selectedPacker);
                              triggerNotice(res.message);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                          >
                            {pk.assignedPackerName ? 'Reassign' : 'Assign Packer'}
                          </button>
                        </div>
                      </div>

                      {/* Attached Tots Row */}
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[11px] font-bold text-slate-700">
                            Tot IDs for {pk.poId} ({pkTots.length})
                          </span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={customTotCodes[pk.poId] || ''}
                              onChange={(e) =>
                                setCustomTotCodes((prev) => ({
                                  ...prev,
                                  [pk.poId]: e.target.value.toUpperCase(),
                                }))
                              }
                              placeholder="Optional TOT-MH-..."
                              className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white font-mono w-36"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const res = createMotherHubTot({
                                  poId: pk.poId,
                                  totCode: customTotCodes[pk.poId],
                                  createdBy: currentUser.name,
                                });
                                if (res.success) {
                                  setCustomTotCodes((prev) => ({ ...prev, [pk.poId]: '' }));
                                }
                                triggerNotice(res.message);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add Tot</span>
                            </button>
                          </div>
                        </div>

                        {pkTots.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            No Tot ID created yet. Click Add Tot to generate a Tot ID for this picklist.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-200 bg-white rounded-lg border border-slate-200">
                            {pkTots.map((tot) => {
                              const canDelete = ![
                                'dispatched_to_store',
                                'receiving_started',
                                'received',
                                'putaway_in_progress',
                                'putaway_completed',
                              ].includes(tot.status);
                              const canDispatch = tot.status === 'packed' || tot.status === 'picked';
                              const totalUnits = tot.items.reduce((s, it) => s + it.orderedQty, 0);

                              return (
                                <div
                                  key={tot.id}
                                  className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                                >
                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-mono font-bold text-slate-900">
                                        {tot.totCode}
                                      </span>
                                      <span className="text-slate-400">·</span>
                                      <span className="font-semibold text-slate-700 capitalize">
                                        {tot.status.replace(/_/g, ' ')}
                                      </span>
                                      {tot.grnId && (
                                        <>
                                          <span className="text-slate-400">·</span>
                                          <span className="font-mono font-bold text-emerald-700">
                                            GRN: {tot.grnId}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-slate-500">
                                      {tot.items.length} SKUs ({totalUnits} units) · Packer:{' '}
                                      <span className="font-semibold text-slate-700">
                                        {tot.assignedPackerName || 'Unassigned'}
                                      </span>
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    {canDispatch && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const res = dispatchMotherHubTotToStore(
                                            tot.id,
                                            currentUser.name
                                          );
                                          triggerNotice(res.message);
                                        }}
                                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer flex items-center gap-1"
                                      >
                                        <Truck className="w-3.5 h-3.5" />
                                        <span>Dispatch to Store</span>
                                      </button>
                                    )}
                                    {canDelete && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const res = deleteMotherHubTot(tot.id);
                                          triggerNotice(res.message);
                                        }}
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                        title="Delete Tot ID"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 2A: HUBOS PACKERS (CREATE, OTP QUEUE & PERMISSIONS) */}
        {/* =================================================================== */}
        {activeTab === 'hub_packers' && (isSuperAdmin || isMotherHubRole) && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  HubOS Packers {myMotherHub ? `— ${myMotherHub.shortName}` : ''}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Create and manage packers dedicated to HubOS PO picking, FBA receiving &amp; pallet putaway.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateHubPackerModal}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Create HubOS Packer</span>
              </button>
            </div>

            {/* Active HubOS Packer Login OTP Queue */}
            {activeHubPackerOtps.length > 0 && (
              <div className="bg-white rounded-xl border border-emerald-200 p-4 space-y-2.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-emerald-600" />
                    <span>HubOS Packer Login OTP Queue ({activeHubPackerOtps.length})</span>
                  </h3>
                  <span className="text-[11px] text-slate-500">Provide OTP to packer for mobile sign-in</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {activeHubPackerOtps.map((session, idx) => (
                    <div
                      key={`${session.packerId}-${idx}`}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{session.packerName}</p>
                        <p className="text-[11px] font-mono text-slate-500">{session.mobileNumber}</p>
                        <p className="text-[10px] text-slate-500 truncate">{session.motherHubName}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-extrabold text-base text-emerald-700 tracking-widest bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                          {session.otp}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText?.(session.otp);
                            setCopiedHubOtp(session.otp);
                            setTimeout(() => setCopiedHubOtp(null), 2000);
                          }}
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                          title="Copy OTP"
                        >
                          {copiedHubOtp === session.otp ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Pending Onboarding Requests for HubOS */}
            {scopedHubPendingPackerRequests.length > 0 && (
              <div className="bg-white rounded-xl border border-amber-200 overflow-hidden shadow-xs">
                <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200">
                  <h3 className="text-xs font-bold text-amber-900">
                    Pending HubOS Packer Onboarding Requests ({scopedHubPendingPackerRequests.length})
                  </h3>
                </div>
                <div className="divide-y divide-slate-200">
                  {scopedHubPendingPackerRequests.map((req) => (
                    <div key={req.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-bold text-slate-900">{req.packerName}</p>
                        <p className="font-mono text-slate-500">{req.mobileNumber} · {req.motherHubName || req.storeName}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const res = approvePackerRequest(
                              req.id,
                              { orderPicking: true, binAudit: false, putaway: false, receiving: false },
                              currentUser.name
                            );
                            triggerNotice(res.message);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const res = rejectPackerRequest(req.id, 'Rejected by HubOS Admin', currentUser.name);
                            triggerNotice(res.message);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Active HubOS Packers List */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900">
                  Active HubOS Packers ({scopedHubPackers.length})
                </h3>
              </div>

              {scopedHubPackers.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <p className="text-xs font-semibold text-slate-700">No HubOS packers created yet.</p>
                  <button
                    type="button"
                    onClick={openCreateHubPackerModal}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Create HubOS Packer</span>
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {scopedHubPackers.map((packer) => {
                    const perms = packer.permissions || {
                      orderPicking: true,
                      binAudit: false,
                      putaway: false,
                      receiving: false,
                    };
                    const isOnline = packer.shiftStatus !== 'offline';
                    return (
                      <div key={packer.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-slate-900">{packer.name}</span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              HubOS Packer
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                isOnline
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border border-slate-200'
                              }`}
                            >
                              {isOnline ? 'On Duty' : 'Off Duty'}
                            </span>
                          </div>
                          <p className="text-slate-500 font-mono">
                            {packer.phone || 'No mobile'} · {packer.motherHubName || myMotherHub?.shortName || 'HubOS'}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (!packer.phone) return;
                              const res = generatePackerLoginOtp(packer.phone);
                              triggerNotice(res.message);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Generate OTP</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const res = updateStaffShiftStatus(packer.id, isOnline ? 'offline' : 'online');
                              triggerNotice(res.message);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer"
                          >
                            {isOnline ? 'Set Offline' : 'Set Online'}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const res = updatePackerPermissions(packer.id, {
                                ...perms,
                                orderPicking: !perms.orderPicking,
                              });
                              triggerNotice(res.message);
                            }}
                            className={`px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                              perms.orderPicking
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                : 'bg-slate-50 border-slate-200 text-slate-500'
                            }`}
                          >
                            Tot Picking: {perms.orderPicking ? 'ON' : 'OFF'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 2: HUBOS FACILITIES & ASSIGNED STORES FOR SUPPLY */}
        {/* =================================================================== */}
        {activeTab === 'mother_hubs' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {isMotherHubRole
                    ? 'Assigned Stores for Supply'
                    : isStoreRole
                    ? 'Assigned HubOS for Store Supply'
                    : 'HubOS Logistics Facilities & Assigned Stores'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isMotherHubRole
                    ? 'Only stores assigned to this HubOS facility receive PO picklists and Tot dispatches.'
                    : 'Assign specific retail stores served by each HubOS facility for inventory supply.'}
                </p>
              </div>
              {isSuperAdmin && (
                <div className="flex items-center gap-2">
                  {selectedHubIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = bulkDeleteMotherHubs(selectedHubIds);
                        triggerNotice(res.message);
                        setSelectedHubIds([]);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Delete Selected ({selectedHubIds.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openCreateHub}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add HubOS Facility</span>
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {scopedMotherHubs.map((hub) => {
                const isSelected = selectedHubIds.includes(hub.id);
                const hubPalletsCount = motherHubPallets.filter((p) => p.hubId === hub.id).length;
                const assignedStores = outlets.filter((o) => (hub.serviceableOutlets || []).includes(o.id));

                return (
                  <div
                    key={hub.id}
                    className={`bg-white rounded-xl border p-4 space-y-3 shadow-xs ${
                      isSelected ? 'border-indigo-500 ring-1 ring-indigo-500' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2">
                        {isSuperAdmin && (
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedHubIds((prev) =>
                                prev.includes(hub.id) ? prev.filter((i) => i !== hub.id) : [...prev, hub.id]
                              )
                            }
                            className="mt-0.5 text-slate-400 hover:text-slate-800"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-indigo-600" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        )}
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold px-2 py-0.5 bg-slate-100 rounded text-slate-800">
                              {hub.code}
                            </span>
                            <span className="text-xs font-semibold text-slate-500">{hub.city}</span>
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 mt-1">{hub.name}</h3>
                          <p className="text-xs text-slate-500">{hub.address}</p>
                        </div>
                      </div>

                      {(isSuperAdmin || isMotherHubRole) && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditHub(hub)}
                            className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded"
                            title="Edit Hub & Assigned Stores"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                void confirmAction({
                                  action: `delete mother hub "${hub.name}"`,
                                  module: 'warehouse_wms',
                                  targetId: hub.id,
                                  variant: 'danger',
                                  onConfirm: () => {
                                    const res = deleteMotherHub(hub.id);
                                    triggerNotice(res.message);
                                    return res;
                                  },
                                });
                              }}
                              className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-slate-100 rounded"
                              title="Delete Hub"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-lg text-center text-xs">
                      <div>
                        <span className="text-slate-400 text-[10px] block font-medium">Pallets</span>
                        <span className="font-bold text-slate-800">{hubPalletsCount} Cataloged</span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[10px] block font-medium">Fleet</span>
                        <span className="font-bold text-slate-800">{hub.activeVehiclesCount} Trucks</span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[10px] block font-medium">Assigned Stores</span>
                        <span className="font-bold text-emerald-700">{assignedStores.length} Stores</span>
                      </div>
                    </div>

                    {/* Assigned Stores for Supply */}
                    <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-lg p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-emerald-900">
                          Assigned Stores for Supply ({assignedStores.length})
                        </span>
                        {(isSuperAdmin || isMotherHubRole) && (
                          <button
                            type="button"
                            onClick={() => openEditHub(hub)}
                            className="text-indigo-700 hover:text-indigo-900 font-bold cursor-pointer"
                          >
                            Configure Stores
                          </button>
                        )}
                      </div>
                      {assignedStores.length === 0 ? (
                        <p className="text-[11px] text-slate-500">No stores assigned for supply yet.</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {assignedStores.map((st) => (
                            <span
                              key={st.id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-[11px] font-semibold text-slate-800"
                            >
                              <Store className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span>{st.name}</span>
                              <span className="text-[10px] font-mono text-slate-400">({st.code})</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="text-xs text-slate-600 border-t border-slate-100 pt-2 space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Manager:</span>
                        <span className="font-semibold">{hub.managerName}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Phone:</span>
                        <span className="font-mono">{hub.phone}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">GSTIN:</span>
                        <span className="font-mono">{hub.gstin}</span>
                      </div>
                    </div>

                    {(isSuperAdmin || isMotherHubRole) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedHubFilter(hub.id);
                          setActiveTab('pallets');
                        }}
                        className="w-full py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <span>Manage Hub Pallets & Bays</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 3: PALLETS & BAYS (FULL CRUD & BULK ACTIONS) */}
        {/* =================================================================== */}
        {activeTab === 'pallets' && (
          <div className="space-y-3">
            {/* Header and Controls */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 shadow-xs">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedHubFilter}
                  onChange={(e) => setSelectedHubFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All Mother Hubs</option>
                  {motherHubs.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.shortName}
                    </option>
                  ))}
                </select>

                <select
                  value={palletStatusFilter}
                  onChange={(e) => setPalletStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All Pallet Statuses</option>
                  <option value="empty">Empty</option>
                  <option value="partially_loaded">Partially Loaded</option>
                  <option value="full">Full</option>
                  <option value="reserved">Reserved</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openCreatePallet}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Pallet</span>
                </button>
              </div>
            </div>

            {/* STICKY BULK ACTIONS BAR FOR PALLETS */}
            {selectedPalletIds.length > 0 && (
              <div className="p-3 bg-white text-slate-900 rounded-xl border border-slate-200/90 flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <CheckSquare className="w-4 h-4 text-[#0F7652]" />
                  <span className="font-semibold">{selectedPalletIds.length} pallet(s) selected</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleBulkSetPalletStatus('empty')}
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium cursor-pointer"
                  >
                    Mark Empty
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkSetPalletStatus('reserved')}
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium cursor-pointer"
                  >
                    Mark Reserved
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkSetPalletStatus('maintenance')}
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium cursor-pointer"
                  >
                    Mark Maintenance
                  </button>
                  <button
                    type="button"
                    onClick={handleBulkDeletePallets}
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-medium cursor-pointer"
                  >
                    Delete Pallets
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPalletIds([])}
                    className="px-2 py-1.5 text-xs text-slate-400 hover:text-white"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {/* Pallets Table */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 select-none">
                  <tr>
                    <th className="p-3 w-8 text-center">
                      <button
                        type="button"
                        onClick={toggleSelectAllPallets}
                        className="text-slate-500 hover:text-slate-900"
                      >
                        {selectedPalletIds.length === filteredPallets.length && filteredPallets.length > 0 ? (
                          <CheckSquare className="w-4 h-4 text-indigo-600" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                    <th className="p-3">Pallet Code</th>
                    <th className="p-3">HubOS Facility</th>
                    <th className="p-3">Zone / Rack / Bay</th>
                    <th className="p-3 text-center">Level</th>
                    <th className="p-3 text-right">Load / Max (Kg)</th>
                    <th className="p-3 text-center">Status</th>
                    <th className="p-3">Category</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPallets.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-slate-500">
                        No pallets found. Click &quot;Add Pallet&quot; to configure pallet racking capacity.
                      </td>
                    </tr>
                  ) : (
                    filteredPallets.map((plt) => {
                      const isSelected = selectedPalletIds.includes(plt.id);
                      const hub = motherHubs.find((h) => h.id === plt.hubId);

                      return (
                        <tr key={plt.id} className={isSelected ? 'bg-indigo-50/50' : 'hover:bg-slate-50/60'}>
                          <td className="p-3 text-center">
                            <button
                              type="button"
                              onClick={() => toggleSelectPallet(plt.id)}
                              className="text-slate-400 hover:text-slate-800"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-indigo-600" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                          <td className="p-3 font-mono font-bold text-slate-900">{plt.palletCode}</td>
                          <td className="p-3 text-slate-700 font-medium">{hub?.shortName || plt.hubId}</td>
                          <td className="p-3 text-slate-600">
                            {plt.zone} &middot; {plt.rackNumber} &middot; {plt.bayNumber}
                          </td>
                          <td className="p-3 text-center font-bold text-slate-800">L{plt.level}</td>
                          <td className="p-3 text-right font-medium text-slate-800">
                            {plt.currentLoadKg} / {plt.maxCapacityKg} kg
                          </td>
                          <td className="p-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                plt.status === 'full'
                                  ? 'bg-rose-100 text-rose-800'
                                  : plt.status === 'partially_loaded'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : plt.status === 'empty'
                                  ? 'bg-slate-100 text-slate-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {plt.status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="p-3 text-slate-600">{plt.allocatedCategory || '-'}</td>
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openEditPallet(plt)}
                                className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded"
                                title="Edit Pallet"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const res = deleteMotherHubPallet(plt.id);
                                  triggerNotice(res.message);
                                }}
                                className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-slate-100 rounded"
                                title="Delete Pallet"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 4: B2B DEALERS (FULL CRUD & BULK ACTIONS) */}
        {/* =================================================================== */}
        {activeTab === 'b2b_dealers' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">B2B Brand Distributors & Wholesalers</h2>
                <p className="text-xs text-slate-500">Authorized external vendor accounts</p>
              </div>
              <div className="flex items-center gap-2">
                {selectedDealerIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = bulkDeleteB2BDealers(selectedDealerIds);
                      triggerNotice(res.message);
                      setSelectedDealerIds([]);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Delete Selected ({selectedDealerIds.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={openCreateDealer}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Register B2B Dealer</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {b2bDealers.map((dealer) => {
                const isSelected = selectedDealerIds.includes(dealer.id);

                return (
                  <div
                    key={dealer.id}
                    className={`bg-white rounded-xl border p-4 space-y-3 shadow-xs ${
                      isSelected ? 'border-indigo-500 ring-1 ring-indigo-500' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedDealerIds((prev) =>
                              prev.includes(dealer.id) ? prev.filter((i) => i !== dealer.id) : [...prev, dealer.id]
                            )
                          }
                          className="mt-0.5 text-slate-400 hover:text-slate-800"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-indigo-600" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                        <div>
                          <span className="font-mono text-[10px] font-bold bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded">
                            {dealer.code}
                          </span>
                          <h3 className="text-sm font-bold text-slate-900 mt-1">{dealer.name}</h3>
                          <p className="text-xs text-slate-500">{dealer.city}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditDealer(dealer)}
                          className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded"
                          title="Edit Dealer"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void confirmAction({
                              action: `delete B2B dealer "${dealer.name || dealer.id}"`,
                              module: 'vendor_management',
                              targetId: dealer.id,
                              variant: 'danger',
                              onConfirm: () => {
                                const res = deleteB2BDealer(dealer.id);
                                triggerNotice(res.message);
                                return res;
                              },
                            });
                          }}
                          className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-slate-100 rounded"
                          title="Delete Dealer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-lg text-xs">
                      <div>
                        <span className="text-slate-400 text-[10px] block">Credit Terms</span>
                        <span className="font-bold text-slate-800">{dealer.creditTermDays} Days Net</span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[10px] block">Current Outstanding</span>
                        <span className="font-bold text-slate-900">
                          ₹{dealer.currentOutstanding.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    <div className="text-xs text-slate-600 space-y-1 border-t border-slate-100 pt-2">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Contact:</span>
                        <span className="font-semibold">{dealer.contactPerson}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Phone:</span>
                        <span className="font-mono">{dealer.phone}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Payment:</span>
                        <span className="uppercase font-bold text-indigo-700">{dealer.paymentModePreferred}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setNewPoType('b2b_dealer');
                        setNewPoSourceId(dealer.id);
                        setShowCreatePoModal(true);
                      }}
                      className="w-full py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold border border-indigo-200 cursor-pointer"
                    >
                      Raise B2B Dealer PO
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 5: DOCK RECEIVING (WITH BATCH RECEIVING) */}
        {/* =================================================================== */}
        {activeTab === 'dock_receiving' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Inbound Shipments Arrived at Dock</h2>
                <p className="text-xs text-slate-500">QC verification, GRN issuance, and automated stock receipt</p>
              </div>

              {scopedPOs.filter((p) => p.status === 'dispatched').length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const dispatched = scopedPOs.filter((p) => p.status === 'dispatched');
                    dispatched.forEach((p) => {
                      const grnNumber = `GRN-2026-${Math.floor(1000 + Math.random() * 9000)}`;
                      receiveSupplyChainPO(p.id, {
                        grnNumber,
                        receivedAt: new Date().toISOString(),
                        receivedBy: currentUser.name,
                        dockNumber: 'Bay 1 Receiving Dock',
                        totalUnitsOrdered: p.totalQuantity,
                        totalUnitsReceived: p.totalQuantity,
                        totalUnitsAccepted: p.totalQuantity,
                        totalUnitsDamaged: 0,
                        verifiedPayableAmount: p.grandTotal,
                        inspectorNotes: 'Batch received via Dock Receiving portal.',
                      });
                    });
                    triggerNotice(`Batch received ${dispatched.length} purchase orders into inventory.`);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer"
                >
                  Receive All Arrived Shipments ({scopedPOs.filter((p) => p.status === 'dispatched').length})
                </button>
              )}
            </div>

            {scopedPOs.filter((p) => p.status === 'dispatched').length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500 text-xs">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                <p className="font-semibold text-slate-800">All inbound shipments have been received and QC passed.</p>
              </div>
            ) : (
              scopedPOs
                .filter((p) => p.status === 'dispatched')
                .map((po) => (
                  <div key={po.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-2.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {po.id}
                        </span>
                        {(po.grnId || po.grnDetails?.grnNumber) && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono text-xs font-bold text-emerald-700">
                              GRN: {po.grnId || po.grnDetails?.grnNumber}
                            </span>
                          </>
                        )}
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-xs text-slate-700">From: {po.sourceName}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedPoForReceiving(po)}
                        className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Inspect & Issue GRN
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 p-2.5 rounded-lg text-xs">
                      <div>
                        <span className="text-slate-400 text-[10px] block">Vehicle</span>
                        <span className="font-bold text-slate-800">{po.dispatchDetails?.vehicleNo || '-'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[10px] block">Driver</span>
                        <span className="font-bold text-slate-800">
                          {po.dispatchDetails?.driverName} ({po.dispatchDetails?.driverPhone})
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[10px] block">Carrier / E-Way Bill</span>
                        <span className="font-bold text-slate-800">
                          {po.dispatchDetails?.carrierName} &middot; {po.dispatchDetails?.awbOrEwbNo}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[10px] block">Seal Number</span>
                        <span className="font-mono font-bold text-purple-900">
                          {po.packingDetails?.securitySealNo || 'SEAL-OK'}
                        </span>
                      </div>
                    </div>

                    <div className="text-xs">
                      <span className="font-bold text-slate-700">Line Items: </span>
                      <span className="text-slate-600">
                        {po.items.map((i) => `${i.productName} (${i.orderedQuantity} qty)`).join(', ')}
                      </span>
                    </div>
                  </div>
                ))
            )}
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 6: FINANCIAL SETTLEMENTS (WITH COMBINED BATCH SETTLEMENT) */}
        {/* =================================================================== */}
        {activeTab === 'settlements' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Financial Settlements & Reconciliation</h2>
                <p className="text-xs text-slate-500">Accounts payable to Mother Hub and B2B Dealers</p>
              </div>

              {selectedUnpaidPoIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowBulkSettleModal(true)}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Batch Settle Selected ({selectedUnpaidPoIds.length})</span>
                </button>
              )}
            </div>

            {/* Unpaid GRNs Table */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-xs">
              <div className="p-3 bg-slate-50 border-b border-slate-200 font-bold text-xs text-slate-700 flex items-center justify-between">
                <span>Invoices Awaiting Payment Release ({unpaidPOs.length})</span>
                {unpaidPOs.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleSelectAllUnpaid}
                    className="text-indigo-600 hover:text-indigo-800 text-xs font-semibold"
                  >
                    {selectedUnpaidPoIds.length === unpaidPOs.length ? 'Deselect All' : 'Select All Invoices'}
                  </button>
                )}
              </div>

              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3 w-8 text-center">
                      <button type="button" onClick={toggleSelectAllUnpaid} className="text-slate-500">
                        {selectedUnpaidPoIds.length === unpaidPOs.length && unpaidPOs.length > 0 ? (
                          <CheckSquare className="w-4 h-4 text-indigo-600" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                    <th className="p-3">PO Number</th>
                    <th className="p-3">GRN Document</th>
                    <th className="p-3">Creditor (Supplier)</th>
                    <th className="p-3">Payer Branch</th>
                    <th className="p-3 text-right">Verified Payable</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {unpaidPOs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        All received purchase orders have been settled in full.
                      </td>
                    </tr>
                  ) : (
                    unpaidPOs.map((po) => {
                      const isSelected = selectedUnpaidPoIds.includes(po.id);
                      const payable = po.grnDetails?.verifiedPayableAmount || po.grandTotal;

                      return (
                        <tr key={po.id} className={isSelected ? 'bg-emerald-50/50' : 'hover:bg-slate-50/60'}>
                          <td className="p-3 text-center">
                            <button
                              type="button"
                              onClick={() => toggleSelectUnpaid(po.id)}
                              className="text-slate-400 hover:text-slate-800"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                          <td className="p-3 font-mono font-bold text-slate-900">{po.id}</td>
                          <td className="p-3 font-mono font-bold text-emerald-700">
                            {po.grnDetails?.grnNumber || 'GRN-VERIFIED'}
                          </td>
                          <td className="p-3 font-medium text-slate-800">{po.sourceName}</td>
                          <td className="p-3 text-slate-600">{po.destinationName}</td>
                          <td className="p-3 text-right font-extrabold text-slate-900">
                            ₹{payable.toLocaleString('en-IN')}
                          </td>
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedPoForSettlement(po)}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-bold text-[11px] cursor-pointer"
                            >
                              Release Payment
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Historical Settlements */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-xs">
              <div className="p-3 bg-slate-50 border-b border-slate-200 font-bold text-xs text-slate-700">
                Settled Payment Vouchers ({scopedSettlements.length})
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Voucher Number</th>
                    <th className="p-3">PO Reference</th>
                    <th className="p-3">Payee Entity</th>
                    <th className="p-3">Payer Branch</th>
                    <th className="p-3 text-right">Settled Amount</th>
                    <th className="p-3">Mode</th>
                    <th className="p-3 font-mono">UTR / Ref</th>
                    <th className="p-3 text-center">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedSettlements.map((record) => (
                    <tr key={record.id} className="hover:bg-slate-50">
                      <td className="p-3 font-mono font-bold text-emerald-800">{record.voucherNumber}</td>
                      <td className="p-3 font-mono text-slate-800">{record.poNumber}</td>
                      <td className="p-3 font-medium text-slate-800">{record.entityName}</td>
                      <td className="p-3 text-slate-600">{record.payerStoreName}</td>
                      <td className="p-3 text-right font-extrabold text-slate-900">
                        ₹{record.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                          {record.paymentMode.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-slate-600">{record.transactionRef}</td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            const matched = supplyChainPOs.find((p) => p.id === record.poId);
                            if (matched) setShowPrintVoucherModal(matched);
                          }}
                          className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded font-semibold text-[11px]"
                        >
                          Print Voucher
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 7: USER & STAFF GOVERNANCE (ADMIN CREATES USERNAMES & PASSWORDS) */}
        {/* =================================================================== */}
        {activeTab === 'user_logins' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">HubOS &amp; B2B Staff Logins</h2>
                <p className="text-xs text-slate-500">
                  Admin manages username and password credentials for HubOS Admins, HubOS Operators, B2B Dealer Admins, and Dealer Staff.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStaffModalError(null);
                  setShowStaffModal(true);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Hub / Dealer Login</span>
              </button>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Staff Name</th>
                    <th className="p-3">Username / Email</th>
                    <th className="p-3">Role</th>
                    <th className="p-3">Assigned Hub / Dealer</th>
                    <th className="p-3">Phone</th>
                    <th className="p-3">Password</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {supplyChainAccounts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        No dedicated Hub or Dealer staff accounts created yet. Click &quot;Create Hub / Dealer Login&quot; to provision credentials.
                      </td>
                    </tr>
                  ) : (
                    supplyChainAccounts.map((acc) => (
                      <tr key={acc.id} className="hover:bg-slate-50">
                        <td className="p-3 font-bold text-slate-900">{acc.name}</td>
                        <td className="p-3 font-mono text-slate-800">{acc.email}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {acc.role.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="p-3 text-slate-700 font-medium">
                          {acc.motherHubName || acc.b2bDealerName || 'Global Access'}
                        </td>
                        <td className="p-3 font-mono text-slate-600">{acc.phone}</td>
                        <td className="p-3 font-mono text-slate-500">{acc.password || '••••••••'}</td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              deleteStoreStaffAccount(acc.id);
                              triggerNotice(`Account ${acc.email} removed.`);
                            }}
                            className="p-1 text-slate-500 hover:text-rose-600 rounded hover:bg-slate-100"
                            title="Delete Account"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

      {/* =================================================================== */}
      {/* MODAL: COMBINED BATCH SETTLEMENT */}
      {/* =================================================================== */}
      {showBulkSettleModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden text-xs">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold">Combined Batch Settlement ({selectedUnpaidPoIds.length} POs)</h3>
              <button onClick={() => setShowBulkSettleModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleExecuteBatchSettlement} className="p-5 space-y-4">
              <div className="p-3 bg-slate-50 rounded-lg space-y-1">
                <span className="text-slate-500 block">Total Combined Amount to Settle:</span>
                <span className="text-base font-extrabold text-slate-900">
                  ₹{selectedUnpaidPoIds
                    .reduce((sum, id) => {
                      const po = supplyChainPOs.find((p) => p.id === id);
                      return sum + (po?.grnDetails?.verifiedPayableAmount || po?.grandTotal || 0);
                    }, 0)
                    .toLocaleString('en-IN')}
                </span>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Payment Method *</label>
                <select
                  value={batchSettleMode}
                  onChange={(e) => setBatchSettleMode(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="rtgs_neft">RTGS / NEFT Direct Bank Transfer</option>
                  <option value="internal_ledger">Internal Branch Ledger Settlement</option>
                  <option value="bank_transfer">Corporate NetBanking</option>
                  <option value="cheque">Demand Draft / Cheque</option>
                  <option value="upi">Corporate Instant UPI</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Single Batch Transaction Reference (UTR) *</label>
                <input
                  type="text"
                  value={batchSettleUtr}
                  onChange={(e) => setBatchSettleUtr(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono font-bold"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Payer Account *</label>
                <input
                  type="text"
                  value={batchSettleAccount}
                  onChange={(e) => setBatchSettleAccount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowBulkSettleModal(false)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg cursor-pointer"
                >
                  Confirm Batch Settlement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: CREATE HUB OR DEALER LOGIN */}
      {/* =================================================================== */}
      {showStaffModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden text-xs">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold">Create HubOS / B2B Staff Login</h3>
              <button onClick={() => setShowStaffModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateStaff} className="p-5 space-y-3.5">
              {staffModalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span className="flex-1">{staffModalError}</span>
                </div>
              )}
              <div>
                <label className="font-bold text-slate-700 block mb-1">Access Role *</label>
                <select
                  value={staffRole}
                  onChange={(e) => setStaffRole(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="mother_hub_admin">HubOS Admin (Full Pallet &amp; Dispatch Control)</option>
                  <option value="mother_hub_user">HubOS User / Operator</option>
                  <option value="b2b_dealer_admin">B2B Dealer Admin (Catalog & Outward Dispatch)</option>
                  <option value="b2b_dealer_user">B2B Dealer User / Staff</option>
                </select>
              </div>

              {staffRole.startsWith('mother_hub') ? (
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Associated HubOS Facility *</label>
                  <select
                    value={staffHubId}
                    onChange={(e) => setStaffHubId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {motherHubs.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.shortName} ({h.city})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Associated B2B Dealer *</label>
                  <select
                    value={staffDealerId}
                    onChange={(e) => setStaffDealerId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {b2bDealers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.shortName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="font-bold text-slate-700 block mb-1">Full Name *</label>
                <input
                  type="text"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="e.g. Mohd. Rizwan"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Username / Email *</label>
                <input
                  type="email"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="e.g. rizwan@hub.company.com"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Mobile Phone *</label>
                <input
                  type="tel"
                  value={staffPhone}
                  onChange={(e) => setStaffPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Password *</label>
                <input
                  type="text"
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowStaffModal(false)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg cursor-pointer"
                >
                  Save User Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: ADD / EDIT MOTHER HUB */}
      {/* =================================================================== */}
      {showHubModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden text-xs">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold">{editingHub ? 'Edit HubOS Facility' : 'Register New HubOS Facility'}</h3>
              <button onClick={() => setShowHubModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveHub} className="p-5 space-y-3">
              {hubModalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span className="flex-1">{hubModalError}</span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Hub Code *</label>
                  <input
                    type="text"
                    value={hubCode}
                    onChange={(e) => setHubCode(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">City *</label>
                  <input
                    type="text"
                    value={hubCity}
                    onChange={(e) => setHubCity(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Full Facility Name *</label>
                <input
                  type="text"
                  value={hubName}
                  onChange={(e) => setHubName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Short Display Name *</label>
                <input
                  type="text"
                  value={hubShortName}
                  onChange={(e) => setHubShortName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Physical Address *</label>
                <input
                  type="text"
                  value={hubAddress}
                  onChange={(e) => setHubAddress(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">GSTIN *</label>
                  <input
                    type="text"
                    value={hubGstin}
                    onChange={(e) => setHubGstin(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Manager In-Charge *</label>
                  <input
                    type="text"
                    value={hubManager}
                    onChange={(e) => setHubManager(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Pallet Capacity *</label>
                  <input
                    type="number"
                    value={hubCapacity}
                    onChange={(e) => setHubCapacity(parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Active Vehicles *</label>
                  <input
                    type="number"
                    value={hubVehicles}
                    onChange={(e) => setHubVehicles(parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold"
                    required
                  />
                </div>
              </div>

              {/* Assigned Stores for Supply */}
              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800">
                    Assigned Stores for Supply ({hubAssignedStoreIds.length})
                  </label>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setHubAssignedStoreIds(outlets.map((o) => o.id))}
                      className="text-indigo-700 hover:underline font-bold cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setHubAssignedStoreIds([])}
                      className="text-slate-500 hover:underline font-semibold cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                  {outlets.map((store) => {
                    const checked = hubAssignedStoreIds.includes(store.id);
                    return (
                      <label
                        key={store.id}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer text-[11px] ${
                          checked
                            ? 'bg-emerald-50 border-emerald-300 text-slate-900 font-semibold'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setHubAssignedStoreIds((prev) => [...prev, store.id]);
                              } else {
                                setHubAssignedStoreIds((prev) => prev.filter((id) => id !== store.id));
                              }
                            }}
                            className="rounded text-emerald-600 focus:ring-emerald-500"
                          />
                          <span className="truncate">{store.name}</span>
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">{store.code}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowHubModal(false)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  Save Hub
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: ADD / EDIT PALLET */}
      {/* =================================================================== */}
      {showPalletModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden text-xs">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold">{editingPallet ? 'Edit Pallet' : 'Add Pallet Location'}</h3>
              <button onClick={() => setShowPalletModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePallet} className="p-5 space-y-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">HubOS Facility *</label>
                <select
                  value={palletHubId}
                  onChange={(e) => setPalletHubId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {motherHubs.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.shortName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Pallet Code *</label>
                  <input
                    type="text"
                    value={palletCode}
                    onChange={(e) => setPalletCode(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Zone *</label>
                  <input
                    type="text"
                    value={palletZone}
                    onChange={(e) => setPalletZone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Rack *</label>
                  <input
                    type="text"
                    value={palletRack}
                    onChange={(e) => setPalletRack(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Bay *</label>
                  <input
                    type="text"
                    value={palletBay}
                    onChange={(e) => setPalletBay(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Level *</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={palletLevel}
                    onChange={(e) => setPalletLevel(parseInt(e.target.value) || 1)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-center font-bold"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Max Capacity (Kg) *</label>
                  <input
                    type="number"
                    value={palletMaxKg}
                    onChange={(e) => setPalletMaxKg(parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Current Load (Kg)</label>
                  <input
                    type="number"
                    value={palletLoadKg}
                    onChange={(e) => setPalletLoadKg(parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Status *</label>
                  <select
                    value={palletStatus}
                    onChange={(e) => setPalletStatus(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="empty">Empty</option>
                    <option value="partially_loaded">Partially Loaded</option>
                    <option value="full">Full</option>
                    <option value="reserved">Reserved</option>
                    <option value="maintenance">Maintenance</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Allocated Category</label>
                  <select
                    value={palletCategory}
                    onChange={(e) => setPalletCategory(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Mobiles">Mobiles</option>
                    <option value="Televisions">Televisions</option>
                    <option value="Air Conditioners">Air Conditioners</option>
                    <option value="Refrigerators">Refrigerators</option>
                    <option value="Laptops">Laptops</option>
                    <option value="Accessories">Accessories</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Notes</label>
                <input
                  type="text"
                  value={palletNotes}
                  onChange={(e) => setPalletNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowPalletModal(false)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg cursor-pointer"
                >
                  Save Pallet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: ADD / EDIT B2B DEALER */}
      {/* =================================================================== */}
      {showDealerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden text-xs">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold">{editingDealer ? 'Edit B2B Dealer' : 'Register B2B Dealer'}</h3>
              <button onClick={() => setShowDealerModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDealer} className="p-5 space-y-3">
              {dealerModalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span className="flex-1">{dealerModalError}</span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Dealer Code *</label>
                  <input
                    type="text"
                    value={dealerCode}
                    onChange={(e) => setDealerCode(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">City *</label>
                  <input
                    type="text"
                    value={dealerCity}
                    onChange={(e) => setDealerCity(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Company / Distributor Name *</label>
                <input
                  type="text"
                  value={dealerName}
                  onChange={(e) => setDealerName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Short Brand Name *</label>
                <input
                  type="text"
                  value={dealerShortName}
                  onChange={(e) => setDealerShortName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">GSTIN *</label>
                  <input
                    type="text"
                    value={dealerGstin}
                    onChange={(e) => setDealerGstin(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Credit Terms (Days) *</label>
                  <input
                    type="number"
                    value={dealerTerms}
                    onChange={(e) => setDealerTerms(parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Contact Person *</label>
                  <input
                    type="text"
                    value={dealerContact}
                    onChange={(e) => setDealerContact(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Contact Phone *</label>
                  <input
                    type="tel"
                    value={dealerPhone}
                    onChange={(e) => setDealerPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowDealerModal(false)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  Save Dealer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: CREATE PURCHASE ORDER */}
      {/* =================================================================== */}
      {showCreatePoModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 my-8 overflow-hidden text-xs">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold">Raise Purchase Order (PO)</h3>
              <button onClick={() => setShowCreatePoModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePoSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Stream *</label>
                  <select
                    value={newPoType}
                    disabled={isMotherHubRole || isB2bDealerRole}
                    onChange={(e) => {
                      const type = e.target.value as SupplyChainPOType;
                      setNewPoType(type);
                      setNewPoSourceId(type === 'mother_hub' ? motherHubs[0]?.id || '' : b2bDealers[0]?.id || '');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                  >
                    <option value="mother_hub">HubOS (Assigned Store Supply)</option>
                    <option value="b2b_dealer">B2B Dealer (Direct Brand Procurement)</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Origin Source *</label>
                  <select
                    value={newPoSourceId}
                    disabled={isMotherHubRole || isB2bDealerRole}
                    onChange={(e) => setNewPoSourceId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                  >
                    {newPoType === 'mother_hub'
                      ? (isStoreRole ? scopedMotherHubs : motherHubs).map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.shortName}
                          </option>
                        ))
                      : b2bDealers.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.shortName}
                          </option>
                        ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    {isMotherHubRole ? 'Assigned Store Destination *' : 'Destination *'}
                  </label>
                  <select
                    value={newPoDestId}
                    disabled={isStoreRole}
                    onChange={(e) => setNewPoDestId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                  >
                    {(isMotherHubRole && myMotherHub?.serviceableOutlets?.length
                      ? outlets.filter((o) => myMotherHub.serviceableOutlets.includes(o.id))
                      : outlets
                    ).map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Required Date *</label>
                  <input
                    type="date"
                    value={newPoReqDate}
                    onChange={(e) => setNewPoReqDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    required
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Priority *</label>
                  <select
                    value={newPoPriority}
                    onChange={(e) => setNewPoPriority(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="standard">Standard</option>
                    <option value="urgent">Urgent</option>
                    <option value="bulk">Bulk</option>
                  </select>
                </div>
              </div>

              {/* Items Table */}
              <div className="space-y-2 border-t border-slate-200 pt-3">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-slate-800">Line Items</span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = products[newPoItems.length % products.length] || products[0];
                      setNewPoItems([
                        ...newPoItems,
                        {
                          productId: next.id,
                          orderedQuantity: 5,
                          unitCost: Math.round((next.regularPrice || next.mrp) * 0.82),
                          gstRate: 18,
                        },
                      ]);
                    }}
                    className="text-xs font-bold text-indigo-600 hover:text-indigo-800"
                  >
                    + Add Item
                  </button>
                </div>

                {newPoItems.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 bg-slate-50 p-2.5 rounded-lg items-center">
                    <div className="col-span-6">
                      <select
                        value={item.productId}
                        onChange={(e) => {
                          const prod = products.find((p) => p.id === e.target.value);
                          const updated = [...newPoItems];
                          updated[idx] = {
                            ...updated[idx],
                            productId: e.target.value,
                            unitCost: prod ? Math.round((prod.regularPrice || prod.mrp) * 0.82) : updated[idx].unitCost,
                          };
                          setNewPoItems(updated);
                        }}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-span-2">
                      <input
                        type="number"
                        min={1}
                        value={item.orderedQuantity}
                        onChange={(e) => {
                          const updated = [...newPoItems];
                          updated[idx].orderedQuantity = Math.max(1, parseInt(e.target.value) || 1);
                          setNewPoItems(updated);
                        }}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white text-center font-bold"
                      />
                    </div>

                    <div className="col-span-3 text-right font-extrabold text-slate-900">
                      ₹{Math.round(item.unitCost * item.orderedQuantity * 1.18).toLocaleString('en-IN')}
                    </div>

                    <div className="col-span-1 text-right">
                      {newPoItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setNewPoItems(newPoItems.filter((_, i) => i !== idx))}
                          className="text-rose-500 hover:text-rose-700"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Notes</label>
                <input
                  type="text"
                  value={newPoNotes}
                  onChange={(e) => setNewPoNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCreatePoModal(false)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg cursor-pointer"
                >
                  Submit PO
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: SINGLE SETTLEMENT */}
      {/* =================================================================== */}
      {selectedPoForSettlement && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden text-xs">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold">Release Payment for {selectedPoForSettlement.id}</h3>
              <button onClick={() => setSelectedPoForSettlement(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const payable = selectedPoForSettlement.grnDetails?.verifiedPayableAmount || selectedPoForSettlement.grandTotal;
                const res = settleSupplyChainPO(selectedPoForSettlement.id, {
                  paymentMode: batchSettleMode,
                  transactionRef: batchSettleUtr,
                  payerAccount: batchSettleAccount,
                  paidAmount: payable,
                  settledBy: currentUser.name,
                });
                triggerNotice(res.message);
                setSelectedPoForSettlement(null);
              }}
              className="p-5 space-y-3.5"
            >
              <div className="p-3 bg-slate-50 rounded-lg">
                <span className="text-slate-400 block text-[10px]">Verified Payable Amount</span>
                <span className="text-base font-extrabold text-slate-900">
                  ₹{(
                    selectedPoForSettlement.grnDetails?.verifiedPayableAmount || selectedPoForSettlement.grandTotal
                  ).toLocaleString('en-IN')}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">Payee: {selectedPoForSettlement.sourceName}</span>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Payment Method *</label>
                <select
                  value={batchSettleMode}
                  onChange={(e) => setBatchSettleMode(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="rtgs_neft">RTGS / NEFT Direct Bank Transfer</option>
                  <option value="internal_ledger">Internal Branch Ledger Settlement</option>
                  <option value="bank_transfer">Corporate NetBanking</option>
                  <option value="cheque">Cheque / Demand Draft</option>
                  <option value="upi">Corporate Instant UPI</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Transaction Ref (UTR) *</label>
                <input
                  type="text"
                  value={batchSettleUtr}
                  onChange={(e) => setBatchSettleUtr(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setSelectedPoForSettlement(null)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg cursor-pointer"
                >
                  Settle PO
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: PACK PO */}
      {/* =================================================================== */}
      {selectedPoForPacking && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden text-xs">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold">Pack PO: {selectedPoForPacking.id}</h3>
              <button onClick={() => setSelectedPoForPacking(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = packSupplyChainPO(selectedPoForPacking.id, {
                  boxCount: 2,
                  boxType: 'Heavy Duty Master Carton',
                  grossWeightKg: 28,
                  securitySealNo: `SEAL-${Math.floor(1000 + Math.random() * 9000)}`,
                  packerName: currentUser.name,
                  packedAt: new Date().toISOString(),
                });
                triggerNotice(res.message);
                setSelectedPoForPacking(null);
              }}
              className="p-5 space-y-4"
            >
              <p className="text-slate-600">
                Verify line items and prepare cartons for dispatch to {selectedPoForPacking.destinationName}.
              </p>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setSelectedPoForPacking(null)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg cursor-pointer"
                >
                  Confirm Packing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: DISPATCH PO */}
      {/* =================================================================== */}
      {selectedPoForDispatch && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden text-xs">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold">Dispatch PO: {selectedPoForDispatch.id}</h3>
              <button onClick={() => setSelectedPoForDispatch(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = dispatchSupplyChainPO(selectedPoForDispatch.id, {
                  vehicleNo: 'UP-32-JE-4921',
                  driverName: 'Ramesh Chandra',
                  driverPhone: '+91 94150 99882',
                  carrierName: 'Javed Dedicated Fleet',
                  awbOrEwbNo: `EWB-${Math.floor(100000 + Math.random() * 900000)}`,
                  outwardChallanNo: `CHL-${Math.floor(1000 + Math.random() * 9000)}`,
                  dispatchedAt: new Date().toISOString(),
                  dispatchedBy: currentUser.name,
                  expectedArrivalDate: new Date(Date.now() + 86400000).toISOString(),
                });
                triggerNotice(res.message);
                setSelectedPoForDispatch(null);
              }}
              className="p-5 space-y-4"
            >
              <p className="text-slate-600">
                Confirm vehicle assignment and generate outward gate pass to {selectedPoForDispatch.destinationName}.
              </p>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setSelectedPoForDispatch(null)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg cursor-pointer"
                >
                  Confirm Dispatch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: RECEIVE PO & ISSUE GRN */}
      {/* =================================================================== */}
      {selectedPoForReceiving && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden text-xs">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold">Receive PO: {selectedPoForReceiving.id}</h3>
              <button onClick={() => setSelectedPoForReceiving(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const grnNumber = `GRN-2026-${Math.floor(1000 + Math.random() * 9000)}`;
                const res = receiveSupplyChainPO(selectedPoForReceiving.id, {
                  grnNumber,
                  receivedAt: new Date().toISOString(),
                  receivedBy: currentUser.name,
                  dockNumber: 'Bay 1 Receiving Dock',
                  totalUnitsOrdered: selectedPoForReceiving.totalQuantity,
                  totalUnitsReceived: selectedPoForReceiving.totalQuantity,
                  totalUnitsAccepted: selectedPoForReceiving.totalQuantity,
                  totalUnitsDamaged: 0,
                  verifiedPayableAmount: selectedPoForReceiving.grandTotal,
                  inspectorNotes: '100% cartons inspected and barcode cataloged.',
                });
                triggerNotice(res.message);
                setSelectedPoForReceiving(null);
              }}
              className="p-5 space-y-4"
            >
              <div className="p-3 bg-slate-50 rounded-lg space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Units to Receive:</span>
                  <span className="font-bold text-slate-900">{selectedPoForReceiving.totalQuantity} units</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Payable Amount:</span>
                  <span className="font-bold text-slate-900">₹{selectedPoForReceiving.grandTotal.toLocaleString('en-IN')}</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setSelectedPoForReceiving(null)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white font-bold rounded-lg cursor-pointer"
                >
                  Issue GRN & Update Inventory
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: PRINT VOUCHER / DOCUMENT */}
      {/* =================================================================== */}
      {showPrintVoucherModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 my-8 overflow-hidden text-xs">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between print:hidden">
              <h3 className="font-bold">Supply Chain Voucher: {showPrintVoucherModal.id}</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-2.5 py-1 bg-indigo-600 text-white rounded font-bold text-xs"
                >
                  Print PDF
                </button>
                <button onClick={() => setShowPrintVoucherModal(null)} className="text-slate-400 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-4 text-slate-900">
              <div className="border-b border-slate-200 pb-3 flex justify-between items-start">
                <div>
                  <h4 className="font-bold text-sm">JAVED ELECTRONICS PRIVATE LIMITED</h4>
                  <p className="text-[11px] text-slate-500">Central Distribution & Supply Chain</p>
                </div>
                <div className="text-right font-mono font-bold">
                  {showPrintVoucherModal.settlementDetails?.settlementVoucherNo || showPrintVoucherModal.id}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-400 text-[10px] block font-bold uppercase">From (Supplier)</span>
                  <span className="font-bold block mt-0.5">{showPrintVoucherModal.sourceName}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] block font-bold uppercase">To (Consignee)</span>
                  <span className="font-bold block mt-0.5">{showPrintVoucherModal.destinationName}</span>
                </div>
              </div>

              <table className="w-full text-left text-xs border border-slate-200 rounded">
                <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-2">Item</th>
                    <th className="p-2 text-center">Qty</th>
                    <th className="p-2 text-right">Unit Rate</th>
                    <th className="p-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {showPrintVoucherModal.items.map((it) => (
                    <tr key={it.id}>
                      <td className="p-2 font-medium">{it.productName}</td>
                      <td className="p-2 text-center">{it.orderedQuantity}</td>
                      <td className="p-2 text-right">₹{it.unitCost.toLocaleString('en-IN')}</td>
                      <td className="p-2 text-right font-bold">₹{it.totalAmount.toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex justify-end text-xs font-bold pt-2 border-t border-slate-200">
                <span>Grand Total: ₹{showPrintVoucherModal.grandTotal.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: VIEW PO DETAILS */}
      {/* =================================================================== */}
      {selectedPoForDetails && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden text-xs">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold">Purchase Order: {selectedPoForDetails.id}</h3>
              <button onClick={() => setSelectedPoForDetails(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-lg">
                <div>
                  <span className="text-slate-400 text-[10px] block">Source:</span>
                  <span className="font-bold">{selectedPoForDetails.sourceName}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] block">Destination:</span>
                  <span className="font-bold">{selectedPoForDetails.destinationName}</span>
                </div>
              </div>

              <div className="space-y-1">
                <span className="font-bold text-slate-700 block">Items:</span>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {selectedPoForDetails.items.map((i) => (
                    <div key={i.id} className="p-2.5 flex justify-between">
                      <div>
                        <span className="font-medium block">{i.productName}</span>
                        <span className="font-mono text-[10px] text-slate-400">{i.sku}</span>
                      </div>
                      <span className="font-bold">
                        {i.orderedQuantity} &times; ₹{i.unitCost.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setSelectedPoForDetails(null)}
                  className="px-4 py-2 bg-slate-900 text-white rounded-lg font-bold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* =================================================================== */}
      {/* MODAL: CREATE MOTHER HUB PACKER */}
      {/* =================================================================== */}
      {showCreateHubPackerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden text-xs my-auto">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-emerald-400" />
                <h3 className="font-bold">Create Mother Hub Packer</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCreateHubPackerModal(false);
                  setHubPackerSuccess(null);
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5">
              {hubPackerSuccess ? (
                <div className="py-4 text-center space-y-4">
                  <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-base font-bold text-slate-900">Congratulations!</h4>
                    <p className="text-xs text-slate-600">
                      Mother Hub Packer <strong className="text-slate-900">{hubPackerSuccess.packerName}</strong> is now active for{' '}
                      <strong className="text-slate-900">{hubPackerSuccess.hubName}</strong>.
                    </p>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-left">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Mother Hub</span>
                      <span className="font-bold text-slate-900">{hubPackerSuccess.hubName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">6-Digit Login OTP</span>
                      <span className="font-mono font-extrabold text-emerald-700 text-sm tracking-widest">
                        {hubPackerSuccess.initialOtp}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateHubPackerModal(false);
                      setHubPackerSuccess(null);
                    }}
                    className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                  >
                    Close Tab
                  </button>
                </div>
              ) : (
                <form onSubmit={handleCreateHubPackerSubmit} className="space-y-3.5">
                  {hubPackerModalError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span className="flex-1">{hubPackerModalError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Packer Full Name *</label>
                      <input
                        type="text"
                        required
                        value={hubPackerName}
                        onChange={(e) => setHubPackerName(e.target.value)}
                        placeholder="e.g. Rajesh Verma"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Mobile Number *</label>
                      <div className="relative">
                        <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="tel"
                          required
                          value={hubPackerMobile}
                          onChange={(e) => setHubPackerMobile(e.target.value)}
                          placeholder="+91 98XXXXXXXX"
                          className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg bg-slate-50 focus:bg-white font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">HubOS Location *</label>
                    {isMotherHubRole && myMotherHub ? (
                      <div className="px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 font-semibold text-slate-800">
                        {myMotherHub.shortName} ({myMotherHub.code} · {myMotherHub.city})
                      </div>
                    ) : (
                      <select
                        value={hubPackerTargetHubId}
                        onChange={(e) => setHubPackerTargetHubId(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        {motherHubs.map((hub) => (
                          <option key={hub.id} value={hub.id}>
                            {hub.shortName} ({hub.code} · {hub.city})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Aadhaar Number *</label>
                      <input
                        type="text"
                        required
                        value={hubPackerAadhar}
                        onChange={(e) => setHubPackerAadhar(e.target.value)}
                        placeholder="12-digit Aadhaar"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 focus:bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">PAN Number *</label>
                      <input
                        type="text"
                        required
                        value={hubPackerPan}
                        onChange={(e) => setHubPackerPan(e.target.value.toUpperCase())}
                        placeholder="ABCDE1234F"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 focus:bg-white font-mono"
                      />
                    </div>
                  </div>

                  {/* Document Uploads (Optional / KYC attachments) */}
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <label className="border border-dashed border-slate-300 hover:border-emerald-500 rounded-lg p-2 text-center cursor-pointer bg-slate-50">
                      <Upload className="w-3.5 h-3.5 mx-auto text-slate-500 mb-1" />
                      <span className="block text-[10px] font-semibold text-slate-700">
                        {hubPackerAadharFrontUrl ? 'Aadhaar Front ✓' : 'Aadhaar Front'}
                      </span>
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={(e) => handleHubPackerDocUpload(e.target.files?.[0], 'aadhar_front')}
                      />
                    </label>
                    <label className="border border-dashed border-slate-300 hover:border-emerald-500 rounded-lg p-2 text-center cursor-pointer bg-slate-50">
                      <Upload className="w-3.5 h-3.5 mx-auto text-slate-500 mb-1" />
                      <span className="block text-[10px] font-semibold text-slate-700">
                        {hubPackerAadharBackUrl ? 'Aadhaar Back ✓' : 'Aadhaar Back'}
                      </span>
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={(e) => handleHubPackerDocUpload(e.target.files?.[0], 'aadhar_back')}
                      />
                    </label>
                    <label className="border border-dashed border-slate-300 hover:border-emerald-500 rounded-lg p-2 text-center cursor-pointer bg-slate-50">
                      <FileText className="w-3.5 h-3.5 mx-auto text-slate-500 mb-1" />
                      <span className="block text-[10px] font-semibold text-slate-700">
                        {hubPackerPanUrl ? 'PAN Card ✓' : 'PAN Card'}
                      </span>
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={(e) => handleHubPackerDocUpload(e.target.files?.[0], 'pan')}
                      />
                    </label>
                  </div>

                  <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setShowCreateHubPackerModal(false)}
                      className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1.5"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Create HubOS Packer</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: CREATE FBA INBOUND REQUEST TO HUBOS */}
      {/* =================================================================== */}
      {showCreateFbaModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden text-xs">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold">Create FBA Inbound Request to HubOS</h3>
              <button
                type="button"
                onClick={() => setShowCreateFbaModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = createFbaInboundRequest({
                  sourceOutletId: fbaSourceOutletId,
                  targetHubId: fbaTargetHubId,
                  items: fbaDraftItems,
                  notes: fbaNotes,
                  createdBy: currentUser.name,
                });
                triggerNotice(res.message);
                if (res.success) {
                  setShowCreateFbaModal(false);
                  setFbaNotes('');
                }
              }}
              className="p-5 space-y-3.5 max-h-[82vh] overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Source Seller / Partner Store *</label>
                  {isStoreRole && isVendorOrNonCocoStore ? (
                    <div className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 text-slate-800 font-semibold">
                      {myStoreOutlet?.name || currentUser.name} (
                      {myStoreOutlet?.ownershipModel === 'marketplace_seller' || currentRole === 'vendor'
                        ? 'Seller'
                        : myStoreOutlet?.ownershipModel}
                      )
                    </div>
                  ) : (
                    <select
                      value={fbaSourceOutletId}
                      onChange={(e) => setFbaSourceOutletId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      required
                    >
                      {nonCocoOutlets.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name} ({o.ownershipModel === 'marketplace_seller' ? 'Seller' : o.ownershipModel})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Select HubOS Facility *</label>
                  <select
                    value={fbaTargetHubId}
                    onChange={(e) => setFbaTargetHubId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    required
                  >
                    {sortedHubsForSeller.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.shortName} ({h.district || h.city}{h.state ? `, ${h.state}` : ''})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2 border border-slate-200 rounded-xl p-3 bg-slate-50">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Inventory Items for HubOS</span>
                  <button
                    type="button"
                    onClick={() =>
                      setFbaDraftItems((prev) => [
                        ...prev,
                        { productId: products[0]?.id || '', expectedQty: 2 },
                      ])
                    }
                    className="text-indigo-700 hover:underline font-bold cursor-pointer"
                  >
                    + Add Product
                  </button>
                </div>
                {fbaDraftItems.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={row.productId}
                      onChange={(e) =>
                        setFbaDraftItems((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, productId: e.target.value } : it))
                        )
                      }
                      className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sku})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={row.expectedQty}
                      onChange={(e) =>
                        setFbaDraftItems((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, expectedQty: Math.max(1, Number(e.target.value) || 1) } : it
                          )
                        )
                      }
                      className="w-20 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-center"
                    />
                    {fbaDraftItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setFbaDraftItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Dispatch Notes (Optional)</label>
                <input
                  type="text"
                  value={fbaNotes}
                  onChange={(e) => setFbaNotes(e.target.value)}
                  placeholder="e.g. Sealed FBA inward carton sent via HubOS shuttle"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCreateFbaModal(false)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg cursor-pointer"
                >
                  Generate FBA Request ID
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BOTTOM HUBOS QUICK NAVIGATION BAR (STRICTLY INSIDE MOTHER HUB PORTAL) */}
      {isMotherHubRole && (
        <div className="bg-white border border-slate-200/90 rounded-2xl px-2 py-2 shadow-xs flex items-center justify-around gap-1">
          {[
            { id: 'dashboard' as const, label: 'Home', icon: <Home className="w-4 h-4" /> },
            { id: 'all_pos' as const, label: 'POs', icon: <ShoppingCart className="w-4 h-4" /> },
            { id: 'fba_inbound' as const, label: 'Inbound', icon: <Truck className="w-4 h-4" /> },
            { id: 'tot_picklists' as const, label: 'Picklists', icon: <ClipboardList className="w-4 h-4" /> },
            { id: 'pallets' as const, label: 'Pallets', icon: <Layers className="w-4 h-4" /> },
            { id: 'mother_hubs' as const, label: 'Stores', icon: <Store className="w-4 h-4" /> },
          ].map((navItem) => {
            const isActive = activeTab === navItem.id;
            return (
              <button
                key={navItem.id}
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  setActiveTab(navItem.id);
                }}
                className={`flex-1 py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-pointer transition ${
                  isActive
                    ? 'text-[#6D28D9] font-extrabold bg-purple-50/70'
                    : 'text-slate-500 hover:text-slate-900 font-semibold'
                }`}
              >
                {navItem.icon}
                <span className="truncate">{navItem.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setShowMoreMenu((prev) => !prev)}
            className={`flex-1 py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-pointer transition ${
              showMoreMenu || ['settlements', 'user_logins', 'hub_packers'].includes(activeTab)
                ? 'text-[#6D28D9] font-extrabold bg-purple-50/70'
                : 'text-slate-500 hover:text-slate-900 font-semibold'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span>More</span>
          </button>
        </div>
      )}
    </div>
  );
};
