export * from './multiOutlet';
export * from './marketplacePayments';
export * from './homepageLayout';
export * from './festivalCampaign';
export * from './paymentGateways';
export * from './pos';
export * from './sopSla';
export * from './shiprocket';
export * from './returnRefund';
export * from './wms';
export * from './serviceStore';
export * from './smartBundle';
export * from './rbac';
export * from './influencerAffiliate';
export * from './internalRegistration';

export type Role = 
  | 'customer'
  | 'store_manager'
  | 'super_admin'
  | 'delivery_staff'
  | 'outlet_owner'
  | 'franchise_manager'
  | 'vendor'
  | 'supplier'
  | 'finance_manager'
  | 'finance_admin'
  | 'finance_staff'
  | 'dispatch_manager'
  | 'dispatch_staff'
  | 'category_manager'
  | 'catalogue_manager'
  | 'catalogue_staff'
  | 'inventory_manager'
  | 'mother_hub_admin'
  | 'mother_hub_user'
  | 'b2b_dealer_admin'
  | 'b2b_dealer_user'
  | 'marketing_manager'
  | 'marketing_staff'
  | 'pos_user'
  | 'service_provider'
  | 'service_man'
  | 'hr_manager'
  | 'crm_manager'
  | 'crm_agent'
  | 'crm_viewer'
  | 'influencer_manager'
  | 'influencer';

export interface MarketingPortalPermissions {
  mahaSaleSlotsAndDeals: boolean;
  saleAndFestiveCampaigns: boolean;
  promotionSaleAndJeAssured: boolean;
  homepageBuilder: boolean;
  seoAndMarketing: boolean;
  brandingAndTheme: boolean;
  cashbackAndCoupons: boolean;
  bulkDiscounts: boolean;
  chatbotAndExecutiveChat?: boolean;
}

export type CustomerExecutiveChatTopic =
  | 'refund'
  | 'replacement'
  | 'product_inquiry'
  | 'abandoned_cart'
  | 'general';

export interface CustomerExecutiveChatMessage {
  id: string;
  sender: 'customer' | 'bot' | 'executive' | 'system';
  senderName: string;
  text: string;
  timestamp: string;
}

export interface AbandonedCartSnapshotItem {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
}

export interface CustomerExecutiveChatSession {
  id: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerWhatsappNumber?: string;
  isMobileOnWhatsapp?: boolean;
  customerEmail?: string;
  topic: CustomerExecutiveChatTopic;
  status: 'waiting_for_executive' | 'executive_connected' | 'resolved';
  assignedExecutiveId?: string;
  assignedExecutiveName?: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  abandonedCartItems?: AbandonedCartSnapshotItem[];
  abandonedCartTotal?: number;
  cartAbandonedAt?: string;
  botNudgeSentAt?: string;
  escalatedReason?: 'cart_no_response_5m' | 'manual_customer' | 'keyword_match';
  premadeWhatsappMessage?: string;
  whatsappFollowupSentAt?: string;
  messages: CustomerExecutiveChatMessage[];
}

export type StoreNotificationType =
  | 'new_product'
  | 'price_drop'
  | 'sale_start'
  | 'new_category'
  | 'abandoned_cart';

export interface StoreNotification {
  id: string;
  type: StoreNotificationType;
  title: string;
  message: string;
  createdAt: string;
  isRead: boolean;
  productId?: string;
  categoryId?: string;
  oldPrice?: number;
  newPrice?: number;
  actionLabel?: string;
}

export interface AbandonedCartTrackerState {
  cartUpdatedAt: string | null;
  botReminderSentAt: string | null;
  customerRespondedAfterBot: boolean;
  escalatedToExecutiveAt: string | null;
  escalatedSessionId: string | null;
}

export type CustomerSegment = 'A' | 'B' | 'C' | 'D';

export interface CustomerSegmentRule {
  segment: CustomerSegment;
  name: string;
  badgeLabel: string;
  badgeClass: string;
  bgLightClass: string;
  borderClass: string;
  textColorClass: string;
  summary: string;
  codAllowed: boolean;
  partialCodAllowed: boolean;
  fullPrepaidAllowed: boolean;
  requiresAdvanceDeposit: boolean;
  description: string;
}

export const CUSTOMER_SEGMENT_CONFIGS: Record<CustomerSegment, CustomerSegmentRule> = {
  A: {
    segment: 'A',
    name: 'Segment A — Good / Highly Trusted',
    badgeLabel: 'Segment A (Good)',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    bgLightClass: 'bg-emerald-50',
    borderClass: 'border-emerald-200',
    textColorClass: 'text-emerald-700',
    summary: 'High trust, zero RTO, verified buyer',
    codAllowed: true,
    partialCodAllowed: true,
    fullPrepaidAllowed: true,
    requiresAdvanceDeposit: false,
    description: 'Clean delivery history, 100% verified. All payment methods including 100% COD and Partial COD are fully unlocked.',
  },
  B: {
    segment: 'B',
    name: 'Segment B — Regular / Standard',
    badgeLabel: 'Segment B (Standard)',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-300',
    bgLightClass: 'bg-blue-50',
    borderClass: 'border-blue-200',
    textColorClass: 'text-blue-700',
    summary: 'Standard account with good delivery record',
    codAllowed: true,
    partialCodAllowed: true,
    fullPrepaidAllowed: true,
    requiresAdvanceDeposit: false,
    description: 'Standard ordering account. 100% COD and Partial COD are allowed.',
  },
  C: {
    segment: 'C',
    name: 'Segment C — Caution / Moderate Risk',
    badgeLabel: 'Segment C (Caution)',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    bgLightClass: 'bg-amber-50',
    borderClass: 'border-amber-200',
    textColorClass: 'text-amber-700',
    summary: 'Cautionary standing, moderate RTO risk',
    codAllowed: true,
    partialCodAllowed: true,
    fullPrepaidAllowed: true,
    requiresAdvanceDeposit: false,
    description: 'Moderate risk customer. Partial COD is recommended to guarantee delivery commitment.',
  },
  D: {
    segment: 'D',
    name: 'Segment D — Fraud / High Risk (COD Blocked)',
    badgeLabel: 'Segment D (Fraud - COD Blocked)',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    bgLightClass: 'bg-rose-50',
    borderClass: 'border-rose-200',
    textColorClass: 'text-rose-700',
    summary: 'Full COD blocked due to fraud or frequent doorstep refusal',
    codAllowed: false,
    partialCodAllowed: true,
    fullPrepaidAllowed: true,
    requiresAdvanceDeposit: true,
    description: '100% Cash on Delivery is strictly blocked due to fraud or prior door rejection. Customer is permitted to order ONLY via Partial COD (with advance deposit) or Full Prepaid.',
  },
};

export interface UserProfile {
  id: string;
  name: string;
  phone: string;
  isMobileOnWhatsapp?: boolean;
  whatsappNumber?: string;
  email: string;
  role: Role;
  employeeCode?: string;
  storeId?: string;
  posCounterCode?: string;
  referralCode: string;
  savedAddresses: Address[];
  rewardBalance: number;
  jeCashBalance?: number; // JE Cash store balance
  customerSegment?: CustomerSegment;
  additionalRoles?: string[];
  department?: import('./rbac').RbacDepartment | string;
  allowedDepartments?: import('./rbac').RbacDepartment[];
  allowedOutletIds?: string[];
  allowedWarehouseIds?: string[];
  temporaryGrants?: import('./rbac').RbacTemporaryGrant[];
  linkedRiderId?: string;
  avatarUrl?: string;
  alternatePhone?: string;
  dateOfBirth?: string;
  residentialAddress?: string;
  state?: string;
  district?: string;
  city?: string;
  pincode?: string;
  isPhoneVerified?: boolean;
  phoneVerifiedAt?: string;
  isEmailVerified?: boolean;
  emailVerifiedAt?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bloodGroup?: string;
  bio?: string;
}

export interface JeCashTransaction {
  id: string;
  type: 'credit' | 'debit';
  amount: number;
  balanceAfter: number;
  description: string;
  category: 'refill' | 'order_payment' | 'order_refund' | 'referral_bonus' | 'cashback';
  timestamp: string;
  orderId?: string;
  referenceId?: string;
  paymentMethodUsed?: string; // e.g. "UPI (GPay / PhonePe)", "Credit/Debit Card", "Netbanking"
}

export type AccountStatus = 'active' | 'suspended' | 'terminated' | 'on_hold' | 're_verification';

export type AccountSanctionDuration =
  | '24_hours'
  | '48_hours'
  | '7_days'
  | '14_days'
  | '30_days'
  | 'custom'
  | 'permanent';

export interface AccountSanction {
  id: string;
  status: AccountStatus;
  reason: string;
  appliedAt: string;
  appliedBy: string;
  duration: AccountSanctionDuration;
  expiresAt?: string; // ISO date string for specific duration
  reVerificationRequirements?: string[];
  notes?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolutionNote?: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  isMobileOnWhatsapp?: boolean;
  whatsappNumber?: string;
  password?: string;
  role: Role;
  employeeCode?: string;
  outletId?: string;
  outletName?: string;
  posCounterCode?: string;
  referralCode?: string;
  rewardBalance?: number;
  createdAt: string;
  lastLoginAt?: string;
  isActive: boolean;
  accountStatus?: AccountStatus;
  sanction?: AccountSanction;
  sanctionHistory?: AccountSanction[];
  createdBy?: string;
  twoFactorEnabled?: boolean;
  twoFactorSecret?: string;
  customerSegment?: CustomerSegment;
  motherHubId?: string;
  motherHubName?: string;
  b2bDealerId?: string;
  b2bDealerName?: string;
  marketingPermissions?: MarketingPortalPermissions;
  staffDesignation?: 'growth_operator' | 'customer_executive' | 'campaign_manager';
  serviceProviderId?: string;
  serviceProviderName?: string;
  specialization?: string;
  state?: string;
  district?: string;
  city?: string;
  pincode?: string;
  isPhoneVerified?: boolean;
  phoneVerifiedAt?: string;
  isEmailVerified?: boolean;
  emailVerifiedAt?: string;
  /** Mandatory Super Admin approval gate for all staff & manager accounts */
  adminApprovalStatus?: 'approved' | 'pending_admin_approval' | 'rejected';
  approvedByAdminName?: string;
  approvedByAdminAt?: string;
  rejectedByAdminReason?: string;
  requestedByName?: string;
  department?: 'dispatch' | 'finance' | 'store' | 'catalogue' | 'marketing' | 'warehouse' | 'service' | 'hr' | 'executive' | 'vendor' | 'delivery';
  additionalRoles?: string[];
  allowedDepartments?: import('./rbac').RbacDepartment[];
  allowedOutletIds?: string[];
  allowedWarehouseIds?: string[];
  temporaryGrants?: import('./rbac').RbacTemporaryGrant[];
  linkedRiderId?: string;
  avatarUrl?: string;
  alternatePhone?: string;
  dateOfBirth?: string;
  residentialAddress?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bloodGroup?: string;
  bio?: string;
}

export interface DeliveryPincodeZone {
  id: string;
  pincode: string;
  areaName: string;
  city: string;
  state: string;
  outletId: string; // 'all' for Any Store / Global, or specific outlet ID
  outletName?: string;
  deliveryFee?: number;
  freeDeliveryThreshold?: number;
  estimatedHours: number;
  cutoffTime?: string;
  isActive: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface Address {
  id: string;
  fullName: string;
  phone: string;
  addressLine: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  landmark?: string;
  isDefault?: boolean;
  coordinates?: { lat: number; lng: number };
  tag?: 'Home' | 'Work' | 'Other';
}

export type ProductCategory = 
  | 'smartphones'
  | 'audio'
  | 'chargers_cables'
  | 'smartwatches'
  | 'tvs_accessories'
  | 'computer_accessories'
  | 'home_electronics'
  | 'small_appliances'
  | 'clothing'
  | 'cosmetics'
  | 'mens_apparel'
  | 'womens_apparel'
  | 'kids_apparel'
  | 'printers_office'
  | 'other'
  | (string & {});

export interface CategoryCommissionStructure {
  type: 'percentage' | 'fixed' | 'hybrid';
  commissionPercent: number;
  fixedFee: number;
  gstRate: number;
}

export interface SubCategoryItem {
  id: string;
  name: string;
  slug?: string;
  parentCategoryId: ProductCategory;
  parentId?: string | null;
  description?: string;
  imageUrl?: string;
  iconName?: string;
  commissionPercent?: number;
  itemCount?: number;
  isActive?: boolean;
  sortOrder?: number;
  subCategories?: SubCategoryItem[];
}

export interface CategoryItem {
  id: ProductCategory;
  name: string;
  slug?: string;
  parentId?: string | null;
  iconName: string;
  imageUrl?: string;
  description: string;
  itemCount?: number;
  isActive?: boolean;
  sortOrder?: number;
  commissionStructure?: CategoryCommissionStructure;
  subCategories?: SubCategoryItem[];
}

export interface ColorVariantOption {
  name: string;
  hex: string;
  image?: string;
  priceDiff?: number;
}

export interface SizeVariantOption {
  size: string; // e.g. "128GB", "256GB", "55 Inch", "65W GaN"
  priceDiff?: number;
  sku?: string;
  stock?: number;
}

export interface ModuleVariantOption {
  moduleName: string; // e.g. "WiFi 6E + BT 5.3 Module", "Base Edition", "Turbo Edition"
  moduleCode?: string;
  priceDiff?: number;
  description?: string;
}

export interface ProductDimensions {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  deadWeightKg: number;
  volumetricWeightKg: number;
  billableWeightKg: number;
  packageType?: 'flyer_pouch' | 'small_box' | 'medium_carton' | 'large_crate' | 'wooden_case';
  packageLengthCm?: number;
  packageWidthCm?: number;
  packageHeightCm?: number;
}

export interface ProductVariant {
  id: string;
  name: string;
  options: string[];
  priceDiff: number;
  type?: 'color' | 'size' | 'module' | 'general';
  colorOptions?: ColorVariantOption[];
  sizeOptions?: SizeVariantOption[];
  moduleOptions?: ModuleVariantOption[];
}

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  eanNumbers?: string[];
  name: string;
  brand: string;
  modelNumber?: string;
  moduleName?: string;
  partNumber?: string;
  manufacturerName?: string;
  packerName?: string;
  importerName?: string;
  countryOfOrigin?: string;
  netQuantity?: string;
  warrantyInfo?: string;
  isWarrantyApplicable?: boolean;
  warrantyTimeFrame?: string;
  warrantyProvidedBy?: 'brand' | 'seller' | 'store' | 'third_party';
  warrantyProviderName?: string;
  warrantyClaimType?: 'home_service' | 'visit_service_center';
  serviceCenterAddress?: string;
  serviceCenterContact?: string;
  isReturnable?: boolean;
  openBoxDeliveryEnabled?: boolean;
  categoryFormatId?: string;
  categoryFormatValues?: Record<string, string>;
  categoryId: ProductCategory;
  subCategoryId?: string;
  subCategoryName?: string;
  images: string[];
  imageAltTexts?: string[];
  imageLicenseSource?: 'owned' | 'brand_authorized' | 'licensed_stock' | 'unverified';
  imageSourceCredit?: string;
  mainVideoUrl?: string; // Autoplay looping front/main video (Catalogue Manager upload for JE Verified products)
  useVideoAsBanner?: boolean; // Feature product's main video as a clickable homepage banner
  reelVideoUrl?: string; // Optional silent autoplay boomerang (forward/reverse) product reel shown after uploaded images
  description: string;
  shortDescription?: string;
  specifications: Record<string, string>;
  boxContents?: string[];
  mrp: number;
  regularPrice: number;
  dealPrice?: number;
  dealEndsAt?: string;
  purchaseCost: number; // strictly internal
  landedCost?: number; // Purchase Price + Inward Logistics/Freight/Packaging/Handling
  minDiscountPct?: number; // Store/Master minimum discount % off MRP
  maxDiscountPct?: number; // Store/Master maximum discount % off MRP for safe margin
  minSafeMarginPct?: number; // Target minimum safe profit margin % over Landed Price
  gstRate: number; // e.g. 18, 12, 28
  hsnCode?: string; // HSN Code e.g. "8517", "8518", "8504"
  isTaxInclusive: boolean;
  stock: {
    onHand: number;
    reserved: number;
    minStockLevel: number;
  };
  warrantyMonths: number;
  returnEligibleDays: number;
  variants?: ProductVariant[];
  weightKg: number;
  dimensions: string;
  // Structured physical dimensions & volumetric weight
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  deadWeightKg?: number;
  volumetricWeightKg?: number;
  billableWeightKg?: number;
  packageDimensions?: {
    lengthCm: number;
    widthCm: number;
    heightCm: number;
    packageType?: string;
  };
  colorVariants?: ColorVariantOption[];
  sizeVariants?: SizeVariantOption[];
  moduleVariants?: ModuleVariantOption[];
  isFeatured?: boolean;
  isTrending?: boolean;
  isBestSeller?: boolean;
  isNewArrival?: boolean;
  isFestiveDeal?: boolean;
  // Maha Sale Participation Fields
  isMahaSaleActive?: boolean;
  mahaSaleEndTime?: string;
  mahaSaleDiscountPct?: number;
  mahaSaleParticipationId?: string;
  mahaSaleSlotId?: string;
  mahaSaleDiscountType?: 'percentage' | 'fixed_value';
  mahaSaleDiscountValue?: number;
  // JE Assured Badge & 4-Pillar SOP Health Fields
  isJeAssured?: boolean;
  jeAssuredHealth?: import('./mahaSale').JeAssuredHealthMetrics;
  badge?: string;
  status: 'published' | 'draft';
  rating: number;
  reviewsCount: number;
  seoTitle?: string;
  seoDescription?: string;
  approvalStatus?: 'approved' | 'pending' | 'rejected';
  approvalFeedback?: string;
  submittedBy?: {
    userId: string;
    userName: string;
    role: string;
    storeName?: string;
    submittedAt: string;
    actionType?: 'created' | 'edited';
  };
  isFbaFulfilled?: boolean;
  sellerListings?: SellerListing[];
  // Catalogue Manager SKU Bundle / Qty Pack & Store-Specific Relisting fields
  isBundle?: boolean;
  bundleType?: 'qty_pack' | 'multi_product';
  bundleItems?: import('./smartBundle').ProductBundleComponent[];
  targetOutletId?: string;
  targetOutletName?: string;
  relistedFromSku?: string;
  // POS Quick-Listing, Storefront Visibility & Loose / Weight-Based Selling
  listedViaPos?: boolean;
  showOnStorefront?: boolean;
  isLooseItem?: boolean;
  saleUnit?: ProductSaleUnit;
  pricePerUnit?: number;
  tareWeightGrams?: number;
}

export type ProductSaleUnit = 'pcs' | 'kg' | 'g' | 'ltr' | 'ml' | 'pack';

export interface SellerListing {
  id: string;
  sellerId: string;
  sellerName: string;
  outletId?: string;
  outletName?: string;
  sellingPrice: number;
  mrp: number;
  purchaseCost?: number;
  landedCost?: number;
  salePrice?: number;
  minDiscountPct?: number;
  maxDiscountPct?: number;
  minSafeMarginPct?: number;
  stock: number;
  isAvailable: boolean;
  deliveryPromiseHours: number;
  isFeaturedSeller?: boolean;
  lastUpdated: string;
}

export type StockMovementType = 
  | 'received'
  | 'sold'
  | 'reserved'
  | 'reservation_released'
  | 'returned'
  | 'damaged'
  | 'adjustment';

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  type: StockMovementType;
  quantity: number;
  previousStock: number;
  newStock: number;
  referenceId?: string;
  note?: string;
  timestamp: string;
  staffName: string;
  outletId?: string;
  outletName?: string;
}

export interface CartItem {
  productId: string;
  quantity: number;
  selectedVariant?: string;
  product: Product;
}

export type OrderStatus =
  | 'pending'
  | 'awaiting_whatsapp_confirmation'
  | 'payment_verifying'
  | 'in_progress'
  | 'confirmed'
  | 'payment_pending'
  | 'paid'
  | 'processing'
  | 'packed'
  | 'ready_for_pickup'
  | 'assigned_to_delivery'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancellation_requested'
  | 'partially_cancelled'
  | 'cancelled'
  | 'return_requested'
  | 'returned'
  | 'refund_pending'
  | 'refunded'
  | 'delivery_failed';

export type RiderFlowStep =
  | 'assigned'
  | 'pickup_counter'
  | 'mark_dispatched'
  | 'arrived_customer'
  | 'cod_collected'
  | 'product_pod'
  | 'final_action';

export type PaymentMethod =
  | 'je_cash'
  | 'cod'
  | 'upi_qr'
  | 'online_razorpay'
  | 'razorpay'
  | 'phonepe'
  | 'paytm'
  | 'cashfree'
  | 'stripe'
  | 'store_pickup_pay'
  | string;
export type PaymentStatus = 'pending' | 'verifying' | 'verified_paid' | 'paid' | 'failed' | 'refunded';
export type DeliveryType = 'delivery' | 'store_pickup';

export type ItemCancellationReason =
  | 'short_stock'
  | 'damaged'
  | 'expired'
  | 'customer_request'
  | 'pricing_discrepancy'
  | 'other';

export type ItemCancellationDisposition =
  | 'scrap_damaged'
  | 'write_off_expired'
  | 'stock_discrepancy'
  | 'restocked';

export interface CancelItemRequest {
  productId: string;
  cancelQuantity: number;
  reason: ItemCancellationReason;
  disposition: ItemCancellationDisposition;
  note?: string;
}

export interface OrderCancellationDetails {
  type: 'full' | 'partial';
  cancelledAt: string;
  cancelledBy: string;
  primaryReason: ItemCancellationReason;
  generalNotes?: string;
  itemsCancelledCount: number;
  totalRefundAmount: number;
  refundStatus: 'none' | 'pending' | 'processed' | 'cod_adjusted';
  refundMethod?: string;
  refundReference?: string;
}

export interface OrderItem {
  productId: string;
  productName: string;
  sku: string;
  brand: string;
  image: string;
  variant?: string;
  quantity: number;
  cancelledQuantity?: number;
  activeQuantity?: number;
  cancellationReason?: ItemCancellationReason;
  cancellationNote?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  disposition?: ItemCancellationDisposition;
  mrp: number;
  unitPrice: number;
  purchaseCost: number;
  gstRate: number;
  hsnCode?: string;
  taxableValue?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  total: number;
  isPromoOrSalePrice?: boolean;
  fulfilledByOutletId?: string;
  fulfilledByOutletName?: string;
  isFbaFulfilled?: boolean;
  imeiNumber?: string;
  serialNumber?: string;
  isAddedAfterOrder?: boolean;
  addedAfterOrderAt?: string;
  swappedFromProductId?: string;
  swappedFromProductName?: string;
  swapRequestId?: string;
}

export type OrderSwapReason = 'short_qty' | 'damaged';

export type OrderSwapStatus =
  | 'pending_customer'
  | 'accepted'
  | 'rejected_refunded'
  | 'cancelled_by_store';

export interface OrderItemSwapRequest {
  id: string;
  orderId: string;
  picklistId?: string;
  originalProductId: string;
  originalProductName: string;
  originalSku: string;
  originalImage?: string;
  originalUnitPrice: number;
  affectedQuantity: number;
  reason: OrderSwapReason;
  storeNote?: string;
  suggestedProductId?: string;
  suggestedProductName?: string;
  suggestedSku?: string;
  suggestedImage?: string;
  suggestedUnitPrice?: number;
  chosenProductId?: string;
  chosenProductName?: string;
  chosenSku?: string;
  chosenImage?: string;
  chosenUnitPrice?: number;
  priceDifference?: number;
  refundAmount?: number;
  refundStatus?: 'none' | 'pending' | 'processed' | 'cod_adjusted';
  refundReference?: string;
  status: OrderSwapStatus;
  requestedBy: string;
  requestedAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  customerNote?: string;
}

export interface ItemPickupAssignment {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  outletId: string;
  outletName: string;
  outletAddress: string;
  outletCity: string;
  outletPincode: string;
  outletPhone: string;
  operatingHours?: string;
  outletHours?: string;
  ownershipModel?: string;
}

export interface OrderStatusHistoryItem {
  status: OrderStatus;
  timestamp: string;
  note?: string;
  updatedBy: string;
}

export interface OrderHsnSummaryItem {
  hsnCode: string;
  description: string;
  taxableValue: number;
  gstRate: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  totalTax: number;
}

export interface HsnMasterRecord {
  hsnCode: string;
  description: string;
  category: ProductCategory | 'shipping' | 'general';
  gstRate: number; // 0, 5, 12, 18, 28
  cessRate?: number;
  isService?: boolean;
}

export interface CustomerDeliveryFeedback {
  rating: number; // 1 to 5
  tags: string[];
  comment?: string;
  submittedAt: string;
}

export interface Order {
  id: string; // e.g. JE-2026-000123
  userId?: string; // Direct customer account user ID link
  invoiceNumber: string;
  createdAt: string;
  outletId?: string;
  outletName?: string;
  customer: {
    id?: string;
    name: string;
    phone: string;
    email?: string;
    address: string;
    area: string;
    city: string;
    state: string;
    pincode: string;
    landmark?: string;
    instructions?: string;
    coordinates?: { lat: number; lng: number };
    tag?: 'Home' | 'Work' | 'Other';
    isB2B?: boolean;
    businessName?: string;
    gstin?: string;
    panNumber?: string;
    placeOfSupply?: string;
    stateCode?: string;
    segment?: CustomerSegment;
    segmentReason?: string;
  };
  items: OrderItem[];
  subtotal: number;
  discountTotal: number;
  couponCode?: string;
  couponDiscount: number;
  bulkDiscountAmount?: number;
  appliedBulkRuleId?: string;
  appliedBulkRuleName?: string;
  prepaidDiscount?: number;
  codExtraCharge?: number;
  deliveryFee: number;
  taxAmount: number;
  taxableAmount?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  placeOfSupply?: string;
  isB2BOrder?: boolean;
  b2bGstin?: string;
  b2bBusinessName?: string;
  eWayBillNumber?: string;
  hsnSummary?: OrderHsnSummaryItem[];
  finalTotal: number;
  deliveryType: DeliveryType;
  deliverySlot?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  isPartialPrepaidCod?: boolean;
  partialPrepaidAmount?: number;
  codBalanceOnDelivery?: number;
  partialPrepaidMethod?: string;
  hubNotifiedForDispatch?: boolean;
  paymentDetails?: {
    transactionId?: string;
    utrNumber?: string;
    screenshotUrl?: string;
    paidAt?: string;
    submittedAt?: string;
    verifiedBy?: string;
    verifiedAt?: string;
    verificationNote?: string;
    rejectionReason?: string;
    upiIntentId?: string;
    upiIntentToken?: string;
    upiTxnRef?: string;
    merchantVpa?: string;
    merchantName?: string;
    expectedAmount?: number;
    bankVerifiedAmount?: number;
    upiAppSelected?: string;
    upiIntentExpiresAt?: string;
    upiUri?: string;
  };
  orderStatus: OrderStatus;
  statusHistory: OrderStatusHistoryItem[];
  assignedDeliveryStaffId?: string;
  deliveryStaffName?: string;
  deliveryCoordinates?: { lat: number; lng: number };
  outletCoordinates?: { lat: number; lng: number };
  distanceKm?: number;
  estimatedDeliveryMinutes?: number;
  riderCurrentLocation?: { lat: number; lng: number };
  suggestedRoute?: {
    distanceText: string;
    durationText: string;
    steps?: string[];
    navigationUrl?: string;
  };
  deliveryCode?: string;
  assignedPackerId?: string;
  assignedPackerName?: string;
  assignedPackerAt?: string;
  assignedRiderAt?: string;
  shippingMethod?: 'local' | 'express';
  // Packing Container IDs & Order Pack Time (entered by Packer during order pack)
  packetId?: string; // e.g. PKT-482910 (Rider enters last 4 digits: 2910; Customer sees after order dispatched)
  containerType?: 'pouch' | 'carton' | 'both'; // Selected container type for putting SKU inside
  bagId?: string; // e.g. BAG-7731 (asked when containerType is 'pouch' or 'both')
  cartonBoxId?: string; // e.g. CTN-9042 (asked when containerType is 'carton' or 'both')
  packedAt?: string; // Exact Order Pack Time ISO string

  // Counter-Based Pickup Details (Store Pickup by Customer & Parcel Pickup by Rider)
  pickupCounterId?: string;
  pickupCounterNumber?: string; // e.g. "Counter #1"
  pickupCounterName?: string; // e.g. "Customer Store Pickup Counter"
  pickupStoreCompleteAddress?: string;
  pickupStoreContactPerson?: string;
  pickupStoreContactPhone?: string;
  pickupDate?: string; // e.g. '2026-12-18'
  pickupSlotLabel?: string; // e.g. '10:00 AM - 12:00 PM'
  itemPickupLocations?: ItemPickupAssignment[];

  // 8-Digit Verification Codes for Counter Pickup
  customerPickupCode8Digit?: string; // 8-digit code shown in Customer My Orders page for store counter pickup
  riderPickupCode8Digit?: string; // 8-digit code shown in Rider Portal for counter parcel handover
  counterDispatchedToRiderAt?: string; // Timestamp when store team entered rider's 8-digit code & marked Dispatched
  counterDispatchedBy?: string;
  riderVerifiedPacketLast4?: boolean; // True after rider enters last 4 digits of packetId to start delivery
  riderVerifiedPacketAt?: string;
  riderFlowStep?: RiderFlowStep;
  riderDispatchedAt?: string;
  riderArrivedAt?: string;
  riderCodCollectedAmount?: number;
  riderCodCollectedMethod?: 'cash' | 'doorstep_upi_qr';
  riderCodCollectedAt?: string;
  riderCodPaymentPodImageUrl?: string;
  riderPodImageUrl?: string;
  riderPodReceiverName?: string;
  riderPodNote?: string;
  awaitingCustomerFeedback?: boolean;
  customerPickedAtCounter?: boolean; // True when store team verifies customer 8-digit code, confirms payment & marks Customer Picked Order
  customerPickedAt?: string;
  counterPaymentConfirmedMode?: string; // e.g. 'Cash', 'UPI / QR', 'Card', 'Prepaid Verified'
  reassignmentHistory?: {
    role: 'packer' | 'rider';
    fromName: string;
    toName: string;
    timestamp: string;
    reason: string;
  }[];
  paymentConfirmedAt?: string;
  orderConfirmedAt?: string;
  isOpenBoxDelivery?: boolean;
  deliveryProof?: {
    note?: string;
    collectedAmount?: number;
    paymentMethodCollected?: 'cash' | 'doorstep_upi_qr';
    paymentPodImageUrl?: string;
    receiverName?: string;
    timestamp?: string;
    podImageUrl?: string;
    deliveryPinEntered?: string;
    verifiedOtp?: boolean;
    customerFeedback?: CustomerDeliveryFeedback;
  };
  otpBypassRequest?: {
    status: 'pending_approval' | 'approved' | 'rejected';
    requestedAt: string;
    riderId: string;
    riderName: string;
    riderPhone?: string;
    podImageUrl: string; // Compulsory POD photo
    reason: string; // 'Customer denied for OTP'
    note?: string;
    collectedAmount?: number;
    paymentMethodCollected?: 'cash' | 'doorstep_upi_qr';
    reviewedAt?: string;
    reviewedBy?: string;
    reviewNote?: string;
  };
  failureReason?: string;
  cancellationReason?: string;
  returnReason?: string;
  returnDetails?: {
    reason: string;
    issueType?: string;
    productId?: string;
    productName?: string;
    sku?: string;
    serialNumber?: string;
    unboxingVideoUrl?: string;
    unboxingVideoName?: string;
    proofImages?: string[];
    requestedAt: string;
  };
  qrCodeDataUrl?: string;
  whatsappMessageSent?: boolean;
  originalSubtotal?: number;
  originalTotal?: number;
  refundedAmount?: number;
  refundStatus?: 'none' | 'pending' | 'processed' | 'cod_adjusted';
  cancellationDetails?: OrderCancellationDetails;
  dispatchDetails?: ExpressShipmentDetails;
  rtoRequest?: OrderRtoDetails;
  sellerDeliveryRequest?: SellerDeliveryRequest;
  swapRequests?: OrderItemSwapRequest[];
  customerAddedItemsCount?: number;
  shippingAddress?: Address;
}

export interface SellerDeliveryRequest {
  status: 'pending_dispatch_approval' | 'approved' | 'rejected';
  requestedAt: string;
  sellerId: string;
  sellerName: string;
  outletId?: string;
  outletName?: string;
  courierName?: string;
  awbNumber?: string;
  trackingUrl?: string;
  deliveryNote?: string;
  receiverName?: string;
  deliveredDate?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
}

export type PickupCounterType = 'customer_pickup' | 'rider_pickup' | 'both';

export interface PickupCounter {
  id: string;
  counterNumber: string; // e.g. 'Counter #1'
  counterName: string; // e.g. 'Customer Store Pickup Desk'
  counterType: PickupCounterType;
  outletId: string;
  outletName: string;
  completeAddress: string;
  contactPerson: string;
  contactPhone: string;
  isActive: boolean;
  createdAt: string;
}

export type DispatchFulfillmentType = 'rider' | 'express_partner';

export type ExpressCarrierName =
  | 'Shiprocket'
  | 'Delhivery'
  | 'Blue Dart'
  | 'BlueDart'
  | 'Shadowfax'
  | 'DTDC'
  | 'SpeedPost'
  | 'Porter'
  | 'Other';

export interface ExpressShipmentDetails {
  fulfillmentType: DispatchFulfillmentType;
  carrier: ExpressCarrierName;
  outletId?: string;
  awbNumber?: string;
  trackingUrl?: string;
  assignedAt?: string;
  dispatchedAt?: string;
  estimatedDeliveryDate?: string;
  serviceType?: 'surface_express' | 'air_express' | 'same_day_hyperlocal';
  shipmentWeightKg?: number;
  riderId?: string;
  riderName?: string;
  riderPhone?: string;
  riderVehicleNo?: string;
  riderOtp?: string;
  isCod: boolean;
  codAmountToCollect: number;
  codCollectedStatus: 'pending' | 'collected' | 'remitted' | 'settled_to_admin';
  codCollectedAt?: string;
  codCollectedMethod?: 'cash' | 'doorstep_upi_qr';
  codCollectorName?: string;
  codReferenceNotes?: string;
  carrierSettlementId?: string;
  carrierSettlementUtr?: string;
  carrierSettledAt?: string;
  riderRemittanceId?: string;
  riderRemittedAt?: string;
  rtoRequest?: OrderRtoDetails;
}

export interface OrderRtoDetails {
  reason:
    | 'customer_not_answering'
    | 'address_not_found'
    | 'wrong_address'
    | 'wrong_order_placed'
    | 'customer_refused'
    | 'customer_not_accepting'
    | 'customer_rescheduled'
    | 'customer_rescheduled_cancel'
    | 'other';
  reasonText?: string;
  notes?: string;
  riderNotes?: string;
  adminNotes?: string;
  requestedAt: string;
  requestedByRiderId?: string;
  requestedByRiderName?: string;
  riderId?: string;
  riderName?: string;
  status: 'pending' | 'pending_store_approval' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewNotes?: string;
  reviewedAt?: string;
}

export interface RiderRemittanceSubmission {
  id: string; // e.g. REMIT-2026-101
  riderId: string;
  riderName: string;
  riderPhone: string;
  amount: number;
  submissionMethod: 'cash_deposit' | 'upi_qr';
  status: 'pending_approval' | 'approved' | 'rejected';
  remittanceCode: string; // 8-digit cash deposit verification code
  notes?: string;
  qrPayload?: string;
  qrDataUrl?: string;
  orderIds: string[];
  outletId: string;
  outletName: string;
  submittedAt: string;
  approvedAt?: string;
  approvedBy?: string;
  approvalNotes?: string;
  receiptNumber?: string;
  /** UPI UTR / Dynamic QR Transaction Ref for full exact COD settlements */
  upiUtrRef?: string;
  /** Live popup acknowledgment flag for Finance Dashboard alert modal */
  financePopupAcknowledged?: boolean;
  financeNotifiedAt?: string;
  codBalanceBefore?: number;
  codBalanceAfter?: number;
}

export interface CarrierCodSettlement {
  id: string; // e.g. SETTLE-SR-2026-001
  carrier: ExpressCarrierName;
  bankUtrNumber: string; // Bank UTR / NEFT Reference
  settlementDate: string;
  grossCodCollected: number;
  carrierDeductions: number; // Shipping freight & COD handling fee
  netAmountCredited: number;
  orderIds: string[];
  awbNumbers: string[];
  status: 'verified_settled';
  settledBy: string; // Admin who recorded & verified
  reconciliationNotes?: string;
  createdAt: string;
}

export interface DeliveryPartnerAccount {
  id: string;
  partnerName: ExpressCarrierName;
  status: 'connected' | 'disconnected' | 'testing';
  apiEmail?: string;
  apiKey?: string;
  channelId?: string;
  webhookUrl?: string;
  pickupLocation: string;
  isDefault: boolean;
  autoGenerateAwb: boolean;
  totalShipmentsDispatched: number;
  lastConnectedAt: string;
}

export interface FestiveCampaign {
  id: string;
  name: string;
  slug: string;
  badge: string;
  theme: 'diwali' | 'eid' | 'holi' | 'independence' | 'new_year' | 'anniversary' | 'custom';
  bannerHeadline: string;
  bannerSubtext: string;
  startDate: string;
  endDate: string;
  couponCode?: string;
  discountPercentage?: number;
  minCartValue?: number;
  isActive: boolean;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'percentage' | 'fixed' | 'free_delivery';
  value: number;
  minOrderValue: number;
  maxDiscount?: number;
  validUntil: string;
  usageLimit: number;
  timesUsed: number;
  description: string;
  isActive: boolean;
  categoryRestriction?: ProductCategory | 'all';
  applicableOutlets?: 'all' | string[];
  createdAt?: string;
}

export interface ReferralProgramConfig {
  isEnabled: boolean;
  refereeRewardAmount: number; // e.g. 100 (instant coupon discount for new user)
  referrerRewardAmount: number; // e.g. 100 (wallet cashback credit for referrer)
  minOrderValueToQualify: number; // e.g. 499
  referralCouponCodePrefix: string; // e.g. "REF"
  referralCouponValidityDays: number; // e.g. 30
  maxReferralsPerUser: number; // e.g. 25
  programHeadline: string;
  programDescription: string;
  autoCreditWalletOnDelivery: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ReferralRecord {
  id: string;
  referrerId?: string;
  referrerName: string;
  referrerPhone: string;
  referrerCode: string;
  refereeName: string;
  refereePhone?: string;
  refereeEmail?: string;
  refereeCodeUsed: string;
  rewardAmount: number;
  status: 'pending_order' | 'awarded' | 'cancelled';
  qualifyingOrderId?: string;
  bonusCouponCode?: string;
  redeemedAt: string;
  awardedAt?: string;
  notes?: string;
}

export interface ReferralReward {
  id: string;
  referrerPhone: string;
  referredName: string;
  orderId: string;
  amount: number;
  status: 'pending' | 'awarded';
  createdAt: string;
}

export type BulkDiscountTargetType = 'entire_order' | 'category' | 'product';
export type BulkDiscountCalculationType = 'percentage' | 'fixed_amount';

export interface BulkDiscountTier {
  minQuantity: number;
  maxQuantity?: number;
  discountPercentage?: number;
  fixedDiscountAmount?: number;
}

export interface BulkDiscountRule {
  id: string;
  name: string;
  description: string;
  targetType: BulkDiscountTargetType;
  targetCategoryId?: ProductCategory | 'all';
  targetProductId?: string;
  targetProductName?: string;
  minQuantity: number;
  minOrderValue?: number;
  discountType: BulkDiscountCalculationType;
  discountValue: number;
  maxDiscountAmount?: number;
  tiers?: BulkDiscountTier[];
  applicableToCustomerType: 'all' | 'b2b_only' | 'retail_only';
  applicableOutlets: 'all' | string[];
  stackWithCoupons: boolean;
  priority: number;
  isActive: boolean;
  startDate?: string;
  endDate?: string;
  timesApplied?: number;
  totalSavingsGranted?: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  phone: string;
  whatsappNumber: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  gstin: string;
  invoicePrefix: string;
  serviceablePincodes: string[];
  minOrderAmount: number;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  codEnabled: boolean;
  codExtraChargeEnabled?: boolean;
  codExtraChargeType?: 'fixed' | 'percentage';
  codExtraChargeValue?: number;
  blockCodForSegmentD?: boolean; // When true, Customer Segment D cannot place 100% COD orders
  codMaxOrderValue?: number; // Orders above this limit require Partial Prepaid advance
  partialCodDepositPercentage?: number; // e.g. 20% advance token
  prepaidDiscountEnabled?: boolean;
  prepaidDiscountType?: 'percentage' | 'fixed';
  prepaidDiscountValue?: number;
  prepaidMaxDiscountAmount?: number;
  upiId: string;
  upiName: string;
  sameDayCutoffTime: string;
  returnWindowDays: number;
  warrantySupportPhone: string;
  gstLegalBusinessName?: string;
  gstTradeName?: string;
  gstState?: string;
  gstStateCode?: string;
  gstPanNumber?: string;
  isCompositionScheme?: boolean;
  eWayBillThreshold?: number;
  shippingGstRate?: number;
  shippingSacCode?: string;
  assuredBadgeName?: string;
  assuredBadgeEnabled?: boolean;
  assuredTagline?: string;
  assuredBadgeColor?: string;

  // WMS & Fulfillment Automation Engine Settings
  autoPopupPaymentConfirmation?: boolean;
  autoPopupOrderConfirmation?: boolean;
  autoAssignCocoToPacker?: boolean;
  packerAssignmentTimeoutMinutes?: number;
  onlyAssignOnDutyPackers?: boolean;
  autoAssignLocalToRider?: boolean;
  manualAssignRiderEnabled?: boolean;
  riderAssignmentTimeoutMinutes?: number;
  onlyAssignOnDutyRiders?: boolean;
  expressShipmentPopupEnabled?: boolean;
  defaultExpressCarrier?: ExpressCarrierName;
  // WMS & Order Picking Settings
  pickingCountdownSecondsPerSku?: number; // Default 15 seconds per SKU countdown for picking, configurable by admin
  strictStatusProgression?: boolean;

  // High Order Volume Surge Protection (Storefront Throttling)
  surgeThrottlingEnabled?: boolean;
  surgePendingPackThreshold?: number;
  surgeCooldownMinutes?: number;
  surgeCustomMessage?: string;
  surgeManualPause?: boolean;
  surgePauseUntil?: string;
}

export const ORDER_STATUS_PROGRESSION_RANK: Record<OrderStatus, number> = {
  pending: 10,
  awaiting_whatsapp_confirmation: 15,
  payment_verifying: 20,
  payment_pending: 25,
  paid: 30,
  confirmed: 30,
  in_progress: 40,
  processing: 40,
  packed: 50,
  ready_for_pickup: 55,
  assigned_to_delivery: 60,
  out_for_delivery: 70,
  delivered: 80,
  cancellation_requested: 85,
  partially_cancelled: 88,
  cancelled: 90,
  return_requested: 92,
  returned: 95,
  refund_pending: 96,
  refunded: 98,
  delivery_failed: 99,
};

export type PromoBasisType =
  | 'category'
  | 'brand'
  | 'shop'
  | 'festival'
  | 'day_slot'
  | 'sale'
  | 'month_end'
  | 'month_start'
  | 'custom';

export type PromoScheduleType =
  | 'always_active'
  | 'date_range'
  | 'recurring_slot'
  | 'month_end'
  | 'month_start';

export type PromoHomepagePlacement = 'top' | 'middle' | 'bottom';
export type PromoPlacementDisplayType = 'image_banner' | 'icon_text_card' | 'strip_banner';

export interface PromotionalPage {
  id: string;
  title: string;
  slug: string;
  basisType: PromoBasisType;
  basisValue?: string; // category id, brand name, outlet id, or festival name
  description?: string;

  // Timing & Schedule
  isActive: boolean;
  scheduleType: PromoScheduleType;
  startDate?: string; // ISO
  endDate?: string; // ISO
  recurringDays?: number[]; // [0, 6] for weekends, [5] for Friday, etc.
  slotStartTime?: string; // "16:00"
  slotEndTime?: string; // "20:00"
  monthEndDays?: number; // e.g. 3 (last 3 days of month)
  monthStartDays?: number; // e.g. 5 (first 5 days of month)

  // Visuals & Banner
  bannerImageUrl: string;
  bannerVideoUrl?: string; // Optional autoplay looping control-free video banner
  bannerHeadline: string;
  bannerSubtext: string;
  bannerTheme?: string; // gradient or hex
  badgeText?: string;
  promotionalTickerText?: string;

  // Homepage Linkage & Placement
  homepagePlacements: PromoHomepagePlacement[];
  placementDisplayType: PromoPlacementDisplayType;
  placementIcon?: string;
  placementText?: string;
  priority: number;

  // Product Selection & Visibility
  productSelectionMode: 'manual' | 'filter_rule' | 'hybrid';
  selectedProductIds: string[];
  filterRule?: {
    categoryIds?: string[];
    brands?: string[];
    maxPrice?: number;
    minDiscountPercentage?: number;
    onlyInStock?: boolean;
    outletId?: string;
  };
  customDiscountPercentage?: number;
  highlightTag?: string;

  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

// ============================================================================
// CHATBOT AI & KNOWLEDGE BASE TRAINING TYPES
// ============================================================================
export type ChatbotKnowledgeCategory =
  | 'orders'
  | 'delivery'
  | 'products'
  | 'warranty_assured'
  | 'outlets'
  | 'payments'
  | 'coupons_referrals'
  | 'general';

export interface ChatbotKnowledgeAction {
  label: string;
  actionType: 'order_tracking' | 'pincode_check' | 'whatsapp' | 'promotional_page';
  actionTarget?: string; // e.g., promo slug, orderId, or phone
  iconType: 'package' | 'truck' | 'whatsapp' | 'link';
}

export interface ChatbotKnowledgeItem {
  id: string;
  category: ChatbotKnowledgeCategory;
  question: string;
  keywords: string[];
  answer: string;
  suggestedAction?: ChatbotKnowledgeAction;
  isActive: boolean;
  priority: number; // 1 to 10 (higher matched first)
  timesAnswered?: number;
  lastUpdated: string;
}

export interface ChatbotAiSettings {
  botName: string;
  welcomeGreeting: string;
  systemPersonaPrompt: string;
  temperature: number; // 0.1 to 1.0
  enableGeminiAi: boolean;
  quickPromptPills: Array<{ id: string; label: string; query: string }>;
  fallbackHelpline: string;
  fallbackWhatsapp: string;
  knowledgeBase: ChatbotKnowledgeItem[];
}

export interface StoreDiscountGuardrailConfig {
  outletId: string; // 'ALL' for master catalogue default, or specific outletId
  minDiscountPct: number; // Minimum discount % off MRP
  maxDiscountPct: number; // Maximum discount % off MRP for safe profit & margin
  minSafeMarginPct: number; // Minimum safe profit margin % over Landed Price
  defaultLandedOverheadPct: number; // Default % added to Purchase Price to compute Landed Price
  updatedAt: string;
  updatedBy?: string;
}

export interface StoreCatalogueCostOverride {
  productId: string;
  outletId: string; // 'ALL' for master or specific outletId
  purchasePrice: number;
  landedPrice: number;
  logisticsOverheadCost?: number;
  sellingPrice: number;
  activeSalePrice?: number;
  isSaleActiveOverride?: boolean;
  minDiscountPct: number;
  maxDiscountPct: number;
  minSafeMarginPct: number;
  updatedAt: string;
  updatedBy?: string;
}

export * from './mahaSale';
export * from './categoryFormat';
export * from './supplyChain';
