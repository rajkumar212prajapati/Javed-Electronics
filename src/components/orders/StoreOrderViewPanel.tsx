import React, { useMemo, useState, useEffect } from 'react';
import {
  Eye,
  Search,
  Store,
  Filter,
  RotateCcw,
  X,
  Lock,
  User,
  Phone,
  Mail,
  MapPin,
  Package,
  Truck,
  Clock,
  Calendar,
  Boxes,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  ShieldCheck,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { Order, OrderStatus } from '../../types';
import { formatINR } from '../../utils/currency';
import { cleanCustomerName } from '../../utils/cleaners';

const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pending',
  awaiting_whatsapp_confirmation: 'Awaiting WhatsApp',
  payment_verifying: 'Payment Verifying',
  in_progress: 'In Progress',
  confirmed: 'Confirmed',
  payment_pending: 'Payment Pending',
  paid: 'Paid',
  processing: 'Processing',
  packed: 'Packed',
  ready_for_pickup: 'Ready for Pickup',
  assigned_to_delivery: 'Assigned to Rider',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancellation_requested: 'Cancellation Requested',
  partially_cancelled: 'Partially Cancelled',
  cancelled: 'Cancelled',
  return_requested: 'Return Requested',
  returned: 'Returned',
  refund_pending: 'Refund Pending',
  refunded: 'Refunded',
  delivery_failed: 'Delivery Failed',
};

const ALL_STATUS_OPTIONS: OrderStatus[] = [
  'pending',
  'awaiting_whatsapp_confirmation',
  'payment_verifying',
  'payment_pending',
  'confirmed',
  'paid',
  'in_progress',
  'processing',
  'packed',
  'ready_for_pickup',
  'assigned_to_delivery',
  'out_for_delivery',
  'delivered',
  'delivery_failed',
  'cancellation_requested',
  'partially_cancelled',
  'cancelled',
  'return_requested',
  'returned',
  'refund_pending',
  'refunded',
];

const getStatusBadgeClasses = (status: OrderStatus): string => {
  switch (status) {
    case 'delivered':
    case 'paid':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'out_for_delivery':
    case 'assigned_to_delivery':
    case 'ready_for_pickup':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'packed':
    case 'processing':
    case 'in_progress':
    case 'confirmed':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'pending':
    case 'payment_pending':
    case 'payment_verifying':
    case 'awaiting_whatsapp_confirmation':
    case 'cancellation_requested':
    case 'return_requested':
    case 'refund_pending':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'cancelled':
    case 'partially_cancelled':
    case 'delivery_failed':
    case 'returned':
    case 'refunded':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
};

const formatDateTime = (iso?: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
};

const formatStatusLabel = (status?: string): string => {
  if (!status) return 'Unknown';
  return STATUS_LABELS[status as OrderStatus] || status.replace(/_/g, ' ');
};

const normalizePhone = (value?: string): string => (value || '').replace(/\D/g, '').slice(-10);

type DatePreset = 'all' | 'today' | '7d' | '30d' | 'custom';

const PAGE_SIZE = 25;

export const StoreOrderViewPanel: React.FC = () => {
  const { orders, outlets, wmsStaff, ridersList, currentUser, accounts, activeOutlet } = useStore();

  const isSuperAdmin = currentUser?.role === 'super_admin';

  // Determine which outlets this logged-in user can select
  const accessibleOutlets = useMemo(() => {
    const allOutlets = Array.isArray(outlets) ? outlets : [];
    if (isSuperAdmin) return allOutlets;

    const userEmail = (currentUser?.email || '').trim().toLowerCase();
    const userPhone = normalizePhone(currentUser?.phone);
    const matchingAccount = (Array.isArray(accounts) ? accounts : []).find(
      (a) => a.id === currentUser?.id || (userEmail && (a.email || '').trim().toLowerCase() === userEmail)
    );

    const matchedIds = new Set<string>();
    if (currentUser?.storeId) matchedIds.add(currentUser.storeId);
    if (matchingAccount?.outletId) matchedIds.add(matchingAccount.outletId);

    for (const outlet of allOutlets) {
      if (userEmail && (outlet.ownerEmail || '').trim().toLowerCase() === userEmail) {
        matchedIds.add(outlet.id);
      }
      if (userPhone && userPhone.length >= 10) {
        if (
          normalizePhone(outlet.ownerPhone) === userPhone ||
          normalizePhone(outlet.managerPhone) === userPhone
        ) {
          matchedIds.add(outlet.id);
        }
      }
    }

    const filtered = allOutlets.filter((o) => matchedIds.has(o.id));
    if (filtered.length > 0) return filtered;
    if (activeOutlet) return [activeOutlet];
    return allOutlets.slice(0, 1);
  }, [outlets, isSuperAdmin, currentUser, accounts, activeOutlet]);

  const defaultStoreSelection = isSuperAdmin
    ? 'all'
    : accessibleOutlets.length === 1
      ? accessibleOutlets[0].id
      : 'all';

  const [selectedStoreId, setSelectedStoreId] = useState<string>(defaultStoreSelection);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [paymentModeFilter, setPaymentModeFilter] = useState<string>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>('all');
  const [deliveryTypeFilter, setDeliveryTypeFilter] = useState<string>('all');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [viewingOrderId, setViewingOrderId] = useState<string | null>(null);

  // Ensure selectedStoreId stays valid when role/outlets change
  useEffect(() => {
    if (isSuperAdmin) {
      if (selectedStoreId !== 'all' && !accessibleOutlets.some((o) => o.id === selectedStoreId)) {
        setSelectedStoreId('all');
      }
      return;
    }
    if (accessibleOutlets.length === 1) {
      if (selectedStoreId !== accessibleOutlets[0].id) {
        setSelectedStoreId(accessibleOutlets[0].id);
      }
    } else if (
      selectedStoreId !== 'all' &&
      !accessibleOutlets.some((o) => o.id === selectedStoreId)
    ) {
      setSelectedStoreId('all');
    }
  }, [isSuperAdmin, accessibleOutlets, selectedStoreId]);

  // Reset pagination whenever filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    selectedStoreId,
    searchQuery,
    statusFilter,
    paymentModeFilter,
    paymentStatusFilter,
    deliveryTypeFilter,
    datePreset,
    dateFrom,
    dateTo,
  ]);

  // Lookup maps for picker/packer, rider, and outlet names
  const outletMap = useMemo(() => {
    const map = new Map<string, (typeof outlets)[number]>();
    (Array.isArray(outlets) ? outlets : []).forEach((o) => map.set(o.id, o));
    return map;
  }, [outlets]);

  const pickerMap = useMemo(() => {
    const map = new Map<string, (typeof wmsStaff)[number]>();
    (Array.isArray(wmsStaff) ? wmsStaff : []).forEach((s) => map.set(s.id, s));
    return map;
  }, [wmsStaff]);

  const riderMap = useMemo(() => {
    const map = new Map<string, (typeof ridersList)[number]>();
    (Array.isArray(ridersList) ? ridersList : []).forEach((r) => map.set(r.id, r));
    return map;
  }, [ridersList]);

  const accessibleOutletIds = useMemo(
    () => new Set(accessibleOutlets.map((o) => o.id)),
    [accessibleOutlets]
  );

  const getOrderStoreId = (order: Order): string =>
    order.outletId || order.dispatchDetails?.outletId || 'out_hazratganj';

  const getPickerInfo = (order: Order) => {
    const matched = order.assignedPackerId ? pickerMap.get(order.assignedPackerId) : undefined;
    const name = matched?.name || order.assignedPackerName || '';
    return {
      name: name || 'Not Assigned',
      isAssigned: Boolean(name),
      id: order.assignedPackerId || matched?.id,
      employeeCode: matched?.employeeCode,
      role: matched?.role,
      phone: matched?.phone,
    };
  };

  const getRiderInfo = (order: Order) => {
    const riderId = order.assignedDeliveryStaffId || order.dispatchDetails?.riderId;
    const matched = riderId ? riderMap.get(riderId) : undefined;
    const isExpress = order.dispatchDetails?.fulfillmentType === 'express_partner';
    const name =
      matched?.name ||
      order.deliveryStaffName ||
      order.dispatchDetails?.riderName ||
      (isExpress && order.dispatchDetails?.carrier ? `${order.dispatchDetails.carrier} Express` : '');
    return {
      name: name || 'Not Assigned',
      isAssigned: Boolean(name),
      id: riderId || matched?.id,
      phone: matched?.phone || order.dispatchDetails?.riderPhone,
      vehicleNo: matched?.vehicleNo || order.dispatchDetails?.riderVehicleNo,
      isExpress,
      carrier: order.dispatchDetails?.carrier,
      awbNumber: order.dispatchDetails?.awbNumber,
      serviceType: order.dispatchDetails?.serviceType,
    };
  };

  const getLatestStatusEntry = (order: Order) => {
    const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
    if (history.length === 0) {
      return {
        status: order.orderStatus,
        timestamp: order.createdAt,
        updatedBy: 'System',
        note: 'Order placed',
      };
    }
    return [...history].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
  };

  // Filtered orders
  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    const list = (Array.isArray(orders) ? orders : []).filter((order) => {
      const orderStoreId = getOrderStoreId(order);
      const itemOutletIds = (order.items || [])
        .map((i) => i.fulfilledByOutletId)
        .filter((id): id is string => Boolean(id));

      // Role-level store access scoping
      if (!isSuperAdmin) {
        const belongsToAccessibleStore =
          accessibleOutletIds.has(orderStoreId) ||
          itemOutletIds.some((id) => accessibleOutletIds.has(id));
        if (!belongsToAccessibleStore) return false;
      }

      // Selected store dropdown filter (for Super Admin searching explicitly, keep store filter honored)
      if (selectedStoreId !== 'all') {
        const matchesSelected =
          orderStoreId === selectedStoreId || itemOutletIds.includes(selectedStoreId);
        if (!matchesSelected) return false;
      }

      // Status filter
      if (statusFilter !== 'all' && order.orderStatus !== statusFilter) return false;

      // Payment mode filter
      if (paymentModeFilter !== 'all') {
        const method = (order.paymentMethod || '').toLowerCase();
        if (paymentModeFilter === 'cod') {
          if (method !== 'cod' && !order.isPartialPrepaidCod) return false;
        } else if (paymentModeFilter === 'prepaid') {
          if (method === 'cod' && !order.isPartialPrepaidCod) return false;
        } else if (paymentModeFilter === 'upi') {
          if (!method.includes('upi')) return false;
        } else if (paymentModeFilter === 'online_gateway') {
          if (!['online_razorpay', 'razorpay', 'phonepe', 'paytm', 'cashfree', 'stripe'].includes(method)) return false;
        } else if (method !== paymentModeFilter) {
          return false;
        }
      }

      // Payment status filter
      if (paymentStatusFilter !== 'all' && order.paymentStatus !== paymentStatusFilter) {
        return false;
      }

      // Delivery type filter
      if (deliveryTypeFilter !== 'all' && order.deliveryType !== deliveryTypeFilter) {
        return false;
      }

      // Date filter
      const orderTime = new Date(order.createdAt).getTime();
      if (!Number.isNaN(orderTime)) {
        if (datePreset === 'today' && orderTime < startOfToday) return false;
        if (datePreset === '7d' && orderTime < startOfToday - 6 * 24 * 60 * 60 * 1000) return false;
        if (datePreset === '30d' && orderTime < startOfToday - 29 * 24 * 60 * 60 * 1000) return false;
        if (datePreset === 'custom') {
          if (dateFrom) {
            const fromTime = new Date(`${dateFrom}T00:00:00`).getTime();
            if (!Number.isNaN(fromTime) && orderTime < fromTime) return false;
          }
          if (dateTo) {
            const toTime = new Date(`${dateTo}T23:59:59.999`).getTime();
            if (!Number.isNaN(toTime) && orderTime > toTime) return false;
          }
        }
      }

      // Universal search across Order ID, Customer, Product/SKU, Picker, Rider, Status, Updater
      if (q) {
        const pickerName = getPickerInfo(order).name.toLowerCase();
        const riderName = getRiderInfo(order).name.toLowerCase();
        const statusLabel = formatStatusLabel(order.orderStatus).toLowerCase();
        const storeName = (outletMap.get(orderStoreId)?.name || order.outletName || '').toLowerCase();
        const itemsText = (order.items || [])
          .map((i) => `${i.productName || ''} ${i.sku || ''} ${i.brand || ''} ${i.variant || ''}`)
          .join(' ')
          .toLowerCase();
        const updaterNames = (order.statusHistory || [])
          .map((h) => h.updatedBy || '')
          .join(' ')
          .toLowerCase();

        const matchesSearch =
          (order.id || '').toLowerCase().includes(q) ||
          (order.invoiceNumber || '').toLowerCase().includes(q) ||
          (order.customer?.name || '').toLowerCase().includes(q) ||
          (order.customer?.phone || '').toLowerCase().includes(q) ||
          (order.customer?.email || '').toLowerCase().includes(q) ||
          (order.customer?.pincode || '').toLowerCase().includes(q) ||
          (order.orderStatus || '').toLowerCase().includes(q) ||
          statusLabel.includes(q) ||
          pickerName.includes(q) ||
          riderName.includes(q) ||
          storeName.includes(q) ||
          itemsText.includes(q) ||
          updaterNames.includes(q);

        if (!matchesSearch) return false;
      }

      return true;
    });

    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [
    orders,
    isSuperAdmin,
    accessibleOutletIds,
    selectedStoreId,
    statusFilter,
    paymentModeFilter,
    paymentStatusFilter,
    deliveryTypeFilter,
    datePreset,
    dateFrom,
    dateTo,
    searchQuery,
    outletMap,
    pickerMap,
    riderMap,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedOrders = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredOrders.slice(start, start + PAGE_SIZE);
  }, [filteredOrders, safePage]);

  const viewingOrder = useMemo(() => {
    if (!viewingOrderId) return null;
    return (Array.isArray(orders) ? orders : []).find((o) => o.id === viewingOrderId) || null;
  }, [orders, viewingOrderId]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    statusFilter !== 'all' ||
    paymentModeFilter !== 'all' ||
    paymentStatusFilter !== 'all' ||
    deliveryTypeFilter !== 'all' ||
    datePreset !== 'all' ||
    (isSuperAdmin && selectedStoreId !== 'all') ||
    (!isSuperAdmin && accessibleOutlets.length > 1 && selectedStoreId !== 'all');

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setPaymentModeFilter('all');
    setPaymentStatusFilter('all');
    setDeliveryTypeFilter('all');
    setDatePreset('all');
    setDateFrom('');
    setDateTo('');
    if (isSuperAdmin || accessibleOutlets.length > 1) {
      setSelectedStoreId('all');
    }
  };

  return (
    <div className="space-y-4">
      {/* Panel Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Order View Panel
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                <Lock className="w-3 h-3 text-slate-500" />
                Read-Only · No Actions Allowed
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Select a store, search any order, and apply filters to inspect full order details, product quantities, picker/rider assignments, and status update history.
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs text-slate-500">Matching Orders</div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900">
              {filteredOrders.length}
            </div>
          </div>
        </div>

        {/* Store Selector + Universal Search */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4">
            <label
              htmlFor="sovp-store-select"
              className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 uppercase tracking-wide mb-1"
            >
              <Store className="w-3.5 h-3.5 text-emerald-600" />
              Select Store
            </label>
            <select
              id="sovp-store-select"
              value={selectedStoreId}
              onChange={(e) => setSelectedStoreId(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
            >
              {isSuperAdmin && <option value="all">All Stores ({accessibleOutlets.length})</option>}
              {!isSuperAdmin && accessibleOutlets.length > 1 && (
                <option value="all">All My Stores ({accessibleOutlets.length})</option>
              )}
              {accessibleOutlets.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name} ({outlet.code})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-8">
            <label
              htmlFor="sovp-search"
              className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 uppercase tracking-wide mb-1"
            >
              <Search className="w-3.5 h-3.5 text-sky-600" />
              Search Order
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="sovp-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Order ID, customer name, phone, product, SKU, picker, rider, updater, or status..."
                className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Filters Row */}
        <div className="mt-3 pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 uppercase tracking-wide">
              <Filter className="w-3.5 h-3.5 text-slate-500" />
              Filters
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset Filters
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div>
              <label htmlFor="sovp-status" className="block text-[10px] font-semibold text-slate-500 mb-1">
                Order Status
              </label>
              <select
                id="sovp-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                <option value="all">All Statuses</option>
                {ALL_STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sovp-payment-mode" className="block text-[10px] font-semibold text-slate-500 mb-1">
                Payment Mode
              </label>
              <select
                id="sovp-payment-mode"
                value={paymentModeFilter}
                onChange={(e) => setPaymentModeFilter(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                <option value="all">All Payment Modes</option>
                <option value="cod">COD / Partial COD</option>
                <option value="prepaid">Prepaid (Non-COD)</option>
                <option value="upi">UPI / QR</option>
                <option value="online_gateway">Online Gateway (Razorpay/PhonePe/Paytm)</option>
                <option value="je_cash">JE Cash Wallet</option>
                <option value="store_pickup_pay">Pay at Store Pickup</option>
              </select>
            </div>

            <div>
              <label htmlFor="sovp-payment-status" className="block text-[10px] font-semibold text-slate-500 mb-1">
                Payment Status
              </label>
              <select
                id="sovp-payment-status"
                value={paymentStatusFilter}
                onChange={(e) => setPaymentStatusFilter(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                <option value="all">All Payment Statuses</option>
                <option value="paid">Paid</option>
                <option value="verified_paid">Verified Paid</option>
                <option value="pending">Pending</option>
                <option value="verifying">Verifying</option>
                <option value="failed">Failed</option>
                <option value="refunded">Refunded</option>
              </select>
            </div>

            <div>
              <label htmlFor="sovp-delivery-type" className="block text-[10px] font-semibold text-slate-500 mb-1">
                Delivery Type
              </label>
              <select
                id="sovp-delivery-type"
                value={deliveryTypeFilter}
                onChange={(e) => setDeliveryTypeFilter(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                <option value="all">All Delivery Types</option>
                <option value="delivery">Home Delivery</option>
                <option value="store_pickup">Store Pickup</option>
              </select>
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="sovp-date-preset" className="block text-[10px] font-semibold text-slate-500 mb-1">
                Date Range
              </label>
              <select
                id="sovp-date-preset"
                value={datePreset}
                onChange={(e) => setDatePreset(e.target.value as DatePreset)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                <option value="all">All Time</option>
                <option value="today">Today</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>
            {datePreset === 'custom' && (
              <>
                <div>
                  <label htmlFor="sovp-date-from" className="block text-[10px] font-semibold text-slate-500 mb-1">
                    From Date
                  </label>
                  <input
                    id="sovp-date-from"
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  />
                </div>
                <div>
                  <label htmlFor="sovp-date-to" className="block text-[10px] font-semibold text-slate-500 mb-1">
                    To Date
                  </label>
                  <input
                    id="sovp-date-to"
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Strictly 3-Column Order Table: Order ID | Status | View */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="py-3 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Order ID
                </th>
                <th className="py-3 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Status
                </th>
                <th className="py-3 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-600 text-right w-28">
                  View
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedOrders.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-12 px-4 text-center">
                    <Package className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <div className="text-sm font-semibold text-slate-700">No orders found</div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Try changing the selected store, search query, or filters.
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs sm:text-sm font-semibold text-slate-900 whitespace-nowrap">
                      {order.id}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusBadgeClasses(
                          order.orderStatus
                        )}`}
                      >
                        {formatStatusLabel(order.orderStatus)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setViewingOrderId(order.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {filteredOrders.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between gap-3 bg-slate-50/60">
            <div className="text-xs text-slate-600">
              Showing{' '}
              <span className="font-semibold text-slate-900">
                {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredOrders.length)}
              </span>{' '}
              of <span className="font-semibold text-slate-900">{filteredOrders.length}</span> orders
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <span className="text-xs font-medium text-slate-600 px-1">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Strictly Read-Only Order Detail Modal (ZERO Action Buttons) */}
      {viewingOrder && (() => {
        const orderStoreId = getOrderStoreId(viewingOrder);
        const storeOutlet = outletMap.get(orderStoreId);
        const picker = getPickerInfo(viewingOrder);
        const rider = getRiderInfo(viewingOrder);
        const latestStatus = getLatestStatusEntry(viewingOrder);
        const sortedHistory = [...(Array.isArray(viewingOrder.statusHistory) ? viewingOrder.statusHistory : [])].sort(
          (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sovp-modal-title"
          >
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
              {/* Modal Header */}
              <div className="px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 id="sovp-modal-title" className="text-base sm:text-lg font-bold font-mono text-slate-900">
                      {viewingOrder.id}
                    </h3>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusBadgeClasses(
                        viewingOrder.orderStatus
                      )}`}
                    >
                      {formatStatusLabel(viewingOrder.orderStatus)}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                      <Lock className="w-3 h-3" />
                      Read-Only View — No Actions Allowed
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      Ordered: <strong className="text-slate-800">{formatDateTime(viewingOrder.createdAt)}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Store className="w-3 h-3 text-slate-400" />
                      Store:{' '}
                      <strong className="text-slate-800">
                        {storeOutlet ? `${storeOutlet.name} (${storeOutlet.code})` : viewingOrder.outletName || orderStoreId}
                      </strong>
                    </span>
                    {viewingOrder.invoiceNumber && (
                      <span>
                        Invoice: <strong className="font-mono text-slate-800">{viewingOrder.invoiceNumber}</strong>
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingOrderId(null)}
                  aria-label="Close order details"
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Read-Only Body */}
              <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
                {/* Latest Status Snapshot */}
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-sky-700">
                      Current Status
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">
                      {formatStatusLabel(viewingOrder.orderStatus)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-sky-700">
                      Last Status Updated By
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">
                      {latestStatus.updatedBy || 'System'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-sky-700">
                      Last Updated Date & Time
                    </div>
                    <div className="text-xs font-semibold text-slate-900 mt-0.5">
                      {formatDateTime(latestStatus.timestamp)}
                    </div>
                  </div>
                </div>

                {/* Customer Details + Payment Info */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
                      <User className="w-4 h-4 text-emerald-600" />
                      Customer Details
                    </div>
                    <div className="space-y-1.5 text-xs text-slate-700">
                      <div>
                        <span className="text-slate-500">Name:</span>{' '}
                        <strong className="text-slate-900 text-sm">
                          {cleanCustomerName(viewingOrder.customer?.name) || '—'}
                        </strong>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="font-mono font-medium text-slate-900">
                          {viewingOrder.customer?.phone || '—'}
                        </span>
                      </div>
                      {viewingOrder.customer?.email && (
                        <div className="flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="break-all text-slate-800">{viewingOrder.customer.email}</span>
                        </div>
                      )}
                      {viewingOrder.deliveryType === 'store_pickup' ? (
                        <div className="pt-1.5 border-t border-slate-100 space-y-1">
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700">
                            <Store className="w-3.5 h-3.5" />
                            Store Pickup Order
                          </div>
                          {(viewingOrder.pickupCounterNumber || viewingOrder.pickupCounterName) && (
                            <div>
                              <span className="text-slate-500">Counter:</span>{' '}
                              <strong className="text-slate-900">
                                {[viewingOrder.pickupCounterNumber, viewingOrder.pickupCounterName]
                                  .filter(Boolean)
                                  .join(' — ')}
                              </strong>
                            </div>
                          )}
                          {viewingOrder.pickupStoreCompleteAddress && (
                            <div>
                              <span className="text-slate-500">Pickup Address:</span>{' '}
                              {viewingOrder.pickupStoreCompleteAddress}
                            </div>
                          )}
                          {(viewingOrder.pickupDate || viewingOrder.pickupSlotLabel) && (
                            <div>
                              <span className="text-slate-500">Pickup Slot:</span>{' '}
                              {[viewingOrder.pickupDate, viewingOrder.pickupSlotLabel].filter(Boolean).join(' · ')}
                            </div>
                          )}
                          {viewingOrder.pickupStoreContactPhone && (
                            <div>
                              <span className="text-slate-500">Counter Contact:</span>{' '}
                              {[viewingOrder.pickupStoreContactPerson, viewingOrder.pickupStoreContactPhone]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="pt-1.5 border-t border-slate-100 flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <div>
                            <div className="text-slate-900">
                              {[
                                viewingOrder.customer?.address,
                                viewingOrder.customer?.area,
                                viewingOrder.customer?.city,
                                viewingOrder.customer?.state,
                              ]
                                .filter(Boolean)
                                .join(', ')}
                              {viewingOrder.customer?.pincode ? ` — ${viewingOrder.customer.pincode}` : ''}
                            </div>
                            {viewingOrder.customer?.landmark && (
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Landmark: {viewingOrder.customer.landmark}
                              </div>
                            )}
                            {viewingOrder.customer?.instructions && (
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Note: {viewingOrder.customer.instructions}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                      {(viewingOrder.customer?.isB2B || viewingOrder.isB2BOrder) && (
                        <div className="pt-1.5 border-t border-slate-100 text-[11px] text-slate-600">
                          <div>
                            B2B Business:{' '}
                            <strong className="text-slate-900">
                              {viewingOrder.b2bBusinessName || viewingOrder.customer?.businessName || '—'}
                            </strong>
                          </div>
                          <div>
                            GSTIN:{' '}
                            <strong className="font-mono text-slate-900">
                              {viewingOrder.b2bGstin || viewingOrder.customer?.gstin || '—'}
                            </strong>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Payment & Fulfillment Overview */}
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
                      <CreditCard className="w-4 h-4 text-sky-600" />
                      Payment & Order Summary
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div>
                        <div className="text-[10px] text-slate-500 uppercase font-semibold">Delivery Type</div>
                        <div className="font-semibold text-slate-900 mt-0.5 capitalize">
                          {(viewingOrder.deliveryType || '').replace(/_/g, ' ') || '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 uppercase font-semibold">Payment Mode</div>
                        <div className="font-semibold text-slate-900 mt-0.5 uppercase">
                          {viewingOrder.isPartialPrepaidCod ? 'Partial Prepaid + COD' : viewingOrder.paymentMethod || '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 uppercase font-semibold">Payment Status</div>
                        <div className="font-semibold text-slate-900 mt-0.5 capitalize">
                          {(viewingOrder.paymentStatus || '').replace(/_/g, ' ') || '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 uppercase font-semibold">Total Amount</div>
                        <div className="font-bold font-mono text-slate-900 mt-0.5 text-sm">
                          {formatINR(viewingOrder.finalTotal || 0)}
                        </div>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px] text-slate-600">
                      <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span className="font-mono text-slate-800">{formatINR(viewingOrder.subtotal || 0)}</span>
                      </div>
                      {(viewingOrder.discountTotal || 0) > 0 && (
                        <div className="flex justify-between text-emerald-700">
                          <span>Discount</span>
                          <span className="font-mono">-{formatINR(viewingOrder.discountTotal)}</span>
                        </div>
                      )}
                      {(viewingOrder.couponDiscount || 0) > 0 && (
                        <div className="flex justify-between text-emerald-700">
                          <span>Coupon {viewingOrder.couponCode ? `(${viewingOrder.couponCode})` : ''}</span>
                          <span className="font-mono">-{formatINR(viewingOrder.couponDiscount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span>Delivery Fee</span>
                        <span className="font-mono text-slate-800">{formatINR(viewingOrder.deliveryFee || 0)}</span>
                      </div>
                      {(viewingOrder.codExtraCharge || 0) > 0 && (
                        <div className="flex justify-between">
                          <span>COD Charge</span>
                          <span className="font-mono text-slate-800">{formatINR(viewingOrder.codExtraCharge || 0)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span>Tax (GST)</span>
                        <span className="font-mono text-slate-800">{formatINR(viewingOrder.taxAmount || 0)}</span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-slate-100 font-bold text-slate-900 text-xs">
                        <span>Final Total</span>
                        <span className="font-mono">{formatINR(viewingOrder.finalTotal || 0)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Picker / Packer & Rider Assignment Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Picker / Packer */}
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
                      <Boxes className="w-4 h-4 text-amber-600" />
                      Picker / Packer Details
                    </div>
                    <div className="space-y-1.5 text-xs text-slate-700">
                      <div>
                        <span className="text-slate-500">Name:</span>{' '}
                        <strong className={picker.isAssigned ? 'text-slate-900' : 'text-slate-400'}>
                          {picker.name}
                        </strong>
                      </div>
                      {picker.employeeCode && (
                        <div>
                          <span className="text-slate-500">Employee Code:</span>{' '}
                          <span className="font-mono text-slate-800">{picker.employeeCode}</span>
                        </div>
                      )}
                      {picker.role && (
                        <div>
                          <span className="text-slate-500">Role:</span>{' '}
                          <span className="capitalize text-slate-800">{picker.role}</span>
                        </div>
                      )}
                      {picker.phone && (
                        <div>
                          <span className="text-slate-500">Phone:</span>{' '}
                          <span className="font-mono text-slate-800">{picker.phone}</span>
                        </div>
                      )}
                      <div>
                        <span className="text-slate-500">Assigned At:</span>{' '}
                        <span className="text-slate-800">{formatDateTime(viewingOrder.assignedPackerAt)}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Packed At:</span>{' '}
                        <span className="text-slate-800">{formatDateTime(viewingOrder.packedAt)}</span>
                      </div>
                      {(viewingOrder.packetId || viewingOrder.bagId || viewingOrder.cartonBoxId) && (
                        <div className="pt-1 border-t border-slate-100 text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                          {viewingOrder.packetId && (
                            <span>
                              Packet: <strong className="font-mono text-slate-800">{viewingOrder.packetId}</strong>
                            </span>
                          )}
                          {viewingOrder.bagId && (
                            <span>
                              Bag: <strong className="font-mono text-slate-800">{viewingOrder.bagId}</strong>
                            </span>
                          )}
                          {viewingOrder.cartonBoxId && (
                            <span>
                              Carton: <strong className="font-mono text-slate-800">{viewingOrder.cartonBoxId}</strong>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Rider / Delivery Partner */}
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
                      <Truck className="w-4 h-4 text-sky-600" />
                      Rider / Delivery Partner Details
                    </div>
                    <div className="space-y-1.5 text-xs text-slate-700">
                      <div>
                        <span className="text-slate-500">Rider / Carrier Name:</span>{' '}
                        <strong className={rider.isAssigned ? 'text-slate-900' : 'text-slate-400'}>
                          {rider.name}
                        </strong>
                      </div>
                      {rider.phone && (
                        <div>
                          <span className="text-slate-500">Phone:</span>{' '}
                          <span className="font-mono text-slate-800">{rider.phone}</span>
                        </div>
                      )}
                      {rider.vehicleNo && (
                        <div>
                          <span className="text-slate-500">Vehicle No:</span>{' '}
                          <span className="font-mono text-slate-800">{rider.vehicleNo}</span>
                        </div>
                      )}
                      {rider.isExpress && rider.carrier && (
                        <div>
                          <span className="text-slate-500">Carrier:</span>{' '}
                          <span className="text-slate-800">{rider.carrier}</span>
                        </div>
                      )}
                      {rider.awbNumber && (
                        <div>
                          <span className="text-slate-500">AWB Number:</span>{' '}
                          <span className="font-mono text-slate-800">{rider.awbNumber}</span>
                        </div>
                      )}
                      <div>
                        <span className="text-slate-500">Assigned At:</span>{' '}
                        <span className="text-slate-800">
                          {formatDateTime(viewingOrder.assignedRiderAt || viewingOrder.dispatchDetails?.assignedAt)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Dispatched At:</span>{' '}
                        <span className="text-slate-800">
                          {formatDateTime(
                            viewingOrder.counterDispatchedToRiderAt ||
                              viewingOrder.dispatchDetails?.dispatchedAt ||
                              viewingOrder.riderDispatchedAt
                          )}
                        </span>
                      </div>
                      {viewingOrder.counterDispatchedBy && (
                        <div>
                          <span className="text-slate-500">Dispatched By:</span>{' '}
                          <span className="text-slate-800">{viewingOrder.counterDispatchedBy}</span>
                        </div>
                      )}
                      {(viewingOrder.deliveryProof?.timestamp || viewingOrder.customerPickedAt) && (
                        <div>
                          <span className="text-slate-500">
                            {viewingOrder.deliveryType === 'store_pickup' ? 'Picked Up At:' : 'Delivered At:'}
                          </span>{' '}
                          <span className="text-slate-800">
                            {formatDateTime(viewingOrder.deliveryProof?.timestamp || viewingOrder.customerPickedAt)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Products & Quantities */}
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                      <Package className="w-4 h-4 text-indigo-600" />
                      Products & Quantities
                    </div>
                    <span className="text-[11px] font-semibold text-slate-600">
                      {(viewingOrder.items || []).length} line item(s) ·{' '}
                      {(viewingOrder.items || []).reduce((sum, it) => sum + (it.activeQuantity ?? it.quantity ?? 0), 0)}{' '}
                      active qty
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="py-2.5 px-4">Product</th>
                          <th className="py-2.5 px-3">SKU</th>
                          <th className="py-2.5 px-3 text-center">Qty</th>
                          <th className="py-2.5 px-3 text-right">Unit Price</th>
                          <th className="py-2.5 px-4 text-right">Line Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(viewingOrder.items || []).map((item, idx) => {
                          const cancelledQty = item.cancelledQuantity || 0;
                          const activeQty = item.activeQuantity ?? Math.max(0, item.quantity - cancelledQty);
                          return (
                            <tr key={`${item.productId}-${item.sku}-${idx}`}>
                              <td className="py-2.5 px-4">
                                <div className="flex items-center gap-2.5">
                                  {item.image ? (
                                    <img
                                      src={item.image}
                                      alt={item.productName}
                                      className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-50"
                                    />
                                  ) : (
                                    <div className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0">
                                      <Package className="w-4 h-4 text-slate-400" />
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <div className="font-semibold text-slate-900 leading-snug">
                                      {item.productName}
                                    </div>
                                    <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-2">
                                      {item.brand && <span>{item.brand}</span>}
                                      {item.variant && <span>· {item.variant}</span>}
                                      {item.fulfilledByOutletName && (
                                        <span>· Store: {item.fulfilledByOutletName}</span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                                {item.sku || '—'}
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-900 font-bold font-mono">
                                  {item.quantity}
                                </span>
                                {cancelledQty > 0 && (
                                  <div className="text-[10px] text-rose-600 font-medium mt-0.5">
                                    Active: {activeQty} · Cancelled: {cancelledQty}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-slate-700 whitespace-nowrap">
                                {formatINR(item.unitPrice || 0)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                                {formatINR(item.total || (item.unitPrice || 0) * activeQty)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Status Update Timeline */}
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                      <Clock className="w-4 h-4 text-emerald-600" />
                      Status Update Timeline & Audit Log
                    </div>
                    <span className="text-[11px] text-slate-500 font-medium">
                      {sortedHistory.length || 1} record(s)
                    </span>
                  </div>
                  <div className="p-4">
                    {sortedHistory.length === 0 ? (
                      <div className="flex items-start gap-3">
                        <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusBadgeClasses(
                                viewingOrder.orderStatus
                              )}`}
                            >
                              {formatStatusLabel(viewingOrder.orderStatus)}
                            </span>
                            <span className="text-xs font-semibold text-slate-800">Updated by: System</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1">
                            {formatDateTime(viewingOrder.createdAt)}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <ol className="relative border-l-2 border-slate-200 ml-2 space-y-4">
                        {sortedHistory.map((entry, idx) => (
                          <li key={`${entry.status}-${entry.timestamp}-${idx}`} className="ml-5">
                            <span
                              className={`absolute -left-[7px] w-3 h-3 rounded-full border-2 border-white ${
                                idx === 0 ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                            />
                            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusBadgeClasses(
                                      entry.status
                                    )}`}
                                  >
                                    {formatStatusLabel(entry.status)}
                                  </span>
                                  {idx === 0 && (
                                    <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                                      Latest
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] font-mono text-slate-600">
                                  {formatDateTime(entry.timestamp)}
                                </span>
                              </div>
                              <div className="mt-1.5 text-xs text-slate-700 flex items-center gap-1.5">
                                <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>
                                  Updated by: <strong className="text-slate-900">{entry.updatedBy || 'System'}</strong>
                                </span>
                              </div>
                              {entry.note && (
                                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{entry.note}</p>
                              )}
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </div>

                {/* Optional Reassignment History (Read-Only) */}
                {Array.isArray(viewingOrder.reassignmentHistory) && viewingOrder.reassignmentHistory.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 text-xs font-bold uppercase tracking-wider text-slate-700">
                      Picker / Rider Reassignment History
                    </div>
                    <div className="divide-y divide-slate-100">
                      {viewingOrder.reassignmentHistory.map((log, idx) => (
                        <div key={`${log.timestamp}-${idx}`} className="px-4 py-2.5 text-xs text-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <div>
                            <span className="uppercase font-bold text-[10px] text-slate-500 mr-1.5">{log.role}</span>
                            <span className="text-slate-600">{log.fromName}</span>
                            <span className="mx-1.5 text-slate-400">→</span>
                            <strong className="text-slate-900">{log.toName}</strong>
                            {log.reason && <span className="text-slate-500"> · {log.reason}</span>}
                          </div>
                          <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
                            {formatDateTime(log.timestamp)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Strictly Read-Only Footer (No action buttons) */}
              <div className="px-4 sm:px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                  <Lock className="w-3.5 h-3.5" />
                  This panel is strictly read-only. Status changes and actions are disabled here.
                </div>
                <button
                  type="button"
                  onClick={() => setViewingOrderId(null)}
                  className="px-4 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
