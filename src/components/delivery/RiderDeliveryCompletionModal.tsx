import React, { useState, useRef, useEffect } from 'react';
import { Order, CustomerDeliveryFeedback } from '../../types';
import { InHouseRider as Rider } from '../../data/mockDeliveryPartners';
import { formatINR } from '../../utils/currency';
import {
  CheckCircle2,
  Camera,
  Banknote,
  KeyRound,
  Star,
  Sparkles,
  MapPin,
  Clock,
  ShieldCheck,
  User,
  X,
  RotateCcw,
  UploadCloud,
  Check,
  AlertCircle,
  Smartphone,
  ChevronRight,
  ThumbsUp,
  Heart,
  QrCode,
  Phone,
  MessageCircle,
} from 'lucide-react';
import { cleanCustomerName } from '../../utils/cleaners';
import { getWhatsAppClickToChatUrl } from '../../utils/whatsapp';
import { isOrderEligibleForOpenBox, OPEN_BOX_TERMS } from '../../utils/openBoxDelivery';
import { OpenBoxDeliveryModal } from '../orders/OpenBoxDeliveryModal';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { isNoRiderCodModel } from '../../utils/settlementCalculator';
import { generateQrDataUrl } from '../../utils/qrcode';

interface RiderDeliveryCompletionModalProps {
  order: Order;
  rider: Rider;
  supportPhone?: string;
  supportWhatsapp?: string;
  onClose: () => void;
  onDeliveryCompleted: (params: {
    collectedAmount: number;
    paymentMethodCollected: 'cash' | 'doorstep_upi_qr';
    paymentPodImageUrl?: string;
    receiverName: string;
    note: string;
    podImageUrl: string;
    deliveryPinEntered: string;
    verifiedOtp?: boolean;
    feedback?: CustomerDeliveryFeedback;
  }) => void;
}

// Preset realistic POD images for quick snap / testing
const SAMPLE_POD_IMAGES = [
  'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=800&q=80', // Package handed over
  'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=800&q=80', // Doorstep box delivery
  'https://images.unsplash.com/photo-1580674684081-7617fbf3d745?auto=format&fit=crop&w=800&q=80', // Electronics carton delivered
];

const COMPLIMENT_TAGS = [
  '⚡ Fast & On-Time',
  '😊 Polite & Courteous',
  '📦 Box in Pristine Condition',
  '🛡️ Safe & Contactless Handover',
  '📱 Smooth OTP Verification',
  '💵 Quick Payment Handling',
  '🗺️ Easily Found Address',
];

export const RiderDeliveryCompletionModal: React.FC<RiderDeliveryCompletionModalProps> = ({
  order,
  rider,
  supportPhone = '+91 98390 12345',
  supportWhatsapp = '919839012345',
  onClose,
  onDeliveryCompleted,
}) => {
  const { requestDeliveryApprovalWithoutOtp, outlets, products, settings } = useStore();
  const { confirmAction } = useActionConfirmation();

  const resolveItemImage = (item: Order['items'][number]) => {
    if (item.image && item.image.trim()) return item.image;
    return products.find((p) => p.id === item.productId)?.images?.[0] || '';
  };

  // Steps: 1: COD Collection -> 2: 4-Digit Delivery Code -> 3: Take POD -> 4: Customer Feedback -> 5: Done Celebration
  const isCodOrder = order.paymentMethod === 'cod' || order.dispatchDetails?.isCod;
  const orderOutlet = outlets.find((o) => o.id === order.outletId);
  const isRiderCodBlocked = Boolean(isCodOrder && isNoRiderCodModel(orderOutlet?.ownershipModel));
  const targetOtp =
    order.deliveryCode ||
    order.dispatchDetails?.riderOtp ||
    order.id.replace(/\D/g, '').slice(-4) ||
    '4829';

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);

  // Step 1: COD Collection State
  const [collectedAmount, setCollectedAmount] = useState<number>(
    isCodOrder ? order.finalTotal : 0
  );
  const [paymentMethodCollected, setPaymentMethodCollected] = useState<'cash' | 'doorstep_upi_qr'>(
    order.riderCodCollectedMethod || 'cash'
  );
  const [paymentPodImageUrl, setPaymentPodImageUrl] = useState<string>(
    order.riderCodPaymentPodImageUrl || order.deliveryProof?.paymentPodImageUrl || ''
  );
  const [companyUpiQrUrl, setCompanyUpiQrUrl] = useState<string>('');
  const paymentPodInputRef = useRef<HTMLInputElement>(null);
  const [isCashConfirmedByRider, setIsCashConfirmedByRider] = useState<boolean>(!isCodOrder);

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
    generateQrDataUrl(payload, { width: 200 }).then((url) => setCompanyUpiQrUrl(url));
  }, [isCodOrder, settings.upiId, settings.upiName, settings.storeName, collectedAmount, order.finalTotal, order.id]);

  const handlePaymentPodUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPaymentPodImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Step 2: 4-Digit Delivery Code State
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '']);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [isOtpVerified, setIsOtpVerified] = useState<boolean>(false);
  const [customerDeniedOtp, setCustomerDeniedOtp] = useState<boolean>(false);
  const otpInputRefs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
  ];

  // Step 3: POD Photo State
  const [podImageUrl, setPodImageUrl] = useState<string>(
    order.deliveryProof?.podImageUrl || ''
  );
  const [receiverName, setReceiverName] = useState<string>(
    cleanCustomerName(order.customer.name)
  );
  const [deliveryNote, setDeliveryNote] = useState<string>(
    'Handed over package safely at customer doorstep with invoice'
  );
  const [podCaptureTimestamp, setPodCaptureTimestamp] = useState<string>(
    new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Step 4: Customer Feedback State
  const [customerRating, setCustomerRating] = useState<number>(5);
  const [selectedTags, setSelectedTags] = useState<string[]>([
    '⚡ Fast & On-Time',
    '😊 Polite & Courteous',
    '📦 Box in Pristine Condition',
  ]);
  const [customerComments, setCustomerComments] = useState<string>('');
  const [hoveredStar, setHoveredStar] = useState<number>(0);

  // Feedback Submitted State
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showOpenBoxInfoModal, setShowOpenBoxInfoModal] = useState<boolean>(false);

  // Auto focus first OTP input when reaching step 2
  useEffect(() => {
    if (step === 2 && otpInputRefs[0].current) {
      setTimeout(() => otpInputRefs[0].current?.focus(), 150);
    }
  }, [step]);

  // Handle OTP digit changes
  const handleDigitChange = (index: number, value: string) => {
    // Only accept numeric digit
    const cleaned = value.replace(/\D/g, '').slice(-1);
    const newDigits = [...otpDigits];
    newDigits[index] = cleaned;
    setOtpDigits(newDigits);
    setOtpError(null);

    // Auto-advance to next input
    if (cleaned && index < 3) {
      otpInputRefs[index + 1].current?.focus();
    }

    // Check if 4 digits are complete
    const fullCode = newDigits.join('');
    if (fullCode.length === 4) {
      if (fullCode === targetOtp) {
        setIsOtpVerified(true);
        setOtpError(null);
      } else {
        setIsOtpVerified(false);
        setOtpError(`Incorrect Code. The entered code (${fullCode}) does not match.`);
      }
    } else {
      setIsOtpVerified(false);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs[index - 1].current?.focus();
    }
  };

  const handlePasteOtp = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4);
    if (pasted.length > 0) {
      const newDigits = ['', '', '', ''];
      for (let i = 0; i < pasted.length; i++) {
        newDigits[i] = pasted[i];
      }
      setOtpDigits(newDigits);
      if (pasted.length === 4) {
        if (pasted === targetOtp) {
          setIsOtpVerified(true);
          setOtpError(null);
        } else {
          setIsOtpVerified(false);
          setOtpError(`Incorrect Code. The entered code (${pasted}) does not match.`);
        }
      }
    }
  };

  const handleAutoFillTestOtp = () => {
    const chars = targetOtp.split('');
    setOtpDigits(chars);
    setIsOtpVerified(true);
    setOtpError(null);
  };

  // Handle File Upload for POD
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPodImageUrl(reader.result);
          setPodCaptureTimestamp(
            new Date().toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          );
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSnapSamplePod = () => {
    const randomSample =
      SAMPLE_POD_IMAGES[Math.floor(Math.random() * SAMPLE_POD_IMAGES.length)];
    setPodImageUrl(randomSample);
    setPodCaptureTimestamp(
      new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    );
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  // STEP TRANSITIONS
  const handleProceedFromCod = () => {
    if (isRiderCodBlocked) {
      return;
    }
    if (isCodOrder && (!isCashConfirmedByRider || collectedAmount <= 0)) {
      return;
    }
    setStep(2);
  };

  const handleProceedFromOtp = () => {
    if (customerDeniedOtp) {
      setStep(3);
      return;
    }
    const entered = otpDigits.join('');
    if (entered !== targetOtp) {
      setOtpError('Invalid OTP. Please ask the customer for the 4-digit delivery OTP.');
      return;
    }
    setStep(3);
  };

  // Rider selects "Customer Denied to Share OTP" -> Enforce Compulsory POD and Store Approval Request
  const handleInitiateOtpDenialBypass = () => {
    setCustomerDeniedOtp(true);
    setIsOtpVerified(false);
    setOtpError(null);
    setDeliveryNote('Customer refused to provide delivery OTP. Compulsory POD photo attached for Store Manager verification.');
    // Must capture compulsory POD photo in step 3
    setStep(3);
  };

  // Submit Store Approval Request with compulsory POD photo (Cannot mark delivered directly)
  const handleSubmitStoreApprovalRequest = () => {
    if (!podImageUrl) {
      return;
    }

    void confirmAction({
      action: `submit OTP-bypass delivery approval request for order ${order.id}`,
      module: 'rider_delivery',
      targetId: order.id,
      onConfirm: () => {
        requestDeliveryApprovalWithoutOtp({
          orderId: order.id,
          riderId: rider.id,
          riderName: rider.name,
          riderPhone: rider.phone,
          podImageUrl,
          note: deliveryNote || 'Handed over at customer doorstep (Customer declined OTP)',
          collectedAmount: isCodOrder ? Number(collectedAmount) : 0,
          paymentMethodCollected,
        });

        setStep(5);
        return { success: true, message: `Approval request submitted for order ${order.id}.` };
      },
    });
  };

  // Step 3 -> Mark Delivered! (Feedback is collected in Customer App)
  const handleMarkDelivered = () => {
    if (!podImageUrl) {
      return;
    }

    void confirmAction({
      action: `mark order ${order.id} as delivered`,
      module: 'rider_delivery',
      targetId: order.id,
      onConfirm: () => {
        onDeliveryCompleted({
          collectedAmount: isCodOrder ? Number(collectedAmount) : 0,
          paymentMethodCollected,
          paymentPodImageUrl: paymentMethodCollected === 'doorstep_upi_qr' ? paymentPodImageUrl : undefined,
          receiverName: receiverName || order.customer.name,
          note:
            deliveryNote ||
            (customerDeniedOtp
              ? 'Delivered at doorstep (Customer denied to share OTP)'
              : 'Handed over package safely'),
          podImageUrl,
          deliveryPinEntered: customerDeniedOtp ? 'OTP_DENIED_BY_CUSTOMER' : otpDigits.join(''),
          verifiedOtp: !customerDeniedOtp && isOtpVerified,
        });

        setStep(5);
        return { success: true, message: `Order ${order.id} marked as delivered.` };
      },
    });
  };

  // Step 4 -> Complete with Customer Feedback
  const handleSubmitCustomerFeedback = () => {
    void confirmAction({
      action: `complete delivery and submit feedback for order ${order.id}`,
      module: 'rider_delivery',
      targetId: order.id,
      onConfirm: async () => {
        setIsSubmitting(true);
        const feedback: CustomerDeliveryFeedback = {
          rating: customerRating,
          tags: selectedTags,
          comment: customerComments.trim() || undefined,
          submittedAt: new Date().toISOString(),
        };

        onDeliveryCompleted({
          collectedAmount: isCodOrder ? Number(collectedAmount) : 0,
          paymentMethodCollected,
          paymentPodImageUrl: paymentMethodCollected === 'doorstep_upi_qr' ? paymentPodImageUrl : undefined,
          receiverName: receiverName || order.customer.name,
          note:
            deliveryNote ||
            (customerDeniedOtp
              ? 'Delivered at doorstep (Customer denied to share OTP)'
              : 'Handed over package safely'),
          podImageUrl,
          deliveryPinEntered: customerDeniedOtp ? 'OTP_DENIED_BY_CUSTOMER' : otpDigits.join(''),
          verifiedOtp: !customerDeniedOtp && isOtpVerified,
          feedback,
        });

        await new Promise((r) => setTimeout(r, 300));
        setIsSubmitting(false);
        setStep(5);
        return { success: true, message: `Delivery completed for order ${order.id}.` };
      },
    });
  };

  // Dynamic reaction texts based on rating
  const getRatingLabel = (score: number) => {
    switch (score) {
      case 5:
        return { emoji: '🌟', text: 'Exceptional & Polite!', color: 'text-amber-500' };
      case 4:
        return { emoji: '😊', text: 'Very Good Delivery', color: 'text-emerald-500' };
      case 3:
        return { emoji: '🙂', text: 'Satisfactory', color: 'text-blue-500' };
      case 2:
        return { emoji: '😐', text: 'Fair Experience', color: 'text-amber-600' };
      default:
        return { emoji: '😞', text: 'Needs Improvement', color: 'text-rose-500' };
    }
  };

  const activeRatingInfo = getRatingLabel(hoveredStar || customerRating);

  return (
    <div className="fixed inset-0 z-50 bg-white w-screen h-screen flex flex-col overflow-hidden">
      <div className="bg-white w-full h-full overflow-hidden flex flex-col">
        {/* Modal Top Header */}
        <div className="p-4 bg-white text-slate-900 shrink-0 flex items-center justify-between border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="text-[#0F7652] font-medium">Doorstep Delivery Handover</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-slate-700">{order.id}</span>
            </div>
            <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
              Delivering to {cleanCustomerName(order.customer.name)}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Progression Bar */}
        <div className="bg-slate-100 border-b border-slate-200 px-4 py-2.5 shrink-0">
          <div className="flex items-center justify-between max-w-md mx-auto">
            {[
              { num: 1, label: isCodOrder ? '1. Collect COD' : '1. Payment' },
              { num: 2, label: '2. 4-Digit Code' },
              { num: 3, label: '3. Take POD' },
            ].map((s) => {
              const isCurrent = step === s.num || (step === 5 && s.num === 3);
              const isDone = step > s.num;
              return (
                <div key={s.num} className="flex items-center gap-1.5 text-xs">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] transition-all ${
                      isDone
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : isCurrent
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'bg-white text-slate-400 border border-slate-300'
                    }`}
                  >
                    {isDone ? <Check className="w-3.5 h-3.5" /> : s.num}
                  </div>
                  <span
                    className={`text-[10px] sm:text-[11px] font-bold hidden sm:inline ${
                      isCurrent
                        ? 'text-slate-900 font-extrabold'
                        : isDone
                        ? 'text-emerald-800'
                        : 'text-slate-500'
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Modal Scrollable Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
          {/* ================= STEP 1: PAYMENT / COD COLLECTION ================= */}
          {step === 1 && (
            <div className="space-y-4">
              {/* Ordered Products with Product Image, Name & Quantity */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                  Assigned Order Products ({order.items.length})
                </span>
                <div className="space-y-1.5">
                  {order.items.map((item, idx) => {
                    const imgSrc = resolveItemImage(item);
                    return (
                      <div
                        key={`${item.productId}-${idx}`}
                        className="flex items-center gap-2.5 bg-white p-2 rounded-xl border border-slate-200/80"
                      >
                        <div className="w-11 h-11 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                          {imgSrc ? (
                            <img src={imgSrc} alt={item.productName} className="w-full h-full object-cover" />
                          ) : (
                            <Smartphone className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-slate-900 leading-snug line-clamp-1">
                            {item.productName}
                          </p>
                          <p className="text-[10px] text-slate-500">SKU: {item.sku}</p>
                        </div>
                        <span className="px-2 py-1 rounded-lg bg-slate-900 text-white font-mono text-[11px] font-black shrink-0">
                          Qty: {item.quantity}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {!isCodOrder ? (
                /* Clean single prepaid box - no redundant duplicates */
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-900 space-y-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-600" />
                    <span className="font-bold text-sm">Prepaid Order (Zero Cash Due)</span>
                  </div>
                  <p className="text-xs text-emerald-800">
                    Payment was verified online via UPI/Card. No collection needed. Proceed to enter customer's 4-digit delivery code.
                  </p>
                </div>
              ) : isRiderCodBlocked ? (
                <div className="p-4 bg-rose-50 border-2 border-rose-300 rounded-2xl text-rose-950 space-y-2">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                    <span className="font-extrabold text-sm">
                      Rider COD Prohibited ({orderOutlet?.ownershipModel} Store Policy)
                    </span>
                  </div>
                  <p className="text-xs text-rose-800 leading-relaxed">
                    Orders from <strong>FOFO / COFO / FOCO</strong> stores ({orderOutlet?.name}) strictly cannot collect Rider Cash on Delivery. Please contact the store manager to convert or cancel this order.
                  </p>
                </div>
              ) : (
                /* Single clean COD collection box */
                <div className="space-y-3.5">
                  <div className="bg-white border-2 border-amber-300 rounded-2xl p-4 space-y-3 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                        COD Amount Due:
                      </span>
                      <span className="text-2xl font-black font-mono text-slate-900">
                        {formatINR(order.finalTotal)}
                      </span>
                    </div>

                    {/* Payment Mode Selector */}
                    <div className="pt-2 border-t border-slate-100">
                      <label className="font-bold text-slate-700 block mb-1.5 text-[11px]">
                        Payment Mode Received:
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setPaymentMethodCollected('cash')}
                          className={`p-2.5 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                            paymentMethodCollected === 'cash'
                              ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <Banknote className="w-4 h-4" />
                          <span>Cash Collected</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setPaymentMethodCollected('doorstep_upi_qr')}
                          className={`p-2.5 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                            paymentMethodCollected === 'doorstep_upi_qr'
                              ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <QrCode className="w-4 h-4" />
                          <span>Company UPI QR</span>
                        </button>
                      </div>
                    </div>

                    {/* COMPANY UPI QR CODE + PAYMENT POD CAPTURE */}
                    {paymentMethodCollected === 'doorstep_upi_qr' && (
                      <div className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-200 space-y-3">
                        <div className="text-center space-y-1.5">
                          <span className="text-[10px] font-extrabold uppercase text-indigo-800 block">
                            Company UPI QR Code — Scan to Pay {formatINR(collectedAmount)}
                          </span>
                          <div className="inline-block bg-white p-2 rounded-xl border border-indigo-200">
                            {companyUpiQrUrl ? (
                              <img
                                src={companyUpiQrUrl}
                                alt="Company UPI QR"
                                className="w-40 h-40 object-contain mx-auto"
                              />
                            ) : (
                              <div className="w-40 h-40 flex items-center justify-center text-slate-400">
                                Loading QR...
                              </div>
                            )}
                          </div>
                          <p className="font-mono text-[11px] font-bold text-indigo-700">
                            {settings.upiId || 'javed.electronics@icici'} · {settings.upiName || settings.storeName || 'Javed Electronics'}
                          </p>
                        </div>

                        <div className="border-t border-indigo-200 pt-2.5 space-y-2">
                          <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                            <Camera className="w-4 h-4 text-indigo-600" />
                            <span>Payment POD Photo (Required for UPI) *</span>
                          </span>
                          <input
                            ref={paymentPodInputRef}
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={handlePaymentPodUpload}
                            className="hidden"
                          />
                          {paymentPodImageUrl ? (
                            <div className="space-y-1.5">
                              <img
                                src={paymentPodImageUrl}
                                alt="Payment POD"
                                className="w-full h-36 object-cover rounded-xl border border-indigo-200"
                              />
                              <button
                                type="button"
                                onClick={() => paymentPodInputRef.current?.click()}
                                className="w-full py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                              >
                                Retake Payment POD Photo
                              </button>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => paymentPodInputRef.current?.click()}
                                className="py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Camera className="w-3.5 h-3.5" />
                                <span>Take Payment POD Pic</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setPaymentPodImageUrl(
                                    'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=800&q=80'
                                  )
                                }
                                className="py-2 px-3 rounded-xl bg-white border border-indigo-300 text-indigo-800 font-bold cursor-pointer"
                              >
                                Quick Sample Proof
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Amount Input */}
                    <div className="pt-2 border-t border-slate-100">
                      <label className="font-bold text-slate-700 block mb-1 text-[11px]">
                        Collected Amount (₹):
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={collectedAmount}
                          onChange={(e) => setCollectedAmount(Number(e.target.value))}
                          className="flex-1 p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono font-black text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                        <button
                          type="button"
                          onClick={() => setCollectedAmount(order.finalTotal)}
                          className="px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl text-xs cursor-pointer border border-slate-200"
                        >
                          Exact {formatINR(order.finalTotal)}
                        </button>
                      </div>
                    </div>

                    {/* Rider Checkbox Confirmation */}
                    <label className="flex items-start gap-2.5 pt-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={isCashConfirmedByRider}
                        onChange={(e) => setIsCashConfirmedByRider(e.target.checked)}
                        className="w-4 h-4 mt-0.5 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                      />
                      <span className="text-[11px] text-slate-700 font-medium">
                        {paymentMethodCollected === 'cash'
                          ? `Customer gave Cash ${formatINR(collectedAmount)} — Mark Payment Collected.`
                          : `Customer paid ${formatINR(collectedAmount)} via Company UPI QR & Payment POD attached — Mark as Paid.`}
                      </span>
                    </label>
                  </div>
                </div>
              )}

              {/* Advance Button */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleProceedFromCod}
                  disabled={
                    isRiderCodBlocked ||
                    (isCodOrder &&
                      (!isCashConfirmedByRider ||
                        collectedAmount <= 0 ||
                        (paymentMethodCollected === 'doorstep_upi_qr' && !paymentPodImageUrl)))
                  }
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm"
                >
                  <span>
                    {isCodOrder
                      ? paymentMethodCollected === 'doorstep_upi_qr'
                        ? 'Mark Paid (UPI) & Enter 4-Digit Code'
                        : 'Mark Cash Collected & Enter 4-Digit Code'
                      : 'Next: Enter 4-Digit Code'}
                  </span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ================= STEP 2: 4-DIGIT DELIVERY CODE ================= */}
          {step === 2 && (
            <div className="space-y-4">
              {/* OPEN BOX VERIFICATION BANNER FOR RIDER */}
              {isOrderEligibleForOpenBox(order) && (
                <div className="p-3.5 bg-white border border-slate-200/90 rounded-xl text-slate-900 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-medium text-[#0F7652] block">
                        Mandatory Protocol
                      </span>
                      <h4 className="font-semibold text-xs text-slate-900">
                        Open Box Delivery Applicable
                      </h4>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowOpenBoxInfoModal(true)}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-[11px] font-medium cursor-pointer transition-colors shrink-0"
                    >
                      View Terms &amp; Rules
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-slate-50/80 p-2.5 rounded-lg border border-slate-200/80">
                    <div className="flex items-start gap-1.5">
                      <span className="text-[#0F7652] font-semibold">1.</span>
                      <span className="text-slate-700">Open &amp; let customer inspect product, seal &amp; accessories in front of you.</span>
                    </div>
                    <div className="flex items-start gap-1.5">
                      <span className="text-[#0F7652] font-semibold">2.</span>
                      <span className="text-slate-700">Take OTP <strong>ONLY AFTER</strong> customer accepts the physical item.</span>
                    </div>
                  </div>
                </div>
              )}

              <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl text-indigo-950 flex items-start gap-2.5">
                <KeyRound className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-sm text-indigo-900">
                    Ask Customer for 4-Digit Delivery OTP
                  </h4>
                  <p className="text-[11px] text-indigo-800 mt-0.5">
                    {isOrderEligibleForOpenBox(order)
                      ? 'Customer will share OTP after inspecting the open box package at doorstep.'
                      : 'Request the 4-digit OTP from the customer and enter it below to confirm delivery.'}
                  </p>
                </div>
              </div>

              {/* 4 Pin Inputs Container (Customer OTP is never displayed to rider) */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-center space-y-4">
                <label className="text-xs font-bold text-slate-700 block uppercase tracking-wider">
                  Enter Customer&apos;s 4-Digit OTP
                </label>

                <div
                  className="flex items-center justify-center gap-3"
                  onPaste={handlePasteOtp}
                >
                  {otpDigits.map((digit, index) => (
                    <input
                      key={index}
                      ref={otpInputRefs[index]}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => {
                        setCustomerDeniedOtp(false);
                        handleDigitChange(index, e.target.value);
                      }}
                      onKeyDown={(e) => handleKeyDown(index, e)}
                      className={`w-14 h-16 sm:w-16 sm:h-18 text-center text-2xl font-black font-mono rounded-2xl border-2 transition-all ${
                        isOtpVerified
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                          : otpError
                          ? 'border-rose-400 bg-rose-50 text-rose-950 focus:ring-rose-400'
                          : 'border-slate-300 bg-white text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-200'
                      }`}
                    />
                  ))}
                </div>

                {/* Validation Feedback */}
                {isOtpVerified && (
                  <div className="p-2.5 bg-emerald-100 border border-emerald-300 text-emerald-900 rounded-xl flex items-center justify-center gap-2 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>OTP Verified! Click below to confirm delivery.</span>
                  </div>
                )}

                {otpError && (
                  <div className="p-2.5 bg-rose-100 border border-rose-300 text-rose-900 rounded-xl flex items-center justify-center gap-2 font-semibold">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{otpError}</span>
                  </div>
                )}
              </div>

              {/* Action Buttons for OTP Verified */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer transition-colors"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  onClick={handleProceedFromOtp}
                  disabled={!isOtpVerified}
                  className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirm OTP &amp; Proceed</span>
                </button>
              </div>

              {/* Customer Denied to Give OTP -> Compulsory POD and Store Approval Request */}
              <div className="p-3.5 bg-amber-50/80 border border-amber-300 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                    <span>Customer Denied to Share OTP?</span>
                  </span>
                  <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200">
                    Compulsory POD Protocol
                  </span>
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed">
                  If customer refuses or cannot share OTP, you cannot mark delivered directly. You must capture a <strong>Compulsory Proof of Delivery (POD) photo</strong> and submit a request. The Store Manager must verify the POD to approve delivery.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleInitiateOtpDenialBypass}
                    className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5 text-white" />
                    <span>Customer Denied OTP → Request Store Approval (Compulsory POD)</span>
                  </button>

                  <a
                    href={`tel:${supportPhone}`}
                    className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 text-blue-600" />
                    <span>Call Support</span>
                  </a>

                  <a
                    href={getWhatsAppClickToChatUrl(
                      supportWhatsapp,
                      `Hi Support Team, I am Rider ${rider.name} at customer doorstep for Order ${order.id} (${order.customer.name}). Customer denied/unable to share OTP. Please assist or mark delivered manually.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                    <span>WhatsApp Support</span>
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* ================= STEP 3: TAKE POD IMAGE & MARK DELIVERED ================= */}
          {step === 3 && (
            <div className="space-y-4">
              {customerDeniedOtp ? (
                <div className="p-3.5 bg-amber-50 border-2 border-amber-400 rounded-xl text-amber-950 flex items-start gap-2.5 shadow-xs">
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-extrabold text-xs uppercase tracking-wider text-amber-900">
                      Compulsory Proof of Delivery (POD) Required
                    </h4>
                    <p className="text-[11px] text-amber-800 mt-1 leading-relaxed">
                      Customer denied the 4-digit OTP. Standard protocol enforces capturing a <strong>compulsory POD photo</strong>. You can only submit a request to the store. The Store Manager will review your POD photo and approve delivery.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-950 flex items-start gap-2.5">
                  <Camera className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-bold text-sm text-emerald-900">
                      Step 3: Capture Proof of Delivery (POD) Image
                    </h4>
                    <p className="text-[11px] text-emerald-800 mt-0.5">
                      Take a clear photo of the delivered parcel at the customer's doorstep or during handover.
                    </p>
                  </div>
                </div>
              )}

              {/* POD Photo Preview Container */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                {podImageUrl ? (
                  <div className="space-y-2.5">
                    <div className="relative rounded-xl overflow-hidden border-2 border-indigo-500 shadow-sm bg-black aspect-video max-h-56 flex items-center justify-center">
                      <img
                        src={podImageUrl}
                        alt="Proof of Delivery"
                        className="w-full h-full object-cover"
                      />
                      {/* Watermarked GPS & Timestamp Overlay */}
                      <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-slate-950/90 via-slate-950/60 to-transparent p-3 text-white text-[10px] space-y-0.5">
                        <div className="flex items-center gap-1.5 font-bold">
                          <MapPin className="w-3.5 h-3.5 text-rose-400" />
                          <span>
                            {order.shippingAddress?.area || order.customer.area || 'Mahanagar'}, {order.shippingAddress?.city || 'Lucknow'} (26.8721° N, 80.9528° E)
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[9px] text-slate-300">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-emerald-400" />
                            <span>{new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} at {podCaptureTimestamp}</span>
                          </span>
                          <span className="font-mono bg-indigo-600/80 px-1.5 py-0.2 rounded font-bold text-white">
                            POD REF: {order.id}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-emerald-700 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>POD Photo Attached</span>
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg font-bold text-[10px] cursor-pointer"
                        >
                          Change Photo
                        </button>
                        <button
                          type="button"
                          onClick={handleSnapSamplePod}
                          className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg font-bold text-[10px] cursor-pointer"
                        >
                          Snap Alternative
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center space-y-3 bg-white">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                      <Camera className="w-6 h-6" />
                    </div>
                    <div>
                      <h5 className="font-bold text-slate-900 text-xs">
                        No POD Photo Captured Yet
                      </h5>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Use device camera to snap doorstep delivery, or select quick sample photo.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full sm:w-auto px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Take Photo / Upload</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleSnapSamplePod}
                        className="w-full sm:w-auto px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer border border-slate-200"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        <span>📸 Snap Quick Doorstep POD</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Hidden File Input */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileUpload}
                  className="hidden"
                />

                {/* Receiver Name & Handover Note */}
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1 text-[11px]">
                      Received By (Full Name) *:
                    </label>
                    <input
                      type="text"
                      value={receiverName}
                      onChange={(e) => setReceiverName(e.target.value)}
                      placeholder="Receiver name"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 font-semibold text-xs"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1 text-[11px]">
                      Proof Note / Remarks:
                    </label>
                    <input
                      type="text"
                      value={deliveryNote}
                      onChange={(e) => setDeliveryNote(e.target.value)}
                      placeholder="e.g. Handed over safely with sealed invoice"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Action Buttons: Mark Delivered (if OTP verified) vs Request Store Approval (if OTP denied) */}
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer transition-colors"
                >
                  ← Back
                </button>
                {customerDeniedOtp ? (
                  <button
                    type="button"
                    onClick={handleSubmitStoreApprovalRequest}
                    disabled={!podImageUrl}
                    className="flex-1 py-3 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Submit Delivery Request to Store (Compulsory POD Attached) →</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleMarkDelivered}
                    disabled={!podImageUrl}
                    className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Mark Delivered</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ================= STEP 5: FINAL COMPLETION / APPROVAL CARD ================= */}
          {step === 5 && (
            <div className="py-6 px-4 text-center space-y-4 animate-in zoom-in-95 duration-200">
              {customerDeniedOtp ? (
                <>
                  <div className="w-16 h-16 rounded-3xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto shadow-sm">
                    <Clock className="w-10 h-10 text-amber-600" />
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
                      OTP Denied by Customer
                    </span>
                    <h4 className="text-lg font-black text-slate-900 mt-1">
                      Request Submitted
                    </h4>
                    <p className="text-xs text-slate-600 max-w-sm mx-auto">
                      Request submitted please wait or contact to store team. Your request for Order <strong>{order.id}</strong> with compulsory POD has been sent for approval.
                    </p>
                  </div>

                  {/* Summary Card with Compulsory POD Preview */}
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left max-w-sm mx-auto space-y-2.5 text-xs">
                    <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                      <span className="text-slate-500">Status:</span>
                      <span className="font-extrabold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-300">
                        PENDING STORE APPROVAL ⏳
                      </span>
                    </div>

                    <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                      <span className="text-slate-500">OTP Status:</span>
                      <span className="font-bold text-rose-600">
                        Customer Refused OTP
                      </span>
                    </div>

                    {isCodOrder && (
                      <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                        <span className="text-slate-500">COD Collected:</span>
                        <span className="font-mono font-black text-slate-900">
                          {formatINR(collectedAmount)} ({paymentMethodCollected === 'cash' ? 'Cash' : 'Doorstep UPI'})
                        </span>
                      </div>
                    )}

                    {podImageUrl && (
                      <div className="pt-1">
                        <span className="text-slate-500 block mb-1.5 font-bold text-[11px]">
                          Attached Compulsory POD Photo:
                        </span>
                        <div className="relative rounded-xl overflow-hidden border-2 border-amber-400 bg-black max-h-36 flex items-center justify-center">
                          <img
                            src={podImageUrl}
                            alt="Compulsory POD"
                            className="w-full h-full object-cover max-h-36"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-sm">
                    <CheckCircle2 className="w-10 h-10" />
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-lg font-black text-slate-900">
                      Delivery &amp; Customer Feedback Complete!
                    </h4>
                    <p className="text-xs text-slate-600 max-w-sm mx-auto">
                      Order <strong>{order.id}</strong> has been successfully delivered to{' '}
                      <strong>{order.customer.name}</strong>.
                    </p>
                  </div>

                  {/* Summary Pill */}
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left max-w-sm mx-auto space-y-2 text-xs">
                    <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                      <span className="text-slate-500">Delivery Status:</span>
                      <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        DELIVERED ✓
                      </span>
                    </div>
                    {isCodOrder && (
                      <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                        <span className="text-slate-500">COD Cash Collected:</span>
                        <span className="font-mono font-black text-slate-900">
                          {formatINR(collectedAmount)} ({paymentMethodCollected === 'cash' ? 'Cash' : 'Doorstep UPI'})
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                      <span className="text-slate-500">OTP Verification:</span>
                      <span className="font-mono font-bold text-indigo-700">
                        Verified ✓
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Customer Rating:</span>
                      <span className="font-bold text-amber-600 flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{customerRating}/5 Stars</span>
                      </span>
                    </div>
                  </div>
                </>
              )}

              <div className="pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-8 py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer shadow-xs transition-colors"
                >
                  Return to Active Deliveries
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Open Box Terms & Rules Modal */}
      {showOpenBoxInfoModal && (
        <OpenBoxDeliveryModal
          isOpen={showOpenBoxInfoModal}
          onClose={() => setShowOpenBoxInfoModal(false)}
          orderId={order.id}
          itemCount={order.items?.length}
        />
      )}
    </div>
  );
};
