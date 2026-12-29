import React, { useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import {
  CategoryReturnPolicy,
  ReturnExchangeRequest,
  ReturnPolicyType,
  ReturnRequestStatus,
  ProductCategory,
} from '../../types';
import { formatINR } from '../../utils/currency';
import { getSafeExternalUrl, getSafeImageSrc } from '../../utils/safeUrl';
import { getOrderItemReturnBlockInfo } from '../../utils/warrantyPolicy';
import {
  RotateCcw,
  RefreshCw,
  ArrowLeftRight,
  ShieldCheck,
  ShieldAlert,
  Clock,
  Sparkles,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Search,
  Filter,
  Eye,
  Edit,
  Save,
  X,
  Truck,
  Wallet,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  Info,
  DollarSign,
  Plus,
  ArrowRight,
  PackageCheck,
  Sliders,
  FileText,
  BadgeAlert,
} from 'lucide-react';

export const ReturnRefundManager: React.FC = () => {
  const {
    categoryReturnPolicies,
    updateCategoryReturnPolicy,
    resetCategoryReturnPolicies,
    returnExchangeRequests,
    updateReturnRequestStatus,
    processReturnRefund,
    dispatchReturnReplacement,
    ridersList,
    orders,
    products,
    outlets,
    activeOutlet,
    currentRole,
    currentUser,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  const isSuperAdmin = currentRole === 'super_admin' || currentUser.role === 'super_admin';
  const myStoreId = isSuperAdmin
    ? activeOutlet?.id || outlets[0]?.id || 'out_hazratganj'
    : currentUser.storeId || activeOutlet?.id || 'out_hazratganj';

  const scopedReturnRequests = returnExchangeRequests.filter((req) => {
    const ord = orders.find((o) => o.id === req.orderId);
    const ordStoreId = ord?.outletId || ord?.dispatchDetails?.outletId || 'out_hazratganj';
    return ordStoreId === myStoreId;
  });

  const isRequestBlocked = (req: ReturnExchangeRequest) => {
    const ord = orders.find((o) => o.id === req.orderId);
    const prod = products.find((p) => p.id === req.productId);
    const openBoxBlocked = ord
      ? getOrderItemReturnBlockInfo(ord, prod).isOpenBoxAutoClosed
      : prod?.openBoxDeliveryEnabled === true;
    const missingComplaint = !req.reasonDescription || !req.reasonDescription.trim();
    return { openBoxBlocked, missingComplaint, disabled: openBoxBlocked || missingComplaint };
  };

  const [activeTab, setActiveTab] = useState<'policies' | 'requests' | 'terms_preview'>('requests');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  // Policy Editing State
  const [editingPolicy, setEditingPolicy] = useState<CategoryReturnPolicy | null>(null);
  const [newConditionTerm, setNewConditionTerm] = useState('');

  // Request Action Modals
  const [actionModal, setActionModal] = useState<{
    type: 'approve_pickup' | 'process_refund' | 'dispatch_replacement' | 'reject';
    request: ReturnExchangeRequest;
  } | null>(null);
  const [viewingRequest, setViewingRequest] = useState<ReturnExchangeRequest | null>(null);

  // Form states for actions
  const [pickupDate, setPickupDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  });
  const [pickupSlot, setPickupSlot] = useState<string>('12:00 PM - 04:00 PM');
  const [assignedRiderId, setAssignedRiderId] = useState(ridersList[0]?.id || 'rider_01');
  const [refundMethod, setRefundMethod] = useState<'wallet_credits' | 'original_payment' | 'bank_transfer_upi'>('wallet_credits');
  const [refundNotes, setRefundNotes] = useState('');
  const [replacementTrackingNumber, setReplacementTrackingNumber] = useState('');
  const [replacementNotes, setReplacementNotes] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Filter requests (strictly isolated to selected store)
  const filteredRequests = scopedReturnRequests.filter((req) => {
    const matchesStatus = statusFilter === 'all' || req.status === statusFilter;
    const matchesCategory = categoryFilter === 'all' || req.categoryId === categoryFilter;
    const query = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !query ||
      req.id.toLowerCase().includes(query) ||
      req.orderId.toLowerCase().includes(query) ||
      req.productName.toLowerCase().includes(query) ||
      req.customerName.toLowerCase().includes(query) ||
      req.customerPhone.includes(query);
    return matchesStatus && matchesCategory && matchesSearch;
  });

  // Calculate metrics
  const totalPending = scopedReturnRequests.filter((r) => r.status === 'requested').length;
  const totalPickup = scopedReturnRequests.filter((r) => r.status === 'pickup_scheduled' || r.status === 'out_for_pickup').length;
  const totalRefunded = scopedReturnRequests.filter((r) => r.status === 'refund_processed').length;
  const totalReplacements = scopedReturnRequests.filter((r) => r.status === 'replacement_dispatched').length;
  const totalRefundAmount = scopedReturnRequests
    .filter((r) => r.status === 'refund_processed')
    .reduce((sum, r) => sum + r.refundAmount, 0);

  // Policy Save Handler
  const handleSavePolicy = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPolicy) return;
    const pol = editingPolicy;
    void confirmAction({
      action: `update return and exchange policy for "${pol.categoryName}"`,
      module: 'returns_refunds',
      targetId: pol.categoryId,
      onConfirm: () => {
        updateCategoryReturnPolicy(pol.categoryId, pol);
        setEditingPolicy(null);
        showToast(`Updated return & exchange policy for ${pol.categoryName}!`, 'success');
        return { success: true, message: `Updated policy for ${pol.categoryName}.` };
      },
    });
  };

  // Policy Add Condition Term
  const handleAddConditionTerm = () => {
    if (!newConditionTerm.trim() || !editingPolicy) return;
    setEditingPolicy({
      ...editingPolicy,
      termsAndConditions: [...editingPolicy.termsAndConditions, newConditionTerm.trim()],
    });
    setNewConditionTerm('');
  };

  // Policy Remove Condition Term
  const handleRemoveConditionTerm = (index: number) => {
    if (!editingPolicy) return;
    setEditingPolicy({
      ...editingPolicy,
      termsAndConditions: editingPolicy.termsAndConditions.filter((_, i) => i !== index),
    });
  };

  // Handle Approve Doorstep Pickup
  const handleApprovePickupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    const req = actionModal.request;
    const blockState = isRequestBlocked(req);
    if (blockState.disabled) {
      showToast(
        blockState.openBoxBlocked
          ? 'Open-Box Delivery SKU: Pickup is disabled.'
          : 'Customer complaint/request is required.',
        'error'
      );
      setActionModal(null);
      return;
    }
    const rider = ridersList.find((r) => r.id === assignedRiderId);
    void confirmAction({
      action: `approve doorstep return pickup for request ${req.id}`,
      module: 'returns_refunds',
      targetId: req.id,
      onConfirm: () => {
        const res = updateReturnRequestStatus(
          req.id,
          'pickup_scheduled',
          `Doorstep pickup approved. Rider ${rider?.name || 'Assigned Courier'} assigned for ${pickupDate} (${pickupSlot}).`,
          currentUser.name,
          rider ? { id: rider.id, name: rider.name } : undefined
        );
        setActionModal(null);
        showToast(res.success ? `Doorstep pickup scheduled for ${req.id}.` : res.message, res.success ? 'success' : 'error');
        return res;
      },
    });
  };

  // Handle Process Refund
  const handleProcessRefundSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    const req = actionModal.request;
    const blockState = isRequestBlocked(req);
    if (blockState.disabled) {
      showToast(
        blockState.openBoxBlocked
          ? 'Open-Box Delivery SKU: Refund is disabled.'
          : 'Customer complaint/request is required.',
        'error'
      );
      setActionModal(null);
      return;
    }
    void confirmAction({
      action: `process refund of ${formatINR(req.refundAmount)} for return request ${req.id}`,
      module: 'returns_refunds',
      targetId: req.id,
      onConfirm: () => {
        const res = processReturnRefund(
          req.id,
          refundMethod,
          undefined,
          currentUser.name
        );
        setActionModal(null);
        if (res.success) {
          showToast(res.message, 'success');
        } else {
          showToast(res.message, 'error');
        }
        return res;
      },
    });
  };

  // Handle Dispatch Replacement
  const handleDispatchReplacementSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    const req = actionModal.request;
    const blockState = isRequestBlocked(req);
    if (blockState.disabled) {
      showToast(
        blockState.openBoxBlocked
          ? 'Open-Box Delivery SKU: Replacement/exchange is disabled.'
          : 'Customer complaint/request is required.',
        'error'
      );
      setActionModal(null);
      return;
    }
    void confirmAction({
      action: `dispatch replacement unit for return request ${req.id}`,
      module: 'returns_refunds',
      targetId: req.id,
      onConfirm: () => {
        const res = dispatchReturnReplacement(
          req.id,
          replacementTrackingNumber.trim() || `REPL-AWB-${Date.now().toString().slice(-8)}`,
          currentUser.name
        );
        setActionModal(null);
        if (res.success) {
          showToast(res.message, 'success');
        } else {
          showToast(res.message, 'error');
        }
        return res;
      },
    });
  };

  // Handle Reject Request
  const handleRejectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    if (!rejectReason.trim()) {
      showToast('Please specify reason for rejection.', 'error');
      return;
    }
    const req = actionModal.request;
    void confirmAction({
      action: `reject return request ${req.id}`,
      module: 'returns_refunds',
      targetId: req.id,
      variant: 'danger',
      onConfirm: () => {
        updateReturnRequestStatus(
          req.id,
          'rejected',
          rejectReason.trim(),
          currentUser.name
        );
        setActionModal(null);
        setRejectReason('');
        showToast(`Request ${req.id} marked as rejected.`, 'success');
        return { success: true, message: `Request ${req.id} rejected.` };
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between shadow-lg animate-in fade-in slide-in-from-top-2 duration-200 ${
            toastMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {toastMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-slate-700 px-1 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Clean Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
          Refunds &amp; Returns
        </h2>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === 'requests'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            Queue ({scopedReturnRequests.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('policies')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === 'policies'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            Policies ({categoryReturnPolicies.length})
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: CLEAN AND CLEAR ORDER ID, STATUS & ACTIONABLE BUTTONS */}
      {/* ========================================================================= */}
      {activeTab === 'requests' && (
        <div className="space-y-3">
          {/* Minimalist Filter Bar */}
          <div className="p-3 bg-white border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
            <div className="flex items-center gap-2 flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Order ID..."
                className="w-full text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-600 cursor-pointer"
              >
                <option value="all">All Statuses ({returnExchangeRequests.length})</option>
                <option value="requested">Pending Review</option>
                <option value="approved">Approved</option>
                <option value="pickup_scheduled">Pickup Scheduled</option>
                <option value="item_picked_up">Item Picked Up</option>
                <option value="inspected_passed">QC Inspection Passed</option>
                <option value="refund_processed">Refund Processed</option>
                <option value="replacement_dispatched">Replacement Dispatched</option>
                <option value="completed">Completed</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </div>

          {/* Clean and Clear Requests Table */}
          {filteredRequests.length === 0 ? (
            <div className="p-8 text-center bg-white border border-slate-200 rounded-xl space-y-1">
              <RotateCcw className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-xs font-bold text-slate-700">No return or refund orders found</div>
              <p className="text-[11px] text-slate-400">
                All customer orders are compliant or no returns match the search.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] border-b border-slate-200">
                      <th className="py-2.5 px-3 whitespace-nowrap">Order</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Product</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Type</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredRequests.map((req) => {
                      const isRefund = req.requestType === 'refund';
                      const isReplacement = req.requestType === 'replacement';
                      const isExchange = req.requestType === 'exchange';

                      const getStatusBadgeStyle = (status: ReturnRequestStatus) => {
                        switch (status) {
                          case 'refund_processed':
                          case 'completed':
                            return 'bg-emerald-50 text-emerald-800 border-emerald-200';
                          case 'inspected_passed':
                            return 'bg-purple-50 text-purple-800 border-purple-200';
                          case 'pickup_scheduled':
                          case 'out_for_pickup':
                          case 'item_picked_up':
                            return 'bg-blue-50 text-blue-800 border-blue-200';
                          case 'approved':
                            return 'bg-indigo-50 text-indigo-800 border-indigo-200';
                          case 'rejected':
                            return 'bg-rose-50 text-rose-800 border-rose-200';
                          default:
                            return 'bg-amber-50 text-amber-800 border-amber-200';
                        }
                      };

                      const blockState = isRequestBlocked(req);
                      const typeLabel = blockState.openBoxBlocked
                        ? 'Open-Box'
                        : isRefund
                        ? 'Refund'
                        : isReplacement
                        ? 'Replacement'
                        : 'Exchange';

                      return (
                        <tr
                          key={req.id}
                          className={`transition-colors whitespace-nowrap ${
                            blockState.disabled ? 'bg-slate-50/80 opacity-75' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setViewingRequest(req)}
                              className="font-mono font-bold text-blue-600 hover:text-blue-800 text-xs hover:underline cursor-pointer truncate max-w-[140px]"
                              title={`${req.orderId} · ${req.id} · ${req.customerName}`}
                            >
                              {req.orderId}
                            </button>
                          </td>

                          <td className="py-2.5 px-3 align-middle whitespace-nowrap max-w-[240px]">
                            <span
                              className="text-xs text-slate-800 font-medium block truncate max-w-[220px]"
                              title={`${req.productName} (${formatINR(req.itemTotal)})`}
                            >
                              {req.productName}
                            </span>
                          </td>

                          <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase whitespace-nowrap ${
                                blockState.openBoxBlocked
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {typeLabel}
                            </span>
                          </td>

                          <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase whitespace-nowrap ${
                                blockState.openBoxBlocked
                                  ? 'bg-slate-100 text-slate-500 border-slate-200'
                                  : getStatusBadgeStyle(req.status)
                              }`}
                            >
                              {blockState.openBoxBlocked
                                ? 'Disabled'
                                : blockState.missingComplaint
                                ? 'No Request'
                                : req.status.replace(/_/g, ' ')}
                            </span>
                          </td>

                          <td className="py-2.5 px-3 align-middle text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5 flex-nowrap">
                              {blockState.disabled ? (
                                <span
                                  className="px-2.5 py-1 bg-slate-100 text-slate-500 border border-slate-200 rounded-lg text-[11px] font-semibold cursor-not-allowed whitespace-nowrap"
                                  title={
                                    blockState.openBoxBlocked
                                      ? 'Open-Box Delivery SKU — all options disabled'
                                      : 'Customer complaint or request required'
                                  }
                                >
                                  {blockState.openBoxBlocked ? 'Open-Box Disabled' : 'Disabled'}
                                </span>
                              ) : (
                                <>
                                  {['requested', 'approved'].includes(req.status) && (
                                    <button
                                      type="button"
                                      onClick={() => setActionModal({ type: 'approve_pickup', request: req })}
                                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                    >
                                      Schedule Pickup
                                    </button>
                                  )}

                                  {['pickup_scheduled', 'out_for_pickup', 'item_picked_up'].includes(req.status) && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const res = updateReturnRequestStatus(
                                          req.id,
                                          'inspected_passed',
                                          'Quality inspection passed. Item in acceptable condition for resolution.',
                                          currentUser.name
                                        );
                                        showToast(
                                          res.success ? `QC passed for ${req.orderId}` : res.message,
                                          res.success ? 'success' : 'error'
                                        );
                                      }}
                                      className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                    >
                                      Pass QC
                                    </button>
                                  )}

                                  {isRefund && ['inspected_passed'].includes(req.status) && (
                                    <button
                                      type="button"
                                      onClick={() => setActionModal({ type: 'process_refund', request: req })}
                                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                    >
                                      Refund
                                    </button>
                                  )}

                                  {(isReplacement || isExchange) && ['inspected_passed'].includes(req.status) && (
                                    <button
                                      type="button"
                                      onClick={() => setActionModal({ type: 'dispatch_replacement', request: req })}
                                      className="px-2.5 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                    >
                                      Dispatch
                                    </button>
                                  )}

                                  <select
                                    value={req.status}
                                    disabled={blockState.disabled}
                                    onChange={(e) => {
                                      const newStatus = e.target.value as ReturnRequestStatus;
                                      const res = updateReturnRequestStatus(
                                        req.id,
                                        newStatus,
                                        `Status updated to ${newStatus.replace(/_/g, ' ')}`,
                                        currentUser.name
                                      );
                                      showToast(
                                        res.success
                                          ? `${req.orderId}: ${newStatus.replace(/_/g, ' ')}`
                                          : res.message,
                                        res.success ? 'success' : 'error'
                                      );
                                    }}
                                    className="text-[11px] font-semibold px-2 py-1 bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none cursor-pointer max-w-[140px] truncate"
                                  >
                                    <option value="requested">Requested</option>
                                    <option value="approved">Approved</option>
                                    <option value="pickup_scheduled">Pickup Scheduled</option>
                                    <option value="item_picked_up">Item Picked Up</option>
                                    <option value="inspected_passed">QC Passed</option>
                                    <option value="refund_processed">Refunded</option>
                                    <option value="replacement_dispatched">Dispatched</option>
                                    <option value="completed">Completed</option>
                                    <option value="rejected">Rejected</option>
                                  </select>
                                </>
                              )}

                              <button
                                type="button"
                                onClick={() => setViewingRequest(req)}
                                className="px-2 py-1 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                              >
                                View
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: CATEGORY POLICY SETTINGS */}
      {/* ========================================================================= */}
      {activeTab === 'policies' && (
        <div className="space-y-4">
          <div className="p-4 bg-white border border-slate-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                Category-Specific Return Windows & Eligibility Rules
              </h3>
            </div>
            <span className="text-xs font-mono font-bold text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1 rounded-xl self-start sm:self-center">
              {categoryReturnPolicies.length} Active Categories Configured
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {categoryReturnPolicies.map((policy) => {
              const isNonReturnable = policy.policyType === 'non_returnable';

              return (
                <div
                  key={policy.categoryId}
                  className="p-4 bg-white border border-slate-200 hover:border-slate-300 rounded-2xl shadow-2xs transition-all flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-2.5">
                    {/* Header */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={`p-1.5 rounded-lg ${
                            isNonReturnable
                              ? 'bg-slate-100 text-slate-600'
                              : policy.policyType === 'exchange_only'
                              ? 'bg-purple-100 text-purple-700'
                              : policy.policyType === 'replacement_only'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {isNonReturnable ? (
                            <ShieldAlert className="w-4 h-4" />
                          ) : policy.policyType === 'exchange_only' ? (
                            <ArrowLeftRight className="w-4 h-4" />
                          ) : policy.policyType === 'replacement_only' ? (
                            <RefreshCw className="w-4 h-4" />
                          ) : (
                            <RotateCcw className="w-4 h-4" />
                          )}
                        </span>
                        <div>
                          <h4 className="text-sm font-black text-slate-900">{policy.categoryName}</h4>
                          <span className="text-[10px] font-mono text-slate-400">
                            Category ID: {policy.categoryId}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setEditingPolicy(policy)}
                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer transition-colors"
                        title="Edit Category Policy"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Window Days & Mode */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-900 border border-blue-200">
                        <Clock className="w-3 h-3 text-blue-600" />
                        <span>
                          {policy.windowDays > 0 ? `${policy.windowDays}-Day Return Window` : 'Non-Returnable (48h damage replacement)'}
                        </span>
                      </span>

                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 uppercase font-mono">
                        {policy.policyType.replace(/_/g, ' ')}
                      </span>

                      {policy.walletBonusPercentage > 0 && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200 px-2 py-0.5 rounded-md">
                          +{policy.walletBonusPercentage}% Wallet Bonus
                        </span>
                      )}
                    </div>

                    {policy.exemptionsNote && (
                      <p className="text-xs text-slate-600 leading-relaxed italic">
                        {policy.exemptionsNote}
                      </p>
                    )}

                    {/* Feature Matrix Badges */}
                    <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-bold">
                      <span
                        className={`px-2 py-0.5 rounded ${
                          policy.allowRefund
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {policy.allowRefund ? '✓ Refund Allowed' : '✗ No Refund'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded ${
                          policy.allowReplacement
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {policy.allowReplacement ? '✓ Replacement Allowed' : '✗ No Replacement'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded ${
                          policy.allowExchange
                            ? 'bg-purple-50 text-purple-800 border border-purple-200'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {policy.allowExchange ? '✓ Size/Color Exchange' : '✗ No Exchange'}
                      </span>
                      {policy.requiresOriginalPackaging && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                          Brand Box Req.
                        </span>
                      )}
                      {policy.requiresTagsIntact && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                          Tags Intact
                        </span>
                      )}
                      {policy.requiresPhotoProof && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                          Photos Req.
                        </span>
                      )}
                      {policy.requiresTechnicianInspection && (
                        <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                          Tech Doorstep Check
                        </span>
                      )}
                    </div>

                    {/* Condition Terms Preview */}
                    <div className="pt-2 border-t border-slate-100">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                        Condition Terms ({policy.termsAndConditions.length})
                      </span>
                      <ul className="text-[11px] text-slate-600 space-y-0.5 list-disc list-inside">
                        {policy.termsAndConditions.slice(0, 3).map((term: string, i: number) => (
                          <li key={i} className="truncate">
                            {term}
                          </li>
                        ))}
                        {policy.termsAndConditions.length > 3 && (
                          <li className="text-blue-600 font-semibold list-none">
                            +{policy.termsAndConditions.length - 3} more condition terms
                          </li>
                        )}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-mono">
                      Pickup Reverse Fee:{' '}
                      <strong className="text-slate-800 font-bold">
                        {policy.pickupFee > 0 ? formatINR(policy.pickupFee) : 'Free (₹0)'}
                      </strong>
                    </span>

                    <button
                      type="button"
                      onClick={() => setEditingPolicy(policy)}
                      className="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
                    >
                      Configure Terms
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: CUSTOMER TERMS & WINDOW RULES OVERVIEW */}
      {/* ========================================================================= */}
      {activeTab === 'terms_preview' && (
        <div className="space-y-4">
          <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
            <h3 className="text-sm sm:text-base font-black text-slate-900 mb-1">
              Customer Policy Disclosure & Standard Operating Procedures (SOP)
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-2">
              <div className="flex items-center gap-2 text-blue-700 font-bold text-xs uppercase">
                <Clock className="w-4 h-4" />
                <span>Return Window Countdown Timer</span>
              </div>
            </div>

            <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-2">
              <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase">
                <span>Wallet Refund +5% Bonus</span>
              </div>
            </div>

            <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-2">
              <div className="flex items-center gap-2 text-purple-700 font-bold text-xs uppercase">
                <ArrowLeftRight className="w-4 h-4" />
                <span>Hassle-Free Apparel Exchange</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: EDIT CATEGORY POLICY */}
      {/* ========================================================================= */}
      {editingPolicy && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 flex flex-col my-auto">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-blue-600" />
                <div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900">
                    Edit Policy: {editingPolicy.categoryName}
                  </h3>
                  <span className="text-[10px] font-mono text-slate-500">
                    Category: {editingPolicy.categoryId}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingPolicy(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Body */}
            <form onSubmit={handleSavePolicy} className="p-4 sm:p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Display Category Name *
                  </label>
                  <input
                    type="text"
                    value={editingPolicy.categoryName}
                    onChange={(e) => setEditingPolicy({ ...editingPolicy, categoryName: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-xl bg-white font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Policy Mode / Structure *
                  </label>
                  <select
                    value={editingPolicy.policyType}
                    onChange={(e) =>
                      setEditingPolicy({
                        ...editingPolicy,
                        policyType: e.target.value as ReturnPolicyType,
                      })
                    }
                    className="w-full p-2 border border-slate-300 rounded-xl bg-white font-medium"
                  >
                    <option value="refund_and_replacement">Refund & Replacement & Exchange</option>
                    <option value="replacement_only">Replacement Only (Defects/DOA)</option>
                    <option value="exchange_only">Exchange Only (Size/Color)</option>
                    <option value="non_returnable">Non-Returnable (Hygiene / Perishable)</option>
                    <option value="inspection_required_return">Technician Doorstep Inspection Required</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Return Window (Days) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="90"
                    value={editingPolicy.windowDays}
                    onChange={(e) =>
                      setEditingPolicy({
                        ...editingPolicy,
                        windowDays: parseInt(e.target.value) || 0,
                      })
                    }
                    className="w-full p-2 border border-slate-300 rounded-xl bg-white font-mono"
                    required
                  />
                  <span className="text-[10px] text-slate-400">Set 0 for non-returnable items</span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Wallet Credit Bonus (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="20"
                    value={editingPolicy.walletBonusPercentage}
                    onChange={(e) =>
                      setEditingPolicy({
                        ...editingPolicy,
                        walletBonusPercentage: parseInt(e.target.value) || 0,
                      })
                    }
                    className="w-full p-2 border border-slate-300 rounded-xl bg-white font-mono"
                  />
                  <span className="text-[10px] text-slate-400">Extra % given when refund to wallet</span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Pickup Fee (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editingPolicy.pickupFee}
                    onChange={(e) =>
                      setEditingPolicy({
                        ...editingPolicy,
                        pickupFee: parseInt(e.target.value) || 0,
                      })
                    }
                    className="w-full p-2 border border-slate-300 rounded-xl bg-white font-mono"
                  />
                  <span className="text-[10px] text-slate-400">0 for 100% free returns</span>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Exemption / Terms Note
                </label>
                <textarea
                  value={editingPolicy.exemptionsNote || ''}
                  onChange={(e) =>
                    setEditingPolicy({ ...editingPolicy, exemptionsNote: e.target.value })
                  }
                  rows={2}
                  className="w-full p-2 border border-slate-300 rounded-xl bg-white font-medium"
                />
              </div>

              {/* Toggles */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="font-bold text-slate-800 block text-xs">
                  Permitted Resolutions & Mandatory Requirements
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingPolicy.allowRefund}
                      onChange={(e) =>
                        setEditingPolicy({ ...editingPolicy, allowRefund: e.target.checked })
                      }
                      className="rounded text-blue-600"
                    />
                    <span className="text-slate-700">Allow Refund</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingPolicy.allowReplacement}
                      onChange={(e) =>
                        setEditingPolicy({ ...editingPolicy, allowReplacement: e.target.checked })
                      }
                      className="rounded text-blue-600"
                    />
                    <span className="text-slate-700">Allow Replacement</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingPolicy.allowExchange}
                      onChange={(e) =>
                        setEditingPolicy({ ...editingPolicy, allowExchange: e.target.checked })
                      }
                      className="rounded text-blue-600"
                    />
                    <span className="text-slate-700">Allow Size/Color Exchange</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingPolicy.requiresOriginalPackaging}
                      onChange={(e) =>
                        setEditingPolicy({ ...editingPolicy, requiresOriginalPackaging: e.target.checked })
                      }
                      className="rounded text-blue-600"
                    />
                    <span className="text-slate-700">Require Original Box</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingPolicy.requiresTagsIntact}
                      onChange={(e) =>
                        setEditingPolicy({ ...editingPolicy, requiresTagsIntact: e.target.checked })
                      }
                      className="rounded text-blue-600"
                    />
                    <span className="text-slate-700">Require Tags Intact</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingPolicy.requiresPhotoProof}
                      onChange={(e) =>
                        setEditingPolicy({ ...editingPolicy, requiresPhotoProof: e.target.checked })
                      }
                      className="rounded text-blue-600"
                    />
                    <span className="text-slate-700">Require Photo Proof</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer col-span-2">
                    <input
                      type="checkbox"
                      checked={editingPolicy.requiresTechnicianInspection}
                      onChange={(e) =>
                        setEditingPolicy({
                          ...editingPolicy,
                          requiresTechnicianInspection: e.target.checked,
                        })
                      }
                      className="rounded text-blue-600"
                    />
                    <span className="text-slate-700">
                      Technician Doorstep Inspection Required
                    </span>
                  </label>
                </div>
              </div>

              {/* Conditions & Terms Checklist */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Conditions & Terms Checklist (Shown to customer before submitting)
                </label>
                <div className="space-y-1.5 mb-2">
                  {editingPolicy.termsAndConditions.map((term: string, idx: number) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 p-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px]"
                    >
                      <span className="text-slate-700">{term}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveConditionTerm(idx)}
                        className="text-rose-500 hover:text-rose-700 cursor-pointer p-0.5"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newConditionTerm}
                    onChange={(e) => setNewConditionTerm(e.target.value)}
                    placeholder="Add a condition (e.g. Unworn with original price tags)"
                    className="flex-1 p-2 border border-slate-300 rounded-xl bg-white text-xs"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddConditionTerm();
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleAddConditionTerm}
                    className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    + Add Term
                  </button>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPolicy(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
                >
                  Save Policy Settings
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: ACTION MODALS (Approve Pickup / Process Refund / Dispatch / Reject) */}
      {/* ========================================================================= */}
      {actionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {actionModal.type === 'approve_pickup' ? (
                  <Truck className="w-5 h-5 text-blue-600" />
                ) : actionModal.type === 'process_refund' ? (
                  <Wallet className="w-5 h-5 text-emerald-600" />
                ) : actionModal.type === 'dispatch_replacement' ? (
                  <RefreshCw className="w-5 h-5 text-purple-600" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-600" />
                )}
                <h3 className="text-sm font-black text-slate-900">
                  {actionModal.type === 'approve_pickup'
                    ? 'Schedule Doorstep Pickup'
                    : actionModal.type === 'process_refund'
                    ? 'Process Customer Refund'
                    : actionModal.type === 'dispatch_replacement'
                    ? 'Dispatch Replacement Item'
                    : 'Reject Return Request'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content based on type */}
            <div className="p-4 text-xs space-y-3">
              {/* Common request info */}
              <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <div className="flex justify-between">
                  <span className="font-mono font-bold text-slate-800">{actionModal.request.id}</span>
                  <span className="font-mono font-bold text-slate-900">
                    {formatINR(actionModal.request.itemTotal)}
                  </span>
                </div>
                <div className="text-slate-700 font-medium">{actionModal.request.productName}</div>
                <div className="text-[11px] text-slate-500">
                  Customer: {actionModal.request.customerName} ({actionModal.request.customerPhone})
                </div>
              </div>

              {/* Form 1: Approve Pickup */}
              {actionModal.type === 'approve_pickup' && (
                <form onSubmit={handleApprovePickupSubmit} className="space-y-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Pickup Date *</label>
                    <input
                      type="date"
                      value={pickupDate}
                      onChange={(e) => setPickupDate(e.target.value)}
                      className="w-full p-2 border border-slate-300 rounded-xl bg-white"
                      required
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Time Window *</label>
                    <select
                      value={pickupSlot}
                      onChange={(e) => setPickupSlot(e.target.value)}
                      className="w-full p-2 border border-slate-300 rounded-xl bg-white"
                    >
                      <option value="09:00 AM - 12:00 PM">Morning (09:00 AM - 12:00 PM)</option>
                      <option value="12:00 PM - 04:00 PM">Afternoon (12:00 PM - 04:00 PM)</option>
                      <option value="04:00 PM - 08:00 PM">Evening (04:00 PM - 08:00 PM)</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Assign In-House Delivery Rider *
                    </label>
                    <select
                      value={assignedRiderId}
                      onChange={(e) => setAssignedRiderId(e.target.value)}
                      className="w-full p-2 border border-slate-300 rounded-xl bg-white"
                    >
                      {ridersList.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.phone}) - {r.outletName || 'Hub'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActionModal(null)}
                      className="px-3 py-1.5 border border-slate-300 rounded-xl font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold"
                    >
                      Confirm Pickup
                    </button>
                  </div>
                </form>
              )}

              {/* Form 2: Process Refund */}
              {actionModal.type === 'process_refund' && (
                <form onSubmit={handleProcessRefundSubmit} className="space-y-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Disbursement Method *
                    </label>
                    <select
                      value={refundMethod}
                      onChange={(e) => setRefundMethod(e.target.value as any)}
                      className="w-full p-2 border border-slate-300 rounded-xl bg-white font-medium"
                    >
                      <option value="wallet_credits">
                        JE Cash Credit (+5% bonus extra incentive)
                      </option>
                      <option value="bank_transfer_upi">Direct UPI Transfer to Linked Mobile</option>
                      <option value="original_payment">Original Payment Mode / Bank Account</option>
                    </select>
                  </div>

                  {refundMethod === 'wallet_credits' && (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-[11px] space-y-1">
                      <div className="flex items-center gap-1 font-bold">
                        <span>Includes 5% JE Cash Bonus Credit!</span>
                      </div>
                      <p>
                        Total to be credited to customer JE Cash balance:{' '}
                        <strong>
                          {formatINR(Math.round(actionModal.request.itemTotal * 1.05))}
                        </strong>{' '}
                        (Item {formatINR(actionModal.request.itemTotal)} + ₹
                        {Math.round(actionModal.request.itemTotal * 0.05)} bonus).
                      </p>
                    </div>
                  )}

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Settlement Notes / Transaction Ref
                    </label>
                    <input
                      type="text"
                      value={refundNotes}
                      onChange={(e) => setRefundNotes(e.target.value)}
                      placeholder="e.g. Approved by QC inspector, UTR10294829"
                      className="w-full p-2 border border-slate-300 rounded-xl bg-white"
                    />
                  </div>

                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActionModal(null)}
                      className="px-3 py-1.5 border border-slate-300 rounded-xl font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold"
                    >
                      Disburse Refund
                    </button>
                  </div>
                </form>
              )}

              {/* Form 3: Dispatch Replacement */}
              {actionModal.type === 'dispatch_replacement' && (
                <form onSubmit={handleDispatchReplacementSubmit} className="space-y-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Replacement Dispatch AWB / Tracking Code *
                    </label>
                    <input
                      type="text"
                      value={replacementTrackingNumber}
                      onChange={(e) => setReplacementTrackingNumber(e.target.value)}
                      placeholder="e.g. EXPR-DEL-984210"
                      className="w-full p-2 border border-slate-300 rounded-xl bg-white font-mono"
                    />
                  </div>

                  {actionModal.request.exchangeOptions && (
                    <div className="p-2.5 bg-purple-50 border border-purple-200 rounded-xl text-purple-900 text-[11px]">
                      <strong>Fulfill Exchange Variant:</strong>{' '}
                      {actionModal.request.exchangeOptions.requestedSize &&
                        `Size: ${actionModal.request.exchangeOptions.requestedSize}`}
                      {actionModal.request.exchangeOptions.requestedColor &&
                        ` | Color: ${actionModal.request.exchangeOptions.requestedColor}`}
                    </div>
                  )}

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Dispatch Notes
                    </label>
                    <input
                      type="text"
                      value={replacementNotes}
                      onChange={(e) => setReplacementNotes(e.target.value)}
                      placeholder="e.g. Fresh sealed unit packed with QC check"
                      className="w-full p-2 border border-slate-300 rounded-xl bg-white"
                    />
                  </div>

                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActionModal(null)}
                      className="px-3 py-1.5 border border-slate-300 rounded-xl font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold"
                    >
                      Confirm Dispatch
                    </button>
                  </div>
                </form>
              )}

              {/* Form 4: Reject Request */}
              {actionModal.type === 'reject' && (
                <form onSubmit={handleRejectSubmit} className="space-y-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Reason for Rejection *
                    </label>
                    <textarea
                      rows={3}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Specify reason (e.g. Item returned without brand tags and shows heavy usage, exceeding policy terms)"
                      className="w-full p-2 border border-slate-300 rounded-xl bg-white"
                      required
                    />
                  </div>

                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActionModal(null)}
                      className="px-3 py-1.5 border border-slate-300 rounded-xl font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold"
                    >
                      Confirm Rejection
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: VIEW ORDER RETURN & REFUND FULL DETAILS */}
      {/* ========================================================================= */}
      {viewingRequest && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="p-4 bg-white text-slate-900 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/80 text-[#0F7652] shrink-0">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-semibold font-mono tracking-tight text-slate-900 truncate">
                      {viewingRequest.orderId}
                    </h3>
                    <span className="text-xs font-medium text-[#0F7652] capitalize">
                      · {viewingRequest.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Request ID: {viewingRequest.id} · Placed {new Date(viewingRequest.requestedAt).toLocaleDateString('en-IN')}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setViewingRequest(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
              {/* Product and Value */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Product &amp; Refund Amount
                </span>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{viewingRequest.productName}</h4>
                    <div className="text-slate-500 text-[11px]">
                      Quantity: <strong>{viewingRequest.quantity}</strong> • Category: <strong>{viewingRequest.categoryName}</strong>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-black text-sm text-slate-900">
                      {formatINR(viewingRequest.itemTotal)}
                    </div>
                    <div className="text-[10px] font-bold text-emerald-700">
                      Refund Value: {formatINR(viewingRequest.refundAmount)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Customer and Pickup Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Customer Details
                  </span>
                  <div className="font-bold text-slate-900">{viewingRequest.customerName}</div>
                  <div className="text-slate-600 font-mono text-[11px]">{viewingRequest.customerPhone}</div>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Pickup Schedule &amp; Address
                  </span>
                  <div className="font-bold text-slate-900">
                    {viewingRequest.pickupSlot || 'Pending schedule'}
                  </div>
                  <div className="text-slate-600 text-[11px] leading-relaxed truncate">
                    {viewingRequest.pickupAddress}
                  </div>
                </div>
              </div>

              {/* Return Reason */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Return Reason
                </span>
                <div className="font-bold text-amber-900 uppercase">
                  {viewingRequest.reason.replace(/_/g, ' ')}
                </div>
                {viewingRequest.reasonDescription && (
                  <p className="text-slate-700 italic pt-0.5">"{viewingRequest.reasonDescription}"</p>
                )}
              </div>

              {/* Unboxing Video & Proof Images */}
              {(viewingRequest.unboxingVideoUrl ||
                viewingRequest.unboxingVideoName ||
                (viewingRequest.evidenceImages && viewingRequest.evidenceImages.length > 0)) && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Evidence &amp; Proof
                  </span>
                  {getSafeExternalUrl(viewingRequest.unboxingVideoUrl) && (
                    <a
                      href={getSafeExternalUrl(viewingRequest.unboxingVideoUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg font-bold text-xs hover:bg-blue-100"
                    >
                      <span>Watch Unboxing Video</span>
                    </a>
                  )}

                  {viewingRequest.evidenceImages && viewingRequest.evidenceImages.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto pt-1">
                      {viewingRequest.evidenceImages.map((img: string, i: number) => {
                        const safeImgSrc = getSafeImageSrc(img);
                        const safeImgHref = getSafeExternalUrl(img);
                        if (!safeImgSrc) return null;
                        return safeImgHref ? (
                          <a
                            key={i}
                            href={safeImgHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-14 h-14 rounded-lg overflow-hidden border border-slate-200 shrink-0 block hover:opacity-80"
                          >
                            <img src={safeImgSrc} alt="Proof" className="w-full h-full object-cover" />
                          </a>
                        ) : (
                          <div
                            key={i}
                            className="w-14 h-14 rounded-lg overflow-hidden border border-slate-200 shrink-0"
                          >
                            <img src={safeImgSrc} alt="Proof" className="w-full h-full object-cover" />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div className="p-3.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setViewingRequest(null)}
                className="px-4 py-2 border border-slate-300 bg-white text-slate-700 rounded-xl font-bold cursor-pointer hover:bg-slate-50 text-xs"
              >
                Close
              </button>

              <div className="flex items-center gap-2">
                {['requested', 'approved'].includes(viewingRequest.status) && (
                  <button
                    type="button"
                    onClick={() => {
                      const req = viewingRequest;
                      setViewingRequest(null);
                      setActionModal({ type: 'approve_pickup', request: req });
                    }}
                    className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Schedule Pickup
                  </button>
                )}

                {['inspected_passed'].includes(viewingRequest.status) && viewingRequest.requestType === 'refund' && (
                  <button
                    type="button"
                    onClick={() => {
                      const req = viewingRequest;
                      setViewingRequest(null);
                      setActionModal({ type: 'process_refund', request: req });
                    }}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Disburse Refund
                  </button>
                )}

                {!['refund_processed', 'completed', 'rejected'].includes(viewingRequest.status) && (
                  <button
                    type="button"
                    onClick={() => {
                      const req = viewingRequest;
                      setViewingRequest(null);
                      setActionModal({ type: 'reject', request: req });
                    }}
                    className="px-3 py-2 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer hover:bg-rose-100"
                  >
                    Reject
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
