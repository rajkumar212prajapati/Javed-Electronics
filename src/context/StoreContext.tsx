import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  CustomerSelectedLocation,
  LocationServiceabilityResult,
  SavedFavoriteLocation,
  evaluateOutletsForLocation,
} from '../utils/locationServiceability';
import { getOrderItemReturnBlockInfo } from '../utils/warrantyPolicy';
import {
  fetchDynamicCategoriesFromSupabase,
  mergeSupabaseCategoriesWithExisting,
} from '../services/categoryCatalogService';
import {
  DEFAULT_SERVICE_CATEGORIES,
  DEFAULT_SERVICE_TERMS,
  INITIAL_SERVICE_LISTINGS,
  buildInitialServiceRequests,
  resolveEffectiveServiceStatus,
  resolveServiceCategoryCommission,
} from '../utils/serviceStoreUtils';
import {
  DEFAULT_SMART_SUGGESTION_RULES,
  DEFAULT_BUY_TOGETHER_COMBOS,
} from '../utils/smartSuggestionsUtils';
import {
  DEFAULT_RBAC_ROLES,
  computeAuditIntegrityHash,
  computeSecurityHealthReport,
  evaluateAccess,
} from '../utils/rbacEngine';
import {
  GUEST_USER_PROFILE,
  ORDER_ACCESS_DENIED_MESSAGE,
  canUserAccessOrder,
  clearOpaqueOrderTokens,
  clearSensitiveOrderCaches,
  filterOrdersForUser,
  getOrCreateOpaqueOrderToken,
  inspectOrderUrlAttempt,
  isActiveOrderStatus,
  isPastOrderStatus,
  resolveOpaqueOrderToken,
  sanitizeOrderUrlInBrowser,
} from '../utils/orderSecurity';
import {
  generateTemporaryOperationalPassword,
  hashAccountPassword,
  verifyAccountPassword,
} from '../utils/passwordHash';
import {
  checkOrRefreshDeviceSession,
  recordDeviceFailedLogin,
  recordDeviceLogout,
  registerDeviceLoginSession,
} from '../services/deviceService';
import { triggerWhatsAppAutomationEvent } from '../services/whatsappCrmService';
import {
  recordStorefrontAffiliateConversion,
  syncStorefrontAffiliateOrderStatus,
  trackStorefrontAffiliateFunnel,
} from '../services/affiliateService';
import {
  PermissionAction,
  RbacAuditEventType,
  RbacAuditLogEntry,
  RbacDecision,
  RbacDepartment,
  RbacModuleId,
  RbacResourceScope,
  RbacRoleDefinition,
  RbacSecurityHealthReport,
  RbacSubject,
  RolePermissionMatrix,
} from '../types/rbac';
import { PosStaffMember, PosStaffRole } from '../types/pos';
import {
  ActiveStoreMode,
  ServiceCategoryItem,
  ServiceListing,
  ServiceRequest,
  ServiceQuotationLineItem,
  ProductBundleComponent,
  SmartCategorySuggestionRule,
  BuyTogetherComboRule,
  Address,
  CartItem,
  CategoryItem,
  SubCategoryItem,
  CategoryCommissionStructure,
  Coupon,
  DeliveryType,
  FestiveCampaign,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PickupCounter,
  Product,
  ProductCategory,
  RiderFlowStep,
  Role,
  StockMovement,
  StoreSettings,
  UserProfile,
  UserAccount,
  MarketingPortalPermissions,
  CustomerSegment,
  CustomerSegmentRule,
  CUSTOMER_SEGMENT_CONFIGS,
  AccountStatus,
  AccountSanctionDuration,
  AccountSanction,
  Outlet,
  OutletStatus,
  StoreOrderAcceptanceConfig,
  OutletOwnershipRules,
  BusinessCategory,
  CategoryApprovalStatus,
  Participant,
  PayoutItem,
  PayoutStatus,
  FinancialLedgerEntry,
  StoreChargeSettings,
  StorePayoutRequest,
  StorePayoutOrderBreakdown,
  WeeklyPayoutDay,
  ItemPickupAssignment,
  ProductBarcodeRecord,
  StockTransfer,
  StockTransferStatus,
  FranchiseAgreement,
  BrandingSettings,
  BrandingHistoryEntry,
  BusinessRule,
  PlatformDocument,
  DocumentVerificationStatus,
  ProductReview,
  ReviewModerationStatus,
  TrustProfile,
  TrustAppeal,
  TrustSegment,
  ShopOutletPerformanceMetric,
  WhatsAppPaymentSubmission,
  WhatsAppReviewStatus,
  PaymentTransactionRecord,
  DynamicUpiQrSession,
  PaymentGatewayProvider,
  DeliveryPincodeZone,
  BulkDiscountRule,
  CancelItemRequest,
  ItemCancellationReason,
  StockMovementType,
  HomepageMasterSettings,
  HomepageSection,
  HomepageSectionType,
  ComboBundleItem,
  FestivalCampaignRecord,
  PaymentGatewayConfig,
  PaymentGatewayAuditLog,
  SellerListing,
  SopSlaMasterConfig,
  OrderLifecycleSlaConfig,
  SlaThresholdRange,
  StressMetricDefinition,
  CustomerTagSlaRule,
  SellerTagSlaRule,
  OutletSlaCompliance,
  ExpressShipmentDetails,
  DeliveryPartnerAccount,
  ExpressCarrierName,
  ORDER_STATUS_PROGRESSION_RANK,
  DispatchFulfillmentType,
  OrderStatusHistoryItem,
  RiderRemittanceSubmission,
  CarrierCodSettlement,
  ShiprocketSyncResult,
  OrderRtoDetails,
  ReferralProgramConfig,
  ReferralRecord,
  PromotionalPage,
  ChatbotAiSettings,
  ChatbotKnowledgeItem,
  CategoryReturnPolicy,
  ReturnExchangeRequest,
  ReturnPolicyType,
  ReturnRequestStatus,
  ReturnReasonCode,
  MahaSaleParticipation,
  MahaSaleStatus,
  MahaSaleSlot,
  PromotionType,
  PromotionSlot,
  StoreSlotProductBanner,
  JeAssuredSopConfig,
  JeAssuredHealthMetrics,
  StorePromotionRequest,
  CategoryListingFormat,
  JeCashTransaction,
  CocoWarehouse,
  WarehouseAisle,
  WarehouseRack,
  WarehouseBin,
  WmsStaffPicker,
  WmsPicklist,
  WmsPicklistItem,
  WmsPackingDetails,
  WmsInboundShipment,
  WmsPutawayTask,
  PicklistStatus,
  WmsPackerRequest,
  WmsPermissions,
  PackerLoginOtpSession,
  WarehouseHierarchyRequest,
  WmsTransactionLogEntry,
  HierarchyEntityType,
  HierarchyActionType,
  WarehouseZoneType,
  VelocityTier,
  CustomerExecutiveChatSession,
  CustomerExecutiveChatTopic,
  CustomerExecutiveChatMessage,
  AbandonedCartSnapshotItem,
  StoreNotification,
  StoreNotificationType,
  AbandonedCartTrackerState,
  StoreDiscountGuardrailConfig,
  StoreCatalogueCostOverride,
} from '../types';
import { generateAbandonedCartWhatsAppMessage } from '../utils/whatsapp';
import {
  FbaInboundRequest,
  FbaRequestLineItem,
} from '../types/supplyChain';
import { PackerFacilityType } from '../types/wms';
import {
  INITIAL_COCO_WAREHOUSES,
  INITIAL_WMS_AISLES,
  INITIAL_WMS_RACKS,
  INITIAL_WMS_BINS,
  INITIAL_WMS_STAFF,
  INITIAL_WMS_PICKLISTS,
  INITIAL_WMS_INBOUND_SHIPMENTS,
  INITIAL_WMS_PUTAWAY_TASKS,
  INITIAL_WMS_PACKER_REQUESTS,
  INITIAL_PACKER_LOGIN_OTPS,
  INITIAL_WMS_HIERARCHY_REQUESTS,
  INITIAL_WMS_TRANSACTION_LOGS,
  DEFAULT_WMS_SNAPSHOT,
} from '../data/wmsMockData';
import {
  INITIAL_CATEGORY_LISTING_FORMATS,
  resolveFormatForCategory,
  ensureEanFieldInFormat,
} from '../data/categoryFormatsData';
import {
  INITIAL_CATEGORY_RETURN_POLICIES,
  INITIAL_RETURN_EXCHANGE_REQUESTS,
} from '../data/returnPoliciesData';
import {
  INITIAL_MAHA_SALE_SLOTS,
  INITIAL_MAHA_SALE_PARTICIPATIONS,
  INITIAL_PROMOTION_TYPES,
  INITIAL_PROMOTION_SLOTS,
  INITIAL_STORE_SLOT_BANNERS,
  INITIAL_JE_ASSURED_SOP_CONFIG,
  INITIAL_STORE_PROMOTION_REQUESTS,
  computeProductJeAssuredHealth,
  getEligibilityTierFromScore,
} from '../data/mahaSaleData';
import { INITIAL_PROMOTIONAL_PAGES, isPromotionalPageCurrentlyActive } from '../utils/promotionalEngine';
import { INITIAL_CHATBOT_AI_SETTINGS, INITIAL_CHATBOT_KNOWLEDGE_BASE } from '../data/chatbotKnowledgeData';
import { syncShipmentStatus } from '../services/shiprocketService';
import { formatINR } from '../utils/currency';
import {
  safeLocalStorageSetItem,
  safeLocalStorageGetItem,
  safeLocalStorageRemoveItem,
  serializeCartSafely,
  rehydrateCartSafely,
} from '../utils/storage';
import { verifyAdminOtp } from '../utils/authenticator';
import { normalizeEanNumbers, getProductEans, matchesProductEan } from '../utils/ean';
import {
  DEFAULT_STORE_CHARGE_SETTINGS,
  isNoRiderCodModel,
  getOrderPayoutEligibility,
  isOrderRto,
  resolveCommissionPercent,
} from '../utils/settlementCalculator';
import {
  AGGREGATOR_SOCIAL_SECURITY_FUND_PCT,
  MAX_CLOSED_SYSTEM_PPI_WALLET_BALANCE_INR,
  MAX_PAYMENT_OF_WAGES_DEDUCTION_PCT,
  RIDER_TDS_NO_PAN_206AA_PCT,
  RIDER_TDS_WITH_PAN_PCT,
  appendStatutoryAuditLog,
  calculateMarketplaceStatutoryTaxDeductions,
  evaluateCashAndAmlCompliance,
  isValidBankAccount,
  isValidIndianPan,
  issueGstCreditNote,
  resolveSupplierStateFromSettings,
} from '../utils/statutoryCompliance';
import {
  calculateHaversineDistanceKm,
  estimateDeliveryMinutes,
  generateSuggestedRouteSteps,
  getGoogleMapsNavigationUrl,
  DEFAULT_STORE_COORDINATES,
  isLegacyOrInvalidCoord,
  sanitizeStoreCoordinates,
} from '../utils/geoUtils';
import {
  INITIAL_PAYMENT_GATEWAYS,
  INITIAL_GATEWAY_AUDIT_LOGS,
} from '../data/paymentGatewaysData';
import {
  INITIAL_SOP_SLA_CONFIG,
  INITIAL_OUTLET_COMPLIANCE_DATA,
  PRESET_CONFIGURATIONS,
} from '../data/mockSopSlaData';
import {
  INITIAL_DELIVERY_PARTNERS,
  INITIAL_RIDERS,
  InHouseRider,
  INITIAL_RIDER_REMITTANCES,
  INITIAL_CARRIER_SETTLEMENTS,
  RiderEarningStructure,
  RiderDeliverySlot,
  RiderPayoutRecord,
  INITIAL_RIDER_EARNING_STRUCTURE,
  INITIAL_RIDER_SLOTS,
  INITIAL_RIDER_PAYOUTS,
} from '../data/mockDeliveryPartners';
import {
  INITIAL_HOMEPAGE_SETTINGS,
  loadStoredHomepageSettings,
  saveStoredHomepageSettings,
  HOMEPAGE_LIKES_STORAGE_KEY,
} from '../data/homepageData';
import {
  fetchFestivalCampaigns,
  selectActiveFestivalCampaign,
  INITIAL_FESTIVAL_CAMPAIGNS,
} from '../services/festivalCampaignService';
import {
  FraudIncidentLog,
  FraudIncidentType,
  syncServerClock,
  getTrustedNowMs,
  normalizeUtr,
  isValidUtrFormat,
  findDuplicateUtrUsage,
  evaluateCodFraudRisk,
  normalizePhoneDigits,
  MAX_ACTIVE_SERVICE_REQUESTS_PER_CUSTOMER,
  MAX_SERVICE_WARRANTY_REOPENS,
  MAX_SINGLE_STOCK_ADJUSTMENT_UNITS,
  canActorManageOutlet,
  validateSellerPriceIntegrity,
} from '../utils/fraudGuards';
import {
  INITIAL_CATEGORIES,
  INITIAL_COUPONS,
  INITIAL_CAMPAIGNS,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_SETTINGS,
  INITIAL_STOCK_MOVEMENTS,
  INITIAL_USER,
  INITIAL_ACCOUNTS,
  INITIAL_DELIVERY_ZONES,
  INITIAL_BULK_DISCOUNT_RULES,
  INITIAL_REFERRAL_PROGRAM_CONFIG,
  INITIAL_REFERRAL_RECORDS,
  INITIAL_JE_CASH_TRANSACTIONS,
  INITIAL_PICKUP_COUNTERS,
} from '../data/mockData';
import { evaluateCartBulkDiscount, EvaluatedBulkDiscount } from '../utils/bulkDiscountEngine';
import {
  INITIAL_OWNERSHIP_MODELS,
  INITIAL_OUTLETS,
  INITIAL_BUSINESS_CATEGORIES,
  INITIAL_PARTICIPANTS,
  INITIAL_PAYOUT_ITEMS,
  INITIAL_LEDGER_ENTRIES,
  INITIAL_BARCODE_RECORDS,
  INITIAL_STOCK_TRANSFERS,
  INITIAL_FRANCHISE_AGREEMENTS,
} from '../data/multiOutletData';
import { getDefaultOrderAcceptanceConfig } from '../data/storeTypesData';
import {
  INITIAL_BRANDING_SETTINGS,
  INITIAL_BRANDING_HISTORY,
  INITIAL_BUSINESS_RULES,
  INITIAL_DOCUMENTS,
  INITIAL_VERIFIED_REVIEWS,
  INITIAL_TRUST_PROFILES,
  INITIAL_SHOP_PERFORMANCES,
  INITIAL_WHATSAPP_SUBMISSIONS,
} from '../data/marketplacePaymentsData';
import { buildOrderTrackingUrl, buildUpiPaymentUri, generateQrDataUrl } from '../utils/qrcode';
import { createDynamicUpiQrSession, RazorpayService, computeCartPriceChecksum } from '../services/paymentService';
import { calculateOrderGstBreakdown, getHsnForProduct, DetailedTaxCalculation } from '../utils/gstTaxEngine';
import { cleanCustomerName } from '../utils/cleaners';
import {
  MotherHub,
  B2BDealer,
  SupplyChainPO,
  SupplyChainPOType,
  SupplyChainPOStatus,
  SupplyChainPaymentStatus,
  SupplyChainPOItem,
  SupplyChainPackingDetails,
  SupplyChainDispatchDetails,
  SupplyChainGRNDetails,
  SupplyChainSettlementDetails,
  SupplyChainSettlementRecord,
  MotherHubPallet,
  MotherHubTot,
  MotherHubTotItem,
  MotherHubPicklist,
} from '../types/supplyChain';
import {
  INITIAL_MOTHER_HUBS,
  INITIAL_B2B_DEALERS,
  INITIAL_SUPPLY_CHAIN_POS,
  INITIAL_SUPPLY_CHAIN_SETTLEMENTS,
  INITIAL_MOTHER_HUB_PALLETS,
  INITIAL_MOTHER_HUB_TOTS,
  INITIAL_MOTHER_HUB_PICKLISTS,
} from '../data/supplyChainMockData';

interface StoreContextType {
  // Master data
  products: Product[];
  categories: CategoryItem[];
  cart: CartItem[];
  orders: Order[];
  authorizedOrders: Order[];
  activeCustomerOrders: Order[];
  pastCustomerOrders: Order[];
  canAccessOrder: (order: Order | null | undefined) => boolean;
  lookupOrderByIdSecure: (
    orderId: string
  ) => { ok: true; order: Order; accessToken: string } | { ok: false; error: string };
  postLoginRedirectTarget: string | null;
  setPostLoginRedirectTarget: (target: string | null) => void;
  orderSecurityNotice: string | null;
  setOrderSecurityNotice: (notice: string | null) => void;
  stockMovements: StockMovement[];
  campaigns: FestiveCampaign[];
  coupons: Coupon[];
  settings: StoreSettings;
  currentUser: UserProfile;
  currentRole: Role;
  setCurrentRole: (role: Role) => void;
  wishlist: string[];

  // Authentication & Staff Credential Management
  accounts: UserAccount[];
  isAuthenticated: boolean;
  loginUser: (
    identifier: string,
    password: string,
    otpCode?: string
  ) => {
    success: boolean;
    message: string;
    requires2FA?: boolean;
    account?: UserAccount;
    user?: UserProfile;
  };
  verifyAdminOtpAndLogin: (
    accountId: string,
    otpCode: string,
    activeSessionOtp?: string
  ) => { success: boolean; message: string; user?: UserProfile };
  loginCustomerByVerifiedPhone: (
    phone10: string,
    firebaseUid?: string
  ) => { success: boolean; message: string; user?: UserProfile };
  loginOperationalByVerifiedPhone: (
    phone10: string
  ) => { success: boolean; message: string; user?: UserProfile };
  completeOperationalServerLogin: (payload: {
    id: string;
    name: string;
    email?: string;
    phone?: string;
    role: string;
    additionalRoles?: string[];
    storeId?: string;
  }) => { success: boolean; message: string; role?: Role };
  registerCustomer: (data: { name: string; email: string; phone: string; isMobileOnWhatsapp?: boolean; whatsappNumber?: string; password: string; state?: string; district?: string; city?: string; pincode?: string; addressLine?: string }) => { success: boolean; message: string; user?: UserProfile };
  initiateCustomerSignupOtp: (data: { name: string; email: string; phone: string; isMobileOnWhatsapp?: boolean; whatsappNumber?: string; password: string; state?: string; district?: string; city?: string; pincode?: string; addressLine?: string }) => { success: boolean; message: string; otpCode?: string; resendSeconds?: number };
  resendCustomerSignupOtp: (email: string) => { success: boolean; message: string; otpCode?: string; resendSeconds?: number };
  verifyCustomerSignupOtp: (email: string, enteredOtp: string) => { success: boolean; message: string; user?: UserProfile };
  createStoreStaffAccount: (data: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role: Role;
    outletId?: string;
    outletName?: string;
    posCounterCode?: string;
    state?: string;
    district?: string;
    marketingPermissions?: MarketingPortalPermissions;
    staffDesignation?: 'growth_operator' | 'customer_executive' | 'campaign_manager';
    isActive?: boolean;
    department?: 'dispatch' | 'finance' | 'store' | 'catalogue' | 'marketing' | 'warehouse' | 'service';
    requireAdminApproval?: boolean;
  }) => { success: boolean; message: string; pendingApproval?: boolean };
  approveStaffAccountByAdmin: (accountId: string, note?: string) => { success: boolean; message: string };
  rejectStaffAccountByAdmin: (accountId: string, reason: string) => { success: boolean; message: string };
  updateStoreStaffAccount: (id: string, updates: Partial<UserAccount>) => { success: boolean; message: string };
  deleteStoreStaffAccount: (id: string) => { success: boolean; message: string };
  toggleMarketingStaffAccess: (staffId: string, enabled: boolean) => { success: boolean; message: string };
  updateMarketingStaffPermissions: (staffId: string, permissions: MarketingPortalPermissions) => { success: boolean; message: string };
  applyAccountSanction: (
    accountId: string,
    payload: {
      status: AccountStatus;
      reason: string;
      duration: AccountSanctionDuration;
      expiresAt?: string;
      reVerificationRequirements?: string[];
      notes?: string;
      appliedBy?: string;
    }
  ) => { success: boolean; message: string; account?: UserAccount };
  liftAccountSanction: (
    accountId: string,
    resolutionNote?: string
  ) => { success: boolean; message: string; account?: UserAccount };
  logoutUser: () => void;
  sessionRevocationNotice: string | null;
  dismissSessionRevocationNotice: () => void;

  // Multi-Outlet Management
  outlets: Outlet[];
  activeOutletId: string;
  setActiveOutletId: (id: string) => void;
  activeOutlet: Outlet | undefined;
  customerLocation: CustomerSelectedLocation | null;
  setCustomerLocation: (loc: CustomerSelectedLocation | null) => void;
  locationServiceability: LocationServiceabilityResult;
  savedLocations: SavedFavoriteLocation[];
  saveFavoriteLocation: (loc: Omit<SavedFavoriteLocation, 'id' | 'createdAt'>) => SavedFavoriteLocation;
  removeFavoriteLocation: (id: string) => void;
  createOutlet: (outlet: Omit<Outlet, 'id' | 'createdAt'>) => { success: boolean; message: string; outlet?: Outlet };
  updateOutlet: (outlet: Outlet) => { success: boolean; message: string };
  deleteOutlet: (id: string) => {
    success: boolean;
    message: string;
    openOrdersCount?: number;
    pendingPaymentsCount?: number;
  };
  toggleOutletStatus: (
    id: string,
    newStatus?: OutletStatus
  ) => {
    success: boolean;
    message: string;
    openOrdersCount?: number;
    pendingPaymentsCount?: number;
  };
  closeAllStoreOrdersAndPayments: (outletId: string) => {
    success: boolean;
    message: string;
    closedOrdersCount: number;
    settledPaymentsCount: number;
  };
  updateOutletOrderAcceptanceConfig: (id: string, config: StoreOrderAcceptanceConfig) => void;
  updateOutletMinHomeDeliveryOrderValue: (outletId: string, minOrderValue: number) => { success: boolean; message: string };

  // Ownership Models
  ownershipModels: OutletOwnershipRules[];
  updateOwnershipModel: (model: OutletOwnershipRules) => void;

  // Business Category Management & Approval
  businessCategories: BusinessCategory[];
  createBusinessCategory: (cat: Omit<BusinessCategory, 'id' | 'itemCount'>) => void;
  updateCategoryApprovalStatus: (id: string, status: CategoryApprovalStatus, note?: string) => void;
  addCategory: (data: {
    name: string;
    description?: string;
    iconName?: string;
    imageUrl?: string;
    defaultGstRate?: number;
    commissionStructure?: CategoryCommissionStructure;
    subCategories?: SubCategoryItem[];
  }) => { success: boolean; message: string; category?: CategoryItem };
  updateCategory: (
    categoryId: ProductCategory,
    updates: Partial<CategoryItem>
  ) => { success: boolean; message: string };
  deleteCategory: (categoryId: ProductCategory) => { success: boolean; message: string };
  addSubCategory: (
    parentCategoryId: ProductCategory,
    subCat: {
      name: string;
      description?: string;
      imageUrl?: string;
      iconName?: string;
      commissionPercent?: number;
    }
  ) => { success: boolean; message: string; subCategory?: SubCategoryItem };
  updateSubCategory: (
    parentCategoryId: ProductCategory,
    subCatId: string,
    updates: Partial<SubCategoryItem>
  ) => { success: boolean; message: string };
  deleteSubCategory: (
    parentCategoryId: ProductCategory,
    subCatId: string
  ) => { success: boolean; message: string };
  fullScreenCategory: ProductCategory | 'all' | null;
  setFullScreenCategory: (cat: ProductCategory | 'all' | null) => void;

  // Payout Management & Financial Subledger
  participants: Participant[];
  payoutItems: PayoutItem[];
  financialLedger: FinancialLedgerEntry[];
  createPayoutItem: (item: Omit<PayoutItem, 'id' | 'createdAt'>) => void;
  updatePayoutStatus: (payoutId: string, status: PayoutStatus, ref?: string, approvedBy?: string) => void;
  addLedgerEntry: (entry: Omit<FinancialLedgerEntry, 'id' | 'entryDate'>) => void;

  // Store Settlement, Commission/Charges Config & Delivery+7d Store Payouts
  storeChargeSettings: StoreChargeSettings;
  updateStoreChargeSettings: (updates: Partial<StoreChargeSettings>) => void;
  storePayoutRequests: StorePayoutRequest[];
  // 15-Day Transaction Retention & Daily Cancelled Auto-Purge
  transactionRetentionStats: {
    retentionDays: number;
    lastDailySweepDate: string;
    lastSweepAt: string;
    cancelledPurgedTotal: number;
    expiredBeyond15DaysPurgedTotal: number;
    lastRunCancelledPurged: number;
    lastRunExpiredPurged: number;
  };
  runTransactionRetentionSweep: (purgeAllCancelledNow?: boolean) => {
    cancelledPurged: number;
    expiredPurged: number;
    message: string;
  };
  raiseStorePayoutRequest: (payload: {
    outletId: string;
    orderIds: string[];
    rtoOrderIds?: string[];
    requestedBy?: string;
    payoutCycleLabel?: string;
  }) => { success: boolean; message: string; request?: StorePayoutRequest };
  releaseStorePayoutRequest: (
    requestId: string,
    payload: {
      commissionAmount: number;
      handlingCharges: number;
      platformCharges: number;
      rtoCharges: number;
      otherDeductions?: number;
      utrNumber: string;
      adminNotes?: string;
      releasedBy?: string;
    }
  ) => { success: boolean; message: string };
  rejectStorePayoutRequest: (requestId: string, reason: string, rejectedBy?: string) => { success: boolean; message: string };
  runWeeklyStorePayoutBatch: (targetOutletId?: string) => { success: boolean; message: string; createdCount: number };

  // Barcode / EAN / GTIN Management
  barcodeRecords: ProductBarcodeRecord[];
  registerBarcodeRecord: (record: Omit<ProductBarcodeRecord, 'id'>) => { success: boolean; message: string };
  verifyBarcodeLookup: (barcodeValue: string) => ProductBarcodeRecord | undefined;

  // Inter-Outlet Stock Transfers
  stockTransfers: StockTransfer[];
  requestStockTransfer: (payload: {
    sourceOutletId: string;
    destinationOutletId: string;
    productId: string;
    quantity: number;
    requestedBy: string;
    notes?: string;
  }) => void;
  processStockTransfer: (transferId: string, newStatus: StockTransferStatus, staffNote?: string) => void;

  // Franchise Agreements
  franchiseAgreements: FranchiseAgreement[];
  createAgreement: (agreement: Omit<FranchiseAgreement, 'id'>) => { success: boolean; message: string; agreement?: FranchiseAgreement };
  updateAgreement: (agreement: FranchiseAgreement) => { success: boolean; message: string };

  // Filter/Search states
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedCategory: ProductCategory | 'all';
  setSelectedCategory: (cat: ProductCategory | 'all') => void;
  selectedSubCategory: string | 'all';
  setSelectedSubCategory: (subCat: string | 'all') => void;
  selectedBrand: string | 'all';
  setSelectedBrand: (brand: string | 'all') => void;
  sortBy: 'featured' | 'price_low' | 'price_high' | 'rating' | 'discount';
  setSortBy: (sort: 'featured' | 'price_low' | 'price_high' | 'rating' | 'discount') => void;

  // Cart operations
  addToCart: (product: Product, quantity?: number, variant?: string) => { success: boolean; message: string };
  removeFromCart: (productId: string) => void;
  updateCartQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  appliedCoupon: Coupon | null;
  applyCoupon: (code: string) => { success: boolean; message: string };
  removeCoupon: () => void;

  // Cart financial calculations
  cartSubtotal: number;
  cartCouponDiscount: number;
  cartBulkDiscount: EvaluatedBulkDiscount;
  cartTotalDiscount: number;
  cartDeliveryFee: number;
  cartTaxAmount: number;
  cartGstCalculation: DetailedTaxCalculation;
  cartFinalTotal: number;
  isFreeDeliveryEligible: boolean;
  amountNeededForFreeDelivery: number;

  // Order lifecycle
  createOrder: (orderPayload: {
    customer: Order['customer'];
    deliveryType: DeliveryType;
    deliverySlot?: string;
    paymentMethod: PaymentMethod;
    isWhatsAppCheckout?: boolean;
    informHubForDispatch?: boolean;
    isPartialPrepaidCod?: boolean;
    partialPrepaidAmount?: number;
    codBalanceOnDelivery?: number;
    partialPrepaidMethod?: string;
    prepaidDiscount?: number;
    codExtraCharge?: number;
    paymentProof?: {
      screenshotUrl?: string;
      utrNumber?: string;
    };
    deferPaymentProof?: boolean;
    pickupCounterId?: string;
    pickupOutletId?: string;
    pickupDate?: string;
    pickupSlotLabel?: string;
    itemPickupLocations?: ItemPickupAssignment[];
  }) => Promise<Order>;
  updateOrderStatus: (orderId: string, status: OrderStatus, note?: string, updatedBy?: string) => void;
  verifyOrderPayment: (orderId: string, transactionId?: string) => void;
  assignDeliveryStaff: (orderId: string, staffId: string, staffName: string) => void;
  assignOrReassignPacker: (orderId: string, packerId: string, reason?: string) => { success: boolean; message: string };
  assignOrReassignRider: (orderId: string, riderId: string, reason?: string) => { success: boolean; message: string };
  completeDelivery: (
    orderId: string,
    proof: {
      collectedAmount?: number;
      paymentMethodCollected?: 'cash' | 'doorstep_upi_qr';
      paymentPodImageUrl?: string;
      note?: string;
      receiverName?: string;
      podImageUrl?: string;
      deliveryPinEntered?: string;
      verifiedOtp?: boolean;
      customerFeedback?: {
        rating: number;
        tags: string[];
        comment?: string;
        submittedAt: string;
      };
    }
  ) => void;
  submitDeliveryCustomerFeedback: (
    orderId: string,
    feedback: {
      rating: number;
      tags: string[];
      comment?: string;
      submittedAt?: string;
    }
  ) => void;
  reportDeliveryFailure: (orderId: string, reason: string) => void;
  requestOrderCancellation: (orderId: string, reason: string) => void;
  requestOrderReturn: (
    orderId: string,
    reason: string,
    details?: {
      issueType?: string;
      productId?: string;
      productName?: string;
      sku?: string;
      serialNumber?: string;
      unboxingVideoUrl?: string;
      unboxingVideoName?: string;
      proofImages?: string[];
      requestType?: 'refund' | 'replacement' | 'exchange';
    }
  ) => void;
  cancelOrderOrItems: (
    orderId: string,
    cancellations: CancelItemRequest[],
    options?: {
      cancelledBy?: string;
      generalNotes?: string;
      primaryReason?: ItemCancellationReason;
    }
  ) => { success: boolean; message: string; order?: Order };

  // WMS & Order Fulfillment Automation Engine
  pendingOrderConfirmation: { order: Order; step: 'payment' | 'order' } | null;
  setPendingOrderConfirmation: (val: { order: Order; step: 'payment' | 'order' } | null) => void;
  confirmOrderPayment: (orderId: string, utrOrTxnId?: string, note?: string) => { success: boolean; message: string };
  confirmOrderAcceptance: (orderId: string, preferredPackerId?: string) => { success: boolean; message: string };
  pendingExpressShipmentOrder: Order | null;
  setPendingExpressShipmentOrder: (order: Order | null) => void;
  pendingDispatchOrder: Order | null;
  setPendingDispatchOrder: (order: Order | null) => void;
  requestDeliveryApprovalWithoutOtp: (params: {
    orderId: string;
    riderId: string;
    riderName: string;
    riderPhone?: string;
    podImageUrl: string;
    note?: string;
    collectedAmount?: number;
    paymentMethodCollected?: 'cash' | 'doorstep_upi_qr';
  }) => { success: boolean; message: string };
  approveDeliveryWithoutOtp: (orderId: string, approvalNote?: string) => { success: boolean; message: string };
  rejectDeliveryWithoutOtp: (orderId: string, rejectionReason: string) => { success: boolean; message: string };
  createExpressShipmentAndAWB: (params: {
    orderId: string;
    carrier: ExpressCarrierName;
    awbNumber: string;
    trackingUrl: string;
    packageWeightKg: number;
  }) => { success: boolean; message: string };

  // High Order Volume Surge Protection (Storefront Throttling)
  pendingPackCount: number;
  isSurgeThrottleActive: boolean;
  surgeRemainingSeconds: number;
  triggerManualSurgePause: (durationMinutes?: number) => void;
  resumeSurgeOrders: () => void;
  onDutyPackers: WmsStaffPicker[];
  onDutyRiders: InHouseRider[];

  // Product & Inventory actions
  addProduct: (product: Omit<Product, 'id'>) => void;
  updateProduct: (product: Product) => void;
  deleteProduct: (productId: string) => { success: boolean; message: string };
  adjustStock: (productId: string, newOnHand: number, reason: string, staffName?: string) => void;
  submitProductForApproval: (
    productData: Omit<Product, 'id'>,
    submitterInfo?: { userId: string; userName: string; role: string; storeName?: string; submittedAt?: string }
  ) => { success: boolean; message: string; productId: string };
  approveProduct: (productId: string, feedback?: string) => { success: boolean; message: string };
  rejectProduct: (productId: string, feedback: string) => { success: boolean; message: string };
  mapSellerToExistingProduct: (
    productId: string,
    listing: Omit<SellerListing, 'id' | 'lastUpdated'>
  ) => { success: boolean; message: string };
  updateSellerListingPrice: (
    productId: string,
    sellerId: string,
    newPrice: number,
    newStock?: number
  ) => { success: boolean; message: string };
  findMatchingCatalogueProducts: (query: {
    title?: string;
    brand?: string;
    category?: string;
    barcode?: string;
  }) => Product[];

  // Campaigns & Promotions
  addCampaign: (campaign: Omit<FestiveCampaign, 'id'>) => void;
  toggleCampaignStatus: (campaignId: string) => void;
  addCoupon: (coupon: Omit<Coupon, 'id' | 'timesUsed'>) => void;
  toggleCouponStatus: (couponId: string) => void;
  updateCoupon: (couponId: string, updates: Partial<Coupon>) => { success: boolean; message: string };
  deleteCoupon: (couponId: string) => { success: boolean; message: string };

  // Referral Program Structure & Operations
  referralProgramConfig: ReferralProgramConfig;
  updateReferralProgramConfig: (updates: Partial<ReferralProgramConfig>, updatedBy?: string) => { success: boolean; message: string };
  referralRecords: ReferralRecord[];
  awardReferralBonus: (recordId: string, notes?: string) => { success: boolean; message: string };
  cancelReferralRecord: (recordId: string, reason?: string) => { success: boolean; message: string };
  adjustCustomerWalletBalance: (targetPhoneOrId: string, amountDiff: number, reason: string) => { success: boolean; message: string };

  // Customer Segmentation Engine (A to D Fraud Control)
  customerSegments: Record<string, { segment: CustomerSegment; reason?: string; updatedAt?: string; updatedBy?: string }>;
  getCustomerSegment: (phoneOrId?: string) => CustomerSegment;
  updateCustomerSegment: (phoneOrId: string, segment: CustomerSegment, reason?: string) => { success: boolean; message: string };

  // JE Cash (Store Wallet & Instant Payment)
  jeCashTransactions: JeCashTransaction[];
  refillJeCashBalance: (amount: number, paymentMethodName?: string, transactionNote?: string) => { success: boolean; message: string; transactionId: string; newBalance: number };
  deductJeCashBalance: (amount: number, orderId?: string, reason?: string) => { success: boolean; message: string; newBalance: number };

  // Promotional Landing Pages & Marketing Spaces
  promotionalPages: PromotionalPage[];
  activePromotionalPage: PromotionalPage | null;
  setActivePromotionalPage: (page: PromotionalPage | null) => void;
  addPromotionalPage: (page: Omit<PromotionalPage, 'id' | 'createdAt' | 'updatedAt'>) => { success: boolean; message: string; page?: PromotionalPage };
  updatePromotionalPage: (pageId: string, updates: Partial<PromotionalPage>) => { success: boolean; message: string };
  deletePromotionalPage: (pageId: string) => { success: boolean; message: string };
  togglePromotionalPageStatus: (pageId: string) => { success: boolean; message: string };
  openPromotionalPageBySlug: (slug: string) => boolean;

  // Chatbot AI & Knowledge Base Training
  chatbotAiSettings: ChatbotAiSettings;
  updateChatbotAiSettings: (updates: Partial<ChatbotAiSettings>) => { success: boolean; message: string };
  addKnowledgeItem: (item: Omit<ChatbotKnowledgeItem, 'id' | 'lastUpdated'>) => { success: boolean; message: string; item?: ChatbotKnowledgeItem };
  updateKnowledgeItem: (itemId: string, updates: Partial<ChatbotKnowledgeItem>) => { success: boolean; message: string };
  deleteKnowledgeItem: (itemId: string) => { success: boolean; message: string };
  toggleKnowledgeItemStatus: (itemId: string) => { success: boolean; message: string };
  resetKnowledgeBaseToDefaults: () => { success: boolean; message: string };

  // Settings
  updateSettings: (newSettings: Partial<StoreSettings>) => void;

  // User actions
  toggleWishlist: (productId: string) => void;
  addSavedAddress: (address: Omit<Address, 'id'>) => void;
  updateUserProfile: (updates: Partial<Pick<UserProfile, 'name' | 'phone' | 'email'>>) => { success: boolean; message: string };
  deleteSavedAddress: (addressId: string) => void;
  setDefaultAddress: (addressId: string) => void;
  redeemReferralCode: (code: string) => { success: boolean; message: string; bonusAdded?: number };

  // Active UI modal controls
  activeModal: string | null;
  setActiveModal: (modal: string | null) => void;
  isOperationalView: boolean;
  setIsOperationalView: (val: boolean) => void;
  isPartnerPortalOpen: boolean;
  setIsPartnerPortalOpen: (val: boolean) => void;
  authInitialMode: 'customer_login' | 'customer_register' | 'staff_login';
  setAuthInitialMode: (mode: 'customer_login' | 'customer_register' | 'staff_login') => void;
  selectedProductForDetail: Product | null;
  setSelectedProductForDetail: (p: Product | null) => void;
  selectedOrderForModal: Order | null;
  setSelectedOrderForModal: (o: Order | null) => void;
  qrModalData: { title: string; qrValue: string; subtitle?: string; qrImage?: string } | null;
  openQrModal: (data: { title: string; qrValue: string; subtitle?: string }) => void;
  closeQrModal: () => void;
  selectedPolicyType: string | null;
  openPolicyModal: (policyType: string) => void;

  // Serviceable PIN code & Delivery Zone Management
  deliveryZones: DeliveryPincodeZone[];
  addDeliveryZone: (zone: Omit<DeliveryPincodeZone, 'id' | 'createdAt' | 'updatedAt'>) => { success: boolean; message: string };
  updateDeliveryZone: (idOrZone: string | DeliveryPincodeZone, updates?: Partial<DeliveryPincodeZone>) => { success: boolean; message: string };
  deleteDeliveryZone: (id: string) => { success: boolean; message: string };
  toggleDeliveryZoneStatus: (id: string) => void;
  checkPincodeServiceable: (pincode: string, outletId?: string) => boolean;
  getZoneForPincode: (pincode: string, outletId?: string) => DeliveryPincodeZone | undefined;
  getDeliveryZoneForPincode: (pincode: string, outletId?: string) => DeliveryPincodeZone | undefined;

  // MODULE 1 & 2: Dynamic UPI QR & Payments
  activeUpiSession: DynamicUpiQrSession | null;
  setActiveUpiSession: (session: DynamicUpiQrSession | null) => void;
  createUpiCheckoutSession: (orderId: string, amount: number) => Promise<DynamicUpiQrSession>;
  attachUpiIntentToOrder: (
    orderId: string,
    meta: {
      upiIntentId: string;
      upiIntentToken?: string;
      upiTxnRef: string;
      merchantVpa: string;
      merchantName: string;
      expectedAmount: number;
      upiIntentExpiresAt: string;
      upiUri: string;
    }
  ) => void;
  submitOrderUpiUtr: (
    orderId: string,
    proof: {
      utrNumber: string;
      screenshotUrl?: string;
      upiAppSelected?: string;
    }
  ) => { success: boolean; message: string };
  approveUpiPayment: (
    orderId: string,
    notes?: string,
    adminName?: string,
    bankVerifiedAmount?: number
  ) => { success: boolean; message: string };
  rejectUpiPayment: (orderId: string, reason: string, adminName?: string) => { success: boolean; message: string };
  updateUpiSettings: (upiId: string, upiName?: string) => { success: boolean; message: string };
  updatePaymentChargeSettings: (config: {
    codExtraChargeEnabled: boolean;
    codExtraChargeType: 'fixed' | 'percentage';
    codExtraChargeValue: number;
    prepaidDiscountEnabled: boolean;
    prepaidDiscountType: 'percentage' | 'fixed';
    prepaidDiscountValue: number;
    prepaidMaxDiscountAmount?: number;
  }) => { success: boolean; message: string };
  paymentTransactions: PaymentTransactionRecord[];
  verifyPaymentTransaction: (orderId: string, provider: PaymentGatewayProvider, txnRef: string, payerDetails?: any) => void;
  initiateOrderRefund: (orderId: string, reason: string) => void;

  // MODULE 3: WhatsApp Manual Payment Review
  whatsAppPaymentSubmissions: WhatsAppPaymentSubmission[];
  submitWhatsAppPayment: (payload: Omit<WhatsAppPaymentSubmission, 'id' | 'createdAt' | 'reviewStatus'>) => void;
  reviewWhatsAppPayment: (submissionId: string, status: WhatsAppReviewStatus, reason?: string) => void;

  // MODULE 4: Branding Settings
  brandingSettings: BrandingSettings;
  brandingHistory: BrandingHistoryEntry[];
  updateBrandingSettings: (settings: Partial<BrandingSettings>, reason?: string) => void;
  rollbackBrandingSettings: (version: number) => void;

  // MODULE 5: Business Rules & Policies
  businessRules: BusinessRule[];
  updateBusinessRule: (rule: BusinessRule, reason: string) => void;
  createBusinessRule: (rule: Omit<BusinessRule, 'id' | 'lastUpdatedAt'>) => void;

  // MODULE 6: Document Centre
  platformDocuments: PlatformDocument[];
  uploadDocument: (doc: Omit<PlatformDocument, 'id' | 'uploadedAt' | 'status'>) => void;
  updateDocumentStatus: (docId: string, status: DocumentVerificationStatus, reason?: string) => void;

  // MODULE 7 & 8: Social Proof & Verified Reviews
  productReviews: ProductReview[];
  submitProductReview: (review: Omit<ProductReview, 'id' | 'createdAt' | 'moderationStatus' | 'helpfulVotes'>) => { success: boolean; message: string };
  moderateProductReview: (reviewId: string, status: ReviewModerationStatus, notes?: string) => void;
  voteReviewHelpful: (reviewId: string) => void;
  replyToReview: (reviewId: string, replyText: string) => void;
  getProductMetrics: (productId: string) => { totalCompletedOrders: number; averageRating: number; totalReviewsCount: number; popularityRank: number };

  // MODULE 9: User Trust Segmentation & Appeals
  trustProfiles: TrustProfile[];
  trustAppeals: TrustAppeal[];
  updateTrustProfile: (profile: TrustProfile, reason: string) => void;
  submitTrustAppeal: (appeal: Omit<TrustAppeal, 'id' | 'status' | 'createdAt'>) => void;
  resolveTrustAppeal: (appealId: string, resolution: 'approved_reinstated' | 'rejected', note: string, newSegment?: TrustSegment) => void;

  // MODULE 10: Shop & Outlet Performance
  shopPerformances: ShopOutletPerformanceMetric[];

  // Bulk Order Volume Discounts & Rules Engine
  bulkDiscountRules: BulkDiscountRule[];
  addBulkDiscountRule: (rule: Omit<BulkDiscountRule, 'id' | 'createdAt' | 'updatedAt' | 'timesApplied' | 'totalSavingsGranted'>) => { success: boolean; message: string };
  updateBulkDiscountRule: (rule: BulkDiscountRule) => { success: boolean; message: string };
  deleteBulkDiscountRule: (id: string) => { success: boolean; message: string };
  toggleBulkDiscountRuleStatus: (id: string) => void;
  resetBulkDiscountRules: () => void;

  // 100% Configurable Homepage Sections (Brand, Sale, Category, Price, Combo, Offer, Activity, Like, Festive)
  homepageSettings: HomepageMasterSettings;
  updateHomepageSettings: (updates: Partial<HomepageMasterSettings>) => void;
  updateHomepageSection: (sectionId: HomepageSectionType, updates: Partial<HomepageSection>) => void;
  reorderHomepageSection: (sectionId: HomepageSectionType, direction: 'up' | 'down') => void;
  resetHomepageSettings: () => void;
  productLikes: Record<string, number>;
  userLikedProducts: string[];
  toggleProductLike: (productId: string) => void;
  addComboToCart: (combo: ComboBundleItem) => { success: boolean; message: string };
  activeBudgetFilter: number | null;
  setActiveBudgetFilter: (price: number | null) => void;
  activeActivityFilter: string | null;
  setActiveActivityFilter: (activityId: string | null) => void;

  // Automated Festival Homepage Campaigns (Supabase with resilient local cache fallback)
  festivalCampaigns: FestivalCampaignRecord[];
  activeFestivalCampaign: FestivalCampaignRecord | null;
  previewFestivalCampaign: FestivalCampaignRecord | null;
  setPreviewFestivalCampaign: (camp: FestivalCampaignRecord | null) => void;
  refreshFestivalCampaigns: () => Promise<void>;

  // Multiple Payment Gateways Management (Activate / Deactivate / Configure)
  paymentGateways: PaymentGatewayConfig[];
  activePaymentGateways: PaymentGatewayConfig[];
  paymentGatewayAuditLogs: PaymentGatewayAuditLog[];
  togglePaymentGatewayStatus: (id: string) => { success: boolean; message: string; gateway?: PaymentGatewayConfig };
  updatePaymentGateway: (id: string, updates: Partial<PaymentGatewayConfig>) => { success: boolean; message: string };
  resetPaymentGateways: () => void;

  // SOP & SLA Operational Metrics & Operations Matrix
  sopSlaConfig: SopSlaMasterConfig;
  outletCompliance: OutletSlaCompliance[];
  updateLifecycleSla: (metricKey: keyof OrderLifecycleSlaConfig, updates: Partial<SlaThresholdRange>) => { success: boolean; message: string };
  updateStressMetricThreshold: (metricId: string, updates: Partial<StressMetricDefinition>) => { success: boolean; message: string };
  applySlaPreset: (presetKey: string) => { success: boolean; message: string };
  addOrUpdateCustomerTag: (tag: CustomerTagSlaRule) => { success: boolean; message: string };
  deleteCustomerTag: (tagId: string) => { success: boolean; message: string };
  addOrUpdateSellerTag: (tag: SellerTagSlaRule) => { success: boolean; message: string };
  deleteSellerTag: (tagId: string) => { success: boolean; message: string };
  resetSopSlaToDefault: () => { success: boolean; message: string };

  // Express Delivery, Shiprocket & Rider Management
  deliveryPartners: DeliveryPartnerAccount[];
  ridersList: InHouseRider[];
  riderRemittances: RiderRemittanceSubmission[];
  carrierSettlements: CarrierCodSettlement[];
  assignOrderDelivery: (orderId: string, dispatchDetails: ExpressShipmentDetails) => { success: boolean; message: string };
  syncShiprocketOrderStatus: (orderId: string, customAwb?: string) => Promise<{ success: boolean; message: string; syncResult?: ShiprocketSyncResult }>;
  recordCodCollection: (
    orderId: string,
    collectedAmount: number,
    method: 'cash' | 'doorstep_upi_qr',
    collectorName: string,
    notes?: string
  ) => { success: boolean; message: string };
  submitRiderCashRemittance: (payload: {
    riderId: string;
    amount: number;
    submissionMethod: 'cash_deposit' | 'upi_qr';
    outletId: string;
    orderIds?: string[];
    qrDataUrl?: string;
    customCode?: string;
    upiUtrRef?: string;
    notes?: string;
  }) => { success: boolean; message: string; remittance?: RiderRemittanceSubmission };
  approveRiderCashRemittance: (
    remittanceIdOrCode: string,
    approvedBy: string,
    notes?: string
  ) => { success: boolean; message: string; remittance?: RiderRemittanceSubmission };
  rejectRiderCashRemittance: (
    remittanceId: string,
    reason: string,
    rejectedBy: string
  ) => { success: boolean; message: string };
  acknowledgeFinanceRemittancePopup: (remittanceId: string) => void;
  recordCarrierCodSettlement: (payload: {
    carrier: ExpressCarrierName;
    bankUtrNumber: string;
    settlementDate: string;
    grossCodCollected: number;
    carrierDeductions: number;
    netAmountCredited: number;
    orderIds: string[];
    awbNumbers: string[];
    settledBy: string;
    reconciliationNotes?: string;
  }) => { success: boolean; message: string };
  updateDeliveryPartnerConfig: (partnerId: string, updates: Partial<DeliveryPartnerAccount>) => { success: boolean; message: string };
  addInHouseRider: (rider: InHouseRider) => { success: boolean; message: string };
  onboardNewRider: (riderData: {
    name: string;
    phone: string;
    email?: string;
    password?: string;
    vehicleNo: string;
    outletId: string;
    outletName: string;
    state?: string;
    district?: string;
    aadharNumber: string;
    panNumber: string;
    bankAccountNo: string;
    ifscCode: string;
    selfieUrl?: string;
  }) => { success: boolean; message: string; rider?: InHouseRider };
  transferRiderStore: (riderId: string, targetOutletId: string, targetOutletName: string) => { success: boolean; message: string };
  requestRiderStoreTransfer: (riderId: string, targetOutletId: string, targetOutletName: string, reason: string) => { success: boolean; message: string };
  approveRiderStoreTransfer: (riderId: string) => { success: boolean; message: string };
  rejectRiderStoreTransfer: (riderId: string, reviewNotes?: string) => { success: boolean; message: string };
  toggleRiderOnlineStatus: (riderId: string, isOnline: boolean) => void;
  autoAssignOrdersToRiders: () => { success: boolean; message: string; count: number };
  requestOrderRto: (orderId: string, rtoPayload: OrderRtoDetails) => { success: boolean; message: string };
  reviewOrderRto: (orderId: string, decision: 'approved' | 'rejected', reviewNotes?: string) => { success: boolean; message: string };

  // Rider Earning Structure, Slot Management & Payout Module
  riderEarningStructure: RiderEarningStructure;
  updateRiderEarningStructure: (updates: Partial<RiderEarningStructure>, updatedBy?: string) => { success: boolean; message: string };
  recalculateAllRidersEarningsFromStructure: () => { success: boolean; message: string };
  updateIndividualRiderEarnings: (
    riderId: string,
    earningsUpdate: {
      slotEarnings: number;
      orderEarnings: number;
      distanceEarnings: number;
      incentiveEarnings: number;
      surgeEarnings: number;
      milestoneEarnings: number;
    }
  ) => { success: boolean; message: string };

  riderSlots: RiderDeliverySlot[];
  createRiderSlot: (slotData: Omit<RiderDeliverySlot, 'id' | 'createdAt' | 'enrolledRiderIds'> & { enrolledRiderIds?: string[] }) => { success: boolean; message: string; slot?: RiderDeliverySlot };
  updateRiderSlot: (slotId: string, updates: Partial<RiderDeliverySlot>) => { success: boolean; message: string };
  deleteRiderSlot: (slotId: string) => { success: boolean; message: string };
  toggleRiderSlotEnrollment: (slotId: string, riderId: string) => { success: boolean; message: string; enrolled: boolean };

  riderPayouts: RiderPayoutRecord[];
  createRiderPayout: (payload: {
    riderId: string;
    periodLabel: string;
    paymentMethod: 'IMPS' | 'NEFT' | 'UPI_INSTANT';
    codDeductionsOrPenalties?: number;
    notes?: string;
    utrReference?: string;
    markPaidImmediately?: boolean;
  }) => { success: boolean; message: string; payout?: RiderPayoutRecord };
  createBatchRiderPayouts: (periodLabel: string, paymentMethod: 'IMPS' | 'NEFT' | 'UPI_INSTANT') => { success: boolean; message: string; count: number };
  processRiderPayoutStatus: (
    payoutId: string,
    status: 'pending_approval' | 'processing' | 'paid' | 'on_hold',
    utrReference?: string,
    approvedBy?: string,
    notes?: string
  ) => { success: boolean; message: string };

  // Return, Refund & Replacement Structure as per Category
  categoryReturnPolicies: CategoryReturnPolicy[];
  returnExchangeRequests: ReturnExchangeRequest[];
  updateCategoryReturnPolicy: (categoryId: ProductCategory, updates: Partial<CategoryReturnPolicy>) => { success: boolean; message: string };
  resetCategoryReturnPolicies: () => { success: boolean; message: string };
  getCategoryReturnPolicy: (categoryId: ProductCategory) => CategoryReturnPolicy;
  submitReturnExchangeRequest: (reqData: {
    orderId: string;
    invoiceNumber: string;
    outletId?: string;
    outletName?: string;
    customerId?: string;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    productId: string;
    productName: string;
    productSku: string;
    productImage: string;
    categoryId: ProductCategory;
    categoryName: string;
    quantity: number;
    itemUnitPrice: number;
    itemTotal: number;
    requestType: 'refund' | 'replacement' | 'exchange';
    reason: ReturnReasonCode;
    reasonDescription: string;
    conditionChecklistConfirmed: boolean;
    customerConditionNotes?: string;
    serialNumber?: string;
    unboxingVideoUrl?: string;
    unboxingVideoName?: string;
    evidenceImages?: string[];
    exchangeOptions?: {
      requestedSize?: string;
      requestedColor?: string;
      notes?: string;
    };
    refundMethod: 'original_payment' | 'wallet_credits' | 'bank_transfer_upi';
    refundAmount: number;
    walletBonusAmount?: number;
    bankUpiDetails?: {
      upiId?: string;
      accountNumber?: string;
      ifscCode?: string;
      accountHolderName?: string;
    };
    deliveredAt: string;
    pickupAddress: string;
    pickupSlot?: string;
  }) => { success: boolean; message: string; request?: ReturnExchangeRequest };
  updateReturnRequestStatus: (
    requestId: string,
    status: ReturnRequestStatus,
    note?: string,
    staffName?: string,
    assignedRider?: { id: string; name: string }
  ) => { success: boolean; message: string };
  processReturnRefund: (
    requestId: string,
    refundMethod: 'original_payment' | 'wallet_credits' | 'bank_transfer_upi',
    transactionId?: string,
    approverName?: string
  ) => { success: boolean; message: string };
  dispatchReturnReplacement: (
    requestId: string,
    replacementOrderId?: string,
    approverName?: string
  ) => { success: boolean; message: string };

  // Maha Sale Slots & Restructured Participation Module
  mahaSaleSlots: MahaSaleSlot[];
  createMahaSaleSlot: (
    slotData: Omit<MahaSaleSlot, 'id' | 'createdAt' | 'createdBy' | 'participatingStoreCount' | 'participatingProductCount'>
  ) => { success: boolean; message: string; slot?: MahaSaleSlot };
  updateMahaSaleSlot: (slotId: string, updates: Partial<MahaSaleSlot>) => { success: boolean; message: string };
  deleteMahaSaleSlot: (slotId: string) => { success: boolean; message: string };
  participateInMahaSaleSlot: (data: {
    slotId: string;
    storeId?: string;
    storeName?: string;
    items: Array<{
      productId: string;
      discountType: 'percentage' | 'fixed_value';
      discountValue: number;
    }>;
    storeNotes?: string;
  }) => { success: boolean; message: string; count: number };

  // Promotion Types & Slots Architecture (Admin manages types & slots; Store participates with product + banner)
  promotionTypes: PromotionType[];
  createPromotionType: (data: Omit<PromotionType, 'id' | 'createdAt'>) => { success: boolean; message: string; type?: PromotionType };
  updatePromotionType: (id: string, updates: Partial<PromotionType>) => { success: boolean; message: string };
  deletePromotionType: (id: string) => { success: boolean; message: string };

  promotionSlots: PromotionSlot[];
  createPromotionSlot: (data: Omit<PromotionSlot, 'id' | 'createdAt' | 'createdBy' | 'participatingProductsCount'>) => { success: boolean; message: string; slot?: PromotionSlot };
  updatePromotionSlot: (id: string, updates: Partial<PromotionSlot>) => { success: boolean; message: string };
  deletePromotionSlot: (id: string) => { success: boolean; message: string };

  storeSlotProductBanners: StoreSlotProductBanner[];
  addStoreSlotBanner: (data: Omit<StoreSlotProductBanner, 'id' | 'createdAt' | 'updatedAt' | 'isActive'>) => { success: boolean; message: string; banner?: StoreSlotProductBanner };
  updateStoreSlotBanner: (id: string, updates: Partial<StoreSlotProductBanner>) => { success: boolean; message: string };
  deleteStoreSlotBanner: (id: string) => { success: boolean; message: string };

  // Maha Sale Participation & Live Flash Deals Module
  mahaSaleParticipations: MahaSaleParticipation[];
  requestMahaSaleParticipation: (data: {
    productId: string;
    requestedDiscountPct: number;
    requestedDurationHours: number;
    storeNotes?: string;
    storeId?: string;
  }) => { success: boolean; message: string; participation?: MahaSaleParticipation };
  adminSuggestMahaSaleDiscount: (
    participationId: string,
    suggestion: {
      adminSuggestedDiscountPct: number;
      adminSuggestedDurationHours: number;
      adminNotes?: string;
      reviewedBy?: string;
    }
  ) => { success: boolean; message: string };
  adminApproveMahaSaleDirectly: (
    participationId: string,
    adminNotes?: string
  ) => { success: boolean; message: string };
  adminRejectMahaSale: (participationId: string, reason: string) => { success: boolean; message: string };
  storeAcceptMahaSaleAndGoLive: (participationId: string) => { success: boolean; message: string };
  storeDeclineAdminSuggestion: (participationId: string, reason?: string) => { success: boolean; message: string };
  endMahaSaleEarly: (participationId: string) => { success: boolean; message: string };
  checkAndExpireMahaSales: () => { expiredCount: number };

  // JE Assured Badge 4-Pillar SOP Health & Store Promotion Landing Page Requests
  jeAssuredSopConfig: JeAssuredSopConfig;
  updateJeAssuredSopConfig: (updates: Partial<JeAssuredSopConfig>) => { success: boolean; message: string };
  getProductJeAssuredHealth: (product: Product) => JeAssuredHealthMetrics;
  requestJeAssuredReviewForProduct: (
    productId: string,
    storeNotes?: string
  ) => { success: boolean; message: string };
  adminReviewJeAssuredProduct: (
    productId: string,
    payload: {
      catalogueHealth: number;
      inventoryHealth: number;
      orderHealth: number;
      feedbackReviewHealth: number;
      goLiveWithBadge?: boolean;
      adminNotes?: string;
    }
  ) => { success: boolean; message: string };
  toggleProductJeAssuredLive: (
    productId: string,
    makeLive: boolean
  ) => { success: boolean; message: string };
  storePromotionRequests: StorePromotionRequest[];
  submitStorePromotionRequest: (payload: {
    productId: string;
    salePrice: number;
    startTime: string;
    endTime: string;
    bannerImages?: string[];
    campaignHeadline?: string;
    targetPlacement?: 'top' | 'middle' | 'bottom';
    requestJeAssuredBadge?: boolean;
    storeNotes?: string;
  }) => { success: boolean; message: string; request?: StorePromotionRequest };
  reviewStorePromotionRequest: (
    requestId: string,
    payload: {
      decision: 'approved_live' | 'rejected';
      bannerImages?: string[];
      salePrice?: number;
      startTime?: string;
      endTime?: string;
      approveJeAssuredBadge?: boolean;
      adminNotes?: string;
    }
  ) => { success: boolean; message: string };

  // Category-Based Product Listing Formats (Admin Create / Edit / Delete + Store Use)
  categoryFormats: CategoryListingFormat[];
  getFormatForCategory: (categoryId: ProductCategory, subCategoryId?: string) => CategoryListingFormat;
  createCategoryFormat: (
    formatData: Omit<CategoryListingFormat, 'id' | 'updatedAt'>
  ) => { success: boolean; message: string; format?: CategoryListingFormat };
  updateCategoryFormat: (
    formatId: string,
    updates: Partial<CategoryListingFormat>
  ) => { success: boolean; message: string };
  deleteCategoryFormat: (formatId: string) => { success: boolean; message: string };

  // COCO Store Warehouse Management System (WMS)
  wmsWarehouses: CocoWarehouse[];
  wmsAisles: WarehouseAisle[];
  wmsRacks: WarehouseRack[];
  wmsBins: WarehouseBin[];
  wmsStaff: WmsStaffPicker[];
  wmsPackerRequests: WmsPackerRequest[];
  wmsPicklists: WmsPicklist[];
  wmsInboundShipments: WmsInboundShipment[];
  wmsPutawayTasks: WmsPutawayTask[];
  activeWmsWarehouseId: string;
  setActiveWmsWarehouseId: (warehouseId: string) => void;
  routeOrderToWms: (order: Order, preferredWarehouseId?: string) => WmsPicklist;
  assignPicklist: (picklistId: string, pickerId: string) => { success: boolean; message: string };
  scanVerifyPicklistItem: (picklistId: string, itemId: string, scannedBarcode: string) => { success: boolean; message: string; allVerified: boolean };
  updatePicklistItemQuantity: (picklistId: string, itemId: string, quantity: number) => { success: boolean; allVerified: boolean };
  skipPicklistItem: (picklistId: string, itemId: string) => { success: boolean };
  markPicklistPacked: (picklistId: string, packingDetails: WmsPackingDetails) => { success: boolean; message: string };
  suggestPutawayBin: (productId: string, quantity: number, category: ProductCategory) => { suggestedBin: WarehouseBin; reason: string } | null;
  confirmPutaway: (taskId: string, targetBinId: string, scannedBinBarcode?: string) => { success: boolean; message: string };
  receiveInboundItem: (shipmentId: string, productId: string, receivedQty: number, qcPassedQty: number) => { success: boolean; message: string };
  assignPutawayTask: (taskId: string, staffId: string) => { success: boolean; message: string };
  assignInboundShipment: (shipmentId: string, staffId: string) => { success: boolean; message: string };
  assignSupplyChainPoOperator: (poId: string, staffId: string) => { success: boolean; message: string };
  requestPackerCreation: (params: {
    packerName: string;
    mobileNumber: string;
    aadharFrontUrl: string;
    aadharBackUrl: string;
    panCardUrl: string;
    aadharNumber?: string;
    panNumber?: string;
    passportUrl?: string;
    storeGeneratedOtp?: string;
    facilityType?: PackerFacilityType;
    motherHubId?: string;
    motherHubName?: string;
    storeId?: string;
    storeName?: string;
    warehouseId?: string;
    warehouseName?: string;
    requestedBy?: string;
  }) => { success: boolean; message: string; request?: WmsPackerRequest };
  createMotherHubPacker: (params: {
    packerName: string;
    mobileNumber: string;
    aadharNumber: string;
    panNumber: string;
    aadharFrontUrl?: string;
    aadharBackUrl?: string;
    panCardUrl?: string;
    motherHubId?: string;
    permissions?: WmsPermissions;
  }) => { success: boolean; message: string; staff?: WmsStaffPicker; initialOtp?: string };
  approvePackerRequest: (
    requestId: string,
    permissions: WmsPermissions,
    reviewerName?: string
  ) => { success: boolean; message: string };
  rejectPackerRequest: (
    requestId: string,
    rejectionReason: string,
    reviewerName?: string
  ) => { success: boolean; message: string };
  updatePackerPermissions: (
    staffId: string,
    permissions: WmsPermissions
  ) => { success: boolean; message: string };
  updateStaffShiftStatus: (
    staffId: string,
    shiftStatus: 'online' | 'offline'
  ) => { success: boolean; message: string };
  adjustBinStock: (
    binId: string,
    productId: string,
    newQuantity: number,
    reason: string,
    operatorName: string
  ) => { success: boolean; message: string };
  addSkuToBinDuringAudit: (params: {
    binId: string;
    productId: string;
    quantityToAdd: number;
    mrp?: number;
    expiryDate?: string;
    operatorName: string;
    reason?: string;
  }) => { success: boolean; message: string };
  moveSkuBetweenBins: (params: {
    sourceBinId: string;
    targetBinId: string;
    productId: string;
    quantity: number;
    operatorName: string;
    reason?: string;
  }) => { success: boolean; message: string };
  markSkuAsDeq: (params: {
    sourceBinId: string;
    productId: string;
    quantity: number;
    deqReason: string;
    operatorName: string;
    notes?: string;
  }) => { success: boolean; message: string; badBinCode: string };
  packerLoginOtps: PackerLoginOtpSession[];
  generatePackerLoginOtp: (mobileNumber: string) => {
    success: boolean;
    message: string;
    otp?: string;
    session?: PackerLoginOtpSession;
  };
  verifyPackerLoginOtp: (
    mobileNumber: string,
    enteredOtp: string
  ) => { success: boolean; message: string; staff?: WmsStaffPicker };
  wmsHierarchyRequests: WarehouseHierarchyRequest[];
  wmsTransactionLogs: WmsTransactionLogEntry[];
  requestWarehouseHierarchyChange: (params: {
    entityType: HierarchyEntityType;
    action: HierarchyActionType;
    targetId?: string;
    targetName: string;
    requestedByRole: 'store' | 'admin';
    requestedByName: string;
    storeId?: string;
    storeName?: string;
    warehouseId?: string;
    warehouseName?: string;
    details: Record<string, any>;
    reason?: string;
  }) => { success: boolean; message: string; autoApproved: boolean; request?: WarehouseHierarchyRequest };
  reviewWarehouseHierarchyRequest: (
    requestId: string,
    decision: 'approved' | 'rejected',
    reviewerName?: string,
    rejectionReason?: string
  ) => { success: boolean; message: string };
  addWmsTransactionLogEntry: (entry: Omit<WmsTransactionLogEntry, 'id' | 'timestamp'>) => void;
  toggleWarehouseBinStatus: (
    binId: string,
    operatorName?: string
  ) => { success: boolean; message: string; status: 'active' | 'inactive' };
  bulkImportWarehouseBins: (params: {
    warehouseId?: string;
    warehouseName?: string;
    requestedByName?: string;
    rows: Array<{
      binCode: string;
      aisleCode?: string;
      rackCode?: string;
      shelfLevel?: number;
      zone?: WarehouseZoneType;
      velocityTier?: VelocityTier;
      maxCapacityUnits?: number;
      allowedCategories?: ProductCategory[];
      status?: 'active' | 'inactive';
    }>;
  }) => {
    success: boolean;
    message: string;
    createdCount: number;
    updatedCount: number;
    skippedCount: number;
  };
  restoreWmsAndStoreToDefault: () => { success: boolean; message: string };

  // Mother Hub & B2B Supply Chain Suite
  motherHubs: MotherHub[];
  b2bDealers: B2BDealer[];
  supplyChainPOs: SupplyChainPO[];
  supplyChainSettlements: SupplyChainSettlementRecord[];
  createSupplyChainPO: (poData: {
    poType: SupplyChainPOType;
    sourceId: string;
    sourceName: string;
    sourceType: 'mother_hub' | 'b2b_dealer';
    destinationType: 'store' | 'warehouse';
    destinationId: string;
    destinationName: string;
    destinationAddress?: string;
    items: {
      productId: string;
      sku: string;
      barcode: string;
      productName: string;
      category: ProductCategory;
      orderedQuantity: number;
      unitCost: number;
      gstRate: number;
    }[];
    requiredDate: string;
    priority: 'standard' | 'urgent' | 'bulk';
    notes?: string;
    createdBy?: string;
  }) => { success: boolean; message: string; po?: SupplyChainPO };
  updateSupplyChainPO: (id: string, updates: Partial<SupplyChainPO>) => { success: boolean; message: string };
  acceptSupplyChainPO: (id: string, acceptedBy?: string) => { success: boolean; message: string };
  packSupplyChainPO: (id: string, packingDetails: SupplyChainPackingDetails) => { success: boolean; message: string };
  dispatchSupplyChainPO: (id: string, dispatchDetails: SupplyChainDispatchDetails) => { success: boolean; message: string };
  receiveSupplyChainPO: (
    id: string,
    grnDetails: SupplyChainGRNDetails,
    targetBinCode?: string
  ) => { success: boolean; message: string; grnNumber?: string };
  settleSupplyChainPO: (
    id: string,
    settlementData: {
      paymentMode: SupplyChainSettlementDetails['paymentMode'];
      transactionRef: string;
      payerAccount: string;
      paidAmount: number;
      settledBy: string;
      notes?: string;
    }
  ) => { success: boolean; message: string; voucherNumber?: string; settlementRecord?: SupplyChainSettlementRecord };
  cancelSupplyChainPO: (id: string, reason?: string) => { success: boolean; message: string };
  createMotherHub: (hub: Omit<MotherHub, 'id'>) => { success: boolean; message: string; hub?: MotherHub };
  updateMotherHub: (hub: MotherHub) => { success: boolean; message: string };
  deleteMotherHub: (id: string) => { success: boolean; message: string };
  bulkDeleteMotherHubs: (ids: string[]) => { success: boolean; message: string };
  createB2BDealer: (dealer: Omit<B2BDealer, 'id'>) => { success: boolean; message: string; dealer?: B2BDealer };
  updateB2BDealer: (dealer: B2BDealer) => { success: boolean; message: string };
  deleteB2BDealer: (id: string) => { success: boolean; message: string };
  bulkDeleteB2BDealers: (ids: string[]) => { success: boolean; message: string };

  // Mother Hub Tot ID, Picklist, Store Receiving & Putaway Workflow
  motherHubTots: MotherHubTot[];
  motherHubPicklists: MotherHubPicklist[];
  createMotherHubTot: (params: {
    poId: string;
    totCode?: string;
    items?: { productId: string; orderedQty: number }[];
    createdBy?: string;
  }) => { success: boolean; message: string; tot?: MotherHubTot };
  deleteMotherHubTot: (totId: string) => { success: boolean; message: string };
  createMotherHubPicklistFromPO: (
    poId: string,
    createdBy?: string
  ) => { success: boolean; message: string; picklist?: MotherHubPicklist };
  assignMotherHubPicklistToPacker: (
    picklistId: string,
    packerId: string
  ) => { success: boolean; message: string };
  startMotherHubTotPicking: (
    totCodeOrId: string,
    packerId: string
  ) => { success: boolean; message: string; tot?: MotherHubTot };
  scanPickMotherHubTotSku: (
    totId: string,
    skuOrBarcode: string,
    qty?: number,
    packerId?: string
  ) => { success: boolean; message: string; allPicked?: boolean };
  markMotherHubTotPacked: (
    totId: string,
    packerId: string
  ) => { success: boolean; message: string };
  dispatchMotherHubTotToStore: (
    totId: string,
    dispatchedBy?: string
  ) => { success: boolean; message: string; grnId?: string };
  startStoreReceivingByTot: (
    totCodeOrId: string,
    storePackerId: string
  ) => { success: boolean; message: string; tot?: MotherHubTot };
  completeStoreReceivingByTot: (
    totId: string,
    storePackerId: string
  ) => { success: boolean; message: string };
  startStorePutawayByTot: (
    totCodeOrId: string,
    storePackerId: string
  ) => { success: boolean; message: string; tot?: MotherHubTot };
  submitStoreTotSkuPutaway: (params: {
    totId: string;
    itemId: string;
    scannedBinCode: string;
    putawayQty: number;
    damagedQty?: number;
    damageReason?: string;
    shortQty?: number;
    shortReason?: string;
    storePackerId: string;
  }) => { success: boolean; message: string };
  completeStoreTotPutaway: (
    totId: string,
    storePackerId: string
  ) => { success: boolean; message: string };

  // Pallet & Racking Capacity Management
  motherHubPallets: MotherHubPallet[];
  createMotherHubPallet: (pallet: Omit<MotherHubPallet, 'id'>) => { success: boolean; message: string; pallet?: MotherHubPallet };
  updateMotherHubPallet: (pallet: MotherHubPallet) => { success: boolean; message: string };
  deleteMotherHubPallet: (id: string) => { success: boolean; message: string };
  bulkDeleteMotherHubPallets: (ids: string[]) => { success: boolean; message: string };
  bulkUpdateMotherHubPalletsStatus: (ids: string[], status: MotherHubPallet['status']) => { success: boolean; message: string };

  // Bulk Supply Chain Operations
  bulkAcceptSupplyChainPOs: (ids: string[], acceptedBy?: string) => { success: boolean; message: string };
  bulkDispatchSupplyChainPOs: (ids: string[], dispatchDetails: SupplyChainDispatchDetails) => { success: boolean; message: string };
  bulkSettleSupplyChainPOs: (
    ids: string[],
    settlementData: {
      paymentMode: SupplyChainSettlementDetails['paymentMode'];
      transactionRef: string;
      payerAccount: string;
      settledBy: string;
      notes?: string;
    }
  ) => { success: boolean; message: string; totalSettled: number; vouchers: string[] };
  bulkCancelSupplyChainPOs: (ids: string[], reason?: string) => { success: boolean; message: string };

  // Mother Hub & B2B Staff Account Provisioning
  createHubOrDealerStaffAccount: (data: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role: Role;
    motherHubId?: string;
    b2bDealerId?: string;
    state?: string;
    district?: string;
  }) => { success: boolean; message: string; account?: UserAccount };

  // Pickup Counter Management & Counter Handover / Packet ID Verification
  pickupCounters: PickupCounter[];
  createPickupCounter: (counterData: Omit<PickupCounter, 'id' | 'createdAt'>) => { success: boolean; message: string; counter?: PickupCounter };
  updatePickupCounter: (counter: PickupCounter) => { success: boolean; message: string };
  deletePickupCounter: (id: string) => { success: boolean; message: string };
  verifyCounterPickupCode8Digit: (code8Digit: string) => {
    found: boolean;
    mode?: 'customer_pickup' | 'rider_pickup';
    order?: Order;
    message: string;
  };
  completeCustomerCounterPickup: (params: {
    orderId: string;
    code8Digit: string;
    paymentMode: string;
    collectedAmount?: number;
    staffName?: string;
    notes?: string;
  }) => { success: boolean; message: string };
  dispatchOrderToRiderAtCounter: (params: {
    orderId: string;
    code8Digit: string;
    staffName?: string;
  }) => { success: boolean; message: string };
  verifyRiderPacketLast4AndStartDelivery: (params: {
    orderId: string;
    last4Digits: string;
    riderName?: string;
  }) => { success: boolean; message: string };
  updateRiderOrderStep: (params: {
    orderId: string;
    nextStep: RiderFlowStep;
    riderName?: string;
    collectedAmount?: number;
    paymentMethodCollected?: 'cash' | 'doorstep_upi_qr';
    paymentPodImageUrl?: string;
    podImageUrl?: string;
    receiverName?: string;
    note?: string;
  }) => { success: boolean; message: string };

  // StudioOS Customer Executive Live Chat Escalation
  customerChatSessions: CustomerExecutiveChatSession[];
  escalateChatToExecutive: (params: {
    topic: CustomerExecutiveChatTopic;
    initialMessage: string;
    customerName?: string;
    customerPhone?: string;
    customerWhatsappNumber?: string;
    isMobileOnWhatsapp?: boolean;
    customerEmail?: string;
    abandonedCartItems?: AbandonedCartSnapshotItem[];
    abandonedCartTotal?: number;
    cartAbandonedAt?: string;
    botNudgeSentAt?: string;
    escalatedReason?: 'cart_no_response_5m' | 'manual_customer' | 'keyword_match';
    premadeWhatsappMessage?: string;
    existingMessages?: Array<{ sender: 'user' | 'bot'; text: string; timestamp?: string }>;
  }) => CustomerExecutiveChatSession;
  sendCustomerChatMessage: (sessionId: string, text: string) => { success: boolean; message: string };
  acceptCustomerChatAsExecutive: (
    sessionId: string,
    executiveId?: string,
    executiveName?: string
  ) => { success: boolean; message: string };
  sendExecutiveChatReply: (
    sessionId: string,
    text: string,
    executiveName?: string
  ) => { success: boolean; message: string };
  resolveCustomerChatSession: (
    sessionId: string,
    resolvedBy?: string
  ) => { success: boolean; message: string };
  markSessionWhatsappFollowupSent: (sessionId: string) => void;

  // Storefront Automated Notifications & Abandoned Cart Recovery Engine
  storeNotifications: StoreNotification[];
  latestNotificationToast: StoreNotification | null;
  pushStoreNotification: (notif: Omit<StoreNotification, 'id' | 'createdAt' | 'isRead'>) => StoreNotification;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearStoreNotifications: () => void;
  dismissLatestNotificationToast: () => void;
  abandonedCartTracker: AbandonedCartTrackerState;
  markCustomerRespondedToBot: () => void;
  triggerAbandonedCartBotNudgeNow: () => { success: boolean; message: string };
  triggerAbandonedCartEscalationNow: () => { success: boolean; message: string; sessionId?: string };

  // FBA Inbound to HubOS -> Receiving Scan (Partial Short/DEQ Reject) -> Auto GRN -> Pallet Putaway
  fbaInboundRequests: FbaInboundRequest[];
  createFbaInboundRequest: (params: {
    sourceOutletId: string;
    targetHubId: string;
    items: Array<{ productId: string; expectedQty: number }>;
    notes?: string;
    createdBy?: string;
  }) => { success: boolean; message: string; request?: FbaInboundRequest };
  assignFbaRequestToPacker: (
    requestId: string,
    packerId: string
  ) => { success: boolean; message: string };
  scanReceiveFbaSku: (params: {
    requestId: string;
    skuOrEan: string;
    acceptedQty: number;
    rejectedShortQty?: number;
    rejectedDeqQty?: number;
    rejectionReason?: string;
    packerId?: string;
  }) => { success: boolean; message: string; matchedItem?: FbaRequestLineItem };
  finishFbaReceivingAndGenerateAutoGrn: (
    requestId: string,
    packerId?: string
  ) => { success: boolean; message: string; grnNumber?: string };
  assignFbaGrnPutawayToPacker: (params: {
    requestId: string;
    packerId: string;
    targetPalletCode: string;
  }) => { success: boolean; message: string };
  completeFbaGrnPalletPutaway: (params: {
    requestId: string;
    scannedPalletCode: string;
    packerId?: string;
  }) => { success: boolean; message: string };

  // Cost Manage Engine (Store-Wise Purchase Price, Landed Price, Selling/Sale Price, Safe Profit & Discount Guardrails)
  storeDiscountGuardrails: Record<string, StoreDiscountGuardrailConfig>;
  storeCatalogueCostOverrides: Record<string, StoreCatalogueCostOverride>;
  updateStoreDiscountGuardrail: (
    outletId: string,
    updates: Partial<StoreDiscountGuardrailConfig>,
    applyToAllSkus?: boolean
  ) => { success: boolean; message: string };
  updateSkuCostAndGuardrail: (params: {
    outletId: string;
    productId: string;
    purchasePrice: number;
    landedPrice: number;
    logisticsOverheadCost?: number;
    sellingPrice: number;
    activeSalePrice?: number;
    isSaleActiveOverride?: boolean;
    minDiscountPct: number;
    maxDiscountPct: number;
    minSafeMarginPct: number;
    updatedBy?: string;
  }) => { success: boolean; message: string };
  autoClampStoreCatalogueToSafeMargin: (
    outletId: string,
    productIds?: string[]
  ) => { success: boolean; message: string; clampedCount: number };

  // Service Store & Store Pickup QR Mode Switcher
  activeStoreMode: ActiveStoreMode;
  setActiveStoreMode: (mode: ActiveStoreMode) => void;
  pickupStoreQrOutletId: string | null;
  setPickupStoreQrOutletId: (outletId: string | null) => void;
  findCustomerByPhone: (phone10: string) => { exists: boolean; name?: string; isCustomer?: boolean };
  loginOrRegisterPickupCustomer: (payload: {
    phone: string;
    name?: string;
  }) => Promise<{ success: boolean; message: string; isNewUser?: boolean; user?: UserProfile }>;
  posStaffMembers: PosStaffMember[];
  addPosStaffMember: (payload: {
    name: string;
    phone: string;
    role: PosStaffRole;
    outletId: string;
    pin?: string;
  }) => { success: boolean; message: string; member?: PosStaffMember };
  updatePosStaffRole: (staffId: string, role: PosStaffRole) => void;
  removePosStaffMember: (staffId: string) => void;
  quickListPosProduct: (payload: {
    ean: string;
    name: string;
    imageUrl: string;
    sellingPrice: number;
    mrp?: number;
    openingStock: number;
    outletId: string;
    outletName: string;
    isLooseItem?: boolean;
    saleUnit?: Product['saleUnit'];
    gstRate?: number;
    brand?: string;
    categoryId?: ProductCategory;
  }) => { success: boolean; message: string; product?: Product };
  serviceCategories: ServiceCategoryItem[];
  addServiceCategory: (payload: {
    name: string;
    description: string;
    subCategories?: Array<{ name: string; defaultBasicCharge: number }>;
  }) => { success: boolean; message: string; category?: ServiceCategoryItem };
  updateServiceCategory: (
    categoryId: string,
    updates: { name?: string; description?: string }
  ) => { success: boolean; message: string };
  deleteServiceCategory: (categoryId: string) => { success: boolean; message: string };
  addServiceSubCategory: (
    categoryId: string,
    payload: { name: string; defaultBasicCharge: number }
  ) => { success: boolean; message: string };
  updateServiceSubCategory: (
    categoryId: string,
    subCategoryId: string,
    updates: { name?: string; defaultBasicCharge?: number }
  ) => { success: boolean; message: string };
  deleteServiceSubCategory: (
    categoryId: string,
    subCategoryId: string
  ) => { success: boolean; message: string };
  bulkUpsertServiceCategories: (
    rows: Array<{
      categoryName: string;
      categoryDescription?: string;
      subCategoryName: string;
      defaultBasicCharge: number;
    }>
  ) => { success: boolean; message: string; createdCategories: number; addedSubCategories: number };
  updateServiceCategoryCommission: (
    categoryId: string,
    payload: {
      adminCommissionPercent: number;
      adminFixedFee?: number;
      subCategoryOverrides?: Record<string, number | undefined>;
    }
  ) => { success: boolean; message: string };
  serviceListings: ServiceListing[];
  serviceRequests: ServiceRequest[];
  addServiceListing: (
    payload: Omit<ServiceListing, 'id' | 'createdAt' | 'updatedAt' | 'providerId' | 'providerName' | 'providerPhone' | 'outletId' | 'outletName'> & {
      providerName?: string;
      providerPhone?: string;
    }
  ) => { success: boolean; message: string; listing?: ServiceListing };
  updateServiceListing: (id: string, updates: Partial<ServiceListing>) => { success: boolean; message: string };
  deleteServiceListing: (id: string) => { success: boolean; message: string };
  toggleServiceListingActive: (id: string) => void;
  submitServiceRequest: (payload: {
    serviceListingId?: string;
    categoryId: string;
    subCategoryId: string;
    productName: string;
    issueDescription: string;
    basicCharge: number;
    termsAccepted: boolean;
    termsTextSnapshot?: string;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    customerAddress: string;
    customerPincode: string;
  }) => { success: boolean; message: string; request?: ServiceRequest };
  acceptServiceRequest: (
    requestId: string,
    assignedServiceManId?: string
  ) => { success: boolean; message: string };
  rejectServiceRequest: (
    requestId: string,
    reason: string
  ) => { success: boolean; message: string };
  assignServiceManToRequest: (
    requestId: string,
    serviceManId: string
  ) => { success: boolean; message: string };
  createServiceQuotation: (
    requestId: string,
    payload: {
      items: Omit<ServiceQuotationLineItem, 'id'>[];
      basicChargeAdjusted: boolean;
      warrantyDays: number;
      notes: string;
    }
  ) => { success: boolean; message: string };
  acceptServiceQuotation: (requestId: string) => { success: boolean; message: string };
  generateServiceInvoice: (
    requestId: string,
    payload?: { taxPercent?: number; notes?: string }
  ) => { success: boolean; message: string; invoiceNumber?: string };
  markServiceRequestCompleted: (
    requestId: string,
    completionNote?: string
  ) => { success: boolean; message: string };
  submitCustomerServicePayment: (
    requestId: string,
    payload: { method: 'upi' | 'cash' | 'card' | 'online'; referenceId?: string }
  ) => { success: boolean; message: string };
  collectPaymentAndCloseServiceRequest: (
    requestId: string,
    note?: string,
    paymentMethod?: 'upi' | 'cash' | 'card' | 'online'
  ) => { success: boolean; message: string };
  reopenServiceRequestUnderWarranty: (
    requestId: string,
    reason: string
  ) => { success: boolean; message: string };
  providerReopenServiceTicket: (
    requestId: string,
    reason: string
  ) => { success: boolean; message: string };
  providerCloseServiceTicket: (
    requestId: string,
    note?: string
  ) => { success: boolean; message: string };
  createServiceManStaff: (payload: {
    name: string;
    phone: string;
    email: string;
    password: string;
    specialization?: string;
    outletId?: string;
  }) => { success: boolean; message: string; account?: UserAccount };
  updateServiceManStaff: (
    id: string,
    updates: Partial<UserAccount>
  ) => { success: boolean; message: string };
  deleteServiceManStaff: (id: string) => { success: boolean; message: string };

  // Catalogue Manager & Staff: SKU Bundles / Qty Packs, Store Relisting, Smart Suggestions & Buy Together Combos
  smartSuggestionRules: SmartCategorySuggestionRule[];
  buyTogetherCombos: BuyTogetherComboRule[];
  createBundleProduct: (payload: {
    title: string;
    sku?: string;
    brand?: string;
    description: string;
    categoryId: ProductCategory;
    subCategoryId?: string;
    subCategoryName?: string;
    bundleType: 'qty_pack' | 'multi_product';
    items: Array<{ productId: string; qty: number }>;
    sellingPrice: number;
    mrp?: number;
    images: string[];
    stockOnHand: number;
    targetOutletId?: string; // 'all' or specific outletId
    warrantyMonths?: number;
  }) => { success: boolean; message: string; product?: Product };
  updateBundleProduct: (
    productId: string,
    payload: {
      title: string;
      sku?: string;
      brand?: string;
      description: string;
      categoryId: ProductCategory;
      subCategoryId?: string;
      subCategoryName?: string;
      bundleType: 'qty_pack' | 'multi_product';
      items: Array<{ productId: string; qty: number }>;
      sellingPrice: number;
      mrp?: number;
      images: string[];
      stockOnHand: number;
      targetOutletId?: string;
      warrantyMonths?: number;
    }
  ) => { success: boolean; message: string };
  deleteBundleProduct: (productId: string) => { success: boolean; message: string };
  saveSmartSuggestionRule: (
    rule: Omit<SmartCategorySuggestionRule, 'id' | 'createdBy' | 'createdByRole' | 'updatedAt'> & {
      id?: string;
    }
  ) => { success: boolean; message: string };
  deleteSmartSuggestionRule: (ruleId: string) => { success: boolean; message: string };
  toggleSmartSuggestionRule: (ruleId: string) => { success: boolean; message: string };
  saveBuyTogetherCombo: (
    combo: Omit<BuyTogetherComboRule, 'id' | 'createdBy' | 'createdByRole' | 'updatedAt'> & {
      id?: string;
    }
  ) => { success: boolean; message: string };
  deleteBuyTogetherCombo: (comboId: string) => { success: boolean; message: string };
  toggleBuyTogetherCombo: (comboId: string) => { success: boolean; message: string };
  createCatalogueStaffAccount: (payload: {
    name: string;
    phone: string;
    email: string;
    password: string;
  }) => { success: boolean; message: string; account?: UserAccount };
  toggleCatalogueStaffAccount: (id: string) => { success: boolean; message: string };
  deleteCatalogueStaffAccount: (id: string) => { success: boolean; message: string };

  // Anti-Fraud & Risk Shield Audit Logs
  fraudIncidentLogs: FraudIncidentLog[];
  clearFraudIncidentLogs: () => void;

  // Centralized RBAC, Granular Permissions, Immutable Audit Logs & Security Health
  rbacRoles: RbacRoleDefinition[];
  rbacAuditLogs: RbacAuditLogEntry[];
  currentRbacSubject: RbacSubject;
  securityHealthReport: RbacSecurityHealthReport;
  checkPermission: (
    module: RbacModuleId,
    action: PermissionAction,
    resource?: RbacResourceScope
  ) => RbacDecision;
  logRbacAudit: (entry: {
    eventType: RbacAuditEventType;
    action: string;
    module: RbacModuleId | 'auth' | 'routing' | 'api';
    recordRef?: string;
    status?: 'success' | 'denied' | 'error';
    detail: string;
  }) => void;
  createRbacRole: (payload: {
    id?: string;
    name: string;
    description: string;
    department: RbacDepartment;
    allowedDepartments: RbacDepartment[];
    permissions: RolePermissionMatrix;
  }) => { success: boolean; message: string; role?: RbacRoleDefinition };
  updateRbacRole: (
    roleId: string,
    updates: Partial<
      Pick<RbacRoleDefinition, 'name' | 'description' | 'department' | 'allowedDepartments' | 'permissions'>
    >
  ) => { success: boolean; message: string };
  duplicateRbacRole: (
    sourceRoleId: string,
    newName: string
  ) => { success: boolean; message: string; role?: RbacRoleDefinition };
  toggleRbacRoleActive: (roleId: string, isActive: boolean) => { success: boolean; message: string };
  updateUserRbacAssignment: (
    userId: string,
    updates: {
      role?: Role;
      additionalRoles?: string[];
      department?: UserAccount['department'];
      allowedDepartments?: RbacDepartment[];
      allowedOutletIds?: string[];
      allowedWarehouseIds?: string[];
    }
  ) => { success: boolean; message: string };
  grantTemporaryPermission: (
    userId: string,
    payload: {
      module: RbacModuleId;
      actions: PermissionAction[];
      expiresAt: string;
      reason: string;
      departmentOverride?: RbacDepartment;
    }
  ) => { success: boolean; message: string };
  revokeTemporaryPermission: (userId: string, grantId: string) => { success: boolean; message: string };
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

const STORAGE_KEY_PREFIX = 'je_retail_store_';

const normalizeMobileForCheck = (phone?: string): string => {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return '';
  return digits.length >= 10 ? digits.slice(-10) : digits;
};

const normalizeEmailForCheck = (email?: string): string => {
  if (!email) return '';
  const cleaned = email.trim().toLowerCase();
  return cleaned.includes('@') ? cleaned : '';
};

const normalizeDocumentIdForCheck = (doc?: string): string => {
  if (!doc) return '';
  return doc.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
};

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Load state from localStorage or use initial seeds
  const [products, setProducts] = useState<Product[]>(() => {
    const hydrateEans = (list: Product[]) =>
      list.map((p) => {
        const eans = normalizeEanNumbers(p.eanNumbers, p.barcode);
        return {
          ...p,
          barcode: eans[0] || p.barcode || '',
          eanNumbers: eans,
        };
      });
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}products`);
      if (saved) {
        const parsed: Product[] = JSON.parse(saved);
        const existingIds = new Set(parsed.map((p) => p.id));
        const missing = INITIAL_PRODUCTS.filter((p) => !existingIds.has(p.id));
        return hydrateEans(missing.length > 0 ? [...parsed, ...missing] : parsed);
      }
      return hydrateEans(INITIAL_PRODUCTS);
    } catch {
      return hydrateEans(INITIAL_PRODUCTS);
    }
  });

  const [categories, setCategories] = useState<CategoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}categories`);
      if (saved) {
        const parsed: CategoryItem[] = JSON.parse(saved);
        const hydrated = parsed.map((cat) => {
          const seed = INITIAL_CATEGORIES.find((s) => s.id === cat.id);
          if (!seed) return cat;
          const mergedSubs =
            cat.subCategories && cat.subCategories.length > 0
              ? cat.subCategories.map((sub) => {
                  const seedSub = seed.subCategories?.find((ss) => ss.id === sub.id);
                  return {
                    ...seedSub,
                    ...sub,
                    imageUrl: sub.imageUrl || seedSub?.imageUrl,
                    iconName: sub.iconName || seedSub?.iconName,
                  };
                })
              : seed.subCategories;
          return {
            ...seed,
            ...cat,
            imageUrl: cat.imageUrl || seed.imageUrl,
            commissionStructure: cat.commissionStructure || seed.commissionStructure,
            subCategories: mergedSubs,
          };
        });
        const existingIds = new Set(hydrated.map((c) => c.id));
        const missing = INITIAL_CATEGORIES.filter((c) => !existingIds.has(c.id));
        return missing.length > 0 ? [...hydrated, ...missing] : hydrated;
      }
      return INITIAL_CATEGORIES;
    } catch {
      return INITIAL_CATEGORIES;
    }
  });

  const [categoryFormats, setCategoryFormats] = useState<CategoryListingFormat[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}category_formats_v1`);
      if (saved) {
        const parsed: CategoryListingFormat[] = JSON.parse(saved);
        return Array.isArray(parsed)
          ? parsed.map(ensureEanFieldInFormat)
          : INITIAL_CATEGORY_LISTING_FORMATS.map(ensureEanFieldInFormat);
      }
      return INITIAL_CATEGORY_LISTING_FORMATS.map(ensureEanFieldInFormat);
    } catch {
      return INITIAL_CATEGORY_LISTING_FORMATS.map(ensureEanFieldInFormat);
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}category_formats_v1`, JSON.stringify(categoryFormats));
    } catch {
      // ignore storage errors
    }
  }, [categoryFormats]);

  // WMS (Warehouse Management System) State for COCO Outlets
  const [wmsWarehouses, setWmsWarehouses] = useState<CocoWarehouse[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}wms_warehouses`);
      return saved ? JSON.parse(saved) : INITIAL_COCO_WAREHOUSES;
    } catch {
      return INITIAL_COCO_WAREHOUSES;
    }
  });

  const [wmsAisles, setWmsAisles] = useState<WarehouseAisle[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}wms_aisles`);
      if (saved) {
        const parsed: WarehouseAisle[] = JSON.parse(saved);
        if (!parsed.some((a) => a.code === 'DEQ')) {
          const deqAisle = INITIAL_WMS_AISLES.find((a) => a.code === 'DEQ');
          if (deqAisle) return [...parsed, deqAisle];
        }
        return parsed;
      }
      return INITIAL_WMS_AISLES;
    } catch {
      return INITIAL_WMS_AISLES;
    }
  });

  const [wmsRacks, setWmsRacks] = useState<WarehouseRack[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}wms_racks`);
      return saved ? JSON.parse(saved) : INITIAL_WMS_RACKS;
    } catch {
      return INITIAL_WMS_RACKS;
    }
  });

  const [wmsBins, setWmsBins] = useState<WarehouseBin[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}wms_bins`);
      if (saved) {
        const parsed: WarehouseBin[] = JSON.parse(saved);
        const hasBadBin = parsed.some(
          (b) => b.binCode === 'BAD-BIN-DEQ-01' || b.id === 'bin_hzt_bad_deq_01'
        );
        let updatedList = [...parsed];
        if (!hasBadBin) {
          const defaultBadBin = INITIAL_WMS_BINS.find(
            (b) => b.binCode === 'BAD-BIN-DEQ-01'
          );
          if (defaultBadBin) {
            updatedList.push(defaultBadBin);
          }
        }
        const hasBdnBin = updatedList.some((b) => b.binCode === 'BDN-A-2');
        if (!hasBdnBin) {
          const defaultBdnBin = INITIAL_WMS_BINS.find((b) => b.binCode === 'BDN-A-2');
          if (defaultBdnBin) {
            updatedList.unshift(defaultBdnBin);
          }
        }
        return updatedList;
      }
      return INITIAL_WMS_BINS;
    } catch {
      return INITIAL_WMS_BINS;
    }
  });

  const [wmsStaff, setWmsStaff] = useState<WmsStaffPicker[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}wms_staff`);
      if (saved) {
        const parsed: WmsStaffPicker[] = JSON.parse(saved);
        return parsed.map((st) => ({
          ...st,
          permissions: st.permissions || {
            orderPicking: true,
            binAudit: true,
            putaway: true,
            receiving: true,
          },
        }));
      }
      return INITIAL_WMS_STAFF;
    } catch {
      return INITIAL_WMS_STAFF;
    }
  });

  const [wmsPackerRequests, setWmsPackerRequests] = useState<WmsPackerRequest[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}wms_packer_requests`);
      return saved ? JSON.parse(saved) : INITIAL_WMS_PACKER_REQUESTS;
    } catch {
      return INITIAL_WMS_PACKER_REQUESTS;
    }
  });

  const getNextUniquePicklistId = (existing: WmsPicklist[]): string => {
    const year = new Date().getFullYear();
    const usedIds = new Set(existing.map((p) => p.id));
    let maxNum = Math.max(41, existing.length + 41);
    for (const p of existing) {
      const match = p.id?.match(/^PICK-\d{4}-(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
    }
    let nextNum = maxNum + 1;
    let candidate = `PICK-${year}-${nextNum.toString().padStart(4, '0')}`;
    while (usedIds.has(candidate)) {
      nextNum += 1;
      candidate = `PICK-${year}-${nextNum.toString().padStart(4, '0')}`;
    }
    return candidate;
  };

  const sanitizeAndDeduplicatePicklists = (list: WmsPicklist[]): WmsPicklist[] => {
    const seenOrders = new Set<string>();
    const seenIds = new Set<string>();
    const year = new Date().getFullYear();
    let maxNum = 41;
    for (const p of list) {
      const match = p?.id?.match(/^PICK-\d{4}-(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    }
    const result: WmsPicklist[] = [];
    for (const pl of list) {
      if (!pl || !pl.orderId) continue;
      if (seenOrders.has(pl.orderId)) continue;
      seenOrders.add(pl.orderId);
      let finalId = pl.id || `PICK-${year}-${(++maxNum).toString().padStart(4, '0')}`;
      while (seenIds.has(finalId)) {
        maxNum += 1;
        finalId = `PICK-${year}-${maxNum.toString().padStart(4, '0')}`;
      }
      seenIds.add(finalId);
      result.push(finalId === pl.id ? pl : { ...pl, id: finalId });
    }
    return result;
  };

  const [wmsPicklists, setWmsPicklists] = useState<WmsPicklist[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}wms_picklists`);
      if (saved) {
        const parsed: WmsPicklist[] = JSON.parse(saved);
        const hasTvrlj = parsed.some((p) => p.orderId === 'TVRLJMUTI26448A_A' || p.id === 'PICK-TVRLJ-002');
        if (!hasTvrlj) {
          const sample = INITIAL_WMS_PICKLISTS.find((p) => p.id === 'PICK-TVRLJ-002');
          if (sample) {
            return sanitizeAndDeduplicatePicklists([sample, ...parsed]);
          }
        }
        return sanitizeAndDeduplicatePicklists(parsed);
      }
      return sanitizeAndDeduplicatePicklists(INITIAL_WMS_PICKLISTS);
    } catch {
      return sanitizeAndDeduplicatePicklists(INITIAL_WMS_PICKLISTS);
    }
  });

  const [wmsInboundShipments, setWmsInboundShipments] = useState<WmsInboundShipment[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}wms_inbound`);
      return saved ? JSON.parse(saved) : INITIAL_WMS_INBOUND_SHIPMENTS;
    } catch {
      return INITIAL_WMS_INBOUND_SHIPMENTS;
    }
  });

  const [wmsPutawayTasks, setWmsPutawayTasks] = useState<WmsPutawayTask[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}wms_putaway`);
      return saved ? JSON.parse(saved) : INITIAL_WMS_PUTAWAY_TASKS;
    } catch {
      return INITIAL_WMS_PUTAWAY_TASKS;
    }
  });

  const [packerLoginOtps, setPackerLoginOtps] = useState<PackerLoginOtpSession[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}packer_login_otps`);
      return saved ? JSON.parse(saved) : INITIAL_PACKER_LOGIN_OTPS;
    } catch {
      return INITIAL_PACKER_LOGIN_OTPS;
    }
  });

  const [activeWmsWarehouseId, setActiveWmsWarehouseId] = useState<string>(() => {
    try {
      return localStorage.getItem(`${STORAGE_KEY_PREFIX}active_wms_wh`) || 'wh_hazratganj_coco';
    } catch {
      return 'wh_hazratganj_coco';
    }
  });

  const [wmsHierarchyRequests, setWmsHierarchyRequests] = useState<WarehouseHierarchyRequest[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}wms_hierarchy_requests`);
      return saved ? JSON.parse(saved) : INITIAL_WMS_HIERARCHY_REQUESTS;
    } catch {
      return INITIAL_WMS_HIERARCHY_REQUESTS;
    }
  });

  const [wmsTransactionLogs, setWmsTransactionLogs] = useState<WmsTransactionLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}wms_transaction_logs`);
      return saved ? JSON.parse(saved) : INITIAL_WMS_TRANSACTION_LOGS;
    } catch {
      return INITIAL_WMS_TRANSACTION_LOGS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}wms_warehouses`, JSON.stringify(wmsWarehouses));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}wms_aisles`, JSON.stringify(wmsAisles));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}wms_racks`, JSON.stringify(wmsRacks));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}wms_bins`, JSON.stringify(wmsBins));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}wms_staff`, JSON.stringify(wmsStaff));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}wms_packer_requests`, JSON.stringify(wmsPackerRequests));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}packer_login_otps`, JSON.stringify(packerLoginOtps));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}wms_picklists`, JSON.stringify(wmsPicklists));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}wms_inbound`, JSON.stringify(wmsInboundShipments));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}wms_putaway`, JSON.stringify(wmsPutawayTasks));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}wms_hierarchy_requests`, JSON.stringify(wmsHierarchyRequests));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}wms_transaction_logs`, JSON.stringify(wmsTransactionLogs));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}active_wms_wh`, activeWmsWarehouseId);
    } catch {
      // storage errors ignored
    }
  }, [wmsWarehouses, wmsAisles, wmsRacks, wmsBins, wmsStaff, wmsPackerRequests, packerLoginOtps, wmsPicklists, wmsInboundShipments, wmsPutawayTasks, wmsHierarchyRequests, wmsTransactionLogs, activeWmsWarehouseId]);

  const [customerSegments, setCustomerSegments] = useState<Record<string, { segment: CustomerSegment; reason?: string; updatedAt?: string; updatedBy?: string }>>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}customer_segments`);
      const defaultMap: Record<string, { segment: CustomerSegment; reason?: string; updatedAt?: string; updatedBy?: string }> = {
        '9839012345': { segment: 'A', reason: 'Verified VIP customer with zero unprovoked RTOs', updatedAt: '2026-11-10T09:00:00.000Z', updatedBy: 'System Auto-Risk Engine' },
        '9415088219': { segment: 'A', reason: 'High reliability, verified mobile address', updatedAt: '2026-11-10T09:00:00.000Z', updatedBy: 'System Auto-Risk Engine' },
        '9999900001': { segment: 'D', reason: 'Repeated doorstep cash refusals and fake orders. 100% COD permanently blocked.', updatedAt: '2026-11-10T09:00:00.000Z', updatedBy: 'Central Fraud Prevention' },
        '9876500000': { segment: 'D', reason: 'Doorstep cash refusal and unverified identity. Restricted to Partial COD or Prepaid.', updatedAt: '2026-11-10T09:00:00.000Z', updatedBy: 'Risk Operations' },
      };
      if (saved) {
        return { ...defaultMap, ...JSON.parse(saved) };
      }
      return defaultMap;
    } catch {
      return {
        '9839012345': { segment: 'A', reason: 'Verified VIP customer with zero unprovoked RTOs', updatedAt: '2026-11-10T09:00:00.000Z', updatedBy: 'System Auto-Risk Engine' },
        '9415088219': { segment: 'A', reason: 'High reliability, verified mobile address', updatedAt: '2026-11-10T09:00:00.000Z', updatedBy: 'System Auto-Risk Engine' },
        '9999900001': { segment: 'D', reason: 'Repeated doorstep cash refusals and fake orders. 100% COD permanently blocked.', updatedAt: '2026-11-10T09:00:00.000Z', updatedBy: 'Central Fraud Prevention' },
        '9876500000': { segment: 'D', reason: 'Doorstep cash refusal and unverified identity. Restricted to Partial COD or Prepaid.', updatedAt: '2026-11-10T09:00:00.000Z', updatedBy: 'Risk Operations' },
      };
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}customer_segments`, JSON.stringify(customerSegments));
    } catch {
      // storage errors ignored
    }
  }, [customerSegments]);

  // Mother Hub & B2B Supply Chain Suite State
  const [motherHubs, setMotherHubs] = useState<MotherHub[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}mother_hubs`);
      return saved ? JSON.parse(saved) : INITIAL_MOTHER_HUBS;
    } catch {
      return INITIAL_MOTHER_HUBS;
    }
  });

  const [b2bDealers, setB2BDealers] = useState<B2BDealer[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}b2b_dealers`);
      return saved ? JSON.parse(saved) : INITIAL_B2B_DEALERS;
    } catch {
      return INITIAL_B2B_DEALERS;
    }
  });

  const [supplyChainPOs, setSupplyChainPOs] = useState<SupplyChainPO[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}supply_chain_pos`);
      return saved ? JSON.parse(saved) : INITIAL_SUPPLY_CHAIN_POS;
    } catch {
      return INITIAL_SUPPLY_CHAIN_POS;
    }
  });

  const [supplyChainSettlements, setSupplyChainSettlements] = useState<SupplyChainSettlementRecord[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}supply_chain_settlements`);
      return saved ? JSON.parse(saved) : INITIAL_SUPPLY_CHAIN_SETTLEMENTS;
    } catch {
      return INITIAL_SUPPLY_CHAIN_SETTLEMENTS;
    }
  });

  const [motherHubPallets, setMotherHubPallets] = useState<MotherHubPallet[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}mother_hub_pallets`);
      return saved ? JSON.parse(saved) : INITIAL_MOTHER_HUB_PALLETS;
    } catch {
      return INITIAL_MOTHER_HUB_PALLETS;
    }
  });

  const [motherHubTots, setMotherHubTots] = useState<MotherHubTot[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}mother_hub_tots`);
      return saved ? JSON.parse(saved) : INITIAL_MOTHER_HUB_TOTS;
    } catch {
      return INITIAL_MOTHER_HUB_TOTS;
    }
  });

  const [motherHubPicklists, setMotherHubPicklists] = useState<MotherHubPicklist[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}mother_hub_picklists`);
      return saved ? JSON.parse(saved) : INITIAL_MOTHER_HUB_PICKLISTS;
    } catch {
      return INITIAL_MOTHER_HUB_PICKLISTS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}mother_hubs`, JSON.stringify(motherHubs));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}b2b_dealers`, JSON.stringify(b2bDealers));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}supply_chain_pos`, JSON.stringify(supplyChainPOs));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}supply_chain_settlements`, JSON.stringify(supplyChainSettlements));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}mother_hub_pallets`, JSON.stringify(motherHubPallets));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}mother_hub_tots`, JSON.stringify(motherHubTots));
      localStorage.setItem(`${STORAGE_KEY_PREFIX}mother_hub_picklists`, JSON.stringify(motherHubPicklists));
    } catch {
      // storage errors ignored
    }
  }, [motherHubs, b2bDealers, supplyChainPOs, supplyChainSettlements, motherHubPallets, motherHubTots, motherHubPicklists]);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}cart`);
      if (saved) {
        const parsed = JSON.parse(saved);
        return rehydrateCartSafely(parsed, INITIAL_PRODUCTS);
      }
    } catch (e) {
      console.warn('Failed to parse cart from storage, falling back to empty cart', e);
    }
    return [];
  });

  const [pickupCounters, setPickupCounters] = useState<PickupCounter[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}pickup_counters`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return INITIAL_PICKUP_COUNTERS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}pickup_counters`, JSON.stringify(pickupCounters));
    } catch {
      // ignore storage errors
    }
  }, [pickupCounters]);

  const [orders, setOrders] = useState<Order[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}orders`);
    if (saved) {
      try {
        const parsed: Order[] = JSON.parse(saved);
        return parsed.map((ord, idx) => {
          const cleanOutletCoords = sanitizeStoreCoordinates(ord.outletCoordinates, DEFAULT_STORE_COORDINATES);
          const cleanCustCoords = sanitizeStoreCoordinates(
            ord.deliveryCoordinates || ord.customer?.coordinates,
            { lat: 19.4210, lng: 72.8235 }
          );
          const cleanArea =
            ord.customer?.area && /hazratganj|gomti|mahanagar|aliganj|lucknow/i.test(ord.customer.area)
              ? 'Nalasopara East'
              : ord.customer?.area || 'Nalasopara East';
          const cleanCity =
            ord.customer?.city && /lucknow/i.test(ord.customer.city)
              ? 'Nalasopara'
              : ord.customer?.city || 'Nalasopara';
          const cleanPincode =
            ord.customer?.pincode && ord.customer.pincode.startsWith('226')
              ? '401209'
              : ord.customer?.pincode || '401209';

          const isStorePickup = ord.deliveryType === 'store_pickup';
          const defaultCounter = isStorePickup
            ? INITIAL_PICKUP_COUNTERS[0]
            : INITIAL_PICKUP_COUNTERS[1] || INITIAL_PICKUP_COUNTERS[0];
          const isPackedOrLater =
            ord.orderStatus === 'packed' ||
            ord.orderStatus === 'ready_for_pickup' ||
            ord.orderStatus === 'assigned_to_delivery' ||
            ord.orderStatus === 'out_for_delivery' ||
            ord.orderStatus === 'delivered';
          const seedNum = 482910 + idx * 137;
          const hadZeroHomeDeliveryFee = !isStorePickup && (!ord.deliveryFee || ord.deliveryFee === 0);
          const normalizedDeliveryFee = isStorePickup ? 0 : (ord.deliveryFee && ord.deliveryFee > 0 ? ord.deliveryFee : 40);
          const normalizedFinalTotal = isStorePickup
            ? ord.finalTotal
            : hadZeroHomeDeliveryFee
            ? ord.finalTotal + normalizedDeliveryFee
            : ord.finalTotal;

          return {
            ...ord,
            deliveryFee: normalizedDeliveryFee,
            finalTotal: normalizedFinalTotal,
            isOpenBoxDelivery: isStorePickup ? false : ord.isOpenBoxDelivery,
            outletCoordinates: cleanOutletCoords,
            deliveryCoordinates: cleanCustCoords,
            pickupCounterId: ord.pickupCounterId || defaultCounter.id,
            pickupCounterNumber: ord.pickupCounterNumber || defaultCounter.counterNumber,
            pickupCounterName: ord.pickupCounterName || defaultCounter.counterName,
            pickupStoreCompleteAddress:
              ord.pickupStoreCompleteAddress || defaultCounter.completeAddress,
            pickupStoreContactPerson:
              ord.pickupStoreContactPerson || defaultCounter.contactPerson,
            pickupStoreContactPhone:
              ord.pickupStoreContactPhone || defaultCounter.contactPhone,
            customerPickupCode8Digit:
              ord.customerPickupCode8Digit || String(84920173 + idx * 1049).slice(0, 8),
            riderPickupCode8Digit:
              ord.riderPickupCode8Digit || String(63819204 + idx * 1237).slice(0, 8),
            packetId: ord.packetId || (isPackedOrLater ? `PKT-${seedNum}` : undefined),
            bagId: ord.bagId || (isPackedOrLater ? `BAG-${7731 + idx * 19}` : undefined),
            cartonBoxId: ord.cartonBoxId || (isPackedOrLater ? `CTN-${9042 + idx * 23}` : undefined),
            packedAt: ord.packedAt || (isPackedOrLater ? ord.createdAt : undefined),
            customer: {
              ...ord.customer,
              name: cleanCustomerName(ord.customer?.name),
              area: cleanArea,
              city: cleanCity,
              pincode: cleanPincode,
              coordinates: cleanCustCoords,
            },
          };
        });
      } catch {
        return INITIAL_ORDERS;
      }
    }
    return INITIAL_ORDERS;
  });

  const [stockMovements, setStockMovements] = useState<StockMovement[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}stockMovements`);
    return saved ? JSON.parse(saved) : INITIAL_STOCK_MOVEMENTS;
  });

  const [campaigns, setCampaigns] = useState<FestiveCampaign[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}campaigns`);
    return saved ? JSON.parse(saved) : INITIAL_CAMPAIGNS;
  });

  const [coupons, setCoupons] = useState<Coupon[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}coupons`);
    return saved ? JSON.parse(saved) : INITIAL_COUPONS;
  });

  const [referralProgramConfig, setReferralProgramConfig] = useState<ReferralProgramConfig>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}referral_config`);
      return saved ? JSON.parse(saved) : INITIAL_REFERRAL_PROGRAM_CONFIG;
    } catch {
      return INITIAL_REFERRAL_PROGRAM_CONFIG;
    }
  });

  const [referralRecords, setReferralRecords] = useState<ReferralRecord[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}referral_records`);
      return saved ? JSON.parse(saved) : INITIAL_REFERRAL_RECORDS;
    } catch {
      return INITIAL_REFERRAL_RECORDS;
    }
  });

  const [promotionalPages, setPromotionalPages] = useState<PromotionalPage[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}promotional_pages`);
      return saved ? JSON.parse(saved) : INITIAL_PROMOTIONAL_PAGES;
    } catch {
      return INITIAL_PROMOTIONAL_PAGES;
    }
  });

  const [activePromotionalPage, setActivePromotionalPage] = useState<PromotionalPage | null>(null);

  // Anti-Fraud Incident Logs & Authoritative Server Clock Sync
  const [fraudIncidentLogs, setFraudIncidentLogs] = useState<FraudIncidentLog[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}fraud_incident_logs`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    syncServerClock();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        `${STORAGE_KEY_PREFIX}fraud_incident_logs`,
        JSON.stringify(fraudIncidentLogs.slice(0, 200))
      );
    } catch {
      // Ignore quota errors
    }
  }, [fraudIncidentLogs]);

  const recordFraudIncident = (params: {
    type: FraudIncidentType;
    severity: 'high' | 'medium';
    actorName?: string;
    actorPhone?: string;
    actorEmail?: string;
    summary: string;
    detail: string;
  }) => {
    const entry: FraudIncidentLog = {
      id: `frd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: params.type,
      severity: params.severity,
      actorName: params.actorName || currentUser?.name || 'Customer',
      actorPhone: params.actorPhone || currentUser?.phone,
      actorEmail: params.actorEmail || currentUser?.email,
      summary: params.summary,
      detail: params.detail,
      timestamp: new Date(getTrustedNowMs()).toISOString(),
    };
    setFraudIncidentLogs((prev) => [entry, ...prev].slice(0, 200));
  };

  const clearFraudIncidentLogs = () => {
    if (currentRole !== 'super_admin') return;
    setFraudIncidentLogs([]);
  };

  // Return, Refund, Replacement & Exchange Structure as per Category
  const [categoryReturnPolicies, setCategoryReturnPolicies] = useState<CategoryReturnPolicy[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}category_return_policies`);
      if (saved) {
        const parsed: CategoryReturnPolicy[] = JSON.parse(saved);
        const existingCatIds = new Set(parsed.map((p) => p.categoryId));
        const missing = INITIAL_CATEGORY_RETURN_POLICIES.filter((p) => !existingCatIds.has(p.categoryId));
        return missing.length > 0 ? [...parsed, ...missing] : parsed;
      }
      return INITIAL_CATEGORY_RETURN_POLICIES;
    } catch {
      return INITIAL_CATEGORY_RETURN_POLICIES;
    }
  });

  const [returnExchangeRequests, setReturnExchangeRequests] = useState<ReturnExchangeRequest[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}return_exchange_requests`);
      return saved ? JSON.parse(saved) : INITIAL_RETURN_EXCHANGE_REQUESTS;
    } catch {
      return INITIAL_RETURN_EXCHANGE_REQUESTS;
    }
  });

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}category_return_policies`, JSON.stringify(categoryReturnPolicies));
  }, [categoryReturnPolicies]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}return_exchange_requests`, JSON.stringify(returnExchangeRequests));
  }, [returnExchangeRequests]);

  const [chatbotAiSettings, setChatbotAiSettings] = useState<ChatbotAiSettings>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}chatbot_ai_settings`);
      if (saved) {
        const parsed: ChatbotAiSettings = JSON.parse(saved);
        return {
          ...INITIAL_CHATBOT_AI_SETTINGS,
          ...parsed,
          knowledgeBase: Array.isArray(parsed.knowledgeBase) && parsed.knowledgeBase.length > 0
            ? parsed.knowledgeBase
            : INITIAL_CHATBOT_KNOWLEDGE_BASE,
        };
      }
      return INITIAL_CHATBOT_AI_SETTINGS;
    } catch {
      return INITIAL_CHATBOT_AI_SETTINGS;
    }
  });

  const [settings, setSettings] = useState<StoreSettings>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}settings`);
    if (saved) {
      try {
        const parsed: StoreSettings = JSON.parse(saved);
        const hydrated: StoreSettings = {
          ...INITIAL_SETTINGS,
          ...parsed,
          codExtraChargeEnabled:
            parsed.codExtraChargeEnabled !== undefined
              ? parsed.codExtraChargeEnabled
              : INITIAL_SETTINGS.codExtraChargeEnabled,
          codExtraChargeType: parsed.codExtraChargeType || INITIAL_SETTINGS.codExtraChargeType,
          codExtraChargeValue:
            parsed.codExtraChargeValue !== undefined
              ? parsed.codExtraChargeValue
              : INITIAL_SETTINGS.codExtraChargeValue,
          prepaidDiscountEnabled:
            parsed.prepaidDiscountEnabled !== undefined
              ? parsed.prepaidDiscountEnabled
              : INITIAL_SETTINGS.prepaidDiscountEnabled,
          prepaidDiscountType: parsed.prepaidDiscountType || INITIAL_SETTINGS.prepaidDiscountType,
          prepaidDiscountValue:
            parsed.prepaidDiscountValue !== undefined
              ? parsed.prepaidDiscountValue
              : INITIAL_SETTINGS.prepaidDiscountValue,
          prepaidMaxDiscountAmount:
            parsed.prepaidMaxDiscountAmount !== undefined
              ? parsed.prepaidMaxDiscountAmount
              : INITIAL_SETTINGS.prepaidMaxDiscountAmount,
        };
        if (hydrated.city?.toLowerCase().includes('lucknow') || hydrated.pincode?.startsWith('226')) {
          return {
            ...hydrated,
            address: INITIAL_SETTINGS.address,
            city: INITIAL_SETTINGS.city,
            state: INITIAL_SETTINGS.state,
            pincode: INITIAL_SETTINGS.pincode,
            serviceablePincodes: Array.from(
              new Set([...INITIAL_SETTINGS.serviceablePincodes, ...(hydrated.serviceablePincodes || [])])
            ),
          };
        }
        return hydrated;
      } catch {
        return INITIAL_SETTINGS;
      }
    }
    return INITIAL_SETTINGS;
  });

  const [currentUser, setCurrentUser] = useState<UserProfile>(() => {
    const savedAuth = localStorage.getItem(`${STORAGE_KEY_PREFIX}isAuthenticated`);
    let isAuth = false;
    try {
      isAuth = savedAuth !== null ? Boolean(JSON.parse(savedAuth)) : false;
    } catch {
      isAuth = false;
    }
    if (!isAuth) {
      return GUEST_USER_PROFILE;
    }
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}user`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (!parsed || !parsed.id || parsed.id === 'guest') {
          return GUEST_USER_PROFILE;
        }
        const rawAddresses: Address[] = Array.isArray(parsed.savedAddresses) ? parsed.savedAddresses : [];
        const sanitizedAddresses: Address[] = rawAddresses.map((addr, idx) => {
          const isLegacyLucknow =
            isLegacyOrInvalidCoord(addr.coordinates) ||
            /hazratganj|gomti|lucknow|alambagh|indira|mahanagar/i.test(
              `${addr.area || ''} ${addr.city || ''} ${addr.addressLine || ''}`
            ) ||
            addr.pincode?.startsWith('226');

          if (isLegacyLucknow) {
            return idx === 0
              ? {
                  ...INITIAL_USER.savedAddresses[0],
                  fullName: cleanCustomerName(parsed.name) || parsed.name || '',
                  phone: parsed.phone || '',
                }
              : {
                  ...(INITIAL_USER.savedAddresses[1] || INITIAL_USER.savedAddresses[0]),
                  fullName: cleanCustomerName(parsed.name) || parsed.name || '',
                  phone: parsed.phone || '',
                };
          }
          return addr;
        });

        return {
          ...parsed,
          name: cleanCustomerName(parsed.name),
          savedAddresses: sanitizedAddresses,
        };
      } catch {
        return GUEST_USER_PROFILE;
      }
    }
    return GUEST_USER_PROFILE;
  });

  const [currentRole, setCurrentRoleState] = useState<Role>(() => {
    const savedAuth = localStorage.getItem(`${STORAGE_KEY_PREFIX}isAuthenticated`);
    const isAuth = savedAuth !== null ? JSON.parse(savedAuth) : false;
    if (!isAuth) return 'customer';
    const savedUser = localStorage.getItem(`${STORAGE_KEY_PREFIX}user`);
    if (savedUser) {
      try {
        const parsed = JSON.parse(savedUser);
        if (parsed?.role && parsed.role !== 'super_admin') {
          return parsed.role;
        }
      } catch {}
    }
    const savedRole = localStorage.getItem(`${STORAGE_KEY_PREFIX}currentRole`) as Role | null;
    return savedRole || 'customer';
  });

  // Strict role guard: only super_admin accounts can switch to super_admin or preview other roles
  const setCurrentRole = (nextRole: Role) => {
    if (currentUser.role !== 'super_admin' && nextRole !== currentUser.role && nextRole !== 'customer') {
      return;
    }
    setCurrentRoleState(nextRole);
    if (nextRole !== 'customer') {
      setIsOperationalView(true);
    }
  };
  const [wishlist, setWishlist] = useState<string[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}wishlist`);
    return saved ? JSON.parse(saved) : ['prod-001', 'prod-006'];
  });

  // User Accounts & Authentication State
  const [accounts, setAccounts] = useState<UserAccount[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}accounts`);
    if (saved) {
      try {
        const parsed: UserAccount[] = JSON.parse(saved);
        const mapped = parsed.map((acc) => {
          const matchedInitial = INITIAL_ACCOUNTS.find((ia) => ia.id === acc.id);
          const baseStatus: AccountStatus =
            acc.accountStatus ||
            matchedInitial?.accountStatus ||
            (acc.isActive === false ? 'suspended' : 'active');
          return {
            ...matchedInitial,
            ...acc,
            accountStatus: baseStatus,
            sanction: acc.sanction || matchedInitial?.sanction,
            sanctionHistory:
              acc.sanctionHistory ||
              matchedInitial?.sanctionHistory ||
              (acc.sanction ? [acc.sanction] : matchedInitial?.sanction ? [matchedInitial.sanction] : []),
          };
        });

        const existingIds = new Set(mapped.map((a) => a.id));
        const missingInitials = INITIAL_ACCOUNTS.filter((ia) => !existingIds.has(ia.id));
        return [...mapped, ...missingInitials];
      } catch {
        return INITIAL_ACCOUNTS;
      }
    }
    return INITIAL_ACCOUNTS;
  });

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}isAuthenticated`);
    return saved !== null ? JSON.parse(saved) : false;
  });

  // Multi-Outlet Management States
  const [outlets, setOutlets] = useState<Outlet[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}outlets`);
    if (saved) {
      try {
        const parsed: Outlet[] = JSON.parse(saved);
        const mapped = parsed.map((out, idx) => {
          const seedOutlet = INITIAL_OUTLETS.find((s) => s.id === out.id) || INITIAL_OUTLETS[idx] || INITIAL_OUTLETS[0];
          const hasLegacyCoords = isLegacyOrInvalidCoord(out.coordinates);
          const hasLegacyCity = /lucknow|hazratganj|gomti|alambagh|indira|chowk/i.test(`${out.city || ''} ${out.name || ''}`);
          const validRadius =
            typeof out.deliveryRadiusKm === 'number' && out.deliveryRadiusKm >= 1
              ? out.deliveryRadiusKm
              : seedOutlet.deliveryRadiusKm || 15;

          const baseStoreType = out.storeType || seedOutlet?.storeType || 'electronics_superstore';
          const baseOrderAcceptanceConfig =
            out.orderAcceptanceConfig || seedOutlet?.orderAcceptanceConfig || getDefaultOrderAcceptanceConfig(baseStoreType);
          const baseDeliveryPromise =
            out.deliveryTimePromise || seedOutlet?.deliveryTimePromise || baseOrderAcceptanceConfig.deliveryTimePromise;
          const preservedPolygons = Array.isArray(out.deliveryPolygons) ? out.deliveryPolygons : undefined;
          const preservedBoundaryMode = out.deliveryBoundaryMode;

          if (hasLegacyCoords || hasLegacyCity) {
            return {
              ...seedOutlet,
              ...out,
              storeType: baseStoreType,
              deliveryTimePromise: baseDeliveryPromise,
              orderAcceptanceConfig: baseOrderAcceptanceConfig,
              name: hasLegacyCity ? seedOutlet.name : out.name,
              code: out.code?.includes('LKO') ? seedOutlet.code : out.code,
              address: hasLegacyCity ? seedOutlet.address : out.address,
              city: seedOutlet.city,
              state: seedOutlet.state,
              pincode: out.pincode?.startsWith('226') ? seedOutlet.pincode : out.pincode,
              coordinates: seedOutlet.coordinates,
              serviceablePincodes: Array.from(
                new Set([
                  ...seedOutlet.serviceablePincodes,
                  ...(out.serviceablePincodes || []).filter((p) => !p.startsWith('226')),
                ])
              ),
              deliveryRadiusKm: validRadius,
              deliveryBoundaryMode: preservedBoundaryMode,
              deliveryPolygons: preservedPolygons,
            };
          }

          return {
            ...seedOutlet,
            ...out,
            storeType: baseStoreType,
            deliveryTimePromise: baseDeliveryPromise,
            orderAcceptanceConfig: baseOrderAcceptanceConfig,
            coordinates: out.coordinates || seedOutlet.coordinates,
            deliveryRadiusKm: validRadius,
            deliveryBoundaryMode: preservedBoundaryMode,
            deliveryPolygons: preservedPolygons,
          };
        });

        // Ensure all 6 distinct store verticals from INITIAL_OUTLETS are present
        const existingIds = new Set(mapped.map((o) => o.id));
        const missingSeeds = INITIAL_OUTLETS.filter((s) => !existingIds.has(s.id));
        return [...mapped, ...missingSeeds];
      } catch {
        return INITIAL_OUTLETS;
      }
    }
    return INITIAL_OUTLETS;
  });

  const [activeOutletId, setActiveOutletId] = useState<string>(() => {
    return localStorage.getItem(`${STORAGE_KEY_PREFIX}activeOutletId`) || 'out_hazratganj';
  });

  const [customerLocation, setCustomerLocationState] = useState<CustomerSelectedLocation | null>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}customer_location`);
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
        return parsed as CustomerSelectedLocation;
      }
      return null;
    } catch {
      return null;
    }
  });

  const [savedLocations, setSavedLocations] = useState<SavedFavoriteLocation[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}saved_locations`);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? (parsed as SavedFavoriteLocation[]) : [];
    } catch {
      return [];
    }
  });

  const [ownershipModels, setOwnershipModels] = useState<OutletOwnershipRules[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}ownershipModels`);
    return saved ? JSON.parse(saved) : INITIAL_OWNERSHIP_MODELS;
  });

  const [businessCategories, setBusinessCategories] = useState<BusinessCategory[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}businessCategories`);
      if (saved) {
        const parsed: BusinessCategory[] = JSON.parse(saved);
        const existingIds = new Set(parsed.map((c) => c.id));
        const missing = INITIAL_BUSINESS_CATEGORIES.filter((c) => !existingIds.has(c.id));
        return missing.length > 0 ? [...parsed, ...missing] : parsed;
      }
      return INITIAL_BUSINESS_CATEGORIES;
    } catch {
      return INITIAL_BUSINESS_CATEGORIES;
    }
  });

  const [participants, setParticipants] = useState<Participant[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}participants`);
    return saved ? JSON.parse(saved) : INITIAL_PARTICIPANTS;
  });

  const [payoutItems, setPayoutItems] = useState<PayoutItem[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}payoutItems`);
    return saved ? JSON.parse(saved) : INITIAL_PAYOUT_ITEMS;
  });

  const [financialLedger, setFinancialLedger] = useState<FinancialLedgerEntry[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}financialLedger`);
    return saved ? JSON.parse(saved) : INITIAL_LEDGER_ENTRIES;
  });

  const [storeChargeSettings, setStoreChargeSettings] = useState<StoreChargeSettings>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}storeChargeSettings`);
      return saved ? { ...DEFAULT_STORE_CHARGE_SETTINGS, ...JSON.parse(saved) } : DEFAULT_STORE_CHARGE_SETTINGS;
    } catch {
      return DEFAULT_STORE_CHARGE_SETTINGS;
    }
  });

  const [storePayoutRequests, setStorePayoutRequests] = useState<StorePayoutRequest[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}storePayoutRequests`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}storeChargeSettings`, JSON.stringify(storeChargeSettings));
  }, [storeChargeSettings]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}storePayoutRequests`, JSON.stringify(storePayoutRequests));
  }, [storePayoutRequests]);

  const [barcodeRecords, setBarcodeRecords] = useState<ProductBarcodeRecord[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}barcodeRecords`);
    return saved ? JSON.parse(saved) : INITIAL_BARCODE_RECORDS;
  });

  const [stockTransfers, setStockTransfers] = useState<StockTransfer[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}stockTransfers`);
    return saved ? JSON.parse(saved) : INITIAL_STOCK_TRANSFERS;
  });

  const [franchiseAgreements, setFranchiseAgreements] = useState<FranchiseAgreement[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}franchiseAgreements`);
    return saved ? JSON.parse(saved) : INITIAL_FRANCHISE_AGREEMENTS;
  });

  // MODULE 4: Admin Branding & Theme Manager
  const [brandingSettings, setBrandingSettings] = useState<BrandingSettings>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}brandingSettings`);
    return saved ? JSON.parse(saved) : INITIAL_BRANDING_SETTINGS;
  });

  const [brandingHistory, setBrandingHistory] = useState<BrandingHistoryEntry[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}brandingHistory`);
    return saved ? JSON.parse(saved) : INITIAL_BRANDING_HISTORY;
  });

  // MODULE 5: Business Rules & Policy Builder
  const [businessRules, setBusinessRules] = useState<BusinessRule[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}businessRules`);
    return saved ? JSON.parse(saved) : INITIAL_BUSINESS_RULES;
  });

  // MODULE 6: Document Centre
  const [platformDocuments, setPlatformDocuments] = useState<PlatformDocument[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}platformDocuments`);
    return saved ? JSON.parse(saved) : INITIAL_DOCUMENTS;
  });

  // MODULE 7 & 8: Verified Product Reviews
  const [productReviews, setProductReviews] = useState<ProductReview[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}productReviews`);
    return saved ? JSON.parse(saved) : INITIAL_VERIFIED_REVIEWS;
  });

  // MODULE 9: User Trust Segmentation & Appeals
  const [trustProfiles, setTrustProfiles] = useState<TrustProfile[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}trustProfiles`);
    return saved ? JSON.parse(saved) : INITIAL_TRUST_PROFILES;
  });

  const [trustAppeals, setTrustAppeals] = useState<TrustAppeal[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}trustAppeals`);
    return saved ? JSON.parse(saved) : [];
  });

  // MODULE 10: Shop & Outlet Performance
  const [shopPerformances, setShopPerformances] = useState<ShopOutletPerformanceMetric[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}shopPerformances`);
    return saved ? JSON.parse(saved) : INITIAL_SHOP_PERFORMANCES;
  });

  // MODULE 1, 2 & 3: Payments & WhatsApp Review
  const [paymentTransactions, setPaymentTransactions] = useState<PaymentTransactionRecord[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}paymentTransactions`);
    return saved ? JSON.parse(saved) : [];
  });

  // 15-Day Transaction Retention & Daily Auto-Delete Cancelled Transactions Stats
  const [transactionRetentionStats, setTransactionRetentionStats] = useState<{
    retentionDays: number;
    lastDailySweepDate: string;
    lastSweepAt: string;
    cancelledPurgedTotal: number;
    expiredBeyond15DaysPurgedTotal: number;
    lastRunCancelledPurged: number;
    lastRunExpiredPurged: number;
  }>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}txn_retention_stats_v1`);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {
      retentionDays: 15,
      lastDailySweepDate: '',
      lastSweepAt: new Date().toISOString(),
      cancelledPurgedTotal: 0,
      expiredBeyond15DaysPurgedTotal: 0,
      lastRunCancelledPurged: 0,
      lastRunExpiredPurged: 0,
    };
  });

  useEffect(() => {
    safeLocalStorageSetItem(
      `${STORAGE_KEY_PREFIX}txn_retention_stats_v1`,
      JSON.stringify(transactionRetentionStats)
    );
  }, [transactionRetentionStats]);

  const runTransactionRetentionSweep = (
    purgeAllCancelledNow: boolean = false
  ): { cancelledPurged: number; expiredPurged: number; message: string } => {
    const RETENTION_MS = 15 * 24 * 60 * 60 * 1000;
    const nowMs = Date.now();
    const cutoff15Ms = nowMs - RETENTION_MS;
    const todayKey = new Date(nowMs).toISOString().slice(0, 10);

    const parseTs = (iso?: string): number => {
      if (!iso) return nowMs;
      const ms = new Date(iso).getTime();
      return Number.isNaN(ms) ? nowMs : ms;
    };

    const isBeforeToday = (iso?: string): boolean => {
      if (!iso) return false;
      return iso.slice(0, 10) < todayKey;
    };

    let cancelledPurged = 0;
    let expiredPurged = 0;

    // 1. Orders: auto-delete cancelled transactions every day & retain only last 15 days
    const nextOrders = orders.filter((ord) => {
      const ts = parseTs(ord.createdAt);
      const isCancelled = ord.orderStatus === 'cancelled';
      if (isCancelled && (purgeAllCancelledNow || isBeforeToday(ord.createdAt))) {
        cancelledPurged += 1;
        return false;
      }
      if (ts < cutoff15Ms) {
        expiredPurged += 1;
        return false;
      }
      return true;
    });
    if (nextOrders.length !== orders.length) {
      setOrders(nextOrders);
    }

    // 2. Payment Transactions: auto-delete cancelled/failed daily & retain only 15 days
    const nextPaymentTxns = paymentTransactions.filter((txn) => {
      const ts = parseTs(txn.createdAt);
      const isCancelled =
        txn.status === 'payment_failed' ||
        txn.status === 'payment_expired' ||
        txn.status === 'refunded';
      if (isCancelled && (purgeAllCancelledNow || isBeforeToday(txn.createdAt))) {
        cancelledPurged += 1;
        return false;
      }
      if (ts < cutoff15Ms) {
        expiredPurged += 1;
        return false;
      }
      return true;
    });
    if (nextPaymentTxns.length !== paymentTransactions.length) {
      setPaymentTransactions(nextPaymentTxns);
    }

    // 3. JE Cash Wallet Transactions: retain only 15 days
    const nextJeCashTxns = jeCashTransactions.filter((txn) => {
      const ts = parseTs(txn.timestamp);
      if (ts < cutoff15Ms) {
        expiredPurged += 1;
        return false;
      }
      return true;
    });
    if (nextJeCashTxns.length !== jeCashTransactions.length) {
      setJeCashTransactions(nextJeCashTxns);
    }

    // 4. WMS Transaction Logs: retain only 15 days
    const nextWmsLogs = wmsTransactionLogs.filter((log) => {
      const ts = parseTs(log.timestamp);
      if (ts < cutoff15Ms) {
        expiredPurged += 1;
        return false;
      }
      return true;
    });
    if (nextWmsLogs.length !== wmsTransactionLogs.length) {
      setWmsTransactionLogs(nextWmsLogs);
    }

    // 5. Payout Ledger Items: auto-delete cancelled/failed/reversed daily & retain only 15 days
    const nextPayoutItems = payoutItems.filter((item) => {
      const ts = parseTs(item.createdAt);
      const isCancelled = item.status === 'failed' || item.status === 'reversed';
      if (isCancelled && (purgeAllCancelledNow || isBeforeToday(item.createdAt))) {
        cancelledPurged += 1;
        return false;
      }
      if (ts < cutoff15Ms) {
        expiredPurged += 1;
        return false;
      }
      return true;
    });
    if (nextPayoutItems.length !== payoutItems.length) {
      setPayoutItems(nextPayoutItems);
    }

    const nowIso = new Date(nowMs).toISOString();
    setTransactionRetentionStats((prev) => ({
      retentionDays: 15,
      lastDailySweepDate: todayKey,
      lastSweepAt: nowIso,
      cancelledPurgedTotal: prev.cancelledPurgedTotal + cancelledPurged,
      expiredBeyond15DaysPurgedTotal: prev.expiredBeyond15DaysPurgedTotal + expiredPurged,
      lastRunCancelledPurged: cancelledPurged,
      lastRunExpiredPurged: expiredPurged,
    }));

    return {
      cancelledPurged,
      expiredPurged,
      message:
        cancelledPurged > 0 || expiredPurged > 0
          ? `Retention sweep complete: ${cancelledPurged} cancelled & ${expiredPurged} expired (>15 days) transaction(s) removed.`
          : 'All transactions are already clean within the 15-day retention window with no pending cancelled records.',
    };
  };

  // Automatic Daily Cancelled Purge & 15-Day Transaction Retention Enforcement
  useEffect(() => {
    const checkAndRunDailySweep = () => {
      const todayKey = new Date().toISOString().slice(0, 10);
      if (transactionRetentionStats.lastDailySweepDate !== todayKey) {
        runTransactionRetentionSweep(true);
      }
    };
    checkAndRunDailySweep();
    const timer = window.setInterval(checkAndRunDailySweep, 60 * 60 * 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [whatsAppPaymentSubmissions, setWhatsAppPaymentSubmissions] = useState<WhatsAppPaymentSubmission[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}whatsAppSubmissions`);
    return saved ? JSON.parse(saved) : INITIAL_WHATSAPP_SUBMISSIONS;
  });

  const [activeUpiSession, setActiveUpiSession] = useState<DynamicUpiQrSession | null>(null);

  // Delivery Pincodes & Coverage Zones (Any or specific store)
  const [deliveryZones, setDeliveryZones] = useState<DeliveryPincodeZone[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}deliveryZones`);
    return saved ? JSON.parse(saved) : INITIAL_DELIVERY_ZONES;
  });

  // Bulk Order Volume Discounts & Rules Engine
  const [bulkDiscountRules, setBulkDiscountRules] = useState<BulkDiscountRule[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}bulkDiscountRules`);
    return saved ? JSON.parse(saved) : INITIAL_BULK_DISCOUNT_RULES;
  });

  // 100% Configurable Homepage Layout (9 sections: brand, sale, category, price, combo, offer, activity, like, festive)
  const [homepageSettings, setHomepageSettings] = useState<HomepageMasterSettings>(() => {
    return loadStoredHomepageSettings();
  });

  const [activeBudgetFilter, setActiveBudgetFilter] = useState<number | null>(null);
  const [activeActivityFilter, setActiveActivityFilter] = useState<string | null>(null);

  const [productLikes, setProductLikes] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem(HOMEPAGE_LIKES_STORAGE_KEY);
      return saved
        ? JSON.parse(saved)
        : {
            'prod-001': 342,
            'prod-002': 518,
            'prod-003': 289,
            'prod-004': 415,
            'prod-005': 198,
            'prod-006': 672,
            'prod-007': 310,
            'prod-008': 245,
            'prod-009': 380,
          };
    } catch {
      return { 'prod-001': 342, 'prod-002': 518, 'prod-003': 289 };
    }
  });

  const [userLikedProducts, setUserLikedProducts] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('je_user_liked_products');
      return saved ? JSON.parse(saved) : ['prod-002', 'prod-006'];
    } catch {
      return ['prod-002', 'prod-006'];
    }
  });

  // Automated Festival Homepage Campaigns (Supabase with resilient local cache fallback)
  const [festivalCampaigns, setFestivalCampaigns] = useState<FestivalCampaignRecord[]>(() => {
    try {
      const saved = localStorage.getItem('je_festival_campaigns_v2');
      return saved ? JSON.parse(saved) : INITIAL_FESTIVAL_CAMPAIGNS;
    } catch {
      return INITIAL_FESTIVAL_CAMPAIGNS;
    }
  });

  const [activeFestivalCampaign, setActiveFestivalCampaign] = useState<FestivalCampaignRecord | null>(() => {
    return selectActiveFestivalCampaign(INITIAL_FESTIVAL_CAMPAIGNS, new Date());
  });

  const [previewFestivalCampaign, setPreviewFestivalCampaign] = useState<FestivalCampaignRecord | null>(null);

  const refreshFestivalCampaigns = async () => {
    try {
      const data = await fetchFestivalCampaigns();
      setFestivalCampaigns(data);
      const active = selectActiveFestivalCampaign(data, new Date());
      setActiveFestivalCampaign(active);
    } catch (err) {
      console.warn('Failed to refresh festival campaigns:', err);
    }
  };

  useEffect(() => {
    refreshFestivalCampaigns();

    const interval = setInterval(() => {
      setActiveFestivalCampaign(selectActiveFestivalCampaign(festivalCampaigns, new Date()));
    }, 60000);

    const onFocus = () => {
      refreshFestivalCampaigns();
    };
    window.addEventListener('focus', onFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  // Multiple Payment Gateways Management (Activate / Deactivate / Configure)
  const [paymentGateways, setPaymentGateways] = useState<PaymentGatewayConfig[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}paymentGateways_v2`);
      if (saved) {
        let parsed: PaymentGatewayConfig[] = JSON.parse(saved);
        // Ensure all default gateways (including store_pickup_pay, je_cash, cod, upi_qr) exist
        const missingGateways = INITIAL_PAYMENT_GATEWAYS.filter(
          (initGw) => !parsed.some((g) => g.provider === initGw.provider || g.id === initGw.id)
        );
        if (missingGateways.length > 0) {
          parsed = [...parsed, ...missingGateways];
        }
        return parsed;
      }
      return INITIAL_PAYMENT_GATEWAYS;
    } catch {
      return INITIAL_PAYMENT_GATEWAYS;
    }
  });

  // JE Cash (Store Wallet) Transactions Ledger & Passbook
  const [jeCashTransactions, setJeCashTransactions] = useState<JeCashTransaction[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}jeCashTransactions_v1`);
      return saved ? JSON.parse(saved) : INITIAL_JE_CASH_TRANSACTIONS;
    } catch {
      return INITIAL_JE_CASH_TRANSACTIONS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}jeCashTransactions_v1`, JSON.stringify(jeCashTransactions));
    } catch {}
  }, [jeCashTransactions]);

  const [paymentGatewayAuditLogs, setPaymentGatewayAuditLogs] = useState<PaymentGatewayAuditLog[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}gatewayAuditLogs`);
      return saved ? JSON.parse(saved) : INITIAL_GATEWAY_AUDIT_LOGS;
    } catch {
      return INITIAL_GATEWAY_AUDIT_LOGS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}paymentGateways_v2`, JSON.stringify(paymentGateways));
    } catch {}
  }, [paymentGateways]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}gatewayAuditLogs`, JSON.stringify(paymentGatewayAuditLogs));
    } catch {}
  }, [paymentGatewayAuditLogs]);

  // Maha Sale Participation & Live Flash Deals
  const [mahaSaleParticipations, setMahaSaleParticipations] = useState<MahaSaleParticipation[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}maha_sales_v2`);
      if (saved) {
        const parsed: MahaSaleParticipation[] = JSON.parse(saved);
        const existingIds = new Set(parsed.map((p) => p.id));
        const missing = INITIAL_MAHA_SALE_PARTICIPATIONS.filter((p) => !existingIds.has(p.id));
        return missing.length > 0 ? [...parsed, ...missing] : parsed;
      }
      return INITIAL_MAHA_SALE_PARTICIPATIONS;
    } catch {
      return INITIAL_MAHA_SALE_PARTICIPATIONS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}maha_sales_v2`, JSON.stringify(mahaSaleParticipations));
    } catch {}
  }, [mahaSaleParticipations]);

  // Maha Sale Slots State (Created by Super Admin, participated by Stores)
  const [mahaSaleSlots, setMahaSaleSlots] = useState<MahaSaleSlot[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}maha_sale_slots_v1`);
      if (saved) {
        const parsed: MahaSaleSlot[] = JSON.parse(saved);
        const existingIds = new Set(parsed.map((s) => s.id));
        const missing = INITIAL_MAHA_SALE_SLOTS.filter((s) => !existingIds.has(s.id));
        return missing.length > 0 ? [...parsed, ...missing] : parsed;
      }
      return INITIAL_MAHA_SALE_SLOTS;
    } catch {
      return INITIAL_MAHA_SALE_SLOTS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}maha_sale_slots_v1`, JSON.stringify(mahaSaleSlots));
    } catch {}
  }, [mahaSaleSlots]);

  // Promotion Types (Admin only create/edit/delete)
  const [promotionTypes, setPromotionTypes] = useState<PromotionType[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}promo_types_v1`);
      if (saved) {
        const parsed: PromotionType[] = JSON.parse(saved);
        const existingIds = new Set(parsed.map((t) => t.id));
        const missing = INITIAL_PROMOTION_TYPES.filter((t) => !existingIds.has(t.id));
        return missing.length > 0 ? [...parsed, ...missing] : parsed;
      }
      return INITIAL_PROMOTION_TYPES;
    } catch {
      return INITIAL_PROMOTION_TYPES;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}promo_types_v1`, JSON.stringify(promotionTypes));
    } catch {}
  }, [promotionTypes]);

  // Promotion Slots (Admin only create/edit/delete)
  const [promotionSlots, setPromotionSlots] = useState<PromotionSlot[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}promo_slots_v1`);
      if (saved) {
        const parsed: PromotionSlot[] = JSON.parse(saved);
        const existingIds = new Set(parsed.map((s) => s.id));
        const missing = INITIAL_PROMOTION_SLOTS.filter((s) => !existingIds.has(s.id));
        return missing.length > 0 ? [...parsed, ...missing] : parsed;
      }
      return INITIAL_PROMOTION_SLOTS;
    } catch {
      return INITIAL_PROMOTION_SLOTS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}promo_slots_v1`, JSON.stringify(promotionSlots));
    } catch {}
  }, [promotionSlots]);

  // Store Slot Product Banners (Store participates with one-by-one product + banner with add/edit/delete)
  const [storeSlotProductBanners, setStoreSlotProductBanners] = useState<StoreSlotProductBanner[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}store_slot_banners_v1`);
      if (saved) {
        const parsed: StoreSlotProductBanner[] = JSON.parse(saved);
        const existingIds = new Set(parsed.map((b) => b.id));
        const missing = INITIAL_STORE_SLOT_BANNERS.filter((b) => !existingIds.has(b.id));
        return missing.length > 0 ? [...parsed, ...missing] : parsed;
      }
      return INITIAL_STORE_SLOT_BANNERS;
    } catch {
      return INITIAL_STORE_SLOT_BANNERS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}store_slot_banners_v1`, JSON.stringify(storeSlotProductBanners));
    } catch {}
  }, [storeSlotProductBanners]);

  // JE Assured 4-Pillar SOP Eligibility Configuration & Store Promotion Requests
  const [jeAssuredSopConfig, setJeAssuredSopConfig] = useState<JeAssuredSopConfig>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}je_assured_sop_v1`);
      return saved ? { ...INITIAL_JE_ASSURED_SOP_CONFIG, ...JSON.parse(saved) } : INITIAL_JE_ASSURED_SOP_CONFIG;
    } catch {
      return INITIAL_JE_ASSURED_SOP_CONFIG;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}je_assured_sop_v1`, JSON.stringify(jeAssuredSopConfig));
    } catch {}
  }, [jeAssuredSopConfig]);

  const [storePromotionRequests, setStorePromotionRequests] = useState<StorePromotionRequest[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}store_promo_requests_v1`);
      if (saved) {
        const parsed: StorePromotionRequest[] = JSON.parse(saved);
        const existingIds = new Set(parsed.map((r) => r.id));
        const missing = INITIAL_STORE_PROMOTION_REQUESTS.filter((r) => !existingIds.has(r.id));
        return missing.length > 0 ? [...parsed, ...missing] : parsed;
      }
      return INITIAL_STORE_PROMOTION_REQUESTS;
    } catch {
      return INITIAL_STORE_PROMOTION_REQUESTS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}store_promo_requests_v1`, JSON.stringify(storePromotionRequests));
    } catch {}
  }, [storePromotionRequests]);

  const activePaymentGateways = useMemo(() => {
    return paymentGateways
      .filter((gw) => gw.isActive)
      .sort((a, b) => a.displayPriority - b.displayPriority);
  }, [paymentGateways]);

  // StudioOS Live Customer Executive Chat Escalation State
  const [customerChatSessions, setCustomerChatSessions] = useState<CustomerExecutiveChatSession[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}customer_exec_chats_v1`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    const now = new Date();
    const tenMinsAgo = new Date(now.getTime() - 10 * 60000).toISOString();
    const sixtyFiveMinsAgo = new Date(now.getTime() - 65 * 60000).toISOString();
    const fiveMinsAgo = new Date(now.getTime() - 5 * 60000).toISOString();
    const sampleAbandonedItems: AbandonedCartSnapshotItem[] = [
      {
        productId: 'prod-002',
        productName: 'boAt Airdopes 141 ANC True Wireless Earbuds',
        sku: 'JE-AU-BOAT-141',
        quantity: 1,
        unitPrice: 1299,
      },
      {
        productId: 'prod-003',
        productName: 'Anker PowerPort III 65W GaN Fast Wall Charger',
        sku: 'JE-CH-AN-65W',
        quantity: 1,
        unitPrice: 2199,
      },
    ];
    return [
      {
        id: 'CHAT-2026-1002',
        customerId: 'cust_demo_02',
        customerName: 'Priya Nair',
        customerPhone: '+91 98204 77612',
        customerWhatsappNumber: '+91 98204 77612',
        isMobileOnWhatsapp: true,
        customerEmail: 'priya.nair@example.com',
        topic: 'abandoned_cart',
        status: 'waiting_for_executive',
        createdAt: fiveMinsAgo,
        updatedAt: fiveMinsAgo,
        abandonedCartItems: sampleAbandonedItems,
        abandonedCartTotal: 3498,
        cartAbandonedAt: sixtyFiveMinsAgo,
        botNudgeSentAt: fiveMinsAgo,
        escalatedReason: 'cart_no_response_5m',
        premadeWhatsappMessage: generateAbandonedCartWhatsAppMessage({
          customerName: 'Priya Nair',
          storeName: 'Javed Electronics',
          items: sampleAbandonedItems,
          cartTotal: 3498,
          supportPhone: '+91 98390 12345',
        }),
        messages: [
          {
            id: 'msg_abnd_1',
            sender: 'bot',
            senderName: 'Javed Support AI',
            text: 'Hi Priya! You added boAt Airdopes 141 ANC (JE-AU-BOAT-141) & Anker 65W GaN Charger (JE-CH-AN-65W) to your cart 1 hour ago. Would you like help completing your checkout?',
            timestamp: new Date(now.getTime() - 5 * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
          {
            id: 'msg_abnd_2',
            sender: 'system',
            senderName: 'Auto-Escalation Engine',
            text: 'Customer did not respond within 5 minutes of chatbot cart reminder. Automatically connected to Chat Executive with pre-made WhatsApp outreach message.',
            timestamp: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ],
      },
      {
        id: 'CHAT-2026-1001',
        customerId: 'cust_demo_01',
        customerName: 'Aarav Sharma',
        customerPhone: '+91 98201 44510',
        customerWhatsappNumber: '+91 98201 44510',
        isMobileOnWhatsapp: true,
        customerEmail: 'aarav.sharma@example.com',
        topic: 'refund',
        status: 'waiting_for_executive',
        createdAt: tenMinsAgo,
        updatedAt: tenMinsAgo,
        messages: [
          {
            id: 'msg_seed_1',
            sender: 'customer',
            senderName: 'Aarav Sharma',
            text: 'Hi, I need an update on my refund for Order #JE-2026-000112.',
            timestamp: new Date(now.getTime() - 10 * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
          {
            id: 'msg_seed_2',
            sender: 'bot',
            senderName: 'Javed Support AI',
            text: 'I have connected your request regarding Refund to our StudioOS Customer Executive Desk. An executive will reply shortly.',
            timestamp: new Date(now.getTime() - 9 * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ],
      },
    ];
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}customer_exec_chats_v1`, JSON.stringify(customerChatSessions));
    } catch {}
  }, [customerChatSessions]);

  // Automated Storefront Notifications State (New Product, Price Drop, Sale Start, New Category, Abandoned Cart)
  const [storeNotifications, setStoreNotifications] = useState<StoreNotification[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}store_notifications_v1`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    const now = Date.now();
    return [
      {
        id: 'notif_seed_sale',
        type: 'sale_start',
        title: 'Festive & Maha Sale is LIVE!',
        message: 'Exclusive deals are now live across Mobiles, Audio, and Smart Appliances with express delivery.',
        createdAt: new Date(now - 25 * 60000).toISOString(),
        isRead: false,
        actionLabel: 'Explore Sale Deals',
      },
      {
        id: 'notif_seed_drop',
        type: 'price_drop',
        title: 'Price Drop: boAt Airdopes 141 ANC',
        message: 'Price dropped from ₹1,799 to ₹1,299! Grab yours before stock runs out.',
        createdAt: new Date(now - 55 * 60000).toISOString(),
        isRead: false,
        productId: 'prod-002',
        oldPrice: 1799,
        newPrice: 1299,
        actionLabel: 'View Deal',
      },
    ];
  });

  const [latestNotificationToast, setLatestNotificationToast] = useState<StoreNotification | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}store_notifications_v1`, JSON.stringify(storeNotifications.slice(0, 60)));
    } catch {}
  }, [storeNotifications]);

  const pushStoreNotification = (
    notif: Omit<StoreNotification, 'id' | 'createdAt' | 'isRead'>
  ): StoreNotification => {
    const created: StoreNotification = {
      ...notif,
      id: `notif_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
      createdAt: new Date().toISOString(),
      isRead: false,
    };
    setStoreNotifications((prev) => [created, ...prev].slice(0, 60));
    setLatestNotificationToast(created);

    // Trigger native browser notification if user has granted permission
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(created.title, { body: created.message });
      } catch {
        // ignore in restricted iframes
      }
    }
    return created;
  };

  useEffect(() => {
    if (!latestNotificationToast) return;
    const timer = setTimeout(() => {
      setLatestNotificationToast((curr) => (curr?.id === latestNotificationToast.id ? null : curr));
    }, 6500);
    return () => clearTimeout(timer);
  }, [latestNotificationToast]);

  const markNotificationRead = (id: string) => {
    setStoreNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  };

  const markAllNotificationsRead = () => {
    setStoreNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const clearStoreNotifications = () => {
    setStoreNotifications([]);
  };

  const dismissLatestNotificationToast = () => {
    setLatestNotificationToast(null);
  };

  // Abandoned Cart 1-Hour Chatbot Nudge + 5-Minute No-Response Executive Auto-Escalation State
  const [abandonedCartTracker, setAbandonedCartTracker] = useState<AbandonedCartTrackerState>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}abandoned_cart_tracker_v1`);
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      cartUpdatedAt: null,
      botReminderSentAt: null,
      customerRespondedAfterBot: false,
      escalatedToExecutiveAt: null,
      escalatedSessionId: null,
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}abandoned_cart_tracker_v1`, JSON.stringify(abandonedCartTracker));
    } catch {}
  }, [abandonedCartTracker]);

  // FBA Inbound Requests (FOCO / FOFO / Seller -> HubOS Receiving -> Auto GRN -> Pallet Putaway)
  const [fbaInboundRequests, setFbaInboundRequests] = useState<FbaInboundRequest[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}fba_inbound_requests_v1`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [
      {
        id: 'FBA-REQ-2026-1001',
        sourceOutletId: 'out_gomti_nagar',
        sourceOutletName: 'Gomti Nagar Tech Hub',
        sourceOwnershipModel: 'FOCO',
        targetHubId: 'hub_lucknow_central',
        targetHubName: 'Amausi Central HubOS',
        createdBy: 'Farhan Siddiqui (FOCO Store Manager)',
        createdAt: new Date(Date.now() - 2 * 3600000).toISOString(),
        status: 'pending_hub_assignment',
        notes: 'FOCO stock replenishment batch sent to HubOS for FullfilmentOS distribution.',
        items: [
          {
            id: 'fba_it_1001',
            productId: 'prod-001',
            sku: 'JE-MB-RN13P',
            barcode: '8901234567011',
            eanNumbers: ['8901234567011'],
            productName: 'Redmi Note 13 Pro 5G (8GB RAM, 256GB)',
            category: 'smartphones',
            expectedQty: 10,
            scannedQty: 0,
            acceptedQty: 0,
            rejectedShortQty: 0,
            rejectedDeqQty: 0,
            isScannedVerified: false,
          },
          {
            id: 'fba_it_1002',
            productId: 'prod-002',
            sku: 'JE-AU-AD141',
            barcode: '8901234567028',
            eanNumbers: ['8901234567028'],
            productName: 'boAt Airdopes 141 ANC TWS Earbuds',
            category: 'audio',
            expectedQty: 15,
            scannedQty: 0,
            acceptedQty: 0,
            rejectedShortQty: 0,
            rejectedDeqQty: 0,
            isScannedVerified: false,
          },
        ],
      },
    ];
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}fba_inbound_requests_v1`, JSON.stringify(fbaInboundRequests));
    } catch {}
  }, [fbaInboundRequests]);

  // UI / Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategoryRaw] = useState<ProductCategory | 'all'>('all');
  const [selectedSubCategory, setSelectedSubCategory] = useState<string | 'all'>('all');
  const [fullScreenCategory, setFullScreenCategory] = useState<ProductCategory | 'all' | null>(null);

  const setSelectedCategory = (cat: ProductCategory | 'all') => {
    setSelectedCategoryRaw(cat);
    setSelectedSubCategory('all');
  };

  const [selectedBrand, setSelectedBrand] = useState<string | 'all'>('all');
  const [sortBy, setSortBy] = useState<'featured' | 'price_low' | 'price_high' | 'rating' | 'discount'>('featured');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);

  // Modals state & Storefront-first home view state
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const [postLoginRedirectTarget, setPostLoginRedirectTarget] = useState<string | null>(null);
  const [orderSecurityNotice, setOrderSecurityNotice] = useState<string | null>(null);
  const [isOperationalView, setIsOperationalView] = useState<boolean>(false);
  const [isPartnerPortalOpen, setIsPartnerPortalOpen] = useState<boolean>(false);
  const [authInitialMode, setAuthInitialMode] = useState<'customer_login' | 'customer_register' | 'staff_login'>('customer_login');
  const [selectedProductForDetail, setSelectedProductForDetail] = useState<Product | null>(null);
  const [selectedOrderForModal, setSelectedOrderForModal] = useState<Order | null>(null);
  const [qrModalData, setQrModalData] = useState<{ title: string; qrValue: string; subtitle?: string; qrImage?: string } | null>(null);
  const [selectedPolicyType, setSelectedPolicyType] = useState<string | null>(null);

  // WMS & Order Fulfillment Automation Popups
  const [pendingOrderConfirmation, setPendingOrderConfirmation] = useState<{
    order: Order;
    step: 'payment' | 'order';
  } | null>(null);
  const [pendingExpressShipmentOrder, setPendingExpressShipmentOrder] = useState<Order | null>(null);
  const [pendingDispatchOrder, setPendingDispatchOrder] = useState<Order | null>(null);

  // On-duty packers and riders
  const onDutyPackers = useMemo(() => {
    return wmsStaff.filter(
      (s) =>
        (s.role === 'packer' || s.role === 'picker') &&
        s.shiftStatus !== 'offline' &&
        s.status !== 'suspended'
    );
  }, [wmsStaff]);

  const [ridersList, setRidersList] = useState<InHouseRider[]>(() => {
    try {
      const saved = localStorage.getItem('electro_inhouse_riders_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to parse in-house riders from localStorage', e);
    }
    return INITIAL_RIDERS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('electro_inhouse_riders_v1', JSON.stringify(ridersList));
    } catch (e) {}
  }, [ridersList]);

  const onDutyRiders = useMemo(() => {
    return ridersList.filter((r) => r.isOnline && r.status !== 'off_duty');
  }, [ridersList]);

  // Delivery Partners & In-House Rider Management
  const [deliveryPartners, setDeliveryPartners] = useState<DeliveryPartnerAccount[]>(() => {
    try {
      const saved = localStorage.getItem('electro_delivery_partners_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to parse delivery partners from localStorage', e);
    }
    return INITIAL_DELIVERY_PARTNERS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('electro_delivery_partners_v1', JSON.stringify(deliveryPartners));
    } catch (e) {}
  }, [deliveryPartners]);

  // Platform-wide duplicate identity validator (mobile numbers, emails, document IDs)
  const findPlatformDuplicateIdentity = (
    input: {
      phones?: Array<{ value?: string; label?: string }>;
      emails?: Array<{ value?: string; label?: string }>;
      documents?: Array<{ value?: string; label: string }>;
    },
    options?: {
      excludeAccountId?: string;
      excludeRiderId?: string;
      excludeWmsStaffId?: string;
      excludePackerRequestId?: string;
      excludeOutletId?: string;
      excludeAgreementId?: string;
      excludeHubId?: string;
      excludeDealerId?: string;
      excludeDeliveryPartnerId?: string;
    }
  ): { duplicate: boolean; field?: 'mobile' | 'email' | 'document'; message?: string } => {
    for (const phoneEntry of input.phones || []) {
      const normPhone = normalizeMobileForCheck(phoneEntry.value);
      if (!normPhone) continue;

      const phoneConflict =
        accounts.some(
          (a) =>
            a.id !== options?.excludeAccountId &&
            normalizeMobileForCheck(a.phone) === normPhone
        ) ||
        ridersList.some(
          (r) =>
            r.id !== options?.excludeRiderId &&
            normalizeMobileForCheck(r.phone) === normPhone
        ) ||
        wmsStaff.some(
          (s) =>
            s.id !== options?.excludeWmsStaffId &&
            normalizeMobileForCheck(s.phone) === normPhone
        ) ||
        wmsPackerRequests.some(
          (req) =>
            req.status !== 'rejected' &&
            req.id !== options?.excludePackerRequestId &&
            normalizeMobileForCheck(req.mobileNumber) === normPhone
        ) ||
        outlets.some(
          (o) =>
            o.id !== options?.excludeOutletId &&
            (normalizeMobileForCheck(o.ownerPhone) === normPhone ||
              normalizeMobileForCheck(o.managerPhone) === normPhone)
        ) ||
        franchiseAgreements.some(
          (agr) =>
            agr.id !== options?.excludeAgreementId &&
            !(options?.excludeOutletId && agr.outletId === options.excludeOutletId) &&
            (normalizeMobileForCheck(agr.ownerPhone) === normPhone ||
              normalizeMobileForCheck(agr.managerPhone) === normPhone)
        ) ||
        motherHubs.some(
          (h) =>
            h.id !== options?.excludeHubId &&
            normalizeMobileForCheck(h.phone) === normPhone
        ) ||
        b2bDealers.some(
          (d) =>
            d.id !== options?.excludeDealerId &&
            normalizeMobileForCheck(d.phone) === normPhone
        ) ||
        participants.some(
          (p) =>
            normalizeMobileForCheck(p.phone) === normPhone
        );

      if (phoneConflict) {
        const label = phoneEntry.label || 'mobile number';
        return {
          duplicate: true,
          field: 'mobile',
          message: `This ${label} (${phoneEntry.value?.trim()}) is already registered with another account on the platform.`,
        };
      }
    }

    for (const emailEntry of input.emails || []) {
      const normEmail = normalizeEmailForCheck(emailEntry.value);
      if (!normEmail) continue;

      const emailConflict =
        accounts.some(
          (a) =>
            a.id !== options?.excludeAccountId &&
            normalizeEmailForCheck(a.email) === normEmail
        ) ||
        ridersList.some(
          (r) =>
            r.id !== options?.excludeRiderId &&
            normalizeEmailForCheck(r.email) === normEmail
        ) ||
        outlets.some(
          (o) =>
            o.id !== options?.excludeOutletId &&
            normalizeEmailForCheck(o.ownerEmail) === normEmail
        ) ||
        franchiseAgreements.some(
          (agr) =>
            agr.id !== options?.excludeAgreementId &&
            !(options?.excludeOutletId && agr.outletId === options.excludeOutletId) &&
            (normalizeEmailForCheck(agr.ownerEmail) === normEmail ||
              normalizeEmailForCheck(agr.managerEmail) === normEmail)
        ) ||
        motherHubs.some(
          (h) =>
            h.id !== options?.excludeHubId &&
            normalizeEmailForCheck(h.email) === normEmail
        ) ||
        b2bDealers.some(
          (d) =>
            d.id !== options?.excludeDealerId &&
            normalizeEmailForCheck(d.email) === normEmail
        ) ||
        participants.some(
          (p) =>
            normalizeEmailForCheck(p.email) === normEmail
        ) ||
        deliveryPartners.some(
          (dp) =>
            dp.id !== options?.excludeDeliveryPartnerId &&
            normalizeEmailForCheck(dp.apiEmail) === normEmail
        );

      if (emailConflict) {
        const label = emailEntry.label || 'email ID';
        return {
          duplicate: true,
          field: 'email',
          message: `This ${label} (${emailEntry.value?.trim()}) is already registered with another account on the platform.`,
        };
      }
    }

    for (const docEntry of input.documents || []) {
      const normDoc = normalizeDocumentIdForCheck(docEntry.value);
      if (!normDoc) continue;

      const docConflict =
        ridersList.some(
          (r) =>
            r.id !== options?.excludeRiderId &&
            (normalizeDocumentIdForCheck(r.aadharNumber) === normDoc ||
              normalizeDocumentIdForCheck(r.panNumber) === normDoc)
        ) ||
        wmsStaff.some(
          (s) =>
            s.id !== options?.excludeWmsStaffId &&
            (normalizeDocumentIdForCheck(s.aadharNumber) === normDoc ||
              normalizeDocumentIdForCheck(s.panNumber) === normDoc)
        ) ||
        wmsPackerRequests.some(
          (req) =>
            req.status !== 'rejected' &&
            req.id !== options?.excludePackerRequestId &&
            (normalizeDocumentIdForCheck(req.aadharNumber) === normDoc ||
              normalizeDocumentIdForCheck(req.panNumber) === normDoc)
        ) ||
        outlets.some(
          (o) =>
            o.id !== options?.excludeOutletId &&
            (normalizeDocumentIdForCheck(o.pan) === normDoc ||
              normalizeDocumentIdForCheck(o.gstin) === normDoc ||
              normalizeDocumentIdForCheck(o.fssaiNumber) === normDoc ||
              normalizeDocumentIdForCheck(o.drugLicenseNumber) === normDoc)
        ) ||
        franchiseAgreements.some(
          (agr) =>
            agr.id !== options?.excludeAgreementId &&
            !(options?.excludeOutletId && agr.outletId === options.excludeOutletId) &&
            (normalizeDocumentIdForCheck(agr.pan) === normDoc ||
              normalizeDocumentIdForCheck(agr.financialDetails?.panNumber) === normDoc ||
              normalizeDocumentIdForCheck(agr.gstin) === normDoc ||
              normalizeDocumentIdForCheck(agr.fssaiNumber) === normDoc ||
              normalizeDocumentIdForCheck(agr.drugLicenseNumber) === normDoc ||
              normalizeDocumentIdForCheck(agr.shopEstablishmentNumber) === normDoc)
        ) ||
        motherHubs.some(
          (h) =>
            h.id !== options?.excludeHubId &&
            normalizeDocumentIdForCheck(h.gstin) === normDoc
        ) ||
        b2bDealers.some(
          (d) =>
            d.id !== options?.excludeDealerId &&
            normalizeDocumentIdForCheck(d.gstin) === normDoc
        );

      if (docConflict) {
        return {
          duplicate: true,
          field: 'document',
          message: `This ${docEntry.label} (${docEntry.value?.trim()}) is already registered with another account on the platform.`,
        };
      }
    }

    return { duplicate: false };
  };

  // High Order Volume Surge Protection (Storefront Throttling)
  const pendingPackCount = useMemo(() => {
    return orders.filter((o) =>
      ['confirmed', 'in_progress', 'processing'].includes(o.orderStatus)
    ).length;
  }, [orders]);

  const [surgeClock, setSurgeClock] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setSurgeClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const surgeRemainingSeconds = useMemo(() => {
    if (!settings.surgePauseUntil) return 0;
    const diff = Math.ceil((new Date(settings.surgePauseUntil).getTime() - surgeClock) / 1000);
    return Math.max(0, diff);
  }, [settings.surgePauseUntil, surgeClock]);

  const isSurgeThrottleActive = useMemo(() => {
    if (!settings.surgeThrottlingEnabled) return false;
    if (settings.surgeManualPause) return true;
    if (surgeRemainingSeconds > 0) return true;
    if (pendingPackCount >= (settings.surgePendingPackThreshold || 5)) return true;
    return false;
  }, [
    settings.surgeThrottlingEnabled,
    settings.surgeManualPause,
    surgeRemainingSeconds,
    pendingPackCount,
    settings.surgePendingPackThreshold,
  ]);

  // Automatic surge trigger when pending queue hits threshold
  useEffect(() => {
    if (!settings.surgeThrottlingEnabled) return;
    const threshold = settings.surgePendingPackThreshold || 5;
    if (pendingPackCount >= threshold) {
      const now = Date.now();
      const existingPause = settings.surgePauseUntil
        ? new Date(settings.surgePauseUntil).getTime()
        : 0;
      if (existingPause <= now) {
        const cooldownMs = (settings.surgeCooldownMinutes || 15) * 60 * 1000;
        const newPauseUntil = new Date(now + cooldownMs).toISOString();
        setSettings((prev) => {
          const updated = { ...prev, surgePauseUntil: newPauseUntil };
          try {
            localStorage.setItem(`${STORAGE_KEY_PREFIX}settings`, JSON.stringify(updated));
          } catch {}
          return updated;
        });
      }
    }
  }, [
    pendingPackCount,
    settings.surgeThrottlingEnabled,
    settings.surgePendingPackThreshold,
    settings.surgeCooldownMinutes,
    settings.surgePauseUntil,
  ]);

  // SLA Automation Engine: Reassign unpacked orders or unstarted deliveries if timeout exceeded
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      const packerTimeoutMinutes = settings.packerAssignmentTimeoutMinutes || 3;
      const riderTimeoutMinutes = settings.riderAssignmentTimeoutMinutes || 3;

      // 1. Packer Reassignment: Picklists assigned for > SLA timeout
      if (settings.autoAssignCocoToPacker !== false) {
        setWmsPicklists((prevPicklists) => {
          let hasChanges = false;
          const updated = prevPicklists.map((pl) => {
            if (pl.status === 'assigned' && pl.assignedPickerId) {
              const assignedTime = new Date(pl.assignedAt || pl.createdAt).getTime();
              const elapsedMinutes = (now - assignedTime) / (60 * 1000);
              if (elapsedMinutes >= packerTimeoutMinutes) {
                const currentPackerId = pl.assignedPickerId;
                const nextPacker = wmsStaff.find(
                  (s) =>
                    s.id !== currentPackerId &&
                    (s.role === 'packer' || s.role === 'picker') &&
                    s.shiftStatus !== 'offline' &&
                    s.status !== 'suspended'
                );
                if (nextPacker) {
                  hasChanges = true;
                  const prevPackerName = pl.assignedPickerName || 'Previous Packer';
                  return {
                    ...pl,
                    assignedPickerId: nextPacker.id,
                    assignedPickerName: nextPacker.name,
                    assignedAt: new Date(now).toISOString(),
                    notes: `${pl.notes || ''} | [Auto-Reassigned] Exceeded ${packerTimeoutMinutes}m SLA from ${prevPackerName} to ${nextPacker.name}`.trim(),
                  };
                }
              }
            }
            return pl;
          });
          return hasChanges ? updated : prevPicklists;
        });
      }

      // 2. Rider Reassignment: Orders assigned to rider for > SLA timeout
      if (settings.autoAssignLocalToRider !== false) {
        setOrders((prevOrders) => {
          let hasChanges = false;
          const updated = prevOrders.map((ord) => {
            if (ord.orderStatus === 'assigned_to_delivery' && ord.assignedDeliveryStaffId) {
              const assignedTime = new Date(ord.assignedRiderAt || ord.createdAt).getTime();
              const elapsedMinutes = (now - assignedTime) / (60 * 1000);
              if (elapsedMinutes >= riderTimeoutMinutes) {
                const currentRiderId = ord.assignedDeliveryStaffId;
                const nextRider = ridersList.find(
                  (r) => r.id !== currentRiderId && r.isOnline && r.status !== 'off_duty'
                );
                if (nextRider) {
                  hasChanges = true;
                  const prevRiderName = ord.deliveryStaffName || 'Previous Rider';
                  return {
                    ...ord,
                    assignedDeliveryStaffId: nextRider.id,
                    deliveryStaffName: nextRider.name,
                    assignedRiderAt: new Date(now).toISOString(),
                    reassignmentHistory: [
                      ...(ord.reassignmentHistory || []),
                      {
                        role: 'rider' as const,
                        fromName: prevRiderName,
                        toName: nextRider.name,
                        timestamp: new Date(now).toISOString(),
                        reason: `Rider acceptance SLA exceeded (${riderTimeoutMinutes}m)`,
                      },
                    ],
                    statusHistory: [
                      ...ord.statusHistory,
                      {
                        status: 'assigned_to_delivery' as OrderStatus,
                        timestamp: new Date(now).toISOString(),
                        note: `Auto-reassigned from rider ${prevRiderName} to ${nextRider.name} (SLA timeout).`,
                        updatedBy: 'WMS Automation Engine',
                      },
                    ],
                  };
                }
              }
            }
            return ord;
          });
          return hasChanges ? updated : prevOrders;
        });
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [
    settings.packerAssignmentTimeoutMinutes,
    settings.riderAssignmentTimeoutMinutes,
    settings.autoAssignCocoToPacker,
    settings.autoAssignLocalToRider,
    wmsStaff,
    ridersList,
  ]);

  // Sync state to local storage on changes
  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}products`, JSON.stringify(products));
  }, [products]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}categories`, JSON.stringify(categories));
  }, [categories]);

  // Dynamically fetch active storefront categories & subcategories from Supabase when configured
  useEffect(() => {
    let active = true;
    void fetchDynamicCategoriesFromSupabase()
      .then((res) => {
        if (!active || res.source !== 'supabase' || res.categories.length === 0) return;
        setCategories((prev) => mergeSupabaseCategoriesWithExisting(res.categories, prev));
      })
      .catch(() => {
        // Keep existing store categories cleanly when Supabase is unreachable or unconfigured
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}outlets`, JSON.stringify(outlets));
  }, [outlets]);

  // Ensure every store in `outlets` has a corresponding warehouse in `wmsWarehouses` and default bins in `wmsBins`
  useEffect(() => {
    if (!Array.isArray(outlets) || outlets.length === 0) return;

    setWmsWarehouses((prevWhs) => {
      let changed = false;
      const updated = [...prevWhs];

      outlets.forEach((outlet, idx) => {
        const existingIdx = updated.findIndex((w) => w.outletId === outlet.id);
        const derivedCode =
          outlet.code
            ? `COCO-WH-${outlet.code.replace(/^OUT-/i, '')}`
            : `COCO-WH-${String(idx + 1).padStart(3, '0')}`;

        if (existingIdx === -1) {
          changed = true;
          updated.push({
            id:
              outlet.id === 'out_hazratganj'
                ? 'wh_hazratganj_coco'
                : outlet.id === 'out_gomti_nagar'
                ? 'wh_gomti_nagar_coco'
                : `wh_${outlet.id}`,
            code: derivedCode,
            name: outlet.name,
            outletId: outlet.id,
            city: outlet.city || 'Mumbai MMR',
            address: outlet.address || '',
            pincode: outlet.pincode || '401209',
            totalAisles: 4,
            totalBins: 8,
            activePickersCount: 2,
          });
        } else {
          const cur = updated[existingIdx];
          if (cur.name !== outlet.name || (outlet.city && cur.city !== outlet.city)) {
            changed = true;
            updated[existingIdx] = {
              ...cur,
              name: outlet.name,
              city: outlet.city || cur.city,
              address: outlet.address || cur.address,
              pincode: outlet.pincode || cur.pincode,
            };
          }
        }
      });

      return changed ? updated : prevWhs;
    });
  }, [outlets]);

  // Seed default empty bins for any store warehouse that doesn't have bins yet (isolated per store)
  useEffect(() => {
    if (!Array.isArray(wmsWarehouses) || wmsWarehouses.length === 0) return;
    setWmsBins((prevBins) => {
      let modified = false;
      // Clean up any non-seed store bins that accidentally cloned Hazratganj's initial template items
      const cleanedBins = prevBins.map((b) => {
        if (
          b.warehouseId !== 'wh_hazratganj_coco' &&
          b.warehouseId !== 'wh_gomti_nagar_coco' &&
          b.items.length > 0 &&
          b.items.every((it) => it.batchNumber?.startsWith('BATCH-'))
        ) {
          modified = true;
          return {
            ...b,
            items: [],
            currentOccupancyUnits: 0,
          };
        }
        return b;
      });

      const existingWhIds = new Set(cleanedBins.map((b) => b.warehouseId));
      const newBins: WarehouseBin[] = [];

      wmsWarehouses.forEach((wh) => {
        if (!existingWhIds.has(wh.id)) {
          const templateBins = INITIAL_WMS_BINS.filter(
            (b) => b.warehouseId === 'wh_hazratganj_coco'
          ).slice(0, 6);
          const isSeedWh = wh.id === 'wh_hazratganj_coco' || wh.id === 'wh_gomti_nagar_coco';
          templateBins.forEach((tb, idx) => {
            newBins.push({
              ...tb,
              id: `bin_${wh.id}_${idx + 1}`,
              warehouseId: wh.id,
              warehouseName: wh.name,
              currentOccupancyUnits: isSeedWh ? tb.currentOccupancyUnits : 0,
              items: isSeedWh ? tb.items.map((it) => ({ ...it })) : [],
            });
          });
        }
      });

      if (newBins.length > 0) {
        return [...cleanedBins, ...newBins];
      }
      return modified ? cleanedBins : prevBins;
    });
  }, [wmsWarehouses]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}activeOutletId`, activeOutletId);
    const matchingWh = wmsWarehouses.find((w) => w.outletId === activeOutletId);
    if (matchingWh && matchingWh.id !== activeWmsWarehouseId) {
      setActiveWmsWarehouseId(matchingWh.id);
    }
  }, [activeOutletId, wmsWarehouses]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}ownershipModels`, JSON.stringify(ownershipModels));
  }, [ownershipModels]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}businessCategories`, JSON.stringify(businessCategories));
  }, [businessCategories]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}participants`, JSON.stringify(participants));
  }, [participants]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}payoutItems`, JSON.stringify(payoutItems));
  }, [payoutItems]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}financialLedger`, JSON.stringify(financialLedger));
  }, [financialLedger]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}barcodeRecords`, JSON.stringify(barcodeRecords));
  }, [barcodeRecords]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}stockTransfers`, JSON.stringify(stockTransfers));
  }, [stockTransfers]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}franchiseAgreements`, JSON.stringify(franchiseAgreements));
  }, [franchiseAgreements]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}cart`, serializeCartSafely(cart));
  }, [cart]);

  useEffect(() => {
    // Never cache unfiltered order data in localStorage for unauthenticated visitors
    if (!isAuthenticated || !currentUser?.id || currentUser.id === 'guest') {
      try {
        localStorage.removeItem(`${STORAGE_KEY_PREFIX}orders`);
      } catch {}
      return;
    }
    // For customer sessions, persist ONLY the authenticated customer's own orders
    const ordersToPersist =
      currentRole === 'customer'
        ? filterOrdersForUser({
            orders,
            user: currentUser,
            role: currentRole,
            isAuthenticated,
          })
        : orders;
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}orders`, JSON.stringify(ordersToPersist));
  }, [orders, isAuthenticated, currentUser, currentRole]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}stockMovements`, JSON.stringify(stockMovements));
  }, [stockMovements]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}campaigns`, JSON.stringify(campaigns));
  }, [campaigns]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}coupons`, JSON.stringify(coupons));
  }, [coupons]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}referral_config`, JSON.stringify(referralProgramConfig));
    } catch {}
  }, [referralProgramConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}referral_records`, JSON.stringify(referralRecords));
    } catch {}
  }, [referralRecords]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}promotional_pages`, JSON.stringify(promotionalPages));
    } catch {}
  }, [promotionalPages]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}chatbot_ai_settings`, JSON.stringify(chatbotAiSettings));
    } catch {}
  }, [chatbotAiSettings]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}settings`, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    if (!isAuthenticated || !currentUser?.id || currentUser.id === 'guest') {
      try {
        localStorage.removeItem(`${STORAGE_KEY_PREFIX}user`);
      } catch {}
      return;
    }
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}user`, JSON.stringify(currentUser));
  }, [currentUser, isAuthenticated]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}currentRole`, currentRole);
  }, [currentRole]);

  // Enforce strict store isolation for non-super-admin store accounts
  useEffect(() => {
    if (isAuthenticated && currentUser.role === 'store_manager') {
      if (currentRole !== 'store_manager') {
        setCurrentRoleState('store_manager');
      }
      if (currentUser.storeId && activeOutletId !== currentUser.storeId) {
        setActiveOutletId(currentUser.storeId);
      }
    } else if (isAuthenticated && currentUser.role === 'pos_user') {
      if (currentRole !== 'pos_user') {
        setCurrentRoleState('pos_user');
      }
      if (currentUser.storeId && activeOutletId !== currentUser.storeId) {
        setActiveOutletId(currentUser.storeId);
      }
    } else if (isAuthenticated && currentUser.role === 'delivery_staff') {
      if (currentRole !== 'delivery_staff') {
        setCurrentRoleState('delivery_staff');
      }
    } else if (isAuthenticated && currentUser.role === 'service_provider') {
      if (currentRole !== 'service_provider') {
        setCurrentRoleState('service_provider');
      }
    } else if (isAuthenticated && currentUser.role === 'service_man') {
      if (currentRole !== 'service_man') {
        setCurrentRoleState('service_man');
      }
    }
  }, [isAuthenticated, currentUser, currentRole, activeOutletId]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}accounts`, JSON.stringify(accounts));
  }, [accounts]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}isAuthenticated`, JSON.stringify(isAuthenticated));
  }, [isAuthenticated]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}wishlist`, JSON.stringify(wishlist));
  }, [wishlist]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}deliveryZones`, JSON.stringify(deliveryZones));
  }, [deliveryZones]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}bulkDiscountRules`, JSON.stringify(bulkDiscountRules));
  }, [bulkDiscountRules]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}brandingSettings`, JSON.stringify(brandingSettings));
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      root.style.setProperty('--brand-primary', brandingSettings.theme.primaryColor);
      root.style.setProperty('--brand-secondary', brandingSettings.theme.secondaryColor);
      root.style.setProperty('--brand-accent', brandingSettings.theme.accentColor);
      root.style.setProperty('--brand-font', brandingSettings.theme.fontFamily);
    }
  }, [brandingSettings]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}brandingHistory`, JSON.stringify(brandingHistory));
  }, [brandingHistory]);

  // Removed insecure unauthenticated ?trackOrder= deep-link bypass.
  // Order URL inspection, sanitization, and authentication gating are enforced below
  // once RBAC permissions and strict customer isolation helpers are initialized.

  // Cart financial calculations
  const cartSubtotal = useMemo(() => {
    return cart.reduce((sum, item) => {
      const unitPrice = item.product.dealPrice || item.product.regularPrice;
      return sum + unitPrice * item.quantity;
    }, 0);
  }, [cart]);

  const isFreeDeliveryEligible = appliedCoupon?.discountType === 'free_delivery';
  const amountNeededForFreeDelivery = 0;

  const cartCouponDiscount = useMemo(() => {
    if (!appliedCoupon) return 0;
    if (cartSubtotal < appliedCoupon.minOrderValue) return 0;

    if (appliedCoupon.discountType === 'fixed') {
      return Math.min(appliedCoupon.value, cartSubtotal);
    } else if (appliedCoupon.discountType === 'percentage') {
      const calculated = (cartSubtotal * appliedCoupon.value) / 100;
      return appliedCoupon.maxDiscount ? Math.min(calculated, appliedCoupon.maxDiscount) : calculated;
    } else if (appliedCoupon.discountType === 'free_delivery') {
      return settings.deliveryFee > 0 ? settings.deliveryFee : 40;
    }
    return 0;
  }, [appliedCoupon, cartSubtotal, settings.deliveryFee]);

  const cartDeliveryFee = useMemo(() => {
    if (cart.length === 0) return 0;
    if (appliedCoupon?.discountType === 'free_delivery') {
      return 0;
    }
    return settings.deliveryFee && settings.deliveryFee > 0 ? settings.deliveryFee : 40;
  }, [cart.length, appliedCoupon, settings.deliveryFee]);

  // Dynamic Bulk Volume Discount Evaluation
  const cartBulkDiscount = useMemo(() => {
    return evaluateCartBulkDiscount({
      cart,
      rules: bulkDiscountRules,
      isB2B: currentUser.role !== 'customer',
      activeOutletId,
      cartSubtotal,
    });
  }, [cart, bulkDiscountRules, currentUser.role, activeOutletId, cartSubtotal]);

  const cartTotalDiscount = cartCouponDiscount + cartBulkDiscount.discountAmount;

  const cartFinalTotal = useMemo(() => {
    if (cart.length === 0) return 0;
    const base = cartSubtotal - cartCouponDiscount - cartBulkDiscount.discountAmount + cartDeliveryFee;
    return Math.max(0, Math.round(base));
  }, [cart.length, cartSubtotal, cartCouponDiscount, cartBulkDiscount.discountAmount, cartDeliveryFee]);

  // Comprehensive Indian GST Calculation on Cart
  const cartGstCalculation = useMemo(() => {
    const supplierState = resolveSupplierStateFromSettings(settings);
    return calculateOrderGstBreakdown({
      items: cart.map((it) => ({
        product: it.product,
        quantity: it.quantity,
        unitPrice: it.product.dealPrice || it.product.regularPrice,
        variant: it.selectedVariant,
      })),
      couponDiscount: cartCouponDiscount + cartBulkDiscount.discountAmount,
      deliveryFee: cartDeliveryFee,
      customerState: currentUser.savedAddresses[0]?.state || supplierState.stateName,
      supplierStateCode: supplierState.stateCode,
    });
  }, [cart, cartCouponDiscount, cartBulkDiscount.discountAmount, cartDeliveryFee, currentUser.savedAddresses, settings]);

  const cartTaxAmount = cartGstCalculation.totalTax;

  // Cart operations
  const addToCart = (product: Product, quantity = 1, variant?: string) => {
    const availableStock = product.stock.onHand - product.stock.reserved;
    const existingItem = cart.find(
      (item) => item.productId === product.id && item.selectedVariant === variant
    );
    const currentInCart = existingItem ? existingItem.quantity : 0;

    if (currentInCart + quantity > availableStock) {
      return {
        success: false,
        message: `Only ${availableStock} units available in stock.`,
      };
    }

    if (existingItem) {
      setCart((prev) =>
        prev.map((item) =>
          item.productId === product.id && item.selectedVariant === variant
            ? { ...item, quantity: item.quantity + quantity }
            : item
        )
      );
    } else {
      setCart((prev) => [...prev, { productId: product.id, quantity, selectedVariant: variant, product }]);
    }

    // Start/refresh abandoned-cart 1-hour timer whenever SKU is added to cart
    setAbandonedCartTracker({
      cartUpdatedAt: new Date().toISOString(),
      botReminderSentAt: null,
      customerRespondedAfterBot: false,
      escalatedToExecutiveAt: null,
      escalatedSessionId: null,
    });

    // Track affiliate add-to-cart funnel event when visitor arrived via referral link
    trackStorefrontAffiliateFunnel('add_to_cart');

    return {
      success: true,
      message: `Added ${product.name} to cart.`,
    };
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => {
      const next = prev.filter((item) => item.productId !== productId);
      if (next.length === 0) {
        setAbandonedCartTracker({
          cartUpdatedAt: null,
          botReminderSentAt: null,
          customerRespondedAfterBot: false,
          escalatedToExecutiveAt: null,
          escalatedSessionId: null,
        });
      }
      return next;
    });
  };

  const updateCartQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }
    const item = cart.find((i) => i.productId === productId);
    if (!item) return;

    const availableStock = item.product.stock.onHand - item.product.stock.reserved;
    if (quantity > availableStock) {
      return;
    }

    setCart((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, quantity } : i))
    );
    setAbandonedCartTracker({
      cartUpdatedAt: new Date().toISOString(),
      botReminderSentAt: null,
      customerRespondedAfterBot: false,
      escalatedToExecutiveAt: null,
      escalatedSessionId: null,
    });
  };

  const clearCart = () => {
    setCart([]);
    setAppliedCoupon(null);
    setAbandonedCartTracker({
      cartUpdatedAt: null,
      botReminderSentAt: null,
      customerRespondedAfterBot: false,
      escalatedToExecutiveAt: null,
      escalatedSessionId: null,
    });
  };

  const applyCoupon = (code: string) => {
    const normalized = code.trim().toUpperCase();
    const coupon = coupons.find((c) => c.code.toUpperCase() === normalized && c.isActive);

    if (!coupon) {
      return { success: false, message: 'Invalid or expired coupon code.' };
    }

    if (new Date(coupon.validUntil).getTime() < getTrustedNowMs()) {
      return { success: false, message: 'This coupon has expired.' };
    }

    if (coupon.usageLimit > 0 && coupon.timesUsed >= coupon.usageLimit) {
      recordFraudIncident({
        type: 'coupon_abuse',
        severity: 'medium',
        summary: `Exhausted coupon attempt (${coupon.code})`,
        detail: `Coupon reached usage limit (${coupon.timesUsed}/${coupon.usageLimit}).`,
      });
      return { success: false, message: 'This coupon has reached its maximum redemption limit.' };
    }

    // Per-customer single-use guard: prevent same customer/phone/email from reusing the same promo code
    const userPhoneKey = normalizePhoneDigits(currentUser?.phone);
    const userEmailKey = (currentUser?.email || '').trim().toLowerCase();
    const alreadyUsedByCustomer = orders.some((ord) => {
      if (ord.orderStatus === 'cancelled') return false;
      if ((ord.couponCode || '').toUpperCase() !== normalized) return false;
      const ordPhone = normalizePhoneDigits(ord.customer?.phone);
      const ordEmail = (ord.customer?.email || '').trim().toLowerCase();
      return (
        (currentUser?.id && ord.userId === currentUser.id) ||
        (userPhoneKey && ordPhone === userPhoneKey) ||
        (userEmailKey && ordEmail === userEmailKey)
      );
    });

    if (alreadyUsedByCustomer) {
      recordFraudIncident({
        type: 'coupon_abuse',
        severity: 'medium',
        summary: `Duplicate coupon reuse blocked (${coupon.code})`,
        detail: `Customer attempted to reuse promo code ${coupon.code} already claimed on a previous order.`,
      });
      return {
        success: false,
        message: `You have already used coupon ${coupon.code} on a previous order (limit: 1 per customer).`,
      };
    }

    if (cartSubtotal < coupon.minOrderValue) {
      return {
        success: false,
        message: `Requires a minimum cart value of ₹${coupon.minOrderValue}.`,
      };
    }

    setAppliedCoupon(coupon);
    return { success: true, message: `Coupon ${coupon.code} applied successfully!` };
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
  };

  // JE Cash (Store Wallet) Balance Refill & Debit Engine (Protected against unverified customer self-refill)
  const refillJeCashBalance = (
    amount: number,
    paymentMethodName = 'Admin Verified Settlement',
    transactionNote = 'JE Cash Balance Credit'
  ) => {
    if (currentRole !== 'super_admin') {
      recordFraudIncident({
        type: 'wallet_self_refill_blocked',
        severity: 'high',
        summary: `Blocked unverified JE Cash self-refill (₹${amount})`,
        detail: 'Unverified customer wallet self-credit attempt blocked by Fraud Shield.',
      });
      return {
        success: false,
        message:
          'Direct JE Cash self-refill is disabled for fraud protection. JE Cash is credited only via verified refunds, delivered referral rewards, or Super Admin approval.',
        transactionId: '',
        newBalance: currentUser.rewardBalance || currentUser.jeCashBalance || 0,
      };
    }

    const currentBal = currentUser.rewardBalance || currentUser.jeCashBalance || 0;
    if (amount <= 0 || amount > MAX_CLOSED_SYSTEM_PPI_WALLET_BALANCE_INR) {
      return {
        success: false,
        message: `RBI Closed-System Store Credit cap: Maximum ₹${MAX_CLOSED_SYSTEM_PPI_WALLET_BALANCE_INR.toLocaleString('en-IN')} allowed per credit without full KYC.`,
        transactionId: '',
        newBalance: currentBal,
      };
    }

    const totalCredit = Math.round(amount);
    const bonus = 0;
    const updatedBal = currentBal + totalCredit;
    if (updatedBal > MAX_CLOSED_SYSTEM_PPI_WALLET_BALANCE_INR) {
      return {
        success: false,
        message: `RBI PPI Master Directions Limit: Closed-System JE Cash balance cannot exceed ₹${MAX_CLOSED_SYSTEM_PPI_WALLET_BALANCE_INR.toLocaleString('en-IN')} (current balance: ₹${currentBal.toLocaleString('en-IN')}). Refund excess directly to bank/UPI.`,
        transactionId: '',
        newBalance: currentBal,
      };
    }
    const nowIso = new Date(getTrustedNowMs()).toISOString();
    const txnId = `JECASH-REF-${Date.now().toString().slice(-6)}`;
    appendStatutoryAuditLog({
      authority: 'RBI_AML_269ST',
      eventType: 'CLOSED_PPI_CREDIT',
      severity: 'info',
      actorName: currentUser.name || 'Super Admin',
      actorRole: currentRole,
      referenceId: txnId,
      amountInr: totalCredit,
      summary: `Credited ₹${totalCredit.toLocaleString('en-IN')} to Closed-System Store Credit (New Balance: ₹${updatedBal.toLocaleString('en-IN')} / ₹${MAX_CLOSED_SYSTEM_PPI_WALLET_BALANCE_INR.toLocaleString('en-IN')} cap).`,
      legalBasis: 'RBI Master Directions on PPIs — Closed-System non-withdrawable store credit cap',
    });

    setCurrentUser((prev) => ({
      ...prev,
      rewardBalance: updatedBal,
      jeCashBalance: updatedBal,
    }));

    const newTxn: JeCashTransaction = {
      id: txnId,
      type: 'credit',
      amount: totalCredit,
      balanceAfter: updatedBal,
      description: bonus > 0
        ? `${transactionNote} (Includes ₹${bonus} 2% extra bonus)`
        : transactionNote,
      category: 'refill',
      timestamp: nowIso,
      referenceId: `REF-TXN-${Date.now().toString().slice(-8)}`,
      paymentMethodUsed: paymentMethodName,
    };

    setJeCashTransactions((prev) => [newTxn, ...prev]);

    return {
      success: true,
      message: bonus > 0
        ? `₹${amount.toLocaleString('en-IN')} + ₹${bonus} bonus added to JE Cash! Available: ₹${updatedBal.toLocaleString('en-IN')}`
        : `₹${amount.toLocaleString('en-IN')} successfully added to JE Cash! Available: ₹${updatedBal.toLocaleString('en-IN')}`,
      transactionId: txnId,
      newBalance: updatedBal,
    };
  };

  const deductJeCashBalance = (amount: number, orderId?: string, reason = 'Order Payment') => {
    const currentBal = currentUser.rewardBalance || currentUser.jeCashBalance || 0;
    if (currentBal < amount) {
      return {
        success: false,
        message: `Insufficient JE Cash balance. Available: ₹${currentBal.toLocaleString('en-IN')}, required: ₹${amount.toLocaleString('en-IN')}.`,
        newBalance: currentBal,
      };
    }

    const updatedBal = currentBal - amount;
    const nowIso = new Date().toISOString();
    const txnId = `JECASH-PAY-${Date.now().toString().slice(-6)}`;

    setCurrentUser((prev) => ({
      ...prev,
      rewardBalance: updatedBal,
      jeCashBalance: updatedBal,
    }));

    const newTxn: JeCashTransaction = {
      id: txnId,
      type: 'debit',
      amount,
      balanceAfter: updatedBal,
      description: orderId ? `Paid for Order #${orderId}` : reason,
      category: 'order_payment',
      timestamp: nowIso,
      orderId,
      referenceId: txnId,
      paymentMethodUsed: 'JE Cash Balance',
    };

    setJeCashTransactions((prev) => [newTxn, ...prev]);

    return {
      success: true,
      message: `₹${amount.toLocaleString('en-IN')} debited from JE Cash. Remaining: ₹${updatedBal.toLocaleString('en-IN')}`,
      newBalance: updatedBal,
    };
  };

  // Order creation with atomic stock reservation
  const createOrder = async (payload: {
    customer: Order['customer'];
    deliveryType: DeliveryType;
    deliverySlot?: string;
    paymentMethod: PaymentMethod;
    isWhatsAppCheckout?: boolean;
    informHubForDispatch?: boolean;
    isPartialPrepaidCod?: boolean;
    partialPrepaidAmount?: number;
    codBalanceOnDelivery?: number;
    partialPrepaidMethod?: string;
    prepaidDiscount?: number;
    codExtraCharge?: number;
    paymentProof?: {
      screenshotUrl?: string;
      utrNumber?: string;
    };
    deferPaymentProof?: boolean;
    pickupCounterId?: string;
    pickupOutletId?: string;
    pickupDate?: string;
    pickupSlotLabel?: string;
    itemPickupLocations?: ItemPickupAssignment[];
  }): Promise<Order> => {
    // 0. Surge Throttling Protection Check
    if (isSurgeThrottleActive) {
      throw new Error(
        settings.surgeCustomMessage ||
          'We are currently facing high order volume right now. Please check back in some time.'
      );
    }

    // 0b. FOFO / COFO / FOCO Store Rider COD Guard
    if (payload.deliveryType === 'delivery' && payload.paymentMethod === 'cod') {
      const checkoutOutlet = activeOutlet || outlets[0];
      if (checkoutOutlet && isNoRiderCodModel(checkoutOutlet.ownershipModel)) {
        throw new Error(
          `Rider COD is not allowed for ${checkoutOutlet.ownershipModel} store (${checkoutOutlet.name}). Please pay online or choose Store Pickup.`
        );
      }
    }

    // Anti-Fraud COD Risk Guard: blocks Segment D, 2+ RTO/failed history, and >2 open COD orders
    const currentCustomerPhone = payload.customer.phone || currentUser?.phone;
    const customerSegment = getCustomerSegment(currentCustomerPhone || currentUser?.id);
    const shouldBlockCod = settings.blockCodForSegmentD !== false;
    if (payload.paymentMethod === 'cod' && !payload.isPartialPrepaidCod) {
      const codRisk = evaluateCodFraudRisk({
        phone: currentCustomerPhone,
        orders,
        customerSegment,
        blockCodForSegmentD: shouldBlockCod,
      });
      if (!codRisk.allowed) {
        recordFraudIncident({
          type: codRisk.incidentType || 'cod_rto_blocked',
          severity: 'high',
          actorName: payload.customer.name,
          actorPhone: currentCustomerPhone,
          actorEmail: payload.customer.email,
          summary: `100% COD blocked (${codRisk.rtoCount} RTOs · ${codRisk.openCodCount} open COD)`,
          detail: codRisk.reason || 'High-risk COD order blocked.',
        });
        throw new Error(codRisk.reason);
      }
    }

    // 1. Generate collision-safe unique ID
    const usedOrderIds = new Set(orders.map((o) => o.id));
    let count = orders.length + 104;
    while (usedOrderIds.has(`JE-2026-${count.toString().padStart(6, '0')}`)) {
      count += 1;
    }
    const orderId = `JE-2026-${count.toString().padStart(6, '0')}`;
    const invoiceNumber = `INV-2026-${count.toString().padStart(6, '0')}`;
    const nowIso = new Date().toISOString();

    // 2. Validate & reserve stock atomically
    const newProducts = [...products];
    const newStockMovements: StockMovement[] = [];

    const homeDeliveryChargeVal =
      cartDeliveryFee > 0 ? cartDeliveryFee : settings.deliveryFee && settings.deliveryFee > 0 ? settings.deliveryFee : 40;
    const deliveryFeeActual = payload.deliveryType === 'store_pickup' ? 0 : homeDeliveryChargeVal;
    const baseFinalAmount =
      payload.deliveryType === 'store_pickup'
        ? Math.max(0, cartSubtotal - cartCouponDiscount - cartBulkDiscount.discountAmount)
        : Math.max(0, cartSubtotal - cartCouponDiscount - cartBulkDiscount.discountAmount + deliveryFeeActual);
    const appliedPrepaidDiscount = Math.max(0, payload.prepaidDiscount || 0);
    const appliedCodExtraCharge = Math.max(0, payload.codExtraCharge || 0);
    const finalAmount = Math.max(0, baseFinalAmount - appliedPrepaidDiscount + appliedCodExtraCharge);

    // 2b. Statutory Cash / COD Ceiling (Income Tax Act Sec 269ST < ₹2,00,000) & Rule 114B / PMLA ₹50k Cash Flag
    const cashPayablePortion = payload.isPartialPrepaidCod
      ? Math.max(0, payload.codBalanceOnDelivery ?? finalAmount)
      : finalAmount;
    const cashAmlCheck = evaluateCashAndAmlCompliance({
      paymentMethod: payload.paymentMethod,
      orderCashAmount: cashPayablePortion,
      customerPhone: currentCustomerPhone,
      existingOrders: orders,
    });
    if (!cashAmlCheck.allowed) {
      appendStatutoryAuditLog({
        authority: 'RBI_AML_269ST',
        eventType: 'SEC_269ST_CASH_BLOCKED',
        severity: 'critical',
        actorName: payload.customer.name || 'Customer',
        actorRole: currentRole,
        referenceId: orderId,
        amountInr: cashPayablePortion,
        summary: `Blocked Cash/COD order of ₹${cashPayablePortion.toLocaleString('en-IN')} (Daily aggregate: ₹${cashAmlCheck.dailyCashAggregateAfterOrder.toLocaleString('en-IN')}).`,
        legalBasis: 'Income Tax Act 1961 Section 269ST & Section 271DA (Cash receipt >= ₹2,00,000 prohibited)',
      });
      throw new Error(cashAmlCheck.reason);
    }
    if (cashAmlCheck.requiresPanAmlFlag) {
      appendStatutoryAuditLog({
        authority: 'RBI_AML_269ST',
        eventType: 'HIGH_VALUE_CASH_PAN_ALERT',
        severity: 'warning',
        actorName: payload.customer.name || 'Customer',
        actorRole: currentRole,
        referenceId: orderId,
        amountInr: cashPayablePortion,
        summary: `High-value Cash/COD order ₹${cashPayablePortion.toLocaleString('en-IN')} flagged for PAN/KYC verification at delivery (${payload.customer.phone}).`,
        legalBasis: 'Income Tax Rule 114B & PMLA High-Value Cash Reporting Threshold (>= ₹50,000)',
      });
    }

    // Calculate comprehensive GST breakdown for the order using dynamic supplier state code
    const supplierState = resolveSupplierStateFromSettings(settings);
    const gstCalc = calculateOrderGstBreakdown({
      items: cart.map((cartItem) => {
        const prod = products.find((p) => p.id === cartItem.productId) || cartItem.product;
        return {
          product: prod,
          quantity: cartItem.quantity,
          unitPrice: prod.dealPrice || prod.regularPrice,
          variant: cartItem.selectedVariant,
        };
      }),
      couponDiscount: cartCouponDiscount + cartBulkDiscount.discountAmount,
      deliveryFee: deliveryFeeActual,
      customerState: payload.customer.state || supplierState.stateName,
      supplierStateCode: supplierState.stateCode,
    });

    const isB2B = !!payload.customer.isB2B || !!payload.customer.gstin;
    const eWayBillNumber = finalAmount >= (settings.eWayBillThreshold || 50000)
      ? `EWB-${supplierState.stateCode}-${Date.now().toString().slice(-8)}`
      : undefined;

    const orderItems = cart.map((cartItem) => {
      const prodIndex = newProducts.findIndex((p) => p.id === cartItem.productId);
      const prod = newProducts[prodIndex];
      const available = prod.stock.onHand - prod.stock.reserved;

      if (available < cartItem.quantity) {
        throw new Error(`Insufficient stock for ${prod.name}. Available: ${available}`);
      }

      // Atomically increment reserved stock
      const prevReserved = prod.stock.reserved;
      newProducts[prodIndex] = {
        ...prod,
        stock: {
          ...prod.stock,
          reserved: prevReserved + cartItem.quantity,
        },
      };

      // Record stock movement
      newStockMovements.push({
        id: `sm-${Date.now()}-${cartItem.productId}`,
        productId: prod.id,
        productName: prod.name,
        type: 'reserved',
        quantity: cartItem.quantity,
        previousStock: prod.stock.onHand - prevReserved,
        newStock: prod.stock.onHand - (prevReserved + cartItem.quantity),
        referenceId: orderId,
        note: payload.isWhatsAppCheckout
          ? `Stock reserved via WhatsApp Order ${orderId}`
          : `Stock reserved for Order ${orderId}`,
        timestamp: nowIso,
        staffName: 'Online Store Engine',
        outletId: activeOutlet?.id,
        outletName: activeOutlet?.name,
      });

      const unitPrice = prod.dealPrice || prod.regularPrice;
      const hsnCode = getHsnForProduct(prod);
      const itemGst = gstCalc.itemsBreakdown.find((ib) => ib.productId === prod.id);

      return {
        productId: prod.id,
        productName: prod.name,
        sku: prod.sku,
        brand: prod.brand,
        image: prod.images[0] || '',
        variant: cartItem.selectedVariant,
        quantity: cartItem.quantity,
        mrp: prod.mrp,
        unitPrice,
        purchaseCost: prod.purchaseCost,
        gstRate: prod.gstRate,
        hsnCode,
        taxableValue: itemGst?.taxableValue,
        cgstAmount: itemGst?.cgstAmount,
        sgstAmount: itemGst?.sgstAmount,
        igstAmount: itemGst?.igstAmount,
        total: unitPrice * cartItem.quantity,
      };
    });

    // 3. Determine initial order status
    const isJeCash = payload.paymentMethod === 'je_cash';
    const isPartialCod = Boolean(
      payload.isPartialPrepaidCod &&
        payload.partialPrepaidAmount &&
        payload.partialPrepaidAmount > 0
    );
    const isPartialJeCash = isPartialCod && payload.partialPrepaidMethod === 'je_cash';

    if (isJeCash) {
      const currentBal = currentUser.rewardBalance || currentUser.jeCashBalance || 0;
      if (currentBal < finalAmount) {
        throw new Error(
          `Insufficient JE Cash balance (Available: ₹${currentBal.toLocaleString('en-IN')}, Required: ₹${finalAmount.toLocaleString('en-IN')}). JE Cash is non-refillable — please choose another payment method.`
        );
      }
    } else if (isPartialJeCash) {
      const currentBal = currentUser.rewardBalance || currentUser.jeCashBalance || 0;
      const reqAmt = payload.partialPrepaidAmount || 0;
      if (currentBal < reqAmt) {
        throw new Error(
          `Insufficient JE Cash balance for Partial Prepaid (Available: ₹${currentBal.toLocaleString('en-IN')}, Required: ₹${reqAmt.toLocaleString('en-IN')}). Please choose UPI / Online for Partial Prepaid.`
        );
      }
    }

    const isPureCod = payload.paymentMethod === 'cod' && !isPartialCod;
    const isPayOnCounter = payload.paymentMethod === 'store_pickup_pay';
    const isJeCashWallet = payload.paymentMethod === 'je_cash';
    const isDeferredDirectUpi = Boolean(
      payload.deferPaymentProof &&
        (payload.paymentMethod === 'upi_qr' || (isPartialCod && (payload.partialPrepaidMethod || 'upi_qr') === 'upi_qr'))
    );

    // Payment screenshot is ONLY required upfront when proof is NOT deferred to the Direct UPI App return step.
    // Direct UPI orders start strictly as payment_pending / pending and require UTR verification before confirmation.
    const requiresPaymentVerification = !isPureCod && !isPayOnCounter && !isJeCashWallet && !isDeferredDirectUpi;

    if (requiresPaymentVerification && !payload.paymentProof?.screenshotUrl) {
      throw new Error(
        isPartialCod
          ? 'Payment screenshot is mandatory for Partial Prepaid + Partial COD orders. Please upload your payment screenshot.'
          : 'Payment screenshot is mandatory for Online Prepaid orders. Please upload your payment screenshot.'
      );
    }

    // Anti-Fraud Unique UTR Verification: block missing, dummy, or reused UTR numbers
    if (requiresPaymentVerification) {
      const submittedUtr = normalizeUtr(payload.paymentProof?.utrNumber);
      if (!isValidUtrFormat(submittedUtr)) {
        recordFraudIncident({
          type: 'invalid_utr',
          severity: 'medium',
          actorName: payload.customer.name,
          actorPhone: currentCustomerPhone,
          actorEmail: payload.customer.email,
          summary: 'Invalid or missing UPI UTR reference rejected',
          detail: `Submitted UTR "${payload.paymentProof?.utrNumber || '(empty)'}" failed 10-24 char bank reference validation.`,
        });
        throw new Error(
          'A valid 12-digit UPI UTR / Bank Reference Number is mandatory for payment verification (e.g., 432198765432).'
        );
      }

      const dupCheck = findDuplicateUtrUsage(submittedUtr, orders, serviceRequests);
      if (dupCheck.isDuplicate) {
        recordFraudIncident({
          type: 'duplicate_utr',
          severity: 'high',
          actorName: payload.customer.name,
          actorPhone: currentCustomerPhone,
          actorEmail: payload.customer.email,
          summary: `Duplicate UTR reuse blocked (${submittedUtr})`,
          detail: `UTR ${submittedUtr} was already submitted on ${dupCheck.usedInRef}.`,
        });
        throw new Error(
          `Duplicate payment reference detected! UTR "${submittedUtr}" has already been used on ${dupCheck.usedInRef}. Please enter the unique UTR for this transaction.`
        );
      }
    }

    const isUpiPayment = payload.paymentMethod === 'upi_qr' || Boolean(payload.paymentProof?.screenshotUrl);
    const isOnlinePrepaid =
      isJeCash ||
      ['razorpay', 'online_razorpay', 'phonepe', 'paytm', 'cashfree', 'stripe'].includes(
        payload.paymentMethod
      );

    // Direct UPI deferred orders start in payment_pending until UTR is submitted & Admin verifies exact bank credit.
    const initialStatus: OrderStatus = isDeferredDirectUpi
      ? 'payment_pending'
      : requiresPaymentVerification
      ? 'payment_verifying'
      : 'pending';

    const paymentStatus: PaymentStatus = isJeCash
      ? 'paid'
      : isDeferredDirectUpi
      ? 'pending'
      : requiresPaymentVerification
      ? 'verifying'
      : 'pending';

    // 4. Generate dynamic QR code for order
    const trackingUrl = buildOrderTrackingUrl(orderId);
    let qrCodeDataUrl = '';
    try {
      qrCodeDataUrl = await generateQrDataUrl(trackingUrl, { width: 300 });
    } catch (e) {
      console.warn('QR code generation fallback', e);
    }

    // Calculate geospatial distance, ETA, and suggested route
    const outletCoords = sanitizeStoreCoordinates(activeOutlet?.coordinates, DEFAULT_STORE_COORDINATES);
    const customerCoords = sanitizeStoreCoordinates(payload.customer.coordinates, {
      lat: 19.4210,
      lng: 72.8235,
    });
    const distanceKm = payload.deliveryType === 'delivery'
      ? calculateHaversineDistanceKm(outletCoords, customerCoords)
      : 0;
    const eta = estimateDeliveryMinutes(distanceKm);
    const suggestedSteps = payload.deliveryType === 'delivery'
      ? generateSuggestedRouteSteps(activeOutlet?.name || 'Shop 09 Sai Dham Apt Flagship', payload.customer.area || 'Nalasopara East', distanceKm)
      : [];
    const navigationUrl = payload.deliveryType === 'delivery'
      ? getGoogleMapsNavigationUrl(outletCoords, customerCoords, payload.customer.name)
      : undefined;

    const generatedDeliveryCode = Math.floor(1000 + Math.random() * 9000).toString();
    const generatedCustomerCode8Digit = Math.floor(10000000 + Math.random() * 90000000).toString();
    const generatedRiderCode8Digit = Math.floor(10000000 + Math.random() * 90000000).toString();

    const resolvedOutlet =
      (payload.deliveryType === 'store_pickup' && payload.pickupOutletId
        ? outlets.find((o) => o.id === payload.pickupOutletId)
        : undefined) || activeOutlet;

    const matchingCounters = pickupCounters.filter(
      (c) => c.isActive && (!c.outletId || c.outletId === (resolvedOutlet?.id || 'OUTLET-NALASOPARA-MAIN'))
    );
    const chosenCounter =
      (payload.pickupCounterId ? pickupCounters.find((c) => c.id === payload.pickupCounterId) : undefined) ||
      matchingCounters.find((c) =>
        payload.deliveryType === 'store_pickup'
          ? c.counterType === 'customer_pickup' || c.counterType === 'both'
          : c.counterType === 'rider_pickup' || c.counterType === 'both'
      ) ||
      matchingCounters[0] ||
      INITIAL_PICKUP_COUNTERS[0];

    const generatedTxnId = isJeCash
      ? `JECASH-TXN-${Date.now().toString().slice(-6)}`
      : isPartialCod
      ? `PARTIAL-COD-${Date.now().toString().slice(-6)}`
      : isOnlinePrepaid
      ? `PAY-TXN-${Date.now().toString().slice(-6)}`
      : undefined;

    const newOrder: Order = {
      id: orderId,
      userId: currentUser?.id,
      invoiceNumber,
      createdAt: nowIso,
      outletId: resolvedOutlet?.id,
      outletName: resolvedOutlet?.name,
      deliveryCode: generatedDeliveryCode,
      pickupCounterId: chosenCounter?.id,
      pickupCounterNumber: chosenCounter?.counterNumber || 'Counter #1',
      pickupCounterName: chosenCounter?.counterName || 'Customer Express Pickup Desk',
      pickupStoreCompleteAddress:
        chosenCounter?.completeAddress ||
        `${resolvedOutlet?.address || 'Shop 09, Sai Dham Building, Near Achole Talav'}, ${resolvedOutlet?.city || 'Nalasopara East'}, ${resolvedOutlet?.pincode || '401209'}`,
      pickupStoreContactPerson:
        chosenCounter?.contactPerson || resolvedOutlet?.managerName || 'Store Counter Head',
      pickupStoreContactPhone:
        chosenCounter?.contactPhone || resolvedOutlet?.managerPhone || resolvedOutlet?.ownerPhone || settings.phone || '+91 98390 11223',
      pickupDate: payload.deliveryType === 'store_pickup' ? payload.pickupDate : undefined,
      pickupSlotLabel: payload.deliveryType === 'store_pickup' ? payload.pickupSlotLabel : undefined,
      itemPickupLocations:
        payload.deliveryType === 'store_pickup' && payload.itemPickupLocations && payload.itemPickupLocations.length > 0
          ? payload.itemPickupLocations
          : undefined,
      customerPickupCode8Digit: generatedCustomerCode8Digit,
      riderPickupCode8Digit: generatedRiderCode8Digit,
      customer: {
        ...payload.customer,
        id: currentUser?.id || payload.customer.id,
        name: cleanCustomerName(payload.customer.name),
        segment: customerSegment,
        segmentReason: customerSegments[normalizePhoneKey(currentCustomerPhone)]?.reason || (customerSegment === 'D' ? 'Fraud risk block' : 'Active verified account'),
        isB2B,
        placeOfSupply: gstCalc.placeOfSupply,
        stateCode: gstCalc.customerGstCode,
      },
      items: orderItems,
      subtotal: cartSubtotal,
      discountTotal: cartCouponDiscount + cartBulkDiscount.discountAmount + appliedPrepaidDiscount,
      couponCode: appliedCoupon?.code,
      couponDiscount: cartCouponDiscount,
      bulkDiscountAmount: cartBulkDiscount.discountAmount,
      appliedBulkRuleId: cartBulkDiscount.ruleId,
      appliedBulkRuleName: cartBulkDiscount.ruleName,
      prepaidDiscount: appliedPrepaidDiscount > 0 ? appliedPrepaidDiscount : undefined,
      codExtraCharge: appliedCodExtraCharge > 0 ? appliedCodExtraCharge : undefined,
      deliveryFee: deliveryFeeActual,
      taxAmount: gstCalc.totalTax,
      taxableAmount: gstCalc.taxableAmount,
      cgstAmount: gstCalc.cgstAmount,
      sgstAmount: gstCalc.sgstAmount,
      igstAmount: gstCalc.igstAmount,
      placeOfSupply: gstCalc.placeOfSupply,
      isB2BOrder: isB2B,
      b2bGstin: payload.customer.gstin,
      b2bBusinessName: payload.customer.businessName,
      eWayBillNumber,
      hsnSummary: gstCalc.hsnSummary,
      finalTotal: finalAmount,
      deliveryType: payload.deliveryType,
      isOpenBoxDelivery: payload.deliveryType === 'store_pickup' ? false : undefined,
      deliverySlot: payload.deliverySlot,
      paymentMethod: payload.paymentMethod,
      paymentStatus,
      isPartialPrepaidCod: isPartialCod,
      partialPrepaidAmount: isPartialCod ? payload.partialPrepaidAmount : undefined,
      codBalanceOnDelivery: isPartialCod ? payload.codBalanceOnDelivery : undefined,
      partialPrepaidMethod: isPartialCod ? payload.partialPrepaidMethod || 'upi_qr' : undefined,
      hubNotifiedForDispatch: Boolean(payload.informHubForDispatch || payload.isWhatsAppCheckout),
      paymentDetails: (isUpiPayment || generatedTxnId)
        ? {
            transactionId: payload.paymentProof?.utrNumber || generatedTxnId,
            utrNumber: payload.paymentProof?.utrNumber,
            screenshotUrl: payload.paymentProof?.screenshotUrl,
            expectedAmount: isPartialCod ? payload.partialPrepaidAmount || finalAmount : finalAmount,
            paidAt: isDeferredDirectUpi ? undefined : nowIso,
            submittedAt: isDeferredDirectUpi ? undefined : nowIso,
            verifiedBy: isUpiPayment
              ? undefined
              : isJeCash
              ? 'JE Cash Store Credit'
              : isPartialCod
              ? `Partial Prepaid (${(payload.partialPrepaidMethod || 'UPI').toUpperCase()}) + COD Balance`
              : `${payload.paymentMethod.toUpperCase()} Gateway`,
          }
        : undefined,
      orderStatus: initialStatus,
      statusHistory: [
        {
          status: initialStatus,
          timestamp: nowIso,
          note: isDeferredDirectUpi
            ? `Direct UPI App Payment initiated for ₹${(isPartialCod ? payload.partialPrepaidAmount || finalAmount : finalAmount).toLocaleString('en-IN')}. Awaiting UPI payment & UTR submission (Status: PENDING).`
            : isPartialCod
            ? `Partial Prepaid (₹${(payload.partialPrepaidAmount || 0).toLocaleString('en-IN')}) screenshot submitted for verification; balance ₹${(payload.codBalanceOnDelivery || 0).toLocaleString('en-IN')} payable to rider on delivery (COD).`
            : requiresPaymentVerification
            ? `Full Prepaid payment proof submitted by customer (UTR/Ref: ${payload.paymentProof?.utrNumber || 'Attached'}). Awaiting Admin/Store payment verification.`
            : `100% Cash on Delivery (COD) order placed — ₹${finalAmount.toLocaleString('en-IN')} to be collected by rider from customer at delivery. Awaiting Order Confirmation.`,
          updatedBy: payload.customer.name,
        },
      ],
      deliveryCoordinates: payload.deliveryType === 'delivery' ? customerCoords : undefined,
      outletCoordinates: outletCoords,
      distanceKm,
      estimatedDeliveryMinutes: eta.min,
      suggestedRoute: {
        distanceText: `${distanceKm} km`,
        durationText: eta.label,
        steps: suggestedSteps,
        navigationUrl,
      },
      qrCodeDataUrl,
      whatsappMessageSent: !!(payload.informHubForDispatch || payload.isWhatsAppCheckout),
    };

    // Save pinned location into customer's saved addresses for next orders
    if (payload.customer.coordinates && payload.deliveryType === 'delivery') {
      setCurrentUser((prev) => {
        const existingIdx = prev.savedAddresses.findIndex(
          (a) => a.addressLine.toLowerCase().trim() === payload.customer.address.toLowerCase().trim()
        );
        if (existingIdx >= 0) {
          const updated = [...prev.savedAddresses];
          updated[existingIdx] = {
            ...updated[existingIdx],
            coordinates: payload.customer.coordinates,
            tag: payload.customer.tag || updated[existingIdx].tag || 'Home',
          };
          return { ...prev, savedAddresses: updated };
        } else {
          const newAddress: Address = {
            id: `addr-${Date.now()}`,
            fullName: payload.customer.name,
            phone: payload.customer.phone,
            addressLine: payload.customer.address,
            area: payload.customer.area,
            city: payload.customer.city,
            state: payload.customer.state,
            pincode: payload.customer.pincode,
            landmark: payload.customer.landmark,
            coordinates: payload.customer.coordinates,
            tag: payload.customer.tag || 'Home',
          };
          return { ...prev, savedAddresses: [newAddress, ...prev.savedAddresses] };
        }
      });
    }

    // Deduct JE Cash balance if paid via JE Cash or Partial Prepaid via JE Cash
    if (isJeCash) {
      deductJeCashBalance(finalAmount, orderId, `Paid for Order #${orderId}`);
    } else if (isPartialJeCash && payload.partialPrepaidAmount) {
      deductJeCashBalance(
        payload.partialPrepaidAmount,
        orderId,
        `Partial Prepaid for COD Order #${orderId}`
      );
    }

    // Update state
    setProducts(newProducts);
    setStockMovements((prev) => [...newStockMovements, ...prev]);
    setOrders((prev) => [newOrder, ...prev]);

    // If bulk discount rule was applied, record analytics
    if (cartBulkDiscount.ruleId && cartBulkDiscount.discountAmount > 0) {
      setBulkDiscountRules((prev) =>
        prev.map((r) =>
          r.id === cartBulkDiscount.ruleId
            ? {
                ...r,
                timesApplied: (r.timesApplied || 0) + 1,
                totalSavingsGranted: (r.totalSavingsGranted || 0) + cartBulkDiscount.discountAmount,
                updatedAt: nowIso,
              }
            : r
        )
      );
    }

    // If coupon was used, increment usage count
    if (appliedCoupon) {
      setCoupons((prev) =>
        prev.map((c) => (c.id === appliedCoupon.id ? { ...c, timesUsed: c.timesUsed + 1 } : c))
      );
    }

    // Clear cart
    clearCart();

    // Non-blocking influencer/affiliate purchase attribution & commission calculation
    trackStorefrontAffiliateFunnel('checkout');
    const priorCustomerOrdersCount = orders.filter(
      (o) =>
        (currentUser?.id && o.userId === currentUser.id) ||
        (currentCustomerPhone && o.customer?.phone === currentCustomerPhone)
    ).length;
    void recordStorefrontAffiliateConversion({
      orderId: newOrder.id,
      customerId: newOrder.userId || newOrder.customer.id,
      customerName: newOrder.customer.name,
      customerPhone: newOrder.customer.phone,
      customerEmail: newOrder.customer.email,
      orderTotal: newOrder.finalTotal,
      paymentMethod: newOrder.paymentMethod,
      couponCode: newOrder.couponCode,
      isFirstCustomerOrder: priorCustomerOrdersCount === 0,
      branchId: newOrder.outletId,
      orderTimestamp: newOrder.createdAt,
      items: newOrder.items.map((item) => {
        const matchedProd = products.find((p) => p.id === item.productId);
        const matchedCat = matchedProd
          ? categories.find((c) => c.id === matchedProd.categoryId)?.name
          : undefined;
        return {
          productId: item.productId,
          productName: item.productName,
          category: matchedCat || matchedProd?.categoryId || 'Electronics',
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          lineTotal: item.total,
        };
      }),
    });

    // Auto-route order to COCO Warehouse WMS & generate walking picklist
    try {
      routeOrderToWms(newOrder);
    } catch (e) {
      console.warn('COCO WMS auto routing log:', e);
    }

    // Automation: Trigger Admin & Store Panel Confirmation Popups
    // - Pure COD: COD is collected by rider at delivery, so skip Payment Confirmation (Step 1) and go straight to Order Confirmation (Step 2).
    // - Full Prepaid & Partial Prepaid + Partial COD: Trigger 1st Payment Confirmation, then 2nd Order Confirmation.
    if (isPureCod) {
      if (settings.autoPopupOrderConfirmation !== false) {
        setPendingOrderConfirmation({ order: newOrder, step: 'order' });
      }
    } else if (settings.autoPopupPaymentConfirmation !== false) {
      setPendingOrderConfirmation({ order: newOrder, step: 'payment' });
    } else if (settings.autoPopupOrderConfirmation !== false) {
      setPendingOrderConfirmation({ order: newOrder, step: 'order' });
    }

    return newOrder;
  };

  // Status transitions & inventory reconciliation
  const updateOrderStatus = (
    orderId: string,
    newStatus: OrderStatus,
    note?: string,
    updatedBy: string = 'Authorized Staff'
  ) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';

    // Cross-store isolation: store/seller roles cannot mutate orders belonging to another outlet
    if (
      targetOrder &&
      ['store_manager', 'outlet_owner', 'pos_user'].includes(currentRole) &&
      !canActorManageOutlet({
        role: currentRole,
        userRole: currentUser?.role,
        userStoreId: currentUser?.storeId,
        targetOutletId: targetOrder.outletId || targetOrder.dispatchDetails?.outletId,
      })
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'high',
        summary: `Cross-store order mutation blocked (#${orderId})`,
        detail: `Store staff (${currentUser?.storeId || 'unassigned'}) attempted to move Order #${orderId} belonging to outlet "${targetOrder.outletId || 'unknown'}" to "${newStatus}".`,
      });
      return;
    }

    // Prevent sellers from marking an unverified prepaid order as Delivered to trigger false payouts
    if (
      targetOrder &&
      newStatus === 'delivered' &&
      !isSuperAdminActor &&
      targetOrder.paymentMethod !== 'cod' &&
      targetOrder.paymentMethod !== 'store_pickup_pay' &&
      targetOrder.paymentStatus !== 'verified_paid'
    ) {
      recordFraudIncident({
        type: 'seller_payout_fraud_blocked',
        severity: 'high',
        summary: `Premature delivery of unpaid prepaid order blocked (#${orderId})`,
        detail: `Attempted to mark prepaid Order #${orderId} as delivered while paymentStatus is "${targetOrder.paymentStatus}".`,
      });
      return;
    }

    if (targetOrder && settings.strictStatusProgression !== false) {
      const currentRank = ORDER_STATUS_PROGRESSION_RANK[targetOrder.orderStatus] || 0;
      const targetRank = ORDER_STATUS_PROGRESSION_RANK[newStatus] || 0;
      if (
        targetRank < currentRank &&
        newStatus !== 'cancelled' &&
        newStatus !== 'returned'
      ) {
        console.warn(
          `[Strict Status Lock] Cannot revert Order #${orderId} from "${targetOrder.orderStatus}" to "${newStatus}". Previous status is locked and disabled.`
        );
        return;
      }
    }

    // Policy: Manual order pack only through the WMS. Reject manual packed attempts without WMS origin
    if (newStatus === 'packed') {
      const isWmsOrigin =
        note?.toLowerCase().includes('wms') ||
        note?.toLowerCase().includes('packet id') ||
        updatedBy?.toLowerCase().includes('packer') ||
        updatedBy?.toLowerCase().includes('wms');
      if (!isWmsOrigin) {
        console.warn(
          `[WMS Policy Lock] Order #${orderId} can only be packed through the WMS packing station or packer mobile app. Manual packing from admin or store portal is prohibited.`
        );
        return;
      }
    }

    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;

        const previousStatus = order.orderStatus;
        const nowIso = new Date().toISOString();

        // 1. If transitioning to CANCELLED: release reserved stock back
        if (newStatus === 'cancelled' && previousStatus !== 'cancelled') {
          setProducts((currProducts) =>
            currProducts.map((p) => {
              const orderedItem = order.items.find((item) => item.productId === p.id);
              if (!orderedItem) return p;

              const releasedQty = orderedItem.quantity;
              const newReserved = Math.max(0, p.stock.reserved - releasedQty);

              setStockMovements((sm) => [
                {
                  id: `sm-rel-${Date.now()}-${p.id}`,
                  productId: p.id,
                  productName: p.name,
                  type: 'reservation_released',
                  quantity: releasedQty,
                  previousStock: p.stock.onHand - p.stock.reserved,
                  newStock: p.stock.onHand - newReserved,
                  referenceId: orderId,
                  note: `Released reservation upon order cancellation (${note || 'Customer / Staff action'})`,
                  timestamp: nowIso,
                  staffName: updatedBy,
                },
                ...sm,
              ]);

              return {
                ...p,
                stock: {
                  ...p.stock,
                  reserved: newReserved,
                },
              };
            })
          );
        }

        // 2. If transitioning to DELIVERED or CONFIRMED from pending: deduct permanently from onHand
        if (
          (newStatus === 'delivered' && previousStatus !== 'delivered') ||
          (newStatus === 'confirmed' && previousStatus === 'awaiting_whatsapp_confirmation')
        ) {
          if (newStatus === 'delivered') {
            setProducts((currProducts) =>
              currProducts.map((p) => {
                const orderedItem = order.items.find((item) => item.productId === p.id);
                if (!orderedItem) return p;

                const qty = orderedItem.quantity;
                const newOnHand = Math.max(0, p.stock.onHand - qty);
                const newReserved = Math.max(0, p.stock.reserved - qty);

                setStockMovements((sm) => [
                  {
                    id: `sm-sold-${Date.now()}-${p.id}`,
                    productId: p.id,
                    productName: p.name,
                    type: 'sold',
                    quantity: qty,
                    previousStock: p.stock.onHand,
                    newStock: newOnHand,
                    referenceId: orderId,
                    note: `Stock permanently committed upon order delivery`,
                    timestamp: nowIso,
                    staffName: updatedBy,
                  },
                  ...sm,
                ]);

                return {
                  ...p,
                  stock: {
                    ...p.stock,
                    onHand: newOnHand,
                    reserved: newReserved,
                  },
                };
              })
            );
          }
        }

        const newPaymentStatus: PaymentStatus =
          newStatus === 'delivered' && order.paymentMethod === 'cod'
            ? 'verified_paid'
            : order.paymentStatus;

        return {
          ...order,
          orderStatus: newStatus,
          paymentStatus: newPaymentStatus,
          statusHistory: [
            ...order.statusHistory,
            {
              status: newStatus,
              timestamp: nowIso,
              note: note || `Order status updated to ${newStatus}`,
              updatedBy,
            },
          ],
        };
      })
    );

    // Non-blocking WhatsApp CRM Automation lifecycle hook
    if (targetOrder && targetOrder.customer?.phone) {
      const triggerMap: Partial<Record<OrderStatus, 'order_packed' | 'order_dispatched' | 'order_delivered' | 'order_cancelled'>> = {
        packed: 'order_packed',
        out_for_delivery: 'order_dispatched',
        delivered: 'order_delivered',
        cancelled: 'order_cancelled',
      };
      const waTrigger = triggerMap[newStatus];
      if (waTrigger) {
        void triggerWhatsAppAutomationEvent({
          triggerType: waTrigger,
          phone: targetOrder.customer.phone,
          customerName: targetOrder.customer.name,
          orderId: targetOrder.id,
          orderValue: targetOrder.finalTotal,
          paymentStatus: targetOrder.paymentStatus,
        }).catch(() => {
          // Non-blocking: never interfere with core order status updates
        });
      }
    }

    // Non-blocking affiliate commission lifecycle sync when order is delivered, cancelled, or returned
    if (targetOrder && (newStatus === 'delivered' || newStatus === 'cancelled' || newStatus === 'returned')) {
      void syncStorefrontAffiliateOrderStatus(targetOrder.id, newStatus);
    }
  };

  // ============================================================================
  // CENTRALIZED RBAC STATE, DENY-BY-DEFAULT ENGINE & IMMUTABLE AUDIT LOGS
  // ============================================================================
  const [rbacRoles, setRbacRoles] = useState<RbacRoleDefinition[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}rbac_roles`);
      if (saved) {
        const parsed: RbacRoleDefinition[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const existingIds = new Set(parsed.map((r) => r.id));
          const missingDefaults = DEFAULT_RBAC_ROLES.filter((d) => !existingIds.has(d.id));
          return [...parsed, ...missingDefaults];
        }
      }
    } catch {
      // Fall back to default role matrix
    }
    return DEFAULT_RBAC_ROLES;
  });

  const [rbacAuditLogs, setRbacAuditLogs] = useState<RbacAuditLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}rbac_audit_logs`);
      if (saved) {
        const parsed: RbacAuditLogEntry[] = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Fall back to empty log
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}rbac_roles`, JSON.stringify(rbacRoles));
    } catch {
      // Storage quota fallback
    }
  }, [rbacRoles]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}rbac_audit_logs`, JSON.stringify(rbacAuditLogs.slice(0, 1500)));
    } catch {
      // Storage quota fallback
    }
  }, [rbacAuditLogs]);

  const currentRbacSubject: RbacSubject = useMemo(() => {
    const liveAccount = accounts.find(
      (a) =>
        a.id === currentUser.id ||
        (currentUser.email && a.email.toLowerCase() === currentUser.email.toLowerCase())
    );
    const effectiveRole = liveAccount?.role || currentRole || currentUser.role || 'customer';
    const matchedRider =
      effectiveRole === 'delivery_staff'
        ? ridersList.find(
            (r) =>
              r.id === liveAccount?.linkedRiderId ||
              (liveAccount?.email && r.email?.toLowerCase() === liveAccount.email.toLowerCase()) ||
              (liveAccount?.phone &&
                normalizeMobileForCheck(r.phone) === normalizeMobileForCheck(liveAccount.phone))
          )
        : undefined;

    return {
      id: liveAccount?.id || currentUser.id,
      name: liveAccount?.name || currentUser.name,
      email: liveAccount?.email || currentUser.email,
      role: effectiveRole,
      additionalRoles: liveAccount?.additionalRoles || currentUser.additionalRoles || [],
      department: liveAccount?.department || currentUser.department,
      allowedDepartments: liveAccount?.allowedDepartments || currentUser.allowedDepartments,
      outletId: liveAccount?.outletId || currentUser.storeId,
      storeId: liveAccount?.outletId || currentUser.storeId,
      allowedOutletIds: liveAccount?.allowedOutletIds || currentUser.allowedOutletIds,
      allowedWarehouseIds: liveAccount?.allowedWarehouseIds || currentUser.allowedWarehouseIds,
      isAuthenticated,
      isActive: liveAccount ? liveAccount.isActive !== false : true,
      accountStatus: liveAccount?.accountStatus || 'active',
      adminApprovalStatus: liveAccount?.adminApprovalStatus || 'approved',
      temporaryGrants: liveAccount?.temporaryGrants || currentUser.temporaryGrants || [],
      linkedRiderId: matchedRider?.id || liveAccount?.linkedRiderId || currentUser.linkedRiderId,
    };
  }, [accounts, currentUser, currentRole, isAuthenticated, ridersList]);

  const logRbacAudit = (entry: {
    eventType: RbacAuditEventType;
    action: string;
    module: RbacModuleId | 'auth' | 'routing' | 'api';
    recordRef?: string;
    status?: 'success' | 'denied' | 'error';
    detail: string;
    actorOverride?: { id: string; name: string; role: string; effectiveRoles?: string[] };
  }) => {
    const timestamp = new Date().toISOString();
    const actorId = entry.actorOverride?.id || currentRbacSubject.id || 'anonymous';
    const actorName = entry.actorOverride?.name || currentRbacSubject.name || 'Guest User';
    const actorRole = entry.actorOverride?.role || currentRbacSubject.role || 'customer';
    const effectiveRoles = entry.actorOverride?.effectiveRoles || [
      actorRole,
      ...(currentRbacSubject.additionalRoles || []),
    ];
    const status = entry.status || 'success';

    setRbacAuditLogs((prev) => {
      const prevHash = prev.length > 0 ? prev[0].integrityHash : 'GENESIS';
      const integrityHash = computeAuditIntegrityHash(
        `${timestamp}|${actorId}|${entry.action}|${entry.module}|${status}`,
        prevHash
      );
      const newEntry: RbacAuditLogEntry = {
        id: `audit-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
        timestamp,
        userId: actorId,
        userName: actorName,
        role: actorRole,
        effectiveRoles,
        eventType: entry.eventType,
        action: entry.action,
        module: entry.module,
        recordRef: entry.recordRef,
        department: String(currentRbacSubject.department || ''),
        ipAddress: 'client-session',
        status,
        detail: entry.detail,
        integrityHash,
      };
      return [newEntry, ...prev].slice(0, 1500);
    });
  };

  const checkPermission = (
    module: RbacModuleId,
    action: PermissionAction,
    resource?: RbacResourceScope
  ): RbacDecision => {
    return evaluateAccess(currentRbacSubject, module, action, rbacRoles, resource);
  };

  // ============================================================================
  // STRICT ORDER AUTHENTICATION, CUSTOMER ISOLATION & OPAQUE URL ENFORCEMENT
  // ============================================================================
  const canAccessOrder = (order: Order | null | undefined): boolean => {
    return canUserAccessOrder({
      order,
      user: currentUser,
      role: currentRole,
      isAuthenticated,
      checkPermission: (m, a) => checkPermission(m, a).allowed,
    });
  };

  const scopedOrders: Order[] = useMemo(() => {
    return filterOrdersForUser({
      orders,
      user: currentUser,
      role: currentRole,
      isAuthenticated,
      checkPermission: (m, a) => checkPermission(m, a).allowed,
    });
  }, [orders, currentUser, currentRole, isAuthenticated, currentRbacSubject, rbacRoles]);

  const activeCustomerOrders: Order[] = useMemo(
    () => scopedOrders.filter((o) => isActiveOrderStatus(o.orderStatus)),
    [scopedOrders]
  );

  const pastCustomerOrders: Order[] = useMemo(
    () => scopedOrders.filter((o) => isPastOrderStatus(o.orderStatus)),
    [scopedOrders]
  );

  const lookupOrderByIdSecure = (
    orderIdInput: string
  ): { ok: true; order: Order; accessToken: string } | { ok: false; error: string } => {
    if (!isAuthenticated || !currentUser?.id || currentUser.id === 'guest') {
      return { ok: false, error: ORDER_ACCESS_DENIED_MESSAGE };
    }
    const clean = String(orderIdInput || '').trim();
    if (!clean) {
      return { ok: false, error: ORDER_ACCESS_DENIED_MESSAGE };
    }

    // 1. Check only within strictly authorized orders
    const ownedMatch = scopedOrders.find(
      (o) =>
        o.id.toLowerCase() === clean.toLowerCase() ||
        o.invoiceNumber.toLowerCase() === clean.toLowerCase()
    );
    if (ownedMatch) {
      const accessToken = getOrCreateOpaqueOrderToken(ownedMatch.id, currentUser.id);
      return { ok: true, order: ownedMatch, accessToken };
    }

    // 2. If the Order ID exists for ANOTHER customer, log a denied IDOR audit event
    // without leaking any existence or metadata back to the caller
    const crossCustomerExists = orders.some(
      (o) =>
        o.id.toLowerCase() === clean.toLowerCase() ||
        o.invoiceNumber.toLowerCase() === clean.toLowerCase()
    );
    if (crossCustomerExists) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'orders.cross_customer_lookup_blocked',
        module: 'orders',
        recordRef: clean.slice(0, 64),
        status: 'denied',
        detail: `Blocked cross-customer order lookup attempt by user ${currentUser.id} (${currentRole}).`,
      });
    }

    return { ok: false, error: ORDER_ACCESS_DENIED_MESSAGE };
  };

  const setSelectedOrderForModalSafe = (order: Order | null) => {
    if (!order) {
      setSelectedOrderForModal(null);
      return;
    }
    if (!canAccessOrder(order)) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'orders.unauthorized_selection_blocked',
        module: 'orders',
        recordRef: order.id,
        status: 'denied',
        detail: 'Blocked unauthorized order selection in modal state.',
      });
      setSelectedOrderForModal(null);
      setOrderSecurityNotice(ORDER_ACCESS_DENIED_MESSAGE);
      return;
    }
    setOrderSecurityNotice(null);
    setSelectedOrderForModal(order);
  };

  const PROTECTED_ORDER_MODALS = new Set([
    'order_tracking',
    'customer_account',
    'invoice',
    'order_confirmation',
  ]);

  const setActiveModalSafe = (modal: string | null) => {
    if (modal && PROTECTED_ORDER_MODALS.has(modal) && !isAuthenticated) {
      clearSensitiveOrderCaches();
      setSelectedOrderForModal(null);
      setPostLoginRedirectTarget(modal === 'order_tracking' ? 'order_tracking' : 'customer_account');
      setOrderSecurityNotice('Please sign in to your customer account to view and track your orders.');
      setAuthInitialMode('customer_login');
      setActiveModal('auth');
      sanitizeOrderUrlInBrowser('/');
      return;
    }
    if (modal === 'order_tracking' || modal === 'customer_account') {
      sanitizeOrderUrlInBrowser('/orders');
    } else if (modal === null && typeof window !== 'undefined' && window.location.pathname.startsWith('/orders')) {
      sanitizeOrderUrlInBrowser('/');
    }
    setActiveModal(modal);
  };

  const setActiveModalSafeRef = useRef(setActiveModalSafe);
  setActiveModalSafeRef.current = setActiveModalSafe;
  const setActiveModalStable = useCallback((modal: string | null) => {
    setActiveModalSafeRef.current(modal);
  }, []);

  // Clear selected order immediately if user signs out or loses ownership
  useEffect(() => {
    if (!isAuthenticated) {
      if (selectedOrderForModal) {
        setSelectedOrderForModal(null);
      }
      if (activeModal && PROTECTED_ORDER_MODALS.has(activeModal)) {
        setPostLoginRedirectTarget(activeModal === 'order_tracking' ? 'order_tracking' : 'customer_account');
        setOrderSecurityNotice('Please sign in to your customer account to view your orders.');
        setAuthInitialMode('customer_login');
        setActiveModal('auth');
      }
    } else if (selectedOrderForModal && !canAccessOrder(selectedOrderForModal)) {
      setSelectedOrderForModal(null);
    }
  }, [isAuthenticated, currentUser, currentRole]);

  // Hardened Order URL interceptor:
  // - Strips dynamic sequential order IDs, phone numbers & customer IDs from browser URL
  // - Redirects unauthenticated visitors straight to Customer Login and clears cached state
  // - Accepts ONLY session-bound opaque order tokens belonging to the logged-in user
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const inspection = inspectOrderUrlAttempt(window.location.pathname, window.location.search);
    if (
      !inspection.isOrdersPath &&
      !inspection.hadDynamicOrderSegment &&
      !inspection.hadSensitiveQueryParams
    ) {
      return;
    }

    if (!isAuthenticated) {
      clearSensitiveOrderCaches();
      setSelectedOrderForModal(null);
      sanitizeOrderUrlInBrowser('/');
      setPostLoginRedirectTarget(inspection.isTrackingShortcut ? 'order_tracking' : 'customer_account');
      setOrderSecurityNotice('Sign in to your account to securely view and track your orders.');
      setAuthInitialMode('customer_login');
      setActiveModal('auth');
      return;
    }

    if (inspection.hadDynamicOrderSegment || inspection.hadSensitiveQueryParams) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'orders.unsafe_url_param_stripped',
        module: 'routing',
        recordRef: inspection.blockedRawValues.join(', ').slice(0, 120),
        status: 'denied',
        detail: 'Stripped direct/predictable order identifier or customer query parameter from URL.',
      });
      sanitizeOrderUrlInBrowser('/orders');
      setSelectedOrderForModal(null);
      setOrderSecurityNotice(ORDER_ACCESS_DENIED_MESSAGE);
      setActiveModal(inspection.isTrackingShortcut ? 'order_tracking' : 'customer_account');
      return;
    }

    if (inspection.opaqueTokenFromPath) {
      const resolvedId = resolveOpaqueOrderToken(inspection.opaqueTokenFromPath, currentUser.id);
      const matched = resolvedId ? scopedOrders.find((o) => o.id === resolvedId) : undefined;
      sanitizeOrderUrlInBrowser('/orders');
      if (matched) {
        setSelectedOrderForModal(matched);
        setOrderSecurityNotice(null);
        setActiveModal('order_tracking');
      } else {
        setSelectedOrderForModal(null);
        setOrderSecurityNotice(ORDER_ACCESS_DENIED_MESSAGE);
        setActiveModal('order_tracking');
      }
      return;
    }

    // Clean authenticated /orders or /track visit
    sanitizeOrderUrlInBrowser('/orders');
    setActiveModal(inspection.isTrackingShortcut ? 'order_tracking' : 'customer_account');
  }, [isAuthenticated, currentUser.id, scopedOrders]);

  const securityHealthReport: RbacSecurityHealthReport = useMemo(() => {
    return computeSecurityHealthReport({
      accounts,
      roles: rbacRoles,
      auditLogs: rbacAuditLogs,
    });
  }, [accounts, rbacRoles, rbacAuditLogs]);

  const createRbacRole = (payload: {
    id?: string;
    name: string;
    description: string;
    department: RbacDepartment;
    allowedDepartments: RbacDepartment[];
    permissions: RolePermissionMatrix;
  }) => {
    const perm = checkPermission('rbac_security', 'create');
    if (!perm.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'rbac.role.create',
        module: 'rbac_security',
        status: 'denied',
        detail: perm.reason,
      });
      return { success: false, message: perm.reason };
    }
    const cleanName = payload.name.trim();
    if (!cleanName) return { success: false, message: 'Role name is required.' };
    const cleanId = (payload.id || cleanName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48);
    if (!cleanId) return { success: false, message: 'Valid role identifier is required.' };
    if (rbacRoles.some((r) => r.id === cleanId)) {
      return { success: false, message: `Role ID "${cleanId}" already exists.` };
    }
    const now = new Date().toISOString();
    const newRole: RbacRoleDefinition = {
      id: cleanId,
      name: cleanName,
      description: payload.description.trim() || `Custom role for ${payload.department} department`,
      department: payload.department,
      allowedDepartments:
        payload.allowedDepartments.length > 0 ? payload.allowedDepartments : [payload.department],
      isSystem: false,
      isActive: true,
      permissions: payload.permissions,
      createdAt: now,
      updatedAt: now,
      createdBy: currentRbacSubject.name,
    };
    setRbacRoles((prev) => [...prev, newRole]);
    logRbacAudit({
      eventType: 'role_created',
      action: 'rbac.role.create',
      module: 'rbac_security',
      recordRef: newRole.id,
      status: 'success',
      detail: `Created role "${newRole.name}" (${newRole.id}) in ${newRole.department} department.`,
    });
    return { success: true, message: `Role "${newRole.name}" created.`, role: newRole };
  };

  const updateRbacRole = (
    roleId: string,
    updates: Partial<
      Pick<RbacRoleDefinition, 'name' | 'description' | 'department' | 'allowedDepartments' | 'permissions'>
    >
  ) => {
    const perm = checkPermission('rbac_security', 'edit');
    if (!perm.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'rbac.role.update',
        module: 'rbac_security',
        recordRef: roleId,
        status: 'denied',
        detail: perm.reason,
      });
      return { success: false, message: perm.reason };
    }
    const target = rbacRoles.find((r) => r.id === roleId);
    if (!target) return { success: false, message: 'Role not found.' };
    if (roleId === 'super_admin' && updates.permissions) {
      return { success: false, message: 'Super Admin master permissions cannot be stripped.' };
    }
    setRbacRoles((prev) =>
      prev.map((r) =>
        r.id === roleId
          ? {
              ...r,
              ...updates,
              updatedAt: new Date().toISOString(),
            }
          : r
      )
    );
    logRbacAudit({
      eventType: updates.permissions ? 'permission_updated' : 'role_updated',
      action: 'rbac.role.update',
      module: 'rbac_security',
      recordRef: roleId,
      status: 'success',
      detail: `Updated role "${target.name}" (${roleId}) — permissions refreshed live.`,
    });
    return { success: true, message: `Role "${target.name}" updated and live permissions refreshed.` };
  };

  const duplicateRbacRole = (sourceRoleId: string, newName: string) => {
    const perm = checkPermission('rbac_security', 'create');
    if (!perm.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'rbac.role.duplicate',
        module: 'rbac_security',
        recordRef: sourceRoleId,
        status: 'denied',
        detail: perm.reason,
      });
      return { success: false, message: perm.reason };
    }
    const source = rbacRoles.find((r) => r.id === sourceRoleId);
    if (!source) return { success: false, message: 'Source role not found.' };
    const cleanName = newName.trim() || `${source.name} Copy`;
    const baseId = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
    let candidateId = baseId || `${source.id}_copy`;
    let suffix = 2;
    while (rbacRoles.some((r) => r.id === candidateId)) {
      candidateId = `${baseId || source.id}_${suffix++}`;
    }
    const now = new Date().toISOString();
    const duplicated: RbacRoleDefinition = {
      ...source,
      id: candidateId,
      name: cleanName,
      isSystem: false,
      isDeprecated: false,
      canonicalRoleId: undefined,
      isActive: true,
      allowedDepartments: [...source.allowedDepartments],
      permissions: Object.fromEntries(
        Object.entries(source.permissions).map(([k, v]) => [k, [...(v || [])]])
      ),
      createdAt: now,
      updatedAt: now,
      createdBy: currentRbacSubject.name,
    };
    setRbacRoles((prev) => [...prev, duplicated]);
    logRbacAudit({
      eventType: 'role_duplicated',
      action: 'rbac.role.duplicate',
      module: 'rbac_security',
      recordRef: `${sourceRoleId} -> ${duplicated.id}`,
      status: 'success',
      detail: `Duplicated role "${source.name}" into "${duplicated.name}" (${duplicated.id}).`,
    });
    return { success: true, message: `Duplicated "${source.name}" as "${duplicated.name}".`, role: duplicated };
  };

  const toggleRbacRoleActive = (roleId: string, isActive: boolean) => {
    const perm = checkPermission('rbac_security', 'manage');
    if (!perm.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'rbac.role.toggle_status',
        module: 'rbac_security',
        recordRef: roleId,
        status: 'denied',
        detail: perm.reason,
      });
      return { success: false, message: perm.reason };
    }
    if (roleId === 'super_admin' && !isActive) {
      return { success: false, message: 'Protected: Super Admin role can never be deactivated.' };
    }
    const target = rbacRoles.find((r) => r.id === roleId);
    if (!target) return { success: false, message: 'Role not found.' };
    setRbacRoles((prev) =>
      prev.map((r) =>
        r.id === roleId ? { ...r, isActive, updatedAt: new Date().toISOString() } : r
      )
    );
    logRbacAudit({
      eventType: 'role_status_changed',
      action: isActive ? 'rbac.role.activate' : 'rbac.role.deactivate',
      module: 'rbac_security',
      recordRef: roleId,
      status: 'success',
      detail: `${isActive ? 'Activated' : 'Deactivated'} role "${target.name}" (${roleId}).`,
    });
    return {
      success: true,
      message: `Role "${target.name}" is now ${isActive ? 'ACTIVE' : 'INACTIVE'}.`,
    };
  };

  const updateUserRbacAssignment = (
    userId: string,
    updates: {
      role?: Role;
      additionalRoles?: string[];
      department?: UserAccount['department'];
      allowedDepartments?: RbacDepartment[];
      allowedOutletIds?: string[];
      allowedWarehouseIds?: string[];
    }
  ) => {
    const perm = checkPermission('rbac_security', 'assign');
    if (!perm.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'rbac.user.assign_scope',
        module: 'rbac_security',
        recordRef: userId,
        status: 'denied',
        detail: perm.reason,
      });
      return { success: false, message: perm.reason };
    }
    const target = accounts.find((a) => a.id === userId);
    if (!target) return { success: false, message: 'User account not found.' };

    // Last Super Admin protection
    if (target.role === 'super_admin' && updates.role && updates.role !== 'super_admin') {
      const otherActiveSuperAdmins = accounts.filter(
        (a) =>
          a.id !== userId &&
          a.role === 'super_admin' &&
          a.isActive !== false &&
          a.accountStatus !== 'terminated' &&
          a.accountStatus !== 'suspended'
      );
      if (otherActiveSuperAdmins.length === 0) {
        return {
          success: false,
          message: 'Safety Lock: Cannot demote the last active Super Admin account.',
        };
      }
    }

    setAccounts((prev) =>
      prev.map((acc) =>
        acc.id === userId
          ? {
              ...acc,
              ...(updates.role ? { role: updates.role } : {}),
              ...(updates.additionalRoles !== undefined ? { additionalRoles: updates.additionalRoles } : {}),
              ...(updates.department !== undefined ? { department: updates.department } : {}),
              ...(updates.allowedDepartments !== undefined
                ? { allowedDepartments: updates.allowedDepartments }
                : {}),
              ...(updates.allowedOutletIds !== undefined
                ? { allowedOutletIds: updates.allowedOutletIds }
                : {}),
              ...(updates.allowedWarehouseIds !== undefined
                ? { allowedWarehouseIds: updates.allowedWarehouseIds }
                : {}),
            }
          : acc
      )
    );

    logRbacAudit({
      eventType: 'user_scope_updated',
      action: 'rbac.user.assign_scope',
      module: 'rbac_security',
      recordRef: `${target.name} (${target.id})`,
      status: 'success',
      detail: `Updated roles/scopes for ${target.name}: primary=${updates.role || target.role}, extra=[${(updates.additionalRoles ?? target.additionalRoles ?? []).join(', ')}].`,
    });
    return { success: true, message: `Access roles and department/location scopes updated for ${target.name}.` };
  };

  const grantTemporaryPermission = (
    userId: string,
    payload: {
      module: RbacModuleId;
      actions: PermissionAction[];
      expiresAt: string;
      reason: string;
      departmentOverride?: RbacDepartment;
    }
  ) => {
    const perm = checkPermission('rbac_security', 'assign');
    if (!perm.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'rbac.temp_grant.issue',
        module: 'rbac_security',
        recordRef: userId,
        status: 'denied',
        detail: perm.reason,
      });
      return { success: false, message: perm.reason };
    }
    const target = accounts.find((a) => a.id === userId);
    if (!target) return { success: false, message: 'User account not found.' };
    if (!payload.actions.length) return { success: false, message: 'Select at least one permission action.' };
    const expMs = new Date(payload.expiresAt).getTime();
    if (!Number.isFinite(expMs) || expMs <= Date.now()) {
      return { success: false, message: 'Expiry date/time must be in the future.' };
    }
    const grant = {
      id: `tgrant-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      module: payload.module,
      actions: payload.actions,
      expiresAt: new Date(expMs).toISOString(),
      grantedBy: currentRbacSubject.name,
      grantedAt: new Date().toISOString(),
      reason: payload.reason.trim() || 'Authorized temporary operational access',
      departmentOverride: payload.departmentOverride,
    };
    setAccounts((prev) =>
      prev.map((acc) =>
        acc.id === userId
          ? { ...acc, temporaryGrants: [grant, ...(acc.temporaryGrants || [])] }
          : acc
      )
    );
    logRbacAudit({
      eventType: 'temp_grant_issued',
      action: `temp_grant.${payload.module}`,
      module: 'rbac_security',
      recordRef: `${target.name} (${grant.id})`,
      status: 'success',
      detail: `Granted temporary [${payload.actions.join(', ')}] on ${payload.module} to ${target.name} until ${grant.expiresAt}. Reason: ${grant.reason}`,
    });
    return { success: true, message: `Temporary permission granted to ${target.name} until ${new Date(expMs).toLocaleString('en-IN')}.` };
  };

  const revokeTemporaryPermission = (userId: string, grantId: string) => {
    const perm = checkPermission('rbac_security', 'manage');
    if (!perm.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'rbac.temp_grant.revoke',
        module: 'rbac_security',
        recordRef: `${userId}/${grantId}`,
        status: 'denied',
        detail: perm.reason,
      });
      return { success: false, message: perm.reason };
    }
    const target = accounts.find((a) => a.id === userId);
    if (!target) return { success: false, message: 'User account not found.' };
    const nowIso = new Date().toISOString();
    setAccounts((prev) =>
      prev.map((acc) =>
        acc.id === userId
          ? {
              ...acc,
              temporaryGrants: (acc.temporaryGrants || []).map((g) =>
                g.id === grantId
                  ? { ...g, revokedAt: nowIso, revokedBy: currentRbacSubject.name }
                  : g
              ),
            }
          : acc
      )
    );
    logRbacAudit({
      eventType: 'temp_grant_revoked',
      action: 'rbac.temp_grant.revoke',
      module: 'rbac_security',
      recordRef: `${target.name} (${grantId})`,
      status: 'success',
      detail: `Immediately revoked temporary grant ${grantId} for ${target.name}.`,
    });
    return { success: true, message: `Temporary permission immediately revoked for ${target.name}.` };
  };

  const verifyOrderPayment = (orderId: string, transactionId?: string) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    const isOwnCustomerOrder =
      currentRbacSubject.role === 'customer' &&
      Boolean(
        targetOrder &&
          (targetOrder.userId === currentRbacSubject.id ||
            (currentRbacSubject.email &&
              targetOrder.customer?.email?.toLowerCase() === currentRbacSubject.email.toLowerCase()))
      );
    const financePerm = checkPermission('finance', 'approve');
    const orderPerm = checkPermission('orders', 'edit');

    if (!isOwnCustomerOrder && !financePerm.allowed && !orderPerm.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'finance.verify_order_payment',
        module: 'finance',
        recordRef: orderId,
        status: 'denied',
        detail: `Blocked unauthorized payment verification for order ${orderId}.`,
      });
      return;
    }

    const txId = transactionId || `TXN-UPI-${Math.floor(1000000000 + Math.random() * 9000000000)}`;
    const nowIso = new Date().toISOString();

    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        return {
          ...order,
          paymentStatus: 'verified_paid',
          orderStatus: order.orderStatus === 'payment_pending' || order.orderStatus === 'awaiting_whatsapp_confirmation' ? 'confirmed' : order.orderStatus,
          paymentDetails: {
            transactionId: txId,
            paidAt: nowIso,
            verifiedBy: isOwnCustomerOrder ? 'Secure Payment Gateway Webhook' : currentRbacSubject.name,
          },
          statusHistory: [
            ...order.statusHistory,
            {
              status: 'paid',
              timestamp: nowIso,
              note: `Payment verified successfully (Ref: ${txId})`,
              updatedBy: isOwnCustomerOrder ? 'Razorpay / UPI Gateway' : currentRbacSubject.name,
            },
          ],
        };
      })
    );
    logRbacAudit({
      eventType: 'approval_action',
      action: 'finance.verify_order_payment',
      module: 'finance',
      recordRef: orderId,
      status: 'success',
      detail: `Verified payment for order ${orderId} (Ref: ${txId}).`,
    });
  };

  const attachUpiIntentToOrder = (
    orderId: string,
    meta: {
      upiIntentId: string;
      upiIntentToken?: string;
      upiTxnRef: string;
      merchantVpa: string;
      merchantName: string;
      expectedAmount: number;
      upiIntentExpiresAt: string;
      upiUri: string;
    }
  ) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        return {
          ...order,
          paymentDetails: {
            ...order.paymentDetails,
            upiIntentId: meta.upiIntentId,
            upiIntentToken: meta.upiIntentToken,
            upiTxnRef: meta.upiTxnRef,
            merchantVpa: meta.merchantVpa,
            merchantName: meta.merchantName,
            expectedAmount: meta.expectedAmount,
            upiIntentExpiresAt: meta.upiIntentExpiresAt,
            upiUri: meta.upiUri,
          },
        };
      })
    );
    setSelectedOrderForModal((prev) =>
      prev && prev.id === orderId
        ? {
            ...prev,
            paymentDetails: {
              ...prev.paymentDetails,
              upiIntentId: meta.upiIntentId,
              upiIntentToken: meta.upiIntentToken,
              upiTxnRef: meta.upiTxnRef,
              merchantVpa: meta.merchantVpa,
              merchantName: meta.merchantName,
              expectedAmount: meta.expectedAmount,
              upiIntentExpiresAt: meta.upiIntentExpiresAt,
              upiUri: meta.upiUri,
            },
          }
        : prev
    );
  };

  const submitOrderUpiUtr = (
    orderId: string,
    proof: {
      utrNumber: string;
      screenshotUrl?: string;
      upiAppSelected?: string;
    }
  ) => {
    if (!isAuthenticated) {
      return { success: false, message: 'Authentication required to submit payment proof.' };
    }
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder || !canAccessOrder(targetOrder)) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'orders.utr_submit_blocked',
        module: 'orders',
        recordRef: orderId,
        status: 'denied',
        detail: 'Blocked unauthorized UPI UTR submission attempt.',
      });
      return { success: false, message: ORDER_ACCESS_DENIED_MESSAGE };
    }
    const normalizedUtr = normalizeUtr(proof.utrNumber);
    if (!isValidUtrFormat(normalizedUtr)) {
      return {
        success: false,
        message: 'Enter a valid 10–24 character UPI UTR / Bank Reference number (minimum 6 digits).',
      };
    }
    const dupCheck = findDuplicateUtrUsage(
      normalizedUtr,
      orders.filter((o) => o.id !== orderId),
      serviceRequests
    );
    if (dupCheck.isDuplicate) {
      recordFraudIncident({
        type: 'duplicate_utr',
        severity: 'high',
        actorName: targetOrder.customer.name,
        actorPhone: targetOrder.customer.phone,
        summary: `Duplicate UTR reuse blocked (${normalizedUtr})`,
        detail: `UTR ${normalizedUtr} submitted on Order ${orderId} was already used on ${dupCheck.usedInRef}.`,
      });
      return {
        success: false,
        message: `Duplicate payment reference detected! UTR "${normalizedUtr}" was already used on ${dupCheck.usedInRef}.`,
      };
    }

    const nowIso = new Date(getTrustedNowMs()).toISOString();
    let updatedOrder: Order | null = null;
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const nextOrder: Order = {
          ...order,
          paymentStatus: 'verifying',
          orderStatus: 'payment_verifying',
          paymentDetails: {
            ...order.paymentDetails,
            transactionId: normalizedUtr,
            utrNumber: normalizedUtr,
            screenshotUrl: proof.screenshotUrl || order.paymentDetails?.screenshotUrl,
            upiAppSelected: proof.upiAppSelected || order.paymentDetails?.upiAppSelected || 'upi_app',
            submittedAt: nowIso,
            rejectionReason: undefined,
          },
          statusHistory: [
            ...order.statusHistory,
            {
              status: 'payment_verifying',
              timestamp: nowIso,
              note: `Customer submitted UPI UTR ${normalizedUtr}${proof.upiAppSelected ? ` via ${proof.upiAppSelected}` : ''}. Status remains PENDING until Admin verifies exact bank credit.`,
              updatedBy: order.customer.name,
            },
          ],
        };
        updatedOrder = nextOrder;
        return nextOrder;
      })
    );
    if (updatedOrder) {
      setSelectedOrderForModal((prev) => (prev && prev.id === orderId ? updatedOrder : prev));
    }

    return {
      success: true,
      message: `UTR ${normalizedUtr} submitted for Order ${orderId}. Awaiting manual bank verification by Admin.`,
    };
  };

  const approveUpiPayment = (
    orderId: string,
    notes?: string,
    adminName?: string,
    bankVerifiedAmount?: number
  ) => {
    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';
    const isFinanceActor = ['finance_admin', 'finance_manager'].includes(currentRole);
    const isAuthorizedRole =
      isSuperAdminActor || isFinanceActor || ['store_manager', 'outlet_owner'].includes(currentRole);
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) {
      return { success: false, message: `Order ${orderId} not found.` };
    }
    if (
      !isAuthorizedRole ||
      (!isFinanceActor &&
        !canActorManageOutlet({
          role: currentRole,
          userRole: currentUser?.role,
          userStoreId: currentUser?.storeId,
          targetOutletId: targetOrder.outletId || targetOrder.dispatchDetails?.outletId,
        }))
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'high',
        summary: `Unauthorized UPI payment approval blocked (#${orderId})`,
        detail: `Role "${currentRole}" attempted to approve UPI payment on Order #${orderId} outside authorized store/finance scope.`,
      });
      return {
        success: false,
        message: 'Unauthorized: Only Super Admin, Finance Admin/Manager, or the owning Store Manager can approve payment proofs.',
      };
    }

    const expectedPayable =
      targetOrder.paymentDetails?.expectedAmount ??
      (targetOrder.isPartialPrepaidCod ? targetOrder.partialPrepaidAmount : undefined) ??
      targetOrder.finalTotal;

    if (bankVerifiedAmount !== undefined) {
      const roundedVerified = Math.round(Number(bankVerifiedAmount) * 100) / 100;
      const roundedExpected = Math.round(Number(expectedPayable) * 100) / 100;
      if (!Number.isFinite(roundedVerified) || Math.abs(roundedVerified - roundedExpected) > 0.005) {
        recordFraudIncident({
          type: 'seller_payout_fraud_blocked',
          severity: 'high',
          summary: `UPI bank amount mismatch blocked (#${orderId})`,
          detail: `Attempted to approve Order #${orderId} with bank credit ₹${roundedVerified.toFixed(2)} instead of locked payable ₹${roundedExpected.toFixed(2)}.`,
        });
        return {
          success: false,
          message: `Amount mismatch! Bank credited ₹${roundedVerified.toFixed(2)} does not match locked order payable ₹${roundedExpected.toFixed(2)}. Reject this payment instead.`,
        };
      }
    }

    const hasScreenshot = Boolean(targetOrder.paymentDetails?.screenshotUrl);
    const hasValidUtr = isValidUtrFormat(
      targetOrder.paymentDetails?.utrNumber || targetOrder.paymentDetails?.transactionId
    );
    if (!isSuperAdminActor && !hasScreenshot && !hasValidUtr) {
      recordFraudIncident({
        type: 'seller_payout_fraud_blocked',
        severity: 'high',
        summary: `Proof-less UPI approval blocked (#${orderId})`,
        detail: `Attempted to approve UPI payment on Order #${orderId} without either a valid UTR or payment screenshot.`,
      });
      return {
        success: false,
        message: 'Cannot approve UPI payment without a valid UTR reference or uploaded payment screenshot.',
      };
    }

    const nowIso = new Date(getTrustedNowMs()).toISOString();
    let found = false;

    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        found = true;
        const verifiedAmt = bankVerifiedAmount !== undefined ? bankVerifiedAmount : expectedPayable;
        const updatedDetails = {
          ...order.paymentDetails,
          transactionId: order.paymentDetails?.transactionId || `UPI-APPROVED-${Date.now().toString().slice(-6)}`,
          paidAt: order.paymentDetails?.paidAt || nowIso,
          verifiedAt: nowIso,
          verifiedBy: adminName || currentUser.name || 'Finance / Store Admin',
          bankVerifiedAmount: verifiedAmt,
          verificationNote:
            notes || `Exact bank credit ₹${verifiedAmt.toFixed(2)} verified and approved by ${adminName || currentUser.name || 'Admin'}`,
          rejectionReason: undefined,
        };

        return {
          ...order,
          paymentStatus: 'verified_paid',
          orderStatus: 'in_progress',
          paymentDetails: updatedDetails,
          statusHistory: [
            ...order.statusHistory,
            {
              status: 'in_progress',
              timestamp: nowIso,
              note: notes
                ? `Payment approved (₹${verifiedAmt.toFixed(2)} verified): ${notes}. Order moved to In Progress.`
                : `Payment approved (₹${verifiedAmt.toFixed(2)} bank credit verified) by ${adminName || currentUser.name || 'Admin'}. Order moved to In Progress.`,
              updatedBy: adminName || currentUser.name || 'Admin',
            },
          ],
        };
      })
    );

    if (found) {
      return { success: true, message: `Payment for Order ${orderId} approved. Order status changed to In Progress.` };
    }
    return { success: false, message: `Order ${orderId} not found.` };
  };

  const rejectUpiPayment = (orderId: string, reason: string, adminName?: string) => {
    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';
    const isFinanceActor = ['finance_admin', 'finance_manager'].includes(currentRole);
    const isAuthorizedRole =
      isSuperAdminActor || isFinanceActor || ['store_manager', 'outlet_owner'].includes(currentRole);
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) {
      return { success: false, message: `Order ${orderId} not found.` };
    }
    if (
      !isAuthorizedRole ||
      (!isFinanceActor &&
        !canActorManageOutlet({
          role: currentRole,
          userRole: currentUser?.role,
          userStoreId: currentUser?.storeId,
          targetOutletId: targetOrder.outletId || targetOrder.dispatchDetails?.outletId,
        }))
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'high',
        summary: `Unauthorized UPI payment rejection blocked (#${orderId})`,
        detail: `Role "${currentRole}" attempted to reject UPI payment on Order #${orderId} belonging to another store.`,
      });
      return {
        success: false,
        message: 'Unauthorized: Only Super Admin, Finance Admin/Manager, or the owning Store Manager can reject payment proofs.',
      };
    }

    const nowIso = new Date(getTrustedNowMs()).toISOString();
    let found = false;

    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        found = true;
        return {
          ...order,
          paymentStatus: 'failed',
          orderStatus: 'payment_pending',
          paymentDetails: {
            ...order.paymentDetails,
            rejectionReason: reason,
          },
          statusHistory: [
            ...order.statusHistory,
            {
              status: 'payment_pending',
              timestamp: nowIso,
              note: `Payment proof rejected: ${reason}`,
              updatedBy: adminName || currentUser.name || 'Admin',
            },
          ],
        };
      })
    );

    if (found) {
      return { success: true, message: `Payment for Order ${orderId} rejected.` };
    }
    return { success: false, message: `Order ${orderId} not found.` };
  };

  // WMS & Order Fulfillment Automation Engine Functions
  const confirmOrderPayment = (orderId: string, utrOrTxnId?: string, note?: string) => {
    const nowIso = new Date().toISOString();
    let targetOrder: Order | undefined;

    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== orderId) return ord;
        targetOrder = {
          ...ord,
          paymentStatus: 'verified_paid',
          paymentConfirmedAt: nowIso,
          orderStatus: ord.orderStatus === 'pending' || ord.orderStatus === 'payment_verifying' ? 'confirmed' : ord.orderStatus,
          paymentDetails: {
            ...ord.paymentDetails,
            transactionId: utrOrTxnId || ord.paymentDetails?.transactionId || `PAY-VERIFIED-${Date.now().toString().slice(-6)}`,
            utrNumber: utrOrTxnId || ord.paymentDetails?.utrNumber,
            verifiedAt: nowIso,
            verifiedBy: currentUser?.name || 'Store / Admin Desk',
            verificationNote: note || 'Payment verified & confirmed by Store Desk',
          },
          statusHistory: [
            ...ord.statusHistory,
            {
              status: ord.orderStatus === 'pending' || ord.orderStatus === 'payment_verifying' ? 'confirmed' : ord.orderStatus,
              timestamp: nowIso,
              note: note ? `Payment confirmed: ${note}` : `Payment confirmed & verified by Store / Admin Desk.`,
              updatedBy: currentUser?.name || 'Store / Admin Desk',
            },
          ],
        };
        return targetOrder;
      })
    );

    // If order confirmation popup is also enabled, advance to step 2: 'order'
    if (settings.autoPopupOrderConfirmation !== false) {
      const o = targetOrder || orders.find((x) => x.id === orderId);
      if (o) {
        setPendingOrderConfirmation({ order: { ...o, paymentStatus: 'verified_paid' }, step: 'order' });
      } else {
        setPendingOrderConfirmation(null);
      }
    } else {
      setPendingOrderConfirmation(null);
      // If order confirmation was disabled, auto assign packer immediately
      if (settings.autoAssignCocoToPacker !== false) {
        confirmOrderAcceptance(orderId);
      }
    }

    return { success: true, message: `Payment for Order #${orderId} verified successfully.` };
  };

  const confirmOrderAcceptance = (orderId: string, preferredPackerId?: string) => {
    const nowIso = new Date().toISOString();
    const targetOrder = orders.find((o) => o.id === orderId);
    const existingPicklist = wmsPicklists.find((pl) => pl.orderId === orderId);

    // Exclusive Assignment Rule: If order is already assigned to an on-duty packer, do NOT reassign to a different packer
    const alreadyAssignedId =
      targetOrder?.assignedPackerId || existingPicklist?.assignedPickerId || existingPicklist?.assignedPackerId;
    const alreadyAssignedPacker = alreadyAssignedId
      ? wmsStaff.find((s) => s.id === alreadyAssignedId && s.shiftStatus !== 'offline' && s.status !== 'suspended')
      : undefined;

    let assignedPacker: WmsStaffPicker | undefined = alreadyAssignedPacker;

    if (!assignedPacker && preferredPackerId) {
      assignedPacker = wmsStaff.find(
        (s) => s.id === preferredPackerId && s.shiftStatus !== 'offline' && s.status !== 'suspended'
      );
    }

    if (!assignedPacker) {
      const candidatePool =
        settings.onlyAssignOnDutyPackers !== false
          ? onDutyPackers.filter((p) => p.shiftStatus !== 'offline' && p.status !== 'suspended')
          : wmsStaff.filter((p) => (p.role === 'packer' || p.role === 'picker') && p.status !== 'suspended');

      if (candidatePool.length > 0) {
        // Pick the on-duty packer with the fewest active (assigned/picking) orders so orders distribute fairly
        const sortedByLoad = [...candidatePool].sort((a, b) => {
          const loadA = wmsPicklists.filter(
            (pl) =>
              (pl.assignedPickerId === a.id || pl.assignedPackerId === a.id) &&
              (pl.status === 'assigned' || pl.status === 'picking')
          ).length;
          const loadB = wmsPicklists.filter(
            (pl) =>
              (pl.assignedPickerId === b.id || pl.assignedPackerId === b.id) &&
              (pl.status === 'assigned' || pl.status === 'picking')
          ).length;
          return loadA - loadB;
        });
        assignedPacker = sortedByLoad[0];
      }
    }

    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== orderId) return ord;
        const newStatus: OrderStatus = 'in_progress';
        return {
          ...ord,
          orderStatus: newStatus,
          orderConfirmedAt: nowIso,
          assignedPackerId: assignedPacker?.id || ord.assignedPackerId,
          assignedPackerName: assignedPacker?.name || ord.assignedPackerName,
          assignedPackerAt: assignedPacker ? nowIso : ord.assignedPackerAt,
          statusHistory: [
            ...ord.statusHistory,
            {
              status: newStatus,
              timestamp: nowIso,
              note: assignedPacker
                ? `Order accepted & exclusively assigned to on-duty Packer: ${assignedPacker.name} (${assignedPacker.id})`
                : `Order accepted by Store Desk. Awaiting packer assignment.`,
              updatedBy: currentUser?.name || 'Store Desk',
            },
          ],
        };
      })
    );

    // Ensure there is an associated WMS Picklist assigned exclusively to this packer ID
    setWmsPicklists((prev) => {
      const hasExisting = prev.some((pl) => pl.orderId === orderId);
      if (hasExisting) {
        return prev.map((pl) => {
          if (pl.orderId === orderId) {
            return {
              ...pl,
              status: pl.status === 'unassigned' ? 'assigned' : pl.status,
              assignedPickerId: assignedPacker ? assignedPacker.id : pl.assignedPickerId,
              assignedPickerName: assignedPacker ? assignedPacker.name : pl.assignedPickerName,
              assignedPackerId: assignedPacker ? assignedPacker.id : pl.assignedPackerId,
              assignedPackerName: assignedPacker ? assignedPacker.name : pl.assignedPackerName,
              assignedAt: nowIso,
              notes: assignedPacker
                ? `${pl.notes || ''} | Exclusively assigned to packer ${assignedPacker.name} (${assignedPacker.id})`.trim()
                : pl.notes,
            };
          }
          return pl;
        });
      }

      // If picklist wasn't created yet for this order, create it now so it appears immediately on the packer's ID
      if (!targetOrder) return prev;
      const whId = activeWmsWarehouseId || 'wh_hazratganj_coco';
      const wh = wmsWarehouses.find((w) => w.id === whId) || wmsWarehouses[0];
      const pickItems: WmsPicklistItem[] = targetOrder.items.map((it, idx) => {
        const prod = products.find((p) => p.id === it.productId);
        const category = (prod?.categoryId || 'smartphones') as ProductCategory;
        const barcode = prod?.barcode || it.sku || `890123456${idx}99`;
        const targetBin =
          wmsBins.find(
            (b) =>
              b.warehouseId === wh.id &&
              b.items.some((binIt) => binIt.productId === it.productId || binIt.sku === it.sku)
          ) ||
          wmsBins.find((b) => b.warehouseId === wh.id) ||
          wmsBins[0];

        return {
          id: `pick-item-${targetOrder.id}-${idx + 1}`,
          productId: it.productId,
          sku: it.sku || `SKU-${it.productId}`,
          barcode,
          productName: it.productName,
          category,
          image: it.image,
          quantityRequired: it.quantity,
          quantityPicked: 0,
          sourceBinCode: targetBin ? targetBin.binCode : 'A01-R01-B01',
          sourceBinId: targetBin ? targetBin.id : 'bin_hzt_a01_r01_b01',
          aisleCode: targetBin ? targetBin.aisleCode : 'A01',
          rackCode: targetBin ? targetBin.rackCode : 'R01',
          isVerified: false,
        };
      });

      const newPicklist: WmsPicklist = {
        id: getNextUniquePicklistId(prev),
        orderId: targetOrder.id,
        warehouseId: wh.id,
        warehouseName: wh.name,
        status: assignedPacker ? 'assigned' : 'unassigned',
        priority:
          targetOrder.deliveryType === 'delivery' && (targetOrder.estimatedDeliveryMinutes || 0) <= 60
            ? 'express_rush'
            : 'standard',
        createdAt: nowIso,
        assignedPickerId: assignedPacker?.id,
        assignedPickerName: assignedPacker?.name,
        assignedPackerId: assignedPacker?.id,
        assignedPackerName: assignedPacker?.name,
        assignedAt: assignedPacker ? nowIso : undefined,
        items: pickItems,
        totalUnitsRequired: pickItems.reduce((acc, it) => acc + it.quantityRequired, 0),
        totalUnitsPicked: 0,
        notes: assignedPacker
          ? `Exclusively assigned to packer ${assignedPacker.name} (${assignedPacker.id})`
          : `Awaiting packer assignment for Order ${targetOrder.id}`,
      };
      return [newPicklist, ...prev];
    });

    setPendingOrderConfirmation(null);
    return {
      success: true,
      message: assignedPacker
        ? `Order #${orderId} confirmed and exclusively assigned to Packer ${assignedPacker.name} (${assignedPacker.id}).`
        : `Order #${orderId} confirmed successfully.`,
    };
  };

  const createExpressShipmentAndAWB = (params: {
    orderId: string;
    carrier: ExpressCarrierName;
    awbNumber: string;
    trackingUrl: string;
    packageWeightKg: number;
  }) => {
    const nowIso = new Date().toISOString();

    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== params.orderId) return ord;
        return {
          ...ord,
          orderStatus: 'out_for_delivery' as OrderStatus,
          shippingMethod: 'express' as const,
          dispatchDetails: {
            fulfillmentType: 'express_partner' as const,
            carrier: params.carrier,
            awbNumber: params.awbNumber,
            trackingUrl: params.trackingUrl,
            shipmentWeightKg: params.packageWeightKg,
            dispatchedAt: nowIso,
            isCod: ord.paymentMethod === 'cod',
            codAmountToCollect: ord.paymentMethod === 'cod' ? ord.finalTotal : 0,
            codCollectedStatus: 'pending' as const,
          },
          statusHistory: [
            ...ord.statusHistory,
            {
              status: 'out_for_delivery' as OrderStatus,
              timestamp: nowIso,
              note: `Express shipment generated via ${params.carrier} (AWB: ${params.awbNumber}). Tracking URL shared with customer.`,
              updatedBy: currentUser?.name || 'Store Dispatch Desk',
            },
          ],
        };
      })
    );

    setPendingExpressShipmentOrder(null);
    return {
      success: true,
      message: `Express shipment created! AWB ${params.awbNumber} generated and tracking link activated for customer.`,
    };
  };

  const triggerManualSurgePause = (durationMinutes: number = 15) => {
    const pauseUntil = new Date(Date.now() + durationMinutes * 60 * 1000).toISOString();
    setSettings((prev) => {
      const updated = {
        ...prev,
        surgeManualPause: true,
        surgePauseUntil: pauseUntil,
      };
      try {
        localStorage.setItem(`${STORAGE_KEY_PREFIX}settings`, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const resumeSurgeOrders = () => {
    setSettings((prev) => {
      const updated = {
        ...prev,
        surgeManualPause: false,
        surgePauseUntil: undefined,
      };
      try {
        localStorage.setItem(`${STORAGE_KEY_PREFIX}settings`, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };


  const updateUpiSettings = (upiId: string, upiName?: string) => {
    if (currentRole !== 'super_admin') {
      return { success: false, message: 'Access denied: Only Super Admin can update UPI settings.' };
    }
    const cleanUpi = upiId.trim();
    if (!cleanUpi) {
      return { success: false, message: 'Please provide a valid UPI ID / VPA.' };
    }
    const cleanName = (upiName || settings.upiName || 'Javed Electronics').trim();

    setSettings((prev) => ({
      ...prev,
      upiId: cleanUpi,
      upiName: cleanName,
    }));

    // Sync with upi_qr payment gateway
    setPaymentGateways((prev) =>
      prev.map((gw) => {
        if (gw.provider === 'upi_qr') {
          return {
            ...gw,
            upiVpa: cleanUpi,
            title: `Dynamic UPI QR (${cleanUpi})`,
          };
        }
        return gw;
      })
    );

    return { success: true, message: `UPI ID updated to ${cleanUpi} successfully.` };
  };

  const updatePaymentChargeSettings = (config: {
    codExtraChargeEnabled: boolean;
    codExtraChargeType: 'fixed' | 'percentage';
    codExtraChargeValue: number;
    prepaidDiscountEnabled: boolean;
    prepaidDiscountType: 'percentage' | 'fixed';
    prepaidDiscountValue: number;
    prepaidMaxDiscountAmount?: number;
  }) => {
    if (currentRole !== 'super_admin') {
      return { success: false, message: 'Access denied: Only Super Admin can update COD & Prepaid rules.' };
    }
    setSettings((prev) => ({
      ...prev,
      codExtraChargeEnabled: config.codExtraChargeEnabled,
      codExtraChargeType: config.codExtraChargeType,
      codExtraChargeValue: Math.max(0, Number(config.codExtraChargeValue) || 0),
      prepaidDiscountEnabled: config.prepaidDiscountEnabled,
      prepaidDiscountType: config.prepaidDiscountType,
      prepaidDiscountValue: Math.max(0, Number(config.prepaidDiscountValue) || 0),
      prepaidMaxDiscountAmount:
        config.prepaidMaxDiscountAmount !== undefined
          ? Math.max(0, Number(config.prepaidMaxDiscountAmount) || 0)
          : prev.prepaidMaxDiscountAmount,
    }));

    // Sync payment gateways with the new COD surcharge & Prepaid discount rules
    setPaymentGateways((prev) =>
      prev.map((gw) => {
        if (gw.provider === 'cod') {
          return {
            ...gw,
            feeOrDiscountType: config.codExtraChargeEnabled
              ? config.codExtraChargeType === 'percentage'
                ? 'percentage_surcharge'
                : 'surcharge'
              : 'none',
            feeOrDiscountValue: config.codExtraChargeEnabled ? config.codExtraChargeValue : 0,
          };
        }
        if (
          ['upi_qr', 'razorpay', 'phonepe', 'paytm', 'cashfree', 'stripe', 'je_cash'].includes(
            gw.provider
          )
        ) {
          return {
            ...gw,
            feeOrDiscountType: config.prepaidDiscountEnabled
              ? config.prepaidDiscountType === 'fixed'
                ? 'fixed_discount'
                : 'percentage_discount'
              : 'none',
            feeOrDiscountValue: config.prepaidDiscountEnabled ? config.prepaidDiscountValue : 0,
          };
        }
        return gw;
      })
    );

    return {
      success: true,
      message: 'COD Extra Charge & Prepaid Order Discount settings updated.',
    };
  };

  const assignDeliveryStaff = (orderId: string, staffId: string, staffName: string) => {
    const nowIso = new Date().toISOString();
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        return {
          ...order,
          assignedDeliveryStaffId: staffId,
          deliveryStaffName: staffName,
          orderStatus: 'assigned_to_delivery',
          statusHistory: [
            ...order.statusHistory,
            {
              status: 'assigned_to_delivery',
              timestamp: nowIso,
              note: `Assigned to delivery agent ${staffName}`,
              updatedBy: 'Store Dispatcher',
            },
          ],
        };
      })
    );
  };

  const assignOrReassignPacker = (orderId: string, packerId: string, reason?: string) => {
    const targetStaff = wmsStaff.find((s) => s.id === packerId);
    if (!targetStaff) {
      return { success: false, message: 'Packer staff profile not found.' };
    }
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) {
      return { success: false, message: `Order #${orderId} not found.` };
    }

    const prevPackerName = targetOrder.assignedPackerName || targetOrder.assignedPackerId || 'Unassigned';
    const nowIso = new Date().toISOString();
    const cleanReason = reason?.trim() || 'Assigned by Store / Central Admin';

    // 1. Update Order state
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== orderId) return ord;
        return {
          ...ord,
          assignedPackerId: targetStaff.id,
          assignedPackerName: targetStaff.name,
          assignedPackerAt: nowIso,
          statusHistory: [
            ...ord.statusHistory,
            {
              status: ord.orderStatus,
              timestamp: nowIso,
              note: `Packer ${prevPackerName !== 'Unassigned' ? 'reassigned' : 'assigned'}: ${prevPackerName} ➔ ${targetStaff.name} (${targetStaff.id}). Reason: ${cleanReason}`,
              updatedBy: 'Admin / Store Supervisor',
            },
          ],
          reassignmentHistory: [
            ...(ord.reassignmentHistory || []),
            {
              role: 'packer',
              fromName: prevPackerName,
              toName: targetStaff.name,
              timestamp: nowIso,
              reason: cleanReason,
            },
          ],
        };
      })
    );

    // 2. Update Picklists or create picklist if not created
    setWmsPicklists((prev) => {
      const hasPl = prev.some((p) => p.orderId === orderId);
      if (hasPl) {
        return prev.map((pl) => {
          if (pl.orderId === orderId) {
            return {
              ...pl,
              assignedPickerId: targetStaff.id,
              assignedPickerName: targetStaff.name,
              assignedPackerId: targetStaff.id,
              assignedPackerName: targetStaff.name,
              assignedAt: nowIso,
              status: pl.status === 'unassigned' ? 'assigned' : pl.status,
              notes: `${pl.notes ? pl.notes + ' | ' : ''}Assigned to ${targetStaff.name} (${targetStaff.id}) [${cleanReason}]`,
            };
          }
          return pl;
        });
      }

      // Create new picklist for packer
      const whId = activeWmsWarehouseId || 'wh_hazratganj_coco';
      const wh = wmsWarehouses.find((w) => w.id === whId) || wmsWarehouses[0];
      const pickItems: WmsPicklistItem[] = targetOrder.items.map((it, idx) => {
        const prod = products.find((p) => p.id === it.productId);
        const category = (prod?.categoryId || 'smartphones') as ProductCategory;
        const barcode = prod?.barcode || it.sku || `890123456${idx}99`;
        const targetBin =
          wmsBins.find(
            (b) =>
              b.warehouseId === wh.id &&
              b.items.some((binIt) => binIt.productId === it.productId || binIt.sku === it.sku)
          ) ||
          wmsBins.find((b) => b.warehouseId === wh.id) ||
          wmsBins[0];

        return {
          id: `pick-item-${targetOrder.id}-${idx + 1}`,
          productId: it.productId,
          sku: it.sku || `SKU-${it.productId}`,
          barcode,
          productName: it.productName,
          category,
          image: it.image,
          quantityRequired: it.quantity,
          quantityPicked: 0,
          sourceBinCode: targetBin ? targetBin.binCode : 'A01-R01-B01',
          sourceBinId: targetBin ? targetBin.id : 'bin_hzt_a01_r01_b01',
          aisleCode: targetBin ? targetBin.aisleCode : 'A01',
          rackCode: targetBin ? targetBin.rackCode : 'R01',
          isVerified: false,
        };
      });

      const newPicklist: WmsPicklist = {
        id: getNextUniquePicklistId(prev),
        orderId: targetOrder.id,
        warehouseId: wh.id,
        warehouseName: wh.name,
        status: 'assigned',
        priority: 'standard',
        createdAt: nowIso,
        assignedPickerId: targetStaff.id,
        assignedPickerName: targetStaff.name,
        assignedPackerId: targetStaff.id,
        assignedPackerName: targetStaff.name,
        assignedAt: nowIso,
        items: pickItems,
        totalUnitsRequired: pickItems.reduce((acc, it) => acc + it.quantityRequired, 0),
        totalUnitsPicked: 0,
        notes: `Assigned to ${targetStaff.name} (${targetStaff.id}) [${cleanReason}]`,
      };
      return sanitizeAndDeduplicatePicklists([newPicklist, ...prev]);
    });

    return {
      success: true,
      message: `Order #${orderId} assigned to Packer ${targetStaff.name} (${targetStaff.id})! Visible in their packer app.`,
    };
  };

  const assignOrReassignRider = (orderId: string, riderId: string, reason?: string) => {
    const targetRider = ridersList.find((r) => r.id === riderId);
    if (!targetRider) {
      return { success: false, message: 'Delivery rider profile not found.' };
    }
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) {
      return { success: false, message: `Order #${orderId} not found.` };
    }

    const prevRiderName = targetOrder.deliveryStaffName || targetOrder.assignedDeliveryStaffId || 'Unassigned';
    const nowIso = new Date().toISOString();
    const cleanReason = reason?.trim() || 'Assigned by Store / Central Admin';

    const newStatus: OrderStatus =
      targetOrder.orderStatus === 'out_for_delivery' || targetOrder.orderStatus === 'assigned_to_delivery'
        ? targetOrder.orderStatus
        : 'assigned_to_delivery';

    const isCod = targetOrder.paymentMethod === 'cod';

    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== orderId) return ord;
        return {
          ...ord,
          orderStatus: newStatus,
          assignedDeliveryStaffId: targetRider.id,
          deliveryStaffName: targetRider.name,
          assignedRiderAt: nowIso,
          dispatchDetails: {
            fulfillmentType: 'rider' as const,
            carrier: 'Other' as const,
            riderId: targetRider.id,
            riderName: targetRider.name,
            riderPhone: targetRider.phone,
            riderVehicleNo: targetRider.vehicleNo,
            assignedAt: nowIso,
            isCod,
            codAmountToCollect: isCod ? ord.finalTotal : 0,
            codCollectedStatus: isCod ? (ord.paymentStatus === 'verified_paid' ? 'collected' : 'pending') : 'collected',
          },
          statusHistory: [
            ...ord.statusHistory,
            {
              status: newStatus,
              timestamp: nowIso,
              note: `Rider ${prevRiderName !== 'Unassigned' ? 'reassigned' : 'assigned'}: ${prevRiderName} ➔ ${targetRider.name} (${targetRider.phone}). Reason: ${cleanReason}`,
              updatedBy: 'Admin / Store Supervisor',
            },
          ],
          reassignmentHistory: [
            ...(ord.reassignmentHistory || []),
            {
              role: 'rider',
              fromName: prevRiderName,
              toName: targetRider.name,
              timestamp: nowIso,
              reason: cleanReason,
            },
          ],
        };
      })
    );

    return {
      success: true,
      message: `Order #${orderId} assigned to Rider ${targetRider.name} (${targetRider.phone})! Visible in their rider app.`,
    };
  };

  const normalizePhoneKey = (str?: string): string => {
    if (!str) return '';
    return str.replace(/[^0-9]/g, '').slice(-10);
  };

  const getCustomerSegment = (phoneOrId?: string): CustomerSegment => {
    if (!phoneOrId) {
      return currentUser?.customerSegment || 'A';
    }
    const cleanKey = normalizePhoneKey(phoneOrId);
    if (cleanKey && customerSegments[cleanKey]) {
      return customerSegments[cleanKey].segment;
    }
    if (customerSegments[phoneOrId]) {
      return customerSegments[phoneOrId].segment;
    }
    if (currentUser?.phone && normalizePhoneKey(currentUser.phone) === cleanKey && currentUser.customerSegment) {
      return currentUser.customerSegment;
    }
    return 'A';
  };

  const updateCustomerSegment = (phoneOrId: string, segment: CustomerSegment, reason?: string) => {
    const cleanKey = normalizePhoneKey(phoneOrId) || phoneOrId;
    const nowIso = new Date().toISOString();
    const finalReason = reason?.trim() || `Segment set to ${segment} by Store / Central Admin`;

    setCustomerSegments((prev) => {
      const next = {
        ...prev,
        [cleanKey]: {
          segment,
          reason: finalReason,
          updatedAt: nowIso,
          updatedBy: 'Admin / Risk Supervisor',
        },
      };
      try {
        localStorage.setItem(`${STORAGE_KEY_PREFIX}customer_segments`, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    if (currentUser && (normalizePhoneKey(currentUser.phone) === cleanKey || currentUser.id === phoneOrId)) {
      setCurrentUser((prev) => {
        const updated: UserProfile = { ...prev, customerSegment: segment };
        try {
          localStorage.setItem(`${STORAGE_KEY_PREFIX}user`, JSON.stringify(updated));
        } catch {}
        return updated;
      });
    }

    setOrders((prev) =>
      prev.map((ord) => {
        if (
          normalizePhoneKey(ord.customer?.phone) === cleanKey ||
          ord.customer?.id === phoneOrId ||
          ord.userId === phoneOrId
        ) {
          return {
            ...ord,
            customer: {
              ...ord.customer,
              segment,
              segmentReason: finalReason,
            },
          };
        }
        return ord;
      })
    );

    return {
      success: true,
      message: `Customer profile updated to ${segment} (${CUSTOMER_SEGMENT_CONFIGS[segment].badgeLabel}). ${
        segment === 'D' ? '100% Cash on Delivery blocked; Partial COD and Prepaid allowed.' : 'All checkout modes active.'
      }`,
    };
  };

  const completeDelivery = (
    orderId: string,
    proof: {
      collectedAmount?: number;
      paymentMethodCollected?: 'cash' | 'doorstep_upi_qr';
      paymentPodImageUrl?: string;
      note?: string;
      receiverName?: string;
      podImageUrl?: string;
      deliveryPinEntered?: string;
      verifiedOtp?: boolean;
      customerFeedback?: {
        rating: number;
        tags: string[];
        comment?: string;
        submittedAt: string;
      };
    }
  ) => {
    const nowIso = new Date().toISOString();
    const orderToUpdate = orders.find((o) => o.id === orderId);

    // Increment rider's COD cash in hand if COD cash was collected (not if doorstep UPI)
    if (proof.collectedAmount && proof.collectedAmount > 0 && proof.paymentMethodCollected !== 'doorstep_upi_qr') {
      const targetRiderId =
        orderToUpdate?.dispatchDetails?.riderId ||
        orderToUpdate?.assignedDeliveryStaffId ||
        'rider-1';
      setRidersList((prev) =>
        prev.map((r) =>
          r.id === targetRiderId
            ? { ...r, codCashInHand: (r.codCashInHand || 0) + Number(proof.collectedAmount) }
            : r
        )
      );
    }

    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const resolvedPaymentPod =
          proof.paymentPodImageUrl ||
          order.riderCodPaymentPodImageUrl ||
          order.deliveryProof?.paymentPodImageUrl;
        return {
          ...order,
          orderStatus: 'delivered',
          paymentStatus: 'verified_paid',
          awaitingCustomerFeedback: !proof.customerFeedback,
          riderCodPaymentPodImageUrl: resolvedPaymentPod,
          deliveryProof: {
            ...order.deliveryProof,
            ...proof,
            paymentPodImageUrl: resolvedPaymentPod,
            timestamp: nowIso,
          },
          dispatchDetails: order.dispatchDetails
            ? {
                ...order.dispatchDetails,
                codCollectedStatus: 'collected',
                codCollectedAt: nowIso,
                codCollectedMethod: proof.paymentMethodCollected || 'cash',
              }
            : undefined,
          statusHistory: [
            ...order.statusHistory,
            {
              status: 'delivered',
              timestamp: nowIso,
              note: proof.note || `Delivered successfully to ${proof.receiverName || order.customer.name}`,
              updatedBy: order.deliveryStaffName || 'Delivery Partner',
            },
          ],
        };
      })
    );

    // Also deduct stock permanently
    if (orderToUpdate) {
      updateOrderStatus(orderId, 'delivered', 'Delivery completed and confirmed by rider', orderToUpdate.deliveryStaffName || 'Rider');

      // Auto-credit referral bonus if enabled
      if (referralProgramConfig.autoCreditWalletOnDelivery) {
        setReferralRecords((prev) =>
          prev.map((rec) => {
            if (rec.status === 'pending_order') {
              const custPhone10 = orderToUpdate.customer.phone.replace(/\D/g, '').slice(-10);
              const recPhone10 = (rec.refereePhone || '').replace(/\D/g, '').slice(-10);
              const matchesPhone = custPhone10 && recPhone10 && custPhone10 === recPhone10;
              const matchesCoupon = orderToUpdate.couponCode && rec.bonusCouponCode && rec.bonusCouponCode.toUpperCase() === orderToUpdate.couponCode.toUpperCase();
              if (matchesPhone || matchesCoupon) {
                return {
                  ...rec,
                  status: 'awarded' as const,
                  qualifyingOrderId: orderId,
                  awardedAt: nowIso,
                  notes: `Auto-credited upon successful delivery of Order #${orderId}`,
                };
              }
            }
            return rec;
          })
        );
      }
    }
  };

  const submitDeliveryCustomerFeedback = (
    orderId: string,
    feedback: {
      rating: number;
      tags: string[];
      comment?: string;
      submittedAt?: string;
    }
  ) => {
    const nowIso = feedback.submittedAt || new Date().toISOString();
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        return {
          ...order,
          awaitingCustomerFeedback: false,
          deliveryProof: {
            ...order.deliveryProof,
            customerFeedback: {
              ...feedback,
              submittedAt: nowIso,
            },
          },
        };
      })
    );
  };

  // Delivery Approval Requests when Customer Denies OTP (Compulsory POD required)
  const requestDeliveryApprovalWithoutOtp = (params: {
    orderId: string;
    riderId: string;
    riderName: string;
    riderPhone?: string;
    podImageUrl: string;
    note?: string;
    collectedAmount?: number;
    paymentMethodCollected?: 'cash' | 'doorstep_upi_qr';
  }) => {
    const targetOrder = orders.find((o) => o.id === params.orderId);
    if (!targetOrder) return { success: false, message: 'Order not found.' };

    if (!params.podImageUrl || !params.podImageUrl.trim()) {
      return {
        success: false,
        message: 'Compulsory Proof of Delivery (POD) photo is strictly required when customer denies OTP.',
      };
    }

    const nowIso = new Date().toISOString();
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== params.orderId) return ord;
        return {
          ...ord,
          otpBypassRequest: {
            status: 'pending_approval',
            requestedAt: nowIso,
            riderId: params.riderId,
            riderName: params.riderName,
            riderPhone: params.riderPhone,
            podImageUrl: params.podImageUrl,
            reason: 'Customer denied for OTP at doorstep',
            note: params.note || 'Customer refused to provide delivery OTP. Rider captured compulsory POD.',
            collectedAmount: params.collectedAmount,
            paymentMethodCollected: params.paymentMethodCollected,
          },
          statusHistory: [
            ...ord.statusHistory,
            {
              status: ord.orderStatus,
              timestamp: nowIso,
              note: `⚠️ Rider ${params.riderName} submitted Delivery Approval Request without OTP (Reason: Customer denied OTP). Compulsory POD photo attached. Awaiting Store approval.`,
              updatedBy: params.riderName,
            },
          ],
        };
      })
    );

    return {
      success: true,
      message: 'Delivery approval request submitted to Store! Compulsory POD attached.',
    };
  };

  const approveDeliveryWithoutOtp = (orderId: string, approvalNote?: string) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return { success: false, message: 'Order not found.' };
    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';
    const isAuthorizedRole = isSuperAdminActor || ['store_manager', 'outlet_owner'].includes(currentRole);
    if (
      !isAuthorizedRole ||
      !canActorManageOutlet({
        role: currentRole,
        userRole: currentUser?.role,
        userStoreId: currentUser?.storeId,
        targetOutletId: targetOrder.outletId || targetOrder.dispatchDetails?.outletId,
      })
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'high',
        summary: `Unauthorized OTP-bypass approval blocked (#${orderId})`,
        detail: `Role "${currentRole}" attempted to approve OTP-bypass delivery on Order #${orderId} outside its store scope.`,
      });
      return {
        success: false,
        message: 'Unauthorized: Only Super Admin or the owning Store Manager can approve OTP-bypass deliveries.',
      };
    }

    const bypassReq = targetOrder.otpBypassRequest;
    if (!bypassReq) {
      return { success: false, message: 'No OTP bypass request found for this order.' };
    }
    if (!bypassReq.podImageUrl || !bypassReq.podImageUrl.trim()) {
      recordFraudIncident({
        type: 'otp_bypass_collusion_blocked',
        severity: 'high',
        summary: `No-POD OTP bypass approval blocked (#${orderId})`,
        detail: `Blocked attempt to approve OTP-bypass delivery on Order #${orderId} without mandatory Proof-of-Delivery photo.`,
      });
      return {
        success: false,
        message: 'Blocked: Compulsory Proof-of-Delivery (POD) photo is missing. Cannot approve delivery without OTP.',
      };
    }

    const nowIso = new Date(getTrustedNowMs()).toISOString();

    // Call completeDelivery with verified POD
    completeDelivery(orderId, {
      collectedAmount: bypassReq.collectedAmount,
      paymentMethodCollected: bypassReq.paymentMethodCollected,
      note: approvalNote || 'Store approved delivery without OTP (Compulsory POD Verified)',
      receiverName: targetOrder.customer.name,
      podImageUrl: bypassReq.podImageUrl,
      deliveryPinEntered: 'STORE_APPROVED_NO_OTP',
      verifiedOtp: false,
    });

    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== orderId) return ord;
        return {
          ...ord,
          otpBypassRequest: {
            ...bypassReq,
            status: 'approved',
            reviewedAt: nowIso,
            reviewedBy: 'Store Manager',
            reviewNote: approvalNote || 'Compulsory POD photo inspected and approved by store.',
          },
        };
      })
    );

    return {
      success: true,
      message: 'Delivery approved and order marked Delivered successfully.',
    };
  };

  const rejectDeliveryWithoutOtp = (orderId: string, rejectionReason: string) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return { success: false, message: 'Order not found.' };
    const bypassReq = targetOrder.otpBypassRequest;
    if (!bypassReq) {
      return { success: false, message: 'No OTP bypass request found for this order.' };
    }

    const nowIso = new Date().toISOString();
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== orderId) return ord;
        return {
          ...ord,
          otpBypassRequest: {
            ...bypassReq,
            status: 'rejected',
            reviewedAt: nowIso,
            reviewedBy: 'Store Manager',
            reviewNote: rejectionReason || 'POD rejected. Rider must obtain OTP from customer or return parcel.',
          },
          statusHistory: [
            ...ord.statusHistory,
            {
              status: ord.orderStatus,
              timestamp: nowIso,
              note: `❌ Store rejected Delivery Approval Request without OTP: ${
                rejectionReason || 'Invalid POD photo'
              }. Rider must collect OTP from customer.`,
              updatedBy: 'Store Manager',
            },
          ],
        };
      })
    );

    return {
      success: true,
      message: 'Delivery bypass request rejected.',
    };
  };

  const reportDeliveryFailure = (orderId: string, reason: string) => {
    const nowIso = new Date().toISOString();
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        return {
          ...order,
          orderStatus: 'delivery_failed',
          failureReason: reason,
          statusHistory: [
            ...order.statusHistory,
            {
              status: 'delivery_failed',
              timestamp: nowIso,
              note: `Delivery attempt failed: ${reason}`,
              updatedBy: order.deliveryStaffName || 'Delivery Partner',
            },
          ],
        };
      })
    );
  };

  const requestOrderCancellation = (orderId: string, reason: string) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!isAuthenticated || !targetOrder || !canAccessOrder(targetOrder)) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'orders.cancel_blocked',
        module: 'orders',
        recordRef: orderId,
        status: 'denied',
        detail: 'Blocked unauthorized order cancellation attempt.',
      });
      return;
    }
    updateOrderStatus(orderId, 'cancelled', reason, 'Customer Request');
  };

  const cancelOrderOrItems = (
    orderId: string,
    cancellations: CancelItemRequest[],
    options?: {
      cancelledBy?: string;
      generalNotes?: string;
      primaryReason?: ItemCancellationReason;
    }
  ): { success: boolean; message: string; order?: Order } => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) {
      return { success: false, message: `Order #${orderId} not found.` };
    }

    if (targetOrder.orderStatus === 'cancelled') {
      return { success: false, message: `Order #${orderId} is already fully cancelled.` };
    }

    if (targetOrder.orderStatus === 'delivered') {
      return {
        success: false,
        message: 'Delivered orders cannot be cancelled from store fulfillment. Please initiate a 7-day return instead.',
      };
    }

    const nowIso = new Date().toISOString();
    const cancelledBy = options?.cancelledBy || currentUser.name || 'Store Manager';
    const primaryReason = options?.primaryReason || cancellations[0]?.reason || 'short_stock';

    // 1. Process items and validate quantities
    let totalItemsCancelledCount = 0;
    const newItems = targetOrder.items.map((item) => {
      const match = cancellations.find((c) => c.productId === item.productId);
      if (!match || match.cancelQuantity <= 0) {
        return item;
      }

      const currentActive = item.activeQuantity !== undefined ? item.activeQuantity : item.quantity;
      const qtyToCancel = Math.min(match.cancelQuantity, currentActive);
      if (qtyToCancel <= 0) {
        return item;
      }

      totalItemsCancelledCount += qtyToCancel;
      const newCancelledQty = (item.cancelledQuantity || 0) + qtyToCancel;
      const newActiveQty = Math.max(0, item.quantity - newCancelledQty);
      const newTotal = newActiveQty * item.unitPrice;

      return {
        ...item,
        cancelledQuantity: newCancelledQty,
        activeQuantity: newActiveQty,
        cancellationReason: match.reason,
        cancellationNote: match.note || options?.generalNotes,
        cancelledAt: nowIso,
        cancelledBy,
        disposition: match.disposition,
        total: newTotal,
      };
    });

    if (totalItemsCancelledCount === 0) {
      return { success: false, message: 'No valid item quantities were selected for cancellation.' };
    }

    // 2. Adjust physical inventory & reserved stock
    const newMovements: StockMovement[] = [];
    setProducts((currProducts) =>
      currProducts.map((p) => {
        const match = cancellations.find((c) => c.productId === p.id);
        if (!match || match.cancelQuantity <= 0) return p;

        const orderedItem = targetOrder.items.find((it) => it.productId === p.id);
        if (!orderedItem) return p;

        const currentActive = orderedItem.activeQuantity !== undefined ? orderedItem.activeQuantity : orderedItem.quantity;
        const qtyToCancel = Math.min(match.cancelQuantity, currentActive);
        if (qtyToCancel <= 0) return p;

        // Release reservation
        const newReserved = Math.max(0, p.stock.reserved - qtyToCancel);
        let newOnHand = p.stock.onHand;
        let movementType: StockMovementType = 'reservation_released';
        let movementNote = `Released ${qtyToCancel}x reservation for order #${orderId}`;

        if (match.disposition === 'scrap_damaged') {
          newOnHand = Math.max(0, p.stock.onHand - qtyToCancel);
          movementType = 'damaged';
          movementNote = `Written off ${qtyToCancel}x damaged unit(s) found during order #${orderId} fulfillment (${match.note || 'Defective/Damaged in store'})`;
        } else if (match.disposition === 'write_off_expired') {
          newOnHand = Math.max(0, p.stock.onHand - qtyToCancel);
          movementType = 'adjustment';
          movementNote = `Written off ${qtyToCancel}x expired/obsolete unit(s) during order #${orderId} picking (${match.note || 'Past expiry / shelf-life'})`;
        } else if (match.disposition === 'stock_discrepancy') {
          newOnHand = Math.max(0, p.stock.onHand - qtyToCancel);
          movementType = 'adjustment';
          movementNote = `Adjusted stock shortage: ${qtyToCancel}x missing/short unit(s) during order #${orderId} picking (${match.note || 'Inventory discrepancy'})`;
        } else {
          movementType = 'reservation_released';
          movementNote = `Released reservation: ${qtyToCancel}x unit(s) returned to available stock for order #${orderId}`;
        }

        newMovements.push({
          id: `sm-cancel-${Date.now()}-${p.id}`,
          productId: p.id,
          productName: p.name,
          type: movementType,
          quantity: qtyToCancel,
          previousStock: p.stock.onHand,
          newStock: newOnHand,
          referenceId: orderId,
          note: movementNote,
          timestamp: nowIso,
          staffName: cancelledBy,
        });

        return {
          ...p,
          stock: {
            ...p.stock,
            onHand: newOnHand,
            reserved: newReserved,
          },
        };
      })
    );

    if (newMovements.length > 0) {
      setStockMovements((prev) => [...newMovements, ...prev]);
    }

    // 3. Recalculate order financials
    const activeItems = newItems.filter((i) => (i.activeQuantity ?? i.quantity) > 0);
    const isFullCancellation = activeItems.length === 0;

    const originalSubtotal = targetOrder.originalSubtotal ?? targetOrder.subtotal;
    const originalTotal = targetOrder.originalTotal ?? targetOrder.finalTotal;

    let newStatus: OrderStatus = 'partially_cancelled';
    let newSubtotal = 0;
    let newTaxAmount = 0;
    let newTaxableAmount = 0;
    let newCgstAmount = 0;
    let newSgstAmount = 0;
    let newIgstAmount = 0;
    let newDeliveryFee = targetOrder.deliveryFee;
    let newCouponDiscount = targetOrder.couponDiscount;
    let newBulkDiscount = targetOrder.bulkDiscountAmount || 0;
    let newFinalTotal = 0;
    let netRefundAmount = 0;

    if (isFullCancellation) {
      newStatus = 'cancelled';
      newSubtotal = 0;
      newTaxAmount = 0;
      newTaxableAmount = 0;
      newCgstAmount = 0;
      newSgstAmount = 0;
      newIgstAmount = 0;
      newDeliveryFee = 0;
      newCouponDiscount = 0;
      newBulkDiscount = 0;
      newFinalTotal = 0;
      netRefundAmount = originalTotal;
    } else {
      newSubtotal = activeItems.reduce((acc, it) => acc + (it.unitPrice * (it.activeQuantity ?? it.quantity)), 0);

      // Re-evaluate bulk discount on remaining items
      const recalculatedBulk = evaluateCartBulkDiscount({
        cart: activeItems.map((it) => {
          const prod = products.find((p) => p.id === it.productId) || ({
            ...(products[0] || {}),
            id: it.productId,
            name: it.productName,
            sku: it.sku,
            brand: it.brand,
            dealPrice: it.unitPrice,
            regularPrice: it.mrp,
            mrp: it.mrp,
            purchaseCost: it.purchaseCost,
            gstRate: it.gstRate,
            hsnCode: it.hsnCode,
          } as Product);

          return {
            productId: it.productId,
            quantity: it.activeQuantity ?? it.quantity,
            selectedVariant: it.variant,
            product: prod,
          };
        }),
        rules: bulkDiscountRules,
        isB2B: !!targetOrder.isB2BOrder,
        activeOutletId,
        cartSubtotal: newSubtotal,
      });

      newBulkDiscount = recalculatedBulk.discountAmount;

      // Adjust coupon discount proportionally if applicable
      if (newCouponDiscount > 0 && originalSubtotal > 0) {
        newCouponDiscount = Math.round((newCouponDiscount * (newSubtotal / originalSubtotal)) * 100) / 100;
      }

      // Check free delivery threshold
      if (targetOrder.deliveryType === 'store_pickup') {
        newDeliveryFee = 0;
      } else if (newSubtotal >= settings.freeDeliveryThreshold) {
        newDeliveryFee = 0;
      }

      // Recalculate GST breakdown on active items
      const gstCalc = calculateOrderGstBreakdown({
        items: activeItems.map((it) => {
          const prod = products.find((p) => p.id === it.productId) || ({
            ...(products[0] || {}),
            id: it.productId,
            name: it.productName,
            sku: it.sku,
            brand: it.brand,
            dealPrice: it.unitPrice,
            regularPrice: it.mrp,
            mrp: it.mrp,
            purchaseCost: it.purchaseCost,
            gstRate: it.gstRate,
            hsnCode: it.hsnCode,
          } as Product);

          return {
            product: prod,
            quantity: it.activeQuantity ?? it.quantity,
            unitPrice: it.unitPrice,
            variant: it.variant,
          };
        }),
        couponDiscount: newCouponDiscount + newBulkDiscount,
        deliveryFee: newDeliveryFee,
        customerState: targetOrder.customer.state || resolveSupplierStateFromSettings(settings).stateName,
        supplierStateCode: resolveSupplierStateFromSettings(settings).stateCode,
      });

      newTaxAmount = gstCalc.totalTax;
      newTaxableAmount = gstCalc.taxableAmount;
      newCgstAmount = gstCalc.cgstAmount;
      newSgstAmount = gstCalc.sgstAmount;
      newIgstAmount = gstCalc.igstAmount;

      newFinalTotal = Math.max(0, newSubtotal - newCouponDiscount - newBulkDiscount + newDeliveryFee);
      netRefundAmount = Math.max(0, originalTotal - newFinalTotal);
    }

    // Determine refund status and note
    let refundStatus: 'none' | 'pending' | 'processed' | 'cod_adjusted' = 'none';
    let refundNote = '';

    if (netRefundAmount > 0) {
      if (targetOrder.paymentMethod === 'cod') {
        refundStatus = 'cod_adjusted';
        refundNote = `Doorstep COD collection amount reduced from ₹${originalTotal.toLocaleString('en-IN')} to ₹${newFinalTotal.toLocaleString('en-IN')}`;
      } else {
        refundStatus = 'processed';
        refundNote = `Auto-refund of ₹${netRefundAmount.toLocaleString('en-IN')} initiated to customer's source account (UPI/Card)`;
      }
    }

    const cancellationReasonLabels: Record<ItemCancellationReason, string> = {
      short_stock: 'Store Stock Shortage',
      damaged: 'Defective / Damaged in Store',
      expired: 'Expired / Past Shelf Life',
      customer_request: 'Customer Request',
      pricing_discrepancy: 'Pricing / Barcode Discrepancy',
      other: 'Store Fulfillment Discrepancy',
    };

    const reasonSummary = cancellationReasonLabels[primaryReason] || primaryReason;
    const logNote = isFullCancellation
      ? `Full order cancellation executed by store due to: ${reasonSummary}. ${options?.generalNotes || ''}. ${refundNote}`
      : `Partial cancellation: ${totalItemsCancelledCount} item unit(s) cancelled due to: ${reasonSummary}. ${options?.generalNotes || ''}. ${refundNote}`;

    const updatedOrder: Order = {
      ...targetOrder,
      items: newItems,
      orderStatus: newStatus,
      originalSubtotal,
      originalTotal,
      subtotal: newSubtotal,
      finalTotal: newFinalTotal,
      taxAmount: newTaxAmount,
      taxableAmount: newTaxableAmount,
      cgstAmount: newCgstAmount,
      sgstAmount: newSgstAmount,
      igstAmount: newIgstAmount,
      deliveryFee: newDeliveryFee,
      couponDiscount: newCouponDiscount,
      bulkDiscountAmount: newBulkDiscount,
      refundedAmount: (targetOrder.refundedAmount || 0) + netRefundAmount,
      refundStatus,
      cancellationDetails: {
        type: isFullCancellation ? 'full' : 'partial',
        cancelledAt: nowIso,
        cancelledBy,
        primaryReason,
        generalNotes: options?.generalNotes,
        itemsCancelledCount: totalItemsCancelledCount,
        totalRefundAmount: netRefundAmount,
        refundStatus,
        refundMethod: targetOrder.paymentMethod === 'cod' ? 'COD Bill Reduction' : 'Original Payment Source',
        refundReference: targetOrder.paymentMethod === 'cod' ? undefined : `RFD-JE-${Date.now().toString().slice(-6)}`,
      },
      statusHistory: [
        ...targetOrder.statusHistory,
        {
          status: newStatus,
          timestamp: nowIso,
          note: logNote,
          updatedBy: cancelledBy,
        },
      ],
    };

    setOrders((prev) => prev.map((o) => (o.id === orderId ? updatedOrder : o)));
    if (selectedOrderForModal && selectedOrderForModal.id === orderId) {
      setSelectedOrderForModal(updatedOrder);
    }

    return {
      success: true,
      message: isFullCancellation
        ? `Order #${orderId} fully cancelled. ${refundNote}`
        : `Order #${orderId} partially cancelled (${totalItemsCancelledCount} item units removed). ${refundNote}`,
      order: updatedOrder,
    };
  };

  const requestOrderReturn = (
    orderId: string,
    reason: string,
    details?: {
      issueType?: string;
      productId?: string;
      productName?: string;
      sku?: string;
      serialNumber?: string;
      unboxingVideoUrl?: string;
      unboxingVideoName?: string;
      proofImages?: string[];
      requestType?: 'refund' | 'replacement' | 'exchange';
    }
  ) => {
    const nowIso = new Date().toISOString();
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!isAuthenticated || !targetOrder || !canAccessOrder(targetOrder)) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'orders.return_request_blocked',
        module: 'orders',
        recordRef: orderId,
        status: 'denied',
        detail: 'Blocked unauthorized order return request attempt.',
      });
      return;
    }

    const summaryParts: string[] = [reason];
    if (details?.sku || details?.serialNumber) {
      summaryParts.push(
        `SKU/SN: ${[details.sku, details.serialNumber].filter(Boolean).join(' / ')}`
      );
    }
    if (details?.unboxingVideoName || details?.unboxingVideoUrl) {
      summaryParts.push(`Unboxing Video: ${details.unboxingVideoName || 'Attached'}`);
    }
    if (details?.proofImages && details.proofImages.length > 0) {
      summaryParts.push(`Proof Photos: ${details.proofImages.length} attached`);
    }
    const noteText = `Return / Replacement requested — ${summaryParts.join(' • ')}`;

    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const updated: Order = {
          ...order,
          orderStatus: 'return_requested',
          returnReason: reason,
          returnDetails: {
            reason,
            issueType: details?.issueType,
            productId: details?.productId,
            productName: details?.productName,
            sku: details?.sku,
            serialNumber: details?.serialNumber,
            unboxingVideoUrl: details?.unboxingVideoUrl,
            unboxingVideoName: details?.unboxingVideoName,
            proofImages: details?.proofImages,
            requestedAt: nowIso,
          },
          statusHistory: [
            ...order.statusHistory,
            {
              status: 'return_requested',
              timestamp: nowIso,
              note: noteText,
              updatedBy: 'Customer',
            },
          ],
        };
        if (selectedOrderForModal?.id === orderId) {
          setSelectedOrderForModal(updated);
        }
        return updated;
      })
    );

    if (targetOrder && targetOrder.items.length > 0) {
      const targetItem =
        targetOrder.items.find((i) => i.productId === details?.productId) || targetOrder.items[0];
      const matchedProd = products.find((p) => p.id === targetItem.productId);
      const catId = matchedProd?.categoryId || 'smartphones';
      const pol = getCategoryReturnPolicy(catId);
      const itemQty = targetItem.activeQuantity ?? targetItem.quantity;
      const itemTotal = targetItem.unitPrice * itemQty;
      const newReqId = `RET-${Date.now().toString().slice(-6)}`;
      const newReq: ReturnExchangeRequest = {
        id: newReqId,
        orderId: targetOrder.id,
        invoiceNumber: targetOrder.invoiceNumber,
        outletId: targetOrder.outletId,
        outletName: targetOrder.outletName,
        customerId: targetOrder.customer.id || currentUser.id || 'cust_guest',
        customerName: targetOrder.customer.name,
        customerPhone: targetOrder.customer.phone,
        customerEmail: targetOrder.customer.email,
        productId: targetItem.productId,
        productName: targetItem.productName,
        productSku: details?.sku || targetItem.sku,
        productImage: targetItem.image,
        categoryId: catId,
        categoryName: pol.categoryName,
        quantity: itemQty,
        itemUnitPrice: targetItem.unitPrice,
        itemTotal,
        requestType: details?.requestType || 'replacement',
        reason: (details?.issueType as ReturnReasonCode) || 'damaged_in_transit',
        reasonDescription: reason,
        conditionChecklistConfirmed: true,
        serialNumber: details?.serialNumber,
        unboxingVideoUrl: details?.unboxingVideoUrl,
        unboxingVideoName: details?.unboxingVideoName,
        evidenceImages: details?.proofImages,
        refundMethod: 'original_payment',
        refundAmount: itemTotal,
        deliveredAt: targetOrder.deliveryProof?.timestamp || targetOrder.createdAt,
        requestedAt: nowIso,
        windowClosingAt: new Date(Date.now() + 7 * 86400000).toISOString(),
        isWithinWindow: true,
        daysRemaining: 7,
        status: 'requested',
        statusHistory: [
          {
            status: 'requested',
            timestamp: nowIso,
            note: noteText,
            updatedBy: `${targetOrder.customer.name} (Customer)`,
          },
        ],
        pickupAddress: `${targetOrder.customer.address}, ${targetOrder.customer.area}, ${targetOrder.customer.city} - ${targetOrder.customer.pincode}`,
        pickupSlot: 'Tomorrow 10:00 AM - 01:00 PM',
      };
      setReturnExchangeRequests((prev) => [newReq, ...prev]);
    }
  };

  // ============================================================================
  // RETURN, REFUND, REPLACEMENT & EXCHANGE STRUCTURE AS PER CATEGORY
  // ============================================================================
  const updateCategoryReturnPolicy = (
    categoryId: ProductCategory,
    updates: Partial<CategoryReturnPolicy>
  ): { success: boolean; message: string } => {
    setCategoryReturnPolicies((prev) =>
      prev.map((pol) => (pol.categoryId === categoryId ? { ...pol, ...updates } : pol))
    );
    return { success: true, message: `Return policy for category ${String(categoryId)} updated successfully.` };
  };

  const resetCategoryReturnPolicies = (): { success: boolean; message: string } => {
    setCategoryReturnPolicies(INITIAL_CATEGORY_RETURN_POLICIES);
    return { success: true, message: 'All category return & replacement policies reset to default specifications.' };
  };

  const getCategoryReturnPolicy = (categoryId: ProductCategory): CategoryReturnPolicy => {
    const found = categoryReturnPolicies.find((p) => p.categoryId === categoryId);
    if (found) return found;
    const defaultOther = categoryReturnPolicies.find((p) => p.categoryId === 'other');
    if (defaultOther) return defaultOther;
    return {
      categoryId,
      categoryName: String(categoryId),
      policyType: 'refund_and_replacement',
      windowDays: 7,
      allowRefund: true,
      allowReplacement: true,
      allowExchange: true,
      requiresOriginalPackaging: true,
      requiresTagsIntact: false,
      requiresUnusedUnworn: true,
      requiresTechnicianInspection: false,
      requiresPhotoProof: false,
      pickupFee: 0,
      walletBonusPercentage: 5,
      termsAndConditions: [
        '7-Day Doorstep Replacement or Return for valid quality/defect issues.',
        'Must retain original packaging and accessories.',
      ],
      isActive: true,
    };
  };

  const submitReturnExchangeRequest = (reqData: {
    orderId: string;
    invoiceNumber: string;
    outletId?: string;
    outletName?: string;
    customerId?: string;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    productId: string;
    productName: string;
    productSku: string;
    productImage: string;
    categoryId: ProductCategory;
    categoryName: string;
    quantity: number;
    itemUnitPrice: number;
    itemTotal: number;
    requestType: 'refund' | 'replacement' | 'exchange';
    reason: ReturnReasonCode;
    reasonDescription: string;
    conditionChecklistConfirmed: boolean;
    customerConditionNotes?: string;
    serialNumber?: string;
    unboxingVideoUrl?: string;
    unboxingVideoName?: string;
    evidenceImages?: string[];
    exchangeOptions?: {
      requestedSize?: string;
      requestedColor?: string;
      notes?: string;
    };
    refundMethod: 'original_payment' | 'wallet_credits' | 'bank_transfer_upi';
    refundAmount: number;
    walletBonusAmount?: number;
    bankUpiDetails?: {
      upiId?: string;
      accountNumber?: string;
      ifscCode?: string;
      accountHolderName?: string;
    };
    deliveredAt: string;
    pickupAddress: string;
    pickupSlot?: string;
  }): { success: boolean; message: string; request?: ReturnExchangeRequest } => {
    const matchedOrder = orders.find((o) => o.id === reqData.orderId);
    const matchedProduct = products.find((p) => p.id === reqData.productId);
    if (matchedOrder) {
      if (matchedOrder.orderStatus !== 'delivered' && matchedOrder.orderStatus !== 'return_requested') {
        recordFraudIncident({
          type: 'return_window_blocked',
          severity: 'medium',
          actorName: reqData.customerName,
          actorPhone: reqData.customerPhone,
          summary: `Return attempted on undelivered Order #${matchedOrder.id}`,
          detail: `Order status was "${matchedOrder.orderStatus}".`,
        });
        return {
          success: false,
          message: 'Returns or refunds can only be requested after the order has been delivered.',
        };
      }

      // Block duplicate active or completed return/refund requests on the same order item
      const existingDuplicate = returnExchangeRequests.find(
        (r) =>
          r.orderId === reqData.orderId &&
          r.productId === reqData.productId &&
          !['rejected', 'cancelled'].includes(r.status)
      );
      if (existingDuplicate) {
        recordFraudIncident({
          type: 'duplicate_return_blocked',
          severity: 'high',
          actorName: reqData.customerName,
          actorPhone: reqData.customerPhone,
          summary: `Duplicate return claim blocked for Order #${reqData.orderId}`,
          detail: `Active/completed request #${existingDuplicate.id} (${existingDuplicate.status}) already exists for ${reqData.productName}.`,
        });
        return {
          success: false,
          message: `A ${existingDuplicate.requestType} request (#${existingDuplicate.id}) already exists for this item. Duplicate claims are not permitted.`,
        };
      }

      const blockInfo = getOrderItemReturnBlockInfo(matchedOrder, matchedProduct);
      if (blockInfo.blocked) {
        return {
          success: false,
          message: blockInfo.message,
        };
      }
    } else if (matchedProduct && (matchedProduct.isReturnable === false || matchedProduct.returnEligibleDays === 0)) {
      return {
        success: false,
        message: 'This product is marked as Non-Returnable and is not eligible for return or replacement.',
      };
    }

    const policy = getCategoryReturnPolicy(reqData.categoryId);
    const authoritativeDeliveredIso =
      matchedOrder?.deliveryProof?.timestamp || matchedOrder?.createdAt || reqData.deliveredAt;
    const delivTime = new Date(authoritativeDeliveredIso).getTime();
    const now = getTrustedNowMs();
    const windowMs = policy.windowDays > 0 ? policy.windowDays * 86400000 : (policy.windowHours || 48) * 3600000;
    const windowClosingAt = new Date(delivTime + windowMs).toISOString();
    const isWithinWindow = Number.isFinite(delivTime) && now <= delivTime + windowMs;
    const diffMs = delivTime + windowMs - now;
    const daysRemaining = Math.max(0, Math.ceil(diffMs / 86400000));

    if (!isWithinWindow && policy.windowDays > 0) {
      recordFraudIncident({
        type: 'return_window_blocked',
        severity: 'medium',
        actorName: reqData.customerName,
        actorPhone: reqData.customerPhone,
        summary: `Expired return window blocked (Order #${reqData.orderId})`,
        detail: `Server-verified return window closed on ${new Date(windowClosingAt).toLocaleDateString('en-IN')}.`,
      });
      return {
        success: false,
        message: `The return/replacement window of ${policy.windowDays} days for this ${policy.categoryName} product closed on ${new Date(windowClosingAt).toLocaleDateString('en-IN')}.`,
      };
    }

    // Clamp refundAmount strictly to the matched order item's paid total (never trust inflated client amounts)
    const matchedOrderItem = matchedOrder?.items.find((it) => it.productId === reqData.productId);
    const maxRefundAllowed = matchedOrderItem
      ? matchedOrderItem.total
      : Math.max(0, reqData.itemTotal);
    const safeRefundAmount = Math.max(0, Math.min(reqData.refundAmount, maxRefundAllowed));

    const newId = `RET-${Date.now().toString().slice(-6)}`;
    const nowIso = new Date(now).toISOString();
    const newRequest: ReturnExchangeRequest = {
      ...reqData,
      deliveredAt: authoritativeDeliveredIso,
      refundAmount: safeRefundAmount,
      id: newId,
      customerId: reqData.customerId || currentUser.id || 'cust_guest',
      requestedAt: nowIso,
      windowClosingAt,
      isWithinWindow: true,
      daysRemaining,
      status: 'requested',
      statusHistory: [
        {
          status: 'requested',
          timestamp: nowIso,
          note: `Customer submitted ${reqData.requestType.toUpperCase()} request. Reason: ${reqData.reason.replace(/_/g, ' ')}`,
          updatedBy: `${reqData.customerName} (Customer)`,
        },
      ],
    };

    setReturnExchangeRequests((prev) => [newRequest, ...prev]);

    // Also update order status
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === reqData.orderId) {
          return {
            ...ord,
            orderStatus: 'return_requested',
            returnReason: `${reqData.requestType.toUpperCase()}: ${reqData.reasonDescription}`,
            statusHistory: [
              ...ord.statusHistory,
              {
                status: 'return_requested',
                timestamp: new Date().toISOString(),
                note: `Return/Exchange request #${newId} logged for ${reqData.productName}`,
                updatedBy: `${reqData.customerName} (Customer)`,
              },
            ],
          };
        }
        return ord;
      })
    );

    return {
      success: true,
      message: `Your ${reqData.requestType} request #${newId} has been submitted successfully! Reverse pickup is being scheduled.`,
      request: newRequest,
    };
  };

  const updateReturnRequestStatus = (
    requestId: string,
    status: ReturnRequestStatus,
    note?: string,
    staffName?: string,
    assignedRider?: { id: string; name: string }
  ): { success: boolean; message: string } => {
    const updater = staffName || currentUser.name || 'Store Staff';
    const nowIso = new Date().toISOString();

    setReturnExchangeRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;
        const updatedStatusHistory = [
          ...req.statusHistory,
          {
            status,
            timestamp: nowIso,
            note: note || `Status updated to ${status.replace(/_/g, ' ')}`,
            updatedBy: updater,
          },
        ];

        return {
          ...req,
          status,
          statusHistory: updatedStatusHistory,
          assignedPickupRiderId: assignedRider ? assignedRider.id : req.assignedPickupRiderId,
          assignedPickupRiderName: assignedRider ? assignedRider.name : req.assignedPickupRiderName,
          processedAt: nowIso,
          processedBy: updater,
        };
      })
    );

    return { success: true, message: `Request #${requestId} status updated to ${status.replace(/_/g, ' ')}.` };
  };

  const processReturnRefund = (
    requestId: string,
    refundMethod: 'original_payment' | 'wallet_credits' | 'bank_transfer_upi',
    transactionId?: string,
    approverName?: string
  ): { success: boolean; message: string } => {
    const target = returnExchangeRequests.find((r) => r.id === requestId);
    if (!target) return { success: false, message: 'Return request not found.' };

    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';
    const isAuthorizedRole = isSuperAdminActor || ['store_manager', 'outlet_owner'].includes(currentRole);
    const linkedOrder = orders.find((o) => o.id === target.orderId);
    if (
      !isAuthorizedRole ||
      (linkedOrder &&
        !canActorManageOutlet({
          role: currentRole,
          userRole: currentUser?.role,
          userStoreId: currentUser?.storeId,
          targetOutletId: linkedOrder.outletId || linkedOrder.dispatchDetails?.outletId,
        }))
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'high',
        summary: `Unauthorized refund processing blocked (#${requestId})`,
        detail: `Role "${currentRole}" attempted to process refund for Return #${requestId} outside authorized store scope.`,
      });
      return {
        success: false,
        message: 'Unauthorized: Only Super Admin or the owning Store Manager can settle return refunds.',
      };
    }

    if (target.status === 'refund_processed') {
      recordFraudIncident({
        type: 'double_refund_blocked',
        severity: 'high',
        summary: `Duplicate return refund settlement blocked (#${requestId})`,
        detail: `Return #${requestId} (Order #${target.orderId}) was already refunded via ${target.refundTransactionId || 'prior transaction'}.`,
      });
      return {
        success: false,
        message: `Refund for Return #${requestId} has already been processed and cannot be issued twice.`,
      };
    }

    const approver = approverName || currentUser.name || 'Finance Manager';
    const nowIso = new Date(getTrustedNowMs()).toISOString();
    const finalRefundTotal = target.refundAmount + (target.walletBonusAmount || 0);
    const txnId = transactionId || `RFD-TXN-${Date.now().toString().slice(-6)}`;

    // If JE Cash credits, add directly to user balance & ledger
    if (refundMethod === 'wallet_credits') {
      const updatedBal = (currentUser.rewardBalance || currentUser.jeCashBalance || 0) + finalRefundTotal;
      setCurrentUser((prev) => ({
        ...prev,
        rewardBalance: updatedBal,
        jeCashBalance: updatedBal,
      }));
      setJeCashTransactions((prev) => [
        {
          id: `JECASH-RFD-${Date.now().toString().slice(-6)}`,
          type: 'credit',
          amount: finalRefundTotal,
          balanceAfter: updatedBal,
          description: `JE Cash Refund Credit (+5% shopping bonus) for Return #${target.id}`,
          category: 'order_refund',
          timestamp: nowIso,
          orderId: target.orderId,
          referenceId: txnId,
          paymentMethodUsed: 'JE Cash Refund System',
        },
        ...prev,
      ]);
    }

    // Update return request
    setReturnExchangeRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;
        return {
          ...req,
          status: 'refund_processed',
          refundTransactionId: txnId,
          processedAt: nowIso,
          processedBy: approver,
          statusHistory: [
            ...req.statusHistory,
            {
              status: 'refund_processed',
              timestamp: nowIso,
              note: `Refund of ₹${finalRefundTotal.toLocaleString('en-IN')} successfully settled via ${refundMethod.replace(/_/g, ' ')} (Txn: ${txnId})`,
              updatedBy: approver,
            },
          ],
        };
      })
    );

    // Issue mandatory CGST Section 34 Credit Note for Tax Reversal & GSTR-1 CDNR Filing
    const issuedCreditNote = issueGstCreditNote({
      order: linkedOrder,
      orderId: target.orderId,
      returnRequestId: target.id,
      customerName: target.customerName || linkedOrder?.customer?.name || 'Customer',
      grossRefundAmount: target.refundAmount,
      reason: `Sales Return Refund (${target.reason || 'Approved Return'}) — Item: ${target.productName}`,
      issuedBy: approver,
      settings,
    });

    // Update order status
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== target.orderId) return ord;
        return {
          ...ord,
          orderStatus: 'refunded',
          refundStatus: 'processed',
          refundedAmount: (ord.refundedAmount || 0) + target.refundAmount,
          statusHistory: [
            ...ord.statusHistory,
            {
              status: 'refunded',
              timestamp: nowIso,
              note: `Refund of ₹${finalRefundTotal.toLocaleString('en-IN')} approved for item ${target.productName} by ${approver} · GST Credit Note: ${issuedCreditNote.creditNoteNumber}`,
              updatedBy: approver,
            },
          ],
        };
      })
    );

    return {
      success: true,
      message: `Refund of ₹${finalRefundTotal.toLocaleString('en-IN')} successfully processed via ${refundMethod.replace(/_/g, ' ')}.`,
    };
  };

  const dispatchReturnReplacement = (
    requestId: string,
    replacementOrderId?: string,
    approverName?: string
  ): { success: boolean; message: string } => {
    const target = returnExchangeRequests.find((r) => r.id === requestId);
    if (!target) return { success: false, message: 'Return request not found.' };

    const approver = approverName || currentUser.name || 'Store Manager';
    const repId = replacementOrderId || `REP-${Date.now().toString().slice(-6)}`;
    const nowIso = new Date().toISOString();

    setReturnExchangeRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;
        return {
          ...req,
          status: 'replacement_dispatched',
          replacementOrderId: repId,
          processedAt: nowIso,
          processedBy: approver,
          statusHistory: [
            ...req.statusHistory,
            {
              status: 'replacement_dispatched',
              timestamp: nowIso,
              note: `Replacement/Exchange unit dispatched under Order #${repId}`,
              updatedBy: approver,
            },
          ],
        };
      })
    );

    return {
      success: true,
      message: `Replacement order #${repId} has been created and dispatched to the customer.`,
    };
  };

  const syncProductEansToRegistry = (product: Product) => {
    const eans = normalizeEanNumbers(product.eanNumbers, product.barcode);
    if (eans.length === 0) return;

    setBarcodeRecords((prev) => {
      const existingValues = new Set(prev.map((b) => b.barcodeValue.trim().toLowerCase()));
      const additions: ProductBarcodeRecord[] = [];

      eans.forEach((ean, idx) => {
        if (!existingValues.has(ean.toLowerCase())) {
          existingValues.add(ean.toLowerCase());
          additions.push({
            id: `bc_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            productId: product.id,
            productName: product.name,
            sku: product.sku,
            barcodeType: ean.length === 8 ? 'EAN-8' : 'EAN-13',
            barcodeValue: ean,
            isOfficialGtin: true,
            brand: product.brand,
            category: product.categoryId,
            outletAvailability: outlets.map((o) => o.id),
            unit: 'Piece',
            packSize: '1 Unit',
            verified: true,
            lastScannedAt: new Date().toISOString(),
          });
        }
      });

      return additions.length > 0 ? [...additions, ...prev] : prev;
    });
  };

  // Product & Inventory actions
  const addProduct = (newProd: Omit<Product, 'id'>) => {
    const newId = `prod-${Date.now()}`;
    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';
    const isCatalogueOrAdmin = ['super_admin', 'category_manager', 'catalogue_manager'].includes(currentRole);
    const isStoreRole = ['store_manager', 'outlet_owner'].includes(currentRole);

    // Block suspended/inactive stores from listing new products
    if (isStoreRole) {
      const myOutlet = outlets.find((o) => o.id === (currentUser?.storeId || activeOutletId));
      if (myOutlet && myOutlet.status !== 'active') {
        recordFraudIncident({
          type: 'seller_price_hijack_blocked',
          severity: 'high',
          summary: `Suspended store product listing blocked (${myOutlet.name})`,
          detail: `Store "${myOutlet.name}" (${myOutlet.status}) attempted to add new product "${newProd.name}".`,
        });
        return;
      }
      const priceCheck = validateSellerPriceIntegrity({
        sellingPrice: newProd.regularPrice,
        mrp: newProd.mrp,
        dealPrice: newProd.dealPrice,
        isSuperAdmin: isSuperAdminActor,
      });
      if (!priceCheck.valid) {
        recordFraudIncident({
          type: 'seller_price_hijack_blocked',
          severity: 'medium',
          summary: `Invalid product price blocked ("${newProd.name}")`,
          detail: priceCheck.reason || 'Product price failed MRP/anti-bait integrity check.',
        });
        return;
      }
    }

    const normalizedEans = normalizeEanNumbers(newProd.eanNumbers, newProd.barcode);

    const isPosOnlyListing = Boolean(newProd.listedViaPos && newProd.showOnStorefront !== true);

    const product: Product = {
      ...newProd,
      id: newId,
      barcode: normalizedEans[0] || newProd.barcode || '',
      eanNumbers: normalizedEans,
      // Admin and Catalogue Manager cannot set/adjust store inventory
      stock: isCatalogueOrAdmin
        ? {
            onHand: 0,
            reserved: 0,
            minStockLevel: newProd.stock?.minStockLevel || 3,
          }
        : newProd.stock,
      approvalStatus: isPosOnlyListing
        ? 'approved'
        : isStoreRole
        ? 'pending'
        : (newProd.approvalStatus || 'approved'),
      status: isPosOnlyListing
        ? 'published'
        : isStoreRole
        ? 'draft'
        : (newProd.status || 'published'),
      listedViaPos: newProd.listedViaPos ?? false,
      showOnStorefront: isPosOnlyListing ? false : (newProd.showOnStorefront ?? true),
      approvalFeedback: isPosOnlyListing
        ? 'POS-only item — Hidden from online storefront.'
        : isStoreRole
        ? 'New product created by Store — Pending Catalogue Manager review & approval.'
        : newProd.approvalFeedback,
      submittedBy: isStoreRole
        ? {
            userId: currentUser.id || 'usr_store',
            userName: currentUser.name || 'Store Manager',
            role: currentRole,
            storeName: activeOutlet?.name || 'Store Outlet',
            submittedAt: new Date().toISOString(),
            actionType: 'created',
          }
        : newProd.submittedBy,
    };
    setProducts((prev) => [product, ...prev]);
    syncProductEansToRegistry(product);

    // Initial stock movement only if created by Store with opening stock
    if (!isCatalogueOrAdmin && product.stock.onHand > 0) {
      setStockMovements((prev) => [
        {
          id: `sm-${Date.now()}`,
          productId: newId,
          productName: product.name,
          type: 'received',
          quantity: product.stock.onHand,
          previousStock: 0,
          newStock: product.stock.onHand,
          referenceId: isPosOnlyListing ? 'POS-QUICK-LIST' : 'PO-NEW-ITEM',
          note: isPosOnlyListing ? 'Opening stock entry via POS Quick List' : 'Opening stock entry by Store',
          timestamp: new Date().toISOString(),
          staffName: currentUser.name || 'Store Manager',
          outletId: activeOutlet?.id,
          outletName: activeOutlet?.name,
        },
        ...prev,
      ]);
    }

    // Trigger New Product Uploaded Notification only for storefront-visible products
    if (
      !isPosOnlyListing &&
      product.showOnStorefront !== false &&
      product.status === 'published' &&
      product.approvalStatus !== 'pending'
    ) {
      const displayPrice = product.dealPrice && product.dealPrice > 0 ? product.dealPrice : product.regularPrice;
      pushStoreNotification({
        type: 'new_product',
        title: `New Product Uploaded: ${product.name}`,
        message: `${product.brand} ${product.name} (SKU: ${product.sku}) is now available at ₹${displayPrice.toLocaleString('en-IN')}.`,
        productId: product.id,
        newPrice: displayPrice,
        actionLabel: 'View Product',
      });
    }
  };

  const updateProduct = (updated: Product) => {
    const existingProduct = products.find((p) => p.id === updated.id);
    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';
    const isCatalogueOrAdmin = ['super_admin', 'category_manager', 'catalogue_manager'].includes(currentRole);
    const isStoreRole = ['store_manager', 'outlet_owner'].includes(currentRole);

    if (isStoreRole) {
      const myOutlet = outlets.find((o) => o.id === (currentUser?.storeId || activeOutletId));
      if (myOutlet && myOutlet.status !== 'active') {
        recordFraudIncident({
          type: 'seller_price_hijack_blocked',
          severity: 'high',
          summary: `Suspended store product edit blocked (${myOutlet.name})`,
          detail: `Store "${myOutlet.name}" (${myOutlet.status}) attempted to modify product "${updated.name}".`,
        });
        return;
      }
      const priceCheck = validateSellerPriceIntegrity({
        sellingPrice: updated.regularPrice,
        mrp: updated.mrp,
        dealPrice: updated.dealPrice,
        isSuperAdmin: isSuperAdminActor,
      });
      if (!priceCheck.valid) {
        recordFraudIncident({
          type: 'seller_price_hijack_blocked',
          severity: 'medium',
          summary: `Invalid product price update blocked ("${updated.name}")`,
          detail: priceCheck.reason || 'Product update failed MRP/anti-bait price check.',
        });
        return;
      }
    }

    const normalizedEans = normalizeEanNumbers(updated.eanNumbers, updated.barcode);
    const updatedWithEans: Product = {
      ...updated,
      barcode: normalizedEans[0] || updated.barcode || '',
      eanNumbers: normalizedEans,
    };

    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== updated.id) return p;

        // Admin and Catalogue Manager can only create/edit product catalog info — they CANNOT adjust store inventory
        const safeStock = isCatalogueOrAdmin
          ? {
              ...p.stock,
              minStockLevel: updated.stock?.minStockLevel ?? p.stock.minStockLevel,
            }
          : updated.stock;

        if (isStoreRole) {
          return {
            ...updatedWithEans,
            stock: safeStock,
            approvalStatus: 'pending',
            approvalFeedback: 'Product edited by Store — Pending Catalogue Manager review & approval.',
            submittedBy: {
              userId: currentUser.id || 'usr_store',
              userName: currentUser.name || 'Store Manager',
              role: currentRole,
              storeName: activeOutlet?.name || 'Store Outlet',
              submittedAt: new Date().toISOString(),
              actionType: 'edited',
            },
          };
        }

        return {
          ...updatedWithEans,
          stock: safeStock,
          approvalStatus: updated.approvalStatus === 'pending' ? 'approved' : (updated.approvalStatus || 'approved'),
        };
      })
    );
    syncProductEansToRegistry(updatedWithEans);

    // Detect Price Drop or Sale Activation and notify customers
    if (existingProduct) {
      const oldEffective =
        existingProduct.dealPrice && existingProduct.dealPrice > 0
          ? Math.min(existingProduct.dealPrice, existingProduct.regularPrice)
          : existingProduct.regularPrice;
      const newEffective =
        updatedWithEans.dealPrice && updatedWithEans.dealPrice > 0
          ? Math.min(updatedWithEans.dealPrice, updatedWithEans.regularPrice)
          : updatedWithEans.regularPrice;

      if (newEffective > 0 && oldEffective > 0 && newEffective < oldEffective) {
        pushStoreNotification({
          type: 'price_drop',
          title: `Price Drop Alert: ${updatedWithEans.name}`,
          message: `Now ₹${newEffective.toLocaleString('en-IN')} (down from ₹${oldEffective.toLocaleString('en-IN')}). Save ₹${(oldEffective - newEffective).toLocaleString('en-IN')}!`,
          productId: updatedWithEans.id,
          oldPrice: oldEffective,
          newPrice: newEffective,
          actionLabel: 'Grab Price Drop',
        });
      }

      const newlyOnSale =
        (!existingProduct.isMahaSaleActive && updatedWithEans.isMahaSaleActive) ||
        (!existingProduct.isFestiveDeal && updatedWithEans.isFestiveDeal);
      if (newlyOnSale) {
        pushStoreNotification({
          type: 'sale_start',
          title: `Sale Live on ${updatedWithEans.name}!`,
          message: `${updatedWithEans.name} is now live in ${updatedWithEans.isMahaSaleActive ? 'Maha Sale' : 'Festive Sale'} at ₹${newEffective.toLocaleString('en-IN')}.`,
          productId: updatedWithEans.id,
          newPrice: newEffective,
          actionLabel: 'Shop Sale',
        });
      }
    }
  };

  const deleteProduct = (productId: string): { success: boolean; message: string } => {
    const perm = checkPermission('catalogue', 'delete');
    if (!perm.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'catalogue.delete_product',
        module: 'catalogue',
        recordRef: productId,
        status: 'denied',
        detail: perm.reason,
      });
      return {
        success: false,
        message: perm.reason || 'Only authorized Catalogue Manager or Super Admin can delete products.',
      };
    }
    const target = products.find((p) => p.id === productId);
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    setCart((prev) => prev.filter((item) => item.productId !== productId));
    setWishlist((prev) => prev.filter((id) => id !== productId));
    logRbacAudit({
      eventType: 'data_delete',
      action: 'catalogue.delete_product',
      module: 'catalogue',
      recordRef: target ? `${target.name} (${target.sku})` : productId,
      status: 'success',
      detail: `Deleted product ${target?.name || productId}.`,
    });
    return {
      success: true,
      message: target
        ? `Product "${target.name}" (${target.sku}) permanently deleted.`
        : 'Product permanently deleted.',
    };
  };

  const adjustStock = (productId: string, newOnHand: number, reason: string, staffName: string = 'Store Manager') => {
    // Strictly block Super Admin and Catalogue Manager from adjusting any store inventory
    if (['super_admin', 'category_manager', 'catalogue_manager'].includes(currentRole)) {
      return;
    }

    const safeOnHand = Math.round(Number(newOnHand));
    if (!Number.isFinite(safeOnHand) || safeOnHand < 0) {
      recordFraudIncident({
        type: 'seller_price_hijack_blocked',
        severity: 'medium',
        summary: `Invalid negative stock adjustment blocked (${productId})`,
        detail: `Attempted to set stock to ${newOnHand} for product ${productId}.`,
      });
      return;
    }

    const myOutlet = outlets.find((o) => o.id === (currentUser?.storeId || activeOutletId));
    if (myOutlet && myOutlet.status !== 'active') {
      recordFraudIncident({
        type: 'seller_price_hijack_blocked',
        severity: 'high',
        summary: `Suspended store stock adjustment blocked (${myOutlet.name})`,
        detail: `Store "${myOutlet.name}" (${myOutlet.status}) attempted to change live stock on ${productId}.`,
      });
      return;
    }

    const existingProd = products.find((p) => p.id === productId);
    if (existingProd && Math.abs(safeOnHand - existingProd.stock.onHand) > MAX_SINGLE_STOCK_ADJUSTMENT_UNITS) {
      recordFraudIncident({
        type: 'seller_price_hijack_blocked',
        severity: 'high',
        summary: `Abnormal phantom stock jump blocked (${existingProd.sku})`,
        detail: `Single-step stock change from ${existingProd.stock.onHand} to ${safeOnHand} exceeded the ${MAX_SINGLE_STOCK_ADJUSTMENT_UNITS}-unit safety ceiling.`,
      });
      return;
    }

    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId) return p;
        const diff = safeOnHand - p.stock.onHand;
        const type: StockMovement['type'] = diff >= 0 ? 'received' : 'adjustment';

        setStockMovements((sm) => [
          {
            id: `sm-adj-${Date.now()}`,
            productId: p.id,
            productName: p.name,
            type,
            quantity: Math.abs(diff),
            previousStock: p.stock.onHand,
            newStock: safeOnHand,
            referenceId: 'MANUAL-ADJUSTMENT',
            note: reason,
            timestamp: new Date().toISOString(),
            staffName,
            outletId: activeOutlet?.id,
            outletName: activeOutlet?.name,
          },
          ...sm,
        ]);

        return {
          ...p,
          stock: {
            ...p.stock,
            onHand: safeOnHand,
          },
        };
      })
    );
  };

  const submitProductForApproval = (
    productData: Omit<Product, 'id'>,
    submitterInfo?: { userId: string; userName: string; role: string; storeName?: string; submittedAt?: string }
  ) => {
    const newId = `prod-${Date.now()}`;
    const isCatalogueOrAdmin = ['super_admin', 'category_manager', 'catalogue_manager'].includes(currentRole);
    const normalizedEans = normalizeEanNumbers(productData.eanNumbers, productData.barcode);
    const product: Product = {
      ...productData,
      id: newId,
      barcode: normalizedEans[0] || productData.barcode || '',
      eanNumbers: normalizedEans,
      stock: isCatalogueOrAdmin
        ? {
            onHand: 0,
            reserved: 0,
            minStockLevel: productData.stock?.minStockLevel || 3,
          }
        : productData.stock,
      approvalStatus: isCatalogueOrAdmin ? 'approved' : 'pending',
      status: isCatalogueOrAdmin ? 'published' : 'draft',
      approvalFeedback: isCatalogueOrAdmin
        ? 'Published directly by Catalogue Manager.'
        : 'New product created by Store — Pending Catalogue Manager review & approval.',
      submittedBy: submitterInfo
        ? {
            userId: submitterInfo.userId,
            userName: submitterInfo.userName,
            role: submitterInfo.role,
            storeName: submitterInfo.storeName,
            submittedAt: submitterInfo.submittedAt || new Date().toISOString(),
            actionType: 'created',
          }
        : {
            userId: currentUser.id || 'usr_staff',
            userName: currentUser.name || 'Store Staff',
            role: currentRole,
            storeName: activeOutlet?.name,
            submittedAt: new Date().toISOString(),
            actionType: 'created',
          },
    };

    setProducts((prev) => [product, ...prev]);
    syncProductEansToRegistry(product);

    return {
      success: true,
      message: isCatalogueOrAdmin
        ? 'Product created and published directly to master catalogue.'
        : 'Product submitted for Catalogue Manager approval. It will be published once approved by Catalogue Manager.',
      productId: newId,
    };
  };

  const approveProduct = (productId: string, feedback?: string) => {
    const canApprove = ['super_admin', 'category_manager', 'catalogue_manager'].includes(currentRole);
    if (!canApprove) {
      recordFraudIncident({
        type: 'seller_self_approval_blocked',
        severity: 'high',
        summary: `Product self-approval blocked (${productId})`,
        detail: `Role "${currentRole}" attempted to approve product ${productId} without Catalogue Manager or Super Admin privileges.`,
      });
      return {
        success: false,
        message: 'Unauthorized: Only Super Admin or Catalogue Manager can approve & publish store products.',
      };
    }

    const targetProduct = products.find((p) => p.id === productId);
    const reviewerLabel = `${currentUser.name || 'Catalogue Manager'} (${currentRole === 'super_admin' ? 'Admin' : 'Catalogue Manager'})`;
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId) return p;
        return {
          ...p,
          approvalStatus: 'approved',
          status: 'published',
          approvalFeedback: feedback || `Approved and published to master catalogue by ${reviewerLabel}.`,
        };
      })
    );
    if (targetProduct) {
      const displayPrice =
        targetProduct.dealPrice && targetProduct.dealPrice > 0
          ? targetProduct.dealPrice
          : targetProduct.regularPrice;
      pushStoreNotification({
        type: 'new_product',
        title: `New Product Live: ${targetProduct.name}`,
        message: `${targetProduct.brand} ${targetProduct.name} is now approved and live at ₹${displayPrice.toLocaleString('en-IN')}.`,
        productId: targetProduct.id,
        newPrice: displayPrice,
        actionLabel: 'View Product',
      });
    }
    return { success: true, message: 'Store product approved and published to the catalogue by Catalogue Manager.' };
  };

  const rejectProduct = (productId: string, feedback: string) => {
    const canReject = ['super_admin', 'category_manager', 'catalogue_manager'].includes(currentRole);
    if (!canReject) {
      recordFraudIncident({
        type: 'seller_self_approval_blocked',
        severity: 'high',
        summary: `Unauthorized product rejection blocked (${productId})`,
        detail: `Role "${currentRole}" attempted to reject product ${productId} without Catalogue Manager or Super Admin privileges.`,
      });
      return {
        success: false,
        message: 'Unauthorized: Only Super Admin or Catalogue Manager can reject store products.',
      };
    }

    const reviewerLabel = `${currentUser.name || 'Catalogue Manager'} (${currentRole === 'super_admin' ? 'Admin' : 'Catalogue Manager'})`;
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId) return p;
        return {
          ...p,
          approvalStatus: 'rejected',
          status: 'draft',
          approvalFeedback: feedback || `Rejected by ${reviewerLabel}. Please update product details and resubmit.`,
        };
      })
    );
    return { success: true, message: 'Store product rejected by Catalogue Manager with feedback sent to store.' };
  };

  const mapSellerToExistingProduct = (
    productId: string,
    listing: Omit<SellerListing, 'id' | 'lastUpdated'>
  ) => {
    const target = products.find((p) => p.id === productId);
    if (!target) return { success: false, message: 'Target catalogue product not found.' };

    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';
    const listingOutletId = listing.outletId || listing.sellerId;

    if (
      !canActorManageOutlet({
        role: currentRole,
        userRole: currentUser?.role,
        userStoreId: currentUser?.storeId,
        targetOutletId: listingOutletId,
        allowCatalogueRoles: true,
      })
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'high',
        summary: `Competitor offer hijack blocked ("${target.name}")`,
        detail: `Role "${currentRole}" (store ${currentUser?.storeId || 'unassigned'}) attempted to map/overwrite seller offer for "${listingOutletId}".`,
      });
      return {
        success: false,
        message: 'Unauthorized: You can only map or update offers for your own assigned store.',
      };
    }

    const sellerOutlet = outlets.find((o) => o.id === listingOutletId);
    if (sellerOutlet && sellerOutlet.status !== 'active' && !isSuperAdminActor) {
      recordFraudIncident({
        type: 'seller_price_hijack_blocked',
        severity: 'high',
        summary: `Suspended store offer blocked (${sellerOutlet.name})`,
        detail: `Store "${sellerOutlet.name}" (${sellerOutlet.status}) attempted to list offer on "${target.name}".`,
      });
      return {
        success: false,
        message: `Store "${sellerOutlet.name}" is currently ${sellerOutlet.status.toUpperCase()} and cannot list offers.`,
      };
    }

    const priceCheck = validateSellerPriceIntegrity({
      sellingPrice: listing.sellingPrice,
      mrp: listing.mrp || target.mrp,
      isSuperAdmin: isSuperAdminActor,
    });
    if (!priceCheck.valid) {
      recordFraudIncident({
        type: 'seller_price_hijack_blocked',
        severity: 'medium',
        summary: `Seller offer price violation blocked ("${target.name}")`,
        detail: priceCheck.reason || 'Offer price failed MRP/anti-bait integrity check.',
      });
      return { success: false, message: priceCheck.reason || 'Invalid seller offer price.' };
    }

    if (Number(listing.stock) < 0) {
      return { success: false, message: 'Seller stock quantity cannot be negative.' };
    }

    const newListing: SellerListing = {
      ...listing,
      stock: Math.max(0, Math.round(Number(listing.stock) || 0)),
      id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      lastUpdated: new Date().toISOString(),
    };

    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId) return p;
        const currentListings = p.sellerListings || [];
        const exists = currentListings.some((l) => l.sellerId === listing.sellerId);
        const updatedListings = exists
          ? currentListings.map((l) => (l.sellerId === listing.sellerId ? newListing : l))
          : [...currentListings, newListing];

        const prices = updatedListings.filter((l) => l.isAvailable && l.stock > 0).map((l) => l.sellingPrice);
        const minPrice = prices.length > 0 ? Math.min(...prices) : p.regularPrice;

        return {
          ...p,
          sellerListings: updatedListings,
          regularPrice: Math.min(p.regularPrice, minPrice),
          dealPrice: minPrice < p.regularPrice ? minPrice : p.dealPrice,
        };
      })
    );

    return {
      success: true,
      message: `Your store offer was successfully mapped to "${target.name}". No duplicate catalogue listing created!`,
    };
  };

  const updateSellerListingPrice = (
    productId: string,
    sellerId: string,
    newPrice: number,
    newStock?: number
  ) => {
    const targetProd = products.find((p) => p.id === productId);
    const prevListing = targetProd?.sellerListings?.find((l) => l.sellerId === sellerId);
    const oldPrice = prevListing?.sellingPrice ?? targetProd?.regularPrice ?? 0;
    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';

    const targetOutletId = prevListing?.outletId || sellerId;
    if (
      !canActorManageOutlet({
        role: currentRole,
        userRole: currentUser?.role,
        userStoreId: currentUser?.storeId,
        targetOutletId,
        allowCatalogueRoles: true,
      })
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'high',
        summary: `Competitor price sabotage blocked (${productId})`,
        detail: `Role "${currentRole}" attempted to modify another seller's (${sellerId}) offer price/stock on "${targetProd?.name || productId}".`,
      });
      return {
        success: false,
        message: 'Unauthorized: You cannot modify a competitor seller’s price or stock.',
      };
    }

    const priceCheck = validateSellerPriceIntegrity({
      sellingPrice: newPrice,
      mrp: prevListing?.mrp || targetProd?.mrp,
      isSuperAdmin: isSuperAdminActor,
    });
    if (!priceCheck.valid) {
      recordFraudIncident({
        type: 'seller_price_hijack_blocked',
        severity: 'medium',
        summary: `Seller price update blocked ("${targetProd?.name || productId}")`,
        detail: priceCheck.reason || 'Updated price violated MRP/anti-bait bounds.',
      });
      return { success: false, message: priceCheck.reason || 'Invalid price update.' };
    }

    if (typeof newStock === 'number' && newStock < 0) {
      return { success: false, message: 'Seller stock cannot be negative.' };
    }

    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId) return p;
        const updated = (p.sellerListings || []).map((l) => {
          if (l.sellerId !== sellerId) return l;
          return {
            ...l,
            sellingPrice: newPrice,
            stock: typeof newStock === 'number' ? Math.max(0, Math.round(newStock)) : l.stock,
            lastUpdated: new Date().toISOString(),
          };
        });
        return {
          ...p,
          sellerListings: updated,
        };
      })
    );

    if (targetProd && oldPrice > 0 && newPrice > 0 && newPrice < oldPrice) {
      pushStoreNotification({
        type: 'price_drop',
        title: `Price Drop Alert: ${targetProd.name}`,
        message: `Store offer dropped from ₹${oldPrice.toLocaleString('en-IN')} to ₹${newPrice.toLocaleString('en-IN')}!`,
        productId: targetProd.id,
        oldPrice,
        newPrice,
        actionLabel: 'View Deal',
      });
    }
    return { success: true, message: 'Seller listing price updated successfully.' };
  };

  const findMatchingCatalogueProducts = (query: {
    title?: string;
    brand?: string;
    category?: string;
    barcode?: string;
  }): Product[] => {
    const qTitle = (query.title || '').trim().toLowerCase();
    const qBrand = (query.brand || '').trim().toLowerCase();
    const qBarcode = (query.barcode || '').trim();

    if (!qTitle && !qBrand && !qBarcode) return [];

    return products.filter((p) => {
      if (qBarcode && getProductEans(p).some((ean) => ean.includes(qBarcode))) return true;

      const pName = p.name.toLowerCase();
      const pBrand = p.brand.toLowerCase();

      if (qBrand && pBrand === qBrand) {
        const queryWords = qTitle.split(/\s+/).filter((w) => w.length > 2 && w !== qBrand);
        const matchCount = queryWords.filter((w) => pName.includes(w)).length;
        if (matchCount >= 2 || (queryWords.length === 1 && matchCount === 1)) return true;
      }

      if (qTitle.length > 5 && pName.includes(qTitle)) return true;
      if (pName.length > 5 && qTitle.includes(pName)) return true;

      return false;
    });
  };

  // Campaigns & Promotions
  const addCampaign = (camp: Omit<FestiveCampaign, 'id'>) => {
    const newCampaign: FestiveCampaign = {
      ...camp,
      id: `camp-${Date.now()}`,
    };
    setCampaigns((prev) => [newCampaign, ...prev]);
    if (newCampaign.isActive) {
      pushStoreNotification({
        type: 'sale_start',
        title: `Sale Started: ${newCampaign.name}`,
        message: newCampaign.bannerHeadline || newCampaign.bannerSubtext || `${newCampaign.name} is now live!`,
        actionLabel: 'Shop Sale',
      });
    }
  };

  const toggleCampaignStatus = (id: string) => {
    const target = campaigns.find((c) => c.id === id);
    setCampaigns((prev) =>
      prev.map((c) => (c.id === id ? { ...c, isActive: !c.isActive } : c))
    );
    if (target && !target.isActive) {
      pushStoreNotification({
        type: 'sale_start',
        title: `Sale Live Now: ${target.name}`,
        message: target.bannerHeadline || `${target.name} has just gone live with special offers!`,
        actionLabel: 'Shop Sale',
      });
    }
  };

  const addCoupon = (coup: Omit<Coupon, 'id' | 'timesUsed'>) => {
    const newCoupon: Coupon = {
      ...coup,
      id: `coup-${Date.now()}`,
      timesUsed: 0,
      createdAt: coup.createdAt || new Date().toISOString(),
    };
    setCoupons((prev) => [newCoupon, ...prev]);
  };

  const toggleCouponStatus = (id: string) => {
    setCoupons((prev) =>
      prev.map((c) => (c.id === id ? { ...c, isActive: !c.isActive } : c))
    );
  };

  const updateCoupon = (couponId: string, updates: Partial<Coupon>) => {
    let found = false;
    setCoupons((prev) =>
      prev.map((c) => {
        if (c.id === couponId) {
          found = true;
          return { ...c, ...updates };
        }
        return c;
      })
    );
    if (found) {
      return { success: true, message: 'Coupon details updated successfully.' };
    }
    return { success: false, message: 'Coupon not found.' };
  };

  const deleteCoupon = (couponId: string) => {
    setCoupons((prev) => prev.filter((c) => c.id !== couponId));
    if (appliedCoupon?.id === couponId) {
      setAppliedCoupon(null);
    }
    return { success: true, message: 'Coupon removed successfully.' };
  };

  // Referral Program Structure & Operations
  const updateReferralProgramConfig = (updates: Partial<ReferralProgramConfig>, updatedBy: string = 'Super Admin') => {
    setReferralProgramConfig((prev) => ({
      ...prev,
      ...updates,
      updatedAt: new Date().toISOString(),
      updatedBy,
    }));
    return { success: true, message: 'Referral program configuration updated successfully.' };
  };

  const awardReferralBonus = (recordId: string, notes?: string) => {
    let targetRecord: ReferralRecord | undefined;
    setReferralRecords((prev) =>
      prev.map((r) => {
        if (r.id === recordId) {
          targetRecord = {
            ...r,
            status: 'awarded',
            awardedAt: new Date().toISOString(),
            notes: notes || r.notes || 'Manually approved & awarded by admin',
          };
          return targetRecord;
        }
        return r;
      })
    );
    if (!targetRecord) {
      return { success: false, message: 'Referral record not found.' };
    }
    // If the referrer matches the currentUser, credit their reward wallet
    if (
      (targetRecord as ReferralRecord).referrerPhone === currentUser.phone ||
      (targetRecord as ReferralRecord).referrerCode === currentUser.referralCode
    ) {
      setCurrentUser((prev) => ({
        ...prev,
        rewardBalance: (prev.rewardBalance || 0) + ((targetRecord as ReferralRecord).rewardAmount || 100),
      }));
    }
    return {
      success: true,
      message: `Referral bonus of ₹${(targetRecord as ReferralRecord).rewardAmount} awarded to ${(targetRecord as ReferralRecord).referrerName}!`,
    };
  };

  const cancelReferralRecord = (recordId: string, reason?: string) => {
    let targetFound = false;
    setReferralRecords((prev) =>
      prev.map((r) => {
        if (r.id === recordId) {
          targetFound = true;
          return {
            ...r,
            status: 'cancelled',
            notes: reason ? `${r.notes ? r.notes + ' | ' : ''}Cancelled: ${reason}` : r.notes,
          };
        }
        return r;
      })
    );
    if (targetFound) {
      return { success: true, message: 'Referral record marked as cancelled.' };
    }
    return { success: false, message: 'Referral record not found.' };
  };

  const adjustCustomerWalletBalance = (targetPhoneOrId: string, amountDiff: number, reason: string) => {
    const isCurrent =
      targetPhoneOrId === currentUser.id ||
      targetPhoneOrId === currentUser.phone ||
      currentUser.phone.includes(targetPhoneOrId);

    if (isCurrent) {
      setCurrentUser((prev) => ({
        ...prev,
        rewardBalance: Math.max(0, (prev.rewardBalance || 0) + amountDiff),
      }));
    }

    setAccounts((prev) =>
      prev.map((acc) => {
        if (acc.id === targetPhoneOrId || acc.phone === targetPhoneOrId) {
          return {
            ...acc,
            rewardBalance: Math.max(0, (acc.rewardBalance || 0) + amountDiff),
          };
        }
        return acc;
      })
    );

    return {
      success: true,
      message: `Wallet balance adjusted by ${amountDiff >= 0 ? '+' : ''}₹${amountDiff} (${reason}).`,
    };
  };

  // Promotional Landing Pages & Marketing Spaces Engine
  const addPromotionalPage = (pageData: Omit<PromotionalPage, 'id' | 'createdAt' | 'updatedAt'>) => {
    const slug = pageData.slug?.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || `promo-${Date.now()}`;
    const newPage: PromotionalPage = {
      ...pageData,
      id: `promo-${Date.now()}`,
      slug,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser.name || 'Super Admin',
    };
    setPromotionalPages((prev) => [newPage, ...prev]);
    return { success: true, message: `Promotional page "${newPage.title}" created successfully!`, page: newPage };
  };

  const updatePromotionalPage = (pageId: string, updates: Partial<PromotionalPage>) => {
    let found = false;
    setPromotionalPages((prev) =>
      prev.map((p) => {
        if (p.id === pageId) {
          found = true;
          return {
            ...p,
            ...updates,
            updatedAt: new Date().toISOString(),
            updatedBy: currentUser.name || 'Super Admin',
          };
        }
        return p;
      })
    );
    if (activePromotionalPage?.id === pageId) {
      setActivePromotionalPage((prev) => (prev ? { ...prev, ...updates } : null));
    }
    if (found) {
      return { success: true, message: 'Promotional landing page updated successfully.' };
    }
    return { success: false, message: 'Promotional page not found.' };
  };

  const deletePromotionalPage = (pageId: string) => {
    setPromotionalPages((prev) => prev.filter((p) => p.id !== pageId));
    if (activePromotionalPage?.id === pageId) {
      setActivePromotionalPage(null);
      if (activeModal === 'promotional_page') {
        setActiveModal(null);
      }
    }
    return { success: true, message: 'Promotional landing page deleted.' };
  };

  const togglePromotionalPageStatus = (pageId: string) => {
    let newStatus = false;
    setPromotionalPages((prev) =>
      prev.map((p) => {
        if (p.id === pageId) {
          newStatus = !p.isActive;
          return { ...p, isActive: newStatus, updatedAt: new Date().toISOString() };
        }
        return p;
      })
    );
    return {
      success: true,
      message: `Promotional page status updated to ${newStatus ? 'ACTIVE' : 'INACTIVE'}.`,
    };
  };

  const openPromotionalPageBySlug = (slug: string): boolean => {
    const cleanSlug = slug.trim().toLowerCase();
    const page = promotionalPages.find(
      (p) => p.slug.toLowerCase() === cleanSlug || p.id === cleanSlug
    );
    if (page) {
      setActivePromotionalPage(page);
      setActiveModal('promotional_page');
      return true;
    }
    return false;
  };

  // Chatbot AI & Knowledge Base Training Methods
  const updateChatbotAiSettings = (updates: Partial<ChatbotAiSettings>) => {
    setChatbotAiSettings((prev) => ({
      ...prev,
      ...updates,
    }));
    return { success: true, message: 'Chatbot AI configuration updated successfully!' };
  };

  const addKnowledgeItem = (item: Omit<ChatbotKnowledgeItem, 'id' | 'lastUpdated'>) => {
    const newItem: ChatbotKnowledgeItem = {
      ...item,
      id: `kb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timesAnswered: 0,
      lastUpdated: new Date().toISOString(),
    };
    setChatbotAiSettings((prev) => ({
      ...prev,
      knowledgeBase: [newItem, ...prev.knowledgeBase],
    }));
    return { success: true, message: 'Q&A training pair added successfully to AI Knowledge Base!', item: newItem };
  };

  const updateKnowledgeItem = (itemId: string, updates: Partial<ChatbotKnowledgeItem>) => {
    setChatbotAiSettings((prev) => ({
      ...prev,
      knowledgeBase: prev.knowledgeBase.map((k) =>
        k.id === itemId
          ? { ...k, ...updates, lastUpdated: new Date().toISOString() }
          : k
      ),
    }));
    return { success: true, message: 'Q&A training pair updated successfully!' };
  };

  const deleteKnowledgeItem = (itemId: string) => {
    setChatbotAiSettings((prev) => ({
      ...prev,
      knowledgeBase: prev.knowledgeBase.filter((k) => k.id !== itemId),
    }));
    return { success: true, message: 'Q&A training item removed from AI Knowledge Base.' };
  };

  const toggleKnowledgeItemStatus = (itemId: string) => {
    let newStatus = false;
    setChatbotAiSettings((prev) => ({
      ...prev,
      knowledgeBase: prev.knowledgeBase.map((k) => {
        if (k.id === itemId) {
          newStatus = !k.isActive;
          return { ...k, isActive: newStatus, lastUpdated: new Date().toISOString() };
        }
        return k;
      }),
    }));
    return { success: true, message: `Training item status set to ${newStatus ? 'ACTIVE' : 'INACTIVE'}.` };
  };

  const resetKnowledgeBaseToDefaults = () => {
    setChatbotAiSettings((prev) => ({
      ...prev,
      knowledgeBase: INITIAL_CHATBOT_KNOWLEDGE_BASE,
    }));
    return { success: true, message: 'Knowledge base reset to recommended retail training defaults.' };
  };

  const updateSettings = (newSettings: Partial<StoreSettings>) => {
    const perm = checkPermission('system_settings', 'configure');
    if (!perm.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'system_settings.configure',
        module: 'system_settings',
        recordRef: Object.keys(newSettings).join(', '),
        status: 'denied',
        detail: perm.reason,
      });
      return;
    }
    setSettings((prev) => ({ ...prev, ...newSettings }));
    logRbacAudit({
      eventType: 'config_change',
      action: 'system_settings.configure',
      module: 'system_settings',
      recordRef: Object.keys(newSettings).join(', '),
      status: 'success',
      detail: `Updated system settings keys: ${Object.keys(newSettings).join(', ')}.`,
    });
  };

  // User Actions
  const toggleWishlist = (productId: string) => {
    setWishlist((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const addSavedAddress = (addr: Omit<Address, 'id'>) => {
    const newAddr: Address = {
      ...addr,
      id: `addr-${Date.now()}`,
    };
    setCurrentUser((prev) => {
      const updatedList = addr.isDefault
        ? prev.savedAddresses.map((a) => ({ ...a, isDefault: false }))
        : prev.savedAddresses;
      return {
        ...prev,
        savedAddresses: [...updatedList, newAddr],
      };
    });
  };

  const updateUserProfile = (updates: Partial<Pick<UserProfile, 'name' | 'phone' | 'email'>>) => {
    const linkedAccount = accounts.find(
      (a) =>
        a.id === currentUser.id ||
        (normalizeEmailForCheck(a.email) !== '' &&
          normalizeEmailForCheck(a.email) === normalizeEmailForCheck(currentUser.email))
    );
    const prevNormPhone = normalizeMobileForCheck(currentUser.phone);
    const prevNormEmail = normalizeEmailForCheck(currentUser.email);
    const linkedRider = ridersList.find(
      (r) =>
        (prevNormPhone && normalizeMobileForCheck(r.phone) === prevNormPhone) ||
        (prevNormEmail && normalizeEmailForCheck(r.email) === prevNormEmail)
    );
    const linkedWms = wmsStaff.find(
      (s) => prevNormPhone && normalizeMobileForCheck(s.phone) === prevNormPhone
    );

    const dup = findPlatformDuplicateIdentity(
      {
        phones:
          updates.phone && normalizeMobileForCheck(updates.phone) !== prevNormPhone
            ? [{ value: updates.phone, label: 'mobile number' }]
            : [],
        emails:
          updates.email && normalizeEmailForCheck(updates.email) !== prevNormEmail
            ? [{ value: updates.email, label: 'email ID' }]
            : [],
      },
      {
        excludeAccountId: linkedAccount?.id || currentUser.id,
        excludeRiderId: linkedRider?.id,
        excludeWmsStaffId: linkedWms?.id,
      }
    );

    if (dup.duplicate) {
      return {
        success: false,
        message: dup.message || 'Mobile number or email ID is already registered with another account.',
      };
    }

    setCurrentUser((prev) => ({
      ...prev,
      ...updates,
    }));
    if (linkedAccount) {
      setAccounts((prev) =>
        prev.map((acc) =>
          acc.id === linkedAccount.id
            ? {
                ...acc,
                name: updates.name ?? acc.name,
                phone: updates.phone ?? acc.phone,
                email: updates.email ? updates.email.trim().toLowerCase() : acc.email,
              }
            : acc
        )
      );
    }
    return {
      success: true,
      message: 'Your profile details have been updated!',
    };
  };

  const deleteSavedAddress = (addressId: string) => {
    setCurrentUser((prev) => ({
      ...prev,
      savedAddresses: prev.savedAddresses.filter((a) => a.id !== addressId),
    }));
  };

  const setDefaultAddress = (addressId: string) => {
    setCurrentUser((prev) => ({
      ...prev,
      savedAddresses: prev.savedAddresses.map((a) => ({
        ...a,
        isDefault: a.id === addressId,
      })),
    }));
  };

  const redeemReferralCode = (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean || clean.length < 4) {
      return { success: false, message: 'Please enter a valid referral code.' };
    }
    if (clean === (currentUser.referralCode || '').toUpperCase()) {
      recordFraudIncident({
        type: 'referral_abuse',
        severity: 'medium',
        summary: 'Self-referral attempt blocked',
        detail: `Account attempted to redeem its own referral code (${clean}).`,
      });
      return { success: false, message: 'You cannot redeem your own referral code.' };
    }
    if (!referralProgramConfig.isEnabled) {
      return { success: false, message: 'The Refer & Earn program is currently paused.' };
    }

    // 1. Validate that the referral code belongs to a REAL existing account (prevents random code farming)
    const referrerAccount = accounts.find(
      (acc) => acc.isActive && (acc.referralCode || '').trim().toUpperCase() === clean
    );
    if (!referrerAccount) {
      recordFraudIncident({
        type: 'referral_abuse',
        severity: 'medium',
        summary: `Fake/unknown referral code rejected (${clean})`,
        detail: `Referral code "${clean}" does not match any active registered member.`,
      });
      return {
        success: false,
        message: `Referral code "${clean}" was not found. Please enter a valid code shared by an existing member.`,
      };
    }

    // 2. Enforce 1-time lifetime referral redemption per customer (by phone, email, or account)
    const custPhoneKey = normalizePhoneDigits(currentUser.phone);
    const custEmailKey = (currentUser.email || '').trim().toLowerCase();
    const alreadyClaimedReferral = referralRecords.some((rec) => {
      const recPhone = normalizePhoneDigits(rec.refereePhone);
      const recEmail = (rec.refereeEmail || '').trim().toLowerCase();
      return (
        (custPhoneKey && recPhone === custPhoneKey) ||
        (custEmailKey && recEmail === custEmailKey)
      );
    });
    if (alreadyClaimedReferral) {
      recordFraudIncident({
        type: 'referral_abuse',
        severity: 'high',
        summary: `Repeat referral farming blocked (${clean})`,
        detail: `Customer already redeemed a welcome referral code previously.`,
      });
      return {
        success: false,
        message: 'You have already redeemed a referral code on this account (limit: 1 welcome referral per customer).',
      };
    }

    const bonus = referralProgramConfig.refereeRewardAmount || 100;

    // 3. Do NOT credit instant free spendable wallet cash before first qualifying order is delivered.
    // Unlock the first-order referral discount coupon and log the pending referral record for delivery verification.
    const refCouponCode = `${referralProgramConfig.referralCouponCodePrefix || 'REF'}${bonus}`;
    const exists = coupons.some((c) => c.code.toUpperCase() === refCouponCode.toUpperCase());
    if (!exists) {
      const newRefCoupon: Coupon = {
        id: `coup-ref-${Date.now()}`,
        code: refCouponCode,
        discountType: 'fixed',
        value: bonus,
        minOrderValue: referralProgramConfig.minOrderValueToQualify || 499,
        validUntil: new Date(
          getTrustedNowMs() + 86400000 * (referralProgramConfig.referralCouponValidityDays || 30)
        ).toISOString(),
        usageLimit: 100,
        timesUsed: 0,
        description: `₹${bonus} Referral Bonus Discount (Claimed via code ${clean})`,
        isActive: true,
        createdAt: new Date(getTrustedNowMs()).toISOString(),
      };
      setCoupons((prev) => [newRefCoupon, ...prev]);
    }

    const newRecord: ReferralRecord = {
      id: `ref-rec-${Date.now()}`,
      referrerCode: clean,
      referrerName: referrerAccount.name,
      referrerPhone: referrerAccount.phone,
      refereeName: currentUser.name || 'App Customer',
      refereePhone: currentUser.phone,
      refereeEmail: currentUser.email,
      refereeCodeUsed: clean,
      rewardAmount: bonus,
      status: 'pending_order',
      bonusCouponCode: refCouponCode,
      redeemedAt: new Date(getTrustedNowMs()).toISOString(),
      notes: `Verified referrer: ${referrerAccount.name}. Reward credits after first qualifying delivered order.`,
    };
    setReferralRecords((prev) => [newRecord, ...prev]);

    return {
      success: true,
      bonusAdded: 0,
      message: `Referral code ${clean} (${referrerAccount.name}) linked! Use promo code ${refCouponCode} on your first qualifying order — wallet reward credits automatically after delivery.`,
    };
  };

  // Authentication & Staff Credential Management Methods with 2FA Authenticator OTP
  const loginUser = (
    identifier: string,
    password: string,
    otpCode?: string
  ): {
    success: boolean;
    message: string;
    requires2FA?: boolean;
    account?: UserAccount;
    user?: UserProfile;
  } => {
    const cleanId = identifier.trim().toLowerCase();
    const cleanPass = password.trim();

    // Find account by email, phone, id, or username prefix
    const account = accounts.find((acc) => {
      const emailMatch = acc.email.toLowerCase() === cleanId;
      const phoneMatch = acc.phone.replace(/[^0-9]/g, '') === cleanId.replace(/[^0-9]/g, '');
      const idMatch = acc.id.toLowerCase() === cleanId;
      const prefixMatch = acc.email.toLowerCase().split('@')[0] === cleanId;
      return emailMatch || phoneMatch || idMatch || prefixMatch;
    });

    if (!account) {
      void recordDeviceFailedLogin({
        attemptedIdentifier: cleanId,
        reason: 'Account not found',
      });
      return {
        success: false,
        message: 'No account registered with this email, phone, or username.',
      };
    }

    const nowMs = Date.now();
    let effectiveStatus: AccountStatus = account.accountStatus || (account.isActive === false ? 'suspended' : 'active');
    const activeSanction = account.sanction;

    // Auto-lift expired temporary sanctions (except terminated)
    if (activeSanction?.expiresAt && new Date(activeSanction.expiresAt).getTime() <= nowMs && effectiveStatus !== 'terminated') {
      effectiveStatus = 'active';
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === account.id
            ? {
                ...a,
                accountStatus: 'active',
                isActive: true,
                sanction: undefined,
                sanctionHistory: a.sanction
                  ? [
                      ...(a.sanctionHistory || []),
                      {
                        ...a.sanction,
                        resolvedAt: new Date().toISOString(),
                        resolvedBy: 'System Auto-Expiry',
                        resolutionNote: 'Sanction duration expired automatically.',
                      },
                    ]
                  : a.sanctionHistory,
              }
            : a
        )
      );
    }

    if (effectiveStatus === 'terminated') {
      return {
        success: false,
        message: `Account Terminated: ${account.sanction?.reason || 'Access has been permanently revoked by administrator for policy violations.'}`,
      };
    }

    if (effectiveStatus === 'suspended') {
      const expiryText = account.sanction?.expiresAt
        ? ` until ${new Date(account.sanction.expiresAt).toLocaleString('en-IN')}`
        : '';
      return {
        success: false,
        message: `Account Suspended${expiryText}. Reason: ${account.sanction?.reason || 'Administrative hold'}. Please contact support if you believe this is in error.`,
      };
    }

    if (effectiveStatus === 'on_hold') {
      const expiryText = account.sanction?.expiresAt
        ? ` until ${new Date(account.sanction.expiresAt).toLocaleString('en-IN')}`
        : '';
      return {
        success: false,
        message: `Account On Hold${expiryText}. Reason: ${account.sanction?.reason || 'Security/audit investigation in progress'}.`,
      };
    }

    // Mandatory Super Admin Approval Gate for all Staff & Manager roles
    if (account.role !== 'customer' && account.role !== 'super_admin') {
      if (account.adminApprovalStatus === 'pending_admin_approval') {
        return {
          success: false,
          message:
            'Pending Super Admin Approval: Your staff/manager account must be approved by Super Admin before you can sign in.',
        };
      }
      if (account.adminApprovalStatus === 'rejected') {
        return {
          success: false,
          message: `Account Access Rejected by Super Admin: ${
            account.rejectedByAdminReason || 'Please contact Super Admin.'
          }`,
        };
      }
    }

    if (!account.isActive && effectiveStatus !== 're_verification') {
      return {
        success: false,
        message: 'This account has been deactivated. Please contact the platform administrator.',
      };
    }

    if (account.password && !verifyAccountPassword(cleanPass, account.password)) {
      void recordDeviceFailedLogin({
        userId: account.id,
        attemptedIdentifier: account.email,
        reason: 'Incorrect password',
      });
      return {
        success: false,
        message: 'Incorrect password. Please verify and try again.',
      };
    }

    // Check if account enforces 2FA Authenticator OTP (Required for Super Admin and Store Managers)
    const isAdminRole = account.role === 'super_admin' || account.role === 'store_manager';
    const is2FAEnforced = account.twoFactorEnabled !== false && (isAdminRole || account.twoFactorEnabled);

    if (is2FAEnforced) {
      if (!otpCode) {
        return {
          success: false,
          requires2FA: true,
          account,
          message: 'Two-step OTP verification required.',
        };
      }

      const otpResult = verifyAdminOtp(
        otpCode,
        account.twoFactorSecret || 'JE-ADMIN-SECRET-KEY'
      );

      if (!otpResult.valid) {
        void recordDeviceFailedLogin({
          userId: account.id,
          attemptedIdentifier: account.email,
          reason: 'Invalid 2FA OTP',
        });
        return {
          success: false,
          requires2FA: true,
          account,
          message: otpResult.message,
        };
      }
    }

    const nowIso = new Date().toISOString();
    setAccounts((prev) =>
      prev.map((a) => (a.id === account.id ? { ...a, lastLoginAt: nowIso } : a))
    );

    clearOpaqueOrderTokens();
    setSelectedOrderForModal(null);

    const isSeededInitialUser =
      account.email.toLowerCase() === INITIAL_USER.email.toLowerCase();

    const profile: UserProfile = {
      id: account.id,
      name: account.name,
      email: account.email,
      phone: account.phone,
      isMobileOnWhatsapp: account.isMobileOnWhatsapp,
      whatsappNumber: account.whatsappNumber,
      role: account.role,
      storeId: account.outletId,
      posCounterCode: account.posCounterCode,
      referralCode: account.referralCode || `JAVED-${account.name.slice(0, 3).toUpperCase()}${Math.floor(100 + Math.random() * 900)}`,
      // Never inherit a previous user's savedAddresses or rewardBalance
      savedAddresses: isSeededInitialUser ? INITIAL_USER.savedAddresses : [],
      rewardBalance: account.rewardBalance ?? (isSeededInitialUser ? INITIAL_USER.rewardBalance : 0),
      jeCashBalance: isSeededInitialUser ? INITIAL_USER.jeCashBalance : 0,
      additionalRoles: account.additionalRoles,
      department: account.department,
      allowedDepartments: account.allowedDepartments,
      allowedOutletIds: account.allowedOutletIds,
      allowedWarehouseIds: account.allowedWarehouseIds,
      temporaryGrants: account.temporaryGrants,
      linkedRiderId: account.linkedRiderId,
    };

    setCurrentUser(profile);
    setCurrentRoleState(account.role);
    if (account.outletId) {
      setActiveOutletId(account.outletId);
    }
    setIsAuthenticated(true);
    setOrderSecurityNotice(null);
    if (account.role !== 'customer') {
      setIsOperationalView(true);
      setIsPartnerPortalOpen(false);
    } else if (typeof window !== 'undefined') {
      // Establish server-signed customer order session cookie/token (non-blocking)
      void fetch('/api/orders/session/customer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({ identifier: account.email, password: cleanPass }),
      }).catch(() => {
        // Non-blocking fallback for client-only registered demo accounts
      });
    }

    logRbacAudit({
      eventType: 'auth_login',
      action: 'auth.login',
      module: 'auth',
      recordRef: account.email,
      status: 'success',
      detail: `User "${account.name}" authenticated with role "${account.role}".`,
      actorOverride: {
        id: account.id,
        name: account.name,
        role: account.role,
        effectiveRoles: [account.role, ...(account.additionalRoles || [])],
      },
    });

    void registerDeviceLoginSession({
      userId: account.id,
      userName: account.name,
      userEmail: account.email,
      userRole: account.role,
      eventKind: 'login',
    });

    return {
      success: true,
      message: `Welcome back, ${account.name}! Successfully signed in as ${account.role.replace('_', ' ').toUpperCase()}.`,
      user: profile,
    };
  };

  const loginCustomerByVerifiedPhone = (
    phone10: string,
    _firebaseUid?: string
  ): { success: boolean; message: string; user?: UserProfile } => {
    const clean10 = phone10.replace(/\D/g, '').slice(-10);
    if (clean10.length !== 10) {
      return { success: false, message: 'A verified 10-digit mobile number is required.' };
    }

    const account = accounts.find(
      (acc) => acc.phone.replace(/\D/g, '').slice(-10) === clean10
    );

    if (!account) {
      return {
        success: false,
        message: 'No customer account found for this verified mobile number. Please switch to Customer Register to create an account.',
      };
    }

    if (account.role !== 'customer') {
      return {
        success: false,
        message: 'Operational & Staff accounts must sign in from the separate Operational Login page.',
      };
    }

    const effectiveStatus: AccountStatus =
      account.accountStatus || (account.isActive === false ? 'suspended' : 'active');
    if (effectiveStatus === 'terminated') {
      return {
        success: false,
        message: `Account Terminated: ${account.sanction?.reason || 'Access revoked.'}`,
      };
    }
    if (effectiveStatus === 'suspended' || effectiveStatus === 'on_hold' || !account.isActive) {
      return {
        success: false,
        message: `Account is currently ${effectiveStatus.replace('_', ' ')}. Please contact support.`,
      };
    }

    const nowIso = new Date().toISOString();
    setAccounts((prev) =>
      prev.map((a) => (a.id === account.id ? { ...a, lastLoginAt: nowIso } : a))
    );
    clearOpaqueOrderTokens();
    setSelectedOrderForModal(null);

    const isSeededInitialUser =
      account.email.toLowerCase() === INITIAL_USER.email.toLowerCase();

    const profile: UserProfile = {
      id: account.id,
      name: account.name,
      email: account.email,
      phone: account.phone,
      isMobileOnWhatsapp: account.isMobileOnWhatsapp,
      whatsappNumber: account.whatsappNumber,
      role: 'customer',
      storeId: account.outletId,
      posCounterCode: account.posCounterCode,
      referralCode:
        account.referralCode ||
        `JAVED-${account.name.slice(0, 3).toUpperCase()}${Math.floor(100 + Math.random() * 900)}`,
      savedAddresses: isSeededInitialUser ? INITIAL_USER.savedAddresses : [],
      rewardBalance: account.rewardBalance ?? (isSeededInitialUser ? INITIAL_USER.rewardBalance : 0),
      jeCashBalance: isSeededInitialUser ? INITIAL_USER.jeCashBalance : 0,
    };

    setCurrentUser(profile);
    setCurrentRoleState('customer');
    setIsAuthenticated(true);
    setOrderSecurityNotice(null);

    logRbacAudit({
      eventType: 'auth_login',
      action: 'auth.firebase_phone_login',
      module: 'auth',
      recordRef: account.email,
      status: 'success',
      detail: `Customer "${account.name}" authenticated via Firebase Mobile OTP.`,
      actorOverride: {
        id: account.id,
        name: account.name,
        role: 'customer',
        effectiveRoles: ['customer'],
      },
    });

    void registerDeviceLoginSession({
      userId: account.id,
      userName: account.name,
      userEmail: account.email,
      userRole: 'customer',
      eventKind: 'login',
    });

    return {
      success: true,
      message: `Mobile verified! Welcome back, ${account.name}.`,
      user: profile,
    };
  };

  const loginOperationalByVerifiedPhone = (
    phone10: string
  ): { success: boolean; message: string; user?: UserProfile } => {
    const clean10 = phone10.replace(/\D/g, '').slice(-10);
    if (clean10.length !== 10) {
      return { success: false, message: 'A verified 10-digit mobile number is required.' };
    }

    const account = accounts.find(
      (acc) => acc.phone.replace(/\D/g, '').slice(-10) === clean10
    );

    if (!account) {
      return {
        success: false,
        message: 'No operational account found for this verified mobile number.',
      };
    }

    if (account.role === 'customer') {
      return {
        success: false,
        message: 'Customer accounts cannot sign in here. Please use the separate Customer Login page.',
      };
    }

    if (account.role !== 'super_admin') {
      if (account.adminApprovalStatus === 'pending_admin_approval') {
        return {
          success: false,
          message: 'Pending Super Admin / HR Approval before operational sign in.',
        };
      }
      if (account.adminApprovalStatus === 'rejected') {
        return {
          success: false,
          message: `Account Access Rejected: ${account.rejectedByAdminReason || 'Contact Admin.'}`,
        };
      }
    }

    const effectiveStatus: AccountStatus =
      account.accountStatus || (account.isActive === false ? 'suspended' : 'active');
    if (!account.isActive || ['terminated', 'suspended', 'on_hold'].includes(effectiveStatus)) {
      return {
        success: false,
        message: `Operational account is ${effectiveStatus.replace('_', ' ')}.`,
      };
    }

    const nowIso = new Date().toISOString();
    setAccounts((prev) =>
      prev.map((a) => (a.id === account.id ? { ...a, lastLoginAt: nowIso } : a))
    );
    clearOpaqueOrderTokens();
    setSelectedOrderForModal(null);

    const profile: UserProfile = {
      id: account.id,
      name: account.name,
      email: account.email,
      phone: account.phone,
      isMobileOnWhatsapp: account.isMobileOnWhatsapp,
      whatsappNumber: account.whatsappNumber,
      role: account.role,
      storeId: account.outletId,
      posCounterCode: account.posCounterCode,
      referralCode:
        account.referralCode ||
        `JAVED-${account.name.slice(0, 3).toUpperCase()}${Math.floor(100 + Math.random() * 900)}`,
      savedAddresses: [],
      rewardBalance: account.rewardBalance ?? 0,
      jeCashBalance: 0,
      additionalRoles: account.additionalRoles,
      department: account.department,
      allowedDepartments: account.allowedDepartments,
      allowedOutletIds: account.allowedOutletIds,
      allowedWarehouseIds: account.allowedWarehouseIds,
      temporaryGrants: account.temporaryGrants,
      linkedRiderId: account.linkedRiderId,
    };

    setCurrentUser(profile);
    setCurrentRoleState(account.role);
    if (account.outletId) {
      setActiveOutletId(account.outletId);
    }
    setIsAuthenticated(true);
    setOrderSecurityNotice(null);
    setIsOperationalView(true);
    setIsPartnerPortalOpen(false);

    logRbacAudit({
      eventType: 'auth_login',
      action: 'auth.operational_firebase_phone_login',
      module: 'auth',
      recordRef: account.email,
      status: 'success',
      detail: `Operational user "${account.name}" authenticated via Firebase Mobile OTP.`,
      actorOverride: {
        id: account.id,
        name: account.name,
        role: account.role,
        effectiveRoles: [account.role, ...(account.additionalRoles || [])],
      },
    });

    void registerDeviceLoginSession({
      userId: account.id,
      userName: account.name,
      userEmail: account.email,
      userRole: account.role,
      eventKind: 'login',
    });

    return {
      success: true,
      message: `Mobile verified! Welcome back, ${account.name}.`,
      user: profile,
    };
  };

  const completeOperationalServerLogin = (payload: {
    id: string;
    name: string;
    email?: string;
    phone?: string;
    role: string;
    additionalRoles?: string[];
    storeId?: string;
  }): { success: boolean; message: string; role?: Role } => {
    const ALLOWED_OPERATIONAL_ROLES: Role[] = [
      'store_manager',
      'super_admin',
      'delivery_staff',
      'outlet_owner',
      'franchise_manager',
      'vendor',
      'supplier',
      'finance_manager',
      'finance_admin',
      'finance_staff',
      'dispatch_manager',
      'dispatch_staff',
      'category_manager',
      'catalogue_manager',
      'catalogue_staff',
      'inventory_manager',
      'mother_hub_admin',
      'mother_hub_user',
      'b2b_dealer_admin',
      'b2b_dealer_user',
      'marketing_manager',
      'marketing_staff',
      'pos_user',
      'service_provider',
      'service_man',
      'hr_manager',
      'crm_manager',
      'crm_agent',
      'crm_viewer',
      'influencer_manager',
      'influencer',
    ];
    const normalized = String(payload.role || '').trim().toLowerCase() as Role;
    const resolvedRole: Role = ALLOWED_OPERATIONAL_ROLES.includes(normalized)
      ? normalized
      : 'store_manager';

    if (String(payload.role || '').trim().toLowerCase() === 'customer') {
      return {
        success: false,
        message: 'Customer accounts cannot sign in through Operational Login.',
      };
    }

    const extraRoles = Array.isArray(payload.additionalRoles)
      ? payload.additionalRoles
          .map((r) => String(r || '').trim().toLowerCase() as Role)
          .filter((r) => ALLOWED_OPERATIONAL_ROLES.includes(r) && r !== resolvedRole)
      : undefined;

    const profile: UserProfile = {
      id: payload.id || `emp-${Date.now()}`,
      name: payload.name || 'Team Member',
      email: payload.email || '',
      phone: payload.phone || '',
      role: resolvedRole,
      storeId: payload.storeId,
      additionalRoles: extraRoles,
      referralCode: `JE-${(payload.name || 'EMP').replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'EMP'}`,
      savedAddresses: [],
      rewardBalance: 0,
      jeCashBalance: 0,
    };

    setCurrentUser(profile);
    setCurrentRoleState(resolvedRole);
    if (payload.storeId && outlets.some((o) => o.id === payload.storeId)) {
      setActiveOutletId(payload.storeId);
    }
    setIsAuthenticated(true);
    setOrderSecurityNotice(null);
    setIsOperationalView(true);
    setIsPartnerPortalOpen(false);

    return {
      success: true,
      message: `Signed in as ${profile.name}.`,
      role: resolvedRole,
    };
  };

  const verifyAdminOtpAndLogin = (
    accountId: string,
    otpCode: string,
    activeSessionOtp?: string
  ): { success: boolean; message: string; user?: UserProfile } => {
    const account = accounts.find((a) => a.id === accountId);
    if (!account) {
      return { success: false, message: 'Account not found.' };
    }

    const otpResult = verifyAdminOtp(
      otpCode,
      account.twoFactorSecret || 'JE-ADMIN-SECRET-KEY',
      activeSessionOtp
    );

    if (!otpResult.valid) {
      return { success: false, message: otpResult.message };
    }

    const nowIso = new Date().toISOString();
    setAccounts((prev) =>
      prev.map((a) => (a.id === account.id ? { ...a, lastLoginAt: nowIso } : a))
    );

    const profile: UserProfile = {
      id: account.id,
      name: account.name,
      email: account.email,
      phone: account.phone,
      isMobileOnWhatsapp: account.isMobileOnWhatsapp,
      whatsappNumber: account.whatsappNumber,
      role: account.role,
      storeId: account.outletId,
      posCounterCode: account.posCounterCode,
      referralCode:
        account.referralCode ||
        `JAVED-${account.name.slice(0, 3).toUpperCase()}${Math.floor(100 + Math.random() * 900)}`,
      savedAddresses: currentUser.savedAddresses || [],
      rewardBalance: currentUser.rewardBalance || 350,
    };

    setCurrentUser(profile);
    setCurrentRoleState(account.role);
    if (account.outletId) {
      setActiveOutletId(account.outletId);
    }
    setIsAuthenticated(true);
    if (account.role !== 'customer') {
      setIsOperationalView(true);
      setIsPartnerPortalOpen(false);
    }

    void registerDeviceLoginSession({
      userId: account.id,
      userName: account.name,
      userEmail: account.email,
      userRole: account.role,
      eventKind: 'login',
    });

    return {
      success: true,
      message: `Verification successful! Welcome, ${account.name}.`,
      user: profile,
    };
  };

  // Pending Customer Signup OTP store (in-memory for secure verification session)
  const [pendingCustomerSignups, setPendingCustomerSignups] = useState<
    Record<
      string,
      {
        name: string;
        email: string;
        phone: string;
        isMobileOnWhatsapp?: boolean;
        whatsappNumber?: string;
        password: string;
        state?: string;
        district?: string;
        city?: string;
        pincode?: string;
        addressLine?: string;
        otpCode: string;
        expiresAt: number;
        resendAvailableAt: number;
      }
    >
  >({});

  const initiateCustomerSignupOtp = (data: {
    name: string;
    email: string;
    phone: string;
    isMobileOnWhatsapp?: boolean;
    whatsappNumber?: string;
    password: string;
    state?: string;
    district?: string;
    city?: string;
    pincode?: string;
    addressLine?: string;
  }): { success: boolean; message: string; otpCode?: string; resendSeconds?: number } => {
    const cleanEmail = data.email.trim().toLowerCase();
    const cleanPhone = data.phone.trim();

    if (!data.name.trim() || !cleanEmail || !cleanPhone || !data.password.trim()) {
      return { success: false, message: 'All required registration fields must be filled.' };
    }

    if (data.password.trim().length < 6) {
      return { success: false, message: 'Password must be at least 6 characters long.' };
    }

    // Check platform-wide uniqueness across email ID & mobile number
    const dup = findPlatformDuplicateIdentity({
      phones: [{ value: cleanPhone, label: 'mobile number' }],
      emails: [{ value: cleanEmail, label: 'email ID' }],
    });
    if (dup.duplicate) {
      return {
        success: false,
        message:
          dup.message ||
          'An account with this mobile number or email ID already exists on the platform.',
      };
    }

    // Generate random 6-digit numeric OTP code
    const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
    const now = Date.now();
    const resolvedWhatsapp = data.isMobileOnWhatsapp
      ? cleanPhone
      : data.whatsappNumber?.trim() || undefined;

    setPendingCustomerSignups((prev) => ({
      ...prev,
      [cleanEmail]: {
        name: data.name.trim(),
        email: cleanEmail,
        phone: cleanPhone,
        isMobileOnWhatsapp: Boolean(data.isMobileOnWhatsapp),
        whatsappNumber: resolvedWhatsapp,
        password: hashAccountPassword(data.password.trim()),
        state: data.state,
        district: data.district,
        city: data.city,
        pincode: data.pincode,
        addressLine: data.addressLine,
        otpCode: generatedOtp,
        expiresAt: now + 10 * 60 * 1000, // 10 minutes
        resendAvailableAt: now + 60 * 1000, // 60s cooldown
      },
    }));

    return {
      success: true,
      message: `Verification code sent to ${cleanEmail}.`,
      otpCode: generatedOtp,
      resendSeconds: 60,
    };
  };

  const resendCustomerSignupOtp = (
    email: string
  ): { success: boolean; message: string; otpCode?: string; resendSeconds?: number } => {
    const cleanEmail = email.trim().toLowerCase();
    const pending = pendingCustomerSignups[cleanEmail];

    if (!pending) {
      return {
        success: false,
        message: 'No pending signup session found for this email. Please re-enter your details.',
      };
    }

    const now = Date.now();
    if (now < pending.resendAvailableAt) {
      const remainingSecs = Math.ceil((pending.resendAvailableAt - now) / 1000);
      return {
        success: false,
        message: `Please wait ${remainingSecs} seconds before requesting a new code.`,
      };
    }

    const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();

    setPendingCustomerSignups((prev) => ({
      ...prev,
      [cleanEmail]: {
        ...pending,
        otpCode: generatedOtp,
        expiresAt: now + 10 * 60 * 1000,
        resendAvailableAt: now + 60 * 1000,
      },
    }));

    return {
      success: true,
      message: `A new 6-digit code has been sent to ${cleanEmail}.`,
      otpCode: generatedOtp,
      resendSeconds: 60,
    };
  };

  const verifyCustomerSignupOtp = (
    email: string,
    enteredOtp: string
  ): { success: boolean; message: string; user?: UserProfile } => {
    const cleanEmail = email.trim().toLowerCase();
    const pending = pendingCustomerSignups[cleanEmail];

    if (!pending) {
      return {
        success: false,
        message: 'Signup session expired or not found. Please start registration again.',
      };
    }

    if (Date.now() > pending.expiresAt) {
      return {
        success: false,
        message: 'Verification code has expired. Please request a new code.',
      };
    }

    const cleanOtp = enteredOtp.trim().replace(/\D/g, '');
    if (cleanOtp !== pending.otpCode) {
      return {
        success: false,
        message: 'Invalid verification code. Please check and try again.',
      };
    }

    // Complete registration
    const res = registerCustomer({
      name: pending.name,
      email: pending.email,
      phone: pending.phone,
      isMobileOnWhatsapp: pending.isMobileOnWhatsapp,
      whatsappNumber: pending.whatsappNumber,
      password: pending.password,
      state: pending.state,
      district: pending.district,
      city: pending.city,
      pincode: pending.pincode,
      addressLine: pending.addressLine,
    });

    if (res.success) {
      // Clear pending signup session
      setPendingCustomerSignups((prev) => {
        const next = { ...prev };
        delete next[cleanEmail];
        return next;
      });
    }

    return res;
  };

  const registerCustomer = (data: {
    name: string;
    email: string;
    phone: string;
    isMobileOnWhatsapp?: boolean;
    whatsappNumber?: string;
    password: string;
    state?: string;
    district?: string;
    city?: string;
    pincode?: string;
    addressLine?: string;
  }): { success: boolean; message: string; user?: UserProfile } => {
    const cleanEmail = data.email.trim().toLowerCase();
    const cleanPhone = data.phone.trim();

    const dup = findPlatformDuplicateIdentity({
      phones: [{ value: cleanPhone, label: 'mobile number' }],
      emails: [{ value: cleanEmail, label: 'email ID' }],
    });
    if (dup.duplicate) {
      return {
        success: false,
        message:
          dup.message ||
          'An account with this mobile number or email ID already exists on the platform.',
      };
    }

    const newAccId = `acc_cust_${Date.now()}`;
    const refCode = `JAVED-${data.name.replace(/[^a-zA-Z]/g, '').slice(0, 4).toUpperCase() || 'USER'}${Math.floor(100 + Math.random() * 900)}`;
    const resolvedWhatsapp = data.isMobileOnWhatsapp
      ? cleanPhone
      : data.whatsappNumber?.trim() || undefined;

    const newAccount: UserAccount = {
      id: newAccId,
      name: data.name.trim(),
      email: cleanEmail,
      phone: cleanPhone,
      isMobileOnWhatsapp: Boolean(data.isMobileOnWhatsapp),
      whatsappNumber: resolvedWhatsapp,
      password: hashAccountPassword(data.password.trim()),
      role: 'customer',
      referralCode: refCode,
      state: data.state,
      district: data.district,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
      isActive: true,
      createdBy: 'self_registration',
    };

    setAccounts((prev) => [newAccount, ...prev]);

    const newAddress: Address | undefined = data.addressLine || data.state || data.district
      ? {
          id: `addr-${Date.now()}`,
          fullName: data.name.trim(),
          phone: cleanPhone,
          addressLine: data.addressLine?.trim() || data.district?.trim() || 'Primary Address',
          area: data.district || data.city || 'Nalasopara East',
          city: data.city || data.district || 'Nalasopara',
          state: data.state || 'Maharashtra',
          pincode: data.pincode || '401209',
          isDefault: true,
        }
      : undefined;

    const profile: UserProfile = {
      id: newAccId,
      name: data.name.trim(),
      email: cleanEmail,
      phone: cleanPhone,
      isMobileOnWhatsapp: Boolean(data.isMobileOnWhatsapp),
      whatsappNumber: resolvedWhatsapp,
      role: 'customer',
      referralCode: refCode,
      savedAddresses: newAddress ? [newAddress] : [],
      rewardBalance: 150, // Welcome signup bonus
    };

    setCurrentUser(profile);
    setCurrentRoleState('customer');
    setIsAuthenticated(true);

    void registerDeviceLoginSession({
      userId: profile.id,
      userName: profile.name,
      userEmail: profile.email,
      userRole: 'customer',
      eventKind: 'register',
    });

    return {
      success: true,
      message: `Account registered successfully! Welcome to Javed Electronics, ${data.name}. 150 welcome bonus points credited.`,
      user: profile,
    };
  };

  const createStoreStaffAccount = (data: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role: Role;
    outletId?: string;
    outletName?: string;
    posCounterCode?: string;
    state?: string;
    district?: string;
    marketingPermissions?: MarketingPortalPermissions;
    staffDesignation?: 'growth_operator' | 'customer_executive' | 'campaign_manager';
    isActive?: boolean;
    department?: 'dispatch' | 'finance' | 'store' | 'catalogue' | 'marketing' | 'warehouse' | 'service';
    requireAdminApproval?: boolean;
  }): { success: boolean; message: string; pendingApproval?: boolean } => {
    const cleanEmail = data.email.trim().toLowerCase();
    const dup = findPlatformDuplicateIdentity({
      phones: [{ value: data.phone, label: 'mobile number' }],
      emails: [{ value: cleanEmail, label: 'email ID' }],
    });
    if (dup.duplicate) {
      return {
        success: false,
        message:
          dup.message ||
          'An account with this mobile number or email ID already exists on the platform.',
      };
    }

    const isPosUserRole = data.role === 'pos_user';
    if (isPosUserRole && !data.outletId) {
      return {
        success: false,
        message: 'Please select an assigned Store Outlet for this POS User account.',
      };
    }

    const targetOutlet = outlets.find((o) => o.id === data.outletId);
    const defaultMarketingPermissions: MarketingPortalPermissions = {
      mahaSaleSlotsAndDeals: true,
      saleAndFestiveCampaigns: true,
      promotionSaleAndJeAssured: true,
      homepageBuilder: true,
      seoAndMarketing: true,
      brandingAndTheme: true,
      cashbackAndCoupons: true,
      bulkDiscounts: true,
      chatbotAndExecutiveChat: true,
    };

    const isMarketingRole = data.role === 'marketing_manager' || data.role === 'marketing_staff';
    const isDispatchRole = data.role === 'dispatch_manager' || data.role === 'dispatch_staff';
    const isFinanceRole =
      data.role === 'finance_admin' || data.role === 'finance_manager' || data.role === 'finance_staff';

    // Mandatory Governance Rule: Only Super Admin can immediately activate a staff/manager account.
    // All staff/manager accounts requested by department managers or self-registered MUST await Super Admin approval.
    const isCreatorSuperAdmin =
      isAuthenticated && currentUser.role === 'super_admin' && !data.requireAdminApproval;
    const needsAdminApproval =
      data.role !== 'customer' && data.role !== 'super_admin' && !isCreatorSuperAdmin;
    const isEnabled = needsAdminApproval ? false : data.isActive !== false;

    const resolvedOutletName = isMarketingRole
      ? 'StudioOS Portal'
      : isDispatchRole
      ? data.outletName || targetOutlet?.name || 'Central Dispatch Control Hub'
      : isFinanceRole
      ? data.outletName || 'Central Finance & Treasury Desk'
      : data.outletName || targetOutlet?.name || 'Independent Seller';

    const resolvedDepartment =
      data.department ||
      (isDispatchRole
        ? 'dispatch'
        : isFinanceRole
        ? 'finance'
        : isMarketingRole
        ? 'marketing'
        : data.role === 'category_manager' || data.role === 'catalogue_manager' || data.role === 'catalogue_staff'
        ? 'catalogue'
        : 'store');

    const nowIso = new Date().toISOString();
    const newStaffAcc: UserAccount = {
      id: isPosUserRole
        ? `acc_pos_${Date.now()}`
        : isDispatchRole
        ? `acc_disp_${Date.now()}`
        : isFinanceRole
        ? `acc_fin_${Date.now()}`
        : `acc_staff_${Date.now()}`,
      name: data.name.trim(),
      email: cleanEmail,
      phone: data.phone.trim(),
      password: hashAccountPassword(data.password.trim()),
      role: data.role,
      department: resolvedDepartment,
      outletId: isMarketingRole || isFinanceRole ? undefined : data.outletId,
      outletName: resolvedOutletName,
      posCounterCode: isPosUserRole ? data.posCounterCode?.trim() || 'POS-01' : undefined,
      state: data.state,
      district: data.district,
      staffDesignation: isMarketingRole
        ? data.staffDesignation || (data.role === 'marketing_manager' ? 'campaign_manager' : 'growth_operator')
        : undefined,
      createdAt: nowIso,
      isActive: isEnabled,
      accountStatus: needsAdminApproval ? 'on_hold' : isEnabled ? 'active' : 'suspended',
      adminApprovalStatus: needsAdminApproval ? 'pending_admin_approval' : 'approved',
      approvedByAdminName: needsAdminApproval ? undefined : currentUser.name || 'Super Admin',
      approvedByAdminAt: needsAdminApproval ? undefined : nowIso,
      requestedByName: needsAdminApproval ? currentUser.name || 'Department Manager' : undefined,
      twoFactorEnabled: false,
      createdBy: currentUser.name || 'Super Admin',
      ...(isMarketingRole
        ? {
            marketingPermissions:
              data.role === 'marketing_manager'
                ? defaultMarketingPermissions
                : data.marketingPermissions || defaultMarketingPermissions,
          }
        : {}),
    };

    setAccounts((prev) => [newStaffAcc, ...prev]);

    if (needsAdminApproval) {
      return {
        success: true,
        pendingApproval: true,
        message: `Account request submitted for ${data.name} (${data.role
          .replace(/_/g, ' ')
          .toUpperCase()}). Login is locked until approved by Super Admin.`,
      };
    }

    return {
      success: true,
      pendingApproval: false,
      message: isPosUserRole
        ? `POS User account created & approved for ${data.name} (${targetOutlet?.name || data.outletName || 'Assigned Store'} • ${newStaffAcc.posCounterCode}).`
        : `${resolvedOutletName} credentials created & approved by Super Admin for ${data.name} (${
            data.staffDesignation === 'customer_executive'
              ? 'CUSTOMER EXECUTIVE'
              : data.role.replace(/_/g, ' ').toUpperCase()
          }).`,
    };
  };

  const approveStaffAccountByAdmin = (
    accountId: string,
    note?: string
  ): { success: boolean; message: string } => {
    if (!isAuthenticated || currentUser.role !== 'super_admin') {
      return {
        success: false,
        message: 'Forbidden: Only Super Admin can approve staff and manager accounts.',
      };
    }
    const target = accounts.find((a) => a.id === accountId);
    if (!target) {
      return { success: false, message: 'Account not found.' };
    }
    const nowIso = new Date().toISOString();
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === accountId
          ? {
              ...a,
              adminApprovalStatus: 'approved',
              approvedByAdminName: currentUser.name || 'Super Admin',
              approvedByAdminAt: nowIso,
              rejectedByAdminReason: undefined,
              isActive: true,
              accountStatus: 'active',
            }
          : a
      )
    );
    return {
      success: true,
      message: `Approved ${target.name} (${target.role.replace(/_/g, ' ').toUpperCase()}). Login & password are now active.${
        note ? ` Note: ${note}` : ''
      }`,
    };
  };

  const rejectStaffAccountByAdmin = (
    accountId: string,
    reason: string
  ): { success: boolean; message: string } => {
    if (!isAuthenticated || currentUser.role !== 'super_admin') {
      return {
        success: false,
        message: 'Forbidden: Only Super Admin can reject staff and manager accounts.',
      };
    }
    const target = accounts.find((a) => a.id === accountId);
    if (!target) {
      return { success: false, message: 'Account not found.' };
    }
    const cleanReason = reason.trim() || 'Rejected by Super Admin during onboarding verification.';
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === accountId
          ? {
              ...a,
              adminApprovalStatus: 'rejected',
              rejectedByAdminReason: cleanReason,
              isActive: false,
              accountStatus: 'suspended',
            }
          : a
      )
    );
    return {
      success: true,
      message: `Rejected account request for ${target.name}. Access remains blocked.`,
    };
  };

  const updateStoreStaffAccount = (id: string, updates: Partial<UserAccount>) => {
    const govPerm = checkPermission('users_governance', 'edit');
    const hrPerm = checkPermission('hr_staff', 'edit');
    if (!govPerm.allowed && !hrPerm.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'users_governance.update_account',
        module: 'users_governance',
        recordRef: id,
        status: 'denied',
        detail: govPerm.reason,
      });
      return { success: false, message: govPerm.reason };
    }

    const existingAcc = accounts.find((a) => a.id === id);
    if (updates.role === 'super_admin' && currentRbacSubject.role !== 'super_admin') {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'privilege_escalation_super_admin',
        module: 'rbac_security',
        recordRef: id,
        status: 'denied',
        detail: 'Blocked attempt to elevate account to super_admin by non-Super-Admin.',
      });
      return { success: false, message: 'Privilege Escalation Blocked: Only Super Admin can assign Super Admin role.' };
    }
    if (existingAcc?.role === 'super_admin' && (updates.isActive === false || (updates.role && updates.role !== 'super_admin'))) {
      const otherSuperAdmins = accounts.filter(
        (a) => a.id !== id && a.role === 'super_admin' && a.isActive !== false && a.accountStatus !== 'terminated'
      );
      if (otherSuperAdmins.length === 0) {
        return { success: false, message: 'Safety Lock: Cannot deactivate or demote the last active Super Admin.' };
      }
    }

    if (existingAcc && (updates.email !== undefined || updates.phone !== undefined)) {
      const prevPhone = normalizeMobileForCheck(existingAcc.phone);
      const prevEmail = normalizeEmailForCheck(existingAcc.email);
      const linkedRider = ridersList.find(
        (r) =>
          (prevPhone && normalizeMobileForCheck(r.phone) === prevPhone) ||
          (prevEmail && normalizeEmailForCheck(r.email) === prevEmail)
      );
      const linkedWms = wmsStaff.find(
        (s) => prevPhone && normalizeMobileForCheck(s.phone) === prevPhone
      );

      const dup = findPlatformDuplicateIdentity(
        {
          phones:
            updates.phone && normalizeMobileForCheck(updates.phone) !== prevPhone
              ? [{ value: updates.phone, label: 'mobile number' }]
              : [],
          emails:
            updates.email && normalizeEmailForCheck(updates.email) !== prevEmail
              ? [{ value: updates.email, label: 'email ID' }]
              : [],
        },
        {
          excludeAccountId: id,
          excludeRiderId: linkedRider?.id,
          excludeWmsStaffId: linkedWms?.id,
        }
      );

      if (dup.duplicate) {
        return {
          success: false,
          message:
            dup.message ||
            'An account with this mobile number or email ID already exists on the platform.',
        };
      }
    }

    setAccounts((prev) =>
      prev.map((acc) => (acc.id === id ? { ...acc, ...updates } : acc))
    );
    logRbacAudit({
      eventType: 'data_edit',
      action: 'users_governance.update_account',
      module: 'users_governance',
      recordRef: existingAcc ? `${existingAcc.name} (${id})` : id,
      status: 'success',
      detail: `Updated staff account ${existingAcc?.name || id}.`,
    });
    return { success: true, message: 'Account credentials updated successfully.' };
  };

  const deleteStoreStaffAccount = (id: string) => {
    const perm = checkPermission('users_governance', 'delete');
    if (!perm.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'users_governance.delete_account',
        module: 'users_governance',
        recordRef: id,
        status: 'denied',
        detail: perm.reason,
      });
      return { success: false, message: perm.reason };
    }
    const target = accounts.find((a) => a.id === id);
    if (target?.role === 'super_admin') {
      const remainingSuperAdmins = accounts.filter(
        (a) => a.id !== id && a.role === 'super_admin' && a.isActive !== false && a.accountStatus !== 'terminated'
      );
      if (remainingSuperAdmins.length === 0) {
        logRbacAudit({
          eventType: 'unauthorized_access',
          action: 'users_governance.delete_last_super_admin',
          module: 'rbac_security',
          recordRef: id,
          status: 'denied',
          detail: 'Blocked deletion of the last active Super Admin account.',
        });
        return { success: false, message: 'Safety Lock: Cannot remove the last active Super Admin account.' };
      }
    }
    setAccounts((prev) => prev.filter((acc) => acc.id !== id));
    logRbacAudit({
      eventType: 'data_delete',
      action: 'users_governance.delete_account',
      module: 'users_governance',
      recordRef: target ? `${target.name} (${id})` : id,
      status: 'success',
      detail: `Removed account ${target?.name || id} (${target?.role || 'unknown'}).`,
    });
    return { success: true, message: 'Account removed.' };
  };

  const toggleMarketingStaffAccess = (staffId: string, enabled: boolean) => {
    const canManage = currentRole === 'super_admin' || currentRole === 'marketing_manager';
    if (!canManage) {
      return {
        success: false,
        message: 'Only Super Admin or MahaSale & Marketing Head can enable or disable marketing staff access.',
      };
    }
    const target = accounts.find((a) => a.id === staffId);
    if (!target || target.role !== 'marketing_staff') {
      return { success: false, message: 'Marketing staff account not found.' };
    }
    setAccounts((prev) =>
      prev.map((acc) =>
        acc.id === staffId
          ? {
              ...acc,
              isActive: enabled,
              accountStatus: enabled ? 'active' : 'suspended',
              sanction: enabled
                ? undefined
                : {
                    id: `mkt_disable_${Date.now()}`,
                    status: 'suspended',
                    reason: 'Portal login disabled by MahaSale & Marketing Head.',
                    appliedAt: new Date().toISOString(),
                    appliedBy: currentUser.name || 'Marketing Head',
                    duration: 'permanent',
                  },
            }
          : acc
      )
    );
    return {
      success: true,
      message: enabled
        ? `Portal login access ENABLED for ${target.name}.`
        : `Portal login access DISABLED for ${target.name}.`,
    };
  };

  const updateMarketingStaffPermissions = (staffId: string, permissions: MarketingPortalPermissions) => {
    const canManage = currentRole === 'super_admin' || currentRole === 'marketing_manager';
    if (!canManage) {
      return {
        success: false,
        message: 'Only Super Admin or MahaSale & Marketing Head can update staff module access.',
      };
    }
    const target = accounts.find((a) => a.id === staffId);
    if (!target || target.role !== 'marketing_staff') {
      return { success: false, message: 'Marketing staff account not found.' };
    }
    setAccounts((prev) =>
      prev.map((acc) =>
        acc.id === staffId
          ? {
              ...acc,
              marketingPermissions: { ...permissions },
            }
          : acc
      )
    );
    return {
      success: true,
      message: `Module access permissions updated for ${target.name}.`,
    };
  };

  const applyAccountSanction = (
    accountId: string,
    payload: {
      status: AccountStatus;
      reason: string;
      duration: AccountSanctionDuration;
      expiresAt?: string;
      reVerificationRequirements?: string[];
      notes?: string;
      appliedBy?: string;
    }
  ) => {
    const perm = checkPermission('users_governance', 'manage');
    if (!perm.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'users_governance.apply_sanction',
        module: 'users_governance',
        recordRef: accountId,
        status: 'denied',
        detail: perm.reason,
      });
      return { success: false, message: perm.reason };
    }

    const target = accounts.find((a) => a.id === accountId);
    if (!target) {
      return { success: false, message: 'Account not found.' };
    }

    if (target.role === 'super_admin' && payload.status !== 'active') {
      const otherActiveSuperAdmins = accounts.filter(
        (a) => a.id !== accountId && a.role === 'super_admin' && a.isActive !== false && a.accountStatus !== 'terminated'
      );
      if (otherActiveSuperAdmins.length === 0 || payload.status === 'terminated') {
        return { success: false, message: 'Super Admin account cannot be terminated or last Super Admin locked.' };
      }
    }

    const nowIso = new Date().toISOString();
    const newSanction: AccountSanction = {
      id: `sanc-${Date.now()}`,
      status: payload.status,
      reason: payload.reason,
      appliedAt: nowIso,
      appliedBy: payload.appliedBy || `${currentUser.name} (${currentRole.replace('_', ' ')})`,
      duration: payload.duration,
      expiresAt: payload.expiresAt,
      reVerificationRequirements: payload.reVerificationRequirements,
      notes: payload.notes,
    };

    const isDeactivated = payload.status === 'suspended' || payload.status === 'terminated' || payload.status === 'on_hold';

    let updatedAccount: UserAccount | undefined;
    setAccounts((prev) =>
      prev.map((acc) => {
        if (acc.id !== accountId) return acc;
        updatedAccount = {
          ...acc,
          accountStatus: payload.status,
          isActive: !isDeactivated,
          sanction: newSanction,
          sanctionHistory: [newSanction, ...(acc.sanctionHistory || [])],
        };
        return updatedAccount;
      })
    );

    const actionWord =
      payload.status === 'suspended'
        ? 'Suspended'
        : payload.status === 'terminated'
        ? 'Terminated'
        : payload.status === 'on_hold'
        ? 'Placed On Hold'
        : payload.status === 're_verification'
        ? 'Marked for Re-Verification'
        : 'Updated';

    return {
      success: true,
      message: `Account "${target.name}" (${target.email}) has been ${actionWord}. Reason: "${payload.reason}"`,
      account: updatedAccount,
    };
  };

  const liftAccountSanction = (accountId: string, resolutionNote?: string) => {
    const target = accounts.find((a) => a.id === accountId);
    if (!target) {
      return { success: false, message: 'Account not found.' };
    }

    const nowIso = new Date().toISOString();
    let updatedAccount: UserAccount | undefined;
    setAccounts((prev) =>
      prev.map((acc) => {
        if (acc.id !== accountId) return acc;
        const previousSanction = acc.sanction;
        const resolvedHistory = previousSanction
          ? [
              {
                ...previousSanction,
                resolvedAt: nowIso,
                resolvedBy: `${currentUser.name} (${currentRole.replace('_', ' ')})`,
                resolutionNote: resolutionNote || 'Sanction lifted by administrator. Account restored to active standing.',
              },
              ...(acc.sanctionHistory || []).filter((s) => s.id !== previousSanction.id),
            ]
          : acc.sanctionHistory || [];

        updatedAccount = {
          ...acc,
          accountStatus: 'active',
          isActive: true,
          sanction: undefined,
          sanctionHistory: resolvedHistory,
        };
        return updatedAccount;
      })
    );

    return {
      success: true,
      message: `Sanctions lifted for ${target.name}. Account is now Active and in good standing.`,
      account: updatedAccount,
    };
  };

  const [sessionRevocationNotice, setSessionRevocationNotice] = useState<string | null>(null);
  const dismissSessionRevocationNotice = () => setSessionRevocationNotice(null);

  const logoutUser = () => {
    if (isAuthenticated) {
      logRbacAudit({
        eventType: 'auth_logout',
        action: 'auth.logout',
        module: 'auth',
        recordRef: currentRbacSubject.email,
        status: 'success',
        detail: `User "${currentRbacSubject.name}" (${currentRbacSubject.role}) signed out.`,
      });
      void recordDeviceLogout({ userId: currentUser.id });
    }
    // Clear all cached order/customer PII, opaque tokens, and active modals immediately
    clearSensitiveOrderCaches();
    setSelectedOrderForModal(null);
    setPostLoginRedirectTarget(null);
    setOrderSecurityNotice(null);
    if (activeModal && PROTECTED_ORDER_MODALS.has(activeModal)) {
      setActiveModal(null);
    }
    if (typeof window !== 'undefined') {
      if (window.location.pathname.startsWith('/orders') || window.location.pathname.startsWith('/track')) {
        sanitizeOrderUrlInBrowser('/');
      }
      void fetch('/api/domains/session/logout', {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
      }).catch(() => {
        // Ignore network errors during logout
      });
    }
    setIsAuthenticated(false);
    setIsOperationalView(false);
    setCurrentRoleState('customer');
    setCurrentUser(GUEST_USER_PROFILE);
  };

  // Throttled server device session heartbeat & revocation monitor (never runs on mouse move)
  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;

    const verifySession = async (force = false) => {
      const res = await checkOrRefreshDeviceSession(force);
      if (!active) return;
      if (res.checked && !res.valid) {
        setSessionRevocationNotice(
          res.revocationReason ||
            'Your session on this device was ended or expired. Please sign in again to continue.'
        );
        clearSensitiveOrderCaches();
        setSelectedOrderForModal(null);
        setPostLoginRedirectTarget(null);
        if (activeModal && PROTECTED_ORDER_MODALS.has(activeModal)) {
          setActiveModal(null);
        }
        setIsAuthenticated(false);
        setIsOperationalView(false);
        setCurrentRoleState('customer');
        setCurrentUser(GUEST_USER_PROFILE);
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void verifySession(false);
      }
    };

    const interval = window.setInterval(() => {
      void verifySession(false);
    }, 5 * 60 * 1000);

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [isAuthenticated]);

  // Delivery Pincode & Area Coverage Management
  const addDeliveryZone = (data: Omit<DeliveryPincodeZone, 'id' | 'createdAt' | 'updatedAt'>) => {
    const cleanPin = data.pincode.trim();
    if (!/^\d{6}$/.test(cleanPin)) {
      return { success: false, message: 'PIN code must be exactly 6 numeric digits (e.g. 226010).' };
    }
    if (!data.areaName.trim()) {
      return { success: false, message: 'Please specify coverage area or neighborhoods.' };
    }

    const nowIso = new Date().toISOString();
    const outletObj = outlets.find((o) => o.id === data.outletId);
    const resolvedOutletName = data.outletId === 'all' ? 'Any Store (Global Platform)' : outletObj?.name || 'Assigned Store';

    const newZone: DeliveryPincodeZone = {
      ...data,
      id: `zone-${Date.now()}`,
      pincode: cleanPin,
      areaName: data.areaName.trim(),
      city: data.city?.trim() || 'Nalasopara',
      state: data.state?.trim() || 'Maharashtra',
      outletName: resolvedOutletName,
      createdAt: nowIso,
      updatedAt: nowIso,
      updatedBy: currentUser.role === 'super_admin' ? 'Super Admin' : currentUser.name,
    };

    setDeliveryZones((prev) => [newZone, ...prev]);

    // Also sync to settings.serviceablePincodes
    if (!settings.serviceablePincodes.includes(cleanPin)) {
      setSettings((prev) => ({
        ...prev,
        serviceablePincodes: [...prev.serviceablePincodes, cleanPin],
      }));
    }

    return {
      success: true,
      message: `PIN Code ${cleanPin} (${newZone.areaName}) successfully added for ${resolvedOutletName}!`,
    };
  };

  const updateDeliveryZone = (
    idOrZone: string | DeliveryPincodeZone,
    updates?: Partial<DeliveryPincodeZone>
  ) => {
    const targetId = typeof idOrZone === 'string' ? idOrZone : idOrZone.id;
    const patch = typeof idOrZone === 'object' ? idOrZone : updates || {};

    const existing = deliveryZones.find((z) => z.id === targetId);
    if (!existing) {
      return { success: false, message: 'Delivery zone not found.' };
    }

    const merged: DeliveryPincodeZone = {
      ...existing,
      ...patch,
    };

    const cleanPin = merged.pincode.trim();
    if (!/^\d{6}$/.test(cleanPin)) {
      return { success: false, message: 'PIN code must be exactly 6 numeric digits.' };
    }
    if (!merged.areaName.trim()) {
      return { success: false, message: 'Please specify area or locality name.' };
    }

    const outletObj = outlets.find((o) => o.id === merged.outletId);
    const resolvedOutletName =
      merged.outletId === 'all'
        ? 'Any Store (Global Platform)'
        : outletObj?.name || merged.outletName || 'Assigned Store';

    const nowIso = new Date().toISOString();
    const zoneToSave: DeliveryPincodeZone = {
      ...merged,
      pincode: cleanPin,
      areaName: merged.areaName.trim(),
      outletName: resolvedOutletName,
      updatedAt: nowIso,
      updatedBy: currentUser.role === 'super_admin' ? 'Super Admin' : currentUser.name,
    };

    setDeliveryZones((prev) => prev.map((z) => (z.id === targetId ? zoneToSave : z)));

    return {
      success: true,
      message: `Delivery zone for PIN ${cleanPin} successfully updated.`,
    };
  };

  const deleteDeliveryZone = (zoneId: string) => {
    const target = deliveryZones.find((z) => z.id === zoneId);
    setDeliveryZones((prev) => prev.filter((z) => z.id !== zoneId));
    return {
      success: true,
      message: target ? `Removed PIN ${target.pincode} (${target.areaName}) from delivery coverage.` : 'Zone removed.',
    };
  };

  const toggleDeliveryZoneStatus = (zoneId: string) => {
    setDeliveryZones((prev) =>
      prev.map((z) =>
        z.id === zoneId
          ? { ...z, isActive: !z.isActive, updatedAt: new Date().toISOString() }
          : z
      )
    );
  };

  const getDeliveryZoneForPincode = (pincode: string, outletId?: string): DeliveryPincodeZone | undefined => {
    const clean = pincode.trim();
    if (!clean) return undefined;
    return deliveryZones.find((z) => {
      if (!z.isActive) return false;
      if (z.pincode !== clean) return false;
      if (!outletId || outletId === 'all') return true;
      return z.outletId === 'all' || z.outletId === outletId;
    });
  };

  const checkPincodeServiceable = (pincode: string, outletId?: string): boolean => {
    const clean = pincode.trim();
    if (!clean) return false;
    const zone = getDeliveryZoneForPincode(clean, outletId);
    if (zone && zone.isActive) return true;
    if (settings.serviceablePincodes.includes(clean)) return true;
    if (outlets.some((o) => o.serviceablePincodes?.includes(clean))) return true;
    // Allow Palghar / Vasai-Virar / Nalasopara / Mumbai MMR 401xxx & 400xxx pincodes when pinned on map
    if (/^40[01]\d{3}$/.test(clean)) return true;
    return false;
  };

  // Bulk Order Volume Discount Rules Management
  const addBulkDiscountRule = (
    ruleData: Omit<BulkDiscountRule, 'id' | 'createdAt' | 'updatedAt' | 'timesApplied' | 'totalSavingsGranted'>
  ) => {
    if (!ruleData.name.trim()) {
      return { success: false, message: 'Please enter a valid rule title.' };
    }
    if (ruleData.minQuantity <= 0 && (!ruleData.minOrderValue || ruleData.minOrderValue <= 0)) {
      return { success: false, message: 'Please specify minimum units (>=1) or a minimum cart amount.' };
    }
    if (ruleData.discountValue <= 0 && (!ruleData.tiers || ruleData.tiers.length === 0)) {
      return { success: false, message: 'Please specify a discount percentage or fixed discount amount.' };
    }

    const nowIso = new Date().toISOString();
    const newRule: BulkDiscountRule = {
      ...ruleData,
      id: `bulk_rule_${Date.now()}`,
      timesApplied: 0,
      totalSavingsGranted: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setBulkDiscountRules((prev) => [newRule, ...prev]);
    return { success: true, message: `Bulk discount rule "${newRule.name}" created successfully!` };
  };

  const updateBulkDiscountRule = (rule: BulkDiscountRule) => {
    const nowIso = new Date().toISOString();
    setBulkDiscountRules((prev) =>
      prev.map((r) => (r.id === rule.id ? { ...rule, updatedAt: nowIso } : r))
    );
    return { success: true, message: `Rule "${rule.name}" updated successfully.` };
  };

  const deleteBulkDiscountRule = (id: string) => {
    setBulkDiscountRules((prev) => prev.filter((r) => r.id !== id));
    return { success: true, message: 'Bulk discount rule removed.' };
  };

  const toggleBulkDiscountRuleStatus = (id: string) => {
    setBulkDiscountRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, isActive: !r.isActive, updatedAt: new Date().toISOString() } : r))
    );
  };

  const resetBulkDiscountRules = () => {
    setBulkDiscountRules(INITIAL_BULK_DISCOUNT_RULES);
  };

  // QR Modal Helper
  const openQrModal = async (data: { title: string; qrValue: string; subtitle?: string }) => {
    try {
      const qrImage = await generateQrDataUrl(data.qrValue, { width: 320 });
      setQrModalData({
        ...data,
        qrImage,
      });
      setActiveModal('quick_qr');
    } catch (e) {
      console.error(e);
    }
  };

  const closeQrModal = () => {
    setQrModalData(null);
    if (activeModal === 'quick_qr') setActiveModal(null);
  };

  const openPolicyModal = (policyType: string) => {
    setSelectedPolicyType(policyType);
    setActiveModal('policy');
  };

  // Multi-Outlet Management Methods
  const activeOutlet = useMemo(() => {
    return outlets.find((o) => o.id === activeOutletId) || outlets[0];
  }, [outlets, activeOutletId]);

  const locationServiceability = useMemo<LocationServiceabilityResult>(() => {
    return evaluateOutletsForLocation(customerLocation, outlets);
  }, [customerLocation, outlets]);

  const setCustomerLocation = useCallback(
    (loc: CustomerSelectedLocation | null) => {
      setCustomerLocationState(loc);
      try {
        if (loc) {
          localStorage.setItem(`${STORAGE_KEY_PREFIX}customer_location`, JSON.stringify(loc));
        } else {
          localStorage.removeItem(`${STORAGE_KEY_PREFIX}customer_location`);
        }
      } catch {
        // Ignore storage quota errors
      }
      if (loc) {
        const res = evaluateOutletsForLocation(loc, outlets);
        if (res.isServiceable && res.nearestOutlet) {
          const isCurrentValid = res.serviceableOutletIds.includes(activeOutletId);
          if (!isCurrentValid) {
            setActiveOutletId(res.nearestOutlet.id);
            try {
              localStorage.setItem(`${STORAGE_KEY_PREFIX}activeOutletId`, res.nearestOutlet.id);
            } catch {
              // Ignore
            }
          }
        }
      }
    },
    [outlets, activeOutletId]
  );

  const saveFavoriteLocation = useCallback(
    (input: Omit<SavedFavoriteLocation, 'id' | 'createdAt'>): SavedFavoriteLocation => {
      const lat = Number(input.lat.toFixed(6));
      const lng = Number(input.lng.toFixed(6));
      const entry: SavedFavoriteLocation = {
        ...input,
        id: `favloc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        lat,
        lng,
        createdAt: new Date().toISOString(),
      };
      setSavedLocations((prev) => {
        // Deduplicate by matching coordinates (~15m) or placeId
        const filtered = prev.filter((item) => {
          if (entry.placeId && item.placeId && item.placeId === entry.placeId) return false;
          const sameCoords =
            Math.abs(item.lat - lat) < 0.00015 && Math.abs(item.lng - lng) < 0.00015;
          return !sameCoords;
        });
        const next = [entry, ...filtered].slice(0, 20);
        try {
          localStorage.setItem(`${STORAGE_KEY_PREFIX}saved_locations`, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
      return entry;
    },
    []
  );

  const removeFavoriteLocation = useCallback((id: string) => {
    setSavedLocations((prev) => {
      const next = prev.filter((item) => item.id !== id);
      try {
        localStorage.setItem(`${STORAGE_KEY_PREFIX}saved_locations`, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const createOutlet = (outletData: Omit<Outlet, 'id' | 'createdAt'>) => {
    const dup = findPlatformDuplicateIdentity({
      phones: [
        { value: outletData.ownerPhone, label: 'owner mobile number' },
        { value: outletData.managerPhone, label: 'manager mobile number' },
      ],
      emails: [{ value: outletData.ownerEmail, label: 'owner email ID' }],
      documents: [
        { value: outletData.gstin, label: 'GSTIN' },
        { value: outletData.pan, label: 'PAN Number' },
        { value: outletData.fssaiNumber, label: 'FSSAI License Number' },
        { value: outletData.drugLicenseNumber, label: 'Drug License Number' },
      ],
    });
    if (dup.duplicate) {
      return {
        success: false,
        message:
          dup.message ||
          'This mobile number, email ID, or document ID is already registered with another account.',
      };
    }

    const sType = outletData.storeType || 'grocery';
    const acceptance = outletData.orderAcceptanceConfig || getDefaultOrderAcceptanceConfig(sType);
    const newOutlet: Outlet = {
      ...outletData,
      storeType: sType,
      orderAcceptanceConfig: acceptance,
      deliveryTimePromise: outletData.deliveryTimePromise || acceptance.deliveryTimePromise,
      id: `out_${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setOutlets((prev) => [newOutlet, ...prev]);
    return {
      success: true,
      message: `Store "${newOutlet.name}" created successfully.`,
      outlet: newOutlet,
    };
  };

  const updateOutlet = (updated: Outlet) => {
    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';
    const existing = outlets.find((o) => o.id === updated.id);

    if (
      !canActorManageOutlet({
        role: currentRole,
        userRole: currentUser?.role,
        userStoreId: currentUser?.storeId,
        targetOutletId: updated.id,
      })
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'high',
        summary: `Cross-store outlet edit blocked (${updated.name})`,
        detail: `Role "${currentRole}" attempted to edit Store "${updated.name}" (${updated.id}) outside assigned outlet scope.`,
      });
      return {
        success: false,
        message: 'Unauthorized: You can only update your own assigned store profile.',
      };
    }

    // Prevent sellers/stores from tampering with commercial contract, commission %, KYC or suspension status
    if (!isSuperAdminActor && existing) {
      const tamperedFields: string[] = [];
      if (updated.commissionRate !== existing.commissionRate) tamperedFields.push('commissionRate');
      if (updated.status !== existing.status) tamperedFields.push('status');
      if (updated.ownershipModel !== existing.ownershipModel) tamperedFields.push('ownershipModel');
      if (updated.weeklyPayoutDay !== existing.weeklyPayoutDay) tamperedFields.push('weeklyPayoutDay');
      if (updated.gstin !== existing.gstin) tamperedFields.push('gstin');
      if ((updated.pan || '') !== (existing.pan || '')) tamperedFields.push('pan');
      if (updated.storeType !== existing.storeType) tamperedFields.push('storeType');

      if (tamperedFields.length > 0) {
        recordFraudIncident({
          type: 'seller_commission_tamper_blocked',
          severity: 'high',
          summary: `Protected store contract tamper blocked (${existing.name})`,
          detail: `Non-Super-Admin attempted to alter locked fields (${tamperedFields.join(', ')}) on outlet "${existing.name}".`,
        });
        return {
          success: false,
          message: `Blocked: Store commission rate, status, ownership model, payout cycle, and KYC tax IDs (${tamperedFields.join(', ')}) can only be modified by Super Admin.`,
        };
      }
    }

    const dup = findPlatformDuplicateIdentity(
      {
        phones: [
          { value: updated.ownerPhone, label: 'owner mobile number' },
          { value: updated.managerPhone, label: 'manager mobile number' },
        ],
        emails: [{ value: updated.ownerEmail, label: 'owner email ID' }],
        documents: [
          { value: updated.gstin, label: 'GSTIN' },
          { value: updated.pan, label: 'PAN Number' },
          { value: updated.fssaiNumber, label: 'FSSAI License Number' },
          { value: updated.drugLicenseNumber, label: 'Drug License Number' },
        ],
      },
      { excludeOutletId: updated.id }
    );
    if (dup.duplicate) {
      return {
        success: false,
        message:
          dup.message ||
          'This mobile number, email ID, or document ID is already registered with another account.',
      };
    }

    setOutlets((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
    return { success: true, message: `Store "${updated.name}" updated successfully.` };
  };

  const updateOutletMinHomeDeliveryOrderValue = (outletId: string, minOrderValue: number) => {
    if (
      !canActorManageOutlet({
        role: currentRole,
        userRole: currentUser?.role,
        userStoreId: currentUser?.storeId,
        targetOutletId: outletId,
      })
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'medium',
        summary: `Cross-store MOV edit blocked (${outletId})`,
        detail: `Role "${currentRole}" attempted to modify minimum delivery order value of another outlet (${outletId}).`,
      });
      return {
        success: false,
        message: 'Unauthorized: You can only update Minimum Order Value for your own store.',
      };
    }
    const safeVal = Math.max(0, Math.round(Number(minOrderValue) || 0));
    setOutlets((prev) =>
      prev.map((o) =>
        o.id === outletId ? { ...o, minHomeDeliveryOrderValue: safeVal } : o
      )
    );
    return {
      success: true,
      message:
        safeVal > 0
          ? `Minimum Home Delivery Order Value updated to ₹${safeVal.toLocaleString('en-IN')}.`
          : 'Minimum Home Delivery Order Value removed (₹0).',
    };
  };

  const getStoreOpenOrdersAndPendingPayments = (outletId: string) => {
    const storeOrders = orders.filter(
      (o) => (o.outletId || o.dispatchDetails?.outletId || 'out_hazratganj') === outletId
    );
    const openOrders = storeOrders.filter(
      (o) => !['delivered', 'cancelled', 'returned'].includes(o.orderStatus)
    );
    const unpaidOrders = storeOrders.filter(
      (o) =>
        o.orderStatus !== 'cancelled' &&
        o.paymentStatus !== 'verified_paid' &&
        o.paymentStatus !== 'refunded'
    );
    const pendingStorePayouts = payoutItems.filter(
      (p) => (p.outletId || 'out_hazratganj') === outletId && p.status !== 'paid'
    );
    const pendingRiderCash = riderRemittances.filter(
      (r) => r.outletId === outletId && r.status === 'pending_approval'
    );
    return {
      openOrdersCount: openOrders.length,
      pendingPaymentsCount:
        unpaidOrders.length + pendingStorePayouts.length + pendingRiderCash.length,
    };
  };

  const closeAllStoreOrdersAndPayments = (outletId: string) => {
    if (currentRole !== 'super_admin' || currentUser?.role !== 'super_admin') {
      return {
        success: false,
        message: 'Only Super Admin inside the Admin Portal can close all orders & payments.',
        closedOrdersCount: 0,
        settledPaymentsCount: 0,
      };
    }
    const targetStore = outlets.find((o) => o.id === outletId);
    const nowIso = new Date().toISOString();
    const { openOrdersCount, pendingPaymentsCount } = getStoreOpenOrdersAndPendingPayments(outletId);

    setOrders((prev) =>
      prev.map((o) => {
        const orderStoreId = o.outletId || o.dispatchDetails?.outletId || 'out_hazratganj';
        if (orderStoreId !== outletId) return o;
        const isClosedStatus = ['delivered', 'cancelled', 'returned'].includes(o.orderStatus);
        const isPaymentClosed =
          o.orderStatus === 'cancelled' ||
          o.paymentStatus === 'verified_paid' ||
          o.paymentStatus === 'refunded';
        if (isClosedStatus && isPaymentClosed) return o;

        return {
          ...o,
          orderStatus: isClosedStatus ? o.orderStatus : 'delivered',
          paymentStatus: isPaymentClosed ? o.paymentStatus : 'verified_paid',
          statusHistory: [
            ...o.statusHistory,
            {
              status: isClosedStatus ? o.orderStatus : 'delivered',
              timestamp: nowIso,
              note: 'Order & payment closed by Super Admin for Store Lifecycle Settlement.',
              updatedBy: currentUser.name || 'Super Admin',
            },
          ],
        };
      })
    );

    setPayoutItems((prev) =>
      prev.map((p) => {
        const pStoreId = p.outletId || 'out_hazratganj';
        if (pStoreId !== outletId || p.status === 'paid') return p;
        return {
          ...p,
          status: 'paid',
          paidAt: nowIso.split('T')[0],
          utrReference: `UTR-CLOSE-${Date.now().toString().slice(-6)}`,
        };
      })
    );

    setRiderRemittances((prev) =>
      prev.map((r) => {
        if (r.outletId !== outletId || r.status !== 'pending_approval') return r;
        return {
          ...r,
          status: 'approved',
          reviewedBy: currentUser.name || 'Super Admin',
          reviewedAt: nowIso,
        };
      })
    );

    return {
      success: true,
      message: `Closed ${openOrdersCount} open order(s) and settled ${pendingPaymentsCount} pending payment(s) for "${targetStore?.name || outletId}". You can now suspend, inactivate, or delete this store.`,
      closedOrdersCount: openOrdersCount,
      settledPaymentsCount: pendingPaymentsCount,
    };
  };

  const deleteOutlet = (id: string) => {
    if (currentRole !== 'super_admin' || currentUser?.role !== 'super_admin') {
      return {
        success: false,
        message: 'Only Super Admin inside the Admin Portal can delete stores.',
      };
    }
    const target = outlets.find((o) => o.id === id);
    if (!target) {
      return { success: false, message: 'Store not found.' };
    }
    if (outlets.length <= 1) {
      return {
        success: false,
        message: 'Cannot delete the last remaining active store on the platform.',
      };
    }

    const { openOrdersCount, pendingPaymentsCount } = getStoreOpenOrdersAndPendingPayments(id);
    if (openOrdersCount > 0 || pendingPaymentsCount > 0) {
      return {
        success: false,
        message: `Cannot delete "${target.name}" while it has ${openOrdersCount} open order(s) and ${pendingPaymentsCount} pending payment(s). Please close all orders and payments first.`,
        openOrdersCount,
        pendingPaymentsCount,
      };
    }

    const remaining = outlets.filter((o) => o.id !== id);
    setOutlets(remaining);
    setWmsWarehouses((prev) => prev.filter((w) => w.outletId !== id));
    if (activeOutletId === id && remaining.length > 0) {
      setActiveOutletId(remaining[0].id);
    }

    return {
      success: true,
      message: `Store "${target.name}" has been permanently deleted after verifying all orders and payments are closed.`,
      openOrdersCount: 0,
      pendingPaymentsCount: 0,
    };
  };

  const toggleOutletStatus = (id: string, newStatus?: OutletStatus) => {
    if (currentRole !== 'super_admin' || currentUser?.role !== 'super_admin') {
      return {
        success: false,
        message: 'Only Super Admin inside the Admin Portal can activate, inactivate, or suspend stores.',
      };
    }
    const target = outlets.find((o) => o.id === id);
    if (!target) {
      return { success: false, message: 'Store not found.' };
    }
    const targetStatus: OutletStatus =
      newStatus || (target.status === 'active' ? 'inactive' : 'active');

    if (targetStatus === 'inactive' || targetStatus === 'suspended') {
      const { openOrdersCount, pendingPaymentsCount } = getStoreOpenOrdersAndPendingPayments(id);
      if (openOrdersCount > 0 || pendingPaymentsCount > 0) {
        const actionWord = targetStatus === 'suspended' ? 'suspend' : 'mark inactive';
        return {
          success: false,
          message: `Cannot ${actionWord} "${target.name}" while it has ${openOrdersCount} open order(s) and ${pendingPaymentsCount} pending payment(s). Please close all orders and payments first.`,
          openOrdersCount,
          pendingPaymentsCount,
        };
      }
    }

    setOutlets((prev) =>
      prev.map((o) => {
        if (o.id !== id) return o;
        return {
          ...o,
          status: targetStatus,
          updatedAt: new Date().toISOString(),
        };
      })
    );

    const statusLabel =
      targetStatus === 'active'
        ? 'ACTIVE'
        : targetStatus === 'suspended'
        ? 'SUSPENDED'
        : targetStatus === 'inactive'
        ? 'INACTIVE'
        : targetStatus.toUpperCase();

    return {
      success: true,
      message: `Store "${target.name}" status updated to ${statusLabel}.`,
      openOrdersCount: 0,
      pendingPaymentsCount: 0,
    };
  };

  const updateOutletOrderAcceptanceConfig = (id: string, config: StoreOrderAcceptanceConfig) => {
    setOutlets((prev) =>
      prev.map((o) => {
        if (o.id !== id) return o;
        return {
          ...o,
          deliveryTimePromise: config.deliveryTimePromise || o.deliveryTimePromise,
          orderAcceptanceConfig: config,
          updatedAt: new Date().toISOString(),
        };
      })
    );
  };

  const updateOwnershipModel = (updated: OutletOwnershipRules) => {
    setOwnershipModels((prev) => prev.map((m) => (m.modelType === updated.modelType ? updated : m)));
  };

  const createBusinessCategory = (cat: Omit<BusinessCategory, 'id' | 'itemCount'>) => {
    const newCat: BusinessCategory = {
      ...cat,
      id: `cat_${Date.now()}`,
      itemCount: 0,
    };
    setBusinessCategories((prev) => [newCat, ...prev]);

    const slugId = (cat.slug || cat.name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (slugId) {
      setCategories((prev) => {
        if (prev.some((c) => c.id === slugId || c.name.toLowerCase() === cat.name.trim().toLowerCase())) {
          return prev;
        }
        return [
          ...prev,
          {
            id: slugId,
            name: cat.name.trim(),
            iconName: cat.iconName || 'Package',
            description: cat.description || `${cat.name.trim()} products and accessories`,
            itemCount: 0,
          },
        ];
      });
    }
    pushStoreNotification({
      type: 'new_category',
      title: `New Category Uploaded: ${cat.name.trim()}`,
      message: cat.description || `Explore our newly launched ${cat.name.trim()} collection now!`,
      categoryId: slugId || undefined,
      actionLabel: 'Explore Category',
    });
  };

  const addCategory = (data: {
    name: string;
    description?: string;
    iconName?: string;
    imageUrl?: string;
    defaultGstRate?: number;
    commissionStructure?: CategoryCommissionStructure;
    subCategories?: SubCategoryItem[];
  }): { success: boolean; message: string; category?: CategoryItem } => {
    const cleanName = data.name.trim();
    if (!cleanName) {
      return { success: false, message: 'Please enter a valid category name.' };
    }

    const slugId = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || `cat_${Date.now()}`;

    const existing = categories.find(
      (c) => c.id === slugId || c.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (existing) {
      return {
        success: true,
        message: `Category "${existing.name}" already exists.`,
        category: existing,
      };
    }

    const lowerName = cleanName.toLowerCase();
    let determinedIcon = data.iconName;
    if (!determinedIcon) {
      if (/cloth|shirt|pant|apparel|wear|jean|trouser|kurti|kurta|suit|dress|fashion/i.test(lowerName)) {
        determinedIcon = 'Shirt';
      } else if (/cosmetic|beauty|makeup|serum|skincare|lipstick|lotion|cream|perfume/i.test(lowerName)) {
        determinedIcon = 'Sparkles';
      } else if (/men|man|gent/i.test(lowerName)) {
        determinedIcon = 'UserCheck';
      } else if (/women|woman|lady|ladies|saree/i.test(lowerName)) {
        determinedIcon = 'Heart';
      } else if (/kid|child|baby|infant|boy|girl|toy/i.test(lowerName)) {
        determinedIcon = 'Smile';
      } else if (/shoe|footwear|sandal|sneaker/i.test(lowerName)) {
        determinedIcon = 'ShoppingBag';
      } else if (/phone|mobile|cell/i.test(lowerName)) {
        determinedIcon = 'Smartphone';
      } else if (/audio|headphone|earbud|speaker/i.test(lowerName)) {
        determinedIcon = 'Headphones';
      } else if (/watch/i.test(lowerName)) {
        determinedIcon = 'Watch';
      } else if (/food|kitchen|grocery|cafe|snack/i.test(lowerName)) {
        determinedIcon = 'ShoppingBag';
      } else {
        determinedIcon = 'Layers';
      }
    }

    const defaultGst =
      data.commissionStructure?.gstRate ??
      data.defaultGstRate ??
      (/cloth|apparel|wear|shirt|kurta|saree|garment/i.test(lowerName) ? 5 : 18);

    const commStruct: CategoryCommissionStructure = data.commissionStructure || {
      type: 'percentage',
      commissionPercent: 8.0,
      fixedFee: 15,
      gstRate: defaultGst,
    };

    const newCategoryItem: CategoryItem = {
      id: slugId,
      name: cleanName,
      iconName: determinedIcon,
      imageUrl: data.imageUrl?.trim() || undefined,
      description: data.description?.trim() || `${cleanName} catalog and products`,
      itemCount: 0,
      commissionStructure: commStruct,
      subCategories: (data.subCategories || []).map((sc) => ({
        ...sc,
        parentCategoryId: slugId,
      })),
    };

    setCategories((prev) => [...prev, newCategoryItem]);

    // Also keep businessCategories in sync
    const code = `CAT-${cleanName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'NEW'}-${Math.floor(10 + Math.random() * 90)}`;
    const newBusCat: BusinessCategory = {
      id: `cat_${Date.now()}`,
      name: cleanName,
      code,
      slug: slugId.replace(/_/g, '-'),
      iconName: determinedIcon || 'Package',
      description: newCategoryItem.description,
      customAttributes: [
        { id: 'attr_1', name: 'Brand Warranty Period', type: 'select', required: true, options: ['6 Months', '1 Year', '2 Years'] },
      ],
      requiresBatchNumber: false,
      requiresExpiryDate: false,
      requiresPrescription: false,
      requiresEanBarcode: true,
      defaultGstRate: commStruct.gstRate,
      returnWindowDays: 7,
      defaultCommissionPercent: commStruct.commissionPercent,
      approvalStatus: 'published',
      proposedBy: currentUser.name || 'Admin',
      approvedBy: 'Super Admin',
      isActive: true,
      itemCount: 0,
    };
    setBusinessCategories((prev) => [newBusCat, ...prev]);

    pushStoreNotification({
      type: 'new_category',
      title: `New Category Uploaded: ${cleanName}`,
      message: newCategoryItem.description || `Browse newly added ${cleanName} products.`,
      categoryId: slugId,
      actionLabel: 'Browse Category',
    });

    return {
      success: true,
      message: `Category "${cleanName}" created successfully!`,
      category: newCategoryItem,
    };
  };

  const updateCategory = (
    categoryId: ProductCategory,
    updates: Partial<CategoryItem>
  ): { success: boolean; message: string } => {
    const canEditCategory = ['super_admin', 'catalogue_manager', 'category_manager'].includes(currentRole);
    if (!canEditCategory) {
      recordFraudIncident({
        type: 'seller_commission_tamper_blocked',
        severity: 'high',
        summary: `Unauthorized category/commission edit blocked (${categoryId})`,
        detail: `Role "${currentRole}" attempted to modify category "${categoryId}" settings or commission structure.`,
      });
      return {
        success: false,
        message: 'Unauthorized: Only Super Admin or Catalogue Manager can update categories and commission slabs.',
      };
    }
    setCategories((prev) =>
      prev.map((c) => {
        if (c.id !== categoryId) return c;
        return {
          ...c,
          ...updates,
          id: c.id,
        };
      })
    );
    if (updates.name || updates.commissionStructure || updates.description || updates.iconName) {
      setBusinessCategories((prev) =>
        prev.map((bc) => {
          const bcSlug = bc.slug.replace(/-/g, '_');
          if (bcSlug === categoryId || bc.name.toLowerCase() === updates.name?.toLowerCase()) {
            return {
              ...bc,
              name: updates.name || bc.name,
              description: updates.description || bc.description,
              iconName: updates.iconName || bc.iconName,
              defaultCommissionPercent:
                updates.commissionStructure?.commissionPercent ?? bc.defaultCommissionPercent,
              defaultGstRate: updates.commissionStructure?.gstRate ?? bc.defaultGstRate,
            };
          }
          return bc;
        })
      );
    }
    return { success: true, message: 'Category updated successfully.' };
  };

  const deleteCategory = (categoryId: ProductCategory): { success: boolean; message: string } => {
    const canDelete = ['super_admin', 'category_manager', 'catalogue_manager'].includes(currentRole);
    if (!canDelete) {
      return {
        success: false,
        message: 'Only Super Admin or Catalogue Manager can delete categories.',
      };
    }
    const target = categories.find((c) => c.id === categoryId);
    setCategories((prev) => prev.filter((c) => c.id !== categoryId));
    if (selectedCategory === categoryId) {
      setSelectedCategory('all');
    }
    if (fullScreenCategory === categoryId) {
      setFullScreenCategory(null);
    }
    return {
      success: true,
      message: target ? `Category "${target.name}" permanently deleted.` : 'Category deleted.',
    };
  };

  const addSubCategory = (
    parentCategoryId: ProductCategory,
    subCat: {
      name: string;
      description?: string;
      imageUrl?: string;
      iconName?: string;
      commissionPercent?: number;
    }
  ): { success: boolean; message: string; subCategory?: SubCategoryItem } => {
    const cleanName = subCat.name.trim();
    if (!cleanName) {
      return { success: false, message: 'Please enter a subcategory name.' };
    }
    const subId = `${parentCategoryId}_${cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')}`;

    const newSub: SubCategoryItem = {
      id: subId,
      name: cleanName,
      parentCategoryId,
      description: subCat.description?.trim(),
      imageUrl: subCat.imageUrl?.trim() || undefined,
      iconName: subCat.iconName || 'Tag',
      commissionPercent: subCat.commissionPercent,
      itemCount: 0,
    };

    setCategories((prev) =>
      prev.map((c) => {
        if (c.id !== parentCategoryId) return c;
        const existingSubs = c.subCategories || [];
        if (existingSubs.some((s) => s.id === subId || s.name.toLowerCase() === cleanName.toLowerCase())) {
          return c;
        }
        return {
          ...c,
          subCategories: [...existingSubs, newSub],
        };
      })
    );

    pushStoreNotification({
      type: 'new_category',
      title: `New Sub-Category Added: ${cleanName}`,
      message: `Explore newly added "${cleanName}" items in our storefront catalogue.`,
      categoryId: parentCategoryId,
      actionLabel: 'View Category',
    });

    return {
      success: true,
      message: `Subcategory "${cleanName}" linked successfully!`,
      subCategory: newSub,
    };
  };

  const updateSubCategory = (
    parentCategoryId: ProductCategory,
    subCatId: string,
    updates: Partial<SubCategoryItem>
  ): { success: boolean; message: string } => {
    setCategories((prev) =>
      prev.map((c) => {
        if (c.id !== parentCategoryId) return c;
        return {
          ...c,
          subCategories: (c.subCategories || []).map((s) =>
            s.id === subCatId ? { ...s, ...updates, id: s.id, parentCategoryId } : s
          ),
        };
      })
    );
    return { success: true, message: 'Subcategory updated.' };
  };

  const deleteSubCategory = (
    parentCategoryId: ProductCategory,
    subCatId: string
  ): { success: boolean; message: string } => {
    setCategories((prev) =>
      prev.map((c) => {
        if (c.id !== parentCategoryId) return c;
        return {
          ...c,
          subCategories: (c.subCategories || []).filter((s) => s.id !== subCatId),
        };
      })
    );
    if (selectedSubCategory === subCatId) {
      setSelectedSubCategory('all');
    }
    return { success: true, message: 'Subcategory removed.' };
  };

  const updateCategoryApprovalStatus = (id: string, status: CategoryApprovalStatus, note?: string) => {
    setBusinessCategories((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              approvalStatus: status,
              approvalNote: note || c.approvalNote,
              approvedBy: status === 'approved' || status === 'published' ? 'Super Admin' : c.approvedBy,
            }
          : c
      )
    );
  };

  const createPayoutItem = (item: Omit<PayoutItem, 'id' | 'createdAt'>) => {
    const newItem: PayoutItem = {
      ...item,
      id: `pay_${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setPayoutItems((prev) => [newItem, ...prev]);
  };

  const addLedgerEntry = (entry: Omit<FinancialLedgerEntry, 'id' | 'entryDate'>) => {
    const newEntry: FinancialLedgerEntry = {
      ...entry,
      id: `led_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      entryDate: new Date().toISOString(),
    };
    setFinancialLedger((prev) => [newEntry, ...prev]);
  };

  const updateStoreChargeSettings = (updates: Partial<StoreChargeSettings>) => {
    if (currentRole !== 'super_admin' || currentUser?.role !== 'super_admin') {
      recordFraudIncident({
        type: 'seller_commission_tamper_blocked',
        severity: 'high',
        summary: 'Unauthorized platform commission/charge settings edit blocked',
        detail: `Role "${currentRole}" attempted to alter global StoreChargeSettings (commission/holding days/RTO charges).`,
      });
      return;
    }
    setStoreChargeSettings((prev) => ({
      ...prev,
      ...updates,
      updatedAt: new Date(getTrustedNowMs()).toISOString(),
      updatedBy: currentUser?.name || 'Super Admin',
    }));
  };

  const raiseStorePayoutRequest = (payload: {
    outletId: string;
    orderIds: string[];
    rtoOrderIds?: string[];
    requestedBy?: string;
    payoutCycleLabel?: string;
  }) => {
    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';
    if (
      !canActorManageOutlet({
        role: currentRole,
        userRole: currentUser?.role,
        userStoreId: currentUser?.storeId,
        targetOutletId: payload.outletId,
      })
    ) {
      recordFraudIncident({
        type: 'seller_payout_fraud_blocked',
        severity: 'high',
        summary: `Cross-store payout request blocked (${payload.outletId})`,
        detail: `Role "${currentRole}" (store ${currentUser?.storeId || 'unassigned'}) attempted to request settlement for outlet "${payload.outletId}".`,
      });
      return {
        success: false,
        message: 'Unauthorized: You can only raise payout requests for your own assigned store.',
      };
    }

    const outlet = outlets.find((o) => o.id === payload.outletId);
    if (!outlet) {
      return { success: false, message: 'Selected store outlet was not found.' };
    }
    if (!isSuperAdminActor && outlet.status === 'suspended') {
      recordFraudIncident({
        type: 'seller_payout_fraud_blocked',
        severity: 'high',
        summary: `Suspended store payout request blocked (${outlet.name})`,
        detail: `Suspended outlet "${outlet.name}" attempted to withdraw escrow payouts.`,
      });
      return {
        success: false,
        message: `Payout requests are frozen while "${outlet.name}" is SUSPENDED. Contact Super Admin for compliance clearance.`,
      };
    }
    if (!payload.orderIds || payload.orderIds.length === 0) {
      return { success: false, message: 'Please select at least one Delivered + 7 Days eligible order.' };
    }

    const holdingDays = Math.max(0, storeChargeSettings.payoutHoldingDays ?? 7);
    const trustedNowMs = getTrustedNowMs();
    const alreadyClaimedOrderIds = new Set(
      storePayoutRequests
        .filter((req) => req.status !== 'rejected')
        .flatMap((req) => req.orderIds)
    );
    const alreadyClaimedRtoIds = new Set(
      storePayoutRequests
        .filter((req) => req.status !== 'rejected')
        .flatMap((req) => req.rtoOrderIds)
    );
    const uniqueRequestedOrderIds = Array.from(new Set(payload.orderIds));

    const breakdowns: StorePayoutOrderBreakdown[] = [];
    for (const oid of uniqueRequestedOrderIds) {
      if (alreadyClaimedOrderIds.has(oid)) {
        recordFraudIncident({
          type: 'seller_payout_fraud_blocked',
          severity: 'high',
          summary: `Double payout claim blocked (Order #${oid})`,
          detail: `Store "${outlet.name}" attempted to claim Order #${oid} which is already included in an active/released payout.`,
        });
        return {
          success: false,
          message: `Order ${oid} is already included in an active or released payout request.`,
        };
      }
      const order = orders.find((o) => o.id === oid);
      if (!order) {
        return { success: false, message: `Order ${oid} not found.` };
      }

      // Verify order actually belongs to this outlet (prevent cross-store order poaching)
      const orderOutletId = order.outletId || order.dispatchDetails?.outletId || 'out_hazratganj';
      if (orderOutletId !== outlet.id) {
        recordFraudIncident({
          type: 'seller_payout_fraud_blocked',
          severity: 'high',
          summary: `Cross-store order payout hijack blocked (Order #${oid})`,
          detail: `Outlet "${outlet.name}" (${outlet.id}) tried to claim payout for Order #${oid} belonging to outlet "${orderOutletId}".`,
        });
        return {
          success: false,
          message: `Blocked: Order ${oid} does not belong to "${outlet.name}". Cross-store payout claims are prohibited.`,
        };
      }

      // Verify order payment is verified_paid and not refunded or under active return dispute
      if (order.paymentStatus !== 'verified_paid') {
        recordFraudIncident({
          type: 'seller_payout_fraud_blocked',
          severity: 'high',
          summary: `Unpaid order payout claim blocked (Order #${oid})`,
          detail: `Outlet "${outlet.name}" attempted to claim payout on Order #${oid} with paymentStatus "${order.paymentStatus}".`,
        });
        return {
          success: false,
          message: `Order ${oid} cannot be settled because payment is not verified as paid.`,
        };
      }

      const hasActiveOrSettledReturn = returnExchangeRequests.some(
        (ret) =>
          ret.orderId === order.id &&
          !['rejected', 'cancelled'].includes(ret.status)
      );
      if (
        order.orderStatus === 'refunded' ||
        order.refundStatus === 'processed' ||
        hasActiveOrSettledReturn
      ) {
        recordFraudIncident({
          type: 'seller_payout_fraud_blocked',
          severity: 'high',
          summary: `Returned/refunded order payout claim blocked (Order #${oid})`,
          detail: `Outlet "${outlet.name}" attempted to claim payout on Order #${oid} which has a refund or open return dispute.`,
        });
        return {
          success: false,
          message: `Order ${oid} has an active return or processed refund and is ineligible for seller payout.`,
        };
      }

      const eligibility = getOrderPayoutEligibility(order, holdingDays, trustedNowMs);
      if (!eligibility.isEligible) {
        return {
          success: false,
          message: `Order ${oid} is not eligible yet — requires Delivery + ${holdingDays} days (${eligibility.daysRemaining} day(s) remaining).`,
        };
      }

      // Compute commission strictly on actual sale/promo price of items in the order
      const itemSaleSum = order.items.reduce(
        (sum, it) => sum + (it.total || it.unitPrice * (it.activeQuantity ?? it.quantity)),
        0
      );
      const grossSaleAmount = itemSaleSum > 0 ? itemSaleSum : order.subtotal || order.finalTotal;
      const isPromoOrder = order.items.some((it) => it.isPromoOrSalePrice || it.unitPrice < it.mrp);
      const commPct = resolveCommissionPercent(storeChargeSettings, undefined, outlet.commissionRate);
      const commissionAmount = Math.round((grossSaleAmount * commPct) / 100);
      const handlingCharge = Math.max(0, storeChargeSettings.handlingChargePerOrder || 0);
      const platformCharge =
        Math.max(0, storeChargeSettings.platformChargePerOrder || 0) +
        Math.round((grossSaleAmount * Math.max(0, storeChargeSettings.platformChargePercent || 0)) / 100);
      const netOrderSettlement = Math.max(
        0,
        grossSaleAmount - commissionAmount - handlingCharge - platformCharge
      );

      breakdowns.push({
        orderId: order.id,
        deliveredAt: eligibility.deliveredAt || order.createdAt,
        grossSaleAmount,
        isPromoOrSaleOrder: isPromoOrder,
        commissionPercent: commPct,
        commissionAmount,
        handlingCharge,
        platformCharge,
        netOrderSettlement,
      });
    }

    // Anti-RTO-Dodge Guard: automatically include ALL unclaimed RTO orders belonging to this outlet
    const mandatoryUnclaimedOutletRtoIds = orders
      .filter((o) => {
        const ordStore = o.outletId || o.dispatchDetails?.outletId || 'out_hazratganj';
        return ordStore === outlet.id && !alreadyClaimedRtoIds.has(o.id) && isOrderRto(o);
      })
      .map((o) => o.id);

    const requestedValidRtoIds = (payload.rtoOrderIds || []).filter((id) => {
      const ord = orders.find((o) => o.id === id);
      const ordStore = ord ? ord.outletId || ord.dispatchDetails?.outletId || 'out_hazratganj' : '';
      return Boolean(ord && ordStore === outlet.id && isOrderRto(ord) && !alreadyClaimedRtoIds.has(id));
    });
    const rtoIds = Array.from(new Set([...requestedValidRtoIds, ...mandatoryUnclaimedOutletRtoIds]));

    const grossAmount = breakdowns.reduce((s, b) => s + b.grossSaleAmount, 0);
    const commissionAmount = breakdowns.reduce((s, b) => s + b.commissionAmount, 0);
    const handlingCharges = breakdowns.reduce((s, b) => s + b.handlingCharge, 0);
    const platformCharges = breakdowns.reduce((s, b) => s + b.platformCharge, 0);
    const rtoCharges = rtoIds.length * Math.max(0, storeChargeSettings.rtoChargePerOrder || 0);

    // Statutory E-Commerce Operator Deductions for Non-COCO Sellers:
    // CGST Act Sec 52 TCS (0.5% on net taxable value) + Income Tax Act Sec 194-O TDS (0.1% w/ valid PAN, 5% without PAN)
    const sellerTaxCalc = calculateMarketplaceStatutoryTaxDeductions({
      grossSaleAmount: grossAmount,
      ownershipModel: outlet.ownershipModel,
      sellerPan: outlet.pan || (outlet.gstin && outlet.gstin.length >= 12 ? outlet.gstin.slice(2, 12) : undefined),
    });
    const gstTcsAmount = sellerTaxCalc.gstTcsAmount;
    const tds194OAmount = sellerTaxCalc.tds194OAmount;

    const totalDeductions =
      commissionAmount + handlingCharges + platformCharges + rtoCharges + gstTcsAmount + tds194OAmount;
    const netPayoutAmount = Math.max(0, grossAmount - totalDeductions);

    const storeWeeklyDay: WeeklyPayoutDay =
      storeChargeSettings.storeWeeklyPayoutOverrides?.[outlet.id] ||
      outlet.weeklyPayoutDay ||
      storeChargeSettings.weeklyPayoutDay ||
      'Friday';

    const newReq: StorePayoutRequest = {
      id: `spay_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      requestNumber: `SPAY-${new Date().getFullYear()}-${String(storePayoutRequests.length + 101).padStart(4, '0')}`,
      outletId: outlet.id,
      outletName: outlet.name,
      ownershipModel: outlet.ownershipModel,
      requestedBy: payload.requestedBy || currentUser?.name || 'Store Manager',
      requestedAt: new Date(trustedNowMs).toISOString(),
      payoutCycleLabel: payload.payoutCycleLabel || `Weekly ${storeWeeklyDay} Cycle (D+${holdingDays})`,
      orderIds: uniqueRequestedOrderIds,
      rtoOrderIds: rtoIds,
      orderBreakdowns: breakdowns,
      grossAmount,
      commissionAmount,
      handlingCharges,
      platformCharges,
      rtoCharges,
      gstTcsAmount,
      tds194OAmount,
      sellerPanVerified: sellerTaxCalc.hasValidPan,
      otherDeductions: 0,
      totalDeductions,
      netPayoutAmount,
      status: 'requested',
    };

    setStorePayoutRequests((prev) => [newReq, ...prev]);
    if (sellerTaxCalc.isMarketplaceSeller) {
      appendStatutoryAuditLog({
        authority: 'GST_INCOME_TAX',
        eventType: 'ECOM_TCS_TDS_COMPUTED',
        severity: sellerTaxCalc.hasValidPan ? 'info' : 'warning',
        actorName: newReq.requestedBy,
        actorRole: currentRole,
        referenceId: newReq.requestNumber,
        amountInr: gstTcsAmount + tds194OAmount,
        summary: `Payout ${newReq.requestNumber} (${outlet.name}): Deducted CGST Sec 52 TCS ₹${gstTcsAmount.toLocaleString('en-IN')} (0.5%) & IT Sec 194-O TDS ₹${tds194OAmount.toLocaleString('en-IN')} (${sellerTaxCalc.tds194ORatePct}%${sellerTaxCalc.hasValidPan ? '' : ' — NO VALID PAN'}).`,
        legalBasis: 'CGST Act Sec 52 (E-Commerce TCS) & Income Tax Act Sec 194-O / Sec 206AA',
      });
    }
    return {
      success: true,
      message: sellerTaxCalc.isMarketplaceSeller
        ? `Payout request ${newReq.requestNumber} raised for ${uniqueRequestedOrderIds.length} order(s). Statutory deductions: GST TCS ₹${gstTcsAmount} + IT TDS ₹${tds194OAmount}. Net payable: ₹${netPayoutAmount.toLocaleString('en-IN')}.`
        : `Payout request ${newReq.requestNumber} raised for ${uniqueRequestedOrderIds.length} order(s). Net payable: ₹${netPayoutAmount.toLocaleString('en-IN')}.`,
      request: newReq,
    };
  };

  const releaseStorePayoutRequest = (
    requestId: string,
    payload: {
      commissionAmount: number;
      handlingCharges: number;
      platformCharges: number;
      rtoCharges: number;
      otherDeductions?: number;
      utrNumber: string;
      adminNotes?: string;
      releasedBy?: string;
    }
  ) => {
    if (currentRole !== 'super_admin' || currentUser?.role !== 'super_admin') {
      recordFraudIncident({
        type: 'seller_payout_fraud_blocked',
        severity: 'high',
        summary: `Unauthorized payout self-release blocked (${requestId})`,
        detail: `Role "${currentRole}" attempted to release payout request ${requestId} without Super Admin authorization.`,
      });
      return {
        success: false,
        message: 'Unauthorized: Only Super Admin can release store payouts and finalize deductions.',
      };
    }

    const target = storePayoutRequests.find((r) => r.id === requestId);
    if (!target) {
      return { success: false, message: 'Payout request not found.' };
    }
    if (target.status === 'released') {
      return { success: false, message: 'This payout has already been released.' };
    }

    const comm = Math.max(0, Math.round(Number(payload.commissionAmount) || 0));
    const handling = Math.max(0, Math.round(Number(payload.handlingCharges) || 0));
    const platform = Math.max(0, Math.round(Number(payload.platformCharges) || 0));
    const rto = Math.max(0, Math.round(Number(payload.rtoCharges) || 0));
    const other = Math.max(0, Math.round(Number(payload.otherDeductions) || 0));
    const totalDeductions = comm + handling + platform + rto + other;
    const netPayoutAmount = Math.max(0, target.grossAmount - totalDeductions);
    const nowIso = new Date(getTrustedNowMs()).toISOString();

    setStorePayoutRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              commissionAmount: comm,
              handlingCharges: handling,
              platformCharges: platform,
              rtoCharges: rto,
              otherDeductions: other,
              totalDeductions,
              netPayoutAmount,
              status: 'released',
              utrNumber: payload.utrNumber.trim() || `UTR${Date.now().toString().slice(-10)}`,
              releasedAt: nowIso,
              releasedBy: payload.releasedBy || currentUser?.name || 'Super Admin',
              adminNotes: payload.adminNotes?.trim() || undefined,
            }
          : r
      )
    );

    addLedgerEntry({
      referenceId: target.requestNumber,
      outletId: target.outletId,
      outletName: target.outletName,
      accountDebit: 'Store Settlement Payable',
      accountCredit: 'Platform Bank Escrow (NEFT/IMPS)',
      amount: netPayoutAmount,
      description: `Store payout ${target.requestNumber} released (${target.orderIds.length} orders). Gross ₹${target.grossAmount} − Comm ₹${comm} − Handling ₹${handling} − Platform ₹${platform} − RTO ₹${rto}. UTR: ${payload.utrNumber || 'Auto'}`,
      category: 'vendor_settlement',
    });

    return {
      success: true,
      message: `Payout ${target.requestNumber} released (Net ₹${netPayoutAmount.toLocaleString('en-IN')}) with full deduction breakdown visible to ${target.outletName}.`,
    };
  };

  const rejectStorePayoutRequest = (requestId: string, reason: string, rejectedBy?: string) => {
    if (currentRole !== 'super_admin' || currentUser?.role !== 'super_admin') {
      recordFraudIncident({
        type: 'seller_payout_fraud_blocked',
        severity: 'high',
        summary: `Unauthorized payout rejection blocked (${requestId})`,
        detail: `Role "${currentRole}" attempted to reject payout request ${requestId}.`,
      });
      return { success: false, message: 'Unauthorized: Only Super Admin can reject payout requests.' };
    }
    setStorePayoutRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'rejected',
              rejectionReason: reason.trim() || 'Rejected by Admin during audit',
              releasedBy: rejectedBy || currentUser?.name || 'Super Admin',
            }
          : r
      )
    );
    return { success: true, message: 'Payout request rejected and orders returned to eligible pool.' };
  };

  const runWeeklyStorePayoutBatch = (targetOutletId?: string) => {
    const holdingDays = Math.max(0, storeChargeSettings.payoutHoldingDays ?? 7);
    const claimedOrderIds = new Set(
      storePayoutRequests.filter((r) => r.status !== 'rejected').flatMap((r) => r.orderIds)
    );
    const claimedRtoIds = new Set(
      storePayoutRequests.filter((r) => r.status !== 'rejected').flatMap((r) => r.rtoOrderIds)
    );

    const candidateOutlets = targetOutletId
      ? outlets.filter((o) => o.id === targetOutletId)
      : outlets.filter((o) => o.status === 'active');

    let createdCount = 0;
    candidateOutlets.forEach((outlet) => {
      const storeOrders = orders.filter(
        (o) => (o.outletId || o.dispatchDetails?.outletId || 'out_hazratganj') === outlet.id
      );
      const eligibleIds = storeOrders
        .filter((o) => !claimedOrderIds.has(o.id) && getOrderPayoutEligibility(o, holdingDays).isEligible)
        .map((o) => o.id);
      if (eligibleIds.length === 0) return;

      const rtoIds = storeOrders
        .filter((o) => !claimedRtoIds.has(o.id) && isOrderRto(o))
        .map((o) => o.id);

      const dayLabel =
        storeChargeSettings.storeWeeklyPayoutOverrides?.[outlet.id] ||
        outlet.weeklyPayoutDay ||
        storeChargeSettings.weeklyPayoutDay ||
        'Friday';

      const res = raiseStorePayoutRequest({
        outletId: outlet.id,
        orderIds: eligibleIds,
        rtoOrderIds: rtoIds,
        requestedBy: `Admin Weekly Cycle (${dayLabel})`,
        payoutCycleLabel: `Weekly ${dayLabel} Auto-Batch (D+${holdingDays})`,
      });
      if (res.success) createdCount += 1;
    });

    if (createdCount === 0) {
      return {
        success: false,
        message: `No unclaimed Delivered + ${holdingDays} Days orders found for weekly payout batch.`,
        createdCount: 0,
      };
    }

    return {
      success: true,
      message: `Generated ${createdCount} weekly store payout batch request(s) ready for deduction review & release.`,
      createdCount,
    };
  };

  const updatePayoutStatus = (payoutId: string, status: PayoutStatus, ref?: string, approvedBy?: string) => {
    if (currentRole !== 'super_admin' || currentUser?.role !== 'super_admin') {
      recordFraudIncident({
        type: 'seller_payout_fraud_blocked',
        severity: 'high',
        summary: `Unauthorized payout status update blocked (${payoutId})`,
        detail: `Role "${currentRole}" attempted to change payout ${payoutId} to "${status}".`,
      });
      return;
    }
    const nowIso = new Date(getTrustedNowMs()).toISOString();
    setPayoutItems((prev) =>
      prev.map((p) => {
        if (p.id !== payoutId && p.payoutId !== payoutId) return p;
        const updated: PayoutItem = {
          ...p,
          status,
          transactionReference: ref || p.transactionReference,
          approvedBy: approvedBy || (status === 'approved' ? 'Super Admin' : p.approvedBy),
          approvedAt: status === 'approved' ? nowIso : p.approvedAt,
          paidAt: status === 'paid' ? nowIso : p.paidAt,
        };

        if (status === 'paid' && p.status !== 'paid') {
          const ledgerCategoryMap: Record<string, FinancialLedgerEntry['category']> = {
            rider: 'rider_payout',
            vendor: 'vendor_settlement',
            supplier: 'supplier_payment',
            franchise_partner: 'franchise_royalty',
            outlet_owner: 'franchise_royalty',
            category_creator: 'order_commission',
          };
          addLedgerEntry({
            referenceId: p.payoutId || p.id,
            outletId: p.outletId,
            outletName: p.outletName,
            participantId: p.participantId,
            participantName: p.participantName,
            accountDebit: `${p.participantType.toUpperCase()} Settlement Payable`,
            accountCredit: `Commercial Escrow Bank Account`,
            amount: p.netPayable,
            description: `Settled ${p.payoutId} for ${p.participantName} via ${p.paymentMethod}`,
            category: ledgerCategoryMap[p.participantType] || 'vendor_settlement',
          });
        }
        return updated;
      })
    );
  };

  const registerBarcodeRecord = (record: Omit<ProductBarcodeRecord, 'id'>) => {
    const cleanVal = record.barcodeValue.trim();
    const exists = barcodeRecords.some((b) => b.barcodeValue.trim().toLowerCase() === cleanVal.toLowerCase());
    if (exists) {
      return { success: false, message: `Barcode ${cleanVal} is already registered.` };
    }
    const newRecord: ProductBarcodeRecord = {
      ...record,
      barcodeValue: cleanVal,
      id: `bc_${Date.now()}`,
    };
    setBarcodeRecords((prev) => [newRecord, ...prev]);

    if (record.productId) {
      setProducts((prev) =>
        prev.map((p) => {
          if (p.id !== record.productId) return p;
          const nextEans = normalizeEanNumbers([...getProductEans(p), cleanVal], p.barcode);
          return {
            ...p,
            barcode: nextEans[0] || cleanVal,
            eanNumbers: nextEans,
          };
        })
      );
    }

    return { success: true, message: `Registered barcode ${cleanVal} for ${record.productName}.` };
  };

  const verifyBarcodeLookup = (barcodeValue: string) => {
    const clean = barcodeValue.trim().toLowerCase();
    const foundRecord = barcodeRecords.find((b) => b.barcodeValue.trim().toLowerCase() === clean);
    if (foundRecord) return foundRecord;

    const matchedProduct = products.find((p) => matchesProductEan(p, barcodeValue));
    if (matchedProduct) {
      return {
        id: `bc_prod_${matchedProduct.id}`,
        productId: matchedProduct.id,
        productName: matchedProduct.name,
        sku: matchedProduct.sku,
        barcodeType: barcodeValue.trim().length === 8 ? 'EAN-8' : 'EAN-13',
        barcodeValue: barcodeValue.trim(),
        isOfficialGtin: true,
        brand: matchedProduct.brand,
        category: matchedProduct.categoryId,
        outletAvailability: outlets.map((o) => o.id),
        unit: 'Piece',
        packSize: '1 Unit',
        verified: true,
        lastScannedAt: new Date().toISOString(),
      } as ProductBarcodeRecord;
    }

    return undefined;
  };

  const requestStockTransfer = (payload: {
    sourceOutletId: string;
    destinationOutletId: string;
    productId: string;
    quantity: number;
    requestedBy: string;
    notes?: string;
  }) => {
    const srcOutlet = outlets.find((o) => o.id === payload.sourceOutletId);
    const destOutlet = outlets.find((o) => o.id === payload.destinationOutletId);
    const prod = products.find((p) => p.id === payload.productId);

    const newTransfer: StockTransfer = {
      id: `TRF-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      sourceOutletId: payload.sourceOutletId,
      sourceOutletName: srcOutlet?.name || 'Central Warehouse',
      destinationOutletId: payload.destinationOutletId,
      destinationOutletName: destOutlet?.name || 'Destination Outlet',
      productId: payload.productId,
      productName: prod?.name || 'Electronics Unit',
      sku: prod?.sku || 'SKU-GEN',
      requestedQuantity: payload.quantity,
      status: 'requested',
      requestedBy: payload.requestedBy,
      driverOrCourierNote: payload.notes,
      requestedAt: new Date().toISOString(),
    };
    setStockTransfers((prev) => [newTransfer, ...prev]);
  };

  const processStockTransfer = (transferId: string, newStatus: StockTransferStatus, staffNote?: string) => {
    const nowIso = new Date().toISOString();
    setStockTransfers((prev) =>
      prev.map((t) => {
        if (t.id !== transferId) return t;
        return {
          ...t,
          status: newStatus,
          dispatchedAt: newStatus === 'dispatched' ? nowIso : t.dispatchedAt,
          receivedAt: newStatus === 'received' ? nowIso : t.receivedAt,
          driverOrCourierNote: staffNote || t.driverOrCourierNote,
          dispatchedQuantity: newStatus === 'dispatched' && !t.dispatchedQuantity ? t.requestedQuantity : t.dispatchedQuantity,
          receivedQuantity: newStatus === 'received' && !t.receivedQuantity ? t.dispatchedQuantity || t.requestedQuantity : t.receivedQuantity,
        };
      })
    );
  };

  const createAgreement = (agr: Omit<FranchiseAgreement, 'id'>) => {
    const dup = findPlatformDuplicateIdentity({
      phones: [
        { value: agr.ownerPhone, label: 'owner mobile number' },
        { value: agr.managerPhone, label: 'manager mobile number' },
      ],
      emails: [
        { value: agr.ownerEmail, label: 'owner email ID' },
        { value: agr.managerEmail, label: 'manager email ID' },
      ],
      documents: [
        { value: agr.pan, label: 'PAN Number' },
        {
          value:
            agr.financialDetails?.panNumber &&
            normalizeDocumentIdForCheck(agr.financialDetails.panNumber) !==
              normalizeDocumentIdForCheck(agr.pan)
              ? agr.financialDetails.panNumber
              : undefined,
          label: 'PAN Number',
        },
        { value: agr.gstin, label: 'GSTIN' },
        { value: agr.shopEstablishmentNumber, label: 'Shop & Establishment Number' },
        { value: agr.fssaiNumber, label: 'FSSAI License Number' },
        { value: agr.drugLicenseNumber, label: 'Drug License Number' },
      ],
    });
    if (dup.duplicate) {
      return {
        success: false,
        message:
          dup.message ||
          'This mobile number, email ID, or document ID is already registered with another account.',
      };
    }

    const newAgr: FranchiseAgreement = {
      ...agr,
      id: `AGR-${Date.now()}`,
    };
    setFranchiseAgreements((prev) => [newAgr, ...prev]);
    return {
      success: true,
      message: `Franchise agreement created successfully.`,
      agreement: newAgr,
    };
  };

  const updateAgreement = (updated: FranchiseAgreement) => {
    const dup = findPlatformDuplicateIdentity(
      {
        phones: [
          { value: updated.ownerPhone, label: 'owner mobile number' },
          { value: updated.managerPhone, label: 'manager mobile number' },
        ],
        emails: [
          { value: updated.ownerEmail, label: 'owner email ID' },
          { value: updated.managerEmail, label: 'manager email ID' },
        ],
        documents: [
          { value: updated.pan, label: 'PAN Number' },
          {
            value:
              updated.financialDetails?.panNumber &&
              normalizeDocumentIdForCheck(updated.financialDetails.panNumber) !==
                normalizeDocumentIdForCheck(updated.pan)
                ? updated.financialDetails.panNumber
                : undefined,
            label: 'PAN Number',
          },
          { value: updated.gstin, label: 'GSTIN' },
          { value: updated.shopEstablishmentNumber, label: 'Shop & Establishment Number' },
          { value: updated.fssaiNumber, label: 'FSSAI License Number' },
          { value: updated.drugLicenseNumber, label: 'Drug License Number' },
        ],
      },
      {
        excludeAgreementId: updated.id,
        excludeOutletId: updated.outletId,
      }
    );
    if (dup.duplicate) {
      return {
        success: false,
        message:
          dup.message ||
          'This mobile number, email ID, or document ID is already registered with another account.',
      };
    }

    setFranchiseAgreements((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    return { success: true, message: `Franchise agreement updated successfully.` };
  };

  // MODULE 4: Branding Settings Methods
  const updateBrandingSettings = (newPartial: Partial<BrandingSettings>, reason: string = 'Configuration update') => {
    setBrandingSettings((prev) => {
      const nextVersion = prev.version + 1;
      const updated: BrandingSettings = {
        ...prev,
        ...newPartial,
        version: nextVersion,
        updatedAt: new Date().toISOString(),
        updatedBy: currentRole === 'super_admin' ? 'Super Admin' : 'Admin',
      };

      setBrandingHistory((h) => [
        {
          id: `bh_${Date.now()}`,
          version: nextVersion,
          settingsSnapshot: updated,
          changedBy: updated.updatedBy,
          changeSummary: reason,
          timestamp: updated.updatedAt,
        },
        ...h,
      ]);

      return updated;
    });
  };

  const rollbackBrandingSettings = (version: number) => {
    const entry = brandingHistory.find((h) => h.version === version);
    if (!entry) return;

    setBrandingSettings({
      ...entry.settingsSnapshot,
      version: brandingSettings.version + 1,
      updatedAt: new Date().toISOString(),
      updatedBy: 'Super Admin (Rollback)',
    });
  };

  // MODULE 5: Business Rules Methods
  const updateBusinessRule = (updatedRule: BusinessRule, reason: string) => {
    setBusinessRules((prev) =>
      prev.map((r) =>
        r.id === updatedRule.id
          ? {
              ...updatedRule,
              lastUpdatedAt: new Date().toISOString(),
              lastUpdatedBy: currentRole === 'super_admin' ? 'Super Admin' : 'Admin',
            }
          : r
      )
    );
  };

  const createBusinessRule = (rule: Omit<BusinessRule, 'id' | 'lastUpdatedAt'>) => {
    const newRule: BusinessRule = {
      ...rule,
      id: `rule_${Date.now()}`,
      lastUpdatedAt: new Date().toISOString(),
    };
    setBusinessRules((prev) => [newRule, ...prev]);
  };

  // MODULE 6: Document Centre Methods
  const uploadDocument = (doc: Omit<PlatformDocument, 'id' | 'uploadedAt' | 'status'>) => {
    const newDoc: PlatformDocument = {
      ...doc,
      id: `doc_${Date.now()}`,
      status: 'pending',
      uploadedAt: new Date().toISOString(),
    };
    setPlatformDocuments((prev) => [newDoc, ...prev]);
  };

  const updateDocumentStatus = (docId: string, status: DocumentVerificationStatus, reason?: string) => {
    const nowIso = new Date().toISOString();
    const reviewer = currentRole === 'super_admin' ? 'Super Admin' : 'Compliance Officer';
    setPlatformDocuments((prev) =>
      prev.map((d) =>
        d.id === docId
          ? {
              ...d,
              status,
              rejectionReason: reason || d.rejectionReason,
              reviewedBy: reviewer,
              reviewedAt: nowIso,
            }
          : d
      )
    );
  };

  // MODULE 7 & 8: Verified Reviews & Social Proof Methods
  const submitProductReview = (
    review: Omit<ProductReview, 'id' | 'createdAt' | 'moderationStatus' | 'helpfulVotes'>
  ): { success: boolean; message: string } => {
    // 1. Strict validation: Must have a confirmed delivered order containing this product
    const eligibleDeliveredOrder = orders.find(
      (o) =>
        o.orderStatus === 'delivered' &&
        o.items.some((i) => i.productId === review.productId) &&
        (o.id === review.orderId ||
          (currentUser.phone && o.customer.phone === currentUser.phone) ||
          (currentUser.email && o.customer.email === currentUser.email) ||
          (currentUser.name && o.customer.name.trim().toLowerCase() === currentUser.name.trim().toLowerCase()) ||
          o.customer.id === review.customerId ||
          o.customer.id === currentUser.id)
    );

    if (!eligibleDeliveredOrder) {
      return {
        success: false,
        message: 'Review blocked: Only customers with a confirmed delivered order can submit feedback for this product.',
      };
    }

    // 2. Check for duplicate review by same customer on same delivered order
    const existing = productReviews.find(
      (r) =>
        r.productId === review.productId &&
        (r.orderId === eligibleDeliveredOrder.id ||
          (r.customerId === review.customerId && r.orderId === eligibleDeliveredOrder.id))
    );
    if (existing) {
      return { success: false, message: 'You have already submitted a review for this delivered order.' };
    }

    const newReview: ProductReview = {
      ...review,
      id: `rev_${Date.now()}`,
      orderId: eligibleDeliveredOrder.id,
      customerName: cleanCustomerName(review.customerName || currentUser.name),
      isVerifiedPurchase: true,
      moderationStatus: 'approved', // auto-approve verified customer reviews by default
      helpfulVotes: 0,
      createdAt: new Date().toISOString(),
    };

    setProductReviews((prev) => [newReview, ...prev]);
    return {
      success: true,
      message: `Thank you! Your verified review for Delivered Order #${eligibleDeliveredOrder.id} has been published.`,
    };
  };

  const moderateProductReview = (reviewId: string, status: ReviewModerationStatus, notes?: string) => {
    setProductReviews((prev) =>
      prev.map((r) =>
        r.id === reviewId
          ? {
              ...r,
              moderationStatus: status,
              moderatedBy: 'Super Admin',
              moderatedAt: new Date().toISOString(),
              moderationNotes: notes || r.moderationNotes,
            }
          : r
      )
    );
  };

  const voteReviewHelpful = (reviewId: string) => {
    setProductReviews((prev) =>
      prev.map((r) => (r.id === reviewId ? { ...r, helpfulVotes: r.helpfulVotes + 1 } : r))
    );
  };

  const replyToReview = (reviewId: string, replyText: string) => {
    setProductReviews((prev) =>
      prev.map((r) =>
        r.id === reviewId
          ? {
              ...r,
              shopReply: {
                text: replyText,
                repliedBy: 'Javed Electronics Hazratganj',
                repliedAt: new Date().toISOString(),
              },
            }
          : r
      )
    );
  };

  const getProductMetrics = (productId: string) => {
    // Count real qualifying completed delivered/confirmed orders
    let completedCount = 0;
    orders.forEach((o) => {
      if (o.orderStatus !== 'cancelled' && o.orderStatus !== 'delivery_failed') {
        const item = o.items.find((i) => i.productId === productId);
        if (item) completedCount += item.quantity;
      }
    });

    const baseMap: Record<string, number> = {
      'prod-001': 148,
      'prod-002': 94,
      'prod-003': 76,
      'prod-004': 52,
      'prod-005': 118,
      'prod-006': 64,
    };
    const totalCompletedOrders = (baseMap[productId] || 15) + completedCount;

    const approvedReviews = productReviews.filter(
      (r) => r.productId === productId && r.moderationStatus === 'approved'
    );
    const avgRating =
      approvedReviews.length > 0
        ? approvedReviews.reduce((sum, r) => sum + r.rating, 0) / approvedReviews.length
        : 4.8;

    return {
      totalCompletedOrders,
      averageRating: Math.round(avgRating * 10) / 10,
      totalReviewsCount: approvedReviews.length,
      popularityRank: totalCompletedOrders > 100 ? 1 : totalCompletedOrders > 50 ? 2 : 3,
    };
  };

  // MODULE 9: User Trust Segmentation & Appeals Methods
  const updateTrustProfile = (updatedProfile: TrustProfile, reason: string) => {
    setTrustProfiles((prev) =>
      prev.map((tp) =>
        tp.id === updatedProfile.id
          ? {
              ...updatedProfile,
              lastReviewedAt: new Date().toISOString(),
              lastReviewedBy: currentRole === 'super_admin' ? 'Super Admin' : 'Trust Officer',
              segmentReason: reason || updatedProfile.segmentReason,
            }
          : tp
      )
    );
  };

  const submitTrustAppeal = (appeal: Omit<TrustAppeal, 'id' | 'status' | 'createdAt'>) => {
    const newAppeal: TrustAppeal = {
      ...appeal,
      id: `app_${Date.now()}`,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    setTrustAppeals((prev) => [newAppeal, ...prev]);

    // Update appeal count in trust profile
    setTrustProfiles((prev) =>
      prev.map((tp) =>
        tp.id === appeal.trustProfileId
          ? { ...tp, activeAppealsCount: tp.activeAppealsCount + 1, fraudStatus: 'appealed' }
          : tp
      )
    );
  };

  const resolveTrustAppeal = (
    appealId: string,
    resolution: 'approved_reinstated' | 'rejected',
    note: string,
    newSegment?: TrustSegment
  ) => {
    const nowIso = new Date().toISOString();
    setTrustAppeals((prev) =>
      prev.map((a) => {
        if (a.id !== appealId) return a;
        return {
          ...a,
          status: resolution,
          resolutionNote: note,
          reviewedBy: 'Super Admin',
          reviewedAt: nowIso,
        };
      })
    );

    if (resolution === 'approved_reinstated' && newSegment) {
      const appeal = trustAppeals.find((a) => a.id === appealId);
      if (appeal) {
        setTrustProfiles((profiles) =>
          profiles.map((p) =>
            p.id === appeal.trustProfileId
              ? {
                  ...p,
                  segment: newSegment,
                  fraudStatus: 'cleared',
                  segmentReason: `Reinstated to Segment ${newSegment} upon appeal review: ${note}`,
                  activeAppealsCount: Math.max(0, p.activeAppealsCount - 1),
                  lastReviewedAt: nowIso,
                  lastReviewedBy: 'Super Admin',
                }
              : p
          )
        );
      }
    }
  };

  // MODULE 1, 2 & 3: Payments & WhatsApp Review Methods
  const createUpiCheckoutSession = async (orderId: string, amount: number): Promise<DynamicUpiQrSession> => {
    const session = await createDynamicUpiQrSession({
      orderId,
      amount,
      merchantVpa: settings.upiId,
      merchantName: settings.upiName,
      items: cart.map((i) => ({
        productId: i.productId,
        unitPrice: i.product.dealPrice || i.product.regularPrice,
        quantity: i.quantity,
      })),
      deliveryFee: cartDeliveryFee,
      couponDiscount: cartCouponDiscount,
    });
    setActiveUpiSession(session);
    return session;
  };

  const submitWhatsAppPayment = (
    payload: Omit<WhatsAppPaymentSubmission, 'id' | 'createdAt' | 'reviewStatus'>
  ) => {
    // Check for duplicate UTR
    const duplicate = whatsAppPaymentSubmissions.some(
      (s) => s.utrNumber.trim().toLowerCase() === payload.utrNumber.trim().toLowerCase()
    );
    if (duplicate) {
      throw new Error(`UTR / Reference ${payload.utrNumber} has already been submitted. Duplicate submissions are strictly prevented.`);
    }

    const newSub: WhatsAppPaymentSubmission = {
      ...payload,
      id: `wps_${Date.now()}`,
      reviewStatus: 'under_verification',
      createdAt: new Date().toISOString(),
    };

    setWhatsAppPaymentSubmissions((prev) => [newSub, ...prev]);

    // Transition order state to awaiting_whatsapp_confirmation with status history
    updateOrderStatus(
      payload.orderId,
      'awaiting_whatsapp_confirmation',
      `Payment proof submitted via WhatsApp flow (UTR: ${payload.utrNumber})`,
      payload.customerName
    );
  };

  const reviewWhatsAppPayment = (
    submissionId: string,
    status: WhatsAppReviewStatus,
    reason?: string
  ) => {
    const nowIso = new Date().toISOString();
    const reviewer = currentRole === 'super_admin' ? 'Super Admin' : 'Finance Manager';

    setWhatsAppPaymentSubmissions((prev) =>
      prev.map((s) => {
        if (s.id !== submissionId) return s;
        const updated: WhatsAppPaymentSubmission = {
          ...s,
          reviewStatus: status,
          reviewerId: 'emp_fin_01',
          reviewerName: reviewer,
          reviewedAt: nowIso,
          decisionReason: reason || (status === 'verified' ? 'Bank credit verified against UTR' : 'Information requested'),
        };

        if (status === 'verified') {
          verifyOrderPayment(s.orderId, s.utrNumber);
        } else if (status === 'rejected') {
          updateOrderStatus(
            s.orderId,
            'payment_pending',
            `Manual payment rejected: ${reason || 'Bank statement did not match submitted UTR'}`,
            reviewer
          );
        }

        return updated;
      })
    );
  };

  const verifyPaymentTransaction = (
    orderId: string,
    provider: PaymentGatewayProvider,
    txnRef: string,
    payerDetails?: any
  ) => {
    verifyOrderPayment(orderId, txnRef);

    const order = orders.find((o) => o.id === orderId);
    const newTxn: PaymentTransactionRecord = {
      id: `txn_${Date.now()}`,
      orderId,
      provider,
      transactionRef: txnRef,
      amount: order ? order.finalTotal : 0,
      currency: 'INR',
      status: 'payment_verified',
      payerName: payerDetails?.name || order?.customer.name,
      payerPhone: payerDetails?.phone || order?.customer.phone,
      methodDetails: payerDetails?.method || provider,
      createdAt: new Date().toISOString(),
      verifiedAt: new Date().toISOString(),
      verifiedBy: provider === 'razorpay' ? 'Razorpay Webhook & Signature Verification' : 'UPI Instant Verification',
    };

    setPaymentTransactions((prev) => [newTxn, ...prev]);
  };

  const initiateOrderRefund = (orderId: string, reason: string) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;

    const refundRes = RazorpayService.initiateRefund({
      paymentId: order.paymentDetails?.transactionId || `PAY-${orderId}`,
      amountInRupees: order.finalTotal,
      reason,
    });

    updateOrderStatus(
      orderId,
      'refunded',
      `Refund of ₹${order.finalTotal} processed via gateway (Refund ID: ${refundRes.refundId})`,
      'Finance Admin'
    );

    addLedgerEntry({
      referenceId: refundRes.refundId,
      accountDebit: 'Customer Refund Clearing Account',
      accountCredit: 'Gateway Settlement Bank Account',
      amount: order.finalTotal,
      description: `Refund for Order ${orderId}: ${reason}`,
      category: 'vendor_settlement',
    });
  };

  // 100% Configurable Homepage Sections Handlers
  const updateHomepageSettings = (updates: Partial<HomepageMasterSettings>) => {
    setHomepageSettings((prev) => {
      const next = { ...prev, ...updates };
      saveStoredHomepageSettings(next);
      return next;
    });
  };

  const updateHomepageSection = (sectionId: HomepageSectionType, updates: Partial<HomepageSection>) => {
    setHomepageSettings((prev) => {
      const nextSections = prev.sections.map((sec) =>
        sec.id === sectionId ? { ...sec, ...updates } : sec
      );
      const next = { ...prev, sections: nextSections };
      saveStoredHomepageSettings(next);
      return next;
    });
  };

  const reorderHomepageSection = (sectionId: HomepageSectionType, direction: 'up' | 'down') => {
    setHomepageSettings((prev) => {
      const sorted = [...prev.sections].sort((a, b) => a.order - b.order);
      const index = sorted.findIndex((s) => s.id === sectionId);
      if (index === -1) return prev;
      if (direction === 'up' && index === 0) return prev;
      if (direction === 'down' && index === sorted.length - 1) return prev;

      const swapIndex = direction === 'up' ? index - 1 : index + 1;
      const current = sorted[index];
      const target = sorted[swapIndex];

      const currentOrder = current.order;
      current.order = target.order;
      target.order = currentOrder;

      sorted.sort((a, b) => a.order - b.order);
      const normalized = sorted.map((sec, idx) => ({ ...sec, order: idx + 1 }));
      const next = { ...prev, sections: normalized };
      saveStoredHomepageSettings(next);
      return next;
    });
  };

  const resetHomepageSettings = () => {
    setHomepageSettings(INITIAL_HOMEPAGE_SETTINGS);
    saveStoredHomepageSettings(INITIAL_HOMEPAGE_SETTINGS);
  };

  const toggleProductLike = (productId: string) => {
    const isLiked = userLikedProducts.includes(productId);
    if (isLiked) {
      setUserLikedProducts((prev) => prev.filter((id) => id !== productId));
      setProductLikes((prev) => ({
        ...prev,
        [productId]: Math.max(0, (prev[productId] || 1) - 1),
      }));
    } else {
      setUserLikedProducts((prev) => [...prev, productId]);
      setProductLikes((prev) => ({
        ...prev,
        [productId]: (prev[productId] || 0) + 1,
      }));
    }
  };

  const addComboToCart = (combo: ComboBundleItem) => {
    const itemsToAdd = combo.productIds
      .map((pid) => products.find((p) => p.id === pid))
      .filter((p): p is Product => !!p);

    if (itemsToAdd.length === 0) {
      return { success: false, message: 'Products in this combo are currently unavailable.' };
    }

    setCart((prev) => {
      let updatedCart = [...prev];
      for (const prod of itemsToAdd) {
        const existingIdx = updatedCart.findIndex((ci) => ci.productId === prod.id);
        if (existingIdx >= 0) {
          updatedCart[existingIdx] = {
            ...updatedCart[existingIdx],
            quantity: updatedCart[existingIdx].quantity + 1,
          };
        } else {
          updatedCart.push({
            productId: prod.id,
            quantity: 1,
            product: prod,
          });
        }
      }
      return updatedCart;
    });

    return {
      success: true,
      message: `Combo "${combo.title}" added to cart! You save ₹${combo.savings.toLocaleString('en-IN')}.`,
    };
  };

  // Multiple Payment Gateways Handlers (Activate / Deactivate / Configure)
  const togglePaymentGatewayStatus = (id: string) => {
    let updatedGateway: PaymentGatewayConfig | undefined;
    let newStatus = false;

    setPaymentGateways((prev) =>
      prev.map((gw) => {
        if (gw.id === id) {
          newStatus = !gw.isActive;
          updatedGateway = {
            ...gw,
            isActive: newStatus,
            updatedAt: new Date().toISOString(),
            updatedBy: currentUser.name || 'Store Admin',
          };
          return updatedGateway;
        }
        return gw;
      })
    );

    if (updatedGateway) {
      const logEntry: PaymentGatewayAuditLog = {
        id: `log-gw-${Date.now()}`,
        gatewayId: updatedGateway.id,
        gatewayName: updatedGateway.name,
        action: newStatus ? 'activated' : 'deactivated',
        timestamp: new Date().toISOString(),
        performedBy: `${currentUser.name} (${currentRole})`,
        details: `Gateway ${newStatus ? 'activated and enabled for customer checkout' : 'deactivated and hidden from customer checkout'}.`,
      };
      setPaymentGatewayAuditLogs((prev) => [logEntry, ...prev]);

      return {
        success: true,
        message: `${updatedGateway.shortName} gateway ${newStatus ? 'ACTIVATED' : 'DEACTIVATED'} successfully!`,
        gateway: updatedGateway,
      };
    }

    return {
      success: false,
      message: 'Gateway not found.',
    };
  };

  const updatePaymentGateway = (id: string, updates: Partial<PaymentGatewayConfig>) => {
    let found = false;
    let updatedName = '';

    setPaymentGateways((prev) =>
      prev.map((gw) => {
        if (gw.id === id) {
          found = true;
          updatedName = updates.name || gw.name;
          return {
            ...gw,
            ...updates,
            updatedAt: new Date().toISOString(),
            updatedBy: currentUser.name || 'Store Admin',
          };
        }
        return gw;
      })
    );

    if (found) {
      const logEntry: PaymentGatewayAuditLog = {
        id: `log-gw-${Date.now()}`,
        gatewayId: id,
        gatewayName: updatedName,
        action: 'configured',
        timestamp: new Date().toISOString(),
        performedBy: `${currentUser.name} (${currentRole})`,
        details: 'Payment gateway configuration updated.',
      };
      setPaymentGatewayAuditLogs((prev) => [logEntry, ...prev]);

      return {
        success: true,
        message: 'Payment gateway configuration saved successfully.',
      };
    }

    return {
      success: false,
      message: 'Gateway not found.',
    };
  };

  const resetPaymentGateways = () => {
    setPaymentGateways(INITIAL_PAYMENT_GATEWAYS);
    const logEntry: PaymentGatewayAuditLog = {
      id: `log-gw-${Date.now()}`,
      gatewayId: 'all',
      gatewayName: 'All Payment Gateways',
      action: 'reset',
      timestamp: new Date().toISOString(),
      performedBy: `${currentUser.name} (${currentRole})`,
      details: 'All payment gateways restored to initial defaults.',
    };
    setPaymentGatewayAuditLogs((prev) => [logEntry, ...prev]);
  };

  // SOP & SLA Operational Matrix State
  const [sopSlaConfig, setSopSlaConfig] = useState<SopSlaMasterConfig>(() => {
    try {
      const saved = localStorage.getItem('electro_sop_sla_config_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to parse SOP SLA config from localStorage', e);
    }
    return INITIAL_SOP_SLA_CONFIG;
  });

  const [outletCompliance, setOutletCompliance] = useState<OutletSlaCompliance[]>(() => {
    try {
      const saved = localStorage.getItem('electro_outlet_compliance_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to parse outlet compliance from localStorage', e);
    }
    return INITIAL_OUTLET_COMPLIANCE_DATA;
  });

  useEffect(() => {
    try {
      localStorage.setItem('electro_sop_sla_config_v1', JSON.stringify(sopSlaConfig));
    } catch (e) {}
  }, [sopSlaConfig]);

  useEffect(() => {
    try {
      localStorage.setItem('electro_outlet_compliance_v1', JSON.stringify(outletCompliance));
    } catch (e) {}
  }, [outletCompliance]);

  const updateLifecycleSla = (metricKey: keyof OrderLifecycleSlaConfig, updates: Partial<SlaThresholdRange>) => {
    setSopSlaConfig((prev) => ({
      ...prev,
      lastUpdated: new Date().toISOString(),
      updatedBy: currentUser.name || 'Super Admin',
      orderLifecycle: {
        ...prev.orderLifecycle,
        [metricKey]: {
          ...prev.orderLifecycle[metricKey],
          ...updates,
        },
      },
    }));
    return { success: true, message: `Updated SOP SLA for ${metricKey.replace(/([A-Z])/g, ' $1').toLowerCase()}` };
  };

  const updateStressMetricThreshold = (metricId: string, updates: Partial<StressMetricDefinition>) => {
    setSopSlaConfig((prev) => ({
      ...prev,
      lastUpdated: new Date().toISOString(),
      updatedBy: currentUser.name || 'Super Admin',
      metrics: prev.metrics.map((m) => {
        if (m.id !== metricId) return m;
        const updated = { ...m, ...updates };
        let newStatus: 'green' | 'yellow' | 'red' = 'green';
        if (updated.higherIsBetter) {
          if (updated.currentLiveValue < updated.criticalRed) newStatus = 'red';
          else if (updated.currentLiveValue < updated.idealGreen) newStatus = 'yellow';
          else newStatus = 'green';
        } else {
          if (updated.currentLiveValue > updated.criticalRed) newStatus = 'red';
          else if (updated.currentLiveValue > updated.idealGreen) newStatus = 'yellow';
          else newStatus = 'green';
        }
        return { ...updated, currentStatus: newStatus };
      }),
    }));
    return { success: true, message: 'Metric threshold updated successfully.' };
  };

  const applySlaPreset = (presetKey: string) => {
    const preset = PRESET_CONFIGURATIONS[presetKey];
    if (!preset) return { success: false, message: 'Preset not found.' };

    setSopSlaConfig((prev) => ({
      ...prev,
      presetName: presetKey as any,
      presetLabel: preset.label,
      lastUpdated: new Date().toISOString(),
      updatedBy: currentUser.name || 'Super Admin',
      orderLifecycle: preset.lifecycle,
    }));
    return { success: true, message: `Applied SOP SLA Preset: ${preset.label}` };
  };

  const addOrUpdateCustomerTag = (tag: CustomerTagSlaRule) => {
    setSopSlaConfig((prev) => {
      const exists = prev.customerTags.some((t) => t.id === tag.id);
      return {
        ...prev,
        lastUpdated: new Date().toISOString(),
        customerTags: exists
          ? prev.customerTags.map((t) => (t.id === tag.id ? tag : t))
          : [...prev.customerTags, tag],
      };
    });
    return { success: true, message: `Customer tag "${tag.tagName}" saved successfully.` };
  };

  const deleteCustomerTag = (tagId: string) => {
    setSopSlaConfig((prev) => ({
      ...prev,
      lastUpdated: new Date().toISOString(),
      customerTags: prev.customerTags.filter((t) => t.id !== tagId),
    }));
    return { success: true, message: 'Customer tag removed.' };
  };

  const addOrUpdateSellerTag = (tag: SellerTagSlaRule) => {
    setSopSlaConfig((prev) => {
      const exists = prev.sellerTags.some((t) => t.id === tag.id);
      return {
        ...prev,
        lastUpdated: new Date().toISOString(),
        sellerTags: exists
          ? prev.sellerTags.map((t) => (t.id === tag.id ? tag : t))
          : [...prev.sellerTags, tag],
      };
    });
    return { success: true, message: `Seller tag "${tag.tagName}" saved successfully.` };
  };

  const deleteSellerTag = (tagId: string) => {
    setSopSlaConfig((prev) => ({
      ...prev,
      lastUpdated: new Date().toISOString(),
      sellerTags: prev.sellerTags.filter((t) => t.id !== tagId),
    }));
    return { success: true, message: 'Seller tag removed.' };
  };

  const resetSopSlaToDefault = () => {
    setSopSlaConfig(INITIAL_SOP_SLA_CONFIG);
    setOutletCompliance(INITIAL_OUTLET_COMPLIANCE_DATA);
    try {
      localStorage.removeItem('electro_sop_sla_config_v1');
      localStorage.removeItem('electro_outlet_compliance_v1');
    } catch (e) {}
    return { success: true, message: 'Reset all SOP & SLA thresholds to standard industry defaults.' };
  };

  // (deliveryPartners state declared earlier in StoreProvider)

  // Rider Cash Remittance Submissions & Approval Queue (8-Digit Code System)
  const [riderRemittances, setRiderRemittances] = useState<RiderRemittanceSubmission[]>(() => {
    try {
      const saved = localStorage.getItem('electro_rider_remittances_v1');
      if (saved) {
        const parsed: RiderRemittanceSubmission[] = JSON.parse(saved);
        return parsed.map((item) => ({
          ...item,
          remittanceCode:
            item.remittanceCode && item.remittanceCode.length === 6
              ? `${item.remittanceCode}56`
              : item.remittanceCode,
        }));
      }
    } catch (e) {
      console.warn('Failed to parse rider remittances from localStorage', e);
    }
    return INITIAL_RIDER_REMITTANCES;
  });

  useEffect(() => {
    try {
      localStorage.setItem('electro_rider_remittances_v1', JSON.stringify(riderRemittances));
    } catch (e) {}
  }, [riderRemittances]);

  // Express Partner COD Settlements (Shiprocket, Delhivery, etc.)
  const [carrierSettlements, setCarrierSettlements] = useState<CarrierCodSettlement[]>(() => {
    try {
      const saved = localStorage.getItem('electro_carrier_settlements_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to parse carrier settlements from localStorage', e);
    }
    return INITIAL_CARRIER_SETTLEMENTS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('electro_carrier_settlements_v1', JSON.stringify(carrierSettlements));
    } catch (e) {}
  }, [carrierSettlements]);

  // Rider Earning Structure, Shift Slots & Rider Payouts State
  const [riderEarningStructure, setRiderEarningStructure] = useState<RiderEarningStructure>(() => {
    try {
      const saved = localStorage.getItem('electro_rider_earning_structure_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return INITIAL_RIDER_EARNING_STRUCTURE;
  });

  const [riderSlots, setRiderSlots] = useState<RiderDeliverySlot[]>(() => {
    try {
      const saved = localStorage.getItem('electro_rider_slots_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return INITIAL_RIDER_SLOTS;
  });

  const [riderPayouts, setRiderPayouts] = useState<RiderPayoutRecord[]>(() => {
    try {
      const saved = localStorage.getItem('electro_rider_payouts_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return INITIAL_RIDER_PAYOUTS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('electro_rider_earning_structure_v1', JSON.stringify(riderEarningStructure));
    } catch (e) {}
  }, [riderEarningStructure]);

  useEffect(() => {
    try {
      localStorage.setItem('electro_rider_slots_v1', JSON.stringify(riderSlots));
    } catch (e) {}
  }, [riderSlots]);

  useEffect(() => {
    try {
      localStorage.setItem('electro_rider_payouts_v1', JSON.stringify(riderPayouts));
    } catch (e) {}
  }, [riderPayouts]);

  const assignOrderDelivery = (orderId: string, dispatchDetails: ExpressShipmentDetails) => {
    let orderFound = false;

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        orderFound = true;
        const isCodOrder = o.paymentMethod === 'cod';

        const newStatus: OrderStatus = 'out_for_delivery';
        const note = dispatchDetails.fulfillmentType === 'express_partner'
          ? `Dispatched via ${dispatchDetails.carrier} Express. AWB: ${dispatchDetails.awbNumber || 'Pending'}. Tracking: ${dispatchDetails.trackingUrl || 'N/A'}`
          : `Assigned to In-House Rider: ${dispatchDetails.riderName || 'Store Courier'} (${dispatchDetails.riderPhone || ''}). Vehicle: ${dispatchDetails.riderVehicleNo || 'N/A'}`;

        const newHistoryItem: OrderStatusHistoryItem = {
          status: newStatus,
          timestamp: new Date().toISOString(),
          note,
          updatedBy: `${currentUser.name} (${currentRole})`,
        };

        const enrichedDispatch: ExpressShipmentDetails = {
          ...dispatchDetails,
          isCod: isCodOrder,
          codAmountToCollect: isCodOrder ? o.finalTotal : 0,
          codCollectedStatus: isCodOrder ? (o.paymentStatus === 'verified_paid' ? 'collected' : 'pending') : 'collected',
          assignedAt: dispatchDetails.assignedAt || new Date().toISOString(),
          dispatchedAt: new Date().toISOString(),
        };

        return {
          ...o,
          orderStatus: newStatus,
          assignedDeliveryStaffId: dispatchDetails.riderId || (dispatchDetails.fulfillmentType === 'express_partner' ? 'carrier-partner' : undefined),
          deliveryStaffName: dispatchDetails.fulfillmentType === 'express_partner'
            ? `${dispatchDetails.carrier} (${dispatchDetails.awbNumber || 'Express'})`
            : dispatchDetails.riderName,
          dispatchDetails: enrichedDispatch,
          statusHistory: [...o.statusHistory, newHistoryItem],
        };
      })
    );

    // If assigned to a partner, increment shipment count
    if (dispatchDetails.fulfillmentType === 'express_partner') {
      setDeliveryPartners((prev) =>
        prev.map((dp) =>
          dp.partnerName === dispatchDetails.carrier
            ? { ...dp, totalShipmentsDispatched: dp.totalShipmentsDispatched + 1 }
            : dp
        )
      );
    }

    if (!orderFound) return { success: false, message: 'Order not found.' };

    return {
      success: true,
      message: dispatchDetails.fulfillmentType === 'express_partner'
        ? `Order ${orderId} dispatched with ${dispatchDetails.carrier}! AWB: ${dispatchDetails.awbNumber || 'Assigned'}. Customer can now track it.`
        : `Order ${orderId} assigned to local rider ${dispatchDetails.riderName || 'Courier'} for doorstep delivery!`,
    };
  };

  const syncShiprocketOrderStatus = async (
    orderId: string,
    customAwb?: string
  ): Promise<{ success: boolean; message: string; syncResult?: ShiprocketSyncResult }> => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) {
      return { success: false, message: `Order ${orderId} not found.` };
    }

    const awb = customAwb || targetOrder.dispatchDetails?.awbNumber;
    if (!awb) {
      return {
        success: false,
        message: `No AWB number assigned to order ${orderId}. Please assign an AWB before syncing status.`,
      };
    }

    try {
      const syncResult = await syncShipmentStatus(targetOrder, awb);

      setOrders((prev) =>
        prev.map((o) => {
          if (o.id !== orderId) return o;

          const newStatus = (syncResult.mappedOrderStatus as OrderStatus) || o.orderStatus;
          const isDelivered = newStatus === 'delivered';

          const note = `Shiprocket Status Synced: ${syncResult.carrierStatus} (${syncResult.statusLabel}). Latest: ${syncResult.latestActivity} at ${syncResult.latestLocation}`;

          const newHistoryItem: OrderStatusHistoryItem = {
            status: newStatus,
            timestamp: new Date().toISOString(),
            note,
            updatedBy: 'Shiprocket API Sync',
          };

          const isCod = o.paymentMethod === 'cod';
          const updatedDispatch: ExpressShipmentDetails = {
            ...(o.dispatchDetails || {
              fulfillmentType: 'express_partner',
              carrier: 'Shiprocket',
              isCod,
              codAmountToCollect: isCod ? o.finalTotal : 0,
              codCollectedStatus: isCod ? 'pending' : 'collected',
            }),
            awbNumber: syncResult.awbCode,
            carrier: (syncResult.carrier as ExpressCarrierName) || o.dispatchDetails?.carrier || 'Shiprocket',
            trackingUrl: syncResult.trackingUrl,
            estimatedDeliveryDate: syncResult.estimatedDeliveryDate,
            codCollectedStatus: isCod
              ? isDelivered
                ? 'collected'
                : syncResult.mappedCodStatus || o.dispatchDetails?.codCollectedStatus || 'pending'
              : 'collected',
          };

          return {
            ...o,
            orderStatus: newStatus,
            paymentStatus: isDelivered && isCod ? 'verified_paid' : o.paymentStatus,
            dispatchDetails: updatedDispatch,
            statusHistory: [...o.statusHistory, newHistoryItem],
          };
        })
      );

      return {
        success: true,
        message: `Order ${orderId} synced with Shiprocket! Current status: ${syncResult.carrierStatus} (${syncResult.statusLabel}).`,
        syncResult,
      };
    } catch (err: any) {
      return {
        success: false,
        message: err.message || 'Failed to synchronize with Shiprocket API.',
      };
    }
  };

  const recordCodCollection = (
    orderId: string,
    collectedAmount: number,
    method: 'cash' | 'doorstep_upi_qr',
    collectorName: string,
    notes?: string
  ) => {
    let orderFound = false;

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        orderFound = true;

        const timestamp = new Date().toISOString();
        const updatedDispatch: ExpressShipmentDetails | undefined = o.dispatchDetails
          ? {
              ...o.dispatchDetails,
              codCollectedStatus: 'collected',
              codCollectedAt: timestamp,
              codCollectedMethod: method,
              codCollectorName: collectorName,
              codReferenceNotes: notes,
            }
          : undefined;

        // If collected by an in-house rider in physical cash, increment rider's cash-in-hand
        if (method === 'cash' && o.dispatchDetails?.riderId) {
          const riderId = o.dispatchDetails.riderId;
          setRidersList((prevRiders) =>
            prevRiders.map((r) =>
              r.id === riderId ? { ...r, codCashInHand: r.codCashInHand + collectedAmount } : r
            )
          );
        }

        const newHistoryItem: OrderStatusHistoryItem = {
          status: 'delivered',
          timestamp,
          note: `COD Payment of ${formatINR(collectedAmount)} collected via ${method === 'cash' ? 'Cash' : 'Doorstep UPI QR'} by ${collectorName}. Order delivered.`,
          updatedBy: collectorName,
        };

        return {
          ...o,
          orderStatus: 'delivered',
          paymentStatus: 'verified_paid',
          paymentDetails: {
            transactionId: `COD-${Date.now()}-${method.toUpperCase()}`,
            paidAt: timestamp,
            verifiedBy: `${collectorName} (Doorstep Verification)`,
          },
          deliveryProof: {
            note: notes || 'Delivered with COD collection confirmed',
            collectedAmount,
            receiverName: o.customer.name,
            timestamp,
          },
          dispatchDetails: updatedDispatch,
          statusHistory: [...o.statusHistory, newHistoryItem],
        };
      })
    );

    if (!orderFound) return { success: false, message: 'Order not found.' };
    return { success: true, message: `COD collection of ${formatINR(collectedAmount)} recorded! Order marked as Delivered.` };
  };

  const submitRiderCashRemittance = (payload: {
    riderId: string;
    amount: number;
    submissionMethod: 'cash_deposit' | 'upi_qr';
    outletId: string;
    orderIds?: string[];
    qrDataUrl?: string;
    customCode?: string;
    upiUtrRef?: string;
    notes?: string;
  }) => {
    const rider = ridersList.find((r) => r.id === payload.riderId) || ridersList[0];
    if (!rider) return { success: false, message: 'Rider not found.' };

    // Strict Rider COD Ownership Isolation: riders can ONLY submit remittances for their own COD wallet
    const depositPerm = checkPermission('rider_portal', 'create', {
      department: 'delivery',
      ownerRiderId: rider.id,
    });
    const financeOverride = checkPermission('finance', 'manage');
    if (!depositPerm.allowed && !financeOverride.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'rider_portal.submit_cod_remittance',
        module: 'rider_portal',
        recordRef: rider.id,
        status: 'denied',
        detail: depositPerm.reason,
      });
      return { success: false, message: depositPerm.reason };
    }

    const currentCash = Math.max(0, Math.round(rider.codCashInHand || 0));
    const depositedAmount = Math.round(Number(payload.amount) || 0);

    if (currentCash <= 0) {
      return {
        success: false,
        message: 'Zero COD cash in hand. Rider can only deposit collected COD amounts.',
      };
    }

    if (!Number.isFinite(depositedAmount) || depositedAmount <= 0) {
      return {
        success: false,
        message: 'Deposit amount must be greater than ₹0.',
      };
    }

    // Strict COD-only cap: never allow depositing more than collected COD in hand
    if (depositedAmount > currentCash) {
      return {
        success: false,
        message: `Deposit blocked: Requested ${formatINR(depositedAmount)} exceeds rider's collected COD balance of ${formatINR(currentCash)}.`,
      };
    }

    // Strict Physical Cash Deposit rule: ₹100 currency note multiples only (e.g. ₹1,258 COD -> max ₹1,200 Cash; ₹58 via Dynamic QR)
    if (payload.submissionMethod === 'cash_deposit') {
      const maxCashDeposit = Math.floor(currentCash / 100) * 100;
      if (maxCashDeposit < 100) {
        return {
          success: false,
          message: `COD balance (${formatINR(currentCash)}) is below ₹100. Please use Dynamic QR Code Payment to settle the exact ${formatINR(currentCash)} COD amount.`,
        };
      }
      if (depositedAmount % 100 !== 0) {
        return {
          success: false,
          message: `Cash Deposit accepts ₹100 note multiples only (max ${formatINR(maxCashDeposit)} for your ${formatINR(currentCash)} COD balance). Pay the remaining ${formatINR(currentCash - maxCashDeposit)} or full ${formatINR(currentCash)} using Dynamic QR Code!`,
        };
      }
      if (depositedAmount > maxCashDeposit) {
        return {
          success: false,
          message: `Maximum Cash Deposit allowed for ${formatINR(currentCash)} COD is ${formatINR(maxCashDeposit)}. Use Dynamic QR Code to pay the remaining ${formatINR(currentCash - maxCashDeposit)}!`,
        };
      }
    }

    const targetOutlet = outlets.find((o) => o.id === payload.outletId) || outlets[0];
    const remittanceId = `REMIT-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const cleanCustomCode = payload.customCode?.replace(/\D/g, '');
    const remittanceCode =
      cleanCustomCode && cleanCustomCode.length === 8
        ? cleanCustomCode
        : Math.floor(10000000 + Math.random() * 90000000).toString(); // 8-digit verification code

    const remainingCash = Math.max(0, currentCash - depositedAmount);
    const nowIso = new Date().toISOString();
    const generatedUtr =
      payload.submissionMethod === 'upi_qr'
        ? payload.upiUtrRef?.trim() || `UPIQR${Date.now().toString().slice(-8)}`
        : undefined;

    const newSubmission: RiderRemittanceSubmission = {
      id: remittanceId,
      riderId: rider.id,
      riderName: rider.name,
      riderPhone: rider.phone,
      amount: depositedAmount,
      submissionMethod: payload.submissionMethod,
      status: 'pending_approval',
      remittanceCode,
      notes: payload.notes,
      qrDataUrl: payload.qrDataUrl,
      qrPayload: `je://remit?id=${remittanceId}&rider=${encodeURIComponent(rider.name)}&amount=${depositedAmount}&code=${remittanceCode}`,
      orderIds: payload.orderIds || [],
      outletId: targetOutlet?.id || 'out_nalasopara_01',
      outletName: targetOutlet?.name || 'Flagship Store',
      submittedAt: nowIso,
      receiptNumber: `RCPT-${remittanceCode.slice(-6)}`,
      upiUtrRef: generatedUtr,
      financePopupAcknowledged: false,
      financeNotifiedAt: nowIso,
      codBalanceBefore: currentCash,
      codBalanceAfter: remainingCash,
    };

    // Immediately deduct deposited amount from rider's cash-in-hand so remaining outstanding balance updates live
    setRidersList((prev) =>
      prev.map((r) =>
        r.id === rider.id
          ? { ...r, codCashInHand: remainingCash }
          : r
      )
    );

    setRiderRemittances((prev) => [newSubmission, ...prev]);

    const methodNotice =
      payload.submissionMethod === 'upi_qr'
        ? `Dynamic QR COD Payment of ${formatINR(depositedAmount)} (UTR: ${generatedUtr}) sent with live alert popup to Finance Dashboard! Remaining COD in Hand: ${formatINR(remainingCash)}.`
        : `Cash Deposit Code (${remittanceCode}) created for ${formatINR(depositedAmount)} (₹100 note multiple). Remaining COD in Hand: ${formatINR(remainingCash)}${remainingCash > 0 ? ' — settle remaining amount via Dynamic QR Code!' : ''}`;

    return {
      success: true,
      message: methodNotice,
      remittance: newSubmission,
    };
  };

  const approveRiderCashRemittance = (
    remittanceIdOrCode: string,
    approvedBy: string,
    notes?: string
  ) => {
    const financeApprove = checkPermission('finance', 'approve', { department: 'finance' });
    if (!financeApprove.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'finance.approve_rider_cod',
        module: 'finance',
        recordRef: remittanceIdOrCode,
        status: 'denied',
        detail: financeApprove.reason,
      });
      return {
        success: false,
        message: `Access Denied: ${financeApprove.reason}`,
      };
    }

    const cleanLookup = remittanceIdOrCode.trim().replace(/\s+/g, '').toLowerCase();
    const targetSubmission = riderRemittances.find(
      (r) =>
        r.id.toLowerCase() === cleanLookup ||
        r.remittanceCode.replace(/\s+/g, '').toLowerCase() === cleanLookup
    );

    if (!targetSubmission) {
      return {
        success: false,
        message: `No cash deposit request found matching 8-digit code or ID "${remittanceIdOrCode}". Please check the 8-digit code and try again.`,
      };
    }

    if (targetSubmission.status === 'approved') {
      return {
        success: false,
        message: `Code ${targetSubmission.remittanceCode} (${formatINR(targetSubmission.amount)}) has already been approved by ${targetSubmission.approvedBy || 'Finance'}.`,
      };
    }

    const approvedTimestamp = new Date().toISOString();
    const updatedRemittance: RiderRemittanceSubmission = {
      ...targetSubmission,
      status: 'approved',
      approvedAt: approvedTimestamp,
      approvedBy,
      financePopupAcknowledged: true,
      approvalNotes:
        notes ||
        `8-digit code (${targetSubmission.remittanceCode}) verified & ${
          targetSubmission.submissionMethod === 'upi_qr' ? 'Dynamic QR UPI payment' : 'cash deposit'
        } approved by ${approvedBy}.`,
    };

    setRiderRemittances((prev) =>
      prev.map((r) => (r.id === targetSubmission.id ? updatedRemittance : r))
    );

    const remittedAmount = targetSubmission.amount;
    const targetRiderId = targetSubmission.riderId;

    // Update covered orders to 'remitted'
    const coveredOrderIds = targetSubmission.orderIds || [];
    setOrders((prev) =>
      prev.map((o) => {
        if (
          coveredOrderIds.includes(o.id) ||
          (o.dispatchDetails?.riderId === targetRiderId && o.dispatchDetails.codCollectedStatus === 'collected')
        ) {
          if (o.dispatchDetails) {
            return {
              ...o,
              dispatchDetails: {
                ...o.dispatchDetails,
                codCollectedStatus: 'remitted',
                riderRemittanceId: targetSubmission.id,
                riderRemittedAt: approvedTimestamp,
              },
            };
          }
        }
        return o;
      })
    );

    logRbacAudit({
      eventType: 'approval_action',
      action: 'finance.approve_rider_cod',
      module: 'finance',
      recordRef: `${targetSubmission.id} (${formatINR(remittedAmount)})`,
      status: 'success',
      detail: `Approved ${targetSubmission.submissionMethod} COD remittance of ${formatINR(remittedAmount)} for ${targetSubmission.riderName}.`,
    });

    return {
      success: true,
      message: `Code ${targetSubmission.remittanceCode} verified! ${
        targetSubmission.submissionMethod === 'upi_qr' ? 'Dynamic QR payment' : 'Cash deposit'
      } of ${formatINR(remittedAmount)} from ${targetSubmission.riderName} APPROVED by ${approvedBy}.`,
      remittance: updatedRemittance,
    };
  };

  const rejectRiderCashRemittance = (remittanceId: string, reason: string, rejectedBy: string) => {
    const financeReject = checkPermission('finance', 'reject', { department: 'finance' });
    if (!financeReject.allowed) {
      logRbacAudit({
        eventType: 'unauthorized_access',
        action: 'finance.reject_rider_cod',
        module: 'finance',
        recordRef: remittanceId,
        status: 'denied',
        detail: financeReject.reason,
      });
      return {
        success: false,
        message: `Access Denied: ${financeReject.reason}`,
      };
    }

    const target = riderRemittances.find((r) => r.id === remittanceId);
    if (!target || target.status !== 'pending_approval') {
      return { success: false, message: 'Pending remittance not found or already processed.' };
    }

    // Restore deducted COD balance back to rider's wallet on rejection so cash accounting stays exact
    setRidersList((prev) =>
      prev.map((r) =>
        r.id === target.riderId
          ? { ...r, codCashInHand: Math.max(0, (r.codCashInHand || 0) + target.amount) }
          : r
      )
    );

    setRiderRemittances((prev) =>
      prev.map((r) =>
        r.id === remittanceId
          ? {
              ...r,
              status: 'rejected',
              financePopupAcknowledged: true,
              approvalNotes: `Rejected by ${rejectedBy}: ${reason}`,
            }
          : r
      )
    );
    logRbacAudit({
      eventType: 'rejection_action',
      action: 'finance.reject_rider_cod',
      module: 'finance',
      recordRef: `${remittanceId} (${formatINR(target.amount)})`,
      status: 'success',
      detail: `Rejected COD remittance ${remittanceId} for ${target.riderName}. Reason: ${reason}`,
    });
    return {
      success: true,
      message: `Remittance ${remittanceId} rejected. ${formatINR(target.amount)} restored to ${target.riderName}'s COD wallet.`,
    };
  };

  const acknowledgeFinanceRemittancePopup = (remittanceId: string) => {
    setRiderRemittances((prev) =>
      prev.map((r) =>
        r.id === remittanceId ? { ...r, financePopupAcknowledged: true } : r
      )
    );
  };

  const recordCarrierCodSettlement = (payload: {
    carrier: ExpressCarrierName;
    bankUtrNumber: string;
    settlementDate: string;
    grossCodCollected: number;
    carrierDeductions: number;
    netAmountCredited: number;
    orderIds: string[];
    awbNumbers: string[];
    settledBy: string;
    reconciliationNotes?: string;
  }) => {
    const settlementId = `SETTLE-${payload.carrier.toUpperCase().slice(0, 3)}-${Date.now().toString().slice(-4)}`;

    const newSettlement: CarrierCodSettlement = {
      id: settlementId,
      carrier: payload.carrier,
      bankUtrNumber: payload.bankUtrNumber,
      settlementDate: payload.settlementDate,
      grossCodCollected: payload.grossCodCollected,
      carrierDeductions: payload.carrierDeductions,
      netAmountCredited: payload.netAmountCredited,
      orderIds: payload.orderIds,
      awbNumbers: payload.awbNumbers,
      status: 'verified_settled',
      settledBy: payload.settledBy,
      reconciliationNotes: payload.reconciliationNotes,
      createdAt: new Date().toISOString(),
    };

    setCarrierSettlements((prev) => [newSettlement, ...prev]);

    // Update all matching orders to 'settled_to_admin'
    const targetOrderIds = payload.orderIds;
    setOrders((prev) =>
      prev.map((o) => {
        if (targetOrderIds.includes(o.id)) {
          const timestamp = new Date().toISOString();
          const updatedDispatch: ExpressShipmentDetails | undefined = o.dispatchDetails
            ? {
                ...o.dispatchDetails,
                codCollectedStatus: 'settled_to_admin',
                carrierSettlementId: settlementId,
                carrierSettlementUtr: payload.bankUtrNumber,
                carrierSettledAt: timestamp,
              }
            : undefined;

          const newHistoryItem: OrderStatusHistoryItem = {
            status: o.orderStatus,
            timestamp,
            note: `COD of ${formatINR(o.finalTotal)} settled by ${payload.carrier} to Admin Bank A/c (UTR: ${payload.bankUtrNumber}). Verified by ${payload.settledBy}.`,
            updatedBy: payload.settledBy,
          };

          return {
            ...o,
            dispatchDetails: updatedDispatch,
            statusHistory: [...o.statusHistory, newHistoryItem],
          };
        }
        return o;
      })
    );

    return {
      success: true,
      message: `Carrier COD Settlement of ${formatINR(payload.netAmountCredited)} from ${payload.carrier} recorded (UTR: ${payload.bankUtrNumber})! ${payload.orderIds.length} orders marked as Settled.`,
    };
  };

  const updateDeliveryPartnerConfig = (partnerId: string, updates: Partial<DeliveryPartnerAccount>) => {
    setDeliveryPartners((prev) =>
      prev.map((dp) => (dp.id === partnerId ? { ...dp, ...updates } : dp))
    );
    return { success: true, message: 'Delivery partner configuration updated successfully.' };
  };

  const addInHouseRider = (rider: InHouseRider) => {
    const dup = findPlatformDuplicateIdentity({
      phones: [{ value: rider.phone, label: 'mobile number' }],
      emails: [{ value: rider.email, label: 'email ID' }],
      documents: [
        { value: rider.aadharNumber, label: 'Aadhaar Number' },
        { value: rider.panNumber, label: 'PAN Number' },
      ],
    });
    if (dup.duplicate) {
      return {
        success: false,
        message:
          dup.message ||
          'This mobile number, email ID, or document ID is already registered with another account.',
      };
    }

    setRidersList((prev) => [...prev, rider]);
    return { success: true, message: `Rider ${rider.name} added to local fleet.` };
  };

  const onboardNewRider = (riderData: {
    name: string;
    phone: string;
    email?: string;
    password?: string;
    vehicleNo: string;
    outletId: string;
    outletName: string;
    state?: string;
    district?: string;
    aadharNumber: string;
    panNumber: string;
    bankAccountNo: string;
    ifscCode: string;
    selfieUrl?: string;
  }) => {
    const resolvedEmail =
      riderData.email?.trim() ||
      `${riderData.name.toLowerCase().replace(/\s+/g, '.')}@javed-electronics.in`;

    const dup = findPlatformDuplicateIdentity({
      phones: [{ value: riderData.phone, label: 'mobile number' }],
      emails: [{ value: resolvedEmail, label: 'email ID' }],
      documents: [
        { value: riderData.aadharNumber, label: 'Aadhaar Number' },
        { value: riderData.panNumber, label: 'PAN Number' },
      ],
    });
    if (dup.duplicate) {
      return {
        success: false,
        message:
          dup.message ||
          'This mobile number, email ID, or document ID is already registered with another account.',
      };
    }

    const newId = `rider-${Date.now().toString().slice(-4)}`;
    const newRider: InHouseRider = {
      id: newId,
      name: riderData.name,
      phone: riderData.phone,
      email: resolvedEmail,
      password: hashAccountPassword(riderData.password || generateTemporaryOperationalPassword('RDR')),
      vehicleNo: riderData.vehicleNo,
      outletId: riderData.outletId,
      outletName: riderData.outletName,
      state: riderData.state,
      district: riderData.district,
      status: 'available',
      isOnline: true,
      activeDeliveriesCount: 0,
      codCashInHand: 0,
      aadharNumber: riderData.aadharNumber,
      panNumber: riderData.panNumber,
      bankAccountNo: riderData.bankAccountNo,
      ifscCode: riderData.ifscCode,
      selfieUrl: riderData.selfieUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
      earnings: {
        orderEarnings: 0,
        distanceEarnings: 0,
        slotEarnings: 0,
        incentiveEarnings: 0,
        surgeEarnings: 0,
        milestoneEarnings: 0,
        totalEarnings: 0,
      },
    };

    setRidersList((prev) => [newRider, ...prev]);

    if (riderData.email && riderData.password) {
      setAccounts((prev) => {
        const exists = prev.some((a) => a.email.toLowerCase() === riderData.email!.toLowerCase());
        if (exists) return prev;
        return [
          ...prev,
          {
            id: `acc_${Date.now()}`,
            name: riderData.name,
            email: riderData.email!,
            phone: riderData.phone,
            password: hashAccountPassword(riderData.password!),
            role: 'delivery_staff' as Role,
            outletId: riderData.outletId,
            outletName: riderData.outletName,
            state: riderData.state,
            district: riderData.district,
            createdAt: new Date().toISOString(),
            isActive: true,
            twoFactorSecret: 'JVEDRIDERAUTHKEY2026',
            twoFactorEnabled: false,
          },
        ];
      });
    }

    return {
      success: true,
      message: `Rider ${riderData.name} onboarded successfully with Aadhar, PAN, bank account & live selfie!`,
      rider: newRider,
    };
  };

  const transferRiderStore = (riderId: string, targetOutletId: string, targetOutletName: string) => {
    setRidersList((prev) =>
      prev.map((r) => {
        if (r.id !== riderId) return r;
        return {
          ...r,
          outletId: targetOutletId,
          outletName: targetOutletName,
          pendingStoreTransfer: undefined,
        };
      })
    );
    return {
      success: true,
      message: `Rider transferred to ${targetOutletName}.`,
    };
  };

  const requestRiderStoreTransfer = (riderId: string, targetOutletId: string, targetOutletName: string, reason: string) => {
    setRidersList((prev) =>
      prev.map((r) => {
        if (r.id !== riderId) return r;
        return {
          ...r,
          pendingStoreTransfer: {
            targetOutletId,
            targetOutletName,
            reason,
            requestedAt: new Date().toISOString(),
            status: 'pending',
          },
        };
      })
    );
    return {
      success: true,
      message: `Transfer request to ${targetOutletName} submitted for store admin approval.`,
    };
  };

  const approveRiderStoreTransfer = (riderId: string) => {
    let targetName = '';
    setRidersList((prev) =>
      prev.map((r) => {
        if (r.id !== riderId || !r.pendingStoreTransfer) return r;
        targetName = r.pendingStoreTransfer.targetOutletName;
        return {
          ...r,
          outletId: r.pendingStoreTransfer.targetOutletId,
          outletName: r.pendingStoreTransfer.targetOutletName,
          pendingStoreTransfer: {
            ...r.pendingStoreTransfer,
            status: 'approved',
            reviewNotes: 'Store transfer approved by Store Admin.',
          },
        };
      })
    );
    return {
      success: true,
      message: `Store transfer approved! Rider is now assigned to ${targetName}.`,
    };
  };

  const rejectRiderStoreTransfer = (riderId: string, reviewNotes?: string) => {
    setRidersList((prev) =>
      prev.map((r) => {
        if (r.id !== riderId || !r.pendingStoreTransfer) return r;
        return {
          ...r,
          pendingStoreTransfer: {
            ...r.pendingStoreTransfer,
            status: 'rejected',
            reviewNotes: reviewNotes || 'Transfer request declined due to store coverage needs.',
          },
        };
      })
    );
    return {
      success: true,
      message: `Store transfer request declined.`,
    };
  };

  const toggleRiderOnlineStatus = (riderId: string, isOnline: boolean) => {
    setRidersList((prev) =>
      prev.map((r) => {
        if (r.id !== riderId) return r;
        return {
          ...r,
          isOnline,
          status: isOnline ? (r.activeDeliveriesCount > 0 ? 'on_delivery' : 'available') : 'off_duty',
        };
      })
    );
  };

  const autoAssignOrdersToRiders = () => {
    const unassignedOrders = orders.filter(
      (o) =>
        (o.orderStatus === 'confirmed' || o.orderStatus === 'processing') &&
        (!o.dispatchDetails?.riderId || o.dispatchDetails.serviceType === 'same_day_hyperlocal')
    );

    const onlineRiders = ridersList.filter((r) => r.isOnline && r.status !== 'off_duty');

    if (onlineRiders.length === 0) {
      return {
        success: false,
        message: 'No riders are currently ONLINE. Riders must switch their ID to Online to receive auto-assigned orders.',
        count: 0,
      };
    }

    if (unassignedOrders.length === 0) {
      return {
        success: true,
        message: 'All confirmed orders are currently assigned or already out for delivery.',
        count: 0,
      };
    }

    let assignedCount = 0;
    const nowIso = new Date().toISOString();

    setOrders((prevOrders) => {
      let riderIdx = 0;
      return prevOrders.map((ord) => {
        if (
          (ord.orderStatus === 'confirmed' || ord.orderStatus === 'processing') &&
          (!ord.dispatchDetails?.riderId || ord.dispatchDetails.serviceType === 'same_day_hyperlocal')
        ) {
          const selectedRider = onlineRiders[riderIdx % onlineRiders.length];
          riderIdx++;
          assignedCount++;

          const updatedDispatch: ExpressShipmentDetails = {
            fulfillmentType: 'rider',
            carrier: 'Other',
            awbNumber: `JE-LOCAL-${Date.now().toString().slice(-6)}-${assignedCount}`,
            trackingUrl: `/delivery`,
            assignedAt: nowIso,
            dispatchedAt: nowIso,
            serviceType: 'same_day_hyperlocal',
            riderId: selectedRider.id,
            riderName: selectedRider.name,
            riderPhone: selectedRider.phone,
            riderVehicleNo: selectedRider.vehicleNo,
            riderOtp: Math.floor(1000 + Math.random() * 9000).toString(),
            isCod: ord.paymentMethod === 'cod',
            codAmountToCollect: ord.paymentMethod === 'cod' ? ord.finalTotal : 0,
            codCollectedStatus: 'pending',
          };

          return {
            ...ord,
            orderStatus: 'out_for_delivery' as OrderStatus,
            dispatchDetails: updatedDispatch,
            statusHistory: [
              ...(ord.statusHistory || []),
              {
                status: 'out_for_delivery' as OrderStatus,
                timestamp: nowIso,
                note: `Order auto-assigned to rider ${selectedRider.name} (${selectedRider.vehicleNo}).`,
                updatedBy: 'Auto-Assignment Dispatch Engine',
              },
            ],
          };
        }
        return ord;
      });
    });

    setRidersList((prev) =>
      prev.map((r) => {
        if (!r.isOnline) return r;
        return {
          ...r,
          activeDeliveriesCount: r.activeDeliveriesCount + 1,
          status: 'on_delivery',
        };
      })
    );

    return {
      success: true,
      message: `Auto-assigned ${assignedCount} order(s) one-by-one to online riders!`,
      count: assignedCount,
    };
  };

  const requestOrderRto = (orderId: string, rtoPayload: OrderRtoDetails) => {
    const targetIdClean = orderId.trim().toLowerCase();
    const order = orders.find((o) => o.id === orderId || o.id.trim().toLowerCase() === targetIdClean);
    if (!order) return { success: false, message: `Order #${orderId} not found.` };

    const nowIso = new Date().toISOString();
    const reasonText =
      rtoPayload.reasonText ||
      (rtoPayload.reason === 'customer_not_answering'
        ? 'Customer Not Answering Call (Multiple Attempts Made)'
        : rtoPayload.reason === 'address_not_found'
        ? 'Customer Address Not Found / Unreachable Location'
        : rtoPayload.reason === 'wrong_address'
        ? 'Wrong Delivery Address Provided by Customer'
        : rtoPayload.reason === 'wrong_order_placed'
        ? 'Wrong Order Placed / Customer Ordered by Mistake'
        : rtoPayload.reason === 'customer_not_accepting' || rtoPayload.reason === 'customer_refused'
        ? 'Customer Refused at Doorstep / Not Accepting'
        : rtoPayload.reason === 'customer_rescheduled_cancel'
        ? 'Customer Requested Rescheduling / Cancellation'
        : String(rtoPayload.reason).replace(/_/g, ' '));

    const riderName =
      rtoPayload.requestedByRiderName ||
      rtoPayload.riderName ||
      order.deliveryStaffName ||
      'Rider';

    const cleanRtoPayload: OrderRtoDetails = {
      ...rtoPayload,
      reasonText,
      requestedAt: nowIso,
      status: 'pending_store_approval',
      riderName,
      requestedByRiderName: riderName,
      riderNotes: rtoPayload.riderNotes || rtoPayload.notes || '',
    };

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId && o.id.trim().toLowerCase() !== targetIdClean) return o;
        return {
          ...o,
          orderStatus: 'return_requested' as OrderStatus,
          rtoRequest: cleanRtoPayload,
          statusHistory: [
            ...(o.statusHistory || []),
            {
              status: 'return_requested' as OrderStatus,
              timestamp: nowIso,
              note: `Rider ${riderName} requested RTO: ${reasonText}. Notes: ${cleanRtoPayload.riderNotes || 'Customer unreachable'}. Awaiting Store Manager / Admin approval.`,
              updatedBy: riderName,
            },
          ],
        };
      })
    );

    return {
      success: true,
      message: `RTO Request submitted for #${orderId} to Store Admin. Please wait for store approval.`,
    };
  };

  const reviewOrderRto = (orderId: string, decision: 'approved' | 'rejected', reviewNotes?: string) => {
    const targetIdClean = orderId.trim().toLowerCase();
    const order = orders.find((o) => o.id === orderId || o.id.trim().toLowerCase() === targetIdClean);
    if (!order || !order.rtoRequest) return { success: false, message: 'Order or RTO request not found.' };

    const nowIso = new Date().toISOString();
    const isApproved = decision === 'approved';

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId && o.id.trim().toLowerCase() !== targetIdClean) return o;
        return {
          ...o,
          orderStatus: isApproved ? ('returned' as OrderStatus) : ('out_for_delivery' as OrderStatus),
          rtoRequest: {
            ...o.rtoRequest!,
            status: decision,
            reviewedBy: 'Store Admin',
            reviewNotes:
              reviewNotes ||
              (isApproved
                ? 'RTO Approved by Store. Item returned to store shelf inventory.'
                : 'RTO Declined by Store. Customer contacted by support, re-attempt delivery!'),
            adminNotes:
              reviewNotes ||
              (isApproved
                ? 'Package verified & accepted back into store inventory.'
                : 'Customer contacted and available at address. Re-attempt delivery immediately.'),
            reviewedAt: nowIso,
          },
          statusHistory: [
            ...(o.statusHistory || []),
            {
              status: isApproved ? ('returned' as OrderStatus) : ('out_for_delivery' as OrderStatus),
              timestamp: nowIso,
              note: isApproved
                ? `RTO Approved by Store Admin. Reason: ${o.rtoRequest?.reasonText || o.rtoRequest?.reason}. Notes: ${reviewNotes || 'Package restocked to store'}.`
                : `RTO Request REJECTED by Store Admin. Re-attempt delivery: ${reviewNotes || 'Customer available at home.'}`,
              updatedBy: 'Store Admin',
            },
          ],
        };
      })
    );

    if (isApproved) {
      // Restock items into store onHand inventory
      setProducts((prev) =>
        prev.map((p) => {
          const item = order.items.find((i) => i.productId === p.id);
          if (!item) return p;
          const qty = item.activeQuantity !== undefined ? item.activeQuantity : item.quantity;
          return {
            ...p,
            stock: {
              ...p.stock,
              onHand: p.stock.onHand + qty,
              reserved: Math.max(0, p.stock.reserved - qty),
            },
          };
        })
      );

      setStockMovements((prev) => [
        ...order.items.map((item) => {
          const qty = item.activeQuantity !== undefined ? item.activeQuantity : item.quantity;
          return {
            id: `sm-rto-${Date.now()}-${item.productId}`,
            productId: item.productId,
            productName: item.productName,
            type: 'returned' as const,
            quantity: qty,
            previousStock: 0,
            newStock: qty,
            referenceId: order.id,
            note: `RTO Restock: Returned package received back at store shelf (${reviewNotes || 'RTO Approved'})`,
            timestamp: nowIso,
            staffName: 'Store Admin',
            outletId: order.outletId,
          };
        }),
        ...prev,
      ]);
    }

    return {
      success: true,
      message: isApproved
        ? `RTO approved! Order marked as Returned and items restocked to store inventory.`
        : `RTO rejected. Rider notified via delivery popup to re-attempt doorstep handover.`,
    };
  };

  // ============================================================================
  // RIDER EARNING STRUCTURE, SLOT MANAGEMENT (CREATE/EDIT/DELETE) & PAYOUT MODULE
  // ============================================================================

  const updateRiderEarningStructure = (updates: Partial<RiderEarningStructure>, updatedBy?: string) => {
    setRiderEarningStructure((prev) => ({
      ...prev,
      ...updates,
      updatedAt: new Date().toISOString(),
      updatedBy: updatedBy || `${currentUser.name} (${currentRole.replace('_', ' ')})`,
    }));
    return {
      success: true,
      message: 'Rider Earning Structure & Rate Card updated successfully!',
    };
  };

  const recalculateAllRidersEarningsFromStructure = () => {
    const struct = riderEarningStructure;
    setRidersList((prev) =>
      prev.map((r) => {
        const ordersDone = r.completedOrdersCount || Math.max(10, Math.round((r.earnings?.orderEarnings || 600) / 50));
        const extraKm = r.totalDistanceKm || Math.max(12, Math.round((r.earnings?.distanceEarnings || 160) / 8));
        const bookedIds = r.bookedSlotIds || [];
        const enrolledSlots = riderSlots.filter(
          (s) => s.enrolledRiderIds.includes(r.id) || bookedIds.includes(s.id)
        );

        const orderPay = Math.round(ordersDone * struct.baseOrderFee);
        const distPay = Math.round(extraKm * struct.perKmRate);

        const slotPay =
          enrolledSlots.length > 0
            ? enrolledSlots.reduce((sum, s) => sum + s.slotBasePay, 0)
            : (r.completedSlotsCount || 1) * struct.defaultSlotBaseGuarantee;

        // Evaluate highest daily incentive tier achieved
        const sortedTiers = [...struct.dailyIncentiveTiers].sort((a, b) => b.minOrders - a.minOrders);
        const matchedTier = sortedTiers.find((t) => ordersDone >= t.minOrders);
        const incentivePay = matchedTier ? matchedTier.bonusAmount : 0;

        // Evaluate surge pay
        let surgeRate = 0;
        if (struct.surgeConfig.isSurgeActive) {
          if (struct.surgeConfig.activeSurgeType === 'rain_monsoon') {
            surgeRate = struct.surgeConfig.rainSurgePerOrder;
          } else if (struct.surgeConfig.activeSurgeType === 'festival_mega') {
            surgeRate = struct.surgeConfig.festivalSurgePerOrder;
          } else {
            surgeRate = struct.surgeConfig.peakHourSurgePerOrder;
          }
        }
        const surgeOrdersCount = Math.max(3, Math.round(ordersDone * 0.4));
        const surgePay = Math.round(surgeOrdersCount * surgeRate);

        // Evaluate milestone pay
        const sortedMilestones = [...struct.milestoneTiers].sort((a, b) => b.targetOrders - a.targetOrders);
        // Scale weekly orders estimate
        const weeklyOrdersEst = ordersDone * 2;
        const matchedMilestone = sortedMilestones.find((m) => weeklyOrdersEst >= m.targetOrders);
        const milestonePay = matchedMilestone ? matchedMilestone.rewardAmount : 0;

        const totalPay = orderPay + distPay + slotPay + incentivePay + surgePay + milestonePay;

        return {
          ...r,
          completedOrdersCount: ordersDone,
          totalDistanceKm: extraKm,
          earnings: {
            orderEarnings: orderPay,
            distanceEarnings: distPay,
            slotEarnings: slotPay,
            incentiveEarnings: incentivePay,
            surgeEarnings: surgePay,
            milestoneEarnings: milestonePay,
            totalEarnings: totalPay,
            orderBased: orderPay,
            distanceBased: distPay,
            slotBased: slotPay,
            incentiveBased: incentivePay,
            surgeBased: surgePay,
            milestoneBased: milestonePay,
            total: totalPay,
          },
        };
      })
    );

    return {
      success: true,
      message: `Recalculated all ${ridersList.length} riders' earnings using the active Earning Structure Rate Card!`,
    };
  };

  const updateIndividualRiderEarnings = (
    riderId: string,
    earningsUpdate: {
      slotEarnings: number;
      orderEarnings: number;
      distanceEarnings: number;
      incentiveEarnings: number;
      surgeEarnings: number;
      milestoneEarnings: number;
    }
  ) => {
    const total =
      Number(earningsUpdate.slotEarnings || 0) +
      Number(earningsUpdate.orderEarnings || 0) +
      Number(earningsUpdate.distanceEarnings || 0) +
      Number(earningsUpdate.incentiveEarnings || 0) +
      Number(earningsUpdate.surgeEarnings || 0) +
      Number(earningsUpdate.milestoneEarnings || 0);

    let riderName = 'Rider';
    setRidersList((prev) =>
      prev.map((r) => {
        if (r.id !== riderId) return r;
        riderName = r.name;
        return {
          ...r,
          earnings: {
            slotEarnings: Number(earningsUpdate.slotEarnings || 0),
            orderEarnings: Number(earningsUpdate.orderEarnings || 0),
            distanceEarnings: Number(earningsUpdate.distanceEarnings || 0),
            incentiveEarnings: Number(earningsUpdate.incentiveEarnings || 0),
            surgeEarnings: Number(earningsUpdate.surgeEarnings || 0),
            milestoneEarnings: Number(earningsUpdate.milestoneEarnings || 0),
            totalEarnings: total,
            slotBased: Number(earningsUpdate.slotEarnings || 0),
            orderBased: Number(earningsUpdate.orderEarnings || 0),
            distanceBased: Number(earningsUpdate.distanceEarnings || 0),
            incentiveBased: Number(earningsUpdate.incentiveEarnings || 0),
            surgeBased: Number(earningsUpdate.surgeEarnings || 0),
            milestoneBased: Number(earningsUpdate.milestoneEarnings || 0),
            total,
          },
        };
      })
    );

    return {
      success: true,
      message: `Updated earning breakdown for ${riderName} (New Total: ${formatINR(total)}).`,
    };
  };

  const createRiderSlot = (
    slotData: Omit<RiderDeliverySlot, 'id' | 'createdAt' | 'enrolledRiderIds'> & { enrolledRiderIds?: string[] }
  ) => {
    const newSlot: RiderDeliverySlot = {
      ...slotData,
      id: `slot-${Date.now().toString().slice(-5)}`,
      enrolledRiderIds: slotData.enrolledRiderIds || [],
      createdAt: new Date().toISOString(),
    };

    setRiderSlots((prev) => [newSlot, ...prev]);
    return {
      success: true,
      message: `Delivery Slot "${newSlot.title}" (${newSlot.startTime} - ${newSlot.endTime}) created!`,
      slot: newSlot,
    };
  };

  const updateRiderSlot = (slotId: string, updates: Partial<RiderDeliverySlot>) => {
    let slotTitle = '';
    setRiderSlots((prev) =>
      prev.map((s) => {
        if (s.id !== slotId) return s;
        slotTitle = updates.title || s.title;
        return { ...s, ...updates };
      })
    );
    return {
      success: true,
      message: `Slot "${slotTitle || slotId}" updated successfully.`,
    };
  };

  const deleteRiderSlot = (slotId: string) => {
    const target = riderSlots.find((s) => s.id === slotId);
    setRiderSlots((prev) => prev.filter((s) => s.id !== slotId));
    // Also remove from riders' bookedSlotIds
    setRidersList((prev) =>
      prev.map((r) => ({
        ...r,
        bookedSlotIds: (r.bookedSlotIds || []).filter((id) => id !== slotId),
      }))
    );
    return {
      success: true,
      message: `Slot "${target?.title || slotId}" deleted from schedule.`,
    };
  };

  const toggleRiderSlotEnrollment = (slotId: string, riderId: string) => {
    const targetSlot = riderSlots.find((s) => s.id === slotId);
    const targetRider = ridersList.find((r) => r.id === riderId);
    if (!targetSlot || !targetRider) {
      return { success: false, message: 'Slot or Rider not found.', enrolled: false };
    }

    const isCurrentlyEnrolled = targetSlot.enrolledRiderIds.includes(riderId);
    if (!isCurrentlyEnrolled && targetSlot.enrolledRiderIds.length >= targetSlot.maxRiders) {
      return {
        success: false,
        message: `Slot "${targetSlot.title}" is already at full capacity (${targetSlot.maxRiders} riders).`,
        enrolled: false,
      };
    }

    const updatedRiderIds = isCurrentlyEnrolled
      ? targetSlot.enrolledRiderIds.filter((id) => id !== riderId)
      : [...targetSlot.enrolledRiderIds, riderId];

    setRiderSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, enrolledRiderIds: updatedRiderIds } : s))
    );

    // Update rider's bookedSlotIds and adjust slotEarnings live!
    setRidersList((prev) =>
      prev.map((r) => {
        if (r.id !== riderId) return r;
        const currentBooked = r.bookedSlotIds || [];
        const nextBooked = isCurrentlyEnrolled
          ? currentBooked.filter((id) => id !== slotId)
          : Array.from(new Set([...currentBooked, slotId]));

        const deltaSlotPay = isCurrentlyEnrolled ? -targetSlot.slotBasePay : targetSlot.slotBasePay;
        const newSlotEarnings = Math.max(0, (r.earnings?.slotEarnings || r.earnings?.slotBased || 0) + deltaSlotPay);
        const orderEarnings = r.earnings?.orderEarnings || r.earnings?.orderBased || 0;
        const distanceEarnings = r.earnings?.distanceEarnings || r.earnings?.distanceBased || 0;
        const incentiveEarnings = r.earnings?.incentiveEarnings || r.earnings?.incentiveBased || 0;
        const surgeEarnings = r.earnings?.surgeEarnings || r.earnings?.surgeBased || 0;
        const milestoneEarnings = r.earnings?.milestoneEarnings || r.earnings?.milestoneBased || 0;
        const newTotal =
          newSlotEarnings +
          orderEarnings +
          distanceEarnings +
          incentiveEarnings +
          surgeEarnings +
          milestoneEarnings;

        return {
          ...r,
          bookedSlotIds: nextBooked,
          earnings: {
            ...r.earnings,
            slotEarnings: newSlotEarnings,
            slotBased: newSlotEarnings,
            totalEarnings: newTotal,
            total: newTotal,
          },
        };
      })
    );

    return {
      success: true,
      message: isCurrentlyEnrolled
        ? `${targetRider.name} removed from "${targetSlot.title}".`
        : `${targetRider.name} enrolled in "${targetSlot.title}" (+${formatINR(targetSlot.slotBasePay)} slot guarantee)!`,
      enrolled: !isCurrentlyEnrolled,
    };
  };

  const createRiderPayout = (payload: {
    riderId: string;
    periodLabel: string;
    paymentMethod: 'IMPS' | 'NEFT' | 'UPI_INSTANT';
    codDeductionsOrPenalties?: number;
    notes?: string;
    utrReference?: string;
    markPaidImmediately?: boolean;
  }) => {
    const rider = ridersList.find((r) => r.id === payload.riderId);
    if (!rider) {
      return { success: false, message: 'Rider not found.' };
    }

    const slotEarnings = Number(rider.earnings?.slotEarnings ?? rider.earnings?.slotBased ?? 600);
    const orderEarnings = Number(rider.earnings?.orderEarnings ?? rider.earnings?.orderBased ?? 950);
    const distanceEarnings = Number(rider.earnings?.distanceEarnings ?? rider.earnings?.distanceBased ?? 280);
    const incentiveEarnings = Number(rider.earnings?.incentiveEarnings ?? rider.earnings?.incentiveBased ?? 300);
    const surgeEarnings = Number(rider.earnings?.surgeEarnings ?? rider.earnings?.surgeBased ?? 180);
    const milestoneEarnings = Number(rider.earnings?.milestoneEarnings ?? rider.earnings?.milestoneBased ?? 500);

    const calculatedSum =
      slotEarnings + orderEarnings + distanceEarnings + incentiveEarnings + surgeEarnings + milestoneEarnings;
    const grossEarnings = Math.max(
      calculatedSum,
      Number(rider.earnings?.totalEarnings ?? rider.earnings?.total ?? 2810),
      500
    );

    // Labour Law & Income Tax Statutory Guards on Rider Payouts:
    // 1. Payment of Wages Act Sec 7(3): Cap arbitrary penalty/COD deductions at 50% of earned gross wages
    const requestedDeduction = Math.max(0, Number(payload.codDeductionsOrPenalties || 0));
    const maxLegalWageDeduction = Math.round((grossEarnings * MAX_PAYMENT_OF_WAGES_DEDUCTION_PCT) / 100);
    const codDeductions = Math.min(requestedDeduction, maxLegalWageDeduction);

    // 2. Bank KYC & PAN Verification (Eliminate fake hardcoded fallback bank/PAN numbers!)
    const hasVerifiedBank = isValidBankAccount(rider.bankAccountNo, rider.ifscCode);
    const hasVerifiedPan = isValidIndianPan(rider.panNumber);

    // 3. Income Tax Sec 194C / Sec 206AA: 1% TDS with valid PAN, 20% mandatory TDS without valid PAN
    const effectiveTdsRatePct = hasVerifiedPan
      ? (riderEarningStructure.tdsRatePct || RIDER_TDS_WITH_PAN_PCT)
      : RIDER_TDS_NO_PAN_206AA_PCT;
    const tdsDeduction = Math.round((grossEarnings * effectiveTdsRatePct) / 100);
    const netPayableAmount = Math.max(0, grossEarnings - codDeductions - tdsDeduction);

    // 4. Code on Social Security 2020 (Sec 114): Track 1.5% Aggregator Welfare Contribution (platform-funded, not deducted from rider)
    const socialSecurityContribution = Math.round((grossEarnings * AGGREGATOR_SOCIAL_SECURITY_FUND_PCT) / 100);

    const isPaidNow = Boolean(payload.markPaidImmediately);
    if (isPaidNow && !hasVerifiedBank) {
      appendStatutoryAuditLog({
        authority: 'LABOUR_SOCIAL_SECURITY',
        eventType: 'RIDER_PAYOUT_BANK_KYC_BLOCKED',
        severity: 'warning',
        actorName: currentUser.name || 'Admin',
        actorRole: currentRole,
        referenceId: rider.id,
        amountInr: netPayableAmount,
        summary: `Blocked instant disbursement for rider ${rider.name} — missing verified Bank Account / IFSC (placeholder bank fallback disabled).`,
        legalBasis: 'RBI KYC Norms & Payment of Wages Act — wages must be disbursed only to verified worker bank accounts',
      });
      return {
        success: false,
        message: `Cannot disburse instantly: Rider "${rider.name}" does not have a verified Bank Account & IFSC on file. Complete Rider Bank KYC first.`,
      };
    }

    const nowIso = new Date(getTrustedNowMs()).toISOString();
    const utr =
      payload.utrReference?.trim() ||
      (isPaidNow ? `${payload.paymentMethod.slice(0, 4)}${Date.now().toString().slice(-8)}` : '');

    const newPayout: RiderPayoutRecord = {
      id: `RPAY-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      riderId: rider.id,
      riderName: rider.name,
      riderPhone: rider.phone,
      outletId: rider.outletId,
      outletName: rider.outletName,
      bankAccountNo: hasVerifiedBank ? rider.bankAccountNo! : 'KYC_PENDING',
      ifscCode: hasVerifiedBank ? rider.ifscCode! : 'KYC_PENDING',
      panNumber: hasVerifiedPan ? rider.panNumber! : 'PAN_MISSING_206AA',
      periodLabel: payload.periodLabel || 'Current Settlement Cycle',
      breakdown: {
        slotEarnings,
        orderEarnings,
        distanceEarnings,
        incentiveEarnings,
        surgeEarnings,
        milestoneEarnings,
        grossEarnings,
        codDeductionsOrPenalties: codDeductions,
        tdsDeduction,
        netPayableAmount,
      },
      paymentMethod: payload.paymentMethod,
      status: isPaidNow ? 'paid' : 'pending_approval',
      utrReference: utr,
      createdAt: nowIso,
      paidAt: isPaidNow ? nowIso : undefined,
      approvedBy: isPaidNow ? `${currentUser.name} (${currentRole.replace('_', ' ')})` : undefined,
      notes:
        payload.notes ||
        (isPaidNow
          ? `Disbursed via ${payload.paymentMethod} to verified A/C ${rider.bankAccountNo} (UTR: ${utr}) · TDS ${effectiveTdsRatePct}% · Social Security Fund: ₹${socialSecurityContribution}`
          : `Generated payout statement for ${rider.name} · TDS ${effectiveTdsRatePct}%${!hasVerifiedPan ? ' (Sec 206AA No-PAN)' : ''} · Social Security Fund: ₹${socialSecurityContribution}`),
    };

    setRiderPayouts((prev) => [newPayout, ...prev]);

    appendStatutoryAuditLog({
      authority: 'LABOUR_SOCIAL_SECURITY',
      eventType: 'RIDER_PAYOUT_COMPLIANCE_LOG',
      severity: !hasVerifiedPan || requestedDeduction > maxLegalWageDeduction ? 'warning' : 'info',
      actorName: currentUser.name || 'Admin',
      actorRole: currentRole,
      referenceId: newPayout.id,
      amountInr: netPayableAmount,
      summary: `Rider ${rider.name}: Gross ₹${grossEarnings}, Deductions ₹${codDeductions} (50% legal cap), TDS ${effectiveTdsRatePct}% (₹${tdsDeduction}), Aggregator Social Security Fund ₹${socialSecurityContribution} (1.5%).`,
      legalBasis: 'Code on Social Security 2020 Sec 114, Payment of Wages Act Sec 7(3) & Income Tax Sec 194C/206AA',
    });

    if (isPaidNow) {
      addLedgerEntry({
        outletId: rider.outletId || 'out_nalasopara_01',
        outletName: rider.outletName,
        participantId: rider.id,
        participantName: rider.name,
        accountDebit: 'Delivery Rider Payout Expense',
        accountCredit: 'Corporate Bank Settlement A/c',
        amount: netPayableAmount,
        referenceId: newPayout.id,
        category: 'rider_payout',
        description: `Rider Payout Disbursed to ${rider.name} (${payload.paymentMethod} UTR: ${utr})`,
      });
    }

    return {
      success: true,
      message: isPaidNow
        ? `Payout of ${formatINR(netPayableAmount)} disbursed to ${rider.name} (UTR: ${utr} · Social Security Accrual: ${formatINR(socialSecurityContribution)})!`
        : `Payout voucher ${newPayout.id} (${formatINR(netPayableAmount)}) generated for ${rider.name} (TDS: ${effectiveTdsRatePct}%).`,
      payout: newPayout,
    };
  };

  const createBatchRiderPayouts = (
    periodLabel: string,
    paymentMethod: 'IMPS' | 'NEFT' | 'UPI_INSTANT'
  ) => {
    let createdCount = 0;
    const nowIso = new Date(getTrustedNowMs()).toISOString();
    const newRecords: RiderPayoutRecord[] = [];

    ridersList.forEach((rider) => {
      const slotEarnings = rider.earnings?.slotEarnings ?? rider.earnings?.slotBased ?? 0;
      const orderEarnings = rider.earnings?.orderEarnings ?? rider.earnings?.orderBased ?? 0;
      const distanceEarnings = rider.earnings?.distanceEarnings ?? rider.earnings?.distanceBased ?? 0;
      const incentiveEarnings = rider.earnings?.incentiveEarnings ?? rider.earnings?.incentiveBased ?? 0;
      const surgeEarnings = rider.earnings?.surgeEarnings ?? rider.earnings?.surgeBased ?? 0;
      const milestoneEarnings = rider.earnings?.milestoneEarnings ?? rider.earnings?.milestoneBased ?? 0;
      const grossEarnings =
        slotEarnings + orderEarnings + distanceEarnings + incentiveEarnings + surgeEarnings + milestoneEarnings;

      if (grossEarnings > 0) {
        createdCount++;
        const hasVerifiedBank = isValidBankAccount(rider.bankAccountNo, rider.ifscCode);
        const hasVerifiedPan = isValidIndianPan(rider.panNumber);
        const effectiveTdsRatePct = hasVerifiedPan
          ? (riderEarningStructure.tdsRatePct || RIDER_TDS_WITH_PAN_PCT)
          : RIDER_TDS_NO_PAN_206AA_PCT;
        const tdsDeduction = Math.round((grossEarnings * effectiveTdsRatePct) / 100);
        const netPayableAmount = Math.max(0, grossEarnings - tdsDeduction);
        const socialSecurityContribution = Math.round((grossEarnings * AGGREGATOR_SOCIAL_SECURITY_FUND_PCT) / 100);

        newRecords.push({
          id: `RPAY-2026-${Math.floor(1000 + Math.random() * 9000)}-${createdCount}`,
          riderId: rider.id,
          riderName: rider.name,
          riderPhone: rider.phone,
          outletId: rider.outletId,
          outletName: rider.outletName,
          bankAccountNo: hasVerifiedBank ? rider.bankAccountNo! : 'KYC_PENDING',
          ifscCode: hasVerifiedBank ? rider.ifscCode! : 'KYC_PENDING',
          panNumber: hasVerifiedPan ? rider.panNumber! : 'PAN_MISSING_206AA',
          periodLabel: periodLabel || 'Weekly Fleet Settlement Batch',
          breakdown: {
            slotEarnings,
            orderEarnings,
            distanceEarnings,
            incentiveEarnings,
            surgeEarnings,
            milestoneEarnings,
            grossEarnings,
            codDeductionsOrPenalties: 0,
            tdsDeduction,
            netPayableAmount,
          },
          paymentMethod,
          status: 'pending_approval',
          utrReference: '',
          createdAt: nowIso,
          notes: `Batch payout for ${periodLabel} · TDS ${effectiveTdsRatePct}% · Social Security Fund: ₹${socialSecurityContribution}${!hasVerifiedBank ? ' · Bank KYC required before release' : ''}`,
        });
      }
    });

    if (newRecords.length > 0) {
      setRiderPayouts((prev) => [...newRecords, ...prev]);
    }

    return {
      success: newRecords.length > 0,
      message:
        newRecords.length > 0
          ? `Generated ${newRecords.length} rider payout vouchers for ${periodLabel} (with Sec 194C/206AA TDS & Social Security tracking)!`
          : 'No riders had positive earnings for batch generation.',
      count: newRecords.length,
    };
  };

  const processRiderPayoutStatus = (
    payoutId: string,
    status: 'pending_approval' | 'processing' | 'paid' | 'on_hold',
    utrReference?: string,
    approvedBy?: string,
    notes?: string
  ) => {
    const target = riderPayouts.find((p) => p.id === payoutId);
    if (!target) {
      return { success: false, message: 'Payout record not found.' };
    }

    const nowIso = new Date().toISOString();
    const approverName = approvedBy || `${currentUser.name} (${currentRole.replace('_', ' ')})`;
    const finalUtr =
      utrReference?.trim() ||
      target.utrReference ||
      (status === 'paid' ? `UTR${Date.now().toString().slice(-9)}` : '');

    setRiderPayouts((prev) =>
      prev.map((p) => {
        if (p.id !== payoutId) return p;
        return {
          ...p,
          status,
          utrReference: finalUtr,
          paidAt: status === 'paid' ? nowIso : p.paidAt,
          approvedBy: status === 'paid' ? approverName : p.approvedBy,
          notes: notes || p.notes,
        };
      })
    );

    if (status === 'paid' && target.status !== 'paid') {
      addLedgerEntry({
        outletId: target.outletId || 'out_nalasopara_01',
        outletName: target.outletName,
        participantId: target.riderId,
        participantName: target.riderName,
        accountDebit: 'Delivery Rider Payout Expense',
        accountCredit: 'HDFC Corporate Bank A/c',
        amount: target.breakdown.netPayableAmount,
        referenceId: target.id,
        category: 'rider_payout',
        description: `Rider Payout Disbursed to ${target.riderName} (A/C ${target.bankAccountNo}, UTR: ${finalUtr})`,
      });
    }

    return {
      success: true,
      message:
        status === 'paid'
          ? `Payout ${payoutId} (${formatINR(target.breakdown.netPayableAmount)}) marked as PAID! Bank UTR: ${finalUtr}`
          : `Payout ${payoutId} status updated to ${status.replace('_', ' ').toUpperCase()}.`,
    };
  };

  // ============================================================================
  // MAHA SALE SLOTS, STORE PARTICIPATION & AUTO-APPROVAL ENGINE
  // ============================================================================

  const createMahaSaleSlot = (
    slotData: Omit<MahaSaleSlot, 'id' | 'createdAt' | 'createdBy' | 'participatingStoreCount' | 'participatingProductCount'>
  ) => {
    const newSlot: MahaSaleSlot = {
      ...slotData,
      id: `SLOT-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      createdAt: new Date().toISOString(),
      createdBy: currentUser.name || 'Store Admin',
      participatingStoreCount: 0,
      participatingProductCount: 0,
    };
    setMahaSaleSlots((prev) => [newSlot, ...prev]);
    if (newSlot.status === 'active') {
      pushStoreNotification({
        type: 'sale_start',
        title: `Maha Sale Started: ${newSlot.title}`,
        message: `${newSlot.title} is now LIVE with up to ${newSlot.minDiscountPct || 15}%+ savings!`,
        actionLabel: 'Shop Maha Sale',
      });
    }
    return {
      success: true,
      message: `Maha Sale Slot "${newSlot.title}" created successfully! Stores can now participate.`,
      slot: newSlot,
    };
  };

  const updateMahaSaleSlot = (slotId: string, updates: Partial<MahaSaleSlot>) => {
    const prevSlot = mahaSaleSlots.find((s) => s.id === slotId);
    setMahaSaleSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, ...updates } : s))
    );
    if (prevSlot && prevSlot.status !== 'active' && updates.status === 'active') {
      pushStoreNotification({
        type: 'sale_start',
        title: `Maha Sale LIVE Now: ${updates.title || prevSlot.title}`,
        message: `${updates.title || prevSlot.title} just started! Grab limited-time flash deals.`,
        actionLabel: 'Shop Sale',
      });
    }
    return { success: true, message: 'Maha Sale Slot updated successfully.' };
  };

  const deleteMahaSaleSlot = (slotId: string) => {
    setMahaSaleSlots((prev) => prev.filter((s) => s.id !== slotId));
    return { success: true, message: 'Maha Sale Slot deleted.' };
  };

  const participateInMahaSaleSlot = (data: {
    slotId: string;
    storeId?: string;
    storeName?: string;
    items: Array<{
      productId: string;
      discountType: 'percentage' | 'fixed_value';
      discountValue: number;
    }>;
    storeNotes?: string;
  }) => {
    const slot = mahaSaleSlots.find((s) => s.id === data.slotId) || mahaSaleSlots[0];
    if (!slot) {
      return { success: false, message: 'Maha Sale slot not found.', count: 0 };
    }

    const currentOutlet = outlets.find((o) => o.id === (data.storeId || activeOutletId)) || outlets[0];
    const liveEndTime = slot.endTime || new Date(Date.now() + 24 * 3600 * 1000).toISOString();

    const createdParticipations: MahaSaleParticipation[] = [];
    const productPriceUpdates: Record<string, { dealPrice: number; discountPct: number; participationId: string; discountType: 'percentage' | 'fixed_value'; discountValue: number }> = {};

    data.items.forEach((item) => {
      const prod = products.find((p) => p.id === item.productId);
      if (!prod) return;

      let dealPrice = prod.regularPrice;
      let discountPct = 0;

      if (item.discountType === 'percentage') {
        const pct = Math.min(90, Math.max(1, Number(item.discountValue) || 10));
        discountPct = pct;
        dealPrice = Math.max(1, Math.round(prod.regularPrice * (1 - pct / 100)));
      } else {
        const val = Math.max(1, Number(item.discountValue) || 100);
        dealPrice = Math.max(1, prod.regularPrice - val);
        discountPct = Math.min(90, Math.max(1, Math.round(((prod.regularPrice - dealPrice) / prod.regularPrice) * 100)));
      }

      const pId = `MSALE-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
      const participation: MahaSaleParticipation = {
        id: pId,
        slotId: slot.id,
        slotTitle: slot.title,
        storeId: currentOutlet.id,
        storeName: currentOutlet.name,
        productId: prod.id,
        productName: prod.name,
        productImage: prod.images[0] || 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=800&q=80',
        category: prod.categoryId,
        regularPrice: prod.regularPrice,
        mrp: prod.mrp,
        discountType: item.discountType,
        discountValue: item.discountValue,
        requestedDiscountPct: discountPct,
        proposedDealPrice: dealPrice,
        requestedDurationHours: slot.durationHours || 24,
        storeNotes: data.storeNotes || `Participated in ${slot.title}`,
        requestedAt: new Date().toISOString(),
        isAutoApproved: true,
        status: 'store_accepted_live', // AUTO APPROVED AS REQUESTED!
        liveStartTime: new Date().toISOString(),
        liveEndTime,
        durationHours: slot.durationHours || 24,
        finalDealPrice: dealPrice,
        finalDiscountPct: discountPct,
        isJeAssuredEligible: Boolean(prod.isJeAssured),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      createdParticipations.push(participation);
      productPriceUpdates[prod.id] = {
        dealPrice,
        discountPct,
        participationId: pId,
        discountType: item.discountType,
        discountValue: item.discountValue,
      };
    });

    if (createdParticipations.length === 0) {
      return { success: false, message: 'No valid products selected.', count: 0 };
    }

    // Add participations to state
    setMahaSaleParticipations((prev) => [...createdParticipations, ...prev]);

    // Auto-approve and make products LIVE immediately!
    setProducts((prev) =>
      prev.map((prod) => {
        const update = productPriceUpdates[prod.id];
        if (!update) return prod;
        return {
          ...prod,
          dealPrice: update.dealPrice,
          isMahaSaleActive: true,
          mahaSaleEndTime: liveEndTime,
          mahaSaleDiscountPct: update.discountPct,
          mahaSaleParticipationId: update.participationId,
          mahaSaleSlotId: slot.id,
          mahaSaleDiscountType: update.discountType,
          mahaSaleDiscountValue: update.discountValue,
        };
      })
    );

    // Update slot counts
    setMahaSaleSlots((prev) =>
      prev.map((s) => {
        if (s.id !== slot.id) return s;
        return {
          ...s,
          participatingStoreCount: (s.participatingStoreCount || 0) + 1,
          participatingProductCount: (s.participatingProductCount || 0) + createdParticipations.length,
        };
      })
    );

    return {
      success: true,
      message: `🎉 ${createdParticipations.length} product(s) auto-approved and now LIVE in "${slot.title}"!`,
      count: createdParticipations.length,
    };
  };

  // ============================================================================
  // PROMOTION TYPES & SLOTS ARCHITECTURE (ADMIN & STORE WORKFLOW)
  // ============================================================================

  // Admin: Promotion Types CRUD
  const createPromotionType = (data: Omit<PromotionType, 'id' | 'createdAt'>) => {
    const newType: PromotionType = {
      ...data,
      id: `PTYPE-${Math.floor(100 + Math.random() * 900)}`,
      createdAt: new Date().toISOString(),
    };
    setPromotionTypes((prev) => [newType, ...prev]);
    return { success: true, message: `Promotion Type "${newType.name}" created!`, type: newType };
  };

  const updatePromotionType = (id: string, updates: Partial<PromotionType>) => {
    setPromotionTypes((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...updates } : t))
    );
    return { success: true, message: 'Promotion Type updated.' };
  };

  const deletePromotionType = (id: string) => {
    setPromotionTypes((prev) => prev.filter((t) => t.id !== id));
    return { success: true, message: 'Promotion Type deleted.' };
  };

  // Admin: Promotion Slots CRUD (Admin creates/edits/deletes slots)
  const createPromotionSlot = (
    data: Omit<PromotionSlot, 'id' | 'createdAt' | 'createdBy' | 'participatingProductsCount'>
  ) => {
    const newSlot: PromotionSlot = {
      ...data,
      id: `PSLOT-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      createdAt: new Date().toISOString(),
      createdBy: currentUser.name || 'Super Admin',
      participatingProductsCount: 0,
    };
    setPromotionSlots((prev) => [newSlot, ...prev]);
    return { success: true, message: `Promotion Slot "${newSlot.slotName}" created!`, slot: newSlot };
  };

  const updatePromotionSlot = (id: string, updates: Partial<PromotionSlot>) => {
    setPromotionSlots((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...updates } : s))
    );
    return { success: true, message: 'Promotion Slot updated.' };
  };

  const deletePromotionSlot = (id: string) => {
    setPromotionSlots((prev) => prev.filter((s) => s.id !== id));
    setStoreSlotProductBanners((prev) => prev.filter((b) => b.slotId !== id));
    return { success: true, message: 'Promotion Slot deleted.' };
  };

  // Store: Participation with One-by-One Product Selection & Banner Upload (Add, Edit, Delete access)
  const addStoreSlotBanner = (
    data: Omit<StoreSlotProductBanner, 'id' | 'createdAt' | 'updatedAt' | 'isActive'>
  ) => {
    const newBanner: StoreSlotProductBanner = {
      ...data,
      id: `PITEM-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setStoreSlotProductBanners((prev) => [newBanner, ...prev]);

    setPromotionSlots((prev) =>
      prev.map((s) =>
        s.id === data.slotId
          ? { ...s, participatingProductsCount: (s.participatingProductsCount || 0) + 1 }
          : s
      )
    );

    if (data.salePrice && data.salePrice > 0) {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === data.productId ? { ...p, dealPrice: data.salePrice } : p
        )
      );
    }

    return {
      success: true,
      message: `🎉 Banner for "${data.productName}" added to "${data.slotName}"!`,
      banner: newBanner,
    };
  };

  const updateStoreSlotBanner = (id: string, updates: Partial<StoreSlotProductBanner>) => {
    setStoreSlotProductBanners((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...updates, updatedAt: new Date().toISOString() } : b))
    );
    return { success: true, message: 'Product banner updated successfully.' };
  };

  const deleteStoreSlotBanner = (id: string) => {
    const target = storeSlotProductBanners.find((b) => b.id === id);
    if (target) {
      setPromotionSlots((prev) =>
        prev.map((s) =>
          s.id === target.slotId
            ? { ...s, participatingProductsCount: Math.max(0, (s.participatingProductsCount || 1) - 1) }
            : s
        )
      );
    }
    setStoreSlotProductBanners((prev) => prev.filter((b) => b.id !== id));
    return { success: true, message: 'Product banner removed from slot.' };
  };

  const requestMahaSaleParticipation = (data: {
    productId: string;
    requestedDiscountPct: number;
    requestedDurationHours: number;
    storeNotes?: string;
    storeId?: string;
  }) => {
    const targetProduct = products.find((p) => p.id === data.productId);
    if (!targetProduct) {
      return { success: false, message: 'Target product not found in catalogue.' };
    }

    const currentOutlet = outlets.find((o) => o.id === (data.storeId || activeOutletId)) || outlets[0];
    const discountPct = Math.min(60, Math.max(5, Number(data.requestedDiscountPct) || 15));
    const durationHours = Math.max(1, Number(data.requestedDurationHours) || 6);
    const proposedDealPrice = Math.round(targetProduct.regularPrice * (1 - discountPct / 100));

    const newParticipation: MahaSaleParticipation = {
      id: `MSALE-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      storeId: currentOutlet.id,
      storeName: currentOutlet.name,
      productId: targetProduct.id,
      productName: targetProduct.name,
      productImage: targetProduct.images[0] || 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=800&q=80',
      category: targetProduct.categoryId,
      regularPrice: targetProduct.regularPrice,
      mrp: targetProduct.mrp,
      requestedDiscountPct: discountPct,
      proposedDealPrice,
      requestedDurationHours: durationHours,
      storeNotes: data.storeNotes?.trim() || 'Store requests Maha Sale spot to boost volume.',
      requestedAt: new Date().toISOString(),
      status: 'pending_admin_review',
      durationHours,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setMahaSaleParticipations((prev) => [newParticipation, ...prev]);

    return {
      success: true,
      message: `Maha Sale nomination for "${targetProduct.name}" submitted! Super Admin will review & suggest deal terms.`,
      participation: newParticipation,
    };
  };

  const adminSuggestMahaSaleDiscount = (
    participationId: string,
    suggestion: {
      adminSuggestedDiscountPct: number;
      adminSuggestedDurationHours: number;
      adminNotes?: string;
      reviewedBy?: string;
    }
  ) => {
    const target = mahaSaleParticipations.find((p) => p.id === participationId);
    if (!target) return { success: false, message: 'Maha sale request not found.' };

    const discountPct = Math.min(75, Math.max(5, Number(suggestion.adminSuggestedDiscountPct)));
    const durationHours = Math.max(1, Number(suggestion.adminSuggestedDurationHours));
    const adminSuggestedPrice = Math.round(target.regularPrice * (1 - discountPct / 100));
    const nowIso = new Date().toISOString();

    setMahaSaleParticipations((prev) =>
      prev.map((item) => {
        if (item.id !== participationId) return item;
        return {
          ...item,
          status: 'admin_suggested',
          adminSuggestedDiscountPct: discountPct,
          adminSuggestedPrice,
          adminSuggestedDurationHours: durationHours,
          adminNotes: suggestion.adminNotes || `Admin recommended ${discountPct}% OFF for high customer conversion.`,
          reviewedAt: nowIso,
          reviewedBy: suggestion.reviewedBy || `${currentUser.name} (Super Admin)`,
          updatedAt: nowIso,
        };
      })
    );

    return {
      success: true,
      message: `Discount suggestion of ${discountPct}% OFF (₹${adminSuggestedPrice}) sent to ${target.storeName}! Waiting for Store to Accept & Go Live.`,
    };
  };

  const adminApproveMahaSaleDirectly = (participationId: string, adminNotes?: string) => {
    const target = mahaSaleParticipations.find((p) => p.id === participationId);
    if (!target) return { success: false, message: 'Maha sale request not found.' };

    const nowIso = new Date().toISOString();
    setMahaSaleParticipations((prev) =>
      prev.map((item) => {
        if (item.id !== participationId) return item;
        return {
          ...item,
          status: 'admin_suggested',
          adminSuggestedDiscountPct: item.requestedDiscountPct,
          adminSuggestedPrice: item.proposedDealPrice,
          adminSuggestedDurationHours: item.requestedDurationHours,
          adminNotes: adminNotes || 'Approved store requested terms. Store can now Accept & Go Live.',
          reviewedAt: nowIso,
          reviewedBy: `${currentUser.name} (Super Admin)`,
          updatedAt: nowIso,
        };
      })
    );

    return {
      success: true,
      message: `Approved terms sent to ${target.storeName}! Store can now click "Accept & Go LIVE".`,
    };
  };

  const adminRejectMahaSale = (participationId: string, reason: string) => {
    const target = mahaSaleParticipations.find((p) => p.id === participationId);
    if (!target) return { success: false, message: 'Maha sale request not found.' };

    const nowIso = new Date().toISOString();
    setMahaSaleParticipations((prev) =>
      prev.map((item) => {
        if (item.id !== participationId) return item;
        return {
          ...item,
          status: 'rejected',
          adminNotes: reason || 'Not eligible for current Maha Sale flash rush.',
          reviewedAt: nowIso,
          reviewedBy: `${currentUser.name} (Super Admin)`,
          updatedAt: nowIso,
        };
      })
    );

    return {
      success: true,
      message: `Maha Sale request ${participationId} marked as Rejected.`,
    };
  };

  const storeAcceptMahaSaleAndGoLive = (participationId: string) => {
    const target = mahaSaleParticipations.find((p) => p.id === participationId);
    if (!target) return { success: false, message: 'Maha sale request not found.' };

    const finalDiscountPct = target.adminSuggestedDiscountPct ?? target.requestedDiscountPct;
    const finalDurationHours = target.adminSuggestedDurationHours ?? target.requestedDurationHours;
    const finalDealPrice = target.adminSuggestedPrice ?? target.proposedDealPrice;

    const now = Date.now();
    const liveStartTime = new Date(now).toISOString();
    const liveEndTime = new Date(now + finalDurationHours * 3600 * 1000).toISOString();

    // 1. Update participation state machine
    setMahaSaleParticipations((prev) =>
      prev.map((item) => {
        if (item.id !== participationId) return item;
        return {
          ...item,
          status: 'store_accepted_live',
          liveStartTime,
          liveEndTime,
          durationHours: finalDurationHours,
          finalDealPrice,
          finalDiscountPct,
          updatedAt: liveStartTime,
        };
      })
    );

    // 2. Update product in catalogue to go LIVE with deal price and countdown
    setProducts((prev) =>
      prev.map((prod) => {
        if (prod.id !== target.productId) return prod;
        return {
          ...prod,
          dealPrice: finalDealPrice,
          isMahaSaleActive: true,
          mahaSaleEndTime: liveEndTime,
          mahaSaleDiscountPct: finalDiscountPct,
          mahaSaleParticipationId: target.id,
        };
      })
    );

    return {
      success: true,
      message: `🚀 "${target.productName}" is NOW LIVE in Maha Sale at ₹${finalDealPrice} (${finalDiscountPct}% OFF) for ${finalDurationHours} hours! Countdown started.`,
    };
  };

  const storeDeclineAdminSuggestion = (participationId: string, reason?: string) => {
    setMahaSaleParticipations((prev) =>
      prev.map((item) => {
        if (item.id !== participationId) return item;
        return {
          ...item,
          status: 'rejected',
          storeNotes: `${item.storeNotes || ''} [Store Declined Suggestion: ${reason || 'Margin too narrow'}]`,
          updatedAt: new Date().toISOString(),
        };
      })
    );

    return {
      success: true,
      message: 'Admin discount suggestion declined. Campaign closed.',
    };
  };

  const endMahaSaleEarly = (participationId: string) => {
    const target = mahaSaleParticipations.find((p) => p.id === participationId);
    if (!target) return { success: false, message: 'Campaign not found.' };

    const nowIso = new Date().toISOString();
    setMahaSaleParticipations((prev) =>
      prev.map((item) => {
        if (item.id !== participationId) return item;
        return {
          ...item,
          status: 'expired_completed',
          liveEndTime: nowIso,
          revertedToNormal: true,
          updatedAt: nowIso,
        };
      })
    );

    // Revert product back to normal regular price
    setProducts((prev) =>
      prev.map((prod) => {
        if (prod.id !== target.productId) return prod;
        return {
          ...prod,
          dealPrice: undefined,
          isMahaSaleActive: false,
          mahaSaleEndTime: undefined,
          mahaSaleDiscountPct: undefined,
          mahaSaleParticipationId: undefined,
        };
      })
    );

    return {
      success: true,
      message: `Maha Sale ended for "${target.productName}". Product reverted to normal regular price ₹${target.regularPrice}.`,
    };
  };

  const checkAndExpireMahaSales = () => {
    const now = Date.now();

    setMahaSaleParticipations((prev) => {
      let hasExpired = false;
      const next = prev.map((item) => {
        if (item.status === 'store_accepted_live' && item.liveEndTime) {
          const endMs = new Date(item.liveEndTime).getTime();
          if (endMs <= now) {
            hasExpired = true;
            return {
              ...item,
              status: 'expired_completed' as const,
              revertedToNormal: true,
              updatedAt: new Date(now).toISOString(),
            };
          }
        }
        return item;
      });
      return hasExpired ? next : prev;
    });

    setProducts((prev) => {
      let changed = false;
      const next = prev.map((prod) => {
        if (prod.isMahaSaleActive && prod.mahaSaleEndTime) {
          const endMs = new Date(prod.mahaSaleEndTime).getTime();
          if (endMs <= now) {
            changed = true;
            return {
              ...prod,
              dealPrice: undefined,
              isMahaSaleActive: false,
              mahaSaleEndTime: undefined,
              mahaSaleDiscountPct: undefined,
              mahaSaleParticipationId: undefined,
            };
          }
        }
        return prod;
      });
      return changed ? next : prev;
    });

    return { expiredCount: 0 };
  };

  // Heartbeat interval to auto-expire completed Maha Sales every 5 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      checkAndExpireMahaSales();
    }, 5000);

    return () => clearInterval(timer);
  }, []);

  // Synchronize initial active live sales on startup with products catalogue
  useEffect(() => {
    const liveItems = mahaSaleParticipations.filter(
      (p) => p.status === 'store_accepted_live' && p.liveEndTime && new Date(p.liveEndTime).getTime() > Date.now()
    );

    if (liveItems.length > 0) {
      setProducts((prev) => {
        let changed = false;
        const next = prev.map((prod) => {
          const match = liveItems.find((li) => li.productId === prod.id);
          const expectedPrice = match
            ? match.finalDealPrice || match.adminSuggestedPrice || match.proposedDealPrice
            : undefined;
          if (match && (!prod.isMahaSaleActive || prod.dealPrice !== expectedPrice)) {
            changed = true;
            return {
              ...prod,
              dealPrice: expectedPrice,
              isMahaSaleActive: true,
              mahaSaleEndTime: match.liveEndTime,
              mahaSaleDiscountPct: match.finalDiscountPct || match.adminSuggestedDiscountPct || match.requestedDiscountPct,
              mahaSaleParticipationId: match.id,
            };
          }
          return prod;
        });
        return changed ? next : prev;
      });
    }
  }, []);

  // ============================================================================
  // JE ASSURED 4-PILLAR SOP HEALTH & STORE PROMOTION LANDING PAGE REQUESTS
  // ============================================================================
  const getProductJeAssuredHealth = (product: Product): JeAssuredHealthMetrics => {
    return computeProductJeAssuredHealth(product, jeAssuredSopConfig);
  };

  const updateJeAssuredSopConfig = (updates: Partial<JeAssuredSopConfig>) => {
    setJeAssuredSopConfig((prev) => ({
      ...prev,
      ...updates,
      pillarWeights: updates.pillarWeights
        ? { ...prev.pillarWeights, ...updates.pillarWeights }
        : prev.pillarWeights,
      sopGuidelines: updates.sopGuidelines
        ? { ...prev.sopGuidelines, ...updates.sopGuidelines }
        : prev.sopGuidelines,
    }));
    return {
      success: true,
      message: 'JE Assured SOP Eligibility rules & health score thresholds updated!',
    };
  };

  const requestJeAssuredReviewForProduct = (productId: string, storeNotes?: string) => {
    const targetProduct = products.find((p) => p.id === productId);
    if (!targetProduct) {
      return { success: false, message: 'Product not found in catalogue.' };
    }

    const currentOutlet = outlets.find((o) => o.id === activeOutletId) || outlets[0];
    const currentHealth = computeProductJeAssuredHealth(targetProduct, jeAssuredSopConfig);
    const nowIso = new Date().toISOString();

    setProducts((prev) =>
      prev.map((prod) => {
        if (prod.id !== productId) return prod;
        const updatedHealth: JeAssuredHealthMetrics = {
          ...currentHealth,
          reviewStatus: 'pending_review',
          requestedByStoreId: currentOutlet.id,
          requestedByStoreName: currentOutlet.name,
          requestedAt: nowIso,
          adminNotes:
            storeNotes?.trim() ||
            `Store requested JE Assured Badge review (Current SOP Score: ${currentHealth.roundedScore}/5).`,
        };
        return {
          ...prod,
          jeAssuredHealth: updatedHealth,
        };
      })
    );

    const statusHint =
      currentHealth.roundedScore >= 4
        ? `🎉 Congratulations! Score is ${currentHealth.roundedScore}/5 — Eligible to go live with JE Assured Badge!`
        : currentHealth.roundedScore === 3
        ? `Score is 3/5 (On Track to 4). Sent to Super Admin for JE Assured SOP review.`
        : `Score is ${currentHealth.roundedScore}/5 (Below 4 threshold). Sent to Super Admin for review & improvement guidance.`;

    return {
      success: true,
      message: `JE Assured review requested for "${targetProduct.name}". ${statusHint}`,
    };
  };

  const adminReviewJeAssuredProduct = (
    productId: string,
    payload: {
      catalogueHealth: number;
      inventoryHealth: number;
      orderHealth: number;
      feedbackReviewHealth: number;
      goLiveWithBadge?: boolean;
      adminNotes?: string;
    }
  ) => {
    const targetProduct = products.find((p) => p.id === productId);
    if (!targetProduct) {
      return { success: false, message: 'Product not found.' };
    }

    const cH = Math.min(5, Math.max(1, Math.round(payload.catalogueHealth)));
    const iH = Math.min(5, Math.max(1, Math.round(payload.inventoryHealth)));
    const oH = Math.min(5, Math.max(1, Math.round(payload.orderHealth)));
    const rH = Math.min(5, Math.max(1, Math.round(payload.feedbackReviewHealth)));

    const avg = (cH + iH + oH + rH) / 4;
    const roundedScore = Math.min(5, Math.max(1, Math.round(avg))) as 1 | 2 | 3 | 4 | 5;
    const tier = getEligibilityTierFromScore(roundedScore, jeAssuredSopConfig);
    const isEligible = tier === 'eligible_congratulations'; // 4 or 5
    const makeLive = isEligible && (payload.goLiveWithBadge ?? true);
    const nowIso = new Date().toISOString();

    setProducts((prev) =>
      prev.map((prod) => {
        if (prod.id !== productId) return prod;
        const nextHealth: JeAssuredHealthMetrics = {
          catalogueHealth: cH,
          inventoryHealth: iH,
          orderHealth: oH,
          feedbackReviewHealth: rH,
          overallScore: Number(avg.toFixed(1)),
          roundedScore,
          eligibilityTier: tier,
          reviewStatus: isEligible ? 'approved_live' : roundedScore === 3 ? 'pending_review' : 'rejected',
          isLiveWithBadge: makeLive,
          eligibleForNormalCatalogue: isEligible && jeAssuredSopConfig.allowJeAssuredInNormalCatalogue,
          eligibleForMahaSale: isEligible && jeAssuredSopConfig.allowJeAssuredInMahaSale,
          requestedByStoreId: prod.jeAssuredHealth?.requestedByStoreId || activeOutletId,
          requestedByStoreName: prod.jeAssuredHealth?.requestedByStoreName || 'Store Catalogue',
          requestedAt: prod.jeAssuredHealth?.requestedAt || nowIso,
          reviewedAt: nowIso,
          reviewedBy: `${currentUser.name} (Super Admin)`,
          adminNotes:
            payload.adminNotes?.trim() ||
            (isEligible
              ? `Congratulations! Catalogue scored ${roundedScore}/5 and is LIVE with JE Assured Badge (Normal & Maha Sale).`
              : roundedScore === 3
              ? 'Score 3/5: On Track to 4! Improve health metrics to reach 4+ and unlock JE Assured Badge.'
              : `Score ${roundedScore}/5: Not Eligible for JE Assured Badge under SOP rules.`),
        };
        return {
          ...prod,
          isJeAssured: makeLive,
          jeAssuredHealth: nextHealth,
        };
      })
    );

    if (isEligible) {
      return {
        success: true,
        message: `🎉 Congratulations! "${targetProduct.name}" achieved Score ${roundedScore}/5 (${avg.toFixed(1)}) and is now LIVE with the JE Assured Badge in Normal Catalogue & Maha Sale!`,
      };
    } else if (roundedScore === 3) {
      return {
        success: true,
        message: `"${targetProduct.name}" updated to Score 3/5 (On Track to 4). Store notified of progress toward JE Assured eligibility.`,
      };
    } else {
      return {
        success: true,
        message: `"${targetProduct.name}" scored ${roundedScore}/5 — Marked as Not Eligible for JE Assured Badge.`,
      };
    }
  };

  const toggleProductJeAssuredLive = (productId: string, makeLive: boolean) => {
    const targetProduct = products.find((p) => p.id === productId);
    if (!targetProduct) {
      return { success: false, message: 'Product not found.' };
    }

    const health = computeProductJeAssuredHealth(targetProduct, jeAssuredSopConfig);
    if (makeLive && health.roundedScore < jeAssuredSopConfig.minEligibleScore) {
      return {
        success: false,
        message: `Cannot go live with JE Assured Badge: Catalogue SOP Score is ${health.roundedScore}/5 (Requires Score 4 or 5).`,
      };
    }

    setProducts((prev) =>
      prev.map((prod) => {
        if (prod.id !== productId) return prod;
        return {
          ...prod,
          isJeAssured: makeLive,
          jeAssuredHealth: {
            ...health,
            isLiveWithBadge: makeLive,
            reviewStatus: makeLive ? 'approved_live' : health.reviewStatus,
          },
        };
      })
    );

    return {
      success: true,
      message: makeLive
        ? `🎉 "${targetProduct.name}" is now LIVE with the JE Assured Badge across Normal Catalogue & Maha Sale!`
        : `JE Assured Badge paused for "${targetProduct.name}".`,
    };
  };

  const submitStorePromotionRequest = (payload: {
    productId: string;
    salePrice: number;
    startTime: string;
    endTime: string;
    bannerImages?: string[];
    campaignHeadline?: string;
    targetPlacement?: 'top' | 'middle' | 'bottom';
    requestJeAssuredBadge?: boolean;
    storeNotes?: string;
  }) => {
    const targetProduct = products.find((p) => p.id === payload.productId);
    if (!targetProduct) {
      return { success: false, message: 'Selected product not found in catalogue.' };
    }

    const salePrice = Math.max(1, Number(payload.salePrice) || targetProduct.regularPrice);
    if (salePrice >= targetProduct.regularPrice) {
      return {
        success: false,
        message: `Sale price (₹${salePrice}) must be lower than regular price (₹${targetProduct.regularPrice}).`,
      };
    }

    const currentOutlet = outlets.find((o) => o.id === activeOutletId) || outlets[0];
    const discountPct = Math.max(
      1,
      Math.round(((targetProduct.regularPrice - salePrice) / targetProduct.regularPrice) * 100)
    );
    const health = computeProductJeAssuredHealth(targetProduct, jeAssuredSopConfig);

    // Enforce Store Banner Policy: if allowStoreBannerUpload is false, store cannot submit custom banner images 1-3 (Admin curates them)
    const sanitizedBanners = jeAssuredSopConfig.allowStoreBannerUpload
      ? (payload.bannerImages || []).map((u) => u.trim()).filter(Boolean).slice(0, 3)
      : [];

    const nowIso = new Date().toISOString();
    const newReq: StorePromotionRequest = {
      id: `SPROMO-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      storeId: currentOutlet.id,
      storeName: currentOutlet.name,
      productId: targetProduct.id,
      productName: targetProduct.name,
      productSku: targetProduct.sku,
      productImage: targetProduct.images[0] || '',
      category: targetProduct.categoryId,
      regularPrice: targetProduct.regularPrice,
      mrp: targetProduct.mrp,
      salePrice,
      discountPct,
      startTime: payload.startTime || nowIso,
      endTime: payload.endTime || new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
      bannerImages: sanitizedBanners,
      campaignHeadline:
        payload.campaignHeadline?.trim() ||
        `${currentOutlet.name} Special: ${discountPct}% OFF on ${targetProduct.name}`,
      targetPlacement: payload.targetPlacement || 'middle',
      requestJeAssuredBadge: Boolean(payload.requestJeAssuredBadge),
      jeAssuredScoreAtRequest: health.roundedScore,
      storeNotes: payload.storeNotes?.trim(),
      status: 'pending_admin_review',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setStorePromotionRequests((prev) => [newReq, ...prev]);

    if (payload.requestJeAssuredBadge) {
      requestJeAssuredReviewForProduct(
        targetProduct.id,
        `Requested alongside Promotion & Landing Page request (${newReq.id}).`
      );
    }

    return {
      success: true,
      message: `Promotion & Landing Page request (${newReq.id}) submitted for "${targetProduct.name}" at ₹${salePrice} (${discountPct}% OFF)!`,
      request: newReq,
    };
  };

  const reviewStorePromotionRequest = (
    requestId: string,
    payload: {
      decision: 'approved_live' | 'rejected';
      bannerImages?: string[];
      salePrice?: number;
      startTime?: string;
      endTime?: string;
      approveJeAssuredBadge?: boolean;
      adminNotes?: string;
    }
  ) => {
    const req = storePromotionRequests.find((r) => r.id === requestId);
    if (!req) {
      return { success: false, message: 'Promotion request not found.' };
    }

    const nowIso = new Date().toISOString();
    const finalSalePrice = payload.salePrice || req.salePrice;
    const finalDiscountPct = Math.max(
      1,
      Math.round(((req.regularPrice - finalSalePrice) / req.regularPrice) * 100)
    );
    const finalBanners = (payload.bannerImages ?? req.bannerImages)
      .map((u) => u.trim())
      .filter(Boolean)
      .slice(0, 3);
    const finalStart = payload.startTime || req.startTime;
    const finalEnd = payload.endTime || req.endTime;

    let publishedPageId: string | undefined;

    if (payload.decision === 'approved_live') {
      // Create or update a live Promotional Landing Page for this store request
      const slug = `store-promo-${req.productId}-${req.id.toLowerCase()}`;
      const primaryBanner =
        finalBanners[0] ||
        req.productImage ||
        'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=1200&q=80';

      const newPromoRes = addPromotionalPage({
        title: req.campaignHeadline,
        slug,
        basisType: 'sale',
        basisValue: req.storeId,
        description: `Exclusive store promotional deal from ${req.storeName}. Sale Price: ₹${finalSalePrice} (${finalDiscountPct}% OFF). Valid from ${new Date(finalStart).toLocaleString('en-IN')} to ${new Date(finalEnd).toLocaleString('en-IN')}.`,
        isActive: true,
        scheduleType: 'date_range',
        startDate: finalStart,
        endDate: finalEnd,
        bannerImageUrl: primaryBanner,
        bannerHeadline: req.campaignHeadline,
        bannerSubtext: `Special Deal Price ₹${finalSalePrice} (Regular ₹${req.regularPrice}) • ${req.storeName}`,
        bannerTheme: 'linear-gradient(135deg, #be123c 0%, #e11d48 50%, #f59e0b 100%)',
        badgeText: `${finalDiscountPct}% OFF PROMO`,
        promotionalTickerText: `🔥 ${req.campaignHeadline} — Live at ₹${finalSalePrice}!`,
        homepagePlacements: [req.targetPlacement],
        placementDisplayType: 'image_banner',
        placementIcon: 'Flame',
        placementText: `${req.campaignHeadline} — Claim at ₹${finalSalePrice}`,
        priority: 1,
        productSelectionMode: 'manual',
        selectedProductIds: [req.productId],
      });

      publishedPageId = newPromoRes.page?.id;

      // Update product dealPrice & JE Assured status if approved
      setProducts((prev) =>
        prev.map((prod) => {
          if (prod.id !== req.productId) return prod;
          const health = computeProductJeAssuredHealth(prod, jeAssuredSopConfig);
          const canGoAssured =
            Boolean(payload.approveJeAssuredBadge) &&
            health.roundedScore >= jeAssuredSopConfig.minEligibleScore;
          return {
            ...prod,
            dealPrice: finalSalePrice,
            dealEndsAt: finalEnd,
            isJeAssured: canGoAssured ? true : prod.isJeAssured,
            jeAssuredHealth: canGoAssured
              ? {
                  ...health,
                  isLiveWithBadge: true,
                  reviewStatus: 'approved_live',
                  reviewedAt: nowIso,
                  reviewedBy: `${currentUser.name} (Super Admin)`,
                }
              : prod.jeAssuredHealth,
          };
        })
      );
    }

    setStorePromotionRequests((prev) =>
      prev.map((item) => {
        if (item.id !== requestId) return item;
        return {
          ...item,
          salePrice: finalSalePrice,
          discountPct: finalDiscountPct,
          startTime: finalStart,
          endTime: finalEnd,
          bannerImages: finalBanners,
          status: payload.decision,
          publishedPromoPageId: publishedPageId || item.publishedPromoPageId,
          adminNotes:
            payload.adminNotes?.trim() ||
            (payload.decision === 'approved_live'
              ? 'Approved and published to Promotional Landing Pages.'
              : 'Rejected by Super Admin.'),
          reviewedAt: nowIso,
          reviewedBy: `${currentUser.name} (Super Admin)`,
          updatedAt: nowIso,
        };
      })
    );

    return {
      success: true,
      message:
        payload.decision === 'approved_live'
          ? `🚀 Store Promotion Request (${requestId}) APPROVED & published to Promotional Landing Pages at ₹${finalSalePrice}!`
          : `Store Promotion Request (${requestId}) marked as Rejected.`,
    };
  };

  // ============================================================================
  // CATEGORY-BASED PRODUCT LISTING FORMATS (ADMIN CREATE / EDIT / DELETE)
  // ============================================================================
  const getFormatForCategory = (categoryId: ProductCategory, subCategoryId?: string): CategoryListingFormat => {
    const catObj = categories.find((c) => c.id === categoryId);
    const catName = catObj?.name || String(categoryId).replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
    const subCatObj = catObj?.subCategories?.find((sc) => sc.id === subCategoryId);
    return resolveFormatForCategory(categoryId, catName, categoryFormats, subCategoryId, subCatObj?.name);
  };

  const createCategoryFormat = (
    formatData: Omit<CategoryListingFormat, 'id' | 'updatedAt'>
  ) => {
    if (!formatData.formatTitle.trim()) {
      return { success: false, message: 'Format title is required.' };
    }
    const nowIso = new Date().toISOString();
    const newFormat: CategoryListingFormat = ensureEanFieldInFormat({
      ...formatData,
      id: formatData.subCategoryId
        ? `fmt_${formatData.categoryId}_${formatData.subCategoryId}_${Date.now().toString().slice(-4)}`
        : `fmt_${formatData.categoryId}_${Date.now().toString().slice(-4)}`,
      updatedAt: nowIso,
    });

    // Ensure the category also exists in categories list if custom
    if (!categories.some((c) => c.id === formatData.categoryId)) {
      setCategories((prev) => [
        ...prev,
        {
          id: formatData.categoryId,
          name: formatData.categoryName,
          iconName: 'Package',
          description: formatData.description || `${formatData.categoryName} products`,
          itemCount: 0,
        },
      ]);
    }

    setCategoryFormats((prev) => {
      const filtered = prev.filter((f) => {
        if (formatData.subCategoryId) {
          return !(f.categoryId === formatData.categoryId && f.subCategoryId === formatData.subCategoryId);
        }
        return !(f.categoryId === formatData.categoryId && !f.subCategoryId);
      });
      return [newFormat, ...filtered];
    });

    return {
      success: true,
      message: `Category listing format "${newFormat.formatTitle}" created for ${newFormat.categoryName}${newFormat.subCategoryName ? ` (${newFormat.subCategoryName})` : ''}.`,
      format: newFormat,
    };
  };

  const updateCategoryFormat = (
    formatId: string,
    updates: Partial<CategoryListingFormat>
  ) => {
    const nowIso = new Date().toISOString();
    const existsInState = categoryFormats.some((f) => f.id === formatId || f.categoryId === updates.categoryId);

    if (existsInState) {
      setCategoryFormats((prev) =>
        prev.map((f) => {
          if (f.id === formatId || (updates.categoryId && f.categoryId === updates.categoryId)) {
            return ensureEanFieldInFormat({
              ...f,
              ...updates,
              updatedAt: nowIso,
            });
          }
          return f;
        })
      );
    } else if (updates.categoryId) {
      const base = getFormatForCategory(updates.categoryId);
      const created: CategoryListingFormat = ensureEanFieldInFormat({
        ...base,
        ...updates,
        id: formatId || `fmt_${updates.categoryId}`,
        updatedAt: nowIso,
      });
      setCategoryFormats((prev) => [created, ...prev]);
    }

    return {
      success: true,
      message: `Category listing format updated successfully.`,
    };
  };

  const deleteCategoryFormat = (formatId: string) => {
    const target = categoryFormats.find((f) => f.id === formatId || f.categoryId === formatId);
    setCategoryFormats((prev) => prev.filter((f) => f.id !== formatId && f.categoryId !== formatId));
    return {
      success: true,
      message: target
        ? `${target.categoryName} format deleted.`
        : 'Format deleted.',
    };
  };

  // ============================================================================
  // WMS (WAREHOUSE MANAGEMENT SYSTEM) COCO OPERATIONS & WALKING ENGINE
  // ============================================================================

  function routeOrderToWms(order: Order, preferredWarehouseId?: string): WmsPicklist {
    const whId = preferredWarehouseId || activeWmsWarehouseId || 'wh_hazratganj_coco';
    const wh = wmsWarehouses.find((w) => w.id === whId) || wmsWarehouses[0];

    // Map each order line item to physical warehouse bin
    const pickItems: WmsPicklistItem[] = order.items.map((it, idx) => {
      const prod = products.find((p) => p.id === it.productId);
      const category = (prod?.categoryId || 'smartphones') as ProductCategory;
      const barcode = prod?.barcode || it.sku || `890123456${idx}99`;

      // 1. First priority: look for a bin in this warehouse already containing this SKU or productId
      let targetBin = wmsBins.find(
        (b) =>
          b.warehouseId === wh.id &&
          b.items.some((binIt) => binIt.productId === it.productId || binIt.sku === it.sku)
      );

      // 2. Second priority: look for a bin in this warehouse allowing this category with space
      if (!targetBin) {
        targetBin = wmsBins.find(
          (b) =>
            b.warehouseId === wh.id &&
            b.allowedCategories.includes(category) &&
            b.currentOccupancyUnits < b.maxCapacityUnits
        );
      }

      // 3. Fallback: match any bin in warehouse
      if (!targetBin) {
        targetBin = wmsBins.find((b) => b.warehouseId === wh.id) || wmsBins[0];
      }

      return {
        id: `pick-item-${order.id}-${idx + 1}`,
        productId: it.productId,
        sku: it.sku || `SKU-${it.productId}`,
        barcode,
        productName: it.productName,
        category,
        image: it.image,
        quantityRequired: it.quantity,
        quantityPicked: 0,
        sourceBinCode: targetBin ? targetBin.binCode : 'A01-R01-B01',
        sourceBinId: targetBin ? targetBin.id : 'bin_hzt_a01_r01_b01',
        aisleCode: targetBin ? targetBin.aisleCode : 'A01',
        rackCode: targetBin ? targetBin.rackCode : 'R01',
        isVerified: false,
      };
    });

    // Sort items along optimized warehouse walking path (Aisle asc, then Rack asc, then Bin level)
    pickItems.sort((a, b) => {
      if (a.aisleCode !== b.aisleCode) return a.aisleCode.localeCompare(b.aisleCode);
      if (a.rackCode !== b.rackCode) return a.rackCode.localeCompare(b.rackCode);
      return a.sourceBinCode.localeCompare(b.sourceBinCode);
    });

    // Only pre-assign a packer if order already has assignedPackerId OR if confirmation popups are both disabled
    const existingAssignedStaff = order.assignedPackerId
      ? wmsStaff.find((s) => s.id === order.assignedPackerId)
      : undefined;
    const isAwaitingDeskConfirmation =
      settings.autoPopupOrderConfirmation !== false ||
      (order.paymentMethod !== 'cod' && settings.autoPopupPaymentConfirmation !== false);

    const fallbackOnDutyStaff = !isAwaitingDeskConfirmation
      ? onDutyPackers.find((s) => s.shiftStatus !== 'offline' && s.status !== 'suspended') ||
        wmsStaff.find((s) => (s.role === 'picker' || s.role === 'packer') && s.status !== 'suspended')
      : undefined;

    const assignedStaff = existingAssignedStaff || fallbackOnDutyStaff;

    const existingForOrder = wmsPicklists.find((p) => p.orderId === order.id);
    const picklistId = existingForOrder ? existingForOrder.id : getNextUniquePicklistId(wmsPicklists);
    const newPicklist: WmsPicklist = {
      id: picklistId,
      orderId: order.id,
      warehouseId: wh.id,
      warehouseName: wh.name,
      status: assignedStaff ? 'assigned' : 'unassigned',
      priority: order.deliveryType === 'delivery' && (order.estimatedDeliveryMinutes || 0) <= 60 ? 'express_rush' : 'standard',
      createdAt: new Date().toISOString(),
      assignedPickerId: assignedStaff?.id,
      assignedPickerName: assignedStaff?.name,
      assignedPackerId: assignedStaff?.id,
      assignedPackerName: assignedStaff?.name,
      assignedAt: assignedStaff ? new Date().toISOString() : undefined,
      items: pickItems,
      totalUnitsRequired: pickItems.reduce((acc, it) => acc + it.quantityRequired, 0),
      totalUnitsPicked: 0,
      notes: `COCO WMS Auto-routed for Order ${order.id} (${order.customer.name}, ${order.customer.city})`,
    };

    setWmsPicklists((prev) => {
      const existingInPrev = prev.find((p) => p.orderId === order.id);
      const withoutDuplicate = prev.filter((p) => p.orderId !== order.id);
      const safeId = existingInPrev ? existingInPrev.id : getNextUniquePicklistId(withoutDuplicate);
      return sanitizeAndDeduplicatePicklists([{ ...newPicklist, id: safeId }, ...withoutDuplicate]);
    });
    return newPicklist;
  }

  const assignPicklist = (picklistId: string, pickerId: string) => {
    const staff = wmsStaff.find((s) => s.id === pickerId);
    if (!staff) {
      return { success: false, message: 'Picker staff profile not found.' };
    }
    if (staff.shiftStatus === 'offline') {
      return {
        success: false,
        message: `${staff.name} is currently Offline (Off Duty). Orders can only be assigned to On-Duty packers.`,
      };
    }

    const targetPl = wmsPicklists.find((p) => p.id === picklistId);
    if (targetPl) {
      const currentAssignedId = targetPl.assignedPickerId || targetPl.assignedPackerId;
      if (currentAssignedId && currentAssignedId !== pickerId) {
        const currentOwner = wmsStaff.find((s) => s.id === currentAssignedId);
        // If the currently assigned packer is online & active, prevent assigning the same order to a different packer
        if (currentOwner && currentOwner.shiftStatus !== 'offline' && currentOwner.status !== 'suspended') {
          return {
            success: false,
            message: `Order #${targetPl.orderId} is already assigned to on-duty packer ${currentOwner.name} (${currentOwner.id}). Same order cannot be assigned to a different packer while they are on duty.`,
          };
        }
      }
    }

    const nowIso = new Date().toISOString();

    setWmsPicklists((prev) =>
      prev.map((pl) =>
        pl.id === picklistId
          ? {
              ...pl,
              assignedPickerId: staff.id,
              assignedPickerName: staff.name,
              assignedPackerId: staff.id,
              assignedPackerName: staff.name,
              assignedAt: nowIso,
              status: pl.status === 'unassigned' ? 'assigned' : pl.status,
            }
          : pl
      )
    );

    if (targetPl?.orderId) {
      setOrders((prev) =>
        prev.map((ord) =>
          ord.id === targetPl.orderId
            ? {
                ...ord,
                assignedPackerId: staff.id,
                assignedPackerName: staff.name,
                assignedPackerAt: nowIso,
              }
            : ord
        )
      );
    }

    return {
      success: true,
      message: `Order #${targetPl?.orderId || picklistId} exclusively assigned to ${staff.name} (${staff.id}).`,
    };
  };

  const scanVerifyPicklistItem = (
    picklistId: string,
    itemId: string,
    scannedBarcode: string
  ): { success: boolean; message: string; allVerified: boolean } => {
    let allVerified = false;
    let matchFound = false;

    setWmsPicklists((prev) =>
      prev.map((pl) => {
        if (pl.id !== picklistId) return pl;

        const updatedItems = pl.items.map((item) => {
          if (item.id !== itemId) return item;

          const cleanScanned = scannedBarcode.trim().toLowerCase();
          const matchedProduct = products.find(
            (p) => p.id === item.productId || p.sku.toLowerCase() === (item.sku || '').toLowerCase()
          );
          const barcodeMatch =
            (item.barcode && item.barcode.trim().toLowerCase() === cleanScanned) ||
            matchesProductEan(matchedProduct, scannedBarcode);
          const skuMatch = item.sku && item.sku.trim().toLowerCase() === cleanScanned;

          if (barcodeMatch || skuMatch) {
            matchFound = true;
            return {
              ...item,
              isVerified: true,
              skipped: false,
              quantityPicked: item.quantityRequired,
              scannedBarcode,
              scannedAt: new Date().toISOString(),
            };
          }
          return item;
        });

        const totalPicked = updatedItems.reduce((acc, it) => acc + it.quantityPicked, 0);
        const isNowAllVerified = updatedItems.every((it) => it.isVerified && it.quantityPicked >= it.quantityRequired);
        if (isNowAllVerified) {
          allVerified = true;
        }

        const newStatus: PicklistStatus = isNowAllVerified ? 'picked' : 'picking';

        return {
          ...pl,
          items: updatedItems,
          totalUnitsPicked: totalPicked,
          status: pl.status === 'packed' || pl.status === 'ready_for_dispatch' ? pl.status : newStatus,
        };
      })
    );

    if (!matchFound) {
      return {
        success: false,
        message: `Barcode "${scannedBarcode}" does not match required product barcode or SKU. Please scan correct unit.`,
        allVerified: false,
      };
    }

    // Two-way sync: If all items in picklist are verified picked, update Admin Order timeline
    const targetPicklist = wmsPicklists.find((p) => p.id === picklistId);
    if (allVerified && targetPicklist) {
      updateOrderStatus(
        targetPicklist.orderId,
        'processing',
        `All items picked and barcode verified at FullfilmentOS (${targetPicklist.warehouseName})`,
        'FullfilmentOS'
      );
    }

    return {
      success: true,
      message: allVerified
        ? 'Item verified! All items in picklist have been 100% picked and barcode checked. Proceed to packing desk.'
        : 'Item barcode verified and picked successfully.',
      allVerified,
    };
  };

  const updatePicklistItemQuantity = (
    picklistId: string,
    itemId: string,
    quantity: number
  ): { success: boolean; allVerified: boolean } => {
    let allVerified = false;
    setWmsPicklists((prev) =>
      prev.map((pl) => {
        if (pl.id !== picklistId) return pl;

        const updatedItems = pl.items.map((item) => {
          if (item.id !== itemId) return item;

          const newQty = Math.max(0, quantity);
          const isVerified = newQty >= item.quantityRequired;

          return {
            ...item,
            quantityPicked: newQty,
            isVerified,
            skipped: isVerified ? false : item.skipped,
            scannedAt: isVerified ? item.scannedAt || new Date().toISOString() : item.scannedAt,
          };
        });

        const totalPicked = updatedItems.reduce((acc, it) => acc + it.quantityPicked, 0);
        const isNowAllVerified = updatedItems.every(
          (it) => it.quantityPicked >= it.quantityRequired
        );
        if (isNowAllVerified) {
          allVerified = true;
        }

        const newStatus: PicklistStatus = isNowAllVerified ? 'picked' : 'picking';

        return {
          ...pl,
          items: updatedItems,
          totalUnitsPicked: totalPicked,
          status:
            pl.status === 'packed' || pl.status === 'ready_for_dispatch' ? pl.status : newStatus,
        };
      })
    );

    const targetPicklist = wmsPicklists.find((p) => p.id === picklistId);
    if (allVerified && targetPicklist) {
      updateOrderStatus(
        targetPicklist.orderId,
        'processing',
        `All items picked at FullfilmentOS (${targetPicklist.warehouseName})`,
        'FullfilmentOS'
      );
    }

    return { success: true, allVerified };
  };

  const skipPicklistItem = (picklistId: string, itemId: string): { success: boolean } => {
    setWmsPicklists((prev) =>
      prev.map((pl) => {
        if (pl.id !== picklistId) return pl;
        const updatedItems = pl.items.map((item) => {
          if (item.id !== itemId) return item;
          return {
            ...item,
            skipped: true,
          };
        });
        return {
          ...pl,
          items: updatedItems,
        };
      })
    );
    return { success: true };
  };

  const markPicklistPacked = (picklistId: string, packingDetails: WmsPackingDetails) => {
    const pl = wmsPicklists.find((p) => p.id === picklistId);
    if (!pl) return { success: false, message: 'Picklist not found.' };

    const nowIso = new Date().toISOString();
    const packedTime = packingDetails.packedAt || nowIso;
    const finalPacketId =
      packingDetails.packetId?.trim() || `PKT-${Math.floor(100000 + Math.random() * 900000)}`;
    const finalBagId =
      packingDetails.bagId?.trim() || `BAG-${Math.floor(1000 + Math.random() * 9000)}`;
    const finalCartonBoxId =
      packingDetails.cartonBoxId?.trim() || `CTN-${Math.floor(1000 + Math.random() * 9000)}`;

    const selectedCounter = packingDetails.pickupCounterId
      ? pickupCounters.find((c) => c.id === packingDetails.pickupCounterId)
      : undefined;

    const enrichedPackingDetails: WmsPackingDetails = {
      ...packingDetails,
      packedAt: packedTime,
      packetId: finalPacketId,
      bagId: finalBagId,
      cartonBoxId: finalCartonBoxId,
      pickupCounterId: selectedCounter?.id || packingDetails.pickupCounterId,
      pickupCounterNumber: selectedCounter?.counterNumber || packingDetails.pickupCounterNumber,
      pickupCounterName: selectedCounter?.counterName || packingDetails.pickupCounterName,
    };

    // Deduct physical inventory from bins
    setWmsBins((prevBins) => {
      const cloned = JSON.parse(JSON.stringify(prevBins)) as WarehouseBin[];
      pl.items.forEach((item) => {
        const bin = cloned.find((b) => b.id === item.sourceBinId || b.binCode === item.sourceBinCode);
        if (bin) {
          bin.currentOccupancyUnits = Math.max(0, bin.currentOccupancyUnits - item.quantityRequired);
          const binItem = bin.items.find((bi) => bi.productId === item.productId || bi.sku === item.sku);
          if (binItem) {
            binItem.quantity = Math.max(0, binItem.quantity - item.quantityRequired);
          }
        }
      });
      return cloned;
    });

    setWmsPicklists((prev) =>
      prev.map((p) =>
        p.id === picklistId
          ? {
              ...p,
              status: 'packed',
              assignedPackerName: enrichedPackingDetails.packerName,
              packingDetails: enrichedPackingDetails,
            }
          : p
      )
    );

    // Sync Packet ID, Bag ID, Carton Box ID, Order Pack Time & Counter Info onto the Order
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== pl.orderId) return ord;
        const fallbackCounter =
          selectedCounter ||
          pickupCounters.find((c) => c.id === ord.pickupCounterId) ||
          (ord.deliveryType === 'store_pickup' ? pickupCounters[0] : pickupCounters[1] || pickupCounters[0]);
        return {
          ...ord,
          packetId: finalPacketId,
          bagId: finalBagId,
          cartonBoxId: finalCartonBoxId,
          packedAt: packedTime,
          pickupCounterId: fallbackCounter?.id || ord.pickupCounterId,
          pickupCounterNumber:
            enrichedPackingDetails.pickupCounterNumber ||
            fallbackCounter?.counterNumber ||
            ord.pickupCounterNumber ||
            'Counter #1',
          pickupCounterName:
            enrichedPackingDetails.pickupCounterName ||
            fallbackCounter?.counterName ||
            ord.pickupCounterName ||
            'Order Pickup Counter',
          pickupStoreCompleteAddress:
            fallbackCounter?.completeAddress || ord.pickupStoreCompleteAddress,
          pickupStoreContactPerson:
            fallbackCounter?.contactPerson || ord.pickupStoreContactPerson,
          pickupStoreContactPhone:
            fallbackCounter?.contactPhone || ord.pickupStoreContactPhone,
          customerPickupCode8Digit:
            ord.customerPickupCode8Digit || Math.floor(10000000 + Math.random() * 90000000).toString(),
          riderPickupCode8Digit:
            ord.riderPickupCode8Digit || Math.floor(10000000 + Math.random() * 90000000).toString(),
        };
      })
    );

    // Two-way status sync: Notify Admin Panel and update order status to 'packed'
    updateOrderStatus(
      pl.orderId,
      'packed',
      `Order packed at FullfilmentOS Desk (Packet ID: ${finalPacketId}, Bag ID: ${finalBagId}, Carton Box ID: ${finalCartonBoxId}, Counter: ${
        enrichedPackingDetails.pickupCounterNumber || selectedCounter?.counterNumber || 'Counter #1'
      }, Box: ${packingDetails.boxType}, Gross: ${packingDetails.grossWeightKg}kg, Seal: ${packingDetails.securitySealCode}, AWB: ${packingDetails.trackingAwbNumber}) by ${packingDetails.packerName}`,
      packingDetails.packerName
    );

    // Automation: When order is packed, Admin and Store get an immediate, automatic popup
    // offering the choice between Express Delivery (Shiprocket, BlueDart, Delhivery, DTDC, SpeedPost) and In-House Rider
    const targetOrder = orders.find((o) => o.id === pl.orderId);
    if (targetOrder && targetOrder.deliveryType !== 'store_pickup') {
      const packedOrderForDispatch: Order = {
        ...targetOrder,
        packetId: finalPacketId,
        bagId: finalBagId,
        cartonBoxId: finalCartonBoxId,
        packedAt: packedTime,
        orderStatus: 'packed',
        pickupCounterNumber:
          enrichedPackingDetails.pickupCounterNumber ||
          targetOrder.pickupCounterNumber ||
          'Counter #1',
        pickupCounterName:
          enrichedPackingDetails.pickupCounterName ||
          targetOrder.pickupCounterName ||
          'Order Pickup Counter',
      };
      setPendingDispatchOrder(packedOrderForDispatch);
    }

    addWmsTransactionLogEntry({
      category: 'packing_dispatch',
      action: 'Order Packed & Dispatched',
      referenceId: pl.id,
      title: `Order ${pl.orderId} Packed (Packet: ${finalPacketId})`,
      description: `Packet ID: ${finalPacketId} | Bag ID: ${finalBagId} | Carton Box ID: ${finalCartonBoxId} | Packed in ${packingDetails.boxType} (Gross: ${packingDetails.grossWeightKg}kg) by ${packingDetails.packerName}.`,
      operatorName: packingDetails.packerName,
      operatorRole: 'packer',
      status: 'completed',
      metadata: { orderId: pl.orderId, picklistId: pl.id, ...enrichedPackingDetails },
    });

    return {
      success: true,
      message: `Picklist ${picklistId} marked packed! Packet: ${finalPacketId} | Bag: ${finalBagId} | Carton: ${finalCartonBoxId}`,
    };
  };

  const suggestPutawayBin = (
    productId: string,
    quantity: number,
    category: ProductCategory
  ): { suggestedBin: WarehouseBin; reason: string } | null => {
    const whId = activeWmsWarehouseId || 'wh_hazratganj_coco';
    const binsInWh = wmsBins.filter((b) => b.warehouseId === whId);

    const existingBin = binsInWh.find(
      (b) =>
        b.items.some((it) => it.productId === productId) &&
        b.maxCapacityUnits - b.currentOccupancyUnits >= quantity
    );
    if (existingBin) {
      return {
        suggestedBin: existingBin,
        reason: `Replenishment consolidation: Existing stock exists in ${existingBin.binCode} (${existingBin.currentOccupancyUnits}/${existingBin.maxCapacityUnits} units filled).`,
      };
    }

    const matchingCategoryBin = binsInWh.find(
      (b) =>
        b.allowedCategories.includes(category) &&
        b.maxCapacityUnits - b.currentOccupancyUnits >= quantity
    );
    if (matchingCategoryBin) {
      return {
        suggestedBin: matchingCategoryBin,
        reason: `Optimized Category & Velocity match: Bin ${matchingCategoryBin.binCode} in Aisle ${matchingCategoryBin.aisleCode} (${matchingCategoryBin.velocityTier} velocity zone) has ${matchingCategoryBin.maxCapacityUnits - matchingCategoryBin.currentOccupancyUnits} slots available.`,
      };
    }

    const anyAvailableBin = binsInWh.find(
      (b) => b.maxCapacityUnits - b.currentOccupancyUnits >= quantity
    );
    if (anyAvailableBin) {
      return {
        suggestedBin: anyAvailableBin,
        reason: `General overflow capacity: Bin ${anyAvailableBin.binCode} currently has ${anyAvailableBin.maxCapacityUnits - anyAvailableBin.currentOccupancyUnits} empty slots.`,
      };
    }

    return null;
  };

  const confirmPutaway = (
    taskId: string,
    targetBinId: string,
    _scannedBinBarcode?: string
  ): { success: boolean; message: string } => {
    const task = wmsPutawayTasks.find((t) => t.id === taskId);
    if (!task) return { success: false, message: 'Putaway task not found.' };

    const targetBin = wmsBins.find((b) => b.id === targetBinId);
    if (!targetBin) return { success: false, message: 'Target warehouse bin not found.' };

    setWmsBins((prevBins) =>
      prevBins.map((b) => {
        if (b.id !== targetBin.id) return b;

        const clonedItems = [...b.items];
        const existingIdx = clonedItems.findIndex(
          (it) => it.productId === task.productId || it.sku === task.sku
        );

        if (existingIdx >= 0) {
          clonedItems[existingIdx] = {
            ...clonedItems[existingIdx],
            quantity: clonedItems[existingIdx].quantity + task.quantity,
            lastAuditedAt: new Date().toISOString(),
          };
        } else {
          clonedItems.push({
            productId: task.productId,
            sku: task.sku,
            barcode: task.barcode,
            productName: task.productName,
            category: task.category,
            quantity: task.quantity,
            batchNumber: `BATCH-PUT-${Date.now().toString().slice(-6)}`,
            lastAuditedAt: new Date().toISOString(),
          });
        }

        return {
          ...b,
          currentOccupancyUnits: b.currentOccupancyUnits + task.quantity,
          items: clonedItems,
        };
      })
    );

    setWmsPutawayTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: 'putaway_completed',
              confirmedBinId: targetBin.id,
              confirmedBinCode: targetBin.binCode,
              performedByName: t.assignedOperator || 'Operator',
              completedAt: new Date().toISOString(),
            }
          : t
      )
    );

    addWmsTransactionLogEntry({
      category: 'putaway',
      action: 'Putaway Verified & Completed',
      referenceId: task.id,
      title: `Putaway Completed for ${task.productName}`,
      description: `${task.quantity} units placed into Bin ${targetBin.binCode} by ${task.assignedOperator || 'Operator'}.`,
      operatorName: task.assignedOperator || 'Operator',
      operatorRole: 'picker',
      status: 'completed',
      metadata: { taskId: task.id, binCode: targetBin.binCode, sku: task.sku, quantity: task.quantity },
    });

    return {
      success: true,
      message: `Putaway verified! ${task.quantity} units of "${task.productName}" placed into Bin ${targetBin.binCode}.`,
    };
  };

  const receiveInboundItem = (
    shipmentId: string,
    productId: string,
    receivedQty: number,
    qcPassedQty: number
  ) => {
    const shipment = wmsInboundShipments.find((s) => s.id === shipmentId);
    if (!shipment) return { success: false, message: 'Inbound shipment not found.' };

    const item = shipment.items.find((it) => it.productId === productId);
    if (!item) return { success: false, message: 'Item not in PO.' };

    setWmsInboundShipments((prev) =>
      prev.map((s) => {
        if (s.id !== shipmentId) return s;
        const updated = s.items.map((it) =>
          it.productId === productId
            ? { ...it, receivedQuantity: receivedQty, qcPassedQuantity: qcPassedQty }
            : it
        );
        const allInspected = updated.every((it) => it.receivedQuantity > 0);
        return {
          ...s,
          items: updated,
          status: allInspected ? 'putaway_in_progress' : 'dock_received',
          performedByName: s.assignedOperatorName || 'WMS Dock Staff',
        };
      })
    );

    const suggestion = suggestPutawayBin(productId, qcPassedQty, item.category);
    const suggestedBin = suggestion?.suggestedBin || wmsBins[0];
    const newPutawayTask: WmsPutawayTask = {
      id: `PUT-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`,
      consignmentId: shipment.id,
      productId: item.productId,
      sku: item.sku,
      barcode: item.barcode,
      productName: item.productName,
      category: item.category,
      quantity: qcPassedQty,
      suggestedBinId: suggestedBin.id,
      suggestedBinCode: suggestedBin.binCode,
      reasonForSuggestion: suggestion?.reason || `Suggested default bin for ${item.category}`,
      status: 'suggested',
      assignedOperator: shipment.assignedOperatorName || '',
      assignedOperatorId: shipment.assignedOperatorId,
    };

    setWmsPutawayTasks((prev) => [newPutawayTask, ...prev]);

    addWmsTransactionLogEntry({
      category: 'inbound_receiving',
      action: 'Inbound PO Item Received & QC Passed',
      referenceId: shipment.id,
      title: `GRN Received: ${item.productName}`,
      description: `Received ${receivedQty} units (QC Passed: ${qcPassedQty}) from ${shipment.supplierName} for PO ${shipment.poNumber}.`,
      operatorName: shipment.assignedOperatorName || 'WMS Dock Staff',
      operatorRole: 'supervisor',
      status: 'completed',
      metadata: { shipmentId: shipment.id, poNumber: shipment.poNumber, sku: item.sku, qcPassedQty },
    });

    return {
      success: true,
      message: `GRN recorded! QC Passed: ${qcPassedQty} units. Smart Putaway Task ${newPutawayTask.id} generated for Bin ${suggestedBin.binCode}.`,
    };
  };

  const assignPutawayTask = (
    taskId: string,
    staffId: string
  ): { success: boolean; message: string } => {
    const staff = wmsStaff.find((s) => s.id === staffId);
    if (!staff) {
      return { success: false, message: 'Staff member not found.' };
    }
    setWmsPutawayTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              assignedOperatorId: staff.id,
              assignedOperator: staff.name,
            }
          : t
      )
    );
    return {
      success: true,
      message: `Putaway task ${taskId} assigned to ${staff.name}.`,
    };
  };

  const assignInboundShipment = (
    shipmentId: string,
    staffId: string
  ): { success: boolean; message: string } => {
    const staff = wmsStaff.find((s) => s.id === staffId);
    if (!staff) {
      return { success: false, message: 'Staff member not found.' };
    }
    setWmsInboundShipments((prev) =>
      prev.map((s) =>
        s.id === shipmentId
          ? {
              ...s,
              assignedOperatorId: staff.id,
              assignedOperatorName: staff.name,
            }
          : s
      )
    );
    return {
      success: true,
      message: `Inbound GRN ${shipmentId} assigned to ${staff.name}.`,
    };
  };

  const assignSupplyChainPoOperator = (
    poId: string,
    staffId: string
  ): { success: boolean; message: string } => {
    const staff = wmsStaff.find((s) => s.id === staffId);
    if (!staff) {
      return { success: false, message: 'Staff member not found.' };
    }
    setSupplyChainPOs((prev) =>
      prev.map((po) =>
        po.id === poId
          ? {
              ...po,
              assignedOperatorId: staff.id,
              assignedOperatorName: staff.name,
            }
          : po
      )
    );
    return {
      success: true,
      message: `PO ${poId} assigned to ${staff.name}.`,
    };
  };

  const requestPackerCreation = (params: {
    packerName: string;
    mobileNumber: string;
    aadharFrontUrl: string;
    aadharBackUrl: string;
    panCardUrl: string;
    aadharNumber?: string;
    panNumber?: string;
    passportUrl?: string;
    storeGeneratedOtp?: string;
    facilityType?: PackerFacilityType;
    motherHubId?: string;
    motherHubName?: string;
    storeId?: string;
    storeName?: string;
    warehouseId?: string;
    warehouseName?: string;
    requestedBy?: string;
  }): { success: boolean; message: string; request?: WmsPackerRequest } => {
    if (!params.packerName?.trim()) {
      return { success: false, message: 'Packer name is required.' };
    }
    if (!params.mobileNumber?.trim()) {
      return { success: false, message: 'Mobile number is required.' };
    }
    if (!params.aadharFrontUrl?.trim()) {
      return { success: false, message: 'Upload Aadhaar Card Front Side is required.' };
    }
    if (!params.aadharBackUrl?.trim()) {
      return { success: false, message: 'Upload Aadhaar Card Back Side is required.' };
    }
    if (!params.panCardUrl?.trim()) {
      return { success: false, message: 'Upload PAN Card is required.' };
    }

    const dup = findPlatformDuplicateIdentity({
      phones: [{ value: params.mobileNumber, label: 'mobile number' }],
      documents: [
        { value: params.aadharNumber, label: 'Aadhaar Number' },
        { value: params.panNumber, label: 'PAN Number' },
      ],
    });
    if (dup.duplicate) {
      return {
        success: false,
        message:
          dup.message ||
          'This mobile number or document ID is already registered with another account.',
      };
    }

    const facilityType: PackerFacilityType = params.facilityType === 'mother_hub' ? 'mother_hub' : 'store';
    const matchedHub =
      facilityType === 'mother_hub'
        ? motherHubs.find((h) => h.id === params.motherHubId) || motherHubs[0]
        : undefined;
    const matchedStore =
      facilityType === 'store'
        ? outlets.find((o) => o.id === params.storeId) || outlets[0]
        : undefined;
    const matchedWarehouse =
      facilityType === 'store'
        ? wmsWarehouses.find((w) => w.id === params.warehouseId || w.outletId === matchedStore?.id) ||
          wmsWarehouses[0]
        : undefined;

    const generatedOtp =
      params.storeGeneratedOtp?.trim() ||
      Math.floor(100000 + Math.random() * 900000).toString();

    const resolvedLocationName =
      facilityType === 'mother_hub'
        ? params.motherHubName || matchedHub?.shortName || 'Amausi Central Mother Hub'
        : params.storeName || matchedStore?.name || 'Hazratganj Flagship Store';

    const newReq: WmsPackerRequest = {
      id: `REQ-PKR-${Date.now().toString().slice(-4)}`,
      packerName: params.packerName.trim(),
      mobileNumber: params.mobileNumber.trim(),
      aadharFrontUrl: params.aadharFrontUrl.trim(),
      aadharBackUrl: params.aadharBackUrl.trim(),
      panCardUrl: params.panCardUrl.trim(),
      aadharNumber:
        params.aadharNumber?.trim() ||
        `${Math.floor(1000 + Math.random() * 9000)} ${Math.floor(1000 + Math.random() * 9000)} ${Math.floor(1000 + Math.random() * 9000)}`,
      panNumber:
        params.panNumber?.trim() || `ABCDE${Math.floor(1000 + Math.random() * 9000)}F`,
      passportUrl: params.passportUrl?.trim() || params.aadharFrontUrl.trim(),
      storeGeneratedOtp: generatedOtp,
      isStoreOtpVerified: true,
      facilityType,
      motherHubId: matchedHub?.id,
      motherHubName: matchedHub ? resolvedLocationName : undefined,
      storeId: facilityType === 'mother_hub' ? '' : (matchedStore?.id || 'out_hazratganj'),
      storeName: resolvedLocationName,
      warehouseId: facilityType === 'mother_hub' ? (matchedHub?.id || 'hub_lucknow_central') : (matchedWarehouse?.id || 'wh_hazratganj_coco'),
      warehouseName: facilityType === 'mother_hub' ? (matchedHub?.name || resolvedLocationName) : (params.warehouseName || matchedWarehouse?.name || 'Hazratganj Central COCO Hub'),
      requestedBy:
        params.requestedBy ||
        (currentUser?.name ? `${currentUser.name} (${currentRole})` : 'Operations Manager'),
      requestedAt: new Date().toISOString(),
      status: 'pending',
      assignedPermissions:
        facilityType === 'mother_hub'
          ? {
              orderPicking: true,
              binAudit: false,
              putaway: false,
              receiving: false,
            }
          : {
              orderPicking: true,
              binAudit: false,
              putaway: true,
              receiving: true,
            },
    };

    setWmsPackerRequests((prev) => [newReq, ...prev]);

    return {
      success: true,
      message: `Onboarding request for ${facilityType === 'mother_hub' ? 'Mother Hub' : 'Store'} packer "${newReq.packerName}" (${resolvedLocationName}) submitted! OTP: ${generatedOtp}.`,
      request: newReq,
    };
  };

  const createMotherHubPacker = (params: {
    packerName: string;
    mobileNumber: string;
    aadharNumber: string;
    panNumber: string;
    aadharFrontUrl?: string;
    aadharBackUrl?: string;
    panCardUrl?: string;
    motherHubId?: string;
    permissions?: WmsPermissions;
  }): { success: boolean; message: string; staff?: WmsStaffPicker; initialOtp?: string } => {
    const cleanName = params.packerName?.trim();
    const cleanMobile = params.mobileNumber?.trim();
    const cleanAadhar = params.aadharNumber?.trim();
    const cleanPan = params.panNumber?.trim().toUpperCase();

    if (!cleanName) return { success: false, message: 'Packer full name is required.' };
    if (!cleanMobile) return { success: false, message: 'Mobile number is required.' };
    if (!cleanAadhar) return { success: false, message: 'Aadhaar number is required.' };
    if (!cleanPan) return { success: false, message: 'PAN number is required.' };

    const dup = findPlatformDuplicateIdentity({
      phones: [{ value: cleanMobile, label: 'mobile number' }],
      documents: [
        { value: cleanAadhar, label: 'Aadhaar Number' },
        { value: cleanPan, label: 'PAN Number' },
      ],
    });
    if (dup.duplicate) {
      return {
        success: false,
        message:
          dup.message ||
          'This mobile number or document ID is already registered with another account.',
      };
    }

    const matchedHub =
      motherHubs.find((h) => h.id === params.motherHubId) || motherHubs[0];
    const hubName = matchedHub?.shortName || matchedHub?.name || 'Mother Hub';
    const nowIso = new Date().toISOString();
    const initialOtp = Math.floor(100000 + Math.random() * 900000).toString();
    const newStaffId = `staff-mh-packer-${Date.now().toString().slice(-4)}`;
    const permissions: WmsPermissions = params.permissions || {
      orderPicking: true,
      binAudit: false,
      putaway: false,
      receiving: false,
    };

    const newStaff: WmsStaffPicker = {
      id: newStaffId,
      name: cleanName,
      role: 'packer',
      facilityType: 'mother_hub',
      motherHubId: matchedHub?.id,
      motherHubName: hubName,
      avatar:
        params.aadharFrontUrl ||
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
      assignedWarehouseId: matchedHub?.id || 'hub_lucknow_central',
      pickRatePerHour: 55,
      phone: cleanMobile,
      aadharFrontUrl: params.aadharFrontUrl || '',
      aadharBackUrl: params.aadharBackUrl || '',
      panCardUrl: params.panCardUrl || '',
      aadharNumber: cleanAadhar,
      panNumber: cleanPan,
      storeId: '',
      status: 'active',
      shiftStatus: 'online',
      permissions,
    };

    setWmsStaff((prev) => [newStaff, ...prev]);

    const approvedReq: WmsPackerRequest = {
      id: `REQ-MH-${Date.now().toString().slice(-4)}`,
      packerName: cleanName,
      mobileNumber: cleanMobile,
      aadharFrontUrl: params.aadharFrontUrl || '',
      aadharBackUrl: params.aadharBackUrl || '',
      panCardUrl: params.panCardUrl || '',
      aadharNumber: cleanAadhar,
      panNumber: cleanPan,
      storeGeneratedOtp: initialOtp,
      isStoreOtpVerified: true,
      facilityType: 'mother_hub',
      motherHubId: matchedHub?.id,
      motherHubName: hubName,
      storeId: '',
      storeName: hubName,
      warehouseId: matchedHub?.id || 'hub_lucknow_central',
      warehouseName: matchedHub?.name || hubName,
      requestedBy: `${currentUser?.name || 'Mother Hub Admin'} (${currentRole})`,
      requestedAt: nowIso,
      status: 'approved',
      reviewedBy: currentUser?.name || 'Mother Hub Admin',
      reviewedAt: nowIso,
      assignedPermissions: permissions,
    };
    setWmsPackerRequests((prev) => [approvedReq, ...prev]);

    setAccounts((prev) => {
      const existing = prev.find((a) => a.phone === cleanMobile);
      if (existing) return prev;
      const cleanEmail = `${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '')}.${Date.now().toString().slice(-3)}@motherhub-wms.in`;
      const newAcc: UserAccount = {
        id: `acc-mh-packer-${Date.now().toString().slice(-4)}`,
        name: cleanName,
        email: cleanEmail,
        phone: cleanMobile,
        password: hashAccountPassword(generateTemporaryOperationalPassword('PKR')),
        role: 'mother_hub_user',
        motherHubId: matchedHub?.id,
        motherHubName: matchedHub?.name,
        createdAt: nowIso,
        isActive: true,
        accountStatus: 'active',
        twoFactorEnabled: false,
        createdBy: currentUser?.name || 'Mother Hub Admin',
      };
      return [...prev, newAcc];
    });

    const loginSession: PackerLoginOtpSession = {
      mobileNumber: cleanMobile,
      packerName: cleanName,
      packerId: newStaffId,
      otp: initialOtp,
      facilityType: 'mother_hub',
      motherHubId: matchedHub?.id || 'hub_lucknow_central',
      motherHubName: hubName,
      storeId: '',
      storeName: hubName,
      warehouseId: matchedHub?.id || 'hub_lucknow_central',
      createdAt: nowIso,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      isUsed: false,
    };
    setPackerLoginOtps((prev) => [loginSession, ...prev]);

    return {
      success: true,
      message: `Mother Hub Packer "${cleanName}" created for ${hubName}! Initial Login OTP: ${initialOtp}.`,
      staff: newStaff,
      initialOtp,
    };
  };

  const approvePackerRequest = (
    requestId: string,
    permissions: WmsPermissions,
    reviewerName?: string
  ): { success: boolean; message: string } => {
    const req = wmsPackerRequests.find((r) => r.id === requestId);
    if (!req) return { success: false, message: 'Packer request not found.' };

    const reviewer = reviewerName || currentUser?.name || 'Super Admin';
    const approvedAt = new Date().toISOString();
    const facilityType: PackerFacilityType = req.facilityType === 'mother_hub' ? 'mother_hub' : 'store';

    setWmsPackerRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'approved',
              reviewedBy: reviewer,
              reviewedAt: approvedAt,
              assignedPermissions: permissions,
            }
          : r
      )
    );

    const newStaffId = `staff-packer-${Date.now().toString().slice(-4)}`;
    const newStaff: WmsStaffPicker = {
      id: newStaffId,
      name: req.packerName,
      role: 'packer',
      facilityType,
      motherHubId: facilityType === 'mother_hub' ? req.motherHubId : undefined,
      motherHubName: facilityType === 'mother_hub' ? (req.motherHubName || req.storeName) : undefined,
      avatar: req.aadharFrontUrl || req.passportUrl || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
      assignedWarehouseId: req.warehouseId,
      pickRatePerHour: 50,
      phone: req.mobileNumber,
      aadharFrontUrl: req.aadharFrontUrl,
      aadharBackUrl: req.aadharBackUrl,
      panCardUrl: req.panCardUrl,
      aadharNumber: req.aadharNumber,
      panNumber: req.panNumber,
      passportUrl: req.passportUrl,
      storeId: facilityType === 'store' ? req.storeId : undefined,
      status: 'active',
      permissions,
    };

    setWmsStaff((prev) => {
      const existing = prev.find(
        (s) =>
          s.phone === req.mobileNumber ||
          s.name.toLowerCase() === req.packerName.toLowerCase()
      );
      if (existing) {
        return prev.map((s) =>
          s.id === existing.id
            ? {
                ...s,
                facilityType,
                motherHubId: facilityType === 'mother_hub' ? req.motherHubId : undefined,
                motherHubName: facilityType === 'mother_hub' ? (req.motherHubName || req.storeName) : undefined,
                storeId: facilityType === 'store' ? req.storeId : undefined,
                assignedWarehouseId: req.warehouseId,
                permissions,
                status: 'active',
                aadharFrontUrl: req.aadharFrontUrl,
                aadharBackUrl: req.aadharBackUrl,
                panCardUrl: req.panCardUrl,
                aadharNumber: req.aadharNumber,
                panNumber: req.panNumber,
              }
            : s
        );
      }
      return [newStaff, ...prev];
    });

    setAccounts((prev) => {
      const existing = prev.find((a) => a.phone === req.mobileNumber);
      if (existing) return prev;
      const cleanEmail = `${req.packerName.toLowerCase().replace(/[^a-z0-9]/g, '')}@coco-wms.in`;
      const newAcc: UserAccount = {
        id: `acc-packer-${Date.now().toString().slice(-4)}`,
        name: req.packerName,
        email: cleanEmail,
        phone: req.mobileNumber,
        password: hashAccountPassword(generateTemporaryOperationalPassword('PKR')),
        role: facilityType === 'mother_hub' ? 'mother_hub_user' : 'store_manager',
        outletId: facilityType === 'store' ? req.storeId : undefined,
        motherHubId: facilityType === 'mother_hub' ? req.motherHubId : undefined,
        createdAt: approvedAt,
        isActive: true,
        accountStatus: 'active',
        twoFactorEnabled: false,
      };
      return [...prev, newAcc];
    });

    // Also register an active initial login OTP session for this approved packer
    const initialLoginOtp = req.storeGeneratedOtp || Math.floor(100000 + Math.random() * 900000).toString();
    const loginSession: PackerLoginOtpSession = {
      mobileNumber: req.mobileNumber,
      packerName: req.packerName,
      packerId: newStaffId,
      otp: initialLoginOtp,
      facilityType,
      motherHubId: facilityType === 'mother_hub' ? req.motherHubId : undefined,
      motherHubName: facilityType === 'mother_hub' ? (req.motherHubName || req.storeName) : undefined,
      storeId: req.storeId,
      storeName: req.storeName,
      warehouseId: req.warehouseId,
      createdAt: approvedAt,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      isUsed: false,
    };
    setPackerLoginOtps((prev) => [loginSession, ...prev]);

    return {
      success: true,
      message: `Packer request ${requestId} approved! "${req.packerName}" activated for ${facilityType === 'mother_hub' ? 'Mother Hub' : 'Store'} operations. Initial Login OTP: ${initialLoginOtp}.`,
    };
  };

  const generatePackerLoginOtp = (
    mobileNumber: string
  ): { success: boolean; message: string; otp?: string; session?: PackerLoginOtpSession } => {
    const cleanPhone = mobileNumber.trim();
    if (!cleanPhone) {
      return { success: false, message: 'Packer mobile number is required.' };
    }

    const inputDigits = cleanPhone.replace(/\D/g, '');
    const staff = wmsStaff.find((s) => {
      const sDigits = (s.phone || '').replace(/\D/g, '');
      return (
        s.phone === cleanPhone ||
        (inputDigits.length >= 10 && sDigits.endsWith(inputDigits.slice(-10)))
      );
    });

    if (!staff) {
      return {
        success: false,
        message: `No approved active packer found with mobile ${cleanPhone}. Onboarding request must be approved by Admin first.`,
      };
    }

    const randomOtp = Math.floor(100000 + Math.random() * 900000).toString();
    const facilityType: PackerFacilityType = staff.facilityType === 'mother_hub' ? 'mother_hub' : 'store';

    if (facilityType === 'mother_hub') {
      const matchedHub =
        motherHubs.find((h) => h.id === staff.motherHubId || h.id === staff.assignedWarehouseId) ||
        motherHubs[0];
      const hubName = staff.motherHubName || matchedHub?.shortName || 'Amausi Central Mother Hub';

      const newSession: PackerLoginOtpSession = {
        mobileNumber: staff.phone || cleanPhone,
        packerName: staff.name,
        packerId: staff.id,
        otp: randomOtp,
        facilityType: 'mother_hub',
        motherHubId: matchedHub?.id || 'hub_lucknow_central',
        motherHubName: hubName,
        storeId: '',
        storeName: hubName,
        warehouseId: matchedHub?.id || 'hub_lucknow_central',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        isUsed: false,
      };

      setPackerLoginOtps((prev) => [newSession, ...prev]);

      return {
        success: true,
        message: `Mother Hub Desk: 6-digit login OTP for ${staff.name} (${hubName}) is [ ${randomOtp} ].`,
        otp: randomOtp,
        session: newSession,
      };
    }

    const matchedWh =
      wmsWarehouses.find((w) => w.id === staff.assignedWarehouseId) || wmsWarehouses[0];
    const matchedStore =
      outlets.find((o) => o.id === staff.storeId || o.id === matchedWh.outletId) || outlets[0];

    const newSession: PackerLoginOtpSession = {
      mobileNumber: staff.phone || cleanPhone,
      packerName: staff.name,
      packerId: staff.id,
      otp: randomOtp,
      facilityType: 'store',
      storeId: matchedStore?.id || 'out_hazratganj',
      storeName: matchedStore?.name || 'Hazratganj Flagship Store',
      warehouseId: matchedWh.id,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      isUsed: false,
    };

    setPackerLoginOtps((prev) => [newSession, ...prev]);

    return {
      success: true,
      message: `Store Desk: 6-digit login OTP for ${staff.name} is [ ${randomOtp} ]. It is visible on the WMS Store Desk.`,
      otp: randomOtp,
      session: newSession,
    };
  };

  const verifyPackerLoginOtp = (
    mobileNumber: string,
    enteredOtp: string
  ): { success: boolean; message: string; staff?: WmsStaffPicker } => {
    const cleanPhone = mobileNumber.trim();
    const cleanOtp = enteredOtp.trim();

    if (!cleanPhone) return { success: false, message: 'Mobile number is required.' };
    if (!cleanOtp) return { success: false, message: '6-digit OTP is required.' };

    const inputDigits = cleanPhone.replace(/\D/g, '');
    const session = packerLoginOtps.find((s) => {
      const sDigits = s.mobileNumber.replace(/\D/g, '');
      const matchPhone =
        s.mobileNumber === cleanPhone ||
        (inputDigits.length >= 10 && sDigits.endsWith(inputDigits.slice(-10)));
      return matchPhone && s.otp === cleanOtp && !s.isUsed;
    });

    if (!session) {
      return {
        success: false,
        message: 'Invalid or expired 6-digit OTP. Please ask Store for the OTP visible on the WMS desk.',
      };
    }

    // Mark as used
    setPackerLoginOtps((prev) =>
      prev.map((s) => (s === session ? { ...s, isUsed: true } : s))
    );

    const staff = wmsStaff.find((st) => st.id === session.packerId);
    return {
      success: true,
      message: `Packer ${session.packerName} verified! Logging in to FullfilmentOS.`,
      staff,
    };
  };

  const rejectPackerRequest = (
    requestId: string,
    rejectionReason: string,
    reviewerName?: string
  ): { success: boolean; message: string } => {
    const req = wmsPackerRequests.find((r) => r.id === requestId);
    if (!req) return { success: false, message: 'Packer request not found.' };

    const reviewer = reviewerName || currentUser?.name || 'Super Admin';
    const reviewedAt = new Date().toISOString();

    setWmsPackerRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'rejected',
              rejectionReason: rejectionReason || 'Information rejected during admin review',
              reviewedBy: reviewer,
              reviewedAt,
            }
          : r
      )
    );

    return {
      success: true,
      message: `Packer request for "${req.packerName}" has been rejected.`,
    };
  };

  const updatePackerPermissions = (
    staffId: string,
    permissions: WmsPermissions
  ): { success: boolean; message: string } => {
    const staff = wmsStaff.find((s) => s.id === staffId);
    if (!staff) return { success: false, message: 'Warehouse staff not found.' };

    setWmsStaff((prev) =>
      prev.map((s) => (s.id === staffId ? { ...s, permissions } : s))
    );

    return {
      success: true,
      message: `WMS permissions updated for "${staff.name}". Order Picking: ${
        permissions.orderPicking ? 'ON' : 'OFF'
      }, Bin Audit: ${permissions.binAudit ? 'ON' : 'OFF'}, Putaway: ${
        permissions.putaway ? 'ON' : 'OFF'
      }, Receiving: ${permissions.receiving ? 'ON' : 'OFF'}.`,
    };
  };

  const updateStaffShiftStatus = (
    staffId: string,
    shiftStatus: 'online' | 'offline'
  ): { success: boolean; message: string } => {
    const staff = wmsStaff.find((s) => s.id === staffId);
    if (!staff) return { success: false, message: 'Warehouse staff not found.' };

    const timestamp = new Date().toISOString();
    setWmsStaff((prev) =>
      prev.map((s) =>
        s.id === staffId
          ? { ...s, shiftStatus, lastShiftChangeAt: timestamp }
          : s
      )
    );

    return {
      success: true,
      message: `${staff.name} is now ${shiftStatus === 'online' ? 'Online (On Duty)' : 'Offline (Off Duty)'}.`,
    };
  };

  const adjustBinStock = (
    binId: string,
    productId: string,
    newQuantity: number,
    reason: string,
    operatorName: string
  ): { success: boolean; message: string } => {
    const bin = wmsBins.find((b) => b.id === binId);
    if (!bin) return { success: false, message: 'Target Bin not found.' };

    const item = bin.items.find((i) => i.productId === productId);
    if (!item) return { success: false, message: 'Product not found in this bin.' };

    const oldQty = item.quantity;
    const clampedNewQty = Math.max(0, newQuantity);
    const diff = clampedNewQty - oldQty;
    const now = new Date().toISOString();

    setWmsBins((prev) =>
      prev.map((b) => {
        if (b.id !== binId) return b;
        const updatedItems = b.items.map((it) =>
          it.productId === productId
            ? {
                ...it,
                quantity: clampedNewQty,
                lastAuditedAt: now,
              }
            : it
        );
        const newOccupancy = updatedItems.reduce((acc, curr) => acc + curr.quantity, 0);
        return {
          ...b,
          currentOccupancyUnits: newOccupancy,
          items: updatedItems,
        };
      })
    );

    // Sync overall product inventory simultaneously during bin audit
    if (diff !== 0) {
      setProducts((prevProds) =>
        prevProds.map((p) =>
          p.id === productId || p.sku === item.sku
            ? {
                ...p,
                stock: {
                  ...p.stock,
                  onHand: Math.max(0, (p.stock?.onHand || 0) + diff),
                },
              }
            : p
        )
      );
    }

    const auditMovement: StockMovement = {
      id: `mov-audit-${Date.now().toString().slice(-5)}`,
      productId,
      productName: item.productName,
      type: 'adjustment',
      quantity: Math.abs(diff),
      previousStock: oldQty,
      newStock: clampedNewQty,
      referenceId: bin.binCode,
      note: `WMS Bin Audit (${bin.binCode}): ${reason} [By ${operatorName}] (Old: ${oldQty} -> New: ${clampedNewQty})`,
      timestamp: now,
      staffName: operatorName,
    };
    setStockMovements((prev) => [auditMovement, ...prev]);

    addWmsTransactionLogEntry({
      category: 'bin_audit',
      action: 'Bin Stock Audit & Adjustment',
      referenceId: bin.binCode,
      title: `Stock Adjusted for ${bin.binCode}`,
      description: `Bin ${bin.binCode} (${item.productName}) adjusted from ${oldQty} to ${clampedNewQty} units (${diff >= 0 ? '+' : ''}${diff}). Inventory synced. Reason: ${reason}.`,
      operatorName,
      operatorRole: 'supervisor',
      status: 'completed',
      changes: { before: { quantity: oldQty }, after: { quantity: clampedNewQty } },
      metadata: { binId, productId, sku: item.sku, diff },
    });

    return {
      success: true,
      message: `Bin audit completed for Bin ${bin.binCode}! Stock adjusted from ${oldQty} to ${clampedNewQty} units (${
        diff >= 0 ? '+' : ''
      }${diff}) & inventory synced.`,
    };
  };

  const addSkuToBinDuringAudit = (params: {
    binId: string;
    productId: string;
    quantityToAdd: number;
    mrp?: number;
    expiryDate?: string;
    operatorName: string;
    reason?: string;
  }): { success: boolean; message: string } => {
    const { binId, productId, quantityToAdd, mrp, expiryDate, operatorName, reason } = params;
    const bin = wmsBins.find((b) => b.id === binId);
    if (!bin) return { success: false, message: 'Scanned Bin not found.' };

    const product = products.find((p) => p.id === productId || p.sku === productId);
    if (!product) return { success: false, message: 'Product SKU not found in catalog.' };

    const cleanAddQty = Math.max(1, Math.round(quantityToAdd || 0));
    if (cleanAddQty <= 0) {
      return { success: false, message: 'Quantity to add must be at least 1.' };
    }

    const existingItem = bin.items.find(
      (i) => i.productId === product.id || i.sku.toLowerCase() === product.sku.toLowerCase()
    );
    const oldBinQty = existingItem ? existingItem.quantity : 0;
    const newBinQty = oldBinQty + cleanAddQty;
    const oldGlobalQty = product.stock?.onHand || 0;
    const newGlobalQty = oldGlobalQty + cleanAddQty;
    const resolvedMrp = mrp && mrp > 0 ? mrp : product.mrp;
    const cleanExpiry = expiryDate?.trim() || undefined;
    const now = new Date().toISOString();
    const auditBatch = `AUD-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`;

    setWmsBins((prev) =>
      prev.map((b) => {
        if (b.id !== bin.id) return b;
        const cloned = [...b.items];
        const idx = cloned.findIndex(
          (i) => i.productId === product.id || i.sku.toLowerCase() === product.sku.toLowerCase()
        );
        if (idx >= 0) {
          cloned[idx] = {
            ...cloned[idx],
            quantity: newBinQty,
            mrp: resolvedMrp,
            expiryDate: cleanExpiry || cloned[idx].expiryDate,
            lastAuditedAt: now,
          };
        } else {
          cloned.unshift({
            productId: product.id,
            sku: product.sku,
            barcode: product.eanNumbers?.[0] || product.barcode || product.sku,
            productName: product.name,
            category: product.categoryId,
            quantity: cleanAddQty,
            mrp: resolvedMrp,
            batchNumber: auditBatch,
            lotNumber: auditBatch,
            expiryDate: cleanExpiry,
            lastAuditedAt: now,
          });
        }
        const newOccupancy = cloned.reduce((acc, curr) => acc + curr.quantity, 0);
        return {
          ...b,
          currentOccupancyUnits: newOccupancy,
          items: cloned,
        };
      })
    );

    // Adjust overall product inventory simultaneously
    setProducts((prevProds) =>
      prevProds.map((p) =>
        p.id === product.id || p.sku === product.sku
          ? {
              ...p,
              stock: {
                ...p.stock,
                onHand: (p.stock?.onHand || 0) + cleanAddQty,
              },
            }
          : p
      )
    );

    const auditNote = reason?.trim() || 'Cycle Count / Bin Audit — Unlisted SKU Stock Added';
    const auditMovement: StockMovement = {
      id: `mov-audit-add-${Date.now().toString().slice(-5)}`,
      productId: product.id,
      productName: product.name,
      type: 'adjustment',
      quantity: cleanAddQty,
      previousStock: oldGlobalQty,
      newStock: newGlobalQty,
      referenceId: bin.binCode,
      note: `Bin Audit (${bin.binCode}): +${cleanAddQty} added (MRP ₹${resolvedMrp}${cleanExpiry ? `, Exp: ${cleanExpiry}` : ''}) [By ${operatorName}]`,
      timestamp: now,
      staffName: operatorName,
    };
    setStockMovements((prev) => [auditMovement, ...prev]);

    addWmsTransactionLogEntry({
      category: 'bin_audit',
      action: 'Bin Audit — SKU Stock Added',
      referenceId: bin.binCode,
      title: `Added ${product.name} to Bin ${bin.binCode}`,
      description: `Added +${cleanAddQty} units of ${product.sku} (MRP ₹${resolvedMrp}${cleanExpiry ? `, Expiry ${cleanExpiry}` : ''}) to Bin ${bin.binCode}. Inventory adjusted from ${oldGlobalQty} to ${newGlobalQty}. Reason: ${auditNote}.`,
      operatorName,
      operatorRole: 'packer',
      status: 'completed',
      changes: {
        before: { binQuantity: oldBinQty, inventoryOnHand: oldGlobalQty },
        after: { binQuantity: newBinQty, inventoryOnHand: newGlobalQty, mrp: resolvedMrp, expiryDate: cleanExpiry },
      },
      metadata: {
        binId: bin.id,
        binCode: bin.binCode,
        productId: product.id,
        sku: product.sku,
        quantityToAdd: cleanAddQty,
        mrp: resolvedMrp,
        expiryDate: cleanExpiry,
      },
    });

    return {
      success: true,
      message: `Added ${cleanAddQty} × ${product.name} to Bin ${bin.binCode} (MRP ₹${resolvedMrp}) & updated inventory!`,
    };
  };

  const moveSkuBetweenBins = (params: {
    sourceBinId: string;
    targetBinId: string;
    productId: string;
    quantity: number;
    operatorName: string;
    reason?: string;
  }): { success: boolean; message: string } => {
    const { sourceBinId, targetBinId, productId, quantity, operatorName, reason } = params;
    if (!sourceBinId || !targetBinId) {
      return { success: false, message: 'Please select both Source Bin and Target Bin.' };
    }
    if (sourceBinId === targetBinId) {
      return { success: false, message: 'Source Bin and Target Bin must be different.' };
    }
    if (quantity <= 0) {
      return { success: false, message: 'Quantity to move must be at least 1 unit.' };
    }

    const sourceBin = wmsBins.find((b) => b.id === sourceBinId);
    const targetBin = wmsBins.find((b) => b.id === targetBinId);
    if (!sourceBin) return { success: false, message: 'Source Bin not found.' };
    if (!targetBin) return { success: false, message: 'Destination Bin not found.' };

    const sourceItem = sourceBin.items.find((i) => i.productId === productId);
    if (!sourceItem) {
      return { success: false, message: 'Selected SKU was not found in the Source Bin.' };
    }
    if (sourceItem.quantity < quantity) {
      return {
        success: false,
        message: `Insufficient quantity in ${sourceBin.binCode}. Available: ${sourceItem.quantity} units.`,
      };
    }

    const nowIso = new Date().toISOString();

    setWmsBins((prev) =>
      prev.map((bin) => {
        if (bin.id === sourceBinId) {
          const updatedItems = bin.items
            .map((it) =>
              it.productId === productId
                ? {
                    ...it,
                    quantity: Math.max(0, it.quantity - quantity),
                    lastAuditedAt: nowIso,
                  }
                : it
            )
            .filter((it) => it.quantity > 0);
          const newOccupancy = updatedItems.reduce((acc, curr) => acc + curr.quantity, 0);
          return {
            ...bin,
            currentOccupancyUnits: newOccupancy,
            items: updatedItems,
          };
        }

        if (bin.id === targetBinId) {
          const existingTargetItem = bin.items.find((it) => it.productId === productId);
          const updatedItems = existingTargetItem
            ? bin.items.map((it) =>
                it.productId === productId
                  ? {
                      ...it,
                      quantity: it.quantity + quantity,
                      lastAuditedAt: nowIso,
                    }
                  : it
              )
            : [
                ...bin.items,
                {
                  ...sourceItem,
                  quantity,
                  lastAuditedAt: nowIso,
                },
              ];
          const newOccupancy = updatedItems.reduce((acc, curr) => acc + curr.quantity, 0);
          return {
            ...bin,
            currentOccupancyUnits: newOccupancy,
            items: updatedItems,
          };
        }

        return bin;
      })
    );

    const moveNote = reason ? ` (${reason})` : '';
    const movement: StockMovement = {
      id: `mov-bin-${Date.now().toString().slice(-5)}`,
      productId,
      productName: sourceItem.productName,
      type: 'adjustment',
      quantity,
      previousStock: sourceItem.quantity,
      newStock: sourceItem.quantity - quantity,
      referenceId: `${sourceBin.binCode} -> ${targetBin.binCode}`,
      note: `Bin Movement: Moved ${quantity} units of ${sourceItem.sku} from ${sourceBin.binCode} to ${targetBin.binCode}${moveNote} [By ${operatorName}]`,
      timestamp: nowIso,
      staffName: operatorName,
    };
    setStockMovements((prev) => [movement, ...prev]);

    addWmsTransactionLogEntry({
      category: 'bin_audit',
      action: 'Bin-to-Bin SKU Movement',
      referenceId: `${sourceBin.binCode} → ${targetBin.binCode}`,
      title: `Moved ${quantity}x ${sourceItem.sku} (${sourceBin.binCode} → ${targetBin.binCode})`,
      description: `Packer ${operatorName} moved ${quantity} unit(s) of "${sourceItem.productName}" (${sourceItem.sku}) from Source Bin ${sourceBin.binCode} to Destination Bin ${targetBin.binCode}.${moveNote}`,
      operatorName,
      operatorRole: 'picker',
      status: 'completed',
      changes: {
        before: { sourceBin: sourceBin.binCode, sourceQty: sourceItem.quantity },
        after: {
          sourceBin: sourceBin.binCode,
          sourceQty: sourceItem.quantity - quantity,
          targetBin: targetBin.binCode,
          movedQty: quantity,
        },
      },
      metadata: {
        sourceBinId,
        targetBinId,
        productId,
        sku: sourceItem.sku,
        quantity,
      },
    });

    return {
      success: true,
      message: `Successfully moved ${quantity} unit(s) of ${sourceItem.productName} (${sourceItem.sku}) from ${sourceBin.binCode} to ${targetBin.binCode}.`,
    };
  };

  const markSkuAsDeq = (params: {
    sourceBinId: string;
    productId: string;
    quantity: number;
    deqReason: string;
    operatorName: string;
    notes?: string;
  }): { success: boolean; message: string; badBinCode: string } => {
    const { sourceBinId, productId, quantity, deqReason, operatorName, notes } = params;
    const badBinCode = 'BAD-BIN-DEQ-01';

    if (!sourceBinId) {
      return { success: false, message: 'Please select a Source Bin.', badBinCode };
    }
    if (quantity <= 0) {
      return { success: false, message: 'DEQ quantity must be at least 1 unit.', badBinCode };
    }

    const sourceBin = wmsBins.find((b) => b.id === sourceBinId);
    if (!sourceBin) {
      return { success: false, message: 'Source Bin not found.', badBinCode };
    }
    if (sourceBin.binCode === badBinCode || sourceBin.id === 'bin_hzt_bad_deq_01') {
      return {
        success: false,
        message: 'This SKU is already inside the Bad Bin (BAD-BIN-DEQ-01).',
        badBinCode,
      };
    }

    const sourceItem = sourceBin.items.find((i) => i.productId === productId);
    if (!sourceItem) {
      return {
        success: false,
        message: 'Selected SKU was not found in the Source Bin.',
        badBinCode,
      };
    }
    if (sourceItem.quantity < quantity) {
      return {
        success: false,
        message: `Cannot mark ${quantity} units as DEQ. Only ${sourceItem.quantity} unit(s) available in ${sourceBin.binCode}.`,
        badBinCode,
      };
    }

    const nowIso = new Date().toISOString();
    const deqBatchTag = `DEQ-${deqReason.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)}-${new Date().getFullYear()}`;

    setWmsBins((prev) => {
      const hasBadBin = prev.some(
        (b) => b.binCode === badBinCode || b.id === 'bin_hzt_bad_deq_01'
      );
      const baseBins: WarehouseBin[] = hasBadBin
        ? prev
        : [
            ...prev,
            {
              id: 'bin_hzt_bad_deq_01',
              binCode: badBinCode,
              warehouseId: sourceBin.warehouseId || 'wh_hazratganj_coco',
              warehouseName: sourceBin.warehouseName || 'Hazratganj Flagship COCO Hub',
              aisleCode: 'DEQ',
              rackCode: 'BAD',
              shelfLevel: 1,
              zone: 'bulk_racks',
              velocityTier: 'slow',
              maxCapacityUnits: 200,
              currentOccupancyUnits: 0,
              allowedCategories: ['general', 'electronics', 'fashion', 'home', 'groceries', 'beauty'],
              items: [],
            },
          ];

      return baseBins.map((bin) => {
        if (bin.id === sourceBinId) {
          const updatedItems = bin.items
            .map((it) =>
              it.productId === productId
                ? {
                    ...it,
                    quantity: Math.max(0, it.quantity - quantity),
                    lastAuditedAt: nowIso,
                  }
                : it
            )
            .filter((it) => it.quantity > 0);
          const newOccupancy = updatedItems.reduce((acc, curr) => acc + curr.quantity, 0);
          return {
            ...bin,
            currentOccupancyUnits: newOccupancy,
            items: updatedItems,
          };
        }

        if (bin.binCode === badBinCode || bin.id === 'bin_hzt_bad_deq_01') {
          const existingBadItem = bin.items.find((it) => it.productId === productId);
          const updatedItems = existingBadItem
            ? bin.items.map((it) =>
                it.productId === productId
                  ? {
                      ...it,
                      quantity: it.quantity + quantity,
                      batchNumber: `${deqBatchTag} (${deqReason})`,
                      lastAuditedAt: nowIso,
                    }
                  : it
              )
            : [
                ...bin.items,
                {
                  ...sourceItem,
                  quantity,
                  batchNumber: `${deqBatchTag} (${deqReason})`,
                  lastAuditedAt: nowIso,
                },
              ];
          const newOccupancy = updatedItems.reduce((acc, curr) => acc + curr.quantity, 0);
          return {
            ...bin,
            currentOccupancyUnits: newOccupancy,
            items: updatedItems,
          };
        }

        return bin;
      });
    });

    const extraNote = notes ? ` | Notes: ${notes}` : '';
    const deqMovement: StockMovement = {
      id: `mov-deq-${Date.now().toString().slice(-5)}`,
      productId,
      productName: sourceItem.productName,
      type: 'damaged',
      quantity,
      previousStock: sourceItem.quantity,
      newStock: sourceItem.quantity - quantity,
      referenceId: `${sourceBin.binCode} -> ${badBinCode}`,
      note: `DEQ Marked (${deqReason}): Auto-moved ${quantity} units of ${sourceItem.sku} from ${sourceBin.binCode} to Bad Bin (${badBinCode})${extraNote} [By ${operatorName}]`,
      timestamp: nowIso,
      staffName: operatorName,
    };
    setStockMovements((prev) => [deqMovement, ...prev]);

    addWmsTransactionLogEntry({
      category: 'bin_audit',
      action: 'DEQ Marked -> Auto Moved to Bad Bin',
      referenceId: badBinCode,
      title: `DEQ Marked: ${quantity}x ${sourceItem.sku} → ${badBinCode}`,
      description: `Packer ${operatorName} marked ${quantity} unit(s) of "${sourceItem.productName}" (${sourceItem.sku}) as DEQ (${deqReason}) in ${sourceBin.binCode}. Automatically moved to Bad Bin (${badBinCode}).${extraNote}`,
      operatorName,
      operatorRole: 'picker',
      status: 'completed',
      changes: {
        before: { sourceBin: sourceBin.binCode, quantity: sourceItem.quantity },
        after: {
          sourceBin: sourceBin.binCode,
          remainingQty: sourceItem.quantity - quantity,
          badBin: badBinCode,
          deqQty: quantity,
          deqReason,
        },
      },
      metadata: {
        sourceBinId,
        badBinCode,
        productId,
        sku: sourceItem.sku,
        quantity,
        deqReason,
      },
    });

    return {
      success: true,
      message: `Marked ${quantity} unit(s) of ${sourceItem.productName} (${sourceItem.sku}) as DEQ (${deqReason}) and automatically moved from ${sourceBin.binCode} to Bad Bin (${badBinCode})!`,
      badBinCode,
    };
  };

  function addWmsTransactionLogEntry(
    entry: Omit<WmsTransactionLogEntry, 'id' | 'timestamp'>
  ) {
    const newLog: WmsTransactionLogEntry = {
      ...entry,
      id: `TXN-WMS-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`,
      timestamp: new Date().toISOString(),
    };
    setWmsTransactionLogs((prev) => [newLog, ...prev]);
  }

  const requestWarehouseHierarchyChange = (params: {
    entityType: HierarchyEntityType;
    action: HierarchyActionType;
    targetId?: string;
    targetName: string;
    requestedByRole: 'store' | 'admin';
    requestedByName: string;
    storeId?: string;
    storeName?: string;
    warehouseId?: string;
    warehouseName?: string;
    details: Record<string, any>;
    reason?: string;
  }): { success: boolean; message: string; autoApproved: boolean; request?: WarehouseHierarchyRequest } => {
    const {
      entityType,
      action,
      targetId,
      targetName,
      requestedByRole,
      requestedByName,
      storeId,
      storeName,
      warehouseId,
      warehouseName,
      details,
      reason,
    } = params;

    const reqId = `REQ-WH-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;

    if (requestedByRole === 'admin') {
      // Direct Admin Execution
      if (entityType === 'warehouse') {
        if (action === 'add') {
          const newWh: CocoWarehouse = {
            id: details.id || `wh_${Date.now().toString().slice(-6)}`,
            code: details.code || 'COCO-WH-NEW',
            name: details.name || targetName,
            outletId: details.outletId || 'out_hazratganj',
            city: details.city || 'Lucknow',
            address: details.address || '',
            pincode: details.pincode || '226001',
            totalAisles: details.totalAisles || 1,
            totalBins: details.totalBins || 4,
            activePickersCount: details.activePickersCount || 1,
          };
          setWmsWarehouses((prev) => [...prev, newWh]);
        } else if (action === 'edit' && targetId) {
          setWmsWarehouses((prev) =>
            prev.map((wh) => (wh.id === targetId ? { ...wh, ...details } : wh))
          );
        } else if (action === 'delete' && (targetId || targetName)) {
          setWmsWarehouses((prev) => {
            const remaining = prev.filter(
              (wh) => wh.id !== targetId && wh.code !== targetId && wh.name !== targetName
            );
            return remaining;
          });
        }
      } else if (entityType === 'aisle_floor') {
        if (action === 'add') {
          const newAisle: WarehouseAisle = {
            code: details.code || 'A05',
            name: details.name || targetName,
            categorySpecialty: details.categorySpecialty || 'general',
            rackCount: details.rackCount || 2,
            zone: details.zone || 'fast_pick',
          };
          setWmsAisles((prev) => [...prev, newAisle]);
        } else if (action === 'edit' && targetId) {
          setWmsAisles((prev) =>
            prev.map((a) => (a.code === targetId ? { ...a, ...details } : a))
          );
        } else if (action === 'delete' && (targetId || targetName)) {
          setWmsAisles((prev) =>
            prev.filter((a) => a.code !== targetId && a.name !== targetName && a.code !== targetName)
          );
          if (targetId) {
            setWmsRacks((prev) => prev.filter((r) => r.aisleCode !== targetId));
          }
        }
      } else if (entityType === 'bin') {
        if (action === 'add') {
          const newBin: WarehouseBin = {
            id: details.id || `bin_${details.aisleCode || 'a01'}_${Date.now().toString().slice(-5)}`,
            warehouseId: details.warehouseId || activeWmsWarehouseId,
            warehouseName: details.warehouseName || 'Hazratganj Central COCO Hub',
            aisleCode: details.aisleCode || 'A01',
            rackCode: details.rackCode || 'R01',
            shelfLevel: details.shelfLevel || 1,
            binCode: details.binCode || targetName,
            zone: details.zone || 'fast_pick',
            velocityTier: details.velocityTier || 'fast',
            maxCapacityUnits: details.maxCapacityUnits || 50,
            currentOccupancyUnits: 0,
            allowedCategories: details.allowedCategories || ['smartphones'],
            items: [],
            status: details.status || 'active',
          };
          setWmsBins((prev) => [...prev, newBin]);
        } else if (action === 'edit' && targetId) {
          setWmsBins((prev) =>
            prev.map((b) => (b.id === targetId || b.binCode === targetId ? { ...b, ...details } : b))
          );
        } else if (action === 'delete' && (targetId || targetName)) {
          setWmsBins((prev) =>
            prev.filter(
              (b) => b.id !== targetId && b.binCode !== targetId && b.binCode !== targetName
            )
          );
        }
      }

      addWmsTransactionLogEntry({
        category: 'warehouse_master',
        action: `Admin ${action.toUpperCase()}: ${entityType}`,
        referenceId: targetId || reqId,
        title: `Admin Executed ${action} on ${targetName}`,
        description: `Direct execution by ${requestedByName}. Action: ${action} on ${entityType} (${targetName}).`,
        operatorName: requestedByName,
        operatorRole: 'admin',
        status: 'completed',
        metadata: { entityType, action, targetId, targetName, details },
      });

      return {
        success: true,
        message: `Directly executed as Admin! ${targetName} was ${action}ed successfully.`,
        autoApproved: true,
      };
    }

    // Store Request (Requires Admin Approval)
    const newRequest: WarehouseHierarchyRequest = {
      id: reqId,
      entityType,
      action,
      targetId,
      targetName,
      requestedByRole: 'store',
      requestedByName,
      storeId: storeId || 'out_hazratganj',
      storeName: storeName || 'Hazratganj Flagship Store',
      warehouseId: warehouseId || activeWmsWarehouseId,
      warehouseName: warehouseName || 'Hazratganj Central COCO Hub',
      details,
      reason: reason || 'Store operational requirement',
      status: 'pending_admin_approval',
      createdAt: new Date().toISOString(),
    };

    setWmsHierarchyRequests((prev) => [newRequest, ...prev]);

    addWmsTransactionLogEntry({
      category: 'warehouse_master',
      action: `Store Request: ${action.toUpperCase()} ${entityType}`,
      referenceId: reqId,
      title: `Store Submitted ${action} Request for ${targetName}`,
      description: `Store Manager ${requestedByName} requested to ${action} ${entityType} (${targetName}). Requires Central Admin approval.`,
      operatorName: requestedByName,
      operatorRole: 'store_manager',
      status: 'pending_approval',
      metadata: { reqId, entityType, action, reason },
    });

    return {
      success: true,
      message: `Request ${reqId} created! Your Store request to ${action} ${targetName} has been submitted for Central Admin approval.`,
      autoApproved: false,
      request: newRequest,
    };
  };

  const bulkImportWarehouseBins = (params: {
    warehouseId?: string;
    warehouseName?: string;
    requestedByName?: string;
    rows: Array<{
      binCode: string;
      aisleCode?: string;
      rackCode?: string;
      shelfLevel?: number;
      zone?: WarehouseZoneType;
      velocityTier?: VelocityTier;
      maxCapacityUnits?: number;
      allowedCategories?: ProductCategory[];
      status?: 'active' | 'inactive';
    }>;
  }) => {
    const targetWhId = params.warehouseId || activeWmsWarehouseId;
    const targetWh = wmsWarehouses.find((w) => w.id === targetWhId);
    const targetWhName = params.warehouseName || targetWh?.name || 'COCO Store Warehouse';
    const operator = params.requestedByName || currentUser.name || 'Warehouse Admin';

    if (!params.rows || params.rows.length === 0) {
      return {
        success: false,
        message: 'No valid bin rows found to import.',
        createdCount: 0,
        updatedCount: 0,
        skippedCount: 0,
      };
    }

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const discoveredAisles = new Set<string>();

    setWmsBins((prevBins) => {
      const nextBins = [...prevBins];

      params.rows.forEach((row, idx) => {
        const cleanCode = (row.binCode || '').trim().toUpperCase();
        if (!cleanCode) {
          skippedCount++;
          return;
        }

        const cleanAisle = (row.aisleCode || cleanCode.split('-')[0] || 'A01').trim().toUpperCase();
        const cleanRack = (row.rackCode || cleanCode.split('-')[1] || 'R01').trim().toUpperCase();
        discoveredAisles.add(cleanAisle);

        const existingIndex = nextBins.findIndex(
          (b) =>
            b.warehouseId === targetWhId &&
            b.binCode.trim().toUpperCase() === cleanCode
        );

        if (existingIndex !== -1) {
          const existing = nextBins[existingIndex];
          nextBins[existingIndex] = {
            ...existing,
            aisleCode: cleanAisle,
            rackCode: cleanRack,
            shelfLevel: row.shelfLevel ?? existing.shelfLevel,
            zone: row.zone || existing.zone,
            velocityTier: row.velocityTier || existing.velocityTier,
            maxCapacityUnits: row.maxCapacityUnits ?? existing.maxCapacityUnits,
            allowedCategories:
              row.allowedCategories && row.allowedCategories.length > 0
                ? row.allowedCategories
                : existing.allowedCategories,
            status: row.status || existing.status || 'active',
          };
          updatedCount++;
        } else {
          nextBins.push({
            id: `bin_${targetWhId}_${Date.now()}_${idx}`,
            warehouseId: targetWhId,
            warehouseName: targetWhName,
            aisleCode: cleanAisle,
            rackCode: cleanRack,
            shelfLevel: row.shelfLevel || 1,
            binCode: cleanCode,
            zone: row.zone || 'fast_pick',
            velocityTier: row.velocityTier || 'fast',
            maxCapacityUnits: row.maxCapacityUnits || 50,
            currentOccupancyUnits: 0,
            allowedCategories:
              row.allowedCategories && row.allowedCategories.length > 0
                ? row.allowedCategories
                : ['smartphones', 'phone_accessories'],
            items: [],
            status: row.status || 'active',
          });
          createdCount++;
        }
      });

      return nextBins;
    });

    // Ensure any new aisles referenced in the Excel import exist in wmsAisles
    if (discoveredAisles.size > 0) {
      setWmsAisles((prevAisles) => {
        const existingCodes = new Set(prevAisles.map((a) => a.code.toUpperCase()));
        const addedAisles: WarehouseAisle[] = [];
        discoveredAisles.forEach((code) => {
          if (!existingCodes.has(code)) {
            addedAisles.push({
              code,
              name: `Aisle ${code} - Imported Floor Section`,
              categorySpecialty: 'smartphones',
              rackCount: 4,
              zone: 'fast_pick',
            });
          }
        });
        return addedAisles.length > 0 ? [...prevAisles, ...addedAisles] : prevAisles;
      });
    }

    addWmsTransactionLogEntry({
      category: 'warehouse_master',
      action: 'Bulk Excel Bin Import',
      referenceId: `BULK-BIN-${Date.now().toString().slice(-5)}`,
      title: `Bulk Excel Import: ${createdCount} Created, ${updatedCount} Updated`,
      description: `${operator} imported ${createdCount + updatedCount} bins into ${targetWhName} via Excel.`,
      operatorName: operator,
      operatorRole: 'admin',
      status: 'completed',
      metadata: {
        warehouseId: targetWhId,
        warehouseName: targetWhName,
        createdCount,
        updatedCount,
        skippedCount,
      },
    });

    return {
      success: true,
      message: `Excel Bin Import Complete for ${targetWhName}: ${createdCount} new bin(s) created, ${updatedCount} existing bin(s) updated.`,
      createdCount,
      updatedCount,
      skippedCount,
    };
  };

  const reviewWarehouseHierarchyRequest = (
    requestId: string,
    decision: 'approved' | 'rejected',
    reviewerName: string = 'Central Admin (Amit Khurana)',
    rejectionReason?: string
  ): { success: boolean; message: string } => {
    const req = wmsHierarchyRequests.find((r) => r.id === requestId);
    if (!req) return { success: false, message: 'Request not found.' };

    if (decision === 'approved') {
      const { entityType, action, targetId, targetName, details } = req;
      if (entityType === 'warehouse') {
        if (action === 'add') {
          const newWh: CocoWarehouse = {
            id: details.id || `wh_${Date.now().toString().slice(-6)}`,
            code: details.code || 'COCO-WH-NEW',
            name: details.name || targetName,
            outletId: details.outletId || 'out_hazratganj',
            city: details.city || 'Lucknow',
            address: details.address || '',
            pincode: details.pincode || '226001',
            totalAisles: details.totalAisles || 1,
            totalBins: details.totalBins || 4,
            activePickersCount: details.activePickersCount || 1,
          };
          setWmsWarehouses((prev) => [...prev, newWh]);
        } else if (action === 'edit' && targetId) {
          setWmsWarehouses((prev) =>
            prev.map((wh) => (wh.id === targetId ? { ...wh, ...details } : wh))
          );
        } else if (action === 'delete' && (targetId || targetName)) {
          setWmsWarehouses((prev) =>
            prev.filter((wh) => wh.id !== targetId && wh.code !== targetId && wh.name !== targetName)
          );
        }
      } else if (entityType === 'aisle_floor') {
        if (action === 'add') {
          const newAisle: WarehouseAisle = {
            code: details.code || 'A05',
            name: details.name || targetName,
            categorySpecialty: details.categorySpecialty || 'general',
            rackCount: details.rackCount || 2,
            zone: details.zone || 'fast_pick',
          };
          setWmsAisles((prev) => [...prev, newAisle]);
        } else if (action === 'edit' && targetId) {
          setWmsAisles((prev) =>
            prev.map((a) => (a.code === targetId ? { ...a, ...details } : a))
          );
        } else if (action === 'delete' && (targetId || targetName)) {
          setWmsAisles((prev) =>
            prev.filter((a) => a.code !== targetId && a.name !== targetName && a.code !== targetName)
          );
        }
      } else if (entityType === 'bin') {
        if (action === 'add') {
          const newBin: WarehouseBin = {
            id: details.id || `bin_${details.aisleCode || 'a01'}_${Date.now().toString().slice(-5)}`,
            warehouseId: details.warehouseId || activeWmsWarehouseId,
            warehouseName: details.warehouseName || 'Hazratganj Central COCO Hub',
            aisleCode: details.aisleCode || 'A01',
            rackCode: details.rackCode || 'R01',
            shelfLevel: details.shelfLevel || 1,
            binCode: details.binCode || targetName,
            zone: details.zone || 'fast_pick',
            velocityTier: details.velocityTier || 'fast',
            maxCapacityUnits: details.maxCapacityUnits || 50,
            currentOccupancyUnits: 0,
            allowedCategories: details.allowedCategories || ['smartphones'],
            items: [],
          };
          setWmsBins((prev) => [...prev, newBin]);
        } else if (action === 'edit' && targetId) {
          setWmsBins((prev) =>
            prev.map((b) => (b.id === targetId || b.binCode === targetId ? { ...b, ...details } : b))
          );
        } else if (action === 'delete' && (targetId || targetName)) {
          setWmsBins((prev) =>
            prev.filter((b) => b.id !== targetId && b.binCode !== targetId && b.binCode !== targetName)
          );
        }
      }

      setWmsHierarchyRequests((prev) =>
        prev.map((r) =>
          r.id === requestId
            ? { ...r, status: 'approved', reviewedAt: new Date().toISOString(), reviewedBy: reviewerName }
            : r
        )
      );

      addWmsTransactionLogEntry({
        category: 'warehouse_master',
        action: `Admin Approved: ${req.action.toUpperCase()} ${req.entityType}`,
        referenceId: req.id,
        title: `Admin Approved ${req.targetName}`,
        description: `Central Admin (${reviewerName}) approved Store request ${requestId}. Applied changes to ${req.entityType}.`,
        operatorName: reviewerName,
        operatorRole: 'admin',
        status: 'completed',
        metadata: { requestId, entityType: req.entityType, action: req.action },
      });

      return {
        success: true,
        message: `Admin approved request ${requestId}! Changes successfully applied to ${req.targetName}.`,
      };
    } else {
      setWmsHierarchyRequests((prev) =>
        prev.map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: 'rejected',
                reviewedAt: new Date().toISOString(),
                reviewedBy: reviewerName,
                rejectionReason: rejectionReason || 'Declined by Central Admin',
              }
            : r
        )
      );

      addWmsTransactionLogEntry({
        category: 'warehouse_master',
        action: `Admin Rejected: ${req.action.toUpperCase()} ${req.entityType}`,
        referenceId: req.id,
        title: `Admin Rejected Request ${req.id}`,
        description: `Central Admin rejected Store request for ${req.targetName}. Reason: ${rejectionReason || 'Declined'}.`,
        operatorName: reviewerName,
        operatorRole: 'admin',
        status: 'rejected',
        metadata: { requestId, rejectionReason },
      });

      return {
        success: true,
        message: `Request ${requestId} was rejected.`,
      };
    }
  };

  const toggleWarehouseBinStatus = (
    binId: string,
    operatorName = 'WMS Supervisor'
  ): { success: boolean; message: string; status: 'active' | 'inactive' } => {
    const targetBin = wmsBins.find((b) => b.id === binId);
    if (!targetBin) {
      return { success: false, message: 'Bin not found.', status: 'active' };
    }
    const currentStatus: 'active' | 'inactive' = (targetBin.status ?? 'active') === 'inactive' ? 'inactive' : 'active';
    const nextStatus: 'active' | 'inactive' = currentStatus === 'active' ? 'inactive' : 'active';

    setWmsBins((prev) =>
      prev.map((b) => (b.id === binId ? { ...b, status: nextStatus } : b))
    );

    addWmsTransactionLogEntry({
      category: 'warehouse_master',
      action: `Bin Status Changed to ${nextStatus.toUpperCase()}`,
      referenceId: targetBin.binCode,
      title: `Bin ${targetBin.binCode} marked ${nextStatus === 'active' ? 'Active' : 'Inactive'}`,
      description: `${operatorName} updated status of bin ${targetBin.binCode} from ${currentStatus} to ${nextStatus}.`,
      operatorName,
      operatorRole: 'supervisor',
      status: 'completed',
      changes: { before: { status: currentStatus }, after: { status: nextStatus } },
      metadata: { binId, binCode: targetBin.binCode },
    });

    return {
      success: true,
      message: `Bin ${targetBin.binCode} is now ${nextStatus === 'active' ? 'Active' : 'Inactive'}.`,
      status: nextStatus,
    };
  };

  const restoreWmsAndStoreToDefault = (): { success: boolean; message: string } => {
    try {
      const snap = JSON.parse(JSON.stringify(DEFAULT_WMS_SNAPSHOT));
      setWmsWarehouses(snap.warehouses);
      setWmsAisles(snap.aisles);
      setWmsRacks(snap.racks);
      setWmsBins(snap.bins);
      setWmsStaff(snap.staff);
      setWmsPackerRequests(snap.packerRequests || INITIAL_WMS_PACKER_REQUESTS);
      setPackerLoginOtps(snap.packerLoginOtps || INITIAL_PACKER_LOGIN_OTPS);
      setWmsPicklists(snap.picklists);
      setWmsInboundShipments(snap.inboundShipments);
      setWmsPutawayTasks(snap.putawayTasks);
      setWmsHierarchyRequests(snap.hierarchyRequests || INITIAL_WMS_HIERARCHY_REQUESTS);
      setWmsTransactionLogs(snap.transactionLogs || INITIAL_WMS_TRANSACTION_LOGS);
      setMotherHubTots(INITIAL_MOTHER_HUB_TOTS);
      setMotherHubPicklists(INITIAL_MOTHER_HUB_PICKLISTS);
      setActiveWmsWarehouseId('wh_hazratganj_coco');

      localStorage.removeItem(`${STORAGE_KEY_PREFIX}wms_warehouses`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}wms_aisles`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}wms_racks`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}wms_bins`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}wms_staff`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}wms_packer_requests`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}packer_login_otps`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}wms_picklists`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}wms_inbound`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}wms_putaway`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}wms_hierarchy_requests`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}wms_transaction_logs`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}mother_hub_tots`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}mother_hub_picklists`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}active_wms_wh`);

      setOrders(INITIAL_ORDERS);
      setProducts(INITIAL_PRODUCTS);
      setCategories(INITIAL_CATEGORIES);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}orders`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}products`);
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}categories`);

      return {
        success: true,
        message:
          'Restore to Default executed successfully! All WMS warehouse aisles, racks, bins, picklists, transaction logs, and orders restored to pristine initial default state.',
      };
    } catch (err: any) {
      return {
        success: false,
        message: `Restore failed: ${err?.message || 'Unknown error'}`,
      };
    }
  };

  // --- Mother Hub & B2B Supply Chain Suite Functions ---
  const createSupplyChainPO = (poData: {
    poType: SupplyChainPOType;
    sourceId: string;
    sourceName: string;
    sourceType: 'mother_hub' | 'b2b_dealer';
    destinationType: 'store' | 'warehouse';
    destinationId: string;
    destinationName: string;
    destinationAddress?: string;
    items: {
      productId: string;
      sku: string;
      barcode: string;
      productName: string;
      category: ProductCategory;
      orderedQuantity: number;
      unitCost: number;
      gstRate: number;
    }[];
    requiredDate: string;
    priority: 'standard' | 'urgent' | 'bulk';
    notes?: string;
    createdBy?: string;
  }): { success: boolean; message: string; po?: SupplyChainPO } => {
    try {
      const prefix = poData.poType === 'mother_hub' ? 'MH' : 'B2B';
      const seq = Math.floor(1000 + Math.random() * 9000);
      const poId = `PO-2026-${prefix}-${seq}`;

      let subtotal = 0;
      let taxTotal = 0;
      let totalQuantity = 0;

      const items: SupplyChainPOItem[] = poData.items.map((item, idx) => {
        const itemSubtotal = item.unitCost * item.orderedQuantity;
        const itemTax = (itemSubtotal * (item.gstRate || 18)) / 100;
        const itemTotal = itemSubtotal + itemTax;

        subtotal += itemSubtotal;
        taxTotal += itemTax;
        totalQuantity += item.orderedQuantity;

        return {
          id: `poi_${Date.now()}_${idx}`,
          productId: item.productId,
          sku: item.sku,
          barcode: item.barcode,
          productName: item.productName,
          category: item.category,
          orderedQuantity: item.orderedQuantity,
          unitCost: item.unitCost,
          gstRate: item.gstRate || 18,
          taxAmount: Math.round(itemTax),
          totalAmount: Math.round(itemTotal),
        };
      });

      const grandTotal = Math.round(subtotal + taxTotal);

      const newPO: SupplyChainPO = {
        id: poId,
        poType: poData.poType,
        sourceId: poData.sourceId,
        sourceName: poData.sourceName,
        sourceType: poData.sourceType,
        destinationType: poData.destinationType,
        destinationId: poData.destinationId,
        destinationName: poData.destinationName,
        destinationAddress: poData.destinationAddress,
        items,
        totalQuantity,
        subtotal: Math.round(subtotal),
        taxTotal: Math.round(taxTotal),
        grandTotal,
        status: 'submitted',
        paymentStatus: 'unpaid',
        settledAmount: 0,
        createdAt: new Date().toISOString(),
        createdBy: poData.createdBy || (currentRole === 'super_admin' ? 'Central Admin' : 'Store Manager'),
        requiredDate: poData.requiredDate,
        priority: poData.priority,
        notes: poData.notes,
      };

      setSupplyChainPOs((prev) => [newPO, ...prev]);

      return {
        success: true,
        message: `Purchase Order ${poId} created successfully for ${poData.sourceName}!`,
        po: newPO,
      };
    } catch (err: any) {
      return { success: false, message: `Failed to create PO: ${err?.message || 'Error'}` };
    }
  };

  const updateSupplyChainPO = (id: string, updates: Partial<SupplyChainPO>): { success: boolean; message: string } => {
    setSupplyChainPOs((prev) =>
      prev.map((po) => (po.id === id ? { ...po, ...updates } : po))
    );
    return { success: true, message: `PO ${id} updated.` };
  };

  const acceptSupplyChainPO = (id: string, acceptedBy?: string): { success: boolean; message: string } => {
    const target = supplyChainPOs.find((p) => p.id === id);
    if (!target) return { success: false, message: `PO ${id} not found.` };

    const acceptor = acceptedBy || (target.sourceType === 'mother_hub' ? 'Afzal Khan (Mother Hub VP)' : `${target.sourceName} Fulfillment Desk`);

    setSupplyChainPOs((prev) =>
      prev.map((po) =>
        po.id === id
          ? {
              ...po,
              status: 'accepted',
              acceptedAt: new Date().toISOString(),
              acceptedBy: acceptor,
            }
          : po
      )
    );
    return { success: true, message: `Purchase Order ${id} accepted by ${acceptor}!` };
  };

  const packSupplyChainPO = (
    id: string,
    packingDetails: SupplyChainPackingDetails
  ): { success: boolean; message: string } => {
    setSupplyChainPOs((prev) =>
      prev.map((po) => {
        if (po.id !== id) return po;
        const updatedItems = po.items.map((it) => ({
          ...it,
          packedQuantity: it.packedQuantity ?? it.orderedQuantity,
        }));
        return {
          ...po,
          status: 'packed',
          items: updatedItems,
          packingDetails,
        };
      })
    );
    return { success: true, message: `PO ${id} packed successfully! Seal: ${packingDetails.securitySealNo}` };
  };

  const dispatchSupplyChainPO = (
    id: string,
    dispatchDetails: SupplyChainDispatchDetails
  ): { success: boolean; message: string } => {
    setSupplyChainPOs((prev) =>
      prev.map((po) =>
        po.id === id
          ? {
              ...po,
              status: 'dispatched',
              dispatchDetails,
            }
          : po
      )
    );
    return {
      success: true,
      message: `PO ${id} dispatched via ${dispatchDetails.carrierName}! Vehicle: ${dispatchDetails.vehicleNo}, Challan: ${dispatchDetails.outwardChallanNo}`,
    };
  };

  const receiveSupplyChainPO = (
    id: string,
    grnDetails: SupplyChainGRNDetails,
    targetBinCode?: string
  ): { success: boolean; message: string; grnNumber?: string } => {
    const target = supplyChainPOs.find((p) => p.id === id);
    if (!target) return { success: false, message: `PO ${id} not found.` };

    // Update PO status to received and save GRN details
    setSupplyChainPOs((prev) =>
      prev.map((po) => {
        if (po.id !== id) return po;
        const updatedItems = po.items.map((it) => {
          const recQty = it.packedQuantity ?? it.orderedQuantity;
          return {
            ...it,
            receivedQuantity: recQty,
            damagedQuantity: grnDetails.totalUnitsDamaged > 0 ? 0 : 0,
          };
        });
        return {
          ...po,
          status: 'received',
          items: updatedItems,
          grnDetails,
        };
      })
    );

    // Increment inventory stock in products
    target.items.forEach((item) => {
      const acceptedQty = item.packedQuantity ?? item.orderedQuantity;
      if (acceptedQty > 0) {
        setProducts((prev) =>
          prev.map((prod) => {
            if (prod.id === item.productId || prod.sku === item.sku) {
              return {
                ...prod,
                stock: {
                  ...prod.stock,
                  onHand: prod.stock.onHand + acceptedQty,
                },
              };
            }
            return prod;
          })
        );

        // Add stock movement entry
        const movementId = `sm_grn_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        setStockMovements((prev) => [
          {
            id: movementId,
            productId: item.productId,
            productName: item.productName,
            type: 'received',
            quantity: acceptedQty,
            previousStock: 0,
            newStock: acceptedQty,
            referenceId: grnDetails.grnNumber,
            note: `GRN Receipt from ${target.sourceName} (${target.id})`,
            timestamp: new Date().toISOString(),
            staffName: grnDetails.receivedBy || 'WMS Receiving Lead',
            outletId: target.destinationId,
            outletName: target.destinationName,
          },
          ...prev,
        ]);
      }
    });

    // Add WMS Transaction Log
    addWmsTransactionLogEntry({
      category: 'inbound_receiving',
      action: 'GRN Received',
      referenceId: grnDetails.grnNumber,
      title: `Inbound PO GRN ${grnDetails.grnNumber} generated`,
      description: `${target.items.length} items (${target.items.map((i) => i.productName).join(', ')}). Total Accepted: ${grnDetails.totalUnitsAccepted} units. Payable: ₹${grnDetails.verifiedPayableAmount.toLocaleString('en-IN')}`,
      operatorName: grnDetails.receivedBy,
      status: 'completed',
      metadata: {
        poId: target.id,
        sourceName: target.sourceName,
        destinationName: target.destinationName,
        dockNumber: grnDetails.dockNumber,
        binCode: targetBinCode || 'DOCK-IN-01',
      },
    });

    // Update balance ledger for Mother Hub or B2B Dealer
    if (target.sourceType === 'mother_hub') {
      setMotherHubs((prev) =>
        prev.map((h) =>
          h.id === target.sourceId
            ? { ...h, settlementBalance: h.settlementBalance + grnDetails.verifiedPayableAmount }
            : h
        )
      );
    } else {
      setB2BDealers((prev) =>
        prev.map((d) =>
          d.id === target.sourceId
            ? { ...d, currentOutstanding: d.currentOutstanding + grnDetails.verifiedPayableAmount }
            : d
        )
      );
    }

    return {
      success: true,
      message: `GRN ${grnDetails.grnNumber} issued! ${grnDetails.totalUnitsAccepted} units received into inventory. PO is now ready for financial settlement.`,
      grnNumber: grnDetails.grnNumber,
    };
  };

  const settleSupplyChainPO = (
    id: string,
    settlementData: {
      paymentMode: SupplyChainSettlementDetails['paymentMode'];
      transactionRef: string;
      payerAccount: string;
      paidAmount: number;
      settledBy: string;
      notes?: string;
    }
  ): { success: boolean; message: string; voucherNumber?: string; settlementRecord?: SupplyChainSettlementRecord } => {
    const target = supplyChainPOs.find((p) => p.id === id);
    if (!target) return { success: false, message: `PO ${id} not found.` };

    const voucherNumber = `VCHR-2026-${Math.floor(1000 + Math.random() * 9000)}`;

    const settlementDetails: SupplyChainSettlementDetails = {
      settlementVoucherNo: voucherNumber,
      paymentMode: settlementData.paymentMode,
      transactionRef: settlementData.transactionRef,
      paidAmount: settlementData.paidAmount,
      settledAt: new Date().toISOString(),
      settledBy: settlementData.settledBy,
      payerAccount: settlementData.payerAccount,
      notes: settlementData.notes,
    };

    // Update PO
    setSupplyChainPOs((prev) =>
      prev.map((po) =>
        po.id === id
          ? {
              ...po,
              status: 'settled',
              paymentStatus: 'settled',
              settledAmount: settlementData.paidAmount,
              settlementDetails,
            }
          : po
      )
    );

    // Create Settlement Record
    const record: SupplyChainSettlementRecord = {
      id: `STL-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      voucherNumber,
      poId: target.id,
      poNumber: target.id,
      poType: target.poType,
      entityId: target.sourceId,
      entityName: target.sourceName,
      payerStoreId: target.destinationId,
      payerStoreName: target.destinationName,
      amount: settlementData.paidAmount,
      paymentMode: settlementData.paymentMode,
      transactionRef: settlementData.transactionRef,
      settledAt: new Date().toISOString(),
      settledBy: settlementData.settledBy,
      status: 'confirmed',
      notes: settlementData.notes,
    };

    setSupplyChainSettlements((prev) => [record, ...prev]);

    // Reconcile balance in Mother Hub or B2B Dealer
    if (target.sourceType === 'mother_hub') {
      setMotherHubs((prev) =>
        prev.map((h) =>
          h.id === target.sourceId
            ? { ...h, settlementBalance: Math.max(0, h.settlementBalance - settlementData.paidAmount) }
            : h
        )
      );
    } else {
      setB2BDealers((prev) =>
        prev.map((d) =>
          d.id === target.sourceId
            ? { ...d, currentOutstanding: Math.max(0, d.currentOutstanding - settlementData.paidAmount) }
            : d
        )
      );
    }

    return {
      success: true,
      message: `PO ${id} settled successfully! Voucher ${voucherNumber} generated for ₹${settlementData.paidAmount.toLocaleString('en-IN')}.`,
      voucherNumber,
      settlementRecord: record,
    };
  };

  const cancelSupplyChainPO = (id: string, reason?: string): { success: boolean; message: string } => {
    setSupplyChainPOs((prev) =>
      prev.map((po) =>
        po.id === id
          ? {
              ...po,
              status: 'cancelled',
              notes: po.notes ? `${po.notes} | Cancelled: ${reason || 'By admin'}` : `Cancelled: ${reason || 'By admin'}`,
            }
          : po
      )
    );
    return { success: true, message: `PO ${id} has been cancelled.` };
  };

  const createMotherHub = (hub: Omit<MotherHub, 'id'>): { success: boolean; message: string; hub?: MotherHub } => {
    const dup = findPlatformDuplicateIdentity({
      phones: [{ value: hub.phone, label: 'mobile number' }],
      emails: [{ value: hub.email, label: 'email ID' }],
      documents: [{ value: hub.gstin, label: 'GSTIN' }],
    });
    if (dup.duplicate) {
      return {
        success: false,
        message:
          dup.message ||
          'This mobile number, email ID, or GSTIN is already registered with another account.',
      };
    }

    const newHub: MotherHub = {
      ...hub,
      id: `hub_${Date.now()}`,
    };
    setMotherHubs((prev) => [...prev, newHub]);
    return { success: true, message: `Mother Hub ${newHub.shortName} created.`, hub: newHub };
  };

  const updateMotherHub = (hub: MotherHub): { success: boolean; message: string } => {
    const dup = findPlatformDuplicateIdentity(
      {
        phones: [{ value: hub.phone, label: 'mobile number' }],
        emails: [{ value: hub.email, label: 'email ID' }],
        documents: [{ value: hub.gstin, label: 'GSTIN' }],
      },
      { excludeHubId: hub.id }
    );
    if (dup.duplicate) {
      return {
        success: false,
        message:
          dup.message ||
          'This mobile number, email ID, or GSTIN is already registered with another account.',
      };
    }

    setMotherHubs((prev) => prev.map((h) => (h.id === hub.id ? hub : h)));
    return { success: true, message: `Mother Hub ${hub.shortName} updated.` };
  };

  const createB2BDealer = (dealer: Omit<B2BDealer, 'id'>): { success: boolean; message: string; dealer?: B2BDealer } => {
    const dup = findPlatformDuplicateIdentity({
      phones: [{ value: dealer.phone, label: 'mobile number' }],
      emails: [{ value: dealer.email, label: 'email ID' }],
      documents: [{ value: dealer.gstin, label: 'GSTIN' }],
    });
    if (dup.duplicate) {
      return {
        success: false,
        message:
          dup.message ||
          'This mobile number, email ID, or GSTIN is already registered with another account.',
      };
    }

    const newDealer: B2BDealer = {
      ...dealer,
      id: `dealer_${Date.now()}`,
    };
    setB2BDealers((prev) => [...prev, newDealer]);
    return { success: true, message: `B2B Dealer ${newDealer.shortName} registered.`, dealer: newDealer };
  };

  const updateB2BDealer = (dealer: B2BDealer): { success: boolean; message: string } => {
    const dup = findPlatformDuplicateIdentity(
      {
        phones: [{ value: dealer.phone, label: 'mobile number' }],
        emails: [{ value: dealer.email, label: 'email ID' }],
        documents: [{ value: dealer.gstin, label: 'GSTIN' }],
      },
      { excludeDealerId: dealer.id }
    );
    if (dup.duplicate) {
      return {
        success: false,
        message:
          dup.message ||
          'This mobile number, email ID, or GSTIN is already registered with another account.',
      };
    }

    setB2BDealers((prev) => prev.map((d) => (d.id === dealer.id ? dealer : d)));
    return { success: true, message: `B2B Dealer ${dealer.shortName} updated.` };
  };

  const deleteMotherHub = (id: string): { success: boolean; message: string } => {
    setMotherHubs((prev) => prev.filter((h) => h.id !== id));
    setMotherHubPallets((prev) => prev.filter((p) => p.hubId !== id));
    return { success: true, message: `Mother Hub removed successfully.` };
  };

  const bulkDeleteMotherHubs = (ids: string[]): { success: boolean; message: string } => {
    const idSet = new Set(ids);
    setMotherHubs((prev) => prev.filter((h) => !idSet.has(h.id)));
    setMotherHubPallets((prev) => prev.filter((p) => !idSet.has(p.hubId)));
    return { success: true, message: `Removed ${ids.length} Mother Hub facilities.` };
  };

  const deleteB2BDealer = (id: string): { success: boolean; message: string } => {
    setB2BDealers((prev) => prev.filter((d) => d.id !== id));
    return { success: true, message: `B2B Dealer removed.` };
  };

  const bulkDeleteB2BDealers = (ids: string[]): { success: boolean; message: string } => {
    const idSet = new Set(ids);
    setB2BDealers((prev) => prev.filter((d) => !idSet.has(d.id)));
    return { success: true, message: `Removed ${ids.length} B2B Dealers.` };
  };

  // Mother Hub Pallet & Racking Capacity Management
  const createMotherHubPallet = (pallet: Omit<MotherHubPallet, 'id'>): { success: boolean; message: string; pallet?: MotherHubPallet } => {
    const newPallet: MotherHubPallet = {
      ...pallet,
      id: `plt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      lastAuditedAt: new Date().toISOString(),
    };
    setMotherHubPallets((prev) => [newPallet, ...prev]);
    return { success: true, message: `Pallet ${newPallet.palletCode} created successfully.`, pallet: newPallet };
  };

  const updateMotherHubPallet = (pallet: MotherHubPallet): { success: boolean; message: string } => {
    setMotherHubPallets((prev) => prev.map((p) => (p.id === pallet.id ? pallet : p)));
    return { success: true, message: `Pallet ${pallet.palletCode} updated.` };
  };

  const deleteMotherHubPallet = (id: string): { success: boolean; message: string } => {
    setMotherHubPallets((prev) => prev.filter((p) => p.id !== id));
    return { success: true, message: `Pallet deleted successfully.` };
  };

  const bulkDeleteMotherHubPallets = (ids: string[]): { success: boolean; message: string } => {
    const idSet = new Set(ids);
    setMotherHubPallets((prev) => prev.filter((p) => !idSet.has(p.id)));
    return { success: true, message: `Successfully deleted ${ids.length} pallets.` };
  };

  const bulkUpdateMotherHubPalletsStatus = (ids: string[], status: MotherHubPallet['status']): { success: boolean; message: string } => {
    const idSet = new Set(ids);
    setMotherHubPallets((prev) =>
      prev.map((p) => (idSet.has(p.id) ? { ...p, status } : p))
    );
    return { success: true, message: `Updated ${ids.length} pallets to ${status.replace('_', ' ')}.` };
  };

  // Bulk Supply Chain Operations
  const bulkAcceptSupplyChainPOs = (ids: string[], acceptedBy?: string): { success: boolean; message: string } => {
    const idSet = new Set(ids);
    const acceptor = acceptedBy || (currentRole === 'super_admin' ? 'Central Admin' : 'Mother Hub Ops');
    setSupplyChainPOs((prev) =>
      prev.map((po) =>
        idSet.has(po.id) && po.status === 'submitted'
          ? {
              ...po,
              status: 'accepted',
              acceptedAt: new Date().toISOString(),
              acceptedBy: acceptor,
            }
          : po
      )
    );
    return { success: true, message: `Accepted ${ids.length} purchase orders.` };
  };

  const bulkDispatchSupplyChainPOs = (ids: string[], dispatchDetails: SupplyChainDispatchDetails): { success: boolean; message: string } => {
    const idSet = new Set(ids);
    setSupplyChainPOs((prev) =>
      prev.map((po) =>
        idSet.has(po.id) && (po.status === 'accepted' || po.status === 'packed')
          ? {
              ...po,
              status: 'dispatched',
              dispatchDetails,
            }
          : po
      )
    );
    return { success: true, message: `Dispatched ${ids.length} purchase orders.` };
  };

  const bulkSettleSupplyChainPOs = (
    ids: string[],
    settlementData: {
      paymentMode: SupplyChainSettlementDetails['paymentMode'];
      transactionRef: string;
      payerAccount: string;
      settledBy: string;
      notes?: string;
    }
  ): { success: boolean; message: string; totalSettled: number; vouchers: string[] } => {
    const idSet = new Set(ids);
    let totalSettled = 0;
    const vouchers: string[] = [];
    const newRecords: SupplyChainSettlementRecord[] = [];

    setSupplyChainPOs((prev) =>
      prev.map((po) => {
        if (!idSet.has(po.id) || po.paymentStatus === 'settled') return po;

        const payable = po.grnDetails?.verifiedPayableAmount || po.grandTotal;
        totalSettled += payable;
        const voucherNo = `VCHR-2026-${Math.floor(1000 + Math.random() * 9000)}`;
        vouchers.push(voucherNo);

        const settlementDetails: SupplyChainSettlementDetails = {
          settlementVoucherNo: voucherNo,
          paymentMode: settlementData.paymentMode,
          transactionRef: settlementData.transactionRef,
          paidAmount: payable,
          settledAt: new Date().toISOString(),
          settledBy: settlementData.settledBy,
          payerAccount: settlementData.payerAccount,
          notes: settlementData.notes,
        };

        newRecords.push({
          id: `STL-2026-${Math.floor(1000 + Math.random() * 9000)}`,
          voucherNumber: voucherNo,
          poId: po.id,
          poNumber: po.id,
          poType: po.poType,
          entityId: po.sourceId,
          entityName: po.sourceName,
          payerStoreId: po.destinationId,
          payerStoreName: po.destinationName,
          amount: payable,
          paymentMode: settlementData.paymentMode,
          transactionRef: settlementData.transactionRef,
          settledAt: new Date().toISOString(),
          settledBy: settlementData.settledBy,
          status: 'confirmed',
          notes: settlementData.notes,
        });

        return {
          ...po,
          status: 'settled',
          paymentStatus: 'settled',
          settledAmount: payable,
          settlementDetails,
        };
      })
    );

    if (newRecords.length > 0) {
      setSupplyChainSettlements((prev) => [...newRecords, ...prev]);
    }

    return {
      success: true,
      message: `Batch settled ${ids.length} POs totaling ₹${totalSettled.toLocaleString('en-IN')}.`,
      totalSettled,
      vouchers,
    };
  };

  const bulkCancelSupplyChainPOs = (ids: string[], reason?: string): { success: boolean; message: string } => {
    const idSet = new Set(ids);
    setSupplyChainPOs((prev) =>
      prev.map((po) =>
        idSet.has(po.id)
          ? {
              ...po,
              status: 'cancelled',
              notes: po.notes ? `${po.notes} | Bulk Cancelled: ${reason || 'By admin'}` : `Bulk Cancelled: ${reason || 'By admin'}`,
            }
          : po
      )
    );
    return { success: true, message: `Cancelled ${ids.length} purchase orders.` };
  };

  // --- Mother Hub Tot ID, Picklist, Dispatch & Store Receiving / Putaway Workflow ---
  const suggestPutawayBinForWarehouse = (
    warehouseId: string,
    productId: string,
    sku: string,
    quantity: number,
    category: ProductCategory
  ): WarehouseBin | null => {
    const binsInWh = wmsBins.filter(
      (b) =>
        b.warehouseId === warehouseId &&
        b.status !== 'inactive' &&
        b.binCode !== 'BAD-BIN-DEQ-01' &&
        b.aisleCode !== 'DEQ'
    );
    if (binsInWh.length === 0) return null;

    const existingSkuBin = binsInWh.find(
      (b) =>
        b.items.some((it) => it.productId === productId || it.sku === sku) &&
        b.maxCapacityUnits - b.currentOccupancyUnits >= quantity
    );
    if (existingSkuBin) return existingSkuBin;

    const catBin = binsInWh.find(
      (b) =>
        b.allowedCategories.includes(category) &&
        b.maxCapacityUnits - b.currentOccupancyUnits >= quantity
    );
    if (catBin) return catBin;

    const anyCapacityBin = binsInWh.find(
      (b) => b.maxCapacityUnits - b.currentOccupancyUnits >= quantity
    );
    return anyCapacityBin || binsInWh[0];
  };

  const createMotherHubTot = (params: {
    poId: string;
    totCode?: string;
    items?: { productId: string; orderedQty: number }[];
    createdBy?: string;
  }): { success: boolean; message: string; tot?: MotherHubTot } => {
    const po = supplyChainPOs.find((p) => p.id === params.poId);
    if (!po) return { success: false, message: 'Purchase Order not found.' };
    if (po.poType !== 'mother_hub') {
      return { success: false, message: 'Tot IDs can only be created for Mother Hub POs.' };
    }

    const seq = Math.floor(1000 + Math.random() * 9000);
    const resolvedTotCode = (params.totCode?.trim() || `TOT-MH-${seq}`).toUpperCase();
    if (motherHubTots.some((t) => t.totCode.toUpperCase() === resolvedTotCode)) {
      return { success: false, message: `Tot ID ${resolvedTotCode} already exists.` };
    }

    const hub = motherHubs.find((h) => h.id === po.sourceId);
    const linkedPicklist = motherHubPicklists.find((pk) => pk.poId === po.id);

    const sourceItems =
      params.items && params.items.length > 0
        ? params.items
            .map((sel) => {
              const poItem = po.items.find((i) => i.productId === sel.productId);
              if (!poItem || sel.orderedQty <= 0) return null;
              return { poItem, qty: sel.orderedQty };
            })
            .filter(Boolean) as { poItem: SupplyChainPOItem; qty: number }[]
        : po.items.map((poItem) => ({ poItem, qty: poItem.orderedQuantity }));

    if (sourceItems.length === 0) {
      return { success: false, message: 'Select at least one SKU with positive quantity for this Tot.' };
    }

    const totId = `tot_mh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const totItems: MotherHubTotItem[] = sourceItems.map(({ poItem, qty }, idx) => ({
      id: `toti_${Date.now()}_${idx}`,
      productId: poItem.productId,
      sku: poItem.sku,
      barcode: poItem.barcode,
      productName: poItem.productName,
      category: poItem.category,
      orderedQty: qty,
      pickedQty: 0,
      isPicked: false,
      receivedQty: 0,
      putawayQty: 0,
      damagedQty: 0,
      shortQty: 0,
    }));

    const newTot: MotherHubTot = {
      id: totId,
      totCode: resolvedTotCode,
      motherHubId: po.sourceId,
      motherHubName: hub?.shortName || po.sourceName,
      poId: po.id,
      picklistId: linkedPicklist?.id,
      destinationStoreId: po.destinationId,
      destinationStoreName: po.destinationName,
      status: linkedPicklist?.assignedPackerId ? 'picklist_assigned' : 'created',
      assignedPackerId: linkedPicklist?.assignedPackerId,
      assignedPackerName: linkedPicklist?.assignedPackerName,
      createdAt: new Date().toISOString(),
      createdBy: params.createdBy || currentUser?.name || 'Mother Hub Supervisor',
      items: totItems,
    };

    setMotherHubTots((prev) => [newTot, ...prev]);

    setSupplyChainPOs((prev) =>
      prev.map((p) =>
        p.id === po.id
          ? { ...p, totIds: Array.from(new Set([...(p.totIds || []), totId])) }
          : p
      )
    );

    if (linkedPicklist) {
      setMotherHubPicklists((prev) =>
        prev.map((pk) =>
          pk.id === linkedPicklist.id
            ? { ...pk, totIds: Array.from(new Set([...pk.totIds, totId])) }
            : pk
        )
      );
    }

    return {
      success: true,
      message: `Tot ${resolvedTotCode} created for ${po.id} (${po.destinationName}).`,
      tot: newTot,
    };
  };

  const deleteMotherHubTot = (totId: string): { success: boolean; message: string } => {
    const tot = motherHubTots.find((t) => t.id === totId || t.totCode === totId);
    if (!tot) return { success: false, message: 'Tot ID not found.' };
    if (
      ['dispatched_to_store', 'receiving_started', 'received', 'putaway_in_progress', 'putaway_completed'].includes(
        tot.status
      )
    ) {
      return { success: false, message: `Cannot delete ${tot.totCode} after dispatch to store.` };
    }

    setMotherHubTots((prev) => prev.filter((t) => t.id !== tot.id));
    setSupplyChainPOs((prev) =>
      prev.map((p) =>
        p.id === tot.poId
          ? { ...p, totIds: (p.totIds || []).filter((id) => id !== tot.id) }
          : p
      )
    );
    setMotherHubPicklists((prev) =>
      prev.map((pk) =>
        pk.id === tot.picklistId
          ? { ...pk, totIds: pk.totIds.filter((id) => id !== tot.id) }
          : pk
      )
    );

    return { success: true, message: `Tot ${tot.totCode} deleted.` };
  };

  const createMotherHubPicklistFromPO = (
    poId: string,
    createdBy?: string
  ): { success: boolean; message: string; picklist?: MotherHubPicklist } => {
    const po = supplyChainPOs.find((p) => p.id === poId);
    if (!po) return { success: false, message: 'Purchase Order not found.' };
    if (po.poType !== 'mother_hub') {
      return { success: false, message: 'Only Mother Hub POs support Mother Hub picklists.' };
    }

    const existing = motherHubPicklists.find((pk) => pk.poId === poId);
    if (existing) {
      return { success: true, message: `Picklist ${existing.id} already exists for ${poId}.`, picklist: existing };
    }

    const hub = motherHubs.find((h) => h.id === po.sourceId);
    const existingTotsForPo = motherHubTots.filter((t) => t.poId === po.id);
    const picklistId = `MHPICK-2026-${Math.floor(100 + Math.random() * 900)}`;

    const newPicklist: MotherHubPicklist = {
      id: picklistId,
      poId: po.id,
      motherHubId: po.sourceId,
      motherHubName: hub?.shortName || po.sourceName,
      destinationStoreId: po.destinationId,
      destinationStoreName: po.destinationName,
      totIds: existingTotsForPo.map((t) => t.id),
      status: 'unassigned',
      items: po.items.map((it, idx) => ({
        id: `mhpi_${Date.now()}_${idx}`,
        productId: it.productId,
        sku: it.sku,
        barcode: it.barcode,
        productName: it.productName,
        category: it.category,
        orderedQty: it.orderedQuantity,
        pickedQty: 0,
        isVerified: false,
        palletCode: 'PLT-A01-01',
      })),
      createdAt: new Date().toISOString(),
      createdBy: createdBy || currentUser?.name || 'Mother Hub Ops',
    };

    setMotherHubPicklists((prev) => [newPicklist, ...prev]);
    setSupplyChainPOs((prev) =>
      prev.map((p) =>
        p.id === po.id
          ? {
              ...p,
              status: p.status === 'submitted' ? 'accepted' : p.status,
              acceptedAt: p.acceptedAt || new Date().toISOString(),
              picklistId,
            }
          : p
      )
    );

    if (existingTotsForPo.length > 0) {
      setMotherHubTots((prev) =>
        prev.map((t) => (t.poId === po.id ? { ...t, picklistId } : t))
      );
    }

    return {
      success: true,
      message: `Picklist ${picklistId} created from ${po.id}. Create/attach a Tot ID and assign a Mother Hub Packer.`,
      picklist: newPicklist,
    };
  };

  const assignMotherHubPicklistToPacker = (
    picklistId: string,
    packerId: string
  ): { success: boolean; message: string } => {
    const picklist = motherHubPicklists.find((pk) => pk.id === picklistId);
    if (!picklist) return { success: false, message: 'Mother Hub picklist not found.' };

    const staff = wmsStaff.find((s) => s.id === packerId);
    if (!staff) return { success: false, message: 'Packer not found.' };

    // Strict access control: only Mother Hub Packers assigned to this Mother Hub
    if (staff.facilityType !== 'mother_hub') {
      return {
        success: false,
        message: `Access denied: ${staff.name} is a Store Packer and cannot pick Mother Hub PO picklists.`,
      };
    }
    if (staff.motherHubId && staff.motherHubId !== picklist.motherHubId) {
      return {
        success: false,
        message: `Access denied: ${staff.name} belongs to another Mother Hub.`,
      };
    }

    const now = new Date().toISOString();
    setMotherHubPicklists((prev) =>
      prev.map((pk) =>
        pk.id === picklistId
          ? {
              ...pk,
              assignedPackerId: staff.id,
              assignedPackerName: staff.name,
              assignedAt: now,
              status: pk.status === 'unassigned' ? 'assigned' : pk.status,
            }
          : pk
      )
    );

    setMotherHubTots((prev) =>
      prev.map((t) =>
        t.picklistId === picklistId || t.poId === picklist.poId
          ? {
              ...t,
              picklistId,
              assignedPackerId: staff.id,
              assignedPackerName: staff.name,
              status: t.status === 'created' ? 'picklist_assigned' : t.status,
            }
          : t
      )
    );

    setSupplyChainPOs((prev) =>
      prev.map((po) =>
        po.id === picklist.poId
          ? { ...po, assignedOperatorId: staff.id, assignedOperatorName: staff.name }
          : po
      )
    );

    return {
      success: true,
      message: `Picklist ${picklistId} assigned to Mother Hub Packer ${staff.name}.`,
    };
  };

  const startMotherHubTotPicking = (
    totCodeOrId: string,
    packerId: string
  ): { success: boolean; message: string; tot?: MotherHubTot } => {
    const clean = totCodeOrId.trim().toLowerCase();
    const staff = wmsStaff.find((s) => s.id === packerId);
    if (!staff || staff.facilityType !== 'mother_hub') {
      return {
        success: false,
        message: 'Access denied: Only Mother Hub Packers can pick dispatch Tots.',
      };
    }

    const tot = motherHubTots.find(
      (t) => t.id.toLowerCase() === clean || t.totCode.toLowerCase() === clean
    );
    if (!tot) return { success: false, message: `Tot ID "${totCodeOrId}" not found.` };
    if (staff.motherHubId && tot.motherHubId !== staff.motherHubId) {
      return { success: false, message: `Tot ${tot.totCode} belongs to a different Mother Hub.` };
    }
    if (['dispatched_to_store', 'receiving_started', 'received', 'putaway_in_progress', 'putaway_completed'].includes(tot.status)) {
      return { success: false, message: `Tot ${tot.totCode} is already dispatched to store.` };
    }

    const updatedTot: MotherHubTot = {
      ...tot,
      assignedPackerId: tot.assignedPackerId || staff.id,
      assignedPackerName: tot.assignedPackerName || staff.name,
      status: tot.status === 'created' || tot.status === 'picklist_assigned' ? 'picking' : tot.status,
    };

    setMotherHubTots((prev) => prev.map((t) => (t.id === tot.id ? updatedTot : t)));
    if (tot.picklistId) {
      setMotherHubPicklists((prev) =>
        prev.map((pk) =>
          pk.id === tot.picklistId && (pk.status === 'unassigned' || pk.status === 'assigned')
            ? { ...pk, status: 'picking' }
            : pk
        )
      );
    }

    return { success: true, message: `Picking started for ${tot.totCode}.`, tot: updatedTot };
  };

  const scanPickMotherHubTotSku = (
    totId: string,
    skuOrBarcode: string,
    qty?: number,
    packerId?: string
  ): { success: boolean; message: string; allPicked?: boolean } => {
    if (packerId) {
      const staff = wmsStaff.find((s) => s.id === packerId);
      if (!staff || staff.facilityType !== 'mother_hub') {
        return { success: false, message: 'Access denied: Mother Hub packer access required.' };
      }
    }

    const tot = motherHubTots.find((t) => t.id === totId || t.totCode === totId);
    if (!tot) return { success: false, message: 'Tot not found.' };

    const q = skuOrBarcode.trim().toLowerCase();
    const targetItem = tot.items.find((it) => {
      const matchedProduct = products.find(
        (p) => p.id === it.productId || p.sku.toLowerCase() === it.sku.toLowerCase()
      );
      return (
        it.sku.toLowerCase() === q ||
        it.barcode.toLowerCase() === q ||
        it.id.toLowerCase() === q ||
        it.productId.toLowerCase() === q ||
        matchesProductEan(matchedProduct, skuOrBarcode)
      );
    });
    if (!targetItem) {
      return { success: false, message: `SKU/EAN "${skuOrBarcode}" is not part of ${tot.totCode}.` };
    }

    const nextPickedQty =
      qty !== undefined
        ? Math.min(targetItem.orderedQty, Math.max(0, qty))
        : targetItem.orderedQty;

    const updatedItems = tot.items.map((it) =>
      it.id === targetItem.id
        ? { ...it, pickedQty: nextPickedQty, isPicked: nextPickedQty >= it.orderedQty }
        : it
    );
    const allPicked = updatedItems.every((it) => it.isPicked);

    setMotherHubTots((prev) =>
      prev.map((t) =>
        t.id === tot.id
          ? { ...t, items: updatedItems, status: allPicked ? 'picked' : 'picking' }
          : t
      )
    );

    if (tot.picklistId) {
      setMotherHubPicklists((prev) =>
        prev.map((pk) =>
          pk.id === tot.picklistId
            ? {
                ...pk,
                status: allPicked ? 'picked' : 'picking',
                items: pk.items.map((pi) =>
                  pi.productId === targetItem.productId || pi.sku === targetItem.sku
                    ? { ...pi, pickedQty: nextPickedQty, isVerified: nextPickedQty >= pi.orderedQty }
                    : pi
                ),
              }
            : pk
        )
      );
    }

    return {
      success: true,
      message: `${targetItem.productName} picked (${nextPickedQty}/${targetItem.orderedQty}).`,
      allPicked,
    };
  };

  const markMotherHubTotPacked = (
    totId: string,
    packerId: string
  ): { success: boolean; message: string } => {
    const staff = wmsStaff.find((s) => s.id === packerId);
    if (!staff || staff.facilityType !== 'mother_hub') {
      return { success: false, message: 'Access denied: Only Mother Hub Packers can pack Mother Hub Tots.' };
    }

    const tot = motherHubTots.find((t) => t.id === totId || t.totCode === totId);
    if (!tot) return { success: false, message: 'Tot not found.' };
    if (staff.motherHubId && tot.motherHubId !== staff.motherHubId) {
      return { success: false, message: 'Access denied: Tot belongs to another Mother Hub.' };
    }

    const allPicked = tot.items.every((it) => it.isPicked);
    if (!allPicked) {
      return { success: false, message: 'Scan/pick all SKUs in this Tot before marking Pack Tot.' };
    }

    const packedAt = new Date().toISOString();
    setMotherHubTots((prev) =>
      prev.map((t) =>
        t.id === tot.id
          ? { ...t, status: 'packed', packedAt, packedBy: staff.name }
          : t
      )
    );

    if (tot.picklistId) {
      setMotherHubPicklists((prev) =>
        prev.map((pk) => (pk.id === tot.picklistId ? { ...pk, status: 'packed' } : pk))
      );
    }

    setSupplyChainPOs((prev) =>
      prev.map((po) =>
        po.id === tot.poId
          ? {
              ...po,
              status: 'packed',
              items: po.items.map((it) => ({ ...it, packedQuantity: it.orderedQuantity })),
              packingDetails: po.packingDetails || {
                boxCount: 1,
                boxType: 'Security Crate',
                grossWeightKg: 14,
                securitySealNo: `SEAL-${tot.totCode}`,
                packerName: staff.name,
                packedAt,
              },
            }
          : po
      )
    );

    addWmsTransactionLogEntry({
      category: 'packing_dispatch',
      action: 'Mother Hub Tot Packed',
      referenceId: tot.totCode,
      title: `Tot ${tot.totCode} packed at ${tot.motherHubName}`,
      description: `PO ${tot.poId} for ${tot.destinationStoreName} packed by ${staff.name}. Ready for Dispatch to Store.`,
      operatorName: staff.name,
      operatorRole: 'packer',
      status: 'completed',
      metadata: { totCode: tot.totCode, poId: tot.poId, motherHubId: tot.motherHubId },
    });

    return { success: true, message: `Tot ${tot.totCode} marked Packed! Ready for Mother Hub dispatch to Store.` };
  };

  const dispatchMotherHubTotToStore = (
    totId: string,
    dispatchedBy?: string
  ): { success: boolean; message: string; grnId?: string } => {
    const tot = motherHubTots.find((t) => t.id === totId || t.totCode === totId);
    if (!tot) return { success: false, message: 'Tot not found.' };
    if (tot.status !== 'packed' && tot.status !== 'picked') {
      return { success: false, message: `Tot ${tot.totCode} must be packed before dispatch to store.` };
    }

    const po = supplyChainPOs.find((p) => p.id === tot.poId);
    const grnId =
      tot.grnId ||
      po?.grnId ||
      `GRN-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const dispatchedAt = new Date().toISOString();
    const dispatcher = dispatchedBy || currentUser?.name || 'Mother Hub Dispatch Lead';

    setMotherHubTots((prev) =>
      prev.map((t) =>
        t.id === tot.id
          ? {
              ...t,
              status: 'dispatched_to_store',
              grnId,
              dispatchedAt,
              dispatchedBy: dispatcher,
            }
          : t
      )
    );

    if (tot.picklistId) {
      setMotherHubPicklists((prev) =>
        prev.map((pk) => (pk.id === tot.picklistId ? { ...pk, status: 'dispatched' } : pk))
      );
    }

    setSupplyChainPOs((prev) =>
      prev.map((p) =>
        p.id === tot.poId
          ? {
              ...p,
              status: 'dispatched',
              grnId,
              dispatchDetails: p.dispatchDetails || {
                vehicleNo: 'UP-32-JE-4921 (Mother Hub Express)',
                driverName: 'Ramesh Chandra',
                driverPhone: '+91 94150 99882',
                carrierName: 'Javed Dedicated Inter-Hub Fleet',
                awbOrEwbNo: `EWB-${Date.now().toString().slice(-6)}`,
                outwardChallanNo: `CHL-${tot.totCode}`,
                dispatchedAt,
                dispatchedBy: dispatcher,
                expectedArrivalDate: new Date(Date.now() + 4 * 3600 * 1000).toISOString(),
              },
            }
          : p
      )
    );

    addWmsTransactionLogEntry({
      category: 'packing_dispatch',
      action: 'Mother Hub Dispatched Tot to Store',
      referenceId: grnId,
      title: `Dispatched ${tot.totCode} (${tot.poId}) -> ${tot.destinationStoreName}`,
      description: `PO ${tot.poId} & GRN ${grnId} are now visible at destination Store for Receiving & Putaway.`,
      operatorName: dispatcher,
      operatorRole: 'supervisor',
      status: 'completed',
      metadata: { totCode: tot.totCode, poId: tot.poId, grnId },
    });

    return {
      success: true,
      message: `Dispatched ${tot.totCode} to ${tot.destinationStoreName}! PO: ${tot.poId} · GRN: ${grnId}`,
      grnId,
    };
  };

  const validateStorePackerAccess = (tot: MotherHubTot, storePackerId: string): { ok: boolean; staff?: WmsStaffPicker; message?: string } => {
    const staff = wmsStaff.find((s) => s.id === storePackerId);
    if (!staff) return { ok: false, message: 'Operator not found.' };
    if (staff.facilityType === 'mother_hub') {
      return {
        ok: false,
        message: 'Access denied: Mother Hub Packers cannot perform Store Receiving or Putaway.',
      };
    }
    const staffWh = wmsWarehouses.find((w) => w.id === staff.assignedWarehouseId);
    const staffStoreId = staff.storeId || staffWh?.outletId;
    if (staffStoreId && tot.destinationStoreId && staffStoreId !== tot.destinationStoreId) {
      return {
        ok: false,
        message: `Access denied: Tot ${tot.totCode} is destined for ${tot.destinationStoreName}.`,
      };
    }
    return { ok: true, staff };
  };

  const startStoreReceivingByTot = (
    totCodeOrId: string,
    storePackerId: string
  ): { success: boolean; message: string; tot?: MotherHubTot } => {
    const clean = totCodeOrId.trim().toLowerCase();
    const tot = motherHubTots.find(
      (t) => t.id.toLowerCase() === clean || t.totCode.toLowerCase() === clean
    );
    if (!tot) return { success: false, message: `Tot ID "${totCodeOrId}" not found.` };

    const access = validateStorePackerAccess(tot, storePackerId);
    if (!access.ok || !access.staff) {
      return { success: false, message: access.message || 'Access denied.' };
    }

    if (
      !['dispatched_to_store', 'receiving_started', 'received', 'putaway_in_progress'].includes(
        tot.status
      )
    ) {
      return {
        success: false,
        message: `Tot ${tot.totCode} has not been dispatched from Mother Hub yet (Current: ${tot.status}).`,
      };
    }

    const updatedTot: MotherHubTot = {
      ...tot,
      status: tot.status === 'dispatched_to_store' ? 'receiving_started' : tot.status,
      receivingStartedAt: tot.receivingStartedAt || new Date().toISOString(),
      receivingStartedBy: tot.receivingStartedBy || access.staff.name,
    };

    setMotherHubTots((prev) => prev.map((t) => (t.id === tot.id ? updatedTot : t)));
    if (tot.status === 'dispatched_to_store') {
      setSupplyChainPOs((prev) =>
        prev.map((po) =>
          po.id === tot.poId && po.status === 'dispatched' ? { ...po, status: 'receiving' } : po
        )
      );
    }

    return {
      success: true,
      message: `Receiving started for ${tot.totCode} (${tot.poId} · ${tot.grnId || 'GRN'}).`,
      tot: updatedTot,
    };
  };

  const completeStoreReceivingByTot = (
    totId: string,
    storePackerId: string
  ): { success: boolean; message: string } => {
    const tot = motherHubTots.find((t) => t.id === totId || t.totCode === totId);
    if (!tot) return { success: false, message: 'Tot ID not found.' };

    const access = validateStorePackerAccess(tot, storePackerId);
    if (!access.ok || !access.staff) {
      return { success: false, message: access.message || 'Access denied.' };
    }

    const storeWh =
      wmsWarehouses.find((w) => w.outletId === tot.destinationStoreId) ||
      wmsWarehouses.find((w) => w.id === access.staff?.assignedWarehouseId) ||
      wmsWarehouses[0];

    const populatedItems: MotherHubTotItem[] = tot.items.map((it) => {
      const bin = suggestPutawayBinForWarehouse(
        storeWh.id,
        it.productId,
        it.sku,
        it.orderedQty,
        it.category
      );
      return {
        ...it,
        receivedQty: it.pickedQty || it.orderedQty,
        suggestedBinId: it.suggestedBinId || bin?.id || 'bin_hzt_a01_r01_b01',
        suggestedBinCode: it.suggestedBinCode || bin?.binCode || 'A01-R01-B01',
      };
    });

    const receivedAt = new Date().toISOString();
    setMotherHubTots((prev) =>
      prev.map((t) =>
        t.id === tot.id
          ? {
              ...t,
              status: 'received',
              receivedAt,
              receivedBy: access.staff?.name,
              items: populatedItems,
            }
          : t
      )
    );

    addWmsTransactionLogEntry({
      category: 'inbound_receiving',
      action: 'Store Tot Receiving Completed',
      referenceId: tot.grnId || tot.totCode,
      title: `Received ${tot.totCode} (${tot.poId})`,
      description: `Store receiving finished by ${access.staff.name}. Suggested bins assigned for Putaway.`,
      operatorName: access.staff.name,
      operatorRole: 'packer',
      status: 'completed',
      metadata: { totCode: tot.totCode, poId: tot.poId, grnId: tot.grnId },
    });

    return {
      success: true,
      message: `Receiving finished for ${tot.totCode}. Ready for Putaway by scanning ${tot.totCode}.`,
    };
  };

  const startStorePutawayByTot = (
    totCodeOrId: string,
    storePackerId: string
  ): { success: boolean; message: string; tot?: MotherHubTot } => {
    const clean = totCodeOrId.trim().toLowerCase();
    const tot = motherHubTots.find(
      (t) => t.id.toLowerCase() === clean || t.totCode.toLowerCase() === clean
    );
    if (!tot) return { success: false, message: `Tot ID "${totCodeOrId}" not found.` };

    const access = validateStorePackerAccess(tot, storePackerId);
    if (!access.ok || !access.staff) {
      return { success: false, message: access.message || 'Access denied.' };
    }

    if (tot.status !== 'received' && tot.status !== 'putaway_in_progress') {
      return {
        success: false,
        message: `Complete Receiving for ${tot.totCode} before starting Putaway.`,
      };
    }

    const storeWh =
      wmsWarehouses.find((w) => w.outletId === tot.destinationStoreId) ||
      wmsWarehouses.find((w) => w.id === access.staff?.assignedWarehouseId) ||
      wmsWarehouses[0];

    const refreshedItems = tot.items.map((it) => {
      if (it.suggestedBinCode && it.suggestedBinId) return it;
      const bin = suggestPutawayBinForWarehouse(
        storeWh.id,
        it.productId,
        it.sku,
        it.orderedQty,
        it.category
      );
      return {
        ...it,
        suggestedBinId: bin?.id || 'bin_hzt_a01_r01_b01',
        suggestedBinCode: bin?.binCode || 'A01-R01-B01',
      };
    });

    const updatedTot: MotherHubTot = {
      ...tot,
      status: 'putaway_in_progress',
      putawayStartedAt: tot.putawayStartedAt || new Date().toISOString(),
      items: refreshedItems,
    };

    setMotherHubTots((prev) => prev.map((t) => (t.id === tot.id ? updatedTot : t)));

    return {
      success: true,
      message: `Putaway opened for ${tot.totCode}. Scan SKUs one by one.`,
      tot: updatedTot,
    };
  };

  const submitStoreTotSkuPutaway = (params: {
    totId: string;
    itemId: string;
    scannedBinCode: string;
    putawayQty: number;
    damagedQty?: number;
    damageReason?: string;
    shortQty?: number;
    shortReason?: string;
    storePackerId: string;
  }): { success: boolean; message: string } => {
    const tot = motherHubTots.find((t) => t.id === params.totId || t.totCode === params.totId);
    if (!tot) return { success: false, message: 'Tot ID not found.' };

    const access = validateStorePackerAccess(tot, params.storePackerId);
    if (!access.ok || !access.staff) {
      return { success: false, message: access.message || 'Access denied.' };
    }

    const item = tot.items.find((it) => it.id === params.itemId);
    if (!item) return { success: false, message: 'SKU item not found in Tot.' };

    const putawayQty = Math.max(0, Math.round(params.putawayQty || 0));
    const damagedQty = Math.max(0, Math.round(params.damagedQty || 0));
    const shortQty = Math.max(0, Math.round(params.shortQty || 0));

    if (putawayQty + damagedQty + shortQty === 0) {
      return { success: false, message: 'Enter a Putaway Qty, Damage Qty, or Short Qty greater than 0.' };
    }
    if (putawayQty + damagedQty + shortQty > item.orderedQty) {
      return {
        success: false,
        message: `Total (${putawayQty + damagedQty + shortQty}) exceeds Tot qty (${item.orderedQty}).`,
      };
    }

    const staffObj = access.staff;
    const storeWh =
      wmsWarehouses.find((w) => w.outletId === tot.destinationStoreId) ||
      wmsWarehouses.find((w) => w.id === staffObj.assignedWarehouseId) ||
      wmsWarehouses[0];

    const cleanBin = params.scannedBinCode.trim();
    if (putawayQty > 0 && !cleanBin) {
      return { success: false, message: 'Scan or enter the target Bin code before confirming Putaway.' };
    }

    const targetBin =
      wmsBins.find(
        (b) =>
          b.warehouseId === storeWh.id &&
          b.binCode.toLowerCase() === cleanBin.toLowerCase()
      ) ||
      wmsBins.find((b) => b.binCode.toLowerCase() === cleanBin.toLowerCase()) ||
      wmsBins.find((b) => b.id === item.suggestedBinId) ||
      wmsBins[0];

    const now = new Date().toISOString();

    if (putawayQty > 0 && targetBin) {
      setWmsBins((prevBins) =>
        prevBins.map((b) => {
          if (b.id !== targetBin.id) return b;
          const cloned = [...b.items];
          const existingIdx = cloned.findIndex(
            (bi) => bi.productId === item.productId || bi.sku === item.sku
          );
          if (existingIdx >= 0) {
            cloned[existingIdx] = {
              ...cloned[existingIdx],
              quantity: cloned[existingIdx].quantity + putawayQty,
              lastAuditedAt: now,
            };
          } else {
            cloned.push({
              productId: item.productId,
              sku: item.sku,
              barcode: item.barcode,
              productName: item.productName,
              category: item.category,
              quantity: putawayQty,
              batchNumber: `TOT-${tot.totCode}`,
              lastAuditedAt: now,
            });
          }
          return {
            ...b,
            currentOccupancyUnits: b.currentOccupancyUnits + putawayQty,
            items: cloned,
          };
        })
      );

      setProducts((prevProds) =>
        prevProds.map((p) =>
          p.id === item.productId || p.sku === item.sku
            ? { ...p, stock: { ...p.stock, onHand: p.stock.onHand + putawayQty } }
            : p
        )
      );
    }

    if (damagedQty > 0) {
      setWmsBins((prevBins) => {
        const hasBadBin = prevBins.some((b) => b.warehouseId === storeWh.id && b.binCode === 'BAD-BIN-DEQ-01');
        if (!hasBadBin) {
          return [
            ...prevBins,
            {
              id: `bin_bad_${storeWh.id}_${Date.now()}`,
              warehouseId: storeWh.id,
              warehouseName: storeWh.name,
              aisleCode: 'DEQ',
              rackCode: 'R99',
              shelfLevel: 1,
              binCode: 'BAD-BIN-DEQ-01',
              zone: 'inbound_dock',
              velocityTier: 'slow',
              maxCapacityUnits: 500,
              currentOccupancyUnits: damagedQty,
              allowedCategories: ['smartphones', 'audio', 'accessories', 'tvs', 'laptops', 'appliances'],
              status: 'active',
              items: [
                {
                  productId: item.productId,
                  sku: item.sku,
                  barcode: item.barcode,
                  productName: item.productName,
                  category: item.category,
                  quantity: damagedQty,
                  batchNumber: `DMG-${tot.totCode}`,
                  lastAuditedAt: now,
                },
              ],
            },
          ];
        }
        return prevBins.map((b) => {
          if (b.warehouseId !== storeWh.id || b.binCode !== 'BAD-BIN-DEQ-01') return b;
          const cloned = [...b.items];
          const existingIdx = cloned.findIndex((bi) => bi.productId === item.productId || bi.sku === item.sku);
          if (existingIdx >= 0) {
            cloned[existingIdx] = {
              ...cloned[existingIdx],
              quantity: cloned[existingIdx].quantity + damagedQty,
              lastAuditedAt: now,
            };
          } else {
            cloned.push({
              productId: item.productId,
              sku: item.sku,
              barcode: item.barcode,
              productName: item.productName,
              category: item.category,
              quantity: damagedQty,
              batchNumber: `DMG-${tot.totCode}`,
              lastAuditedAt: now,
            });
          }
          return { ...b, currentOccupancyUnits: b.currentOccupancyUnits + damagedQty, items: cloned };
        });
      });
    }

    setMotherHubTots((prev) =>
      prev.map((t) =>
        t.id === tot.id
          ? {
              ...t,
              status: 'putaway_in_progress',
              items: t.items.map((it) =>
                it.id === item.id
                  ? {
                      ...it,
                      putawayQty,
                      damagedQty,
                      shortQty,
                      damageReason: damagedQty > 0 ? (params.damageReason || 'Damaged in transit') : undefined,
                      shortReason: shortQty > 0 ? (params.shortReason || 'Short received in Tot') : undefined,
                      scannedBinCode: targetBin?.binCode || cleanBin || it.suggestedBinCode,
                      isPutawayCompleted: true,
                      putawayAt: now,
                      putawayBy: access.staff?.name,
                    }
                  : it
              ),
            }
          : t
      )
    );

    addWmsTransactionLogEntry({
      category: 'putaway',
      action: 'Tot SKU Putaway Confirmed',
      referenceId: tot.totCode,
      title: `Putaway ${item.sku} -> ${targetBin?.binCode || cleanBin || 'BIN'}`,
      description: `Putaway: ${putawayQty}${damagedQty > 0 ? ` · Damaged: ${damagedQty}` : ''}${shortQty > 0 ? ` · Short: ${shortQty}` : ''} by ${access.staff.name}.`,
      operatorName: access.staff.name,
      operatorRole: 'packer',
      status: 'completed',
      metadata: {
        totCode: tot.totCode,
        poId: tot.poId,
        grnId: tot.grnId,
        sku: item.sku,
        binCode: targetBin?.binCode || cleanBin,
        putawayQty,
        damagedQty,
        shortQty,
      },
    });

    return {
      success: true,
      message: `${item.sku}: Putaway ${putawayQty} into ${targetBin?.binCode || cleanBin}${damagedQty > 0 ? `, Damage ${damagedQty}` : ''}${shortQty > 0 ? `, Short ${shortQty}` : ''}.`,
    };
  };

  const completeStoreTotPutaway = (
    totId: string,
    storePackerId: string
  ): { success: boolean; message: string } => {
    const tot = motherHubTots.find((t) => t.id === totId || t.totCode === totId);
    if (!tot) return { success: false, message: 'Tot ID not found.' };

    const access = validateStorePackerAccess(tot, storePackerId);
    if (!access.ok || !access.staff) {
      return { success: false, message: access.message || 'Access denied.' };
    }

    const pendingCount = tot.items.filter((it) => !it.isPutawayCompleted).length;
    if (pendingCount > 0) {
      return {
        success: false,
        message: `${pendingCount} SKU(s) still remaining for Putaway in ${tot.totCode}.`,
      };
    }

    const completedAt = new Date().toISOString();
    setMotherHubTots((prev) =>
      prev.map((t) =>
        t.id === tot.id
          ? {
              ...t,
              status: 'putaway_completed',
              putawayCompletedAt: completedAt,
              putawayCompletedBy: access.staff?.name,
            }
          : t
      )
    );

    const otherIncompleteTots = motherHubTots.some(
      (t) => t.poId === tot.poId && t.id !== tot.id && t.status !== 'putaway_completed'
    );
    if (!otherIncompleteTots) {
      const po = supplyChainPOs.find((p) => p.id === tot.poId);
      const poTots = motherHubTots.map((t) => (t.id === tot.id ? { ...t, status: 'putaway_completed' as const } : t)).filter((t) => t.poId === tot.poId);
      const totalAccepted = poTots.reduce(
        (sum, t) => sum + t.items.reduce((s, it) => s + it.putawayQty, 0),
        0
      );
      const totalDamaged = poTots.reduce(
        (sum, t) => sum + t.items.reduce((s, it) => s + it.damagedQty, 0),
        0
      );
      if (po) {
        setSupplyChainPOs((prev) =>
          prev.map((p) =>
            p.id === po.id
              ? {
                  ...p,
                  status: 'received',
                  grnDetails: p.grnDetails || {
                    grnNumber: tot.grnId || p.grnId || `GRN-2026-${Date.now().toString().slice(-4)}`,
                    receivedAt: completedAt,
                    receivedBy: access.staff?.name || 'Store Packer',
                    dockNumber: 'Store Tot Putaway Bay',
                    totalUnitsOrdered: p.totalQuantity,
                    totalUnitsReceived: totalAccepted + totalDamaged,
                    totalUnitsAccepted: totalAccepted,
                    totalUnitsDamaged: totalDamaged,
                    verifiedPayableAmount: p.grandTotal,
                    inspectorNotes: `Putaway completed via ${tot.totCode}.`,
                  },
                }
              : p
          )
        );
      }
    }

    addWmsTransactionLogEntry({
      category: 'putaway',
      action: 'Store Tot Putaway Completed',
      referenceId: tot.totCode,
      title: `Completed Putaway for ${tot.totCode} (${tot.poId})`,
      description: `All ${tot.items.length} SKUs stowed into Store bins by ${access.staff.name}.`,
      operatorName: access.staff.name,
      operatorRole: 'packer',
      status: 'completed',
      metadata: { totCode: tot.totCode, poId: tot.poId, grnId: tot.grnId },
    });

    return {
      success: true,
      message: `Putaway completed for ${tot.totCode} (PO: ${tot.poId} · GRN: ${tot.grnId || 'Recorded'}).`,
    };
  };

  // ============================================================================
  // STUDIOOS CUSTOMER EXECUTIVE LIVE CHAT ESCALATION & ABANDONED CART AUTOMATION
  // ============================================================================
  const escalateChatToExecutive = (params: {
    topic: CustomerExecutiveChatTopic;
    initialMessage: string;
    customerName?: string;
    customerPhone?: string;
    customerWhatsappNumber?: string;
    isMobileOnWhatsapp?: boolean;
    customerEmail?: string;
    abandonedCartItems?: AbandonedCartSnapshotItem[];
    abandonedCartTotal?: number;
    cartAbandonedAt?: string;
    botNudgeSentAt?: string;
    escalatedReason?: 'cart_no_response_5m' | 'manual_customer' | 'keyword_match';
    premadeWhatsappMessage?: string;
    existingMessages?: Array<{ sender: 'user' | 'bot'; text: string; timestamp?: string }>;
  }): CustomerExecutiveChatSession => {
    const nowIso = new Date().toISOString();
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const topicLabel =
      params.topic === 'refund'
        ? 'Refund Support'
        : params.topic === 'replacement'
        ? 'Replacement / Exchange'
        : params.topic === 'product_inquiry'
        ? 'Product Inquiry'
        : params.topic === 'abandoned_cart'
        ? 'Abandoned Cart Recovery'
        : 'Customer Support';

    const seedMessages: CustomerExecutiveChatMessage[] = (params.existingMessages || [])
      .slice(-6)
      .map((m, i) => ({
        id: `hist_${Date.now()}_${i}`,
        sender: m.sender === 'user' ? 'customer' : 'bot',
        senderName:
          m.sender === 'user'
            ? params.customerName || currentUser.name || 'Customer'
            : chatbotAiSettings?.botName || 'Javed Support AI',
        text: m.text,
        timestamp: m.timestamp || nowTime,
      }));

    if (
      params.initialMessage.trim() &&
      !seedMessages.some((m) => m.sender === 'customer' && m.text.trim() === params.initialMessage.trim())
    ) {
      seedMessages.push({
        id: `msg_u_${Date.now()}`,
        sender: params.topic === 'abandoned_cart' ? 'system' : 'customer',
        senderName:
          params.topic === 'abandoned_cart'
            ? 'Auto-Escalation Engine'
            : params.customerName || currentUser.name || 'Customer',
        text: params.initialMessage.trim(),
        timestamp: nowTime,
      });
    }

    seedMessages.push({
      id: `msg_sys_${Date.now() + 1}`,
      sender: 'bot',
      senderName: chatbotAiSettings?.botName || 'Javed Support AI',
      text:
        params.topic === 'abandoned_cart'
          ? `We didn't hear back after our cart reminder, so I have connected you directly to a live Customer Executive who can help complete your order right away.`
          : `You are connected to StudioOS ${topicLabel} Queue. A live Customer Executive will join shortly—keep typing here.`,
      timestamp: nowTime,
    });

    const resolvedPhone = params.customerPhone || currentUser?.phone || '+91 98390 00000';
    const resolvedWhatsapp =
      params.customerWhatsappNumber ||
      currentUser?.whatsappNumber ||
      (currentUser?.isMobileOnWhatsapp !== false ? resolvedPhone : undefined);
    const resolvedName = params.customerName || currentUser?.name || 'Walk-In Customer';

    const generatedWaMsg =
      params.premadeWhatsappMessage ||
      (params.abandonedCartItems && params.abandonedCartItems.length > 0
        ? generateAbandonedCartWhatsAppMessage({
            customerName: resolvedName,
            storeName: brandingSettings?.brandName || settings.storeName || 'Javed Electronics',
            items: params.abandonedCartItems,
            cartTotal: params.abandonedCartTotal || 0,
            supportPhone: settings.phone,
          })
        : undefined);

    const newSession: CustomerExecutiveChatSession = {
      id: `CHAT-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      customerId: currentUser?.id,
      customerName: resolvedName,
      customerPhone: resolvedPhone,
      customerWhatsappNumber: resolvedWhatsapp,
      isMobileOnWhatsapp: params.isMobileOnWhatsapp ?? currentUser?.isMobileOnWhatsapp,
      customerEmail: params.customerEmail || currentUser?.email,
      topic: params.topic,
      status: 'waiting_for_executive',
      createdAt: nowIso,
      updatedAt: nowIso,
      abandonedCartItems: params.abandonedCartItems,
      abandonedCartTotal: params.abandonedCartTotal,
      cartAbandonedAt: params.cartAbandonedAt,
      botNudgeSentAt: params.botNudgeSentAt,
      escalatedReason: params.escalatedReason,
      premadeWhatsappMessage: generatedWaMsg,
      messages: seedMessages,
    };

    setCustomerChatSessions((prev) => [newSession, ...prev]);
    return newSession;
  };

  const markSessionWhatsappFollowupSent = (sessionId: string) => {
    const nowIso = new Date().toISOString();
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setCustomerChatSessions((prev) =>
      prev.map((sess) =>
        sess.id === sessionId
          ? {
              ...sess,
              whatsappFollowupSentAt: nowIso,
              updatedAt: nowIso,
              messages: [
                ...sess.messages,
                {
                  id: `msg_wa_${Date.now()}`,
                  sender: 'system',
                  senderName: 'WhatsApp Outreach',
                  text: `Chat Executive opened customer WhatsApp (${sess.customerWhatsappNumber || sess.customerPhone}) with pre-made cart recovery message.`,
                  timestamp: nowTime,
                },
              ],
            }
          : sess
      )
    );
  };

  const markCustomerRespondedToBot = () => {
    setAbandonedCartTracker((prev) => {
      if (!prev.botReminderSentAt || prev.customerRespondedAfterBot) return prev;
      return {
        ...prev,
        customerRespondedAfterBot: true,
      };
    });
  };

  const buildCurrentCartSnapshot = (): {
    items: AbandonedCartSnapshotItem[];
    total: number;
  } => {
    const items: AbandonedCartSnapshotItem[] = cart.map((c) => {
      const unitPrice =
        c.product.dealPrice && c.product.dealPrice > 0
          ? Math.min(c.product.dealPrice, c.product.regularPrice)
          : c.product.regularPrice;
      return {
        productId: c.product.id,
        productName: c.product.name,
        sku: c.product.sku,
        quantity: c.quantity,
        unitPrice,
      };
    });
    const total = items.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
    return { items, total };
  };

  const fireAbandonedCartBotReminder = () => {
    if (cart.length === 0) return { success: false, message: 'No items currently in customer cart.' };
    const { items, total } = buildCurrentCartSnapshot();
    const skuList = items.map((it) => `${it.productName} (${it.sku})`).slice(0, 2).join(', ');
    const nowIso = new Date().toISOString();

    setAbandonedCartTracker((prev) => ({
      ...prev,
      cartUpdatedAt: prev.cartUpdatedAt || nowIso,
      botReminderSentAt: nowIso,
      customerRespondedAfterBot: false,
      escalatedToExecutiveAt: null,
    }));

    pushStoreNotification({
      type: 'abandoned_cart',
      title: 'Items Waiting in Your Cart!',
      message: `You added ${skuList}${items.length > 2 ? ` +${items.length - 2} more` : ''} (₹${total.toLocaleString('en-IN')}) over 1 hour ago. Complete checkout before stock runs out!`,
      actionLabel: 'Complete Checkout',
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('abandoned-cart-bot-nudge', {
          detail: { items, total, sentAt: nowIso },
        })
      );
    }

    return {
      success: true,
      message: '1-hour abandoned cart chatbot message & notification triggered!',
    };
  };

  const fireAbandonedCartExecutiveEscalation = () => {
    if (cart.length === 0) {
      return { success: false, message: 'No items currently in customer cart to escalate.' };
    }
    const { items, total } = buildCurrentCartSnapshot();
    const nowIso = new Date().toISOString();
    const skuSummary = items.map((it) => `${it.productName} (${it.sku}) × ${it.quantity}`).join(', ');
    const botText = `Hi ${currentUser?.name || 'there'}! You added ${skuSummary} (Total: ₹${total.toLocaleString('en-IN')}) to your cart over 1 hour ago. Need any help completing your order?`;

    const session = escalateChatToExecutive({
      topic: 'abandoned_cart',
      initialMessage: `Customer did not respond within 5 minutes of the 1-hour abandoned cart chatbot reminder. Cart items: ${skuSummary} (Total ₹${total.toLocaleString('en-IN')}).`,
      customerName: currentUser?.name || 'Guest Shopper',
      customerPhone: currentUser?.phone || '+91 98390 12345',
      customerWhatsappNumber:
        currentUser?.whatsappNumber ||
        (currentUser?.isMobileOnWhatsapp !== false ? currentUser?.phone : undefined),
      isMobileOnWhatsapp: currentUser?.isMobileOnWhatsapp,
      customerEmail: currentUser?.email,
      abandonedCartItems: items,
      abandonedCartTotal: total,
      cartAbandonedAt: abandonedCartTracker.cartUpdatedAt || nowIso,
      botNudgeSentAt: abandonedCartTracker.botReminderSentAt || nowIso,
      escalatedReason: 'cart_no_response_5m',
      existingMessages: [{ sender: 'bot', text: botText }],
    });

    setAbandonedCartTracker((prev) => ({
      ...prev,
      botReminderSentAt: prev.botReminderSentAt || nowIso,
      escalatedToExecutiveAt: nowIso,
      escalatedSessionId: session.id,
    }));

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('abandoned-cart-executive-connected', {
          detail: { sessionId: session.id },
        })
      );
    }

    return {
      success: true,
      message: `Escalated to Chat Executive (${session.id}) with pre-made WhatsApp message!`,
      sessionId: session.id,
    };
  };

  const triggerAbandonedCartBotNudgeNow = () => fireAbandonedCartBotReminder();
  const triggerAbandonedCartEscalationNow = () => fireAbandonedCartExecutiveEscalation();

  // Real-time Background Monitor: 1 Hour (60m) -> Chatbot Nudge -> 5 Min No-Response -> Chat Executive
  useEffect(() => {
    if (cart.length === 0 || !abandonedCartTracker.cartUpdatedAt) return;

    const ONE_HOUR_MS = 60 * 60 * 1000;
    const FIVE_MIN_MS = 5 * 60 * 1000;

    const tick = () => {
      const now = Date.now();
      // Stage 1: 1 hour elapsed since SKU added to cart without checkout -> send chatbot message + notification
      if (!abandonedCartTracker.botReminderSentAt && abandonedCartTracker.cartUpdatedAt) {
        const addedAtMs = new Date(abandonedCartTracker.cartUpdatedAt).getTime();
        if (now - addedAtMs >= ONE_HOUR_MS) {
          fireAbandonedCartBotReminder();
          return;
        }
      }

      // Stage 2: 5 minutes elapsed after chatbot message with NO customer response -> connect to Chat Executive
      if (
        abandonedCartTracker.botReminderSentAt &&
        !abandonedCartTracker.customerRespondedAfterBot &&
        !abandonedCartTracker.escalatedToExecutiveAt
      ) {
        const botSentMs = new Date(abandonedCartTracker.botReminderSentAt).getTime();
        if (now - botSentMs >= FIVE_MIN_MS) {
          fireAbandonedCartExecutiveEscalation();
        }
      }
    };

    const interval = setInterval(tick, 5000);
    tick();
    return () => clearInterval(interval);
  }, [cart, abandonedCartTracker, currentUser]);

  const sendCustomerChatMessage = (
    sessionId: string,
    text: string
  ): { success: boolean; message: string } => {
    const clean = text.trim();
    if (!clean) return { success: false, message: 'Message cannot be empty.' };
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setCustomerChatSessions((prev) =>
      prev.map((sess) =>
        sess.id === sessionId
          ? {
              ...sess,
              updatedAt: new Date().toISOString(),
              messages: [
                ...sess.messages,
                {
                  id: `msg_cust_${Date.now()}`,
                  sender: 'customer',
                  senderName: sess.customerName,
                  text: clean,
                  timestamp: nowTime,
                },
              ],
            }
          : sess
      )
    );
    return { success: true, message: 'Sent to Customer Executive.' };
  };

  const acceptCustomerChatAsExecutive = (
    sessionId: string,
    executiveId?: string,
    executiveName?: string
  ): { success: boolean; message: string } => {
    const execName = executiveName || currentUser?.name || 'StudioOS Executive';
    const execId = executiveId || currentUser?.id;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setCustomerChatSessions((prev) =>
      prev.map((sess) =>
        sess.id === sessionId
          ? {
              ...sess,
              status: 'executive_connected',
              assignedExecutiveId: execId,
              assignedExecutiveName: execName,
              updatedAt: new Date().toISOString(),
              messages: [
                ...sess.messages,
                {
                  id: `msg_exec_join_${Date.now()}`,
                  sender: 'system',
                  senderName: 'StudioOS Live Desk',
                  text: `${execName} (Customer Executive) joined the chat.`,
                  timestamp: nowTime,
                },
              ],
            }
          : sess
      )
    );
    return { success: true, message: `Connected to chat ${sessionId}.` };
  };

  const sendExecutiveChatReply = (
    sessionId: string,
    text: string,
    executiveName?: string
  ): { success: boolean; message: string } => {
    const clean = text.trim();
    if (!clean) return { success: false, message: 'Reply cannot be empty.' };
    const execName = executiveName || currentUser?.name || 'StudioOS Executive';
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setCustomerChatSessions((prev) =>
      prev.map((sess) =>
        sess.id === sessionId
          ? {
              ...sess,
              status: sess.status === 'resolved' ? 'executive_connected' : 'executive_connected',
              assignedExecutiveId: sess.assignedExecutiveId || currentUser?.id,
              assignedExecutiveName: sess.assignedExecutiveName || execName,
              updatedAt: new Date().toISOString(),
              messages: [
                ...sess.messages,
                {
                  id: `msg_exec_${Date.now()}`,
                  sender: 'executive',
                  senderName: execName,
                  text: clean,
                  timestamp: nowTime,
                },
              ],
            }
          : sess
      )
    );
    return { success: true, message: 'Reply sent to customer.' };
  };

  const resolveCustomerChatSession = (
    sessionId: string,
    resolvedBy?: string
  ): { success: boolean; message: string } => {
    const resolver = resolvedBy || currentUser?.name || 'StudioOS Executive';
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setCustomerChatSessions((prev) =>
      prev.map((sess) =>
        sess.id === sessionId
          ? {
              ...sess,
              status: 'resolved',
              resolvedAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              messages: [
                ...sess.messages,
                {
                  id: `msg_res_${Date.now()}`,
                  sender: 'system',
                  senderName: 'StudioOS Live Desk',
                  text: `Chat marked resolved by ${resolver}.`,
                  timestamp: nowTime,
                },
              ],
            }
          : sess
      )
    );
    return { success: true, message: `Ticket ${sessionId} resolved.` };
  };

  // ============================================================================
  // FBA INBOUND TO HUBOS -> PACKER SCAN RECEIVING -> AUTO GRN -> PALLET PUTAWAY
  // ============================================================================
  const createFbaInboundRequest = (params: {
    sourceOutletId: string;
    targetHubId: string;
    items: Array<{ productId: string; expectedQty: number }>;
    notes?: string;
    createdBy?: string;
  }): { success: boolean; message: string; request?: FbaInboundRequest } => {
    const outlet = outlets.find((o) => o.id === params.sourceOutletId);
    const vendorAccount = !outlet
      ? accounts.find((a) => a.id === params.sourceOutletId || a.role === 'vendor' && a.email === currentUser?.email)
      : undefined;

    if (!outlet && !vendorAccount) {
      return { success: false, message: 'Source store or seller account not found.' };
    }
    if (outlet && outlet.ownershipModel === 'COCO') {
      return {
        success: false,
        message: 'COCO stores use direct FullfilmentOS. FBA requests are for FOCO, FOFO, and Partner Sellers.',
      };
    }
    const hub = motherHubs.find((h) => h.id === params.targetHubId) || motherHubs[0];
    if (!hub) return { success: false, message: 'Target HubOS facility not found.' };

    const sourceId = outlet?.id || vendorAccount!.id;
    const sourceName = outlet?.name || vendorAccount!.name;
    const sourceModel = outlet?.ownershipModel || 'marketplace_seller';

    const lineItems: FbaRequestLineItem[] = params.items
      .filter((it) => it.expectedQty > 0)
      .map((it, idx) => {
        const prod = products.find((p) => p.id === it.productId);
        if (!prod) return null;
        return {
          id: `fba_it_${Date.now()}_${idx}`,
          productId: prod.id,
          sku: prod.sku,
          barcode: prod.barcode,
          eanNumbers: normalizeEanNumbers(prod.eanNumbers, prod.barcode),
          productName: prod.name,
          category: prod.categoryId,
          expectedQty: Math.round(it.expectedQty),
          scannedQty: 0,
          acceptedQty: 0,
          rejectedShortQty: 0,
          rejectedDeqQty: 0,
          isScannedVerified: false,
        } as FbaRequestLineItem;
      })
      .filter((x): x is FbaRequestLineItem => x !== null);

    if (lineItems.length === 0) {
      return { success: false, message: 'Add at least 1 product with quantity > 0 to create an FBA Request.' };
    }

    const requestId = `FBA-REQ-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const newReq: FbaInboundRequest = {
      id: requestId,
      sourceOutletId: sourceId,
      sourceOutletName: sourceName,
      sourceOwnershipModel: sourceModel,
      targetHubId: hub.id,
      targetHubName: hub.shortName || hub.name,
      createdBy: params.createdBy || currentUser?.name || `${sourceName} Manager`,
      createdAt: new Date().toISOString(),
      status: 'pending_hub_assignment',
      items: lineItems,
      notes: params.notes?.trim() || `${sourceModel} FBA Inbound stock sent to ${hub.shortName || hub.name}`,
    };

    setFbaInboundRequests((prev) => [newReq, ...prev]);

    addWmsTransactionLogEntry({
      category: 'inbound_receiving',
      action: 'FBA Request Created for HubOS',
      referenceId: requestId,
      title: `${sourceName} (${sourceModel}) -> ${hub.shortName}`,
      description: `${lineItems.length} SKUs (${lineItems.reduce((s, i) => s + i.expectedQty, 0)} units) queued for HubOS receiving.`,
      operatorName: newReq.createdBy,
      operatorRole: 'manager',
      status: 'in_progress',
      metadata: { requestId, sourceOutletId: sourceId, targetHubId: hub.id },
    });

    return {
      success: true,
      message: `FBA Request ID ${requestId} generated and sent to ${hub.shortName || hub.name}!`,
      request: newReq,
    };
  };

  const assignFbaRequestToPacker = (
    requestId: string,
    packerId: string
  ): { success: boolean; message: string } => {
    const req = fbaInboundRequests.find((r) => r.id === requestId);
    if (!req) return { success: false, message: 'FBA Request ID not found.' };
    const packer = wmsStaff.find((s) => s.id === packerId);
    if (!packer) return { success: false, message: 'HubOS Packer not found.' };
    if (packer.facilityType !== 'mother_hub') {
      return {
        success: false,
        message: `${packer.name} is a Store Packer. Please assign a HubOS Packer.`,
      };
    }

    setFbaInboundRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'assigned_to_packer',
              assignedReceivingPackerId: packer.id,
              assignedReceivingPackerName: packer.name,
              assignedAt: new Date().toISOString(),
            }
          : r
      )
    );

    return {
      success: true,
      message: `FBA Request ${requestId} assigned to HubOS Packer ${packer.name}.`,
    };
  };

  const scanReceiveFbaSku = (params: {
    requestId: string;
    skuOrEan: string;
    acceptedQty: number;
    rejectedShortQty?: number;
    rejectedDeqQty?: number;
    rejectionReason?: string;
    packerId?: string;
  }): { success: boolean; message: string; matchedItem?: FbaRequestLineItem } => {
    const req = fbaInboundRequests.find((r) => r.id === params.requestId);
    if (!req) return { success: false, message: 'FBA Request ID not found.' };
    if (['received_auto_grn', 'putaway_assigned', 'putaway_completed'].includes(req.status)) {
      return { success: false, message: `Receiving already finished for ${req.id}.` };
    }

    const q = params.skuOrEan.trim().toLowerCase();
    const item = req.items.find((it) => {
      const eans = [it.barcode, ...(it.eanNumbers || [])].map((e) => e.toLowerCase());
      return (
        it.sku.toLowerCase() === q ||
        eans.includes(q) ||
        it.productId.toLowerCase() === q
      );
    });

    if (!item) {
      return {
        success: false,
        message: `SKU / EAN "${params.skuOrEan}" does not match any product inside ${req.id}.`,
      };
    }

    const acceptedQty = Math.max(0, Math.round(params.acceptedQty));
    const rejectedShortQty = Math.max(0, Math.round(params.rejectedShortQty || 0));
    const rejectedDeqQty = Math.max(0, Math.round(params.rejectedDeqQty || 0));
    const totalAccounted = acceptedQty + rejectedShortQty + rejectedDeqQty;

    if (totalAccounted === 0) {
      return { success: false, message: 'Enter Accepted, Short, or Damaged/DEQ quantity > 0.' };
    }
    if (totalAccounted > item.expectedQty) {
      return {
        success: false,
        message: `Total (${totalAccounted}) exceeds expected FBA quantity (${item.expectedQty}) for ${item.sku}.`,
      };
    }

    const now = new Date().toISOString();
    const updatedItem: FbaRequestLineItem = {
      ...item,
      scannedQty: totalAccounted,
      acceptedQty,
      rejectedShortQty,
      rejectedDeqQty,
      rejectionReason:
        rejectedShortQty + rejectedDeqQty > 0
          ? params.rejectionReason?.trim() ||
            `${rejectedShortQty > 0 ? `Short: ${rejectedShortQty} ` : ''}${rejectedDeqQty > 0 ? `Damaged/DEQ: ${rejectedDeqQty}` : ''}`.trim()
          : undefined,
      isScannedVerified: true,
      lastScannedAt: now,
    };

    setFbaInboundRequests((prev) =>
      prev.map((r) =>
        r.id === req.id
          ? {
              ...r,
              status: 'receiving_in_progress',
              items: r.items.map((it) => (it.id === item.id ? updatedItem : it)),
            }
          : r
      )
    );

    return {
      success: true,
      message: `${item.sku}: Accepted ${acceptedQty} good units${
        rejectedShortQty > 0 ? `, Rejected ${rejectedShortQty} Short` : ''
      }${rejectedDeqQty > 0 ? `, Rejected ${rejectedDeqQty} DEQ` : ''}.`,
      matchedItem: updatedItem,
    };
  };

  const finishFbaReceivingAndGenerateAutoGrn = (
    requestId: string,
    packerId?: string
  ): { success: boolean; message: string; grnNumber?: string } => {
    const req = fbaInboundRequests.find((r) => r.id === requestId);
    if (!req) return { success: false, message: 'FBA Request ID not found.' };

    const unverified = req.items.filter((it) => !it.isScannedVerified);
    if (unverified.length > 0) {
      return {
        success: false,
        message: `Scan and verify all SKUs first (${unverified.length} SKU(s) remaining).`,
      };
    }

    const packer = packerId ? wmsStaff.find((s) => s.id === packerId) : undefined;
    const grnNumber = `GRN-FBA-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date().toISOString();

    const totalExpectedUnits = req.items.reduce((s, it) => s + it.expectedQty, 0);
    const totalAcceptedUnits = req.items.reduce((s, it) => s + it.acceptedQty, 0);
    const totalRejectedShortUnits = req.items.reduce((s, it) => s + it.rejectedShortQty, 0);
    const totalRejectedDeqUnits = req.items.reduce((s, it) => s + it.rejectedDeqQty, 0);

    setFbaInboundRequests((prev) =>
      prev.map((r) =>
        r.id === req.id
          ? {
              ...r,
              status: 'received_auto_grn',
              autoGrn: {
                grnNumber,
                generatedAt: now,
                generatedBy: packer?.name || r.assignedReceivingPackerName || currentUser?.name || 'HubOS Packer',
                totalExpectedUnits,
                totalAcceptedUnits,
                totalRejectedShortUnits,
                totalRejectedDeqUnits,
              },
            }
          : r
      )
    );

    addWmsTransactionLogEntry({
      category: 'inbound_receiving',
      action: 'HubOS FBA Receiving Finished & Auto-GRN Generated',
      referenceId: grnNumber,
      title: `Auto GRN ${grnNumber} (${req.id})`,
      description: `Accepted: ${totalAcceptedUnits}, Rejected Short: ${totalRejectedShortUnits}, Rejected DEQ: ${totalRejectedDeqUnits}. Ready for HubOS Pallet Putaway assignment.`,
      operatorName: packer?.name || req.assignedReceivingPackerName || 'HubOS Packer',
      operatorRole: 'packer',
      status: 'completed',
      metadata: {
        requestId: req.id,
        grnNumber,
        totalAcceptedUnits,
        totalRejectedShortUnits,
        totalRejectedDeqUnits,
      },
    });

    return {
      success: true,
      message: `Receiving finished! Auto GRN ${grnNumber} generated (${totalAcceptedUnits} accepted, ${
        totalRejectedShortUnits + totalRejectedDeqUnits
      } short/DEQ rejected).`,
      grnNumber,
    };
  };

  const assignFbaGrnPutawayToPacker = (params: {
    requestId: string;
    packerId: string;
    targetPalletCode: string;
  }): { success: boolean; message: string } => {
    const req = fbaInboundRequests.find((r) => r.id === params.requestId);
    if (!req || !req.autoGrn) {
      return { success: false, message: 'Auto GRN not generated for this FBA Request yet.' };
    }
    const packer = wmsStaff.find((s) => s.id === params.packerId);
    if (!packer || packer.facilityType !== 'mother_hub') {
      return { success: false, message: 'Please select a valid HubOS Packer.' };
    }
    const pallet = motherHubPallets.find(
      (p) => p.palletCode.toLowerCase() === params.targetPalletCode.trim().toLowerCase()
    );
    const resolvedPalletCode = pallet?.palletCode || params.targetPalletCode.trim().toUpperCase();
    if (!resolvedPalletCode) {
      return { success: false, message: 'Select or enter a target HubOS Pallet Code.' };
    }

    setFbaInboundRequests((prev) =>
      prev.map((r) =>
        r.id === req.id && r.autoGrn
          ? {
              ...r,
              status: 'putaway_assigned',
              autoGrn: {
                ...r.autoGrn,
                assignedPutawayPackerId: packer.id,
                assignedPutawayPackerName: packer.name,
                assignedPutawayAt: new Date().toISOString(),
                targetPalletId: pallet?.id,
                targetPalletCode: resolvedPalletCode,
              },
            }
          : r
      )
    );

    return {
      success: true,
      message: `Auto GRN ${req.autoGrn.grnNumber} assigned to ${packer.name} for Putaway on Pallet ${resolvedPalletCode}.`,
    };
  };

  const completeFbaGrnPalletPutaway = (params: {
    requestId: string;
    scannedPalletCode: string;
    packerId?: string;
  }): { success: boolean; message: string } => {
    const req = fbaInboundRequests.find((r) => r.id === params.requestId);
    if (!req || !req.autoGrn) {
      return { success: false, message: 'Auto GRN not found for this FBA Request.' };
    }
    const cleanPallet = params.scannedPalletCode.trim().toUpperCase();
    if (!cleanPallet) {
      return { success: false, message: 'Scan or enter the HubOS Pallet Code to complete putaway.' };
    }
    if (
      req.autoGrn.targetPalletCode &&
      req.autoGrn.targetPalletCode.toUpperCase() !== cleanPallet
    ) {
      return {
        success: false,
        message: `Scanned Pallet "${cleanPallet}" does not match assigned Pallet "${req.autoGrn.targetPalletCode}".`,
      };
    }

    const packer = params.packerId ? wmsStaff.find((s) => s.id === params.packerId) : undefined;
    const now = new Date().toISOString();
    const completerName =
      packer?.name || req.autoGrn.assignedPutawayPackerName || currentUser?.name || 'HubOS Packer';

    setFbaInboundRequests((prev) =>
      prev.map((r) =>
        r.id === req.id && r.autoGrn
          ? {
              ...r,
              status: 'putaway_completed',
              autoGrn: {
                ...r.autoGrn,
                targetPalletCode: cleanPallet,
                putawayCompletedAt: now,
                putawayCompletedBy: completerName,
              },
            }
          : r
      )
    );

    // Update HubOS Pallet occupancy & assigned product count
    const acceptedTotal = req.autoGrn.totalAcceptedUnits;
    if (acceptedTotal > 0) {
      setMotherHubPallets((prev) =>
        prev.map((plt) =>
          plt.palletCode.toUpperCase() === cleanPallet
            ? {
                ...plt,
                currentLoadKg: Math.min(plt.maxCapacityKg, plt.currentLoadKg + acceptedTotal * 2),
                assignedProductCount: (plt.assignedProductCount || 0) + req.items.filter((i) => i.acceptedQty > 0).length,
                status: 'partially_loaded',
                lastAuditedAt: now,
                notes: `Putaway completed via ${req.autoGrn?.grnNumber} (${req.id})`,
              }
            : plt
        )
      );

      // Increase sellable HubOS / FulfillmentOS product inventory for accepted SKUs
      setProducts((prevProds) =>
        prevProds.map((p) => {
          const matchedLine = req.items.find((it) => it.productId === p.id || it.sku === p.sku);
          if (!matchedLine || matchedLine.acceptedQty <= 0) return p;
          return {
            ...p,
            stock: {
              ...p.stock,
              onHand: p.stock.onHand + matchedLine.acceptedQty,
            },
          };
        })
      );
    }

    addWmsTransactionLogEntry({
      category: 'putaway',
      action: 'HubOS FBA Pallet Putaway Completed',
      referenceId: req.autoGrn.grnNumber,
      title: `Putaway on ${cleanPallet} (${req.autoGrn.grnNumber})`,
      description: `${acceptedTotal} accepted FBA units from ${req.sourceOutletName} placed onto HubOS Pallet ${cleanPallet}.`,
      operatorName: completerName,
      operatorRole: 'packer',
      status: 'completed',
      metadata: {
        requestId: req.id,
        grnNumber: req.autoGrn.grnNumber,
        palletCode: cleanPallet,
        acceptedTotal,
      },
    });

    return {
      success: true,
      message: `Putaway completed! ${acceptedTotal} units from ${req.autoGrn.grnNumber} placed on Pallet ${cleanPallet} & live for FullfilmentOS distribution.`,
    };
  };

  const createHubOrDealerStaffAccount = (data: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role: Role;
    motherHubId?: string;
    b2bDealerId?: string;
    state?: string;
    district?: string;
  }): { success: boolean; message: string; account?: UserAccount } => {
    try {
      const emailLower = data.email.trim().toLowerCase();
      const dup = findPlatformDuplicateIdentity({
        phones: [{ value: data.phone, label: 'mobile number' }],
        emails: [{ value: emailLower, label: 'email ID' }],
      });
      if (dup.duplicate) {
        return {
          success: false,
          message:
            dup.message ||
            'An account with this mobile number or email ID already exists on the platform.',
        };
      }

      const hub = motherHubs.find((h) => h.id === data.motherHubId);
      const dealer = b2bDealers.find((d) => d.id === data.b2bDealerId);

      const newAccount: UserAccount = {
        id: `acc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        name: data.name.trim(),
        email: emailLower,
        phone: data.phone.trim(),
        password: hashAccountPassword(data.password || generateTemporaryOperationalPassword('HUB')),
        role: data.role,
        motherHubId: data.motherHubId,
        motherHubName: hub?.name,
        b2bDealerId: data.b2bDealerId,
        b2bDealerName: dealer?.name,
        state: data.state,
        district: data.district,
        createdAt: new Date().toISOString(),
        isActive: true,
        accountStatus: 'active',
        createdBy: `${currentUser.name} (${currentRole})`,
      };

      setAccounts((prev) => [newAccount, ...prev]);

      return {
        success: true,
        message: `Account for ${data.name} created successfully!`,
        account: newAccount,
      };
    } catch (err: any) {
      return { success: false, message: `Failed to create staff account: ${err?.message || 'Error'}` };
    }
  };

  // ============================================================================
  // PICKUP COUNTER MANAGEMENT & 8-DIGIT COUNTER CODE / 4-DIGIT PACKET ID FLOWS
  // ============================================================================

  const createPickupCounter = (counterData: Omit<PickupCounter, 'id' | 'createdAt'>) => {
    if (!counterData.counterNumber.trim() || !counterData.counterName.trim()) {
      return { success: false, message: 'Counter Number and Counter Name are required.' };
    }
    const newCounter: PickupCounter = {
      ...counterData,
      id: `CTR-${Date.now().toString().slice(-5)}`,
      createdAt: new Date().toISOString(),
    };
    setPickupCounters((prev) => [newCounter, ...prev]);
    return { success: true, message: `${newCounter.counterNumber} (${newCounter.counterName}) created successfully!`, counter: newCounter };
  };

  const updatePickupCounter = (counter: PickupCounter) => {
    setPickupCounters((prev) => prev.map((c) => (c.id === counter.id ? counter : c)));
    return { success: true, message: `${counter.counterNumber} updated successfully.` };
  };

  const deletePickupCounter = (id: string) => {
    setPickupCounters((prev) => prev.filter((c) => c.id !== id));
    return { success: true, message: 'Pickup counter removed.' };
  };

  const verifyCounterPickupCode8Digit = (code8Digit: string) => {
    const clean = code8Digit.replace(/\D/g, '').trim();
    if (clean.length !== 8) {
      return {
        found: false,
        message: 'Please enter a valid 8-digit counter pickup code.',
      };
    }

    const matchedCustomerOrder = orders.find(
      (o) => o.customerPickupCode8Digit === clean && o.deliveryType === 'store_pickup'
    );
    if (matchedCustomerOrder) {
      return {
        found: true,
        mode: 'customer_pickup' as const,
        order: matchedCustomerOrder,
        message: `Matched Customer Store Pickup Order ${matchedCustomerOrder.id} at ${matchedCustomerOrder.pickupCounterNumber || 'Counter #1'}.`,
      };
    }

    const matchedRiderOrder = orders.find((o) => o.riderPickupCode8Digit === clean);
    if (matchedRiderOrder) {
      return {
        found: true,
        mode: 'rider_pickup' as const,
        order: matchedRiderOrder,
        message: `Matched Rider Parcel Dispatch Order ${matchedRiderOrder.id} at ${matchedRiderOrder.pickupCounterNumber || 'Counter #2'}.`,
      };
    }

    const fallbackCustomerOrder = orders.find((o) => o.customerPickupCode8Digit === clean);
    if (fallbackCustomerOrder) {
      return {
        found: true,
        mode: 'customer_pickup' as const,
        order: fallbackCustomerOrder,
        message: `Matched Customer Pickup Code for Order ${fallbackCustomerOrder.id}.`,
      };
    }

    return {
      found: false,
      message: `No order found matching 8-digit code "${clean}". Please verify the code shown in the Customer App or Rider Portal.`,
    };
  };

  const completeCustomerCounterPickup = (params: {
    orderId: string;
    code8Digit: string;
    paymentMode: string;
    collectedAmount?: number;
    staffName?: string;
    notes?: string;
  }) => {
    const cleanCode = params.code8Digit.replace(/\D/g, '').trim();
    const targetOrder = orders.find((o) => o.id === params.orderId);
    if (!targetOrder) {
      return { success: false, message: 'Order not found.' };
    }
    if (cleanCode.length !== 8 || targetOrder.customerPickupCode8Digit !== cleanCode) {
      return {
        success: false,
        message: 'Invalid 8-digit Customer Pickup Code! Please check the 8-digit code in Customer My Orders page.',
      };
    }

    const nowIso = new Date().toISOString();
    const staffActor = params.staffName || currentUser.name || 'Store Counter Team';
    const ensuredPacketId =
      targetOrder.packetId || `PKT-${Math.floor(100000 + Math.random() * 900000)}`;
    const ensuredBagId = targetOrder.bagId || `BAG-${Math.floor(1000 + Math.random() * 9000)}`;
    const ensuredCartonId =
      targetOrder.cartonBoxId || `CTN-${Math.floor(1000 + Math.random() * 9000)}`;

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== params.orderId) return o;
        return {
          ...o,
          orderStatus: 'delivered',
          paymentStatus: 'paid',
          customerPickedAtCounter: true,
          customerPickedAt: nowIso,
          counterPaymentConfirmedMode: params.paymentMode,
          packetId: ensuredPacketId,
          bagId: ensuredBagId,
          cartonBoxId: ensuredCartonId,
          packedAt: o.packedAt || nowIso,
          statusHistory: [
            ...o.statusHistory,
            {
              status: 'delivered',
              timestamp: nowIso,
              note: `Customer Picked Order at ${o.pickupCounterNumber || 'Counter #1'} • 8-Digit Code (${cleanCode}) Verified • Payment Confirmed via ${params.paymentMode} (₹${params.collectedAmount ?? o.finalTotal}) • Packet ID: ${ensuredPacketId}${params.notes ? ` • ${params.notes}` : ''}`,
              updatedBy: staffActor,
            },
          ],
        };
      })
    );

    return {
      success: true,
      message: `Order ${targetOrder.id} marked as Customer Picked & Payment Confirmed (${params.paymentMode})! Updated in Customer App.`,
    };
  };

  const dispatchOrderToRiderAtCounter = (params: {
    orderId: string;
    code8Digit: string;
    staffName?: string;
  }) => {
    const cleanCode = params.code8Digit.replace(/\D/g, '').trim();
    const targetOrder = orders.find((o) => o.id === params.orderId);
    if (!targetOrder) {
      return { success: false, message: 'Order not found.' };
    }
    if (cleanCode.length !== 8 || targetOrder.riderPickupCode8Digit !== cleanCode) {
      return {
        success: false,
        message: 'Invalid 8-digit Rider Counter Code! Ask the rider to show the 8-digit code from their Delivery Portal.',
      };
    }

    const nowIso = new Date().toISOString();
    const staffActor = params.staffName || currentUser.name || 'Store Counter Team';
    const ensuredPacketId =
      targetOrder.packetId || `PKT-${Math.floor(100000 + Math.random() * 900000)}`;
    const ensuredBagId = targetOrder.bagId || `BAG-${Math.floor(1000 + Math.random() * 9000)}`;
    const ensuredCartonId =
      targetOrder.cartonBoxId || `CTN-${Math.floor(1000 + Math.random() * 9000)}`;
    const nextStatus: OrderStatus =
      targetOrder.orderStatus === 'out_for_delivery' || targetOrder.orderStatus === 'delivered'
        ? targetOrder.orderStatus
        : 'assigned_to_delivery';

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== params.orderId) return o;
        return {
          ...o,
          orderStatus: nextStatus,
          packetId: ensuredPacketId,
          bagId: ensuredBagId,
          cartonBoxId: ensuredCartonId,
          packedAt: o.packedAt || nowIso,
          counterDispatchedToRiderAt: nowIso,
          counterDispatchedBy: staffActor,
          statusHistory: [
            ...o.statusHistory,
            {
              status: nextStatus,
              timestamp: nowIso,
              note: `Parcel Dispatched to Rider (${o.deliveryStaffName || 'Assigned Rider'}) at ${o.pickupCounterNumber || 'Counter #2'} • 8-Digit Rider Code (${cleanCode}) Verified • Packet ID: ${ensuredPacketId} (Awaiting Rider Last-4 Packet ID verification to start delivery)`,
              updatedBy: staffActor,
            },
          ],
        };
      })
    );

    return {
      success: true,
      message: `Order ${targetOrder.id} marked Dispatched at Counter! Rider must now enter the last 4 digits of Packet ID (${ensuredPacketId.slice(-4)}) to start delivery.`,
    };
  };

  const verifyRiderPacketLast4AndStartDelivery = (params: {
    orderId: string;
    last4Digits: string;
    riderName?: string;
  }) => {
    const cleanInput = params.last4Digits.trim();
    const targetOrder = orders.find((o) => o.id === params.orderId);
    if (!targetOrder) {
      return { success: false, message: 'Order not found.' };
    }
    if (!targetOrder.counterDispatchedToRiderAt) {
      return {
        success: false,
        message: `Please show your 8-digit code (${targetOrder.riderPickupCode8Digit}) at ${targetOrder.pickupCounterNumber || 'Store Counter'} first so the Store Team can mark the parcel Dispatched.`,
      };
    }

    const packetId = targetOrder.packetId || 'PKT-0000';
    const packetDigitsOnly = packetId.replace(/\D/g, '');
    const expectedLast4 =
      packetDigitsOnly.length >= 4 ? packetDigitsOnly.slice(-4) : packetId.slice(-4);

    if (cleanInput.length !== 4 || cleanInput.toUpperCase() !== expectedLast4.toUpperCase()) {
      return {
        success: false,
        message: `Invalid Packet ID last 4 digits! Please check the physical packet barcode label and enter the exact last 4 digits.`,
      };
    }

    const nowIso = new Date().toISOString();
    const riderActor = params.riderName || targetOrder.deliveryStaffName || 'Delivery Rider';

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== params.orderId) return o;
        return {
          ...o,
          orderStatus: 'out_for_delivery',
          riderVerifiedPacketLast4: true,
          riderVerifiedPacketAt: nowIso,
          statusHistory: [
            ...o.statusHistory,
            {
              status: 'out_for_delivery',
              timestamp: nowIso,
              note: `Rider ${riderActor} verified last 4 digits (${expectedLast4}) of Packet ID ${packetId} (Bag: ${o.bagId || 'N/A'}, Carton: ${o.cartonBoxId || 'N/A'}) and started delivery. Packet ID is now visible to customer.`,
              updatedBy: riderActor,
            },
          ],
        };
      })
    );

    return {
      success: true,
      message: `Packet ID ${packetId} verified! Delivery started for ${targetOrder.id}.`,
    };
  };

  const updateRiderOrderStep = (params: {
    orderId: string;
    nextStep: RiderFlowStep;
    riderName?: string;
    collectedAmount?: number;
    paymentMethodCollected?: 'cash' | 'doorstep_upi_qr';
    paymentPodImageUrl?: string;
    podImageUrl?: string;
    receiverName?: string;
    note?: string;
  }) => {
    const targetOrder = orders.find((o) => o.id === params.orderId);
    if (!targetOrder) {
      return { success: false, message: 'Order not found.' };
    }

    const nowIso = new Date().toISOString();
    const riderActor = params.riderName || targetOrder.deliveryStaffName || 'Delivery Rider';

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== params.orderId) return o;
        const hasDispatched =
          params.nextStep === 'arrived_customer' ||
          params.nextStep === 'cod_collected' ||
          params.nextStep === 'product_pod' ||
          params.nextStep === 'final_action';

        const nextStatus: OrderStatus =
          o.orderStatus === 'delivered'
            ? 'delivered'
            : hasDispatched
            ? 'out_for_delivery'
            : o.orderStatus;

        const ensuredPacketId =
          o.packetId || `PKT-${Math.floor(100000 + Math.random() * 900000)}`;

        const stepLabelMap: Record<RiderFlowStep, string> = {
          assigned: 'Assigned',
          pickup_counter: 'Pickup for Counter',
          mark_dispatched: 'Pickup from Counter Completed',
          arrived_customer: 'Marked Dispatched',
          cod_collected: 'Arrived At Customer Address',
          product_pod:
            o.paymentMethod === 'cod' || o.dispatchDetails?.isCod
              ? params.paymentMethodCollected === 'doorstep_upi_qr'
                ? 'COD Paid via Company UPI QR (Payment POD Captured)'
                : 'COD Cash Collected'
              : 'Arrived At Customer Address',
          final_action: 'Product POD Captured',
        };

        return {
          ...o,
          orderStatus: nextStatus,
          paymentStatus:
            params.collectedAmount !== undefined && params.collectedAmount > 0
              ? 'verified_paid'
              : o.paymentStatus,
          packetId: ensuredPacketId,
          counterDispatchedToRiderAt:
            params.nextStep !== 'assigned' && params.nextStep !== 'pickup_counter'
              ? o.counterDispatchedToRiderAt || nowIso
              : o.counterDispatchedToRiderAt,
          riderDispatchedAt: hasDispatched ? o.riderDispatchedAt || nowIso : o.riderDispatchedAt,
          riderVerifiedPacketLast4: hasDispatched ? true : o.riderVerifiedPacketLast4,
          riderVerifiedPacketAt: hasDispatched
            ? o.riderVerifiedPacketAt || nowIso
            : o.riderVerifiedPacketAt,
          riderFlowStep: params.nextStep,
          riderArrivedAt:
            params.nextStep === 'cod_collected' ||
            (params.nextStep === 'product_pod' && !(o.paymentMethod === 'cod' || o.dispatchDetails?.isCod))
              ? o.riderArrivedAt || nowIso
              : o.riderArrivedAt,
          riderCodCollectedAt:
            params.collectedAmount !== undefined ? nowIso : o.riderCodCollectedAt,
          riderCodCollectedAmount:
            params.collectedAmount !== undefined
              ? params.collectedAmount
              : o.riderCodCollectedAmount,
          riderCodCollectedMethod:
            params.paymentMethodCollected || o.riderCodCollectedMethod,
          riderCodPaymentPodImageUrl:
            params.paymentPodImageUrl || o.riderCodPaymentPodImageUrl,
          riderPodImageUrl: params.podImageUrl || o.riderPodImageUrl,
          riderPodReceiverName: params.receiverName || o.riderPodReceiverName,
          riderPodNote: params.note || o.riderPodNote,
          statusHistory: [
            ...o.statusHistory,
            {
              status: nextStatus,
              timestamp: nowIso,
              note: `${stepLabelMap[params.nextStep]} by ${riderActor}`,
              updatedBy: riderActor,
            },
          ],
        };
      })
    );

    return { success: true, message: `Updated order step to ${params.nextStep}.` };
  };

  // ============================================================================
  // COST MANAGE ENGINE: STORE-WISE PURCHASE, LANDED, SELLING & SALE PRICE + GUARDRAILS
  // ============================================================================
  const [storeDiscountGuardrails, setStoreDiscountGuardrails] = useState<
    Record<string, StoreDiscountGuardrailConfig>
  >(() => {
    const nowIso = new Date().toISOString();
    const defaultGuardrails: Record<string, StoreDiscountGuardrailConfig> = {
      ALL: {
        outletId: 'ALL',
        minDiscountPct: 5,
        maxDiscountPct: 28,
        minSafeMarginPct: 10,
        defaultLandedOverheadPct: 6,
        updatedAt: nowIso,
        updatedBy: 'System Default',
      },
      'OUT-001': {
        outletId: 'OUT-001',
        minDiscountPct: 5,
        maxDiscountPct: 26,
        minSafeMarginPct: 11,
        defaultLandedOverheadPct: 6,
        updatedAt: nowIso,
        updatedBy: 'System Default',
      },
      'OUT-002': {
        outletId: 'OUT-002',
        minDiscountPct: 4,
        maxDiscountPct: 25,
        minSafeMarginPct: 10,
        defaultLandedOverheadPct: 6.5,
        updatedAt: nowIso,
        updatedBy: 'System Default',
      },
      'OUT-003': {
        outletId: 'OUT-003',
        minDiscountPct: 5,
        maxDiscountPct: 30,
        minSafeMarginPct: 9,
        defaultLandedOverheadPct: 5.5,
        updatedAt: nowIso,
        updatedBy: 'System Default',
      },
    };
    return safeLocalStorageGetItem<Record<string, StoreDiscountGuardrailConfig>>(
      `${STORAGE_KEY_PREFIX}cost_guardrails_v1`,
      defaultGuardrails
    );
  });

  const [storeCatalogueCostOverrides, setStoreCatalogueCostOverrides] = useState<
    Record<string, StoreCatalogueCostOverride>
  >(() =>
    safeLocalStorageGetItem<Record<string, StoreCatalogueCostOverride>>(
      `${STORAGE_KEY_PREFIX}catalogue_cost_overrides_v1`,
      {}
    )
  );

  useEffect(() => {
    safeLocalStorageSetItem(
      `${STORAGE_KEY_PREFIX}cost_guardrails_v1`,
      JSON.stringify(storeDiscountGuardrails)
    );
  }, [storeDiscountGuardrails]);

  useEffect(() => {
    safeLocalStorageSetItem(
      `${STORAGE_KEY_PREFIX}catalogue_cost_overrides_v1`,
      JSON.stringify(storeCatalogueCostOverrides)
    );
  }, [storeCatalogueCostOverrides]);

  const updateStoreDiscountGuardrail = (
    outletId: string,
    updates: Partial<StoreDiscountGuardrailConfig>,
    applyToAllSkus = false
  ): { success: boolean; message: string } => {
    const targetKey = outletId || 'ALL';
    const existing = storeDiscountGuardrails[targetKey] ||
      storeDiscountGuardrails.ALL || {
        outletId: targetKey,
        minDiscountPct: 5,
        maxDiscountPct: 28,
        minSafeMarginPct: 10,
        defaultLandedOverheadPct: 6,
        updatedAt: new Date().toISOString(),
      };

    const nextMin = Math.max(0, Math.min(80, Number(updates.minDiscountPct ?? existing.minDiscountPct)));
    const nextMax = Math.max(nextMin, Math.min(90, Number(updates.maxDiscountPct ?? existing.maxDiscountPct)));
    const nextSafeMargin = Math.max(
      0,
      Math.min(75, Number(updates.minSafeMarginPct ?? existing.minSafeMarginPct))
    );
    const nextOverhead = Math.max(
      0,
      Math.min(50, Number(updates.defaultLandedOverheadPct ?? existing.defaultLandedOverheadPct))
    );
    const nowIso = new Date().toISOString();

    const updatedConfig: StoreDiscountGuardrailConfig = {
      ...existing,
      ...updates,
      outletId: targetKey,
      minDiscountPct: nextMin,
      maxDiscountPct: nextMax,
      minSafeMarginPct: nextSafeMargin,
      defaultLandedOverheadPct: nextOverhead,
      updatedAt: nowIso,
      updatedBy: updates.updatedBy || currentUser?.name || 'Admin',
    };

    setStoreDiscountGuardrails((prev) => ({
      ...prev,
      [targetKey]: updatedConfig,
    }));

    if (applyToAllSkus) {
      setStoreCatalogueCostOverrides((prev) => {
        const next = { ...prev };
        products.forEach((p) => {
          const key = `${targetKey}__${p.id}`;
          const curr = next[key];
          const listing =
            targetKey !== 'ALL'
              ? p.sellerListings?.find((sl) => sl.outletId === targetKey)
              : undefined;
          const basePurchase = curr?.purchasePrice ?? listing?.purchaseCost ?? p.purchaseCost;
          const computedLanded = Math.round(basePurchase * (1 + nextOverhead / 100));
          const baseSelling = curr?.sellingPrice ?? listing?.sellingPrice ?? p.regularPrice;
          next[key] = {
            productId: p.id,
            outletId: targetKey,
            purchasePrice: basePurchase,
            landedPrice: curr?.landedPrice ?? listing?.landedCost ?? p.landedCost ?? computedLanded,
            logisticsOverheadCost:
              (curr?.landedPrice ?? listing?.landedCost ?? p.landedCost ?? computedLanded) -
              basePurchase,
            sellingPrice: baseSelling,
            activeSalePrice: curr?.activeSalePrice ?? listing?.salePrice ?? p.dealPrice,
            isSaleActiveOverride: curr?.isSaleActiveOverride,
            minDiscountPct: nextMin,
            maxDiscountPct: nextMax,
            minSafeMarginPct: nextSafeMargin,
            updatedAt: nowIso,
            updatedBy: updatedConfig.updatedBy,
          };
        });
        return next;
      });
    }

    const storeLabel =
      targetKey === 'ALL'
        ? 'Master Catalogue (All Stores)'
        : outlets.find((o) => o.id === targetKey)?.name || targetKey;

    return {
      success: true,
      message: `Discount guardrails (${nextMin}% – ${nextMax}% discount, ${nextSafeMargin}% min safe margin) saved for ${storeLabel}${
        applyToAllSkus ? ' and applied across all catalogue SKUs.' : '.'
      }`,
    };
  };

  const updateSkuCostAndGuardrail = (params: {
    outletId: string;
    productId: string;
    purchasePrice: number;
    landedPrice: number;
    logisticsOverheadCost?: number;
    sellingPrice: number;
    activeSalePrice?: number;
    isSaleActiveOverride?: boolean;
    minDiscountPct: number;
    maxDiscountPct: number;
    minSafeMarginPct: number;
    updatedBy?: string;
  }): { success: boolean; message: string } => {
    const targetOutletId = params.outletId || 'ALL';
    const targetProduct = products.find((p) => p.id === params.productId);
    if (!targetProduct) {
      return { success: false, message: 'Catalogue SKU not found.' };
    }

    const cleanPurchase = Math.max(0, Math.round(Number(params.purchasePrice) || 0));
    const cleanLanded = Math.max(cleanPurchase, Math.round(Number(params.landedPrice) || cleanPurchase));
    const cleanSelling = Math.max(1, Math.round(Number(params.sellingPrice) || targetProduct.regularPrice));
    const cleanSale =
      params.activeSalePrice !== undefined && Number(params.activeSalePrice) > 0
        ? Math.round(Number(params.activeSalePrice))
        : undefined;
    const cleanMinDisc = Math.max(0, Math.min(85, Number(params.minDiscountPct) || 0));
    const cleanMaxDisc = Math.max(cleanMinDisc, Math.min(95, Number(params.maxDiscountPct) || 30));
    const cleanSafeMargin = Math.max(0, Math.min(80, Number(params.minSafeMarginPct) || 10));
    const nowIso = new Date().toISOString();

    const key = `${targetOutletId}__${params.productId}`;
    const overrideRecord: StoreCatalogueCostOverride = {
      productId: params.productId,
      outletId: targetOutletId,
      purchasePrice: cleanPurchase,
      landedPrice: cleanLanded,
      logisticsOverheadCost: cleanLanded - cleanPurchase,
      sellingPrice: cleanSelling,
      activeSalePrice: cleanSale,
      isSaleActiveOverride: params.isSaleActiveOverride,
      minDiscountPct: cleanMinDisc,
      maxDiscountPct: cleanMaxDisc,
      minSafeMarginPct: cleanSafeMargin,
      updatedAt: nowIso,
      updatedBy: params.updatedBy || currentUser?.name || 'Admin',
    };

    setStoreCatalogueCostOverrides((prev) => ({
      ...prev,
      [key]: overrideRecord,
    }));

    // Sync into products state (master or store-specific sellerListings)
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== params.productId) return p;

        if (targetOutletId === 'ALL') {
          return {
            ...p,
            purchaseCost: cleanPurchase,
            landedCost: cleanLanded,
            regularPrice: cleanSelling,
            dealPrice: cleanSale !== undefined ? cleanSale : p.dealPrice,
            minDiscountPct: cleanMinDisc,
            maxDiscountPct: cleanMaxDisc,
            minSafeMarginPct: cleanSafeMargin,
          };
        }

        const targetOutlet = outlets.find((o) => o.id === targetOutletId);
        const existingListings = p.sellerListings || [];
        const hasListing = existingListings.some((sl) => sl.outletId === targetOutletId);

        const nextListings: SellerListing[] = hasListing
          ? existingListings.map((sl) =>
              sl.outletId === targetOutletId
                ? {
                    ...sl,
                    purchaseCost: cleanPurchase,
                    landedCost: cleanLanded,
                    sellingPrice: cleanSelling,
                    salePrice: cleanSale,
                    minDiscountPct: cleanMinDisc,
                    maxDiscountPct: cleanMaxDisc,
                    minSafeMarginPct: cleanSafeMargin,
                    lastUpdated: nowIso,
                  }
                : sl
            )
          : [
              ...existingListings,
              {
                id: `SL-${targetOutletId}-${p.id}`,
                sellerId: targetOutletId,
                sellerName: targetOutlet?.name || targetOutletId,
                outletId: targetOutletId,
                outletName: targetOutlet?.name || targetOutletId,
                sellingPrice: cleanSelling,
                mrp: p.mrp,
                purchaseCost: cleanPurchase,
                landedCost: cleanLanded,
                salePrice: cleanSale,
                minDiscountPct: cleanMinDisc,
                maxDiscountPct: cleanMaxDisc,
                minSafeMarginPct: cleanSafeMargin,
                stock: p.stock.onHand,
                isAvailable: true,
                deliveryPromiseHours: 2,
                lastUpdated: nowIso,
              },
            ];

        return {
          ...p,
          sellerListings: nextListings,
        };
      })
    );

    return {
      success: true,
      message: `Updated cost & margin guardrails for "${targetProduct.name}".`,
    };
  };

  const autoClampStoreCatalogueToSafeMargin = (
    outletId: string,
    productIds?: string[]
  ): { success: boolean; message: string; clampedCount: number } => {
    const targetOutletId = outletId || 'ALL';
    const storeGuardrail = storeDiscountGuardrails[targetOutletId] ||
      storeDiscountGuardrails.ALL || {
        outletId: targetOutletId,
        minDiscountPct: 5,
        maxDiscountPct: 28,
        minSafeMarginPct: 10,
        defaultLandedOverheadPct: 6,
        updatedAt: new Date().toISOString(),
      };

    const targetProducts = productIds
      ? products.filter((p) => productIds.includes(p.id))
      : products;

    let clampedCount = 0;
    const nowIso = new Date().toISOString();
    const nextOverrides: Record<string, StoreCatalogueCostOverride> = {
      ...storeCatalogueCostOverrides,
    };

    const updatedProductMap = new Map<
      string,
      {
        purchasePrice: number;
        landedPrice: number;
        sellingPrice: number;
        activeSalePrice?: number;
        minDiscountPct: number;
        maxDiscountPct: number;
        minSafeMarginPct: number;
      }
    >();

    targetProducts.forEach((p) => {
      const key = `${targetOutletId}__${p.id}`;
      const existingOverride = nextOverrides[key];
      const listing =
        targetOutletId !== 'ALL'
          ? p.sellerListings?.find((sl) => sl.outletId === targetOutletId)
          : undefined;

      const purchasePrice =
        existingOverride?.purchasePrice ?? listing?.purchaseCost ?? p.purchaseCost;
      const defaultLanded = Math.round(
        purchasePrice * (1 + storeGuardrail.defaultLandedOverheadPct / 100)
      );
      const landedPrice =
        existingOverride?.landedPrice ?? listing?.landedCost ?? p.landedCost ?? defaultLanded;
      const minDiscountPct =
        existingOverride?.minDiscountPct ??
        listing?.minDiscountPct ??
        p.minDiscountPct ??
        storeGuardrail.minDiscountPct;
      const maxDiscountPct =
        existingOverride?.maxDiscountPct ??
        listing?.maxDiscountPct ??
        p.maxDiscountPct ??
        storeGuardrail.maxDiscountPct;
      const minSafeMarginPct =
        existingOverride?.minSafeMarginPct ??
        listing?.minSafeMarginPct ??
        p.minSafeMarginPct ??
        storeGuardrail.minSafeMarginPct;

      const currSelling =
        existingOverride?.sellingPrice ?? listing?.sellingPrice ?? p.regularPrice;
      const currSale =
        existingOverride?.activeSalePrice ??
        listing?.salePrice ??
        (p.dealPrice && p.dealPrice < currSelling ? p.dealPrice : undefined);

      // Safe floor price: must cover landedPrice + minSafeMarginPct AND not exceed maxDiscountPct off MRP
      const marginFloor = Math.ceil(landedPrice / Math.max(0.15, 1 - minSafeMarginPct / 100));
      const maxDiscountFloor = Math.ceil(p.mrp * (1 - maxDiscountPct / 100));
      const minDiscountCeiling = Math.floor(p.mrp * (1 - minDiscountPct / 100));

      const safeFloorPrice = Math.min(
        p.mrp,
        Math.max(landedPrice + 1, marginFloor, maxDiscountFloor)
      );
      const safeCeilingPrice = Math.max(safeFloorPrice, minDiscountCeiling);

      let nextSelling = currSelling;
      if (nextSelling < safeFloorPrice) {
        nextSelling = safeFloorPrice;
      } else if (nextSelling > safeCeilingPrice) {
        nextSelling = safeCeilingPrice;
      }

      let nextSale = currSale;
      if (nextSale !== undefined) {
        if (nextSale < safeFloorPrice) {
          nextSale = safeFloorPrice;
        } else if (nextSale > nextSelling) {
          nextSale = nextSelling;
        }
      }

      if (nextSelling !== currSelling || nextSale !== currSale) {
        clampedCount++;
        nextOverrides[key] = {
          productId: p.id,
          outletId: targetOutletId,
          purchasePrice,
          landedPrice,
          logisticsOverheadCost: landedPrice - purchasePrice,
          sellingPrice: nextSelling,
          activeSalePrice: nextSale,
          isSaleActiveOverride: existingOverride?.isSaleActiveOverride,
          minDiscountPct,
          maxDiscountPct,
          minSafeMarginPct,
          updatedAt: nowIso,
          updatedBy: currentUser?.name || 'Safe Margin Engine',
        };
        updatedProductMap.set(p.id, {
          purchasePrice,
          landedPrice,
          sellingPrice: nextSelling,
          activeSalePrice: nextSale,
          minDiscountPct,
          maxDiscountPct,
          minSafeMarginPct,
        });
      }
    });

    if (clampedCount > 0) {
      setStoreCatalogueCostOverrides(nextOverrides);
      setProducts((prev) =>
        prev.map((p) => {
          const upd = updatedProductMap.get(p.id);
          if (!upd) return p;

          if (targetOutletId === 'ALL') {
            return {
              ...p,
              purchaseCost: upd.purchasePrice,
              landedCost: upd.landedPrice,
              regularPrice: upd.sellingPrice,
              dealPrice: upd.activeSalePrice !== undefined ? upd.activeSalePrice : p.dealPrice,
              minDiscountPct: upd.minDiscountPct,
              maxDiscountPct: upd.maxDiscountPct,
              minSafeMarginPct: upd.minSafeMarginPct,
            };
          }

          const targetOutlet = outlets.find((o) => o.id === targetOutletId);
          const existingListings = p.sellerListings || [];
          const hasListing = existingListings.some((sl) => sl.outletId === targetOutletId);
          const nextListings: SellerListing[] = hasListing
            ? existingListings.map((sl) =>
                sl.outletId === targetOutletId
                  ? {
                      ...sl,
                      purchaseCost: upd.purchasePrice,
                      landedCost: upd.landedPrice,
                      sellingPrice: upd.sellingPrice,
                      salePrice: upd.activeSalePrice,
                      minDiscountPct: upd.minDiscountPct,
                      maxDiscountPct: upd.maxDiscountPct,
                      minSafeMarginPct: upd.minSafeMarginPct,
                      lastUpdated: nowIso,
                    }
                  : sl
              )
            : [
                ...existingListings,
                {
                  id: `SL-${targetOutletId}-${p.id}`,
                  sellerId: targetOutletId,
                  sellerName: targetOutlet?.name || targetOutletId,
                  outletId: targetOutletId,
                  outletName: targetOutlet?.name || targetOutletId,
                  sellingPrice: upd.sellingPrice,
                  mrp: p.mrp,
                  purchaseCost: upd.purchasePrice,
                  landedCost: upd.landedPrice,
                  salePrice: upd.activeSalePrice,
                  minDiscountPct: upd.minDiscountPct,
                  maxDiscountPct: upd.maxDiscountPct,
                  minSafeMarginPct: upd.minSafeMarginPct,
                  stock: p.stock.onHand,
                  isAvailable: true,
                  deliveryPromiseHours: 2,
                  lastUpdated: nowIso,
                },
              ];
          return {
            ...p,
            sellerListings: nextListings,
          };
        })
      );
    }

    return {
      success: true,
      message:
        clampedCount > 0
          ? `Clamped ${clampedCount} catalogue SKU(s) to safe profit & discount guardrails.`
          : 'All catalogue SKUs are already within safe profit and discount guardrails.',
      clampedCount,
    };
  };

  // ============================================================================
  // SERVICE STORE (SALE <-> SERVICE SWITCHER, PROVIDER LISTINGS, SERVICE-MAN & LIFECYCLE)
  // ============================================================================
  const [activeStoreMode, setActiveStoreModeState] = useState<ActiveStoreMode>(() => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (params.get('pickupStore') || params.get('pickup_store')) return 'pickup';
      }
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}active_store_mode`);
      return saved === 'service' || saved === 'pickup' ? saved : 'sale';
    } catch {
      return 'sale';
    }
  });

  const [pickupStoreQrOutletId, setPickupStoreQrOutletId] = useState<string | null>(() => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        return params.get('pickupStore') || params.get('pickup_store') || null;
      }
      return null;
    } catch {
      return null;
    }
  });

  const setActiveStoreMode = (mode: ActiveStoreMode) => {
    setActiveStoreModeState(mode);
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}active_store_mode`, mode);
  };

  // POS Staff Directory (3 defined roles: biller, product_lister, store_manager)
  const [posStaffMembers, setPosStaffMembers] = useState<PosStaffMember[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}pos_staff_members`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fall through to seed
    }
    const defaultOutletId = 'OUTLET-NALASOPARA-MAIN';
    return [
      {
        id: 'pos-staff-mgr',
        name: 'Store Manager',
        phone: '9839011223',
        role: 'store_manager',
        outletId: defaultOutletId,
        isActive: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'pos-staff-biller',
        name: 'Counter Biller',
        phone: '9839011224',
        role: 'biller',
        outletId: defaultOutletId,
        isActive: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'pos-staff-lister',
        name: 'Product Lister',
        phone: '9839011225',
        role: 'product_lister',
        outletId: defaultOutletId,
        isActive: true,
        createdAt: new Date().toISOString(),
      },
    ];
  });

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}pos_staff_members`, JSON.stringify(posStaffMembers));
  }, [posStaffMembers]);

  const addPosStaffMember = (payload: {
    name: string;
    phone: string;
    role: PosStaffRole;
    outletId: string;
    pin?: string;
  }): { success: boolean; message: string; member?: PosStaffMember } => {
    const cleanName = payload.name.trim();
    const cleanPhone = payload.phone.replace(/\D/g, '').slice(-10);
    if (!cleanName) return { success: false, message: 'Staff name is required.' };
    if (cleanPhone.length !== 10) return { success: false, message: 'Enter a valid 10-digit mobile number.' };
    const member: PosStaffMember = {
      id: `pos-staff-${Date.now()}`,
      name: cleanName,
      phone: cleanPhone,
      role: payload.role,
      outletId: payload.outletId,
      pin: payload.pin?.trim() || undefined,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    setPosStaffMembers((prev) => [member, ...prev]);
    return { success: true, message: `${cleanName} added as ${payload.role.replace('_', ' ')}.`, member };
  };

  const updatePosStaffRole = (staffId: string, role: PosStaffRole) => {
    setPosStaffMembers((prev) => prev.map((m) => (m.id === staffId ? { ...m, role } : m)));
  };

  const removePosStaffMember = (staffId: string) => {
    setPosStaffMembers((prev) => prev.filter((m) => m.id !== staffId));
  };

  const findCustomerByPhone = (phone10: string): { exists: boolean; name?: string; isCustomer?: boolean } => {
    const clean10 = phone10.replace(/\D/g, '').slice(-10);
    if (clean10.length !== 10) return { exists: false };
    const acc = accounts.find((a) => a.phone.replace(/\D/g, '').slice(-10) === clean10);
    if (!acc) return { exists: false };
    return { exists: true, name: acc.name, isCustomer: acc.role === 'customer' };
  };

  const loginOrRegisterPickupCustomer = async (payload: {
    phone: string;
    name?: string;
  }): Promise<{ success: boolean; message: string; isNewUser?: boolean; user?: UserProfile }> => {
    const clean10 = payload.phone.replace(/\D/g, '').slice(-10);
    if (clean10.length !== 10) {
      return { success: false, message: 'Please enter a valid 10-digit mobile number.' };
    }
    const existing = accounts.find((a) => a.phone.replace(/\D/g, '').slice(-10) === clean10);
    if (existing) {
      if (existing.role !== 'customer') {
        return {
          success: false,
          message: 'This number belongs to a staff account. Please use a customer mobile number.',
        };
      }
      const res = loginCustomerByVerifiedPhone(clean10);
      return { ...res, isNewUser: false };
    }
    const cleanName = (payload.name || '').trim();
    if (cleanName.length < 2) {
      return {
        success: false,
        isNewUser: true,
        message: 'New number detected. Please enter your full name to register.',
      };
    }
    const nowIso = new Date().toISOString();
    const randomPass = `PKP-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const passwordHash = await hashAccountPassword(randomPass);
    const newId = `cust-pickup-${Date.now()}`;
    const syntheticEmail = `${clean10}@pickup.jemart.local`;
    const newAccount: UserAccount = {
      id: newId,
      name: cleanName,
      email: syntheticEmail,
      phone: `+91 ${clean10.slice(0, 5)} ${clean10.slice(5)}`,
      password: passwordHash,
      role: 'customer',
      isActive: true,
      accountStatus: 'active',
      createdAt: nowIso,
      lastLoginAt: nowIso,
      rewardBalance: 0,
      referralCode: `JE-${cleanName.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'PKP'}${clean10.slice(-4)}`,
    };
    setAccounts((prev) => [newAccount, ...prev]);
    const profile: UserProfile = {
      id: newId,
      name: cleanName,
      email: syntheticEmail,
      phone: newAccount.phone,
      role: 'customer',
      referralCode: newAccount.referralCode || `JE-${clean10.slice(-4)}`,
      savedAddresses: [],
      rewardBalance: 0,
      jeCashBalance: 0,
    };
    clearOpaqueOrderTokens();
    setSelectedOrderForModal(null);
    setCurrentUser(profile);
    setCurrentRoleState('customer');
    setIsAuthenticated(true);
    setOrderSecurityNotice(null);
    return {
      success: true,
      isNewUser: true,
      message: `Account created! Welcome, ${cleanName}.`,
      user: profile,
    };
  };

  const quickListPosProduct = (payload: {
    ean: string;
    name: string;
    imageUrl: string;
    sellingPrice: number;
    mrp?: number;
    openingStock: number;
    outletId: string;
    outletName: string;
    isLooseItem?: boolean;
    saleUnit?: Product['saleUnit'];
    gstRate?: number;
    brand?: string;
    categoryId?: ProductCategory;
  }): { success: boolean; message: string; product?: Product } => {
    const cleanEan = payload.ean.trim();
    const cleanName = payload.name.trim();
    const price = Number(payload.sellingPrice);
    const stockQty = Number(payload.openingStock);
    if (!cleanName) return { success: false, message: 'Product name is required.' };
    if (!cleanEan && !payload.isLooseItem) return { success: false, message: 'Scan or enter EAN barcode (or enable Loose Item).' };
    if (!Number.isFinite(price) || price <= 0) return { success: false, message: 'Enter a valid selling price.' };
    if (!Number.isFinite(stockQty) || stockQty < 0) return { success: false, message: 'Enter valid opening stock.' };

    const mrpVal = payload.mrp && payload.mrp >= price ? Number(payload.mrp) : price;
    const unit = payload.isLooseItem ? payload.saleUnit || 'kg' : payload.saleUnit || 'pcs';
    const existingByEan = cleanEan
      ? products.find(
          (p) =>
            p.barcode === cleanEan ||
            (Array.isArray(p.eanNumbers) && p.eanNumbers.includes(cleanEan))
        )
      : undefined;

    if (existingByEan) {
      // Restock at this outlet without publishing to storefront
      const updatedListings = Array.isArray(existingByEan.sellerListings)
        ? [...existingByEan.sellerListings]
        : [];
      const idx = updatedListings.findIndex((l) => l.outletId === payload.outletId);
      if (idx >= 0) {
        updatedListings[idx] = {
          ...updatedListings[idx],
          stock: updatedListings[idx].stock + stockQty,
          sellingPrice: price,
          mrp: mrpVal,
          lastUpdated: new Date().toISOString(),
        };
      } else {
        updatedListings.push({
          id: `sl-pos-${Date.now()}`,
          sellerId: payload.outletId,
          sellerName: payload.outletName,
          outletId: payload.outletId,
          outletName: payload.outletName,
          sellingPrice: price,
          mrp: mrpVal,
          stock: stockQty,
          isAvailable: true,
          deliveryPromiseHours: 1,
          lastUpdated: new Date().toISOString(),
        });
      }
      const nextProd: Product = {
        ...existingByEan,
        regularPrice: price,
        mrp: mrpVal,
        stock: {
          ...existingByEan.stock,
          onHand: existingByEan.stock.onHand + stockQty,
        },
        sellerListings: updatedListings,
      };
      setProducts((prev) => prev.map((p) => (p.id === existingByEan.id ? nextProd : p)));
      return {
        success: true,
        message: `Existing EAN matched! Updated stock (+${stockQty} ${unit}) for ${existingByEan.name}.`,
        product: nextProd,
      };
    }

    const newId = `pos-item-${Date.now()}`;
    const generatedSku = cleanEan
      ? `POS-${cleanEan.slice(-6).toUpperCase()}`
      : `POS-LOOSE-${Date.now().toString().slice(-5)}`;
    const imageList = payload.imageUrl?.trim()
      ? [payload.imageUrl.trim()]
      : ['https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=400&q=80'];
    const newProduct: Product = {
      id: newId,
      sku: generatedSku,
      barcode: cleanEan || generatedSku,
      eanNumbers: cleanEan ? [cleanEan] : [],
      name: cleanName,
      brand: payload.brand?.trim() || (payload.isLooseItem ? 'Loose / Store' : 'Store Item'),
      categoryId: (payload.categoryId || 'other') as ProductCategory,
      images: imageList,
      description: payload.isLooseItem
        ? `POS loose weight-based item sold per ${unit}.`
        : 'POS quick-listed item (hidden from online storefront).',
      specifications: {
        'Listing Source': 'POS Quick List',
        'Sale Unit': unit,
        ...(payload.isLooseItem ? { Type: 'Loose / Weight Based' } : {}),
      },
      mrp: mrpVal,
      regularPrice: price,
      purchaseCost: Math.round(price * 0.7 * 100) / 100,
      gstRate: Number.isFinite(Number(payload.gstRate)) ? Number(payload.gstRate) : 18,
      isTaxInclusive: true,
      stock: {
        onHand: stockQty,
        reserved: 0,
        minStockLevel: 2,
      },
      warrantyMonths: 0,
      returnEligibleDays: 0,
      weightKg: payload.isLooseItem && unit === 'kg' ? 1 : 0.25,
      dimensions: 'Standard',
      status: 'published',
      approvalStatus: 'approved',
      rating: 0,
      reviewsCount: 0,
      listedViaPos: true,
      showOnStorefront: false,
      isLooseItem: Boolean(payload.isLooseItem),
      saleUnit: unit,
      pricePerUnit: price,
      sellerListings: [
        {
          id: `sl-pos-${Date.now()}`,
          sellerId: payload.outletId,
          sellerName: payload.outletName,
          outletId: payload.outletId,
          outletName: payload.outletName,
          sellingPrice: price,
          mrp: mrpVal,
          stock: stockQty,
          isAvailable: true,
          deliveryPromiseHours: 1,
          lastUpdated: new Date().toISOString(),
        },
      ],
    };
    setProducts((prev) => [newProduct, ...prev]);
    if (cleanEan) syncProductEansToRegistry(newProduct);
    setStockMovements((prev) => [
      {
        id: `sm-pos-${Date.now()}`,
        productId: newId,
        productName: cleanName,
        type: 'received',
        quantity: stockQty,
        previousStock: 0,
        newStock: stockQty,
        referenceId: 'POS-QUICK-LIST',
        note: `POS-only listing (${unit})${payload.isLooseItem ? ' · Loose item' : ''}`,
        timestamp: new Date().toISOString(),
        staffName: currentUser?.name || 'POS Staff',
        outletId: payload.outletId,
        outletName: payload.outletName,
      },
      ...prev,
    ]);
    return {
      success: true,
      message: `${cleanName} listed for POS billing only (hidden from storefront).`,
      product: newProduct,
    };
  };

  const [serviceCategories, setServiceCategories] = useState<ServiceCategoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}service_categories`);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((cat: ServiceCategoryItem) => {
            const seed = DEFAULT_SERVICE_CATEGORIES.find((d) => d.id === cat.id);
            return {
              ...cat,
              adminCommissionPercent:
                typeof cat.adminCommissionPercent === 'number'
                  ? cat.adminCommissionPercent
                  : seed?.adminCommissionPercent ?? 10,
              adminFixedFee:
                typeof cat.adminFixedFee === 'number'
                  ? cat.adminFixedFee
                  : seed?.adminFixedFee ?? 0,
              subCategories: Array.isArray(cat.subCategories) ? cat.subCategories : [],
            };
          });
        }
      }
    } catch {
      // Fall back to defaults
    }
    return DEFAULT_SERVICE_CATEGORIES;
  });

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}service_categories`, JSON.stringify(serviceCategories));
  }, [serviceCategories]);

  const isStrictCatalogueManager = () =>
    currentRole === 'catalogue_manager' || currentRole === 'category_manager';

  const addServiceCategory: StoreContextType['addServiceCategory'] = (payload) => {
    if (!isStrictCatalogueManager()) {
      return {
        success: false,
        message: 'Access denied: Only Catalogue Manager can add Service Categories.',
      };
    }
    const cleanName = payload.name.trim();
    if (!cleanName) {
      return { success: false, message: 'Service category name is required.' };
    }
    if (serviceCategories.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
      return { success: false, message: `Service category "${cleanName}" already exists.` };
    }
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const nowIso = new Date().toISOString();
    const newCat: ServiceCategoryItem = {
      id: `srv_cat_${slug || Date.now()}_${Date.now().toString().slice(-4)}`,
      name: cleanName,
      description: payload.description.trim() || `${cleanName} servicing and repair`,
      adminCommissionPercent: 10,
      adminFixedFee: 0,
      subCategories: (payload.subCategories || [])
        .filter((s) => s.name.trim())
        .map((s, idx) => ({
          id: `srv_sub_${slug || 'item'}_${idx}_${Date.now().toString().slice(-4)}`,
          name: s.name.trim(),
          defaultBasicCharge: Math.max(0, Number(s.defaultBasicCharge) || 199),
        })),
      updatedAt: nowIso,
      updatedBy: currentUser.name || 'Catalogue Manager',
    };
    setServiceCategories((prev) => [...prev, newCat]);
    return {
      success: true,
      message: `Service category "${cleanName}" added with ${newCat.subCategories.length} subcategor${
        newCat.subCategories.length === 1 ? 'y' : 'ies'
      }.`,
      category: newCat,
    };
  };

  const updateServiceCategory: StoreContextType['updateServiceCategory'] = (categoryId, updates) => {
    if (!isStrictCatalogueManager()) {
      return {
        success: false,
        message: 'Access denied: Only Catalogue Manager can edit Service Categories.',
      };
    }
    const target = serviceCategories.find((c) => c.id === categoryId);
    if (!target) {
      return { success: false, message: 'Service category not found.' };
    }
    const nextName = updates.name !== undefined ? updates.name.trim() : target.name;
    if (!nextName) {
      return { success: false, message: 'Service category name cannot be empty.' };
    }
    const nowIso = new Date().toISOString();
    setServiceCategories((prev) =>
      prev.map((c) =>
        c.id === categoryId
          ? {
              ...c,
              name: nextName,
              description:
                updates.description !== undefined ? updates.description.trim() : c.description,
              updatedAt: nowIso,
              updatedBy: currentUser.name || 'Catalogue Manager',
            }
          : c
      )
    );
    // Keep existing service listings synced with renamed category
    if (nextName !== target.name) {
      setServiceListings((prev) =>
        prev.map((l) => (l.categoryId === categoryId ? { ...l, categoryName: nextName } : l))
      );
    }
    return { success: true, message: `Service category "${nextName}" updated.` };
  };

  const deleteServiceCategory: StoreContextType['deleteServiceCategory'] = (categoryId) => {
    if (!isStrictCatalogueManager()) {
      return {
        success: false,
        message: 'Access denied: Only Catalogue Manager can delete Service Categories.',
      };
    }
    const target = serviceCategories.find((c) => c.id === categoryId);
    if (!target) {
      return { success: false, message: 'Service category not found.' };
    }
    if (serviceCategories.length <= 1) {
      return { success: false, message: 'At least one Service Category must remain active.' };
    }
    setServiceCategories((prev) => prev.filter((c) => c.id !== categoryId));
    return { success: true, message: `Service category "${target.name}" deleted.` };
  };

  const addServiceSubCategory: StoreContextType['addServiceSubCategory'] = (categoryId, payload) => {
    if (!isStrictCatalogueManager()) {
      return {
        success: false,
        message: 'Access denied: Only Catalogue Manager can add Service Subcategories.',
      };
    }
    const cleanName = payload.name.trim();
    if (!cleanName) {
      return { success: false, message: 'Subcategory name is required.' };
    }
    const target = serviceCategories.find((c) => c.id === categoryId);
    if (!target) {
      return { success: false, message: 'Parent service category not found.' };
    }
    if (target.subCategories.some((s) => s.name.toLowerCase() === cleanName.toLowerCase())) {
      return { success: false, message: `Subcategory "${cleanName}" already exists in ${target.name}.` };
    }
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const nowIso = new Date().toISOString();
    setServiceCategories((prev) =>
      prev.map((c) =>
        c.id === categoryId
          ? {
              ...c,
              subCategories: [
                ...c.subCategories,
                {
                  id: `srv_sub_${slug || Date.now()}_${Date.now().toString().slice(-4)}`,
                  name: cleanName,
                  defaultBasicCharge: Math.max(0, Number(payload.defaultBasicCharge) || 199),
                },
              ],
              updatedAt: nowIso,
              updatedBy: currentUser.name || 'Catalogue Manager',
            }
          : c
      )
    );
    return { success: true, message: `Subcategory "${cleanName}" added to ${target.name}.` };
  };

  const updateServiceSubCategory: StoreContextType['updateServiceSubCategory'] = (
    categoryId,
    subCategoryId,
    updates
  ) => {
    if (!isStrictCatalogueManager()) {
      return {
        success: false,
        message: 'Access denied: Only Catalogue Manager can edit Service Subcategories.',
      };
    }
    const target = serviceCategories.find((c) => c.id === categoryId);
    const sub = target?.subCategories.find((s) => s.id === subCategoryId);
    if (!target || !sub) {
      return { success: false, message: 'Service subcategory not found.' };
    }
    const nextName = updates.name !== undefined ? updates.name.trim() : sub.name;
    if (!nextName) {
      return { success: false, message: 'Subcategory name cannot be empty.' };
    }
    const nextCharge =
      updates.defaultBasicCharge !== undefined
        ? Math.max(0, Number(updates.defaultBasicCharge) || 0)
        : sub.defaultBasicCharge;
    const nowIso = new Date().toISOString();

    setServiceCategories((prev) =>
      prev.map((c) =>
        c.id === categoryId
          ? {
              ...c,
              subCategories: c.subCategories.map((s) =>
                s.id === subCategoryId
                  ? { ...s, name: nextName, defaultBasicCharge: nextCharge }
                  : s
              ),
              updatedAt: nowIso,
              updatedBy: currentUser.name || 'Catalogue Manager',
            }
          : c
      )
    );
    if (nextName !== sub.name) {
      setServiceListings((prev) =>
        prev.map((l) =>
          l.subCategoryId === subCategoryId ? { ...l, subCategoryName: nextName } : l
        )
      );
    }
    return { success: true, message: `Subcategory "${nextName}" updated.` };
  };

  const deleteServiceSubCategory: StoreContextType['deleteServiceSubCategory'] = (
    categoryId,
    subCategoryId
  ) => {
    if (!isStrictCatalogueManager()) {
      return {
        success: false,
        message: 'Access denied: Only Catalogue Manager can delete Service Subcategories.',
      };
    }
    const target = serviceCategories.find((c) => c.id === categoryId);
    const sub = target?.subCategories.find((s) => s.id === subCategoryId);
    if (!target || !sub) {
      return { success: false, message: 'Service subcategory not found.' };
    }
    const nowIso = new Date().toISOString();
    setServiceCategories((prev) =>
      prev.map((c) =>
        c.id === categoryId
          ? {
              ...c,
              subCategories: c.subCategories.filter((s) => s.id !== subCategoryId),
              updatedAt: nowIso,
              updatedBy: currentUser.name || 'Catalogue Manager',
            }
          : c
      )
    );
    return { success: true, message: `Subcategory "${sub.name}" deleted from ${target.name}.` };
  };

  const bulkUpsertServiceCategories: StoreContextType['bulkUpsertServiceCategories'] = (rows) => {
    if (!isStrictCatalogueManager()) {
      return {
        success: false,
        message: 'Access denied: Only Catalogue Manager can upload Service Categories & Subcategories.',
        createdCategories: 0,
        addedSubCategories: 0,
      };
    }
    const validRows = rows.filter((r) => r.categoryName.trim() && r.subCategoryName.trim());
    if (validRows.length === 0) {
      return {
        success: false,
        message: 'No valid Category & Subcategory rows found in uploaded file.',
        createdCategories: 0,
        addedSubCategories: 0,
      };
    }

    let createdCategories = 0;
    let addedSubCategories = 0;
    const nowIso = new Date().toISOString();
    const nextList: ServiceCategoryItem[] = serviceCategories.map((c) => ({
      ...c,
      subCategories: [...c.subCategories],
    }));

    validRows.forEach((row, idx) => {
      const catName = row.categoryName.trim();
      const subName = row.subCategoryName.trim();
      const basicCharge = Math.max(0, Number(row.defaultBasicCharge) || 199);

      let cat = nextList.find((c) => c.name.toLowerCase() === catName.toLowerCase());
      if (!cat) {
        const slug = catName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '');
        cat = {
          id: `srv_cat_${slug || idx}_${Date.now().toString().slice(-4)}_${idx}`,
          name: catName,
          description: row.categoryDescription?.trim() || `${catName} doorstep services`,
          adminCommissionPercent: 10,
          adminFixedFee: 0,
          subCategories: [],
          updatedAt: nowIso,
          updatedBy: currentUser.name || 'Catalogue Manager',
        };
        nextList.push(cat);
        createdCategories++;
      } else if (row.categoryDescription?.trim()) {
        cat.description = row.categoryDescription.trim();
      }

      const existingSub = cat.subCategories.find(
        (s) => s.name.toLowerCase() === subName.toLowerCase()
      );
      if (existingSub) {
        existingSub.defaultBasicCharge = basicCharge;
      } else {
        const subSlug = subName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '');
        cat.subCategories.push({
          id: `srv_sub_${subSlug || idx}_${Date.now().toString().slice(-4)}_${idx}`,
          name: subName,
          defaultBasicCharge: basicCharge,
        });
        addedSubCategories++;
      }
      cat.updatedAt = nowIso;
      cat.updatedBy = currentUser.name || 'Catalogue Manager';
    });

    setServiceCategories(nextList);
    return {
      success: true,
      message: `Bulk upload complete: ${createdCategories} new categor${
        createdCategories === 1 ? 'y' : 'ies'
      }, ${addedSubCategories} new subcategor${addedSubCategories === 1 ? 'y' : 'ies'} processed.`,
      createdCategories,
      addedSubCategories,
    };
  };

  const updateServiceCategoryCommission: StoreContextType['updateServiceCategoryCommission'] = (
    categoryId,
    payload
  ) => {
    if (currentRole !== 'super_admin') {
      return {
        success: false,
        message: 'Access denied: Only Super Admin can set Service Category Commission.',
      };
    }
    const target = serviceCategories.find((c) => c.id === categoryId);
    if (!target) {
      return { success: false, message: 'Service category not found.' };
    }
    const nextPct = Math.max(0, Math.min(100, Number(payload.adminCommissionPercent) || 0));
    const nextFixed =
      payload.adminFixedFee !== undefined
        ? Math.max(0, Number(payload.adminFixedFee) || 0)
        : target.adminFixedFee ?? 0;
    const nowIso = new Date().toISOString();

    setServiceCategories((prev) =>
      prev.map((c) =>
        c.id === categoryId
          ? {
              ...c,
              adminCommissionPercent: nextPct,
              adminFixedFee: nextFixed,
              subCategories: payload.subCategoryOverrides
                ? c.subCategories.map((s) => {
                    if (Object.prototype.hasOwnProperty.call(payload.subCategoryOverrides, s.id)) {
                      const overrideVal = payload.subCategoryOverrides![s.id];
                      return {
                        ...s,
                        adminCommissionPercent:
                          overrideVal !== undefined && !Number.isNaN(overrideVal)
                            ? Math.max(0, Math.min(100, Number(overrideVal)))
                            : undefined,
                      };
                    }
                    return s;
                  })
                : c.subCategories,
              updatedAt: nowIso,
              updatedBy: currentUser.name || 'Super Admin',
            }
          : c
      )
    );
    return {
      success: true,
      message: `Admin commission for "${target.name}" set to ${nextPct}%${
        nextFixed > 0 ? ` + ₹${nextFixed} fixed fee` : ''
      }.`,
    };
  };

  const [serviceListings, setServiceListings] = useState<ServiceListing[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}service_listings`);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Fall back to default service listings
    }
    return INITIAL_SERVICE_LISTINGS;
  });

  const [serviceRequests, setServiceRequests] = useState<ServiceRequest[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}service_requests`);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((req: ServiceRequest) => {
            const eff = resolveEffectiveServiceStatus(req);
            return eff !== req.status ? { ...req, status: eff } : req;
          });
        }
      }
    } catch {
      // Fall back to initial requests
    }
    return buildInitialServiceRequests();
  });

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}service_listings`, JSON.stringify(serviceListings));
  }, [serviceListings]);

  useEffect(() => {
    safeLocalStorageSetItem(`${STORAGE_KEY_PREFIX}service_requests`, JSON.stringify(serviceRequests));
  }, [serviceRequests]);

  // Periodically auto-transition warranty-expired closed service requests into permanently_closed
  useEffect(() => {
    const syncExpiredWarranties = () => {
      const now = Date.now();
      setServiceRequests((prev) => {
        let changed = false;
        const next = prev.map((req) => {
          if (req.status === 'closed') {
            const eff = resolveEffectiveServiceStatus(req, now);
            if (eff === 'permanently_closed') {
              changed = true;
              return {
                ...req,
                status: 'permanently_closed' as const,
                updatedAt: new Date(now).toISOString(),
                timeline: [
                  ...req.timeline,
                  {
                    id: `tl_exp_${now}_${Math.random().toString(36).slice(2, 6)}`,
                    status: 'permanently_closed' as const,
                    title: 'Warranty Expired — Permanently Closed',
                    note: 'Service warranty timeframe has ended; request is now permanently closed.',
                    actorName: 'System Warranty Engine',
                    actorRole: 'System',
                    timestamp: new Date(now).toISOString(),
                  },
                ],
              };
            }
          }
          return req;
        });
        return changed ? next : prev;
      });
    };

    syncExpiredWarranties();
    const timer = setInterval(syncExpiredWarranties, 60000);
    return () => clearInterval(timer);
  }, []);

  const addServiceListing: StoreContextType['addServiceListing'] = (payload) => {
    const cat = serviceCategories.find((c) => c.id === payload.categoryId);
    const sub = cat?.subCategories.find((s) => s.id === payload.subCategoryId);
    if (!payload.title.trim()) {
      return { success: false, message: 'Service title is required.' };
    }
    const nowIso = new Date().toISOString();
    const providerOutlet = outlets.find((o) => o.id === (currentUser.storeId || activeOutletId));
    const listing: ServiceListing = {
      id: `srv_list_${Date.now()}`,
      providerId: currentUser.id || 'acc_admin',
      providerName:
        payload.providerName?.trim() ||
        providerOutlet?.name ||
        currentUser.name ||
        'Javed Electronics Service Partner',
      providerPhone: payload.providerPhone?.trim() || currentUser.phone || '+91 98390 12345',
      outletId: providerOutlet?.id,
      outletName: providerOutlet?.name,
      categoryId: payload.categoryId,
      categoryName: payload.categoryName || cat?.name || 'General Electronics Service',
      subCategoryId: payload.subCategoryId,
      subCategoryName: payload.subCategoryName || sub?.name || 'General Inspection',
      title: payload.title.trim(),
      description: payload.description.trim(),
      basicCharge: Math.max(0, Number(payload.basicCharge) || 0),
      warrantyDays: Math.max(0, Math.round(Number(payload.warrantyDays) || 0)),
      termsAndConditions: payload.termsAndConditions.trim() || DEFAULT_SERVICE_TERMS,
      serviceArea: payload.serviceArea.trim() || 'All Serviceable Areas',
      estimatedVisitTime: payload.estimatedVisitTime.trim() || 'Within 2–4 Hours',
      isActive: payload.isActive !== false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setServiceListings((prev) => [listing, ...prev]);
    return { success: true, message: `Service "${listing.title}" listed live in Service Store.`, listing };
  };

  const updateServiceListing: StoreContextType['updateServiceListing'] = (id, updates) => {
    const target = serviceListings.find((s) => s.id === id);
    if (!target) return { success: false, message: 'Service listing not found.' };
    if (
      !canActorManageOutlet({
        role: currentRole,
        userRole: currentUser?.role,
        userStoreId: currentUser?.storeId,
        targetOutletId: target.outletId,
      }) &&
      target.providerId !== currentUser?.id
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'high',
        summary: `Cross-provider service listing edit blocked ("${target.title}")`,
        detail: `Role "${currentRole}" attempted to modify another service provider's listing (${target.id}).`,
      });
      return {
        success: false,
        message: 'Unauthorized: You can only edit service listings owned by your own Service Store.',
      };
    }

    setServiceListings((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              ...updates,
              id: item.id,
              updatedAt: new Date().toISOString(),
            }
          : item
      )
    );
    return { success: true, message: 'Service listing updated.' };
  };

  const deleteServiceListing: StoreContextType['deleteServiceListing'] = (id) => {
    const target = serviceListings.find((s) => s.id === id);
    if (!target) return { success: false, message: 'Service listing not found.' };
    if (
      !canActorManageOutlet({
        role: currentRole,
        userRole: currentUser?.role,
        userStoreId: currentUser?.storeId,
        targetOutletId: target.outletId,
      }) &&
      target.providerId !== currentUser?.id
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'high',
        summary: `Cross-provider service listing deletion blocked ("${target.title}")`,
        detail: `Role "${currentRole}" attempted to delete another service provider's listing (${target.id}).`,
      });
      return {
        success: false,
        message: 'Unauthorized: You can only delete service listings owned by your own Service Store.',
      };
    }

    setServiceListings((prev) => prev.filter((item) => item.id !== id));
    return { success: true, message: 'Service listing removed.' };
  };

  const toggleServiceListingActive = (id: string) => {
    const target = serviceListings.find((s) => s.id === id);
    if (
      target &&
      !canActorManageOutlet({
        role: currentRole,
        userRole: currentUser?.role,
        userStoreId: currentUser?.storeId,
        targetOutletId: target.outletId,
      }) &&
      target.providerId !== currentUser?.id
    ) {
      return;
    }
    setServiceListings((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, isActive: !item.isActive, updatedAt: new Date().toISOString() } : item
      )
    );
  };

  const submitServiceRequest: StoreContextType['submitServiceRequest'] = (payload) => {
    if (!payload.termsAccepted) {
      return { success: false, message: 'Please accept the Terms & Conditions before submitting.' };
    }
    if (!payload.productName.trim() || !payload.issueDescription.trim()) {
      return { success: false, message: 'Please enter the product name and describe the issue.' };
    }
    if (!payload.customerName.trim() || !payload.customerPhone.trim() || !payload.customerAddress.trim()) {
      return { success: false, message: 'Please enter your name, phone number, and visit address.' };
    }

    // Anti-Spam Guard: cap active concurrent service bookings per customer phone
    const custPhoneNorm = normalizePhoneDigits(payload.customerPhone);
    if (custPhoneNorm) {
      const activeBookingsCount = serviceRequests.filter((r) => {
        const eff = resolveEffectiveServiceStatus(r, getTrustedNowMs());
        const isActiveStatus = [
          'submitted',
          'accepted',
          'quotation_sent',
          'quotation_accepted',
          'service_completed',
          'customer_paid',
          'reopened',
        ].includes(eff);
        return isActiveStatus && normalizePhoneDigits(r.customerPhone) === custPhoneNorm;
      }).length;

      if (activeBookingsCount >= MAX_ACTIVE_SERVICE_REQUESTS_PER_CUSTOMER) {
        recordFraudIncident({
          type: 'service_spam_blocked',
          severity: 'medium',
          actorName: payload.customerName.trim(),
          actorPhone: payload.customerPhone.trim(),
          summary: `Service booking flood blocked (${activeBookingsCount} active tickets)`,
          detail: `Exceeded maximum ${MAX_ACTIVE_SERVICE_REQUESTS_PER_CUSTOMER} concurrent active doorstep service requests.`,
        });
        return {
          success: false,
          message: `You already have ${activeBookingsCount} active service requests in progress. Please complete an existing request before raising another.`,
        };
      }
    }

    const cat = serviceCategories.find((c) => c.id === payload.categoryId);
    const sub = cat?.subCategories.find((s) => s.id === payload.subCategoryId);
    const matchedListing =
      (payload.serviceListingId && serviceListings.find((s) => s.id === payload.serviceListingId)) ||
      serviceListings.find(
        (s) => s.isActive && s.categoryId === payload.categoryId && s.subCategoryId === payload.subCategoryId
      ) ||
      serviceListings.find((s) => s.isActive && s.categoryId === payload.categoryId);

    const nowIso = new Date().toISOString();
    const reqNumber = 1001 + serviceRequests.length + Math.floor(Math.random() * 90);
    const requestId = `SRV-${new Date().getFullYear()}-${String(reqNumber).padStart(4, '0')}`;

    const newRequest: ServiceRequest = {
      id: requestId,
      serviceListingId: matchedListing?.id,
      serviceTitle: matchedListing?.title || `${sub?.name || cat?.name || 'Electronics'} Service`,
      categoryId: payload.categoryId,
      categoryName: cat?.name || matchedListing?.categoryName || 'Electronics Service',
      subCategoryId: payload.subCategoryId,
      subCategoryName: sub?.name || matchedListing?.subCategoryName || 'Repair & Diagnosis',
      productName: payload.productName.trim(),
      issueDescription: payload.issueDescription.trim(),
      basicCharge: Math.max(0, Number(payload.basicCharge) || matchedListing?.basicCharge || sub?.defaultBasicCharge || 199),
      termsAccepted: true,
      termsAcceptedAt: nowIso,
      termsTextSnapshot: payload.termsTextSnapshot || matchedListing?.termsAndConditions || DEFAULT_SERVICE_TERMS,
      customerId: currentUser.id || 'guest_customer',
      customerName: payload.customerName.trim(),
      customerPhone: payload.customerPhone.trim(),
      customerEmail: payload.customerEmail?.trim() || currentUser.email,
      customerAddress: payload.customerAddress.trim(),
      customerPincode: payload.customerPincode.trim() || '401209',
      providerId: matchedListing?.providerId || 'acc_admin',
      providerName: matchedListing?.providerName || 'Javed Electronics Official Service Center',
      providerPhone: matchedListing?.providerPhone || '+91 98390 12345',
      outletId: matchedListing?.outletId || activeOutletId,
      status: 'submitted',
      warrantyDays: matchedListing?.warrantyDays ?? 30,
      reopenCount: 0,
      reopenHistory: [],
      timeline: [
        {
          id: `tl_${Date.now()}`,
          status: 'submitted',
          title: 'Service Request Submitted',
          note: `Basic visit charge ₹${Math.max(
            0,
            Number(payload.basicCharge) || matchedListing?.basicCharge || 199
          )} and Terms & Conditions accepted.`,
          actorName: payload.customerName.trim(),
          actorRole: 'Customer',
          timestamp: nowIso,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setServiceRequests((prev) => [newRequest, ...prev]);
    return {
      success: true,
      message: `Service request ${newRequest.id} submitted successfully!`,
      request: newRequest,
    };
  };

  const acceptServiceRequest: StoreContextType['acceptServiceRequest'] = (requestId, assignedServiceManId) => {
    const targetReq = serviceRequests.find((r) => r.id === requestId);
    if (!targetReq) return { success: false, message: 'Service request not found.' };
    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';
    if (
      !isSuperAdminActor &&
      !canActorManageOutlet({
        role: currentRole,
        userRole: currentUser?.role,
        userStoreId: currentUser?.storeId,
        targetOutletId: targetReq.outletId,
      }) &&
      targetReq.providerId !== currentUser?.id
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'high',
        summary: `Cross-provider ticket poaching blocked (#${requestId})`,
        detail: `Actor attempted to accept Service Request #${requestId} belonging to another Service Store.`,
      });
      return { success: false, message: 'Unauthorized: You cannot accept another Service Store’s ticket.' };
    }

    const actorName = currentUser.name || 'Service Provider';
    const actorRoleLabel = currentRole === 'service_man' ? 'Service-Man' : 'Service Provider';
    const serviceManAcc =
      assignedServiceManId
        ? accounts.find((a) => a.id === assignedServiceManId)
        : currentRole === 'service_man'
        ? accounts.find((a) => a.id === currentUser.id)
        : undefined;

    const nowIso = new Date().toISOString();
    setServiceRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;
        return {
          ...req,
          status: 'accepted',
          assignedServiceManId: serviceManAcc?.id || req.assignedServiceManId,
          assignedServiceManName: serviceManAcc?.name || req.assignedServiceManName,
          assignedServiceManPhone: serviceManAcc?.phone || req.assignedServiceManPhone,
          updatedAt: nowIso,
          timeline: [
            ...req.timeline,
            {
              id: `tl_acc_${Date.now()}`,
              status: 'accepted',
              title: serviceManAcc
                ? `Request Accepted · Assigned to Service-Man ${serviceManAcc.name}`
                : 'Request Accepted by Service Provider',
              note: 'Service provider can now call the customer and schedule doorstep inspection.',
              actorName,
              actorRole: actorRoleLabel,
              timestamp: nowIso,
            },
          ],
        };
      })
    );
    return { success: true, message: `Request ${requestId} accepted.` };
  };

  const assignServiceManToRequest: StoreContextType['assignServiceManToRequest'] = (requestId, serviceManId) => {
    const sm = accounts.find((a) => a.id === serviceManId && a.role === 'service_man');
    if (!sm) {
      return { success: false, message: 'Selected Service-Man account not found.' };
    }
    const nowIso = new Date().toISOString();
    setServiceRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;
        return {
          ...req,
          assignedServiceManId: sm.id,
          assignedServiceManName: sm.name,
          assignedServiceManPhone: sm.phone,
          updatedAt: nowIso,
          timeline: [
            ...req.timeline,
            {
              id: `tl_assign_${Date.now()}`,
              status: req.status,
              title: `Service-Man Assigned: ${sm.name}`,
              note: `Contact: ${sm.phone}${sm.specialization ? ` · ${sm.specialization}` : ''}`,
              actorName: currentUser.name || 'Service Provider',
              actorRole: 'Service Provider',
              timestamp: nowIso,
            },
          ],
        };
      })
    );
    return { success: true, message: `Assigned Service-Man ${sm.name} to ${requestId}.` };
  };

  const createServiceQuotation: StoreContextType['createServiceQuotation'] = (requestId, payload) => {
    const targetReq = serviceRequests.find((r) => r.id === requestId);
    if (!targetReq) {
      return { success: false, message: 'Service request not found.' };
    }
    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';
    if (
      !isSuperAdminActor &&
      !canActorManageOutlet({
        role: currentRole,
        userRole: currentUser?.role,
        userStoreId: currentUser?.storeId,
        targetOutletId: targetReq.outletId,
      }) &&
      targetReq.providerId !== currentUser?.id &&
      targetReq.assignedServiceManId !== currentUser?.id
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'high',
        summary: `Cross-provider quotation attempt blocked (#${requestId})`,
        detail: `Actor attempted to submit quotation for Service Request #${requestId} belonging to another Service Store.`,
      });
      return {
        success: false,
        message: 'Unauthorized: You cannot issue quotations for another Service Store’s ticket.',
      };
    }

    // Anti-Bait-and-Switch Guard: block inflating or altering a quotation after customer has accepted it
    const effStatus = resolveEffectiveServiceStatus(targetReq, getTrustedNowMs());
    if (
      ['quotation_accepted', 'service_completed', 'customer_paid', 'closed', 'permanently_closed', 'rejected'].includes(
        effStatus
      )
    ) {
      recordFraudIncident({
        type: 'service_provider_fraud_blocked',
        severity: 'high',
        summary: `Post-acceptance quotation tamper blocked (#${requestId})`,
        detail: `Attempted to modify quotation on ticket #${requestId} while status is already "${effStatus}".`,
      });
      return {
        success: false,
        message: 'Quotation is locked once accepted by the customer and cannot be altered or inflated.',
      };
    }

    const cleanItems: ServiceQuotationLineItem[] = payload.items
      .filter((it) => it.label.trim() && Number(it.amount) >= 0)
      .map((it, idx) => ({
        id: `qi_${Date.now()}_${idx}`,
        label: it.label.trim(),
        amount: Math.max(0, Number(it.amount) || 0),
        type: it.type,
      }));

    if (cleanItems.length === 0) {
      return { success: false, message: 'Please add at least one quotation item.' };
    }

    const totalAmount = cleanItems.reduce((sum, item) => sum + item.amount, 0);
    if (totalAmount <= 0) {
      return { success: false, message: 'Quotation total must be greater than ₹0.' };
    }

    const requestedWarrantyDays = Math.max(0, Math.round(Number(payload.warrantyDays) || 0));
    const matchedListing = targetReq.serviceListingId
      ? serviceListings.find((s) => s.id === targetReq.serviceListingId)
      : undefined;
    const minPromisedWarranty = matchedListing?.warrantyDays ?? targetReq.warrantyDays ?? 0;

    if (!isSuperAdminActor && minPromisedWarranty > 0 && requestedWarrantyDays < minPromisedWarranty) {
      recordFraudIncident({
        type: 'service_provider_fraud_blocked',
        severity: 'medium',
        summary: `Warranty downgrade attempt blocked (#${requestId})`,
        detail: `Provider tried to cut warranty from listed ${minPromisedWarranty} days down to ${requestedWarrantyDays} days on #${requestId}.`,
      });
      return {
        success: false,
        message: `Warranty cannot be reduced below the service listing's promised ${minPromisedWarranty} day(s).`,
      };
    }

    const warrantyDays = requestedWarrantyDays;
    const nowIso = new Date(getTrustedNowMs()).toISOString();
    const actorName = currentUser.name || 'Service Provider';
    const actorRoleLabel = currentRole === 'service_man' ? 'Service-Man' : 'Service Provider';

    setServiceRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;
        return {
          ...req,
          status: 'quotation_sent',
          warrantyDays,
          quotation: {
            items: cleanItems,
            basicChargeAdjusted: payload.basicChargeAdjusted,
            totalAmount,
            warrantyDays,
            notes: payload.notes.trim(),
            createdAt: nowIso,
            createdBy: actorName,
          },
          updatedAt: nowIso,
          timeline: [
            ...req.timeline,
            {
              id: `tl_qt_${Date.now()}`,
              status: 'quotation_sent',
              title: `Quotation Sent: ₹${totalAmount.toLocaleString('en-IN')} (${
                warrantyDays > 0 ? `${warrantyDays} Days Warranty` : 'No Warranty'
              })`,
              note: payload.notes.trim() || 'Inspection completed at customer location; awaiting approval.',
              actorName,
              actorRole: actorRoleLabel,
              timestamp: nowIso,
            },
          ],
        };
      })
    );
    return { success: true, message: `Quotation sent to customer for ${requestId}.` };
  };

  const acceptServiceQuotation: StoreContextType['acceptServiceQuotation'] = (requestId) => {
    const nowIso = new Date(getTrustedNowMs()).toISOString();
    setServiceRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId || !req.quotation) return req;
        return {
          ...req,
          status: 'quotation_accepted',
          quotation: {
            ...req.quotation,
            acceptedAt: nowIso,
          },
          updatedAt: nowIso,
          timeline: [
            ...req.timeline,
            {
              id: `tl_qacc_${Date.now()}`,
              status: 'quotation_accepted',
              title: `Customer Accepted Quotation (₹${req.quotation.totalAmount.toLocaleString('en-IN')})`,
              note: 'Service provider can now proceed with repair and mark complete.',
              actorName: req.customerName || currentUser.name || 'Customer',
              actorRole: 'Customer',
              timestamp: nowIso,
            },
          ],
        };
      })
    );
    return { success: true, message: 'Quotation accepted! The service provider has been notified to start servicing.' };
  };

  const markServiceRequestCompleted: StoreContextType['markServiceRequestCompleted'] = (
    requestId,
    completionNote
  ) => {
    const targetReq = serviceRequests.find((r) => r.id === requestId);
    if (!targetReq) return { success: false, message: 'Service request not found.' };
    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';
    if (
      !isSuperAdminActor &&
      !canActorManageOutlet({
        role: currentRole,
        userRole: currentUser?.role,
        userStoreId: currentUser?.storeId,
        targetOutletId: targetReq.outletId,
      }) &&
      targetReq.providerId !== currentUser?.id &&
      targetReq.assignedServiceManId !== currentUser?.id
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'high',
        summary: `Cross-provider ticket completion blocked (#${requestId})`,
        detail: `Actor attempted to mark Service Request #${requestId} complete outside assigned Service Store.`,
      });
      return { success: false, message: 'Unauthorized: Ticket belongs to another Service Store.' };
    }

    const effStatus = resolveEffectiveServiceStatus(targetReq, getTrustedNowMs());
    if (!['accepted', 'quotation_accepted', 'reopened'].includes(effStatus)) {
      recordFraudIncident({
        type: 'service_provider_fraud_blocked',
        severity: 'medium',
        summary: `Premature service completion blocked (#${requestId})`,
        detail: `Attempted to mark ticket #${requestId} completed while status is "${effStatus}" (customer quotation approval required first).`,
      });
      return {
        success: false,
        message:
          effStatus === 'quotation_sent'
            ? 'Wait for the customer to accept the quotation before marking service completed.'
            : `Cannot mark request complete while status is "${effStatus.replace(/_/g, ' ')}".`,
      };
    }

    const nowIso = new Date(getTrustedNowMs()).toISOString();
    const actorName = currentUser.name || 'Service Provider';
    const actorRoleLabel = currentRole === 'service_man' ? 'Service-Man' : 'Service Provider';

    setServiceRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;

        // If this was a warranty-reopened service visit, completing it returns directly to active-warranty closed status
        if (req.status === 'reopened') {
          const updatedReopenHistory = (req.reopenHistory || []).map((entry, idx, arr) =>
            idx === arr.length - 1 && !entry.resolvedAt ? { ...entry, resolvedAt: nowIso } : entry
          );
          const nextStatus = resolveEffectiveServiceStatus({ ...req, status: 'closed' });
          return {
            ...req,
            status: nextStatus,
            reopenHistory: updatedReopenHistory,
            updatedAt: nowIso,
            timeline: [
              ...req.timeline,
              {
                id: `tl_reopen_done_${Date.now()}`,
                status: nextStatus,
                title: 'Warranty Re-Service Completed & Closed',
                note: completionNote?.trim() || 'Resolved under active service warranty with ₹0 additional charge.',
                actorName,
                actorRole: actorRoleLabel,
                timestamp: nowIso,
              },
            ],
          };
        }

        return {
          ...req,
          status: 'service_completed',
          updatedAt: nowIso,
          timeline: [
            ...req.timeline,
            {
              id: `tl_comp_${Date.now()}`,
              status: 'service_completed',
              title: 'Service Marked Completed',
              note: completionNote?.trim() || 'Service finished successfully. Customer can now complete payment.',
              actorName,
              actorRole: actorRoleLabel,
              timestamp: nowIso,
            },
          ],
        };
      })
    );
    return { success: true, message: `Request ${requestId} marked as completed.` };
  };

  const submitCustomerServicePayment: StoreContextType['submitCustomerServicePayment'] = (
    requestId,
    payload
  ) => {
    const cleanRef = normalizeUtr(payload.referenceId);
    if (payload.method === 'upi' || payload.method === 'online') {
      if (!isValidUtrFormat(cleanRef)) {
        recordFraudIncident({
          type: 'invalid_utr',
          severity: 'medium',
          summary: `Invalid service payment UTR rejected (#${requestId})`,
          detail: `Submitted service payment ref "${payload.referenceId || '(empty)'}" failed UTR validation.`,
        });
        return {
          success: false,
          message: 'Please enter a valid 12-digit UPI UTR / Bank Reference Number to submit online/UPI payment.',
        };
      }
      const dupCheck = findDuplicateUtrUsage(cleanRef, orders, serviceRequests, undefined, requestId);
      if (dupCheck.isDuplicate) {
        recordFraudIncident({
          type: 'duplicate_utr',
          severity: 'high',
          summary: `Duplicate service payment UTR blocked (${cleanRef})`,
          detail: `UTR ${cleanRef} was already used in ${dupCheck.usedInRef}.`,
        });
        return {
          success: false,
          message: `Duplicate UTR detected! Reference "${cleanRef}" was already used on ${dupCheck.usedInRef}.`,
        };
      }
    }

    const nowIso = new Date(getTrustedNowMs()).toISOString();
    setServiceRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;
        const payableAmount = req.quotation?.totalAmount ?? req.basicCharge;
        return {
          ...req,
          status: 'customer_paid',
          payment: {
            amount: payableAmount,
            method: payload.method,
            referenceId: cleanRef || undefined,
            paidByCustomerAt: nowIso,
          },
          updatedAt: nowIso,
          timeline: [
            ...req.timeline,
            {
              id: `tl_pay_${Date.now()}`,
              status: 'customer_paid',
              title: `Customer Paid ₹${payableAmount.toLocaleString('en-IN')} (${payload.method.toUpperCase()})`,
              note: payload.referenceId?.trim()
                ? `Ref/UTR: ${payload.referenceId.trim()} · Awaiting provider collection confirmation.`
                : 'Awaiting service provider to confirm payment collection & close request.',
              actorName: req.customerName || currentUser.name || 'Customer',
              actorRole: 'Customer',
              timestamp: nowIso,
            },
          ],
        };
      })
    );
    return { success: true, message: 'Payment submitted! Waiting for service provider to mark payment collected & close request.' };
  };

  const collectPaymentAndCloseServiceRequest: StoreContextType['collectPaymentAndCloseServiceRequest'] = (
    requestId,
    note,
    paymentMethod
  ) => {
    const targetReq = serviceRequests.find((r) => r.id === requestId);
    if (!targetReq) return { success: false, message: 'Service request not found.' };
    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';
    if (
      !isSuperAdminActor &&
      !canActorManageOutlet({
        role: currentRole,
        userRole: currentUser?.role,
        userStoreId: currentUser?.storeId,
        targetOutletId: targetReq.outletId,
      }) &&
      targetReq.providerId !== currentUser?.id &&
      targetReq.assignedServiceManId !== currentUser?.id
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'high',
        summary: `Cross-provider payment collection blocked (#${requestId})`,
        detail: `Actor attempted to close and collect payment on Service Request #${requestId} belonging to another Service Store.`,
      });
      return { success: false, message: 'Unauthorized: Ticket belongs to another Service Store.' };
    }

    const effStatus = resolveEffectiveServiceStatus(targetReq, getTrustedNowMs());
    if (!['service_completed', 'customer_paid'].includes(effStatus)) {
      recordFraudIncident({
        type: 'service_provider_fraud_blocked',
        severity: 'high',
        summary: `Premature ticket close-out blocked (#${requestId})`,
        detail: `Provider attempted to mark payment collected & close #${requestId} while status was "${effStatus}" (service not completed yet).`,
      });
      return {
        success: false,
        message: 'Service must be marked completed before collecting payment and closing the ticket.',
      };
    }

    const now = getTrustedNowMs();
    const nowIso = new Date(now).toISOString();
    const actorName = currentUser.name || 'Service Provider';
    const actorRoleLabel = currentRole === 'service_man' ? 'Service-Man' : 'Service Provider';

    setServiceRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;
        const payableAmount =
          req.payment?.amount ??
          req.invoice?.totalAmount ??
          req.quotation?.totalAmount ??
          req.basicCharge;
        const resolvedMethod = paymentMethod || req.payment?.method || 'cash';
        const warrantyDays = Number(req.quotation?.warrantyDays ?? req.warrantyDays) || 0;
        const hasWarranty = warrantyDays > 0;
        // Preserve original warrantyExpiresAt on reopened jobs so warranty cannot be extended indefinitely
        const warrantyExpiresAt = hasWarranty
          ? req.warrantyExpiresAt || new Date(now + warrantyDays * 24 * 60 * 60 * 1000).toISOString()
          : undefined;
        const isAlreadyExpired =
          warrantyExpiresAt ? now > new Date(warrantyExpiresAt).getTime() : true;
        const finalStatus = hasWarranty && !isAlreadyExpired ? 'closed' : 'permanently_closed';
        const commCalc = resolveServiceCategoryCommission(
          serviceCategories,
          req.categoryId,
          req.subCategoryId,
          payableAmount
        );

        return {
          ...req,
          status: finalStatus,
          warrantyDays,
          closedAt: nowIso,
          warrantyExpiresAt,
          invoice: req.invoice
            ? {
                ...req.invoice,
                paymentStatus: 'paid',
                paymentMethod: resolvedMethod,
                adminCommissionPercent: commCalc.commissionPercent,
                adminCommissionAmount: commCalc.commissionAmount,
                providerNetPayout: commCalc.providerNetPayout,
              }
            : req.invoice,
          payment: {
            amount: payableAmount,
            method: resolvedMethod,
            referenceId: req.payment?.referenceId,
            paidByCustomerAt: req.payment?.paidByCustomerAt || nowIso,
            collectedByProviderAt: nowIso,
            collectedByName: actorName,
            adminCommissionPercent: commCalc.commissionPercent,
            adminCommissionAmount: commCalc.commissionAmount,
            providerNetPayout: commCalc.providerNetPayout,
          },
          updatedAt: nowIso,
          timeline: [
            ...req.timeline,
            {
              id: `tl_close_${now}`,
              status: finalStatus,
              title: hasWarranty
                ? `Payment Collected (₹${payableAmount.toLocaleString('en-IN')} · ${resolvedMethod.toUpperCase()}) & Ticket Closed`
                : `Payment Collected (₹${payableAmount.toLocaleString('en-IN')} · ${resolvedMethod.toUpperCase()}) & Permanently Closed`,
              note:
                note?.trim() ||
                `${
                  hasWarranty
                    ? `${warrantyDays}-day warranty active until ${new Date(
                        warrantyExpiresAt!
                      ).toLocaleDateString('en-IN')}.`
                    : 'No warranty — permanently closed.'
                } Admin Commission (${commCalc.commissionPercent}%): ₹${commCalc.commissionAmount.toLocaleString(
                  'en-IN'
                )} · Provider Net: ₹${commCalc.providerNetPayout.toLocaleString('en-IN')}.`,
              actorName,
              actorRole: actorRoleLabel,
              timestamp: nowIso,
            },
          ],
        };
      })
    );
    return { success: true, message: `Payment collected & ticket ${requestId} closed.` };
  };

  const rejectServiceRequest: StoreContextType['rejectServiceRequest'] = (requestId, reason) => {
    const targetReq = serviceRequests.find((r) => r.id === requestId);
    if (!targetReq) return { success: false, message: 'Service request not found.' };
    const isSuperAdminActor = currentRole === 'super_admin' && currentUser?.role === 'super_admin';
    if (
      !isSuperAdminActor &&
      !canActorManageOutlet({
        role: currentRole,
        userRole: currentUser?.role,
        userStoreId: currentUser?.storeId,
        targetOutletId: targetReq.outletId,
      }) &&
      targetReq.providerId !== currentUser?.id
    ) {
      recordFraudIncident({
        type: 'cross_store_access_blocked',
        severity: 'high',
        summary: `Cross-provider ticket sabotage blocked (#${requestId})`,
        detail: `Actor attempted to reject Service Request #${requestId} belonging to another Service Store.`,
      });
      return { success: false, message: 'Unauthorized: You cannot reject another Service Store’s ticket.' };
    }

    const cleanReason = reason.trim();
    if (!cleanReason) {
      return { success: false, message: 'Please enter a reason to reject this service request.' };
    }
    const nowIso = new Date().toISOString();
    const actorName = currentUser.name || 'Service Provider';
    setServiceRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;
        return {
          ...req,
          status: 'rejected',
          rejectionReason: cleanReason,
          rejectedAt: nowIso,
          rejectedBy: actorName,
          updatedAt: nowIso,
          timeline: [
            ...req.timeline,
            {
              id: `tl_reject_${Date.now()}`,
              status: 'rejected',
              title: 'Service Request Rejected',
              note: cleanReason,
              actorName,
              actorRole: 'Service Provider',
              timestamp: nowIso,
            },
          ],
        };
      })
    );
    return { success: true, message: `Service request ${requestId} rejected.` };
  };

  const generateServiceInvoice: StoreContextType['generateServiceInvoice'] = (requestId, payload) => {
    const target = serviceRequests.find((r) => r.id === requestId);
    if (!target) {
      return { success: false, message: 'Service request not found.' };
    }
    if (!target.quotation || target.quotation.items.length === 0) {
      return {
        success: false,
        message: 'Create a quotation first — invoice is generated strictly according to the quotation.',
      };
    }
    const nowIso = new Date().toISOString();
    const actorName = currentUser.name || target.providerName || 'Service Provider';
    const taxPercent = Math.max(0, Math.min(28, Number(payload?.taxPercent ?? 0) || 0));
    const subtotal = target.quotation.items.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
    const taxAmount = Math.round((subtotal * taxPercent) / 100);
    const totalAmount = subtotal + taxAmount;
    const invoiceNumber =
      target.invoice?.invoiceNumber ||
      `SRV-INV-${new Date().getFullYear()}-${String(Math.floor(10000 + Math.random() * 90000))}`;
    const isPaid = Boolean(target.payment?.collectedByProviderAt);
    const commCalc = resolveServiceCategoryCommission(
      serviceCategories,
      target.categoryId,
      target.subCategoryId,
      totalAmount
    );

    setServiceRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;
        return {
          ...req,
          invoice: {
            invoiceNumber,
            generatedAt: nowIso,
            generatedBy: actorName,
            providerName: req.providerName,
            providerPhone: req.providerPhone,
            customerName: req.customerName,
            customerPhone: req.customerPhone,
            customerAddress: `${req.customerAddress}${req.customerPincode ? `, ${req.customerPincode}` : ''}`,
            productName: req.productName,
            items: target.quotation!.items.map((it) => ({ ...it })),
            subtotal,
            taxPercent,
            taxAmount,
            totalAmount,
            warrantyDays: target.quotation!.warrantyDays,
            paymentStatus: isPaid ? 'paid' : 'unpaid',
            paymentMethod: req.payment?.method,
            adminCommissionPercent: commCalc.commissionPercent,
            adminCommissionAmount: commCalc.commissionAmount,
            providerNetPayout: commCalc.providerNetPayout,
            notes: payload?.notes?.trim() || target.quotation!.notes,
          },
          updatedAt: nowIso,
          timeline: [
            ...req.timeline,
            {
              id: `tl_inv_${Date.now()}`,
              status: req.status,
              title: `Service Invoice ${invoiceNumber} Generated (₹${totalAmount.toLocaleString('en-IN')})`,
              note: `Generated according to quotation${taxPercent > 0 ? ` (+${taxPercent}% GST)` : ''} · Category Admin Commission (${commCalc.commissionPercent}%): ₹${commCalc.commissionAmount.toLocaleString('en-IN')}.`,
              actorName,
              actorRole: currentRole === 'service_man' ? 'Service-Man' : 'Service Provider',
              timestamp: nowIso,
            },
          ],
        };
      })
    );

    return {
      success: true,
      message: `Invoice ${invoiceNumber} generated from quotation (Total ₹${totalAmount.toLocaleString('en-IN')}).`,
      invoiceNumber,
    };
  };

  const reopenServiceRequestUnderWarranty: StoreContextType['reopenServiceRequestUnderWarranty'] = (
    requestId,
    reason
  ) => {
    const cleanReason = reason.trim();
    if (!cleanReason) {
      return { success: false, message: 'Please describe the recurring issue to reopen under warranty.' };
    }

    const target = serviceRequests.find((r) => r.id === requestId);
    if (!target) {
      return { success: false, message: 'Service request not found.' };
    }

    const now = getTrustedNowMs();
    const nowIso = new Date(now).toISOString();
    const effective = resolveEffectiveServiceStatus(target, now);

    if (effective === 'permanently_closed' || !target.warrantyDays || target.warrantyDays <= 0) {
      setServiceRequests((prev) =>
        prev.map((r) => (r.id === requestId ? { ...r, status: 'permanently_closed', updatedAt: nowIso } : r))
      );
      return {
        success: false,
        message: 'Warranty has expired or is not applicable. This request is permanently closed and cannot be reopened.',
      };
    }

    if ((target.reopenCount || 0) >= MAX_SERVICE_WARRANTY_REOPENS) {
      recordFraudIncident({
        type: 'warranty_reopen_limit',
        severity: 'medium',
        actorName: target.customerName,
        actorPhone: target.customerPhone,
        summary: `Warranty reopen cap reached (#${requestId})`,
        detail: `Customer attempted reopen #${(target.reopenCount || 0) + 1} (max allowed: ${MAX_SERVICE_WARRANTY_REOPENS}).`,
      });
      return {
        success: false,
        message: `Maximum warranty reopen limit (${MAX_SERVICE_WARRANTY_REOPENS} reopens) reached for ticket ${requestId}. Please contact customer support for review.`,
      };
    }

    if (target.status !== 'closed') {
      return { success: false, message: 'Only closed requests with active service warranty can be reopened.' };
    }

    setServiceRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;
        return {
          ...req,
          status: 'reopened',
          reopenCount: (req.reopenCount || 0) + 1,
          reopenHistory: [...(req.reopenHistory || []), { reopenedAt: nowIso, reason: cleanReason }],
          updatedAt: nowIso,
          timeline: [
            ...req.timeline,
            {
              id: `tl_reopen_${now}`,
              status: 'reopened',
              title: `Request Reopened Under Warranty (#${(req.reopenCount || 0) + 1})`,
              note: cleanReason,
              actorName: req.customerName || currentUser.name || 'Customer',
              actorRole: 'Customer',
              timestamp: nowIso,
            },
          ],
        };
      })
    );

    return {
      success: true,
      message: `Request ${requestId} reopened under active service warranty! Your Service Provider has been notified.`,
    };
  };

  const providerReopenServiceTicket: StoreContextType['providerReopenServiceTicket'] = (
    requestId,
    reason
  ) => {
    const cleanReason = reason.trim() || 'Reopened by Service Store for follow-up inspection';
    const target = serviceRequests.find((r) => r.id === requestId);
    if (!target) return { success: false, message: 'Service ticket not found.' };
    const nowIso = new Date().toISOString();
    const actorName = currentUser.name || 'Service Provider';

    setServiceRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;
        const nextStatus = req.status === 'rejected' ? 'accepted' : 'reopened';
        return {
          ...req,
          status: nextStatus,
          reopenCount: (req.reopenCount || 0) + 1,
          reopenHistory: [...(req.reopenHistory || []), { reopenedAt: nowIso, reason: cleanReason }],
          updatedAt: nowIso,
          timeline: [
            ...req.timeline,
            {
              id: `tl_prov_reopen_${Date.now()}`,
              status: nextStatus,
              title: req.status === 'rejected' ? 'Ticket Re-opened & Accepted' : 'Ticket Reopened by Service Store',
              note: cleanReason,
              actorName,
              actorRole: 'Service Provider',
              timestamp: nowIso,
            },
          ],
        };
      })
    );
    return { success: true, message: `Ticket ${requestId} reopened.` };
  };

  const providerCloseServiceTicket: StoreContextType['providerCloseServiceTicket'] = (
    requestId,
    note
  ) => {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const actorName = currentUser.name || 'Service Provider';

    setServiceRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;
        const warrantyDays = Number(req.quotation?.warrantyDays ?? req.warrantyDays) || 0;
        const hasWarranty = warrantyDays > 0;
        const warrantyExpiresAt =
          req.warrantyExpiresAt ||
          (hasWarranty ? new Date(now + warrantyDays * 24 * 60 * 60 * 1000).toISOString() : undefined);
        const finalStatus = hasWarranty ? 'closed' : 'permanently_closed';

        return {
          ...req,
          status: finalStatus,
          closedAt: nowIso,
          warrantyDays,
          warrantyExpiresAt,
          updatedAt: nowIso,
          timeline: [
            ...req.timeline,
            {
              id: `tl_prov_close_${now}`,
              status: finalStatus,
              title: hasWarranty ? 'Ticket Closed by Service Store' : 'Ticket Permanently Closed',
              note: note?.trim() || 'Ticket marked closed by service desk.',
              actorName,
              actorRole: 'Service Provider',
              timestamp: nowIso,
            },
          ],
        };
      })
    );
    return { success: true, message: `Ticket ${requestId} closed.` };
  };

  const createServiceManStaff: StoreContextType['createServiceManStaff'] = (payload) => {
    const cleanName = payload.name.trim();
    const cleanPhone = payload.phone.trim();
    const cleanEmail = payload.email.trim().toLowerCase();
    const cleanPassword = payload.password.trim();

    if (!cleanName || !cleanPhone || !cleanEmail || !cleanPassword) {
      return { success: false, message: 'Name, mobile number, email, and password are required for Service-Man.' };
    }

    const dup = findPlatformDuplicateIdentity({
      phones: [{ value: cleanPhone, label: 'mobile number' }],
      emails: [{ value: cleanEmail, label: 'email ID' }],
    });
    if (dup.duplicate) {
      return {
        success: false,
        message: dup.message || 'A user with this mobile number or email already exists.',
      };
    }

    const assignedOutlet = outlets.find((o) => o.id === (payload.outletId || currentUser.storeId || activeOutletId));
    const newServiceMan: UserAccount = {
      id: `acc_srvman_${Date.now()}`,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      password: hashAccountPassword(cleanPassword),
      role: 'service_man',
      outletId: assignedOutlet?.id,
      outletName: assignedOutlet?.name || 'Service Center',
      serviceProviderId: currentUser.id || 'acc_admin',
      serviceProviderName: currentUser.name || assignedOutlet?.name || 'Service Provider',
      specialization: payload.specialization?.trim() || 'Multi-Appliance Field Technician',
      createdAt: new Date().toISOString(),
      isActive: true,
      accountStatus: 'active',
      twoFactorEnabled: false,
      createdBy: currentUser.name || 'Service Provider',
    };

    setAccounts((prev) => [newServiceMan, ...prev]);
    return {
      success: true,
      message: `Service-Man "${cleanName}" created! They can log in via Operational Login using ${cleanEmail}.`,
      account: newServiceMan,
    };
  };

  const updateServiceManStaff: StoreContextType['updateServiceManStaff'] = (id, updates) => {
    const existing = accounts.find((a) => a.id === id && a.role === 'service_man');
    if (!existing) {
      return { success: false, message: 'Service-Man account not found.' };
    }
    const cleanEmail = updates.email ? updates.email.trim().toLowerCase() : existing.email;
    const cleanPhone = updates.phone ? updates.phone.trim() : existing.phone;
    if (cleanEmail !== existing.email || cleanPhone !== existing.phone) {
      const dup = findPlatformDuplicateIdentity({
        phones:
          cleanPhone && cleanPhone !== existing.phone
            ? [{ value: cleanPhone, label: 'mobile number' }]
            : [],
        emails:
          cleanEmail && cleanEmail !== existing.email
            ? [{ value: cleanEmail, label: 'email ID' }]
            : [],
      });
      if (dup.duplicate) {
        return {
          success: false,
          message: dup.message || 'Another user already uses this phone or email.',
        };
      }
    }
    const assignedOutlet = updates.outletId
      ? outlets.find((o) => o.id === updates.outletId)
      : undefined;

    setAccounts((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              ...updates,
              email: cleanEmail,
              phone: cleanPhone,
              outletName: assignedOutlet ? assignedOutlet.name : a.outletName,
            }
          : a
      )
    );
    return { success: true, message: `Service-Man "${updates.name || existing.name}" updated.` };
  };

  const deleteServiceManStaff: StoreContextType['deleteServiceManStaff'] = (id) => {
    const existing = accounts.find((a) => a.id === id && a.role === 'service_man');
    if (!existing) {
      return { success: false, message: 'Service-Man account not found.' };
    }
    setAccounts((prev) => prev.filter((a) => a.id !== id));
    return { success: true, message: `Service-Man "${existing.name}" deleted.` };
  };

  // =========================================================================
  // CATALOGUE MANAGER & STAFF: BUNDLES / QTY PACKS, STORE RELISTING,
  // SMART PRODUCT SUGGESTIONS & BUY TOGETHER COMBOS
  // =========================================================================
  const [smartSuggestionRules, setSmartSuggestionRules] = useState<SmartCategorySuggestionRule[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}smart_suggestion_rules`);
      if (saved) {
        const parsed: SmartCategorySuggestionRule[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      return DEFAULT_SMART_SUGGESTION_RULES;
    } catch {
      return DEFAULT_SMART_SUGGESTION_RULES;
    }
  });

  const [buyTogetherCombos, setBuyTogetherCombos] = useState<BuyTogetherComboRule[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}buy_together_combos`);
      if (saved) {
        const parsed: BuyTogetherComboRule[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      return DEFAULT_BUY_TOGETHER_COMBOS;
    } catch {
      return DEFAULT_BUY_TOGETHER_COMBOS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        `${STORAGE_KEY_PREFIX}smart_suggestion_rules`,
        JSON.stringify(smartSuggestionRules)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [smartSuggestionRules]);

  useEffect(() => {
    try {
      localStorage.setItem(
        `${STORAGE_KEY_PREFIX}buy_together_combos`,
        JSON.stringify(buyTogetherCombos)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [buyTogetherCombos]);

  const isCatalogueTeamRole = () =>
    currentRole === 'catalogue_manager' ||
    currentRole === 'category_manager' ||
    currentRole === 'catalogue_staff';

  const buildBundlePayload = (payload: {
    title: string;
    sku?: string;
    brand?: string;
    description: string;
    categoryId: ProductCategory;
    subCategoryId?: string;
    subCategoryName?: string;
    bundleType: 'qty_pack' | 'multi_product';
    items: Array<{ productId: string; qty: number }>;
    sellingPrice: number;
    mrp?: number;
    images: string[];
    stockOnHand: number;
    targetOutletId?: string;
    warrantyMonths?: number;
  }) => {
    const cleanTitle = payload.title.trim();
    if (!cleanTitle) {
      return { error: 'Please enter a listing title for this bundle / pack.' };
    }
    const validItems = payload.items.filter((i) => i.productId && Number(i.qty) > 0);
    if (validItems.length === 0) {
      return { error: 'Select at least one existing SKU to include in the bundle or pack.' };
    }
    if (payload.bundleType === 'multi_product' && validItems.length < 2) {
      return { error: 'Multiple Product Bundle requires at least 2 existing SKUs.' };
    }
    if (payload.bundleType === 'qty_pack' && (validItems[0]?.qty || 0) < 2) {
      return { error: 'Quantity Pack requires a pack quantity of at least 2 units.' };
    }

    const components: ProductBundleComponent[] = [];
    let combinedRegular = 0;
    let combinedMrp = 0;
    let combinedCost = 0;
    let combinedWeight = 0;
    let highestComponentGstRate = 0;
    let maxBuildableFromComponents = Infinity;

    for (const item of validItems) {
      const sourceProd = products.find((p) => p.id === item.productId);
      if (!sourceProd) {
        return { error: `Selected SKU (${item.productId}) was not found in catalogue.` };
      }
      const qty = Math.max(1, Math.floor(Number(item.qty) || 1));
      const unitPrice = sourceProd.dealPrice || sourceProd.regularPrice;
      const srcGst = sourceProd.gstRate || 18;
      if (srcGst > highestComponentGstRate) highestComponentGstRate = srcGst;

      const srcAvailable = Math.max(0, (sourceProd.stock?.onHand || 0) - (sourceProd.stock?.reserved || 0));
      maxBuildableFromComponents = Math.min(maxBuildableFromComponents, Math.floor(srcAvailable / qty));

      components.push({
        productId: sourceProd.id,
        sku: sourceProd.sku,
        name: sourceProd.name,
        brand: sourceProd.brand,
        qty,
        unitPrice,
        mrp: sourceProd.mrp,
        image: sourceProd.images[0],
      });
      combinedRegular += unitPrice * qty;
      combinedMrp += sourceProd.mrp * qty;
      combinedCost += (sourceProd.purchaseCost || Math.round(unitPrice * 0.78)) * qty;
      combinedWeight += (sourceProd.weightKg || 0.4) * qty;
    }

    const primarySource = products.find((p) => p.id === components[0].productId)!;
    // CGST Act Sec 8(b) Mixed Supply Rule: multi-product bundles MUST carry the highest GST rate among components
    const bundleGstRate = highestComponentGstRate > 0 ? highestComponentGstRate : primarySource.gstRate || 18;

    const finalSelling = Math.max(1, Math.round(Number(payload.sellingPrice) || combinedRegular));
    const finalMrp = Math.max(
      finalSelling,
      Math.round(Number(payload.mrp) || combinedMrp || combinedRegular)
    );

    // P&L Anti-Loss Bundle Floor Guard: Ex-GST selling price must NOT fall below combined component purchase cost
    const bundleExGstPrice = finalSelling / (1 + bundleGstRate / 100);
    if (combinedCost > 0 && bundleExGstPrice < combinedCost) {
      const minSafeBundlePrice = Math.ceil(combinedCost * (1 + bundleGstRate / 100));
      return {
        error: `P&L Loss Blocked: Bundle selling price ₹${finalSelling.toLocaleString('en-IN')} yields only ₹${Math.round(bundleExGstPrice).toLocaleString('en-IN')} ex-GST (${bundleGstRate}%), which is below combined component cost ₹${combinedCost.toLocaleString('en-IN')}. Minimum break-even price: ₹${minSafeBundlePrice.toLocaleString('en-IN')}.`,
      };
    }

    const cleanedImages = payload.images.map((u) => u.trim()).filter(Boolean);
    const fallbackImages = components
      .map((c) => c.image)
      .filter((u): u is string => Boolean(u));
    const finalImages =
      cleanedImages.length > 0
        ? cleanedImages
        : fallbackImages.length > 0
        ? fallbackImages
        : primarySource.images;

    const targetOutlet =
      payload.targetOutletId && payload.targetOutletId !== 'all'
        ? outlets.find((o) => o.id === payload.targetOutletId)
        : undefined;

    const totalPackUnits = components.reduce((s, c) => s + c.qty, 0);
    const badgeLabel =
      payload.bundleType === 'qty_pack'
        ? `PACK OF ${totalPackUnits}`
        : `BUNDLE · ${components.length} SKUS`;

    const autoSku =
      payload.sku?.trim().toUpperCase() ||
      `JE-${payload.bundleType === 'qty_pack' ? 'PK' : 'BND'}-${Date.now().toString().slice(-5)}`;

    // Clamp bundle stock against real buildable component availability to eliminate Phantom Bundle Inventory
    const requestedStockQty = Math.max(0, Math.floor(Number(payload.stockOnHand) || 10));
    const stockQty =
      Number.isFinite(maxBuildableFromComponents) && maxBuildableFromComponents >= 0
        ? Math.min(requestedStockQty, maxBuildableFromComponents)
        : requestedStockQty;

    const sellerListings = targetOutlet
      ? [
          {
            id: `sl_bnd_${Date.now()}`,
            sellerId: targetOutlet.id,
            sellerName: targetOutlet.name,
            outletId: targetOutlet.id,
            outletName: targetOutlet.name,
            sellingPrice: finalSelling,
            mrp: finalMrp,
            purchaseCost: combinedCost,
            stock: stockQty,
            isAvailable: stockQty > 0,
            deliveryPromiseHours: 4,
            isFeaturedSeller: true,
            lastUpdated: new Date().toISOString(),
          },
        ]
      : undefined;

    return {
      components,
      primarySource,
      cleanTitle,
      finalSelling,
      finalMrp,
      combinedRegular,
      combinedCost,
      bundleGstRate,
      combinedWeight: Math.round(combinedWeight * 100) / 100,
      finalImages,
      targetOutlet,
      badgeLabel,
      autoSku,
      stockQty,
      sellerListings,
    };
  };

  const createBundleProduct: StoreContextType['createBundleProduct'] = (payload) => {
    if (!isCatalogueTeamRole()) {
      return {
        success: false,
        message: 'Only Catalogue Manager and Catalogue Staff can create SKU Bundles or Store Relistings.',
      };
    }

    const built = buildBundlePayload(payload);
    if ('error' in built) {
      return { success: false, message: built.error || 'Invalid bundle configuration.' };
    }

    const {
      components,
      primarySource,
      cleanTitle,
      finalSelling,
      finalMrp,
      combinedRegular,
      combinedCost,
      bundleGstRate,
      combinedWeight,
      finalImages,
      targetOutlet,
      badgeLabel,
      autoSku,
      stockQty,
      sellerListings,
    } = built;

    // Duplicate SKU Guard across master catalogue
    if (products.some((p) => p.sku.trim().toUpperCase() === autoSku)) {
      return {
        success: false,
        message: `Duplicate SKU "${autoSku}" already exists in the catalogue. Please enter a unique SKU code.`,
      };
    }

    const catObj = categories.find((c) => c.id === payload.categoryId);
    const subObj = catObj?.subCategories?.find((s) => s.id === payload.subCategoryId);
    const nowIso = new Date().toISOString();
    const savedAmt = Math.max(0, combinedRegular - finalSelling);

    const newBundleProduct: Product = {
      id: `prod-bnd-${Date.now()}`,
      sku: autoSku,
      barcode: `890${Date.now().toString().slice(-10)}`,
      name: cleanTitle,
      brand: payload.brand?.trim() || primarySource.brand,
      modelNumber: autoSku,
      categoryId: payload.categoryId || primarySource.categoryId,
      subCategoryId: payload.subCategoryId || primarySource.subCategoryId,
      subCategoryName:
        payload.subCategoryName || subObj?.name || primarySource.subCategoryName,
      images: finalImages,
      description:
        payload.description.trim() ||
        `Catalogue Manager ${payload.bundleType === 'qty_pack' ? 'Quantity Pack' : 'Multi-Product Bundle'}: ${components
          .map((c) => `${c.qty}x ${c.name}`)
          .join(' + ')}.`,
      shortDescription: components.map((c) => `${c.qty}x ${c.name}`).join(' + '),
      specifications: {
        'Listing Type':
          payload.bundleType === 'qty_pack'
            ? `Quantity Pack (${components[0].qty} Units of ${components[0].sku})`
            : `Multi-Product SKU Bundle (${components.length} SKUs)`,
        'Included SKUs': components.map((c) => `${c.sku} (x${c.qty})`).join(', '),
        'Store Listing Scope': targetOutlet
          ? `Exclusive Store Relisting: ${targetOutlet.name}`
          : 'All Stores (Master Catalogue)',
        ...(savedAmt > 0 ? { 'Bundle Savings': `Save ₹${savedAmt.toLocaleString('en-IN')}` } : {}),
      },
      boxContents: components.map((c) => `${c.qty}x ${c.name} (${c.sku})`),
      mrp: finalMrp,
      regularPrice: Math.max(finalSelling, combinedRegular),
      dealPrice: finalSelling < combinedRegular ? finalSelling : undefined,
      purchaseCost: combinedCost,
      gstRate: bundleGstRate,
      hsnCode: primarySource.hsnCode,
      isTaxInclusive: true,
      stock: {
        onHand: stockQty,
        reserved: 0,
        minStockLevel: 2,
      },
      warrantyMonths:
        payload.warrantyMonths !== undefined
          ? payload.warrantyMonths
          : primarySource.warrantyMonths || 12,
      returnEligibleDays: primarySource.returnEligibleDays || 7,
      weightKg: combinedWeight || 1,
      dimensions: primarySource.dimensions || '30 x 25 x 15 cm',
      isFeatured: true,
      badge: badgeLabel,
      status: 'published',
      approvalStatus: 'approved',
      rating: primarySource.rating || 4.8,
      reviewsCount: 1,
      sellerListings,
      isBundle: true,
      bundleType: payload.bundleType,
      bundleItems: components,
      targetOutletId: targetOutlet?.id,
      targetOutletName: targetOutlet?.name,
      relistedFromSku: components.map((c) => c.sku).join(' + '),
      submittedBy: {
        userId: currentUser.id,
        userName: currentUser.name,
        role: currentRole,
        storeName: targetOutlet?.name || 'Master Catalogue',
        submittedAt: nowIso,
        actionType: 'created',
      },
    };

    setProducts((prev) => [newBundleProduct, ...prev]);
    return {
      success: true,
      message: `Bundle "${cleanTitle}" (${autoSku}) published${
        targetOutlet ? ` for ${targetOutlet.name}` : ' across Master Catalogue'
      }!`,
      product: newBundleProduct,
    };
  };

  const updateBundleProduct: StoreContextType['updateBundleProduct'] = (productId, payload) => {
    if (!isCatalogueTeamRole()) {
      return {
        success: false,
        message: 'Only Catalogue Manager and Catalogue Staff can update SKU Bundles or Store Relistings.',
      };
    }

    const existing = products.find((p) => p.id === productId && p.isBundle);
    if (!existing) {
      return { success: false, message: 'Bundle product not found.' };
    }

    const built = buildBundlePayload(payload);
    if ('error' in built) {
      return { success: false, message: built.error || 'Invalid bundle configuration.' };
    }

    const {
      components,
      primarySource,
      cleanTitle,
      finalSelling,
      finalMrp,
      combinedRegular,
      combinedCost,
      combinedWeight,
      finalImages,
      targetOutlet,
      badgeLabel,
      autoSku,
      stockQty,
      sellerListings,
    } = built;

    const catObj = categories.find((c) => c.id === payload.categoryId);
    const subObj = catObj?.subCategories?.find((s) => s.id === payload.subCategoryId);
    const savedAmt = Math.max(0, combinedRegular - finalSelling);

    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              sku: autoSku,
              name: cleanTitle,
              brand: payload.brand?.trim() || primarySource.brand,
              categoryId: payload.categoryId || primarySource.categoryId,
              subCategoryId: payload.subCategoryId || primarySource.subCategoryId,
              subCategoryName:
                payload.subCategoryName || subObj?.name || primarySource.subCategoryName,
              images: finalImages,
              description: payload.description.trim() || p.description,
              shortDescription: components.map((c) => `${c.qty}x ${c.name}`).join(' + '),
              specifications: {
                'Listing Type':
                  payload.bundleType === 'qty_pack'
                    ? `Quantity Pack (${components[0].qty} Units of ${components[0].sku})`
                    : `Multi-Product SKU Bundle (${components.length} SKUs)`,
                'Included SKUs': components.map((c) => `${c.sku} (x${c.qty})`).join(', '),
                'Store Listing Scope': targetOutlet
                  ? `Exclusive Store Relisting: ${targetOutlet.name}`
                  : 'All Stores (Master Catalogue)',
                ...(savedAmt > 0 ? { 'Bundle Savings': `Save ₹${savedAmt.toLocaleString('en-IN')}` } : {}),
              },
              boxContents: components.map((c) => `${c.qty}x ${c.name} (${c.sku})`),
              mrp: finalMrp,
              regularPrice: Math.max(finalSelling, combinedRegular),
              dealPrice: finalSelling < combinedRegular ? finalSelling : undefined,
              purchaseCost: combinedCost,
              stock: { ...p.stock, onHand: stockQty },
              warrantyMonths:
                payload.warrantyMonths !== undefined ? payload.warrantyMonths : p.warrantyMonths,
              weightKg: combinedWeight || p.weightKg,
              badge: badgeLabel,
              sellerListings,
              isBundle: true,
              bundleType: payload.bundleType,
              bundleItems: components,
              targetOutletId: targetOutlet?.id,
              targetOutletName: targetOutlet?.name,
              relistedFromSku: components.map((c) => c.sku).join(' + '),
            }
          : p
      )
    );

    return { success: true, message: `Bundle "${cleanTitle}" updated successfully.` };
  };

  const deleteBundleProduct: StoreContextType['deleteBundleProduct'] = (productId) => {
    if (!isCatalogueTeamRole()) {
      return {
        success: false,
        message: 'Only Catalogue Manager and Catalogue Staff can delete SKU Bundles.',
      };
    }
    const existing = products.find((p) => p.id === productId && p.isBundle);
    if (!existing) {
      return { success: false, message: 'Bundle SKU not found.' };
    }
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    return { success: true, message: `Bundle "${existing.name}" removed from catalogue.` };
  };

  const saveSmartSuggestionRule: StoreContextType['saveSmartSuggestionRule'] = (rule) => {
    if (!isCatalogueTeamRole()) {
      return {
        success: false,
        message: 'Only Catalogue Manager and Catalogue Staff can manage Smart Product Suggestion rules.',
      };
    }
    const cleanName = rule.name.trim();
    if (!cleanName || !rule.sourceCategoryId) {
      return { success: false, message: 'Please enter a rule name and select a source category.' };
    }
    const nowIso = new Date().toISOString();
    const record: SmartCategorySuggestionRule = {
      id: rule.id || `smart_rule_${Date.now()}`,
      name: cleanName,
      sourceCategoryId: rule.sourceCategoryId,
      sourceSubCategoryId: rule.sourceSubCategoryId || undefined,
      sourceKeywords: rule.sourceKeywords.map((k) => k.trim()).filter(Boolean),
      relatedCategoryIds: Array.from(new Set(rule.relatedCategoryIds.filter(Boolean))),
      relatedKeywords: rule.relatedKeywords.map((k) => k.trim()).filter(Boolean),
      includeOtherBrandsInSameCategory: Boolean(rule.includeOtherBrandsInSameCategory),
      pinnedProductIds: Array.from(new Set(rule.pinnedProductIds.filter(Boolean))),
      isActive: rule.isActive !== false,
      createdBy: currentUser.name || 'Catalogue Manager',
      createdByRole: currentRole,
      updatedAt: nowIso,
    };

    setSmartSuggestionRules((prev) => {
      const exists = prev.some((r) => r.id === record.id);
      return exists ? prev.map((r) => (r.id === record.id ? record : r)) : [record, ...prev];
    });
    return { success: true, message: `Smart suggestion rule "${cleanName}" saved.` };
  };

  const deleteSmartSuggestionRule: StoreContextType['deleteSmartSuggestionRule'] = (ruleId) => {
    if (!isCatalogueTeamRole()) {
      return {
        success: false,
        message: 'Only Catalogue Manager and Catalogue Staff can delete Smart Suggestion rules.',
      };
    }
    setSmartSuggestionRules((prev) => prev.filter((r) => r.id !== ruleId));
    return { success: true, message: 'Smart suggestion rule deleted.' };
  };

  const toggleSmartSuggestionRule: StoreContextType['toggleSmartSuggestionRule'] = (ruleId) => {
    if (!isCatalogueTeamRole()) {
      return {
        success: false,
        message: 'Only Catalogue Manager and Catalogue Staff can toggle Smart Suggestion rules.',
      };
    }
    setSmartSuggestionRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, isActive: !r.isActive } : r))
    );
    return { success: true, message: 'Smart suggestion rule status updated.' };
  };

  const saveBuyTogetherCombo: StoreContextType['saveBuyTogetherCombo'] = (combo) => {
    if (!isCatalogueTeamRole()) {
      return {
        success: false,
        message: 'Only Catalogue Manager and Catalogue Staff can set Buy Together combos.',
      };
    }
    const cleanTitle = combo.title.trim();
    if (!cleanTitle) {
      return { success: false, message: 'Please enter a combo title (e.g., Printer + Paper + Ink).' };
    }
    if (!combo.anchorProductId && !combo.anchorCategoryId) {
      return { success: false, message: 'Select an Anchor Product or Anchor Category for this combo.' };
    }
    const validCompanions = combo.companionItems.filter((ci) => ci.productId && Number(ci.qty) > 0);
    if (validCompanions.length === 0) {
      return { success: false, message: 'Add at least 1 companion product (e.g., Paper or Ink).' };
    }

    const nowIso = new Date().toISOString();
    const record: BuyTogetherComboRule = {
      id: combo.id || `combo_${Date.now()}`,
      title: cleanTitle,
      subtitle: combo.subtitle?.trim() || undefined,
      anchorProductId: combo.anchorProductId || undefined,
      anchorCategoryId: combo.anchorCategoryId || undefined,
      anchorSubCategoryId: combo.anchorSubCategoryId || undefined,
      companionItems: validCompanions.map((ci) => ({
        productId: ci.productId,
        qty: Math.max(1, Math.floor(Number(ci.qty) || 1)),
      })),
      discountPercent: Math.max(0, Math.min(50, Number(combo.discountPercent) || 0)),
      targetOutletId: combo.targetOutletId && combo.targetOutletId !== 'all' ? combo.targetOutletId : undefined,
      isActive: combo.isActive !== false,
      createdBy: currentUser.name || 'Catalogue Manager',
      createdByRole: currentRole,
      updatedAt: nowIso,
    };

    setBuyTogetherCombos((prev) => {
      const exists = prev.some((c) => c.id === record.id);
      return exists ? prev.map((c) => (c.id === record.id ? record : c)) : [record, ...prev];
    });
    return { success: true, message: `Buy Together combo "${cleanTitle}" saved and live on product pages!` };
  };

  const deleteBuyTogetherCombo: StoreContextType['deleteBuyTogetherCombo'] = (comboId) => {
    if (!isCatalogueTeamRole()) {
      return {
        success: false,
        message: 'Only Catalogue Manager and Catalogue Staff can delete Buy Together combos.',
      };
    }
    setBuyTogetherCombos((prev) => prev.filter((c) => c.id !== comboId));
    return { success: true, message: 'Buy Together combo deleted.' };
  };

  const toggleBuyTogetherCombo: StoreContextType['toggleBuyTogetherCombo'] = (comboId) => {
    if (!isCatalogueTeamRole()) {
      return {
        success: false,
        message: 'Only Catalogue Manager and Catalogue Staff can toggle Buy Together combos.',
      };
    }
    setBuyTogetherCombos((prev) =>
      prev.map((c) => (c.id === comboId ? { ...c, isActive: !c.isActive } : c))
    );
    return { success: true, message: 'Buy Together combo status updated.' };
  };

  const createCatalogueStaffAccount: StoreContextType['createCatalogueStaffAccount'] = (payload) => {
    const canManageStaff =
      currentRole === 'catalogue_manager' ||
      currentRole === 'category_manager' ||
      currentRole === 'super_admin';
    if (!canManageStaff) {
      return {
        success: false,
        message: 'Only Catalogue Manager or Super Admin can create Catalogue Staff accounts.',
      };
    }
    const cleanName = payload.name.trim();
    const cleanEmail = payload.email.trim().toLowerCase();
    const cleanPhone = payload.phone.trim();
    const cleanPass = payload.password.trim();
    if (!cleanName || !cleanEmail || !cleanPhone || !cleanPass) {
      return { success: false, message: 'Please fill name, phone, email, and password.' };
    }
    const dup = findPlatformDuplicateIdentity({
      phones: [{ value: cleanPhone, label: 'mobile number' }],
      emails: [{ value: cleanEmail, label: 'email ID' }],
    });
    if (dup.duplicate) {
      return {
        success: false,
        message: dup.message || 'This email or mobile number is already registered.',
      };
    }

    const newStaff: UserAccount = {
      id: `acc_cat_staff_${Date.now()}`,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      password: cleanPass,
      role: 'catalogue_staff',
      createdAt: new Date().toISOString(),
      isActive: true,
      accountStatus: 'active',
      createdBy: currentUser.name || 'Catalogue Manager',
    };

    setAccounts((prev) => [newStaff, ...prev]);
    return {
      success: true,
      message: `Catalogue Staff "${cleanName}" created! They can log in via Operational Login (${cleanEmail}).`,
      account: newStaff,
    };
  };

  const toggleCatalogueStaffAccount: StoreContextType['toggleCatalogueStaffAccount'] = (id) => {
    const existing = accounts.find((a) => a.id === id && a.role === 'catalogue_staff');
    if (!existing) return { success: false, message: 'Catalogue Staff account not found.' };
    setAccounts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, isActive: !a.isActive } : a))
    );
    return {
      success: true,
      message: `${existing.name} ${existing.isActive ? 'disabled' : 'activated'}.`,
    };
  };

  const deleteCatalogueStaffAccount: StoreContextType['deleteCatalogueStaffAccount'] = (id) => {
    const existing = accounts.find((a) => a.id === id && a.role === 'catalogue_staff');
    if (!existing) return { success: false, message: 'Catalogue Staff account not found.' };
    setAccounts((prev) => prev.filter((a) => a.id !== id));
    return { success: true, message: `Catalogue Staff "${existing.name}" deleted.` };
  };

  return (
    <StoreContext.Provider
      value={{
        products,
        categories,
        cart,
        orders: scopedOrders,
        authorizedOrders: scopedOrders,
        activeCustomerOrders,
        pastCustomerOrders,
        canAccessOrder,
        lookupOrderByIdSecure,
        postLoginRedirectTarget,
        setPostLoginRedirectTarget,
        orderSecurityNotice,
        setOrderSecurityNotice,
        stockMovements,
        campaigns,
        coupons,
        settings,
        currentUser,
        currentRole,
        setCurrentRole,
        wishlist,

        // Authentication & Staff Credentials
        accounts,
        isAuthenticated,
        loginUser,
        verifyAdminOtpAndLogin,
        loginCustomerByVerifiedPhone,
        loginOperationalByVerifiedPhone,
        completeOperationalServerLogin,
        registerCustomer,
        initiateCustomerSignupOtp,
        resendCustomerSignupOtp,
        verifyCustomerSignupOtp,
        createStoreStaffAccount,
        approveStaffAccountByAdmin,
        rejectStaffAccountByAdmin,
        updateStoreStaffAccount,
        deleteStoreStaffAccount,
        toggleMarketingStaffAccess,
        updateMarketingStaffPermissions,
        applyAccountSanction,
        liftAccountSanction,
        logoutUser,

        // Multi-Outlet & Marketplace
        outlets,
        activeOutletId,
        setActiveOutletId,
        activeOutlet,
        customerLocation,
        setCustomerLocation,
        locationServiceability,
        savedLocations,
        saveFavoriteLocation,
        removeFavoriteLocation,
        createOutlet,
        updateOutlet,
        deleteOutlet,
        toggleOutletStatus,
        closeAllStoreOrdersAndPayments,
        updateOutletOrderAcceptanceConfig,
        updateOutletMinHomeDeliveryOrderValue,

        ownershipModels,
        updateOwnershipModel,

        businessCategories,
        createBusinessCategory,
        updateCategoryApprovalStatus,
        addCategory,
        updateCategory,
        deleteCategory,
        addSubCategory,
        updateSubCategory,
        deleteSubCategory,
        fullScreenCategory,
        setFullScreenCategory,

        participants,
        payoutItems,
        financialLedger,
        createPayoutItem,
        updatePayoutStatus,
        addLedgerEntry,
        storeChargeSettings,
        updateStoreChargeSettings,
        storePayoutRequests,
        raiseStorePayoutRequest,
        releaseStorePayoutRequest,
        rejectStorePayoutRequest,
        runWeeklyStorePayoutBatch,
        transactionRetentionStats,
        runTransactionRetentionSweep,

        barcodeRecords,
        registerBarcodeRecord,
        verifyBarcodeLookup,

        stockTransfers,
        requestStockTransfer,
        processStockTransfer,

        franchiseAgreements,
        createAgreement,
        updateAgreement,

        searchQuery,
        setSearchQuery,
        selectedCategory,
        setSelectedCategory,
        selectedSubCategory,
        setSelectedSubCategory,
        selectedBrand,
        setSelectedBrand,
        sortBy,
        setSortBy,

        addToCart,
        removeFromCart,
        updateCartQuantity,
        clearCart,
        appliedCoupon,
        applyCoupon,
        removeCoupon,

        cartSubtotal,
        cartCouponDiscount,
        cartBulkDiscount,
        cartTotalDiscount,
        cartDeliveryFee,
        cartTaxAmount,
        cartGstCalculation,
        cartFinalTotal,
        isFreeDeliveryEligible,
        amountNeededForFreeDelivery,

        createOrder,
        updateOrderStatus,
        verifyOrderPayment,
        assignDeliveryStaff,
        assignOrReassignPacker,
        assignOrReassignRider,
        customerSegments,
        getCustomerSegment,
        updateCustomerSegment,
        completeDelivery,
        submitDeliveryCustomerFeedback,
        reportDeliveryFailure,
        requestOrderCancellation,
        requestOrderReturn,
        cancelOrderOrItems,

        addProduct,
        updateProduct,
        deleteProduct,
        adjustStock,
        submitProductForApproval,
        approveProduct,
        rejectProduct,
        mapSellerToExistingProduct,
        updateSellerListingPrice,
        findMatchingCatalogueProducts,

        addCampaign,
        toggleCampaignStatus,
        addCoupon,
        toggleCouponStatus,
        updateCoupon,
        deleteCoupon,

        // Referral Program Structure & Operations
        referralProgramConfig,
        updateReferralProgramConfig,
        referralRecords,
        awardReferralBonus,
        cancelReferralRecord,
        adjustCustomerWalletBalance,

        // JE Cash (Store Wallet)
        jeCashTransactions,
        refillJeCashBalance,
        deductJeCashBalance,

        // Promotional Landing Pages & Marketing Spaces
        promotionalPages,
        activePromotionalPage,
        setActivePromotionalPage,
        addPromotionalPage,
        updatePromotionalPage,
        deletePromotionalPage,
        togglePromotionalPageStatus,
        openPromotionalPageBySlug,

        // Chatbot AI & Knowledge Base Training
        chatbotAiSettings,
        updateChatbotAiSettings,
        addKnowledgeItem,
        updateKnowledgeItem,
        deleteKnowledgeItem,
        toggleKnowledgeItemStatus,
        resetKnowledgeBaseToDefaults,

        updateSettings,
        toggleWishlist,
        addSavedAddress,
        updateUserProfile,
        deleteSavedAddress,
        setDefaultAddress,
        redeemReferralCode,

        activeModal,
        setActiveModal: setActiveModalStable,
        isOperationalView,
        setIsOperationalView,
        isPartnerPortalOpen,
        setIsPartnerPortalOpen,
        authInitialMode,
        setAuthInitialMode,
        selectedProductForDetail,
        setSelectedProductForDetail,
        selectedOrderForModal,
        setSelectedOrderForModal: setSelectedOrderForModalSafe,
        qrModalData,
        openQrModal,
        closeQrModal,
        selectedPolicyType,
        openPolicyModal,
        checkPincodeServiceable,

        // MODULE 1, 2 & 3: Payments & WhatsApp Review
        activeUpiSession,
        setActiveUpiSession,
        createUpiCheckoutSession,
        attachUpiIntentToOrder,
        submitOrderUpiUtr,
        approveUpiPayment,
        rejectUpiPayment,
        updateUpiSettings,
        updatePaymentChargeSettings,
        paymentTransactions,
        verifyPaymentTransaction,
        initiateOrderRefund,
        whatsAppPaymentSubmissions,
        submitWhatsAppPayment,
        reviewWhatsAppPayment,

        // MODULE 4: Branding Settings
        brandingSettings,
        brandingHistory,
        updateBrandingSettings,
        rollbackBrandingSettings,

        // MODULE 5: Business Rules & Policies
        businessRules,
        updateBusinessRule,
        createBusinessRule,

        // MODULE 6: Document Centre
        platformDocuments,
        uploadDocument,
        updateDocumentStatus,

        // MODULE 7 & 8: Social Proof & Reviews
        productReviews,
        submitProductReview,
        moderateProductReview,
        voteReviewHelpful,
        replyToReview,
        getProductMetrics,

        // MODULE 9: User Trust Segmentation & Appeals
        trustProfiles,
        trustAppeals,
        updateTrustProfile,
        submitTrustAppeal,
        resolveTrustAppeal,

        // MODULE 10: Shop & Outlet Performance
        shopPerformances,

        // Delivery Pincode & Area Coverage (Any or Specific Store)
        deliveryZones,
        addDeliveryZone,
        updateDeliveryZone,
        deleteDeliveryZone,
        toggleDeliveryZoneStatus,
        getDeliveryZoneForPincode,
        getZoneForPincode: getDeliveryZoneForPincode,

        // Bulk Order Volume Discounts & Rules Engine
        bulkDiscountRules,
        addBulkDiscountRule,
        updateBulkDiscountRule,
        deleteBulkDiscountRule,
        toggleBulkDiscountRuleStatus,
        resetBulkDiscountRules,

        // 100% Configurable Homepage Sections (Brand, Sale, Category, Price, Combo, Offer, Activity, Like, Festive)
        homepageSettings,
        updateHomepageSettings,
        updateHomepageSection,
        reorderHomepageSection,
        resetHomepageSettings,
        productLikes,
        userLikedProducts,
        toggleProductLike,
        addComboToCart,
        activeBudgetFilter,
        setActiveBudgetFilter,
        activeActivityFilter,
        setActiveActivityFilter,

        // Automated Festival Homepage Campaigns
        festivalCampaigns,
        activeFestivalCampaign,
        previewFestivalCampaign,
        setPreviewFestivalCampaign,
        refreshFestivalCampaigns,

        // Multiple Payment Gateways
        paymentGateways,
        activePaymentGateways,
        paymentGatewayAuditLogs,
        togglePaymentGatewayStatus,
        updatePaymentGateway,
        resetPaymentGateways,

        // SOP & SLA Operational Metrics & Operations Matrix
        sopSlaConfig,
        outletCompliance,
        updateLifecycleSla,
        updateStressMetricThreshold,
        applySlaPreset,
        addOrUpdateCustomerTag,
        deleteCustomerTag,
        addOrUpdateSellerTag,
        deleteSellerTag,
        resetSopSlaToDefault,

        // Express Delivery, Shiprocket & In-House Rider Management
        deliveryPartners,
        ridersList,
        riderRemittances,
        carrierSettlements,
        assignOrderDelivery,
        syncShiprocketOrderStatus,
        recordCodCollection,
        submitRiderCashRemittance,
        approveRiderCashRemittance,
        rejectRiderCashRemittance,
        acknowledgeFinanceRemittancePopup,
        recordCarrierCodSettlement,
        updateDeliveryPartnerConfig,
        addInHouseRider,
        onboardNewRider,
        transferRiderStore,
        requestRiderStoreTransfer,
        approveRiderStoreTransfer,
        rejectRiderStoreTransfer,
        toggleRiderOnlineStatus,
        autoAssignOrdersToRiders,
        requestOrderRto,
        reviewOrderRto,

        // Rider Earning Structure, Slot Management & Payout Module
        riderEarningStructure,
        updateRiderEarningStructure,
        recalculateAllRidersEarningsFromStructure,
        updateIndividualRiderEarnings,
        riderSlots,
        createRiderSlot,
        updateRiderSlot,
        deleteRiderSlot,
        toggleRiderSlotEnrollment,
        riderPayouts,
        createRiderPayout,
        createBatchRiderPayouts,
        processRiderPayoutStatus,

        // Category-Specific Return, Refund, Replacement & Exchange Module
        categoryReturnPolicies,
        returnExchangeRequests,
        updateCategoryReturnPolicy,
        resetCategoryReturnPolicies,
        getCategoryReturnPolicy,
        submitReturnExchangeRequest,
        updateReturnRequestStatus,
        processReturnRefund,
        dispatchReturnReplacement,

        // Maha Sale Slots & Restructured Participation Module
        mahaSaleSlots,
        createMahaSaleSlot,
        updateMahaSaleSlot,
        deleteMahaSaleSlot,
        participateInMahaSaleSlot,

        // Promotion Types, Slots & Store Banners Architecture
        promotionTypes,
        createPromotionType,
        updatePromotionType,
        deletePromotionType,
        promotionSlots,
        createPromotionSlot,
        updatePromotionSlot,
        deletePromotionSlot,
        storeSlotProductBanners,
        addStoreSlotBanner,
        updateStoreSlotBanner,
        deleteStoreSlotBanner,

        // Maha Sale Campaigns, Store Participation & Live Flash Deals
        mahaSaleParticipations,
        requestMahaSaleParticipation,
        adminSuggestMahaSaleDiscount,
        adminApproveMahaSaleDirectly,
        adminRejectMahaSale,
        storeAcceptMahaSaleAndGoLive,
        storeDeclineAdminSuggestion,
        endMahaSaleEarly,
        checkAndExpireMahaSales,

        // JE Assured Badge 4-Pillar SOP Health & Store Promotion Landing Page Requests
        jeAssuredSopConfig,
        updateJeAssuredSopConfig,
        getProductJeAssuredHealth,
        requestJeAssuredReviewForProduct,
        adminReviewJeAssuredProduct,
        toggleProductJeAssuredLive,
        storePromotionRequests,
        submitStorePromotionRequest,
        reviewStorePromotionRequest,

        // Category-Based Product Listing Formats
        categoryFormats,
        getFormatForCategory,
        createCategoryFormat,
        updateCategoryFormat,
        deleteCategoryFormat,

        // COCO Store Warehouse Management System (WMS)
        wmsWarehouses,
        wmsAisles,
        wmsRacks,
        wmsBins,
        wmsStaff,
        wmsPackerRequests,
        wmsPicklists,
        wmsInboundShipments,
        wmsPutawayTasks,
        activeWmsWarehouseId,
        setActiveWmsWarehouseId,
        routeOrderToWms,
        assignPicklist,
        scanVerifyPicklistItem,
        updatePicklistItemQuantity,
        skipPicklistItem,
        markPicklistPacked,
        suggestPutawayBin,
        confirmPutaway,
        receiveInboundItem,
        assignPutawayTask,
        assignInboundShipment,
        assignSupplyChainPoOperator,
        requestPackerCreation,
        createMotherHubPacker,
        approvePackerRequest,
        rejectPackerRequest,
        updatePackerPermissions,
        updateStaffShiftStatus,
        adjustBinStock,
        addSkuToBinDuringAudit,
        moveSkuBetweenBins,
        markSkuAsDeq,
        packerLoginOtps,
        generatePackerLoginOtp,
        verifyPackerLoginOtp,
        wmsHierarchyRequests,
        wmsTransactionLogs,
        requestWarehouseHierarchyChange,
        toggleWarehouseBinStatus,
        bulkImportWarehouseBins,
        reviewWarehouseHierarchyRequest,
        addWmsTransactionLogEntry,
        restoreWmsAndStoreToDefault,

        // WMS & Order Fulfillment Automation Engine
        pendingOrderConfirmation,
        setPendingOrderConfirmation,
        confirmOrderPayment,
        confirmOrderAcceptance,
        pendingExpressShipmentOrder,
        setPendingExpressShipmentOrder,
        pendingDispatchOrder,
        setPendingDispatchOrder,
        requestDeliveryApprovalWithoutOtp,
        approveDeliveryWithoutOtp,
        rejectDeliveryWithoutOtp,
        createExpressShipmentAndAWB,

        // High Order Volume Surge Protection (Storefront Throttling)
        pendingPackCount,
        isSurgeThrottleActive,
        surgeRemainingSeconds,
        triggerManualSurgePause,
        resumeSurgeOrders,
        onDutyPackers,
        onDutyRiders,

        // Mother Hub & B2B Supply Chain Suite
        motherHubs,
        b2bDealers,
        supplyChainPOs,
        supplyChainSettlements,
        createSupplyChainPO,
        updateSupplyChainPO,
        acceptSupplyChainPO,
        packSupplyChainPO,
        dispatchSupplyChainPO,
        receiveSupplyChainPO,
        settleSupplyChainPO,
        cancelSupplyChainPO,
        createMotherHub,
        updateMotherHub,
        deleteMotherHub,
        bulkDeleteMotherHubs,
        createB2BDealer,
        updateB2BDealer,
        deleteB2BDealer,
        bulkDeleteB2BDealers,
        motherHubPallets,
        createMotherHubPallet,
        updateMotherHubPallet,
        deleteMotherHubPallet,
        bulkDeleteMotherHubPallets,
        bulkUpdateMotherHubPalletsStatus,
        bulkAcceptSupplyChainPOs,
        bulkDispatchSupplyChainPOs,
        bulkSettleSupplyChainPOs,
        bulkCancelSupplyChainPOs,
        createHubOrDealerStaffAccount,
        motherHubTots,
        motherHubPicklists,
        createMotherHubTot,
        deleteMotherHubTot,
        createMotherHubPicklistFromPO,
        assignMotherHubPicklistToPacker,
        startMotherHubTotPicking,
        scanPickMotherHubTotSku,
        markMotherHubTotPacked,
        dispatchMotherHubTotToStore,
        startStoreReceivingByTot,
        completeStoreReceivingByTot,
        startStorePutawayByTot,
        submitStoreTotSkuPutaway,
        completeStoreTotPutaway,
        pickupCounters,
        createPickupCounter,
        updatePickupCounter,
        deletePickupCounter,
        verifyCounterPickupCode8Digit,
        completeCustomerCounterPickup,
        dispatchOrderToRiderAtCounter,
        verifyRiderPacketLast4AndStartDelivery,
        updateRiderOrderStep,
        customerChatSessions,
        escalateChatToExecutive,
        sendCustomerChatMessage,
        acceptCustomerChatAsExecutive,
        sendExecutiveChatReply,
        resolveCustomerChatSession,
        markSessionWhatsappFollowupSent,
        storeNotifications,
        latestNotificationToast,
        pushStoreNotification,
        markNotificationRead,
        markAllNotificationsRead,
        clearStoreNotifications,
        dismissLatestNotificationToast,
        abandonedCartTracker,
        markCustomerRespondedToBot,
        triggerAbandonedCartBotNudgeNow,
        triggerAbandonedCartEscalationNow,
        fbaInboundRequests,
        createFbaInboundRequest,
        assignFbaRequestToPacker,
        scanReceiveFbaSku,
        finishFbaReceivingAndGenerateAutoGrn,
        assignFbaGrnPutawayToPacker,
        completeFbaGrnPalletPutaway,
        storeDiscountGuardrails,
        storeCatalogueCostOverrides,
        updateStoreDiscountGuardrail,
        updateSkuCostAndGuardrail,
        autoClampStoreCatalogueToSafeMargin,
        activeStoreMode,
        setActiveStoreMode,
        pickupStoreQrOutletId,
        setPickupStoreQrOutletId,
        findCustomerByPhone,
        loginOrRegisterPickupCustomer,
        posStaffMembers,
        addPosStaffMember,
        updatePosStaffRole,
        removePosStaffMember,
        quickListPosProduct,
        serviceCategories,
        addServiceCategory,
        updateServiceCategory,
        deleteServiceCategory,
        addServiceSubCategory,
        updateServiceSubCategory,
        deleteServiceSubCategory,
        bulkUpsertServiceCategories,
        updateServiceCategoryCommission,
        serviceListings,
        serviceRequests,
        addServiceListing,
        updateServiceListing,
        deleteServiceListing,
        toggleServiceListingActive,
        submitServiceRequest,
        acceptServiceRequest,
        rejectServiceRequest,
        assignServiceManToRequest,
        createServiceQuotation,
        acceptServiceQuotation,
        generateServiceInvoice,
        markServiceRequestCompleted,
        submitCustomerServicePayment,
        collectPaymentAndCloseServiceRequest,
        reopenServiceRequestUnderWarranty,
        providerReopenServiceTicket,
        providerCloseServiceTicket,
        createServiceManStaff,
        updateServiceManStaff,
        deleteServiceManStaff,
        smartSuggestionRules,
        buyTogetherCombos,
        createBundleProduct,
        updateBundleProduct,
        deleteBundleProduct,
        saveSmartSuggestionRule,
        deleteSmartSuggestionRule,
        toggleSmartSuggestionRule,
        saveBuyTogetherCombo,
        deleteBuyTogetherCombo,
        toggleBuyTogetherCombo,
        createCatalogueStaffAccount,
        toggleCatalogueStaffAccount,
        deleteCatalogueStaffAccount,
        fraudIncidentLogs,
        clearFraudIncidentLogs,
        rbacRoles,
        rbacAuditLogs,
        currentRbacSubject,
        securityHealthReport,
        checkPermission,
        logRbacAudit,
        createRbacRole,
        updateRbacRole,
        duplicateRbacRole,
        toggleRbacRoleActive,
        updateUserRbacAssignment,
        grantTemporaryPermission,
        revokeTemporaryPermission,
        sessionRevocationNotice,
        dismissSessionRevocationNotice,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
}
