// ============================================================================
// INFLUENCER & AFFILIATE MANAGEMENT SYSTEM — SHARED TYPES
// Strict TypeScript definitions for all 3 roles (Influencer, Manager, Super Admin)
// ============================================================================

export type AttributionModel = 'first_click' | 'last_click' | 'campaign_priority';
export type AttributionWindowDays = 7 | 15 | 30 | 60;
export type PayoutMethod = 'upi' | 'bank_transfer' | 'other';
export type PayoutSchedule = 'manual' | 'weekly' | 'biweekly' | 'monthly';

export type InfluencerStatus =
  | 'pending_approval'
  | 'active'
  | 'suspended'
  | 'blocked'
  | 'inactive';

export type InfluencerTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Ambassador';

export type CommissionType =
  | 'percentage'
  | 'fixed_per_order'
  | 'fixed_per_product'
  | 'category_based'
  | 'product_based'
  | 'tier_based'
  | 'first_order_bonus'
  | 'repeat_order'
  | 'campaign_specific'
  | 'performance_bonus';

export type CommissionPriorityTier = 1 | 2 | 3 | 4 | 5 | 6;

export type DeductionType =
  | 'customer_cancellation'
  | 'product_return'
  | 'partial_return'
  | 'refund'
  | 'fraudulent_order'
  | 'invalid_referral'
  | 'duplicate_transaction'
  | 'manual_adjustment'
  | 'promotional_cost_recovery'
  | 'tax_withholding'
  | 'performance_bonus'
  | 'other';

export type CommissionTxnStatus =
  | 'pending'
  | 'eligible'
  | 'approved'
  | 'available'
  | 'reversed'
  | 'cancelled'
  | 'held_fraud_review';

export type PayoutRequestStatus =
  | 'requested'
  | 'manager_approved'
  | 'admin_approved'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'rejected';

export type FraudFlagType =
  | 'duplicate_order'
  | 'self_referral'
  | 'suspicious_clicks'
  | 'repeated_device_session'
  | 'conversion_spike'
  | 'coupon_abuse'
  | 'refund_abuse'
  | 'invalid_attribution';

export type FraudFlagSeverity = 'low' | 'medium' | 'high' | 'critical';
export type FraudFlagStatus = 'open' | 'under_review' | 'cleared_legitimate' | 'confirmed_fraud';

export interface InfluencerGlobalSettings {
  defaultCommissionType: 'percentage' | 'fixed_per_order' | 'fixed_per_product';
  defaultCommissionValue: number;
  attributionWindowDays: AttributionWindowDays;
  attributionModel: AttributionModel;
  returnWindowDays: number;
  codEligible: boolean;
  prepaidEligible: boolean;
  minWithdrawalAmount: number;
  maxWithdrawalAmount: number;
  highValuePayoutThreshold: number;
  payoutSchedule: PayoutSchedule;
  leaderboardVisibleToInfluencers: boolean;
  tdsRatePercent: number;
  tdsAnnualThreshold: number;
  gstApplicableOnCommission: boolean;
  gstRatePercent: number;
  multiLevelEnabled: boolean;
  multiLevelMaxDepth: 1 | 2;
  multiLevelOverridePercent: number;
  inactivityAlertDays: number;
  updatedBy: string;
  updatedAt: string;
}

export interface InfluencerManagerRecord {
  id: string;
  managerCode: string;
  userId: string;
  name: string;
  email: string;
  mobile: string;
  department: string;
  canViewAllInfluencers: boolean;
  canApprovePayouts: boolean;
  maxPayoutApprovalLimit: number;
  canConfigureCommissions: boolean;
  canCreateDeductions: boolean;
  status: 'active' | 'inactive' | 'suspended';
  createdAt: string;
  updatedAt: string;
}

export interface InfluencerSocialLinks {
  instagram?: string;
  youtube?: string;
  facebook?: string;
  twitter?: string;
  telegram?: string;
  website?: string;
}

export interface InfluencerAudienceDetails {
  totalFollowers: number;
  primaryPlatform: string;
  niche: string;
  topCities: string[];
  engagementRatePct: number;
}

export interface InfluencerInternalNote {
  id: string;
  authorName: string;
  authorRole: string;
  note: string;
  createdAt: string;
}

export interface InfluencerRecord {
  id: string;
  influencerCode: string;
  userId: string;
  name: string;
  email: string;
  mobile: string;
  defaultReferralCode: string;
  couponCode?: string;
  groupName: string;
  tierLevel: InfluencerTier;
  assignedManagerId?: string;
  parentInfluencerId?: string;
  status: InfluencerStatus;
  onboardingStatus: 'submitted' | 'under_review' | 'approved' | 'rejected';
  socialLinks: InfluencerSocialLinks;
  audienceDetails: InfluencerAudienceDetails;
  kycStatus: 'pending' | 'verified' | 'rejected';
  panMasked?: string;
  gstin?: string;
  payoutMethod: PayoutMethod;
  upiId?: string;
  bankAccountHolder?: string;
  bankName?: string;
  bankAccountMasked?: string;
  bankIfsc?: string;
  paymentVerified: boolean;
  customLandingSlug?: string;
  webhookUrl?: string;
  internalNotes: InfluencerInternalNote[];
  sampleExpensesTotal: number;
  lastActiveAt: string;
  registeredAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface InfluencerAssignmentRecord {
  id: string;
  influencerId: string;
  managerId: string;
  assignedBy: string;
  reason: string;
  isActive: boolean;
  assignedAt: string;
  unassignedAt?: string;
}

export interface CampaignBonusTarget {
  id: string;
  minRevenue?: number;
  minDeliveredOrders?: number;
  bonusAmount: number;
  label: string;
}

export interface InfluencerCampaignRecord {
  id: string;
  campaignCode: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  eligibleInfluencerIds: string[]; // empty = all active influencers
  eligibleCategories: string[];
  eligibleProductIds: string[];
  commissionType: 'percentage' | 'fixed_per_order' | 'fixed_per_product';
  commissionValue: number;
  bonusTargets: CampaignBonusTarget[];
  maxCommissionCap?: number;
  promoBannerUrl?: string;
  discountCouponCodes: string[];
  budget: number;
  spentCommission: number;
  status: 'draft' | 'active' | 'paused' | 'completed' | 'archived';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReferralLinkRecord {
  id: string;
  influencerId: string;
  campaignId?: string;
  referralCode: string;
  trackingUrl: string;
  sourceProductUrl?: string;
  targetType: 'storefront' | 'product' | 'category' | 'landing_page' | 'branch';
  targetProductId?: string;
  targetProductName?: string;
  targetCategory?: string;
  targetBranchId?: string;
  customLandingPage?: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  expiresAt?: string;
  isActive: boolean;
  totalClicks: number;
  uniqueClicks: number;
  returningVisitors: number;
  addToCartEvents: number;
  checkoutEvents: number;
  completedPurchases: number;
  revenueGenerated: number;
  createdAt: string;
  updatedAt: string;
}

export interface ReferralClickRecord {
  id: string;
  linkId: string;
  influencerId: string;
  campaignId?: string;
  referralCode: string;
  visitorHash: string;
  sessionId: string;
  deviceFingerprint?: string;
  ipHash?: string;
  userAgent?: string;
  isUniqueVisitor: boolean;
  isReturningVisitor: boolean;
  isDuplicateDeduped: boolean;
  isBotFiltered: boolean;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  clickedAt: string;
}

export interface AttributedOrderItem {
  productId: string;
  productName: string;
  category: string;
  brand?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface ReferralAttributionRecord {
  id: string;
  orderId: string;
  customerId: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  influencerId: string;
  linkId?: string;
  campaignId?: string;
  clickId?: string;
  attributionSource: 'link_click' | 'coupon_code' | 'deep_link' | 'manual_override';
  attributionModelUsed: AttributionModel;
  referralCodeUsed?: string;
  couponCodeUsed?: string;
  isFirstCustomerOrder: boolean;
  orderTotal: number;
  refundedAmount: number;
  paymentMethod: 'prepaid' | 'cod' | 'upi' | 'card' | 'je_cash';
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded' | 'partial_refund';
  orderStatus: 'placed' | 'confirmed' | 'delivered' | 'cancelled' | 'returned' | 'partial_return';
  branchId?: string;
  itemsSnapshot: AttributedOrderItem[];
  returnWindowEndsAt?: string;
  attributedAt: string;
  updatedAt: string;
}

export interface CommissionTierSlab {
  minMonthlySales: number;
  maxMonthlySales?: number;
  ratePercent: number;
}

export interface CommissionRuleRecord {
  id: string;
  name: string;
  priorityTier: CommissionPriorityTier;
  commissionType: CommissionType;
  rateOrAmount: number;
  maxCommissionCap?: number;
  minOrderValue: number;
  influencerId?: string;
  influencerGroup?: string;
  productId?: string;
  categoryName?: string;
  brandName?: string;
  branchId?: string;
  campaignId?: string;
  customerType: 'all' | 'new' | 'returning' | 'b2b';
  orderSequence: 'all' | 'first_order' | 'repeat_order';
  tierSlabs?: CommissionTierSlab[];
  effectiveFrom: string;
  effectiveTo?: string;
  versionNumber: number;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommissionRuleVersionRecord {
  id: string;
  ruleId: string;
  versionNumber: number;
  snapshot: CommissionRuleRecord;
  changeReason: string;
  changedBy: string;
  changedAt: string;
}

export interface DeductionRuleTemplate {
  id: string;
  name: string;
  deductionType: DeductionType;
  calcMode: 'percentage' | 'fixed';
  value: number;
  direction: 'debit' | 'credit';
  autoApplyOnEvent: boolean;
  requiresApproval: boolean;
  description: string;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
}

export interface CommissionTransactionRecord {
  id: string;
  idempotencyKey: string;
  attributionId?: string;
  orderId: string;
  influencerId: string;
  campaignId?: string;
  ruleId?: string;
  ruleVersion?: number;
  rulePriorityMatched?: CommissionPriorityTier;
  transactionKind:
    | 'order_commission'
    | 'deduction'
    | 'reversal'
    | 'bonus'
    | 'manual_adjustment'
    | 'tds_withholding'
    | 'multi_level_override';
  deductionType?: DeductionType;
  grossOrderAmount: number;
  commissionableAmount: number;
  grossCommission: number;
  deductionAmount: number;
  netCommission: number;
  status: CommissionTxnStatus;
  calculationBreakdown: {
    ruleName?: string;
    commissionType?: string;
    priorityLabel?: string;
    itemBreakdown?: Array<{
      productId: string;
      category: string;
      lineTotal: number;
      matchedRuleId?: string;
      matchedPriority?: number;
      rateOrAmount: number;
      commission: number;
    }>;
    capApplied?: boolean;
  };
  reason: string;
  notes: string;
  createdBy: string;
  approvedBy?: string;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InfluencerWalletRecord {
  influencerId: string;
  pendingBalance: number;
  approvedBalance: number;
  availableBalance: number;
  lockedForPayout: number;
  totalGrossEarned: number;
  totalDeductions: number;
  totalBonuses: number;
  totalPaid: number;
  updatedAt: string;
}

export interface WalletLedgerEntry {
  id: string;
  idempotencyKey: string;
  influencerId: string;
  entryType:
    | 'commission_pending'
    | 'commission_approved'
    | 'commission_available'
    | 'commission_reversal'
    | 'deduction'
    | 'bonus'
    | 'payout_lock'
    | 'payout_paid'
    | 'payout_release_failed'
    | 'tds_deduction';
  direction: 'credit' | 'debit';
  amount: number;
  balanceBucket: 'pending' | 'approved' | 'available' | 'locked_for_payout' | 'paid';
  balanceAfter: number;
  relatedOrderId?: string;
  relatedCommissionId?: string;
  relatedPayoutId?: string;
  reason: string;
  notes: string;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  createdBy: string;
  createdAt: string;
}

export interface PayoutRequestRecord {
  id: string;
  requestNumber: string;
  idempotencyKey: string;
  influencerId: string;
  grossAmount: number;
  tdsDeducted: number;
  netPayable: number;
  payoutMethod: PayoutMethod;
  destinationSnapshot: {
    upiId?: string;
    bankName?: string;
    bankAccountMasked?: string;
    bankIfsc?: string;
    accountHolder?: string;
    otherDetails?: string;
  };
  status: PayoutRequestStatus;
  requiresAdminApproval: boolean;
  managerReviewedBy?: string;
  managerReviewedAt?: string;
  adminApprovedBy?: string;
  adminApprovedAt?: string;
  rejectionReason?: string;
  failureReason?: string;
  retryCount: number;
  payoutReference?: string;
  utrNumber?: string;
  receiptUrl?: string;
  requestedAt: string;
  paidAt?: string;
  updatedAt: string;
}

export interface PayoutTransactionRecord {
  id: string;
  payoutRequestId: string;
  influencerId: string;
  attemptNumber: number;
  amount: number;
  payoutMethod: PayoutMethod;
  payoutReference: string;
  utrNumber?: string;
  receiptUrl?: string;
  status: 'processing' | 'paid' | 'failed';
  failureReason?: string;
  processedBy: string;
  verifiedAt?: string;
  createdAt: string;
}

export interface FraudFlagRecord {
  id: string;
  flagType: FraudFlagType;
  severity: FraudFlagSeverity;
  influencerId: string;
  orderId?: string;
  linkId?: string;
  details: Record<string, unknown>;
  status: FraudFlagStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  resolutionNotes?: string;
  createdAt: string;
}

export interface InfluencerNotificationRecord {
  id: string;
  recipientUserId: string;
  influencerId?: string;
  eventType: string;
  title: string;
  message: string;
  channel: 'in_app' | 'email' | 'whatsapp';
  metadata?: Record<string, unknown>;
  isRead: boolean;
  createdAt: string;
}

export interface InfluencerAuditLogRecord {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  beforeState?: Record<string, unknown>;
  afterState?: Record<string, unknown>;
  detail: string;
  ipAddress?: string;
  integrityHash: string;
  createdAt: string;
}

export interface AffiliateDashboardKpis {
  totalLinkClicks: number;
  uniqueVisitors: number;
  totalOrders: number;
  confirmedOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  returnedOrders: number;
  conversionRate: number;
  totalSalesGenerated: number;
  grossCommission: number;
  totalDeductions: number;
  netEarnings: number;
  pendingCommission: number;
  approvedCommission: number;
  availableForWithdrawal: number;
  totalPaid: number;
  lockedForPayout: number;
}

export interface AffiliateChartSeries {
  dailyClicksVsOrders: Array<{ date: string; clicks: number; orders: number; revenue: number; commission: number }>;
  categorySales: Array<{ category: string; orders: number; revenue: number; commission: number }>;
  monthlyPayouts: Array<{ month: string; requested: number; paid: number; tds: number }>;
}

export interface LeaderboardEntry {
  influencerId: string;
  influencerCode: string;
  name: string;
  tierLevel: InfluencerTier;
  clicks: number;
  deliveredOrders: number;
  revenue: number;
  conversionRate: number;
  commissionEarned: number;
  topCategory: string;
  monthlyGrowthPct: number;
  badges: Array<'Rising Star' | 'Top Performer' | 'Sales Champion' | 'Conversion Expert' | 'Monthly Leader'>;
}

export type AffiliateReportType =
  | 'influencer_performance'
  | 'click_analytics'
  | 'order_attribution'
  | 'product_category_sales'
  | 'commission_statement'
  | 'deduction_statement'
  | 'payout_report'
  | 'campaign_roi'
  | 'manager_performance'
  | 'pending_liabilities';
