import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { OperationalFormConsentGuard } from '../common/OperationalFormConsentGuard';
import { RiderRemittanceSubmission, Role } from '../../types';
import { formatINR } from '../../utils/currency';
import { PayoutsLedgerManager } from '../admin/PayoutsLedgerManager';
import { StorePayoutSettlementManager } from '../admin/StorePayoutSettlementManager';
import { GstTaxationManager } from '../admin/GstTaxationManager';
import {
  fetchPendingServerUpiIntents,
  verifyServerUpiIntent,
  ServerUpiIntentRecord,
} from '../../services/paymentService';
import {
  Landmark,
  QrCode,
  Banknote,
  CheckCircle2,
  XCircle,
  Bell,
  BellRing,
  Search,
  KeyRound,
  UserPlus,
  Users,
  ShieldCheck,
  Clock,
  LogOut,
  AlertTriangle,
  Receipt,
  Building2,
  Lock,
  Sparkles,
  Wallet,
  FileSpreadsheet,
  X,
  Phone,
  Check,
  Smartphone,
} from 'lucide-react';

const formatEightDigitCode = (code: string): string => {
  const digits = code.replace(/\D/g, '');
  return digits.length === 8 ? `${digits.slice(0, 4)} ${digits.slice(4, 8)}` : code;
};

export const FinanceDashboard: React.FC = () => {
  const {
    riderRemittances,
    ridersList,
    orders,
    accounts,
    currentUser,
    currentRole,
    logoutUser,
    approveRiderCashRemittance,
    rejectRiderCashRemittance,
    acknowledgeFinanceRemittancePopup,
    createStoreStaffAccount,
    approveUpiPayment,
    rejectUpiPayment,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  const isFinanceAdmin =
    currentRole === 'finance_admin' ||
    currentRole === 'finance_manager' ||
    currentUser.role === 'super_admin';

  const [activeTab, setActiveTab] = useState<'cod_qr' | 'customer_upi' | 'payouts' | 'gst' | 'team'>('cod_qr');
  const [remittanceFilter, setRemittanceFilter] = useState<'all' | 'pending' | 'upi_qr' | 'cash_deposit' | 'approved'>('all');
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Customer Direct UPI Verification state
  const [customerUpiFilter, setCustomerUpiFilter] = useState<'pending' | 'all' | 'verified' | 'rejected'>('pending');
  const [bankAmountByOrder, setBankAmountByOrder] = useState<Record<string, string>>({});
  const [verifyNoteByOrder, setVerifyNoteByOrder] = useState<Record<string, string>>({});
  const [serverUpiIntents, setServerUpiIntents] = useState<ServerUpiIntentRecord[]>([]);
  const [previewProofUrl, setPreviewProofUrl] = useState<string | null>(null);

  // Live Incoming Dynamic QR / Cash Deposit Popup State
  const [activePopupRemittance, setActivePopupRemittance] =
    useState<RiderRemittanceSubmission | null>(null);
  const [popupVerifyNote, setPopupVerifyNote] = useState('');
  const lastAlertedIdRef = useRef<string | null>(null);

  // Finance Staff Onboarding Request Form (Requires Super Admin Approval)
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPhone, setStaffPhone] = useState('+91 ');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRoleChoice, setStaffRoleChoice] = useState<Role>('finance_staff');

  const showNotice = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 5500);
  };

  // Unacknowledged pending rider remittances trigger the Live Popup automatically!
  const unacknowledgedIncoming = useMemo(
    () =>
      riderRemittances.filter(
        (r) => r.status === 'pending_approval' && r.financePopupAcknowledged !== true
      ),
    [riderRemittances]
  );

  // Auto-open live popup whenever a new Dynamic QR or Cash COD deposit arrives
  useEffect(() => {
    if (unacknowledgedIncoming.length === 0) return;
    // Prioritize Dynamic QR Code payments first
    const nextAlert =
      unacknowledgedIncoming.find((r) => r.submissionMethod === 'upi_qr') ||
      unacknowledgedIncoming[0];

    if (nextAlert && nextAlert.id !== lastAlertedIdRef.current) {
      lastAlertedIdRef.current = nextAlert.id;
      setActivePopupRemittance(nextAlert);
      setPopupVerifyNote('');
    }
  }, [unacknowledgedIncoming]);

  // Finance KPIs
  const financeKpis = useMemo(() => {
    const pendingRemittances = riderRemittances.filter((r) => r.status === 'pending_approval');
    const pendingAmount = pendingRemittances.reduce((s, r) => s + r.amount, 0);
    const pendingDynamicQrCount = pendingRemittances.filter(
      (r) => r.submissionMethod === 'upi_qr'
    ).length;

    const approvedRemittances = riderRemittances.filter((r) => r.status === 'approved');
    const approvedDynamicQrTotal = approvedRemittances
      .filter((r) => r.submissionMethod === 'upi_qr')
      .reduce((s, r) => s + r.amount, 0);
    const approvedCashTotal = approvedRemittances
      .filter((r) => r.submissionMethod === 'cash_deposit')
      .reduce((s, r) => s + r.amount, 0);

    const riderWalletCodTotal = ridersList.reduce((s, r) => s + (r.codCashInHand || 0), 0);
    const deliveredRevenue = orders
      .filter((o) => o.orderStatus === 'delivered')
      .reduce((s, o) => s + o.finalTotal, 0);

    return {
      pendingCount: pendingRemittances.length,
      pendingAmount,
      pendingDynamicQrCount,
      approvedDynamicQrTotal,
      approvedCashTotal,
      riderWalletCodTotal,
      deliveredRevenue,
    };
  }, [riderRemittances, ridersList, orders]);

  const filteredRemittances = useMemo(() => {
    return riderRemittances.filter((r) => {
      if (remittanceFilter === 'pending') return r.status === 'pending_approval';
      if (remittanceFilter === 'upi_qr') return r.submissionMethod === 'upi_qr';
      if (remittanceFilter === 'cash_deposit') return r.submissionMethod === 'cash_deposit';
      if (remittanceFilter === 'approved') return r.status === 'approved';
      return true;
    });
  }, [riderRemittances, remittanceFilter]);

  const financeTeamAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.role === 'finance_admin' ||
          a.role === 'finance_manager' ||
          a.role === 'finance_staff'
      ),
    [accounts]
  );

  // Sync server-stored Customer Direct UPI intents when viewing Customer UPI tab
  useEffect(() => {
    if (activeTab !== 'customer_upi') return;
    fetchPendingServerUpiIntents('all').then((res) => {
      if (res.ok && res.intents) {
        setServerUpiIntents(res.intents);
      }
    });
  }, [activeTab]);

  const customerUpiOrders = useMemo(() => {
    return orders
      .filter((o) => o.paymentMethod === 'upi_qr' || o.partialPrepaidMethod === 'upi_qr')
      .sort((a, b) => {
        const rank = (o: typeof a) => {
          if (o.paymentStatus === 'verifying' || o.orderStatus === 'payment_verifying') return 0;
          if (o.orderStatus === 'payment_pending' || o.paymentStatus === 'pending') return 1;
          if (o.paymentStatus === 'failed') return 2;
          return 3;
        };
        const diff = rank(a) - rank(b);
        if (diff !== 0) return diff;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [orders]);

  const pendingCustomerUpiCount = useMemo(
    () =>
      customerUpiOrders.filter(
        (o) =>
          o.paymentStatus === 'verifying' ||
          o.orderStatus === 'payment_verifying' ||
          o.orderStatus === 'payment_pending'
      ).length,
    [customerUpiOrders]
  );

  const filteredCustomerUpiOrders = useMemo(() => {
    return customerUpiOrders.filter((o) => {
      if (customerUpiFilter === 'pending') {
        return (
          o.paymentStatus === 'verifying' ||
          o.orderStatus === 'payment_verifying' ||
          o.orderStatus === 'payment_pending' ||
          o.paymentStatus === 'pending'
        );
      }
      if (customerUpiFilter === 'verified') {
        return o.paymentStatus === 'verified_paid' || o.paymentStatus === 'paid';
      }
      if (customerUpiFilter === 'rejected') {
        return o.paymentStatus === 'failed';
      }
      return true;
    });
  }, [customerUpiOrders, customerUpiFilter]);

  const handleFinanceApproveCustomerUpi = (orderId: string) => {
    if (!isFinanceAdmin) {
      showNotice('error', 'Only Finance Admin / Finance Manager / Super Admin can approve Customer UPI payments.');
      return;
    }
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;

    const expectedAmt =
      order.paymentDetails?.expectedAmount ??
      (order.isPartialPrepaidCod && order.partialPrepaidAmount
        ? order.partialPrepaidAmount
        : order.finalTotal);
    const parsedBankAmt = Number(bankAmountByOrder[orderId]);
    if (!Number.isFinite(parsedBankAmt) || parsedBankAmt <= 0) {
      showNotice('error', `Enter the exact bank-credited amount (${formatINR(expectedAmt)}) for ${orderId} first.`);
      return;
    }
    if (Math.abs(parsedBankAmt - expectedAmt) > 0.005) {
      showNotice(
        'error',
        `Blocked: Bank credit ${formatINR(parsedBankAmt)} does not match locked order amount ${formatINR(expectedAmt)} for ${orderId}.`
      );
      return;
    }

    const note = (verifyNoteByOrder[orderId] || '').trim();
    const approver = `${currentUser.name} (${currentRole.replace(/_/g, ' ')})`;

    const matchedIntentId =
      order.paymentDetails?.upiIntentId ||
      serverUpiIntents.find((i) => i.orderId === orderId)?.intentId;

    void confirmAction({
      action: `approve Customer UPI payment of ${formatINR(parsedBankAmt)} for order ${orderId}`,
      module: 'finance_accounting',
      targetId: orderId,
      onConfirm: async () => {
        if (matchedIntentId) {
          const apiRes = await verifyServerUpiIntent(matchedIntentId, {
            decision: 'approve',
            bankVerifiedAmount: parsedBankAmt,
            adminNote: note || `Verified by ${approver}`,
          });
          if (!apiRes.ok && apiRes.error && !/sign in|session|unauthorized|forbidden/i.test(apiRes.error)) {
            showNotice('error', apiRes.error);
            return { success: false, message: apiRes.error };
          }
        }

        approveUpiPayment(orderId, note || `Bank credit ${formatINR(parsedBankAmt)} verified by ${approver}`, approver, parsedBankAmt);
        const msg = `Customer UPI order ${orderId} approved (${formatINR(parsedBankAmt)} verified).`;
        showNotice('success', msg);
        return { success: true, message: msg };
      },
    });
  };

  const handleFinanceRejectCustomerUpi = (orderId: string) => {
    if (!isFinanceAdmin) {
      showNotice('error', 'Only Finance Admin / Finance Manager / Super Admin can reject Customer UPI payments.');
      return;
    }
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;

    const reason =
      (verifyNoteByOrder[orderId] || '').trim() ||
      'Payment not received or amount mismatch in bank statement';
    const actor = `${currentUser.name} (${currentRole.replace(/_/g, ' ')})`;

    const matchedIntentId =
      order.paymentDetails?.upiIntentId ||
      serverUpiIntents.find((i) => i.orderId === orderId)?.intentId;

    void confirmAction({
      action: `reject Customer UPI payment for order ${orderId}`,
      module: 'finance_accounting',
      targetId: orderId,
      variant: 'danger',
      onConfirm: async () => {
        if (matchedIntentId) {
          await verifyServerUpiIntent(matchedIntentId, {
            decision: 'reject',
            rejectionReason: reason,
          });
        }

        rejectUpiPayment(orderId, reason, actor);
        showNotice('error', `Customer UPI order ${orderId} rejected: ${reason}`);
        return { success: true, message: `Customer UPI order ${orderId} rejected.` };
      },
    });
  };

  const handleApproveRemittance = (remittance: RiderRemittanceSubmission, customNote?: string) => {
    void confirmAction({
      action: `approve rider COD remittance ${remittance.remittanceCode || remittance.id} (${formatINR(remittance.amount)})`,
      module: 'finance_accounting',
      targetId: remittance.id,
      onConfirm: () => {
        const approver = `${currentUser.name} (${currentRole.replace(/_/g, ' ')})`;
        const res = approveRiderCashRemittance(
          remittance.remittanceCode || remittance.id,
          approver,
          customNote?.trim() ||
            (remittance.submissionMethod === 'upi_qr'
              ? `Dynamic QR UPI payment verified (UTR: ${remittance.upiUtrRef || 'Confirmed'}) by ${approver}`
              : `Cash deposit (${formatINR(remittance.amount)} in ₹100 notes) verified at Finance desk by ${approver}`)
        );
        showNotice(res.success ? 'success' : 'error', res.message);
        if (res.success && activePopupRemittance?.id === remittance.id) {
          setActivePopupRemittance(null);
        }
        return res;
      },
    });
  };

  const handleRejectRemittance = (remittance: RiderRemittanceSubmission, reason?: string) => {
    void confirmAction({
      action: `reject rider COD remittance ${remittance.remittanceCode || remittance.id}`,
      module: 'finance_accounting',
      targetId: remittance.id,
      variant: 'danger',
      onConfirm: () => {
        const actor = `${currentUser.name} (${currentRole.replace(/_/g, ' ')})`;
        const res = rejectRiderCashRemittance(
          remittance.id,
          reason?.trim() || 'Payment / cash verification mismatch at Finance desk',
          actor
        );
        showNotice(res.success ? 'success' : 'error', res.message);
        if (activePopupRemittance?.id === remittance.id) {
          setActivePopupRemittance(null);
        }
        return res;
      },
    });
  };

  const handleQuickCodeVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = verifyCodeInput.trim().replace(/\s+/g, '');
    if (!clean) {
      showNotice('error', 'Enter the 8-digit code or remittance ID from the rider.');
      return;
    }
    const found = riderRemittances.find(
      (r) =>
        r.remittanceCode.replace(/\s+/g, '').toLowerCase() === clean.toLowerCase() ||
        r.id.toLowerCase() === clean.toLowerCase()
    );
    if (!found) {
      showNotice('error', `No rider COD deposit found for code "${verifyCodeInput}".`);
      return;
    }
    if (found.status !== 'pending_approval') {
      showNotice('error', `Deposit ${found.remittanceCode} is already ${found.status}.`);
      return;
    }
    setActivePopupRemittance(found);
    setVerifyCodeInput('');
  };

  const handleCreateFinanceStaffRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFinanceAdmin) {
      showNotice('error', 'Only Finance Admin can request new Finance Staff logins.');
      return;
    }
    if (!staffName.trim() || !staffEmail.trim() || !staffPassword.trim()) {
      showNotice('error', 'Please fill name, login email, and password.');
      return;
    }
    if (staffPassword.trim().length < 6) {
      showNotice('error', 'Password must be at least 6 characters.');
      return;
    }

    void confirmAction({
      action: `submit finance staff account request for ${staffName.trim()}`,
      module: 'finance_accounting',
      targetId: staffEmail.trim(),
      onConfirm: () => {
        const res = createStoreStaffAccount({
          name: staffName.trim(),
          email: staffEmail.trim(),
          phone: staffPhone.trim(),
          password: staffPassword.trim(),
          role: staffRoleChoice,
          department: 'finance',
          outletName: 'Central Finance & Treasury Desk',
          requireAdminApproval: currentUser.role !== 'super_admin',
        });

        if (res.success) {
          showNotice('success', res.message);
          setStaffName('');
          setStaffEmail('');
          setStaffPhone('+91 ');
          setStaffPassword('');
        } else {
          showNotice('error', res.message);
        }
        return res;
      },
    });
  };

  return (
    <OperationalFormConsentGuard module="finance_accounting">
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      {/* LIVE INCOMING DYNAMIC QR / COD DEPOSIT POPUP MODAL */}
      {activePopupRemittance && activePopupRemittance.status === 'pending_approval' && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border-2 border-emerald-500 overflow-hidden animate-in zoom-in-95 duration-200 my-auto">
            {/* Animated Alert Banner */}
            <div
              className={`px-5 py-4 text-white flex items-center justify-between gap-3 ${
                activePopupRemittance.submissionMethod === 'upi_qr'
                  ? 'bg-emerald-600'
                  : 'bg-indigo-700'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  {activePopupRemittance.submissionMethod === 'upi_qr' ? (
                    <QrCode className="w-5 h-5" />
                  ) : (
                    <Banknote className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <div className="text-[10px] font-black uppercase tracking-wider text-white/85 flex items-center gap-1.5">
                    <BellRing className="w-3.5 h-3.5 animate-bounce" />
                    <span>Incoming Rider COD Payment Popup</span>
                  </div>
                  <h2 className="text-base font-black leading-tight">
                    {activePopupRemittance.submissionMethod === 'upi_qr'
                      ? 'Dynamic QR Code COD Payment Received'
                      : 'Cash Deposit (₹100 Notes) Handover Request'}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  acknowledgeFinanceRemittancePopup(activePopupRemittance.id);
                  setActivePopupRemittance(null);
                }}
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                title="Minimize popup to pending queue"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Remittance Amount Summary Box */}
              <div className="p-4 rounded-xl bg-slate-50/80 text-slate-900 border border-slate-200/90 flex items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Exact COD Amount Paid
                  </span>
                  <div className="font-mono text-2xl sm:text-3xl font-semibold text-[#0F7652] tabular-nums mt-0.5">
                    {formatINR(activePopupRemittance.amount)}
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {activePopupRemittance.submissionMethod === 'upi_qr'
                      ? 'Dynamic UPI QR Settlement (Exact Rupee)'
                      : 'Physical Cash Deposit (₹100 Note Multiple)'}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-slate-500 block">8-Digit Code</span>
                  <span className="font-mono text-base sm:text-lg font-semibold text-slate-900 bg-white border border-slate-200 px-2.5 py-1 rounded-lg inline-block mt-0.5 tracking-widest">
                    {formatEightDigitCode(activePopupRemittance.remittanceCode)}
                  </span>
                </div>
              </div>

              {/* Rider & Transaction Details */}
              <div className="grid grid-cols-2 gap-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Rider</span>
                  <span className="font-bold text-slate-900">{activePopupRemittance.riderName}</span>
                  <span className="text-[11px] text-slate-500 block font-mono">
                    {activePopupRemittance.riderPhone}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Outlet / Hub</span>
                  <span className="font-bold text-slate-900">{activePopupRemittance.outletName}</span>
                  <span className="text-[11px] text-slate-500 block">
                    {new Date(activePopupRemittance.submittedAt).toLocaleString('en-IN')}
                  </span>
                </div>
                {activePopupRemittance.upiUtrRef && (
                  <div className="col-span-2 pt-2 border-t border-slate-200 flex items-center justify-between">
                    <span className="text-slate-600 font-semibold">Dynamic QR / UPI UTR Ref:</span>
                    <span className="font-mono font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      {activePopupRemittance.upiUtrRef}
                    </span>
                  </div>
                )}
                {typeof activePopupRemittance.codBalanceBefore === 'number' && (
                  <div className="col-span-2 pt-2 border-t border-slate-200 flex items-center justify-between text-[11px]">
                    <span className="text-slate-600">
                      COD Before: <strong className="font-mono">{formatINR(activePopupRemittance.codBalanceBefore)}</strong>
                    </span>
                    <span className="text-slate-600">
                      Remaining After:{' '}
                      <strong className="font-mono text-indigo-700">
                        {formatINR(activePopupRemittance.codBalanceAfter ?? 0)}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              {activePopupRemittance.notes && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-[11px]">
                  <strong>Rider Note:</strong> {activePopupRemittance.notes}
                </div>
              )}

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Finance Verification Remark / Bank UTR Note (Optional)
                </label>
                <input
                  type="text"
                  value={popupVerifyNote}
                  onChange={(e) => setPopupVerifyNote(e.target.value)}
                  placeholder="e.g. Credited in HDFC Current A/c via Dynamic UPI QR"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 border-t border-slate-200">
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => handleRejectRemittance(activePopupRemittance, popupVerifyNote)}
                    className="flex-1 sm:flex-initial px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold cursor-pointer"
                  >
                    Reject &amp; Refund Wallet
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      acknowledgeFinanceRemittancePopup(activePopupRemittance.id);
                      setActivePopupRemittance(null);
                    }}
                    className="flex-1 sm:flex-initial px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    Minimize
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleApproveRemittance(activePopupRemittance, popupVerifyNote)}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Verify &amp; Approve ({formatINR(activePopupRemittance.amount)})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top Finance Header */}
      <div className="bg-white text-slate-900 rounded-xl p-4 sm:p-5 border border-slate-200/90">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-tight text-slate-900">
              Finance &amp; COD Settlement
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {currentUser.name} ({currentUser.email}) ·{' '}
              <span className="text-[#0F7652] font-medium">
                {currentRole === 'finance_admin' || currentRole === 'finance_manager'
                  ? 'Finance Admin'
                  : currentRole === 'finance_staff'
                  ? 'Finance Staff'
                  : 'Super Admin'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {financeKpis.pendingCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  const nextPending =
                    riderRemittances.find(
                      (r) => r.status === 'pending_approval' && r.submissionMethod === 'upi_qr'
                    ) || riderRemittances.find((r) => r.status === 'pending_approval');
                  if (nextPending) setActivePopupRemittance(nextPending);
                }}
                className="px-3.5 py-2 rounded-lg bg-[#0F7652] hover:bg-[#0D6546] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>Open Incoming Popup ({financeKpis.pendingCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={logoutUser}
              className="px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-500" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 mt-4 pt-4 border-t border-slate-100">
          <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-200/80">
            <div className="text-[11px] font-medium text-slate-500">Pending Rider Deposits</div>
            <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
              {formatINR(financeKpis.pendingAmount)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {financeKpis.pendingCount} request(s) · {financeKpis.pendingDynamicQrCount} Dynamic QR
            </div>
          </div>

          <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-200/80">
            <div className="text-[11px] font-medium text-slate-500">Approved Dynamic QR</div>
            <div className="text-lg font-semibold text-[#0F7652] tabular-nums mt-0.5">
              {formatINR(financeKpis.approvedDynamicQrTotal)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Exact rupee UPI COD cleared</div>
          </div>

          <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-200/80">
            <div className="text-[11px] font-medium text-slate-500">Approved Cash Drawer</div>
            <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
              {formatINR(financeKpis.approvedCashTotal)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">₹100 note multiples verified</div>
          </div>

          <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-200/80">
            <div className="text-[11px] font-medium text-slate-500">Unsettled Rider COD</div>
            <div className="text-lg font-semibold text-rose-700 tabular-nums mt-0.5">
              {formatINR(financeKpis.riderWalletCodTotal)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Still held in rider wallets</div>
          </div>

          <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-200/80">
            <div className="text-[11px] font-medium text-slate-500">Delivered Sales</div>
            <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
              {formatINR(financeKpis.deliveredRevenue)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Gross settled order volume</div>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-2xl border border-slate-200 shadow-2xs">
        {[
          {
            id: 'cod_qr',
            label: `Rider COD & Dynamic QR (${financeKpis.pendingCount} Pending)`,
            icon: <QrCode className="w-4 h-4" />,
          },
          {
            id: 'customer_upi',
            label: `Customer Direct UPI (${pendingCustomerUpiCount} Pending)`,
            icon: <Smartphone className="w-4 h-4" />,
          },
          { id: 'payouts', label: 'Store & Marketplace Payouts', icon: <Wallet className="w-4 h-4" /> },
          { id: 'gst', label: 'GST & Statutory Taxation', icon: <FileSpreadsheet className="w-4 h-4" /> },
          {
            id: 'team',
            label: `Finance Admin & Staff (${financeTeamAccounts.length})`,
            icon: <Users className="w-4 h-4" />,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: RIDER COD & DYNAMIC QR RECONCILIATION */}
      {activeTab === 'cod_qr' && (
        <div className="space-y-5">
          {/* Quick 8-Digit Code Lookup + Rider COD Wallet Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <form
              onSubmit={handleQuickCodeVerify}
              className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-emerald-600" />
                    <span>Verify Rider 8-Digit Cash / Dynamic QR Code</span>
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Cash deposits accept ₹100 multiples only (e.g. ₹1,200 of ₹1,258). Dynamic QR payments settle any exact COD balance and trigger a live popup here.
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={verifyCodeInput}
                  onChange={(e) => setVerifyCodeInput(e.target.value)}
                  placeholder="Enter 8-digit code (e.g. 48291034) or REMIT ID..."
                  className="flex-1 px-3.5 py-2.5 text-sm font-mono font-bold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>Open Verification Popup</span>
                </button>
              </div>
            </form>

            {/* Fleet COD Wallet Snapshot */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
              <div className="text-xs font-bold text-slate-900 flex items-center justify-between">
                <span>Live Rider COD Wallets</span>
                <span className="font-mono text-rose-700">{formatINR(financeKpis.riderWalletCodTotal)}</span>
              </div>
              <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                {ridersList.map((r) => {
                  const cashMax = Math.floor((r.codCashInHand || 0) / 100) * 100;
                  const looseQr = (r.codCashInHand || 0) - cashMax;
                  return (
                    <div
                      key={r.id}
                      className="flex items-center justify-between text-[11px] bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100"
                    >
                      <span className="font-semibold text-slate-800 truncate">{r.name}</span>
                      <span className="font-mono font-bold text-slate-900 shrink-0">
                        {formatINR(r.codCashInHand || 0)}
                        {looseQr > 0 && (
                          <span className="text-[10px] text-indigo-600 ml-1">
                            ({cashMax} cash + {looseQr} QR)
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Remittance Queue Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-900">
                Rider COD &amp; Dynamic QR Settlement Queue ({filteredRemittances.length})
              </h3>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'pending', label: `Pending (${financeKpis.pendingCount})` },
                  { id: 'upi_qr', label: 'Dynamic QR Only' },
                  { id: 'cash_deposit', label: 'Cash (₹100 Notes)' },
                  { id: 'approved', label: 'Approved' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRemittanceFilter(f.id as any)}
                    className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                      remittanceFilter === f.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredRemittances.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No rider COD deposits match this filter.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredRemittances.map((rem) => {
                  const isQr = rem.submissionMethod === 'upi_qr';
                  return (
                    <div
                      key={rem.id}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-base font-black text-slate-900">
                            {formatINR(rem.amount)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border flex items-center gap-1 ${
                              isQr
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                            }`}
                          >
                            {isQr ? <QrCode className="w-3 h-3" /> : <Banknote className="w-3 h-3" />}
                            <span>{isQr ? 'Dynamic UPI QR' : 'Cash (₹100 Notes)'}</span>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                              rem.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : rem.status === 'rejected'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {rem.status.replace(/_/g, ' ')}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                            Code: {formatEightDigitCode(rem.remittanceCode)}
                          </span>
                          {rem.upiUtrRef && (
                            <span className="font-mono text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              UTR: {rem.upiUtrRef}
                            </span>
                          )}
                        </div>

                        <div className="text-xs font-semibold text-slate-800 flex flex-wrap items-center gap-2">
                          <span>{rem.riderName}</span>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono text-slate-600 flex items-center gap-1">
                            <Phone className="w-3 h-3" /> {rem.riderPhone}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500">{rem.outletName}</span>
                        </div>

                        <div className="text-[11px] text-slate-500">
                          Submitted: {new Date(rem.submittedAt).toLocaleString('en-IN')}
                          {rem.approvedBy && ` · Approved by ${rem.approvedBy}`}
                          {rem.approvalNotes && ` · ${rem.approvalNotes}`}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {rem.status === 'pending_approval' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setActivePopupRemittance(rem)}
                              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Bell className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Inspect Popup</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApproveRemittance(rem)}
                              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shadow-xs"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleRejectRemittance(
                                  rem,
                                  rejectReasonInput || 'Rejected at Finance verification queue'
                                )
                              }
                              className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <span className="text-xs font-mono font-bold text-slate-500 flex items-center gap-1">
                            <Receipt className="w-3.5 h-3.5" />
                            {rem.receiptNumber || rem.id}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CUSTOMER DIRECT UPI PAYMENT VERIFICATION */}
      {activeTab === 'customer_upi' && (
        <div className="space-y-4">
          {previewProofUrl && (
            <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl">
                <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between text-xs font-bold">
                  <span>Customer UPI Payment Receipt</span>
                  <button
                    type="button"
                    onClick={() => setPreviewProofUrl(null)}
                    className="p-1 rounded hover:bg-white/15 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-4 bg-slate-100">
                  <img
                    src={previewProofUrl}
                    alt="Customer UPI Proof"
                    className="w-full max-h-[70vh] object-contain rounded-lg"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-blue-600" />
                  <span>Customer Direct UPI Orders — Manual Bank Verification Queue ({filteredCustomerUpiOrders.length})</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Verify the 12-digit UTR and exact credited amount in the merchant bank statement before approving. Mismatched amounts are strictly blocked.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {[
                  { id: 'pending', label: `Pending (${pendingCustomerUpiCount})` },
                  { id: 'all', label: `All (${customerUpiOrders.length})` },
                  { id: 'verified', label: 'Verified Paid' },
                  { id: 'rejected', label: 'Rejected' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCustomerUpiFilter(f.id as any)}
                    className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                      customerUpiFilter === f.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredCustomerUpiOrders.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No customer Direct UPI orders match this filter.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredCustomerUpiOrders.map((order) => {
                  const expectedAmt =
                    order.paymentDetails?.expectedAmount ??
                    (order.isPartialPrepaidCod && order.partialPrepaidAmount
                      ? order.partialPrepaidAmount
                      : order.finalTotal);
                  const isVerified =
                    order.paymentStatus === 'verified_paid' || order.paymentStatus === 'paid';
                  const isRejected = order.paymentStatus === 'failed';
                  const isAwaitingUtr =
                    !isVerified &&
                    !isRejected &&
                    !order.paymentDetails?.utrNumber;

                  return (
                    <div key={order.id} className="p-4 space-y-3 hover:bg-slate-50/60">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-black text-slate-900">
                              {order.id}
                            </span>
                            <span className="font-mono text-sm font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                              Expected: {formatINR(expectedAmt)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                isVerified
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : isRejected
                                  ? 'bg-rose-100 text-rose-800'
                                  : isAwaitingUtr
                                  ? 'bg-slate-200 text-slate-700'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {isVerified
                                ? 'Verified Paid'
                                : isRejected
                                ? 'Rejected'
                                : isAwaitingUtr
                                ? 'Awaiting Customer UTR'
                                : 'UTR Submitted — Verify Bank'}
                            </span>
                            {order.paymentDetails?.upiAppSelected && (
                              <span className="text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                                {order.paymentDetails.upiAppSelected}
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-slate-700 flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-900">{order.customer.name}</span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono">{order.customer.phone}</span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-500">
                              {new Date(order.createdAt).toLocaleString('en-IN')}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            {order.paymentDetails?.utrNumber ? (
                              <span className="font-mono font-bold text-slate-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                                UTR: {order.paymentDetails.utrNumber}
                              </span>
                            ) : (
                              <span className="text-slate-500 italic">
                                Customer has not submitted UTR yet.
                              </span>
                            )}
                            {order.paymentDetails?.upiTxnRef && (
                              <span className="font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                                Ref: {order.paymentDetails.upiTxnRef}
                              </span>
                            )}
                            {order.paymentDetails?.screenshotUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewProofUrl(order.paymentDetails?.screenshotUrl || null)
                                }
                                className="text-blue-600 hover:underline font-bold cursor-pointer"
                              >
                                View Receipt Image
                              </button>
                            )}
                          </div>
                        </div>

                        {isVerified && (
                          <div className="text-right text-[11px] text-emerald-700 font-semibold shrink-0">
                            <div>
                              Verified Credit:{' '}
                              <span className="font-mono font-bold">
                                {formatINR(order.paymentDetails?.bankVerifiedAmount ?? expectedAmt)}
                              </span>
                            </div>
                            {order.paymentDetails?.verifiedBy && (
                              <div className="text-slate-500">
                                By {order.paymentDetails.verifiedBy}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {!isVerified && (
                        <div className="pt-2 border-t border-slate-100 flex flex-col md:flex-row items-stretch md:items-center gap-2 text-xs">
                          {isFinanceAdmin ? (
                            <>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={bankAmountByOrder[order.id] ?? ''}
                                onChange={(e) =>
                                  setBankAmountByOrder((prev) => ({
                                    ...prev,
                                    [order.id]: e.target.value,
                                  }))
                                }
                                placeholder={`Exact bank credit ₹ (${expectedAmt.toFixed(2)})`}
                                className="px-3 py-1.5 border border-slate-300 rounded-xl font-mono font-bold bg-white md:w-56"
                              />
                              <input
                                type="text"
                                value={verifyNoteByOrder[order.id] ?? ''}
                                onChange={(e) =>
                                  setVerifyNoteByOrder((prev) => ({
                                    ...prev,
                                    [order.id]: e.target.value,
                                  }))
                                }
                                placeholder="Bank statement remark / rejection reason..."
                                className="flex-1 px-3 py-1.5 border border-slate-300 rounded-xl bg-white"
                              />
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={isAwaitingUtr}
                                  onClick={() => handleFinanceApproveCustomerUpi(order.id)}
                                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Verify &amp; Approve</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleFinanceRejectCustomerUpi(order.id)}
                                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            </>
                          ) : (
                            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                              <Lock className="w-3.5 h-3.5" />
                              <span>
                                Read-only view: Only Finance Admin / Finance Manager / Super Admin can approve or reject Customer UPI orders.
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: STORE PAYOUTS & LEDGER */}
      {activeTab === 'payouts' && (
        <div className="space-y-6">
          <StorePayoutSettlementManager />
          <PayoutsLedgerManager />
        </div>
      )}

      {/* TAB 3: GST & STATUTORY TAXATION */}
      {activeTab === 'gst' && <GstTaxationManager />}

      {/* TAB 4: FINANCE ADMIN & STAFF LOGINS (ADMIN APPROVED) */}
      {activeTab === 'team' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-100 text-emerald-800 shrink-0">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Request Finance Admin / Staff Login
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Every Finance Staff &amp; Finance Admin account requires <strong>Super Admin Approval</strong> before sign-in works.
                </p>
              </div>
            </div>

            {!isFinanceAdmin ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-start gap-2">
                <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  Only Finance Admin (or Super Admin) can submit new Finance Staff login requests.
                </span>
              </div>
            ) : (
              <form onSubmit={handleCreateFinanceStaffRequest} className="space-y-3 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="e.g. Priya Nair"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Login Email ID *</label>
                  <input
                    type="email"
                    required
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    placeholder="priya.finance@javed-electronics.in"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Mobile *</label>
                    <input
                      type="text"
                      required
                      value={staffPhone}
                      onChange={(e) => setStaffPhone(e.target.value)}
                      placeholder="+91 98..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Role *</label>
                    <select
                      value={staffRoleChoice}
                      onChange={(e) => setStaffRoleChoice(e.target.value as Role)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                    >
                      <option value="finance_staff">Finance Staff</option>
                      <option value="finance_admin">Finance Admin</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Login Password *</label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono"
                  />
                </div>

                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    {currentUser.role === 'super_admin'
                      ? 'Logged in as Super Admin: account will be approved immediately.'
                      : 'Request stays locked in Pending Super Admin Approval until Super Admin approves it in Staff & Logins.'}
                  </span>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                >
                  Submit Finance Staff Request for Admin Approval
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Finance Department Accounts ({financeTeamAccounts.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Sign in via Operational Login once approved by Super Admin.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                Admin Approval Enforced
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {financeTeamAccounts.map((acc) => {
                const isPending = acc.adminApprovalStatus === 'pending_admin_approval';
                const isRejected = acc.adminApprovalStatus === 'rejected';
                return (
                  <div
                    key={acc.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{acc.name}</span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-emerald-100 text-emerald-900">
                          {acc.role.replace(/_/g, ' ')}
                        </span>
                        {isPending ? (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300 flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Pending Super Admin Approval
                          </span>
                        ) : isRejected ? (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
                            <XCircle className="w-3 h-3" /> Rejected by Admin
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Approved by Admin
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-slate-600 flex flex-wrap items-center gap-2">
                        <span className="flex items-center gap-1">
                          <KeyRound className="w-3 h-3 text-slate-400" /> {acc.email}
                        </span>
                        <span>· {acc.phone}</span>
                        {acc.outletName && (
                          <span className="flex items-center gap-1 font-sans text-slate-500">
                            <Building2 className="w-3 h-3" /> {acc.outletName}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-500 shrink-0">
                      {acc.approvedByAdminName
                        ? `Approved by ${acc.approvedByAdminName}`
                        : `Requested by ${acc.requestedByName || acc.createdBy || 'Finance Admin'}`}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
    </OperationalFormConsentGuard>
  );
};
