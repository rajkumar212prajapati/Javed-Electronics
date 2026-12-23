import React, { useState, useMemo } from 'react';
import { useStore } from '../../context/StoreContext';
import { Order, Role } from '../../types';
import { formatINR } from '../../utils/currency';
import { cleanCustomerName } from '../../utils/cleaners';
import { OrderDispatchModal } from '../admin/OrderDispatchModal';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { OperationalFormConsentGuard } from '../common/OperationalFormConsentGuard';
import {
  Truck,
  Package,
  Bike,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  UserPlus,
  ShieldCheck,
  Power,
  RotateCcw,
  LogOut,
  Users,
  Lock,
  Sparkles,
  Phone,
  MapPin,
  Send,
  XCircle,
  KeyRound,
  Building2,
  ExternalLink,
} from 'lucide-react';

export const DispatchDashboard: React.FC = () => {
  const {
    orders,
    ridersList,
    outlets,
    accounts,
    currentUser,
    currentRole,
    logoutUser,
    updateOrderStatus,
    toggleRiderOnlineStatus,
    reviewOrderRto,
    reviewSellerDeliveryRequest,
    autoAssignOrdersToRiders,
    setActiveModal,
    approveRiderStoreTransfer,
    rejectRiderStoreTransfer,
    settings,
    updateSettings,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  const isDispatchManager =
    currentRole === 'dispatch_manager' || currentUser.role === 'super_admin';
  const isAutoAssignEnabled = settings.autoAssignLocalToRider !== false;
  const isManualAssignEnabled = settings.manualAssignRiderEnabled !== false;

  const [activeTab, setActiveTab] = useState<'queue' | 'fleet' | 'rto' | 'seller_deliveries' | 'team'>('queue');
  const [orderSearch, setOrderSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'out_for_delivery' | 'delivered'>('ready');
  const [outletFilter, setOutletFilter] = useState<string>('all');
  const [dispatchModalOrder, setDispatchModalOrder] = useState<Order | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // RTO review notes map
  const [rtoNotesMap, setRtoNotesMap] = useState<Record<string, string>>({});
  // Seller delivery approval notes map
  const [sellerDeliveryNotesMap, setSellerDeliveryNotesMap] = useState<Record<string, string>>({});

  // New Dispatch Staff Request Form (Requires Super Admin Approval)
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPhone, setStaffPhone] = useState('+91 ');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRoleChoice, setStaffRoleChoice] = useState<Role>('dispatch_staff');
  const [staffOutletId, setStaffOutletId] = useState<string>(outlets[0]?.id || 'out_nalasopara_01');

  const showNotice = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  // Dispatch KPIs
  const kpis = useMemo(() => {
    const readyToDispatch = orders.filter((o) =>
      ['pending', 'confirmed', 'packed', 'ready_for_pickup', 'assigned_to_delivery'].includes(o.orderStatus)
    ).length;
    const outForDelivery = orders.filter((o) => o.orderStatus === 'out_for_delivery').length;
    const deliveredToday = orders.filter((o) => o.orderStatus === 'delivered').length;
    const onlineRiders = ridersList.filter((r) => r.isOnline).length;
    const pendingRtos = orders.filter((o) => o.rtoRequest?.status === 'pending_store_approval').length;
    const pendingSellerDeliveries = orders.filter(
      (o) => o.sellerDeliveryRequest?.status === 'pending_dispatch_approval'
    ).length;
    const pendingTransfers = ridersList.filter((r) => r.pendingStoreTransfer?.status === 'pending').length;
    return {
      readyToDispatch,
      outForDelivery,
      deliveredToday,
      onlineRiders,
      pendingRtos,
      pendingSellerDeliveries,
      pendingTransfers,
    };
  }, [orders, ridersList]);

  // Filtered Orders for Dispatch Queue
  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (o.orderStatus === 'cancelled') return false;
      if (outletFilter !== 'all' && o.outletId && o.outletId !== outletFilter) return false;

      if (statusFilter === 'ready') {
        if (!['pending', 'confirmed', 'packed', 'ready_for_pickup', 'assigned_to_delivery'].includes(o.orderStatus)) {
          return false;
        }
      } else if (statusFilter === 'out_for_delivery') {
        if (o.orderStatus !== 'out_for_delivery') return false;
      } else if (statusFilter === 'delivered') {
        if (o.orderStatus !== 'delivered') return false;
      }

      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.customer.name.toLowerCase().includes(q) ||
        o.customer.phone.includes(q) ||
        (o.customer.pincode || '').includes(q) ||
        (o.deliveryStaffName || '').toLowerCase().includes(q)
      );
    });
  }, [orders, orderSearch, statusFilter, outletFilter]);

  const pendingRtoOrders = useMemo(
    () => orders.filter((o) => o.rtoRequest?.status === 'pending_store_approval'),
    [orders]
  );

  const pendingSellerDeliveryOrders = useMemo(
    () => orders.filter((o) => o.sellerDeliveryRequest?.status === 'pending_dispatch_approval'),
    [orders]
  );

  const handleSellerDeliveryDecision = (orderId: string, decision: 'approved' | 'rejected') => {
    const note = (sellerDeliveryNotesMap[orderId] || '').trim();
    void confirmAction({
      action:
        decision === 'approved'
          ? `approve seller delivery request and mark Order #${orderId} Delivered`
          : `reject seller delivery request for Order #${orderId}`,
      module: 'delivery_dispatch',
      targetId: orderId,
      variant: decision === 'rejected' ? 'danger' : undefined,
      onConfirm: () => {
        const res = reviewSellerDeliveryRequest(orderId, decision, note || undefined);
        showNotice(res.success ? 'success' : 'error', res.message);
        if (res.success) {
          setSellerDeliveryNotesMap((prev) => {
            const next = { ...prev };
            delete next[orderId];
            return next;
          });
        }
        return res;
      },
    });
  };

  const dispatchTeamAccounts = useMemo(
    () =>
      accounts.filter(
        (a) => a.role === 'dispatch_manager' || a.role === 'dispatch_staff'
      ),
    [accounts]
  );

  const handleAutoAssign = () => {
    void confirmAction({
      action: 'auto-assign packed orders to available riders',
      module: 'delivery_dispatch',
      acknowledgementText:
        'I consent and acknowledge auto-assigning eligible ready orders to online riders. Each rider will receive an 8-digit OTP to share at handover before dispatch.',
      onConfirm: () => {
        const res = autoAssignOrdersToRiders();
        showNotice(res.count > 0 ? 'success' : 'error', res.message);
        return { success: res.count > 0, message: res.message };
      },
    });
  };

  const handleRtoDecision = (orderId: string, decision: 'approved' | 'rejected') => {
    void confirmAction({
      action: decision === 'approved' ? `approve RTO for order ${orderId}` : `reject RTO and instruct re-attempt for order ${orderId}`,
      module: 'delivery_dispatch',
      targetId: orderId,
      variant: decision === 'approved' ? 'danger' : 'default',
      acknowledgementText:
        decision === 'approved'
          ? 'I consent and acknowledge approving this RTO return request. This decision will be recorded in the audit log.'
          : 'I consent and acknowledge rejecting this RTO request and instructing the rider to re-attempt delivery.',
      onConfirm: () => {
        const note =
          rtoNotesMap[orderId]?.trim() ||
          (decision === 'approved'
            ? `RTO approved by ${currentUser.name} (${currentRole.replace(/_/g, ' ')}).`
            : `RTO rejected by ${currentUser.name} — rider instructed to re-attempt customer delivery.`);
        const res = reviewOrderRto(orderId, decision, note);
        showNotice(res.success ? 'success' : 'error', res.message);
        return res;
      },
    });
  };

  return (
    <OperationalFormConsentGuard module="delivery_dispatch">
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      {/* Top Dispatch Command Bar */}
      <div className="bg-white text-slate-900 rounded-xl p-4 sm:p-5 border border-slate-200/90">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-tight text-slate-900">
              Dispatch Management
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {currentUser.name} ({currentUser.email}) ·{' '}
              <span className="text-[#0F7652] font-medium">
                {currentRole === 'dispatch_manager'
                  ? 'Dispatch Manager'
                  : currentRole === 'dispatch_staff'
                  ? 'Dispatch Staff'
                  : 'Super Admin'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!isAutoAssignEnabled}
              onClick={handleAutoAssign}
              title={
                isAutoAssignEnabled
                  ? 'Auto-assign ready orders to online riders'
                  : 'Enable Auto-Assign switch below to use this action'
              }
              className="px-3.5 py-2 rounded-lg bg-[#0F7652] hover:bg-[#0D6546] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isAutoAssignEnabled ? 'Auto-Assign Packed Orders' : 'Auto-Assign Disabled'}</span>
            </button>
            <button
              type="button"
              onClick={logoutUser}
              className="px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-500" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Manual / Auto Rider Assign Control Switches */}
        <div className="mt-4 pt-3.5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Auto-Assign Rider Mode</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Automatically assign ready orders to online riders (OTP asked at handover).
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isAutoAssignEnabled}
              disabled={!isDispatchManager}
              onClick={() => {
                const next = !isAutoAssignEnabled;
                void confirmAction({
                  action: `${next ? 'enable' : 'disable'} Auto-Assign Rider Mode`,
                  module: 'delivery_dispatch',
                  acknowledgementText: `I consent and acknowledge ${next ? 'enabling' : 'disabling'} Auto-Assign Rider Mode for dispatch management.`,
                  onConfirm: () => {
                    updateSettings({ autoAssignLocalToRider: next });
                    const msg = `Auto-Assign Rider Mode ${next ? 'ENABLED' : 'DISABLED'}.`;
                    showNotice('success', msg);
                    return { success: true, message: msg };
                  },
                });
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isAutoAssignEnabled ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
              title={isDispatchManager ? 'Toggle Auto-Assign Rider Mode' : 'Only Dispatch Manager / Super Admin can change'}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-sm ${
                  isAutoAssignEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <UserPlus className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>Manual Rider Assign Mode</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Allow staff to manually pick and assign a rider before requesting handover OTP.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isManualAssignEnabled}
              disabled={!isDispatchManager}
              onClick={() => {
                const next = !isManualAssignEnabled;
                void confirmAction({
                  action: `${next ? 'enable' : 'disable'} Manual Rider Assign Mode`,
                  module: 'delivery_dispatch',
                  acknowledgementText: `I consent and acknowledge ${next ? 'enabling' : 'disabling'} Manual Rider Assign Mode for dispatch management.`,
                  onConfirm: () => {
                    updateSettings({ manualAssignRiderEnabled: next });
                    const msg = `Manual Rider Assign Mode ${next ? 'ENABLED' : 'DISABLED'}.`;
                    showNotice('success', msg);
                    return { success: true, message: msg };
                  },
                });
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isManualAssignEnabled ? 'bg-indigo-600' : 'bg-slate-300'
              }`}
              title={isDispatchManager ? 'Toggle Manual Rider Assign Mode' : 'Only Dispatch Manager / Super Admin can change'}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-sm ${
                  isManualAssignEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mt-4 pt-4 border-t border-slate-100">
          <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-200/80">
            <div className="text-[11px] font-medium text-slate-500">Ready to Dispatch</div>
            <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">{kpis.readyToDispatch}</div>
          </div>
          <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-200/80">
            <div className="text-[11px] font-medium text-slate-500">Out for Delivery</div>
            <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">{kpis.outForDelivery}</div>
          </div>
          <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-200/80">
            <div className="text-[11px] font-medium text-slate-500">Delivered</div>
            <div className="text-lg font-semibold text-[#0F7652] tabular-nums mt-0.5">{kpis.deliveredToday}</div>
          </div>
          <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-200/80">
            <div className="text-[11px] font-medium text-slate-500">Online Riders</div>
            <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
              {kpis.onlineRiders}/{ridersList.length}
            </div>
          </div>
          <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-200/80">
            <div className="text-[11px] font-medium text-slate-500">Pending RTOs</div>
            <div className="text-lg font-semibold text-rose-700 tabular-nums mt-0.5">{kpis.pendingRtos}</div>
          </div>
          <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-200/80">
            <div className="text-[11px] font-medium text-slate-500">Dispatch Team</div>
            <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
              {dispatchTeamAccounts.filter((a) => a.adminApprovalStatus !== 'pending_admin_approval').length}
            </div>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-2xl border border-slate-200 shadow-2xs">
        {[
          { id: 'queue', label: `Order Dispatch Queue (${kpis.readyToDispatch + kpis.outForDelivery})`, icon: <Package className="w-4 h-4" /> },
          { id: 'fleet', label: `Rider Fleet & Transfers (${ridersList.length})`, icon: <Bike className="w-4 h-4" /> },
          { id: 'rto', label: `RTO & Exceptions (${kpis.pendingRtos})`, icon: <RotateCcw className="w-4 h-4" /> },
          {
            id: 'seller_deliveries',
            label: `Seller Delivery Approvals (${kpis.pendingSellerDeliveries})`,
            icon: <CheckCircle2 className="w-4 h-4" />,
          },
          { id: 'team', label: `Dispatch Staff & Logins (${dispatchTeamAccounts.length})`, icon: <Users className="w-4 h-4" /> },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: ORDER DISPATCH QUEUE */}
      {activeTab === 'queue' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search Order ID, customer, phone, PIN code, or rider..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={outletFilter}
                onChange={(e) => setOutletFilter(e.target.value)}
                className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl"
              >
                <option value="all">All Store Outlets</option>
                {outlets.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>

              <div className="inline-flex bg-slate-200/70 p-0.5 rounded-xl text-xs">
                {[
                  { id: 'ready', label: 'Ready / Assigned' },
                  { id: 'out_for_delivery', label: 'In Transit' },
                  { id: 'delivered', label: 'Delivered' },
                  { id: 'all', label: 'All' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id as any)}
                    className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                      statusFilter === f.id
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="p-10 text-center text-slate-500 text-xs">
              No orders in this dispatch filter right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredOrders.map((order) => {
                const isCod = order.paymentMethod === 'cod' || order.dispatchDetails?.isCod;
                return (
                  <div
                    key={order.id}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-black text-slate-900">
                          {order.id}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-blue-50 text-blue-800 border border-blue-200">
                          {order.orderStatus.replace(/_/g, ' ')}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                            isCod
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          }`}
                        >
                          {isCod ? `COD ${formatINR(order.finalTotal)}` : `Prepaid ${formatINR(order.finalTotal)}`}
                        </span>
                        {order.deliveryStaffName && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                            Rider: {order.deliveryStaffName}
                          </span>
                        )}
                      </div>

                      <div className="text-xs font-semibold text-slate-800">
                        {cleanCustomerName(order.customer.name)} ·{' '}
                        <span className="font-mono text-slate-600">{order.customer.phone}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>
                          {order.customer.area || order.customer.address}, {order.customer.city} — PIN{' '}
                          <strong className="font-mono text-slate-700">{order.customer.pincode}</strong>
                        </span>
                        <span>· {order.items.length} item(s)</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {order.orderStatus === 'pending' && (
                        <button
                          type="button"
                          onClick={() => {
                            void confirmAction({
                              action: `mark order ${order.id} as packed`,
                              module: 'delivery_dispatch',
                              targetId: order.id,
                              acknowledgementText:
                                'I consent and acknowledge that once this order status is updated, it will be locked and cannot be reverted.',
                              onConfirm: () => {
                                updateOrderStatus(
                                  order.id,
                                  'packed',
                                  `Packed and cleared for dispatch by ${currentUser.name}`,
                                  `${currentUser.name} (Dispatch)`
                                );
                                showNotice('success', `Order ${order.id} marked Packed & ready for rider assignment.`);
                                return { success: true, message: `Order ${order.id} marked Packed.` };
                              },
                            });
                          }}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                        >
                          Mark Packed
                        </button>
                      )}

                      {['out_for_delivery', 'delivered', 'cancelled', 'returned', 'refunded'].includes(order.orderStatus) ? (
                        <button
                          type="button"
                          disabled
                          className="px-3.5 py-1.5 rounded-xl bg-slate-100 text-slate-500 border border-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-not-allowed"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Status Locked ({order.orderStatus.replace(/_/g, ' ')})</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDispatchModalOrder(order)}
                          className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>
                            {order.orderStatus === 'assigned_to_delivery' ||
                            (order.deliveryStaffName && order.dispatchDetails?.fulfillmentType === 'rider')
                              ? 'Verify Rider OTP & Dispatch'
                              : isManualAssignEnabled
                              ? 'Assign Rider'
                              : 'Dispatch / Express'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: RIDER FLEET & DUTY */}
      {activeTab === 'fleet' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ridersList.map((rider) => (
            <div
              key={rider.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-slate-900 text-white font-black flex items-center justify-center">
                    {rider.name.charAt(0)}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <span>{rider.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          rider.isOnline
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {rider.isOnline ? 'ONLINE' : 'OFFLINE'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                      <span className="flex items-center gap-1">
                        <Phone className="w-3 h-3" /> {rider.phone}
                      </span>
                      <span>· {rider.vehicleNo}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    void confirmAction({
                      action: `set rider "${rider.name}" ${rider.isOnline ? 'offline' : 'online'}`,
                      module: 'delivery_dispatch',
                      targetId: rider.id,
                      onConfirm: () => {
                        toggleRiderOnlineStatus(rider.id, !rider.isOnline);
                        return { success: true, message: `Rider "${rider.name}" set ${rider.isOnline ? 'offline' : 'online'}.` };
                      },
                    });
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer border ${
                    rider.isOnline
                      ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{rider.isOnline ? 'Set Offline' : 'Set Online'}</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                <div>
                  <span className="text-[10px] text-slate-500 block">Assigned Hub</span>
                  <span className="text-[11px] font-bold text-slate-900 line-clamp-1">
                    {rider.outletName}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">Active Orders</span>
                  <span className="text-xs font-black font-mono text-blue-700">
                    {rider.activeDeliveriesCount}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">COD Cash Held</span>
                  <span className="text-xs font-black font-mono text-amber-700">
                    {formatINR(rider.codCashInHand || 0)}
                  </span>
                </div>
              </div>

              {/* Pending Rider Hub Transfer Request */}
              {rider.pendingStoreTransfer?.status === 'pending' && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2 text-xs">
                  <div className="font-bold text-amber-900">
                    Store Transfer Requested → {rider.pendingStoreTransfer.targetOutletName}
                  </div>
                  <div className="text-[11px] text-amber-800">
                    Reason: {rider.pendingStoreTransfer.reason}
                  </div>
                  {isDispatchManager && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          void confirmAction({
                            action: `approve store transfer for rider "${rider.name}"`,
                            module: 'delivery_dispatch',
                            targetId: rider.id,
                            onConfirm: () => {
                              const res = approveRiderStoreTransfer(rider.id);
                              showNotice(res.success ? 'success' : 'error', res.message);
                              return res;
                            },
                          });
                        }}
                        className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                      >
                        Approve Transfer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void confirmAction({
                            action: `reject store transfer for rider "${rider.name}"`,
                            module: 'delivery_dispatch',
                            targetId: rider.id,
                            variant: 'danger',
                            onConfirm: () => {
                              const res = rejectRiderStoreTransfer(rider.id, 'Retained at current hub due to peak load');
                              showNotice(res.success ? 'success' : 'error', res.message);
                              return res;
                            },
                          });
                        }}
                        className="px-3 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-bold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: RTO & EXCEPTIONS */}
      {activeTab === 'rto' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/70">
            <h2 className="text-sm font-bold text-slate-900">
              Pending Rider RTO Requests ({pendingRtoOrders.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Approve return-to-origin or reject and instruct the rider to re-attempt delivery.
            </p>
          </div>
          {pendingRtoOrders.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Zero pending RTO requests. All deliveries are running cleanly.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingRtoOrders.map((order) => (
                <div key={order.id} className="p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-black text-slate-900 font-mono">{order.id}</div>
                      <div className="text-xs text-slate-600">
                        Customer: <strong>{cleanCustomerName(order.customer.name)}</strong> ({order.customer.phone}) · Rider: <strong>{order.rtoRequest?.riderName || order.deliveryStaffName}</strong>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs font-bold">
                      {order.rtoRequest?.reasonText || order.rtoRequest?.reason}
                    </span>
                  </div>
                  {order.rtoRequest?.notes && (
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                      <strong>Rider Note:</strong> {order.rtoRequest.notes}
                    </div>
                  )}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={rtoNotesMap[order.id] || ''}
                      onChange={(e) =>
                        setRtoNotesMap((prev) => ({ ...prev, [order.id]: e.target.value }))
                      }
                      placeholder="Dispatch remark (e.g. Call customer again & re-attempt by 6 PM)"
                      className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() => handleRtoDecision(order.id, 'approved')}
                      className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Approve RTO
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRtoDecision(order.id, 'rejected')}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Reject &amp; Re-Attempt
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3B: SELLER MARK-DELIVERED APPROVAL QUEUE */}
      {activeTab === 'seller_deliveries' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/70">
            <h2 className="text-sm font-bold text-slate-900">
              Pending Seller Delivery Requests ({pendingSellerDeliveryOrders.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Marketplace sellers request confirmation here after courier delivery. Verify AWB / tracking link before marking Delivered.
            </p>
          </div>
          {pendingSellerDeliveryOrders.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No pending seller delivery confirmation requests right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingSellerDeliveryOrders.map((order) => {
                const req = order.sellerDeliveryRequest!;
                let safeTrackingUrl: string | null = null;
                const rawUrl = req.trackingUrl || order.dispatchDetails?.trackingUrl;
                if (rawUrl) {
                  try {
                    const parsed = new URL(rawUrl);
                    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                      safeTrackingUrl = parsed.toString();
                    }
                  } catch {
                    safeTrackingUrl = null;
                  }
                }
                return (
                  <div key={order.id} className="p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-black text-slate-900 font-mono">
                            #{order.id}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                            {req.outletName || req.sellerName}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                            {order.paymentMethod === 'cod'
                              ? 'COD'
                              : `Prepaid · ${order.paymentStatus.replace(/_/g, ' ')}`}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 mt-1">
                          Customer: <strong>{cleanCustomerName(order.customer.name)}</strong> ({order.customer.phone}) · Received By: <strong>{req.receiverName || order.customer.name}</strong> · Date: <strong>{req.deliveredDate || req.requestedAt.slice(0, 10)}</strong>
                        </div>
                      </div>
                      <div className="text-sm font-black text-slate-900">
                        {formatINR(order.finalTotal)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs">
                      <span>
                        Courier: <strong>{req.courierName || order.dispatchDetails?.carrier || 'Seller Courier'}</strong>
                      </span>
                      {(req.awbNumber || order.dispatchDetails?.awbNumber) && (
                        <span>
                          AWB: <strong className="font-mono">{req.awbNumber || order.dispatchDetails?.awbNumber}</strong>
                        </span>
                      )}
                      {safeTrackingUrl && (
                        <a
                          href={safeTrackingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold ml-auto"
                        >
                          Verify Tracking <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    {req.deliveryNote && (
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                        <strong>Seller Note:</strong> {req.deliveryNote}
                      </div>
                    )}

                    {isDispatchManager ? (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={sellerDeliveryNotesMap[order.id] || ''}
                          onChange={(e) =>
                            setSellerDeliveryNotesMap((prev) => ({
                              ...prev,
                              [order.id]: e.target.value,
                            }))
                          }
                          placeholder="Verification note (e.g. Tracking confirmed delivered / POD missing)"
                          className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                        />
                        <button
                          type="button"
                          onClick={() => handleSellerDeliveryDecision(order.id, 'approved')}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Approve &amp; Mark Delivered
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSellerDeliveryDecision(order.id, 'rejected')}
                          className="px-3.5 py-2 rounded-xl bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                        Only Dispatch Manager or Super Admin can approve or reject delivery completion requests.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: DISPATCH TEAM & ADMIN-APPROVED STAFF REQUESTS */}
      {activeTab === 'team' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Request New Dispatch Staff Login */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-xl bg-amber-100 text-amber-800 shrink-0">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Add Dispatch Manager / Staff Login
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  All staff &amp; manager accounts require <strong>Super Admin Approval</strong> before login is activated.
                </p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 leading-relaxed">
                All internal operational staff registrations are centralized in the official <strong>Internal User Registration Form</strong>. After mobile verification and KYC submission, HR reviews the application and auto-assigns Employee ID, store, role, and dispatch access.
              </div>
              <button
                type="button"
                onClick={() => setActiveModal('operational_register')}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Open Internal User Registration Form</span>
              </button>
            </div>
          </div>

          {/* Dispatch Staff Directory */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Dispatch Department Accounts ({dispatchTeamAccounts.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Use Operational Login with email &amp; password once approved by Super Admin.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] font-bold">
                Admin Approval Enforced
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {dispatchTeamAccounts.map((acc) => {
                const isPending = acc.adminApprovalStatus === 'pending_admin_approval';
                const isRejected = acc.adminApprovalStatus === 'rejected';
                return (
                  <div
                    key={acc.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{acc.name}</span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-amber-100 text-amber-900">
                          {acc.role.replace(/_/g, ' ')}
                        </span>
                        {isPending ? (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300 flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Pending Super Admin Approval
                          </span>
                        ) : isRejected ? (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
                            <XCircle className="w-3 h-3" /> Rejected by Admin
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Approved by Admin
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-slate-600 flex flex-wrap items-center gap-2">
                        <span className="flex items-center gap-1">
                          <KeyRound className="w-3 h-3 text-slate-400" /> {acc.email}
                        </span>
                        <span>· {acc.phone}</span>
                        {acc.outletName && (
                          <span className="flex items-center gap-1 font-sans text-slate-500">
                            <Building2 className="w-3 h-3" /> {acc.outletName}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-500 shrink-0">
                      {acc.approvedByAdminName
                        ? `Approved by ${acc.approvedByAdminName}`
                        : `Requested by ${acc.requestedByName || acc.createdBy || 'Manager'}`}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Existing Order Dispatch Modal */}
      {dispatchModalOrder && (
        <OrderDispatchModal
          order={dispatchModalOrder}
          isOpen={true}
          onClose={() => setDispatchModalOrder(null)}
          onSuccess={() => {
            showNotice('success', `Order ${dispatchModalOrder.id} dispatched successfully.`);
            setDispatchModalOrder(null);
          }}
        />
      )}
    </div>
    </OperationalFormConsentGuard>
  );
};
