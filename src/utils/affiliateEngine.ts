// ============================================================================
// INFLUENCER & AFFILIATE ENGINE — PURE SERVER-AUTHORITATIVE CALCULATIONS
// 6-Level Commission Priority Resolution, Attribution Models & Fraud Detection
// ============================================================================

import type {
  AttributedOrderItem,
  AttributionModel,
  CommissionPriorityTier,
  CommissionRuleRecord,
  FraudFlagSeverity,
  FraudFlagType,
  InfluencerCampaignRecord,
  InfluencerGlobalSettings,
  InfluencerRecord,
  ReferralClickRecord,
} from '../types/influencerAffiliate.ts';

export function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export const PRIORITY_TIER_LABELS: Record<CommissionPriorityTier, string> = {
  1: 'P1: Individual Influencer + Product Rule',
  2: 'P2: Individual Influencer + Category Rule',
  3: 'P3: Individual Influencer Default Rule',
  4: 'P4: Influencer Group Rule',
  5: 'P5: Campaign-Level Rule',
  6: 'P6: Global Default Rule',
};

const BOT_UA_PATTERN =
  /(bot|crawler|spider|headless|phantom|selenium|puppeteer|playwright|curl|wget|python-requests|go-http-client|lighthouse|pingdom|uptime)/i;

export function isBotUserAgent(userAgent?: string): boolean {
  if (!userAgent) return false;
  return BOT_UA_PATTERN.test(userAgent);
}

/**
 * Determine whether a commission rule is active & effective on a target timestamp.
 */
export function isRuleEffectiveAt(rule: CommissionRuleRecord, atIso: string): boolean {
  if (!rule.isActive) return false;
  const atMs = new Date(atIso).getTime();
  const fromMs = new Date(rule.effectiveFrom).getTime();
  if (Number.isFinite(fromMs) && atMs < fromMs) return false;
  if (rule.effectiveTo) {
    const toMs = new Date(rule.effectiveTo).getTime();
    if (Number.isFinite(toMs) && atMs > toMs) return false;
  }
  return true;
}

/**
 * Resolve the winning attribution click when multiple influencers compete for the same visitor/customer.
 * Models:
 *   - first_click: earliest valid non-bot click within attribution window
 *   - last_click: most recent valid non-bot click within attribution window
 *   - campaign_priority: most recent click attached to an active campaign, falling back to last_click
 */
export function resolveAttributionClick(params: {
  clicks: ReferralClickRecord[];
  model: AttributionModel;
  windowDays: number;
  orderTimestamp: string;
  activeCampaignIds: Set<string>;
}): ReferralClickRecord | null {
  const orderMs = new Date(params.orderTimestamp).getTime();
  const windowMs = params.windowDays * 24 * 60 * 60 * 1000;

  const eligible = params.clicks
    .filter((c) => !c.isBotFiltered)
    .filter((c) => {
      const clickMs = new Date(c.clickedAt).getTime();
      return clickMs <= orderMs && orderMs - clickMs <= windowMs;
    })
    .sort((a, b) => new Date(a.clickedAt).getTime() - new Date(b.clickedAt).getTime());

  if (eligible.length === 0) return null;

  if (params.model === 'first_click') {
    return eligible[0];
  }

  if (params.model === 'campaign_priority') {
    const campaignClicks = eligible.filter(
      (c) => c.campaignId && params.activeCampaignIds.has(c.campaignId)
    );
    if (campaignClicks.length > 0) {
      return campaignClicks[campaignClicks.length - 1];
    }
  }

  // Default: last_click
  return eligible[eligible.length - 1];
}

export interface CommissionCalculationContext {
  influencer: InfluencerRecord;
  items: AttributedOrderItem[];
  orderTotal: number;
  isFirstCustomerOrder: boolean;
  customerType?: 'new' | 'returning' | 'b2b';
  branchId?: string;
  campaign?: InfluencerCampaignRecord | null;
  influencerMonthlySales?: number;
  orderTimestamp: string;
  rules: CommissionRuleRecord[];
  globalSettings: InfluencerGlobalSettings;
}

export interface CalculatedOrderCommission {
  grossCommission: number;
  matchedRuleId?: string;
  matchedRuleName: string;
  matchedRuleVersion?: number;
  matchedPriority: CommissionPriorityTier;
  commissionType: string;
  capApplied: boolean;
  itemBreakdown: Array<{
    productId: string;
    category: string;
    lineTotal: number;
    matchedRuleId?: string;
    matchedPriority?: number;
    rateOrAmount: number;
    commission: number;
  }>;
}

function matchesScopeFilters(
  rule: CommissionRuleRecord,
  ctx: {
    influencer: InfluencerRecord;
    item?: AttributedOrderItem;
    orderTotal: number;
    isFirstCustomerOrder: boolean;
    customerType: 'new' | 'returning' | 'b2b';
    branchId?: string;
    campaignId?: string;
  }
): boolean {
  if (ctx.orderTotal < (rule.minOrderValue || 0)) return false;

  if (rule.orderSequence === 'first_order' && !ctx.isFirstCustomerOrder) return false;
  if (rule.orderSequence === 'repeat_order' && ctx.isFirstCustomerOrder) return false;

  if (rule.customerType !== 'all' && rule.customerType !== ctx.customerType) return false;
  if (rule.branchId && ctx.branchId && rule.branchId !== ctx.branchId) return false;
  if (rule.branchId && !ctx.branchId) return false;
  if (rule.brandName && ctx.item?.brand && rule.brandName.toLowerCase() !== ctx.item.brand.toLowerCase()) {
    return false;
  }
  if (rule.brandName && !ctx.item?.brand) return false;

  switch (rule.priorityTier) {
    case 1: // Individual Influencer + Product
      return (
        rule.influencerId === ctx.influencer.id &&
        Boolean(rule.productId) &&
        Boolean(ctx.item && ctx.item.productId === rule.productId)
      );
    case 2: // Individual Influencer + Category
      return (
        rule.influencerId === ctx.influencer.id &&
        Boolean(rule.categoryName) &&
        Boolean(
          ctx.item &&
            ctx.item.category.toLowerCase() === rule.categoryName!.toLowerCase()
        )
      );
    case 3: // Individual Influencer Default
      return (
        rule.influencerId === ctx.influencer.id &&
        !rule.productId &&
        !rule.categoryName
      );
    case 4: // Group-level rule (optionally scoped to product/category)
      if (!rule.influencerGroup || rule.influencerGroup.toLowerCase() !== ctx.influencer.groupName.toLowerCase()) {
        return false;
      }
      if (rule.productId && (!ctx.item || ctx.item.productId !== rule.productId)) return false;
      if (
        rule.categoryName &&
        (!ctx.item || ctx.item.category.toLowerCase() !== rule.categoryName.toLowerCase())
      ) {
        return false;
      }
      return true;
    case 5: // Campaign-level rule
      if (!rule.campaignId || rule.campaignId !== ctx.campaignId) return false;
      if (rule.productId && (!ctx.item || ctx.item.productId !== rule.productId)) return false;
      if (
        rule.categoryName &&
        (!ctx.item || ctx.item.category.toLowerCase() !== rule.categoryName.toLowerCase())
      ) {
        return false;
      }
      return true;
    case 6: // Global rule (can still target specific product/category/brand or global default)
      if (rule.productId && (!ctx.item || ctx.item.productId !== rule.productId)) return false;
      if (
        rule.categoryName &&
        (!ctx.item || ctx.item.category.toLowerCase() !== rule.categoryName.toLowerCase())
      ) {
        return false;
      }
      return true;
    default:
      return false;
  }
}

function computeLineCommissionForRule(
  rule: CommissionRuleRecord,
  item: AttributedOrderItem,
  orderTotal: number,
  monthlySales: number
): number {
  const share = orderTotal > 0 ? item.lineTotal / orderTotal : 1;
  switch (rule.commissionType) {
    case 'fixed_per_order':
    case 'first_order_bonus':
      return round2(rule.rateOrAmount * share);
    case 'fixed_per_product':
      return round2(rule.rateOrAmount * Math.max(1, item.quantity));
    case 'tier_based': {
      const slabs = Array.isArray(rule.tierSlabs) ? rule.tierSlabs : [];
      const matchedSlab = slabs
        .slice()
        .sort((a, b) => b.minMonthlySales - a.minMonthlySales)
        .find((s) => monthlySales >= s.minMonthlySales && (s.maxMonthlySales === undefined || monthlySales <= s.maxMonthlySales));
      const pct = matchedSlab ? matchedSlab.ratePercent : rule.rateOrAmount;
      return round2((item.lineTotal * pct) / 100);
    }
    case 'percentage':
    case 'category_based':
    case 'product_based':
    case 'repeat_order':
    case 'campaign_specific':
    case 'performance_bonus':
    default:
      return round2((item.lineTotal * rule.rateOrAmount) / 100);
  }
}

/**
 * Authoritative 6-tier priority commission engine.
 * Conflict resolution:
 *   1. Filter to active rules within [effectiveFrom, effectiveTo].
 *   2. For each line item, pick the lowest priorityTier (1 -> 6).
 *   3. Within the same priorityTier, prefer more specific scope (product > category > brand > generic),
 *      then most recent effectiveFrom, then highest versionNumber.
 *   4. Only ONE rule applies per line item (prevents duplicate stacked commission).
 *   5. Enforce rule maxCommissionCap and campaign maxCommissionCap.
 */
export function calculateOrderCommission(ctx: CommissionCalculationContext): CalculatedOrderCommission {
  const effectiveRules = ctx.rules.filter((r) => isRuleEffectiveAt(r, ctx.orderTimestamp));
  const customerType: 'new' | 'returning' | 'b2b' =
    ctx.customerType || (ctx.isFirstCustomerOrder ? 'new' : 'returning');
  const monthlySales = ctx.influencerMonthlySales || 0;

  const items: AttributedOrderItem[] =
    ctx.items.length > 0
      ? ctx.items
      : [
          {
            productId: 'ORDER-SUMMARY',
            productName: 'Order Total',
            category: 'Electronics',
            quantity: 1,
            unitPrice: ctx.orderTotal,
            lineTotal: ctx.orderTotal,
          },
        ];

  const breakdown: CalculatedOrderCommission['itemBreakdown'] = [];
  let totalCommission = 0;
  let primaryRule: CommissionRuleRecord | undefined;
  let bestPriority: CommissionPriorityTier = 6;
  let capApplied = false;

  for (const item of items) {
    const candidates = effectiveRules
      .filter((r) =>
        matchesScopeFilters(r, {
          influencer: ctx.influencer,
          item,
          orderTotal: ctx.orderTotal,
          isFirstCustomerOrder: ctx.isFirstCustomerOrder,
          customerType,
          branchId: ctx.branchId,
          campaignId: ctx.campaign?.id,
        })
      )
      .sort((a, b) => {
        if (a.priorityTier !== b.priorityTier) return a.priorityTier - b.priorityTier;
        const specA = (a.productId ? 4 : 0) + (a.categoryName ? 2 : 0) + (a.brandName ? 1 : 0);
        const specB = (b.productId ? 4 : 0) + (b.categoryName ? 2 : 0) + (b.brandName ? 1 : 0);
        if (specA !== specB) return specB - specA;
        const effDiff = new Date(b.effectiveFrom).getTime() - new Date(a.effectiveFrom).getTime();
        if (effDiff !== 0) return effDiff;
        return b.versionNumber - a.versionNumber;
      });

    let winner = candidates[0];

    // If no explicit priority 1..5 rule matched, check if active campaign has built-in commission rate (Priority 5)
    let lineCommission = 0;
    let matchedPriority: CommissionPriorityTier = 6;
    let rateUsed = ctx.globalSettings.defaultCommissionValue;
    let matchedRuleId: string | undefined;

    if (winner && winner.priorityTier <= 5) {
      lineCommission = computeLineCommissionForRule(winner, item, ctx.orderTotal, monthlySales);
      matchedPriority = winner.priorityTier;
      rateUsed = winner.rateOrAmount;
      matchedRuleId = winner.id;
      if (winner.maxCommissionCap && lineCommission > winner.maxCommissionCap) {
        lineCommission = winner.maxCommissionCap;
        capApplied = true;
      }
      if (!primaryRule || winner.priorityTier < bestPriority) {
        primaryRule = winner;
        bestPriority = winner.priorityTier;
      }
    } else if (
      ctx.campaign &&
      ctx.campaign.status === 'active' &&
      ctx.campaign.commissionValue > 0 &&
      (ctx.campaign.eligibleCategories.length === 0 ||
        ctx.campaign.eligibleCategories.some((c) => c.toLowerCase() === item.category.toLowerCase())) &&
      (ctx.campaign.eligibleProductIds.length === 0 ||
        ctx.campaign.eligibleProductIds.includes(item.productId))
    ) {
      matchedPriority = 5;
      rateUsed = ctx.campaign.commissionValue;
      const share = ctx.orderTotal > 0 ? item.lineTotal / ctx.orderTotal : 1;
      if (ctx.campaign.commissionType === 'fixed_per_order') {
        lineCommission = round2(ctx.campaign.commissionValue * share);
      } else if (ctx.campaign.commissionType === 'fixed_per_product') {
        lineCommission = round2(ctx.campaign.commissionValue * Math.max(1, item.quantity));
      } else {
        lineCommission = round2((item.lineTotal * ctx.campaign.commissionValue) / 100);
      }
      if (bestPriority > 5) bestPriority = 5;
    } else if (winner) {
      lineCommission = computeLineCommissionForRule(winner, item, ctx.orderTotal, monthlySales);
      matchedPriority = winner.priorityTier;
      rateUsed = winner.rateOrAmount;
      matchedRuleId = winner.id;
      if (!primaryRule) {
        primaryRule = winner;
        bestPriority = winner.priorityTier;
      }
    } else {
      // Fallback to Global Default Policy
      matchedPriority = 6;
      rateUsed = ctx.globalSettings.defaultCommissionValue;
      const share = ctx.orderTotal > 0 ? item.lineTotal / ctx.orderTotal : 1;
      if (ctx.globalSettings.defaultCommissionType === 'fixed_per_order') {
        lineCommission = round2(rateUsed * share);
      } else if (ctx.globalSettings.defaultCommissionType === 'fixed_per_product') {
        lineCommission = round2(rateUsed * Math.max(1, item.quantity));
      } else {
        lineCommission = round2((item.lineTotal * rateUsed) / 100);
      }
    }

    totalCommission = round2(totalCommission + lineCommission);
    breakdown.push({
      productId: item.productId,
      category: item.category,
      lineTotal: item.lineTotal,
      matchedRuleId,
      matchedPriority,
      rateOrAmount: rateUsed,
      commission: lineCommission,
    });
  }

  // Enforce order-level rule cap or campaign cap
  if (primaryRule?.maxCommissionCap && totalCommission > primaryRule.maxCommissionCap) {
    totalCommission = round2(primaryRule.maxCommissionCap);
    capApplied = true;
  }
  if (ctx.campaign?.maxCommissionCap && totalCommission > ctx.campaign.maxCommissionCap) {
    totalCommission = round2(ctx.campaign.maxCommissionCap);
    capApplied = true;
  }

  return {
    grossCommission: round2(totalCommission),
    matchedRuleId: primaryRule?.id,
    matchedRuleName:
      primaryRule?.name ||
      (bestPriority === 5 && ctx.campaign ? `Campaign: ${ctx.campaign.name}` : 'Global Default Commission Policy'),
    matchedRuleVersion: primaryRule?.versionNumber,
    matchedPriority: bestPriority,
    commissionType:
      primaryRule?.commissionType ||
      (bestPriority === 5 && ctx.campaign ? ctx.campaign.commissionType : ctx.globalSettings.defaultCommissionType),
    capApplied,
    itemBreakdown: breakdown,
  };
}

/**
 * Evaluate fraud signals for clicks & orders.
 * Flags suspicious transactions for manual review without auto-confiscating legitimate earnings.
 */
export function detectOrderFraudSignals(params: {
  influencer: InfluencerRecord;
  orderId: string;
  customerId: string;
  customerPhone?: string;
  customerEmail?: string;
  existingOrderIds: Set<string>;
  recentClicksFromSameDevice: number;
  influencerReturnRatePct: number;
  influencerConversionRatePct: number;
  couponCodeUsed?: string;
  couponUsageCountByCustomer: number;
}): Array<{ flagType: FraudFlagType; severity: FraudFlagSeverity; details: Record<string, unknown> }> {
  const flags: Array<{ flagType: FraudFlagType; severity: FraudFlagSeverity; details: Record<string, unknown> }> = [];

  // 1. Self-referral check (matching userId, email, or normalized mobile)
  const normPhone = (p?: string) => String(p || '').replace(/\D/g, '').slice(-10);
  const sameUser = params.customerId && params.customerId === params.influencer.userId;
  const sameEmail =
    params.customerEmail &&
    params.influencer.email &&
    params.customerEmail.trim().toLowerCase() === params.influencer.email.trim().toLowerCase();
  const samePhone =
    normPhone(params.customerPhone).length === 10 &&
    normPhone(params.customerPhone) === normPhone(params.influencer.mobile);

  if (sameUser || sameEmail || samePhone) {
    flags.push({
      flagType: 'self_referral',
      severity: 'critical',
      details: {
        orderId: params.orderId,
        matchedBy: sameUser ? 'user_id' : sameEmail ? 'email' : 'mobile',
        note: 'Customer identity matches influencer account — held for manual review.',
      },
    });
  }

  // 2. Duplicate order attribution check
  if (params.existingOrderIds.has(params.orderId)) {
    flags.push({
      flagType: 'duplicate_order',
      severity: 'high',
      details: { orderId: params.orderId, note: 'Order ID already attributed previously.' },
    });
  }

  // 3. Repeated device/session burst
  if (params.recentClicksFromSameDevice >= 15) {
    flags.push({
      flagType: 'repeated_device_session',
      severity: 'medium',
      details: { recentClicksFromSameDevice: params.recentClicksFromSameDevice, orderId: params.orderId },
    });
  }

  // 4. Coupon abuse check
  if (params.couponCodeUsed && params.couponUsageCountByCustomer >= 3) {
    flags.push({
      flagType: 'coupon_abuse',
      severity: 'medium',
      details: {
        couponCodeUsed: params.couponCodeUsed,
        couponUsageCountByCustomer: params.couponUsageCountByCustomer,
        orderId: params.orderId,
      },
    });
  }

  // 5. Refund/return abuse anomaly
  if (params.influencerReturnRatePct >= 45) {
    flags.push({
      flagType: 'refund_abuse',
      severity: 'high',
      details: { influencerReturnRatePct: params.influencerReturnRatePct, orderId: params.orderId },
    });
  }

  // 6. Unusual conversion spike (> 65% conversion rate with meaningful volume)
  if (params.influencerConversionRatePct >= 65) {
    flags.push({
      flagType: 'conversion_spike',
      severity: 'medium',
      details: { influencerConversionRatePct: params.influencerConversionRatePct, orderId: params.orderId },
    });
  }

  return flags;
}
