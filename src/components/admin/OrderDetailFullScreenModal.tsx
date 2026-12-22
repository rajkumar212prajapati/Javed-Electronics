import React, { useState } from 'react';
import { Order, OrderStatus, ORDER_STATUS_PROGRESSION_RANK, CustomerSegment, CUSTOMER_SEGMENT_CONFIGS } from '../../types';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { formatINR } from '../../utils/currency';
import { getSafeExternalUrl } from '../../utils/safeUrl';
import {
  X,
  Check,
  Printer,
  Truck,
  CheckCircle2,
  Clock,
  RotateCcw,
  Package,
  User,
  Phone,
  MapPin,
  Calendar,
  CreditCard,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  ChevronRight,
  Send,
  Boxes,
  UserCheck,
  RefreshCw,
  History,
} from 'lucide-react';

interface OrderDetailFullScreenModalProps {
  order: Order;
  isOpen: boolean;
  onClose: () => void;
  onStatusUpdate: (newStatus: OrderStatus, note: string) => void;
  onOpenInvoice?: () => void;
  onOpenDispatch?: () => void;
  onOpenCodCollect?: () => void;
}

export const OrderDetailFullScreenModal: React.FC<OrderDetailFullScreenModalProps> = ({
  order,
  isOpen,
  onClose,
  onStatusUpdate,
  onOpenInvoice,
  onOpenDispatch,
  onOpenCodCollect,
}) => {
  const {
    orders,
    wmsStaff,
    onDutyPackers,
    ridersList,
    onDutyRiders,
    assignOrReassignPacker,
    assignOrReassignRider,
    getCustomerSegment,
    updateCustomerSegment,
    settings,
    completeCustomerCounterPickup,
    dispatchOrderToRiderAtCounter,
    approveDeliveryWithoutOtp,
    rejectDeliveryWithoutOtp,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  const currentOrder = orders.find((o) => o.id === order.id) || order;

  const [selectedStatus, setSelectedStatus] = useState<OrderStatus>(currentOrder.orderStatus);
  const [statusNote, setStatusNote] = useState<string>('');
  const [showStatusUpdateConfirm, setShowStatusUpdateConfirm] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showPodRejectForm, setShowPodRejectForm] = useState(false);
  const [podRejectReason, setPodRejectReason] = useState(
    'Unclear or unverifiable POD photo. Rider must collect OTP.'
  );

  // Packer assignment/reassignment state
  const [showPackerModal, setShowPackerModal] = useState(false);
  const [targetPackerId, setTargetPackerId] = useState<string>(currentOrder.assignedPackerId || '');
  const [packerReason, setPackerReason] = useState<string>('');

  // Rider assignment/reassignment state
  const [showRiderModal, setShowRiderModal] = useState(false);
  const [targetRiderId, setTargetRiderId] = useState<string>(
    currentOrder.assignedDeliveryStaffId || currentOrder.dispatchDetails?.riderId || ''
  );
  const [riderReason, setRiderReason] = useState<string>('');
  const [showReassignHistory, setShowReassignHistory] = useState(false);

  // Counter 8-Digit Verification State inside Order Detail Modal
  const [entered8DigitCode, setEntered8DigitCode] = useState<string>('');
  const [counterPaymentMode, setCounterPaymentMode] = useState<string>('Cash at Counter');
  const [confirmPaymentReceived, setConfirmPaymentReceived] = useState<boolean>(true);
  const [counterActionMsg, setCounterActionMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  if (!isOpen) return null;

  const currentRank = ORDER_STATUS_PROGRESSION_RANK[currentOrder.orderStatus] || 0;
  const isTerminalLocked = ['cancelled', 'returned', 'refunded'].includes(
    currentOrder.orderStatus
  );
  const isDeliveredLocked = currentOrder.orderStatus === 'delivered';

  // Resolve assigned packer details
  const assignedPackerStaff = currentOrder.assignedPackerId
    ? wmsStaff.find((s) => s.id === currentOrder.assignedPackerId)
    : null;
  const assignedPackerDisplayName =
    assignedPackerStaff?.name ||
    currentOrder.assignedPackerName ||
    (currentOrder.assignedPackerId ? `Packer (${currentOrder.assignedPackerId})` : null);

  // Resolve assigned rider details
  const assignedRiderStaff = (currentOrder.assignedDeliveryStaffId || currentOrder.dispatchDetails?.riderId)
    ? ridersList.find((r) => r.id === (currentOrder.assignedDeliveryStaffId || currentOrder.dispatchDetails?.riderId))
    : null;
  const assignedRiderDisplayName =
    assignedRiderStaff?.name ||
    currentOrder.deliveryStaffName ||
    currentOrder.dispatchDetails?.riderName ||
    (currentOrder.assignedDeliveryStaffId ? `Rider (${currentOrder.assignedDeliveryStaffId})` : null);

  const isStatusOptionDisabled = (statusVal: OrderStatus) => {
    if (isTerminalLocked) return true;
    if (statusVal === currentOrder.orderStatus) return true;
    if (isDeliveredLocked) {
      return !['return_requested', 'returned', 'refund_pending', 'refunded'].includes(statusVal);
    }
    const targetRank = ORDER_STATUS_PROGRESSION_RANK[statusVal] || 0;
    if (targetRank < currentRank && statusVal !== 'cancelled' && statusVal !== 'returned') {
      return true;
    }
    if (statusVal === 'packed') return true; // WMS exclusive
    return false;
  };

  const handleApplyStatusChange = () => {
    if (isTerminalLocked) {
      setFeedback('This order status is permanently locked and cannot be changed.');
      return;
    }
    if (selectedStatus === currentOrder.orderStatus) {
      setFeedback('Status is already set to ' + selectedStatus.replace(/_/g, ' '));
      setTimeout(() => setFeedback(null), 3000);
      return;
    }
    if (isStatusOptionDisabled(selectedStatus)) {
      setFeedback('This status is already completed or locked and cannot be selected.');
      return;
    }
    // In-house rider dispatch MUST go through Rider OTP verification
    const isExpressCarrier = currentOrder.dispatchDetails?.fulfillmentType === 'express_partner';
    if (
      (selectedStatus === 'out_for_delivery' || selectedStatus === 'assigned_to_delivery') &&
      currentOrder.deliveryType !== 'store_pickup' &&
      !isExpressCarrier &&
      !currentOrder.counterDispatchedToRiderAt
    ) {
      setFeedback('Rider OTP is required to mark dispatch for an in-house rider order. Please use Dispatch / Counter 8-Digit Rider OTP.');
      if (onOpenDispatch) {
        onOpenDispatch();
      }
      return;
    }
    const label = selectedStatus.replace(/_/g, ' ');
    void confirmAction({
      action: `update order ${currentOrder.id} status from "${currentOrder.orderStatus.replace(/_/g, ' ')}" to "${label}"`,
      module: 'order_management',
      targetId: currentOrder.id,
      variant: selectedStatus === 'cancelled' || selectedStatus === 'returned' ? 'danger' : 'default',
      acknowledgementText:
        'I consent and acknowledge that once this order status is updated, it will be locked and cannot be reverted or changed back.',
      onConfirm: () => {
        const noteToSubmit = statusNote.trim() || `Status updated to ${label}`;
        onStatusUpdate(selectedStatus, noteToSubmit);
        setFeedback(`Order status updated to ${label} and locked!`);
        setShowStatusUpdateConfirm(false);
        setStatusNote('');
        setTimeout(() => setFeedback(null), 3000);
        return { success: true, message: `Order ${currentOrder.id} status updated to ${label} and locked.` };
      },
    });
  };

  const handleConfirmPackerAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetPackerId) {
      setFeedback('Please select a packer to assign.');
      return;
    }
    const packerName = wmsStaff.find((s) => s.id === targetPackerId)?.name || targetPackerId;
    void confirmAction({
      action: `assign packer "${packerName}" to order ${currentOrder.id}`,
      module: 'order_management',
      targetId: currentOrder.id,
      onConfirm: () => {
        const res = assignOrReassignPacker(currentOrder.id, targetPackerId, packerReason);
        setFeedback(res.message);
        setShowPackerModal(false);
        setPackerReason('');
        setTimeout(() => setFeedback(null), 4000);
        return res;
      },
    });
  };

  const handleConfirmRiderAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetRiderId) {
      setFeedback('Please select a rider to assign.');
      return;
    }
    const riderName = ridersList.find((r) => r.id === targetRiderId)?.name || targetRiderId;
    void confirmAction({
      action: `assign rider "${riderName}" to order ${currentOrder.id}`,
      module: 'delivery_dispatch',
      targetId: currentOrder.id,
      onConfirm: () => {
        const res = assignOrReassignRider(currentOrder.id, targetRiderId, riderReason);
        setFeedback(res.message);
        setShowRiderModal(false);
        setRiderReason('');
        setTimeout(() => setFeedback(null), 4000);
        return res;
      },
    });
  };

  const getStatusBadgeStyle = (status: OrderStatus) => {
    switch (status) {
      case 'delivered':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'out_for_delivery':
      case 'assigned_to_delivery':
        return 'bg-indigo-50 text-indigo-800 border-indigo-200';
      case 'packed':
      case 'confirmed':
      case 'in_progress':
        return 'bg-blue-50 text-blue-800 border-blue-200';
      case 'cancelled':
      case 'returned':
        return 'bg-rose-50 text-rose-800 border-rose-200';
      case 'payment_verifying':
      case 'awaiting_whatsapp_confirmation':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const statusOptions: { value: OrderStatus; label: string }[] = [
    { value: 'pending', label: 'Pending' },
    { value: 'payment_verifying', label: 'Payment Verifying' },
    { value: 'in_progress', label: 'In Progress' },
    { value: 'confirmed', label: 'Confirmed' },
    { value: 'packed', label: 'Packed' },
    { value: 'assigned_to_delivery', label: 'Assigned to Rider' },
    { value: 'out_for_delivery', label: 'Out for Delivery' },
    { value: 'delivered', label: 'Delivered' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: 'return_requested', label: 'Return Requested' },
    { value: 'returned', label: 'Returned to Store' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-white w-screen h-screen flex flex-col overflow-hidden">
      {/* Top Header Bar */}
      <header className="bg-slate-900 text-white px-4 sm:px-6 py-3.5 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-slate-800 text-blue-400 shrink-0 border border-slate-700">
            <Package className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-black tracking-tight text-white truncate">
                {order.id}
              </h1>
              <span
                className={`text-[10px] sm:text-xs font-bold px-2.5 py-0.5 rounded-full border uppercase tracking-wider ${getStatusBadgeStyle(
                  order.orderStatus
                )}`}
              >
                {order.orderStatus.replace(/_/g, ' ')}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              Placed on {new Date(order.createdAt).toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })} • {order.items.length} {order.items.length === 1 ? 'item' : 'items'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenInvoice && (
            <button
              type="button"
              onClick={onOpenInvoice}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4 text-slate-300" />
              <span className="hidden sm:inline">Print Invoice</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title="Close Full Screen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Content Body */}
      <div className="flex-1 overflow-y-auto bg-slate-50 p-3 sm:p-6">
        <div className="max-w-6xl mx-auto space-y-4 sm:space-y-6">
          {/* Feedback banner */}
          {feedback && (
            <div className="p-3 bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold flex items-center justify-between">
              <span>{feedback}</span>
              <button onClick={() => setFeedback(null)}>✕</button>
            </div>
          )}

          {/* Pending Delivery Approval Without OTP (Compulsory POD Review by Store) */}
          {currentOrder.otpBypassRequest?.status === 'pending_approval' && (
            <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center font-black text-lg">
                    ⚠️
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300">
                      Customer Denied OTP at Doorstep
                    </span>
                    <h3 className="text-base font-black text-slate-900 mt-0.5">
                      Rider Requested Delivery Approval (Compulsory POD Attached)
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const res = approveDeliveryWithoutOtp(
                        currentOrder.id,
                        'Store Manager approved delivery after inspecting compulsory POD photo.'
                      );
                      setFeedback(res.message);
                    }}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-xl cursor-pointer shadow-xs flex items-center gap-1.5 transition-colors"
                  >
                    <Check className="w-4 h-4" />
                    <span>Approve &amp; Mark Delivered</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPodRejectForm(true);
                      setPodRejectReason('Unclear or unverifiable POD photo. Rider must collect OTP.');
                    }}
                    className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer shadow-xs flex items-center gap-1.5 transition-colors"
                  >
                    <X className="w-4 h-4" />
                    <span>Reject Request</span>
                  </button>
                </div>
              </div>

              {showPodRejectForm && (
                <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                  <label className="block text-xs font-bold text-rose-900">
                    Enter rejection reason for rider
                  </label>
                  <input
                    type="text"
                    value={podRejectReason}
                    onChange={(e) => setPodRejectReason(e.target.value)}
                    placeholder="Reason for rejecting OTP bypass..."
                    className="w-full px-3 py-2 text-xs bg-white border border-rose-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-400"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPodRejectForm(false)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = podRejectReason.trim();
                        if (!trimmed) return;
                        const res = rejectDeliveryWithoutOtp(currentOrder.id, trimmed);
                        setShowPodRejectForm(false);
                        setFeedback(res.message);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Confirm Rejection
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-amber-200 text-xs">
                <div className="space-y-2">
                  <div className="flex justify-between py-1 border-b border-amber-100">
                    <span className="text-slate-600">Assigned Rider:</span>
                    <span className="font-bold text-slate-900">
                      {currentOrder.otpBypassRequest.riderName} ({currentOrder.otpBypassRequest.riderPhone || 'No phone'})
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-amber-100">
                    <span className="text-slate-600">Requested Timestamp:</span>
                    <span className="font-mono font-bold text-slate-800">
                      {new Date(currentOrder.otpBypassRequest.requestedAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-amber-100">
                    <span className="text-slate-600">Protocol Reason:</span>
                    <span className="font-semibold text-rose-700">
                      {currentOrder.otpBypassRequest.reason}
                    </span>
                  </div>
                  {currentOrder.otpBypassRequest.collectedAmount !== undefined && (
                    <div className="flex justify-between py-1 border-b border-amber-100">
                      <span className="text-slate-600">COD Cash/UPI Collected:</span>
                      <span className="font-mono font-black text-slate-900">
                        {formatINR(currentOrder.otpBypassRequest.collectedAmount)} ({currentOrder.otpBypassRequest.paymentMethodCollected})
                      </span>
                    </div>
                  )}
                  <div className="pt-1">
                    <span className="text-slate-600 block text-[11px] mb-0.5 font-bold">
                      Rider Notes:
                    </span>
                    <p className="p-2.5 bg-white rounded-xl border border-amber-200 text-slate-800 text-xs italic">
                      "{currentOrder.otpBypassRequest.note}"
                    </p>
                  </div>
                </div>

                <div>
                  <span className="text-slate-700 block font-bold mb-1.5 text-xs">
                    Compulsory Proof of Delivery (POD) Photo:
                  </span>
                  <div className="relative rounded-xl overflow-hidden border-2 border-amber-400 bg-black aspect-video flex items-center justify-center max-h-52">
                    <img
                      src={currentOrder.otpBypassRequest.podImageUrl}
                      alt="Compulsory POD Photo"
                      className="w-full h-full object-contain"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Order Status & WMS Exclusive Workflow Status Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                  Order Status
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-xs font-black px-3 py-1 rounded-full border uppercase tracking-wider ${getStatusBadgeStyle(
                      currentOrder.orderStatus
                    )}`}
                  >
                    {currentOrder.orderStatus.replace(/_/g, ' ')}
                  </span>
                  {currentOrder.packetId && (
                    <span className="text-xs font-mono font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded border border-indigo-200">
                      Packet ID: {currentOrder.packetId}
                    </span>
                  )}
                  {currentOrder.pickupCounterNumber && (
                    <span className="text-xs font-bold bg-amber-50 text-amber-800 px-2 py-0.5 rounded border border-amber-200">
                      {currentOrder.pickupCounterNumber}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3.5 py-2 rounded-xl text-slate-600 text-xs">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  <strong>FullfilmentOS Policy:</strong> Packing is strictly handled via FullfilmentOS or Packer App. Delivery is authorized via OTP or Store POD verification.
                </span>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setTargetPackerId(currentOrder.assignedPackerId || onDutyPackers[0]?.id || '');
                  setPackerReason('');
                  setShowPackerModal(true);
                }}
                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 transition-colors"
              >
                <Boxes className="w-3.5 h-3.5 text-emerald-600" />
                <span>{assignedPackerDisplayName ? 'Reassign Packer' : 'Assign Packer'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTargetRiderId(
                    currentOrder.assignedDeliveryStaffId ||
                      currentOrder.dispatchDetails?.riderId ||
                      onDutyRiders[0]?.id ||
                      ridersList[0]?.id ||
                      ''
                  );
                  setRiderReason('');
                  setShowRiderModal(true);
                }}
                className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 transition-colors"
              >
                <Truck className="w-3.5 h-3.5 text-indigo-600" />
                <span>{assignedRiderDisplayName ? 'Reassign Rider' : 'Assign Rider / Courier'}</span>
              </button>

              {onOpenCodCollect &&
                (currentOrder.paymentMethod === 'cod' || currentOrder.dispatchDetails?.isCod) &&
                currentOrder.paymentStatus !== 'verified_paid' && (
                  <button
                    type="button"
                    onClick={onOpenCodCollect}
                    className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Record COD Collection</span>
                  </button>
                )}

              {!isDeliveredLocked && !isTerminalLocked ? (
                <button
                  type="button"
                  onClick={() => {
                    void confirmAction({
                      action: `mark order ${currentOrder.id} as Delivered`,
                      module: 'order_management',
                      targetId: currentOrder.id,
                      acknowledgementText:
                        'I consent and acknowledge that once marked Delivered, this status will be auto-locked and cannot be changed back.',
                      onConfirm: () => {
                        onStatusUpdate('delivered', 'Marked Delivered in Order Full Screen View');
                        setSelectedStatus('delivered');
                        setFeedback('Order marked Delivered and locked!');
                        setTimeout(() => setFeedback(null), 3000);
                        return { success: true, message: `Order ${currentOrder.id} marked Delivered and locked.` };
                      },
                    });
                  }}
                  className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Mark as Delivered</span>
                </button>
              ) : (
                <span className="px-3 py-1.5 bg-slate-100 text-slate-500 border border-slate-200 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-not-allowed">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Status Locked ({currentOrder.orderStatus.replace(/_/g, ' ')})</span>
                </span>
              )}
            </div>

            {/* Controlled Status Update Bar (Consent + Auto-Disable Once Updated) */}
            <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-2">
                <select
                  value={selectedStatus}
                  disabled={isTerminalLocked}
                  onChange={(e) => setSelectedStatus(e.target.value as OrderStatus)}
                  className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed cursor-pointer"
                >
                  {statusOptions.map((opt) => {
                    const disabled = isStatusOptionDisabled(opt.value);
                    return (
                      <option key={opt.value} value={opt.value} disabled={disabled}>
                        {opt.label}
                        {opt.value === currentOrder.orderStatus
                          ? ' (Current — Locked)'
                          : opt.value === 'packed'
                          ? ' (WMS Only)'
                          : disabled
                          ? ' (Locked)'
                          : ''}
                      </option>
                    );
                  })}
                </select>
                <input
                  type="text"
                  disabled={isTerminalLocked || selectedStatus === currentOrder.orderStatus}
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder={
                    isTerminalLocked
                      ? 'Status permanently locked'
                      : 'Optional note for status audit log...'
                  }
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                />
              </div>
              <button
                type="button"
                disabled={
                  isTerminalLocked ||
                  selectedStatus === currentOrder.orderStatus ||
                  isStatusOptionDisabled(selectedStatus)
                }
                onClick={handleApplyStatusChange}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white rounded-lg text-xs font-bold cursor-pointer shrink-0 transition-colors"
              >
                {isTerminalLocked
                  ? 'Status Locked'
                  : selectedStatus === currentOrder.orderStatus
                  ? 'Already Updated (Locked)'
                  : 'Update Status'}
              </button>
            </div>
          </div>

          {/* ==================================================================== */}
          {/* ASSIGNED PEOPLE CARD: PACKER & RIDER NAMES SHOWN PROMINENTLY */}
          {/* ==================================================================== */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-blue-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Assigned Operations Team (Packer & Rider)
                </h3>
              </div>
              {currentOrder.reassignmentHistory && currentOrder.reassignmentHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowReassignHistory(!showReassignHistory)}
                  className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Reassignment History ({currentOrder.reassignmentHistory.length})</span>
                </button>
              )}
            </div>

            {/* 2-Column Split: Assigned Packer and Assigned Rider */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* 1. ASSIGNED PACKER */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                      <Boxes className="w-3.5 h-3.5 text-emerald-600" />
                      Assigned Packer
                    </span>
                    {assignedPackerStaff && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                          assignedPackerStaff.shiftStatus !== 'offline'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                            : 'bg-slate-100 text-slate-600 border-slate-300'
                        }`}
                      >
                        {assignedPackerStaff.shiftStatus !== 'offline' ? 'On Duty' : 'Offline'}
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 font-black flex items-center justify-center shrink-0 text-sm border border-emerald-200">
                      {assignedPackerDisplayName ? assignedPackerDisplayName.charAt(0).toUpperCase() : '—'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-slate-900 text-sm truncate">
                        {assignedPackerDisplayName || 'No Packer Assigned'}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">
                        {currentOrder.assignedPackerId
                          ? `ID: ${currentOrder.assignedPackerId}`
                          : 'Awaiting Store/Admin assignment'}
                        {currentOrder.assignedPackerAt && (
                          <span className="text-slate-400 font-sans ml-1.5">
                            • Assigned {new Date(currentOrder.assignedPackerAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between">
                  <span className="text-[11px] text-slate-500">
                    {assignedPackerDisplayName ? 'Active in Packer Mobile Queue' : 'Assign to available packer'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetPackerId(currentOrder.assignedPackerId || onDutyPackers[0]?.id || '');
                      setPackerReason('');
                      setShowPackerModal(true);
                    }}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-emerald-700 border border-emerald-300 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{assignedPackerDisplayName ? 'Reassign Packer' : 'Assign Packer'}</span>
                  </button>
                </div>
              </div>

              {/* 2. ASSIGNED RIDER */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                      <Truck className="w-3.5 h-3.5 text-indigo-600" />
                      Assigned Rider / Courier
                    </span>
                    {assignedRiderStaff && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                          assignedRiderStaff.status !== 'off_duty' && assignedRiderStaff.isOnline
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-300'
                            : 'bg-slate-100 text-slate-600 border-slate-300'
                        }`}
                      >
                        {assignedRiderStaff.status !== 'off_duty' && assignedRiderStaff.isOnline ? 'Online / On Duty' : 'Off Duty'}
                      </span>
                    )}
                    {!assignedRiderStaff && currentOrder.dispatchDetails?.carrier && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 uppercase">
                        {currentOrder.dispatchDetails.carrier} Express
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-800 font-black flex items-center justify-center shrink-0 text-sm border border-indigo-200">
                      {assignedRiderDisplayName ? assignedRiderDisplayName.charAt(0).toUpperCase() : '—'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-slate-900 text-sm truncate">
                        {assignedRiderDisplayName || 'No Rider Assigned'}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">
                        {assignedRiderStaff?.phone ||
                          currentOrder.dispatchDetails?.riderPhone ||
                          (currentOrder.dispatchDetails?.awbNumber
                            ? `AWB: ${currentOrder.dispatchDetails.awbNumber}`
                            : 'Doorstep delivery pending assignment')}
                        {currentOrder.assignedRiderAt && (
                          <span className="text-slate-400 font-sans ml-1.5">
                            • Assigned {new Date(currentOrder.assignedRiderAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between">
                  <span className="text-[11px] text-slate-500">
                    {assignedRiderDisplayName ? 'Active in Delivery App' : 'Assign to available rider'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetRiderId(
                        currentOrder.assignedDeliveryStaffId ||
                          currentOrder.dispatchDetails?.riderId ||
                          onDutyRiders[0]?.id ||
                          ridersList[0]?.id ||
                          ''
                      );
                      setRiderReason('');
                      setShowRiderModal(true);
                    }}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-indigo-700 border border-indigo-300 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-indigo-600" />
                    <span>{assignedRiderDisplayName ? 'Reassign Rider' : 'Assign Rider'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Expandable Reassignment Audit Log */}
            {showReassignHistory && currentOrder.reassignmentHistory && (
              <div className="p-3 bg-slate-100 rounded-xl space-y-1.5 text-xs text-slate-700">
                <span className="font-bold text-[11px] uppercase tracking-wider text-slate-500 block">
                  Reassignment Audit Trail:
                </span>
                {currentOrder.reassignmentHistory.map((hist, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 p-1.5 bg-white rounded-lg border border-slate-200">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-slate-900 uppercase text-[10px] bg-slate-100 px-1.5 py-0.5 rounded">
                        {hist.role}
                      </span>
                      <span className="text-slate-600">{hist.fromName}</span>
                      <ArrowRight className="w-3 h-3 text-slate-400" />
                      <span className="font-bold text-slate-900">{hist.toName}</span>
                      {hist.reason && <span className="text-slate-500 italic">(&quot;{hist.reason}&quot;)</span>}
                    </div>
                    <span className="font-mono text-[10px] text-slate-400 shrink-0">
                      {new Date(hist.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3-Column Grid: Customer, Fulfillment, Payment */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Customer Details */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                <User className="w-4 h-4 text-slate-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Customer Information
                </h3>
              </div>
              {(() => {
                const customerPhone = currentOrder.customer?.phone || '';
                const activeSegment: CustomerSegment =
                  currentOrder.customer?.segment || getCustomerSegment(customerPhone || currentOrder.userId);
                const segConfig = CUSTOMER_SEGMENT_CONFIGS[activeSegment] || CUSTOMER_SEGMENT_CONFIGS.A;

                return (
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-1.5 flex-wrap">
                      <div className="font-bold text-slate-900 text-sm">{currentOrder.customer.name}</div>
                      <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${segConfig.badgeClass}`}>
                        {segConfig.badgeLabel}
                      </span>
                    </div>

                    {/* Customer Risk & Segment Action Bar */}
                    <div className={`p-2.5 rounded-xl border text-[11px] space-y-1.5 ${segConfig.bgLightClass} ${segConfig.borderClass}`}>
                      <div className="flex items-center justify-between gap-1 flex-wrap">
                        <div className="flex items-center gap-1 font-bold text-slate-800">
                          <ShieldCheck className={`w-3.5 h-3.5 ${segConfig.textColorClass}`} />
                          <span>Tier {activeSegment}: {activeSegment === 'D' ? 'Fraud Risk (COD Blocked)' : 'Good Profile'}</span>
                        </div>
                        <select
                          value={activeSegment}
                          onChange={(e) => {
                            const newSeg = e.target.value as CustomerSegment;
                            const res = updateCustomerSegment(
                              customerPhone,
                              newSeg,
                              `Manually adjusted in Order #${currentOrder.id} by Supervisor`
                            );
                            setFeedback(res.message);
                            setTimeout(() => setFeedback(null), 4000);
                          }}
                          className="bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[10px] font-bold text-slate-800 focus:outline-none cursor-pointer"
                        >
                          <option value="A">Tier A: Good (100% COD Allowed)</option>
                          <option value="B">Tier B: Standard</option>
                          <option value="C">Tier C: Caution</option>
                          <option value="D">Tier D: Fraud (100% COD Blocked)</option>
                        </select>
                      </div>
                      <p className="text-[10px] text-slate-600 leading-snug">
                        {activeSegment === 'D'
                          ? '100% Cash on Delivery blocked. Customer can only place orders via Partial COD (with advance deposit) or Full Prepaid.'
                          : 'Full COD, Partial COD, and online prepaid payments are fully active for this customer.'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 text-slate-600">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      <span>{currentOrder.customer.phone}</span>
                    </div>
                    {currentOrder.customer.email && (
                      <div className="text-slate-500 truncate">{currentOrder.customer.email}</div>
                    )}
                    <div className="pt-2 border-t border-slate-100">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                        {currentOrder.deliveryType === 'store_pickup'
                          ? 'Store Pickup Address & Counter'
                          : 'Delivery Address'}
                      </span>
                      <div className="flex items-start gap-1.5 text-slate-700 leading-relaxed">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span>
                          {currentOrder.deliveryType === 'store_pickup'
                            ? `${currentOrder.pickupCounterNumber || 'Counter #1'} — ${
                                currentOrder.pickupStoreCompleteAddress ||
                                'Shop 09, Sai Dham Building, Nalasopara East - 401209'
                              }`
                            : `${currentOrder.customer.address}, ${currentOrder.customer.area}, ${currentOrder.customer.city} - ${currentOrder.customer.pincode}`}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Packet ID, Bag ID, Carton Box ID & Counter Handover Card */}
            <div className="bg-white rounded-2xl border border-indigo-200 p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-indigo-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                    Packet / Bag / Carton ID &amp; Counter Pickup
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-mono text-[10px] font-extrabold border border-amber-300">
                  {currentOrder.pickupCounterNumber || 'Counter #1'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                <div className="p-2 rounded-xl bg-indigo-50 border border-indigo-200">
                  <span className="text-[9px] font-sans font-bold text-indigo-700 block">
                    PACKET ID
                  </span>
                  <span className="font-black text-indigo-950">
                    {currentOrder.packetId || 'PKT-482910'}
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-amber-50 border border-amber-200">
                  <span className="text-[9px] font-sans font-bold text-amber-700 block">
                    BAG ID
                  </span>
                  <span className="font-black text-amber-950">
                    {currentOrder.bagId || 'BAG-7731'}
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-sky-50 border border-sky-200">
                  <span className="text-[9px] font-sans font-bold text-sky-700 block">
                    CARTON BOX ID
                  </span>
                  <span className="font-black text-sky-950">
                    {currentOrder.cartonBoxId || 'CTN-9042'}
                  </span>
                </div>
              </div>

              <div className="text-[11px] text-slate-600 space-y-1 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <p>
                  <strong>Counter:</strong> {currentOrder.pickupCounterNumber || 'Counter #1'} (
                  {currentOrder.pickupCounterName || 'Pickup Desk'})
                </p>
                <p>
                  <strong>Store Address:</strong>{' '}
                  {currentOrder.pickupStoreCompleteAddress ||
                    'Shop 09, Sai Dham Building, Near Achole Talav, Nalasopara East - 401209'}
                </p>
                <p>
                  <strong>Counter Contact:</strong>{' '}
                  {currentOrder.pickupStoreContactPerson || 'Imran Siddiqui'} •{' '}
                  <span className="font-mono">
                    {currentOrder.pickupStoreContactPhone || '+91 98390 11223'}
                  </span>
                </p>
                <p>
                  <strong>Order Pack Time:</strong>{' '}
                  <span className="font-mono font-bold text-slate-800">
                    {currentOrder.packedAt
                      ? new Date(currentOrder.packedAt).toLocaleString('en-IN')
                      : 'Packing in progress (Est. 15 mins)'}
                  </span>
                </p>
              </div>

              {/* 8-Digit Counter Code Handover Action */}
              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                {currentOrder.deliveryType === 'store_pickup' ? (
                  <>

                    {currentOrder.customerPickedAtCounter ||
                    currentOrder.orderStatus === 'delivered' ? (
                      <div className="p-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">
                        ✓ Customer Picked Order at Counter • Payment Confirmed (
                        {currentOrder.counterPaymentConfirmedMode || 'Paid at Counter'})
                      </div>
                    ) : (
                      <div className="space-y-2 bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-200">
                        <input
                          type="text"
                          maxLength={8}
                          value={entered8DigitCode}
                          onChange={(e) =>
                            setEntered8DigitCode(e.target.value.replace(/\D/g, '').slice(0, 8))
                          }
                          placeholder="Enter Customer 8-Digit Code..."
                          className="w-full px-3 py-2 rounded-lg bg-white border border-emerald-300 text-xs font-mono font-black tracking-widest"
                        />
                        <select
                          value={counterPaymentMode}
                          onChange={(e) => setCounterPaymentMode(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg bg-white border border-emerald-300 text-xs font-bold text-slate-900"
                        >
                          <option value="Cash at Counter">Cash at Counter</option>
                          <option value="UPI / QR Scan at Counter">UPI / QR Scan at Counter</option>
                          <option value="Card / POS Machine">Card / POS Machine</option>
                          <option value="Already Prepaid Online">Already Prepaid Online</option>
                        </select>
                        <label className="flex items-center gap-2 text-[11px] font-bold text-emerald-950 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={confirmPaymentReceived}
                            onChange={(e) => setConfirmPaymentReceived(e.target.checked)}
                            className="w-3.5 h-3.5 accent-emerald-600"
                          />
                          <span>Confirm Payment Received ({formatINR(currentOrder.finalTotal)})</span>
                        </label>
                        <button
                          type="button"
                          disabled={!confirmPaymentReceived}
                          onClick={() => {
                            const res = completeCustomerCounterPickup({
                              orderId: currentOrder.id,
                              code8Digit: entered8DigitCode,
                              paymentMode: counterPaymentMode,
                              collectedAmount: currentOrder.finalTotal,
                            });
                            setCounterActionMsg({
                              type: res.success ? 'success' : 'error',
                              text: res.message,
                            });
                          }}
                          className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer transition"
                        >
                          Confirm Payment &amp; Mark Customer Picked Order
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <>

                    {currentOrder.counterDispatchedToRiderAt ? (
                      <div className="p-2.5 rounded-xl bg-indigo-600 text-white text-xs font-extrabold">
                        ✓ Dispatched from Counter to Rider! Rider Last-4 Packet ID Key:{' '}
                        {(currentOrder.packetId || '2910').slice(-4)}{' '}
                        {currentOrder.riderVerifiedPacketLast4
                          ? '(✓ Rider Verified & Out for Delivery)'
                          : '(Awaiting Rider 4-Digit Input)'}
                      </div>
                    ) : (
                      <div className="space-y-2 bg-indigo-50/70 p-2.5 rounded-xl border border-indigo-200">
                        <input
                          type="text"
                          maxLength={8}
                          value={entered8DigitCode}
                          onChange={(e) =>
                            setEntered8DigitCode(e.target.value.replace(/\D/g, '').slice(0, 8))
                          }
                          placeholder="Enter Rider 8-Digit Code at Counter..."
                          className="w-full px-3 py-2 rounded-lg bg-white border border-indigo-300 text-xs font-mono font-black tracking-widest"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const cleanOtp = entered8DigitCode.replace(/\D/g, '').trim();
                            if (cleanOtp.length !== 8) {
                              setCounterActionMsg({
                                type: 'error',
                                text: 'Please enter the Rider\'s 8-digit OTP from their Delivery Portal before marking dispatched.',
                              });
                              return;
                            }
                            void confirmAction({
                              action: `verify Rider OTP and mark order ${currentOrder.id} as dispatched`,
                              module: 'delivery_dispatch',
                              targetId: currentOrder.id,
                              acknowledgementText:
                                'I confirm the Rider 8-digit OTP has been verified and acknowledge that once dispatched, this status will be locked and cannot be reverted.',
                              onConfirm: () => {
                                const res = dispatchOrderToRiderAtCounter({
                                  orderId: currentOrder.id,
                                  code8Digit: cleanOtp,
                                });
                                setCounterActionMsg({
                                  type: res.success ? 'success' : 'error',
                                  text: res.message,
                                });
                                return res;
                              },
                            });
                          }}
                          className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer transition"
                        >
                          Verify 8-Digit Code &amp; Mark Dispatched
                        </button>
                      </div>
                    )}
                  </>
                )}

                {counterActionMsg && (
                  <div
                    className={`p-2 rounded-lg text-[11px] font-bold ${
                      counterActionMsg.type === 'success'
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-rose-100 text-rose-900'
                    }`}
                  >
                    {counterActionMsg.text}
                  </div>
                )}
              </div>
            </div>

            {/* Payment & Charges */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                <CreditCard className="w-4 h-4 text-slate-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Payment Summary
                </h3>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Payment Mode:</span>
                  <span className="font-bold uppercase text-slate-900">
                    {currentOrder.paymentMethod.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Payment Status:</span>
                  <span
                    className={`font-bold uppercase px-2 py-0.5 rounded text-[10px] ${
                      currentOrder.paymentStatus === 'paid' || currentOrder.paymentStatus === 'verified_paid'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {currentOrder.paymentStatus}
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-1 font-mono">
                  <div className="flex justify-between text-slate-600">
                    <span className="font-sans">Subtotal:</span>
                    <span>{formatINR(currentOrder.subtotal)}</span>
                  </div>
                  {currentOrder.discountTotal > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span className="font-sans">Discount:</span>
                      <span>-{formatINR(currentOrder.discountTotal)}</span>
                    </div>
                  )}
                  {currentOrder.prepaidDiscount && currentOrder.prepaidDiscount > 0 ? (
                    <div className="flex justify-between text-emerald-700">
                      <span className="font-sans">Prepaid Discount:</span>
                      <span>-{formatINR(currentOrder.prepaidDiscount)}</span>
                    </div>
                  ) : null}
                  {currentOrder.codExtraCharge && currentOrder.codExtraCharge > 0 ? (
                    <div className="flex justify-between text-amber-800">
                      <span className="font-sans">COD Extra Fee:</span>
                      <span>+{formatINR(currentOrder.codExtraCharge)}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between text-slate-900 font-black text-sm pt-1 border-t border-slate-200">
                    <span className="font-sans">Total Paid / Due:</span>
                    <span>{formatINR(currentOrder.finalTotal)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Delivery & Dispatch */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                <Truck className="w-4 h-4 text-slate-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Fulfillment & Delivery
                </h3>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Packer:</span>
                  <span className="font-bold text-slate-900">
                    {assignedPackerDisplayName || 'Not Assigned'}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Rider / Courier:</span>
                  <span className="font-bold text-slate-900">
                    {assignedRiderDisplayName || 'Not Assigned'}
                  </span>
                </div>

                {currentOrder.dispatchDetails ? (
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Fulfillment Type:</span>
                      <span className="font-bold text-slate-900">
                        {currentOrder.dispatchDetails.fulfillmentType === 'express_partner'
                          ? `${currentOrder.dispatchDetails.carrier} Express`
                          : 'In-House Local Delivery'}
                      </span>
                    </div>

                    {currentOrder.dispatchDetails.awbNumber && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">AWB Tracking:</span>
                        <span className="font-mono font-bold text-indigo-700">
                          {currentOrder.dispatchDetails.awbNumber}
                        </span>
                      </div>
                    )}

                    {getSafeExternalUrl(currentOrder.dispatchDetails.trackingUrl) && (
                      <a
                        href={getSafeExternalUrl(currentOrder.dispatchDetails.trackingUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 text-[11px] font-bold pt-1"
                      >
                        <span>Open Tracking Link</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="text-slate-500 text-xs py-1">
                    Order is being packed and prepared for dispatch.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Ordered Items List */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="p-4 bg-slate-50 border-b border-slate-200">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Ordered Products ({currentOrder.items.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {currentOrder.items.map((item, idx) => {
                const active = item.activeQuantity !== undefined ? item.activeQuantity : item.quantity;
                return (
                  <div key={idx} className="p-4 flex items-center justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {item.image && (
                        <img
                          src={item.image}
                          alt={item.productName}
                          className="w-12 h-12 rounded-lg object-contain bg-slate-50 border border-slate-200 p-0.5 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                          {item.productName}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap">
                          <span>SKU: {item.sku || 'N/A'}</span>
                          {item.variant && <span>• Variant: {item.variant}</span>}
                          <span>• Qty: {active}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right font-mono shrink-0">
                      <div className="text-xs sm:text-sm font-bold text-slate-900">
                        {formatINR(item.unitPrice * active)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {formatINR(item.unitPrice)} each
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Order Status History Timeline */}
          {currentOrder.statusHistory && currentOrder.statusHistory.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2">
                Order Activity & Status Timeline
              </h3>
              <div className="space-y-3">
                {currentOrder.statusHistory.map((hist, hIdx) => (
                  <div key={hIdx} className="flex items-start gap-3 text-xs">
                    <div className="w-2 h-2 rounded-full bg-blue-600 mt-1.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold uppercase text-slate-900">
                          {hist.status.replace(/_/g, ' ')}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {new Date(hist.timestamp).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span className="text-[10px] text-slate-500">by {hist.updatedBy}</span>
                      </div>
                      {hist.note && <p className="text-[11px] text-slate-600 mt-0.5">{hist.note}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ==================================================================== */}
      {/* FULL-SCREEN MODAL: ASSIGN / REASSIGN PACKER */}
      {/* ==================================================================== */}
      {showPackerModal && (
        <div className="fixed inset-0 z-60 bg-white w-screen h-screen flex flex-col items-center justify-center p-4 sm:p-8 overflow-y-auto animate-in fade-in duration-100">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl p-5 sm:p-6 shadow-sm space-y-4 text-slate-800">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                  <Boxes className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    {assignedPackerDisplayName ? 'Reassign Order to Packer' : 'Assign Order to Packer'}
                  </h3>
                  <p className="text-xs text-slate-500">Order #{currentOrder.id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPackerModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmPackerAssignment} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Packer <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={targetPackerId}
                  onChange={(e) => setTargetPackerId(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 font-bold focus:bg-white focus:outline-none focus:border-emerald-600 cursor-pointer"
                >
                  <option value="" disabled>
                    -- Select registered packer --
                  </option>
                  {wmsStaff
                    .filter((s) => s.role === 'packer' || s.role === 'picker')
                    .map((staff) => (
                      <option key={staff.id} value={staff.id}>
                        {staff.name} ({staff.id}) — {staff.shiftStatus !== 'offline' ? '🟢 ON DUTY' : '⚪ OFFLINE'}
                      </option>
                    ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Orders will immediately appear in the selected packer's queue.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reason for Assignment / Reassignment (Optional)
                </label>
                <input
                  type="text"
                  value={packerReason}
                  onChange={(e) => setPackerReason(e.target.value)}
                  placeholder="e.g. Workload balancing, shift handover, urgent packing request..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowPackerModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!targetPackerId}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer transition flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirm Packer Assignment</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* FULL-SCREEN MODAL: ASSIGN / REASSIGN RIDER */}
      {/* ==================================================================== */}
      {showRiderModal && (
        <div className="fixed inset-0 z-60 bg-white w-screen h-screen flex flex-col items-center justify-center p-4 sm:p-8 overflow-y-auto animate-in fade-in duration-100">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl p-5 sm:p-6 shadow-sm space-y-4 text-slate-800">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    {assignedRiderDisplayName ? 'Reassign Order to Rider' : 'Assign Order to Rider'}
                  </h3>
                  <p className="text-xs text-slate-500">Order #{currentOrder.id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRiderModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmRiderAssignment} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Delivery Rider <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={targetRiderId}
                  onChange={(e) => setTargetRiderId(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 font-bold focus:bg-white focus:outline-none focus:border-indigo-600 cursor-pointer"
                >
                  <option value="" disabled>
                    -- Select delivery rider --
                  </option>
                  {ridersList.map((rider) => (
                    <option key={rider.id} value={rider.id}>
                      {rider.name} ({rider.phone}) — {rider.isOnline && rider.status !== 'off_duty' ? '🟢 ONLINE / ON DUTY' : '⚪ OFFLINE'}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Order will immediately show in the rider's doorstep delivery dashboard.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reason for Assignment / Reassignment (Optional)
                </label>
                <input
                  type="text"
                  value={riderReason}
                  onChange={(e) => setRiderReason(e.target.value)}
                  placeholder="e.g. Closer to destination, rider vehicle breakdown, re-attempt requested..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRiderModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!targetRiderId}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer transition flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirm Rider Assignment</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
