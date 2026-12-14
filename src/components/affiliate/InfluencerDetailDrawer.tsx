import React, { useEffect, useState } from 'react';
import {
  X,
  User,
  Globe,
  ShieldCheck,
  Link2,
  Wallet,
  CreditCard,
  MessageSquare,
  History,
  Send,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Check,
} from 'lucide-react';
import { affiliateApi, type AffiliatePreviewScope } from '../../services/affiliateService';
import { formatINR } from '../../utils/currency';

interface InfluencerDetailDrawerProps {
  influencerId: string | null;
  onClose: () => void;
  canEditNotes: boolean;
  canEditStatus: boolean;
  previewScope?: AffiliatePreviewScope;
  onUpdated?: () => void;
}

type DrawerTab = 'overview' | 'links' | 'rules' | 'ledger' | 'payouts' | 'notes';

export const InfluencerDetailDrawer: React.FC<InfluencerDetailDrawerProps> = ({
  influencerId,
  onClose,
  canEditNotes,
  canEditStatus,
  previewScope,
  onUpdated,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);
  const [tab, setTab] = useState<DrawerTab>('overview');
  const [noteInput, setNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadDetail = async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await affiliateApi.getInfluencerDetail(id, previewScope);
      setDetail(res.detail);
    } catch (err: any) {
      setError(err?.message || 'Failed to load influencer profile.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (influencerId) {
      setTab('overview');
      void loadDetail(influencerId);
    } else {
      setDetail(null);
    }
  }, [influencerId]);

  if (!influencerId) return null;

  const inf = detail?.influencer;
  const wallet = detail?.wallet;

  const handleStatusChange = async (status: 'active' | 'inactive' | 'suspended' | 'blocked') => {
    if (!inf) return;
    try {
      await affiliateApi.updateInfluencer(inf.id, { status }, previewScope);
      await loadDetail(inf.id);
      onUpdated?.();
    } catch (err: any) {
      setError(err?.message || 'Status update failed.');
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inf || !noteInput.trim()) return;
    setSavingNote(true);
    try {
      await affiliateApi.addInfluencerNote(inf.id, noteInput.trim(), previewScope);
      setNoteInput('');
      await loadDetail(inf.id);
      onUpdated?.();
    } catch (err: any) {
      setError(err?.message || 'Failed to save note.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]">
      <div className="w-full max-w-3xl bg-white h-full flex flex-col shadow-2xl border-l border-slate-200">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900 truncate">
                {inf?.name || 'Influencer Profile'}
              </h3>
              {inf && (
                <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                  {inf.influencerCode}
                </span>
              )}
              {inf && (
                <span
                  className={`text-[11px] font-medium px-2 py-0.5 rounded-md capitalize ${
                    inf.status === 'active'
                      ? 'bg-emerald-50 text-emerald-700'
                      : inf.status === 'suspended' || inf.status === 'blocked'
                      ? 'bg-rose-50 text-rose-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {inf.status}
                </span>
              )}
            </div>
            {inf && (
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {inf.email} · {inf.mobile} · Manager: {detail?.assignedManager?.name || 'Unassigned'} · Tier: {inf.tierLevel}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            aria-label="Close influencer detail"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-navigation tabs */}
        <div className="px-5 border-b border-slate-200 flex items-center gap-5 overflow-x-auto text-xs font-medium">
          {[
            { id: 'overview', label: 'Profile & KYC', icon: User },
            { id: 'links', label: `Links (${detail?.links?.length || 0})`, icon: Link2 },
            { id: 'rules', label: `Commission Rules (${detail?.commissionRules?.length || 0})`, icon: ShieldCheck },
            { id: 'ledger', label: `Wallet Ledger (${detail?.walletLedger?.length || 0})`, icon: Wallet },
            { id: 'payouts', label: `Payouts (${detail?.payoutRequests?.length || 0})`, icon: CreditCard },
            { id: 'notes', label: `Notes & Activity`, icon: MessageSquare },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as DrawerTab)}
                className={`py-3 flex items-center gap-1.5 whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0F7652] text-[#0F7652]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading && <div className="text-xs text-slate-500 py-8 text-center">Loading influencer profile...</div>}
          {error && (
            <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!loading && inf && (
            <>
              {/* Financial Snapshot Row */}
              {wallet && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <div className="text-[11px] text-slate-500">Available Balance</div>
                    <div className="text-base font-semibold text-[#0F7652] tabular-nums mt-0.5">
                      {formatINR(wallet.availableBalance)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <div className="text-[11px] text-slate-500">Pending Approval</div>
                    <div className="text-base font-semibold text-amber-700 tabular-nums mt-0.5">
                      {formatINR(wallet.pendingBalance)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <div className="text-[11px] text-slate-500">Total Paid Out</div>
                    <div className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                      {formatINR(wallet.totalPaid)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <div className="text-[11px] text-slate-500">Deductions / Reversals</div>
                    <div className="text-base font-semibold text-rose-700 tabular-nums mt-0.5">
                      {formatINR(wallet.totalDeductions || 0)}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'overview' && (
                <div className="space-y-4">
                  {/* Account Status Controls */}
                  {canEditStatus && (
                    <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-700">Account status controls</span>
                      <div className="flex items-center gap-1.5">
                        {(['active', 'inactive', 'suspended', 'blocked'] as const).map((s) => (
                          <button
                            key={s}
                            type="button"
                            disabled={inf.status === s}
                            onClick={() => handleStatusChange(s)}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize border transition-colors cursor-pointer ${
                              inf.status === s
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Personal & Audience Info */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl border border-slate-200 space-y-2">
                      <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-slate-400" /> Audience &amp; Social Profiles
                      </div>
                      <dl className="text-xs space-y-1.5 text-slate-600">
                        <div className="flex justify-between">
                          <dt className="text-slate-400">Primary Platform</dt>
                          <dd className="font-medium text-slate-800">{inf.audienceDetails?.primaryPlatform || '—'}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-400">Total Followers</dt>
                          <dd className="font-medium text-slate-800 tabular-nums">
                            {(inf.audienceDetails?.totalFollowers || 0).toLocaleString('en-IN')}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-400">Engagement Rate</dt>
                          <dd className="font-medium text-slate-800 tabular-nums">
                            {inf.audienceDetails?.engagementRatePct || 0}%
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-400">Niche</dt>
                          <dd className="font-medium text-slate-800">{inf.audienceDetails?.niche || 'Electronics'}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-400">Instagram</dt>
                          <dd className="font-medium text-slate-800">{inf.socialLinks?.instagram || '—'}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-400">YouTube</dt>
                          <dd className="font-medium text-slate-800">{inf.socialLinks?.youtube || '—'}</dd>
                        </div>
                      </dl>
                    </div>

                    <div className="p-4 rounded-xl border border-slate-200 space-y-2">
                      <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-slate-400" /> KYC &amp; Settlement Details
                      </div>
                      <dl className="text-xs space-y-1.5 text-slate-600">
                        <div className="flex justify-between">
                          <dt className="text-slate-400">KYC Status</dt>
                          <dd className="font-medium text-slate-800 capitalize">{inf.kycStatus}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-400">PAN (Masked)</dt>
                          <dd className="font-mono text-slate-800">{inf.panMasked || 'Not submitted'}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-400">GSTIN</dt>
                          <dd className="font-mono text-slate-800">{inf.gstin || 'Unregistered'}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-400">Preferred Payout</dt>
                          <dd className="font-medium text-slate-800 uppercase">{inf.payoutMethod?.replace('_', ' ')}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-400">UPI ID</dt>
                          <dd className="font-mono text-slate-800">{inf.upiId || '—'}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-400">Bank Account</dt>
                          <dd className="font-mono text-slate-800">
                            {inf.bankAccountMasked ? `${inf.bankName || ''} ${inf.bankAccountMasked} (${inf.bankIfsc || ''})` : '—'}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  {/* Recent Orders */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800">
                      Recent Attributed Orders ({detail.attributions?.length || 0})
                    </div>
                    <div className="divide-y divide-slate-100">
                      {(detail.attributions || []).slice(0, 8).map((ord: any) => (
                        <div key={ord.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                          <div>
                            <div className="font-medium text-slate-900 font-mono">{ord.orderId}</div>
                            <div className="text-[11px] text-slate-500">
                              {ord.customerName || 'Customer'} · {(ord.attributionSource || 'link_click').replace(/_/g, ' ')} · {new Date(ord.attributedAt).toLocaleDateString('en-IN')}
                            </div>
                          </div>
                          <div className="text-right tabular-nums">
                            <div className="font-semibold text-slate-900">{formatINR(ord.orderTotal)}</div>
                            <div className="text-[11px] text-slate-500 capitalize">{(ord.orderStatus || 'placed').replace(/_/g, ' ')}</div>
                          </div>
                        </div>
                      ))}
                      {(detail.attributions || []).length === 0 && (
                        <div className="p-4 text-xs text-slate-400 text-center">No attributed orders yet.</div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'links' && (
                <div className="space-y-2.5">
                  {(detail.links || []).map((l: any) => (
                    <div key={l.id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-900">{l.referralCode}</span>
                          <span className="text-[11px] text-slate-500 capitalize">{l.targetType}</span>
                          {!l.isActive && <span className="text-[10px] text-rose-600 font-medium">Inactive</span>}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">{l.trackingUrl}</div>
                        <div className="text-[11px] text-slate-600 mt-1 tabular-nums">
                          {l.totalClicks} clicks · {l.uniqueClicks} unique · {l.completedPurchases} orders · {formatINR(l.revenueGenerated)} sales
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(l.id, l.trackingUrl)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {copiedId === l.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        Copy
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {tab === 'rules' && (
                <div className="space-y-2.5">
                  {(detail.commissionRules || []).map((r: any) => (
                    <div key={r.id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-slate-900">{r.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Priority P{r.priorityTier} · Type: {r.commissionType} · Min order: {formatINR(r.minOrderValue || 0)}
                          {r.categoryName ? ` · Category: ${r.categoryName}` : ''}
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="text-sm font-semibold text-[#0F7652]">
                          {['fixed_per_order', 'fixed_per_product', 'first_order_bonus', 'performance_bonus'].includes(r.commissionType)
                            ? formatINR(r.rateOrAmount)
                            : `${r.rateOrAmount}%`}
                        </div>
                        <div className="text-[10px] text-slate-400">v{r.versionNumber}</div>
                      </div>
                    </div>
                  ))}
                  {(detail.commissionRules || []).length === 0 && (
                    <div className="p-6 text-center text-xs text-slate-400">
                      Uses global or campaign default commission rules.
                    </div>
                  )}
                </div>
              )}

              {tab === 'ledger' && (
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2.5 px-3 font-medium">Date</th>
                        <th className="py-2.5 px-3 font-medium">Entry</th>
                        <th className="py-2.5 px-3 font-medium">Reason</th>
                        <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                        <th className="py-2.5 px-3 font-medium text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(detail.walletLedger || []).map((le: any) => (
                        <tr key={le.id}>
                          <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap tabular-nums">
                            {new Date(le.createdAt).toLocaleDateString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-slate-800 capitalize">
                            {le.entryType.replace(/_/g, ' ')}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{le.reason}</td>
                          <td
                            className={`py-2.5 px-3 text-right font-semibold tabular-nums ${
                              le.direction === 'credit' ? 'text-[#0F7652]' : 'text-rose-600'
                            }`}
                          >
                            {le.direction === 'credit' ? '+' : '-'}{formatINR(le.amount)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-700 tabular-nums">
                            {formatINR(le.balanceAfter)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {tab === 'payouts' && (
                <div className="space-y-2.5">
                  {(detail.payoutRequests || []).map((p: any) => (
                    <div key={p.id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-mono font-semibold text-slate-900">{p.requestNumber}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {p.payoutMethod.replace('_', ' ').toUpperCase()} · Requested {new Date(p.requestedAt).toLocaleDateString('en-IN')}
                          {p.utrNumber ? ` · UTR: ${p.utrNumber}` : ''}
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="font-semibold text-slate-900">{formatINR(p.netPayable)}</div>
                        <div className="text-[11px] text-slate-500 capitalize">{p.status.replace(/_/g, ' ')}</div>
                      </div>
                    </div>
                  ))}
                  {(detail.payoutRequests || []).length === 0 && (
                    <div className="p-6 text-center text-xs text-slate-400">No withdrawal requests yet.</div>
                  )}
                </div>
              )}

              {tab === 'notes' && (
                <div className="space-y-4">
                  {canEditNotes && (
                    <form onSubmit={handleAddNote} className="flex gap-2">
                      <input
                        type="text"
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="Add internal manager note (invisible to influencer)..."
                        className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#0F7652]"
                      />
                      <button
                        type="submit"
                        disabled={savingNote || !noteInput.trim()}
                        className="px-3.5 py-2 rounded-lg bg-[#0F7652] text-white text-xs font-medium hover:bg-[#0c6143] disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Save
                      </button>
                    </form>
                  )}

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-800">Internal Notes</div>
                    {(inf.internalNotes || []).map((n: any) => (
                      <div key={n.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs">
                        <div className="text-slate-800">{n.note}</div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          {n.authorName} ({n.authorRole}) · {new Date(n.createdAt).toLocaleString('en-IN')}
                        </div>
                      </div>
                    ))}
                    {(inf.internalNotes || []).length === 0 && (
                      <div className="text-xs text-slate-400">No internal notes recorded.</div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-slate-400" /> Account Activity Log
                    </div>
                    {(detail.auditLogs || []).slice(0, 12).map((a: any) => (
                      <div key={a.id} className="p-2.5 rounded-lg border border-slate-100 text-xs flex items-start justify-between gap-2">
                        <div>
                          <div className="font-medium text-slate-800">{a.detail}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {a.actorName} ({a.actorRole})
                          </div>
                        </div>
                        <span className="text-[10px] text-slate-400 whitespace-nowrap tabular-nums">
                          {new Date(a.createdAt).toLocaleDateString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
