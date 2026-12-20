import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  LayoutDashboard,
  Users,
  Link2,
  Megaphone,
  ShoppingBag,
  Percent,
  Wallet,
  CreditCard,
  Trophy,
  Bell,
  UserCircle,
  ShieldAlert,
  FileSpreadsheet,
  Settings,
  Scale,
  History,
  Plus,
  Copy,
  Check,
  QrCode,
  Share2,
  Download,
  RefreshCw,
  Search,
  AlertTriangle,
  CheckCircle2,
  X,
  Eye,
  Calculator,
  Lock,
  MinusCircle,
  Sparkles,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import {
  affiliateApi,
  type AffiliateDashboardResponse,
  type AffiliatePreviewScope,
  type CampaignWithPerf,
  type FinancialLiabilitySummary,
  type InfluencerListItem,
} from '../../services/affiliateService';
import type {
  AffiliateReportType,
  CommissionPriorityTier,
  CommissionRuleRecord,
  CommissionRuleVersionRecord,
  CommissionType,
  DeductionType,
  FraudFlagRecord,
  InfluencerAuditLogRecord,
  InfluencerGlobalSettings,
  InfluencerManagerRecord,
  InfluencerNotificationRecord,
  PayoutMethod,
  PayoutRequestRecord,
  ReferralLinkRecord,
  LeaderboardEntry,
} from '../../types/influencerAffiliate';
import { formatINR } from '../../utils/currency';
import { claimOrLoginAdminServer, fetchAdminServerAuthStatus, getAdminServerToken } from '../../utils/adminServerAuth';
import { AffiliateCharts } from './AffiliateCharts';
import { InfluencerDetailDrawer } from './InfluencerDetailDrawer';

interface InfluencerAffiliateHubProps {
  forcedMode?: 'influencer' | 'manager' | 'admin';
  embeddedInReferrals?: boolean;
}

type HubSection =
  | 'dashboard'
  | 'influencers'
  | 'links'
  | 'campaigns'
  | 'orders'
  | 'commissions'
  | 'deductions'
  | 'wallet'
  | 'payouts'
  | 'leaderboard'
  | 'fraud'
  | 'reports'
  | 'notifications'
  | 'profile'
  | 'managers'
  | 'settings'
  | 'liability'
  | 'audit';

const DATE_PRESETS = [
  { id: 'all_time', label: 'All time' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'last_7_days', label: 'Last 7 days' },
  { id: 'last_30_days', label: 'Last 30 days' },
  { id: 'this_month', label: 'This month' },
  { id: 'last_month', label: 'Last month' },
  { id: 'this_quarter', label: 'This quarter' },
  { id: 'custom', label: 'Custom range' },
];

const REPORT_CATALOG: Array<{ id: AffiliateReportType; title: string; desc: string; adminOnly?: boolean }> = [
  { id: 'influencer_performance', title: 'Influencer Performance Report', desc: 'Clicks, orders, sales, gross commission, deductions, available & paid per influencer.' },
  { id: 'click_analytics', title: 'Click & Funnel Analytics Report', desc: 'Referral link clicks, unique visits, returning visitors, cart & checkout funnel.' },
  { id: 'order_attribution', title: 'Order Conversion & Attribution Report', desc: 'Order-level attribution method, payment status, refunds and net sales.' },
  { id: 'commission_statement', title: 'Commission Earned Statement', desc: 'Detailed commission transactions with matched priority tier, rule name and status.' },
  { id: 'deduction_statement', title: 'Deductions & Adjustments Report', desc: 'All manual/automated deductions, penalties, return reversals and bonuses.' },
  { id: 'payout_report', title: 'Payout History & UTR Ledger', desc: 'Withdrawal requests, TDS deductions, net payable, UTR numbers and status.' },
  { id: 'pending_liabilities', title: 'Pending Financial Liabilities', desc: 'Outstanding available, pending and locked payout liabilities per influencer.', adminOnly: true },
  { id: 'product_category_sales', title: 'Category-Wise Sales & Commission', desc: 'Revenue, order count and commission spend grouped by electronics category.' },
  { id: 'campaign_roi', title: 'Campaign ROI Report', desc: 'Budget vs spend, clicks, orders, attributed revenue and ROI % per campaign.' },
  { id: 'manager_performance', title: 'Manager Portfolio Performance', desc: 'Assigned influencer count, sales generated and commission managed per manager.', adminOnly: true },
];

const COMMISSION_TYPES: Array<{ id: CommissionType; label: string }> = [
  { id: 'percentage', label: 'Percentage (%)' },
  { id: 'fixed_per_order', label: 'Fixed per order (₹)' },
  { id: 'fixed_per_product', label: 'Fixed per product (₹)' },
  { id: 'category_based', label: 'Category-based (%)' },
  { id: 'product_based', label: 'Product-based (%)' },
  { id: 'tier_based', label: 'Tiered sales slab (%)' },
  { id: 'first_order_bonus', label: 'First customer order (%)' },
  { id: 'repeat_order', label: 'Repeat customer order (%)' },
  { id: 'campaign_specific', label: 'Campaign specific (%)' },
  { id: 'performance_bonus', label: 'Performance bonus (%)' },
];

const DEDUCTION_TYPES: Array<{ id: DeductionType; label: string; defaultDir: 'debit' | 'credit' }> = [
  { id: 'customer_cancellation', label: 'Customer cancellation reversal', defaultDir: 'debit' },
  { id: 'product_return', label: 'Product return reversal', defaultDir: 'debit' },
  { id: 'partial_return', label: 'Partial return deduction', defaultDir: 'debit' },
  { id: 'refund', label: 'Partial / Full refund adjustment', defaultDir: 'debit' },
  { id: 'fraudulent_order', label: 'Fraudulent order penalty', defaultDir: 'debit' },
  { id: 'invalid_referral', label: 'Invalid referral adjustment', defaultDir: 'debit' },
  { id: 'duplicate_transaction', label: 'Duplicate transaction correction', defaultDir: 'debit' },
  { id: 'tax_withholding', label: 'TDS / Statutory tax withholding', defaultDir: 'debit' },
  { id: 'promotional_cost_recovery', label: 'Sample / Promo cost recovery', defaultDir: 'debit' },
  { id: 'manual_adjustment', label: 'Manual debit adjustment', defaultDir: 'debit' },
  { id: 'performance_bonus', label: 'Target / Performance bonus credit', defaultDir: 'credit' },
  { id: 'other', label: 'Other documented adjustment', defaultDir: 'credit' },
];

export const InfluencerAffiliateHub: React.FC<InfluencerAffiliateHubProps> = ({
  forcedMode,
  embeddedInReferrals = false,
}) => {
  const { currentRole, currentUser, categories, products } = useStore();
  const { confirmAction } = useActionConfirmation();

  const effectiveMode: 'influencer' | 'manager' | 'admin' = useMemo(() => {
    if (forcedMode) return forcedMode;
    if (currentRole === 'influencer') return 'influencer';
    if (currentRole === 'influencer_manager') return 'manager';
    return 'admin';
  }, [forcedMode, currentRole]);

  const isSuperAdminAccount = currentUser.role === 'super_admin';
  const [previewPersona, setPreviewPersona] = useState<'default' | 'influencer' | 'influencer_manager'>(
    forcedMode === 'influencer' ? 'influencer' : forcedMode === 'manager' ? 'influencer_manager' : 'default'
  );
  const [previewTargetId, setPreviewTargetId] = useState<string>('');

  const previewScope: AffiliatePreviewScope | undefined = useMemo(() => {
    if (!isSuperAdminAccount) return undefined;
    if (previewPersona === 'default') return undefined;
    return {
      role: previewPersona,
      userId: previewTargetId || undefined,
    };
  }, [isSuperAdminAccount, previewPersona, previewTargetId]);

  const activeRoleView: 'influencer' | 'manager' | 'admin' = useMemo(() => {
    if (previewPersona === 'influencer') return 'influencer';
    if (previewPersona === 'influencer_manager') return 'manager';
    return effectiveMode;
  }, [previewPersona, effectiveMode]);

  const [section, setSection] = useState<HubSection>('dashboard');
  const [loading, setLoading] = useState(true);
  const [authNeeded, setAuthNeeded] = useState(false);
  const [authMode, setAuthMode] = useState<'claim' | 'login'>('login');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  // Filters
  const [datePreset, setDatePreset] = useState('all_time');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [filterCampaignId, setFilterCampaignId] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterLinkId, setFilterLinkId] = useState('all');
  const [filterInfluencerId, setFilterInfluencerId] = useState('all');
  const [infSearch, setInfSearch] = useState('');
  const [infStatusFilter, setInfStatusFilter] = useState('all');
  const [leaderboardSort, setLeaderboardSort] = useState<'revenue' | 'deliveredOrders' | 'conversionRate' | 'commissionEarned' | 'clicks'>('revenue');

  // Core Data State
  const [dashboard, setDashboard] = useState<AffiliateDashboardResponse | null>(null);
  const [influencers, setInfluencers] = useState<InfluencerListItem[]>([]);
  const [managers, setManagers] = useState<InfluencerManagerRecord[]>([]);
  const [links, setLinks] = useState<ReferralLinkRecord[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignWithPerf[]>([]);
  const [rules, setRules] = useState<CommissionRuleRecord[]>([]);
  const [ruleVersions, setRuleVersions] = useState<CommissionRuleVersionRecord[]>([]);
  const [payouts, setPayouts] = useState<PayoutRequestRecord[]>([]);
  const [fraudFlags, setFraudFlags] = useState<FraudFlagRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [notifications, setNotifications] = useState<InfluencerNotificationRecord[]>([]);
  const [liability, setLiability] = useState<FinancialLiabilitySummary | null>(null);
  const [auditLogs, setAuditLogs] = useState<InfluencerAuditLogRecord[]>([]);
  const [settingsForm, setSettingsForm] = useState<InfluencerGlobalSettings | null>(null);

  // Interactive UI states
  const [drawerInfluencerId, setDrawerInfluencerId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrModal, setQrModal] = useState<{ code: string; url: string; dataUrl: string } | null>(null);
  const [exportBusy, setExportBusy] = useState<string | null>(null);

  // Modals / Inline Forms
  const [showCreateInfluencer, setShowCreateInfluencer] = useState(false);
  const [newInf, setNewInf] = useState({
    name: '',
    email: '',
    mobile: '',
    defaultReferralCode: '',
    groupName: 'Standard',
    tierLevel: 'Bronze' as 'Bronze' | 'Silver' | 'Gold' | 'Platinum',
    assignedManagerId: '',
    upiId: '',
    primaryPlatform: 'Instagram',
    totalFollowers: 25000,
  });

  const [newLink, setNewLink] = useState({
    influencerId: '',
    referralCode: '',
    targetType: 'product' as 'storefront' | 'product' | 'category' | 'landing_page' | 'branch',
    sourceUrl: '',
    targetValue: '',
    utmSource: 'instagram',
    utmMedium: 'reel',
    utmCampaign: '',
    campaignId: '',
  });
  const [lastCreatedLink, setLastCreatedLink] = useState<ReferralLinkRecord | null>(null);

  const [newRule, setNewRule] = useState({
    id: '',
    name: '',
    priorityTier: 2 as CommissionPriorityTier,
    commissionType: 'percentage' as CommissionType,
    rateOrAmount: 6,
    maxCommissionCap: 1500,
    minOrderValue: 499,
    influencerId: '',
    categoryName: '',
    productId: '',
    campaignId: '',
    influencerGroup: '',
    changeReason: '',
  });

  const [simForm, setSimForm] = useState({
    influencerId: '',
    category: 'Smartphones',
    productName: 'Sample Smartphone',
    unitPrice: 14999,
    quantity: 1,
    isFirstCustomerOrder: true,
    campaignId: '',
  });
  const [simResult, setSimResult] = useState<any | null>(null);

  const [adjForm, setAdjForm] = useState({
    influencerId: '',
    deductionType: 'performance_bonus' as DeductionType,
    direction: 'credit' as 'debit' | 'credit',
    calcMode: 'fixed' as 'fixed' | 'percentage',
    value: 500,
    baseAmount: 0,
    relatedOrderId: '',
    reason: '',
    notes: '',
  });

  const [newCampaign, setNewCampaign] = useState({
    name: '',
    description: '',
    commissionType: 'percentage' as 'percentage' | 'fixed_per_order' | 'fixed_per_product',
    commissionValue: 7,
    budget: 50000,
    maxCommissionCap: 2500,
    eligibleCategories: '' as string,
    discountCouponCodes: '' as string,
  });

  const [withdrawForm, setWithdrawForm] = useState({
    amount: 500,
    payoutMethod: 'upi' as PayoutMethod,
  });

  const [utrInputs, setUtrInputs] = useState<Record<string, string>>({});
  const [rejectInputs, setRejectInputs] = useState<Record<string, string>>({});
  const [fraudNotes, setFraudNotes] = useState<Record<string, string>>({});

  const [newManager, setNewManager] = useState({
    name: '',
    email: '',
    mobile: '',
    canViewAllInfluencers: false,
    canApprovePayouts: true,
    maxPayoutApprovalLimit: 25000,
    canConfigureCommissions: true,
    canCreateDeductions: true,
  });

  const [profileForm, setProfileForm] = useState({
    name: '',
    mobile: '',
    instagram: '',
    youtube: '',
    payoutMethod: 'upi' as PayoutMethod,
    upiId: '',
    bankAccountHolder: '',
    bankName: '',
    bankAccountMasked: '',
    bankIfsc: '',
    gstin: '',
  });

  // Sync forcedMode changes (e.g. RoleSwitcherBanner switch)
  useEffect(() => {
    if (forcedMode === 'influencer') {
      setPreviewPersona('influencer');
      setSection('dashboard');
    } else if (forcedMode === 'manager') {
      setPreviewPersona('influencer_manager');
      setSection('dashboard');
    } else if (forcedMode === 'admin') {
      setPreviewPersona('default');
    }
  }, [forcedMode]);

  const loadAllData = useCallback(async () => {
    setLoading(true);
    try {
      const filters = {
        datePreset,
        from: datePreset === 'custom' ? dateFrom : undefined,
        to: datePreset === 'custom' ? dateTo : undefined,
        campaignId: filterCampaignId,
        category: filterCategory,
        linkId: filterLinkId,
        influencerId: filterInfluencerId,
      };

      const [dashRes, infRes, linkRes, campRes, ruleRes, payRes, lbRes, notifRes] = await Promise.all([
        affiliateApi.getDashboard(filters, previewScope),
        affiliateApi.listInfluencers({}, previewScope),
        affiliateApi.listLinks(undefined, previewScope),
        affiliateApi.listCampaigns(previewScope),
        affiliateApi.listCommissionRules(previewScope),
        affiliateApi.listPayouts(undefined, previewScope),
        affiliateApi.getLeaderboard({ sortBy: leaderboardSort }, previewScope),
        affiliateApi.listNotifications(previewScope),
      ]);

      setAuthNeeded(false);
      setDashboard(dashRes);
      setSettingsForm(dashRes.settings);
      setInfluencers(infRes.influencers || []);
      setLinks(linkRes.links || []);
      setCampaigns(campRes.campaigns || []);
      setRules(ruleRes.rules || []);
      setPayouts(payRes.payouts || []);
      setLeaderboard(lbRes.leaderboard || []);
      setNotifications(notifRes.notifications || []);

      if (infRes.influencers?.length) {
        const firstInf = infRes.influencers[0];
        setSimForm((prev) => (prev.influencerId ? prev : { ...prev, influencerId: firstInf.id }));
        setAdjForm((prev) => (prev.influencerId ? prev : { ...prev, influencerId: firstInf.id }));
        setNewLink((prev) => (prev.influencerId ? prev : { ...prev, influencerId: firstInf.id }));
        if (dashRes.actor.role === 'influencer') {
          const selfInf = infRes.influencers.find((i) => i.id === dashRes.actor.influencerId) || firstInf;
          if (selfInf) {
            setProfileForm({
              name: selfInf.name || '',
              mobile: selfInf.mobile || '',
              instagram: selfInf.socialLinks?.instagram || '',
              youtube: selfInf.socialLinks?.youtube || '',
              payoutMethod: selfInf.payoutMethod || 'upi',
              upiId: selfInf.upiId || '',
              bankAccountHolder: selfInf.bankAccountHolder || '',
              bankName: selfInf.bankName || '',
              bankAccountMasked: selfInf.bankAccountMasked || '',
              bankIfsc: selfInf.bankIfsc || '',
              gstin: selfInf.gstin || '',
            });
          }
        }
      }

      // Admin & manager scoped endpoints
      if (dashRes.actor.role !== 'influencer') {
        const [mgrRes, fraudRes, verRes] = await Promise.all([
          affiliateApi.listManagers(previewScope).catch(() => ({ managers: [] })),
          affiliateApi.listFraudFlags(previewScope).catch(() => ({ flags: [] })),
          affiliateApi.listCommissionRuleVersions(undefined, previewScope).catch(() => ({ versions: [] })),
        ]);
        setManagers(mgrRes.managers || []);
        setFraudFlags(fraudRes.flags || []);
        setRuleVersions(verRes.versions || []);

        if (['super_admin', 'finance_admin', 'finance_manager'].includes(dashRes.actor.role)) {
          const [liabRes, auditRes] = await Promise.all([
            affiliateApi.getLiability(previewScope).catch(() => null),
            affiliateApi.listAuditLogs(150, previewScope).catch(() => ({ logs: [] })),
          ]);
          if (liabRes?.liability) setLiability(liabRes.liability);
          setAuditLogs(auditRes.logs || []);
        }
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.includes('401') || msg.toLowerCase().includes('authentication') || msg.toLowerCase().includes('bearer') || !getAdminServerToken()) {
        setAuthNeeded(true);
        fetchAdminServerAuthStatus()
          .then((st) => setAuthMode(st.isClaimed ? 'login' : 'claim'))
          .catch(() => {});
      } else {
        notify('error', msg || 'Failed to load affiliate dashboard data.');
      }
    } finally {
      setLoading(false);
    }
  }, [datePreset, dateFrom, dateTo, filterCampaignId, filterCategory, filterLinkId, filterInfluencerId, leaderboardSort, previewScope]);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);

  const handleUnlockSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcodeInput.trim()) return;
    setUnlocking(true);
    try {
      const res = await claimOrLoginAdminServer(authMode, passcodeInput.trim());
      if (!res.ok) {
        notify('error', res.message);
      } else {
        setPasscodeInput('');
        setAuthNeeded(false);
        notify('success', 'Server session unlocked.');
        await loadAllData();
      }
    } finally {
      setUnlocking(false);
    }
  };

  const copyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const openQrCode = async (code: string, url: string) => {
    try {
      const dataUrl = await QRCode.toDataURL(url, { width: 280, margin: 2 });
      setQrModal({ code, url, dataUrl });
    } catch {
      notify('error', 'Could not generate QR code.');
    }
  };

  const handleExport = async (reportType: AffiliateReportType, format: 'xlsx' | 'csv') => {
    const key = `${reportType}:${format}`;
    setExportBusy(key);
    try {
      await affiliateApi.downloadReport(
        {
          reportType,
          format,
          datePreset,
          from: datePreset === 'custom' ? dateFrom : undefined,
          to: datePreset === 'custom' ? dateTo : undefined,
          influencerId: filterInfluencerId,
          category: filterCategory,
          campaignId: filterCampaignId,
        },
        previewScope
      );
      notify('success', `Downloaded ${reportType.replace(/_/g, ' ')} (${format.toUpperCase()}).`);
    } catch (err: any) {
      notify('error', err?.message || 'Report export failed.');
    } finally {
      setExportBusy(null);
    }
  };

  const handleCreateInfluencer = (e: React.FormEvent) => {
    e.preventDefault();
    void confirmAction({
      action: `create influencer partner "${newInf.name || newInf.email}"`,
      module: 'influencer_affiliate',
      targetId: newInf.email || newInf.mobile,
      onConfirm: async () => {
        try {
          await affiliateApi.createInfluencer(
            {
              name: newInf.name,
              email: newInf.email,
              mobile: newInf.mobile,
              defaultReferralCode: newInf.defaultReferralCode || undefined,
              groupName: newInf.groupName,
              tierLevel: newInf.tierLevel,
              assignedManagerId: newInf.assignedManagerId || undefined,
              upiId: newInf.upiId || undefined,
              audienceDetails: {
                primaryPlatform: newInf.primaryPlatform,
                totalFollowers: Number(newInf.totalFollowers) || 0,
                niche: 'Electronics',
                topCities: [],
                engagementRatePct: 4.5,
              },
            },
            previewScope
          );
          setShowCreateInfluencer(false);
          setNewInf({
            name: '',
            email: '',
            mobile: '',
            defaultReferralCode: '',
            groupName: 'Standard',
            tierLevel: 'Bronze',
            assignedManagerId: '',
            upiId: '',
            primaryPlatform: 'Instagram',
            totalFollowers: 25000,
          });
          notify('success', 'Influencer created and default referral link issued.');
          await loadAllData();
          return { success: true, message: 'Influencer created.' };
        } catch (err: any) {
          notify('error', err?.message || 'Could not create influencer.');
          throw err;
        }
      },
    });
  };

  const resolveProductFromUrlOrId = useCallback(
    (rawInput: string) => {
      const trimmed = rawInput.trim();
      if (!trimmed) return { product: undefined, extractedId: '' };
      let candidateId = trimmed;
      try {
        const origin = typeof window !== 'undefined' ? window.location.origin : 'https://javedelectronics.in';
        const urlStr = /^https?:\/\//i.test(trimmed)
          ? trimmed
          : trimmed.startsWith('/')
            ? `${origin}${trimmed}`
            : trimmed.includes('.') && trimmed.includes('/')
              ? `https://${trimmed}`
              : '';
        if (urlStr) {
          const parsed = new URL(urlStr);
          const qp =
            parsed.searchParams.get('product') ||
            parsed.searchParams.get('productId') ||
            parsed.searchParams.get('sku') ||
            parsed.searchParams.get('p');
          const pathMatch = parsed.pathname.match(/\/(?:product|products|item|p)\/([^/?#]+)/i);
          candidateId = (qp || (pathMatch ? decodeURIComponent(pathMatch[1]) : '')).trim();
        }
      } catch {
        // Treat as raw ID / SKU
      }
      if (!candidateId) return { product: undefined, extractedId: '' };
      const norm = candidateId.toLowerCase();
      const matched = (products || []).find((p) => {
        const slug = p.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
        return (
          p.id.toLowerCase() === norm ||
          p.sku.toLowerCase() === norm ||
          slug === norm ||
          p.name.toLowerCase() === norm
        );
      });
      return { product: matched, extractedId: matched?.id || candidateId };
    },
    [products]
  );

  const parsedLinkProduct = useMemo(
    () => resolveProductFromUrlOrId(newLink.sourceUrl || newLink.targetValue),
    [newLink.sourceUrl, newLink.targetValue, resolveProductFromUrlOrId]
  );

  const handleSelectProductForLink = (productId: string) => {
    if (!productId) {
      setNewLink((p) => ({ ...p, targetValue: '', sourceUrl: '' }));
      return;
    }
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://javedelectronics.in';
    setNewLink((p) => ({
      ...p,
      targetType: 'product',
      targetValue: productId,
      sourceUrl: `${origin}/?product=${encodeURIComponent(productId)}`,
    }));
  };

  const handleProductUrlChange = (value: string) => {
    const { product, extractedId } = resolveProductFromUrlOrId(value);
    setNewLink((p) => ({
      ...p,
      sourceUrl: value,
      targetType: extractedId ? 'product' : p.targetType,
      targetValue: product?.id || extractedId || p.targetValue,
    }));
  };

  const handleShareTrackingUrl = async (url: string, label?: string) => {
    const shareText = label ? `${label} — ${url}` : url;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: label || 'JEmart Product', url });
        return;
      } catch {
        // User cancelled or share unavailable; fall back to copy
      }
    }
    copyText(`share:${url}`, url);
    notify('success', `Link copied: ${shareText.slice(0, 60)}`);
  };

  const handleCreateLink = (e: React.FormEvent) => {
    e.preventDefault();
    void confirmAction({
      action: `generate tracked referral link${parsedLinkProduct.product ? ` for "${parsedLinkProduct.product.name}"` : ''}`,
      module: 'influencer_affiliate',
      targetId: parsedLinkProduct.extractedId || newLink.referralCode || 'new_link',
      onConfirm: async () => {
        try {
          const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
          const isProductTarget = newLink.targetType === 'product' || Boolean(newLink.sourceUrl.trim());
          const resolvedProdId = isProductTarget
            ? parsedLinkProduct.extractedId || newLink.targetValue.trim() || undefined
            : undefined;
          const res = await affiliateApi.createLink(
            {
              influencerId: activeRoleView === 'influencer' ? undefined : newLink.influencerId,
              referralCode: newLink.referralCode || undefined,
              targetType: isProductTarget ? 'product' : newLink.targetType,
              sourceUrl: newLink.sourceUrl.trim() || undefined,
              baseOrigin: origin,
              targetProductId: resolvedProdId,
              targetProductName: parsedLinkProduct.product?.name,
              targetCategory: newLink.targetType === 'category' ? newLink.targetValue || undefined : undefined,
              targetBranchId: newLink.targetType === 'branch' ? newLink.targetValue || undefined : undefined,
              customLandingPage: newLink.targetType === 'landing_page' ? newLink.targetValue || undefined : undefined,
              utmSource: newLink.utmSource,
              utmMedium: newLink.utmMedium,
              utmCampaign: newLink.utmCampaign || undefined,
              campaignId: newLink.campaignId || undefined,
            },
            previewScope
          );
          setLastCreatedLink(res.link);
          setNewLink((p) => ({ ...p, referralCode: '', sourceUrl: '', targetValue: '', utmCampaign: '' }));
          notify('success', 'Tracked referral link generated.');
          await loadAllData();
          return { success: true, message: 'Tracked referral link generated.' };
        } catch (err: any) {
          notify('error', err?.message || 'Failed to create referral link.');
          throw err;
        }
      },
    });
  };

  const handleSaveRule = (e: React.FormEvent) => {
    e.preventDefault();
    void confirmAction({
      action: `${newRule.id ? 'update' : 'create'} affiliate commission rule "${newRule.name || `Rule P${newRule.priorityTier}`}"`,
      module: 'influencer_affiliate',
      targetId: newRule.id || newRule.name || `P${newRule.priorityTier}`,
      onConfirm: async () => {
        try {
          await affiliateApi.saveCommissionRule(
            {
              id: newRule.id || undefined,
              name: newRule.name || `Rule P${newRule.priorityTier}`,
              priorityTier: newRule.priorityTier,
              commissionType: newRule.commissionType,
              rateOrAmount: Number(newRule.rateOrAmount),
              maxCommissionCap: Number(newRule.maxCommissionCap) || undefined,
              minOrderValue: Number(newRule.minOrderValue) || 0,
              influencerId: newRule.influencerId || undefined,
              categoryName: newRule.categoryName || undefined,
              productId: newRule.productId || undefined,
              campaignId: newRule.campaignId || undefined,
              influencerGroup: newRule.influencerGroup || undefined,
              changeReason: newRule.changeReason || undefined,
            },
            previewScope
          );
          setNewRule({
            id: '',
            name: '',
            priorityTier: 2,
            commissionType: 'percentage',
            rateOrAmount: 6,
            maxCommissionCap: 1500,
            minOrderValue: 499,
            influencerId: '',
            categoryName: '',
            productId: '',
            campaignId: '',
            influencerGroup: '',
            changeReason: '',
          });
          notify('success', 'Commission rule saved with version tracking.');
          await loadAllData();
          return { success: true, message: 'Commission rule saved.' };
        } catch (err: any) {
          notify('error', err?.message || 'Failed to save commission rule.');
          throw err;
        }
      },
    });
  };

  const handleRunSimulator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simForm.influencerId) return;
    try {
      const orderTotal = Number(simForm.unitPrice) * Number(simForm.quantity);
      const res = await affiliateApi.previewCommission(
        {
          influencerId: simForm.influencerId,
          orderTotal,
          isFirstCustomerOrder: simForm.isFirstCustomerOrder,
          campaignId: simForm.campaignId || undefined,
          items: [
            {
              productId: 'SIM-SKU-01',
              productName: simForm.productName,
              category: simForm.category,
              quantity: Number(simForm.quantity) || 1,
              unitPrice: Number(simForm.unitPrice) || 0,
              lineTotal: orderTotal,
            },
          ],
        },
        previewScope
      );
      setSimResult(res.preview);
    } catch (err: any) {
      notify('error', err?.message || 'Simulation failed.');
    }
  };

  const handlePostAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    void confirmAction({
      action: `post ${adjForm.direction} wallet adjustment (${adjForm.deductionType.replace(/_/g, ' ')})`,
      module: 'influencer_affiliate',
      targetId: adjForm.influencerId,
      variant: adjForm.direction === 'debit' ? 'danger' : 'default',
      onConfirm: async () => {
        try {
          await affiliateApi.createAdjustment(
            {
              influencerId: adjForm.influencerId,
              deductionType: adjForm.deductionType,
              direction: adjForm.direction,
              calcMode: adjForm.calcMode,
              value: Number(adjForm.value),
              baseAmount: adjForm.calcMode === 'percentage' ? Number(adjForm.baseAmount) : undefined,
              relatedOrderId: adjForm.relatedOrderId || undefined,
              reason: adjForm.reason,
              notes: adjForm.notes || undefined,
            },
            previewScope
          );
          setAdjForm((p) => ({ ...p, reason: '', notes: '', relatedOrderId: '' }));
          notify('success', 'Adjustment posted to immutable wallet ledger.');
          await loadAllData();
          return { success: true, message: 'Adjustment posted.' };
        } catch (err: any) {
          notify('error', err?.message || 'Failed to post adjustment.');
          throw err;
        }
      },
    });
  };

  const handleCreateCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    void confirmAction({
      action: `launch affiliate promotional campaign "${newCampaign.name}"`,
      module: 'influencer_affiliate',
      targetId: newCampaign.name || 'new_campaign',
      onConfirm: async () => {
        try {
          await affiliateApi.saveCampaign(
            {
              name: newCampaign.name,
              description: newCampaign.description,
              commissionType: newCampaign.commissionType,
              commissionValue: Number(newCampaign.commissionValue),
              budget: Number(newCampaign.budget),
              maxCommissionCap: Number(newCampaign.maxCommissionCap) || undefined,
              eligibleCategories: newCampaign.eligibleCategories
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
              discountCouponCodes: newCampaign.discountCouponCodes
                .split(',')
                .map((s) => s.trim().toUpperCase())
                .filter(Boolean),
            },
            previewScope
          );
          setNewCampaign({
            name: '',
            description: '',
            commissionType: 'percentage',
            commissionValue: 7,
            budget: 50000,
            maxCommissionCap: 2500,
            eligibleCategories: '',
            discountCouponCodes: '',
          });
          notify('success', 'Promotional campaign launched and influencers notified.');
          await loadAllData();
          return { success: true, message: 'Campaign launched.' };
        } catch (err: any) {
          notify('error', err?.message || 'Failed to launch campaign.');
          throw err;
        }
      },
    });
  };

  const handleRequestPayout = (e: React.FormEvent) => {
    e.preventDefault();
    void confirmAction({
      action: `submit affiliate withdrawal request of ${formatINR(Number(withdrawForm.amount) || 0)}`,
      module: 'influencer_affiliate',
      targetId: 'affiliate_withdrawal',
      onConfirm: async () => {
        try {
          await affiliateApi.requestPayout(
            {
              amount: Number(withdrawForm.amount),
              payoutMethod: withdrawForm.payoutMethod,
            },
            previewScope
          );
          notify('success', 'Withdrawal request submitted and funds locked.');
          await loadAllData();
          return { success: true, message: 'Withdrawal request submitted.' };
        } catch (err: any) {
          notify('error', err?.message || 'Withdrawal request failed.');
          throw err;
        }
      },
    });
  };

  const handleReviewPayout = (
    payoutId: string,
    action: 'manager_approve' | 'admin_approve' | 'reject' | 'mark_processing' | 'mark_paid' | 'mark_failed' | 'retry'
  ) => {
    const isDestructive = action === 'reject' || action === 'mark_failed';
    void confirmAction({
      action: `${action.replace(/_/g, ' ')} affiliate payout ${payoutId}`,
      module: 'influencer_affiliate',
      targetId: payoutId,
      variant: isDestructive ? 'danger' : 'default',
      onConfirm: async () => {
        try {
          await affiliateApi.reviewPayout(
            payoutId,
            {
              action,
              utrNumber: action === 'mark_paid' ? utrInputs[payoutId] || '' : undefined,
              reason: action === 'reject' || action === 'mark_failed' ? rejectInputs[payoutId] || 'Reviewed by ops' : undefined,
            },
            previewScope
          );
          notify('success', `Payout updated (${action.replace(/_/g, ' ')}).`);
          await loadAllData();
          return { success: true, message: `Payout ${action.replace(/_/g, ' ')}.` };
        } catch (err: any) {
          notify('error', err?.message || 'Payout action failed.');
          throw err;
        }
      },
    });
  };

  const handleResolveFraud = (flagId: string, status: 'cleared_legitimate' | 'confirmed_fraud') => {
    void confirmAction({
      action: `mark affiliate fraud flag ${flagId} as ${status.replace(/_/g, ' ')}`,
      module: 'influencer_affiliate',
      targetId: flagId,
      variant: status === 'confirmed_fraud' ? 'danger' : 'default',
      onConfirm: async () => {
        try {
          await affiliateApi.resolveFraudFlag(
            flagId,
            {
              status,
              resolutionNotes: fraudNotes[flagId] || (status === 'cleared_legitimate' ? 'Verified legitimate order' : 'Confirmed policy violation'),
            },
            previewScope
          );
          notify('success', `Fraud flag marked ${status.replace(/_/g, ' ')}.`);
          await loadAllData();
          return { success: true, message: `Fraud flag updated.` };
        } catch (err: any) {
          notify('error', err?.message || 'Could not resolve fraud flag.');
          throw err;
        }
      },
    });
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    void confirmAction({
      action: 'update global influencer & affiliate program policy settings',
      module: 'influencer_affiliate',
      targetId: 'affiliate_global_settings',
      onConfirm: async () => {
        try {
          await affiliateApi.updateSettings(settingsForm, previewScope);
          notify('success', 'Global affiliate policy saved.');
          await loadAllData();
          return { success: true, message: 'Global affiliate policy saved.' };
        } catch (err: any) {
          notify('error', err?.message || 'Failed to update global settings.');
          throw err;
        }
      },
    });
  };

  const handleCreateManager = (e: React.FormEvent) => {
    e.preventDefault();
    void confirmAction({
      action: `add influencer manager "${newManager.name || newManager.email}"`,
      module: 'influencer_affiliate',
      targetId: newManager.email || newManager.name,
      onConfirm: async () => {
        try {
          await affiliateApi.createManager(newManager, previewScope);
          setNewManager({
            name: '',
            email: '',
            mobile: '',
            canViewAllInfluencers: false,
            canApprovePayouts: true,
            maxPayoutApprovalLimit: 25000,
            canConfigureCommissions: true,
            canCreateDeductions: true,
          });
          notify('success', 'Influencer manager added.');
          await loadAllData();
          return { success: true, message: 'Influencer manager added.' };
        } catch (err: any) {
          notify('error', err?.message || 'Failed to create manager.');
          throw err;
        }
      },
    });
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const selfId = dashboard?.actor?.influencerId || influencers[0]?.id;
    if (!selfId) return;
    void confirmAction({
      action: 'update influencer profile and payout bank/UPI details',
      module: 'influencer_affiliate',
      targetId: selfId,
      onConfirm: async () => {
        try {
          await affiliateApi.updateInfluencer(
            selfId,
            {
              name: profileForm.name,
              mobile: profileForm.mobile,
              socialLinks: {
                instagram: profileForm.instagram || undefined,
                youtube: profileForm.youtube || undefined,
              },
              payoutMethod: profileForm.payoutMethod,
              upiId: profileForm.upiId || undefined,
              bankAccountHolder: profileForm.bankAccountHolder || undefined,
              bankName: profileForm.bankName || undefined,
              bankAccountMasked: profileForm.bankAccountMasked || undefined,
              bankIfsc: profileForm.bankIfsc || undefined,
              gstin: profileForm.gstin || undefined,
            },
            previewScope
          );
          notify('success', 'Profile & payout details updated.');
          await loadAllData();
          return { success: true, message: 'Profile updated.' };
        } catch (err: any) {
          notify('error', err?.message || 'Profile update failed.');
          throw err;
        }
      },
    });
  };

  // Filtered influencers for directory table
  const filteredInfluencers = useMemo(() => {
    const q = infSearch.trim().toLowerCase();
    return influencers.filter((inf) => {
      if (infStatusFilter !== 'all' && inf.status !== infStatusFilter) return false;
      if (!q) return true;
      return (
        inf.name.toLowerCase().includes(q) ||
        inf.influencerCode.toLowerCase().includes(q) ||
        inf.email.toLowerCase().includes(q) ||
        inf.mobile.includes(q)
      );
    });
  }, [influencers, infSearch, infStatusFilter]);

  const categoryNames = useMemo(() => {
    const set = new Set<string>(['Smartphones', 'Audio', 'Laptops', 'Smart Home', 'Accessories', 'Home Appliances']);
    (categories || []).forEach((c) => {
      if (c?.name) set.add(c.name);
    });
    return Array.from(set);
  }, [categories]);

  const unreadNotifs = notifications.filter((n) => !n.isRead).length;
  const openFraudCount = fraudFlags.filter((f) => f.status === 'open' || f.status === 'under_review').length;
  const pendingPayoutCount = payouts.filter((p) => ['requested', 'manager_approved', 'admin_approved', 'processing'].includes(p.status)).length;

  // Navigation structure tailored strictly per role
  const navItems: Array<{ id: HubSection; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> =
    useMemo(() => {
      if (activeRoleView === 'influencer') {
        return [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'links', label: 'Referral Links', icon: Link2 },
          { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
          { id: 'orders', label: 'Orders', icon: ShoppingBag },
          { id: 'commissions', label: 'Commission', icon: Percent },
          { id: 'wallet', label: 'Wallet', icon: Wallet },
          { id: 'payouts', label: 'Withdrawals', icon: CreditCard },
          { id: 'leaderboard', label: 'Performance', icon: Trophy },
          { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifs },
          { id: 'profile', label: 'Profile & KYC', icon: UserCircle },
        ];
      }
      const base: Array<{ id: HubSection; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
        { id: 'dashboard', label: 'Analytics', icon: LayoutDashboard },
        { id: 'influencers', label: 'Influencers', icon: Users, badge: influencers.length },
        { id: 'links', label: 'Referral Links', icon: Link2 },
        { id: 'commissions', label: 'Commission Rules', icon: Percent },
        { id: 'deductions', label: 'Deductions & Bonus', icon: MinusCircle },
        { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
        { id: 'orders', label: 'Orders & Lifecycle', icon: ShoppingBag },
        { id: 'payouts', label: 'Payout Queue', icon: CreditCard, badge: pendingPayoutCount },
        { id: 'fraud', label: 'Fraud Review', icon: ShieldAlert, badge: openFraudCount },
        { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
        { id: 'reports', label: 'Reports & Export', icon: FileSpreadsheet },
      ];
      if (activeRoleView === 'admin') {
        base.push(
          { id: 'liability', label: 'Liability', icon: Scale },
          { id: 'managers', label: 'Managers', icon: UserCircle },
          { id: 'settings', label: 'Global Policy', icon: Settings },
          { id: 'audit', label: 'Audit Logs', icon: History }
        );
      }
      return base;
    }, [activeRoleView, unreadNotifs, influencers.length, pendingPayoutCount, openFraudCount]);

  // Ensure valid section when role switches
  useEffect(() => {
    if (!navItems.some((item) => item.id === section)) {
      setSection('dashboard');
    }
  }, [navItems, section]);

  const kpis = dashboard?.kpis;
  const selfInfluencer = activeRoleView === 'influencer'
    ? influencers.find((i) => i.id === dashboard?.actor?.influencerId) || influencers[0]
    : null;

  const kpiCards = kpis
    ? [
        { label: 'Total clicks', value: kpis.totalLinkClicks.toLocaleString('en-IN') },
        { label: 'Unique visitors', value: kpis.uniqueVisitors.toLocaleString('en-IN') },
        { label: 'Total referred orders', value: kpis.totalOrders.toLocaleString('en-IN') },
        { label: 'Delivered orders', value: kpis.deliveredOrders.toLocaleString('en-IN') },
        { label: 'Cancelled orders', value: kpis.cancelledOrders.toLocaleString('en-IN'), tone: 'muted' },
        { label: 'Returned orders', value: kpis.returnedOrders.toLocaleString('en-IN'), tone: 'muted' },
        { label: 'Conversion rate', value: `${kpis.conversionRate.toFixed(2)}%`, tone: 'accent' },
        { label: 'Total sales value', value: formatINR(kpis.totalSalesGenerated), tone: 'strong' },
        {
          label: 'Average order value',
          value: formatINR(kpis.totalOrders > 0 ? kpis.totalSalesGenerated / kpis.totalOrders : 0),
        },
        { label: 'Gross commission', value: formatINR(kpis.grossCommission) },
        { label: 'Total deductions', value: formatINR(kpis.totalDeductions), tone: 'danger' },
        { label: 'Net earnings', value: formatINR(kpis.netEarnings), tone: 'accent' },
        { label: 'Pending approval', value: formatINR(kpis.pendingCommission) },
        { label: 'Available balance', value: formatINR(kpis.availableForWithdrawal), tone: 'accent' },
        { label: 'Total paid out', value: formatINR(kpis.totalPaid) },
        { label: 'Locked in payout queue', value: formatINR(kpis.lockedForPayout) },
      ]
    : [];

  if (authNeeded) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-md mx-auto my-8 space-y-4">
        <div className="flex items-center gap-2 text-slate-900 font-semibold text-base">
          <Lock className="w-4 h-4 text-slate-700" />
          <span>Affiliate &amp; Influencer Hub</span>
        </div>
        <form onSubmit={handleUnlockSession} className="space-y-3">
          <input
            type="password"
            value={passcodeInput}
            onChange={(e) => setPasscodeInput(e.target.value)}
            placeholder={authMode === 'claim' ? 'Set passcode (min 8 characters)' : 'Enter passcode'}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-slate-900"
            required
          />
          <button
            type="submit"
            disabled={unlocking}
            className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            {unlocking ? 'Verifying...' : authMode === 'claim' ? 'Set Passcode & Unlock' : 'Unlock'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Clean Flat SaaS Workspace Header */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
                {activeRoleView === 'influencer'
                  ? 'Influencer Partner Dashboard'
                  : activeRoleView === 'manager'
                  ? 'Influencer Manager Workspace'
                  : 'Influencer & Affiliate Management System'}
              </h2>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 capitalize">
                {dashboard?.actor?.role?.replace(/_/g, ' ') || activeRoleView}
              </span>
              {selfInfluencer && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-emerald-50 text-[#0F7652]">
                  {selfInfluencer.defaultReferralCode} · {selfInfluencer.tierLevel}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {activeRoleView === 'influencer'
                ? 'Track your referral clicks, attributed orders, multi-tier commissions, wallet ledger, and withdrawal requests.'
                : 'Manage influencers, 6-tier priority commission structures, deductions, promotional campaigns, fraud reviews, payouts, and exports.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Super Admin quick role preview toggle */}
            {isSuperAdminAccount && !forcedMode && (
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs">
                {[
                  { id: 'default', label: 'Super Admin' },
                  { id: 'influencer_manager', label: 'Manager view' },
                  { id: 'influencer', label: 'Influencer view' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPreviewPersona(opt.id as any);
                      setPreviewTargetId('');
                    }}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                      previewPersona === opt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => void loadAllData()}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            {activeRoleView !== 'influencer' && (
              <button
                type="button"
                onClick={() => setShowCreateInfluencer(true)}
                className="px-3.5 py-1.5 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add influencer
              </button>
            )}
          </div>
        </div>

        {/* Clean Underline Navigation Tabs */}
        <div className="mt-4 -mb-4 sm:-mb-5 border-t border-slate-100 flex items-center gap-5 overflow-x-auto text-xs font-medium">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`py-3 flex items-center gap-1.5 whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0F7652] text-[#0F7652]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="ml-0.5 text-[10px] font-semibold tabular-nums text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Toast Feedback */}
      {toast && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 1: DASHBOARD ANALYTICS (16 KPI CARDS + FILTERS + 6 CHARTS)    */}
      {/* ===================================================================== */}
      {section === 'dashboard' && (
        <div className="space-y-5">
          {/* Global Filter Toolbar */}
          <div className="bg-white rounded-xl border border-slate-200/90 p-3.5 flex flex-wrap items-center gap-2.5 text-xs">
            <select
              value={datePreset}
              onChange={(e) => setDatePreset(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700"
            >
              {DATE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>

            {datePreset === 'custom' && (
              <>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700"
                />
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700"
                />
              </>
            )}

            <select
              value={filterCampaignId}
              onChange={(e) => setFilterCampaignId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700"
            >
              <option value="all">All campaigns</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700"
            >
              <option value="all">All categories</option>
              {categoryNames.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>

            <select
              value={filterLinkId}
              onChange={(e) => setFilterLinkId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700"
            >
              <option value="all">All referral links</option>
              {links.map((l) => (
                <option key={l.id} value={l.id}>{l.referralCode}</option>
              ))}
            </select>

            {activeRoleView !== 'influencer' && (
              <select
                value={filterInfluencerId}
                onChange={(e) => setFilterInfluencerId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700"
              >
                <option value="all">All influencers</option>
                {influencers.map((i) => (
                  <option key={i.id} value={i.id}>{i.name} ({i.influencerCode})</option>
                ))}
              </select>
            )}

            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleExport('influencer_performance', 'csv')}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={() => void handleExport('influencer_performance', 'xlsx')}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-1 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#0F7652]" /> XLSX
              </button>
            </div>
          </div>

          {/* 16 Clean KPI Metric Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-4 gap-3">
            {kpiCards.map((kpi) => (
              <div
                key={kpi.label}
                className="bg-white rounded-xl border border-slate-200/90 p-3.5 flex flex-col justify-between"
              >
                <span className="text-[11px] font-medium text-slate-500">{kpi.label}</span>
                <span
                  className={`text-lg font-semibold tabular-nums mt-1 ${
                    kpi.tone === 'accent'
                      ? 'text-[#0F7652]'
                      : kpi.tone === 'danger'
                      ? 'text-rose-600'
                      : kpi.tone === 'muted'
                      ? 'text-slate-600'
                      : 'text-slate-900'
                  }`}
                >
                  {kpi.value}
                </span>
              </div>
            ))}
          </div>

          {/* 6 Interactive Charts */}
          {dashboard?.charts && <AffiliateCharts charts={dashboard.charts} />}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 2: INFLUENCER DIRECTORY (MANAGER & SUPER ADMIN)               */}
      {/* ===================================================================== */}
      {section === 'influencers' && activeRoleView !== 'influencer' && (
        <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={infSearch}
                  onChange={(e) => setInfSearch(e.target.value)}
                  placeholder="Search name, code, email or mobile..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#0F7652]"
                />
              </div>
              <select
                value={infStatusFilter}
                onChange={(e) => setInfStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-700"
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
                <option value="blocked">Blocked</option>
              </select>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">{filteredInfluencers.length} influencers</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Influencer</th>
                  <th className="py-2.5 px-3 font-medium">Code</th>
                  <th className="py-2.5 px-3 font-medium">Contact</th>
                  <th className="py-2.5 px-3 font-medium">Manager</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium">Tier</th>
                  <th className="py-2.5 px-3 font-medium text-right">Clicks</th>
                  <th className="py-2.5 px-3 font-medium text-right">Orders</th>
                  <th className="py-2.5 px-3 font-medium text-right">Sales</th>
                  <th className="py-2.5 px-3 font-medium text-right">Commission</th>
                  <th className="py-2.5 px-3 font-medium text-right">Deductions</th>
                  <th className="py-2.5 px-3 font-medium text-right">Available</th>
                  <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInfluencers.map((inf) => (
                  <tr key={inf.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900">{inf.name}</div>
                      <div className="text-[11px] text-slate-400">{inf.groupName}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">{inf.influencerCode}</td>
                    <td className="py-2.5 px-3 text-slate-600">
                      <div>{inf.email}</div>
                      <div className="text-[11px] text-slate-400">{inf.mobile}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {managers.length > 0 ? (
                        <select
                          value={inf.assignedManagerId || ''}
                          onChange={async (e) => {
                            if (!e.target.value) return;
                            try {
                              await affiliateApi.assignManager(inf.id, e.target.value, 'Reassigned from directory', previewScope);
                              notify('success', `Reassigned ${inf.name}.`);
                              await loadAllData();
                            } catch (err: any) {
                              notify('error', err?.message || 'Reassignment failed.');
                            }
                          }}
                          className="text-xs border border-slate-200 rounded px-1.5 py-1 bg-white"
                        >
                          <option value="">Unassigned</option>
                          {managers.map((m) => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </select>
                      ) : (
                        inf.assignedManagerName
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium capitalize ${
                          inf.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700'
                            : inf.status === 'suspended' || inf.status === 'blocked'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {inf.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 font-medium">{inf.tierLevel}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">{inf.metrics.totalClicks}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">{inf.metrics.totalOrders}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-medium text-slate-900">
                      {formatINR(inf.metrics.revenue)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#0F7652] font-medium">
                      {formatINR(inf.wallet.totalGrossEarned)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-rose-600">
                      {formatINR(inf.wallet.totalDeductions)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-slate-900">
                      {formatINR(inf.wallet.availableBalance)}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setDrawerInfluencerId(inf.id)}
                        className="px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" /> Inspect
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredInfluencers.length === 0 && (
                  <tr>
                    <td colSpan={13} className="py-8 text-center text-slate-400">
                      No matching influencers found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 3: REFERRAL LINKS, QR CODES & FUNNEL TRACKING                 */}
      {/* ===================================================================== */}
      {section === 'links' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateLink} className="bg-white rounded-xl border border-slate-200/90 p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-900">Generate new referral link</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {activeRoleView !== 'influencer' && (
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Influencer</label>
                  <select
                    value={newLink.influencerId}
                    onChange={(e) => setNewLink((p) => ({ ...p, influencerId: e.target.value }))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white"
                    required
                  >
                    <option value="">Select influencer</option>
                    {influencers.map((i) => (
                      <option key={i.id} value={i.id}>{i.name} ({i.influencerCode})</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Custom code (optional)</label>
                <input
                  type="text"
                  value={newLink.referralCode}
                  onChange={(e) => setNewLink((p) => ({ ...p, referralCode: e.target.value.toUpperCase() }))}
                  placeholder="e.g. TECH-DIWALI"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Target destination</label>
                <select
                  value={newLink.targetType}
                  onChange={(e) =>
                    setNewLink((p) => ({
                      ...p,
                      targetType: e.target.value as any,
                      sourceUrl: e.target.value === 'product' ? p.sourceUrl : '',
                      targetValue: '',
                    }))
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="product">Product URL / Specific Product</option>
                  <option value="storefront">Storefront Home</option>
                  <option value="category">Category Page</option>
                  <option value="landing_page">Custom Landing Page</option>
                  <option value="branch">Specific Dark Store Branch</option>
                </select>
              </div>
              {newLink.targetType === 'product' ? (
                <>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-slate-500 mb-1">Product URL</label>
                    <input
                      type="text"
                      value={newLink.sourceUrl}
                      onChange={(e) => handleProductUrlChange(e.target.value)}
                      placeholder="Paste product URL (e.g. https://.../?product=prod-1)"
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 font-mono text-xs"
                    />
                    {parsedLinkProduct.product && (
                      <div className="mt-1 text-[11px] text-[#0F7652] font-medium truncate">
                        {parsedLinkProduct.product.name} · {formatINR(parsedLinkProduct.product.dealPrice || parsedLinkProduct.product.regularPrice)}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Or pick product</label>
                    <select
                      value={parsedLinkProduct.product?.id || ''}
                      onChange={(e) => handleSelectProductForLink(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="">Select a product</option>
                      {(products || []).map((prod) => (
                        <option key={prod.id} value={prod.id}>
                          {prod.name} ({formatINR(prod.dealPrice || prod.regularPrice)})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Target slug / ID</label>
                  <input
                    type="text"
                    value={newLink.targetValue}
                    onChange={(e) => setNewLink((p) => ({ ...p, targetValue: e.target.value }))}
                    placeholder={newLink.targetType === 'category' ? 'e.g. Smartphones' : 'e.g. deals'}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">UTM Source</label>
                <input
                  type="text"
                  value={newLink.utmSource}
                  onChange={(e) => setNewLink((p) => ({ ...p, utmSource: e.target.value }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">UTM Medium</label>
                <input
                  type="text"
                  value={newLink.utmMedium}
                  onChange={(e) => setNewLink((p) => ({ ...p, utmMedium: e.target.value }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Linked Campaign (optional)</label>
                <select
                  value={newLink.campaignId}
                  onChange={(e) => setNewLink((p) => ({ ...p, campaignId: e.target.value }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="">None</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full py-2 px-3 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] text-white font-medium cursor-pointer"
                >
                  Generate link
                </button>
              </div>
            </div>

            {lastCreatedLink && (
              <div className="mt-2 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium text-slate-500">
                    Tracked link ready ({lastCreatedLink.referralCode})
                  </div>
                  <div className="text-xs font-mono text-slate-900 truncate">
                    {lastCreatedLink.trackingUrl}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyText(`latest:${lastCreatedLink.id}`, lastCreatedLink.trackingUrl)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === `latest:${lastCreatedLink.id}` ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy link
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleShareTrackingUrl(
                        lastCreatedLink.trackingUrl,
                        lastCreatedLink.targetProductName
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" /> Share
                  </button>
                </div>
              </div>
            )}
          </form>

          <div className="bg-white rounded-xl border border-slate-200/90 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Code &amp; URL</th>
                  <th className="py-2.5 px-3 font-medium">Target</th>
                  <th className="py-2.5 px-3 font-medium text-right">Clicks</th>
                  <th className="py-2.5 px-3 font-medium text-right">Unique</th>
                  <th className="py-2.5 px-3 font-medium text-right">Cart → Checkout</th>
                  <th className="py-2.5 px-3 font-medium text-right">Orders</th>
                  <th className="py-2.5 px-3 font-medium text-right">Revenue</th>
                  <th className="py-2.5 px-3 font-medium text-right">Share &amp; QR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {links.map((l) => {
                  const catalogProd = l.targetProductId
                    ? (products || []).find(
                        (p) =>
                          p.id.toLowerCase() === l.targetProductId!.toLowerCase() ||
                          p.sku.toLowerCase() === l.targetProductId!.toLowerCase()
                      )
                    : undefined;
                  const targetDetail =
                    l.targetProductName ||
                    catalogProd?.name ||
                    l.targetCategory ||
                    l.targetProductId ||
                    l.customLandingPage;
                  return (
                  <tr key={l.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-3 max-w-xs">
                      <div className="font-mono font-semibold text-slate-900">{l.referralCode}</div>
                      <div className="text-[11px] text-slate-500 truncate">{l.trackingUrl}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      <span className="capitalize">{l.targetType.replace('_', ' ')}</span>
                      {targetDetail ? ` (${targetDetail})` : ''}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-800">{l.totalClicks}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">{l.uniqueClicks}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">
                      {l.addToCartEvents} → {l.checkoutEvents}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-medium text-slate-900">{l.completedPurchases}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-medium text-[#0F7652]">
                      {formatINR(l.revenueGenerated)}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => copyText(l.id, l.trackingUrl)}
                          className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                          title="Copy tracking link"
                        >
                          {copiedKey === l.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => void openQrCode(l.referralCode, l.trackingUrl)}
                          className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                          title="Download QR Code"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(`${targetDetail ? `Check out ${targetDetail}: ` : ''}${l.trackingUrl}`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-600"
                          title="Share on WhatsApp"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 4: COMMISSION RULES (6-TIER ENGINE + SIMULATOR) / TRANSACTIONS */}
      {/* ===================================================================== */}
      {section === 'commissions' && (
        <div className="space-y-5">
          {activeRoleView !== 'influencer' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Create / Edit Rule Form */}
              <form onSubmit={handleSaveRule} className="lg:col-span-2 bg-white rounded-xl border border-slate-200/90 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">
                    {newRule.id ? 'Edit commission rule (creates new version)' : 'Create commission rule (6-level priority)'}
                  </h3>
                  {newRule.id && (
                    <button
                      type="button"
                      onClick={() => setNewRule((p) => ({ ...p, id: '', name: '' }))}
                      className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancel edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Rule name</label>
                    <input
                      type="text"
                      value={newRule.name}
                      onChange={(e) => setNewRule((p) => ({ ...p, name: e.target.value }))}
                      placeholder="e.g. Smartphones VIP Rate"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Priority level (P1 wins first)</label>
                    <select
                      value={newRule.priorityTier}
                      onChange={(e) => setNewRule((p) => ({ ...p, priorityTier: Number(e.target.value) as CommissionPriorityTier }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value={1}>P1 — Influencer + Product</option>
                      <option value={2}>P2 — Influencer + Category</option>
                      <option value={3}>P3 — Influencer Default</option>
                      <option value={4}>P4 — Influencer Group</option>
                      <option value={5}>P5 — Campaign Rule</option>
                      {activeRoleView === 'admin' && <option value={6}>P6 — Global Default (Admin)</option>}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Commission type</label>
                    <select
                      value={newRule.commissionType}
                      onChange={(e) => setNewRule((p) => ({ ...p, commissionType: e.target.value as CommissionType }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    >
                      {COMMISSION_TYPES.map((ct) => (
                        <option key={ct.id} value={ct.id}>{ct.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Rate {newRule.commissionType === 'fixed_per_order' || newRule.commissionType === 'fixed_per_product' ? '(₹)' : '(%)'}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={newRule.rateOrAmount}
                      onChange={(e) => setNewRule((p) => ({ ...p, rateOrAmount: Number(e.target.value) }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Max cap per order (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={newRule.maxCommissionCap}
                      onChange={(e) => setNewRule((p) => ({ ...p, maxCommissionCap: Number(e.target.value) }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Min order value (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={newRule.minOrderValue}
                      onChange={(e) => setNewRule((p) => ({ ...p, minOrderValue: Number(e.target.value) }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Influencer (optional)</label>
                    <select
                      value={newRule.influencerId}
                      onChange={(e) => setNewRule((p) => ({ ...p, influencerId: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="">Any influencer</option>
                      {influencers.map((i) => (
                        <option key={i.id} value={i.id}>{i.name} ({i.influencerCode})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Category (optional)</label>
                    <select
                      value={newRule.categoryName}
                      onChange={(e) => setNewRule((p) => ({ ...p, categoryName: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="">All categories</option>
                      {categoryNames.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Product ID / Group / Reason</label>
                    <input
                      type="text"
                      value={newRule.priorityTier === 4 ? newRule.influencerGroup : newRule.priorityTier === 1 ? newRule.productId : newRule.changeReason}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (newRule.priorityTier === 4) setNewRule((p) => ({ ...p, influencerGroup: v }));
                        else if (newRule.priorityTier === 1) setNewRule((p) => ({ ...p, productId: v }));
                        else setNewRule((p) => ({ ...p, changeReason: v }));
                      }}
                      placeholder={newRule.priorityTier === 4 ? 'Group e.g. VIP Tech' : newRule.priorityTier === 1 ? 'Product ID' : 'Change reason'}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] text-white text-xs font-medium cursor-pointer"
                  >
                    {newRule.id ? 'Save rule version' : 'Create commission rule'}
                  </button>
                </div>
              </form>

              {/* Live Commission Calculator & Conflict Preview */}
              <form onSubmit={handleRunSimulator} className="bg-white rounded-xl border border-slate-200/90 p-4 space-y-3">
                <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Calculator className="w-3.5 h-3.5 text-[#0F7652]" /> Live rule conflict preview
                </div>
                <div className="space-y-2 text-xs">
                  <select
                    value={simForm.influencerId}
                    onChange={(e) => setSimForm((p) => ({ ...p, influencerId: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                  >
                    {influencers.map((i) => (
                      <option key={i.id} value={i.id}>{i.name} ({i.influencerCode})</option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={simForm.category}
                      onChange={(e) => setSimForm((p) => ({ ...p, category: e.target.value }))}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    >
                      {categoryNames.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      value={simForm.unitPrice}
                      onChange={(e) => setSimForm((p) => ({ ...p, unitPrice: Number(e.target.value) }))}
                      placeholder="Order value"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 tabular-nums"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-1.5 rounded-lg border border-slate-900 bg-slate-900 text-white font-medium cursor-pointer"
                  >
                    Simulate priority match
                  </button>
                </div>

                {simResult && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Winning Rule</span>
                      <span className="font-semibold text-slate-900">{simResult.matchedRuleName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Priority Tier</span>
                      <span className="font-mono text-slate-700">P{simResult.matchedPriority}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Gross Commission</span>
                      <span className="font-semibold text-[#0F7652] tabular-nums">{formatINR(simResult.grossCommission)}</span>
                    </div>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* Active Rules Table */}
          {activeRoleView !== 'influencer' && (
            <div className="bg-white rounded-xl border border-slate-200/90 overflow-x-auto">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">Configured Commission Rules ({rules.length})</span>
                <span className="text-[11px] text-slate-500">{ruleVersions.length} archived versions</span>
              </div>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Priority</th>
                    <th className="py-2.5 px-3 font-medium">Rule Name</th>
                    <th className="py-2.5 px-3 font-medium">Type</th>
                    <th className="py-2.5 px-3 font-medium">Scope</th>
                    <th className="py-2.5 px-3 font-medium text-right">Rate</th>
                    <th className="py-2.5 px-3 font-medium text-right">Cap / Min</th>
                    <th className="py-2.5 px-3 font-medium text-right">Version</th>
                    <th className="py-2.5 px-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rules.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">P{r.priorityTier}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{r.name}</td>
                      <td className="py-2.5 px-3 text-slate-600 capitalize">{r.commissionType.replace(/_/g, ' ')}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {[r.categoryName && `Cat: ${r.categoryName}`, r.influencerGroup && `Grp: ${r.influencerGroup}`, r.productId && `SKU: ${r.productId}`]
                          .filter(Boolean)
                          .join(' · ') || 'General'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#0F7652] tabular-nums">
                        {r.commissionType === 'fixed_per_order' || r.commissionType === 'fixed_per_product' ? formatINR(r.rateOrAmount) : `${r.rateOrAmount}%`}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-500 tabular-nums">
                        {r.maxCommissionCap ? `Cap ${formatINR(r.maxCommissionCap)}` : 'No cap'} / Min {formatINR(r.minOrderValue || 0)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-500">v{r.versionNumber}</td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setNewRule({
                              id: r.id,
                              name: r.name,
                              priorityTier: r.priorityTier,
                              commissionType: r.commissionType,
                              rateOrAmount: r.rateOrAmount,
                              maxCommissionCap: r.maxCommissionCap || 0,
                              minOrderValue: r.minOrderValue || 0,
                              influencerId: r.influencerId || '',
                              categoryName: r.categoryName || '',
                              productId: r.productId || '',
                              campaignId: r.campaignId || '',
                              influencerGroup: r.influencerGroup || '',
                              changeReason: '',
                            })
                          }
                          className="text-[#0F7652] hover:underline font-medium cursor-pointer"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Commission Transactions Ledger */}
          <div className="bg-white rounded-xl border border-slate-200/90 overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">
              Commission Transactions ({dashboard?.commissionTransactions?.length || 0})
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Date</th>
                  <th className="py-2.5 px-3 font-medium">Order / Ref</th>
                  <th className="py-2.5 px-3 font-medium">Kind &amp; Rule</th>
                  <th className="py-2.5 px-3 font-medium text-right">Order Value</th>
                  <th className="py-2.5 px-3 font-medium text-right">Gross</th>
                  <th className="py-2.5 px-3 font-medium text-right">Deduction</th>
                  <th className="py-2.5 px-3 font-medium text-right">Net</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(dashboard?.commissionTransactions || []).map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2.5 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(tx.createdAt).toLocaleDateString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-800">{tx.orderId}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-800 capitalize">{tx.transactionKind.replace(/_/g, ' ')}</div>
                      <div className="text-[11px] text-slate-500">{tx.calculationBreakdown?.ruleName || tx.reason}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">{formatINR(tx.grossOrderAmount)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-800">{formatINR(tx.grossCommission)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-rose-600">{formatINR(tx.deductionAmount)}</td>
                    <td
                      className={`py-2.5 px-3 text-right tabular-nums font-semibold ${
                        tx.netCommission >= 0 ? 'text-[#0F7652]' : 'text-rose-600'
                      }`}
                    >
                      {formatINR(tx.netCommission)}
                    </td>
                    <td className="py-2.5 px-3 capitalize text-slate-600">{tx.status.replace(/_/g, ' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 5: DEDUCTIONS & POSITIVE BONUSES                              */}
      {/* ===================================================================== */}
      {section === 'deductions' && activeRoleView !== 'influencer' && (
        <div className="space-y-4">
          <form onSubmit={handlePostAdjustment} className="bg-white rounded-xl border border-slate-200/90 p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-900">Post deduction, penalty or positive bonus</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Influencer</label>
                <select
                  value={adjForm.influencerId}
                  onChange={(e) => setAdjForm((p) => ({ ...p, influencerId: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                  required
                >
                  {influencers.map((i) => (
                    <option key={i.id} value={i.id}>{i.name} ({i.influencerCode})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Adjustment Type</label>
                <select
                  value={adjForm.deductionType}
                  onChange={(e) => {
                    const dt = e.target.value as DeductionType;
                    const meta = DEDUCTION_TYPES.find((d) => d.id === dt);
                    setAdjForm((p) => ({
                      ...p,
                      deductionType: dt,
                      direction: meta?.defaultDir || p.direction,
                    }));
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                >
                  {DEDUCTION_TYPES.map((d) => (
                    <option key={d.id} value={d.id}>{d.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Direction</label>
                <select
                  value={adjForm.direction}
                  onChange={(e) => setAdjForm((p) => ({ ...p, direction: e.target.value as 'debit' | 'credit' }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="credit">Credit (+ Bonus)</option>
                  <option value="debit">Debit (- Deduction)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Amount (₹)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={adjForm.value}
                  onChange={(e) => setAdjForm((p) => ({ ...p, value: Number(e.target.value) }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 tabular-nums"
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">Documented Reason (Mandatory)</label>
                <input
                  type="text"
                  value={adjForm.reason}
                  onChange={(e) => setAdjForm((p) => ({ ...p, reason: e.target.value }))}
                  placeholder="e.g. Monthly sales milestone ₹1,00,000 achieved"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Related Order ID (optional)</label>
                <input
                  type="text"
                  value={adjForm.relatedOrderId}
                  onChange={(e) => setAdjForm((p) => ({ ...p, relatedOrderId: e.target.value }))}
                  placeholder="ORD-..."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 font-mono"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] text-white font-medium cursor-pointer"
                >
                  Post to immutable ledger
                </button>
              </div>
            </div>
          </form>

          {/* Adjustments & Reversals Table */}
          <div className="bg-white rounded-xl border border-slate-200/90 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Date</th>
                  <th className="py-2.5 px-3 font-medium">Type</th>
                  <th className="py-2.5 px-3 font-medium">Reason</th>
                  <th className="py-2.5 px-3 font-medium">Posted By</th>
                  <th className="py-2.5 px-3 font-medium text-right">Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(dashboard?.commissionTransactions || [])
                  .filter((t) => t.transactionKind !== 'order_commission')
                  .map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5 px-3 text-slate-500 tabular-nums">
                        {new Date(tx.createdAt).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800 capitalize">
                        {(tx.deductionType || tx.transactionKind).replace(/_/g, ' ')}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{tx.reason}</td>
                      <td className="py-2.5 px-3 text-slate-600">{tx.createdBy}</td>
                      <td
                        className={`py-2.5 px-3 text-right font-semibold tabular-nums ${
                          tx.netCommission >= 0 ? 'text-[#0F7652]' : 'text-rose-600'
                        }`}
                      >
                        {tx.netCommission >= 0 ? '+' : ''}{formatINR(tx.netCommission)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 6: CAMPAIGNS                                                  */}
      {/* ===================================================================== */}
      {section === 'campaigns' && (
        <div className="space-y-4">
          {activeRoleView !== 'influencer' && (
            <form onSubmit={handleCreateCampaign} className="bg-white rounded-xl border border-slate-200/90 p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-900">Launch promotional affiliate campaign</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <input
                  type="text"
                  value={newCampaign.name}
                  onChange={(e) => setNewCampaign((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Campaign title"
                  className="px-2.5 py-2 rounded-lg border border-slate-200"
                  required
                />
                <input
                  type="number"
                  step="0.5"
                  value={newCampaign.commissionValue}
                  onChange={(e) => setNewCampaign((p) => ({ ...p, commissionValue: Number(e.target.value) }))}
                  placeholder="Commission % or ₹"
                  className="px-2.5 py-2 rounded-lg border border-slate-200 tabular-nums"
                  required
                />
                <input
                  type="number"
                  value={newCampaign.budget}
                  onChange={(e) => setNewCampaign((p) => ({ ...p, budget: Number(e.target.value) }))}
                  placeholder="Budget (₹)"
                  className="px-2.5 py-2 rounded-lg border border-slate-200 tabular-nums"
                  required
                />
                <input
                  type="text"
                  value={newCampaign.eligibleCategories}
                  onChange={(e) => setNewCampaign((p) => ({ ...p, eligibleCategories: e.target.value }))}
                  placeholder="Categories (comma-separated)"
                  className="px-2.5 py-2 rounded-lg border border-slate-200"
                />
                <input
                  type="text"
                  value={newCampaign.description}
                  onChange={(e) => setNewCampaign((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Campaign terms and description"
                  className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-slate-200"
                />
                <input
                  type="text"
                  value={newCampaign.discountCouponCodes}
                  onChange={(e) => setNewCampaign((p) => ({ ...p, discountCouponCodes: e.target.value }))}
                  placeholder="Coupon codes (e.g. FEST10)"
                  className="px-2.5 py-2 rounded-lg border border-slate-200 font-mono"
                />
                <button
                  type="submit"
                  className="py-2 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] text-white font-medium cursor-pointer"
                >
                  Launch campaign
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {campaigns.map((c) => (
              <div key={c.id} className="bg-white rounded-xl border border-slate-200/90 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-semibold text-slate-900">{c.name}</h4>
                      <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                        {c.campaignCode}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{c.description}</p>
                  </div>
                  <span className="text-xs font-semibold text-[#0F7652] tabular-nums shrink-0">
                    {c.commissionType === 'percentage' ? `${c.commissionValue}%` : formatINR(c.commissionValue)}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100 text-xs tabular-nums">
                  <div>
                    <div className="text-[10px] text-slate-400">Clicks</div>
                    <div className="font-semibold text-slate-800">{c.performance.clicks}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Orders</div>
                    <div className="font-semibold text-slate-800">{c.performance.orders}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Sales</div>
                    <div className="font-semibold text-slate-900">{formatINR(c.performance.sales)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">ROI</div>
                    <div className="font-semibold text-[#0F7652]">{c.performance.roi}%</div>
                  </div>
                </div>

                {c.bonusTargets?.length > 0 && (
                  <div className="text-[11px] text-slate-600 bg-slate-50 rounded-lg px-3 py-2 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#0F7652] shrink-0" />
                    <span>
                      Bonus targets:{' '}
                      {c.bonusTargets.map((b) => `${b.label} (${formatINR(b.bonusAmount)})`).join(' · ')}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 7: ATTRIBUTED ORDERS & LIFECYCLE                              */}
      {/* ===================================================================== */}
      {section === 'orders' && (
        <div className="bg-white rounded-xl border border-slate-200/90 overflow-x-auto">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">
            Attributed Orders ({dashboard?.attributions?.length || 0})
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2.5 px-3 font-medium">Order ID</th>
                <th className="py-2.5 px-3 font-medium">Customer</th>
                <th className="py-2.5 px-3 font-medium">Attribution</th>
                <th className="py-2.5 px-3 font-medium">Payment</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-3 font-medium text-right">Order Total</th>
                <th className="py-2.5 px-3 font-medium text-right">Refunded</th>
                {activeRoleView !== 'influencer' && <th className="py-2.5 px-3 font-medium text-right">Lifecycle Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(dashboard?.attributions || []).map((ord) => (
                <tr key={ord.id} className="hover:bg-slate-50/60">
                  <td className="py-2.5 px-3 font-mono font-medium text-slate-900">{ord.orderId}</td>
                  <td className="py-2.5 px-3 text-slate-700">{ord.customerName}</td>
                  <td className="py-2.5 px-3 text-slate-600 capitalize">
                    {ord.attributionSource.replace(/_/g, ' ')} ({ord.referralCodeUsed || '—'})
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 uppercase">{ord.paymentMethod} · {ord.paymentStatus}</td>
                  <td className="py-2.5 px-3 capitalize font-medium text-slate-800">{ord.orderStatus.replace(/_/g, ' ')}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-medium text-slate-900">{formatINR(ord.orderTotal)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-rose-600">
                    {ord.refundedAmount > 0 ? formatINR(ord.refundedAmount) : '—'}
                  </td>
                  {activeRoleView !== 'influencer' && (
                    <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                      {ord.orderStatus === 'placed' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await affiliateApi.processOrderLifecycle(
                                {
                                  idempotencyKey: `ui-deliv:${ord.orderId}:${Date.now()}`,
                                  eventType: 'delivered',
                                  orderId: ord.orderId,
                                },
                                previewScope
                              );
                              notify('success', `${ord.orderId} marked delivered.`);
                              await loadAllData();
                            } catch (err: any) {
                              notify('error', err?.message || 'Action failed.');
                            }
                          }}
                          className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                        >
                          Deliver
                        </button>
                      )}
                      {ord.orderStatus === 'delivered' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await affiliateApi.processOrderLifecycle(
                                {
                                  idempotencyKey: `ui-release:${ord.orderId}:${Date.now()}`,
                                  eventType: 'return_window_completed',
                                  orderId: ord.orderId,
                                },
                                previewScope
                              );
                              notify('success', `Return window completed — commission released to available balance.`);
                              await loadAllData();
                            } catch (err: any) {
                              notify('error', err?.message || 'Action failed.');
                            }
                          }}
                          className="px-2 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-800 cursor-pointer"
                        >
                          Release Commission
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 8: WALLET & IMMUTABLE LEDGER (INFLUENCER)                     */}
      {/* ===================================================================== */}
      {section === 'wallet' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200/90 overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">
                Immutable Wallet Ledger ({dashboard?.walletLedger?.length || 0})
              </span>
              <button
                type="button"
                onClick={() => void handleExport('commission_statement', 'xlsx')}
                className="px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download Statement (XLSX)
              </button>
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Date</th>
                  <th className="py-2.5 px-3 font-medium">Type</th>
                  <th className="py-2.5 px-3 font-medium">Reason</th>
                  <th className="py-2.5 px-3 font-medium">Bucket</th>
                  <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                  <th className="py-2.5 px-3 font-medium text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(dashboard?.walletLedger || []).map((le) => (
                  <tr key={le.id}>
                    <td className="py-2.5 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(le.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-800 capitalize">{le.entryType.replace(/_/g, ' ')}</td>
                    <td className="py-2.5 px-3 text-slate-600">{le.reason}</td>
                    <td className="py-2.5 px-3 text-slate-500 capitalize">{le.balanceBucket}</td>
                    <td
                      className={`py-2.5 px-3 text-right font-semibold tabular-nums ${
                        le.direction === 'credit' ? 'text-[#0F7652]' : 'text-rose-600'
                      }`}
                    >
                      {le.direction === 'credit' ? '+' : '-'}{formatINR(le.amount)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-800 tabular-nums">{formatINR(le.balanceAfter)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 9: PAYOUTS & WITHDRAWALS WORKFLOW                             */}
      {/* ===================================================================== */}
      {section === 'payouts' && (
        <div className="space-y-4">
          {activeRoleView === 'influencer' && (
            <form onSubmit={handleRequestPayout} className="bg-white rounded-xl border border-slate-200/90 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">Submit withdrawal request</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Available balance: <strong className="text-[#0F7652]">{formatINR(kpis?.availableForWithdrawal || 0)}</strong> · Min payout: {formatINR(settingsForm?.minWithdrawalAmount || 500)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleExport('payout_report', 'csv')}
                  className="px-2.5 py-1 rounded-md border border-slate-200 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Payout Statement (CSV)
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    min={settingsForm?.minWithdrawalAmount || 500}
                    max={kpis?.availableForWithdrawal || 100000}
                    value={withdrawForm.amount}
                    onChange={(e) => setWithdrawForm((p) => ({ ...p, amount: Number(e.target.value) }))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Payout Method</label>
                  <select
                    value={withdrawForm.payoutMethod}
                    onChange={(e) => setWithdrawForm((p) => ({ ...p, payoutMethod: e.target.value as PayoutMethod }))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="upi">UPI Transfer ({selfInfluencer?.upiId || 'Configure in Profile'})</option>
                    <option value="bank_transfer">Bank NEFT / IMPS ({selfInfluencer?.bankAccountMasked || 'Configure in Profile'})</option>
                    <option value="other">Other Approved Settlement</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full py-2 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] text-white font-medium cursor-pointer"
                  >
                    Request withdrawal
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="bg-white rounded-xl border border-slate-200/90 overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">
              Payout Requests ({payouts.length})
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Request #</th>
                  <th className="py-2.5 px-3 font-medium">Method &amp; Destination</th>
                  <th className="py-2.5 px-3 font-medium text-right">Gross</th>
                  <th className="py-2.5 px-3 font-medium text-right">TDS</th>
                  <th className="py-2.5 px-3 font-medium text-right">Net Payable</th>
                  <th className="py-2.5 px-3 font-medium">Status &amp; UTR</th>
                  {activeRoleView !== 'influencer' && <th className="py-2.5 px-3 font-medium text-right">Workflow Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payouts.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-3">
                      <div className="font-mono font-semibold text-slate-900">{p.requestNumber}</div>
                      <div className="text-[10px] text-slate-400">
                        {new Date(p.requestedAt).toLocaleDateString('en-IN')}
                        {p.requiresAdminApproval ? ' · High-Value' : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      <div className="uppercase font-medium text-slate-800">{p.payoutMethod.replace('_', ' ')}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {p.destinationSnapshot?.upiId || p.destinationSnapshot?.bankAccountMasked || 'Store Wallet'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">{formatINR(p.grossAmount)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-500">{formatINR(p.tdsDeducted)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-slate-900">{formatINR(p.netPayable)}</td>
                    <td className="py-2.5 px-3">
                      <div className="capitalize font-medium text-slate-800">{p.status.replace(/_/g, ' ')}</div>
                      {p.utrNumber && <div className="text-[10px] font-mono text-[#0F7652]">UTR: {p.utrNumber}</div>}
                      {p.failureReason && <div className="text-[10px] text-rose-600">{p.failureReason}</div>}
                    </td>
                    {activeRoleView !== 'influencer' && (
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {p.status === 'requested' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleReviewPayout(p.id, 'manager_approve')}
                                className="px-2 py-1 rounded bg-[#0F7652] text-white font-medium cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleReviewPayout(p.id, 'reject')}
                                className="px-2 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {p.status === 'manager_approved' && p.requiresAdminApproval && activeRoleView === 'admin' && (
                            <button
                              type="button"
                              onClick={() => void handleReviewPayout(p.id, 'admin_approve')}
                              className="px-2 py-1 rounded bg-slate-900 text-white font-medium cursor-pointer"
                            >
                              Admin Approve
                            </button>
                          )}
                          {((p.status === 'manager_approved' && !p.requiresAdminApproval) || p.status === 'admin_approved') && (
                            <button
                              type="button"
                              onClick={() => void handleReviewPayout(p.id, 'mark_processing')}
                              className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                            >
                              Mark Processing
                            </button>
                          )}
                          {p.status === 'processing' && (
                            <>
                              <input
                                type="text"
                                value={utrInputs[p.id] || ''}
                                onChange={(e) => setUtrInputs((prev) => ({ ...prev, [p.id]: e.target.value }))}
                                placeholder="Verified UTR / Ref #"
                                className="w-32 px-2 py-1 rounded border border-slate-200 font-mono text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() => void handleReviewPayout(p.id, 'mark_paid')}
                                className="px-2 py-1 rounded bg-[#0F7652] text-white font-medium cursor-pointer"
                              >
                                Mark Paid
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleReviewPayout(p.id, 'mark_failed')}
                                className="px-2 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                              >
                                Failed
                              </button>
                            </>
                          )}
                          {p.status === 'failed' && (
                            <button
                              type="button"
                              onClick={() => void handleReviewPayout(p.id, 'retry')}
                              className="px-2 py-1 rounded border border-amber-300 bg-amber-50 text-amber-800 font-medium cursor-pointer"
                            >
                              Retry Payout
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 10: LEADERBOARD & PERFORMANCE                                 */}
      {/* ===================================================================== */}
      {section === 'leaderboard' && (
        <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900">Influencer Performance Leaderboard</span>
            <div className="flex items-center gap-1 text-xs">
              {[
                { id: 'revenue', label: 'Sales' },
                { id: 'deliveredOrders', label: 'Orders' },
                { id: 'conversionRate', label: 'Conversion' },
                { id: 'commissionEarned', label: 'Commission' },
                { id: 'clicks', label: 'Clicks' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setLeaderboardSort(s.id as any)}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    leaderboardSort === s.id ? 'bg-slate-900 text-white font-medium' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Rank</th>
                  <th className="py-2.5 px-3 font-medium">Influencer</th>
                  <th className="py-2.5 px-3 font-medium">Tier &amp; Badges</th>
                  <th className="py-2.5 px-3 font-medium text-right">Delivered Orders</th>
                  <th className="py-2.5 px-3 font-medium text-right">Conv. Rate</th>
                  <th className="py-2.5 px-3 font-medium text-right">Sales Value</th>
                  <th className="py-2.5 px-3 font-medium text-right">Commission</th>
                  <th className="py-2.5 px-3 font-medium text-right">Growth</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leaderboard.map((row, idx) => (
                  <tr key={row.influencerId}>
                    <td className="py-2.5 px-3 font-semibold text-slate-900 tabular-nums">#{idx + 1}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900">{row.name}</div>
                      <div className="text-[11px] font-mono text-slate-400">{row.influencerCode}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-medium text-slate-700">{row.tierLevel}</span>
                      {row.badges.length > 0 && (
                        <span className="ml-2 text-[11px] text-[#0F7652]">{row.badges.join(' · ')}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-800">{row.deliveredOrders}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">{row.conversionRate.toFixed(2)}%</td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-slate-900">{formatINR(row.revenue)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-medium text-[#0F7652]">{formatINR(row.commissionEarned)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">{row.monthlyGrowthPct > 0 ? `+${row.monthlyGrowthPct}%` : `${row.monthlyGrowthPct}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 11: FRAUD SHIELD REVIEW DESK                                  */}
      {/* ===================================================================== */}
      {section === 'fraud' && activeRoleView !== 'influencer' && (
        <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">
            Fraud &amp; Abuse Review Queue ({fraudFlags.length})
          </div>
          <div className="divide-y divide-slate-100">
            {fraudFlags.map((flag) => (
              <div key={flag.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 capitalize">{flag.flagType.replace(/_/g, ' ')}</span>
                    <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 uppercase">
                      {flag.severity}
                    </span>
                    <span className="text-[11px] text-slate-500 capitalize">{flag.status.replace(/_/g, ' ')}</span>
                  </div>
                  <p className="text-slate-600">{String(flag.details?.reason || flag.details?.message || JSON.stringify(flag.details || {}))}</p>
                  {flag.orderId && <div className="text-[11px] font-mono text-slate-500">Order: {flag.orderId}</div>}
                </div>

                {(flag.status === 'open' || flag.status === 'under_review') && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <input
                      type="text"
                      value={fraudNotes[flag.id] || ''}
                      onChange={(e) => setFraudNotes((p) => ({ ...p, [flag.id]: e.target.value }))}
                      placeholder="Review notes..."
                      className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleResolveFraud(flag.id, 'cleared_legitimate')}
                      className="px-2.5 py-1 rounded-lg bg-[#0F7652] text-white font-medium cursor-pointer"
                    >
                      Clear Legitimate
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleResolveFraud(flag.id, 'confirmed_fraud')}
                      className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 font-medium cursor-pointer"
                    >
                      Confirm Fraud
                    </button>
                  </div>
                )}
              </div>
            ))}
            {fraudFlags.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-400">No fraud alerts detected.</div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 12: REPORTS & REAL XLSX / CSV EXPORT HUB                      */}
      {/* ===================================================================== */}
      {section === 'reports' && activeRoleView !== 'influencer' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {REPORT_CATALOG.map((rep) => (
            <div key={rep.id} className="bg-white rounded-xl border border-slate-200/90 p-4 flex items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-semibold text-slate-900">{rep.title}</h4>
                <p className="text-[11px] text-slate-500 mt-0.5">{rep.desc}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={exportBusy === `${rep.id}:csv`}
                  onClick={() => void handleExport(rep.id, 'csv')}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  CSV
                </button>
                <button
                  type="button"
                  disabled={exportBusy === `${rep.id}:xlsx`}
                  onClick={() => void handleExport(rep.id, 'xlsx')}
                  className="px-2.5 py-1.5 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] text-white text-xs font-medium cursor-pointer"
                >
                  XLSX
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 13: NOTIFICATIONS (INFLUENCER)                                */}
      {/* ===================================================================== */}
      {section === 'notifications' && (
        <div className="bg-white rounded-xl border border-slate-200/90 divide-y divide-slate-100">
          {notifications.map((n) => (
            <div key={n.id} className="p-4 flex items-start justify-between gap-3 text-xs">
              <div>
                <div className="font-semibold text-slate-900">{n.title}</div>
                <p className="text-slate-600 mt-0.5">{n.message}</p>
                <div className="text-[10px] text-slate-400 mt-1">{new Date(n.createdAt).toLocaleString('en-IN')}</div>
              </div>
              {!n.isRead && (
                <button
                  type="button"
                  onClick={async () => {
                    await affiliateApi.markNotificationRead(n.id, previewScope);
                    await loadAllData();
                  }}
                  className="text-[#0F7652] hover:underline font-medium shrink-0 cursor-pointer"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
          {notifications.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-400">No notifications yet.</div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 14: INFLUENCER PROFILE & PAYMENT DETAILS                      */}
      {/* ===================================================================== */}
      {section === 'profile' && activeRoleView === 'influencer' && (
        <form onSubmit={handleSaveProfile} className="bg-white rounded-xl border border-slate-200/90 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Profile, Social Channels &amp; Payout Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Full Name</label>
              <input
                type="text"
                value={profileForm.name}
                onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Mobile</label>
              <input
                type="text"
                value={profileForm.mobile}
                onChange={(e) => setProfileForm((p) => ({ ...p, mobile: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Instagram Handle</label>
              <input
                type="text"
                value={profileForm.instagram}
                onChange={(e) => setProfileForm((p) => ({ ...p, instagram: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">YouTube Channel</label>
              <input
                type="text"
                value={profileForm.youtube}
                onChange={(e) => setProfileForm((p) => ({ ...p, youtube: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Preferred Payout Method</label>
              <select
                value={profileForm.payoutMethod}
                onChange={(e) => setProfileForm((p) => ({ ...p, payoutMethod: e.target.value as PayoutMethod }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
              >
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="other">Other Approved Method</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">UPI ID</label>
              <input
                type="text"
                value={profileForm.upiId}
                onChange={(e) => setProfileForm((p) => ({ ...p, upiId: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Bank Name</label>
              <input
                type="text"
                value={profileForm.bankName}
                onChange={(e) => setProfileForm((p) => ({ ...p, bankName: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Account Number (Masked)</label>
              <input
                type="text"
                value={profileForm.bankAccountMasked}
                onChange={(e) => setProfileForm((p) => ({ ...p, bankAccountMasked: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">IFSC Code</label>
              <input
                type="text"
                value={profileForm.bankIfsc}
                onChange={(e) => setProfileForm((p) => ({ ...p, bankIfsc: e.target.value.toUpperCase() }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] text-white text-xs font-medium cursor-pointer"
          >
            Save profile &amp; payment details
          </button>
        </form>
      )}

      {/* ===================================================================== */}
      {/* SECTION 15: FINANCIAL LIABILITY (SUPER ADMIN / FINANCE)               */}
      {/* ===================================================================== */}
      {section === 'liability' && activeRoleView === 'admin' && liability && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {[
            { label: 'Total Outstanding Liability', value: formatINR(liability.totalOutstandingLiability), strong: true },
            { label: 'Available Payable Balance', value: formatINR(liability.totalAvailableLiability) },
            { label: 'Pending Return-Window Commission', value: formatINR(liability.totalPendingLiability) },
            { label: 'Locked in Payout Queue', value: formatINR(liability.totalLockedInPayouts) },
            { label: 'Total Paid Out (YTD)', value: formatINR(liability.totalPaidToDate) },
            { label: 'Gross Commission Generated', value: formatINR(liability.totalGrossCommissions) },
            { label: 'Deductions & Reversals Recovered', value: formatINR(liability.totalDeductionsReversals) },
            { label: 'TDS Withheld', value: formatINR(liability.totalTdsWithheld) },
            { label: 'Total Attributed Revenue', value: formatINR(liability.totalAttributedRevenue) },
            { label: 'Net Profitability Contribution', value: formatINR(liability.netProfitabilityContribution) },
            { label: 'High-Value Pending Approvals', value: String(liability.highValuePendingApprovals) },
            { label: 'Open Fraud Alerts', value: String(liability.openFraudFlagsCount) },
          ].map((m) => (
            <div key={m.label} className="bg-white rounded-xl border border-slate-200/90 p-4">
              <div className="text-[11px] text-slate-500">{m.label}</div>
              <div className={`text-lg font-semibold tabular-nums mt-1 ${m.strong ? 'text-[#0F7652]' : 'text-slate-900'}`}>
                {m.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 16: MANAGERS & PERMISSIONS (SUPER ADMIN)                      */}
      {/* ===================================================================== */}
      {section === 'managers' && activeRoleView === 'admin' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateManager} className="bg-white rounded-xl border border-slate-200/90 p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-900">Add Influencer Manager</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <input
                type="text"
                value={newManager.name}
                onChange={(e) => setNewManager((p) => ({ ...p, name: e.target.value }))}
                placeholder="Full name"
                className="px-2.5 py-2 rounded-lg border border-slate-200"
                required
              />
              <input
                type="email"
                value={newManager.email}
                onChange={(e) => setNewManager((p) => ({ ...p, email: e.target.value }))}
                placeholder="Email"
                className="px-2.5 py-2 rounded-lg border border-slate-200"
                required
              />
              <input
                type="text"
                value={newManager.mobile}
                onChange={(e) => setNewManager((p) => ({ ...p, mobile: e.target.value }))}
                placeholder="Mobile"
                className="px-2.5 py-2 rounded-lg border border-slate-200"
              />
              <input
                type="number"
                value={newManager.maxPayoutApprovalLimit}
                onChange={(e) => setNewManager((p) => ({ ...p, maxPayoutApprovalLimit: Number(e.target.value) }))}
                placeholder="Max payout limit (₹)"
                className="px-2.5 py-2 rounded-lg border border-slate-200 tabular-nums"
              />
              <button
                type="submit"
                className="py-2 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] text-white font-medium cursor-pointer"
              >
                Create manager
              </button>
            </div>
          </form>

          <div className="bg-white rounded-xl border border-slate-200/90 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Manager</th>
                  <th className="py-2.5 px-3 font-medium">Contact</th>
                  <th className="py-2.5 px-3 font-medium">View All Scope</th>
                  <th className="py-2.5 px-3 font-medium">Approve Payouts</th>
                  <th className="py-2.5 px-3 font-medium text-right">Approval Limit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {managers.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 px-3 font-medium text-slate-900">
                      {m.name} <span className="font-mono text-[11px] text-slate-400">({m.managerCode})</span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{m.email}</td>
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        checked={m.canViewAllInfluencers}
                        onChange={async (e) => {
                          await affiliateApi.updateManager(m.id, { canViewAllInfluencers: e.target.checked }, previewScope);
                          await loadAllData();
                        }}
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        checked={m.canApprovePayouts}
                        onChange={async (e) => {
                          await affiliateApi.updateManager(m.id, { canApprovePayouts: e.target.checked }, previewScope);
                          await loadAllData();
                        }}
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-800">{formatINR(m.maxPayoutApprovalLimit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 17: GLOBAL POLICY SETTINGS (SUPER ADMIN)                      */}
      {/* ===================================================================== */}
      {section === 'settings' && activeRoleView === 'admin' && settingsForm && (
        <form onSubmit={handleSaveSettings} className="bg-white rounded-xl border border-slate-200/90 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Global Commission, Attribution, Payout &amp; Tax Policy</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Attribution Model</label>
              <select
                value={settingsForm.attributionModel}
                onChange={(e) => setSettingsForm({ ...settingsForm, attributionModel: e.target.value as any })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white"
              >
                <option value="last_click">Last Click Wins</option>
                <option value="first_click">First Click Wins</option>
                <option value="campaign_priority">Campaign Priority</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Attribution Window (Days)</label>
              <select
                value={settingsForm.attributionWindowDays}
                onChange={(e) => setSettingsForm({ ...settingsForm, attributionWindowDays: Number(e.target.value) as any })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white"
              >
                {[7, 15, 30, 60].map((d) => (
                  <option key={d} value={d}>{d} days</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Return Window Lock (Days)</label>
              <input
                type="number"
                value={settingsForm.returnWindowDays}
                onChange={(e) => setSettingsForm({ ...settingsForm, returnWindowDays: Number(e.target.value) })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Global Default Commission (%)</label>
              <input
                type="number"
                step="0.5"
                value={settingsForm.defaultCommissionValue}
                onChange={(e) => setSettingsForm({ ...settingsForm, defaultCommissionValue: Number(e.target.value) })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Min Withdrawal (₹)</label>
              <input
                type="number"
                value={settingsForm.minWithdrawalAmount}
                onChange={(e) => setSettingsForm({ ...settingsForm, minWithdrawalAmount: Number(e.target.value) })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">High-Value Admin Threshold (₹)</label>
              <input
                type="number"
                value={settingsForm.highValuePayoutThreshold}
                onChange={(e) => setSettingsForm({ ...settingsForm, highValuePayoutThreshold: Number(e.target.value) })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Statutory TDS Rate (%)</label>
              <input
                type="number"
                step="0.5"
                value={settingsForm.tdsRatePercent}
                onChange={(e) => setSettingsForm({ ...settingsForm, tdsRatePercent: Number(e.target.value) })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">TDS Annual Threshold (₹)</label>
              <input
                type="number"
                value={settingsForm.tdsAnnualThreshold}
                onChange={(e) => setSettingsForm({ ...settingsForm, tdsAnnualThreshold: Number(e.target.value) })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-700 pt-1">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={settingsForm.codEligible}
                onChange={(e) => setSettingsForm({ ...settingsForm, codEligible: e.target.checked })}
              />
              COD orders eligible
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={settingsForm.prepaidEligible}
                onChange={(e) => setSettingsForm({ ...settingsForm, prepaidEligible: e.target.checked })}
              />
              Prepaid orders eligible
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={settingsForm.multiLevelEnabled}
                onChange={(e) => setSettingsForm({ ...settingsForm, multiLevelEnabled: e.target.checked })}
              />
              Multi-level sub-affiliate override ({settingsForm.multiLevelOverridePercent}%)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={settingsForm.leaderboardVisibleToInfluencers}
                onChange={(e) => setSettingsForm({ ...settingsForm, leaderboardVisibleToInfluencers: e.target.checked })}
              />
              Public leaderboard visible to influencers
            </label>
          </div>

          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] text-white text-xs font-medium cursor-pointer"
          >
            Save global policy
          </button>
        </form>
      )}

      {/* ===================================================================== */}
      {/* SECTION 18: IMMUTABLE AUDIT LOGS (SUPER ADMIN)                        */}
      {/* ===================================================================== */}
      {section === 'audit' && activeRoleView === 'admin' && (
        <div className="bg-white rounded-xl border border-slate-200/90 overflow-x-auto">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">
            Immutable Hash-Chained Audit Log ({auditLogs.length})
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2.5 px-3 font-medium">Timestamp</th>
                <th className="py-2.5 px-3 font-medium">Actor</th>
                <th className="py-2.5 px-3 font-medium">Action</th>
                <th className="py-2.5 px-3 font-medium">Detail</th>
                <th className="py-2.5 px-3 font-medium">Integrity Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-3 text-slate-800">
                    {log.actorName} <span className="text-[10px] text-slate-400">({log.actorRole})</span>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-700">{log.action}</td>
                  <td className="py-2.5 px-3 text-slate-600">{log.detail}</td>
                  <td className="py-2.5 px-3 font-mono text-[10px] text-slate-400">{log.integrityHash}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: CREATE INFLUENCER                                              */}
      {/* ===================================================================== */}
      {showCreateInfluencer && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateInfluencer}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-lg p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">Onboard New Influencer / Affiliate</h3>
              <button type="button" onClick={() => setShowCreateInfluencer(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                type="text"
                value={newInf.name}
                onChange={(e) => setNewInf((p) => ({ ...p, name: e.target.value }))}
                placeholder="Full name *"
                className="px-3 py-2 rounded-lg border border-slate-200"
                required
              />
              <input
                type="email"
                value={newInf.email}
                onChange={(e) => setNewInf((p) => ({ ...p, email: e.target.value }))}
                placeholder="Email address *"
                className="px-3 py-2 rounded-lg border border-slate-200"
                required
              />
              <input
                type="text"
                value={newInf.mobile}
                onChange={(e) => setNewInf((p) => ({ ...p, mobile: e.target.value }))}
                placeholder="Mobile number *"
                className="px-3 py-2 rounded-lg border border-slate-200"
                required
              />
              <input
                type="text"
                value={newInf.defaultReferralCode}
                onChange={(e) => setNewInf((p) => ({ ...p, defaultReferralCode: e.target.value.toUpperCase() }))}
                placeholder="Referral code (auto if empty)"
                className="px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
              <select
                value={newInf.tierLevel}
                onChange={(e) => setNewInf((p) => ({ ...p, tierLevel: e.target.value as any }))}
                className="px-3 py-2 rounded-lg border border-slate-200 bg-white"
              >
                <option value="Bronze">Bronze Tier</option>
                <option value="Silver">Silver Tier</option>
                <option value="Gold">Gold Tier</option>
                <option value="Platinum">Platinum Tier</option>
              </select>
              <select
                value={newInf.assignedManagerId}
                onChange={(e) => setNewInf((p) => ({ ...p, assignedManagerId: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-slate-200 bg-white"
              >
                <option value="">Assign manager (optional)</option>
                {managers.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
              <input
                type="text"
                value={newInf.upiId}
                onChange={(e) => setNewInf((p) => ({ ...p, upiId: e.target.value }))}
                placeholder="UPI ID (e.g. creator@okicici)"
                className="px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
              <input
                type="number"
                value={newInf.totalFollowers}
                onChange={(e) => setNewInf((p) => ({ ...p, totalFollowers: Number(e.target.value) }))}
                placeholder="Follower count"
                className="px-3 py-2 rounded-lg border border-slate-200 tabular-nums"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateInfluencer(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0F7652] hover:bg-[#0c6143] text-white text-xs font-medium cursor-pointer"
              >
                Create influencer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: REFERRAL QR CODE                                               */}
      {/* ===================================================================== */}
      {qrModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 w-full max-w-xs text-center space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 font-mono">{qrModal.code}</span>
              <button type="button" onClick={() => setQrModal(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <img src={qrModal.dataUrl} alt={`QR Code for ${qrModal.code}`} className="mx-auto rounded-lg border border-slate-100" />
            <p className="text-[11px] text-slate-500 break-all">{qrModal.url}</p>
            <a
              href={qrModal.dataUrl}
              download={`je-referral-${qrModal.code}.png`}
              className="w-full py-2 rounded-lg bg-[#0F7652] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Download QR PNG
            </a>
          </div>
        </div>
      )}

      {/* SLIDE-OVER INFLUENCER DETAIL DRAWER */}
      <InfluencerDetailDrawer
        influencerId={drawerInfluencerId}
        onClose={() => setDrawerInfluencerId(null)}
        canEditNotes={activeRoleView !== 'influencer'}
        canEditStatus={activeRoleView !== 'influencer'}
        previewScope={previewScope}
        onUpdated={() => void loadAllData()}
      />
    </div>
  );
};
