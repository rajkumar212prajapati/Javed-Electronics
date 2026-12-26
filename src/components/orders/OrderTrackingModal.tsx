import React, { useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { ShareOtpReveal } from '../common/ShareOtpReveal';
import { formatINR } from '../../utils/currency';
import { generateWhatsAppOrderMessage, getWhatsAppClickToChatUrl } from '../../utils/whatsapp';
import { getSafeExternalUrl, openSafeExternalUrl } from '../../utils/safeUrl';
import { submitServerUpiUtr } from '../../services/paymentService';
import { isValidUtrFormat, normalizeUtr } from '../../utils/fraudGuards';
import {
  X,
  ArrowLeft,
  Search,
  Package,
  Truck,
  CheckCircle,
  Clock,
  Printer,
  RotateCcw,
  MessageCircle,
  ExternalLink,
  Copy,
  Check,
  PhoneCall,
  Camera,
  CheckCircle2,
  Video,
  Upload,
  Trash2,
  ShieldCheck,
  ShieldOff,
  Lock,
  Ban,
  MapPin,
  Phone,
  Home,
  Building2,
  AlertTriangle,
} from 'lucide-react';
import { OrderStatus, OrderItem } from '../../types';
import { LiveOrderTrackingMap } from './LiveOrderTrackingMap';
import { ProductReturnExchangeModal } from './ProductReturnExchangeModal';
import { OpenBoxDeliveryModal } from './OpenBoxDeliveryModal';
import { isOrderEligibleForOpenBox } from '../../utils/openBoxDelivery';
import {
  getOrderItemReturnBlockInfo,
  resolveProductWarrantyPolicy,
  formatWarrantyProvidedByLabel,
  formatWarrantyClaimTypeLabel,
} from '../../utils/warrantyPolicy';
import { cleanCustomerName } from '../../utils/cleaners';
import {
  ORDER_ACCESS_DENIED_MESSAGE,
  isActiveOrderStatus,
  isPastOrderStatus,
} from '../../utils/orderSecurity';
import { CustomerSplitOrdersSection } from './CustomerSplitOrdersSection';
import {
  OrderSwapRequestsBanner,
  AddExtraItemBeforePackPanel,
} from './OrderSwapAndAddPanel';

export const OrderTrackingModal: React.FC = () => {
  const {
    activeModal,
    setActiveModal,
    isAuthenticated,
    setAuthInitialMode,
    orders,
    activeCustomerOrders,
    pastCustomerOrders,
    canAccessOrder,
    lookupOrderByIdSecure,
    orderSecurityNotice,
    setOrderSecurityNotice,
    selectedOrderForModal,
    setSelectedOrderForModal,
    settings,
    requestOrderCancellation,
    requestOrderReturn,
    getCategoryReturnPolicy,
    returnExchangeRequests,
    products,
    submitOrderUpiUtr,
    respondToOrderItemSwap,
    addExtraItemToOrderBeforePack,
  } = useStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [orderListBucket, setOrderListBucket] = useState<'active' | 'past'>('active');
  const [cancelReason, setCancelReason] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [returnIssueType, setReturnIssueType] = useState<string>('damaged_in_transit');
  const [returnProductId, setReturnProductId] = useState<string>('');
  const [returnSerialNumber, setReturnSerialNumber] = useState<string>('');
  const [unboxingVideoUrl, setUnboxingVideoUrl] = useState<string>('');
  const [unboxingVideoName, setUnboxingVideoName] = useState<string>('');
  const [damageProofImages, setDamageProofImages] = useState<string[]>([]);
  const [returnFormError, setReturnFormError] = useState<string | null>(null);
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [showReturnBox, setShowReturnBox] = useState(false);
  const [copiedAwb, setCopiedAwb] = useState(false);
  const [viewingPodModal, setViewingPodModal] = useState<string | null>(null);
  const [selectedItemForReturn, setSelectedItemForReturn] = useState<OrderItem | null>(null);
  const [showOpenBoxModal, setShowOpenBoxModal] = useState(false);
  const [trackingUtrInput, setTrackingUtrInput] = useState('');
  const [trackingUtrSubmitting, setTrackingUtrSubmitting] = useState(false);
  const [trackingUtrFeedback, setTrackingUtrFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (activeModal !== 'order_tracking') return null;

  // Strict authentication gate: never render any order data to logged-out visitors
  if (!isAuthenticated) {
    return (
      <div className="fixed inset-0 z-[70] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-2xl text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto border border-blue-100">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-extrabold text-slate-900">Sign In Required</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Order tracking, delivery updates, and invoices are protected. Please sign in to your customer account to view your orders.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthInitialMode('customer_login');
                setActiveModal('auth');
              }}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer shadow-xs"
            >
              Sign In to View Orders
            </button>
          </div>
        </div>
      </div>
    );
  }

  const verifiedSelectedOrder =
    selectedOrderForModal && canAccessOrder(selectedOrderForModal)
      ? orders.find((o) => o.id === selectedOrderForModal.id) || selectedOrderForModal
      : null;

  const bucketOrders = orderListBucket === 'active' ? activeCustomerOrders : pastCustomerOrders;
  const activeOrder =
    verifiedSelectedOrder ||
    bucketOrders[0] ||
    orders[0] ||
    null;

  const selectedReturnItem =
    activeOrder?.items.find((i) => i.productId === returnProductId) || activeOrder?.items[0];

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objUrl = URL.createObjectURL(file);
    setUnboxingVideoUrl(objUrl);
    setUnboxingVideoName(file.name);
    setReturnFormError(null);
  };

  const handleDamagePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setReturnFormError(null);

    Array.from(files)
      .slice(0, 3 - damageProofImages.length)
      .forEach((file) => {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const dataUrl = ev.target?.result as string;
          if (!dataUrl) return;
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            const maxDim = 700;
            let width = img.width;
            let height = img.height;
            if (width > height && width > maxDim) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else if (height > maxDim) {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, width, height);
              const compressed = canvas.toDataURL('image/jpeg', 0.72);
              setDamageProofImages((prev) =>
                prev.length < 3 ? [...prev, compressed] : prev
              );
            } else {
              setDamageProofImages((prev) =>
                prev.length < 3 ? [...prev, dataUrl] : prev
              );
            }
          };
          img.src = dataUrl;
        };
        reader.readAsDataURL(file);
      });
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError(null);
    setOrderSecurityNotice(null);
    if (!searchQuery.trim()) return;

    const lookup = lookupOrderByIdSecure(searchQuery.trim());
    if (lookup.ok) {
      setSelectedOrderForModal(lookup.order);
      setOrderListBucket(isPastOrderStatus(lookup.order.orderStatus) ? 'past' : 'active');
      setShowCancelBox(false);
      setShowReturnBox(false);
      setSearchError(null);
    } else {
      // Uniform error message: never leaks whether Order ID belongs to another customer
      setSearchError(ORDER_ACCESS_DENIED_MESSAGE);
    }
  };

  const getStepProgress = (status: OrderStatus) => {
    switch (status) {
      case 'pending':
      case 'payment_pending':
      case 'payment_verifying':
      case 'awaiting_whatsapp_confirmation':
        return 1;
      case 'confirmed':
      case 'in_progress':
      case 'paid':
        return 2;
      case 'processing':
      case 'packed':
      case 'ready_for_pickup':
        return 3;
      case 'assigned_to_delivery':
      case 'out_for_delivery':
        return 4;
      case 'delivered':
        return 5;
      case 'cancelled':
      case 'return_requested':
      case 'returned':
      case 'refunded':
      case 'delivery_failed':
        return -1;
      default:
        return 2;
    }
  };

  const currentStep = activeOrder ? getStepProgress(activeOrder.orderStatus) : 1;

  const canCancel =
    activeOrder &&
    [
      'pending',
      'payment_verifying',
      'awaiting_whatsapp_confirmation',
      'confirmed',
      'in_progress',
      'payment_pending',
    ].includes(activeOrder.orderStatus);

  const canReturn =
    activeOrder &&
    activeOrder.orderStatus === 'delivered' &&
    new Date().getTime() - new Date(activeOrder.createdAt).getTime() <= 7 * 86400000;

  const handleCancelSubmit = () => {
    if (!activeOrder || !cancelReason.trim()) return;
    requestOrderCancellation(activeOrder.id, cancelReason);
    setShowCancelBox(false);
    setCancelReason('');
  };

  const handleReturnSubmit = () => {
    if (!activeOrder) return;
    if (!returnReason.trim()) {
      setReturnFormError('Please describe the damage or issue for your return request.');
      return;
    }
    if (!unboxingVideoName && !unboxingVideoUrl && damageProofImages.length === 0) {
      setReturnFormError(
        'Please upload the unboxing video or photo proof of the damaged product / issue.'
      );
      return;
    }

    setReturnFormError(null);
    requestOrderReturn(activeOrder.id, returnReason.trim(), {
      issueType: returnIssueType,
      productId: selectedReturnItem?.productId,
      productName: selectedReturnItem?.productName,
      sku: selectedReturnItem?.sku,
      serialNumber: returnSerialNumber.trim() || selectedReturnItem?.sku,
      unboxingVideoUrl: unboxingVideoUrl || undefined,
      unboxingVideoName: unboxingVideoName || undefined,
      proofImages: damageProofImages.length > 0 ? damageProofImages : undefined,
      requestType: 'replacement',
    });

    setShowReturnBox(false);
    setReturnReason('');
    setReturnSerialNumber('');
    setUnboxingVideoUrl('');
    setUnboxingVideoName('');
    setDamageProofImages([]);
  };

  const whatsappMessage = activeOrder ? generateWhatsAppOrderMessage(activeOrder) : '';
  const whatsappUrl = activeOrder
    ? getWhatsAppClickToChatUrl(settings.whatsappNumber, whatsappMessage)
    : '#';

  const getStatusLabel = (orderStatus: OrderStatus, paymentStatus?: string) => {
    if (paymentStatus === 'failed') {
      return 'Payment Rejected — Action Required';
    }
    if (paymentStatus === 'verifying' || orderStatus === 'payment_verifying') {
      return 'Verifying Payment';
    }
    if (orderStatus === 'payment_pending') {
      return 'Payment Pending';
    }
    if (orderStatus === 'in_progress') {
      return 'In Progress';
    }
    return orderStatus.replace(/_/g, ' ');
  };

  const handleTrackingUtrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder) return;
    if (!isValidUtrFormat(trackingUtrInput)) {
      setTrackingUtrFeedback({
        type: 'error',
        text: 'Please enter a valid 10–24 character UPI UTR / Bank Reference (min 6 digits, no dummy digits).',
      });
      return;
    }

    const cleaned = normalizeUtr(trackingUtrInput);
    setTrackingUtrSubmitting(true);
    setTrackingUtrFeedback(null);
    try {
      if (activeOrder.paymentDetails?.upiIntentId && activeOrder.paymentDetails?.upiIntentToken) {
        const apiRes = await submitServerUpiUtr({
          intentId: activeOrder.paymentDetails.upiIntentId,
          intentToken: activeOrder.paymentDetails.upiIntentToken,
          utrNumber: cleaned,
          upiAppSelected: activeOrder.paymentDetails.upiAppSelected || 'Direct UPI',
          customerOutcome: 'completed',
        });
        if (!apiRes.ok) {
          setTrackingUtrFeedback({
            type: 'error',
            text: apiRes.error || 'Could not submit UTR. Please verify and try again.',
          });
          setTrackingUtrSubmitting(false);
          return;
        }
      }
      const localRes = submitOrderUpiUtr(activeOrder.id, {
        utrNumber: cleaned,
        upiAppSelected: activeOrder.paymentDetails?.upiAppSelected || 'Direct UPI',
      });
      if (!localRes.success) {
        setTrackingUtrFeedback({
          type: 'error',
          text: localRes.message || 'Could not save UTR on this order.',
        });
        setTrackingUtrSubmitting(false);
        return;
      }
      setTrackingUtrInput('');
      setTrackingUtrFeedback({
        type: 'success',
        text: `UTR ${cleaned} submitted for manual bank verification.`,
      });
    } finally {
      setTrackingUtrSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-50 w-screen h-screen flex flex-col overflow-hidden">
      {/* Full-Screen Top Header */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 shrink-0">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <h1 className="text-base sm:text-lg font-bold text-slate-900">Track Order</h1>
          </div>

          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Scrollable Main Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-5 pb-24 sm:pb-12 space-y-4">
          <CustomerSplitOrdersSection />
          {/* Authenticated Present / Active vs Past Orders Switcher (State-bound, zero URL params) */}
          <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex bg-slate-100 p-1 rounded-lg gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setOrderListBucket('active');
                    setSearchError(null);
                    if (activeCustomerOrders.length > 0 && (!activeOrder || !isActiveOrderStatus(activeOrder.orderStatus))) {
                      setSelectedOrderForModal(activeCustomerOrders[0]);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    orderListBucket === 'active'
                      ? 'bg-white text-blue-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Present / Active ({activeCustomerOrders.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOrderListBucket('past');
                    setSearchError(null);
                    if (pastCustomerOrders.length > 0 && (!activeOrder || !isPastOrderStatus(activeOrder.orderStatus))) {
                      setSelectedOrderForModal(pastCustomerOrders[0]);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    orderListBucket === 'past'
                      ? 'bg-white text-blue-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Past Orders ({pastCustomerOrders.length})
                </button>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                <ShieldCheck className="w-3.5 h-3.5" />
                Account-isolated view
              </span>
            </div>

            {bucketOrders.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {bucketOrders.slice(0, 8).map((ord) => {
                  const isSelected = activeOrder?.id === ord.id;
                  return (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => {
                        setSelectedOrderForModal(ord);
                        setSearchError(null);
                        setOrderSecurityNotice(null);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {ord.id}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Owner-Scoped Order ID Lookup */}
            <form onSubmit={handleSearch} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (searchError) setSearchError(null);
                  }}
                  placeholder="Enter your Order ID (e.g. JE-2026-000101)"
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 font-mono"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer shrink-0"
              >
                Find Order
              </button>
            </form>

            {(searchError || orderSecurityNotice) && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2"
              >
                <ShieldOff className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{searchError || orderSecurityNotice}</span>
              </div>
            )}
          </div>

          {activeOrder ? (
            <div className="space-y-4">
              {/* Order Summary Header Card */}
              <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-sm text-slate-900">
                        {activeOrder.id}
                      </span>
                      <span
                        className={`text-[10px] uppercase font-bold px-2.5 py-0.5 rounded-md border ${
                          activeOrder.orderStatus === 'delivered'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : activeOrder.paymentStatus === 'failed' ||
                              activeOrder.orderStatus === 'cancelled'
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : activeOrder.orderStatus === 'payment_verifying' ||
                              activeOrder.orderStatus === 'payment_pending' ||
                              activeOrder.paymentStatus === 'verifying'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-blue-50 text-blue-800 border-blue-200'
                        }`}
                      >
                        {getStatusLabel(activeOrder.orderStatus, activeOrder.paymentStatus)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Placed on{' '}
                      {new Date(activeOrder.createdAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-base font-bold font-mono text-slate-900 block">
                      {formatINR(activeOrder.finalTotal)}
                    </span>
                    <span className="text-xs text-slate-500 block">
                      {activeOrder.paymentMethod.replace(/_/g, ' ').toUpperCase()} •{' '}
                      {activeOrder.orderStatus === 'delivered' ||
                      activeOrder.paymentStatus === 'verified_paid' ||
                      activeOrder.paymentStatus === 'paid'
                        ? 'Paid'
                        : activeOrder.paymentStatus === 'failed'
                        ? 'Rejected'
                        : activeOrder.paymentStatus === 'verifying'
                        ? 'Verifying'
                        : 'Pending'}
                    </span>
                  </div>
                </div>

                {/* Direct UPI UTR Submission / Resubmission Box when Pending or Rejected */}
                {(activeOrder.paymentMethod === 'upi_qr' ||
                  activeOrder.partialPrepaidMethod === 'upi_qr') &&
                  activeOrder.paymentStatus !== 'verified_paid' &&
                  activeOrder.paymentStatus !== 'paid' &&
                  activeOrder.orderStatus !== 'cancelled' &&
                  (activeOrder.orderStatus === 'payment_pending' ||
                    activeOrder.paymentStatus === 'failed' ||
                    activeOrder.paymentStatus === 'pending') && (
                    <form
                      onSubmit={handleTrackingUtrSubmit}
                      className={`p-3 rounded-xl border text-xs space-y-2 ${
                        activeOrder.paymentStatus === 'failed'
                          ? 'bg-rose-50/80 border-rose-200'
                          : 'bg-amber-50/80 border-amber-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-bold text-slate-900">
                          {activeOrder.paymentStatus === 'failed' ? (
                            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                          ) : (
                            <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                          )}
                          <span>
                            {activeOrder.paymentStatus === 'failed'
                              ? 'Payment Verification Rejected — Resubmit Valid 12-Digit UTR'
                              : `Payment Pending — Submit 12-Digit UPI UTR for ${formatINR(
                                  activeOrder.paymentDetails?.expectedAmount ??
                                    (activeOrder.isPartialPrepaidCod && activeOrder.partialPrepaidAmount
                                      ? activeOrder.partialPrepaidAmount
                                      : activeOrder.finalTotal)
                                )}`}
                          </span>
                        </div>
                      </div>
                      {activeOrder.paymentDetails?.rejectionReason && (
                        <p className="text-[11px] text-rose-800">
                          Reason: {activeOrder.paymentDetails.rejectionReason}
                        </p>
                      )}
                      {activeOrder.paymentDetails?.merchantVpa && (
                        <p className="text-[11px] text-slate-700">
                          Pay exact locked amount to Merchant UPI ID:{' '}
                          <strong className="font-mono text-slate-900">
                            {activeOrder.paymentDetails.merchantVpa}
                          </strong>
                        </p>
                      )}
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={trackingUtrInput}
                          onChange={(e) => setTrackingUtrInput(e.target.value)}
                          placeholder="Enter 12-digit UPI UTR / Bank Ref..."
                          className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-mono text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <button
                          type="submit"
                          disabled={trackingUtrSubmitting}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white rounded-lg font-bold text-xs cursor-pointer shrink-0"
                        >
                          {trackingUtrSubmitting ? 'Submitting...' : 'Submit UTR'}
                        </button>
                      </div>
                      {trackingUtrFeedback && (
                        <p
                          className={`text-[11px] font-semibold ${
                            trackingUtrFeedback.type === 'success'
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {trackingUtrFeedback.text}
                        </p>
                      )}
                    </form>
                  )}

                {/* Rider Delivery Steps Progress Tracker */}
                {(currentStep > 0 ||
                  activeOrder.orderStatus === 'return_requested' ||
                  activeOrder.orderStatus === 'returned' ||
                  Boolean(activeOrder.rtoRequest)) &&
                activeOrder.deliveryType !== 'store_pickup' ? (
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                      Delivery Steps
                    </span>
                    {(() => {
                      const isCod =
                        activeOrder.paymentMethod === 'cod' ||
                        Boolean(activeOrder.dispatchDetails?.isCod);
                      const flow = activeOrder.riderFlowStep;
                      const isDelivered = activeOrder.orderStatus === 'delivered';
                      const isRto =
                        activeOrder.orderStatus === 'returned' ||
                        activeOrder.orderStatus === 'return_requested' ||
                        Boolean(activeOrder.rtoRequest);

                      const stepRank: Record<string, number> = {
                        assigned: 1,
                        pickup_counter: 2,
                        mark_dispatched: 3,
                        arrived_customer: 4,
                        cod_collected: 5,
                        product_pod: 6,
                        final_action: 7,
                      };
                      const currentRank = isDelivered
                        ? 8
                        : flow
                        ? stepRank[flow] || 1
                        : activeOrder.orderStatus === 'out_for_delivery'
                        ? 4
                        : activeOrder.orderStatus === 'assigned_to_delivery'
                        ? 1
                        : 0;

                      const steps = [
                        {
                          key: 'assigned',
                          label: 'Assigned',
                          done: currentRank > 1 || activeOrder.orderStatus === 'assigned_to_delivery' || isDelivered,
                          active: currentRank === 1 && !isDelivered,
                          time: activeOrder.assignedRiderAt,
                        },
                        {
                          key: 'pickup_counter',
                          label: 'Pickup from Counter',
                          done: currentRank > 2 || Boolean(activeOrder.counterDispatchedToRiderAt) || isDelivered,
                          active: currentRank === 2 && !isDelivered,
                          time: activeOrder.counterDispatchedToRiderAt,
                        },
                        {
                          key: 'mark_dispatched',
                          label: 'Dispatched',
                          done:
                            currentRank > 3 ||
                            activeOrder.orderStatus === 'out_for_delivery' ||
                            Boolean(activeOrder.riderDispatchedAt) ||
                            isDelivered,
                          active: currentRank === 3 && !isDelivered,
                          time: activeOrder.riderDispatchedAt,
                        },
                        {
                          key: 'arrived_customer',
                          label: 'Arrived At Customer Address',
                          done: currentRank > 4 || Boolean(activeOrder.riderArrivedAt) || isDelivered,
                          active: currentRank === 4 && !isDelivered,
                          time: activeOrder.riderArrivedAt,
                        },
                        ...(isCod
                          ? [
                              {
                                key: 'cod_collected',
                                label: 'COD Collected',
                                done:
                                  currentRank > 5 ||
                                  Boolean(activeOrder.riderCodCollectedAt) ||
                                  isDelivered,
                                active: currentRank === 5 && !isDelivered,
                                time: activeOrder.riderCodCollectedAt,
                              },
                            ]
                          : []),
                        {
                          key: 'product_pod',
                          label: 'Product POD',
                          done:
                            currentRank > 6 ||
                            Boolean(activeOrder.riderPodImageUrl) ||
                            Boolean(activeOrder.deliveryProof?.podImageUrl) ||
                            isDelivered,
                          active: currentRank === 6 && !isDelivered,
                          time: activeOrder.deliveryProof?.timestamp,
                        },
                        {
                          key: 'final_action',
                          label: isRto ? 'Mark RTO' : 'Delivered',
                          done: isDelivered || activeOrder.orderStatus === 'returned',
                          active: currentRank === 7 && !isDelivered,
                          time: isDelivered ? activeOrder.deliveryProof?.timestamp : undefined,
                        },
                      ];

                      return (
                        <div className="space-y-2">
                          {steps.map((st, idx) => (
                            <div
                              key={st.key}
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2.5">
                                <div
                                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                                    st.done
                                      ? 'bg-emerald-600 text-white'
                                      : st.active
                                      ? 'bg-slate-900 text-white'
                                      : 'bg-white border border-slate-300 text-slate-400'
                                  }`}
                                >
                                  {st.done ? <CheckCircle className="w-3.5 h-3.5" /> : idx + 1}
                                </div>
                                <span
                                  className={
                                    st.done || st.active
                                      ? 'font-bold text-slate-900'
                                      : 'font-medium text-slate-400'
                                  }
                                >
                                  {st.label}
                                </span>
                              </div>
                              {st.time && (
                                <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                  {new Date(st.time).toLocaleTimeString('en-IN', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  currentStep > 0 && (
                    <div className="pt-3 border-t border-slate-100">
                      <div className="relative flex items-center justify-between px-1">
                        <div className="absolute left-2 right-2 top-3.5 h-0.5 bg-slate-200 z-0" />
                        <div
                          className="absolute left-2 top-3.5 h-0.5 bg-blue-600 transition-all duration-500 z-0"
                          style={{
                            width: `${Math.min(100, Math.max(0, ((currentStep - 1) / 4) * 100))}%`,
                          }}
                        />

                        {[
                          { step: 1, label: 'Placed' },
                          { step: 2, label: 'Confirmed' },
                          { step: 3, label: 'Packed' },
                          { step: 4, label: 'Ready at Counter' },
                          { step: 5, label: 'Picked Up' },
                        ].map((s) => {
                          const isPassed = currentStep >= s.step;
                          return (
                            <div key={s.step} className="relative z-10 flex flex-col items-center">
                              <div
                                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                                  isPassed
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-white border border-slate-300 text-slate-400'
                                }`}
                              >
                                {isPassed ? <CheckCircle className="w-3.5 h-3.5" /> : s.step}
                              </div>
                              <span className="text-[10px] font-medium text-slate-600 mt-1 text-center">
                                {s.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )
                )}
              </div>

              {/* Clean Delivery Information Card */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
                    <Truck className="w-4 h-4 text-slate-600" />
                    <span>
                      {activeOrder.deliveryType === 'store_pickup'
                        ? 'Store Pickup Details'
                        : 'Delivery Details'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {activeOrder.deliveryType !== 'store_pickup' &&
                      isOrderEligibleForOpenBox(activeOrder) && (
                        <button
                          type="button"
                          onClick={() => setShowOpenBoxModal(true)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-fuchsia-50 hover:bg-fuchsia-100 text-fuchsia-700 border border-fuchsia-200 text-xs font-extrabold cursor-pointer transition shadow-2xs"
                          title="Click to view Open Box Doorstep Inspection rules"
                        >
                          <Package className="w-3.5 h-3.5 text-fuchsia-600" />
                          <span>Open Box Delivery</span>
                        </button>
                      )}

                    {activeOrder.deliveryType !== 'store_pickup' &&
                      activeOrder.orderStatus !== 'delivered' &&
                      (activeOrder.deliveryCode || activeOrder.dispatchDetails?.riderOtp) && (
                        <ShareOtpReveal
                          otp={activeOrder.deliveryCode || activeOrder.dispatchDetails?.riderOtp || ''}
                          orderId={activeOrder.id}
                          role="customer"
                          otpType="delivery_handover"
                          variant="compact"
                        />
                      )}
                  </div>
                </div>

                {activeOrder.deliveryType !== 'store_pickup' &&
                  isOrderEligibleForOpenBox(activeOrder) &&
                  activeOrder.orderStatus !== 'delivered' && (
                    <div
                      onClick={() => setShowOpenBoxModal(true)}
                      className="p-3 bg-linear-to-r from-fuchsia-50 via-pink-50 to-amber-50 rounded-xl border border-fuchsia-200 flex items-center justify-between gap-3 cursor-pointer hover:border-fuchsia-300 transition shadow-2xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-fuchsia-600 text-white flex items-center justify-center shrink-0">
                          <Package className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-black text-slate-900">
                              Open Box Verification Applicable
                            </span>
                            <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded-full bg-white text-fuchsia-700 border border-fuchsia-200">
                              Electronics / High Value
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            Inspect physical item condition at doorstep before sharing your OTP.
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-fuchsia-700 hover:text-fuchsia-900 whitespace-nowrap shrink-0">
                        View Rules →
                      </span>
                    </div>
                  )}

                {activeOrder.dispatchDetails ? (
                  activeOrder.dispatchDetails.fulfillmentType === 'express_partner' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                      <div>
                        <span className="text-slate-500 block text-[11px]">Courier Partner</span>
                        <span className="font-semibold text-slate-900">
                          {activeOrder.dispatchDetails.carrier}
                        </span>
                      </div>

                      {activeOrder.dispatchDetails.awbNumber && (
                        <div>
                          <span className="text-slate-500 block text-[11px]">Tracking Number</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900">
                              {activeOrder.dispatchDetails.awbNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(
                                  activeOrder.dispatchDetails?.awbNumber || ''
                                );
                                setCopiedAwb(true);
                                setTimeout(() => setCopiedAwb(false), 2000);
                              }}
                              className="text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              {copiedAwb ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      )}

                      {getSafeExternalUrl(activeOrder.dispatchDetails.trackingUrl) && (
                        <div className="sm:col-span-2 pt-1">
                          <a
                            href={getSafeExternalUrl(activeOrder.dispatchDetails.trackingUrl)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Track on {activeOrder.dispatchDetails.carrier}</span>
                          </a>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3 text-xs pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <span className="text-slate-500 block text-[11px]">Delivery Executive</span>
                          <span className="font-semibold text-slate-900">
                            {activeOrder.dispatchDetails.riderName || 'Ramesh Kumar'}
                          </span>
                        </div>

                        {activeOrder.dispatchDetails.riderPhone && (
                          <div>
                            <span className="text-slate-500 block text-[11px]">Contact</span>
                            <a
                              href={`tel:${activeOrder.dispatchDetails.riderPhone}`}
                              className="font-mono font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
                            >
                              <PhoneCall className="w-3 h-3" />
                              <span>{activeOrder.dispatchDetails.riderPhone}</span>
                            </a>
                          </div>
                        )}

                        {activeOrder.dispatchDetails.riderVehicleNo && (
                          <div>
                            <span className="text-slate-500 block text-[11px]">Vehicle</span>
                            <span className="font-mono font-semibold text-slate-800 uppercase">
                              {activeOrder.dispatchDetails.riderVehicleNo.replace(/^UP\s*32/i, 'MH 48')}
                            </span>
                          </div>
                        )}
                      </div>

                      {activeOrder.orderStatus === 'delivered' && activeOrder.deliveryProof && (
                        <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 text-xs text-slate-700">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>
                              Delivered • Received by{' '}
                              <strong className="text-slate-900">
                                {cleanCustomerName(
                                  activeOrder.deliveryProof.receiverName || activeOrder.customer.name
                                )}
                              </strong>
                            </span>
                          </div>

                          {activeOrder.deliveryProof.podImageUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setViewingPodModal(activeOrder.deliveryProof?.podImageUrl || null)
                              }
                              className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              <span>View Delivery Photo</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                ) : (
                  <div className="text-xs text-slate-600 flex items-center justify-between">
                    <span>
                      {activeOrder.deliveryType === 'store_pickup'
                        ? `Store Pickup: ${activeOrder.pickupStoreCompleteAddress || settings.address}`
                        : `Delivering to: ${activeOrder.customer.address}, ${activeOrder.customer.area} (${activeOrder.customer.pincode})`}
                    </span>
                  </div>
                )}

                {/* Store Counter Details ONLY for Store Pickup Orders (Never shown for Home Delivery) */}
                {activeOrder.deliveryType === 'store_pickup' && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2">
                      <span className="font-extrabold uppercase tracking-wider text-slate-800 text-[10px]">
                        🏪 Store Pickup Counter:{' '}
                        <span className="text-indigo-700 font-mono">
                          {activeOrder.pickupCounterNumber || 'Counter #1'} ({activeOrder.pickupCounterName || 'Order Pickup Desk'})
                        </span>
                      </span>
                      <span className="font-mono text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        Order Pack Time:{' '}
                        {activeOrder.packedAt
                          ? new Date(activeOrder.packedAt).toLocaleString('en-IN')
                          : 'Packing in progress (Est. 15–20 mins)'}
                      </span>
                    </div>

                    <div className="space-y-1 text-[11px] text-slate-700">
                      <p>
                        <strong>Complete Store Address:</strong>{' '}
                        {activeOrder.pickupStoreCompleteAddress ||
                          'Shop 09, Ground Floor, Sai Dham Building, Near Achole Talav, Nalasopara East, Palghar - 401209'}
                      </p>
                      <p>
                        <strong>Counter Contact Info:</strong>{' '}
                        {activeOrder.pickupStoreContactPerson || 'Imran Siddiqui (Store Counter Head)'} •{' '}
                        <span className="font-mono font-bold text-slate-900">
                          {activeOrder.pickupStoreContactPhone || '+91 98390 11223'}
                        </span>
                      </p>
                    </div>

                    {activeOrder.itemPickupLocations &&
                      new Set(activeOrder.itemPickupLocations.map((l) => l.outletId)).size > 1 && (
                        <div className="pt-2 border-t border-slate-200 space-y-1.5">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-900 block">
                            Item-Wise Store Pickup Locations ({new Set(activeOrder.itemPickupLocations.map((l) => l.outletId)).size} Stores)
                          </span>
                          {activeOrder.itemPickupLocations.map((loc) => (
                            <div
                              key={`${loc.productId}-${loc.outletId}`}
                              className="p-2 rounded-lg bg-white border border-indigo-200 text-[11px] space-y-0.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-900">
                                  {loc.productName} (x{loc.quantity})
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold text-[10px] shrink-0">
                                  {loc.outletName}
                                </span>
                              </div>
                              <p className="text-slate-600">{loc.outletAddress}</p>
                              <p className="text-slate-500 font-mono text-[10px]">
                                {loc.outletPhone} • {loc.outletHours}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                    <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      {activeOrder.customerPickedAtCounter || activeOrder.orderStatus === 'delivered' ? (
                        <div className="w-full p-2.5 rounded-lg bg-emerald-600 text-white font-extrabold text-xs flex items-center justify-between">
                          <span>
                            ✓ Order Picked Up at {activeOrder.pickupCounterNumber || 'Counter #1'} • Payment Confirmed ({activeOrder.counterPaymentConfirmedMode || 'Paid at Counter'})
                          </span>
                          <span className="font-mono">
                            8-Digit Code: {activeOrder.customerPickupCode8Digit || '84920173'}
                          </span>
                        </div>
                      ) : (
                        <ShareOtpReveal
                          otp={activeOrder.customerPickupCode8Digit || '84920173'}
                          orderId={activeOrder.id}
                          role="customer"
                          otpType="store_pickup"
                          label="Your 8-Digit Store Counter Pickup Code"
                          description={`Tap Share OTP and confirm consent to reveal your pickup code for ${activeOrder.pickupCounterNumber || 'Counter #1'}.`}
                        />
                      )}
                    </div>
                  </div>
                )}

                {/* Packet ID Visible to Customer After Order Dispatched */}
                {(activeOrder.orderStatus === 'out_for_delivery' ||
                  activeOrder.orderStatus === 'delivered' ||
                  Boolean(activeOrder.counterDispatchedToRiderAt) ||
                  Boolean(activeOrder.customerPickedAtCounter)) &&
                  activeOrder.packetId && (
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-50/90 p-2.5 rounded-xl border border-indigo-200 text-xs">
                      <div>
                        <span className="text-[10px] font-extrabold uppercase text-indigo-950 block">
                          📦 Dispatched Packet &amp; Container ID
                        </span>
                        <span className="text-[10px] text-indigo-700">
                          {activeOrder.deliveryType === 'store_pickup'
                            ? `Verified at ${activeOrder.pickupCounterNumber || 'Counter'}`
                            : 'Verified & Dispatched for Delivery'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                        <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-black">
                          Packet ID: {activeOrder.packetId}
                        </span>
                        {activeOrder.bagId && (
                          <span className="px-2 py-1 rounded-lg bg-white text-amber-900 border border-amber-300 font-bold text-[11px]">
                            Bag: {activeOrder.bagId}
                          </span>
                        )}
                        {activeOrder.cartonBoxId && (
                          <span className="px-2 py-1 rounded-lg bg-white text-sky-900 border border-sky-300 font-bold text-[11px]">
                            Box: {activeOrder.cartonBoxId}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
              </div>

              {/* Live Map (Only when order is actively out for delivery or assigned) */}
              {activeOrder.deliveryType === 'delivery' &&
                ['assigned_to_delivery', 'out_for_delivery'].includes(activeOrder.orderStatus) && (
                  <LiveOrderTrackingMap
                    order={activeOrder}
                    onWhatsAppHelp={() => {
                      const msg = `Hi Javed Electronics, I need assistance with Order #${activeOrder.id}`;
                      openSafeExternalUrl(getWhatsAppClickToChatUrl(settings.whatsappNumber, msg));
                    }}
                  />
                )}

              {/* Store Swap Requests & Resolution History */}
              <OrderSwapRequestsBanner
                order={activeOrder}
                products={products}
                onRespondSwap={respondToOrderItemSwap}
              />

              {/* Clean Order Items Card */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Order Items ({activeOrder.items.length})
                </h2>

                <div className="divide-y divide-slate-100">
                  {activeOrder.items.map((item, idx) => {
                    const activeQty =
                      item.activeQuantity !== undefined ? item.activeQuantity : item.quantity;
                    const isZero = activeQty === 0;
                    const matchedProduct = products.find((p) => p.id === item.productId);
                    const categoryId = matchedProduct?.categoryId || 'clothing';
                    const policy = getCategoryReturnPolicy(categoryId);
                    const isDelivered = activeOrder.orderStatus === 'delivered';

                    const existingRequest = returnExchangeRequests.find(
                      (r) => r.orderId === activeOrder.id && r.productId === item.productId
                    );
                    const returnBlock = getOrderItemReturnBlockInfo(activeOrder, matchedProduct);
                    const wp = resolveProductWarrantyPolicy(matchedProduct);

                    return (
                      <div
                        key={idx}
                        className={`py-3 first:pt-1 last:pb-0 space-y-2 ${
                          isZero ? 'opacity-50' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={item.image}
                              alt={item.productName}
                              className="w-12 h-12 object-cover rounded-lg bg-slate-100 border border-slate-200 shrink-0"
                            />
                            <div className="min-w-0">
                              <p
                                className={`text-xs font-semibold text-slate-900 truncate ${
                                  isZero ? 'line-through' : ''
                                }`}
                              >
                                {item.productName}
                              </p>
                              <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                                Qty: {activeQty} × {formatINR(item.unitPrice)}
                              </p>
                              <div className="flex items-center gap-1.5 flex-wrap mt-1">
                                <span
                                  className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded border ${
                                    wp.isWarrantyApplicable
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : 'bg-slate-100 text-slate-600 border-slate-200'
                                  }`}
                                >
                                  {wp.isWarrantyApplicable
                                    ? `Warranty: ${wp.warrantyTimeFrame}`
                                    : 'Non-Warranty'}
                                </span>
                                {returnBlock.isOpenBoxAutoClosed ? (
                                  <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-300">
                                    Open-Box • Brand Warranty Only
                                  </span>
                                ) : returnBlock.isNonReturnable ? (
                                  <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200">
                                    Non-Returnable
                                  </span>
                                ) : null}
                                {item.isAddedAfterOrder && (
                                  <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                                    Added Before Pack
                                  </span>
                                )}
                                {item.swappedFromProductName && (
                                  <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                                    Swapped Item
                                  </span>
                                )}
                                {(item.cancelledQuantity || 0) > 0 && (
                                  <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200">
                                    {item.cancellationReason === 'damaged'
                                      ? `Damaged ×${item.cancelledQuantity}`
                                      : `Short ×${item.cancelledQuantity}`}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                            <span className="text-xs font-mono font-bold text-slate-900">
                              {formatINR(activeQty * item.unitPrice)}
                            </span>

                            {existingRequest ? (
                              <button
                                type="button"
                                onClick={() => setSelectedItemForReturn(item)}
                                className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                              >
                                {existingRequest.status.replace(/_/g, ' ')}
                              </button>
                            ) : isDelivered && returnBlock.blocked ? (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-extrabold border ${
                                  returnBlock.isOpenBoxAutoClosed
                                    ? 'bg-amber-50 text-amber-900 border-amber-300'
                                    : 'bg-rose-50 text-rose-800 border-rose-200'
                                }`}
                                title={returnBlock.message}
                              >
                                {returnBlock.isOpenBoxAutoClosed ? (
                                  <Lock className="w-3 h-3 text-amber-700" />
                                ) : (
                                  <Ban className="w-3 h-3 text-rose-600" />
                                )}
                                <span>
                                  {returnBlock.isOpenBoxAutoClosed
                                    ? 'Return/Replacement Auto-Closed'
                                    : 'Non-Returnable'}
                                </span>
                              </span>
                            ) : isDelivered && policy.policyType !== 'non_returnable' ? (
                              <button
                                type="button"
                                onClick={() => setSelectedItemForReturn(item)}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors"
                              >
                                Return / Exchange
                              </button>
                            ) : null}
                          </div>
                        </div>

                        {/* Open-Box Delivery Auto-Closed Notice & Brand Warranty Service Center Info */}
                        {isDelivered && returnBlock.isOpenBoxAutoClosed && (
                          <div className="p-2.5 rounded-xl bg-amber-50/90 border border-amber-200 text-[11px] text-amber-950 space-y-1.5">
                            <div className="font-extrabold flex items-center gap-1.5">
                              <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                              <span>
                                Return &amp; Replacement Auto-Closed (Open-Box Delivery) — Brand Warranty Only
                              </span>
                            </div>
                            {wp.isWarrantyApplicable ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10px] bg-white/80 rounded-lg p-2 border border-amber-200/80 text-slate-800">
                                <div className="flex items-center gap-1">
                                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>
                                    <strong>Provider:</strong>{' '}
                                    {formatWarrantyProvidedByLabel(
                                      'brand',
                                      wp.warrantyProviderName,
                                      matchedProduct?.brand
                                    )}{' '}
                                    ({wp.warrantyTimeFrame})
                                  </span>
                                </div>
                                <div className="flex items-center gap-1">
                                  {wp.warrantyClaimType === 'home_service' ? (
                                    <Home className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                  ) : (
                                    <Building2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                  )}
                                  <span>
                                    <strong>Claim:</strong>{' '}
                                    {formatWarrantyClaimTypeLabel(wp.warrantyClaimType)}
                                  </span>
                                </div>
                                {wp.serviceCenterContact && (
                                  <div className="flex items-center gap-1">
                                    <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span>
                                      <strong>Contact:</strong> {wp.serviceCenterContact}
                                    </span>
                                  </div>
                                )}
                                {wp.serviceCenterAddress && (
                                  <div className="flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span>
                                      <strong>Address:</strong> {wp.serviceCenterAddress}
                                    </span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="text-[10px] text-amber-900 flex items-center gap-1">
                                <ShieldOff className="w-3.5 h-3.5 shrink-0" />
                                <span>This item is a Non-Warranty product.</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Add Extra Item Before Order Is Packed */}
                <AddExtraItemBeforePackPanel
                  order={activeOrder}
                  products={products}
                  onAddExtraItem={addExtraItemToOrderBeforePack}
                />

                {/* Price Breakdown Summary */}
                <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="font-mono">{formatINR(activeOrder.subtotal)}</span>
                  </div>
                  {activeOrder.couponDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Coupon Discount {activeOrder.couponCode ? `(${activeOrder.couponCode})` : ''}</span>
                      <span className="font-mono">-{formatINR(activeOrder.couponDiscount)}</span>
                    </div>
                  )}
                  {activeOrder.bulkDiscountAmount && activeOrder.bulkDiscountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Bulk Order Discount</span>
                      <span className="font-mono">-{formatINR(activeOrder.bulkDiscountAmount)}</span>
                    </div>
                  )}
                  {activeOrder.prepaidDiscount && activeOrder.prepaidDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Prepaid Order Discount</span>
                      <span className="font-mono">-{formatINR(activeOrder.prepaidDiscount)}</span>
                    </div>
                  )}
                  {activeOrder.codExtraCharge && activeOrder.codExtraCharge > 0 && (
                    <div className="flex justify-between text-amber-800">
                      <span>COD Extra Charge</span>
                      <span className="font-mono">+{formatINR(activeOrder.codExtraCharge)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-700 font-medium">
                    <span>
                      {activeOrder.deliveryType === 'store_pickup'
                        ? 'Store Counter Pickup'
                        : 'Home Delivery Charge'}
                    </span>
                    <span className="font-mono">
                      {activeOrder.deliveryType === 'store_pickup' ? (
                        <span className="text-emerald-700 font-bold">FREE</span>
                      ) : (
                        `+${formatINR(activeOrder.deliveryFee > 0 ? activeOrder.deliveryFee : settings.deliveryFee || 40)}`
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-900 pt-1.5 border-t border-slate-100 text-sm">
                    <span>Total</span>
                    <span className="font-mono">{formatINR(activeOrder.finalTotal)}</span>
                  </div>
                  {(activeOrder.refundedAmount || 0) > 0 && (
                    <div className="flex justify-between text-emerald-700 font-bold text-[11px] pt-1">
                      <span>
                        {activeOrder.refundStatus === 'cod_adjusted'
                          ? 'Short Item COD Adjustment'
                          : 'Short / Swap Refund Processed'}
                      </span>
                      <span className="font-mono">-{formatINR(activeOrder.refundedAmount || 0)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Clean Status History */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Status Timeline
                </h2>
                <div className="space-y-2.5 border-l-2 border-slate-200 ml-2 pl-4 text-xs">
                  {activeOrder.statusHistory.map((hist, idx) => (
                    <div key={idx} className="relative">
                      <div className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-blue-600 ring-2 ring-white" />
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 uppercase text-[11px]">
                          {hist.status.replace(/_/g, ' ')}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {new Date(hist.timestamp).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      {hist.note && <p className="text-slate-600 text-[11px] mt-0.5">{hist.note}</p>}
                    </div>
                  ))}
                </div>
              </div>

              {/* Cancellation Form */}
              {showCancelBox && (
                <div className="p-4 bg-white border border-rose-200 rounded-xl space-y-2.5">
                  <span className="text-xs font-bold text-slate-900 block">
                    Cancel Order
                  </span>
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Reason for cancellation"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setShowCancelBox(false)}
                      className="px-3 py-1.5 text-xs text-slate-600 cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      onClick={handleCancelSubmit}
                      className="px-3 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Confirm Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Submitted Return / Replacement Details */}
              {activeOrder.returnDetails && (
                <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      Return / Replacement Request Submitted
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold uppercase">
                      Under Review
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-600 pt-1">
                    <div>
                      <span className="text-[11px] text-slate-400 block">Issue / Reason</span>
                      <span className="font-semibold text-slate-900">
                        {activeOrder.returnDetails.reason}
                      </span>
                    </div>
                    {(activeOrder.returnDetails.sku || activeOrder.returnDetails.serialNumber) && (
                      <div>
                        <span className="text-[11px] text-slate-400 block">SKU / Serial Number</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {[activeOrder.returnDetails.sku, activeOrder.returnDetails.serialNumber]
                            .filter(Boolean)
                            .join(' • ')}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {(activeOrder.returnDetails.unboxingVideoName ||
                      activeOrder.returnDetails.unboxingVideoUrl) && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-[11px] font-medium">
                        <Video className="w-3.5 h-3.5 text-blue-600" />
                        <span>
                          Unboxing Video: {activeOrder.returnDetails.unboxingVideoName || 'Attached'}
                        </span>
                      </span>
                    )}

                    {activeOrder.returnDetails.proofImages &&
                      activeOrder.returnDetails.proofImages.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          {activeOrder.returnDetails.proofImages.map((img, i) => (
                            <img
                              key={i}
                              src={img}
                              alt="Issue proof"
                              onClick={() => setViewingPodModal(img)}
                              className="w-10 h-10 rounded-lg object-cover border border-slate-200 cursor-pointer"
                            />
                          ))}
                        </div>
                      )}
                  </div>
                </div>
              )}

              {/* Clean Return / Replacement Form */}
              {showReturnBox && (
                <div className="p-4 sm:p-5 bg-white border border-slate-200 rounded-xl space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-bold text-slate-900 block">
                        Request Return / Replacement
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Upload unboxing video (showing SKU/Serial number) &amp; proof of damage or issue
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowReturnBox(false);
                        setReturnFormError(null);
                      }}
                      className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Product & SKU / Serial Number */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                        Select Product
                      </label>
                      <select
                        value={selectedReturnItem?.productId || ''}
                        onChange={(e) => setReturnProductId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
                      >
                        {activeOrder.items.map((it) => (
                          <option key={it.productId} value={it.productId}>
                            {it.productName} ({it.sku})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                        SKU / Serial Number (if applicable)
                      </label>
                      <input
                        type="text"
                        value={returnSerialNumber}
                        onChange={(e) => setReturnSerialNumber(e.target.value)}
                        placeholder={`SKU: ${selectedReturnItem?.sku || 'Enter Serial / IMEI No.'}`}
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
                      />
                    </div>
                  </div>

                  {/* Issue Type & Reason */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                        Issue Type
                      </label>
                      <select
                        value={returnIssueType}
                        onChange={(e) => setReturnIssueType(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
                      >
                        <option value="damaged_in_transit">Damaged Product / Packaging</option>
                        <option value="defective_not_working">Defective / Not Working</option>
                        <option value="wrong_item_received">Wrong Item / Model Received</option>
                        <option value="missing_accessories">Missing Parts / Accessories</option>
                        <option value="other">Other Issue</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                        Reason for Return *
                      </label>
                      <input
                        type="text"
                        value={returnReason}
                        onChange={(e) => {
                          setReturnReason(e.target.value);
                          setReturnFormError(null);
                        }}
                        placeholder="Describe the damage or issue"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
                      />
                    </div>
                  </div>

                  {/* Upload Unboxing Video & Damage / Issue Proof */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* 1. Unboxing Video Upload */}
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <Video className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>Unboxing Video</span>
                        </span>
                        <span className="text-[10px] text-slate-500 font-medium">
                          Show SKU / Serial No.
                        </span>
                      </div>

                      {unboxingVideoName ? (
                        <div className="space-y-2">
                          {unboxingVideoUrl && (
                            <video
                              src={unboxingVideoUrl}
                              controls
                              className="w-full h-24 rounded-lg bg-slate-900 object-cover"
                            />
                          )}
                          <div className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs">
                            <span className="truncate font-medium text-slate-700">
                              {unboxingVideoName}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setUnboxingVideoUrl('');
                                setUnboxingVideoName('');
                              }}
                              className="text-rose-600 hover:text-rose-700 p-0.5 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center gap-1 py-3 px-3 bg-white hover:bg-slate-50 border border-dashed border-slate-300 rounded-lg cursor-pointer transition-colors text-center">
                          <Upload className="w-4 h-4 text-slate-500" />
                          <span className="text-xs font-semibold text-slate-800">
                            Upload Unboxing Video
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Clearly show label, SKU/Serial number &amp; product
                          </span>
                          <input
                            type="file"
                            accept="video/*"
                            onChange={handleVideoUpload}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>

                    {/* 2. Proof of Damaged or Other Issue (Photos) */}
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <Camera className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                          <span>Proof of Damage / Issue</span>
                        </span>
                        <span className="text-[10px] text-slate-500 font-medium">
                          {damageProofImages.length}/3 Photos
                        </span>
                      </div>

                      {damageProofImages.length < 3 && (
                        <label className="flex flex-col items-center justify-center gap-1 py-3 px-3 bg-white hover:bg-slate-50 border border-dashed border-slate-300 rounded-lg cursor-pointer transition-colors text-center">
                          <Upload className="w-4 h-4 text-slate-500" />
                          <span className="text-xs font-semibold text-slate-800">
                            Upload Damage / Issue Photo
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Photo of damaged part, serial sticker or defect
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={handleDamagePhotoUpload}
                            className="hidden"
                          />
                        </label>
                      )}

                      {damageProofImages.length > 0 && (
                        <div className="flex items-center gap-2 pt-1">
                          {damageProofImages.map((img, i) => (
                            <div
                              key={i}
                              className="relative w-12 h-12 rounded-lg border border-slate-200 overflow-hidden bg-white shrink-0"
                            >
                              <img src={img} alt="Proof" className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={() =>
                                  setDamageProofImages((prev) =>
                                    prev.filter((_, idx) => idx !== i)
                                  )
                                }
                                className="absolute top-0.5 right-0.5 w-4 h-4 bg-slate-900/80 text-white rounded-full flex items-center justify-center text-[10px] cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {returnFormError && (
                    <p className="text-xs font-semibold text-rose-600">{returnFormError}</p>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowReturnBox(false);
                        setReturnFormError(null);
                      }}
                      className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={handleReturnSubmit}
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Submit Request
                    </button>
                  </div>
                </div>
              )}

              {/* Bottom Action Buttons */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 flex-1 sm:flex-initial">
                  <button
                    onClick={() => setActiveModal('invoice')}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer flex-1 sm:flex-initial"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Invoice</span>
                  </button>

                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 flex-1 sm:flex-initial"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Help / Support</span>
                  </a>
                </div>

                <div className="flex items-center gap-2">
                  {canCancel && !showCancelBox && (
                    <button
                      onClick={() => setShowCancelBox(true)}
                      className="px-3.5 py-2 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Cancel Order
                    </button>
                  )}

                  {canReturn && !showReturnBox && (
                    <button
                      onClick={() => setShowReturnBox(true)}
                      className="px-3.5 py-2 text-slate-700 hover:bg-slate-100 border border-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Return Order
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500 text-xs">
              No order found matching your search. Please check the Order ID.
            </div>
          )}
        </div>
      </main>

      {/* Delivery Photo Preview Modal */}
      {viewingPodModal && (
        <div className="fixed inset-0 z-[80] bg-slate-950/80 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="p-3.5 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-xs text-slate-900">Delivery Photo</span>
              <button
                type="button"
                onClick={() => setViewingPodModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-slate-100 flex items-center justify-center max-h-[70vh] overflow-hidden">
              <img
                src={viewingPodModal}
                alt="Proof of delivery"
                className="max-h-[65vh] w-auto max-w-full object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Product Return / Exchange Modal */}
      {selectedItemForReturn && activeOrder && (
        <ProductReturnExchangeModal
          order={activeOrder}
          item={selectedItemForReturn}
          isOpen={!!selectedItemForReturn}
          onClose={() => setSelectedItemForReturn(null)}
        />
      )}
      {/* Open Box Delivery Doorstep Verification Modal */}
      {showOpenBoxModal && activeOrder && (
        <OpenBoxDeliveryModal
          isOpen={showOpenBoxModal}
          onClose={() => setShowOpenBoxModal(false)}
          orderId={activeOrder.id}
          itemCount={activeOrder.items?.length}
        />
      )}
    </div>
  );
};
