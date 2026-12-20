import React, { useEffect, useState } from 'react';
import { useStore } from '../../../context/StoreContext';
import { POS_ROLE_LABELS, PosStaffRole } from '../../../types/pos';
import { generateQrDataUrl } from '../../../utils/qrcode';
import { formatINR } from '../../../utils/currency';
import {
  Users,
  QrCode,
  Download,
  Trash2,
  UserPlus,
  ExternalLink,
  CalendarClock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

interface POSStaffAndQrPanelProps {
  outletId: string;
  outletName: string;
  outletAddress?: string;
  mode: 'staff' | 'pickup_qr';
  onOpenPickupStorefront?: () => void;
}

export const POSStaffAndQrPanel: React.FC<POSStaffAndQrPanelProps> = ({
  outletId,
  outletName,
  outletAddress,
  mode,
  onOpenPickupStorefront,
}) => {
  const {
    posStaffMembers,
    addPosStaffMember,
    updatePosStaffRole,
    removePosStaffMember,
    orders,
  } = useStore();

  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffRole, setStaffRole] = useState<PosStaffRole>('biller');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const pickupUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?pickupStore=${encodeURIComponent(outletId)}`
      : `https://www.jemart.co.in/?pickupStore=${encodeURIComponent(outletId)}`;

  useEffect(() => {
    if (mode !== 'pickup_qr') return;
    let cancelled = false;
    void generateQrDataUrl(pickupUrl, { width: 320, margin: 2 }).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [mode, pickupUrl]);

  const storeStaff = posStaffMembers.filter((m) => !m.outletId || m.outletId === outletId);
  const pickupOrders = orders.filter(
    (o) =>
      o.deliveryType === 'store_pickup' &&
      (!o.outletId || o.outletId === outletId)
  );

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = addPosStaffMember({
      name: staffName,
      phone: staffPhone,
      role: staffRole,
      outletId,
    });
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) {
      setStaffName('');
      setStaffPhone('');
      setStaffRole('biller');
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `pickup-qr-${outletId}.png`;
    link.click();
  };

  if (mode === 'staff') {
    return (
      <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-2xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-600" />
              POS Staff Roles — {outletName}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Define team members as <strong>Biller</strong>, <strong>Product Lister</strong>, or <strong>Store Manager</strong>.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3">
              <div className="font-black text-blue-900">Biller</div>
              <p className="text-[11px] text-blue-800 mt-0.5">
                Counter billing, EAN scan, loose weight billing, receipts &amp; cash shift.
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
              <div className="font-black text-emerald-900">Product Lister</div>
              <p className="text-[11px] text-emerald-800 mt-0.5">
                Quick EAN product listing &amp; loose weight item listing (hidden from storefront).
              </p>
            </div>
            <div className="rounded-xl border border-slate-300 bg-slate-50 p-3">
              <div className="font-black text-slate-900">Store Manager</div>
              <p className="text-[11px] text-slate-700 mt-0.5">
                Full access: billing, product listing, staff roles, Store Pickup QR &amp; scheduled orders.
              </p>
            </div>
          </div>

          <form onSubmit={handleAddStaff} className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
            <input
              type="text"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Staff name"
              className="min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
            <input
              type="tel"
              value={staffPhone}
              onChange={(e) => setStaffPhone(e.target.value)}
              placeholder="10-digit mobile"
              className="min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
            <select
              value={staffRole}
              onChange={(e) => setStaffRole(e.target.value as PosStaffRole)}
              className="min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="biller">Biller</option>
              <option value="product_lister">Product Lister</option>
              <option value="store_manager">Store Manager</option>
            </select>
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Add Staff
            </button>
          </form>

          {feedback && (
            <div
              className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {storeStaff.map((member) => (
              <div
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3 bg-white"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">{member.name}</div>
                  <div className="text-xs font-mono text-slate-500">{member.phone}</div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={member.role}
                    onChange={(e) => updatePosStaffRole(member.id, e.target.value as PosStaffRole)}
                    className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-bold text-slate-800"
                    aria-label={`Role for ${member.name}`}
                  >
                    {(Object.keys(POS_ROLE_LABELS) as PosStaffRole[]).map((roleKey) => (
                      <option key={roleKey} value={roleKey}>
                        {POS_ROLE_LABELS[roleKey]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => removePosStaffMember(member.id)}
                    className="min-h-[38px] min-w-[38px] rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                    title="Remove staff"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col items-center text-center space-y-3">
          <div className="flex items-center gap-2 text-slate-900 font-black text-base">
            <QrCode className="w-5 h-5 text-emerald-600" />
            Store Pickup QR Code
          </div>
          <p className="text-xs text-slate-500">
            Print and place this QR at <strong>{outletName}</strong>. Customers scan it to view live inventory and schedule pickup.
          </p>
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR code for ${outletName}`}
              className="w-56 h-56 rounded-2xl border border-slate-200 p-2 bg-white"
            />
          ) : (
            <div className="w-56 h-56 rounded-2xl bg-slate-100 flex items-center justify-center text-xs text-slate-500">
              Generating QR...
            </div>
          )}
          <div className="text-[11px] text-slate-600">{outletAddress}</div>
          <div className="text-[10px] font-mono text-slate-400 break-all px-2">{pickupUrl}</div>
          <div className="flex flex-wrap justify-center gap-2 w-full">
            <button
              type="button"
              onClick={handleDownloadQr}
              className="min-h-[40px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download QR PNG
            </button>
            {onOpenPickupStorefront && (
              <button
                type="button"
                onClick={onOpenPickupStorefront}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Pickup Store
              </button>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
          <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-blue-600" />
            Scheduled Pickup Orders ({pickupOrders.length})
          </h3>
          {pickupOrders.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
              No scheduled Store Pickup orders yet.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {pickupOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-black text-slate-900">{ord.id}</span>
                    <span className="text-xs font-black text-emerald-700">
                      {formatINR(ord.finalTotal)}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-700">
                    {ord.customer.name} • {ord.customer.phone}
                  </div>
                  <div className="text-[11px] text-slate-600 flex flex-wrap gap-2">
                    {ord.pickupDate && <span>Date: <strong>{ord.pickupDate}</strong></span>}
                    {ord.pickupSlotLabel && <span>Slot: <strong>{ord.pickupSlotLabel}</strong></span>}
                  </div>
                  {ord.customerPickupCode8Digit && (
                    <div className="text-[11px] font-mono font-black text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-2 py-1 inline-block">
                      Pickup Code: {ord.customerPickupCode8Digit}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
