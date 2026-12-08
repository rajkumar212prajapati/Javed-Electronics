import React, { useState } from 'react';
import { Order, ExpressCarrierName } from '../../types';
import { formatINR } from '../../utils/currency';
import {
  Truck,
  Package,
  ExternalLink,
  Copy,
  Check,
  X,
  Sparkles,
  MapPin,
  RefreshCw,
  Send,
  Building2,
  AlertCircle,
} from 'lucide-react';
import { cleanCustomerName } from '../../utils/cleaners';
import { getSafeExternalUrl } from '../../utils/safeUrl';

interface ExpressShipmentAwbModalProps {
  order: Order | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirmShipment: (params: {
    orderId: string;
    carrier: ExpressCarrierName;
    awbNumber: string;
    trackingUrl: string;
    packageWeightKg: number;
  }) => void;
  defaultCarrier?: ExpressCarrierName;
}

export const ExpressShipmentAwbModal: React.FC<ExpressShipmentAwbModalProps> = ({
  order,
  isOpen,
  onClose,
  onConfirmShipment,
  defaultCarrier = 'BlueDart',
}) => {
  const [carrier, setCarrier] = useState<ExpressCarrierName>(defaultCarrier);
  const [packageWeight, setPackageWeight] = useState<number>(0.75);
  const [awbNumber, setAwbNumber] = useState<string>(() => {
    return generateMockAwb(defaultCarrier);
  });
  const [trackingUrl, setTrackingUrl] = useState<string>(() => {
    return generateMockTrackingUrl(defaultCarrier, generateMockAwb(defaultCarrier));
  });
  const [copiedAwb, setCopiedAwb] = useState(false);

  React.useEffect(() => {
    if (order) {
      const generated = generateMockAwb(carrier);
      setAwbNumber(generated);
      setTrackingUrl(generateMockTrackingUrl(carrier, generated));
    }
  }, [order, carrier]);

  if (!isOpen || !order) return null;

  function generateMockAwb(c: ExpressCarrierName): string {
    const prefix =
      c === 'BlueDart'
        ? 'BD'
        : c === 'Delhivery'
        ? 'DLV'
        : c === 'DTDC'
        ? 'DT'
        : c === 'SpeedPost'
        ? 'SP'
        : 'SR';
    const rand = Math.floor(10000000 + Math.random() * 90000000);
    return `${prefix}${rand}IN`;
  }

  function generateMockTrackingUrl(c: ExpressCarrierName, awb: string): string {
    if (c === 'BlueDart') return `https://track.bluedart.com/b2c/track?awb=${awb}`;
    if (c === 'Delhivery') return `https://www.delhivery.com/track/package/${awb}`;
    if (c === 'DTDC') return `https://www.dtdc.in/tracking/shipment-tracking.asp?awb=${awb}`;
    if (c === 'SpeedPost') return `https://www.indiapost.gov.in/track?awb=${awb}`;
    return `https://app.shiprocket.in/tracking/${awb}`;
  }

  const handleCarrierChange = (newCarrier: ExpressCarrierName) => {
    setCarrier(newCarrier);
    const newAwb = generateMockAwb(newCarrier);
    setAwbNumber(newAwb);
    setTrackingUrl(generateMockTrackingUrl(newCarrier, newAwb));
  };

  const handleRegenerateAwb = () => {
    const newAwb = generateMockAwb(carrier);
    setAwbNumber(newAwb);
    setTrackingUrl(generateMockTrackingUrl(carrier, newAwb));
  };

  const handleDispatch = () => {
    onConfirmShipment({
      orderId: order.id,
      carrier,
      awbNumber,
      trackingUrl,
      packageWeightKg: packageWeight,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden flex flex-col my-auto animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white p-4 sm:p-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-300 shrink-0">
              <Truck className="w-5 h-5 text-blue-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-mono font-bold text-blue-300 bg-blue-950/80 px-2 py-0.5 rounded-full border border-blue-800">
                  {order.id}
                </span>
                <span className="text-xs font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 border border-emerald-400/30">
                  Packed ✓ • Create Express Shipment
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-black tracking-tight text-white mt-0.5 truncate">
                Generate AWB & Courier Dispatch
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-4 text-xs text-slate-700 max-h-[70vh] overflow-y-auto">
          {/* Order Details Mini-Card */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-start justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Destination Customer
              </span>
              <p className="font-extrabold text-slate-900 text-sm">
                {cleanCustomerName(order.customer.name)}
              </p>
              <p className="text-slate-600 text-xs">
                {order.customer.address}, {order.customer.city} - {order.customer.pincode}
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Order Value
              </span>
              <span className="font-mono font-black text-slate-900 text-base text-emerald-700">
                {formatINR(order.finalTotal)}
              </span>
              <span className="block text-[11px] text-slate-500 font-semibold">
                {order.paymentMethod === 'cod' ? 'COD to Collect' : 'Prepaid ✓'}
              </span>
            </div>
          </div>

          {/* Courier Partner Selection */}
          <div className="space-y-2">
            <label className="text-[11px] font-extrabold text-slate-800 uppercase tracking-wider block">
              Select 3P Express Courier Partner:
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  'BlueDart',
                  'Delhivery',
                  'Shiprocket',
                  'DTDC',
                  'SpeedPost',
                ] as ExpressCarrierName[]
              ).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleCarrierChange(c)}
                  className={`p-3 rounded-2xl border text-left font-bold transition cursor-pointer flex flex-col justify-between min-h-[64px] ${
                    carrier === c
                      ? 'bg-blue-50 border-blue-600 text-blue-900 ring-1 ring-blue-600 shadow-2xs'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-xs font-black">{c}</span>
                    {carrier === c && <Check className="w-3.5 h-3.5 text-blue-600" />}
                  </div>
                  <span className="text-[10px] text-slate-400 font-normal">
                    {c === 'BlueDart'
                      ? 'Air Express (Fastest)'
                      : c === 'Delhivery'
                      ? 'National Express'
                      : c === 'Shiprocket'
                      ? 'Multi-Carrier API'
                      : 'Standard Surface'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Package Weight & Dimensions */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">
                Dead Weight (kg):
              </label>
              <input
                type="number"
                step="0.05"
                min="0.1"
                value={packageWeight}
                onChange={(e) => setPackageWeight(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 font-bold"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">
                Box Type:
              </label>
              <input
                type="text"
                readOnly
                value="Carton Medium (Standard)"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50 text-slate-600 font-semibold"
              />
            </div>
          </div>

          {/* Generated AWB and Public Tracking Link */}
          <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span>Generated AWB Tracking Number:</span>
              </span>
              <button
                type="button"
                onClick={handleRegenerateAwb}
                className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 flex items-center gap-1 cursor-pointer"
                title="Regenerate AWB"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Regenerate</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={awbNumber}
                onChange={(e) => {
                  setAwbNumber(e.target.value);
                  setTrackingUrl(generateMockTrackingUrl(carrier, e.target.value));
                }}
                className="w-full px-3 py-2.5 bg-white border border-indigo-300 rounded-xl font-mono font-black text-sm text-indigo-950 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(awbNumber);
                  setCopiedAwb(true);
                  setTimeout(() => setCopiedAwb(false), 2000);
                }}
                className="p-2.5 bg-white border border-indigo-300 hover:bg-indigo-50 rounded-xl text-indigo-700 transition cursor-pointer shrink-0"
                title="Copy AWB Number"
              >
                {copiedAwb ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            <div className="pt-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                Customer Public Tracking Link (Visible in Customer Portal):
              </span>
              <div className="p-2.5 bg-white/90 border border-indigo-200 rounded-xl flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-slate-700 truncate">{trackingUrl}</span>
                {getSafeExternalUrl(trackingUrl) && (
                  <a
                    href={getSafeExternalUrl(trackingUrl)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Test Link</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200 p-4 sm:p-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDispatch}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-extrabold shadow-md transition cursor-pointer flex items-center gap-2"
          >
            <Send className="w-4 h-4" />
            <span>Generate AWB, Share Tracking & Dispatch</span>
          </button>
        </div>
      </div>
    </div>
  );
};
