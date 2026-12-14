import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useStore } from '../../context/StoreContext';
import { DeliveryType, PaymentMethod, PaymentGatewayProviderType, CustomerSegment, CUSTOMER_SEGMENT_CONFIGS, ItemPickupAssignment } from '../../types';
import { formatINR } from '../../utils/currency';
import { generateWhatsAppOrderMessage, getWhatsAppClickToChatUrl } from '../../utils/whatsapp';
import { generateQrDataUrl, isSafeUpiLaunchUri } from '../../utils/qrcode';
import {
  createServerUpiIntent,
  fetchServerUpiIntent,
  submitServerUpiUtr,
  detectUpiPlatform,
  ServerUpiIntentRecord,
} from '../../services/paymentService';
import { validateGSTIN } from '../../utils/gstTaxEngine';
import { isNoRiderCodModel, resolveProductPickupStores } from '../../utils/settlementCalculator';
import { isValidUtrFormat, normalizeUtr } from '../../utils/fraudGuards';
import { recordUserGranularConsent } from '../../services/complianceService';
import {
  X,
  ArrowLeft,
  Truck,
  Store,
  CreditCard,
  QrCode,
  Banknote,
  Check,
  AlertCircle,
  AlertTriangle,
  MessageCircle,
  Building2,
  Zap,
  Globe,
  Smartphone,
  Copy,
  Wallet,
  Upload,
  Image as ImageIcon,
  Camera,
  CheckCircle2,
  Trash2,
  ExternalLink,
  ShieldCheck,
  Info,
  Lock,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { CustomerLocationPickerMap } from './CustomerLocationPickerMap';
import {
  Coordinates,
  POPULAR_DELIVERY_LANDMARKS,
  isPointInsideDeliveryBoundary,
} from '../../utils/geoUtils';
import { cleanCustomerName } from '../../utils/cleaners';
import { StorefrontSurgeBanner } from '../common/StorefrontSurgeBanner';

const ACTIVE_UPI_SESSION_KEY = 'je_active_upi_intent_v1';

interface ActiveUpiPaymentStep {
  orderId: string;
  intent: ServerUpiIntentRecord;
  shouldInformHubOnWhatsApp: boolean;
  isPartialPrepaidCod: boolean;
  codBalanceOnDelivery: number;
}

export const CheckoutModal: React.FC = () => {
  const {
    activeModal,
    setActiveModal,
    cart,
    orders,
    currentUser,
    settings,
    cartSubtotal,
    cartCouponDiscount,
    cartBulkDiscount,
    cartDeliveryFee,
    cartGstCalculation,
    cartFinalTotal,
    createOrder,
    attachUpiIntentToOrder,
    submitOrderUpiUtr,
    setSelectedOrderForModal,
    checkPincodeServiceable,
    paymentGateways,
    isSurgeThrottleActive,
    surgeRemainingSeconds,
    getCustomerSegment,
    updateCustomerSegment,
    pickupCounters,
    activeOutlet,
    outlets,
    wmsWarehouses,
    wmsBins,
    barcodeRecords,
    openPolicyModal,
  } = useStore();

  const [deliveryType, setDeliveryType] = useState<DeliveryType>('delivery');
  const [deliverySlot, setDeliverySlot] = useState<string>('Today 4:00 PM - 7:00 PM');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('je_cash');
  const customerCounters = useMemo(
    () =>
      pickupCounters.filter(
        (c) => c.isActive && (c.counterType === 'customer_pickup' || c.counterType === 'both')
      ),
    [pickupCounters]
  );
  const [selectedPickupCounterId, setSelectedPickupCounterId] = useState<string>(
    customerCounters[0]?.id || pickupCounters[0]?.id || 'CTR-01'
  );
  const activeSelectedCounter =
    pickupCounters.find((c) => c.id === selectedPickupCounterId) ||
    customerCounters[0] ||
    pickupCounters[0];

  // Customer info fields
  const [name, setName] = useState(() => cleanCustomerName(currentUser.name));
  const [phone, setPhone] = useState(currentUser.phone || '');

  // Customer Segmentation (A = Good, D = Fraud Block COD)
  const currentSegment: CustomerSegment = useMemo(() => {
    return getCustomerSegment(phone || currentUser.phone || currentUser.id);
  }, [phone, currentUser, getCustomerSegment]);
  const segmentRule = CUSTOMER_SEGMENT_CONFIGS[currentSegment] || CUSTOMER_SEGMENT_CONFIGS.A;
  const isSegmentDCodBlocked = currentSegment === 'D';

  const [email, setEmail] = useState(currentUser.email || '');
  const [addressLine, setAddressLine] = useState(currentUser.savedAddresses[0]?.addressLine || '');
  const [area, setArea] = useState(currentUser.savedAddresses[0]?.area || 'Nalasopara East');
  const [state] = useState(currentUser.savedAddresses[0]?.state || 'Maharashtra');
  const [pincode, setPincode] = useState(currentUser.savedAddresses[0]?.pincode || '401209');
  const [landmark, setLandmark] = useState(currentUser.savedAddresses[0]?.landmark || '');
  const [instructions] = useState('');

  // Map & Geospatial Location State
  const [customerCoords, setCustomerCoords] = useState<Coordinates>(() => {
    return (
      currentUser.savedAddresses[0]?.coordinates || {
        lat: 19.4173,
        lng: 72.8205,
      }
    );
  });
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState<number>(3.2);
  const [addressTag, setAddressTag] = useState<'Home' | 'Work' | 'Other'>('Home');

  // B2B GST Invoicing state
  const [isB2B, setIsB2B] = useState(false);
  const [businessName, setBusinessName] = useState('');
  const [gstin, setGstin] = useState('');
  const [gstinFeedback, setGstinFeedback] = useState<{
    isValid: boolean;
    stateName?: string;
    stateCode?: string;
    pan?: string;
    error?: string;
  } | null>(null);

  // UI state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [phonePeMobile, setPhonePeMobile] = useState('');
  const [paytmMobile, setPaytmMobile] = useState('');

  // Partial Prepaid + COD Split State (when order value > COD limit or customer opts into Partial COD)
  const [optInPartialCod, setOptInPartialCod] = useState<boolean>(false);
  const [partialCodSplitMode, setPartialCodSplitMode] = useState<'token_20' | 'excess_above_limit'>('token_20');
  const [partialPrepaidMethod, setPartialPrepaidMethod] = useState<'upi_qr' | 'razorpay' | 'phonepe' | 'je_cash'>('upi_qr');
  // CCPA Dark Patterns & DPDP Act 2023 Compliance: optional WhatsApp share & legal consents must NEVER be pre-checked
  const [informHubAfterPayment, setInformHubAfterPayment] = useState<boolean>(false);
  const [acceptedCheckoutTerms, setAcceptedCheckoutTerms] = useState<boolean>(false);

  // Direct UPI App Payment (Step 2) & Proof Upload State
  const [activeUpiStep, setActiveUpiStep] = useState<ActiveUpiPaymentStep | null>(null);
  const [upiStepQrUrl, setUpiStepQrUrl] = useState<string>('');
  const [selectedUpiApp, setSelectedUpiApp] = useState<string>('');
  const [returnedFromUpiApp, setReturnedFromUpiApp] = useState<boolean>(false);
  const [appNotInstalledWarning, setAppNotInstalledWarning] = useState<string | null>(null);
  const [customerUpiOutcome, setCustomerUpiOutcome] = useState<'completed' | 'failed' | 'cancelled' | 'unknown' | null>(null);
  const [upiStepSubmitting, setUpiStepSubmitting] = useState<boolean>(false);
  const [upiStepError, setUpiStepError] = useState<string | null>(null);
  const [upiStepFeedback, setUpiStepFeedback] = useState<string | null>(null);
  const [upiRemainingSeconds, setUpiRemainingSeconds] = useState<number>(900);
  const upiPlatform = useMemo(() => detectUpiPlatform(), []);
  const appLaunchPendingRef = useRef<boolean>(false);
  const appLaunchTimerRef = useRef<number | null>(null);
  const utrInputRef = useRef<HTMLInputElement | null>(null);

  const [paymentScreenshot, setPaymentScreenshot] = useState<string | null>(null);
  const [screenshotFileName, setScreenshotFileName] = useState<string>('');
  const [upiUtrInput, setUpiUtrInput] = useState<string>('');
  const [isUploadingScreenshot, setIsUploadingScreenshot] = useState<boolean>(false);
  const screenshotInputRef = useRef<HTMLInputElement | null>(null);

  // Gateways active and eligible for current delivery type
  const availableGateways = useMemo(() => {
    return paymentGateways
      .filter((gw) => gw.isActive && gw.applicableDeliveryTypes.includes(deliveryType))
      .sort((a, b) => {
        // For store pickup, always put Pay at Store Counter at the very top
        if (deliveryType === 'store_pickup') {
          if (a.provider === 'store_pickup_pay') return -1;
          if (b.provider === 'store_pickup_pay') return 1;
        }
        return a.displayPriority - b.displayPriority;
      });
  }, [paymentGateways, deliveryType]);

  // Selected gateway config object
  const activeGateway = useMemo(() => {
    return (
      availableGateways.find((gw) => gw.provider === paymentMethod || gw.id === paymentMethod) ||
      availableGateways[0] ||
      null
    );
  }, [availableGateways, paymentMethod]);

  // Resolve available pickup stores per cart item (for multi-store item-wise pickup & store policy checks)
  const cartItemPickupOptions = useMemo(() => {
    return cart.map((item) => {
      const candidateOutlets = resolveProductPickupStores(
        item.product,
        outlets,
        wmsWarehouses,
        wmsBins,
        barcodeRecords
      );
      return {
        item,
        outlets: candidateOutlets,
      };
    });
  }, [cart, outlets, wmsWarehouses, wmsBins, barcodeRecords]);

  // Customer's chosen pickup store per productId
  const [itemPickupSelections, setItemPickupSelections] = useState<Record<string, string>>({});

  useEffect(() => {
    setItemPickupSelections((prev) => {
      const next: Record<string, string> = { ...prev };
      let changed = false;
      cartItemPickupOptions.forEach(({ item, outlets: itemOutlets }) => {
        const currentChoice = next[item.product.id];
        if (!currentChoice || !itemOutlets.some((o) => o.id === currentChoice)) {
          const preferred =
            itemOutlets.find((o) => o.id === activeOutlet?.id) || itemOutlets[0];
          if (preferred) {
            next[item.product.id] = preferred.id;
            changed = true;
          }
        }
      });
      return changed ? next : prev;
    });
  }, [cartItemPickupOptions, activeOutlet?.id]);

  // Resolved Item-Wise Pickup Assignments
  const resolvedItemPickupLocations: ItemPickupAssignment[] = useMemo(() => {
    return cartItemPickupOptions.map(({ item, outlets: itemOutlets }) => {
      const chosenId = itemPickupSelections[item.product.id];
      const chosenOutlet =
        itemOutlets.find((o) => o.id === chosenId) ||
        itemOutlets[0] ||
        activeOutlet ||
        outlets[0];
      const hoursText = chosenOutlet?.operatingHours
        ? `${chosenOutlet.operatingHours.open} - ${chosenOutlet.operatingHours.close} (${chosenOutlet.operatingHours.daysOpen})`
        : '10:00 AM - 9:00 PM';
      return {
        productId: item.product.id,
        productName: item.product.name,
        sku: item.product.sku,
        quantity: item.quantity,
        outletId: chosenOutlet?.id || 'out_hazratganj',
        outletName: chosenOutlet?.name || 'Flagship Store',
        outletAddress: chosenOutlet
          ? `${chosenOutlet.address}, ${chosenOutlet.city} - ${chosenOutlet.pincode}`
          : settings.address,
        outletCity: chosenOutlet?.city || settings.city,
        outletPincode: chosenOutlet?.pincode || settings.pincode,
        outletPhone: chosenOutlet?.managerPhone || chosenOutlet?.ownerPhone || settings.phone,
        operatingHours: hoursText,
        outletHours: hoursText,
        ownershipModel: chosenOutlet?.ownershipModel,
      };
    });
  }, [cartItemPickupOptions, itemPickupSelections, activeOutlet, outlets, settings.address, settings.city, settings.pincode, settings.phone]);

  const distinctPickupStoreCount = useMemo(() => {
    return new Set(resolvedItemPickupLocations.map((loc) => loc.outletId)).size;
  }, [resolvedItemPickupLocations]);

  const hasMultiStorePickup =
    cart.length > 1 &&
    (distinctPickupStoreCount > 1 ||
      resolvedItemPickupLocations.some((loc) => activeOutlet && loc.outletId !== activeOutlet.id));

  // FOFO / COFO / FOCO Store Policy: Strictly NO Rider COD for Home Delivery
  const fulfillingOutletsForOrder = useMemo(() => {
    const ids = new Set<string>();
    resolvedItemPickupLocations.forEach((loc) => ids.add(loc.outletId));
    if (ids.size === 0 && activeOutlet) ids.add(activeOutlet.id);
    return outlets.filter((o) => ids.has(o.id));
  }, [resolvedItemPickupLocations, activeOutlet, outlets]);

  const noRiderCodOutlets = useMemo(() => {
    return fulfillingOutletsForOrder.filter((o) => isNoRiderCodModel(o.ownershipModel));
  }, [fulfillingOutletsForOrder]);

  const isRiderCodBlockedByStoreModel =
    deliveryType === 'delivery' && noRiderCodOutlets.length > 0;

  // Store Minimum Order Value (MOV) for Home Delivery (non-FBA store items only — encourages FBA adoption)
  const storeMovViolations = useMemo(() => {
    if (deliveryType !== 'delivery') return [];
    const byStore = new Map<string, { outlet: (typeof outlets)[0]; subtotal: number; items: string[] }>();
    cart.forEach((cartItem) => {
      if (cartItem.product.isFbaFulfilled) return; // FBA-fulfilled items bypass store self-delivery MOV
      const assignment = resolvedItemPickupLocations.find((l) => l.productId === cartItem.product.id);
      const outlet =
        outlets.find((o) => o.id === assignment?.outletId) || activeOutlet || outlets[0];
      if (!outlet) return;
      const unitPrice = cartItem.product.dealPrice || cartItem.product.regularPrice;
      const entry = byStore.get(outlet.id) || { outlet, subtotal: 0, items: [] };
      entry.subtotal += unitPrice * cartItem.quantity;
      entry.items.push(cartItem.product.name);
      byStore.set(outlet.id, entry);
    });

    const violations: Array<{
      outletId: string;
      outletName: string;
      minOrderValue: number;
      currentSubtotal: number;
      shortfall: number;
      items: string[];
    }> = [];

    byStore.forEach(({ outlet, subtotal, items }) => {
      const mov = Number(outlet.minHomeDeliveryOrderValue || 0);
      if (mov > 0 && subtotal < mov) {
        violations.push({
          outletId: outlet.id,
          outletName: outlet.name,
          minOrderValue: mov,
          currentSubtotal: subtotal,
          shortfall: mov - subtotal,
          items,
        });
      }
    });
    return violations;
  }, [deliveryType, cart, resolvedItemPickupLocations, outlets, activeOutlet]);

  // Auto-sync paymentMethod if currently selected gateway is deactivated by Admin, delivery type changes, or FOFO/COFO/FOCO blocks Rider COD
  useEffect(() => {
    if (isRiderCodBlockedByStoreModel && paymentMethod === 'cod') {
      const nonCodGw = availableGateways.find((gw) => gw.provider !== 'cod');
      if (nonCodGw) {
        setPaymentMethod(nonCodGw.provider as PaymentMethod);
        return;
      }
    }
    if (availableGateways.length > 0) {
      const isStillAvailable = availableGateways.some(
        (gw) => gw.provider === paymentMethod || gw.id === paymentMethod
      );
      if (!isStillAvailable) {
        if (deliveryType === 'store_pickup') {
          const storeGw = availableGateways.find((gw) => gw.provider === 'store_pickup_pay');
          if (storeGw) {
            setPaymentMethod('store_pickup_pay');
            return;
          }
        }
        const fallbackGw = availableGateways.find(
          (gw) => !(isRiderCodBlockedByStoreModel && gw.provider === 'cod')
        );
        setPaymentMethod((fallbackGw || availableGateways[0]).provider as PaymentMethod);
      }
    }
  }, [availableGateways, paymentMethod, deliveryType, isRiderCodBlockedByStoreModel]);

  // Base payable amount before payment-method-specific discount or COD charge
  const basePayable =
    deliveryType === 'store_pickup'
      ? Math.max(0, cartSubtotal - cartCouponDiscount - cartBulkDiscount.discountAmount)
      : cartFinalTotal;

  const getGatewayPrepaidDiscount = (gw: (typeof availableGateways)[0] | null) => {
    if (!gw || gw.provider === 'cod' || gw.provider === 'store_pickup_pay') return 0;

    if (settings.prepaidDiscountEnabled !== false) {
      const discVal =
        settings.prepaidDiscountValue !== undefined
          ? settings.prepaidDiscountValue
          : gw.feeOrDiscountType === 'percentage_discount' || gw.feeOrDiscountType === 'fixed_discount'
          ? gw.feeOrDiscountValue
          : 2;
      const discType =
        settings.prepaidDiscountType ||
        (gw.feeOrDiscountType === 'fixed_discount' ? 'fixed' : 'percentage');

      if (discVal <= 0) return 0;
      const rawDiscount =
        discType === 'fixed'
          ? Math.min(basePayable, discVal)
          : Math.round((basePayable * discVal) / 100);
      const maxCap =
        settings.prepaidMaxDiscountAmount && settings.prepaidMaxDiscountAmount > 0
          ? settings.prepaidMaxDiscountAmount
          : Infinity;
      return Math.min(rawDiscount, maxCap);
    }

    if (gw.feeOrDiscountType === 'percentage_discount' && gw.feeOrDiscountValue > 0) {
      return Math.round((basePayable * gw.feeOrDiscountValue) / 100);
    }
    if (gw.feeOrDiscountType === 'fixed_discount' && gw.feeOrDiscountValue > 0) {
      return Math.min(basePayable, gw.feeOrDiscountValue);
    }
    return 0;
  };

  const getGatewayCodCharge = (gw: (typeof availableGateways)[0] | null) => {
    if (!gw || gw.provider !== 'cod') return 0;

    if (settings.codExtraChargeEnabled !== false) {
      const chargeVal =
        settings.codExtraChargeValue !== undefined
          ? settings.codExtraChargeValue
          : gw.feeOrDiscountType === 'surcharge' || gw.feeOrDiscountType === 'percentage_surcharge'
          ? gw.feeOrDiscountValue
          : 49;
      const chargeType =
        settings.codExtraChargeType ||
        (gw.feeOrDiscountType === 'percentage_surcharge' ? 'percentage' : 'fixed');

      if (chargeVal <= 0) return 0;
      return chargeType === 'percentage'
        ? Math.round((basePayable * chargeVal) / 100)
        : chargeVal;
    }

    if (gw.feeOrDiscountType === 'surcharge' && gw.feeOrDiscountValue > 0) {
      return gw.feeOrDiscountValue;
    }
    if (gw.feeOrDiscountType === 'percentage_surcharge' && gw.feeOrDiscountValue > 0) {
      return Math.round((basePayable * gw.feeOrDiscountValue) / 100);
    }
    return 0;
  };

  const gatewayDiscount = useMemo(
    () => getGatewayPrepaidDiscount(activeGateway),
    [
      activeGateway,
      basePayable,
      settings.prepaidDiscountEnabled,
      settings.prepaidDiscountType,
      settings.prepaidDiscountValue,
      settings.prepaidMaxDiscountAmount,
    ]
  );

  const codExtraCharge = useMemo(
    () => getGatewayCodCharge(activeGateway),
    [
      activeGateway,
      basePayable,
      settings.codExtraChargeEnabled,
      settings.codExtraChargeType,
      settings.codExtraChargeValue,
    ]
  );

  const payableAmount = Math.max(0, basePayable - gatewayDiscount + codExtraCharge);

  // COD Limit & Partial Prepaid Calculation
  const codGatewayConfig = useMemo(
    () => availableGateways.find((gw) => gw.provider === 'cod'),
    [availableGateways]
  );
  const codMaxLimit = codGatewayConfig?.maxOrderValue || 30000;
  const isOrderAboveCodLimit = payableAmount > codMaxLimit;
  const isPartialPrepaidCodActive = paymentMethod === 'cod' && (isOrderAboveCodLimit || optInPartialCod || isSegmentDCodBlocked);
  const isPureCodSelected = paymentMethod === 'cod' && !isPartialPrepaidCodActive && !isSegmentDCodBlocked;
  const isPayOnCounterSelected =
    paymentMethod === 'store_pickup_pay' ||
    (deliveryType === 'store_pickup' && (activeGateway?.provider === 'store_pickup_pay' || paymentMethod === 'store_pickup_pay'));
  const isJeCashSelected = paymentMethod === 'je_cash';

  const isDirectUpiSelected =
    paymentMethod === 'upi_qr' ||
    (isPartialPrepaidCodActive && partialPrepaidMethod === 'upi_qr');

  // Direct UPI App Payment uses Step 2 (backend-locked intent + UPI app launcher + UTR submission)
  // after order creation; Store counter pickup, pure COD, and JE Cash never require upfront proof.
  const requiresMandatoryScreenshot =
    !isPureCodSelected &&
    !isPayOnCounterSelected &&
    !isJeCashSelected &&
    !isDirectUpiSelected;

  const { partialPrepaidAmount, codBalanceOnDelivery } = useMemo(() => {
    if (!isOrderAboveCodLimit && !optInPartialCod && !isSegmentDCodBlocked) {
      return { partialPrepaidAmount: 0, codBalanceOnDelivery: payableAmount };
    }
    const excessAboveLimit = Math.max(1, payableAmount - codMaxLimit);
    const token20Pct = Math.max(1, Math.round(payableAmount * 0.2));

    if (isOrderAboveCodLimit && partialCodSplitMode === 'excess_above_limit' && !isSegmentDCodBlocked) {
      return {
        partialPrepaidAmount: excessAboveLimit,
        codBalanceOnDelivery: payableAmount - excessAboveLimit,
      };
    }
    return {
      partialPrepaidAmount: token20Pct,
      codBalanceOnDelivery: payableAmount - token20Pct,
    };
  }, [isOrderAboveCodLimit, optInPartialCod, payableAmount, codMaxLimit, partialCodSplitMode, isSegmentDCodBlocked]);

  // Render Dynamic QR from backend-locked UPI Intent URI whenever Step 2 is active
  useEffect(() => {
    if (activeUpiStep?.intent?.upiUri) {
      generateQrDataUrl(activeUpiStep.intent.upiUri, { width: 240 })
        .then(setUpiStepQrUrl)
        .catch(() => setUpiStepQrUrl(''));
    } else {
      setUpiStepQrUrl('');
    }
  }, [activeUpiStep?.intent?.upiUri]);

  // Countdown timer for backend-locked UPI intent expiry (15 minutes)
  useEffect(() => {
    if (!activeUpiStep?.intent?.expiresAt) return;
    const updateTimer = () => {
      const diffSec = Math.max(
        0,
        Math.floor((new Date(activeUpiStep.intent.expiresAt).getTime() - Date.now()) / 1000)
      );
      setUpiRemainingSeconds(diffSec);
    };
    updateTimer();
    const interval = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(interval);
  }, [activeUpiStep?.intent?.expiresAt]);

  // Detect return from external UPI app via visibilitychange / focus (NEVER auto-confirms payment)
  useEffect(() => {
    if (!activeUpiStep) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && appLaunchPendingRef.current) {
        if (appLaunchTimerRef.current) {
          window.clearTimeout(appLaunchTimerRef.current);
          appLaunchTimerRef.current = null;
        }
        setAppNotInstalledWarning(null);
      } else if (document.visibilityState === 'visible' && appLaunchPendingRef.current) {
        appLaunchPendingRef.current = false;
        setReturnedFromUpiApp(true);
      }
    };

    const handleWindowBlur = () => {
      if (appLaunchPendingRef.current && appLaunchTimerRef.current) {
        window.clearTimeout(appLaunchTimerRef.current);
        appLaunchTimerRef.current = null;
        setAppNotInstalledWarning(null);
      }
    };

    const handleWindowFocus = () => {
      if (appLaunchPendingRef.current) {
        appLaunchPendingRef.current = false;
        setReturnedFromUpiApp(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      if (appLaunchTimerRef.current) {
        window.clearTimeout(appLaunchTimerRef.current);
        appLaunchTimerRef.current = null;
      }
    };
  }, [activeUpiStep]);

  // Recover pending Direct UPI Step 2 if mobile browser reloaded while switching to GPay/PhonePe/Paytm/BHIM
  useEffect(() => {
    if (activeModal !== 'checkout' || activeUpiStep) return;
    try {
      const raw = sessionStorage.getItem(ACTIVE_UPI_SESSION_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        orderId?: string;
        intentId?: string;
        intentToken?: string;
        shouldInformHubOnWhatsApp?: boolean;
        isPartialPrepaidCod?: boolean;
        codBalanceOnDelivery?: number;
      };
      if (!saved.orderId || !saved.intentId || !saved.intentToken) return;
      const existingOrder = orders.find((o) => o.id === saved.orderId);
      if (!existingOrder || existingOrder.paymentStatus === 'paid' || existingOrder.orderStatus === 'payment_verifying') {
        sessionStorage.removeItem(ACTIVE_UPI_SESSION_KEY);
        return;
      }
      fetchServerUpiIntent(saved.intentId, saved.intentToken).then((res) => {
        if (res.ok && res.intent && res.intent.status === 'pending') {
          setActiveUpiStep({
            orderId: saved.orderId!,
            intent: { ...res.intent, intentToken: saved.intentToken },
            shouldInformHubOnWhatsApp: !!saved.shouldInformHubOnWhatsApp,
            isPartialPrepaidCod: !!saved.isPartialPrepaidCod,
            codBalanceOnDelivery: Number(saved.codBalanceOnDelivery || 0),
          });
          setReturnedFromUpiApp(true);
        } else {
          sessionStorage.removeItem(ACTIVE_UPI_SESSION_KEY);
        }
      });
    } catch {
      // ignore sessionStorage parse errors
    }
  }, [activeModal, activeUpiStep, orders]);

  const handleCopyUpi = (vpa: string) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(vpa);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2500);
    }
  };

  const handleScreenshotUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      setErrorMessage('Screenshot image must be under 8MB.');
      setUpiStepError('Screenshot image must be under 8MB.');
      return;
    }

    setScreenshotFileName(file.name);
    setIsUploadingScreenshot(true);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPaymentScreenshot(reader.result);
        setErrorMessage(null);
        setUpiStepError(null);
      }
      setIsUploadingScreenshot(false);
    };
    reader.onerror = () => {
      setErrorMessage('Failed to read image file.');
      setUpiStepError('Failed to read image file.');
      setIsUploadingScreenshot(false);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveScreenshot = () => {
    setPaymentScreenshot(null);
    setScreenshotFileName('');
  };

  // Launch installed UPI app via server-signed safe intent URI (no editable amount, no window.open)
  const handleLaunchUpiApp = (appLabel: string, uri: string) => {
    if (!activeUpiStep) return;
    if (upiRemainingSeconds <= 0) {
      setUpiStepError('This payment intent has expired. Please open your order from My Orders or place a fresh order.');
      return;
    }
    if (!isSafeUpiLaunchUri(uri)) {
      setUpiStepError('Blocked invalid payment link. Please scan the Dynamic QR or copy the Merchant UPI ID.');
      return;
    }

    setSelectedUpiApp(appLabel);
    setAppNotInstalledWarning(null);
    setUpiStepError(null);
    setUpiStepFeedback(null);
    appLaunchPendingRef.current = true;

    if (appLaunchTimerRef.current) {
      window.clearTimeout(appLaunchTimerRef.current);
    }
    appLaunchTimerRef.current = window.setTimeout(() => {
      if (appLaunchPendingRef.current && document.visibilityState === 'visible') {
        appLaunchPendingRef.current = false;
        setAppNotInstalledWarning(
          `${appLabel} did not open automatically on this device. It may not be installed or your browser blocked the app switch. Try "Other Installed UPI Apps" or scan the Dynamic QR / copy the Merchant UPI ID below.`
        );
      }
    }, 2500);

    try {
      const a = document.createElement('a');
      a.href = uri;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      appLaunchPendingRef.current = false;
      setAppNotInstalledWarning(
        `Unable to open ${appLabel}. Please scan the Dynamic QR or pay the exact locked amount to the Merchant UPI ID below.`
      );
    }
  };

  // Record non-completion outcomes (failed / cancelled / unknown) without confirming payment
  const handleRecordUpiOutcome = async (outcome: 'completed' | 'failed' | 'cancelled' | 'unknown') => {
    setCustomerUpiOutcome(outcome);
    setUpiStepError(null);

    if (outcome === 'completed') {
      setUpiStepFeedback(
        'Enter the 12-digit UPI UTR / Transaction Reference from your UPI app below to submit for manual bank verification.'
      );
      setTimeout(() => utrInputRef.current?.focus(), 100);
      return;
    }

    if (activeUpiStep?.intent?.intentId && activeUpiStep.intent.intentToken) {
      await submitServerUpiUtr({
        intentId: activeUpiStep.intent.intentId,
        intentToken: activeUpiStep.intent.intentToken,
        customerOutcome: outcome,
        upiAppSelected: selectedUpiApp || (upiPlatform === 'desktop' ? 'Desktop QR' : 'UPI App'),
      });
    }

    if (outcome === 'failed' || outcome === 'cancelled') {
      setUpiStepFeedback(
        'No worries — your order is still saved as Pending Payment. You can retry with any UPI app above or scan the Dynamic QR.'
      );
    } else {
      setUpiStepFeedback(
        'Before retrying, please check your UPI app history or bank SMS to confirm whether money was debited. If debited, submit the 12-digit UTR below.'
      );
    }
  };

  // Submit 12-digit UTR (and optional screenshot) to backend + StoreContext for manual Finance verification
  const handleSubmitDirectUpiUtr = async () => {
    if (!activeUpiStep) return;
    if (!isValidUtrFormat(upiUtrInput)) {
      setUpiStepError(
        'Please enter a valid 10–24 character UPI UTR / Bank Reference number (at least 6 digits, no dummy repeating digits).'
      );
      return;
    }

    const cleanedUtr = normalizeUtr(upiUtrInput);
    setUpiStepSubmitting(true);
    setUpiStepError(null);

    try {
      // 1. Submit to backend API for global duplicate-UTR & server-side lock validation
      if (activeUpiStep.intent.intentId && activeUpiStep.intent.intentToken) {
        const apiRes = await submitServerUpiUtr({
          intentId: activeUpiStep.intent.intentId,
          intentToken: activeUpiStep.intent.intentToken,
          utrNumber: cleanedUtr,
          upiAppSelected: selectedUpiApp || (upiPlatform === 'desktop' ? 'Desktop QR' : 'UPI App'),
          customerOutcome: 'completed',
          screenshotAttached: Boolean(paymentScreenshot),
        });
        if (!apiRes.ok) {
          setUpiStepError(apiRes.error || 'Could not submit UTR. Please verify the reference number and retry.');
          setUpiStepSubmitting(false);
          return;
        }
      }

      // 2. Sync to StoreContext order (transitions order to payment_verifying — NEVER paid)
      const localRes = submitOrderUpiUtr(activeUpiStep.orderId, {
        utrNumber: cleanedUtr,
        screenshotUrl: paymentScreenshot || undefined,
        upiAppSelected: selectedUpiApp || (upiPlatform === 'desktop' ? 'Desktop QR' : 'UPI App'),
      });
      if (!localRes.success) {
        setUpiStepError(localRes.message || 'Could not save UTR on order.');
        setUpiStepSubmitting(false);
        return;
      }

      const targetOrder = orders.find((o) => o.id === activeUpiStep.orderId);
      const shouldNotifyWhatsApp = activeUpiStep.shouldInformHubOnWhatsApp;

      try {
        sessionStorage.removeItem(ACTIVE_UPI_SESSION_KEY);
      } catch {}

      setActiveUpiStep(null);
      setPaymentScreenshot(null);
      setScreenshotFileName('');
      setUpiUtrInput('');
      setSelectedUpiApp('');
      setReturnedFromUpiApp(false);
      setCustomerUpiOutcome(null);
      setUpiStepFeedback(null);
      setActiveModal('order_confirmation');

      if (shouldNotifyWhatsApp && targetOrder) {
        const msg = generateWhatsAppOrderMessage({
          ...targetOrder,
          paymentDetails: {
            ...targetOrder.paymentDetails,
            utrNumber: cleanedUtr,
          },
        });
        const url = getWhatsAppClickToChatUrl(settings.whatsappNumber, msg);
        try {
          const a = document.createElement('a');
          a.href = url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.click();
        } catch {}
      }
    } catch (err: any) {
      setUpiStepError(err?.message || 'Unexpected error while submitting UTR.');
    } finally {
      setUpiStepSubmitting(false);
    }
  };

  // Allow customer to leave Step 2 while keeping order in Pending Payment (can submit UTR later)
  const handleExitUpiStepAsPending = () => {
    if (!activeUpiStep) return;
    try {
      sessionStorage.removeItem(ACTIVE_UPI_SESSION_KEY);
    } catch {}
    const existing = orders.find((o) => o.id === activeUpiStep.orderId);
    if (existing) {
      setSelectedOrderForModal(existing);
    }
    setActiveUpiStep(null);
    setReturnedFromUpiApp(false);
    setAppNotInstalledWarning(null);
    setCustomerUpiOutcome(null);
    setUpiStepError(null);
    setUpiStepFeedback(null);
    setActiveModal('order_confirmation');
  };

  if (activeModal !== 'checkout' || (cart.length === 0 && !activeUpiStep)) return null;

  const isPincodeValid = checkPincodeServiceable(pincode);
  const activeCheckoutOutlet = activeOutlet || outlets[0];
  const deliveryBoundaryCheck = isPointInsideDeliveryBoundary(
    customerCoords,
    activeCheckoutOutlet
  );
  const isOutsideDeliveryBoundary =
    deliveryType === 'delivery' && !deliveryBoundaryCheck.allowed;

  const handleOrderSubmission = async (shouldInformHubOnWhatsApp: boolean) => {
    if (!name.trim()) {
      setErrorMessage('Please enter your full name.');
      return;
    }
    if (!phone.trim() || phone.replace(/\D/g, '').length < 10) {
      setErrorMessage('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (deliveryType === 'delivery') {
      if (storeMovViolations.length > 0) {
        const v = storeMovViolations[0];
        setErrorMessage(
          `Minimum Home Delivery Order Value for ${v.outletName} is ${formatINR(v.minOrderValue)} (current non-FBA items: ${formatINR(v.currentSubtotal)}). Add ${formatINR(v.shortfall)} more, switch to Store Pickup, or select FBA-fulfilled products.`
        );
        return;
      }
      if (!addressLine.trim()) {
        setErrorMessage('Please enter your street address.');
        return;
      }
      if (!deliveryBoundaryCheck.allowed) {
        setErrorMessage(deliveryBoundaryCheck.message);
        return;
      }
      if (!isPincodeValid && deliveryBoundaryCheck.mode === 'radius' && deliveryDistanceKm > deliveryBoundaryCheck.radiusKm) {
        setErrorMessage(`PIN code ${pincode} is outside our local delivery boundary.`);
        return;
      }
    }

    if (isB2B) {
      if (!businessName.trim()) {
        setErrorMessage('Please enter your Business Name for GST Invoice.');
        return;
      }
      const gstinVal = validateGSTIN(gstin);
      if (!gstinVal.isValid) {
        setErrorMessage(gstinVal.error || 'Please enter a valid 15-character GSTIN.');
        return;
      }
    }

    if (availableGateways.length === 0 && !shouldInformHubOnWhatsApp) {
      setErrorMessage('Payment gateways are currently paused.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const chosenPaymentMethod =
        deliveryType === 'store_pickup' &&
        !activeGateway?.applicableDeliveryTypes.includes('store_pickup')
          ? 'store_pickup_pay'
          : (activeGateway?.provider as PaymentMethod) || paymentMethod;

      if (chosenPaymentMethod === 'je_cash') {
        const userBal = currentUser.rewardBalance || currentUser.jeCashBalance || 0;
        if (userBal < payableAmount) {
          setErrorMessage(
            `Insufficient JE Cash balance (${formatINR(userBal)} available). Please select another payment method.`
          );
          setIsSubmitting(false);
          return;
        }
      }

      if (isRiderCodBlockedByStoreModel && chosenPaymentMethod === 'cod') {
        const models = Array.from(new Set(noRiderCodOutlets.map((o) => o.ownershipModel))).join(' / ');
        setErrorMessage(
          `Rider Cash on Delivery (COD) is not permitted for ${models} franchise/partner stores. Please select UPI / Online Prepaid or switch to Store Pickup.`
        );
        setIsSubmitting(false);
        return;
      }

      const isPartialCodOrder = chosenPaymentMethod === 'cod' && (isOrderAboveCodLimit || optInPartialCod || isSegmentDCodBlocked);
      const isPureCodOrder = chosenPaymentMethod === 'cod' && !isPartialCodOrder && !isSegmentDCodBlocked;

      if (isSegmentDCodBlocked && chosenPaymentMethod === 'cod' && !isPartialCodOrder) {
        setErrorMessage(
          '100% Cash on Delivery is currently unavailable for this order. Please select Partial COD (20% advance booking) or Full Prepaid.'
        );
        setIsSubmitting(false);
        return;
      }

      if (isPartialCodOrder && partialPrepaidMethod === 'je_cash') {
        const userBal = currentUser.rewardBalance || currentUser.jeCashBalance || 0;
        if (userBal < partialPrepaidAmount) {
          setErrorMessage(
            `Insufficient JE Cash balance for Partial Prepaid (${formatINR(partialPrepaidAmount)}). Please select UPI or Cards.`
          );
          setIsSubmitting(false);
          return;
        }
      }

      const isPayOnCounterOrder = chosenPaymentMethod === 'store_pickup_pay';
      const isJeCashOrder = chosenPaymentMethod === 'je_cash';
      const isDirectUpiOrder =
        chosenPaymentMethod === 'upi_qr' ||
        (isPartialCodOrder && partialPrepaidMethod === 'upi_qr');
      const orderNeedsScreenshot =
        !isPureCodOrder && !isPayOnCounterOrder && !isJeCashOrder && !isDirectUpiOrder;

      if (!acceptedCheckoutTerms) {
        setErrorMessage(
          'Please tick the mandatory consent box below to confirm you have reviewed the itemized total, Terms & Conditions, Privacy Policy, and Returns & Cancellation Policy.'
        );
        setIsSubmitting(false);
        return;
      }

      if (orderNeedsScreenshot && !paymentScreenshot) {
        setErrorMessage(
          isPartialCodOrder
            ? 'Payment screenshot is mandatory for Partial Prepaid + Partial COD orders. Please upload your payment screenshot below.'
            : 'Payment screenshot is mandatory for Online Prepaid orders. Please upload your payment screenshot below.'
        );
        setIsSubmitting(false);
        return;
      }

      if (orderNeedsScreenshot && !isValidUtrFormat(upiUtrInput)) {
        setErrorMessage(
          'A valid 10–24 character UPI UTR / Bank Reference number (at least 6 digits, no dummy repeating digits) is required to verify your payment.'
        );
        setIsSubmitting(false);
        return;
      }

      // Snapshot cart & pricing before createOrder clears the cart (used to create backend-locked UPI intent)
      const cartItemsSnapshot = cart.map((item) => ({
        productId: item.productId,
        unitPrice: item.product.dealPrice || item.product.regularPrice,
        quantity: item.quantity,
      }));
      const effectiveDeliveryFee = deliveryType === 'store_pickup' ? 0 : cartDeliveryFee;
      const expectedUpiPayableAmount = isPartialCodOrder ? partialPrepaidAmount : payableAmount;

      const order = await createOrder({
        customer: {
          id: currentUser.id,
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          address:
            deliveryType === 'delivery'
              ? addressLine.trim()
              : `Store Pickup: ${settings.address}`,
          area: deliveryType === 'delivery' ? area.trim() : 'Nalasopara Flagship Store',
          city: 'Nalasopara',
          state: state || 'Maharashtra',
          pincode: deliveryType === 'delivery' ? pincode.trim() : settings.pincode,
          landmark: landmark.trim() || undefined,
          instructions: instructions.trim() || undefined,
          coordinates: deliveryType === 'delivery' ? customerCoords : undefined,
          tag: addressTag,
          isB2B,
          businessName: isB2B ? businessName.trim() : undefined,
          gstin: isB2B ? gstin.trim().toUpperCase() : undefined,
          panNumber:
            isB2B && gstin.trim().length >= 12
              ? gstin.trim().slice(2, 12).toUpperCase()
              : undefined,
        },
        deliveryType,
        deliverySlot: deliveryType === 'delivery' ? deliverySlot : 'Store Counter Pickup',
        paymentMethod: chosenPaymentMethod,
        informHubForDispatch: shouldInformHubOnWhatsApp,
        isPartialPrepaidCod: isPartialCodOrder,
        partialPrepaidAmount: isPartialCodOrder ? partialPrepaidAmount : undefined,
        codBalanceOnDelivery: isPartialCodOrder ? codBalanceOnDelivery : undefined,
        partialPrepaidMethod: isPartialCodOrder ? partialPrepaidMethod : undefined,
        prepaidDiscount: gatewayDiscount > 0 ? gatewayDiscount : undefined,
        codExtraCharge: codExtraCharge > 0 ? codExtraCharge : undefined,
        deferPaymentProof: isDirectUpiOrder,
        paymentProof:
          !isDirectUpiOrder && paymentScreenshot
            ? {
                screenshotUrl: paymentScreenshot,
                utrNumber: normalizeUtr(upiUtrInput) || undefined,
              }
            : undefined,
        pickupCounterId: deliveryType === 'store_pickup' ? activeSelectedCounter?.id : undefined,
        itemPickupLocations:
          deliveryType === 'store_pickup' ? resolvedItemPickupLocations : undefined,
      });

      // Record granular DPDP checkout consent on server
      void recordUserGranularConsent({
        userId: currentUser.id,
        userRole: currentUser.role || 'customer',
        purpose: 'checkout_order',
        isMandatory: true,
        sourceForm: 'checkout_modal',
        policyType: 'terms',
        policyVersionLabel: '1.0',
        explicitlyChecked: true,
      }).catch(() => {});

      // Direct UPI App Payment: request backend-locked intent & launch Step 2 inside CheckoutModal
      if (isDirectUpiOrder) {
        const intentRes = await createServerUpiIntent({
          orderId: order.id,
          items: cartItemsSnapshot,
          deliveryFee: effectiveDeliveryFee,
          couponDiscount: cartCouponDiscount,
          bulkDiscount: cartBulkDiscount.discountAmount,
          prepaidDiscount: gatewayDiscount,
          codExtraCharge: codExtraCharge,
          isPartialPrepaid: isPartialCodOrder,
          partialAmount: isPartialCodOrder ? partialPrepaidAmount : undefined,
          clientPayableAmount: expectedUpiPayableAmount,
          customerId: currentUser.id,
          customerName: name.trim(),
          customerPhone: phone.trim(),
        });

        setPaymentScreenshot(null);
        setScreenshotFileName('');
        setUpiUtrInput('');
        setSelectedOrderForModal(order);

        if (intentRes.ok && intentRes.intent) {
          attachUpiIntentToOrder(order.id, {
            upiIntentId: intentRes.intent.intentId,
            upiIntentToken: intentRes.intent.intentToken || '',
            upiTxnRef: intentRes.intent.txnRef,
            merchantVpa: intentRes.intent.merchantVpa,
            merchantName: intentRes.intent.merchantName,
            expectedAmount: intentRes.intent.expectedAmount,
            upiIntentExpiresAt: intentRes.intent.expiresAt,
            upiUri: intentRes.intent.upiUri,
          });

          const stepData: ActiveUpiPaymentStep = {
            orderId: order.id,
            intent: intentRes.intent,
            shouldInformHubOnWhatsApp,
            isPartialPrepaidCod: isPartialCodOrder,
            codBalanceOnDelivery: isPartialCodOrder ? codBalanceOnDelivery : 0,
          };
          setActiveUpiStep(stepData);
          setReturnedFromUpiApp(false);
          setAppNotInstalledWarning(null);
          setCustomerUpiOutcome(null);
          setUpiStepError(null);
          setUpiStepFeedback(null);

          try {
            sessionStorage.setItem(
              ACTIVE_UPI_SESSION_KEY,
              JSON.stringify({
                orderId: order.id,
                intentId: intentRes.intent.intentId,
                intentToken: intentRes.intent.intentToken || '',
                shouldInformHubOnWhatsApp,
                isPartialPrepaidCod: isPartialCodOrder,
                codBalanceOnDelivery: isPartialCodOrder ? codBalanceOnDelivery : 0,
              })
            );
          } catch {}
        } else {
          // Order is safely created as Pending Payment; route to confirmation where customer can view/retry
          setErrorMessage(
            intentRes.error ||
              'Your order was saved as Pending Payment, but the UPI payment link could not be generated.'
          );
          setActiveModal('order_confirmation');
        }
        return;
      }

      setPaymentScreenshot(null);
      setScreenshotFileName('');
      setUpiUtrInput('');
      setSelectedOrderForModal(order);
      setActiveModal('order_confirmation');

      if (shouldInformHubOnWhatsApp) {
        const msg = generateWhatsAppOrderMessage(order);
        const url = getWhatsAppClickToChatUrl(settings.whatsappNumber, msg);
        try {
          const a = document.createElement('a');
          a.href = url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.click();
        } catch {}
      }
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.message || 'Failed to place order.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getGatewayIcon = (provider: PaymentGatewayProviderType) => {
    switch (provider) {
      case 'upi_qr':
        return <QrCode className="w-4 h-4 text-slate-600 shrink-0" />;
      case 'razorpay':
        return <CreditCard className="w-4 h-4 text-slate-600 shrink-0" />;
      case 'phonepe':
        return <Smartphone className="w-4 h-4 text-slate-600 shrink-0" />;
      case 'paytm':
        return <Smartphone className="w-4 h-4 text-slate-600 shrink-0" />;
      case 'cashfree':
        return <Zap className="w-4 h-4 text-slate-600 shrink-0" />;
      case 'stripe':
        return <Globe className="w-4 h-4 text-slate-600 shrink-0" />;
      case 'cod':
        return <Banknote className="w-4 h-4 text-slate-600 shrink-0" />;
      case 'store_pickup_pay':
        return <Store className="w-4 h-4 text-slate-600 shrink-0" />;
      case 'je_cash':
        return <Wallet className="w-4 h-4 text-slate-600 shrink-0" />;
      default:
        return <CreditCard className="w-4 h-4 text-slate-600 shrink-0" />;
    }
  };

  const getCleanGatewayName = (gw: (typeof availableGateways)[0]) => {
    switch (gw.provider) {
      case 'je_cash':
        return 'JE Cash';
      case 'upi_qr':
        return 'Direct UPI App Payment (GPay, PhonePe, Paytm, BHIM)';
      case 'razorpay':
        return 'Cards, UPI & NetBanking (Razorpay)';
      case 'phonepe':
        return 'PhonePe';
      case 'paytm':
        return 'Paytm';
      case 'cashfree':
        return 'Cashfree Payments';
      case 'cod':
        return 'Cash on Delivery';
      case 'store_pickup_pay':
        return 'Pay at Store Counter';
      case 'stripe':
        return 'International Cards (Stripe)';
      default:
        return gw.shortName || gw.name;
    }
  };

  // =========================================================================
  // STEP 2: DIRECT UPI APP PAYMENT LAUNCHER & MANUAL UTR SUBMISSION VIEW
  // =========================================================================
  if (activeUpiStep) {
    const { intent, orderId, isPartialPrepaidCod, codBalanceOnDelivery: stepCodBalance } = activeUpiStep;
    const minsLeft = Math.floor(upiRemainingSeconds / 60);
    const secsLeft = upiRemainingSeconds % 60;
    const isExpired = upiRemainingSeconds <= 0;

    const upiAppOptions =
      upiPlatform === 'android'
        ? [
            {
              id: 'gpay',
              label: 'Google Pay',
              sub: 'Open GPay App',
              accent: 'border-blue-200 hover:border-blue-500 hover:bg-blue-50/70',
              badgeBg: 'bg-blue-600 text-white',
              badgeText: 'GPay',
              uri: intent.appIntents.androidIntentGpay || intent.appIntents.gpay,
            },
            {
              id: 'phonepe',
              label: 'PhonePe',
              sub: 'Open PhonePe App',
              accent: 'border-violet-200 hover:border-violet-500 hover:bg-violet-50/70',
              badgeBg: 'bg-violet-700 text-white',
              badgeText: 'Pe',
              uri: intent.appIntents.androidIntentPhonepe || intent.appIntents.phonepe,
            },
            {
              id: 'paytm',
              label: 'Paytm',
              sub: 'Open Paytm App',
              accent: 'border-sky-200 hover:border-sky-500 hover:bg-sky-50/70',
              badgeBg: 'bg-sky-600 text-white',
              badgeText: 'Paytm',
              uri: intent.appIntents.androidIntentPaytm || intent.appIntents.paytm,
            },
            {
              id: 'bhim',
              label: 'BHIM UPI',
              sub: 'Open BHIM App',
              accent: 'border-emerald-200 hover:border-emerald-500 hover:bg-emerald-50/70',
              badgeBg: 'bg-emerald-700 text-white',
              badgeText: 'BHIM',
              uri: intent.appIntents.androidIntentBhim || intent.appIntents.bhim,
            },
          ]
        : [
            {
              id: 'gpay',
              label: 'Google Pay',
              sub: 'Open GPay',
              accent: 'border-blue-200 hover:border-blue-500 hover:bg-blue-50/70',
              badgeBg: 'bg-blue-600 text-white',
              badgeText: 'GPay',
              uri: intent.appIntents.gpay,
            },
            {
              id: 'phonepe',
              label: 'PhonePe',
              sub: 'Open PhonePe',
              accent: 'border-violet-200 hover:border-violet-500 hover:bg-violet-50/70',
              badgeBg: 'bg-violet-700 text-white',
              badgeText: 'Pe',
              uri: intent.appIntents.phonepe,
            },
            {
              id: 'paytm',
              label: 'Paytm',
              sub: 'Open Paytm',
              accent: 'border-sky-200 hover:border-sky-500 hover:bg-sky-50/70',
              badgeBg: 'bg-sky-600 text-white',
              badgeText: 'Paytm',
              uri: intent.appIntents.paytm,
            },
            {
              id: 'bhim',
              label: 'BHIM UPI',
              sub: 'Open BHIM',
              accent: 'border-emerald-200 hover:border-emerald-500 hover:bg-emerald-50/70',
              badgeBg: 'bg-emerald-700 text-white',
              badgeText: 'BHIM',
              uri: intent.appIntents.bhim,
            },
          ];

    return (
      <div className="fixed inset-0 z-[70] bg-slate-50 w-screen h-screen flex flex-col overflow-hidden">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 shrink-0">
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-sm sm:text-base font-bold text-slate-900">
                  Complete Direct UPI Payment
                </h1>
                <p className="text-[11px] text-slate-500">
                  Order <span className="font-mono font-bold text-slate-700">{orderId}</span> • Status:{' '}
                  <span className="font-bold text-amber-700">PENDING PAYMENT</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleExitUpiStepAsPending}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors"
            >
              View Pending Order
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Locked Amount + UPI App Launcher / Desktop QR */}
            <div className="lg:col-span-7 space-y-4">
              {/* Backend-Locked Non-Editable Amount Card */}
              <div className="bg-white text-slate-900 rounded-xl p-4 sm:p-5 border border-slate-200/90">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F7652]">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Backend-Locked Exact Payable Amount</span>
                    </div>
                    <div className="text-2xl sm:text-3xl font-mono font-semibold tracking-tight text-slate-900 tabular-nums mt-1">
                      {formatINR(intent.expectedAmount)}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Pay this exact amount only. Amount cannot be edited — any altered amount will fail Finance verification.
                    </p>
                  </div>
                  <div
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 shrink-0 border ${
                      isExpired
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {isExpired
                        ? 'Expired'
                        : `${String(minsLeft).padStart(2, '0')}:${String(secsLeft).padStart(2, '0')}`}
                    </span>
                  </div>
                </div>

                {isPartialPrepaidCod && (
                  <div className="mt-3 pt-3 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-600">
                    <span>Partial Advance Now: {formatINR(intent.expectedAmount)}</span>
                    <span className="font-semibold text-slate-900">
                      COD Balance on Delivery: {formatINR(stepCodBalance)}
                    </span>
                  </div>
                )}

                <div className="mt-3 pt-3 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="bg-slate-50/80 border border-slate-200/80 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-slate-500 block text-[11px] font-medium">Merchant UPI ID</span>
                      <span className="font-mono font-semibold text-slate-900 break-all">{intent.merchantVpa}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyUpi(intent.merchantVpa)}
                      className="px-2 py-1 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedUpi ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <div className="bg-slate-50/80 border border-slate-200/80 rounded-lg px-2.5 py-2">
                    <span className="text-slate-500 block text-[11px] font-medium">Unique Ref (tr)</span>
                    <span className="font-mono font-semibold text-[#0F7652] break-all">{intent.txnRef}</span>
                  </div>
                </div>
              </div>

              {/* Mobile UPI App Launcher (Android & iOS) */}
              {upiPlatform !== 'desktop' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Smartphone className="w-4 h-4 text-blue-600" />
                      <span>Pay Directly via Installed UPI App</span>
                    </h2>
                    <span className="text-[10px] font-semibold text-slate-500">
                      {upiPlatform === 'android' ? 'Android Direct Intent' : 'iOS App Link'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {upiAppOptions.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        disabled={isExpired}
                        onClick={() => handleLaunchUpiApp(app.label, app.uri)}
                        className={`p-3 rounded-xl border bg-white text-left flex items-center gap-2.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${app.accent} ${
                          selectedUpiApp === app.label ? 'ring-2 ring-blue-600 border-blue-600' : ''
                        }`}
                      >
                        <span
                          className={`w-9 h-9 rounded-lg font-extrabold text-[11px] flex items-center justify-center shrink-0 ${app.badgeBg}`}
                        >
                          {app.badgeText}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">{app.label}</div>
                          <div className="text-[10px] text-slate-500 truncate">{app.sub}</div>
                        </div>
                      </button>
                    ))}
                  </div>

                  {upiPlatform === 'android' && (
                    <button
                      type="button"
                      disabled={isExpired}
                      onClick={() =>
                        handleLaunchUpiApp('Other UPI App', intent.appIntents.genericChooser)
                      }
                      className="w-full py-2.5 px-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                      <span>Other Installed UPI Apps (Open System Chooser)</span>
                    </button>
                  )}

                  {appNotInstalledWarning && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{appNotInstalledWarning}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Dynamic UPI QR Fallback (Primary on Desktop, Always Available on Mobile) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <QrCode className="w-4 h-4 text-blue-600" />
                    <span>
                      {upiPlatform === 'desktop'
                        ? 'Scan Dynamic UPI QR with Your Phone'
                        : 'Or Scan Dynamic QR / Pay from Another Phone'}
                    </span>
                  </h2>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                    Amount Pre-filled
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="p-2.5 bg-white border-2 border-slate-200 rounded-2xl shadow-2xs shrink-0">
                    {upiStepQrUrl ? (
                      <img
                        src={upiStepQrUrl}
                        alt="Backend-Locked Dynamic UPI QR"
                        className="w-44 h-44 object-contain"
                      />
                    ) : (
                      <div className="w-44 h-44 bg-slate-100 rounded-xl flex items-center justify-center text-xs text-slate-400">
                        Generating QR...
                      </div>
                    )}
                  </div>
                  <div className="space-y-2 text-xs text-slate-600 flex-1">
                    <p className="font-semibold text-slate-800">
                      Open Google Pay, PhonePe, Paytm, BHIM, or any UPI app on your phone and scan this QR code.
                    </p>
                    <ul className="space-y-1 text-[11px] text-slate-600 list-disc pl-4">
                      <li>
                        Payee: <strong className="text-slate-900">{intent.merchantName}</strong>
                      </li>
                      <li>
                        Exact Payable Amount:{' '}
                        <strong className="font-mono text-slate-900">
                          {formatINR(intent.expectedAmount)}
                        </strong>
                      </li>
                      <li>
                        Some third-party UPI apps allow editing the prefilled amount — do <strong>not</strong> change it, as mismatched payments are rejected during verification.
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Return Outcome & Mandatory Manual UTR Verification Form */}
            <div className="lg:col-span-5">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 lg:sticky lg:top-5">
                {returnedFromUpiApp && (
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-start gap-2">
                    <RefreshCw className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block">
                        Welcome back{selectedUpiApp ? ` from ${selectedUpiApp}` : ''}!
                      </span>
                      <span className="text-[11px] text-blue-800 block mt-0.5">
                        Returning from a UPI app does not auto-confirm payment. Select your payment outcome below.
                      </span>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider block">
                    Step 2: Confirm Payment Outcome
                  </span>
                  <div className="grid grid-cols-1 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRecordUpiOutcome('completed')}
                      className={`px-3 py-2 rounded-xl border text-left text-xs font-bold flex items-center justify-between cursor-pointer transition ${
                        customerUpiOutcome === 'completed'
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-600'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <span>I Completed Payment (Submit UTR)</span>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    </button>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleRecordUpiOutcome('failed')}
                        className={`px-2.5 py-2 rounded-xl border text-left text-[11px] font-semibold cursor-pointer transition ${
                          customerUpiOutcome === 'failed' || customerUpiOutcome === 'cancelled'
                            ? 'border-amber-500 bg-amber-50 text-amber-950'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        Failed / Cancelled
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRecordUpiOutcome('unknown')}
                        className={`px-2.5 py-2 rounded-xl border text-left text-[11px] font-semibold cursor-pointer transition ${
                          customerUpiOutcome === 'unknown'
                            ? 'border-blue-500 bg-blue-50 text-blue-950'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        Processing / Unsure
                      </button>
                    </div>
                  </div>
                </div>

                {upiStepFeedback && (
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-700">
                    {upiStepFeedback}
                  </div>
                )}

                {/* Mandatory 12-Digit UTR Input */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <label className="text-xs font-bold text-slate-900 block">
                    12-Digit UPI UTR / Transaction Reference *
                  </label>
                  <input
                    ref={utrInputRef}
                    type="text"
                    placeholder="e.g., 434018293456"
                    value={upiUtrInput}
                    onChange={(e) => {
                      setUpiUtrInput(e.target.value);
                      if (upiStepError) setUpiStepError(null);
                    }}
                    className={`w-full px-3 py-2.5 text-sm border rounded-xl bg-white font-mono placeholder:font-sans focus:outline-none focus:ring-2 ${
                      upiUtrInput.trim().length === 0
                        ? 'border-slate-300 focus:ring-blue-500'
                        : isValidUtrFormat(upiUtrInput)
                        ? 'border-emerald-500 focus:ring-emerald-500'
                        : 'border-rose-400 focus:ring-rose-500'
                    }`}
                  />
                  <p className="text-[10px] text-slate-500 leading-snug">
                    Find the 12-digit UTR / UPI Ref ID in your Google Pay, PhonePe, Paytm, or BHIM receipt. Duplicate UTRs are automatically blocked.
                  </p>
                </div>

                {/* Optional Screenshot Upload */}
                <div className="space-y-1.5">
                  <input
                    ref={screenshotInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleScreenshotUpload}
                    className="hidden"
                  />
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-700">
                      Payment Screenshot (Optional)
                    </span>
                    {paymentScreenshot && (
                      <button
                        type="button"
                        onClick={handleRemoveScreenshot}
                        className="text-rose-600 font-semibold hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {paymentScreenshot ? (
                    <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-xs">
                      <img
                        src={paymentScreenshot}
                        alt="UPI Proof"
                        className="w-10 h-10 object-cover rounded-lg border border-emerald-300 shrink-0"
                      />
                      <span className="font-semibold text-emerald-900 truncate flex-1">
                        {screenshotFileName || 'upi-receipt.jpg'}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => screenshotInputRef.current?.click()}
                      className="w-full py-2 px-3 border border-dashed border-slate-300 hover:border-blue-500 rounded-xl text-xs font-semibold text-slate-700 hover:text-blue-700 flex items-center justify-center gap-1.5 cursor-pointer transition"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {isUploadingScreenshot ? 'Attaching...' : 'Attach Payment Receipt (Optional)'}
                      </span>
                    </button>
                  )}
                </div>

                {upiStepError && (
                  <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{upiStepError}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={upiStepSubmitting || isExpired}
                  onClick={handleSubmitDirectUpiUtr}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition shadow-sm"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    {upiStepSubmitting
                      ? 'Submitting UTR...'
                      : `Submit UTR for Manual Verification (${formatINR(intent.expectedAmount)})`}
                  </span>
                </button>

                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Manual Verification Policy:</strong> Your order stays{' '}
                    <strong>Pending Verification</strong> until our Finance team confirms the exact credit of{' '}
                    <strong>{formatINR(intent.expectedAmount)}</strong> in our bank statement.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[70] bg-slate-50 w-screen h-screen flex flex-col overflow-hidden">
      {/* Full-Screen Top Header */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 shrink-0">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveModal('cart')}
              className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <h1 className="text-base sm:text-lg font-bold text-slate-900">Checkout</h1>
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

      {/* Full-Screen Scrollable Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-5 pb-24 sm:pb-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Delivery, Address, Payment */}
          <div className="lg:col-span-7 space-y-5">
            {errorMessage && (
              <div className="p-3 bg-white border border-rose-300 text-rose-700 text-xs rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Delivery Mode */}
            <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Delivery Option
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setDeliveryType('delivery');
                    if (paymentMethod === 'store_pickup_pay') setPaymentMethod('upi_qr');
                  }}
                  className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    deliveryType === 'delivery'
                      ? 'border-blue-600 bg-white ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Truck
                      className={`w-4 h-4 shrink-0 ${
                        deliveryType === 'delivery' ? 'text-blue-600' : 'text-slate-400'
                      }`}
                    />
                    <span className="text-xs font-bold text-slate-900">Home Delivery</span>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                    +{formatINR(cartDeliveryFee > 0 ? cartDeliveryFee : settings.deliveryFee || 40)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDeliveryType('store_pickup');
                    setPaymentMethod('store_pickup_pay');
                  }}
                  className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    deliveryType === 'store_pickup'
                      ? 'border-blue-600 bg-white ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Store
                      className={`w-4 h-4 shrink-0 ${
                        deliveryType === 'store_pickup' ? 'text-blue-600' : 'text-slate-400'
                      }`}
                    />
                    <span className="text-xs font-bold text-slate-900">Store Pickup</span>
                  </div>
                  <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                    FREE
                  </span>
                </button>
              </div>

              {/* Home Delivery Store Minimum Order Value (MOV) Enforcement Banner */}
              {deliveryType === 'delivery' && storeMovViolations.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 border-2 border-amber-300 space-y-2 text-xs">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1 flex-1">
                      <p className="font-extrabold text-amber-950">
                        Store Minimum Order Value (MOV) Required for Home Delivery
                      </p>
                      {storeMovViolations.map((v) => (
                        <p key={v.outletId} className="text-[11px] text-amber-900 leading-relaxed">
                          <strong>{v.outletName}</strong> requires a minimum Home Delivery order of{' '}
                          <strong className="font-mono">{formatINR(v.minOrderValue)}</strong> for non-FBA self-delivery items (Current:{' '}
                          <span className="font-mono font-bold">{formatINR(v.currentSubtotal)}</span> — Shortfall:{' '}
                          <strong className="font-mono text-rose-700">{formatINR(v.shortfall)}</strong>).
                        </p>
                      ))}
                      <p className="text-[10px] text-amber-800">
                        Add more items, choose <strong>FREE Store Pickup</strong>, or select <strong>FBA-Fulfilled</strong> products (no store MOV).
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setDeliveryType('store_pickup');
                          setPaymentMethod('store_pickup_pay');
                        }}
                        className="mt-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer transition-colors"
                      >
                        Switch to Free Store Pickup →
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Multi-Store Item-Wise Pickup Locations (when cart items belong to >1 different store) */}
              {deliveryType === 'store_pickup' && hasMultiStorePickup && (
                <div className="p-3.5 rounded-xl bg-indigo-50/90 border-2 border-indigo-300 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Store className="w-4 h-4 text-indigo-700 shrink-0" />
                      <span className="font-extrabold text-indigo-950 uppercase tracking-wider text-[10px]">
                        Item-Wise Store Pickup Locations ({distinctPickupStoreCount} Different Stores)
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-indigo-600 text-white font-bold text-[10px]">
                      Multi-Store Inventory Split
                    </span>
                  </div>
                  <p className="text-[11px] text-indigo-900 leading-snug">
                    Your selected items are stocked across different store inventories. Please review each item&apos;s exact pickup store location below:
                  </p>
                  <div className="space-y-2">
                    {cartItemPickupOptions.map(({ item, outlets: itemOutlets }) => {
                      const assigned = resolvedItemPickupLocations.find(
                        (loc) => loc.productId === item.product.id
                      );
                      if (!assigned) return null;
                      return (
                        <div
                          key={item.product.id}
                          className="bg-white p-2.5 rounded-lg border border-indigo-200 space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 text-xs truncate">
                                {item.product.name}
                              </p>
                              <p className="text-[10px] font-mono text-slate-500">
                                SKU: {item.product.sku} • Qty: {item.quantity}
                              </p>
                            </div>
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px] shrink-0">
                              {assigned.outletName}
                            </span>
                          </div>

                          {itemOutlets.length > 1 && (
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                                Available in {itemOutlets.length} stores — select pickup store for this item:
                              </label>
                              <select
                                value={assigned.outletId}
                                onChange={(e) =>
                                  setItemPickupSelections((prev) => ({
                                    ...prev,
                                    [item.product.id]: e.target.value,
                                  }))
                                }
                                className="w-full px-2 py-1 rounded border border-indigo-200 bg-indigo-50/40 text-[11px] font-bold text-slate-900"
                              >
                                {itemOutlets.map((o) => (
                                  <option key={o.id} value={o.id}>
                                    {o.name} ({o.city} - {o.pincode})
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          <div className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded border border-slate-100 space-y-0.5">
                            <p>
                              <strong className="text-slate-800">Pickup Address:</strong>{' '}
                              {assigned.outletAddress}
                            </p>
                            <p>
                              <strong className="text-slate-800">Contact &amp; Timings:</strong>{' '}
                              <span className="font-mono">{assigned.outletPhone}</span> • {assigned.outletHours}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {deliveryType === 'store_pickup' && activeSelectedCounter && (
                <div className="p-3.5 rounded-xl bg-emerald-50/90 border border-emerald-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-emerald-950 uppercase tracking-wider text-[10px]">
                      🏪 {hasMultiStorePickup ? 'Primary Counter Reference' : 'Store Counter Pickup Details'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-mono text-[10px] font-extrabold">
                      {activeSelectedCounter.counterNumber}
                    </span>
                  </div>

                  {customerCounters.length > 1 && (
                    <div>
                      <label className="block text-[10px] font-bold text-emerald-900 mb-1">
                        Select Store Pickup Counter
                      </label>
                      <select
                        value={activeSelectedCounter.id}
                        onChange={(e) => setSelectedPickupCounterId(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-xs font-bold text-slate-900"
                      >
                        {customerCounters.map((ctr) => (
                          <option key={ctr.id} value={ctr.id}>
                            {ctr.counterNumber} — {ctr.counterName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="space-y-1 text-[11px] text-slate-700 bg-white p-2.5 rounded-lg border border-emerald-200">
                    <p>
                      <strong>Counter Number:</strong>{' '}
                      <span className="font-mono font-black text-emerald-800">
                        {activeSelectedCounter.counterNumber} ({activeSelectedCounter.counterName})
                      </span>
                    </p>
                    <p>
                      <strong>Complete Store Address:</strong>{' '}
                      {activeSelectedCounter.completeAddress}
                    </p>
                    <p>
                      <strong>Store Contact Info:</strong> {activeSelectedCounter.contactPerson} •{' '}
                      <span className="font-mono font-bold">
                        {activeSelectedCounter.contactPhone}
                      </span>
                    </p>
                    <p>
                      <strong>Estimated Order Pack Time:</strong>{' '}
                      <span className="font-bold text-indigo-700">
                        15–20 Mins (Live Pack Timestamp + 8-Digit Pickup Code generated in My Orders)
                      </span>
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* Customer Details & Address */}
            <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  {deliveryType === 'delivery' ? 'Delivery Address' : 'Contact Details'}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 block mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    required
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 block mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    required
                  />
                </div>

                {deliveryType === 'delivery' && (
                  <>
                    <div className="sm:col-span-2 pt-1">
                      <CustomerLocationPickerMap
                        initialCoordinates={customerCoords}
                        onLocationChange={(coords, meta) => {
                          setCustomerCoords(coords);
                          if (meta?.addressLine) setAddressLine(meta.addressLine);
                          if (meta?.area) setArea(meta.area);
                          if (meta?.pincode) setPincode(meta.pincode);
                          if (meta?.landmark) setLandmark(meta.landmark);
                          if (meta?.distanceKm !== undefined) setDeliveryDistanceKm(meta.distanceKm);
                        }}
                        onSaveAddressRequest={(tag) => {
                          setAddressTag(tag);
                        }}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-medium text-slate-600 block mb-1">
                        Address
                      </label>
                      <input
                        type="text"
                        value={addressLine}
                        onChange={(e) => setAddressLine(e.target.value)}
                        placeholder="House / Flat / Street"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-medium text-slate-600 block mb-1">
                        Area
                      </label>
                      <input
                        type="text"
                        list="serviceable-localities"
                        value={area}
                        onChange={(e) => {
                          const val = e.target.value;
                          setArea(val);
                          const match = POPULAR_DELIVERY_LANDMARKS.find(
                            (l) =>
                              l.name.toLowerCase() === val.toLowerCase() ||
                              l.area.toLowerCase() === val.toLowerCase()
                          );
                          if (match) {
                            setPincode(match.pincode);
                            setCustomerCoords({ lat: match.lat, lng: match.lng });
                          }
                        }}
                        placeholder="Area / Locality"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                        required
                      />
                      <datalist id="serviceable-localities">
                        {POPULAR_DELIVERY_LANDMARKS.map((item, idx) => (
                          <option key={`${item.name}-${idx}`} value={item.name}>
                            {item.area} ({item.pincode})
                          </option>
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="text-[11px] font-medium text-slate-600 block mb-1">
                        PIN Code
                      </label>
                      <input
                        type="text"
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value)}
                        placeholder="PIN Code"
                        maxLength={6}
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-medium text-slate-600 block mb-1">
                        Landmark (Optional)
                      </label>
                      <input
                        type="text"
                        value={landmark}
                        onChange={(e) => setLandmark(e.target.value)}
                        placeholder="Landmark"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-medium text-slate-600 block mb-1">
                        Delivery Slot
                      </label>
                      <select
                        value={deliverySlot}
                        onChange={(e) => setDeliverySlot(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 bg-white cursor-pointer"
                      >
                        <option value="Today 4:00 PM - 7:00 PM">Today (4:00 PM - 7:00 PM)</option>
                        <option value="Tomorrow 10:00 AM - 1:00 PM">Tomorrow (10:00 AM - 1:00 PM)</option>
                        <option value="Tomorrow 4:00 PM - 7:00 PM">Tomorrow (4:00 PM - 7:00 PM)</option>
                      </select>
                    </div>
                  </>
                )}
              </div>

              {/* B2B GST Option */}
              <div className="pt-2 border-t border-slate-100">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isB2B}
                    onChange={(e) => {
                      setIsB2B(e.target.checked);
                      if (!e.target.checked) setGstinFeedback(null);
                    }}
                    className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                  />
                  <span className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-500" />
                    <span>Add GSTIN for B2B Invoice</span>
                  </span>
                </label>

                {isB2B && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 text-xs">
                    <div>
                      <label className="font-medium text-slate-600 block mb-1">
                        Business Name
                      </label>
                      <input
                        type="text"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="Company Name"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                      />
                    </div>

                    <div>
                      <label className="font-medium text-slate-600 block mb-1">
                        GSTIN
                      </label>
                      <input
                        type="text"
                        value={gstin}
                        onChange={(e) => {
                          const val = e.target.value
                            .toUpperCase()
                            .replace(/[^0-9A-Z]/g, '')
                            .slice(0, 15);
                          setGstin(val);
                          if (val.length === 15) {
                            setGstinFeedback(validateGSTIN(val));
                          } else if (val.length > 0) {
                            setGstinFeedback({
                              isValid: false,
                              error: `${val.length}/15 characters`,
                            });
                          } else {
                            setGstinFeedback(null);
                          }
                        }}
                        placeholder="15-Digit GSTIN"
                        maxLength={15}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                      />
                      {gstinFeedback && (
                        <p
                          className={`text-[11px] mt-1 ${
                            gstinFeedback.isValid ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {gstinFeedback.isValid
                            ? `${gstinFeedback.stateName} (${gstinFeedback.stateCode})`
                            : gstinFeedback.error}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Payment Method */}
            <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Payment Method
              </h2>

              <div className="space-y-2">
                {availableGateways.map((gw) => {
                  const isSelected = paymentMethod === gw.provider || paymentMethod === gw.id;
                  const isCodGateway = gw.provider === 'cod';
                  const isExceedingMax = isCodGateway
                    ? false
                    : Boolean(gw.maxOrderValue && basePayable > gw.maxOrderValue);
                  const isBelowMin = Boolean(gw.minOrderValue && basePayable < gw.minOrderValue);
                  const isCodBlockedForStoreModel = isCodGateway && isRiderCodBlockedByStoreModel;
                  const isDisabled = Boolean(isExceedingMax || isBelowMin || isCodBlockedForStoreModel);
                  const gwPrepaidDisc = getGatewayPrepaidDiscount(gw);
                  const gwCodExtra = getGatewayCodCharge(gw);

                  return (
                    <label
                      key={gw.id}
                      className={`block p-3 rounded-xl border transition-all cursor-pointer ${
                        isDisabled
                          ? 'opacity-60 bg-slate-50 border-slate-200 cursor-not-allowed'
                          : isSelected
                          ? 'border-blue-600 bg-white ring-1 ring-blue-600'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="payment_gateway"
                          disabled={isDisabled}
                          checked={isSelected}
                          onChange={() => {
                            if (!isDisabled) setPaymentMethod(gw.provider as PaymentMethod);
                          }}
                          className="mt-0.5 text-blue-600 cursor-pointer shrink-0"
                        />

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 min-w-0">
                              {getGatewayIcon(gw.provider)}
                              <span className="truncate">{getCleanGatewayName(gw)}</span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {gw.provider === 'je_cash' && (
                                <span className="text-xs font-mono font-bold text-slate-700 whitespace-nowrap">
                                  Bal: {formatINR(currentUser.rewardBalance || currentUser.jeCashBalance || 0)}
                                </span>
                              )}

                              {gwPrepaidDisc > 0 && (
                                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md whitespace-nowrap">
                                  Save {formatINR(gwPrepaidDisc)}
                                </span>
                              )}

                              {isCodBlockedForStoreModel && (
                                <span className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md whitespace-nowrap">
                                  Rider COD Disabled (FOFO/COFO/FOCO)
                                </span>
                              )}

                              {gwCodExtra > 0 && !isSegmentDCodBlocked && !isCodBlockedForStoreModel && (
                                <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md whitespace-nowrap">
                                  +{formatINR(gwCodExtra)} COD Fee
                                </span>
                              )}

                              {isCodGateway && isSegmentDCodBlocked && !isCodBlockedForStoreModel && (
                                <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md whitespace-nowrap flex items-center gap-1">
                                  <Info className="w-2.5 h-2.5 text-amber-600" />
                                  Partial Advance Available
                                </span>
                              )}
                            </div>
                          </div>

                          {isCodBlockedForStoreModel && (
                            <p className="text-[11px] text-rose-700 mt-1 font-medium">
                              Rider Cash on Delivery is strictly prohibited for{' '}
                              {Array.from(new Set(noRiderCodOutlets.map((o) => o.ownershipModel))).join(' / ')}{' '}
                              stores ({noRiderCodOutlets.map((o) => o.name).join(', ')}). Please pay via Online Prepaid or select Store Pickup.
                            </p>
                          )}
                          {isExceedingMax && (
                            <p className="text-[11px] text-rose-600 mt-1">
                              Max limit: {formatINR(gw.maxOrderValue || 0)}
                            </p>
                          )}
                          {isBelowMin && (
                            <p className="text-[11px] text-slate-500 mt-1">
                              Min limit: {formatINR(gw.minOrderValue)}
                            </p>
                          )}

                          {/* Selected Gateway Minimal Content */}
                          {isSelected && !isDisabled && (
                            <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5">
                              {/* JE Cash */}
                              {gw.provider === 'je_cash' && (() => {
                                const userJeCashBal =
                                  currentUser.rewardBalance || currentUser.jeCashBalance || 0;
                                const isSufficient = userJeCashBal >= payableAmount;

                                return isSufficient ? (
                                  <div className="text-xs text-slate-600 flex justify-between">
                                    <span>Remaining after payment:</span>
                                    <span className="font-mono font-bold text-slate-900">
                                      {formatINR(userJeCashBal - payableAmount)}
                                    </span>
                                  </div>
                                ) : (
                                  <div className="space-y-2 text-xs text-slate-600">
                                    <p className="text-rose-600 font-medium">
                                      Insufficient JE Cash balance (Non-refillable). Please select another payment method.
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => setPaymentMethod('upi_qr')}
                                      className="py-1.5 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                                    >
                                      Use UPI / QR
                                    </button>
                                  </div>
                                );
                              })()}

                              {/* Direct UPI App Payment Info Card (Step 2 launches backend-locked intent) */}
                              {gw.provider === 'upi_qr' && (
                                <div className="space-y-2.5 pt-1">
                                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 text-xs">
                                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                                        <Smartphone className="w-4 h-4 text-blue-600 shrink-0" />
                                        <span>Direct UPI App Payment</span>
                                      </div>
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                        <Lock className="w-2.5 h-2.5" />
                                        Exact Amount Locked
                                      </span>
                                    </div>

                                    <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                                      <span className="px-2 py-1 rounded-lg bg-white border border-blue-200 text-blue-700">
                                        Google Pay
                                      </span>
                                      <span className="px-2 py-1 rounded-lg bg-white border border-violet-200 text-violet-700">
                                        PhonePe
                                      </span>
                                      <span className="px-2 py-1 rounded-lg bg-white border border-sky-200 text-sky-700">
                                        Paytm
                                      </span>
                                      <span className="px-2 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-700">
                                        BHIM
                                      </span>
                                      <span className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-700">
                                        Other UPI Apps &amp; QR
                                      </span>
                                    </div>

                                    <p className="text-[11px] text-slate-600 leading-relaxed">
                                      On the next step, our server generates a locked payment link for{' '}
                                      <strong className="font-mono text-slate-900">
                                        {formatINR(payableAmount)}
                                      </strong>{' '}
                                      (zero gateway fees). Open your installed UPI app or scan the Dynamic QR, then submit your 12-digit UTR for manual verification.
                                    </p>

                                    <div className="pt-2 border-t border-slate-200 text-[10px] text-slate-500 flex items-start gap-1.5">
                                      <ShieldCheck className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                                      <span>
                                        Order starts in <strong>Pending Payment</strong> and moves to{' '}
                                        <strong>In Progress</strong> only after our Finance team manually verifies exact credit in the bank statement.
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* Pay at Store Counter (Store Pickup) */}
                              {gw.provider === 'store_pickup_pay' && (
                                <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-xl space-y-2 text-xs">
                                  <div className="flex items-center gap-2 font-bold text-emerald-950">
                                    <Store className="w-4 h-4 text-emerald-700 shrink-0" />
                                    <span>Pay Directly at Physical Store Billing Desk</span>
                                  </div>
                                  <p className="text-[11px] text-emerald-800 leading-relaxed">
                                    Pay <strong>{formatINR(payableAmount)}</strong> in-person at Hazratganj, Gomti Nagar, Alambagh, or Chowk store via Cash, UPI QR, or Card swipe when collecting your items. <strong>Zero advance payment or screenshot needed.</strong>
                                  </p>
                                </div>
                              )}

                              {/* PhonePe */}
                              {gw.provider === 'phonepe' && (
                                <input
                                  type="tel"
                                  placeholder="PhonePe mobile number"
                                  value={phonePeMobile || phone}
                                  onChange={(e) => setPhonePeMobile(e.target.value)}
                                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                                />
                              )}

                              {/* Paytm */}
                              {gw.provider === 'paytm' && (
                                <input
                                  type="tel"
                                  placeholder="Paytm mobile number"
                                  value={paytmMobile || phone}
                                  onChange={(e) => setPaytmMobile(e.target.value)}
                                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                                />
                              )}

                              {/* Cash on Delivery — Extra Charge notice & Partial Prepaid when > COD Limit */}
                              {gw.provider === 'cod' && (
                                <div className="space-y-3">
                                  {codExtraCharge > 0 && (
                                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs flex items-center justify-between gap-2 flex-wrap">
                                      <span className="text-amber-900 font-medium">
                                        COD Handling Charge of <strong>{formatINR(codExtraCharge)}</strong> added.
                                      </span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.preventDefault();
                                          setPaymentMethod('upi_qr');
                                        }}
                                        className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 underline cursor-pointer"
                                      >
                                        Switch to Prepaid & Save
                                      </button>
                                    </div>
                                  )}

                                  {/* COD Notice for accounts where 100% COD is restricted */}
                                  {isSegmentDCodBlocked && (
                                    <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl space-y-1 text-xs">
                                      <div className="flex items-center gap-1.5 font-bold text-amber-950">
                                        <Info className="w-4 h-4 text-amber-700 shrink-0" />
                                        <span>Doorstep Cash on Delivery Notice</span>
                                      </div>
                                      <p className="text-[11px] text-amber-800 leading-relaxed">
                                        100% Cash on Delivery is currently unavailable for this order. You can easily complete this booking via <strong>Partial COD (20% Advance Booking Deposit)</strong> or <strong>Online Prepaid</strong>.
                                      </p>
                                    </div>
                                  )}

                                  {/* COD Mode Selector: 100% Pure COD vs Partial Prepaid + Partial COD */}
                                  {!isOrderAboveCodLimit && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      <button
                                        type="button"
                                        disabled={isSegmentDCodBlocked}
                                        onClick={(e) => {
                                          e.preventDefault();
                                          if (!isSegmentDCodBlocked) {
                                            setOptInPartialCod(false);
                                          }
                                        }}
                                        className={`p-2.5 rounded-lg border text-left transition ${
                                          isSegmentDCodBlocked
                                            ? "opacity-50 cursor-not-allowed bg-slate-100 border-slate-200"
                                            : !optInPartialCod
                                            ? "border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-600 cursor-pointer"
                                            : "border-slate-200 bg-slate-50 hover:bg-white cursor-pointer"
                                        }`}
                                      >
                                        <div className="text-xs font-bold text-slate-900 flex items-center justify-between">
                                          <span>100% Cash on Delivery</span>
                                          {isSegmentDCodBlocked ? (
                                            <span className="text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded font-bold border border-slate-300">
                                              Unavailable
                                            </span>
                                          ) : !optInPartialCod ? (
                                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                          ) : null}
                                        </div>
                                        <div className="text-[11px] text-slate-600 mt-0.5">
                                          {isSegmentDCodBlocked
                                            ? "Unavailable for this order. Please select Partial COD or Prepaid."
                                            : `Rider collects ${formatINR(payableAmount)} at doorstep (No advance payment verification needed)`}
                                        </div>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.preventDefault();
                                          setOptInPartialCod(true);
                                        }}
                                        className={`p-2.5 rounded-lg border text-left cursor-pointer transition ${
                                          optInPartialCod || isSegmentDCodBlocked
                                            ? "border-blue-600 bg-blue-50/60 ring-1 ring-blue-600"
                                            : "border-slate-200 bg-slate-50 hover:bg-white"
                                        }`}
                                      >
                                        <div className="text-xs font-bold text-slate-900 flex items-center justify-between">
                                          <span>Partial Prepaid + Partial COD</span>
                                          {(optInPartialCod || isSegmentDCodBlocked) && (
                                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                                          )}
                                        </div>
                                        <div className="text-[11px] text-slate-600 mt-0.5">
                                          Pay 20% ({formatINR(Math.max(1, Math.round(payableAmount * 0.2)))}) now + balance on delivery (Requires screenshot verification)
                                        </div>
                                      </button>
                                    </div>
                                  )}

                                  {isPartialPrepaidCodActive && (
                                    <div className="space-y-3">
                                      {isOrderAboveCodLimit && (
                                        <p className="text-xs text-slate-600">
                                          Order exceeds COD limit ({formatINR(codMaxLimit)}). Pay partial prepaid now and the balance on delivery:
                                        </p>
                                      )}

                                  {isOrderAboveCodLimit && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        setPartialCodSplitMode('token_20');
                                      }}
                                      className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                                        partialCodSplitMode === 'token_20'
                                          ? 'border-blue-600 bg-white ring-1 ring-blue-600'
                                          : 'border-slate-200 bg-slate-50'
                                      }`}
                                    >
                                      <div className="text-xs font-bold text-slate-900">
                                        Prepaid Now: {formatINR(Math.max(1, Math.round(payableAmount * 0.2)))}
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        Pay on Delivery: {formatINR(payableAmount - Math.max(1, Math.round(payableAmount * 0.2)))}
                                      </div>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        setPartialCodSplitMode('excess_above_limit');
                                      }}
                                      className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                                        partialCodSplitMode === 'excess_above_limit'
                                          ? 'border-blue-600 bg-white ring-1 ring-blue-600'
                                          : 'border-slate-200 bg-slate-50'
                                      }`}
                                    >
                                      <div className="text-xs font-bold text-slate-900">
                                        Prepaid Now: {formatINR(Math.max(1, payableAmount - codMaxLimit))}
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        Pay on Delivery: {formatINR(codMaxLimit)}
                                      </div>
                                    </button>
                                  </div>
                                  )}

                                  <div className="space-y-2">
                                    <span className="text-[11px] font-medium text-slate-600 block">
                                      Pay Partial Prepaid ({formatINR(partialPrepaidAmount)}) via:
                                    </span>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                      {[
                                        { id: 'upi_qr', label: 'UPI / QR' },
                                        { id: 'razorpay', label: 'Cards / NetBanking' },
                                        { id: 'phonepe', label: 'PhonePe' },
                                        { id: 'je_cash', label: 'JE Cash' },
                                      ].map((m) => (
                                        <button
                                          key={m.id}
                                          type="button"
                                          onClick={(e) => {
                                            e.preventDefault();
                                            setPartialPrepaidMethod(m.id as any);
                                          }}
                                          className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                            partialPrepaidMethod === m.id
                                              ? 'bg-slate-900 text-white border-slate-900'
                                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                          }`}
                                        >
                                          {m.label}
                                        </button>
                                      ))}
                                    </div>

                                    {partialPrepaidMethod === 'upi_qr' && (
                                      <div className="p-2.5 bg-blue-50/80 border border-blue-200 rounded-lg text-xs text-blue-900 space-y-0.5">
                                        <div className="font-bold flex items-center gap-1.5">
                                          <Lock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                          <span>Direct UPI Advance Now: {formatINR(partialPrepaidAmount)}</span>
                                        </div>
                                        <div className="text-[11px] text-blue-800">
                                          Backend-locked UPI app link &amp; QR opens on the next step. Rider collects {formatINR(codBalanceOnDelivery)} on delivery.
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                  </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right Column: Order Summary & Actions */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4 lg:sticky lg:top-5">
              <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Order Summary
              </h2>

              {/* Compact Item List */}
              <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto pr-1">
                {cart.map((item) => {
                  const unitPrice = item.product.dealPrice || item.product.regularPrice;
                  return (
                    <div
                      key={`${item.productId}-${item.selectedVariant || ''}`}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="truncate text-slate-700">
                        <span className="font-medium text-slate-900">{item.product.name}</span>
                        <span className="text-slate-400 ml-1">× {item.quantity}</span>
                      </div>
                      <span className="font-mono font-semibold text-slate-900 shrink-0">
                        {formatINR(unitPrice * item.quantity)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Price Totals */}
              <div className="space-y-2 pt-3 border-t border-slate-200 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatINR(cartSubtotal)}</span>
                </div>

                {cartCouponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Coupon Discount</span>
                    <span className="font-mono">-{formatINR(cartCouponDiscount)}</span>
                  </div>
                )}

                {cartBulkDiscount.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Bulk Discount</span>
                    <span className="font-mono">-{formatINR(cartBulkDiscount.discountAmount)}</span>
                  </div>
                )}

                {gatewayDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>Prepaid Order Discount</span>
                    <span className="font-mono">-{formatINR(gatewayDiscount)}</span>
                  </div>
                )}

                {codExtraCharge > 0 && (
                  <div className="flex justify-between text-amber-800 font-medium">
                    <span>COD Extra Charge</span>
                    <span className="font-mono">+{formatINR(codExtraCharge)}</span>
                  </div>
                )}

                <div className="flex justify-between text-slate-700 font-medium">
                  <span>
                    {deliveryType === 'store_pickup'
                      ? 'Store Counter Pickup'
                      : 'Home Delivery Charge'}
                  </span>
                  <span className="font-mono">
                    {deliveryType === 'store_pickup' ? (
                      <span className="text-emerald-700 font-bold">FREE</span>
                    ) : (
                      `+${formatINR(cartDeliveryFee > 0 ? cartDeliveryFee : settings.deliveryFee || 40)}`
                    )}
                  </span>
                </div>

                <div className="flex justify-between text-slate-500">
                  <span>GST (Included)</span>
                  <span className="font-mono">{formatINR(cartGstCalculation.totalTax)}</span>
                </div>

                <div className="flex justify-between text-base font-bold text-slate-900 border-t border-slate-200 pt-2.5">
                  <span>Total Payable</span>
                  <span className="font-mono">{formatINR(payableAmount)}</span>
                </div>

                {isPartialPrepaidCodActive && (
                  <div className="pt-2 border-t border-slate-100 space-y-1 text-xs">
                    <div className="flex justify-between font-semibold text-slate-900">
                      <span>Partial Prepaid Now</span>
                      <span className="font-mono">{formatINR(partialPrepaidAmount)}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-slate-700">
                      <span>Pay on Delivery (COD)</span>
                      <span className="font-mono">{formatINR(codBalanceOnDelivery)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Post-Payment Hub Dispatch Notification Option & Primary Action */}
              <div className="pt-2 border-t border-slate-100 space-y-3">
                {/* Hidden file input for quick screenshot upload from bottom button */}
                <input
                  ref={screenshotInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleScreenshotUpload}
                  className="hidden"
                />

                {errorMessage && (
                  <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {/* Mandatory Payment Screenshot Upload Card for Full Prepaid & Partial Prepaid Orders (STRICTLY ONE SINGLE PLACE) */}
                {requiresMandatoryScreenshot ? (
                  <div className="p-3.5 bg-gradient-to-b from-amber-50/90 to-amber-50/40 border border-amber-300 rounded-xl space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-extrabold text-amber-950">
                        <Camera className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>Payment Verification Screenshot</span>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                          paymentScreenshot
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-rose-100 text-rose-800 border border-rose-300'
                        }`}
                      >
                        {paymentScreenshot ? '✓ Attached' : 'Single Proof Required'}
                      </span>
                    </div>

                    <p className="text-[11px] text-amber-900 leading-snug">
                      {isPartialPrepaidCodActive
                        ? `Upload bank/UPI screenshot for Partial Prepaid deposit of ${formatINR(partialPrepaidAmount)}. Balance ${formatINR(codBalanceOnDelivery)} payable on delivery.`
                        : `Upload bank/UPI screenshot for Full Prepaid payment of ${formatINR(payableAmount)}.`}
                    </p>

                    {paymentScreenshot ? (
                      <div className="p-2.5 bg-white border border-emerald-400 rounded-xl flex items-center justify-between gap-2 shadow-2xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={paymentScreenshot}
                            alt="Payment Proof"
                            className="w-11 h-11 object-cover rounded-lg border border-emerald-300 shrink-0 shadow-2xs"
                          />
                          <div className="min-w-0">
                            <span className="font-bold text-emerald-950 block truncate text-xs">
                              {screenshotFileName || 'payment-proof.jpg'}
                            </span>
                            <span className="text-[10px] text-emerald-700 block">
                              ✓ Verified proof ready for Admin/Store dispatch
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleRemoveScreenshot}
                          className="text-[11px] font-bold text-rose-600 hover:text-rose-700 shrink-0 cursor-pointer px-2.5 py-1 rounded-md hover:bg-rose-50 border border-rose-200"
                        >
                          Change
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => screenshotInputRef.current?.click()}
                        className="w-full py-3 px-3 border-2 border-dashed border-amber-400 hover:border-blue-600 bg-white rounded-xl flex items-center justify-center gap-2 font-bold text-slate-800 hover:text-blue-600 transition cursor-pointer shadow-2xs group"
                      >
                        <Upload className="w-4 h-4 text-amber-600 group-hover:text-blue-600" />
                        <span>
                          {isUploadingScreenshot
                            ? 'Attaching Screenshot...'
                            : 'Tap here to Select Payment Screenshot'}
                        </span>
                      </button>
                    )}

                    <div className="space-y-1">
                      <input
                        type="text"
                        required
                        placeholder="12-Digit UPI UTR / Bank Ref Number (Required) *"
                        value={upiUtrInput}
                        onChange={(e) => setUpiUtrInput(e.target.value)}
                        className={`w-full px-2.5 py-1.5 text-xs border rounded-lg bg-white font-mono placeholder:font-sans focus:outline-none focus:ring-1 ${
                          upiUtrInput.trim().length === 0
                            ? 'border-amber-400 focus:ring-amber-500'
                            : isValidUtrFormat(upiUtrInput)
                            ? 'border-emerald-400 focus:ring-emerald-500'
                            : 'border-rose-400 focus:ring-rose-500'
                        }`}
                      />
                      <p className="text-[10px] text-slate-500 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span>
                          Required: Enter the unique 12-digit UPI UTR / Bank Ref from your payment app (duplicate UTRs are automatically blocked).
                        </span>
                      </p>
                    </div>
                  </div>
                ) : isDirectUpiSelected ? (
                  <div className="p-3 bg-blue-50/90 border border-blue-200 rounded-xl flex items-start gap-2.5 text-xs">
                    <Smartphone className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-extrabold text-blue-950 block">
                        Direct UPI App Payment — Next Step
                      </span>
                      <span className="text-[11px] text-blue-800 leading-snug block mt-0.5">
                        Click below to lock the exact amount (
                        <strong>
                          {formatINR(isPartialPrepaidCodActive ? partialPrepaidAmount : payableAmount)}
                        </strong>
                        ) on our server, launch Google Pay, PhonePe, Paytm, BHIM, or QR, and submit your 12-digit UTR for manual verification.
                      </span>
                    </div>
                  </div>
                ) : isPayOnCounterSelected ? (
                  <div className="p-3 bg-blue-50/90 border border-blue-200 rounded-xl flex items-start gap-2.5 text-xs">
                    <Store className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-extrabold text-blue-950 block">
                        Pay at Store Counter — In-Person Settlement
                      </span>
                      <span className="text-[11px] text-blue-800 leading-snug block mt-0.5">
                        Pay <strong>{formatINR(payableAmount)}</strong> directly at the physical store billing counter via Cash, UPI, or Card upon picking up your order. No advance payment screenshot required.
                      </span>
                    </div>
                  </div>
                ) : isJeCashSelected ? (
                  <div className="p-3 bg-indigo-50/90 border border-indigo-200 rounded-xl flex items-start gap-2.5 text-xs">
                    <Wallet className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-extrabold text-indigo-950 block">
                        Paid via JE Cash Store Wallet
                      </span>
                      <span className="text-[11px] text-indigo-800 leading-snug block mt-0.5">
                        Amount of <strong>{formatINR(payableAmount)}</strong> debited directly from your store balance. No payment screenshot required.
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-xs">
                    <Banknote className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-extrabold text-emerald-950 block">
                        100% Cash on Delivery — Rider Collects at Doorstep
                      </span>
                      <span className="text-[11px] text-emerald-800 leading-snug block mt-0.5">
                        Pay <strong>{formatINR(payableAmount)}</strong> directly to the delivery rider upon receiving your order. No advance payment confirmation or screenshot required.
                      </span>
                    </div>
                  </div>
                )}

                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={informHubAfterPayment}
                    onChange={(e) => setInformHubAfterPayment(e.target.checked)}
                    className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer shrink-0 mt-0.5"
                  />
                  <span className="text-xs text-slate-700">
                    Optional: Share order confirmation with Hub on WhatsApp for faster dispatch
                  </span>
                </label>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedCheckoutTerms}
                      onChange={(e) => {
                        setAcceptedCheckoutTerms(e.target.checked);
                        if (e.target.checked) setErrorMessage(null);
                      }}
                      className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer shrink-0 mt-0.5"
                    />
                    <span className="text-[11px] text-slate-700 leading-snug">
                      <strong className="text-slate-900">Mandatory Consent *:</strong> I have reviewed the full itemized total (inclusive of GST &amp; any disclosed delivery/COD charges) and agree to the{' '}
                      <button
                        type="button"
                        onClick={() => openPolicyModal('terms')}
                        className="text-blue-700 font-bold underline hover:text-blue-900 cursor-pointer"
                      >
                        Terms &amp; Conditions
                      </button>
                      ,{' '}
                      <button
                        type="button"
                        onClick={() => openPolicyModal('privacy')}
                        className="text-blue-700 font-bold underline hover:text-blue-900 cursor-pointer"
                      >
                        Privacy Policy (DPDP Act 2023)
                      </button>
                      , and{' '}
                      <button
                        type="button"
                        onClick={() => openPolicyModal('returns')}
                        className="text-blue-700 font-bold underline hover:text-blue-900 cursor-pointer"
                      >
                        Returns &amp; Cancellation Policy
                      </button>
                      .
                    </span>
                  </label>
                </div>

                {isSurgeThrottleActive && (
                  <div className="my-2">
                    <StorefrontSurgeBanner compact />
                  </div>
                )}

                {isOutsideDeliveryBoundary && (
                  <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-900 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-extrabold block">
                          Delivery Restricted Outside Admin Boundary
                        </span>
                        <span className="text-[11px] text-rose-800 block mt-0.5 leading-snug">
                          {deliveryBoundaryCheck.message}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDeliveryType('store_pickup');
                        setErrorMessage(null);
                      }}
                      className="w-full py-1.5 px-3 rounded-lg bg-white hover:bg-rose-100 text-rose-800 border border-rose-300 text-[11px] font-bold transition cursor-pointer"
                    >
                      Switch to Free Store Counter Pickup Instead
                    </button>
                  </div>
                )}

                {(() => {
                  const isJeCash = paymentMethod === 'je_cash';
                  const userBal = currentUser.rewardBalance || currentUser.jeCashBalance || 0;
                  const hasSufficientJeCash = userBal >= payableAmount;
                  const needsScreenshot = requiresMandatoryScreenshot && !paymentScreenshot;

                  return (
                    <button
                      type="button"
                      disabled={
                        isSubmitting ||
                        isSurgeThrottleActive ||
                        isOutsideDeliveryBoundary ||
                        (isJeCash && !hasSufficientJeCash)
                      }
                      onClick={() => {
                        if (isSurgeThrottleActive || isOutsideDeliveryBoundary) return;
                        if (needsScreenshot) {
                          setErrorMessage(
                            isPartialPrepaidCodActive
                              ? `Please tap the box above to upload your Partial Prepaid screenshot (${formatINR(partialPrepaidAmount)}) before placing the order.`
                              : `Please tap the box above to upload your payment screenshot before placing the order.`
                          );
                          screenshotInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          return;
                        }
                        handleOrderSubmission(informHubAfterPayment);
                      }}
                      className={`w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl font-bold text-xs sm:text-sm shadow-sm transition-all cursor-pointer ${
                        isSurgeThrottleActive
                          ? 'bg-amber-100 text-amber-800 border border-amber-300 cursor-not-allowed opacity-90'
                          : isOutsideDeliveryBoundary
                          ? 'bg-rose-100 text-rose-700 border border-rose-300 cursor-not-allowed'
                          : isJeCash && !hasSufficientJeCash
                          ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                          : paymentScreenshot
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-blue-600 hover:bg-blue-700 text-white'
                      }`}
                    >
                      {isSurgeThrottleActive ? (
                        <span>
                          Ordering Paused ({Math.floor(surgeRemainingSeconds / 60)}m {surgeRemainingSeconds % 60}s)
                        </span>
                      ) : isOutsideDeliveryBoundary ? (
                        <>
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>Move Delivery Pin Inside Boundary to Order</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4 shrink-0" />
                          <span>
                            {isSubmitting
                              ? 'Processing...'
                              : isJeCash && !hasSufficientJeCash
                              ? 'Insufficient JE Cash'
                              : isPayOnCounterSelected
                              ? `Place Store Pickup Order (Pay ${formatINR(payableAmount)} at Counter)`
                              : isPureCodSelected
                              ? `Place Cash on Delivery Order (${formatINR(payableAmount)})`
                              : isDirectUpiSelected && isPartialPrepaidCodActive
                              ? `Proceed to Direct UPI Advance (${formatINR(partialPrepaidAmount)}) + COD`
                              : isDirectUpiSelected
                              ? `Proceed to Direct UPI Payment (${formatINR(payableAmount)})`
                              : isPartialPrepaidCodActive
                              ? `Confirm Partial Prepaid (${formatINR(partialPrepaidAmount)}) + COD (${formatINR(codBalanceOnDelivery)})`
                              : `Confirm & Place Order (${formatINR(payableAmount)})`}
                          </span>
                        </>
                      )}
                    </button>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
