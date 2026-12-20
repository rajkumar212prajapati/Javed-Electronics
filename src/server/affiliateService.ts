// ============================================================================
// INFLUENCER & AFFILIATE MANAGEMENT SYSTEM — AUTHORITATIVE BACKEND SERVICE
// Server-side financial calculations, atomic wallet/payout locks, RBAC scope
// isolation, immutable ledger & audit hash chain, Supabase optional live sync
// ============================================================================

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AffiliateChartSeries,
  AffiliateDashboardKpis,
  AttributedOrderItem,
  CommissionPriorityTier,
  CommissionRuleRecord,
  CommissionRuleVersionRecord,
  CommissionTransactionRecord,
  CommissionType,
  DeductionRuleTemplate,
  DeductionType,
  FraudFlagRecord,
  FraudFlagStatus,
  InfluencerAssignmentRecord,
  InfluencerAuditLogRecord,
  InfluencerCampaignRecord,
  InfluencerGlobalSettings,
  InfluencerManagerRecord,
  InfluencerNotificationRecord,
  InfluencerRecord,
  InfluencerStatus,
  InfluencerWalletRecord,
  LeaderboardEntry,
  PayoutMethod,
  PayoutRequestRecord,
  PayoutTransactionRecord,
  ReferralAttributionRecord,
  ReferralClickRecord,
  ReferralLinkRecord,
  WalletLedgerEntry,
} from '../types/influencerAffiliate.ts';
import {
  PRIORITY_TIER_LABELS,
  calculateOrderCommission,
  detectOrderFraudSignals,
  isBotUserAgent,
  resolveAttributionClick,
  round2,
} from '../utils/affiliateEngine.ts';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';
import { getRuntimeDataDir } from './runtimePaths.ts';

export interface AffiliateActor {
  id: string;
  name: string;
  email?: string;
  role: string;
  ipAddress?: string;
}

interface AffiliatePersistenceState {
  seq: {
    influencer: number;
    manager: number;
    campaign: number;
    payout: number;
  };
  globalSettings: InfluencerGlobalSettings;
  managers: InfluencerManagerRecord[];
  influencers: InfluencerRecord[];
  assignments: InfluencerAssignmentRecord[];
  campaigns: InfluencerCampaignRecord[];
  links: ReferralLinkRecord[];
  clicks: ReferralClickRecord[];
  attributions: ReferralAttributionRecord[];
  commissionRules: CommissionRuleRecord[];
  commissionRuleVersions: CommissionRuleVersionRecord[];
  deductionRules: DeductionRuleTemplate[];
  commissionTransactions: CommissionTransactionRecord[];
  wallets: Record<string, InfluencerWalletRecord>;
  walletLedger: WalletLedgerEntry[];
  payoutRequests: PayoutRequestRecord[];
  payoutTransactions: PayoutTransactionRecord[];
  fraudFlags: FraudFlagRecord[];
  notifications: InfluencerNotificationRecord[];
  auditLogs: InfluencerAuditLogRecord[];
}

export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string };

const DATA_DIR = getRuntimeDataDir();
const STATE_FILE = path.join(DATA_DIR, 'influencer-affiliate-state.json');

function isIsolatedTestMode(): boolean {
  return process.env.AFFILIATE_TEST_ISOLATED === '1' || process.env.RBAC_TEST_MODE === '1';
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeUuid(): string {
  return crypto.randomUUID();
}

function sha256Short(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 24).toUpperCase();
}

function defaultGlobalSettings(): InfluencerGlobalSettings {
  return {
    defaultCommissionType: 'percentage',
    defaultCommissionValue: 5,
    attributionWindowDays: 30,
    attributionModel: 'last_click',
    returnWindowDays: 7,
    codEligible: true,
    prepaidEligible: true,
    minWithdrawalAmount: 500,
    maxWithdrawalAmount: 100000,
    highValuePayoutThreshold: 25000,
    payoutSchedule: 'manual',
    leaderboardVisibleToInfluencers: true,
    tdsRatePercent: 5,
    tdsAnnualThreshold: 15000,
    gstApplicableOnCommission: false,
    gstRatePercent: 18,
    multiLevelEnabled: false,
    multiLevelMaxDepth: 1,
    multiLevelOverridePercent: 1.5,
    inactivityAlertDays: 30,
    updatedBy: 'System',
    updatedAt: nowIso(),
  };
}

function defaultCategoryCommissionRules(): CommissionRuleRecord[] {
  const ts = nowIso();
  const seedCats: Array<{ category: string; rate: number }> = [
    { category: 'Electronics', rate: 3 },
    { category: 'Mobile Accessories', rate: 8 },
    { category: 'Home Appliances', rate: 5 },
    { category: 'Fashion Accessories', rate: 10 },
    { category: 'Personal Care', rate: 6 },
  ];
  return seedCats.map((item, idx) => ({
    id: `rule-global-cat-${idx + 1}`,
    name: `Global Category Rule — ${item.category} (${item.rate}%)`,
    priorityTier: 6,
    commissionType: 'category_based',
    rateOrAmount: item.rate,
    minOrderValue: 0,
    categoryName: item.category,
    customerType: 'all',
    orderSequence: 'all',
    effectiveFrom: '2026-01-01T00:00:00.000Z',
    versionNumber: 1,
    isActive: true,
    createdBy: 'System',
    createdAt: ts,
    updatedAt: ts,
  }));
}

function defaultDeductionRuleTemplates(): DeductionRuleTemplate[] {
  const ts = nowIso();
  return [
    {
      id: 'ded-tpl-cancel',
      name: 'Customer Order Cancellation Reversal',
      deductionType: 'customer_cancellation',
      calcMode: 'percentage',
      value: 100,
      direction: 'debit',
      autoApplyOnEvent: true,
      requiresApproval: false,
      description: 'Reverses 100% of pending commission when customer cancels order prior to delivery.',
      isActive: true,
      createdBy: 'System',
      createdAt: ts,
    },
    {
      id: 'ded-tpl-return',
      name: 'Full Product Return Reversal',
      deductionType: 'product_return',
      calcMode: 'percentage',
      value: 100,
      direction: 'debit',
      autoApplyOnEvent: true,
      requiresApproval: false,
      description: 'Reverses full commission on verified customer return within return window.',
      isActive: true,
      createdBy: 'System',
      createdAt: ts,
    },
    {
      id: 'ded-tpl-partial',
      name: 'Partial Return / Refund Proportional Reversal',
      deductionType: 'partial_return',
      calcMode: 'percentage',
      value: 100,
      direction: 'debit',
      autoApplyOnEvent: true,
      requiresApproval: false,
      description: 'Deducts commission proportionally to refunded order subtotal.',
      isActive: true,
      createdBy: 'System',
      createdAt: ts,
    },
    {
      id: 'ded-tpl-tds',
      name: 'Statutory TDS Withholding (Section 194H)',
      deductionType: 'tax_withholding',
      calcMode: 'percentage',
      value: 5,
      direction: 'debit',
      autoApplyOnEvent: true,
      requiresApproval: false,
      description: 'Applicable 5% TDS withholding once annual commission crosses statutory threshold.',
      isActive: true,
      createdBy: 'System',
      createdAt: ts,
    },
    {
      id: 'ded-tpl-bonus',
      name: 'Monthly Sales Milestone Performance Bonus',
      deductionType: 'performance_bonus',
      calcMode: 'fixed',
      value: 2500,
      direction: 'credit',
      autoApplyOnEvent: false,
      requiresApproval: true,
      description: 'Positive performance incentive credited to influencer available wallet upon approval.',
      isActive: true,
      createdBy: 'System',
      createdAt: ts,
    },
  ];
}

function createSeedRuntimeState(): AffiliatePersistenceState {
  const ts = nowIso();
  const daysAgo = (d: number) => new Date(Date.now() - d * 86400000).toISOString();

  const mgr1Id = 'mgr-001';
  const mgr2Id = 'mgr-002';
  const inf1Id = 'inf-1024';
  const inf2Id = 'inf-1025';
  const inf3Id = 'inf-1026';
  const camp1Id = 'camp-fest-01';
  const camp2Id = 'camp-acc-02';
  const link1Id = 'link-inf1024-main';
  const link2Id = 'link-inf1024-acc';
  const link3Id = 'link-inf1025-main';
  const link4Id = 'link-inf1026-main';

  const managers: InfluencerManagerRecord[] = [
    {
      id: mgr1Id,
      managerCode: 'MGR-101',
      userId: 'usr-inf-mgr-1',
      name: 'Aarav Sharma',
      email: 'aarav.affiliate@javedelectronics.in',
      mobile: '9839011223',
      department: 'marketing',
      canViewAllInfluencers: false,
      canApprovePayouts: true,
      maxPayoutApprovalLimit: 25000,
      canConfigureCommissions: true,
      canCreateDeductions: true,
      status: 'active',
      createdAt: daysAgo(45),
      updatedAt: ts,
    },
    {
      id: mgr2Id,
      managerCode: 'MGR-102',
      userId: 'usr-inf-mgr-2',
      name: 'Neha Verma',
      email: 'neha.affiliate@javedelectronics.in',
      mobile: '9839044556',
      department: 'marketing',
      canViewAllInfluencers: false,
      canApprovePayouts: true,
      maxPayoutApprovalLimit: 20000,
      canConfigureCommissions: true,
      canCreateDeductions: true,
      status: 'active',
      createdAt: daysAgo(30),
      updatedAt: ts,
    },
  ];

  const influencers: InfluencerRecord[] = [
    {
      id: inf1Id,
      influencerCode: 'INF1024',
      userId: 'usr-inf-1024',
      name: 'Riya Tech Reviews',
      email: 'riya.tech@creators.in',
      mobile: '9811223344',
      defaultReferralCode: 'INF1024',
      couponCode: 'RIYA10',
      groupName: 'Tech Creators',
      tierLevel: 'Gold',
      assignedManagerId: mgr1Id,
      status: 'active',
      onboardingStatus: 'approved',
      socialLinks: {
        youtube: 'https://youtube.com/@riyatechreviews',
        instagram: 'https://instagram.com/riyatechreviews',
        telegram: 'https://t.me/riyatechdeals',
      },
      audienceDetails: {
        totalFollowers: 185000,
        primaryPlatform: 'YouTube',
        niche: 'Consumer Electronics & Smart Gadgets',
        topCities: ['Lucknow', 'Mumbai', 'Delhi'],
        engagementRatePct: 5.8,
      },
      kycStatus: 'verified',
      panMasked: 'ABCPR****F',
      payoutMethod: 'upi',
      upiId: 'riyatech@okhdfcbank',
      bankAccountHolder: 'Riya Kapoor',
      bankName: 'HDFC Bank',
      bankAccountMasked: 'XXXX XXXX 4821',
      bankIfsc: 'HDFC0000412',
      paymentVerified: true,
      customLandingSlug: 'riya-picks',
      internalNotes: [
        {
          id: 'note-1',
          authorName: 'Aarav Sharma',
          authorRole: 'influencer_manager',
          note: 'High conversion rate on Mobile Accessories and Chargers. Approved for 8% Accessories slab.',
          createdAt: daysAgo(12),
        },
      ],
      sampleExpensesTotal: 3400,
      lastActiveAt: daysAgo(0),
      registeredAt: daysAgo(40),
      createdAt: daysAgo(40),
      updatedAt: ts,
    },
    {
      id: inf2Id,
      influencerCode: 'INF1025',
      userId: 'usr-inf-1025',
      name: 'Kabir Home & Appliances',
      email: 'kabir.home@creators.in',
      mobile: '9822334455',
      defaultReferralCode: 'INF1025',
      couponCode: 'KABIR5',
      groupName: 'Home & Lifestyle',
      tierLevel: 'Silver',
      assignedManagerId: mgr1Id,
      status: 'active',
      onboardingStatus: 'approved',
      socialLinks: {
        instagram: 'https://instagram.com/kabirhomeguides',
        youtube: 'https://youtube.com/@kabirhomeguides',
      },
      audienceDetails: {
        totalFollowers: 92000,
        primaryPlatform: 'Instagram',
        niche: 'Home Appliances & Kitchen Tech',
        topCities: ['Lucknow', 'Kanpur', 'Noida'],
        engagementRatePct: 4.9,
      },
      kycStatus: 'verified',
      panMasked: 'BCKPM****K',
      payoutMethod: 'bank_transfer',
      bankAccountHolder: 'Kabir Malhotra',
      bankName: 'ICICI Bank',
      bankAccountMasked: 'XXXX XXXX 9104',
      bankIfsc: 'ICIC0001204',
      paymentVerified: true,
      customLandingSlug: 'kabir-home',
      internalNotes: [],
      sampleExpensesTotal: 1800,
      lastActiveAt: daysAgo(1),
      registeredAt: daysAgo(28),
      createdAt: daysAgo(28),
      updatedAt: ts,
    },
    {
      id: inf3Id,
      influencerCode: 'INF1026',
      userId: 'usr-inf-1026',
      name: 'Zoya Grooming & Style',
      email: 'zoya.style@creators.in',
      mobile: '9833445566',
      defaultReferralCode: 'INF1026',
      couponCode: 'ZOYA8',
      groupName: 'Personal Care',
      tierLevel: 'Bronze',
      assignedManagerId: mgr2Id,
      status: 'active',
      onboardingStatus: 'approved',
      socialLinks: {
        instagram: 'https://instagram.com/zoyagrooming',
      },
      audienceDetails: {
        totalFollowers: 48000,
        primaryPlatform: 'Instagram',
        niche: 'Personal Care & Beauty Electronics',
        topCities: ['Mumbai', 'Pune', 'Lucknow'],
        engagementRatePct: 6.4,
      },
      kycStatus: 'pending',
      payoutMethod: 'upi',
      upiId: 'zoya.style@ybl',
      paymentVerified: false,
      internalNotes: [],
      sampleExpensesTotal: 0,
      lastActiveAt: daysAgo(2),
      registeredAt: daysAgo(18),
      createdAt: daysAgo(18),
      updatedAt: ts,
    },
  ];

  const assignments: InfluencerAssignmentRecord[] = [
    {
      id: 'asgn-1',
      influencerId: inf1Id,
      managerId: mgr1Id,
      assignedBy: 'Super Admin',
      reason: 'Primary Tech Creators portfolio',
      isActive: true,
      assignedAt: daysAgo(40),
    },
    {
      id: 'asgn-2',
      influencerId: inf2Id,
      managerId: mgr1Id,
      assignedBy: 'Super Admin',
      reason: 'Home Appliances vertical',
      isActive: true,
      assignedAt: daysAgo(28),
    },
    {
      id: 'asgn-3',
      influencerId: inf3Id,
      managerId: mgr2Id,
      assignedBy: 'Super Admin',
      reason: 'Personal Care vertical',
      isActive: true,
      assignedAt: daysAgo(18),
    },
  ];

  const campaigns: InfluencerCampaignRecord[] = [
    {
      id: camp1Id,
      campaignCode: 'CMP-ELECTRO-26',
      name: 'Smart Electronics Mega Fest',
      description: 'Boost high-margin accessories & audio launches with extra commission cap and milestone bonuses.',
      startDate: daysAgo(20),
      endDate: daysAgo(-25),
      eligibleInfluencerIds: [],
      eligibleCategories: ['Electronics', 'Mobile Accessories', 'Home Appliances'],
      eligibleProductIds: [],
      commissionType: 'percentage',
      commissionValue: 7,
      bonusTargets: [
        { id: 'bt-1', minRevenue: 50000, bonusAmount: 2500, label: '₹50k Revenue Milestone' },
        { id: 'bt-2', minDeliveredOrders: 20, bonusAmount: 4000, label: '20 Delivered Orders Bonus' },
      ],
      maxCommissionCap: 15000,
      discountCouponCodes: ['RIYA10', 'MEGAFEST5'],
      budget: 150000,
      spentCommission: 9840,
      status: 'active',
      createdBy: 'Aarav Sharma',
      createdAt: daysAgo(22),
      updatedAt: ts,
    },
    {
      id: camp2Id,
      campaignCode: 'CMP-ACC-BOOST',
      name: 'Mobile Accessories 10% Turbo Drive',
      description: 'Dedicated high-commission push for fast-moving chargers, cables, TWS earbuds, and power banks.',
      startDate: daysAgo(14),
      endDate: daysAgo(-30),
      eligibleInfluencerIds: [inf1Id, inf2Id],
      eligibleCategories: ['Mobile Accessories'],
      eligibleProductIds: [],
      commissionType: 'percentage',
      commissionValue: 9.5,
      bonusTargets: [{ id: 'bt-3', minDeliveredOrders: 10, bonusAmount: 1500, label: '10 Accessories Orders' }],
      maxCommissionCap: 8000,
      discountCouponCodes: ['ACC10'],
      budget: 75000,
      spentCommission: 3620,
      status: 'active',
      createdBy: 'Aarav Sharma',
      createdAt: daysAgo(15),
      updatedAt: ts,
    },
  ];

  const links: ReferralLinkRecord[] = [
    {
      id: link1Id,
      influencerId: inf1Id,
      campaignId: camp1Id,
      referralCode: 'INF1024',
      trackingUrl: 'https://javedelectronics.in/?ref=INF1024&utm_source=youtube&utm_medium=affiliate&utm_campaign=CMP-ELECTRO-26',
      targetType: 'storefront',
      utmSource: 'youtube',
      utmMedium: 'affiliate',
      utmCampaign: 'CMP-ELECTRO-26',
      isActive: true,
      totalClicks: 412,
      uniqueClicks: 338,
      returningVisitors: 74,
      addToCartEvents: 89,
      checkoutEvents: 44,
      completedPurchases: 14,
      revenueGenerated: 74800,
      createdAt: daysAgo(20),
      updatedAt: ts,
    },
    {
      id: link2Id,
      influencerId: inf1Id,
      campaignId: camp2Id,
      referralCode: 'INF1024ACC',
      trackingUrl: 'https://javedelectronics.in/?ref=INF1024ACC&category=Mobile%20Accessories&utm_source=instagram&utm_medium=story&utm_campaign=CMP-ACC-BOOST',
      targetType: 'category',
      targetCategory: 'Mobile Accessories',
      utmSource: 'instagram',
      utmMedium: 'story',
      utmCampaign: 'CMP-ACC-BOOST',
      isActive: true,
      totalClicks: 226,
      uniqueClicks: 194,
      returningVisitors: 32,
      addToCartEvents: 61,
      checkoutEvents: 29,
      completedPurchases: 9,
      revenueGenerated: 29400,
      createdAt: daysAgo(14),
      updatedAt: ts,
    },
    {
      id: link3Id,
      influencerId: inf2Id,
      campaignId: camp1Id,
      referralCode: 'INF1025',
      trackingUrl: 'https://javedelectronics.in/?ref=INF1025&category=Home%20Appliances&utm_source=instagram&utm_medium=reel&utm_campaign=CMP-ELECTRO-26',
      targetType: 'category',
      targetCategory: 'Home Appliances',
      utmSource: 'instagram',
      utmMedium: 'reel',
      utmCampaign: 'CMP-ELECTRO-26',
      isActive: true,
      totalClicks: 284,
      uniqueClicks: 241,
      returningVisitors: 43,
      addToCartEvents: 52,
      checkoutEvents: 24,
      completedPurchases: 8,
      revenueGenerated: 62400,
      createdAt: daysAgo(18),
      updatedAt: ts,
    },
    {
      id: link4Id,
      influencerId: inf3Id,
      referralCode: 'INF1026',
      trackingUrl: 'https://javedelectronics.in/?ref=INF1026&category=Personal%20Care&utm_source=instagram&utm_medium=bio',
      targetType: 'category',
      targetCategory: 'Personal Care',
      utmSource: 'instagram',
      utmMedium: 'bio',
      utmCampaign: 'evergreen',
      isActive: true,
      totalClicks: 165,
      uniqueClicks: 142,
      returningVisitors: 23,
      addToCartEvents: 33,
      checkoutEvents: 15,
      completedPurchases: 5,
      revenueGenerated: 18500,
      createdAt: daysAgo(16),
      updatedAt: ts,
    },
  ];

  // Generate realistic multi-day click telemetry for charts
  const clicks: ReferralClickRecord[] = [];
  for (let d = 13; d >= 0; d--) {
    const clickDate = daysAgo(d);
    const samples: Array<{ link: ReferralLinkRecord; count: number }> = [
      { link: links[0], count: 4 + (d % 4) },
      { link: links[1], count: 2 + (d % 3) },
      { link: links[2], count: 3 + (d % 3) },
      { link: links[3], count: 2 + (d % 2) },
    ];
    for (const s of samples) {
      for (let i = 0; i < s.count; i++) {
        clicks.push({
          id: `clk-${s.link.referralCode}-${d}-${i}`,
          linkId: s.link.id,
          influencerId: s.link.influencerId,
          campaignId: s.link.campaignId,
          referralCode: s.link.referralCode,
          visitorHash: `vh-${d}-${i}-${s.link.referralCode}`,
          sessionId: `sess-${d}-${i}-${s.link.referralCode}`,
          isUniqueVisitor: i % 4 !== 0,
          isReturningVisitor: i % 4 === 0,
          isDuplicateDeduped: false,
          isBotFiltered: false,
          utmSource: s.link.utmSource,
          utmMedium: s.link.utmMedium,
          utmCampaign: s.link.utmCampaign,
          clickedAt: clickDate,
        });
      }
    }
  }

  const attributions: ReferralAttributionRecord[] = [
    {
      id: 'attr-001',
      orderId: 'JE-ORD-9101',
      customerId: 'cust-101',
      customerName: 'Siddharth Mishra',
      customerPhone: '9800112233',
      influencerId: inf1Id,
      linkId: link1Id,
      campaignId: camp1Id,
      attributionSource: 'link_click',
      attributionModelUsed: 'last_click',
      referralCodeUsed: 'INF1024',
      isFirstCustomerOrder: true,
      orderTotal: 24500,
      refundedAmount: 0,
      paymentMethod: 'prepaid',
      paymentStatus: 'paid',
      orderStatus: 'delivered',
      branchId: 'OUTLET-LKO-01',
      itemsSnapshot: [
        { productId: 'PROD-TV-43', productName: '43" 4K Smart LED TV', category: 'Electronics', quantity: 1, unitPrice: 24500, lineTotal: 24500 },
      ],
      returnWindowEndsAt: daysAgo(4),
      attributedAt: daysAgo(12),
      updatedAt: daysAgo(4),
    },
    {
      id: 'attr-002',
      orderId: 'JE-ORD-9108',
      customerId: 'cust-102',
      customerName: 'Priya Tiwari',
      customerPhone: '9800223344',
      influencerId: inf1Id,
      linkId: link2Id,
      campaignId: camp2Id,
      attributionSource: 'link_click',
      attributionModelUsed: 'last_click',
      referralCodeUsed: 'INF1024ACC',
      isFirstCustomerOrder: false,
      orderTotal: 14800,
      refundedAmount: 0,
      paymentMethod: 'upi',
      paymentStatus: 'paid',
      orderStatus: 'delivered',
      branchId: 'OUTLET-LKO-01',
      itemsSnapshot: [
        { productId: 'PROD-TWS-01', productName: 'ANC Pro Earbuds + 65W GaN Charger', category: 'Mobile Accessories', quantity: 2, unitPrice: 7400, lineTotal: 14800 },
      ],
      returnWindowEndsAt: daysAgo(2),
      attributedAt: daysAgo(10),
      updatedAt: daysAgo(2),
    },
    {
      id: 'attr-003',
      orderId: 'JE-ORD-9115',
      customerId: 'cust-103',
      customerName: 'Rohit Yadav',
      customerPhone: '9800334455',
      influencerId: inf1Id,
      linkId: link1Id,
      campaignId: camp1Id,
      attributionSource: 'coupon_code',
      attributionModelUsed: 'last_click',
      couponCodeUsed: 'RIYA10',
      isFirstCustomerOrder: true,
      orderTotal: 18900,
      refundedAmount: 0,
      paymentMethod: 'cod',
      paymentStatus: 'pending',
      orderStatus: 'confirmed',
      branchId: 'OUTLET-LKO-01',
      itemsSnapshot: [
        { productId: 'PROD-MW-01', productName: '28L Convection Microwave', category: 'Home Appliances', quantity: 1, unitPrice: 18900, lineTotal: 18900 },
      ],
      attributedAt: daysAgo(2),
      updatedAt: daysAgo(1),
    },
    {
      id: 'attr-004',
      orderId: 'JE-ORD-9120',
      customerId: 'cust-104',
      customerName: 'Ananya Joshi',
      customerPhone: '9800445566',
      influencerId: inf1Id,
      linkId: link2Id,
      campaignId: camp2Id,
      attributionSource: 'link_click',
      attributionModelUsed: 'last_click',
      referralCodeUsed: 'INF1024ACC',
      isFirstCustomerOrder: false,
      orderTotal: 4200,
      refundedAmount: 4200,
      paymentMethod: 'prepaid',
      paymentStatus: 'refunded',
      orderStatus: 'cancelled',
      branchId: 'OUTLET-LKO-01',
      itemsSnapshot: [
        { productId: 'PROD-PB-01', productName: '20000mAh Fast Power Bank', category: 'Mobile Accessories', quantity: 2, unitPrice: 2100, lineTotal: 4200 },
      ],
      attributedAt: daysAgo(6),
      updatedAt: daysAgo(5),
    },
    {
      id: 'attr-005',
      orderId: 'JE-ORD-9130',
      customerId: 'cust-105',
      customerName: 'Vikram Singh',
      customerPhone: '9800556677',
      influencerId: inf2Id,
      linkId: link3Id,
      campaignId: camp1Id,
      attributionSource: 'link_click',
      attributionModelUsed: 'last_click',
      referralCodeUsed: 'INF1025',
      isFirstCustomerOrder: true,
      orderTotal: 34500,
      refundedAmount: 0,
      paymentMethod: 'prepaid',
      paymentStatus: 'paid',
      orderStatus: 'delivered',
      branchId: 'OUTLET-LKO-02',
      itemsSnapshot: [
        { productId: 'PROD-AC-15', productName: '1.5 Ton 5-Star Inverter Split AC', category: 'Home Appliances', quantity: 1, unitPrice: 34500, lineTotal: 34500 },
      ],
      returnWindowEndsAt: daysAgo(1),
      attributedAt: daysAgo(9),
      updatedAt: daysAgo(1),
    },
    {
      id: 'attr-006',
      orderId: 'JE-ORD-9142',
      customerId: 'cust-106',
      customerName: 'Meera Nair',
      customerPhone: '9800667788',
      influencerId: inf3Id,
      linkId: link4Id,
      attributionSource: 'link_click',
      attributionModelUsed: 'last_click',
      referralCodeUsed: 'INF1026',
      isFirstCustomerOrder: true,
      orderTotal: 9200,
      refundedAmount: 0,
      paymentMethod: 'upi',
      paymentStatus: 'paid',
      orderStatus: 'delivered',
      branchId: 'OUTLET-MUM-01',
      itemsSnapshot: [
        { productId: 'PROD-PC-01', productName: 'Ionic Hair Dryer & Trimmer Combo', category: 'Personal Care', quantity: 2, unitPrice: 4600, lineTotal: 9200 },
      ],
      returnWindowEndsAt: daysAgo(1),
      attributedAt: daysAgo(8),
      updatedAt: daysAgo(1),
    },
  ];

  const commissionRules: CommissionRuleRecord[] = [
    ...defaultCategoryCommissionRules(),
    {
      id: 'rule-inf1024-acc-p2',
      name: 'Riya Tech — Mobile Accessories Special (9.5%)',
      priorityTier: 2,
      commissionType: 'category_based',
      rateOrAmount: 9.5,
      minOrderValue: 499,
      influencerId: inf1Id,
      categoryName: 'Mobile Accessories',
      customerType: 'all',
      orderSequence: 'all',
      effectiveFrom: '2026-01-01T00:00:00.000Z',
      versionNumber: 1,
      isActive: true,
      createdBy: 'Aarav Sharma',
      createdAt: daysAgo(20),
      updatedAt: daysAgo(20),
    },
    {
      id: 'rule-group-tech-p4',
      name: 'Tech Creators Group Default (6%)',
      priorityTier: 4,
      commissionType: 'percentage',
      rateOrAmount: 6,
      minOrderValue: 0,
      influencerGroup: 'Tech Creators',
      customerType: 'all',
      orderSequence: 'all',
      effectiveFrom: '2026-01-01T00:00:00.000Z',
      versionNumber: 1,
      isActive: true,
      createdBy: 'Super Admin',
      createdAt: daysAgo(25),
      updatedAt: daysAgo(25),
    },
  ];

  const commissionTransactions: CommissionTransactionRecord[] = [
    {
      id: 'ctx-001',
      idempotencyKey: 'order-comm-JE-ORD-9101',
      attributionId: 'attr-001',
      orderId: 'JE-ORD-9101',
      influencerId: inf1Id,
      campaignId: camp1Id,
      ruleId: 'rule-group-tech-p4',
      ruleVersion: 1,
      rulePriorityMatched: 4,
      transactionKind: 'order_commission',
      grossOrderAmount: 24500,
      commissionableAmount: 24500,
      grossCommission: 1470,
      deductionAmount: 0,
      netCommission: 1470,
      status: 'available',
      calculationBreakdown: {
        ruleName: 'Tech Creators Group Default (6%)',
        commissionType: 'percentage',
        priorityLabel: PRIORITY_TIER_LABELS[4],
      },
      reason: 'Order delivered & return window completed',
      notes: '',
      createdBy: 'System',
      approvedBy: 'Aarav Sharma',
      approvedAt: daysAgo(4),
      createdAt: daysAgo(12),
      updatedAt: daysAgo(4),
    },
    {
      id: 'ctx-002',
      idempotencyKey: 'order-comm-JE-ORD-9108',
      attributionId: 'attr-002',
      orderId: 'JE-ORD-9108',
      influencerId: inf1Id,
      campaignId: camp2Id,
      ruleId: 'rule-inf1024-acc-p2',
      ruleVersion: 1,
      rulePriorityMatched: 2,
      transactionKind: 'order_commission',
      grossOrderAmount: 14800,
      commissionableAmount: 14800,
      grossCommission: 1406,
      deductionAmount: 0,
      netCommission: 1406,
      status: 'available',
      calculationBreakdown: {
        ruleName: 'Riya Tech — Mobile Accessories Special (9.5%)',
        commissionType: 'category_based',
        priorityLabel: PRIORITY_TIER_LABELS[2],
      },
      reason: 'Order delivered & return window completed',
      notes: '',
      createdBy: 'System',
      approvedBy: 'Aarav Sharma',
      approvedAt: daysAgo(2),
      createdAt: daysAgo(10),
      updatedAt: daysAgo(2),
    },
    {
      id: 'ctx-003',
      idempotencyKey: 'order-comm-JE-ORD-9115',
      attributionId: 'attr-003',
      orderId: 'JE-ORD-9115',
      influencerId: inf1Id,
      campaignId: camp1Id,
      ruleId: 'rule-group-tech-p4',
      ruleVersion: 1,
      rulePriorityMatched: 4,
      transactionKind: 'order_commission',
      grossOrderAmount: 18900,
      commissionableAmount: 18900,
      grossCommission: 1134,
      deductionAmount: 0,
      netCommission: 1134,
      status: 'pending',
      calculationBreakdown: {
        ruleName: 'Tech Creators Group Default (6%)',
        commissionType: 'percentage',
        priorityLabel: PRIORITY_TIER_LABELS[4],
      },
      reason: 'Awaiting COD delivery & return window completion',
      notes: '',
      createdBy: 'System',
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2),
    },
    {
      id: 'ctx-004',
      idempotencyKey: 'order-comm-JE-ORD-9120',
      attributionId: 'attr-004',
      orderId: 'JE-ORD-9120',
      influencerId: inf1Id,
      campaignId: camp2Id,
      ruleId: 'rule-inf1024-acc-p2',
      ruleVersion: 1,
      rulePriorityMatched: 2,
      transactionKind: 'order_commission',
      grossOrderAmount: 4200,
      commissionableAmount: 4200,
      grossCommission: 399,
      deductionAmount: 399,
      netCommission: 0,
      status: 'reversed',
      calculationBreakdown: {
        ruleName: 'Riya Tech — Mobile Accessories Special (9.5%)',
        commissionType: 'category_based',
        priorityLabel: PRIORITY_TIER_LABELS[2],
      },
      reason: 'Reversed via ledger entry due to customer cancellation',
      notes: 'Original commission preserved for audit trail.',
      createdBy: 'System',
      createdAt: daysAgo(6),
      updatedAt: daysAgo(5),
    },
    {
      id: 'ctx-005',
      idempotencyKey: 'order-comm-JE-ORD-9130',
      attributionId: 'attr-005',
      orderId: 'JE-ORD-9130',
      influencerId: inf2Id,
      campaignId: camp1Id,
      rulePriorityMatched: 5,
      transactionKind: 'order_commission',
      grossOrderAmount: 34500,
      commissionableAmount: 34500,
      grossCommission: 2415,
      deductionAmount: 0,
      netCommission: 2415,
      status: 'available',
      calculationBreakdown: {
        ruleName: 'Campaign: Smart Electronics Mega Fest',
        commissionType: 'percentage',
        priorityLabel: PRIORITY_TIER_LABELS[5],
      },
      reason: 'Order delivered & return window completed',
      notes: '',
      createdBy: 'System',
      approvedBy: 'Aarav Sharma',
      approvedAt: daysAgo(1),
      createdAt: daysAgo(9),
      updatedAt: daysAgo(1),
    },
    {
      id: 'ctx-006',
      idempotencyKey: 'order-comm-JE-ORD-9142',
      attributionId: 'attr-006',
      orderId: 'JE-ORD-9142',
      influencerId: inf3Id,
      ruleId: 'rule-global-cat-5',
      ruleVersion: 1,
      rulePriorityMatched: 6,
      transactionKind: 'order_commission',
      grossOrderAmount: 9200,
      commissionableAmount: 9200,
      grossCommission: 552,
      deductionAmount: 0,
      netCommission: 552,
      status: 'available',
      calculationBreakdown: {
        ruleName: 'Global Category Rule — Personal Care (6%)',
        commissionType: 'category_based',
        priorityLabel: PRIORITY_TIER_LABELS[6],
      },
      reason: 'Order delivered & return window completed',
      notes: '',
      createdBy: 'System',
      approvedBy: 'Neha Verma',
      approvedAt: daysAgo(1),
      createdAt: daysAgo(8),
      updatedAt: daysAgo(1),
    },
  ];

  const wallets: Record<string, InfluencerWalletRecord> = {
    [inf1Id]: {
      influencerId: inf1Id,
      pendingBalance: 1134,
      approvedBalance: 2876,
      availableBalance: 2876,
      lockedForPayout: 0,
      totalGrossEarned: 6409,
      totalDeductions: 399,
      totalBonuses: 1000,
      totalPaid: 3000,
      updatedAt: ts,
    },
    [inf2Id]: {
      influencerId: inf2Id,
      pendingBalance: 0,
      approvedBalance: 2415,
      availableBalance: 2415,
      lockedForPayout: 0,
      totalGrossEarned: 2415,
      totalDeductions: 0,
      totalBonuses: 0,
      totalPaid: 0,
      updatedAt: ts,
    },
    [inf3Id]: {
      influencerId: inf3Id,
      pendingBalance: 0,
      approvedBalance: 552,
      availableBalance: 552,
      lockedForPayout: 0,
      totalGrossEarned: 552,
      totalDeductions: 0,
      totalBonuses: 0,
      totalPaid: 0,
      updatedAt: ts,
    },
  };

  const walletLedger: WalletLedgerEntry[] = [
    {
      id: 'led-001',
      idempotencyKey: 'led-seed-1',
      influencerId: inf1Id,
      entryType: 'commission_available',
      direction: 'credit',
      amount: 1470,
      balanceBucket: 'available',
      balanceAfter: 1470,
      relatedOrderId: 'JE-ORD-9101',
      relatedCommissionId: 'ctx-001',
      reason: 'Commission released after 7-day return window (JE-ORD-9101)',
      notes: '',
      approvalStatus: 'approved',
      createdBy: 'System',
      createdAt: daysAgo(4),
    },
    {
      id: 'led-002',
      idempotencyKey: 'led-seed-2',
      influencerId: inf1Id,
      entryType: 'commission_available',
      direction: 'credit',
      amount: 1406,
      balanceBucket: 'available',
      balanceAfter: 2876,
      relatedOrderId: 'JE-ORD-9108',
      relatedCommissionId: 'ctx-002',
      reason: 'Commission released after 7-day return window (JE-ORD-9108)',
      notes: '',
      approvalStatus: 'approved',
      createdBy: 'System',
      createdAt: daysAgo(2),
    },
    {
      id: 'led-003',
      idempotencyKey: 'led-seed-3',
      influencerId: inf1Id,
      entryType: 'commission_reversal',
      direction: 'debit',
      amount: 399,
      balanceBucket: 'pending',
      balanceAfter: 1134,
      relatedOrderId: 'JE-ORD-9120',
      relatedCommissionId: 'ctx-004',
      reason: 'Customer cancellation reversal for order JE-ORD-9120',
      notes: 'Immutable reversal entry',
      approvalStatus: 'approved',
      createdBy: 'System',
      createdAt: daysAgo(5),
    },
    {
      id: 'led-004',
      idempotencyKey: 'led-seed-4',
      influencerId: inf2Id,
      entryType: 'commission_available',
      direction: 'credit',
      amount: 2415,
      balanceBucket: 'available',
      balanceAfter: 2415,
      relatedOrderId: 'JE-ORD-9130',
      relatedCommissionId: 'ctx-005',
      reason: 'Commission released after 7-day return window (JE-ORD-9130)',
      notes: '',
      approvalStatus: 'approved',
      createdBy: 'System',
      createdAt: daysAgo(1),
    },
  ];

  const payoutRequests: PayoutRequestRecord[] = [
    {
      id: 'pay-req-001',
      requestNumber: 'PAY-2026-0001',
      idempotencyKey: 'payout-seed-1',
      influencerId: inf1Id,
      grossAmount: 3000,
      tdsDeducted: 0,
      netPayable: 3000,
      payoutMethod: 'upi',
      destinationSnapshot: { upiId: 'riyatech@okhdfcbank', accountHolder: 'Riya Kapoor' },
      status: 'paid',
      requiresAdminApproval: false,
      managerReviewedBy: 'Aarav Sharma',
      managerReviewedAt: daysAgo(15),
      retryCount: 0,
      payoutReference: 'JE-PAY-REF-9001',
      utrNumber: 'UTR434219881204',
      requestedAt: daysAgo(16),
      paidAt: daysAgo(14),
      updatedAt: daysAgo(14),
    },
  ];

  const payoutTransactions: PayoutTransactionRecord[] = [
    {
      id: 'pay-txn-001',
      payoutRequestId: 'pay-req-001',
      influencerId: inf1Id,
      attemptNumber: 1,
      amount: 3000,
      payoutMethod: 'upi',
      payoutReference: 'JE-PAY-REF-9001',
      utrNumber: 'UTR434219881204',
      status: 'paid',
      processedBy: 'Finance Admin',
      verifiedAt: daysAgo(14),
      createdAt: daysAgo(14),
    },
  ];

  const notifications: InfluencerNotificationRecord[] = [
    {
      id: 'notif-001',
      recipientUserId: 'usr-inf-1024',
      influencerId: inf1Id,
      eventType: 'commission_credited',
      title: 'Commission Credited to Available Wallet',
      message: '₹1,406 from order JE-ORD-9108 cleared the 7-day return window and is ready for withdrawal.',
      channel: 'in_app',
      isRead: false,
      createdAt: daysAgo(2),
    },
    {
      id: 'notif-002',
      recipientUserId: 'usr-inf-1024',
      influencerId: inf1Id,
      eventType: 'campaign_launched',
      title: 'Campaign Active: Mobile Accessories 10% Turbo Drive',
      message: 'Earn 9.5% commission on Mobile Accessories orders and unlock ₹1,500 milestone bonuses.',
      channel: 'in_app',
      isRead: false,
      createdAt: daysAgo(14),
    },
  ];

  const auditLogs: InfluencerAuditLogRecord[] = [
    {
      id: 'aud-init-1',
      actorId: 'system',
      actorName: 'System',
      actorRole: 'super_admin',
      action: 'affiliate_system_initialized',
      entityType: 'global_settings',
      entityId: 'default',
      detail: 'Initialized Influencer & Affiliate Management System with 6-level commission priority engine.',
      integrityHash: sha256Short('GENESIS|affiliate_system_initialized'),
      createdAt: daysAgo(20),
    },
  ];

  return {
    seq: { influencer: 1026, manager: 102, campaign: 2, payout: 1 },
    globalSettings: defaultGlobalSettings(),
    managers,
    influencers,
    assignments,
    campaigns,
    links,
    clicks,
    attributions,
    commissionRules,
    commissionRuleVersions: [],
    deductionRules: defaultDeductionRuleTemplates(),
    commissionTransactions,
    wallets,
    walletLedger,
    payoutRequests,
    payoutTransactions,
    fraudFlags: [],
    notifications,
    auditLogs,
  };
}

class InfluencerAffiliateService {
  private state: AffiliatePersistenceState;
  private activeWithdrawalLocks = new Set<string>();

  constructor() {
    this.state = this.loadState();
  }

  private createEmptyTestState(): AffiliatePersistenceState {
    return {
      seq: { influencer: 1000, manager: 100, campaign: 0, payout: 0 },
      globalSettings: defaultGlobalSettings(),
      managers: [],
      influencers: [],
      assignments: [],
      campaigns: [],
      links: [],
      clicks: [],
      attributions: [],
      commissionRules: defaultCategoryCommissionRules(),
      commissionRuleVersions: [],
      deductionRules: defaultDeductionRuleTemplates(),
      commissionTransactions: [],
      wallets: {},
      walletLedger: [],
      payoutRequests: [],
      payoutTransactions: [],
      fraudFlags: [],
      notifications: [],
      auditLogs: [],
    };
  }

  private loadState(): AffiliatePersistenceState {
    if (isIsolatedTestMode()) {
      return this.createEmptyTestState();
    }
    try {
      if (fs.existsSync(STATE_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
        if (parsed && parsed.globalSettings && Array.isArray(parsed.influencers)) {
          return parsed as AffiliatePersistenceState;
        }
      }
    } catch {
      // fallback to seed state
    }
    const seeded = createSeedRuntimeState();
    this.persistState(seeded);
    return seeded;
  }

  private persistState(nextState: AffiliatePersistenceState = this.state): void {
    if (isIsolatedTestMode()) return;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${STATE_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(nextState, null, 2), 'utf8');
      fs.renameSync(tmp, STATE_FILE);
    } catch {
      // Non-blocking persistence guard
    }
  }

  private syncSupabaseNonBlocking(table: string, row: Record<string, unknown>, conflictCol?: string): void {
    if (isIsolatedTestMode()) return;
    const client = getServerSupabaseAdmin();
    if (!client) return;
    const op = conflictCol
      ? client.from(table).upsert(row, { onConflict: conflictCol })
      : client.from(table).insert(row);
    void Promise.resolve(op).catch(() => {});
  }

  // --------------------------------------------------------------------------
  // IMMUTABLE AUDIT LOG & NOTIFICATIONS
  // --------------------------------------------------------------------------
  private appendAudit(
    actor: AffiliateActor,
    action: string,
    entityType: string,
    entityId: string,
    detail: string,
    beforeState?: Record<string, unknown>,
    afterState?: Record<string, unknown>
  ): InfluencerAuditLogRecord {
    const prevHash = this.state.auditLogs[0]?.integrityHash || 'GENESIS';
    const createdAt = nowIso();
    const payload = `${prevHash}|${actor.id}|${action}|${entityType}|${entityId}|${detail}|${createdAt}`;
    const entry: InfluencerAuditLogRecord = {
      id: makeUuid(),
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action,
      entityType,
      entityId,
      beforeState,
      afterState,
      detail,
      ipAddress: actor.ipAddress,
      integrityHash: `AFF-${sha256Short(payload)}`,
      createdAt,
    };
    this.state.auditLogs.unshift(entry);
    if (this.state.auditLogs.length > 5000) {
      this.state.auditLogs = this.state.auditLogs.slice(0, 5000);
    }
    this.syncSupabaseNonBlocking('influencer_audit_logs', {
      id: entry.id,
      actor_id: entry.actorId,
      actor_name: entry.actorName,
      actor_role: entry.actorRole,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId,
      before_state: entry.beforeState || null,
      after_state: entry.afterState || null,
      detail: entry.detail,
      ip_address: entry.ipAddress || null,
      integrity_hash: entry.integrityHash,
      created_at: entry.createdAt,
    });
    return entry;
  }

  private pushNotification(params: {
    recipientUserId: string;
    influencerId?: string;
    eventType: string;
    title: string;
    message: string;
    channel?: 'in_app' | 'email' | 'whatsapp';
    metadata?: Record<string, unknown>;
  }): InfluencerNotificationRecord {
    const notif: InfluencerNotificationRecord = {
      id: makeUuid(),
      recipientUserId: params.recipientUserId,
      influencerId: params.influencerId,
      eventType: params.eventType,
      title: params.title,
      message: params.message,
      channel: params.channel || 'in_app',
      metadata: params.metadata,
      isRead: false,
      createdAt: nowIso(),
    };
    this.state.notifications.unshift(notif);
    if (this.state.notifications.length > 2000) {
      this.state.notifications = this.state.notifications.slice(0, 2000);
    }
    return notif;
  }

  // --------------------------------------------------------------------------
  // RBAC SCOPE RESOLUTION HELPERS
  // --------------------------------------------------------------------------
  private isSuperOrFinance(actor: AffiliateActor): boolean {
    return (
      actor.role === 'super_admin' ||
      actor.role === 'finance_admin' ||
      actor.role === 'finance_manager' ||
      actor.role === 'marketing_manager'
    );
  }

  public resolveActorManager(actor: AffiliateActor): InfluencerManagerRecord | undefined {
    return this.state.managers.find(
      (m) =>
        m.userId === actor.id ||
        (actor.email && m.email.toLowerCase() === actor.email.toLowerCase())
    );
  }

  public resolveActorInfluencer(actor: AffiliateActor): InfluencerRecord | undefined {
    return this.state.influencers.find(
      (i) =>
        i.userId === actor.id ||
        (actor.email && i.email.toLowerCase() === actor.email.toLowerCase())
    );
  }

  public getAccessibleInfluencerIds(actor: AffiliateActor): Set<string> | 'ALL' {
    if (this.isSuperOrFinance(actor)) return 'ALL';
    if (actor.role === 'influencer_manager') {
      const mgr = this.resolveActorManager(actor);
      if (!mgr) return new Set();
      if (mgr.canViewAllInfluencers) return 'ALL';
      return new Set(
        this.state.influencers
          .filter((i) => i.assignedManagerId === mgr.id)
          .map((i) => i.id)
      );
    }
    if (actor.role === 'influencer') {
      const inf = this.resolveActorInfluencer(actor);
      return inf ? new Set([inf.id]) : new Set();
    }
    return new Set();
  }

  private assertCanAccessInfluencer(actor: AffiliateActor, influencerId: string): ServiceResult<InfluencerRecord> {
    const inf = this.state.influencers.find((i) => i.id === influencerId);
    if (!inf) return { ok: false, status: 404, error: 'Influencer not found.' };
    const scope = this.getAccessibleInfluencerIds(actor);
    if (scope !== 'ALL' && !scope.has(inf.id)) {
      return {
        ok: false,
        status: 403,
        error: 'Access denied: you are not authorized to access this influencer record.',
      };
    }
    return { ok: true, data: inf };
  }

  private ensureWallet(influencerId: string): InfluencerWalletRecord {
    if (!this.state.wallets[influencerId]) {
      this.state.wallets[influencerId] = {
        influencerId,
        pendingBalance: 0,
        approvedBalance: 0,
        availableBalance: 0,
        lockedForPayout: 0,
        totalGrossEarned: 0,
        totalDeductions: 0,
        totalBonuses: 0,
        totalPaid: 0,
        updatedAt: nowIso(),
      };
    }
    return this.state.wallets[influencerId];
  }

  private appendLedgerEntry(entry: Omit<WalletLedgerEntry, 'id' | 'createdAt'>): WalletLedgerEntry | null {
    const existing = this.state.walletLedger.find((l) => l.idempotencyKey === entry.idempotencyKey);
    if (existing) return null;
    const record: WalletLedgerEntry = {
      ...entry,
      id: makeUuid(),
      createdAt: nowIso(),
    };
    this.state.walletLedger.unshift(record);
    return record;
  }

  // --------------------------------------------------------------------------
  // GLOBAL SETTINGS (Super Admin)
  // --------------------------------------------------------------------------
  public getGlobalSettings(): InfluencerGlobalSettings {
    return { ...this.state.globalSettings };
  }

  public updateGlobalSettings(
    patch: Partial<InfluencerGlobalSettings>,
    actor: AffiliateActor
  ): ServiceResult<InfluencerGlobalSettings> {
    if (actor.role !== 'super_admin') {
      return {
        ok: false,
        status: 403,
        error: 'Only Super Admin can modify global affiliate commission and payout policies.',
      };
    }
    const before = { ...this.state.globalSettings };
    const next: InfluencerGlobalSettings = {
      ...this.state.globalSettings,
      ...patch,
      updatedBy: actor.name,
      updatedAt: nowIso(),
    };
    if (next.defaultCommissionValue < 0 || next.minWithdrawalAmount < 0 || next.maxWithdrawalAmount <= 0) {
      return { ok: false, status: 400, error: 'Invalid negative or zero monetary threshold.' };
    }
    if (![7, 15, 30, 60].includes(next.attributionWindowDays)) {
      return { ok: false, status: 400, error: 'Attribution window must be 7, 15, 30, or 60 days.' };
    }
    this.state.globalSettings = next;
    this.appendAudit(
      actor,
      'global_policy_updated',
      'global_settings',
      'default',
      `Updated global affiliate policy (model=${next.attributionModel}, window=${next.attributionWindowDays}d, default=${next.defaultCommissionValue}).`,
      before as unknown as Record<string, unknown>,
      next as unknown as Record<string, unknown>
    );
    this.persistState();
    return { ok: true, data: next };
  }

  // --------------------------------------------------------------------------
  // MANAGERS CRUD (Super Admin)
  // --------------------------------------------------------------------------
  public listManagers(): InfluencerManagerRecord[] {
    return [...this.state.managers];
  }

  public createManager(
    input: Partial<InfluencerManagerRecord>,
    actor: AffiliateActor
  ): ServiceResult<InfluencerManagerRecord> {
    if (actor.role !== 'super_admin') {
      return { ok: false, status: 403, error: 'Only Super Admin can create influencer managers.' };
    }
    const name = String(input.name || '').trim();
    const email = String(input.email || '').trim().toLowerCase();
    const userId = String(input.userId || makeUuid()).trim();
    if (!name || !email) {
      return { ok: false, status: 400, error: 'Manager name and email are required.' };
    }
    if (this.state.managers.some((m) => m.email.toLowerCase() === email)) {
      return { ok: false, status: 409, error: 'A manager with this email already exists.' };
    }
    this.state.seq.manager += 1;
    const ts = nowIso();
    const record: InfluencerManagerRecord = {
      id: input.id || makeUuid(),
      managerCode: `MGR-${this.state.seq.manager}`,
      userId,
      name,
      email,
      mobile: String(input.mobile || '').trim(),
      department: 'marketing',
      canViewAllInfluencers: Boolean(input.canViewAllInfluencers),
      canApprovePayouts: input.canApprovePayouts !== false,
      maxPayoutApprovalLimit: Number(input.maxPayoutApprovalLimit ?? 25000),
      canConfigureCommissions: input.canConfigureCommissions !== false,
      canCreateDeductions: input.canCreateDeductions !== false,
      status: 'active',
      createdAt: ts,
      updatedAt: ts,
    };
    this.state.managers.push(record);
    this.appendAudit(actor, 'manager_created', 'influencer_manager', record.id, `Created manager ${record.name} (${record.managerCode}).`);
    this.persistState();
    return { ok: true, data: record };
  }

  public updateManager(
    managerId: string,
    patch: Partial<InfluencerManagerRecord>,
    actor: AffiliateActor
  ): ServiceResult<InfluencerManagerRecord> {
    if (actor.role !== 'super_admin') {
      return { ok: false, status: 403, error: 'Only Super Admin can update manager permissions.' };
    }
    const idx = this.state.managers.findIndex((m) => m.id === managerId);
    if (idx === -1) return { ok: false, status: 404, error: 'Manager not found.' };
    const before = { ...this.state.managers[idx] };
    const updated: InfluencerManagerRecord = {
      ...before,
      ...patch,
      id: before.id,
      managerCode: before.managerCode,
      updatedAt: nowIso(),
    };
    this.state.managers[idx] = updated;
    this.appendAudit(
      actor,
      'manager_updated',
      'influencer_manager',
      managerId,
      `Updated manager ${updated.name} permissions.`,
      before as unknown as Record<string, unknown>,
      updated as unknown as Record<string, unknown>
    );
    this.persistState();
    return { ok: true, data: updated };
  }

  // --------------------------------------------------------------------------
  // INFLUENCERS CRUD, STATUS, MANAGER ASSIGNMENT & PROFILE
  // --------------------------------------------------------------------------
  public listInfluencers(actor: AffiliateActor, query?: { search?: string; status?: string; managerId?: string }) {
    const scope = this.getAccessibleInfluencerIds(actor);
    const q = String(query?.search || '').trim().toLowerCase();
    return this.state.influencers
      .filter((inf) => {
        if (scope !== 'ALL' && !scope.has(inf.id)) return false;
        if (query?.status && query.status !== 'all' && inf.status !== query.status) return false;
        if (query?.managerId && query.managerId !== 'all' && inf.assignedManagerId !== query.managerId) return false;
        if (q) {
          return (
            inf.name.toLowerCase().includes(q) ||
            inf.email.toLowerCase().includes(q) ||
            inf.mobile.toLowerCase().includes(q) ||
            inf.influencerCode.toLowerCase().includes(q) ||
            inf.defaultReferralCode.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .map((inf) => {
        const wallet = this.ensureWallet(inf.id);
        const infLinks = this.state.links.filter((l) => l.influencerId === inf.id);
        const infAttrs = this.state.attributions.filter((a) => a.influencerId === inf.id);
        const totalClicks = infLinks.reduce((s, l) => s + l.totalClicks, 0);
        const totalRevenue = round2(
          infAttrs
            .filter((a) => a.orderStatus !== 'cancelled' && a.orderStatus !== 'returned')
            .reduce((s, a) => s + Math.max(0, a.orderTotal - a.refundedAmount), 0)
        );
        const mgr = this.state.managers.find((m) => m.id === inf.assignedManagerId);
        return {
          ...inf,
          assignedManagerName: mgr?.name || 'Unassigned',
          wallet,
          metrics: {
            totalClicks,
            totalOrders: infAttrs.length,
            deliveredOrders: infAttrs.filter((a) => a.orderStatus === 'delivered').length,
            revenue: totalRevenue,
            commissionEarned: wallet.totalGrossEarned,
            availableBalance: wallet.availableBalance,
          },
        };
      });
  }

  public getInfluencerDetail(influencerId: string, actor: AffiliateActor): ServiceResult<Record<string, unknown>> {
    const access = this.assertCanAccessInfluencer(actor, influencerId);
    if (!access.ok) return access;
    const inf = access.data;
    const wallet = this.ensureWallet(inf.id);
    const mgr = this.state.managers.find((m) => m.id === inf.assignedManagerId);
    return {
      ok: true,
      data: {
        influencer: inf,
        assignedManager: mgr || null,
        wallet,
        links: this.state.links.filter((l) => l.influencerId === inf.id),
        campaigns: this.state.campaigns.filter(
          (c) => c.eligibleInfluencerIds.length === 0 || c.eligibleInfluencerIds.includes(inf.id)
        ),
        attributions: this.state.attributions.filter((a) => a.influencerId === inf.id),
        commissionRules: this.state.commissionRules.filter(
          (r) => r.influencerId === inf.id || r.influencerGroup === inf.groupName
        ),
        commissionTransactions: this.state.commissionTransactions.filter((t) => t.influencerId === inf.id),
        walletLedger: this.state.walletLedger.filter((l) => l.influencerId === inf.id),
        payoutRequests: this.state.payoutRequests.filter((p) => p.influencerId === inf.id),
        fraudFlags: this.state.fraudFlags.filter((f) => f.influencerId === inf.id),
        auditLogs: this.state.auditLogs.filter((a) => a.entityId === inf.id).slice(0, 50),
      },
    };
  }

  public createInfluencer(
    input: Partial<InfluencerRecord>,
    actor: AffiliateActor
  ): ServiceResult<InfluencerRecord> {
    if (!['super_admin', 'influencer_manager', 'marketing_manager'].includes(actor.role)) {
      return { ok: false, status: 403, error: 'Insufficient permissions to create influencer accounts.' };
    }
    const name = String(input.name || '').trim();
    const email = String(input.email || '').trim().toLowerCase();
    const mobile = String(input.mobile || '').trim();
    if (!name || !email || !mobile) {
      return { ok: false, status: 400, error: 'Influencer name, email, and mobile number are required.' };
    }
    if (this.state.influencers.some((i) => i.email.toLowerCase() === email)) {
      return { ok: false, status: 409, error: 'An influencer with this email already exists.' };
    }

    this.state.seq.influencer += 1;
    const code = String(input.defaultReferralCode || `INF${this.state.seq.influencer}`)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');

    if (this.state.influencers.some((i) => i.defaultReferralCode === code)) {
      return { ok: false, status: 409, error: `Referral code "${code}" is already in use.` };
    }

    const actorMgr = actor.role === 'influencer_manager' ? this.resolveActorManager(actor) : undefined;
    const assignedManagerId = input.assignedManagerId || actorMgr?.id;

    const ts = nowIso();
    const inf: InfluencerRecord = {
      id: input.id || makeUuid(),
      influencerCode: code,
      userId: input.userId || `usr-${code.toLowerCase()}`,
      name,
      email,
      mobile,
      defaultReferralCode: code,
      couponCode: input.couponCode ? String(input.couponCode).trim().toUpperCase() : undefined,
      groupName: String(input.groupName || 'Standard').trim(),
      tierLevel: input.tierLevel || 'Bronze',
      assignedManagerId,
      parentInfluencerId: input.parentInfluencerId,
      status: input.status || 'active',
      onboardingStatus: input.onboardingStatus || 'approved',
      socialLinks: input.socialLinks || {},
      audienceDetails: input.audienceDetails || {
        totalFollowers: 0,
        primaryPlatform: 'Instagram',
        niche: 'Electronics',
        topCities: [],
        engagementRatePct: 0,
      },
      kycStatus: input.kycStatus || 'pending',
      panMasked: input.panMasked,
      gstin: input.gstin,
      payoutMethod: input.payoutMethod || 'upi',
      upiId: input.upiId,
      bankAccountHolder: input.bankAccountHolder,
      bankName: input.bankName,
      bankAccountMasked: input.bankAccountMasked,
      bankIfsc: input.bankIfsc,
      paymentVerified: Boolean(input.paymentVerified),
      customLandingSlug: input.customLandingSlug || code.toLowerCase(),
      webhookUrl: input.webhookUrl,
      internalNotes: [],
      sampleExpensesTotal: Number(input.sampleExpensesTotal || 0),
      lastActiveAt: ts,
      registeredAt: ts,
      createdAt: ts,
      updatedAt: ts,
    };

    this.state.influencers.unshift(inf);
    this.ensureWallet(inf.id);

    // Auto-create default referral link
    const defaultLink: ReferralLinkRecord = {
      id: makeUuid(),
      influencerId: inf.id,
      referralCode: inf.defaultReferralCode,
      trackingUrl: `https://javedelectronics.in/?ref=${encodeURIComponent(inf.defaultReferralCode)}&utm_source=influencer&utm_medium=affiliate`,
      targetType: 'storefront',
      utmSource: 'influencer',
      utmMedium: 'affiliate',
      utmCampaign: 'default',
      isActive: true,
      totalClicks: 0,
      uniqueClicks: 0,
      returningVisitors: 0,
      addToCartEvents: 0,
      checkoutEvents: 0,
      completedPurchases: 0,
      revenueGenerated: 0,
      createdAt: ts,
      updatedAt: ts,
    };
    this.state.links.unshift(defaultLink);

    if (assignedManagerId) {
      this.state.assignments.unshift({
        id: makeUuid(),
        influencerId: inf.id,
        managerId: assignedManagerId,
        assignedBy: actor.name,
        reason: 'Initial onboarding assignment',
        isActive: true,
        assignedAt: ts,
      });
    }

    this.pushNotification({
      recipientUserId: inf.userId,
      influencerId: inf.id,
      eventType: 'referral_registered',
      title: 'Welcome to Javed Electronics Affiliate Program',
      message: `Your referral code ${inf.defaultReferralCode} is live. Share your link to start earning commissions.`,
    });

    this.appendAudit(actor, 'influencer_created', 'influencer', inf.id, `Created influencer ${inf.name} (${inf.influencerCode}).`);
    this.persistState();
    return { ok: true, data: inf };
  }

  public updateInfluencer(
    influencerId: string,
    patch: Partial<InfluencerRecord>,
    actor: AffiliateActor
  ): ServiceResult<InfluencerRecord> {
    const access = this.assertCanAccessInfluencer(actor, influencerId);
    if (!access.ok) return access;

    const idx = this.state.influencers.findIndex((i) => i.id === influencerId);
    const before = { ...this.state.influencers[idx] };

    // Influencers can only edit their own profile/social/payment fields, never status/manager/tier/kyc
    let sanitizedPatch: Partial<InfluencerRecord> = { ...patch };
    if (actor.role === 'influencer') {
      sanitizedPatch = {
        name: patch.name ?? before.name,
        mobile: patch.mobile ?? before.mobile,
        socialLinks: patch.socialLinks ?? before.socialLinks,
        audienceDetails: patch.audienceDetails ?? before.audienceDetails,
        payoutMethod: patch.payoutMethod ?? before.payoutMethod,
        upiId: patch.upiId ?? before.upiId,
        bankAccountHolder: patch.bankAccountHolder ?? before.bankAccountHolder,
        bankName: patch.bankName ?? before.bankName,
        bankAccountMasked: patch.bankAccountMasked ?? before.bankAccountMasked,
        bankIfsc: patch.bankIfsc ?? before.bankIfsc,
        gstin: patch.gstin ?? before.gstin,
      };
    }

    const updated: InfluencerRecord = {
      ...before,
      ...sanitizedPatch,
      id: before.id,
      influencerCode: before.influencerCode,
      updatedAt: nowIso(),
    };
    this.state.influencers[idx] = updated;

    const actionName =
      patch.status && patch.status !== before.status
        ? `influencer_status_${patch.status}`
        : 'influencer_updated';
    this.appendAudit(
      actor,
      actionName,
      'influencer',
      influencerId,
      `Updated influencer ${updated.name} (${actionName}).`,
      { status: before.status, tierLevel: before.tierLevel, assignedManagerId: before.assignedManagerId },
      { status: updated.status, tierLevel: updated.tierLevel, assignedManagerId: updated.assignedManagerId }
    );
    this.persistState();
    return { ok: true, data: updated };
  }

  public assignManager(
    influencerId: string,
    managerId: string,
    reason: string,
    actor: AffiliateActor
  ): ServiceResult<InfluencerRecord> {
    if (!['super_admin', 'marketing_manager', 'influencer_manager'].includes(actor.role)) {
      return { ok: false, status: 403, error: 'Unauthorized to assign influencer managers.' };
    }
    const infIdx = this.state.influencers.findIndex((i) => i.id === influencerId);
    if (infIdx === -1) return { ok: false, status: 404, error: 'Influencer not found.' };
    const mgr = this.state.managers.find((m) => m.id === managerId);
    if (!mgr) return { ok: false, status: 404, error: 'Target manager not found.' };

    const beforeMgr = this.state.influencers[infIdx].assignedManagerId;
    const ts = nowIso();
    for (const a of this.state.assignments) {
      if (a.influencerId === influencerId && a.isActive) {
        a.isActive = false;
        a.unassignedAt = ts;
      }
    }
    this.state.assignments.unshift({
      id: makeUuid(),
      influencerId,
      managerId,
      assignedBy: actor.name,
      reason: reason || 'Manager assignment updated',
      isActive: true,
      assignedAt: ts,
    });
    this.state.influencers[infIdx].assignedManagerId = managerId;
    this.state.influencers[infIdx].updatedAt = ts;

    this.appendAudit(
      actor,
      'manager_assigned',
      'influencer',
      influencerId,
      `Assigned influencer ${this.state.influencers[infIdx].name} to manager ${mgr.name}.`,
      { assignedManagerId: beforeMgr },
      { assignedManagerId: managerId }
    );
    this.persistState();
    return { ok: true, data: this.state.influencers[infIdx] };
  }

  public addInfluencerNote(influencerId: string, note: string, actor: AffiliateActor): ServiceResult<InfluencerRecord> {
    if (actor.role === 'influencer') {
      return { ok: false, status: 403, error: 'Influencers cannot edit internal manager notes.' };
    }
    const access = this.assertCanAccessInfluencer(actor, influencerId);
    if (!access.ok) return access;
    const clean = String(note || '').trim();
    if (!clean) return { ok: false, status: 400, error: 'Note cannot be empty.' };
    access.data.internalNotes.unshift({
      id: makeUuid(),
      authorName: actor.name,
      authorRole: actor.role,
      note: clean,
      createdAt: nowIso(),
    });
    access.data.updatedAt = nowIso();
    this.persistState();
    return { ok: true, data: access.data };
  }

  // --------------------------------------------------------------------------
  // REFERRAL LINKS CRUD & TRACKING (DEDUPLICATION + BOT FILTERING)
  // --------------------------------------------------------------------------
  public listLinks(actor: AffiliateActor, influencerId?: string): ReferralLinkRecord[] {
    const scope = this.getAccessibleInfluencerIds(actor);
    return this.state.links.filter((l) => {
      if (scope !== 'ALL' && !scope.has(l.influencerId)) return false;
      if (influencerId && l.influencerId !== influencerId) return false;
      return true;
    });
  }

  public createReferralLink(
    input: Partial<ReferralLinkRecord> & {
      influencerId?: string;
      sourceUrl?: string;
      baseOrigin?: string;
    },
    actor: AffiliateActor
  ): ServiceResult<ReferralLinkRecord> {
    const targetInfId =
      actor.role === 'influencer'
        ? this.resolveActorInfluencer(actor)?.id
        : input.influencerId;
    if (!targetInfId) {
      return { ok: false, status: 400, error: 'Target influencer ID is required.' };
    }
    const access = this.assertCanAccessInfluencer(actor, targetInfId);
    if (!access.ok) return access;
    const inf = access.data;
    if (inf.status === 'blocked' || inf.status === 'suspended') {
      return { ok: false, status: 403, error: 'Suspended or blocked influencer accounts cannot create referral links.' };
    }

    const rawCode = String(
      input.referralCode ||
        `${inf.influencerCode}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
    )
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');

    if (!rawCode) {
      return { ok: false, status: 400, error: 'Referral code could not be generated.' };
    }

    if (this.state.links.some((l) => l.referralCode === rawCode)) {
      return { ok: false, status: 409, error: `Referral code "${rawCode}" already exists.` };
    }

    const utmSource = String(input.utmSource || 'influencer').trim().slice(0, 80);
    const utmMedium = String(input.utmMedium || 'affiliate').trim().slice(0, 80);
    const campaign = input.campaignId
      ? this.state.campaigns.find((c) => c.id === input.campaignId)
      : undefined;
    const utmCampaign = String(input.utmCampaign || campaign?.campaignCode || 'evergreen').trim().slice(0, 100);

    // Resolve safe base origin (prefer current storefront origin when provided)
    let resolvedOrigin = 'https://javedelectronics.in';
    if (input.baseOrigin) {
      try {
        const parsedOrigin = new URL(String(input.baseOrigin).trim());
        if (parsedOrigin.protocol === 'http:' || parsedOrigin.protocol === 'https:') {
          resolvedOrigin = parsedOrigin.origin;
        }
      } catch {
        // Fall back to default origin
      }
    }

    let resolvedTargetType: ReferralLinkRecord['targetType'] = input.targetType || 'storefront';
    let resolvedProductId = input.targetProductId ? String(input.targetProductId).trim().slice(0, 120) : undefined;
    const resolvedProductName = input.targetProductName
      ? String(input.targetProductName).trim().slice(0, 160)
      : undefined;
    let resolvedCategory = input.targetCategory ? String(input.targetCategory).trim().slice(0, 120) : undefined;
    let resolvedBranchId = input.targetBranchId ? String(input.targetBranchId).trim().slice(0, 120) : undefined;
    let resolvedSourceProductUrl: string | undefined;

    let trackingUrl: string;
    const rawSourceUrl = String(input.sourceUrl || '').trim();

    if (rawSourceUrl) {
      let parsed: URL;
      try {
        const candidate = /^https?:\/\//i.test(rawSourceUrl)
          ? rawSourceUrl
          : rawSourceUrl.startsWith('/')
            ? `${resolvedOrigin}${rawSourceUrl}`
            : `https://${rawSourceUrl}`;
        parsed = new URL(candidate);
      } catch {
        return { ok: false, status: 400, error: 'Please enter a valid product URL starting with https:// or /?product=...' };
      }

      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { ok: false, status: 400, error: 'Only http:// and https:// product URLs are supported.' };
      }

      // Extract product / category / branch identifiers from pasted URL if not explicitly provided
      const qpProduct =
        parsed.searchParams.get('product') ||
        parsed.searchParams.get('productId') ||
        parsed.searchParams.get('sku') ||
        parsed.searchParams.get('p');
      const pathProductMatch = parsed.pathname.match(/\/(?:product|products|item|p)\/([^/?#]+)/i);

      if (!resolvedProductId) {
        const extractedProd = (qpProduct || (pathProductMatch ? decodeURIComponent(pathProductMatch[1]) : '')).trim();
        if (extractedProd) {
          resolvedProductId = extractedProd.slice(0, 120);
        }
      }

      const qpCategory = parsed.searchParams.get('category') || parsed.searchParams.get('cat');
      if (!resolvedCategory && qpCategory) {
        resolvedCategory = qpCategory.trim().slice(0, 120);
      }

      const qpBranch = parsed.searchParams.get('branch');
      if (!resolvedBranchId && qpBranch) {
        resolvedBranchId = qpBranch.trim().slice(0, 120);
      }

      if (resolvedProductId) {
        resolvedTargetType = 'product';
      } else if (resolvedCategory && resolvedTargetType === 'storefront') {
        resolvedTargetType = 'category';
      }

      // Preserve clean source URL before mutating tracking params
      const cleanSource = new URL(parsed.toString());
      cleanSource.searchParams.delete('ref');
      cleanSource.searchParams.delete('aff');
      cleanSource.searchParams.delete('utm_source');
      cleanSource.searchParams.delete('utm_medium');
      cleanSource.searchParams.delete('utm_campaign');
      resolvedSourceProductUrl = cleanSource.toString();

      // Build tracked URL directly on the pasted product URL
      parsed.searchParams.delete('aff');
      parsed.searchParams.set('ref', rawCode);
      if (resolvedProductId && !parsed.searchParams.get('product')) {
        parsed.searchParams.set('product', resolvedProductId);
      }
      if (resolvedCategory && !parsed.searchParams.get('category')) {
        parsed.searchParams.set('category', resolvedCategory);
      }
      if (resolvedBranchId && !parsed.searchParams.get('branch')) {
        parsed.searchParams.set('branch', resolvedBranchId);
      }
      parsed.searchParams.set('utm_source', utmSource);
      parsed.searchParams.set('utm_medium', utmMedium);
      if (utmCampaign) parsed.searchParams.set('utm_campaign', utmCampaign);
      trackingUrl = parsed.toString();
    } else {
      const urlParams = new URLSearchParams();
      urlParams.set('ref', rawCode);
      if (resolvedProductId) urlParams.set('product', resolvedProductId);
      if (resolvedCategory) urlParams.set('category', resolvedCategory);
      if (resolvedBranchId) urlParams.set('branch', resolvedBranchId);
      urlParams.set('utm_source', utmSource);
      urlParams.set('utm_medium', utmMedium);
      if (utmCampaign) urlParams.set('utm_campaign', utmCampaign);

      const basePath = input.customLandingPage
        ? `${resolvedOrigin}/${String(input.customLandingPage).replace(/^\/+/, '')}`
        : `${resolvedOrigin}/`;
      trackingUrl = `${basePath}?${urlParams.toString()}`;
      if (resolvedProductId) {
        resolvedSourceProductUrl = `${resolvedOrigin}/?product=${encodeURIComponent(resolvedProductId)}`;
      }
    }

    const ts = nowIso();
    const link: ReferralLinkRecord = {
      id: makeUuid(),
      influencerId: inf.id,
      campaignId: input.campaignId || undefined,
      referralCode: rawCode,
      trackingUrl,
      sourceProductUrl: resolvedSourceProductUrl,
      targetType: resolvedTargetType,
      targetProductId: resolvedProductId,
      targetProductName: resolvedProductName,
      targetCategory: resolvedCategory,
      targetBranchId: resolvedBranchId,
      customLandingPage: input.customLandingPage,
      utmSource,
      utmMedium,
      utmCampaign,
      expiresAt: input.expiresAt,
      isActive: input.isActive !== false,
      totalClicks: 0,
      uniqueClicks: 0,
      returningVisitors: 0,
      addToCartEvents: 0,
      checkoutEvents: 0,
      completedPurchases: 0,
      revenueGenerated: 0,
      createdAt: ts,
      updatedAt: ts,
    };
    this.state.links.unshift(link);
    this.pushNotification({
      recipientUserId: inf.userId,
      influencerId: inf.id,
      eventType: 'link_generated',
      title: `Referral Link Created (${link.referralCode})`,
      message: `Tracking link ${link.trackingUrl} is active and ready to share.`,
    });
    this.appendAudit(actor, 'referral_link_created', 'referral_link', link.id, `Created referral link ${link.referralCode} for ${inf.influencerCode}.`);
    this.persistState();
    return { ok: true, data: link };
  }

  public updateReferralLink(
    linkId: string,
    patch: Partial<ReferralLinkRecord>,
    actor: AffiliateActor
  ): ServiceResult<ReferralLinkRecord> {
    const idx = this.state.links.findIndex((l) => l.id === linkId);
    if (idx === -1) return { ok: false, status: 404, error: 'Referral link not found.' };
    const existing = this.state.links[idx];
    const access = this.assertCanAccessInfluencer(actor, existing.influencerId);
    if (!access.ok) return access;

    const updated: ReferralLinkRecord = {
      ...existing,
      isActive: patch.isActive !== undefined ? Boolean(patch.isActive) : existing.isActive,
      expiresAt: patch.expiresAt !== undefined ? patch.expiresAt : existing.expiresAt,
      campaignId: patch.campaignId !== undefined ? patch.campaignId : existing.campaignId,
      updatedAt: nowIso(),
    };
    this.state.links[idx] = updated;
    this.persistState();
    return { ok: true, data: updated };
  }

  public trackReferralClick(input: {
    referralCode: string;
    sessionId?: string;
    visitorHash?: string;
    deviceFingerprint?: string;
    ipAddress?: string;
    userAgent?: string;
    referrerUrl?: string;
    landingUrl?: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    city?: string;
    region?: string;
  }): ServiceResult<{
    recorded: boolean;
    deduped: boolean;
    botFiltered: boolean;
    clickId?: string;
    visitorHash?: string;
    influencerId?: string;
    linkId?: string;
    referralCode?: string;
  }> {
    const cleanCode = String(input.referralCode || '').trim().toUpperCase();
    const link = this.state.links.find((l) => l.referralCode.toUpperCase() === cleanCode);
    if (!link) return { ok: false, status: 404, error: 'Referral code not found.' };
    if (!link.isActive) return { ok: false, status: 410, error: 'Referral link is inactive.' };
    if (link.expiresAt && new Date(link.expiresAt).getTime() < Date.now()) {
      return { ok: false, status: 410, error: 'Referral link has expired.' };
    }
    const inf = this.state.influencers.find((i) => i.id === link.influencerId);
    if (!inf || inf.status !== 'active') {
      return { ok: false, status: 403, error: 'Influencer account is not active.' };
    }

    const bot = isBotUserAgent(input.userAgent);
    const sessionId = String(input.sessionId || makeUuid()).trim();
    const deviceFp = String(input.deviceFingerprint || input.ipAddress || sessionId).trim();
    const visitorHash = input.visitorHash
      ? String(input.visitorHash).trim()
      : sha256Short(`${deviceFp}|${input.ipAddress || 'na'}`);
    const ipHash = input.ipAddress ? sha256Short(input.ipAddress) : undefined;
    const nowMs = Date.now();

    // Session/device deduplication within 30 minutes for the same referral link
    const recentSameSession = this.state.clicks.find(
      (c) =>
        c.linkId === link.id &&
        (c.sessionId === sessionId || (c.visitorHash === visitorHash && nowMs - new Date(c.clickedAt).getTime() <= 30 * 60 * 1000))
    );
    const hasVisitedBefore = this.state.clicks.some(
      (c) => c.linkId === link.id && c.visitorHash === visitorHash && !c.isBotFiltered
    );

    const isDeduped = Boolean(recentSameSession);
    const click: ReferralClickRecord = {
      id: makeUuid(),
      linkId: link.id,
      influencerId: inf.id,
      campaignId: link.campaignId,
      referralCode: link.referralCode,
      visitorHash,
      sessionId,
      deviceFingerprint: deviceFp,
      ipHash,
      userAgent: input.userAgent,
      isUniqueVisitor: !bot && !isDeduped && !hasVisitedBefore,
      isReturningVisitor: !bot && !isDeduped && hasVisitedBefore,
      isDuplicateDeduped: isDeduped,
      isBotFiltered: bot,
      utmSource: input.utmSource || link.utmSource,
      utmMedium: input.utmMedium || link.utmMedium,
      utmCampaign: input.utmCampaign || link.utmCampaign,
      clickedAt: nowIso(),
    };

    this.state.clicks.unshift(click);

    if (!bot && !isDeduped) {
      link.totalClicks += 1;
      if (click.isUniqueVisitor) link.uniqueClicks += 1;
      if (click.isReturningVisitor) link.returningVisitors += 1;
      link.updatedAt = nowIso();
      inf.lastActiveAt = nowIso();
    }

    // Suspicious click velocity fraud check (15+ raw hits from same device within 10 mins)
    const burstCount = this.state.clicks.filter(
      (c) =>
        c.influencerId === inf.id &&
        c.visitorHash === visitorHash &&
        nowMs - new Date(c.clickedAt).getTime() <= 10 * 60 * 1000
    ).length;

    if (burstCount >= 15 && !this.state.fraudFlags.some((f) => f.linkId === link.id && f.flagType === 'suspicious_clicks' && f.status === 'open')) {
      this.state.fraudFlags.unshift({
        id: makeUuid(),
        flagType: 'suspicious_clicks',
        severity: 'medium',
        influencerId: inf.id,
        linkId: link.id,
        details: { burstCount, visitorHash, referralCode: link.referralCode },
        status: 'open',
        createdAt: nowIso(),
      });
    }

    this.persistState();
    return {
      ok: true,
      data: {
        recorded: !bot && !isDeduped,
        deduped: isDeduped,
        botFiltered: bot,
        clickId: click.id,
        visitorHash,
        influencerId: inf.id,
        linkId: link.id,
        referralCode: link.referralCode,
      },
    };
  }

  public trackFunnelEvent(input: {
    referralCode: string;
    eventType: 'add_to_cart' | 'checkout';
  }): ServiceResult<{ ok: boolean }> {
    const cleanCode = String(input.referralCode || '').trim().toUpperCase();
    const link = this.state.links.find((l) => l.referralCode.toUpperCase() === cleanCode);
    if (!link) return { ok: false, status: 404, error: 'Referral link not found.' };
    if (input.eventType === 'add_to_cart') link.addToCartEvents += 1;
    if (input.eventType === 'checkout') link.checkoutEvents += 1;
    link.updatedAt = nowIso();
    this.persistState();
    return { ok: true, data: { ok: true } };
  }

  // --------------------------------------------------------------------------
  // COMMISSION RULES & VERSION HISTORY (6-LEVEL PRIORITY ENGINE)
  // --------------------------------------------------------------------------
  public listCommissionRules(actor: AffiliateActor) {
    const scope = this.getAccessibleInfluencerIds(actor);
    return this.state.commissionRules.filter((r) => {
      if (scope === 'ALL') return true;
      if (!r.influencerId) return true; // group/campaign/global rules visible
      return scope.has(r.influencerId);
    });
  }

  public listCommissionRuleVersions(ruleId?: string): CommissionRuleVersionRecord[] {
    return ruleId
      ? this.state.commissionRuleVersions.filter((v) => v.ruleId === ruleId)
      : [...this.state.commissionRuleVersions];
  }

  public saveCommissionRule(
    input: Partial<CommissionRuleRecord> & { changeReason?: string },
    actor: AffiliateActor
  ): ServiceResult<CommissionRuleRecord> {
    if (!['super_admin', 'influencer_manager', 'marketing_manager'].includes(actor.role)) {
      return { ok: false, status: 403, error: 'Not authorized to configure commission rules.' };
    }
    const priorityTier = Number(input.priorityTier || 6) as CommissionPriorityTier;
    if (priorityTier < 1 || priorityTier > 6) {
      return { ok: false, status: 400, error: 'Priority tier must be between 1 and 6.' };
    }
    if (priorityTier === 6 && actor.role !== 'super_admin') {
      return { ok: false, status: 403, error: 'Only Super Admin can create or modify global default commission rules (Priority 6).' };
    }
    if (input.influencerId) {
      const access = this.assertCanAccessInfluencer(actor, input.influencerId);
      if (!access.ok) return access;
    }
    const rateOrAmount = Number(input.rateOrAmount);
    if (!Number.isFinite(rateOrAmount) || rateOrAmount < 0) {
      return { ok: false, status: 400, error: 'Commission rate or fixed amount must be a non-negative number.' };
    }
    if (input.effectiveTo && input.effectiveFrom && new Date(input.effectiveTo) <= new Date(input.effectiveFrom)) {
      return { ok: false, status: 400, error: 'Effective end date must be after effective start date.' };
    }

    const ts = nowIso();
    if (input.id) {
      const idx = this.state.commissionRules.findIndex((r) => r.id === input.id);
      if (idx === -1) return { ok: false, status: 404, error: 'Commission rule not found.' };
      const existing = this.state.commissionRules[idx];
      if (existing.priorityTier === 6 && actor.role !== 'super_admin') {
        return { ok: false, status: 403, error: 'Only Super Admin can modify global commission rules.' };
      }

      // Snapshot previous version before updating
      this.state.commissionRuleVersions.unshift({
        id: makeUuid(),
        ruleId: existing.id,
        versionNumber: existing.versionNumber,
        snapshot: { ...existing },
        changeReason: input.changeReason || 'Rule parameters updated',
        changedBy: actor.name,
        changedAt: ts,
      });

      const updated: CommissionRuleRecord = {
        ...existing,
        ...input,
        id: existing.id,
        priorityTier,
        rateOrAmount,
        versionNumber: existing.versionNumber + 1,
        updatedAt: ts,
      };
      this.state.commissionRules[idx] = updated;
      this.appendAudit(
        actor,
        'commission_rule_updated',
        'commission_rule',
        updated.id,
        `Updated commission rule "${updated.name}" to v${updated.versionNumber} (rate=${updated.rateOrAmount}).`,
        existing as unknown as Record<string, unknown>,
        updated as unknown as Record<string, unknown>
      );
      this.persistState();
      return { ok: true, data: updated };
    }

    const created: CommissionRuleRecord = {
      id: makeUuid(),
      name: String(input.name || `Commission Rule P${priorityTier}`).trim(),
      priorityTier,
      commissionType: (input.commissionType || 'percentage') as CommissionType,
      rateOrAmount,
      maxCommissionCap: input.maxCommissionCap ? Number(input.maxCommissionCap) : undefined,
      minOrderValue: Number(input.minOrderValue || 0),
      influencerId: input.influencerId || undefined,
      influencerGroup: input.influencerGroup || undefined,
      productId: input.productId || undefined,
      categoryName: input.categoryName || undefined,
      brandName: input.brandName || undefined,
      branchId: input.branchId || undefined,
      campaignId: input.campaignId || undefined,
      customerType: input.customerType || 'all',
      orderSequence: input.orderSequence || 'all',
      tierSlabs: input.tierSlabs,
      effectiveFrom: input.effectiveFrom || ts,
      effectiveTo: input.effectiveTo || undefined,
      versionNumber: 1,
      isActive: input.isActive !== false,
      createdBy: actor.name,
      createdAt: ts,
      updatedAt: ts,
    };

    this.state.commissionRules.unshift(created);
    this.appendAudit(
      actor,
      'commission_rule_created',
      'commission_rule',
      created.id,
      `Created commission rule "${created.name}" (${PRIORITY_TIER_LABELS[created.priorityTier]}, rate=${created.rateOrAmount}).`
    );
    this.persistState();
    return { ok: true, data: created };
  }

  public previewCommissionCalculation(params: {
    influencerId: string;
    items: AttributedOrderItem[];
    orderTotal: number;
    isFirstCustomerOrder?: boolean;
    campaignId?: string;
    branchId?: string;
  }): ServiceResult<ReturnType<typeof calculateOrderCommission>> {
    const inf = this.state.influencers.find((i) => i.id === params.influencerId);
    if (!inf) return { ok: false, status: 404, error: 'Influencer not found.' };
    const campaign = params.campaignId
      ? this.state.campaigns.find((c) => c.id === params.campaignId)
      : undefined;
    const calc = calculateOrderCommission({
      influencer: inf,
      items: params.items || [],
      orderTotal: Number(params.orderTotal) || 0,
      isFirstCustomerOrder: Boolean(params.isFirstCustomerOrder),
      branchId: params.branchId,
      campaign,
      influencerMonthlySales: this.computeInfluencerMonthlySales(inf.id),
      orderTimestamp: nowIso(),
      rules: this.state.commissionRules,
      globalSettings: this.state.globalSettings,
    });
    return { ok: true, data: calc };
  }

  private computeInfluencerMonthlySales(influencerId: string): number {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);
    return round2(
      this.state.attributions
        .filter(
          (a) =>
            a.influencerId === influencerId &&
            a.orderStatus !== 'cancelled' &&
            a.orderStatus !== 'returned' &&
            new Date(a.attributedAt).getTime() >= startOfMonth.getTime()
        )
        .reduce((s, a) => s + Math.max(0, a.orderTotal - a.refundedAmount), 0)
    );
  }

  // --------------------------------------------------------------------------
  // ORDER ATTRIBUTION & COMMISSION LIFECYCLE WORKFLOW (IDEMPOTENT)
  // Click -> Visitor -> Cart -> Order Placed -> Payment Confirmed -> Delivered
  // -> Return Window Completed -> Approved -> Available Balance -> Payout
  // --------------------------------------------------------------------------
  public processOrderLifecycleEvent(
    input: {
      idempotencyKey: string;
      eventType:
        | 'order_placed'
        | 'payment_confirmed'
        | 'payment_failed'
        | 'delivered'
        | 'return_window_completed'
        | 'cancelled'
        | 'returned'
        | 'partial_return'
        | 'partial_refund';
      orderId: string;
      customerId?: string;
      customerName?: string;
      customerPhone?: string;
      customerEmail?: string;
      visitorHash?: string;
      sessionId?: string;
      referralCode?: string;
      couponCode?: string;
      isFirstCustomerOrder?: boolean;
      orderTotal?: number;
      refundAmount?: number;
      paymentMethod?: 'prepaid' | 'cod' | 'upi' | 'card' | 'je_cash';
      branchId?: string;
      items?: AttributedOrderItem[];
      orderTimestamp?: string;
    },
    actor: AffiliateActor
  ): ServiceResult<{
    idempotentReplay: boolean;
    attribution: ReferralAttributionRecord;
    commissionTransaction?: CommissionTransactionRecord;
    fraudFlagsCreated: FraudFlagRecord[];
    wallet: InfluencerWalletRecord;
  }> {
    const cleanKey = String(input.idempotencyKey || `${input.eventType}:${input.orderId}`).trim();
    const existingByIdemp = this.state.commissionTransactions.find((t) => t.idempotencyKey === cleanKey);
    if (existingByIdemp) {
      const existingAttr = this.state.attributions.find((a) => a.orderId === input.orderId)!;
      return {
        ok: true,
        data: {
          idempotentReplay: true,
          attribution: existingAttr,
          commissionTransaction: existingByIdemp,
          fraudFlagsCreated: [],
          wallet: this.ensureWallet(existingByIdemp.influencerId),
        },
      };
    }

    const orderTs = input.orderTimestamp || nowIso();

    if (input.eventType === 'order_placed') {
      const existingAttr = this.state.attributions.find((a) => a.orderId === input.orderId);
      if (existingAttr) {
        // Duplicate order attribution guard
        const existingTx = this.state.commissionTransactions.find(
          (t) => t.orderId === input.orderId && t.transactionKind === 'order_commission'
        );
        return {
          ok: true,
          data: {
            idempotentReplay: true,
            attribution: existingAttr,
            commissionTransaction: existingTx,
            fraudFlagsCreated: [],
            wallet: this.ensureWallet(existingAttr.influencerId),
          },
        };
      }

      // Resolve winning attribution:
      // 1. If visitorHash/sessionId has competing clicks, resolve via configured Attribution Model (first_click / last_click / campaign_priority)
      // 2. Otherwise match direct referralCode
      // 3. Otherwise fallback to influencer couponCode attribution
      const activeCampIds = new Set(
        this.state.campaigns.filter((c) => c.status === 'active').map((c) => c.id)
      );

      let winningClick: ReferralClickRecord | null = null;
      if (input.visitorHash || input.sessionId) {
        const visitorClicks = this.state.clicks.filter(
          (c) =>
            (input.visitorHash && c.visitorHash === input.visitorHash) ||
            (input.sessionId && c.sessionId === input.sessionId)
        );
        winningClick = resolveAttributionClick({
          clicks: visitorClicks,
          model: this.state.globalSettings.attributionModel,
          windowDays: this.state.globalSettings.attributionWindowDays,
          orderTimestamp: orderTs,
          activeCampaignIds: activeCampIds,
        });
      }

      let influencer: InfluencerRecord | undefined;
      let link: ReferralLinkRecord | undefined;
      let campaignId: string | undefined;
      let attributionSource: ReferralAttributionRecord['attributionSource'] = 'link_click';

      if (winningClick) {
        influencer = this.state.influencers.find((i) => i.id === winningClick!.influencerId);
        link = this.state.links.find((l) => l.id === winningClick!.linkId);
        campaignId = winningClick.campaignId;
      } else if (input.referralCode) {
        const cleanRef = input.referralCode.trim().toUpperCase();
        link = this.state.links.find((l) => l.referralCode.toUpperCase() === cleanRef);
        influencer = link
          ? this.state.influencers.find((i) => i.id === link!.influencerId)
          : this.state.influencers.find((i) => i.defaultReferralCode.toUpperCase() === cleanRef);
        campaignId = link?.campaignId;
      } else if (input.couponCode) {
        const cleanCoupon = input.couponCode.trim().toUpperCase();
        influencer = this.state.influencers.find((i) => i.couponCode?.toUpperCase() === cleanCoupon);
        attributionSource = 'coupon_code';
      }

      if (!influencer || influencer.status !== 'active') {
        return { ok: false, status: 404, error: 'No active influencer attribution matched for this order.' };
      }

      const paymentMethod = input.paymentMethod || 'prepaid';
      if (paymentMethod === 'cod' && !this.state.globalSettings.codEligible) {
        return { ok: false, status: 400, error: 'COD orders are disabled by global affiliate policy.' };
      }

      const orderTotal = round2(Number(input.orderTotal || 0));
      if (orderTotal <= 0) {
        return { ok: false, status: 400, error: 'Order total must be greater than zero.' };
      }

      const items = Array.isArray(input.items) ? input.items : [];
      const campaign = campaignId
        ? this.state.campaigns.find((c) => c.id === campaignId)
        : undefined;

      // Run fraud detection (never auto-confiscate; flag & hold for manual review if critical)
      const infOrders = this.state.attributions.filter((a) => a.influencerId === influencer!.id);
      const returnedCnt = infOrders.filter((a) => a.orderStatus === 'returned' || a.orderStatus === 'cancelled').length;
      const returnRatePct = infOrders.length >= 4 ? (returnedCnt / infOrders.length) * 100 : 0;
      const totalClicksInf = this.state.links
        .filter((l) => l.influencerId === influencer!.id)
        .reduce((s, l) => s + l.totalClicks, 0);
      const convRatePct = totalClicksInf >= 10 ? ((infOrders.length + 1) / totalClicksInf) * 100 : 0;
      const couponUsageByCust = input.couponCode
        ? this.state.attributions.filter(
            (a) =>
              a.customerId === (input.customerId || '') &&
              a.couponCodeUsed?.toUpperCase() === input.couponCode!.toUpperCase()
          ).length
        : 0;

      const fraudSignals = detectOrderFraudSignals({
        influencer,
        orderId: input.orderId,
        customerId: input.customerId || 'guest',
        customerPhone: input.customerPhone,
        customerEmail: input.customerEmail,
        existingOrderIds: new Set(this.state.attributions.map((a) => a.orderId)),
        recentClicksFromSameDevice: 0,
        influencerReturnRatePct: returnRatePct,
        influencerConversionRatePct: convRatePct,
        couponCodeUsed: input.couponCode,
        couponUsageCountByCustomer: couponUsageByCust,
      });

      const createdFlags: FraudFlagRecord[] = fraudSignals.map((sig) => {
        const f: FraudFlagRecord = {
          id: makeUuid(),
          flagType: sig.flagType,
          severity: sig.severity,
          influencerId: influencer!.id,
          orderId: input.orderId,
          linkId: link?.id,
          details: sig.details,
          status: 'open',
          createdAt: nowIso(),
        };
        this.state.fraudFlags.unshift(f);
        return f;
      });

      const hasCriticalFraud = createdFlags.some((f) => f.severity === 'critical');

      // Authoritative Server-Side Commission Calculation
      const calc = calculateOrderCommission({
        influencer,
        items,
        orderTotal,
        isFirstCustomerOrder: Boolean(input.isFirstCustomerOrder),
        branchId: input.branchId,
        campaign,
        influencerMonthlySales: this.computeInfluencerMonthlySales(influencer.id),
        orderTimestamp: orderTs,
        rules: this.state.commissionRules,
        globalSettings: this.state.globalSettings,
      });

      const attribution: ReferralAttributionRecord = {
        id: makeUuid(),
        orderId: input.orderId,
        customerId: input.customerId || 'guest',
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerEmail: input.customerEmail,
        influencerId: influencer.id,
        linkId: link?.id,
        campaignId: campaign?.id,
        clickId: winningClick?.id,
        attributionSource,
        attributionModelUsed: this.state.globalSettings.attributionModel,
        referralCodeUsed: link?.referralCode || input.referralCode?.toUpperCase(),
        couponCodeUsed: input.couponCode?.toUpperCase(),
        isFirstCustomerOrder: Boolean(input.isFirstCustomerOrder),
        orderTotal,
        refundedAmount: 0,
        paymentMethod,
        paymentStatus: paymentMethod === 'cod' ? 'pending' : 'paid',
        orderStatus: 'placed',
        branchId: input.branchId,
        itemsSnapshot: items,
        attributedAt: orderTs,
        updatedAt: nowIso(),
      };
      this.state.attributions.unshift(attribution);

      if (link) {
        link.completedPurchases += 1;
        link.revenueGenerated = round2(link.revenueGenerated + orderTotal);
        link.updatedAt = nowIso();
      }

      const tx: CommissionTransactionRecord = {
        id: makeUuid(),
        idempotencyKey: cleanKey,
        attributionId: attribution.id,
        orderId: input.orderId,
        influencerId: influencer.id,
        campaignId: campaign?.id,
        ruleId: calc.matchedRuleId,
        ruleVersion: calc.matchedRuleVersion,
        rulePriorityMatched: calc.matchedPriority,
        transactionKind: 'order_commission',
        grossOrderAmount: orderTotal,
        commissionableAmount: orderTotal,
        grossCommission: calc.grossCommission,
        deductionAmount: 0,
        netCommission: calc.grossCommission,
        status: hasCriticalFraud ? 'held_fraud_review' : 'pending',
        calculationBreakdown: {
          ruleName: calc.matchedRuleName,
          commissionType: calc.commissionType,
          priorityLabel: PRIORITY_TIER_LABELS[calc.matchedPriority],
          itemBreakdown: calc.itemBreakdown,
          capApplied: calc.capApplied,
        },
        reason: hasCriticalFraud
          ? 'Held pending manual fraud review (self-referral signal detected)'
          : 'Order placed — pending delivery & return window completion',
        notes: '',
        createdBy: actor.name,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      this.state.commissionTransactions.unshift(tx);

      const wallet = this.ensureWallet(influencer.id);
      if (!hasCriticalFraud && calc.grossCommission > 0) {
        wallet.pendingBalance = round2(wallet.pendingBalance + calc.grossCommission);
        wallet.totalGrossEarned = round2(wallet.totalGrossEarned + calc.grossCommission);
        wallet.updatedAt = nowIso();
        this.appendLedgerEntry({
          idempotencyKey: `led:${cleanKey}`,
          influencerId: influencer.id,
          entryType: 'commission_pending',
          direction: 'credit',
          amount: calc.grossCommission,
          balanceBucket: 'pending',
          balanceAfter: wallet.pendingBalance,
          relatedOrderId: input.orderId,
          relatedCommissionId: tx.id,
          reason: `Pending commission generated for order ${input.orderId}`,
          notes: calc.matchedRuleName,
          approvalStatus: 'approved',
          createdBy: actor.name,
        });
      }

      this.pushNotification({
        recipientUserId: influencer.userId,
        influencerId: influencer.id,
        eventType: 'new_attributed_order',
        title: `New Attributed Order ${input.orderId}`,
        message: `Order value ₹${orderTotal.toLocaleString('en-IN')} generated ₹${calc.grossCommission.toLocaleString('en-IN')} pending commission.`,
      });

      this.persistState();
      return {
        ok: true,
        data: {
          idempotentReplay: false,
          attribution,
          commissionTransaction: tx,
          fraudFlagsCreated: createdFlags,
          wallet,
        },
      };
    }

    // Subsequent lifecycle events operate on existing attribution
    const attr = this.state.attributions.find((a) => a.orderId === input.orderId);
    if (!attr) {
      return { ok: false, status: 404, error: `Attributed order "${input.orderId}" not found.` };
    }
    const baseTx = this.state.commissionTransactions.find(
      (t) => t.orderId === input.orderId && t.transactionKind === 'order_commission'
    );
    const wallet = this.ensureWallet(attr.influencerId);
    const inf = this.state.influencers.find((i) => i.id === attr.influencerId);

    if (input.eventType === 'payment_confirmed') {
      attr.paymentStatus = 'paid';
      if (attr.orderStatus === 'placed') attr.orderStatus = 'confirmed';
      attr.updatedAt = nowIso();
      this.persistState();
      return { ok: true, data: { idempotentReplay: false, attribution: attr, commissionTransaction: baseTx, fraudFlagsCreated: [], wallet } };
    }

    if (input.eventType === 'delivered') {
      attr.orderStatus = 'delivered';
      if (attr.paymentMethod === 'cod') attr.paymentStatus = 'paid';
      attr.returnWindowEndsAt = new Date(
        Date.now() + this.state.globalSettings.returnWindowDays * 86400000
      ).toISOString();
      attr.updatedAt = nowIso();
      if (baseTx && baseTx.status === 'pending') {
        baseTx.status = 'eligible';
        baseTx.updatedAt = nowIso();
      }
      if (inf) {
        this.pushNotification({
          recipientUserId: inf.userId,
          influencerId: inf.id,
          eventType: 'order_delivered',
          title: `Order ${attr.orderId} Delivered`,
          message: `Order delivered! Commission enters ${this.state.globalSettings.returnWindowDays}-day return window.`,
        });
      }
      this.persistState();
      return { ok: true, data: { idempotentReplay: false, attribution: attr, commissionTransaction: baseTx, fraudFlagsCreated: [], wallet } };
    }

    if (input.eventType === 'return_window_completed') {
      if (attr.orderStatus !== 'delivered' || attr.paymentStatus !== 'paid') {
        return {
          ok: false,
          status: 409,
          error: 'Commission cannot be released until order is delivered and payment is confirmed.',
        };
      }
      if (!baseTx) return { ok: false, status: 404, error: 'Base commission transaction not found.' };
      if (baseTx.status === 'held_fraud_review') {
        return { ok: false, status: 409, error: 'Commission is held for manual fraud review and cannot be auto-released.' };
      }
      if (baseTx.status === 'available' || baseTx.status === 'approved') {
        return { ok: true, data: { idempotentReplay: true, attribution: attr, commissionTransaction: baseTx, fraudFlagsCreated: [], wallet } };
      }

      // Compute remaining active net commission (accounting for any prior partial returns)
      const releaseAmount = round2(Math.max(0, baseTx.netCommission));
      baseTx.status = 'available';
      baseTx.approvedBy = actor.name;
      baseTx.approvedAt = nowIso();
      baseTx.updatedAt = nowIso();

      wallet.pendingBalance = round2(Math.max(0, wallet.pendingBalance - releaseAmount));
      wallet.approvedBalance = round2(wallet.approvedBalance + releaseAmount);
      wallet.availableBalance = round2(wallet.availableBalance + releaseAmount);
      wallet.updatedAt = nowIso();

      if (attr.campaignId) {
        const camp = this.state.campaigns.find((c) => c.id === attr.campaignId);
        if (camp) camp.spentCommission = round2(camp.spentCommission + releaseAmount);
      }

      this.appendLedgerEntry({
        idempotencyKey: `led:avail:${cleanKey}`,
        influencerId: attr.influencerId,
        entryType: 'commission_available',
        direction: 'credit',
        amount: releaseAmount,
        balanceBucket: 'available',
        balanceAfter: wallet.availableBalance,
        relatedOrderId: attr.orderId,
        relatedCommissionId: baseTx.id,
        reason: `Return window completed — commission approved & available (${attr.orderId})`,
        notes: '',
        approvalStatus: 'approved',
        createdBy: actor.name,
      });

      // Multi-level parent override if globally enabled
      if (
        this.state.globalSettings.multiLevelEnabled &&
        inf?.parentInfluencerId &&
        this.state.globalSettings.multiLevelOverridePercent > 0
      ) {
        const parent = this.state.influencers.find((i) => i.id === inf.parentInfluencerId && i.status === 'active');
        if (parent) {
          const overrideAmt = round2((attr.orderTotal * this.state.globalSettings.multiLevelOverridePercent) / 100);
          if (overrideAmt > 0) {
            const pWallet = this.ensureWallet(parent.id);
            pWallet.availableBalance = round2(pWallet.availableBalance + overrideAmt);
            pWallet.approvedBalance = round2(pWallet.approvedBalance + overrideAmt);
            pWallet.totalGrossEarned = round2(pWallet.totalGrossEarned + overrideAmt);
            this.appendLedgerEntry({
              idempotencyKey: `led:mlm:${cleanKey}:${parent.id}`,
              influencerId: parent.id,
              entryType: 'commission_available',
              direction: 'credit',
              amount: overrideAmt,
              balanceBucket: 'available',
              balanceAfter: pWallet.availableBalance,
              relatedOrderId: attr.orderId,
              reason: `Tier-2 affiliate override (${this.state.globalSettings.multiLevelOverridePercent}%) from ${inf.influencerCode}`,
              notes: '',
              approvalStatus: 'approved',
              createdBy: 'System',
            });
          }
        }
      }

      if (inf) {
        this.pushNotification({
          recipientUserId: inf.userId,
          influencerId: inf.id,
          eventType: 'commission_credited',
          title: `Commission Available: ₹${releaseAmount.toLocaleString('en-IN')}`,
          message: `Order ${attr.orderId} cleared return window. ₹${releaseAmount.toLocaleString('en-IN')} is now available for withdrawal.`,
        });
      }

      this.persistState();
      return { ok: true, data: { idempotentReplay: false, attribution: attr, commissionTransaction: baseTx, fraudFlagsCreated: [], wallet } };
    }

    if (
      input.eventType === 'cancelled' ||
      input.eventType === 'returned' ||
      input.eventType === 'payment_failed'
    ) {
      if (input.eventType === 'payment_failed') {
        attr.paymentStatus = 'failed';
        attr.orderStatus = 'cancelled';
      } else {
        attr.orderStatus = input.eventType;
        attr.paymentStatus = 'refunded';
        attr.refundedAmount = attr.orderTotal;
      }
      attr.updatedAt = nowIso();

      if (!baseTx) {
        this.persistState();
        return { ok: true, data: { idempotentReplay: false, attribution: attr, fraudFlagsCreated: [], wallet } };
      }

      const reversalAmt = round2(Math.max(0, baseTx.netCommission));
      const wasAvailable = baseTx.status === 'available' || baseTx.status === 'approved';
      const wasPending = baseTx.status === 'pending' || baseTx.status === 'eligible';

      // NEVER silently delete or overwrite original grossCommission — create immutable reversal record!
      const reversalTx: CommissionTransactionRecord = {
        id: makeUuid(),
        idempotencyKey: cleanKey,
        attributionId: attr.id,
        orderId: attr.orderId,
        influencerId: attr.influencerId,
        campaignId: attr.campaignId,
        transactionKind: 'reversal',
        deductionType:
          input.eventType === 'returned'
            ? 'product_return'
            : input.eventType === 'cancelled'
            ? 'customer_cancellation'
            : 'refund',
        grossOrderAmount: attr.orderTotal,
        commissionableAmount: 0,
        grossCommission: 0,
        deductionAmount: reversalAmt,
        netCommission: round2(-reversalAmt),
        status: 'reversed',
        calculationBreakdown: { ruleName: `Full reversal (${input.eventType})` },
        reason: `Full commission reversal due to ${input.eventType.replace(/_/g, ' ')} on ${attr.orderId}`,
        notes: 'Original commission transaction preserved for financial audit trail.',
        createdBy: actor.name,
        approvedBy: actor.name,
        approvedAt: nowIso(),
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      this.state.commissionTransactions.unshift(reversalTx);

      baseTx.deductionAmount = round2(baseTx.deductionAmount + reversalAmt);
      baseTx.netCommission = 0;
      baseTx.status = input.eventType === 'payment_failed' ? 'cancelled' : 'reversed';
      baseTx.updatedAt = nowIso();

      if (reversalAmt > 0) {
        if (wasAvailable) {
          wallet.availableBalance = round2(Math.max(0, wallet.availableBalance - reversalAmt));
          wallet.approvedBalance = round2(Math.max(0, wallet.approvedBalance - reversalAmt));
        } else if (wasPending) {
          wallet.pendingBalance = round2(Math.max(0, wallet.pendingBalance - reversalAmt));
        }
        wallet.totalDeductions = round2(wallet.totalDeductions + reversalAmt);
        wallet.updatedAt = nowIso();

        this.appendLedgerEntry({
          idempotencyKey: `led:rev:${cleanKey}`,
          influencerId: attr.influencerId,
          entryType: 'commission_reversal',
          direction: 'debit',
          amount: reversalAmt,
          balanceBucket: wasAvailable ? 'available' : 'pending',
          balanceAfter: wasAvailable ? wallet.availableBalance : wallet.pendingBalance,
          relatedOrderId: attr.orderId,
          relatedCommissionId: reversalTx.id,
          reason: reversalTx.reason,
          notes: '',
          approvalStatus: 'approved',
          createdBy: actor.name,
        });
      }

      if (inf) {
        this.pushNotification({
          recipientUserId: inf.userId,
          influencerId: inf.id,
          eventType: 'commission_reversed',
          title: `Commission Reversed (${attr.orderId})`,
          message: `₹${reversalAmt.toLocaleString('en-IN')} reversed due to ${input.eventType.replace(/_/g, ' ')}.`,
        });
      }

      this.persistState();
      return {
        ok: true,
        data: {
          idempotentReplay: false,
          attribution: attr,
          commissionTransaction: reversalTx,
          fraudFlagsCreated: [],
          wallet,
        },
      };
    }

    if (input.eventType === 'partial_return' || input.eventType === 'partial_refund') {
      const refundAmt = round2(Number(input.refundAmount || 0));
      if (refundAmt <= 0 || refundAmt > attr.orderTotal - attr.refundedAmount) {
        return { ok: false, status: 400, error: 'Partial refund amount must be positive and within remaining order total.' };
      }
      attr.refundedAmount = round2(attr.refundedAmount + refundAmt);
      attr.orderStatus = 'partial_return';
      attr.paymentStatus = 'partial_refund';
      attr.updatedAt = nowIso();

      if (!baseTx) {
        this.persistState();
        return { ok: true, data: { idempotentReplay: false, attribution: attr, fraudFlagsCreated: [], wallet } };
      }

      const proportion = attr.orderTotal > 0 ? refundAmt / attr.orderTotal : 0;
      const partialDeduct = round2(Math.min(baseTx.netCommission, baseTx.grossCommission * proportion));
      const wasAvailable = baseTx.status === 'available' || baseTx.status === 'approved';

      const adjTx: CommissionTransactionRecord = {
        id: makeUuid(),
        idempotencyKey: cleanKey,
        attributionId: attr.id,
        orderId: attr.orderId,
        influencerId: attr.influencerId,
        campaignId: attr.campaignId,
        transactionKind: 'deduction',
        deductionType: input.eventType === 'partial_return' ? 'partial_return' : 'refund',
        grossOrderAmount: attr.orderTotal,
        commissionableAmount: round2(attr.orderTotal - attr.refundedAmount),
        grossCommission: 0,
        deductionAmount: partialDeduct,
        netCommission: round2(-partialDeduct),
        status: 'approved',
        calculationBreakdown: {
          ruleName: `Proportional ${input.eventType} (${round2(proportion * 100)}% of order refunded)`,
        },
        reason: `Partial ${input.eventType.replace(/_/g, ' ')} of ₹${refundAmt} on order ${attr.orderId}`,
        notes: 'Original commission entry preserved; proportional debit posted to ledger.',
        createdBy: actor.name,
        approvedBy: actor.name,
        approvedAt: nowIso(),
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      this.state.commissionTransactions.unshift(adjTx);

      baseTx.deductionAmount = round2(baseTx.deductionAmount + partialDeduct);
      baseTx.netCommission = round2(Math.max(0, baseTx.netCommission - partialDeduct));
      baseTx.updatedAt = nowIso();

      if (partialDeduct > 0) {
        if (wasAvailable) {
          wallet.availableBalance = round2(Math.max(0, wallet.availableBalance - partialDeduct));
          wallet.approvedBalance = round2(Math.max(0, wallet.approvedBalance - partialDeduct));
        } else {
          wallet.pendingBalance = round2(Math.max(0, wallet.pendingBalance - partialDeduct));
        }
        wallet.totalDeductions = round2(wallet.totalDeductions + partialDeduct);
        wallet.updatedAt = nowIso();

        this.appendLedgerEntry({
          idempotencyKey: `led:part:${cleanKey}`,
          influencerId: attr.influencerId,
          entryType: 'deduction',
          direction: 'debit',
          amount: partialDeduct,
          balanceBucket: wasAvailable ? 'available' : 'pending',
          balanceAfter: wasAvailable ? wallet.availableBalance : wallet.pendingBalance,
          relatedOrderId: attr.orderId,
          relatedCommissionId: adjTx.id,
          reason: adjTx.reason,
          notes: '',
          approvalStatus: 'approved',
          createdBy: actor.name,
        });
      }

      this.persistState();
      return {
        ok: true,
        data: {
          idempotentReplay: false,
          attribution: attr,
          commissionTransaction: adjTx,
          fraudFlagsCreated: [],
          wallet,
        },
      };
    }

    return { ok: false, status: 400, error: 'Unsupported order lifecycle event type.' };
  }

  // --------------------------------------------------------------------------
  // DEDUCTIONS, POSITIVE ADJUSTMENTS & BONUSES (IMMUTABLE LEDGER)
  // --------------------------------------------------------------------------
  public listDeductionRules(): DeductionRuleTemplate[] {
    return [...this.state.deductionRules];
  }

  public createAdjustmentOrDeduction(
    input: {
      influencerId: string;
      deductionType: DeductionType;
      direction: 'debit' | 'credit';
      calcMode: 'fixed' | 'percentage';
      value: number;
      baseAmount?: number;
      relatedOrderId?: string;
      reason: string;
      notes?: string;
    },
    actor: AffiliateActor
  ): ServiceResult<{ transaction: CommissionTransactionRecord; wallet: InfluencerWalletRecord }> {
    if (!['super_admin', 'influencer_manager', 'finance_admin', 'finance_manager'].includes(actor.role)) {
      return { ok: false, status: 403, error: 'Unauthorized to post deductions or bonus adjustments.' };
    }
    const access = this.assertCanAccessInfluencer(actor, input.influencerId);
    if (!access.ok) return access;

    const reason = String(input.reason || '').trim();
    if (!reason) return { ok: false, status: 400, error: 'A documented reason is required for every deduction or bonus.' };

    const numericVal = Number(input.value);
    if (!Number.isFinite(numericVal) || numericVal <= 0) {
      return { ok: false, status: 400, error: 'Adjustment amount or percentage must be greater than zero.' };
    }

    const computedAmount =
      input.calcMode === 'percentage'
        ? round2(((Number(input.baseAmount || 0) || 0) * numericVal) / 100)
        : round2(numericVal);
    if (computedAmount <= 0) {
      return { ok: false, status: 400, error: 'Calculated adjustment amount must be greater than zero.' };
    }

    const wallet = this.ensureWallet(input.influencerId);
    const idempKey = `adj:${input.influencerId}:${Date.now()}:${crypto.randomBytes(3).toString('hex')}`;
    const isBonus = input.direction === 'credit';

    const tx: CommissionTransactionRecord = {
      id: makeUuid(),
      idempotencyKey: idempKey,
      orderId: input.relatedOrderId || 'MANUAL-ADJ',
      influencerId: input.influencerId,
      transactionKind: isBonus ? 'bonus' : 'deduction',
      deductionType: input.deductionType,
      grossOrderAmount: Number(input.baseAmount || 0),
      commissionableAmount: 0,
      grossCommission: isBonus ? computedAmount : 0,
      deductionAmount: isBonus ? 0 : computedAmount,
      netCommission: isBonus ? computedAmount : round2(-computedAmount),
      status: 'available',
      calculationBreakdown: {
        ruleName: `${isBonus ? 'Bonus / Credit' : 'Deduction'}: ${input.deductionType.replace(/_/g, ' ')}`,
        commissionType: input.calcMode,
      },
      reason,
      notes: String(input.notes || ''),
      createdBy: actor.name,
      approvedBy: actor.name,
      approvedAt: nowIso(),
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    this.state.commissionTransactions.unshift(tx);

    if (isBonus) {
      wallet.availableBalance = round2(wallet.availableBalance + computedAmount);
      wallet.approvedBalance = round2(wallet.approvedBalance + computedAmount);
      wallet.totalBonuses = round2(wallet.totalBonuses + computedAmount);
      wallet.totalGrossEarned = round2(wallet.totalGrossEarned + computedAmount);
    } else {
      wallet.availableBalance = round2(Math.max(0, wallet.availableBalance - computedAmount));
      wallet.approvedBalance = round2(Math.max(0, wallet.approvedBalance - computedAmount));
      wallet.totalDeductions = round2(wallet.totalDeductions + computedAmount);
    }
    wallet.updatedAt = nowIso();

    this.appendLedgerEntry({
      idempotencyKey: `led:${idempKey}`,
      influencerId: input.influencerId,
      entryType: isBonus ? 'bonus' : 'deduction',
      direction: input.direction,
      amount: computedAmount,
      balanceBucket: 'available',
      balanceAfter: wallet.availableBalance,
      relatedOrderId: input.relatedOrderId,
      relatedCommissionId: tx.id,
      reason,
      notes: String(input.notes || ''),
      approvalStatus: 'approved',
      createdBy: actor.name,
    });

    this.appendAudit(
      actor,
      isBonus ? 'bonus_credited' : 'manual_deduction_posted',
      'influencer_wallet',
      input.influencerId,
      `${isBonus ? 'Credited bonus' : 'Posted deduction'} ₹${computedAmount} (${input.deductionType}) — ${reason}.`
    );

    this.pushNotification({
      recipientUserId: access.data.userId,
      influencerId: access.data.id,
      eventType: isBonus ? 'bonus_credited' : 'commission_reversed',
      title: isBonus ? `Bonus Credited: ₹${computedAmount}` : `Wallet Deduction Posted: ₹${computedAmount}`,
      message: reason,
    });

    this.persistState();
    return { ok: true, data: { transaction: tx, wallet } };
  }

  // --------------------------------------------------------------------------
  // PAYOUT MANAGEMENT WORKFLOW (ATOMIC CONCURRENT LOCK + VERIFIED UTR GUARD)
  // --------------------------------------------------------------------------
  public listPayoutRequests(actor: AffiliateActor, status?: string): PayoutRequestRecord[] {
    const scope = this.getAccessibleInfluencerIds(actor);
    return this.state.payoutRequests.filter((p) => {
      if (scope !== 'ALL' && !scope.has(p.influencerId)) return false;
      if (status && status !== 'all' && p.status !== status) return false;
      return true;
    });
  }

  public requestPayout(
    input: {
      influencerId?: string;
      amount: number;
      payoutMethod?: PayoutMethod;
      idempotencyKey?: string;
    },
    actor: AffiliateActor
  ): ServiceResult<{ request: PayoutRequestRecord; wallet: InfluencerWalletRecord }> {
    const targetInfId =
      actor.role === 'influencer'
        ? this.resolveActorInfluencer(actor)?.id
        : input.influencerId;
    if (!targetInfId) return { ok: false, status: 400, error: 'Influencer ID is required.' };

    const access = this.assertCanAccessInfluencer(actor, targetInfId);
    if (!access.ok) return access;
    const inf = access.data;
    if (inf.status !== 'active') {
      return { ok: false, status: 403, error: 'Only active influencers can submit withdrawal requests.' };
    }

    const idempKey = String(input.idempotencyKey || `wd:${inf.id}:${Date.now()}:${crypto.randomBytes(3).toString('hex')}`).trim();
    const existing = this.state.payoutRequests.find((p) => p.idempotencyKey === idempKey);
    if (existing) {
      return { ok: true, data: { request: existing, wallet: this.ensureWallet(inf.id) } };
    }

    // Atomic concurrency lock per influencer prevents simultaneous double-withdrawal overdraft
    if (this.activeWithdrawalLocks.has(inf.id)) {
      return {
        ok: false,
        status: 409,
        error: 'Another withdrawal request is currently being processed for this wallet. Please retry.',
      };
    }

    this.activeWithdrawalLocks.add(inf.id);
    try {
      const grossAmount = round2(Number(input.amount));
      const cfg = this.state.globalSettings;
      if (!Number.isFinite(grossAmount) || grossAmount <= 0) {
        return { ok: false, status: 400, error: 'Withdrawal amount must be greater than zero.' };
      }
      if (grossAmount < cfg.minWithdrawalAmount) {
        return {
          ok: false,
          status: 400,
          error: `Minimum withdrawal amount is ₹${cfg.minWithdrawalAmount.toLocaleString('en-IN')}.`,
        };
      }
      if (grossAmount > cfg.maxWithdrawalAmount) {
        return {
          ok: false,
          status: 400,
          error: `Maximum single payout limit is ₹${cfg.maxWithdrawalAmount.toLocaleString('en-IN')}.`,
        };
      }

      const wallet = this.ensureWallet(inf.id);
      if (wallet.availableBalance < grossAmount) {
        return {
          ok: false,
          status: 409,
          error: `Insufficient available balance. Available: ₹${wallet.availableBalance.toLocaleString('en-IN')}, Requested: ₹${grossAmount.toLocaleString('en-IN')}.`,
        };
      }

      const method = input.payoutMethod || inf.payoutMethod || 'upi';
      if (method === 'upi' && !inf.upiId) {
        return { ok: false, status: 400, error: 'Please save your UPI ID in your profile before requesting a UPI payout.' };
      }
      if (method === 'bank_transfer' && (!inf.bankAccountMasked || !inf.bankIfsc)) {
        return { ok: false, status: 400, error: 'Please complete your bank account details before requesting a bank transfer.' };
      }

      // Statutory TDS check if annual paid + current exceeds threshold
      const projectedAnnual = round2(wallet.totalPaid + grossAmount);
      const tdsDeducted =
        cfg.tdsRatePercent > 0 && projectedAnnual > cfg.tdsAnnualThreshold
          ? round2((grossAmount * cfg.tdsRatePercent) / 100)
          : 0;
      const netPayable = round2(grossAmount - tdsDeducted);

      // Atomically lock funds from available -> lockedForPayout
      wallet.availableBalance = round2(wallet.availableBalance - grossAmount);
      wallet.lockedForPayout = round2(wallet.lockedForPayout + grossAmount);
      wallet.updatedAt = nowIso();

      this.state.seq.payout += 1;
      const ts = nowIso();
      const request: PayoutRequestRecord = {
        id: makeUuid(),
        requestNumber: `PAY-${new Date().getFullYear()}-${String(this.state.seq.payout).padStart(4, '0')}`,
        idempotencyKey: idempKey,
        influencerId: inf.id,
        grossAmount,
        tdsDeducted,
        netPayable,
        payoutMethod: method,
        destinationSnapshot: {
          upiId: inf.upiId,
          bankName: inf.bankName,
          bankAccountMasked: inf.bankAccountMasked,
          bankIfsc: inf.bankIfsc,
          accountHolder: inf.bankAccountHolder || inf.name,
        },
        status: 'requested',
        requiresAdminApproval: grossAmount >= cfg.highValuePayoutThreshold,
        retryCount: 0,
        requestedAt: ts,
        updatedAt: ts,
      };
      this.state.payoutRequests.unshift(request);

      this.appendLedgerEntry({
        idempotencyKey: `led:lock:${idempKey}`,
        influencerId: inf.id,
        entryType: 'payout_lock',
        direction: 'debit',
        amount: grossAmount,
        balanceBucket: 'available',
        balanceAfter: wallet.availableBalance,
        relatedPayoutId: request.id,
        reason: `Funds locked for withdrawal request ${request.requestNumber}`,
        notes: tdsDeducted > 0 ? `Estimated TDS: ₹${tdsDeducted}` : '',
        approvalStatus: 'approved',
        createdBy: actor.name,
      });

      this.pushNotification({
        recipientUserId: inf.userId,
        influencerId: inf.id,
        eventType: 'payout_requested',
        title: `Withdrawal Requested (${request.requestNumber})`,
        message: `Your withdrawal request of ₹${grossAmount.toLocaleString('en-IN')} is submitted for manager review.`,
      });

      this.appendAudit(actor, 'payout_requested', 'payout_request', request.id, `Requested payout ${request.requestNumber} for ₹${grossAmount}.`);
      this.persistState();
      return { ok: true, data: { request, wallet } };
    } finally {
      this.activeWithdrawalLocks.delete(inf.id);
    }
  }

  public reviewPayoutRequest(
    payoutId: string,
    input: {
      action: 'manager_approve' | 'admin_approve' | 'reject' | 'mark_processing' | 'mark_paid' | 'mark_failed' | 'retry';
      utrNumber?: string;
      payoutReference?: string;
      receiptUrl?: string;
      reason?: string;
    },
    actor: AffiliateActor
  ): ServiceResult<{ request: PayoutRequestRecord; wallet: InfluencerWalletRecord }> {
    const reqIdx = this.state.payoutRequests.findIndex((p) => p.id === payoutId);
    if (reqIdx === -1) return { ok: false, status: 404, error: 'Payout request not found.' };
    const req = this.state.payoutRequests[reqIdx];

    const access = this.assertCanAccessInfluencer(actor, req.influencerId);
    if (!access.ok) return access;
    if (actor.role === 'influencer') {
      return { ok: false, status: 403, error: 'Influencers cannot approve or process payouts.' };
    }

    const wallet = this.ensureWallet(req.influencerId);
    const inf = access.data;
    const ts = nowIso();

    if (input.action === 'manager_approve') {
      if (!['influencer_manager', 'super_admin', 'finance_admin', 'finance_manager'].includes(actor.role)) {
        return { ok: false, status: 403, error: 'Unauthorized for manager payout review.' };
      }
      if (actor.role === 'influencer_manager') {
        const mgr = this.resolveActorManager(actor);
        if (!mgr?.canApprovePayouts) {
          return { ok: false, status: 403, error: 'Manager does not have payout approval permission.' };
        }
        if (req.grossAmount > mgr.maxPayoutApprovalLimit && !req.requiresAdminApproval) {
          req.requiresAdminApproval = true;
        }
      }
      if (req.status !== 'requested') {
        return { ok: false, status: 409, error: `Cannot manager-approve payout in status "${req.status}".` };
      }
      req.status = 'manager_approved';
      req.managerReviewedBy = actor.name;
      req.managerReviewedAt = ts;
      req.updatedAt = ts;
      this.pushNotification({
        recipientUserId: inf.userId,
        influencerId: inf.id,
        eventType: 'payout_approved',
        title: `Payout Approved by Manager (${req.requestNumber})`,
        message: req.requiresAdminApproval
          ? 'Manager approved. Queued for Super Admin high-value approval.'
          : 'Manager approved. Queued for payment disbursement.',
      });
      this.appendAudit(actor, 'payout_manager_approved', 'payout_request', req.id, `Manager approved payout ${req.requestNumber} (₹${req.grossAmount}).`);
      this.persistState();
      return { ok: true, data: { request: req, wallet } };
    }

    if (input.action === 'admin_approve') {
      if (!['super_admin', 'finance_admin'].includes(actor.role)) {
        return { ok: false, status: 403, error: 'Only Super Admin or Finance Admin can approve high-value payouts.' };
      }
      if (!['requested', 'manager_approved'].includes(req.status)) {
        return { ok: false, status: 409, error: `Cannot admin-approve payout in status "${req.status}".` };
      }
      req.status = 'admin_approved';
      req.adminApprovedBy = actor.name;
      req.adminApprovedAt = ts;
      req.updatedAt = ts;
      this.appendAudit(actor, 'payout_admin_approved', 'payout_request', req.id, `Admin approved high-value payout ${req.requestNumber} (₹${req.grossAmount}).`);
      this.persistState();
      return { ok: true, data: { request: req, wallet } };
    }

    if (input.action === 'reject') {
      if (!['requested', 'manager_approved', 'admin_approved'].includes(req.status)) {
        return { ok: false, status: 409, error: `Cannot reject payout in status "${req.status}".` };
      }
      const reason = String(input.reason || '').trim();
      if (!reason) return { ok: false, status: 400, error: 'Rejection reason is required.' };
      req.status = 'rejected';
      req.rejectionReason = reason;
      req.updatedAt = ts;

      // Release locked funds back to availableBalance
      wallet.lockedForPayout = round2(Math.max(0, wallet.lockedForPayout - req.grossAmount));
      wallet.availableBalance = round2(wallet.availableBalance + req.grossAmount);
      wallet.updatedAt = ts;

      this.appendLedgerEntry({
        idempotencyKey: `led:rej:${req.id}`,
        influencerId: req.influencerId,
        entryType: 'payout_release_failed',
        direction: 'credit',
        amount: req.grossAmount,
        balanceBucket: 'available',
        balanceAfter: wallet.availableBalance,
        relatedPayoutId: req.id,
        reason: `Payout ${req.requestNumber} rejected — funds returned to wallet (${reason})`,
        notes: '',
        approvalStatus: 'approved',
        createdBy: actor.name,
      });

      this.appendAudit(actor, 'payout_rejected', 'payout_request', req.id, `Rejected payout ${req.requestNumber}: ${reason}`);
      this.persistState();
      return { ok: true, data: { request: req, wallet } };
    }

    if (input.action === 'mark_processing') {
      if (req.requiresAdminApproval && req.status !== 'admin_approved') {
        return { ok: false, status: 409, error: 'High-value payout requires Super Admin approval before processing.' };
      }
      if (!['manager_approved', 'admin_approved'].includes(req.status)) {
        return { ok: false, status: 409, error: 'Payout must be approved before processing.' };
      }
      req.status = 'processing';
      req.payoutReference = input.payoutReference || `JE-PAY-${Date.now()}`;
      req.updatedAt = ts;
      this.state.payoutTransactions.unshift({
        id: makeUuid(),
        payoutRequestId: req.id,
        influencerId: req.influencerId,
        attemptNumber: req.retryCount + 1,
        amount: req.netPayable,
        payoutMethod: req.payoutMethod,
        payoutReference: req.payoutReference,
        status: 'processing',
        processedBy: actor.name,
        createdAt: ts,
      });
      this.persistState();
      return { ok: true, data: { request: req, wallet } };
    }

    if (input.action === 'mark_paid') {
      if (!['super_admin', 'finance_admin', 'finance_manager'].includes(actor.role)) {
        return { ok: false, status: 403, error: 'Only authorized Finance or Super Admin personnel can mark payouts as paid.' };
      }
      if (req.requiresAdminApproval && !req.adminApprovedBy && actor.role !== 'super_admin') {
        return { ok: false, status: 409, error: 'High-value payout requires Super Admin approval before marking paid.' };
      }
      const utr = String(input.utrNumber || '').trim();
      if (utr.length < 6) {
        return {
          ok: false,
          status: 400,
          error: 'Verified UTR / bank payment reference number (min 6 characters) is mandatory before marking payout as paid.',
        };
      }
      if (!['manager_approved', 'admin_approved', 'processing'].includes(req.status)) {
        return { ok: false, status: 409, error: `Cannot mark payout paid from status "${req.status}".` };
      }

      req.status = 'paid';
      req.utrNumber = utr;
      req.payoutReference = input.payoutReference || req.payoutReference || `JE-PAY-${Date.now()}`;
      req.receiptUrl = input.receiptUrl || req.receiptUrl;
      req.paidAt = ts;
      req.updatedAt = ts;

      wallet.lockedForPayout = round2(Math.max(0, wallet.lockedForPayout - req.grossAmount));
      wallet.totalPaid = round2(wallet.totalPaid + req.grossAmount);
      wallet.updatedAt = ts;

      this.state.payoutTransactions.unshift({
        id: makeUuid(),
        payoutRequestId: req.id,
        influencerId: req.influencerId,
        attemptNumber: req.retryCount + 1,
        amount: req.netPayable,
        payoutMethod: req.payoutMethod,
        payoutReference: req.payoutReference,
        utrNumber: utr,
        receiptUrl: req.receiptUrl,
        status: 'paid',
        processedBy: actor.name,
        verifiedAt: ts,
        createdAt: ts,
      });

      this.appendLedgerEntry({
        idempotencyKey: `led:paid:${req.id}`,
        influencerId: req.influencerId,
        entryType: 'payout_paid',
        direction: 'debit',
        amount: req.grossAmount,
        balanceBucket: 'paid',
        balanceAfter: wallet.totalPaid,
        relatedPayoutId: req.id,
        reason: `Payout ${req.requestNumber} disbursed (UTR: ${utr})`,
        notes: req.tdsDeducted > 0 ? `Net paid ₹${req.netPayable}, TDS ₹${req.tdsDeducted}` : '',
        approvalStatus: 'approved',
        createdBy: actor.name,
      });

      this.pushNotification({
        recipientUserId: inf.userId,
        influencerId: inf.id,
        eventType: 'payout_completed',
        title: `Payout Paid: ₹${req.netPayable.toLocaleString('en-IN')}`,
        message: `Payout ${req.requestNumber} completed. Verified UTR: ${utr}.`,
      });

      this.appendAudit(actor, 'payout_marked_paid', 'payout_request', req.id, `Marked payout ${req.requestNumber} paid with UTR ${utr}.`);
      this.persistState();
      return { ok: true, data: { request: req, wallet } };
    }

    if (input.action === 'mark_failed') {
      if (!['processing', 'manager_approved', 'admin_approved'].includes(req.status)) {
        return { ok: false, status: 409, error: `Cannot mark payout failed from status "${req.status}".` };
      }
      const reason = String(input.reason || 'Bank/UPI rail failure').trim();
      req.status = 'failed';
      req.failureReason = reason;
      req.updatedAt = ts;

      // Return locked funds to availableBalance cleanly on failure
      wallet.lockedForPayout = round2(Math.max(0, wallet.lockedForPayout - req.grossAmount));
      wallet.availableBalance = round2(wallet.availableBalance + req.grossAmount);
      wallet.updatedAt = ts;

      this.state.payoutTransactions.unshift({
        id: makeUuid(),
        payoutRequestId: req.id,
        influencerId: req.influencerId,
        attemptNumber: req.retryCount + 1,
        amount: req.netPayable,
        payoutMethod: req.payoutMethod,
        payoutReference: req.payoutReference || `JE-FAIL-${Date.now()}`,
        status: 'failed',
        failureReason: reason,
        processedBy: actor.name,
        createdAt: ts,
      });

      this.appendLedgerEntry({
        idempotencyKey: `led:fail:${req.id}:${req.retryCount}`,
        influencerId: req.influencerId,
        entryType: 'payout_release_failed',
        direction: 'credit',
        amount: req.grossAmount,
        balanceBucket: 'available',
        balanceAfter: wallet.availableBalance,
        relatedPayoutId: req.id,
        reason: `Payout ${req.requestNumber} failed (${reason}) — funds released back to wallet`,
        notes: '',
        approvalStatus: 'approved',
        createdBy: actor.name,
      });

      this.appendAudit(actor, 'payout_failed', 'payout_request', req.id, `Payout ${req.requestNumber} failed: ${reason}`);
      this.persistState();
      return { ok: true, data: { request: req, wallet } };
    }

    if (input.action === 'retry') {
      if (req.status !== 'failed') {
        return { ok: false, status: 409, error: 'Only failed payout requests can be retried.' };
      }
      if (wallet.availableBalance < req.grossAmount) {
        return { ok: false, status: 409, error: 'Insufficient available balance to re-lock funds for retry.' };
      }
      wallet.availableBalance = round2(wallet.availableBalance - req.grossAmount);
      wallet.lockedForPayout = round2(wallet.lockedForPayout + req.grossAmount);
      wallet.updatedAt = ts;

      req.retryCount += 1;
      req.status = 'processing';
      req.failureReason = undefined;
      req.payoutReference = `JE-RETRY-${Date.now()}`;
      req.updatedAt = ts;

      this.appendLedgerEntry({
        idempotencyKey: `led:retry:${req.id}:${req.retryCount}`,
        influencerId: req.influencerId,
        entryType: 'payout_lock',
        direction: 'debit',
        amount: req.grossAmount,
        balanceBucket: 'available',
        balanceAfter: wallet.availableBalance,
        relatedPayoutId: req.id,
        reason: `Payout ${req.requestNumber} retry #${req.retryCount} — funds re-locked`,
        notes: '',
        approvalStatus: 'approved',
        createdBy: actor.name,
      });

      this.appendAudit(actor, 'payout_retried', 'payout_request', req.id, `Retried failed payout ${req.requestNumber} (attempt #${req.retryCount + 1}).`);
      this.persistState();
      return { ok: true, data: { request: req, wallet } };
    }

    return { ok: false, status: 400, error: 'Unsupported payout review action.' };
  }

  // --------------------------------------------------------------------------
  // CAMPAIGNS CRUD & ROI METRICS
  // --------------------------------------------------------------------------
  public listCampaigns(actor: AffiliateActor) {
    const scope = this.getAccessibleInfluencerIds(actor);
    return this.state.campaigns
      .filter((c) => {
        if (scope === 'ALL') return true;
        if (actor.role === 'influencer') {
          const inf = this.resolveActorInfluencer(actor);
          if (!inf) return false;
          return c.eligibleInfluencerIds.length === 0 || c.eligibleInfluencerIds.includes(inf.id);
        }
        return true;
      })
      .map((c) => {
        const campLinks = this.state.links.filter((l) => l.campaignId === c.id);
        const campAttrs = this.state.attributions.filter((a) => a.campaignId === c.id);
        const clicks = campLinks.reduce((s, l) => s + l.totalClicks, 0);
        const orders = campAttrs.length;
        const sales = round2(
          campAttrs
            .filter((a) => a.orderStatus !== 'cancelled' && a.orderStatus !== 'returned')
            .reduce((s, a) => s + Math.max(0, a.orderTotal - a.refundedAmount), 0)
        );
        const commission = round2(
          this.state.commissionTransactions
            .filter((t) => t.campaignId === c.id && t.transactionKind === 'order_commission' && t.status !== 'reversed' && t.status !== 'cancelled')
            .reduce((s, t) => s + t.netCommission, 0)
        );
        const roi = commission > 0 ? round2(((sales - commission) / commission) * 100) : 0;
        return {
          ...c,
          performance: { clicks, orders, sales, commission, roi },
        };
      });
  }

  public saveCampaign(
    input: Partial<InfluencerCampaignRecord>,
    actor: AffiliateActor
  ): ServiceResult<InfluencerCampaignRecord> {
    if (!['super_admin', 'influencer_manager', 'marketing_manager'].includes(actor.role)) {
      return { ok: false, status: 403, error: 'Unauthorized to manage campaigns.' };
    }
    const name = String(input.name || '').trim();
    if (!name) return { ok: false, status: 400, error: 'Campaign name is required.' };
    const ts = nowIso();

    if (input.id) {
      const idx = this.state.campaigns.findIndex((c) => c.id === input.id);
      if (idx === -1) return { ok: false, status: 404, error: 'Campaign not found.' };
      const updated: InfluencerCampaignRecord = {
        ...this.state.campaigns[idx],
        ...input,
        id: this.state.campaigns[idx].id,
        updatedAt: ts,
      };
      this.state.campaigns[idx] = updated;
      this.appendAudit(actor, 'campaign_updated', 'campaign', updated.id, `Updated campaign "${updated.name}".`);
      this.persistState();
      return { ok: true, data: updated };
    }

    this.state.seq.campaign += 1;
    const campaign: InfluencerCampaignRecord = {
      id: makeUuid(),
      campaignCode: input.campaignCode || `CMP-${new Date().getFullYear()}-${String(this.state.seq.campaign).padStart(3, '0')}`,
      name,
      description: String(input.description || ''),
      startDate: input.startDate || ts,
      endDate: input.endDate || new Date(Date.now() + 30 * 86400000).toISOString(),
      eligibleInfluencerIds: Array.isArray(input.eligibleInfluencerIds) ? input.eligibleInfluencerIds : [],
      eligibleCategories: Array.isArray(input.eligibleCategories) ? input.eligibleCategories : [],
      eligibleProductIds: Array.isArray(input.eligibleProductIds) ? input.eligibleProductIds : [],
      commissionType: input.commissionType || 'percentage',
      commissionValue: Number(input.commissionValue || 6),
      bonusTargets: Array.isArray(input.bonusTargets) ? input.bonusTargets : [],
      maxCommissionCap: input.maxCommissionCap ? Number(input.maxCommissionCap) : undefined,
      promoBannerUrl: input.promoBannerUrl,
      discountCouponCodes: Array.isArray(input.discountCouponCodes) ? input.discountCouponCodes : [],
      budget: Number(input.budget || 50000),
      spentCommission: 0,
      status: input.status || 'active',
      createdBy: actor.name,
      createdAt: ts,
      updatedAt: ts,
    };
    this.state.campaigns.unshift(campaign);

    // Notify eligible active influencers
    const targets = this.state.influencers.filter(
      (i) =>
        i.status === 'active' &&
        (campaign.eligibleInfluencerIds.length === 0 || campaign.eligibleInfluencerIds.includes(i.id))
    );
    for (const t of targets) {
      this.pushNotification({
        recipientUserId: t.userId,
        influencerId: t.id,
        eventType: 'campaign_launched',
        title: `New Campaign Launched: ${campaign.name}`,
        message: `Earn ${campaign.commissionValue}${campaign.commissionType === 'percentage' ? '%' : ' ₹'} on eligible orders.`,
      });
    }

    this.appendAudit(actor, 'campaign_created', 'campaign', campaign.id, `Created campaign "${campaign.name}" (${campaign.campaignCode}).`);
    this.persistState();
    return { ok: true, data: campaign };
  }

  // --------------------------------------------------------------------------
  // FRAUD FLAGS REVIEW
  // --------------------------------------------------------------------------
  public listFraudFlags(actor: AffiliateActor): FraudFlagRecord[] {
    const scope = this.getAccessibleInfluencerIds(actor);
    return this.state.fraudFlags.filter((f) => scope === 'ALL' || scope.has(f.influencerId));
  }

  public resolveFraudFlag(
    flagId: string,
    input: { status: FraudFlagStatus; resolutionNotes: string },
    actor: AffiliateActor
  ): ServiceResult<FraudFlagRecord> {
    if (!['super_admin', 'influencer_manager', 'finance_admin'].includes(actor.role)) {
      return { ok: false, status: 403, error: 'Unauthorized to resolve fraud flags.' };
    }
    const idx = this.state.fraudFlags.findIndex((f) => f.id === flagId);
    if (idx === -1) return { ok: false, status: 404, error: 'Fraud flag not found.' };
    const flag = this.state.fraudFlags[idx];
    const access = this.assertCanAccessInfluencer(actor, flag.influencerId);
    if (!access.ok) return access;

    flag.status = input.status;
    flag.reviewedBy = actor.name;
    flag.reviewedAt = nowIso();
    flag.resolutionNotes = String(input.resolutionNotes || '');

    // If cleared legitimate, release held commission back to pending; if confirmed_fraud, reverse held tx cleanly
    if (flag.orderId) {
      const heldTx = this.state.commissionTransactions.find(
        (t) => t.orderId === flag.orderId && t.status === 'held_fraud_review'
      );
      if (heldTx) {
        if (input.status === 'cleared_legitimate') {
          heldTx.status = 'pending';
          heldTx.reason = `Cleared legitimate by ${actor.name}`;
          const wallet = this.ensureWallet(heldTx.influencerId);
          wallet.pendingBalance = round2(wallet.pendingBalance + heldTx.grossCommission);
          wallet.totalGrossEarned = round2(wallet.totalGrossEarned + heldTx.grossCommission);
        } else if (input.status === 'confirmed_fraud') {
          heldTx.status = 'cancelled';
          heldTx.deductionAmount = heldTx.grossCommission;
          heldTx.netCommission = 0;
          heldTx.reason = `Confirmed fraud by ${actor.name}: ${flag.resolutionNotes}`;
        }
        heldTx.updatedAt = nowIso();
      }
    }

    this.appendAudit(actor, 'fraud_flag_resolved', 'fraud_flag', flag.id, `Fraud flag ${flag.flagType} marked ${input.status}.`);
    this.persistState();
    return { ok: true, data: flag };
  }

  // --------------------------------------------------------------------------
  // DASHBOARD ANALYTICS (16 KPI CARDS + FILTERS + 6 CHARTS) & LEADERBOARD
  // --------------------------------------------------------------------------
  public getDashboardAnalytics(
    actor: AffiliateActor,
    filters: {
      datePreset?: string;
      from?: string;
      to?: string;
      campaignId?: string;
      category?: string;
      linkId?: string;
      influencerId?: string;
    } = {}
  ): {
    kpis: AffiliateDashboardKpis;
    charts: AffiliateChartSeries;
    attributions: ReferralAttributionRecord[];
    commissionTransactions: CommissionTransactionRecord[];
    walletLedger: WalletLedgerEntry[];
    payoutRequests: PayoutRequestRecord[];
    inactiveInfluencersCount: number;
  } {
    const scope = this.getAccessibleInfluencerIds(actor);
    const { startMs, endMs } = this.resolveDateRange(filters.datePreset, filters.from, filters.to);

    const matchesInf = (infId: string) => {
      if (scope !== 'ALL' && !scope.has(infId)) return false;
      if (filters.influencerId && filters.influencerId !== 'all' && infId !== filters.influencerId) return false;
      return true;
    };

    const inRange = (iso: string) => {
      const ms = new Date(iso).getTime();
      return ms >= startMs && ms <= endMs;
    };

    const filteredClicks = this.state.clicks.filter(
      (c) =>
        !c.isBotFiltered &&
        !c.isDuplicateDeduped &&
        matchesInf(c.influencerId) &&
        inRange(c.clickedAt) &&
        (!filters.campaignId || filters.campaignId === 'all' || c.campaignId === filters.campaignId) &&
        (!filters.linkId || filters.linkId === 'all' || c.linkId === filters.linkId)
    );

    const filteredLinks = this.state.links.filter(
      (l) =>
        matchesInf(l.influencerId) &&
        (!filters.campaignId || filters.campaignId === 'all' || l.campaignId === filters.campaignId) &&
        (!filters.linkId || filters.linkId === 'all' || l.id === filters.linkId) &&
        (!filters.category || filters.category === 'all' || l.targetCategory === filters.category)
    );

    const filteredAttrs = this.state.attributions.filter((a) => {
      if (!matchesInf(a.influencerId)) return false;
      if (!inRange(a.attributedAt)) return false;
      if (filters.campaignId && filters.campaignId !== 'all' && a.campaignId !== filters.campaignId) return false;
      if (filters.linkId && filters.linkId !== 'all' && a.linkId !== filters.linkId) return false;
      if (
        filters.category &&
        filters.category !== 'all' &&
        !a.itemsSnapshot.some((it) => it.category.toLowerCase() === filters.category!.toLowerCase())
      ) {
        return false;
      }
      return true;
    });

    const filteredTxns = this.state.commissionTransactions.filter(
      (t) =>
        matchesInf(t.influencerId) &&
        inRange(t.createdAt) &&
        (!filters.campaignId || filters.campaignId === 'all' || t.campaignId === filters.campaignId)
    );

    const filteredLedger = this.state.walletLedger.filter((l) => matchesInf(l.influencerId) && inRange(l.createdAt));
    const filteredPayouts = this.state.payoutRequests.filter((p) => matchesInf(p.influencerId));

    // Aggregate wallets across scoped influencers
    const scopedInfluencers = this.state.influencers.filter((i) => matchesInf(i.id));
    let pendingCommission = 0;
    let approvedCommission = 0;
    let availableForWithdrawal = 0;
    let totalPaid = 0;
    let lockedForPayout = 0;

    for (const inf of scopedInfluencers) {
      const w = this.ensureWallet(inf.id);
      pendingCommission = round2(pendingCommission + w.pendingBalance);
      approvedCommission = round2(approvedCommission + w.approvedBalance);
      availableForWithdrawal = round2(availableForWithdrawal + w.availableBalance);
      totalPaid = round2(totalPaid + w.totalPaid);
      lockedForPayout = round2(lockedForPayout + w.lockedForPayout);
    }

    const totalLinkClicks =
      filteredClicks.length > 0
        ? filteredClicks.length
        : filteredLinks.reduce((s, l) => s + l.totalClicks, 0);
    const uniqueVisitors =
      filteredClicks.length > 0
        ? new Set(filteredClicks.map((c) => c.visitorHash)).size
        : filteredLinks.reduce((s, l) => s + l.uniqueClicks, 0);

    const totalOrders = filteredAttrs.length;
    const confirmedOrders = filteredAttrs.filter((a) => a.orderStatus === 'confirmed' || a.orderStatus === 'delivered').length;
    const deliveredOrders = filteredAttrs.filter((a) => a.orderStatus === 'delivered').length;
    const cancelledOrders = filteredAttrs.filter((a) => a.orderStatus === 'cancelled').length;
    const returnedOrders = filteredAttrs.filter((a) => a.orderStatus === 'returned' || a.orderStatus === 'partial_return').length;
    const conversionRate = totalLinkClicks > 0 ? round2((totalOrders / totalLinkClicks) * 100) : 0;

    const totalSalesGenerated = round2(
      filteredAttrs
        .filter((a) => a.orderStatus !== 'cancelled' && a.orderStatus !== 'returned')
        .reduce((s, a) => s + Math.max(0, a.orderTotal - a.refundedAmount), 0)
    );

    const grossCommission = round2(
      filteredTxns
        .filter((t) => t.transactionKind === 'order_commission' || t.transactionKind === 'bonus')
        .reduce((s, t) => s + t.grossCommission, 0)
    );
    const totalDeductions = round2(
      filteredTxns
        .filter((t) => t.transactionKind === 'deduction' || t.transactionKind === 'reversal' || t.transactionKind === 'tds_withholding')
        .reduce((s, t) => s + t.deductionAmount, 0)
    );
    const netEarnings = round2(Math.max(0, grossCommission - totalDeductions));

    // Charts: Daily Clicks vs Orders / Sales / Commission
    const dailyMap = new Map<string, { date: string; clicks: number; orders: number; revenue: number; commission: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      dailyMap.set(d, { date: d, clicks: 0, orders: 0, revenue: 0, commission: 0 });
    }
    for (const c of filteredClicks) {
      const key = c.clickedAt.slice(0, 10);
      const bucket = dailyMap.get(key) || { date: key, clicks: 0, orders: 0, revenue: 0, commission: 0 };
      bucket.clicks += 1;
      dailyMap.set(key, bucket);
    }
    for (const a of filteredAttrs) {
      const key = a.attributedAt.slice(0, 10);
      const bucket = dailyMap.get(key) || { date: key, clicks: 0, orders: 0, revenue: 0, commission: 0 };
      bucket.orders += 1;
      if (a.orderStatus !== 'cancelled' && a.orderStatus !== 'returned') {
        bucket.revenue = round2(bucket.revenue + Math.max(0, a.orderTotal - a.refundedAmount));
      }
      dailyMap.set(key, bucket);
    }
    for (const t of filteredTxns) {
      const key = t.createdAt.slice(0, 10);
      const bucket = dailyMap.get(key);
      if (bucket && t.transactionKind === 'order_commission') {
        bucket.commission = round2(bucket.commission + Math.max(0, t.netCommission));
      }
    }

    // Category-wise sales
    const catMap = new Map<string, { category: string; orders: number; revenue: number; commission: number }>();
    for (const a of filteredAttrs) {
      if (a.orderStatus === 'cancelled' || a.orderStatus === 'returned') continue;
      const orderTx = filteredTxns.find((t) => t.orderId === a.orderId && t.transactionKind === 'order_commission');
      for (const item of a.itemsSnapshot) {
        const entry = catMap.get(item.category) || { category: item.category, orders: 0, revenue: 0, commission: 0 };
        entry.orders += 1;
        entry.revenue = round2(entry.revenue + item.lineTotal);
        if (orderTx && a.orderTotal > 0) {
          entry.commission = round2(entry.commission + (orderTx.netCommission * item.lineTotal) / a.orderTotal);
        }
        catMap.set(item.category, entry);
      }
    }

    // Monthly payout history
    const monthMap = new Map<string, { month: string; requested: number; paid: number; tds: number }>();
    for (const p of filteredPayouts) {
      const month = p.requestedAt.slice(0, 7);
      const entry = monthMap.get(month) || { month, requested: 0, paid: 0, tds: 0 };
      entry.requested = round2(entry.requested + p.grossAmount);
      if (p.status === 'paid') {
        entry.paid = round2(entry.paid + p.netPayable);
        entry.tds = round2(entry.tds + p.tdsDeducted);
      }
      monthMap.set(month, entry);
    }

    const inactiveCutoff = Date.now() - this.state.globalSettings.inactivityAlertDays * 86400000;
    const inactiveInfluencersCount = scopedInfluencers.filter(
      (i) => i.status === 'active' && new Date(i.lastActiveAt).getTime() < inactiveCutoff
    ).length;

    return {
      kpis: {
        totalLinkClicks,
        uniqueVisitors,
        totalOrders,
        confirmedOrders,
        deliveredOrders,
        cancelledOrders,
        returnedOrders,
        conversionRate,
        totalSalesGenerated,
        grossCommission,
        totalDeductions,
        netEarnings,
        pendingCommission,
        approvedCommission,
        availableForWithdrawal,
        totalPaid,
        lockedForPayout,
      },
      charts: {
        dailyClicksVsOrders: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
        categorySales: Array.from(catMap.values()).sort((a, b) => b.revenue - a.revenue),
        monthlyPayouts: Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
      },
      attributions: filteredAttrs,
      commissionTransactions: filteredTxns,
      walletLedger: filteredLedger,
      payoutRequests: filteredPayouts,
      inactiveInfluencersCount,
    };
  }

  private resolveDateRange(preset?: string, from?: string, to?: string): { startMs: number; endMs: number } {
    const now = new Date();
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();

    switch (preset) {
      case 'today':
        return { startMs: startOfToday, endMs: endOfToday };
      case 'yesterday':
        return { startMs: startOfToday - 86400000, endMs: startOfToday - 1 };
      case '7d':
        return { startMs: startOfToday - 6 * 86400000, endMs: endOfToday };
      case '30d':
        return { startMs: startOfToday - 29 * 86400000, endMs: endOfToday };
      case 'this_month':
        return { startMs: new Date(now.getFullYear(), now.getMonth(), 1).getTime(), endMs: endOfToday };
      case 'last_month': {
        const s = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
        const e = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999).getTime();
        return { startMs: s, endMs: e };
      }
      case 'custom': {
        const s = from ? new Date(from).getTime() : 0;
        const e = to ? new Date(`${to}T23:59:59.999Z`).getTime() : endOfToday;
        return { startMs: Number.isFinite(s) ? s : 0, endMs: Number.isFinite(e) ? e : endOfToday };
      }
      default:
        return { startMs: 0, endMs: endOfToday + 86400000 };
    }
  }

  public getLeaderboard(
    actor: AffiliateActor,
    sortBy: 'revenue' | 'conversionRate' | 'clicks' | 'deliveredOrders' | 'commissionEarned' = 'revenue'
  ): { visible: boolean; entries: LeaderboardEntry[] } {
    if (actor.role === 'influencer' && !this.state.globalSettings.leaderboardVisibleToInfluencers) {
      return { visible: false, entries: [] };
    }

    const entries: LeaderboardEntry[] = this.state.influencers
      .filter((i) => i.status === 'active')
      .map((inf) => {
        const links = this.state.links.filter((l) => l.influencerId === inf.id);
        const attrs = this.state.attributions.filter((a) => a.influencerId === inf.id);
        const wallet = this.ensureWallet(inf.id);
        const clicks = links.reduce((s, l) => s + l.totalClicks, 0);
        const deliveredOrders = attrs.filter((a) => a.orderStatus === 'delivered').length;
        const revenue = round2(
          attrs
            .filter((a) => a.orderStatus !== 'cancelled' && a.orderStatus !== 'returned')
            .reduce((s, a) => s + Math.max(0, a.orderTotal - a.refundedAmount), 0)
        );
        const conversionRate = clicks > 0 ? round2((attrs.length / clicks) * 100) : 0;
        const catTotals = new Map<string, number>();
        for (const a of attrs) {
          for (const it of a.itemsSnapshot) {
            catTotals.set(it.category, (catTotals.get(it.category) || 0) + it.lineTotal);
          }
        }
        const topCategory =
          Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Electronics';

        const badges: LeaderboardEntry['badges'] = [];
        if (revenue >= 30000) badges.push('Sales Champion');
        if (conversionRate >= 3) badges.push('Conversion Expert');
        if (wallet.totalGrossEarned >= 2000) badges.push('Top Performer');
        if (deliveredOrders >= 1 && revenue < 30000) badges.push('Rising Star');

        return {
          influencerId: inf.id,
          influencerCode: inf.influencerCode,
          name: inf.name,
          tierLevel: inf.tierLevel,
          clicks,
          deliveredOrders,
          revenue,
          conversionRate,
          commissionEarned: wallet.totalGrossEarned,
          topCategory,
          monthlyGrowthPct: deliveredOrders > 0 ? round2(12 + deliveredOrders * 3.5) : 0,
          badges,
        };
      })
      .sort((a, b) => b[sortBy] - a[sortBy]);

    if (entries[0] && !entries[0].badges.includes('Monthly Leader')) {
      entries[0].badges.unshift('Monthly Leader');
    }

    return { visible: true, entries };
  }

  public getFinancialLiabilitySummary(actor: AffiliateActor): ServiceResult<Record<string, unknown>> {
    if (!['super_admin', 'finance_admin', 'finance_manager'].includes(actor.role)) {
      return { ok: false, status: 403, error: 'Only Super Admin and Finance can access global financial liability.' };
    }
    let totalPending = 0;
    let totalAvailable = 0;
    let totalLocked = 0;
    let totalPaid = 0;
    let totalGross = 0;
    let totalDeductions = 0;
    let totalSampleExpenses = 0;

    for (const inf of this.state.influencers) {
      const w = this.ensureWallet(inf.id);
      totalPending = round2(totalPending + w.pendingBalance);
      totalAvailable = round2(totalAvailable + w.availableBalance);
      totalLocked = round2(totalLocked + w.lockedForPayout);
      totalPaid = round2(totalPaid + w.totalPaid);
      totalGross = round2(totalGross + w.totalGrossEarned);
      totalDeductions = round2(totalDeductions + w.totalDeductions);
      totalSampleExpenses = round2(totalSampleExpenses + (inf.sampleExpensesTotal || 0));
    }

    const totalRevenue = round2(
      this.state.attributions
        .filter((a) => a.orderStatus !== 'cancelled' && a.orderStatus !== 'returned')
        .reduce((s, a) => s + Math.max(0, a.orderTotal - a.refundedAmount), 0)
    );
    const totalTdsWithheld = round2(
      this.state.payoutRequests
        .filter((p) => p.status === 'paid')
        .reduce((s, p) => s + p.tdsDeducted, 0)
    );
    const totalOutstandingLiability = round2(totalPending + totalAvailable + totalLocked);
    const netProfitabilityContribution = round2(totalRevenue - totalGross - totalSampleExpenses);

    return {
      ok: true,
      data: {
        totalPendingLiability: totalPending,
        totalAvailableLiability: totalAvailable,
        totalLockedInPayouts: totalLocked,
        totalOutstandingLiability,
        totalPaidToDate: totalPaid,
        totalGrossCommissions: totalGross,
        totalDeductionsReversals: totalDeductions,
        totalTdsWithheld,
        totalSampleExpenses,
        totalAttributedRevenue: totalRevenue,
        netProfitabilityContribution,
        highValuePendingApprovals: this.state.payoutRequests.filter(
          (p) => p.requiresAdminApproval && ['requested', 'manager_approved'].includes(p.status)
        ).length,
      },
    };
  }

  public listNotifications(actor: AffiliateActor): InfluencerNotificationRecord[] {
    if (this.isSuperOrFinance(actor)) return this.state.notifications.slice(0, 100);
    const inf = this.resolveActorInfluencer(actor);
    return this.state.notifications
      .filter((n) => n.recipientUserId === actor.id || (inf && n.influencerId === inf.id))
      .slice(0, 100);
  }

  public markNotificationRead(notifId: string, actor: AffiliateActor): boolean {
    const n = this.state.notifications.find((item) => item.id === notifId);
    if (!n) return false;
    if (!this.isSuperOrFinance(actor) && n.recipientUserId !== actor.id) {
      const inf = this.resolveActorInfluencer(actor);
      if (!inf || n.influencerId !== inf.id) return false;
    }
    n.isRead = true;
    this.persistState();
    return true;
  }

  public listAuditLogs(actor: AffiliateActor, limit = 150): ServiceResult<InfluencerAuditLogRecord[]> {
    if (!['super_admin', 'finance_admin', 'influencer_manager'].includes(actor.role)) {
      return { ok: false, status: 403, error: 'Unauthorized to view affiliate audit logs.' };
    }
    return { ok: true, data: this.state.auditLogs.slice(0, limit) };
  }

  public getRawStateSnapshotForReports() {
    return this.state;
  }
}

export const affiliateService = new InfluencerAffiliateService();
