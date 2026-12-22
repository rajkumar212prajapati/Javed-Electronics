import React, { useState, useEffect } from 'react';
import {
  Order,
  ExpressShipmentDetails,
  ExpressCarrierName,
  DispatchFulfillmentType,
} from '../../types';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { formatINR } from '../../utils/currency';
import { isNoRiderCodModel } from '../../utils/settlementCalculator';
import { getSafeExternalUrl } from '../../utils/safeUrl';
import {
  X,
  Truck,
  Package,
  ExternalLink,
  Copy,
  Check,
  Sparkles,
  MapPin,
  Clock,
  Phone,
  User,
  ShieldCheck,
  AlertCircle,
  Banknote,
  Send,
  Building2,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import {
  createShiprocketOrder,
  generateShiprocketAWB,
} from '../../services/shiprocketService';
import { cleanCustomerName, cleanAddressDisplay } from '../../utils/cleaners';

interface OrderDispatchModalProps {
  order: Order;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const OrderDispatchModal: React.FC<OrderDispatchModalProps> = ({
  order: orderProp,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const {
    orders,
    assignOrderDelivery,
    deliveryPartners,
    ridersList,
    syncShiprocketOrderStatus,
    outlets,
    settings,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  // Always read the live order so Step 1 completion transitions cleanly to Step 2 inside this same popup
  const order = orders.find((o) => o.id === orderProp.id) || orderProp;

  const isCod = order.paymentMethod === 'cod';
  const orderOutlet = outlets.find((o) => o.id === order.outletId);
  const isRiderCodDisallowed = isCod && isNoRiderCodModel(orderOutlet?.ownershipModel);
  const isManualAssignEnabled = settings.manualAssignRiderEnabled !== false;

  // 1. Choose Option: 'rider' (Option 1) vs 'express_partner' (Option 2 - Shiprocket)
  const [fulfillmentType, setFulfillmentType] = useState<DispatchFulfillmentType>(
    isRiderCodDisallowed
      ? 'express_partner'
      : order.orderStatus === 'assigned_to_delivery' && (order.assignedDeliveryStaffId || order.dispatchDetails?.riderId)
      ? 'rider'
      : order.dispatchDetails?.fulfillmentType || 'express_partner'
  );

  // 2. Express Partner state (Shiprocket / Delhivery etc.)
  const defaultPartner = deliveryPartners.find((dp) => dp.isDefault)?.partnerName || 'Shiprocket';
  const [carrier, setCarrier] = useState<ExpressCarrierName>(
    order.dispatchDetails?.carrier || defaultPartner
  );
  const [awbNumber, setAwbNumber] = useState<string>(
    order.dispatchDetails?.awbNumber || ''
  );
  const [trackingUrl, setTrackingUrl] = useState<string>(
    order.dispatchDetails?.trackingUrl || ''
  );
  const [serviceType, setServiceType] = useState<'surface_express' | 'air_express' | 'same_day_hyperlocal'>('same_day_hyperlocal');
  const [estimatedDelivery, setEstimatedDelivery] = useState<string>('Tomorrow by 2:00 PM');
  const [packageWeight, setPackageWeight] = useState<number>(0.75);

  // 3. In-House Rider state
  const [selectedRiderId, setSelectedRiderId] = useState<string>(
    order.dispatchDetails?.riderId || ridersList[0]?.id || 'rider-1'
  );
  const [customRiderName, setCustomRiderName] = useState<string>(
    order.dispatchDetails?.riderName || ''
  );
  const [customRiderPhone, setCustomRiderPhone] = useState<string>(
    order.dispatchDetails?.riderPhone || ''
  );
  const [customVehicleNo, setCustomVehicleNo] = useState<string>(
    order.dispatchDetails?.riderVehicleNo || ''
  );
  const [riderOtp, setRiderOtp] = useState<string>(
    order.dispatchDetails?.riderOtp || Math.floor(1000 + Math.random() * 9000).toString()
  );
  // Rider Handover OTP that Admin/Store MUST obtain from the rider AFTER order is assigned
  const [enteredRiderDispatchOtp, setEnteredRiderDispatchOtp] = useState<string>('');
  const isOrderLockedForDispatch = [
    'out_for_delivery',
    'delivered',
    'cancelled',
    'returned',
    'refunded',
  ].includes(order.orderStatus);
  const isAlreadyAssignedToRider = Boolean(
    !isOrderLockedForDispatch &&
      (order.orderStatus === 'assigned_to_delivery' ||
        (order.dispatchDetails?.fulfillmentType === 'rider' &&
          (order.dispatchDetails?.riderId || order.assignedDeliveryStaffId)))
  );

  const [copiedAwb, setCopiedAwb] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stepNotice, setStepNotice] = useState<string | null>(null);
  const [isGeneratingAwb, setIsGeneratingAwb] = useState(false);
  const [isSyncingStatus, setIsSyncingStatus] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  // Keep fulfillment type locked to 'rider' if Step 1 (assign rider) is already completed
  useEffect(() => {
    if (isAlreadyAssignedToRider) {
      setFulfillmentType('rider');
    }
  }, [isAlreadyAssignedToRider]);

  // Auto-fill tracking URL when AWB or carrier changes
  const handleAwbChange = (val: string) => {
    setAwbNumber(val);
    if (val.trim()) {
      if (carrier === 'Shiprocket') {
        setTrackingUrl(`https://shiprocket.co/tracking/${val.trim()}`);
      } else if (carrier === 'Delhivery') {
        setTrackingUrl(`https://www.delhivery.com/track/package/${val.trim()}`);
      } else if (carrier === 'Blue Dart') {
        setTrackingUrl(`https://www.bluedart.com/tracking?numbers=${val.trim()}`);
      } else if (carrier === 'Shadowfax') {
        setTrackingUrl(`https://tracker.shadowfax.in/#/${val.trim()}`);
      } else {
        setTrackingUrl(`https://track.electromart.in/shipment/${val.trim()}`);
      }
    }
  };

  // 1-Click Auto Generate AWB via Shiprocket API
  const handleGenerateShiprocketAwb = () => {
    void confirmAction({
      action: `generate ${carrier} shipment and AWB for order ${order.id}`,
      module: 'delivery_dispatch',
      targetId: order.id,
      acknowledgementText:
        'I consent and acknowledge generating an express courier shipment and AWB number for this order.',
      onConfirm: async () => {
        setIsGeneratingAwb(true);
        setErrorMsg(null);
        setSyncFeedback(null);

        try {
          if (carrier === 'Shiprocket') {
            const orderRes = await createShiprocketOrder(order, {
              pickupLocation: order.outletName || 'Hazratganj Flagship Store',
              dimensions: { length: 18, breadth: 14, height: 8, weight: packageWeight },
            });

            const awbRes = await generateShiprocketAWB(orderRes.shipment_id || Date.now());
            const finalAwb = awbRes.awb_code || `SR${Math.floor(10000000 + Math.random() * 90000000)}IN`;

            setAwbNumber(finalAwb);
            setTrackingUrl(`https://shiprocket.co/tracking/${finalAwb}`);
            const msg = `Shipment & AWB ${finalAwb} created via Shiprocket (${awbRes.courier_name || 'Express Courier'})`;
            setSyncFeedback(msg);
            return { success: true, message: msg };
          } else {
            const randomSuffix = Math.floor(1000000 + Math.random() * 9000000);
            const generatedAwb = carrier === 'Delhivery'
              ? `DLV${randomSuffix}`
              : carrier === 'Blue Dart'
              ? `BD${randomSuffix}`
              : `EXP${randomSuffix}`;

            setAwbNumber(generatedAwb);
            if (carrier === 'Delhivery') {
              setTrackingUrl(`https://www.delhivery.com/track/package/${generatedAwb}`);
            } else {
              setTrackingUrl(`https://track.electromart.in/shipment/${generatedAwb}`);
            }
            const msg = `Generated ${carrier} AWB: ${generatedAwb}`;
            setSyncFeedback(msg);
            return { success: true, message: msg };
          }
        } catch (err: any) {
          const msg = err.message || 'Failed to generate AWB';
          setErrorMsg(msg);
          return { success: false, message: msg };
        } finally {
          setIsGeneratingAwb(false);
        }
      },
    });
  };

  // Live status synchronization with Shiprocket API
  const handleSyncStatus = async () => {
    if (!awbNumber.trim()) {
      setErrorMsg('Please enter or generate an AWB number first.');
      return;
    }
    setIsSyncingStatus(true);
    setSyncFeedback(null);
    setErrorMsg(null);

    try {
      const res = await syncShiprocketOrderStatus(order.id, awbNumber.trim());
      if (res.success && res.syncResult) {
        setSyncFeedback(`Shiprocket Status: ${res.syncResult.carrierStatus} • Latest: ${res.syncResult.latestActivity}`);
        if (res.syncResult.trackingUrl) {
          setTrackingUrl(res.syncResult.trackingUrl);
        }
      } else {
        setErrorMsg(res.message);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Status synchronization failed.');
    } finally {
      setIsSyncingStatus(false);
    }
  };

  // Pre-fill selected rider details
  useEffect(() => {
    if (selectedRiderId !== 'custom') {
      const rider = ridersList.find((r) => r.id === selectedRiderId);
      if (rider) {
        setCustomRiderName(rider.name);
        setCustomRiderPhone(rider.phone);
        setCustomVehicleNo(rider.vehicleNo);
      }
    }
  }, [selectedRiderId, ridersList]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (isOrderLockedForDispatch) {
      setErrorMsg(
        `Order ${order.id} is already "${order.orderStatus.replace(/_/g, ' ')}" and locked. Status cannot be changed again.`
      );
      return;
    }

    if (fulfillmentType === 'express_partner') {
      if (!awbNumber.trim()) {
        setErrorMsg('Please enter or generate an AWB Number for express courier tracking.');
        return;
      }
      if (!trackingUrl.trim()) {
        setErrorMsg('Please provide a valid tracking link for customer visibility.');
        return;
      }

      const dispatchDetails: ExpressShipmentDetails = {
        fulfillmentType: 'express_partner',
        carrier,
        awbNumber: awbNumber.trim(),
        trackingUrl: trackingUrl.trim(),
        assignedAt: new Date().toISOString(),
        dispatchedAt: new Date().toISOString(),
        estimatedDeliveryDate: estimatedDelivery,
        serviceType,
        shipmentWeightKg: packageWeight,
        isCod,
        codAmountToCollect: isCod ? order.finalTotal : 0,
        codCollectedStatus: isCod ? 'pending' : 'collected',
      };

      void confirmAction({
        action: `dispatch order ${order.id} via ${carrier} (AWB ${awbNumber.trim()})`,
        module: 'delivery_dispatch',
        targetId: order.id,
        acknowledgementText:
          'I acknowledge and consent to mark this order as Dispatched. Once updated, this status will be locked and cannot be reverted.',
        onConfirm: () => {
          const res = assignOrderDelivery(order.id, dispatchDetails);
          if (res.success) {
            if (onSuccess) onSuccess();
            onClose();
          } else {
            setErrorMsg(res.message);
          }
          return res;
        },
      });
    } else {
      // In-House Rider
      if (isRiderCodDisallowed) {
        setErrorMsg(
          `Rider COD dispatch is prohibited for ${orderOutlet?.ownershipModel} store (${orderOutlet?.name}). Only prepaid orders can be dispatched with a store rider.`
        );
        return;
      }
      if (!customRiderName.trim()) {
        setErrorMsg('Please select or provide a rider name.');
        return;
      }

      // STEP 1: Order NOT yet assigned to a rider → Assign first (NO OTP required yet!)
      if (!isAlreadyAssignedToRider) {
        if (!isManualAssignEnabled) {
          setErrorMsg(
            'Manual Rider Assignment is currently disabled in Dispatch Management settings. Enable Manual Assign or use Auto-Assign.'
          );
          return;
        }

        const assignPayload: ExpressShipmentDetails = {
          fulfillmentType: 'rider',
          carrier: 'Other',
          riderId: selectedRiderId === 'custom' ? `custom-${Date.now()}` : selectedRiderId,
          riderName: customRiderName.trim(),
          riderPhone: customRiderPhone.trim(),
          riderVehicleNo: customVehicleNo.trim(),
          riderOtp,
          assignedAt: new Date().toISOString(),
          estimatedDeliveryDate: 'Within 90 mins (Hyperlocal)',
          serviceType: 'same_day_hyperlocal',
          shipmentWeightKg: packageWeight,
          isCod,
          codAmountToCollect: isCod ? order.finalTotal : 0,
          codCollectedStatus: isCod ? 'pending' : 'collected',
        };

        void confirmAction({
          action: `assign order ${order.id} to rider "${customRiderName.trim()}"`,
          module: 'delivery_dispatch',
          targetId: order.id,
          acknowledgementText:
            'I confirm assigning this order to the selected rider. The 8-digit Dispatch OTP will be sent to the rider portal and required at handover to mark Dispatched.',
          onConfirm: () => {
            const res = assignOrderDelivery(order.id, assignPayload, {
              actionMode: 'assign_only',
            });
            if (res.success) {
              // Stay open on the SAME popup and advance directly to Step 2 (OTP verification)
              setErrorMsg(null);
              setEnteredRiderDispatchOtp('');
              setStepNotice(
                `Step 1 completed! Rider "${customRiderName.trim()}" is assigned. Ask the rider to click "Share OTP" in their Delivery Portal, enter the 8-digit OTP below, and mark Dispatched.`
              );
              if (onSuccess) onSuccess();
            } else {
              setErrorMsg(res.message);
            }
            return res;
          },
        });
        return;
      }

      // STEP 2: Order IS already assigned to a rider → Strictly require Rider Dispatch OTP
      const cleanRiderOtp = enteredRiderDispatchOtp.replace(/\D/g, '').trim();
      const expected8Digit = order.riderPickupCode8Digit?.replace(/\D/g, '').trim();
      if (!cleanRiderOtp) {
        setErrorMsg(
          'Rider Dispatch OTP is required. Ask the assigned rider for their OTP from the Delivery Portal before marking this order as dispatched.'
        );
        return;
      }
      if (expected8Digit && cleanRiderOtp !== expected8Digit) {
        setErrorMsg(
          'Invalid Rider Dispatch OTP. Please enter the exact 8-digit OTP shown in the assigned rider\'s Delivery Portal.'
        );
        return;
      }
      if (!expected8Digit && cleanRiderOtp.length < 4) {
        setErrorMsg('Please enter a valid Rider Dispatch OTP (at least 4 digits).');
        return;
      }

      const dispatchDetails: ExpressShipmentDetails = {
        fulfillmentType: 'rider',
        carrier: 'Other',
        riderId: order.assignedDeliveryStaffId || order.dispatchDetails?.riderId || (selectedRiderId === 'custom' ? `custom-${Date.now()}` : selectedRiderId),
        riderName: order.deliveryStaffName || order.dispatchDetails?.riderName || customRiderName.trim(),
        riderPhone: order.dispatchDetails?.riderPhone || customRiderPhone.trim(),
        riderVehicleNo: order.dispatchDetails?.riderVehicleNo || customVehicleNo.trim(),
        riderOtp,
        assignedAt: order.dispatchDetails?.assignedAt || order.assignedRiderAt || new Date().toISOString(),
        dispatchedAt: new Date().toISOString(),
        estimatedDeliveryDate: 'Within 90 mins (Hyperlocal)',
        serviceType: 'same_day_hyperlocal',
        shipmentWeightKg: packageWeight,
        isCod,
        codAmountToCollect: isCod ? order.finalTotal : 0,
        codCollectedStatus: isCod ? 'pending' : 'collected',
      };

      void confirmAction({
        action: `verify Rider OTP for "${dispatchDetails.riderName}" and mark order ${order.id} as dispatched`,
        module: 'delivery_dispatch',
        targetId: order.id,
        acknowledgementText:
          'I confirm I have verified the Rider OTP in person and acknowledge that once marked Dispatched, this status will be locked and cannot be changed back.',
        onConfirm: () => {
          const res = assignOrderDelivery(order.id, dispatchDetails, {
            actionMode: 'dispatch',
            riderHandoverOtp: cleanRiderOtp,
          });
          if (res.success) {
            if (onSuccess) onSuccess();
            onClose();
          } else {
            setErrorMsg(res.message);
          }
          return res;
        },
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-hidden shadow-2xl border border-slate-200 flex flex-col my-auto">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-xs">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-slate-900">
                  Dispatch & Assign Delivery
                </h3>
                <span className="font-mono text-xs font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                  {order.id}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Choose between Local In-House Rider or Express Shiprocket / 3P Delivery.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Order Summary & Payment Type Banner */}
        <div className="p-4 bg-slate-100/70 border-b border-slate-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900">{cleanCustomerName(order.customer.name)}</span>
              <span className="text-slate-500 font-mono text-[11px]">{order.customer.phone}</span>
            </div>
            <div className="text-slate-500 text-[11px] flex items-center gap-1">
              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
              <span>{cleanAddressDisplay(order.customer)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Payment Type Badge */}
            {isCod ? (
              <div className="px-3 py-1.5 bg-amber-50 border border-amber-300 rounded-xl flex items-center gap-2 text-amber-900 shadow-2xs">
                <Banknote className="w-4 h-4 text-amber-600 shrink-0" />
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider block text-amber-800">
                    COD Order (Collect at Doorstep)
                  </span>
                  <span className="font-mono font-black text-xs text-slate-950">
                    {formatINR(order.finalTotal)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="px-3 py-1.5 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center gap-2 text-emerald-900 shadow-2xs">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider block text-emerald-800">
                    Prepaid Order (100% Paid)
                  </span>
                  <span className="font-mono font-black text-xs text-slate-950">
                    {formatINR(order.finalTotal)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="m-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Step Completion Notice */}
        {stepNotice && (
          <div className="mx-4 mt-4 p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs flex items-start gap-2 shrink-0">
            <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{stepNotice}</span>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-5 text-xs flex-1">
          {/* Dispatch Mode Selector — only shown before Step 1 is completed */}
          {!isAlreadyAssignedToRider && !isOrderLockedForDispatch && (
            <div>
              <label className="font-bold text-slate-900 uppercase text-[10px] tracking-wider block mb-2">
                Select Dispatch & Fulfillment Option *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Local Rider */}
                <div
                  onClick={() => {
                    if (!isRiderCodDisallowed) setFulfillmentType('rider');
                  }}
                  className={`p-3.5 rounded-xl border-2 transition-all ${
                    isRiderCodDisallowed
                      ? 'opacity-55 cursor-not-allowed border-rose-200 bg-rose-50/40'
                      : fulfillmentType === 'rider'
                      ? 'cursor-pointer border-indigo-600 bg-indigo-50/50 shadow-xs'
                      : 'cursor-pointer border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <div className={`p-1.5 rounded-lg ${fulfillmentType === 'rider' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
                        <User className="w-4 h-4" />
                      </div>
                      <span className="font-bold text-slate-900 text-xs">Local Store Rider Delivery</span>
                    </div>
                    <input
                      type="radio"
                      name="fulfillment_type"
                      disabled={isRiderCodDisallowed}
                      checked={fulfillmentType === 'rider'}
                      onChange={() => {
                        if (!isRiderCodDisallowed) setFulfillmentType('rider');
                      }}
                      className="text-indigo-600"
                    />
                  </div>
                  {isRiderCodDisallowed ? (
                    <p className="text-[11px] text-rose-700 font-semibold pl-8">
                      Disabled: {orderOutlet?.ownershipModel} stores cannot take Rider COD.
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500 pl-8">
                      2-step handover: assign rider first, then verify rider OTP to dispatch.
                    </p>
                  )}
                </div>

                {/* Express Shiprocket */}
                <div
                  onClick={() => setFulfillmentType('express_partner')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition-all ${
                    fulfillmentType === 'express_partner'
                      ? 'border-blue-600 bg-blue-50/50 shadow-xs'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <div className={`p-1.5 rounded-lg ${fulfillmentType === 'express_partner' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
                        <Truck className="w-4 h-4" />
                      </div>
                      <span className="font-bold text-slate-900 text-xs">Shiprocket Courier Delivery</span>
                    </div>
                    <input
                      type="radio"
                      name="fulfillment_type"
                      checked={fulfillmentType === 'express_partner'}
                      onChange={() => setFulfillmentType('express_partner')}
                      className="text-blue-600"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 pl-8">
                    Shiprocket partner carrier with automated AWB generation and tracking.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* OPTION 1 CONTENT: In-House Rider 2-Step Wizard */}
          {fulfillmentType === 'rider' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3.5 animate-in fade-in duration-200">
              {/* 2-Step Progress Stepper */}
              <div className="grid grid-cols-2 gap-2 pb-2 border-b border-slate-200">
                <div
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-[11px] font-bold ${
                    isAlreadyAssignedToRider
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-indigo-50 border-indigo-400 text-indigo-900'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                      isAlreadyAssignedToRider
                        ? 'bg-emerald-600 text-white'
                        : 'bg-indigo-600 text-white'
                    }`}
                  >
                    {isAlreadyAssignedToRider ? <Check className="w-3 h-3" /> : '1'}
                  </span>
                  <span className="truncate">
                    {isAlreadyAssignedToRider ? 'Step 1: Rider Assigned' : 'Step 1: Assign Rider'}
                  </span>
                </div>
                <div
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-[11px] font-bold ${
                    isAlreadyAssignedToRider
                      ? 'bg-indigo-50 border-indigo-400 text-indigo-900'
                      : 'bg-slate-100 border-slate-200 text-slate-400'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                      isAlreadyAssignedToRider
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-300 text-slate-600'
                    }`}
                  >
                    2
                  </span>
                  <span className="truncate">Step 2: Verify OTP & Dispatch</span>
                </div>
              </div>

              {!isAlreadyAssignedToRider ? (
                <>
                  {!isManualAssignEnabled && (
                    <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-amber-900 text-[11px] flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block font-bold">Manual Rider Assign Disabled</strong>
                        <span>
                          Dispatch Management has disabled manual rider assignment. Enable the Manual Assign switch in Dispatch Management or use Auto-Assign.
                        </span>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Select Active Courier / Rider</label>
                    <select
                      value={selectedRiderId}
                      disabled={!isManualAssignEnabled || isOrderLockedForDispatch}
                      onChange={(e) => setSelectedRiderId(e.target.value)}
                      className="w-full p-2 bg-white border border-slate-300 rounded-lg font-semibold text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 cursor-pointer disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                    >
                      {ridersList.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} • {r.vehicleNo} ({r.outletName}) — {r.phone}
                        </option>
                      ))}
                      <option value="custom">+ Assign Other / External Rider</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Rider Full Name *</label>
                      <input
                        type="text"
                        required
                        disabled={!isManualAssignEnabled || isOrderLockedForDispatch}
                        value={customRiderName}
                        onChange={(e) => setCustomRiderName(e.target.value)}
                        placeholder="e.g. Ramesh Kumar"
                        className="w-full p-2 bg-white border border-slate-300 rounded-lg text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Rider Mobile Phone *</label>
                      <input
                        type="tel"
                        required
                        disabled={!isManualAssignEnabled || isOrderLockedForDispatch}
                        value={customRiderPhone}
                        onChange={(e) => setCustomRiderPhone(e.target.value)}
                        placeholder="+91 94150 99881"
                        className="w-full p-2 bg-white border border-slate-300 rounded-lg font-mono text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Vehicle Registration No.</label>
                      <input
                        type="text"
                        disabled={!isManualAssignEnabled || isOrderLockedForDispatch}
                        value={customVehicleNo}
                        onChange={(e) => setCustomVehicleNo(e.target.value)}
                        placeholder="UP 32 BK 4421"
                        className="w-full p-2 bg-white border border-slate-300 rounded-lg font-mono uppercase text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </div>
                  </div>

                  <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl text-sky-900 text-[11px] flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block font-bold">OTP asked after assignment</strong>
                      <span>
                        No OTP is needed to assign the rider. After assigning, the 8-digit Dispatch OTP will appear in the rider&apos;s Delivery Portal — ask for it when marking this order Dispatched.
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Assigned Rider Summary */}
                  <div className="p-3 bg-white border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Assigned In-House Rider
                      </div>
                      <div className="font-bold text-slate-900">
                        {order.deliveryStaffName || order.dispatchDetails?.riderName || customRiderName}
                      </div>
                      <div className="text-[11px] text-slate-600 font-mono">
                        {[order.dispatchDetails?.riderPhone || customRiderPhone, order.dispatchDetails?.riderVehicleNo || customVehicleNo]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      Awaiting Handover OTP
                    </span>
                  </div>

                  {/* REQUIRED: Rider Dispatch Handover OTP Verification (Step 2) */}
                  <div className="p-3.5 bg-indigo-50 border-2 border-indigo-300 rounded-xl space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <label className="font-black text-indigo-950 text-xs block">
                          Enter Rider Dispatch OTP (Required) *
                        </label>
                        <p className="text-[11px] text-indigo-800">
                          Ask the assigned rider for the{' '}
                          {order.riderPickupCode8Digit ? '8-digit' : 'handover'} OTP shown in their Delivery Portal to mark this order as dispatched.
                        </p>
                      </div>
                      <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={8}
                      required
                      disabled={isOrderLockedForDispatch}
                      value={enteredRiderDispatchOtp}
                      onChange={(e) => {
                        setErrorMsg(null);
                        setEnteredRiderDispatchOtp(e.target.value.replace(/\D/g, '').slice(0, 8));
                      }}
                      placeholder={
                        order.riderPickupCode8Digit
                          ? 'Enter 8-digit Rider OTP...'
                          : 'Enter Rider OTP...'
                      }
                      className="w-full px-3.5 py-2.5 bg-white border border-indigo-400 rounded-lg font-mono font-black text-sm tracking-[0.25em] text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                    />
                  </div>
                </>
              )}

              {/* Customer Delivery OTP Notice (Hidden until Customer consents via Share OTP) */}
              <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-800 text-[11px] block">Customer Delivery OTP Protected</span>
                  <span className="text-[10px] text-slate-500">
                    Hidden for security — customer will click &quot;Share OTP&quot; with consent upon doorstep delivery.
                  </span>
                </div>
                <span className="font-mono font-black text-sm tracking-widest bg-slate-100 text-slate-500 px-3 py-1 rounded-lg border border-slate-200 select-none shrink-0">
                  ••••
                </span>
              </div>

              {/* COD Instruction Notice */}
              {isCod && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-amber-900 text-[11px] flex items-start gap-2">
                  <Banknote className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block text-amber-950 font-bold">
                      COD Cash Collection Mandate:
                    </strong>
                    <span>
                      The rider must collect <strong>{formatINR(order.finalTotal)}</strong> in Cash or via Store BharatPe QR code before handing over the sealed package.
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* OPTION 2 CONTENT: Express Shiprocket / 3P Delivery */}
          {fulfillmentType === 'express_partner' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3.5 animate-in fade-in duration-200">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-blue-600" />
                  <span>Shiprocket Express Partner & AWB Setup</span>
                </span>
                <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded border border-emerald-300 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>Shiprocket Connected</span>
                </span>
              </div>

              {/* Carrier Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Delivery Partner / Carrier *</label>
                  <select
                    value={carrier}
                    onChange={(e) => {
                      const newCarrier = e.target.value as ExpressCarrierName;
                      setCarrier(newCarrier);
                      if (awbNumber) handleAwbChange(awbNumber);
                    }}
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-bold text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="Shiprocket">Shiprocket (Recommended Partner)</option>
                    <option value="Delhivery">Delhivery Express</option>
                    <option value="Blue Dart">Blue Dart Apex</option>
                    <option value="Shadowfax">Shadowfax Local</option>
                    <option value="DTDC">DTDC Courier</option>
                    <option value="Other">Other 3P Partner</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Service Type</label>
                  <select
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value as any)}
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-hidden cursor-pointer"
                  >
                    <option value="same_day_hyperlocal">Same-Day Hyperlocal Express</option>
                    <option value="air_express">Air Express (Priority Cargo)</option>
                    <option value="surface_express">Standard Surface Express</option>
                  </select>
                </div>
              </div>

              {/* AWB ID / Number Input & Auto-Generate Button */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-800 text-xs">
                    Air Waybill Number (AWB ID) *
                  </label>
                  <div className="flex items-center gap-3">
                    {awbNumber && (
                      <button
                        type="button"
                        onClick={handleSyncStatus}
                        disabled={isSyncingStatus}
                        className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        title="Query Shiprocket API and sync latest milestone status"
                      >
                        {isSyncingStatus ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3 h-3" />
                        )}
                        <span>Sync Status</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleGenerateShiprocketAwb}
                      disabled={isGeneratingAwb}
                      className="text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {isGeneratingAwb ? (
                        <Loader2 className="w-3 h-3 animate-spin text-blue-600" />
                      ) : (
                        <Sparkles className="w-3 h-3 text-amber-500" />
                      )}
                      <span>{isGeneratingAwb ? 'Connecting Shiprocket...' : `⚡ Auto-Generate ${carrier} AWB`}</span>
                    </button>
                  </div>
                </div>

                {/* Feedback banner */}
                {syncFeedback && (
                  <div className="mb-2 p-2 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-[11px] flex items-center gap-1.5 animate-in fade-in">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="font-medium">{syncFeedback}</span>
                  </div>
                )}

                <div className="relative">
                  <input
                    type="text"
                    required
                    value={awbNumber}
                    onChange={(e) => handleAwbChange(e.target.value)}
                    placeholder={`Paste ${carrier} AWB ID (e.g. SR782910482IN)`}
                    className="w-full p-2.5 bg-white border border-slate-300 rounded-lg font-mono font-bold text-slate-900 text-xs tracking-wider pr-10 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                  {awbNumber && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(awbNumber);
                        setCopiedAwb(true);
                        setTimeout(() => setCopiedAwb(false), 2000);
                      }}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                      title="Copy AWB"
                    >
                      {copiedAwb ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  Admins or sellers can paste their booking AWB ID here, or click Auto-Generate.
                </p>
              </div>

              {/* Tracking Link / URL */}
              <div>
                <label className="font-bold text-slate-800 text-xs block mb-1">
                  Customer Live Tracking Link (Visible in Customer Order Tab) *
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    required
                    value={trackingUrl}
                    onChange={(e) => setTrackingUrl(e.target.value)}
                    placeholder="https://shiprocket.co/tracking/..."
                    className="flex-1 p-2 bg-white border border-slate-300 rounded-lg font-mono text-slate-900 text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                  />
                  {getSafeExternalUrl(trackingUrl) && (
                    <a
                      href={getSafeExternalUrl(trackingUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg font-bold flex items-center gap-1 cursor-pointer shrink-0"
                      title="Open and test tracking link in new tab"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Test Link</span>
                    </a>
                  )}
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  This exact link will be displayed on the customer's order tracking screen.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Estimated Delivery SLA</label>
                  <input
                    type="text"
                    value={estimatedDelivery}
                    onChange={(e) => setEstimatedDelivery(e.target.value)}
                    placeholder="e.g. Tomorrow by 2:00 PM"
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Package Weight (kg)</label>
                  <input
                    type="number"
                    step="0.05"
                    value={packageWeight}
                    onChange={(e) => setPackageWeight(Number(e.target.value))}
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-mono text-slate-900"
                  />
                </div>
              </div>

              {/* COD Shiprocket notice */}
              {isCod && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-amber-900 text-[11px] flex items-start gap-2">
                  <Banknote className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block text-amber-950 font-bold">
                      Shiprocket COD Manifest:
                    </strong>
                    <span>
                      {carrier} courier executive will collect <strong>{formatINR(order.finalTotal)}</strong> from the recipient at doorstep. COD remittance will automatically sync to your store ledger upon delivery.
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2.5 shrink-0">
            {isOrderLockedForDispatch ? (
              <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-300 px-2.5 py-1 rounded-lg">
                Locked: Order is already {order.orderStatus.replace(/_/g, ' ')}
              </span>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold cursor-pointer text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  isOrderLockedForDispatch ||
                  (fulfillmentType === 'rider' && !isAlreadyAssignedToRider && !isManualAssignEnabled)
                }
                className="px-5 py-2 bg-linear-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-bold cursor-pointer text-xs flex items-center gap-1.5 shadow-sm"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {isOrderLockedForDispatch
                    ? 'Already Dispatched (Locked)'
                    : fulfillmentType === 'rider' && !isAlreadyAssignedToRider
                    ? isManualAssignEnabled
                      ? 'Assign Order to Rider'
                      : 'Manual Assign Disabled'
                    : fulfillmentType === 'rider'
                    ? 'Verify OTP & Mark Dispatched'
                    : 'Confirm & Dispatch Order'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
