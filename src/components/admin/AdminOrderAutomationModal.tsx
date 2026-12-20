import React, { useState } from 'react';
import { Order, WmsStaffPicker } from '../../types';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { formatINR } from '../../utils/currency';
import {
  CreditCard,
  PackageCheck,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  User,
  Clock,
  ExternalLink,
  X,
  Boxes,
  Truck,
  Sparkles,
  Phone,
  ArrowRight,
  MapPin,
  Check,
  Ban,
} from 'lucide-react';
import { cleanCustomerName, cleanAddressDisplay } from '../../utils/cleaners';
import { getSafeExternalUrl, getSafeImageSrc } from '../../utils/safeUrl';

interface AdminOrderAutomationModalProps {
  order: Order | null;
  isOpen: boolean;
  step: 'payment' | 'order';
  onClose: () => void;
  onConfirmPayment: (orderId: string, utrOrTxnId?: string, note?: string) => void;
  onConfirmOrderAcceptance: (orderId: string, preferredPackerId?: string) => void;
  onRejectOrder?: (orderId: string, reason: string) => void;
  onDutyPackers: WmsStaffPicker[];
}

export const AdminOrderAutomationModal: React.FC<AdminOrderAutomationModalProps> = ({
  order,
  isOpen,
  step,
  onClose,
  onConfirmPayment,
  onConfirmOrderAcceptance,
  onRejectOrder,
  onDutyPackers,
}) => {
  const { confirmAction } = useActionConfirmation();
  const [currentStep, setCurrentStep] = useState<'payment' | 'order'>(step);
  const [utrInput, setUtrInput] = useState<string>(
    order?.paymentDetails?.utrNumber || order?.paymentDetails?.transactionId || ''
  );
  const [verificationNote, setVerificationNote] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [showRejectConfirm, setShowRejectConfirm] = useState(false);
  const [selectedPackerId, setSelectedPackerId] = useState<string>(
    order?.assignedPackerId || onDutyPackers[0]?.id || ''
  );

  const isPureCod = Boolean(order && order.paymentMethod === 'cod' && !order.isPartialPrepaidCod);

  // Sync internal step if prop changes; Pure COD always goes straight to 'order' step
  React.useEffect(() => {
    if (order && order.paymentMethod === 'cod' && !order.isPartialPrepaidCod) {
      setCurrentStep('order');
    } else {
      setCurrentStep(step);
    }
    if (order) {
      setUtrInput(order.paymentDetails?.utrNumber || order.paymentDetails?.transactionId || '');
      setSelectedPackerId(order.assignedPackerId || onDutyPackers[0]?.id || '');
    }
  }, [step, order, onDutyPackers]);

  if (!isOpen || !order) return null;

  const isCod = order.paymentMethod === 'cod';
  const isPartialCod = Boolean(order.isPartialPrepaidCod);
  const isFullPrepaid = !isPureCod && !isPartialCod;

  const selectedPacker =
    onDutyPackers.find((p) => p.id === selectedPackerId) || onDutyPackers[0] || null;

  const handleApprovePayment = () => {
    void confirmAction({
      action: `verify and approve payment for order ${order.id}`,
      module: 'order_management',
      targetId: order.id,
      onConfirm: () => {
        onConfirmPayment(
          order.id,
          utrInput.trim() || undefined,
          verificationNote.trim() || 'Payment verified by Admin / Store Station'
        );
        setCurrentStep('order');
        return { success: true, message: `Payment verified for order ${order.id}.` };
      },
    });
  };

  const handleApproveOrder = () => {
    void confirmAction({
      action: `approve and accept order ${order.id}`,
      module: 'order_management',
      targetId: order.id,
      onConfirm: () => {
        onConfirmOrderAcceptance(order.id, selectedPacker?.id);
        return { success: true, message: `Order ${order.id} accepted.` };
      },
    });
  };

  const handleReject = () => {
    if (!rejectionReason.trim()) return;
    void confirmAction({
      action: `reject order ${order.id}`,
      module: 'order_management',
      targetId: order.id,
      variant: 'danger',
      onConfirm: () => {
        if (onRejectOrder) {
          onRejectOrder(order.id, rejectionReason.trim());
        }
        setShowRejectConfirm(false);
        return { success: true, message: `Order ${order.id} rejected.` };
      },
    });
  };

  return (
    <div className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col my-auto animate-in zoom-in-95 duration-200">
        {/* Header Bar */}
        <div className="bg-white text-slate-900 p-4 sm:p-5 flex items-center justify-between border-b border-slate-200">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center shrink-0">
              {currentStep === 'payment' ? (
                <CreditCard className="w-5 h-5 text-[#0F7652]" />
              ) : (
                <PackageCheck className="w-5 h-5 text-[#0F7652]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                <span className="font-mono font-medium text-slate-700">{order.id}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[#0F7652]">
                  {isPureCod
                    ? 'COD Order Confirmation (Rider Collects Cash)'
                    : currentStep === 'payment'
                    ? '1st: Payment Verification'
                    : '2nd: Order Confirmation'}
                </span>
              </div>
              <h2 className="text-base font-semibold tracking-tight text-slate-900 mt-0.5 truncate">
                {currentStep === 'payment'
                  ? isPartialCod
                    ? 'Verify Partial Prepaid Screenshot & UTR'
                    : 'Verify Full Prepaid Screenshot & UTR'
                  : 'Confirm Order & Assign to On-Duty Packer'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            title="Dismiss Popup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2-Step Progress Indicator */}
        <div className="grid grid-cols-2 bg-slate-100 border-b border-slate-200 text-xs font-bold">
          <div
            className={`py-2.5 px-4 flex items-center justify-center gap-2 border-r border-slate-200 transition ${
              currentStep === 'payment'
                ? 'bg-blue-50 text-blue-800 border-b-2 border-b-blue-600'
                : 'bg-emerald-50 text-emerald-800'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold ${
                currentStep === 'payment'
                  ? 'bg-blue-600 text-white'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              {currentStep === 'payment' ? '1' : '✓'}
            </span>
            <span>
              {isPureCod ? '1. COD (Collected by Rider)' : '1. Payment Verification'}
            </span>
          </div>

          <div
            className={`py-2.5 px-4 flex items-center justify-center gap-2 transition ${
              currentStep === 'order'
                ? 'bg-blue-50 text-blue-800 border-b-2 border-b-blue-600'
                : 'text-slate-400'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold ${
                currentStep === 'order' ? 'bg-blue-600 text-white' : 'bg-slate-300 text-slate-600'
              }`}
            >
              2
            </span>
            <span>2. Order Acceptance</span>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 space-y-4 max-h-[70vh] overflow-y-auto text-xs text-slate-700">
          {/* ================================================================== */}
          {/* STEP 1: PAYMENT CONFIRMATION (FULL PREPAID & PARTIAL PREPAID + COD) */}
          {/* ================================================================== */}
          {currentStep === 'payment' && !isPureCod && (
            <div className="space-y-4">
              {/* Payment Summary Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Customer
                    </span>
                    <span className="font-extrabold text-slate-900 text-sm">
                      {cleanCustomerName(order.customer.name)}
                    </span>
                    <span className="text-slate-500 font-mono block text-xs">
                      {order.customer.phone}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      {isPartialCod ? 'Partial Prepaid to Verify Now' : 'Full Prepaid Amount'}
                    </span>
                    <span className="font-mono font-black text-lg sm:text-xl text-emerald-700">
                      {formatINR(isPartialCod ? order.partialPrepaidAmount || 0 : order.finalTotal)}
                    </span>
                  </div>
                </div>

                {isPartialCod && (
                  <div className="grid grid-cols-2 gap-2.5 p-2.5 bg-blue-50 border border-blue-200 rounded-xl">
                    <div>
                      <span className="text-[10px] font-bold text-blue-700 uppercase block">
                        Paid Now (Verify Screenshot)
                      </span>
                      <span className="font-mono font-black text-sm text-blue-950">
                        {formatINR(order.partialPrepaidAmount || 0)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-amber-800 uppercase block">
                        COD Balance (Rider Collects)
                      </span>
                      <span className="font-mono font-black text-sm text-amber-950">
                        {formatINR(order.codBalanceOnDelivery || 0)}
                      </span>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                  <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-500 block">Payment Mode</span>
                    <span className="font-bold text-slate-900 capitalize">
                      {isPartialCod
                        ? `Partial Prepaid (${(order.partialPrepaidMethod || 'UPI').toUpperCase()}) + COD`
                        : `Full Prepaid (${order.paymentMethod.replace(/_/g, ' ')})`}
                    </span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-500 block">Current Status</span>
                    <span
                      className={`font-bold uppercase text-[11px] ${
                        order.paymentStatus === 'verified_paid'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {order.paymentStatus.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-slate-200 col-span-2 sm:col-span-1">
                    <span className="text-[10px] text-slate-500 block">Total Order Value</span>
                    <span className="font-mono font-bold text-slate-900">
                      {formatINR(order.finalTotal)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Mandatory Customer Payment Screenshot & UTR Verification */}
              <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-amber-900 font-extrabold text-sm">
                    <ShieldCheck className="w-4 h-4 text-amber-700" />
                    <span>
                      {isPartialCod
                        ? 'Customer Partial Prepaid Screenshot Proof'
                        : 'Customer Full Prepaid Screenshot Proof'}
                    </span>
                  </div>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-200 text-amber-900">
                    Mandatory Verification
                  </span>
                </div>

                {getSafeImageSrc(order.paymentDetails?.screenshotUrl) ? (
                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-600 font-semibold block">
                      Customer Uploaded Payment Screenshot:
                    </span>
                    {getSafeExternalUrl(order.paymentDetails?.screenshotUrl) ? (
                      <a
                        href={getSafeExternalUrl(order.paymentDetails?.screenshotUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block border border-slate-300 rounded-xl overflow-hidden hover:opacity-95 transition"
                      >
                        <img
                          src={getSafeImageSrc(order.paymentDetails?.screenshotUrl)!}
                          alt="Payment Receipt"
                          className="max-h-52 object-contain bg-slate-900 rounded-xl"
                        />
                      </a>
                    ) : (
                      <div className="inline-block border border-slate-300 rounded-xl overflow-hidden">
                        <img
                          src={getSafeImageSrc(order.paymentDetails?.screenshotUrl)!}
                          alt="Payment Receipt"
                          className="max-h-52 object-contain bg-slate-900 rounded-xl"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3 bg-white/80 rounded-xl border border-amber-200 text-amber-900 text-xs">
                    Payment reference submitted ({order.paymentDetails?.transactionId || 'Pending Screenshot'}). Verify before approving.
                  </div>
                )}

                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Transaction UTR / Reference ID:
                  </label>
                  <input
                    type="text"
                    value={utrInput}
                    onChange={(e) => setUtrInput(e.target.value)}
                    placeholder="e.g. 481920491829 or UPI Ref Number"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Optional Verification Note:
                </label>
                <input
                  type="text"
                  value={verificationNote}
                  onChange={(e) => setVerificationNote(e.target.value)}
                  placeholder="e.g. Verified screenshot & UTR in merchant bank app"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          )}

          {/* ================================================================== */}
          {/* STEP 2: ORDER ACCEPTANCE & ON-DUTY PACKER ASSIGNMENT */}
          {/* ================================================================== */}
          {currentStep === 'order' && (
            <div className="space-y-4">
              {isPureCod && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700 shrink-0">
                    <Truck className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-emerald-950 text-xs sm:text-sm">
                      100% Cash on Delivery — Collected by Rider from Customer
                    </h4>
                    <p className="text-emerald-800 text-[11px] mt-0.5 leading-snug">
                      This is a pure COD order. The delivery rider will collect{' '}
                      <strong>{formatINR(order.finalTotal)}</strong> from the customer at the doorstep, so no advance payment confirmation is needed. Confirm the order below to auto-assign it to an on-duty packer.
                    </p>
                  </div>
                </div>
              )}

              {/* Ordered Items Preview */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <Boxes className="w-4 h-4 text-slate-600" />
                    <span className="font-extrabold text-slate-900 text-xs uppercase tracking-wider">
                      Ordered Products ({order.items.length})
                    </span>
                  </div>
                  <span className="text-xs font-bold text-slate-500">
                    Total Units: {order.items.reduce((acc, it) => acc + it.quantity, 0)}
                  </span>
                </div>

                <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
                  {order.items.map((item, i) => (
                    <div key={i} className="py-2 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        {item.image && (
                          <img
                            src={item.image}
                            alt={item.productName}
                            className="w-8 h-8 rounded-lg object-contain bg-white border border-slate-200 p-0.5 shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{item.productName}</p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            SKU: {item.sku || 'N/A'} • Qty: {item.quantity}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono font-bold text-slate-800 text-xs shrink-0">
                        {formatINR(item.total)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Delivery Address Box */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-start gap-3">
                <MapPin className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Delivery Address
                  </span>
                  <p className="text-xs font-semibold text-slate-900">
                    {order.customer.address}, {order.customer.city} - {order.customer.pincode}
                  </p>
                  {order.customer.landmark && (
                    <p className="text-[11px] text-slate-500">Landmark: {order.customer.landmark}</p>
                  )}
                </div>
              </div>

              {/* On-Duty Packer Auto-Assignment Preview */}
              <div className="bg-emerald-50/90 border border-emerald-300 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-emerald-950 font-black text-sm">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    <span>COCO Dark Store Automation</span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full border border-emerald-300 uppercase">
                    {order.assignedPackerId ? 'Exclusively Assigned' : 'Auto-Assigning (1 Packer Only)'}
                  </span>
                </div>

                {selectedPacker ? (
                  <div className="space-y-2">
                    <div className="bg-white p-3 rounded-xl border border-emerald-200 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={selectedPacker.avatar}
                          alt={selectedPacker.name}
                          className="w-9 h-9 rounded-full object-cover border border-emerald-300 shrink-0"
                        />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-extrabold text-slate-900 text-xs">
                              {selectedPacker.name}
                            </span>
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          </div>
                          <p className="text-[10px] text-emerald-700 font-semibold">
                            Shift Status: Online (On Duty) • Immediately Visible on Packer ID
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-lg font-mono">
                        {selectedPacker.id}
                      </span>
                    </div>

                    {!order.assignedPackerId && onDutyPackers.length > 1 && (
                      <div className="pt-1">
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-emerald-900 mb-1.5">
                          Select On-Duty Packer ID (Exclusive 1-to-1 Assignment):
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {onDutyPackers.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setSelectedPackerId(p.id)}
                              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition ${
                                selectedPacker.id === p.id
                                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                                  : 'bg-white text-slate-700 border-emerald-200 hover:bg-emerald-100/50'
                              }`}
                            >
                              <span>● {p.name}</span>
                              <span className="font-mono text-[10px] opacity-85">({p.id})</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-amber-100/70 border border-amber-300 p-3 rounded-xl text-amber-900 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      Notice: No packers are currently Online/On-Duty. The picklist will be queued in
                      FullfilmentOS for the first on-duty operator.
                    </span>
                  </div>
                )}

                <p className="text-[11px] text-emerald-800 leading-snug">
                  Upon confirmation, this order is exclusively assigned to{' '}
                  <strong>{selectedPacker ? `${selectedPacker.name} (${selectedPacker.id})` : 'the on-duty packer'}</strong>{' '}
                  and appears immediately one-by-one in their Packer App.
                </p>
              </div>
            </div>
          )}

          {/* Rejection confirmation toggle */}
          {showRejectConfirm && (
            <div className="bg-rose-50 border border-rose-300 rounded-2xl p-4 space-y-2 animate-in fade-in">
              <span className="text-xs font-bold text-rose-900 block">
                Reason for Rejecting / Cancelling Order:
              </span>
              <input
                type="text"
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="e.g. Payment mismatch, Fake receipt, or Out of stock"
                className="w-full px-3 py-2 border border-rose-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowRejectConfirm(false)}
                  className="px-3 py-1.5 bg-white border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold cursor-pointer hover:bg-slate-50"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleReject}
                  disabled={!rejectionReason.trim()}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Confirm Rejection
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Actions Footer */}
        <div className="bg-slate-50 border-t border-slate-200 p-4 sm:p-5 flex items-center justify-between gap-3 flex-wrap">
          <div>
            {!showRejectConfirm && (
              <button
                type="button"
                onClick={() => setShowRejectConfirm(true)}
                className="text-xs text-rose-600 hover:text-rose-800 font-bold hover:underline cursor-pointer flex items-center gap-1"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Flag / Reject</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {currentStep === 'payment' ? (
              <button
                type="button"
                onClick={handleApprovePayment}
                className="px-5 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs shadow-md transition cursor-pointer flex items-center gap-2"
              >
                <span>Confirm Payment Received</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleApproveOrder}
                className="px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md transition cursor-pointer flex items-center gap-2"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                <span>Accept & Confirm Order (Auto-Assign Packer)</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
