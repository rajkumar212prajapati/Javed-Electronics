import React, { useState, useRef, useEffect } from 'react';
import { Order, RiderFlowStep } from '../../types';
import { InHouseRider as Rider } from '../../data/mockDeliveryPartners';
import { formatINR } from '../../utils/currency';
import { useStore } from '../../context/StoreContext';
import { cleanCustomerName } from '../../utils/cleaners';
import { isOrderEligibleForOpenBox } from '../../utils/openBoxDelivery';
import { RiderOrderRouteMap } from './RiderOrderRouteMap';
import { OpenBoxDeliveryModal } from '../orders/OpenBoxDeliveryModal';
import { isNoRiderCodModel } from '../../utils/settlementCalculator';
import { generateQrDataUrl } from '../../utils/qrcode';
import {
  MapPin,
  Phone,
  Navigation,
  Banknote,
  QrCode,
  Camera,
  CheckCircle2,
  RotateCcw,
  KeyRound,
  AlertCircle,
  Package,
  LayoutGrid,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from 'lucide-react';

interface RiderAssignedOrderFullScreenProps {
  order: Order;
  rider: Rider;
  totalPendingCount: number;
  onMinimizeToPortal: () => void;
  onOrderCompleted: (message: string) => void;
}

const SAMPLE_POD_IMAGES = [
  'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1580674684081-7617fbf3d745?auto=format&fit=crop&w=800&q=80',
];

const RTO_REASONS = [
  { id: 'customer_not_answering', label: 'Customer Not Answering Call' },
  { id: 'address_not_found', label: 'Address Not Found / Unreachable' },
  { id: 'wrong_address', label: 'Wrong Delivery Address' },
  { id: 'wrong_order_placed', label: 'Wrong Order Placed' },
  { id: 'customer_not_accepting', label: 'Customer Refused Delivery' },
  { id: 'customer_rescheduled_cancel', label: 'Customer Cancelled / Rescheduled' },
] as const;

const STEP_TITLES: Record<RiderFlowStep, string> = {
  assigned: 'Assigned',
  pickup_counter: 'Pickup for Counter',
  mark_dispatched: 'Mark Dispatched',
  arrived_customer: 'Arrived At Customer Address',
  cod_collected: 'COD Collected',
  product_pod: 'Product POD',
  final_action: 'Mark Delivered or Mark RTO',
};

export const RiderAssignedOrderFullScreen: React.FC<RiderAssignedOrderFullScreenProps> = ({
  order,
  rider,
  totalPendingCount,
  onMinimizeToPortal,
  onOrderCompleted,
}) => {
  const {
    settings,
    products,
    dispatchOrderToRiderAtCounter,
    updateRiderOrderStep,
    completeDelivery,
    requestDeliveryApprovalWithoutOtp,
    requestOrderRto,
    outlets,
  } = useStore();

  const resolveOrderItemImage = (item: Order['items'][number]) => {
    if (item.image && item.image.trim()) return item.image;
    return products.find((p) => p.id === item.productId)?.images?.[0] || '';
  };

  const isCodOrder = order.paymentMethod === 'cod' || Boolean(order.dispatchDetails?.isCod);
  const orderOutlet = outlets.find((o) => o.id === order.outletId);
  const isRiderCodBlocked = Boolean(isCodOrder && isNoRiderCodModel(orderOutlet?.ownershipModel));
  const targetOtp =
    order.deliveryCode ||
    order.dispatchDetails?.riderOtp ||
    order.id.replace(/\D/g, '').slice(-4) ||
    '4829';

  const resolveInitialStep = (o: Order): RiderFlowStep => {
    if (o.riderFlowStep) return o.riderFlowStep;
    if (o.orderStatus === 'out_for_delivery') return 'arrived_customer';
    return 'assigned';
  };

  const currentStep: RiderFlowStep = resolveInitialStep(order);

  // Route map & open box info visibility
  const [showRouteMap, setShowRouteMap] = useState(false);
  const [showOpenBoxTerms, setShowOpenBoxTerms] = useState(false);

  // Step 4: COD Collected state
  const [collectedAmount, setCollectedAmount] = useState<number>(
    order.riderCodCollectedAmount ?? (isCodOrder ? order.finalTotal : 0)
  );
  const [paymentMethodCollected, setPaymentMethodCollected] = useState<'cash' | 'doorstep_upi_qr'>(
    order.riderCodCollectedMethod || 'cash'
  );
  const [paymentPodImageUrl, setPaymentPodImageUrl] = useState<string>(
    order.riderCodPaymentPodImageUrl || order.deliveryProof?.paymentPodImageUrl || ''
  );
  const [companyUpiQrUrl, setCompanyUpiQrUrl] = useState<string>('');
  const paymentPodInputRef = useRef<HTMLInputElement>(null);
  const [codConfirmed, setCodConfirmed] = useState<boolean>(!isCodOrder);

  // Step 5: Product POD state
  const [podImageUrl, setPodImageUrl] = useState<string>(
    order.riderPodImageUrl || order.deliveryProof?.podImageUrl || ''
  );
  const [receiverName, setReceiverName] = useState<string>(
    order.riderPodReceiverName || cleanCustomerName(order.customer.name)
  );
  const [podNote, setPodNote] = useState<string>(
    order.riderPodNote || 'Delivered parcel safely'
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Step 6: Final Action (Mark Delivered vs Mark RTO)
  const [finalMode, setFinalMode] = useState<'delivered' | 'rto'>('delivered');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '']);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [isOtpVerified, setIsOtpVerified] = useState<boolean>(false);
  const [customerDeniedOtp, setCustomerDeniedOtp] = useState<boolean>(false);
  const [otpRequestSubmitted, setOtpRequestSubmitted] = useState<boolean>(false);
  const otpInputRefs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
  ];

  // RTO state
  const [rtoReason, setRtoReason] =
    useState<(typeof RTO_REASONS)[number]['id']>('customer_not_answering');
  const [rtoNotes, setRtoNotes] = useState<string>('');
  const [stepError, setStepError] = useState<string | null>(null);

  // Generate Company UPI QR Code for COD doorstep UPI collection
  useEffect(() => {
    if (!isCodOrder) return;
    const upiId = settings.upiId || 'javed.electronics@icici';
    const upiName = settings.upiName || settings.storeName || 'Javed Electronics';
    const amt = Math.max(0, Number(collectedAmount) || order.finalTotal || 0);
    const payload = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
      upiName
    )}&am=${amt}&tr=COD-${encodeURIComponent(order.id)}&tn=${encodeURIComponent(
      `COD Order ${order.id}`
    )}&cu=INR`;

    generateQrDataUrl(payload, { width: 220 }).then((url) => {
      setCompanyUpiQrUrl(url);
    });
  }, [isCodOrder, settings.upiId, settings.upiName, settings.storeName, collectedAmount, order.finalTotal, order.id]);

  // Reset local form states when active order switches
  useEffect(() => {
    setCollectedAmount(order.riderCodCollectedAmount ?? (isCodOrder ? order.finalTotal : 0));
    setPaymentMethodCollected(order.riderCodCollectedMethod || 'cash');
    setPaymentPodImageUrl(order.riderCodPaymentPodImageUrl || order.deliveryProof?.paymentPodImageUrl || '');
    setCodConfirmed(!isCodOrder);
    setPodImageUrl(order.riderPodImageUrl || order.deliveryProof?.podImageUrl || '');
    setReceiverName(order.riderPodReceiverName || cleanCustomerName(order.customer.name));
    setPodNote(order.riderPodNote || 'Delivered parcel safely');
    setOtpDigits(['', '', '', '']);
    setOtpError(null);
    setIsOtpVerified(false);
    setCustomerDeniedOtp(false);
    setOtpRequestSubmitted(false);
    setFinalMode('delivered');
    setRtoNotes('');
    setStepError(null);
    setShowRouteMap(false);
  }, [order.id, isCodOrder, order.finalTotal, order.customer.name, order.riderCodCollectedAmount, order.riderCodCollectedMethod, order.riderCodPaymentPodImageUrl, order.deliveryProof?.paymentPodImageUrl, order.riderPodImageUrl, order.deliveryProof?.podImageUrl, order.riderPodReceiverName, order.riderPodNote]);

  const destinationAddress = `${order.shippingAddress?.addressLine || order.customer.address}${
    order.customer.landmark ? `, Near ${order.customer.landmark}` : ''
  }, ${order.shippingAddress?.area || order.customer.area || ''}, ${
    order.shippingAddress?.city || 'Nalasopara'
  } ${order.shippingAddress?.pincode || order.customer.pincode || ''}`;
  const destPin = order.deliveryCoordinates || order.customer.coordinates;
  const mapplsNavUrl = destPin
    ? `https://maps.mappls.com/direction?destination=${destPin.lat},${destPin.lng}&mode=driving`
    : `https://maps.mappls.com/search?query=${encodeURIComponent(destinationAddress)}`;

  // Check if order is already pending RTO or pending OTP bypass store approval
  const isRtoPending =
    order.rtoRequest?.status === 'pending_store_approval' ||
    order.rtoRequest?.status === 'pending' ||
    order.orderStatus === 'return_requested';
  const isOtpApprovalPending =
    order.otpBypassRequest?.status === 'pending_approval' || otpRequestSubmitted;

  // Handlers for strict one-by-one progression
  const handleStep1Accept = () => {
    setStepError(null);
    updateRiderOrderStep({
      orderId: order.id,
      nextStep: 'pickup_counter',
      riderName: rider.name,
    });
  };

  const handleStep2ConfirmCounterPickup = () => {
    setStepError(null);
    if (!order.counterDispatchedToRiderAt) {
      dispatchOrderToRiderAtCounter({
        orderId: order.id,
        code8Digit: order.riderPickupCode8Digit || '63819204',
        staffName: 'Store Counter',
      });
    }
    updateRiderOrderStep({
      orderId: order.id,
      nextStep: 'mark_dispatched',
      riderName: rider.name,
    });
  };

  const handleStep2bMarkDispatched = () => {
    setStepError(null);
    updateRiderOrderStep({
      orderId: order.id,
      nextStep: 'arrived_customer',
      riderName: rider.name,
    });
  };

  const handleStep3ArrivedAtCustomer = () => {
    setStepError(null);
    updateRiderOrderStep({
      orderId: order.id,
      nextStep: isCodOrder ? 'cod_collected' : 'product_pod',
      riderName: rider.name,
    });
  };

  const handlePaymentPodUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPaymentPodImageUrl(reader.result);
        setStepError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSnapQuickPaymentPod = () => {
    setPaymentPodImageUrl(
      'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=800&q=80'
    );
    setStepError(null);
  };

  const handleStep4CodCollected = () => {
    if (isRiderCodBlocked) {
      setStepError(
        `Rider COD is strictly prohibited for ${orderOutlet?.ownershipModel} store (${orderOutlet?.name}). Contact store manager.`
      );
      return;
    }
    if (paymentMethodCollected === 'doorstep_upi_qr' && !paymentPodImageUrl) {
      setStepError('Please take a Payment POD photo of the customer UPI payment screen before marking as Paid.');
      return;
    }
    if (!codConfirmed || collectedAmount <= 0) {
      setStepError('Confirm COD payment before proceeding.');
      return;
    }
    setStepError(null);
    updateRiderOrderStep({
      orderId: order.id,
      nextStep: 'product_pod',
      riderName: rider.name,
      collectedAmount: Number(collectedAmount),
      paymentMethodCollected,
      paymentPodImageUrl: paymentMethodCollected === 'doorstep_upi_qr' ? paymentPodImageUrl : undefined,
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPodImageUrl(reader.result);
        setStepError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSnapQuickPod = () => {
    const sample = SAMPLE_POD_IMAGES[Math.floor(Math.random() * SAMPLE_POD_IMAGES.length)];
    setPodImageUrl(sample);
    setStepError(null);
  };

  const handleStep5SavePod = () => {
    if (!podImageUrl) {
      setStepError('Product POD photo is required.');
      return;
    }
    setStepError(null);
    updateRiderOrderStep({
      orderId: order.id,
      nextStep: 'final_action',
      riderName: rider.name,
      podImageUrl,
      receiverName: receiverName.trim() || cleanCustomerName(order.customer.name),
      note: podNote.trim() || 'Product POD captured',
    });
  };

  const handleDigitChange = (index: number, value: string) => {
    const cleaned = value.replace(/\D/g, '').slice(-1);
    const nextDigits = [...otpDigits];
    nextDigits[index] = cleaned;
    setOtpDigits(nextDigits);
    setOtpError(null);

    if (cleaned && index < 3) {
      otpInputRefs[index + 1].current?.focus();
    }

    const code = nextDigits.join('');
    if (code.length === 4) {
      if (code === targetOtp) {
        setIsOtpVerified(true);
        setOtpError(null);
      } else {
        setIsOtpVerified(false);
        setOtpError(`Incorrect OTP (${code}).`);
      }
    } else {
      setIsOtpVerified(false);
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs[index - 1].current?.focus();
    }
  };

  const handleCustomerDeniedOtp = () => {
    const resolvedPod =
      podImageUrl || order.riderPodImageUrl || order.deliveryProof?.podImageUrl || '';
    if (!resolvedPod) {
      setCustomerDeniedOtp(true);
      setOtpError(null);
      setStepError('Product POD photo is compulsory when customer denies OTP.');
      return;
    }
    const res = requestDeliveryApprovalWithoutOtp({
      orderId: order.id,
      riderId: rider.id,
      riderName: rider.name,
      riderPhone: rider.phone,
      podImageUrl: resolvedPod,
      note: podNote || 'Customer denied OTP. Compulsory POD attached.',
      collectedAmount: isCodOrder ? Number(collectedAmount) : 0,
      paymentMethodCollected,
    });
    if (!res.success) {
      setStepError(res.message);
      return;
    }
    setStepError(null);
    setOtpError(null);
    setCustomerDeniedOtp(true);
    setOtpRequestSubmitted(true);
  };

  const handleFinalMarkDelivered = () => {
    if (customerDeniedOtp) {
      if (!podImageUrl) {
        setStepError('Product POD photo is compulsory when customer denies OTP.');
        return;
      }
      const res = requestDeliveryApprovalWithoutOtp({
        orderId: order.id,
        riderId: rider.id,
        riderName: rider.name,
        riderPhone: rider.phone,
        podImageUrl,
        note: podNote || 'Customer denied OTP. Compulsory POD attached.',
        collectedAmount: isCodOrder ? Number(collectedAmount) : 0,
        paymentMethodCollected,
      });
      if (!res.success) {
        setStepError(res.message);
        return;
      }
      setStepError(null);
      setOtpRequestSubmitted(true);
      return;
    }

    if (!isOtpVerified) {
      setOtpError('Enter customer 4-digit OTP to mark delivered.');
      return;
    }

    completeDelivery(order.id, {
      collectedAmount: isCodOrder ? Number(collectedAmount) : 0,
      paymentMethodCollected,
      paymentPodImageUrl: paymentMethodCollected === 'doorstep_upi_qr' ? paymentPodImageUrl : undefined,
      receiverName: receiverName.trim() || cleanCustomerName(order.customer.name),
      note: podNote.trim() || 'Delivered with OTP & Product POD',
      podImageUrl,
      deliveryPinEntered: otpDigits.join(''),
      verifiedOtp: true,
    });
    onOrderCompleted(`Order ${order.id} marked delivered.`);
  };

  const handleFinalMarkRto = (e: React.FormEvent) => {
    e.preventDefault();
    const matchedReason = RTO_REASONS.find((r) => r.id === rtoReason);
    const res = requestOrderRto(order.id, {
      reason: rtoReason,
      reasonText: matchedReason?.label || rtoReason,
      notes: rtoNotes.trim(),
      riderNotes: rtoNotes.trim() || matchedReason?.label || 'Returned by rider',
      requestedAt: new Date().toISOString(),
      requestedByRiderId: rider.id,
      requestedByRiderName: rider.name,
      riderId: rider.id,
      riderName: rider.name,
      status: 'pending_store_approval',
    });
    if (res.success) {
      onOrderCompleted(`RTO submitted for Order ${order.id}.`);
    } else {
      setStepError(res.message);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-50 flex flex-col w-screen h-screen overflow-hidden text-slate-900">
      {/* Clean Top Bar (No step pills, no jump navigation) */}
      <header className="bg-white border-b border-slate-200 px-4 py-3.5 shrink-0 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono font-black text-sm text-slate-900">{order.id}</span>
            {totalPendingCount > 1 && (
              <span className="text-[11px] font-semibold text-slate-500">
                (1 of {totalPendingCount})
              </span>
            )}
          </div>
          <h2 className="text-base font-black text-slate-900 truncate">
            {STEP_TITLES[currentStep]}
          </h2>
        </div>

        <button
          type="button"
          onClick={onMinimizeToPortal}
          className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>Portal</span>
        </button>
      </header>

      {/* Main Full-Screen Single-Step Content */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-md mx-auto space-y-4">
          {stepError && (
            <div className="p-3 rounded-xl bg-white border border-rose-300 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{stepError}</span>
            </div>
          )}

          {isRtoPending ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-black text-sm text-slate-900">RTO Pending Store Approval</span>
                <span className="font-mono font-bold text-slate-500">{order.id}</span>
              </div>
              <p className="text-slate-600">
                Reason: {order.rtoRequest?.reasonText || order.rtoRequest?.reason}
              </p>
              {order.rtoRequest?.riderNotes && (
                <p className="text-slate-600">Note: {order.rtoRequest.riderNotes}</p>
              )}
              <button
                type="button"
                onClick={onMinimizeToPortal}
                className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
              >
                Open Portal
              </button>
            </div>
          ) : isOtpApprovalPending ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-black text-slate-900">
                  Request Submitted
                </h3>
                <p className="text-xs font-semibold text-slate-600">
                  Request submitted please wait or contact to store team
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <a
                  href={`tel:${order.pickupStoreContactPhone || settings.phone || '+919839011223'}`}
                  className="flex-1 py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Phone className="w-4 h-4" />
                  <span>Contact Store Team</span>
                </a>
                <button
                  type="button"
                  onClick={onMinimizeToPortal}
                  className="flex-1 py-3 px-4 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs cursor-pointer"
                >
                  Open Portal
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* STEP 1: ASSIGNED */}
              {currentStep === 'assigned' && (
                <div className="space-y-4">
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <span className="text-xs font-bold text-slate-500 uppercase">Status</span>
                      <span className="text-xs font-black text-slate-900">Assigned</span>
                    </div>

                    <div className="space-y-1">
                      <span className="text-xs font-bold text-slate-500 uppercase block">
                        Customer
                      </span>
                      <p className="text-base font-extrabold text-slate-900">
                        {cleanCustomerName(order.customer.name)}
                      </p>
                      <p className="text-xs text-slate-600 flex items-start gap-1.5 pt-1">
                        <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <span>{destinationAddress}</span>
                      </p>
                    </div>

                    <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-500">Payment</span>
                      <span className="font-mono font-black text-slate-900">
                        {isCodOrder ? `COD • ${formatINR(order.finalTotal)}` : 'Prepaid'}
                      </span>
                    </div>

                    <div className="border-t border-slate-100 pt-3 space-y-2.5">
                      <span className="text-xs font-bold text-slate-500 uppercase block">
                        Ordered Products ({order.items.length})
                      </span>
                      <ul className="space-y-2 text-xs text-slate-800">
                        {order.items.map((item, idx) => {
                          const imgSrc = resolveOrderItemImage(item);
                          return (
                            <li
                              key={`${item.productId}-${idx}`}
                              className="flex items-center gap-3 p-2 rounded-xl bg-slate-50 border border-slate-200/80"
                            >
                              <div className="w-12 h-12 rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center shrink-0">
                                {imgSrc ? (
                                  <img
                                    src={imgSrc}
                                    alt={item.productName}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Package className="w-5 h-5 text-slate-400" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="font-bold text-slate-900 leading-snug line-clamp-2">
                                  {item.productName}
                                </p>
                                {item.variant && (
                                  <p className="text-[10px] text-slate-500 truncate">{item.variant}</p>
                                )}
                              </div>
                              <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-mono text-[11px] font-black shrink-0">
                                Qty: {item.quantity}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: PICKUP FOR COUNTER (SHOW ONLY COUNTER ID AND OTP CODE) */}
              {currentStep === 'pickup_counter' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 text-center">
                  <div className="space-y-1.5 pb-4 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                      Counter ID
                    </span>
                    <div className="text-2xl font-black font-mono text-slate-900">
                      {order.pickupCounterNumber || order.pickupCounterId || 'Counter #2'}
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                      OTP Code
                    </span>
                    <div className="text-3xl font-black font-mono tracking-widest text-slate-900 bg-slate-50 py-4 px-5 rounded-xl border border-slate-200 inline-block">
                      {order.riderPickupCode8Digit || '63819204'}
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: MARK DISPATCHED */}
              {currentStep === 'mark_dispatched' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 text-xs">
                    <span className="font-bold text-slate-500 uppercase">Order ID</span>
                    <span className="font-mono font-black text-slate-900">{order.id}</span>
                  </div>

                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 text-xs">
                    <span className="font-bold text-slate-500 uppercase">Counter Pickup</span>
                    <span className="font-semibold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{order.pickupCounterNumber || order.pickupCounterId || 'Counter #2'}</span>
                    </span>
                  </div>

                  <div className="space-y-2 pb-3 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-500 uppercase block">
                      Ordered Products ({order.items.length})
                    </span>
                    <div className="space-y-1.5">
                      {order.items.map((item, idx) => {
                        const imgSrc = resolveOrderItemImage(item);
                        return (
                          <div key={`${item.productId}-${idx}`} className="flex items-center gap-2.5 text-xs">
                            <div className="w-9 h-9 rounded-lg overflow-hidden bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                              {imgSrc ? (
                                <img src={imgSrc} alt={item.productName} className="w-full h-full object-cover" />
                              ) : (
                                <Package className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                            <span className="font-bold text-slate-900 truncate flex-1">{item.productName}</span>
                            <span className="font-mono font-black text-slate-700 shrink-0">Qty: {item.quantity}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-xs font-bold text-slate-500 uppercase block">
                      Destination
                    </span>
                    <p className="text-sm font-extrabold text-slate-900">
                      {cleanCustomerName(order.customer.name)}
                    </p>
                    <p className="text-xs text-slate-600 flex items-start gap-1.5 pt-1">
                      <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <span>{destinationAddress}</span>
                    </p>
                  </div>
                </div>
              )}

              {/* STEP 4: ARRIVED AT CUSTOMER ADDRESS */}
              {currentStep === 'arrived_customer' && (
                <div className="space-y-4">
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                    <div className="space-y-1">
                      <span className="text-xs font-bold text-slate-500 uppercase block">
                        Customer Address
                      </span>
                      <p className="text-base font-extrabold text-slate-900">
                        {cleanCustomerName(order.customer.name)}
                      </p>
                      <p className="text-xs text-slate-600 flex items-start gap-1.5 pt-1">
                        <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <span>{destinationAddress}</span>
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                      <a
                        href={`tel:${order.shippingAddress?.phone || order.customer.phone}`}
                        className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call Customer</span>
                      </a>
                      <a
                        href={mapplsNavUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs flex items-center justify-center gap-1.5"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Open Mappls</span>
                        <ExternalLink className="w-3 h-3 opacity-60" />
                      </a>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowRouteMap((prev) => !prev)}
                      className="w-full py-2.5 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold flex items-center justify-between cursor-pointer"
                    >
                      <span>Route Navigation</span>
                      {showRouteMap ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    {showRouteMap && (
                      <div className="pt-1">
                        <RiderOrderRouteMap order={order} />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 4: COD COLLECTED (ONLY FOR COD ORDERS) */}
              {currentStep === 'cod_collected' && isCodOrder && (
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  {isRiderCodBlocked && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-900 text-xs space-y-1">
                      <p className="font-extrabold flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>Rider COD Prohibited ({orderOutlet?.ownershipModel} Store)</span>
                      </p>
                      <p className="text-[11px] leading-relaxed">
                        FOFO / COFO / FOCO stores ({orderOutlet?.name}) cannot take Rider COD. Do not collect cash; contact the store desk immediately.
                      </p>
                    </div>
                  )}
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-500 uppercase">
                      COD Amount Due
                    </span>
                    <span className="text-2xl font-black font-mono text-slate-900">
                      {formatINR(order.finalTotal)}
                    </span>
                  </div>

                  {/* Ordered Product Summary */}
                  <div className="space-y-1.5 bg-slate-50 rounded-xl p-2.5 border border-slate-200/80">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">
                      Order Items ({order.items.length})
                    </span>
                    {order.items.map((item, idx) => {
                      const imgSrc = resolveOrderItemImage(item);
                      return (
                        <div key={`${item.productId}-${idx}`} className="flex items-center gap-2.5 text-xs">
                          <div className="w-9 h-9 rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center shrink-0">
                            {imgSrc ? (
                              <img src={imgSrc} alt={item.productName} className="w-full h-full object-cover" />
                            ) : (
                              <Package className="w-4 h-4 text-slate-400" />
                            )}
                          </div>
                          <span className="font-bold text-slate-900 truncate flex-1">{item.productName}</span>
                          <span className="font-mono font-black text-slate-700 shrink-0">Qty: {item.quantity}</span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">
                      Collect COD Payment Mode
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMethodCollected('cash');
                          setStepError(null);
                        }}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                          paymentMethodCollected === 'cash'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        <Banknote className="w-4 h-4" />
                        <span>Cash Received</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMethodCollected('doorstep_upi_qr');
                          setStepError(null);
                        }}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                          paymentMethodCollected === 'doorstep_upi_qr'
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        <QrCode className="w-4 h-4" />
                        <span>Company UPI QR</span>
                      </button>
                    </div>
                  </div>

                  {/* COMPANY UPI QR CODE + PAYMENT POD PHOTO CAPTURE */}
                  {paymentMethodCollected === 'doorstep_upi_qr' && (
                    <div className="space-y-3 rounded-2xl border-2 border-indigo-200 bg-indigo-50/40 p-3.5">
                      <div className="text-center space-y-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-800 block">
                          Show Company UPI QR to Customer
                        </span>
                        <div className="inline-block bg-white p-2.5 rounded-2xl border border-indigo-200 shadow-xs">
                          {companyUpiQrUrl ? (
                            <img
                              src={companyUpiQrUrl}
                              alt="Company UPI QR Code"
                              className="w-44 h-44 object-contain mx-auto"
                            />
                          ) : (
                            <div className="w-44 h-44 flex items-center justify-center text-xs text-slate-400">
                              Generating QR...
                            </div>
                          )}
                        </div>
                        <div className="text-xs">
                          <p className="font-extrabold text-slate-900">
                            {settings.upiName || settings.storeName || 'Javed Electronics'}
                          </p>
                          <p className="font-mono text-[11px] font-bold text-indigo-700">
                            {settings.upiId || 'javed.electronics@icici'}
                          </p>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            Payable: <strong className="font-mono text-slate-900">{formatINR(collectedAmount)}</strong> · Ref: COD-{order.id}
                          </p>
                        </div>
                      </div>

                      {/* PAYMENT POD PHOTO CAPTURE */}
                      <div className="border-t border-indigo-200 pt-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                            <Camera className="w-4 h-4 text-indigo-600" />
                            <span>Take Payment POD Pic (Required for UPI) *</span>
                          </span>
                          {paymentPodImageUrl && (
                            <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                              POD Captured
                            </span>
                          )}
                        </div>

                        <input
                          ref={paymentPodInputRef}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handlePaymentPodUpload}
                          className="hidden"
                        />

                        {paymentPodImageUrl ? (
                          <div className="space-y-2">
                            <div className="rounded-xl overflow-hidden border border-indigo-200 bg-black max-h-44 flex items-center justify-center">
                              <img
                                src={paymentPodImageUrl}
                                alt="Payment POD Proof"
                                className="w-full h-44 object-cover"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => paymentPodInputRef.current?.click()}
                              className="w-full py-2 rounded-xl bg-white border border-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
                            >
                              Retake Payment POD Photo
                            </button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => paymentPodInputRef.current?.click()}
                              className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Camera className="w-4 h-4" />
                              <span>Take Payment POD Pic</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleSnapQuickPaymentPod}
                              className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-50 border border-indigo-300 text-indigo-800 text-xs font-bold cursor-pointer"
                            >
                              Attach Quick Test Proof
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">
                      {paymentMethodCollected === 'cash' ? 'Cash Collected Amount (₹)' : 'UPI Paid Amount (₹)'}
                    </label>
                    <input
                      type="number"
                      value={collectedAmount}
                      onChange={(e) => setCollectedAmount(Number(e.target.value))}
                      className="w-full p-2.5 rounded-xl border border-slate-300 font-mono font-black text-sm text-slate-900 focus:outline-none focus:border-slate-900"
                    />
                  </div>

                  <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={codConfirmed}
                      onChange={(e) => setCodConfirmed(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded border-slate-300 cursor-pointer"
                    />
                    <span className="text-xs font-semibold text-slate-700">
                      {paymentMethodCollected === 'cash'
                        ? `Customer gave Cash ${formatINR(collectedAmount)} — mark payment collected.`
                        : `Customer paid ${formatINR(collectedAmount)} via Company UPI QR & Payment POD captured — mark as Paid.`}
                    </span>
                  </label>
                </div>
              )}

              {/* STEP 5: PRODUCT POD */}
              {currentStep === 'product_pod' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div className="space-y-3">
                    <span className="text-xs font-bold text-slate-500 uppercase block">
                      Product POD Photo
                    </span>

                    {podImageUrl ? (
                      <div className="space-y-2.5">
                        <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-black aspect-video max-h-56 flex items-center justify-center">
                          <img
                            src={podImageUrl}
                            alt="Product POD"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>POD Photo Captured</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
                          >
                            Retake
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center space-y-3">
                        <Camera className="w-8 h-8 text-slate-400 mx-auto" />
                        <div className="flex flex-col sm:flex-row gap-2 justify-center">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Camera className="w-4 h-4" />
                            <span>Take Photo</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleSnapQuickPod}
                            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer border border-slate-200"
                          >
                            Quick POD Snap
                          </button>
                        </div>
                      </div>
                    )}

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-slate-100">
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">
                        Receiver Name
                      </label>
                      <input
                        type="text"
                        value={receiverName}
                        onChange={(e) => setReceiverName(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">
                        POD Note
                      </label>
                      <input
                        type="text"
                        value={podNote}
                        onChange={(e) => setPodNote(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-slate-300 text-xs text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 6: MARK DELIVERED OR MARK RTO */}
              {currentStep === 'final_action' && (
                <div className="space-y-4">
                  {/* Action Selector */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setFinalMode('delivered');
                        setStepError(null);
                      }}
                      className={`py-3 px-4 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                        finalMode === 'delivered'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Mark Delivered</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setFinalMode('rto');
                        setStepError(null);
                      }}
                      className={`py-3 px-4 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                        finalMode === 'rto'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Mark RTO</span>
                    </button>
                  </div>

                  {finalMode === 'delivered' ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                      {isOrderEligibleForOpenBox(order) && (
                        <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-100">
                          <span className="font-bold text-slate-800 flex items-center gap-1.5">
                            <Package className="w-4 h-4 text-slate-600" />
                            <span>Open Box Delivery</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowOpenBoxTerms(true)}
                            className="text-xs font-bold text-slate-700 underline cursor-pointer"
                          >
                            View Terms
                          </button>
                        </div>
                      )}

                      {!customerDeniedOtp ? (
                        <div className="space-y-3 text-center">
                          <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-700">
                            <KeyRound className="w-4 h-4 text-slate-500" />
                            <span>Enter Customer 4-Digit Delivery OTP</span>
                          </div>

                          <div className="flex items-center justify-center gap-3">
                            {otpDigits.map((digit, index) => (
                              <input
                                key={index}
                                ref={otpInputRefs[index]}
                                type="text"
                                inputMode="numeric"
                                maxLength={1}
                                value={digit}
                                onChange={(e) => handleDigitChange(index, e.target.value)}
                                onKeyDown={(e) => handleOtpKeyDown(index, e)}
                                className={`w-13 h-14 text-center text-2xl font-black font-mono rounded-xl border-2 ${
                                  isOtpVerified
                                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                                    : otpError
                                    ? 'border-rose-400 bg-rose-50 text-rose-900'
                                    : 'border-slate-300 bg-white text-slate-900'
                                }`}
                              />
                            ))}
                          </div>

                          {otpError && (
                            <p className="text-xs font-semibold text-rose-600">{otpError}</p>
                          )}

                          <button
                            type="button"
                            onClick={handleCustomerDeniedOtp}
                            className="text-xs font-semibold text-slate-600 underline cursor-pointer pt-1"
                          >
                            Customer Denied OTP
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-3 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">
                              Customer Denied OTP — Store Approval Request
                            </span>
                            <button
                              type="button"
                              onClick={() => setCustomerDeniedOtp(false)}
                              className="text-xs font-semibold text-slate-600 underline cursor-pointer"
                            >
                              Enter OTP instead
                            </button>
                          </div>
                          {podImageUrl && (
                            <img
                              src={podImageUrl}
                              alt="Compulsory POD"
                              className="w-full h-36 object-cover rounded-xl border border-slate-200"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <form id="rider-rto-form" onSubmit={handleFinalMarkRto} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
                      <span className="font-bold text-slate-900 block">Select RTO Reason</span>
                      <div className="space-y-2">
                        {RTO_REASONS.map((r) => (
                          <label
                            key={r.id}
                            className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer ${
                              rtoReason === r.id
                                ? 'border-slate-900 bg-slate-50 font-bold'
                                : 'border-slate-200 text-slate-700'
                            }`}
                          >
                            <input
                              type="radio"
                              name="rto_reason"
                              value={r.id}
                              checked={rtoReason === r.id}
                              onChange={() => setRtoReason(r.id)}
                            />
                            <span>{r.label}</span>
                          </label>
                        ))}
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">
                          Rider Note *
                        </label>
                        <textarea
                          rows={2}
                          required
                          value={rtoNotes}
                          onChange={(e) => setRtoNotes(e.target.value)}
                          placeholder="Enter brief reason note..."
                          className="w-full p-2.5 rounded-xl border border-slate-300 text-xs text-slate-900"
                        />
                      </div>
                    </form>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* Fixed Bottom Single-Action Bar (Non-skippable step advancement) */}
      {!isRtoPending && !isOtpApprovalPending && (
        <footer className="bg-white border-t border-slate-200 p-4 shrink-0">
          <div className="max-w-md mx-auto">
            {currentStep === 'assigned' && (
              <button
                type="button"
                onClick={handleStep1Accept}
                className="w-full py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Proceed to Pickup for Counter</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            {currentStep === 'pickup_counter' && (
              <button
                type="button"
                onClick={handleStep2ConfirmCounterPickup}
                className="w-full py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Confirm Counter Pickup</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            {currentStep === 'mark_dispatched' && (
              <button
                type="button"
                onClick={handleStep2bMarkDispatched}
                className="w-full py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Mark Dispatched</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            {currentStep === 'arrived_customer' && (
              <button
                type="button"
                onClick={handleStep3ArrivedAtCustomer}
                className="w-full py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Arrived At Customer Address</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            {currentStep === 'cod_collected' && (
              <button
                type="button"
                onClick={handleStep4CodCollected}
                disabled={
                  isRiderCodBlocked ||
                  !codConfirmed ||
                  collectedAmount <= 0 ||
                  (paymentMethodCollected === 'doorstep_upi_qr' && !paymentPodImageUrl)
                }
                className="w-full py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>
                  {paymentMethodCollected === 'doorstep_upi_qr'
                    ? 'Mark as Paid (UPI + Payment POD)'
                    : 'Mark Payment Collected (Cash)'}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            {currentStep === 'product_pod' && (
              <button
                type="button"
                onClick={handleStep5SavePod}
                disabled={!podImageUrl}
                className="w-full py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Save Product POD</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            {currentStep === 'final_action' && finalMode === 'delivered' && (
              <button
                type="button"
                onClick={handleFinalMarkDelivered}
                disabled={!customerDeniedOtp && !isOtpVerified}
                className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {customerDeniedOtp
                    ? 'Request Store Approval (Compulsory POD)'
                    : 'Mark Delivered'}
                </span>
              </button>
            )}

            {currentStep === 'final_action' && finalMode === 'rto' && (
              <button
                type="submit"
                form="rider-rto-form"
                className="w-full py-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Mark RTO</span>
              </button>
            )}
          </div>
        </footer>
      )}

      {showOpenBoxTerms && (
        <OpenBoxDeliveryModal
          isOpen={showOpenBoxTerms}
          onClose={() => setShowOpenBoxTerms(false)}
          orderId={order.id}
          itemCount={order.items?.length}
        />
      )}
    </div>
  );
};
