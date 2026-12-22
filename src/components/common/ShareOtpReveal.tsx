import React, { useState } from 'react';
import { ShieldCheck, EyeOff, KeyRound } from 'lucide-react';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';

interface ShareOtpRevealProps {
  otp: string;
  orderId: string;
  role: 'rider' | 'customer';
  otpType?: 'dispatch_handover' | 'delivery_handover' | 'store_pickup';
  label?: string;
  description?: string;
  module?: string;
  variant?: 'default' | 'compact' | 'hero';
  onRevealed?: () => void;
}

export const ShareOtpReveal: React.FC<ShareOtpRevealProps> = ({
  otp,
  orderId,
  role,
  otpType = role === 'rider' ? 'dispatch_handover' : 'delivery_handover',
  label,
  description,
  module = role === 'rider' ? 'delivery_dispatch' : 'customer_otp_share',
  variant = 'default',
  onRevealed,
}) => {
  const { confirmAction } = useActionConfirmation();
  const [isRevealed, setIsRevealed] = useState(false);

  const cleanOtp = String(otp || '').trim();
  if (!cleanOtp) return null;

  const maskedOtp = '•'.repeat(Math.max(4, cleanOtp.length));

  const defaultLabel =
    otpType === 'dispatch_handover'
      ? '8-Digit Rider Dispatch OTP'
      : otpType === 'store_pickup'
      ? '8-Digit Store Pickup OTP'
      : 'Customer Delivery OTP';

  const defaultAcknowledgement =
    otpType === 'dispatch_handover'
      ? `I consent and acknowledge that I am physically present at the store counter to receive order ${orderId}, and I am sharing this 8-digit handover OTP with the store team to mark the order Dispatched.`
      : otpType === 'store_pickup'
      ? `I consent and acknowledge that I am physically present at the store counter to collect order ${orderId}, and I am sharing this pickup OTP to complete handover.`
      : `I consent and acknowledge that I am physically receiving order ${orderId} right now and am sharing this delivery OTP to confirm final handover.`;

  const handleRequestShareOtp = () => {
    void confirmAction({
      action:
        role === 'rider'
          ? `reveal & share Rider Dispatch OTP for order ${orderId}`
          : `reveal & share ${otpType === 'store_pickup' ? 'Store Pickup OTP' : 'Delivery OTP'} for order ${orderId}`,
      module,
      targetId: orderId,
      acknowledgementText: defaultAcknowledgement,
      onConfirm: () => {
        setIsRevealed(true);
        onRevealed?.();
        return {
          success: true,
          message: 'OTP revealed. Share this code only in person.',
        };
      },
    });
  };

  if (variant === 'compact') {
    if (isRevealed) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-emerald-600 text-white font-mono text-xs font-black tracking-wider">
          <span>{cleanOtp}</span>
          <button
            type="button"
            onClick={() => setIsRevealed(false)}
            className="p-0.5 hover:bg-emerald-700 rounded cursor-pointer"
            title="Hide OTP"
          >
            <EyeOff className="w-3 h-3" />
          </button>
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={handleRequestShareOtp}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold cursor-pointer transition-colors"
      >
        <KeyRound className="w-3 h-3" />
        <span>Share OTP</span>
      </button>
    );
  }

  if (variant === 'hero') {
    return (
      <div className="space-y-3 text-center">
        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
          {label || defaultLabel}
        </span>

        {isRevealed ? (
          <div className="space-y-2.5">
            <div className="text-3xl font-black font-mono tracking-[0.2em] text-slate-900 bg-emerald-50 py-4 px-5 rounded-xl border-2 border-emerald-400 inline-block">
              {cleanOtp}
            </div>
            <div className="flex items-center justify-center gap-2">
              <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Consent recorded — share at counter
              </span>
              <button
                type="button"
                onClick={() => setIsRevealed(false)}
                className="text-[11px] font-bold text-slate-600 underline hover:text-slate-900 cursor-pointer"
              >
                Hide
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="text-2xl font-black font-mono tracking-[0.35em] text-slate-400 bg-slate-100 py-4 px-5 rounded-xl border border-dashed border-slate-300 inline-block select-none">
              {maskedOtp}
            </div>
            {description && (
              <p className="text-xs text-slate-500 max-w-xs mx-auto">{description}</p>
            )}
            <div>
              <button
                type="button"
                onClick={handleRequestShareOtp}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm cursor-pointer transition-colors"
              >
                <KeyRound className="w-4 h-4" />
                <span>Share OTP</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
      <div className="min-w-0">
        <span className="text-[10px] font-extrabold uppercase text-emerald-800 block">
          {label || defaultLabel}
        </span>
        <span className="text-[10px] text-slate-500 block">
          {isRevealed
            ? 'OTP unlocked after your consent. Share only in person.'
            : description || 'Tap Share OTP and confirm consent to reveal your OTP.'}
        </span>
      </div>
      {isRevealed ? (
        <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-center">
          <span className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-mono text-sm font-black tracking-widest">
            {cleanOtp}
          </span>
          <button
            type="button"
            onClick={() => setIsRevealed(false)}
            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 cursor-pointer"
            title="Hide OTP"
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleRequestShareOtp}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 self-start sm:self-center cursor-pointer transition-colors"
        >
          <KeyRound className="w-3.5 h-3.5" />
          <span>Share OTP</span>
        </button>
      )}
    </div>
  );
};
