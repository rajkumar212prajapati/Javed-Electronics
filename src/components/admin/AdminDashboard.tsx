import React, { useState, useMemo, useEffect, lazy, Suspense } from 'react';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/currency';
import { cleanCustomerName } from '../../utils/cleaners';
import { normalizeEanNumbers, getProductEans } from '../../utils/ean';
import { Order, OrderStatus, Product, ProductCategory, StockMovement, CustomerSegment, CUSTOMER_SEGMENT_CONFIGS } from '../../types';
import { verifyServerUpiIntent } from '../../services/paymentService';
import {
  BarChart3,
  Package,
  Layers,
  Sparkles,
  Truck,
  Settings,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Printer,
  Edit3,
  TrendingUp,
  AlertTriangle,
  ArrowUpRight,
  Download,
  DollarSign,
  Tag,
  ShieldCheck,
  Check,
  X,
  MapPin,
  Building2,
  Briefcase,
  FolderTree,
  CreditCard,
  Scan,
  ArrowLeftRight,
  FileText,
  Palette,
  KeyRound,
  Receipt,
  Percent,
  PackageX,
  LayoutTemplate,
  Store,
  Phone,
  Mail,
  QrCode,
  Activity,
  ExternalLink,
  Banknote,
  Globe,
  RotateCcw,
  Gift,
  Flame,
  Bot,
  ShieldAlert,
  Ban,
  ChevronDown,
  Users,
  Headphones,
  Calculator,
  Trash2,
  Upload,
  FileSpreadsheet,
  Smartphone,
  Wrench,
  Database,
  MessageSquare,
} from 'lucide-react';
import { AccessDeniedView } from '../common/AccessDeniedView';
import { ADMIN_TAB_TO_MODULE } from '../../utils/rbacEngine';
import { resolveProductWarrantyPolicy } from '../../utils/warrantyPolicy';
import { UserAccount } from '../../types';
import { ProductSettlementPreviewCard } from '../common/ProductSettlementPreviewCard';
import {
  calculateUnitSettlement,
  getEffectiveProductSalePrice,
  isNoRiderCodModel,
} from '../../utils/settlementCalculator';
import { Eye, Boxes } from 'lucide-react';
import { ORDER_STATUS_PROGRESSION_RANK, ExpressCarrierName, PickupCounter, PickupCounterType } from '../../types';

// Lazy-loaded heavy Admin sub-modules & modals for optimal bundle splitting
const PwaTwaPublisherManager = lazy(() => import('./PwaTwaPublisherManager').then((m) => ({ default: m.PwaTwaPublisherManager })));
const ServiceProviderHub = lazy(() => import('./ServiceProviderHub').then((m) => ({ default: m.ServiceProviderHub })));
const WebsiteBackupManager = lazy(() => import('./WebsiteBackupManager').then((m) => ({ default: m.WebsiteBackupManager })));
const FraudShieldPanel = lazy(() => import('./FraudShieldPanel').then((m) => ({ default: m.FraudShieldPanel })));
const RbacSecurityManager = lazy(() => import('./RbacSecurityManager').then((m) => ({ default: m.RbacSecurityManager })));
const CatalogueXlsxModal = lazy(() => import('./CatalogueXlsxModal').then((m) => ({ default: m.CatalogueXlsxModal })));
const AdminDashboardMatrix = lazy(() => import('./AdminDashboardMatrix').then((m) => ({ default: m.AdminDashboardMatrix })));
const CostManageEngine = lazy(() => import('./CostManageEngine').then((m) => ({ default: m.CostManageEngine })));
const MarketingStaffManager = lazy(() => import('./MarketingStaffManager').then((m) => ({ default: m.MarketingStaffManager })));
const StudioLiveChatManager = lazy(() => import('./StudioLiveChatManager').then((m) => ({ default: m.StudioLiveChatManager })));
const SeoMarketingHub = lazy(() => import('./SeoMarketingHub').then((m) => ({ default: m.SeoMarketingHub })));
const ReferralAndCouponManager = lazy(() => import('./ReferralAndCouponManager').then((m) => ({ default: m.ReferralAndCouponManager })));
const PromotionalPagesManager = lazy(() => import('./PromotionalPagesManager').then((m) => ({ default: m.PromotionalPagesManager })));
const ChatbotAiTrainingManager = lazy(() => import('./ChatbotAiTrainingManager').then((m) => ({ default: m.ChatbotAiTrainingManager })));
const AdminAuthenticatorQrModal = lazy(() => import('./AdminAuthenticatorQrModal').then((m) => ({ default: m.AdminAuthenticatorQrModal })));
const AIProductAssistantModal = lazy(() => import('./AIProductAssistantModal').then((m) => ({ default: m.AIProductAssistantModal })));
const EanNumbersInputSection = lazy(() => import('./EanNumbersInputSection').then((m) => ({ default: m.EanNumbersInputSection })));
const ProductApprovalsQueueModal = lazy(() => import('./ProductApprovalsQueueModal').then((m) => ({ default: m.ProductApprovalsQueueModal })));
const MultiSellerPriceModal = lazy(() => import('./MultiSellerPriceModal').then((m) => ({ default: m.MultiSellerPriceModal })));
const OutletsManager = lazy(() => import('./OutletsManager').then((m) => ({ default: m.OutletsManager })));
const OwnershipModelsManager = lazy(() => import('./OwnershipModelsManager').then((m) => ({ default: m.OwnershipModelsManager })));
const CategoryApprovalManager = lazy(() => import('./CategoryApprovalManager').then((m) => ({ default: m.CategoryApprovalManager })));
const CategoryMasterManager = lazy(() => import('./CategoryMasterManager').then((m) => ({ default: m.CategoryMasterManager })));
const ServiceCategoryManager = lazy(() => import('./ServiceCategoryManager').then((m) => ({ default: m.ServiceCategoryManager })));
const CatalogueBundleAndSuggestionsManager = lazy(() => import('./CatalogueBundleAndSuggestionsManager').then((m) => ({ default: m.CatalogueBundleAndSuggestionsManager })));
const PayoutsLedgerManager = lazy(() => import('./PayoutsLedgerManager').then((m) => ({ default: m.PayoutsLedgerManager })));
const StorePayoutSettlementManager = lazy(() => import('./StorePayoutSettlementManager').then((m) => ({ default: m.StorePayoutSettlementManager })));
const BarcodeCatalogManager = lazy(() => import('./BarcodeCatalogManager').then((m) => ({ default: m.BarcodeCatalogManager })));
const StockTransfersManager = lazy(() => import('./StockTransfersManager').then((m) => ({ default: m.StockTransfersManager })));
const MotherHubSupplyChainManager = lazy(() => import('./MotherHubSupplyChainManager').then((m) => ({ default: m.MotherHubSupplyChainManager })));
const FranchiseAgreementsManager = lazy(() => import('./FranchiseAgreementsManager').then((m) => ({ default: m.FranchiseAgreementsManager })));
const AdminBrandingManager = lazy(() => import('./AdminBrandingManager').then((m) => ({ default: m.AdminBrandingManager })));
const StoreStaffAuthManager = lazy(() => import('./StoreStaffAuthManager').then((m) => ({ default: m.StoreStaffAuthManager })));
const DeliveryZoneManager = lazy(() => import('./DeliveryZoneManager').then((m) => ({ default: m.DeliveryZoneManager })));
const GstTaxationManager = lazy(() => import('./GstTaxationManager').then((m) => ({ default: m.GstTaxationManager })));
const BulkDiscountManager = lazy(() => import('./BulkDiscountManager').then((m) => ({ default: m.BulkDiscountManager })));
const StoreOrderCancellationModal = lazy(() => import('./StoreOrderCancellationModal').then((m) => ({ default: m.StoreOrderCancellationModal })));
const HomepageLayoutManager = lazy(() => import('./HomepageLayoutManager').then((m) => ({ default: m.HomepageLayoutManager })));
const FestivalCampaignManager = lazy(() => import('./campaigns/FestivalCampaignManager').then((m) => ({ default: m.FestivalCampaignManager })));
const PaymentGatewaysManager = lazy(() => import('./PaymentGatewaysManager').then((m) => ({ default: m.PaymentGatewaysManager })));
const POSTerminal = lazy(() => import('./pos/POSTerminal').then((m) => ({ default: m.POSTerminal })));
const SopSlaMatrixSection = lazy(() => import('./SopSlaMatrixSection').then((m) => ({ default: m.SopSlaMatrixSection })));
const OrderDispatchModal = lazy(() => import('./OrderDispatchModal').then((m) => ({ default: m.OrderDispatchModal })));
const CodCollectionModal = lazy(() => import('./CodCollectionModal').then((m) => ({ default: m.CodCollectionModal })));
const DeliveryPartnerManager = lazy(() => import('./DeliveryPartnerManager').then((m) => ({ default: m.DeliveryPartnerManager })));
const ProductVariantsAndDimensionsModal = lazy(() => import('./ProductVariantsAndDimensionsModal').then((m) => ({ default: m.ProductVariantsAndDimensionsModal })));
const VolumetricWeightCalculatorModal = lazy(() => import('../common/VolumetricWeightCalculatorModal').then((m) => ({ default: m.VolumetricWeightCalculatorModal })));
const DeliveryRadiusMap = lazy(() => import('../common/DeliveryRadiusMap').then((m) => ({ default: m.DeliveryRadiusMap })));
const ReturnRefundManager = lazy(() => import('./ReturnRefundManager').then((m) => ({ default: m.ReturnRefundManager })));
const MahaSaleCampaignManager = lazy(() => import('./MahaSaleCampaignManager').then((m) => ({ default: m.MahaSaleCampaignManager })));
const OrderDetailFullScreenModal = lazy(() => import('./OrderDetailFullScreenModal').then((m) => ({ default: m.OrderDetailFullScreenModal })));
const ProductEditFullScreenModal = lazy(() => import('./ProductEditFullScreenModal').then((m) => ({ default: m.ProductEditFullScreenModal })));
const JeAssuredRequestFullScreenModal = lazy(() => import('./JeAssuredRequestFullScreenModal').then((m) => ({ default: m.JeAssuredRequestFullScreenModal })));
const AdminOrderAutomationModal = lazy(() => import('./AdminOrderAutomationModal').then((m) => ({ default: m.AdminOrderAutomationModal })));
const ExpressShipmentAwbModal = lazy(() => import('./ExpressShipmentAwbModal').then((m) => ({ default: m.ExpressShipmentAwbModal })));
const WmsStation = lazy(() => import('../wms/WmsStation').then((m) => ({ default: m.WmsStation })));
const LegalComplianceManager = lazy(() => import('./LegalComplianceManager').then((m) => ({ default: m.LegalComplianceManager })));
const WhatsAppCrmWorkspace = lazy(() => import('./whatsapp/WhatsAppCrmWorkspace').then((m) => ({ default: m.WhatsAppCrmWorkspace })));

const downloadProductsXlsx = async (...args: Parameters<typeof import('../../utils/catalogueXlsx').downloadProductsXlsx>) => {
  const mod = await import('../../utils/catalogueXlsx');
  return mod.downloadProductsXlsx(...args);
};

export const AdminDashboard: React.FC = () => {
  const {
    products,
    categories,
    addCategory,
    orders,
    stockMovements,
    campaigns,
    coupons,
    settings,
    currentUser,
    currentRole,
    accounts,
    outlets,
    motherHubs,
    activeOutlet,
    activeOutletId,
    setActiveOutletId,
    businessCategories,
    stockTransfers,
    barcodeRecords,
    franchiseAgreements,
    payoutItems,
    updateOrderStatus,
    verifyOrderPayment,
    assignDeliveryStaff,
    adjustStock,
    addProduct,
    updateProduct,
    deleteProduct,
    approveProduct,
    rejectProduct,
    addCampaign,
    toggleCampaignStatus,
    addCoupon,
    toggleCouponStatus,
    updateSettings,
    setSelectedOrderForModal,
    setActiveModal,
    updateStoreStaffAccount,
    riderRemittances,
    approveRiderCashRemittance,
    reviewOrderRto,
    approveUpiPayment,
    rejectUpiPayment,
    updateUpiSettings,
    completeDelivery,
    // WMS & Order Automation Engine
    pendingOrderConfirmation,
    setPendingOrderConfirmation,
    confirmOrderPayment,
    confirmOrderAcceptance,
    pendingExpressShipmentOrder,
    setPendingExpressShipmentOrder,
    createExpressShipmentAndAWB,
    onDutyPackers,
    onDutyRiders,
    pendingPackCount,
    isSurgeThrottleActive,
    surgeRemainingSeconds,
    triggerManualSurgePause,
    resumeSurgeOrders,
    getCustomerSegment,
    updateCustomerSegment,
    pickupCounters,
    createPickupCounter,
    updatePickupCounter,
    deletePickupCounter,
    verifyCounterPickupCode8Digit,
    completeCustomerCounterPickup,
    dispatchOrderToRiderAtCounter,
    pendingDispatchOrder,
    setPendingDispatchOrder,
    approveDeliveryWithoutOtp,
    rejectDeliveryWithoutOtp,
    wmsBins,
    wmsWarehouses,
    deleteOutlet,
    toggleOutletStatus,
    closeAllStoreOrdersAndPayments,
    storeChargeSettings,
    updateOutletMinHomeDeliveryOrderValue,
    serviceCategories,
    fraudIncidentLogs,
    checkPermission,
    securityHealthReport,
    logRbacAudit,
  } = useStore();

  const [storeMovInput, setStoreMovInput] = useState<string>('');
  const [storeMovFeedback, setStoreMovFeedback] = useState<string | null>(null);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const [xlsxModalTab, setXlsxModalTab] = useState<'products' | 'categories' | null>(null);
  const [productWarrantyFilter, setProductWarrantyFilter] = useState<'all' | 'warranty' | 'non_warranty'>('all');
  const [settingsSubSection, setSettingsSubSection] = useState<'operational' | 'legal_compliance'>('operational');

  const [storeGovernanceFeedback, setStoreGovernanceFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Payment Screenshot Verification Modal state in Store/Admin
  const [reviewingPaymentOrder, setReviewingPaymentOrder] = useState<Order | null>(null);
  const [paymentReviewNote, setPaymentReviewNote] = useState('');
  const [bankVerifiedAmountInput, setBankVerifiedAmountInput] = useState('');
  const [paymentReviewError, setPaymentReviewError] = useState<string | null>(null);
  const [isVerifyingPaymentApi, setIsVerifyingPaymentApi] = useState(false);

  // RTO Review Modal states in Store/Admin
  const [reviewingRtoOrder, setReviewingRtoOrder] = useState<Order | null>(null);
  const [rtoReviewDecision, setRtoReviewDecision] = useState<'approved' | 'rejected'>('approved');
  const [rtoReviewNotes, setRtoReviewNotes] = useState('');
  const [rtoActionFeedback, setRtoActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [rejectingPodOrderId, setRejectingPodOrderId] = useState<string | null>(null);
  const [rejectingPodReason, setRejectingPodReason] = useState<string>('Unclear POD photo. Collect OTP from customer.');

  // Quick 8-Digit Rider Cash Deposit Code state in Admin/Store Overview
  const [riderDepositCodeInput, setRiderDepositCodeInput] = useState('');
  const [riderDepositFeedback, setRiderDepositFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Store & Admin Counter Pickup 8-Digit Verification & Counter Management State
  const [counterCode8Input, setCounterCode8Input] = useState('');
  const [verifiedCounterLookup, setVerifiedCounterLookup] = useState<{
    found: boolean;
    mode?: 'customer_pickup' | 'rider_pickup';
    order?: Order;
    message: string;
  } | null>(null);
  const [counterPaymentMode, setCounterPaymentMode] = useState<string>('Cash at Counter');
  const [counterPaymentConfirmedCheck, setCounterPaymentConfirmedCheck] = useState<boolean>(true);
  const [counterFeedback, setCounterFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [editingCounter, setEditingCounter] = useState<PickupCounter | null>(null);
  const [newCounterNumber, setNewCounterNumber] = useState<string>('Counter #4');
  const [newCounterName, setNewCounterName] = useState<string>('Fast-Track Pickup Counter');
  const [newCounterType, setNewCounterType] = useState<PickupCounterType>('both');
  const [newCounterAddress, setNewCounterAddress] = useState<string>(
    'Shop 09, Ground Floor, Sai Dham Building, Near Achole Talav, Nalasopara East, Palghar - 401209'
  );
  const [newCounterContactPerson, setNewCounterContactPerson] = useState<string>(
    'Imran Siddiqui (Store Counter Head)'
  );
  const [newCounterContactPhone, setNewCounterContactPhone] = useState<string>('+91 98390 11223');

  const handleApproveRiderDepositByCode = (e: React.FormEvent, codeOverride?: string) => {
    e.preventDefault();
    const cleanCode = (codeOverride ?? riderDepositCodeInput).trim().replace(/\s+/g, '');
    if (!cleanCode) {
      setRiderDepositFeedback({
        type: 'error',
        message: 'Please enter the 8-digit code created by the rider.',
      });
      return;
    }
    const approver = `${currentUser.name} (${currentRole.replace('_', ' ')})`;
    const res = approveRiderCashRemittance(
      cleanCode,
      approver,
      `8-digit code ${cleanCode} verified and cash approved by ${approver}`
    );
    setRiderDepositFeedback({
      type: res.success ? 'success' : 'error',
      message: res.message,
    });
    if (res.success) {
      setRiderDepositCodeInput('');
    }
    setTimeout(() => setRiderDepositFeedback(null), 5000);
  };

  const isSuperAdmin = currentRole === 'super_admin';
  const isCatalogueManager =
    currentRole === 'category_manager' ||
    currentRole === 'catalogue_manager' ||
    currentRole === 'catalogue_staff';
  const isStrictCatalogueManagerOnly =
    currentRole === 'category_manager' || currentRole === 'catalogue_manager';
  const isMotherHubRole = currentRole === 'mother_hub_admin' || currentRole === 'mother_hub_user';
  const isB2bDealerRole = currentRole === 'b2b_dealer_admin' || currentRole === 'b2b_dealer_user';
  const isMarketingManager = currentRole === 'marketing_manager';
  const isMarketingStaff = currentRole === 'marketing_staff';
  const isMarketingPortal = isMarketingManager || isMarketingStaff;
  const isWhatsAppCrmRole =
    currentRole === 'crm_manager' || currentRole === 'crm_agent' || currentRole === 'crm_viewer';
  const activeMarketingAccount = useMemo(
    () => accounts.find((a) => a.id === currentUser.id || a.email === currentUser.email),
    [accounts, currentUser.id, currentUser.email]
  );
  const marketingPerms = useMemo(() => {
    if (isMarketingManager || currentUser.role === 'super_admin') {
      return {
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
    }
    return {
      mahaSaleSlotsAndDeals: Boolean(activeMarketingAccount?.marketingPermissions?.mahaSaleSlotsAndDeals),
      saleAndFestiveCampaigns: Boolean(activeMarketingAccount?.marketingPermissions?.saleAndFestiveCampaigns),
      promotionSaleAndJeAssured: Boolean(activeMarketingAccount?.marketingPermissions?.promotionSaleAndJeAssured),
      homepageBuilder: Boolean(activeMarketingAccount?.marketingPermissions?.homepageBuilder),
      seoAndMarketing: Boolean(activeMarketingAccount?.marketingPermissions?.seoAndMarketing),
      brandingAndTheme: Boolean(activeMarketingAccount?.marketingPermissions?.brandingAndTheme),
      cashbackAndCoupons: Boolean(activeMarketingAccount?.marketingPermissions?.cashbackAndCoupons),
      bulkDiscounts: Boolean(activeMarketingAccount?.marketingPermissions?.bulkDiscounts),
      chatbotAndExecutiveChat: Boolean(
        activeMarketingAccount?.marketingPermissions?.chatbotAndExecutiveChat
      ),
    };
  }, [isMarketingManager, currentUser.role, activeMarketingAccount]);
  const isCatalogueOrAdmin = isSuperAdmin || isCatalogueManager;
  const canAdjustInventory = !isCatalogueOrAdmin;
  const myMotherHub = useMemo(() => {
    const acc = accounts.find((a) => a.id === currentUser.id || a.email === currentUser.email);
    return motherHubs.find((h) => h.id === acc?.motherHubId) || motherHubs[0];
  }, [accounts, motherHubs, currentUser.id, currentUser.email]);

  // Google Authenticator QR Registration Modal State
  const [showAuthenticatorQrModal, setShowAuthenticatorQrModal] = useState(false);
  const [authenticatorTargetAccount, setAuthenticatorTargetAccount] = useState<UserAccount | null>(null);

  const currentAdminAccount = useMemo(() => {
    return (
      accounts.find((a) => a.email === currentUser.email) ||
      accounts.find((a) => a.role === 'super_admin') ||
      accounts[0]
    );
  }, [accounts, currentUser.email]);

  // AI Product Assistant, Approvals & Multi-Seller States
  const [showAiProductModal, setShowAiProductModal] = useState(false);
  const [productForAiEdit, setProductForAiEdit] = useState<Product | null>(null);
  const [showApprovalsModal, setShowApprovalsModal] = useState(false);
  const [multiSellerModalProduct, setMultiSellerModalProduct] = useState<Product | null>(null);

  // Product Variants, Dimensions & Volumetric Calculator States
  const [showVariantsModal, setShowVariantsModal] = useState(false);
  const [productForVariantsEdit, setProductForVariantsEdit] = useState<Product | null>(null);
  const [showStandaloneVolumetricModal, setShowStandaloneVolumetricModal] = useState(false);
  const [selectedProductForPromoRequest, setSelectedProductForPromoRequest] = useState<string | null>(null);

  const pendingApprovalsCount = useMemo(() => {
    return products.filter((p) => p.approvalStatus === 'pending').length;
  }, [products]);

  // Store-level outlet resolution & Governance: ONLY Super Admin in Admin Portal can manage store lifecycle & switch stores
  const isAdminPortalOnly = isSuperAdmin && currentUser.role === 'super_admin';
  const canAdminSwitchStore = isAdminPortalOnly;
  const myStoreId =
    currentUser.role === 'super_admin'
      ? activeOutlet?.id || outlets[0]?.id || 'out_hazratganj'
      : currentUser.storeId || activeOutlet?.id || 'out_hazratganj';
  const myStoreOutlet = outlets.find((o) => o.id === myStoreId) || activeOutlet || outlets[0];
  const isCocoStore = myStoreOutlet?.ownershipModel === 'COCO';
  const isServiceProviderStore =
    myStoreOutlet?.storeType === 'service_provider' ||
    currentRole === 'service_provider';

  const pendingRiderDeposits = useMemo(() => {
    return riderRemittances.filter(
      (r) => r.status === 'pending_approval' && r.outletId === myStoreId
    );
  }, [riderRemittances, myStoreId]);

  // Navigation tab
  const [activeTab, setActiveTab] = useState<
    | 'overview'
    | 'pos'
    | 'sop_sla'
    | 'express_delivery'
    | 'returns_refunds'
    | 'maha_sale_campaigns'
    | 'my_store'
    | 'outlets'
    | 'orders'
    | 'inventory'
    | 'stock_transfers'
    | 'barcodes'
    | 'products'
    | 'ai_assistant'
    | 'approvals_queue'
    | 'volumetric_calc'
    | 'authenticator_qr'
    | 'categories_master'
    | 'service_categories_master'
    | 'sku_bundles_suggestions'
    | 'categories_mgmt'
    | 'payouts'
    | 'franchise'
    | 'ownership_models'
    | 'gst_taxation'
    | 'bulk_discounts'
    | 'coupons_referrals'
    | 'promotional_pages'
    | 'chatbot_ai'
    | 'studio_live_chat'
    | 'delivery'
    | 'payment_gateways'
    | 'campaigns'
    | 'seo_marketing'
    | 'homepage_builder'
    | 'store_logins'
    | 'branding'
    | 'pwa_twa_app'
    | 'service_store_hub'
    | 'backup_restore'
    | 'fraud_shield'
    | 'rbac_security'
    | 'settings'
    | 'wms_coco'
    | 'counter_management'
    | 'supply_chain'
    | 'marketing_staff'
    | 'cost_manage_engine'
    | 'whatsapp_crm'
  >('overview');

  // Unified Admin & Store Search Bar + Tab Menu Group Filter
  const [dashboardSearch, setDashboardSearch] = useState('');
  const [menuGroupFilter, setMenuGroupFilter] = useState<
    'all' | 'operations' | 'catalog' | 'logistics' | 'finance' | 'settings' | 'growth' | 'storefront_studio' | 'cashback_team'
  >('operations');

  // Ensure Store Manager, Mother Hub, B2B Dealer, or Catalogue Manager is routed to their permitted tabs
  useEffect(() => {
    if (isCatalogueManager) {
      const catalogueAllowedTabs = [
        'products',
        'cost_manage_engine',
        'ai_assistant',
        'approvals_queue',
        'categories_master',
        'service_categories_master',
        'sku_bundles_suggestions',
        'categories_mgmt',
        'promotional_pages',
        'volumetric_calc',
      ];
      if (!catalogueAllowedTabs.includes(activeTab)) {
        setMenuGroupFilter('catalog');
        setActiveTab('products');
      }
      return;
    }

    if (isMotherHubRole || isB2bDealerRole) {
      if (activeTab !== 'supply_chain') {
        setActiveTab('supply_chain');
      }
      if (menuGroupFilter !== 'logistics') {
        setMenuGroupFilter('logistics');
      }
      return;
    }

    if (isWhatsAppCrmRole) {
      if (activeTab !== 'whatsapp_crm') {
        setActiveTab('whatsapp_crm');
      }
      if (menuGroupFilter !== 'settings') {
        setMenuGroupFilter('settings');
      }
      return;
    }

    if (isMarketingPortal) {
      const allowedMarketingTabs: string[] = [];
      if (marketingPerms.mahaSaleSlotsAndDeals) allowedMarketingTabs.push('maha_sale_campaigns');
      if (marketingPerms.saleAndFestiveCampaigns) allowedMarketingTabs.push('campaigns');
      if (marketingPerms.promotionSaleAndJeAssured) allowedMarketingTabs.push('promotional_pages');
      if (marketingPerms.homepageBuilder) allowedMarketingTabs.push('homepage_builder');
      if (marketingPerms.seoAndMarketing) allowedMarketingTabs.push('seo_marketing');
      if (marketingPerms.brandingAndTheme) allowedMarketingTabs.push('branding');
      if (marketingPerms.cashbackAndCoupons) allowedMarketingTabs.push('coupons_referrals');
      if (marketingPerms.bulkDiscounts) allowedMarketingTabs.push('bulk_discounts');
      if (marketingPerms.chatbotAndExecutiveChat) {
        allowedMarketingTabs.push('studio_live_chat', 'chatbot_ai');
      }
      if (checkPermission('whatsapp_crm', 'view').allowed) {
        allowedMarketingTabs.push('whatsapp_crm');
      }
      if (isMarketingManager || currentUser.role === 'super_admin') {
        allowedMarketingTabs.push('marketing_staff');
      }
      allowedMarketingTabs.push('cost_manage_engine');
      if (allowedMarketingTabs.length > 0 && !allowedMarketingTabs.includes(activeTab)) {
        setActiveTab(allowedMarketingTabs[0] as any);
      }
      return;
    }

    if (!isSuperAdmin) {
      const storeAllowedTabs = [
        'overview',
        'pos',
        'orders',
        'returns_refunds',
        'products',
        'cost_manage_engine',
        'categories_master',
        'maha_sale_campaigns',
        'promotional_pages',
        'ai_assistant',
        'categories_mgmt',
        'volumetric_calc',
        'inventory',
        'stock_transfers',
        'supply_chain',
        'delivery',
        'wms_coco',
        'counter_management',
        'seo_marketing',
        'my_store',
        'authenticator_qr',
        'fraud_shield',
        'whatsapp_crm',
        'settings',
      ];
      if (!storeAllowedTabs.includes(activeTab)) {
        setActiveTab('overview');
      }
    }
  }, [isSuperAdmin, isCatalogueManager, isMotherHubRole, isB2bDealerRole, isWhatsAppCrmRole, isMarketingPortal, isMarketingManager, currentUser.role, marketingPerms, activeTab, menuGroupFilter]);

  // Orders tab filters
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [customerSegmentFilter, setCustomerSegmentFilter] = useState<'all' | CustomerSegment>('all');
  const [cancellingOrder, setCancellingOrder] = useState<Order | null>(null);

  // Dispatch & COD Collection modal states
  const [dispatchingOrder, setDispatchingOrder] = useState<Order | null>(null);

  // When order is packed in WMS, Admin and Store immediately & automatically get dispatch popup
  useEffect(() => {
    if (pendingDispatchOrder) {
      setDispatchingOrder(pendingDispatchOrder);
      setPendingDispatchOrder(null);
    }
  }, [pendingDispatchOrder, setPendingDispatchOrder]);
  const [collectingCodOrder, setCollectingCodOrder] = useState<Order | null>(null);
  const [viewingOrderDetail, setViewingOrderDetail] = useState<Order | null>(null);
  const [editingProductFullScreen, setEditingProductFullScreen] = useState<Product | null>(null);
  const [jeAssuredModalProduct, setJeAssuredModalProduct] = useState<Product | null>(null);

  // Stock adjustment modal state
  const [adjustingProduct, setAdjustingProduct] = useState<Product | null>(null);
  const [adjustmentValue, setAdjustmentValue] = useState<number>(0);
  const [adjustmentReason, setAdjustmentReason] = useState<string>('');

  // Add Product modal state
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdBrand, setNewProdBrand] = useState('');
  const [newProdCategory, setNewProdCategory] = useState<ProductCategory>('smartphones');
  const [newProdSku, setNewProdSku] = useState('');
  const [newProdMrp, setNewProdMrp] = useState(0);
  const [newProdPrice, setNewProdPrice] = useState(0);
  const [newProdCost, setNewProdCost] = useState(0);
  const [newProdGstRate, setNewProdGstRate] = useState<number>(18);
  const [newProdHsnCode, setNewProdHsnCode] = useState<string>('8517');
  const [newProdStock, setNewProdStock] = useState(10);
  const [newProdImage, setNewProdImage] = useState('');
  const [newProdDesc, setNewProdDesc] = useState('');
  const [newProdEans, setNewProdEans] = useState<string[]>(['']);
  const [newProdEanError, setNewProdEanError] = useState<string | null>(null);
  const [showQuickAddCat, setShowQuickAddCat] = useState(false);
  const [quickNewCatName, setQuickNewCatName] = useState('');

  // Add Campaign modal state
  const [showAddCampaign, setShowAddCampaign] = useState(false);
  const [campName, setCampName] = useState('');
  const [campHeadline, setCampHeadline] = useState('');
  const [campSubtext, setCampSubtext] = useState('');
  const [campCoupon, setCampCoupon] = useState('');
  const [campDays, setCampDays] = useState(7);

  // Settings form
  const [whatsappEdit, setWhatsappEdit] = useState(settings.whatsappNumber);
  const [phoneEdit, setPhoneEdit] = useState(settings.phone);
  const [upiEdit, setUpiEdit] = useState(settings.upiId);
  const [freeShipEdit, setFreeShipEdit] = useState(settings.freeDeliveryThreshold);
  const [assuredBadgeNameEdit, setAssuredBadgeNameEdit] = useState(settings.assuredBadgeName || 'JE Assured');
  const [assuredBadgeEnabledEdit, setAssuredBadgeEnabledEdit] = useState(settings.assuredBadgeEnabled !== false);
  const [assuredTaglineEdit, setAssuredTaglineEdit] = useState(settings.assuredTagline || '100% Genuine • Tested Quality & Brand Warranty');
  const [assuredBadgeColorEdit, setAssuredBadgeColorEdit] = useState(settings.assuredBadgeColor || 'linear-gradient(90deg, #c2185b 0%, #e53935 100%)');
  const [settingsSavedMsg, setSettingsSavedMsg] = useState(false);

  // WMS & Order Automation Engine Settings
  const [autoPopupPaymentConfirmationEdit, setAutoPopupPaymentConfirmationEdit] = useState(
    settings.autoPopupPaymentConfirmation !== false
  );
  const [autoPopupOrderConfirmationEdit, setAutoPopupOrderConfirmationEdit] = useState(
    settings.autoPopupOrderConfirmation !== false
  );
  const [autoAssignCocoToPackerEdit, setAutoAssignCocoToPackerEdit] = useState(
    settings.autoAssignCocoToPacker !== false
  );
  const [packerAssignmentTimeoutMinutesEdit, setPackerAssignmentTimeoutMinutesEdit] = useState(
    settings.packerAssignmentTimeoutMinutes || 3
  );
  const [pickingCountdownSecondsEdit, setPickingCountdownSecondsEdit] = useState(
    settings.pickingCountdownSecondsPerSku || 15
  );
  const [onlyAssignOnDutyPackersEdit, setOnlyAssignOnDutyPackersEdit] = useState(
    settings.onlyAssignOnDutyPackers !== false
  );
  const [autoAssignLocalToRiderEdit, setAutoAssignLocalToRiderEdit] = useState(
    settings.autoAssignLocalToRider !== false
  );
  const [riderAssignmentTimeoutMinutesEdit, setRiderAssignmentTimeoutMinutesEdit] = useState(
    settings.riderAssignmentTimeoutMinutes || 3
  );
  const [onlyAssignOnDutyRidersEdit, setOnlyAssignOnDutyRidersEdit] = useState(
    settings.onlyAssignOnDutyRiders !== false
  );
  const [expressShipmentPopupEnabledEdit, setExpressShipmentPopupEnabledEdit] = useState(
    settings.expressShipmentPopupEnabled !== false
  );
  const [defaultExpressCarrierEdit, setDefaultExpressCarrierEdit] = useState<ExpressCarrierName>(
    settings.defaultExpressCarrier || 'BlueDart'
  );
  const [strictStatusProgressionEdit, setStrictStatusProgressionEdit] = useState(
    settings.strictStatusProgression !== false
  );
  const [surgeThrottlingEnabledEdit, setSurgeThrottlingEnabledEdit] = useState(
    settings.surgeThrottlingEnabled !== false
  );
  const [surgePendingPackThresholdEdit, setSurgePendingPackThresholdEdit] = useState(
    settings.surgePendingPackThreshold || 5
  );
  const [surgeCooldownMinutesEdit, setSurgeCooldownMinutesEdit] = useState(
    settings.surgeCooldownMinutes || 15
  );
  const [surgeCustomMessageEdit, setSurgeCustomMessageEdit] = useState(
    settings.surgeCustomMessage ||
      'We are currently facing high order volume right now. Please check back in some time.'
  );

  // Customer Segmentation & COD Fraud Defense Settings
  const [blockCodForSegmentDEdit, setBlockCodForSegmentDEdit] = useState(
    settings.blockCodForSegmentD !== false
  );
  const [codMaxOrderValueEdit, setCodMaxOrderValueEdit] = useState(
    settings.codMaxOrderValue ?? 30000
  );
  const [partialCodDepositPercentageEdit, setPartialCodDepositPercentageEdit] = useState(
    settings.partialCodDepositPercentage ?? 20
  );

  // Strictly isolate Orders, Inventory, Stock Movements, Transfers, Counters, Barcodes & Staff to the selected store (myStoreId)
  const scopedOrders = useMemo(() => {
    return orders.filter((o) => {
      const orderStoreId = o.outletId || o.dispatchDetails?.outletId || 'out_hazratganj';
      return orderStoreId === myStoreId;
    });
  }, [orders, myStoreId]);

  const pendingRtoOrders = useMemo(() => {
    return scopedOrders.filter(
      (o) =>
        o.rtoRequest?.status === 'pending_store_approval' ||
        o.rtoRequest?.status === 'pending' ||
        o.orderStatus === 'return_requested'
    );
  }, [scopedOrders]);

  const verifyingPaymentOrders = useMemo(() => {
    return scopedOrders.filter(
      (o) => o.paymentStatus === 'verifying' || o.orderStatus === 'payment_verifying'
    );
  }, [scopedOrders]);

  const scopedStockMovements = useMemo(() => {
    return stockMovements.filter((sm) => (sm.outletId || 'out_hazratganj') === myStoreId);
  }, [stockMovements, myStoreId]);

  const scopedStockTransfers = useMemo(() => {
    return stockTransfers.filter(
      (t) => t.sourceOutletId === myStoreId || t.destinationOutletId === myStoreId
    );
  }, [stockTransfers, myStoreId]);

  const scopedBarcodes = useMemo(() => {
    return barcodeRecords.filter((b) => b.outletAvailability.includes(myStoreId));
  }, [barcodeRecords, myStoreId]);

  const scopedPickupCounters = useMemo(() => {
    return pickupCounters.filter((ctr) => {
      const ctrStoreId =
        !ctr.outletId || ctr.outletId === 'OUTLET-NALASOPARA-MAIN'
          ? 'out_hazratganj'
          : ctr.outletId;
      return ctrStoreId === myStoreId;
    });
  }, [pickupCounters, myStoreId]);

  const scopedAccounts = useMemo(() => {
    return accounts.filter((a) => {
      if (a.role === 'customer' || a.role === 'super_admin') return false;
      const accStoreId = a.outletId || 'out_hazratganj';
      return accStoreId === myStoreId;
    });
  }, [accounts, myStoreId]);

  const scopedPayoutItems = useMemo(() => {
    return payoutItems.filter((p) => (p.outletId || 'out_hazratganj') === myStoreId);
  }, [payoutItems, myStoreId]);

  const myStoreWarehouse = useMemo(() => {
    return wmsWarehouses.find((w) => w.outletId === myStoreId);
  }, [wmsWarehouses, myStoreId]);

  const getStoreStockForProduct = (p: Product): { onHand: number; reserved: number } => {
    const storeListing = p.sellerListings?.find((sl) => sl.outletId === myStoreId);
    const binUnitsInStore = myStoreWarehouse
      ? wmsBins
          .filter((b) => b.warehouseId === myStoreWarehouse.id)
          .reduce(
            (sum, b) =>
              sum +
              b.items
                .filter((it) => it.productId === p.id || it.sku === p.sku)
                .reduce((s, it) => s + it.quantity, 0),
            0
          )
      : 0;
    if (storeListing) {
      return {
        onHand: Math.max(storeListing.stock, binUnitsInStore),
        reserved: Math.min(storeListing.stock, p.stock.reserved),
      };
    }
    if (binUnitsInStore > 0) {
      return { onHand: binUnitsInStore, reserved: 0 };
    }
    if (myStoreId === 'out_hazratganj') {
      return { onHand: p.stock.onHand, reserved: p.stock.reserved };
    }
    return { onHand: 0, reserved: 0 };
  };

  // Store-scoped Products & Inventory Catalog
  const scopedProducts = useMemo(() => {
    if (isCatalogueManager) return products;
    if (myStoreId === 'out_hazratganj') return products;
    return products.filter((p) => {
      // 1. Direct seller listing for this store outlet
      if (p.sellerListings?.some((sl) => sl.outletId === myStoreId)) return true;
      // 2. Present in this store's warehouse bins
      if (
        myStoreWarehouse &&
        wmsBins.some(
          (b) =>
            b.warehouseId === myStoreWarehouse.id &&
            b.items.some((it) => it.productId === p.id || it.sku === p.sku)
        )
      ) {
        return true;
      }
      // 3. Staff submission belonging to this store
      if (
        p.submittedBy?.storeName &&
        myStoreOutlet?.name &&
        p.submittedBy.storeName.toLowerCase().includes(myStoreOutlet.name.toLowerCase())
      ) {
        return true;
      }
      // 4. Listed in barcode availability for this store
      if (scopedBarcodes.some((b) => b.productId === p.id)) return true;
      // 5. Products in this store's order history
      if (scopedOrders.some((o) => o.items.some((item) => item.productId === p.id))) return true;
      return false;
    });
  }, [
    products,
    isCatalogueManager,
    myStoreId,
    myStoreWarehouse,
    wmsBins,
    myStoreOutlet,
    scopedBarcodes,
    scopedOrders,
  ]);

  const selectedStoreOpenOrdersCount = useMemo(() => {
    return scopedOrders.filter(
      (o) => !['delivered', 'cancelled', 'returned'].includes(o.orderStatus)
    ).length;
  }, [scopedOrders]);

  const selectedStorePendingPaymentsCount = useMemo(() => {
    const unpaidOrdersCount = scopedOrders.filter(
      (o) =>
        o.orderStatus !== 'cancelled' &&
        o.paymentStatus !== 'verified_paid' &&
        o.paymentStatus !== 'refunded'
    ).length;
    const unpaidPayoutsCount = scopedPayoutItems.filter((p) => p.status !== 'paid').length;
    return unpaidOrdersCount + unpaidPayoutsCount + pendingRiderDeposits.length;
  }, [scopedOrders, scopedPayoutItems, pendingRiderDeposits.length]);

  // High-level Financial KPIs (Strictly Scoped to Selected Store)
  const metrics = useMemo(() => {
    let totalRevenue = 0;
    let cashCollected = 0;
    let cogs = 0;
    let totalOrdersCount = scopedOrders.length;
    let pendingConfirmationsCount = 0;
    let packingQueueCount = 0;
    let outForDeliveryCount = 0;

    scopedOrders.forEach((o) => {
      if (o.orderStatus !== 'cancelled') {
        totalRevenue += o.finalTotal;
        if (o.paymentStatus === 'verified_paid') {
          cashCollected += o.finalTotal;
        }

        // Calculate Cost of Goods Sold for non-cancelled orders
        o.items.forEach((item) => {
          cogs += item.purchaseCost * item.quantity;
        });
      }

      if (o.orderStatus === 'awaiting_whatsapp_confirmation' || o.orderStatus === 'pending') {
        pendingConfirmationsCount++;
      }
      if (o.orderStatus === 'confirmed' || o.orderStatus === 'processing') {
        packingQueueCount++;
      }
      if (o.orderStatus === 'out_for_delivery') {
        outForDeliveryCount++;
      }
    });

    const grossProfit = totalRevenue - cogs;

    // Store-Isolated Inventory Valuation
    let valuationAtCost = 0;
    let valuationAtSelling = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    scopedProducts.forEach((p) => {
      const storeStock = getStoreStockForProduct(p);
      const avail = storeStock.onHand;
      valuationAtCost += avail * p.purchaseCost;
      valuationAtSelling += avail * (p.dealPrice || p.regularPrice);

      const netAvail = storeStock.onHand - storeStock.reserved;
      if (netAvail <= 0) outOfStockCount++;
      else if (netAvail <= p.stock.minStockLevel) lowStockCount++;
    });

    return {
      totalRevenue,
      cashCollected,
      cogs,
      grossProfit,
      totalOrdersCount,
      pendingConfirmationsCount,
      packingQueueCount,
      outForDeliveryCount,
      valuationAtCost,
      valuationAtSelling,
      lowStockCount,
      outOfStockCount,
    };
  }, [scopedOrders, scopedProducts, myStoreId, myStoreWarehouse, wmsBins]);

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    return scopedOrders.filter((o) => {
      if (orderStatusFilter !== 'all') {
        if (orderStatusFilter === 'rto_pending') {
          const isRto =
            o.rtoRequest?.status === 'pending_store_approval' ||
            o.rtoRequest?.status === 'pending' ||
            o.orderStatus === 'return_requested';
          if (!isRto) return false;
        } else if (orderStatusFilter === 'payment_verifying') {
          const isVerifying = o.paymentStatus === 'verifying' || o.orderStatus === 'payment_verifying';
          if (!isVerifying) return false;
        } else if (o.orderStatus !== orderStatusFilter) {
          return false;
        }
      }
      if (customerSegmentFilter !== 'all') {
        const seg: CustomerSegment =
          o.customer.segment || getCustomerSegment(o.customer.phone || o.userId);
        if (seg !== customerSegmentFilter) return false;
      }
      if (orderSearch.trim()) {
        const q = orderSearch.toLowerCase().trim();
        const matchId = o.id.toLowerCase().includes(q);
        const matchName = o.customer.name.toLowerCase().includes(q);
        const matchPhone = o.customer.phone.includes(q);
        return matchId || matchName || matchPhone;
      }
      return true;
    });
  }, [scopedOrders, orderStatusFilter, customerSegmentFilter, orderSearch, getCustomerSegment]);

  // Export Orders to CSV
  const handleExportOrdersCsv = () => {
    const headers = ['Order ID', 'Date', 'Customer Name', 'Phone', 'Area', 'Payment Method', 'Payment Status', 'Order Status', 'Final Total (INR)'];
    const rows = scopedOrders.map((o) => [
      o.id,
      new Date(o.createdAt).toLocaleDateString(),
      `"${o.customer.name}"`,
      o.customer.phone,
      `"${o.customer.area}"`,
      o.paymentMethod,
      o.paymentStatus,
      o.orderStatus,
      o.finalTotal,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `javed_electronics_orders_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleOpenAdjustStock = (prod: Product) => {
    if (!canAdjustInventory) {
      setRtoActionFeedback({
        type: 'error',
        message: 'Inventory adjustment restricted: Neither Admin nor Catalogue Manager can adjust store inventory.',
      });
      setTimeout(() => setRtoActionFeedback(null), 3500);
      return;
    }
    setAdjustingProduct(prod);
    setAdjustmentValue(prod.stock.onHand);
    setAdjustmentReason('Physical stock count update');
  };

  const handleSaveStockAdjustment = () => {
    if (!adjustingProduct || !canAdjustInventory) return;
    adjustStock(
      adjustingProduct.id,
      Number(adjustmentValue),
      adjustmentReason || 'Manual adjustment',
      'Store Manager'
    );
    setAdjustingProduct(null);
  };

  const handleCreateProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProdName || !newProdPrice) return;

    const validEans = normalizeEanNumbers(newProdEans);
    if (validEans.length === 0) {
      setNewProdEanError('At least one EAN number is mandatory for every product.');
      return;
    }
    setNewProdEanError(null);

    addProduct({
      sku: newProdSku || `JE-${Date.now().toString().slice(-6)}`,
      barcode: validEans[0],
      eanNumbers: validEans,
      name: newProdName,
      brand: newProdBrand || 'Generic Brand',
      categoryId: newProdCategory,
      images: [
        newProdImage || 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80',
      ],
      description: newProdDesc || 'Genuine electronics with brand warranty.',
      specifications: { 'Category': newProdCategory, 'Origin': 'Authorized Distribution' },
      mrp: Number(newProdMrp) || Number(newProdPrice) * 1.2,
      regularPrice: Number(newProdPrice),
      purchaseCost: Number(newProdCost) || Math.round(Number(newProdPrice) * 0.8),
      gstRate: Number(newProdGstRate) || 18,
      hsnCode: newProdHsnCode.trim() || undefined,
      isTaxInclusive: true,
      stock: {
        onHand: canAdjustInventory ? Number(newProdStock) : 0,
        reserved: 0,
        minStockLevel: 3,
      },
      warrantyMonths: 12,
      returnEligibleDays: 7,
      weightKg: 0.5,
      dimensions: '150 x 100 x 50 mm',
      status: isCatalogueOrAdmin ? 'published' : 'draft',
      approvalStatus: isCatalogueOrAdmin ? 'approved' : 'pending',
      rating: 4.8,
      reviewsCount: 1,
    });

    setShowAddProductModal(false);
    // Reset
    setNewProdName('');
    setNewProdBrand('');
    setNewProdSku('');
    setNewProdPrice(0);
    setNewProdMrp(0);
    setNewProdEans(['']);
    setNewProdEanError(null);
  };

  const handleCreateCampaignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!campName || !campHeadline) return;

    addCampaign({
      name: campName,
      slug: campName.toLowerCase().replace(/\s+/g, '-'),
      badge: 'FESTIVE SPECIAL',
      theme: 'custom',
      bannerHeadline: campHeadline,
      bannerSubtext: campSubtext || 'Limited time festive offers at Javed Electronics',
      startDate: new Date().toISOString(),
      endDate: new Date(Date.now() + campDays * 86400000).toISOString(),
      couponCode: campCoupon || undefined,
      discountPercentage: 10,
      minCartValue: 1999,
      isActive: true,
    });

    setShowAddCampaign(false);
    setCampName('');
    setCampHeadline('');
    setCampSubtext('');
  };

  const handleSaveSettings = () => {
    updateSettings({
      whatsappNumber: whatsappEdit,
      phone: phoneEdit,
      upiId: upiEdit,
      freeDeliveryThreshold: Number(freeShipEdit),
      assuredBadgeName: assuredBadgeNameEdit,
      assuredBadgeEnabled: assuredBadgeEnabledEdit,
      assuredTagline: assuredTaglineEdit,
      assuredBadgeColor: assuredBadgeColorEdit,
      // WMS & Order Fulfillment Automation Engine
      autoPopupPaymentConfirmation: autoPopupPaymentConfirmationEdit,
      autoPopupOrderConfirmation: autoPopupOrderConfirmationEdit,
      autoAssignCocoToPacker: autoAssignCocoToPackerEdit,
      packerAssignmentTimeoutMinutes: Number(packerAssignmentTimeoutMinutesEdit),
      pickingCountdownSecondsPerSku: Number(pickingCountdownSecondsEdit),
      onlyAssignOnDutyPackers: onlyAssignOnDutyPackersEdit,
      autoAssignLocalToRider: autoAssignLocalToRiderEdit,
      riderAssignmentTimeoutMinutes: Number(riderAssignmentTimeoutMinutesEdit),
      onlyAssignOnDutyRiders: onlyAssignOnDutyRidersEdit,
      expressShipmentPopupEnabled: expressShipmentPopupEnabledEdit,
      defaultExpressCarrier: defaultExpressCarrierEdit,
      strictStatusProgression: strictStatusProgressionEdit,
      surgeThrottlingEnabled: surgeThrottlingEnabledEdit,
      surgePendingPackThreshold: Number(surgePendingPackThresholdEdit),
      surgeCooldownMinutes: Number(surgeCooldownMinutesEdit),
      surgeCustomMessage: surgeCustomMessageEdit,
      // Customer Segmentation & COD Fraud Defense
      blockCodForSegmentD: blockCodForSegmentDEdit,
      codMaxOrderValue: Number(codMaxOrderValueEdit) || 30000,
      partialCodDepositPercentage: Number(partialCodDepositPercentageEdit) || 20,
    });
    updateUpiSettings(upiEdit);
    setSettingsSavedMsg(true);
    setTimeout(() => setSettingsSavedMsg(false), 2000);
  };

  const [selectedWmsOrderId, setSelectedWmsOrderId] = useState<string | null>(null);

  const allMenuTabs = isCatalogueManager
    ? [
        { id: 'products', label: `Master Catalogue (${products.length})`, group: 'catalog', icon: <Tag className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'cost_manage_engine', label: 'Cost Manage Engine (P&L)', group: 'catalog', icon: <Calculator className="w-3.5 h-3.5 shrink-0 text-emerald-600" /> },
        { id: 'ai_assistant', label: 'Catalogue Manager & Uploader', group: 'catalog', icon: <Sparkles className="w-3.5 h-3.5 shrink-0 text-purple-500" /> },
        { id: 'approvals_queue', label: `Store Product Approvals (${pendingApprovalsCount})`, group: 'catalog', icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-amber-500" /> },
        { id: 'categories_master', label: `Categories (${categories.length})`, group: 'catalog', icon: <Layers className="w-3.5 h-3.5 shrink-0 text-indigo-600" /> },
        { id: 'sku_bundles_suggestions', label: `SKU Bundles, Relisting & Smart Combos`, group: 'catalog', icon: <Package className="w-3.5 h-3.5 shrink-0 text-purple-600" /> },
        ...(isStrictCatalogueManagerOnly
          ? [{ id: 'service_categories_master', label: `Service Categories (${serviceCategories.length})`, group: 'catalog', icon: <Wrench className="w-3.5 h-3.5 shrink-0 text-blue-600" /> }]
          : []),
        { id: 'categories_mgmt', label: 'Category Formats', group: 'catalog', icon: <FolderTree className="w-3.5 h-3.5 shrink-0 text-indigo-500" /> },
        { id: 'promotional_pages', label: 'Video Banners & Promotions', group: 'catalog', icon: <Flame className="w-3.5 h-3.5 shrink-0 text-amber-500" /> },
        { id: 'volumetric_calc', label: 'Volumetric Calculator', group: 'catalog', icon: <Layers className="w-3.5 h-3.5 shrink-0 text-blue-500" /> },
      ]
    : isMotherHubRole
    ? [
        { id: 'supply_chain', label: 'HubOS Supply, FBA & Assigned Stores', group: 'logistics', icon: <Boxes className="w-3.5 h-3.5 shrink-0 text-amber-500" /> },
      ]
    : isB2bDealerRole
    ? [
        { id: 'supply_chain', label: 'B2B Dealer Supply Portal', group: 'logistics', icon: <Boxes className="w-3.5 h-3.5 shrink-0 text-violet-500" /> },
      ]
    : isMarketingPortal
    ? [
        { id: 'cost_manage_engine', label: 'Cost Manage Engine (P&L)', group: 'growth', icon: <Calculator className="w-3.5 h-3.5 shrink-0 text-emerald-600" /> },
        ...(marketingPerms.mahaSaleSlotsAndDeals
          ? [{ id: 'maha_sale_campaigns', label: 'MahaSale Slots & Deals', group: 'growth', icon: <Flame className="w-3.5 h-3.5 shrink-0 text-rose-500" /> }]
          : []),
        ...(marketingPerms.saleAndFestiveCampaigns
          ? [{ id: 'campaigns', label: 'Sale & Festive Campaigns', group: 'growth', icon: <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-500" /> }]
          : []),
        ...(marketingPerms.promotionSaleAndJeAssured
          ? [{ id: 'promotional_pages', label: 'Promotion Sale & JE Assured', group: 'growth', icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-pink-500" /> }]
          : []),
        ...(marketingPerms.homepageBuilder
          ? [{ id: 'homepage_builder', label: 'Homepage Builder', group: 'storefront_studio', icon: <LayoutTemplate className="w-3.5 h-3.5 shrink-0 text-indigo-500" /> }]
          : []),
        ...(marketingPerms.seoAndMarketing
          ? [{ id: 'seo_marketing', label: 'SEO & Marketing', group: 'storefront_studio', icon: <Globe className="w-3.5 h-3.5 shrink-0 text-sky-500" /> }]
          : []),
        ...(marketingPerms.brandingAndTheme
          ? [{ id: 'branding', label: 'Branding & Theme', group: 'storefront_studio', icon: <Palette className="w-3.5 h-3.5 shrink-0 text-purple-500" /> }]
          : []),
        ...(marketingPerms.cashbackAndCoupons
          ? [{ id: 'coupons_referrals', label: `Cashback, Coupons & Referrals (${coupons.length})`, group: 'cashback_team', icon: <Gift className="w-3.5 h-3.5 shrink-0 text-emerald-500" /> }]
          : []),
        ...(marketingPerms.bulkDiscounts
          ? [{ id: 'bulk_discounts', label: 'Bulk Sale Discounts', group: 'cashback_team', icon: <Percent className="w-3.5 h-3.5 shrink-0 text-orange-500" /> }]
          : []),
        ...(marketingPerms.chatbotAndExecutiveChat
          ? [
              { id: 'studio_live_chat', label: 'Customer Executive Live Chat', group: 'cashback_team', icon: <Headphones className="w-3.5 h-3.5 shrink-0 text-emerald-600" /> },
              { id: 'chatbot_ai', label: 'AI Chatbot Training', group: 'cashback_team', icon: <Bot className="w-3.5 h-3.5 shrink-0 text-blue-600" /> },
            ]
          : []),
        ...(isMarketingManager || currentUser.role === 'super_admin'
          ? [{ id: 'marketing_staff', label: 'StudioOS Staff & Executives', group: 'cashback_team', icon: <Users className="w-3.5 h-3.5 shrink-0 text-indigo-600" /> }]
          : []),
      ]
    : isServiceProviderStore
    ? [
        {
          id: 'service_store_hub',
          label: 'Service Desk (Services, Tickets, Quotations, Invoices & Service-Man)',
          group: 'operations',
          icon: <Wrench className="w-3.5 h-3.5 shrink-0 text-blue-600" />,
        },
        {
          id: 'my_store',
          label: 'Service Store Profile',
          group: 'operations',
          icon: <Store className="w-3.5 h-3.5 shrink-0 text-emerald-600" />,
        },
      ]
    : isSuperAdmin
    ? [
        { id: 'overview', label: 'Overview & Analytics', group: 'operations', icon: <BarChart3 className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'pos', label: 'POS Register', group: 'operations', icon: <Scan className="w-3.5 h-3.5 shrink-0 text-emerald-500" /> },
        { id: 'orders', label: `Orders (${scopedOrders.length})`, group: 'operations', icon: <Package className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'service_store_hub', label: 'Service Store & Service-Man', group: 'operations', icon: <Wrench className="w-3.5 h-3.5 shrink-0 text-blue-600" /> },
        { id: 'wms_coco', label: 'FullfilmentOS', group: 'operations', icon: <Boxes className="w-3.5 h-3.5 shrink-0 text-emerald-500" /> },
        { id: 'counter_management', label: `Counter Management (${scopedPickupCounters.length})`, group: 'operations', icon: <Store className="w-3.5 h-3.5 shrink-0 text-emerald-500" /> },
        { id: 'returns_refunds', label: 'Returns & Refunds Master', group: 'operations', icon: <RotateCcw className="w-3.5 h-3.5 shrink-0 text-amber-500" /> },
        { id: 'sop_sla', label: 'SOP & SLA Matrix', group: 'operations', icon: <Activity className="w-3.5 h-3.5 shrink-0 text-amber-500" /> },
        { id: 'products', label: `Products (${scopedProducts.length})`, group: 'catalog', icon: <DollarSign className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'cost_manage_engine', label: 'Cost Manage Engine (P&L)', group: 'catalog', icon: <Calculator className="w-3.5 h-3.5 shrink-0 text-emerald-600" /> },
        { id: 'categories_master', label: `Categories (${categories.length})`, group: 'catalog', icon: <Layers className="w-3.5 h-3.5 shrink-0 text-indigo-600" /> },
        { id: 'sku_bundles_suggestions', label: `SKU Bundles & Smart Combos`, group: 'catalog', icon: <Package className="w-3.5 h-3.5 shrink-0 text-purple-600" /> },
        { id: 'service_categories_master', label: `Service Category Commission (${serviceCategories.length})`, group: 'catalog', icon: <Percent className="w-3.5 h-3.5 shrink-0 text-emerald-600" /> },
        { id: 'categories_mgmt', label: `Category Formats`, group: 'catalog', icon: <FolderTree className="w-3.5 h-3.5 shrink-0 text-indigo-500" /> },
        { id: 'maha_sale_campaigns', label: 'Maha Sale Slots & Deals', group: 'catalog', icon: <Flame className="w-3.5 h-3.5 shrink-0 text-rose-500" /> },
        { id: 'ai_assistant', label: 'Catalogue Manager & Uploader', group: 'catalog', icon: <Sparkles className="w-3.5 h-3.5 shrink-0 text-purple-500" /> },
        { id: 'approvals_queue', label: `Approvals Queue (${pendingApprovalsCount})`, group: 'catalog', icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-amber-500" /> },
        { id: 'volumetric_calc', label: 'Volumetric Calculator', group: 'catalog', icon: <Layers className="w-3.5 h-3.5 shrink-0 text-blue-500" /> },
        { id: 'inventory', label: `Inventory & Stock (${scopedProducts.length})`, group: 'logistics', icon: <Layers className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'stock_transfers', label: `Stock Transfers (${scopedStockTransfers.length})`, group: 'logistics', icon: <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'supply_chain', label: 'HubOS (FBA & B2B Supply Chain)', group: 'logistics', icon: <Boxes className="w-3.5 h-3.5 shrink-0 text-amber-500" /> },
        { id: 'barcodes', label: `Barcodes & GTIN (${scopedBarcodes.length})`, group: 'logistics', icon: <Scan className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'express_delivery', label: 'Express Delivery (Shiprocket)', group: 'logistics', icon: <Truck className="w-3.5 h-3.5 shrink-0 text-indigo-500" /> },
        { id: 'delivery', label: 'Delivery Boundaries & Pincodes', group: 'logistics', icon: <MapPin className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'outlets', label: `Outlets & Branches (${outlets.length})`, group: 'logistics', icon: <Building2 className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'payouts', label: `Payouts & Ledger (${scopedPayoutItems.length})`, group: 'finance', icon: <CreditCard className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'gst_taxation', label: 'GST & Taxations', group: 'finance', icon: <Receipt className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'bulk_discounts', label: 'Bulk Discounts', group: 'finance', icon: <Percent className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'coupons_referrals', label: `Coupons & Referrals (${coupons.length})`, group: 'finance', icon: <Gift className="w-3.5 h-3.5 shrink-0 text-pink-500" /> },
        { id: 'promotional_pages', label: 'Promotion Sale', group: 'catalog', icon: <Flame className="w-3.5 h-3.5 shrink-0 text-amber-500" /> },
        { id: 'payment_gateways', label: 'Payment Gateways', group: 'finance', icon: <CreditCard className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'franchise', label: `Franchise Contracts (${franchiseAgreements.length})`, group: 'finance', icon: <FileText className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'ownership_models', label: 'Ownership Models', group: 'finance', icon: <Briefcase className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'campaigns', label: 'Festive Campaigns', group: 'settings', icon: <Sparkles className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'whatsapp_crm', label: 'WhatsApp CRM', group: 'settings', icon: <MessageSquare className="w-3.5 h-3.5 shrink-0 text-emerald-600" /> },
        { id: 'studio_live_chat', label: 'StudioOS Executive Live Chat', group: 'settings', icon: <Headphones className="w-3.5 h-3.5 shrink-0 text-emerald-500" /> },
        { id: 'chatbot_ai', label: 'Chatbot AI & Training', group: 'settings', icon: <Bot className="w-3.5 h-3.5 shrink-0 text-blue-500" /> },
        { id: 'seo_marketing', label: 'SEO, Crawler & Marketing', group: 'settings', icon: <Globe className="w-3.5 h-3.5 shrink-0 text-indigo-500" /> },
        { id: 'homepage_builder', label: 'Homepage Builder', group: 'settings', icon: <LayoutTemplate className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'store_logins', label: `User & Staff Governance (${scopedAccounts.length})`, group: 'settings', icon: <KeyRound className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'authenticator_qr', label: 'Google Authenticator QR', group: 'settings', icon: <QrCode className="w-3.5 h-3.5 shrink-0 text-emerald-500" /> },
        { id: 'branding', label: 'Branding & Theme', group: 'settings', icon: <Palette className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'pwa_twa_app', label: 'Play Store App (PWA / TWA)', group: 'settings', icon: <Smartphone className="w-3.5 h-3.5 shrink-0 text-blue-600" /> },
        { id: 'rbac_security', label: `Role & Access RBAC (${securityHealthReport.healthScore}%)`, group: 'settings', icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-indigo-600" /> },
        { id: 'fraud_shield', label: `Fraud Shield & Risk (${fraudIncidentLogs.length})`, group: 'settings', icon: <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-rose-600" /> },
        { id: 'backup_restore', label: 'Website Backup & Reset', group: 'settings', icon: <Database className="w-3.5 h-3.5 shrink-0 text-rose-600" /> },
        { id: 'settings', label: 'Settings & Legal Compliance', group: 'settings', icon: <Settings className="w-3.5 h-3.5 shrink-0" /> },
      ]
    : [
        { id: 'overview', label: 'Store Overview', group: 'operations', icon: <BarChart3 className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'pos', label: 'POS Register', group: 'operations', icon: <Scan className="w-3.5 h-3.5 shrink-0 text-emerald-500" /> },
        { id: 'orders', label: `Store Orders (${scopedOrders.length})`, group: 'operations', icon: <Package className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'service_store_hub', label: 'Service Store & Service-Man', group: 'operations', icon: <Wrench className="w-3.5 h-3.5 shrink-0 text-blue-600" /> },
        ...(isCocoStore
          ? [{ id: 'wms_coco', label: 'FullfilmentOS', group: 'operations', icon: <Boxes className="w-3.5 h-3.5 shrink-0 text-emerald-500" /> }]
          : []),
        { id: 'counter_management', label: `Counter Management (${scopedPickupCounters.length})`, group: 'operations', icon: <Store className="w-3.5 h-3.5 shrink-0 text-emerald-500" /> },
        { id: 'returns_refunds', label: 'Store Returns & Exchanges', group: 'operations', icon: <RotateCcw className="w-3.5 h-3.5 shrink-0 text-amber-500" /> },
        { id: 'products', label: `Store Catalogue (${scopedProducts.length})`, group: 'catalog', icon: <Tag className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'cost_manage_engine', label: 'Cost Manage Engine (P&L)', group: 'catalog', icon: <Calculator className="w-3.5 h-3.5 shrink-0 text-emerald-600" /> },
        { id: 'categories_master', label: `Categories (${categories.length})`, group: 'catalog', icon: <Layers className="w-3.5 h-3.5 shrink-0 text-indigo-600" /> },
        { id: 'maha_sale_campaigns', label: 'Maha Sale Slots & Deals', group: 'catalog', icon: <Flame className="w-3.5 h-3.5 shrink-0 text-rose-500" /> },
        { id: 'promotional_pages', label: 'Promotion Sale', group: 'catalog', icon: <Flame className="w-3.5 h-3.5 shrink-0 text-amber-500" /> },
        { id: 'ai_assistant', label: 'Catalogue Manager & Uploader', group: 'catalog', icon: <Sparkles className="w-3.5 h-3.5 shrink-0 text-purple-500" /> },
        { id: 'categories_mgmt', label: 'Category Listing Formats', group: 'catalog', icon: <FolderTree className="w-3.5 h-3.5 shrink-0 text-indigo-500" /> },
        { id: 'volumetric_calc', label: 'Volumetric Calculator', group: 'catalog', icon: <Layers className="w-3.5 h-3.5 shrink-0 text-blue-500" /> },
        { id: 'inventory', label: `Store Inventory & Stock (${scopedProducts.length})`, group: 'logistics', icon: <Layers className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'stock_transfers', label: `Stock Transfers (${scopedStockTransfers.length})`, group: 'logistics', icon: <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'supply_chain', label: 'Raise FBA Request', group: 'logistics', icon: <Boxes className="w-3.5 h-3.5 shrink-0 text-amber-500" /> },
        { id: 'payouts', label: 'Store Payouts (D+7)', group: 'finance', icon: <CreditCard className="w-3.5 h-3.5 shrink-0 text-emerald-600" /> },
        { id: 'seo_marketing', label: 'SEO & Store Backlinks', group: 'settings', icon: <Globe className="w-3.5 h-3.5 shrink-0 text-indigo-500" /> },
        { id: 'my_store', label: 'My Store Details', group: 'settings', icon: <Store className="w-3.5 h-3.5 shrink-0" /> },
        { id: 'fraud_shield', label: `Fraud Shield & Risk (${fraudIncidentLogs.length})`, group: 'settings', icon: <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-rose-600" /> },
        { id: 'authenticator_qr', label: 'Google Authenticator QR', group: 'settings', icon: <QrCode className="w-3.5 h-3.5 shrink-0 text-emerald-500" /> },
        ...(checkPermission('whatsapp_crm', 'view').allowed
          ? [{ id: 'whatsapp_crm', label: 'WhatsApp CRM', group: 'settings', icon: <MessageSquare className="w-3.5 h-3.5 shrink-0 text-emerald-600" /> }]
          : []),
        ...(checkPermission('legal_compliance', 'view').allowed
          ? [{ id: 'settings', label: 'Legal Compliance Settings', group: 'settings', icon: <FileText className="w-3.5 h-3.5 shrink-0 text-slate-700" /> }]
          : []),
      ];

  const searchNormalized = dashboardSearch.trim().toLowerCase();

  // Dynamic RBAC menu authorization: filter tabs against live role permissions (deny-by-default)
  const authorizedMenuTabs = allMenuTabs.filter((tab) => {
    if (isSuperAdmin) return true;
    const mappedModule = ADMIN_TAB_TO_MODULE[tab.id];
    if (!mappedModule) return true;
    return checkPermission(mappedModule, 'view').allowed;
  });

  const visibleMenuTabs = authorizedMenuTabs.filter((tab) => {
    if (menuGroupFilter !== 'all' && tab.group !== menuGroupFilter) return false;
    if (searchNormalized) {
      return tab.label.toLowerCase().includes(searchNormalized) || tab.id.toLowerCase().includes(searchNormalized);
    }
    return true;
  });

  // If user typed a product or order query that doesn't match a tab name, still show only authorized tabs in current group
  const displayedMenuTabs = visibleMenuTabs.length > 0 ? visibleMenuTabs : authorizedMenuTabs.filter((tab) => menuGroupFilter === 'all' || tab.group === menuGroupFilter);

  const activeTabModule = ADMIN_TAB_TO_MODULE[activeTab];
  const activeTabAccessDecision =
    !isSuperAdmin && activeTabModule ? checkPermission(activeTabModule, 'view') : null;

  const quickSearchMatchingProducts = searchNormalized
    ? products
        .filter(
          (p) =>
            p.name.toLowerCase().includes(searchNormalized) ||
            p.sku.toLowerCase().includes(searchNormalized) ||
            p.brand.toLowerCase().includes(searchNormalized) ||
            (p.modelNumber && p.modelNumber.toLowerCase().includes(searchNormalized))
        )
        .slice(0, 4)
    : [];

  const quickSearchMatchingOrders = searchNormalized
    ? scopedOrders
        .filter(
          (o) =>
            o.id.toLowerCase().includes(searchNormalized) ||
            o.customer.name.toLowerCase().includes(searchNormalized) ||
            o.customer.phone.includes(searchNormalized)
        )
        .slice(0, 4)
    : [];

  const categorySummaries = useMemo(
    () =>
      isCatalogueManager
        ? [
            {
              id: 'catalog' as const,
              label: 'Catalogue Manager & Studio',
              summary: 'Master Catalogue · Product Uploader · Store Approvals · Category Formats',
              icon: <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />,
              activeBg: 'bg-indigo-50/70 border-2 border-indigo-600 ring-2 ring-indigo-500/20 text-slate-900',
              badgeColor: 'text-indigo-800 bg-indigo-100/80 px-2 py-0.5 rounded-full',
            },
          ]
        : isMotherHubRole
        ? [
            {
              id: 'logistics' as const,
              label: 'HubOS Supply',
              summary: 'Assigned Stores · FBA Requests & Auto GRN · Pallets · Supply POs',
              icon: <Boxes className="w-4 h-4 text-amber-600 shrink-0" />,
              activeBg: 'bg-amber-50/70 border-2 border-amber-600 ring-2 ring-amber-500/20 text-slate-900',
              badgeColor: 'text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded-full',
            },
          ]
        : isB2bDealerRole
        ? [
            {
              id: 'logistics' as const,
              label: 'B2B Dealer Supply',
              summary: 'Purchase Orders · Packing & Dispatch · Settlements',
              icon: <Boxes className="w-4 h-4 text-violet-600 shrink-0" />,
              activeBg: 'bg-violet-50/70 border-2 border-violet-600 ring-2 ring-violet-500/20 text-slate-900',
              badgeColor: 'text-violet-800 bg-violet-100/80 px-2 py-0.5 rounded-full',
            },
          ]
        : isMarketingPortal
        ? [
            {
              id: 'growth' as const,
              label: 'StudioOS Sales & Campaigns',
              summary: 'MahaSale Slots · Festive Campaigns · Promotion Sale & JE Assured',
              icon: <Flame className="w-4 h-4 text-rose-600 shrink-0" />,
              activeBg: 'bg-rose-50/70 border-2 border-rose-600 ring-2 ring-rose-500/20 text-slate-900',
              badgeColor: 'text-rose-800 bg-rose-100/80 px-2 py-0.5 rounded-full',
            },
            {
              id: 'storefront_studio' as const,
              label: 'Homepage, SEO & Branding',
              summary: 'Homepage Builder · SEO & Marketing · Branding & Theme',
              icon: <Palette className="w-4 h-4 text-indigo-600 shrink-0" />,
              activeBg: 'bg-indigo-50/70 border-2 border-indigo-600 ring-2 ring-indigo-500/20 text-slate-900',
              badgeColor: 'text-indigo-800 bg-indigo-100/80 px-2 py-0.5 rounded-full',
            },
            {
              id: 'cashback_team' as const,
              label: 'Coupons, AI Chat & Executives',
              summary: 'Coupons · Bulk Discounts · AI Chatbot · Live Executive Chat · Staff',
              icon: <Headphones className="w-4 h-4 text-emerald-600 shrink-0" />,
              activeBg: 'bg-emerald-50/70 border-2 border-emerald-600 ring-2 ring-emerald-500/20 text-slate-900',
              badgeColor: 'text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded-full',
            },
          ]
        : isServiceProviderStore
        ? [
            {
              id: 'operations' as const,
              label: 'Service Store Access Only',
              summary:
                'Services · Basic Charge & T&C · Warranty · Service-Man · Tickets · Quotations · Invoices · Payments',
              icon: <Wrench className="w-4 h-4 text-blue-600 shrink-0" />,
              activeBg: 'bg-blue-50/70 border-2 border-blue-600 ring-2 ring-blue-500/20 text-slate-900',
              badgeColor: 'text-blue-800 bg-blue-100/80 px-2 py-0.5 rounded-full',
            },
          ]
        : [
            {
              id: 'operations' as const,
              label: 'Operations & POS',
              summary: isSuperAdmin
                ? 'Overview · POS · Orders · Counters · SLA'
                : 'Overview · POS · Orders · Counters · Returns',
              icon: <Scan className="w-4 h-4 text-emerald-600 shrink-0" />,
              activeBg: 'bg-emerald-50/70 border-2 border-emerald-600 ring-2 ring-emerald-500/20 text-slate-900',
              badgeColor: 'text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded-full',
            },
            {
              id: 'catalog' as const,
              label: 'Catalogue & Product Studio',
              summary: isSuperAdmin
                ? 'Catalogue · Maha Sale · Catalogue Manager · Approvals · Volumetric'
                : 'Catalogue · Maha Sale · Promotions · Product Studio · Volumetric',
              icon: <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />,
              activeBg: 'bg-indigo-50/70 border-2 border-indigo-600 ring-2 ring-indigo-500/20 text-slate-900',
              badgeColor: 'text-indigo-800 bg-indigo-100/80 px-2 py-0.5 rounded-full',
            },
            {
              id: 'logistics' as const,
              label: 'Stock & Logistics',
              summary: isSuperAdmin
                ? 'Inventory · Transfers · Barcodes · Shiprocket'
                : 'Inventory · Transfers · FBA Request · Pincodes',
              icon: <Truck className="w-4 h-4 text-sky-600 shrink-0" />,
              activeBg: 'bg-sky-50/70 border-2 border-sky-600 ring-2 ring-sky-500/20 text-slate-900',
              badgeColor: 'text-sky-800 bg-sky-100/80 px-2 py-0.5 rounded-full',
            },
            ...(isSuperAdmin
              ? [
                  {
                    id: 'finance' as const,
                    label: 'Finance & Tax',
                    summary: 'Payouts · GST · Discounts · Gateways',
                    icon: <Receipt className="w-4 h-4 text-emerald-600 shrink-0" />,
                    activeBg: 'bg-emerald-50/70 border-2 border-emerald-600 ring-2 ring-emerald-500/20 text-slate-900',
                    badgeColor: 'text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded-full',
                  },
                ]
              : []),
            {
              id: 'settings' as const,
              label: isSuperAdmin ? 'Storefront & Security' : 'Store & Security',
              summary: isSuperAdmin
                ? 'Campaigns · CMS · Logins · 2FA QR · Settings'
                : 'My Store Details · 2FA Authenticator QR · SEO',
              icon: <Settings className="w-4 h-4 text-slate-700 shrink-0" />,
              activeBg: 'bg-slate-100/90 border-2 border-slate-800 ring-2 ring-slate-700/20 text-slate-900',
              badgeColor: 'text-slate-800 bg-slate-200/80 px-2 py-0.5 rounded-full',
            },
          ],
    [isSuperAdmin, isCatalogueManager, isMotherHubRole, isB2bDealerRole, isMarketingPortal, isServiceProviderStore]
  );

  // Enforce Service-Only workspace whenever a Service Store outlet is selected
  useEffect(() => {
    if (isServiceProviderStore) {
      setActiveTab('service_store_hub');
      setMenuGroupFilter('operations');
    }
  }, [isServiceProviderStore, myStoreOutlet?.id]);

  // Sync active category group when activeTab changes programmatically
  useEffect(() => {
    const found = allMenuTabs.find((t) => t.id === activeTab);
    if (found && menuGroupFilter !== 'all' && found.group !== menuGroupFilter) {
      setMenuGroupFilter(found.group as any);
    }
  }, [activeTab]);

  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 py-12 flex items-center justify-center">
          <div className="flex items-center gap-3 text-slate-600 text-sm font-semibold">
            <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <span>Loading management workspace...</span>
          </div>
        </div>
      }
    >
    <div className="max-w-7xl mx-auto px-2.5 sm:px-4 py-3 sm:py-5 no-print w-full max-w-full min-w-0 box-border">
      {/* Lightweight Premium Category-Wise Tab Navigation & Search Panel (Hidden for dedicated HubOS Dashboard role) */}
      {!isMotherHubRole && (
      <div className="bg-linear-to-br from-slate-50/90 via-white to-indigo-50/35 backdrop-blur-md rounded-2xl border border-slate-200/80 shadow-xs p-3.5 sm:p-5 mb-4 sm:mb-6 space-y-3.5 w-full max-w-full min-w-0 box-border">
        {/* Row 1: Search Bar + Active Branch + Category Overview Toggle */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={dashboardSearch}
              onChange={(e) => {
                setDashboardSearch(e.target.value);
                if (activeTab === 'orders') {
                  setOrderSearch(e.target.value);
                }
              }}
              placeholder={
                isSuperAdmin
                  ? 'Search any menu tab, product, SKU, order ID, customer, or barcode...'
                  : isMarketingPortal
                  ? 'Search MahaSale slots, festive campaigns, homepage CMS, SEO, branding, cashback, or staff...'
                  : `Search ${myStoreOutlet?.name || 'store'} menus, products, SKUs, or orders...`
              }
              className="w-full pl-9 pr-9 py-2 bg-white/95 border border-slate-200/90 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 transition-all"
            />
            {dashboardSearch && (
              <button
                type="button"
                onClick={() => {
                  setDashboardSearch('');
                  if (activeTab === 'orders') setOrderSearch('');
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canAdminSwitchStore ? (
              <div className="relative flex-1 sm:flex-initial flex items-center bg-white/95 hover:bg-white text-slate-800 text-xs font-semibold rounded-xl border border-slate-200/90 shadow-2xs transition-all">
                <Building2 className="w-3.5 h-3.5 text-blue-600 ml-3 shrink-0 pointer-events-none" />
                <select
                  aria-label="Select Active Store"
                  value={activeOutlet?.id || activeOutletId}
                  onChange={(e) => setActiveOutletId(e.target.value)}
                  className="appearance-none bg-transparent pl-2 pr-14 py-2 text-xs font-bold text-slate-800 focus:outline-none cursor-pointer w-full sm:max-w-[240px] truncate"
                >
                  {outlets.map((o) => (
                    <option key={o.id} value={o.id} className="bg-white text-slate-900">
                      {o.name} ({o.code})
                    </option>
                  ))}
                </select>
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1 pointer-events-none">
                  <span className="text-slate-300">·</span>
                  <span className="font-mono text-[11px] font-bold text-slate-500">
                    {outlets.length}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </div>
              </div>
            ) : isMotherHubRole ? (
              <button
                type="button"
                onClick={() => {
                  setMenuGroupFilter('logistics');
                  setActiveTab('supply_chain');
                }}
                className="px-3 py-2 rounded-xl bg-white/90 hover:bg-white text-slate-700 text-xs font-semibold flex items-center gap-1.5 border border-slate-200/90 shadow-2xs transition-all cursor-pointer"
              >
                <Boxes className="w-3.5 h-3.5 text-amber-600" />
                <span>{myMotherHub?.shortName || myMotherHub?.name || 'Mother Hub'}</span>
                <span className="text-slate-400">·</span>
                <span className="font-mono text-[11px] text-slate-500">{myMotherHub?.serviceableOutlets?.length || 0} Stores</span>
              </button>
            ) : isMarketingPortal ? (
              <div className="px-3 py-2 rounded-xl bg-linear-to-r from-rose-50 to-indigo-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 border border-rose-200/80 shadow-2xs">
                <Flame className="w-3.5 h-3.5 text-rose-600" />
                <span>MahaSale &amp; Growth Portal</span>
                <span className="text-slate-300">·</span>
                <span className="text-[11px] text-indigo-700 font-extrabold">
                  {isMarketingManager || currentUser.role === 'super_admin' ? 'Portal Head' : 'Marketing Staff'}
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMenuGroupFilter('settings');
                  setActiveTab('my_store');
                }}
                className="px-3 py-2 rounded-xl bg-white/90 hover:bg-white text-slate-700 text-xs font-semibold flex items-center gap-1.5 border border-slate-200/90 shadow-2xs transition-all cursor-pointer"
              >
                <Store className="w-3.5 h-3.5 text-emerald-600" />
                <span>{myStoreOutlet?.name}</span>
                <span className="text-slate-400">·</span>
                <span className="font-mono text-[11px] text-slate-500">{myStoreOutlet?.code}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setMenuGroupFilter(menuGroupFilter === 'all' ? (isMarketingPortal ? 'growth' : 'operations') : 'all')
              }
              className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer shadow-2xs ${
                menuGroupFilter === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white/90 hover:bg-white text-slate-700 border-slate-200/90'
              }`}
            >
              {menuGroupFilter === 'all' ? 'Compact View' : `All Categories (${allMenuTabs.length})`}
            </button>
          </div>
        </div>

        {/* Selected Store Lifecycle & Isolation Bar (ONLY for Admin User in Admin Portal) */}
        {isAdminPortalOnly && myStoreOutlet && (
          <div className="p-2.5 sm:px-3.5 sm:py-2.5 rounded-xl bg-white/95 border border-slate-200/90 shadow-2xs flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-900">
                  Isolated View: {myStoreOutlet.name}
                </span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                  {myStoreOutlet.code}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                    myStoreOutlet.status === 'active'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : myStoreOutlet.status === 'suspended'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {myStoreOutlet.status}
                </span>
                {isServiceProviderStore ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                    Service Store Only Access
                  </span>
                ) : (
                  <>
                    <span className="text-[11px] font-semibold text-slate-600">
                      Open Orders: <strong className="font-mono text-slate-900">{selectedStoreOpenOrdersCount}</strong>
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className="text-[11px] font-semibold text-slate-600">
                      Pending Payments: <strong className="font-mono text-slate-900">{selectedStorePendingPaymentsCount}</strong>
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(selectedStoreOpenOrdersCount > 0 || selectedStorePendingPaymentsCount > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = closeAllStoreOrdersAndPayments(myStoreOutlet.id);
                      setStoreGovernanceFeedback({
                        type: res.success ? 'success' : 'error',
                        message: res.message,
                      });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold transition cursor-pointer"
                  >
                    Close All Orders &amp; Payments
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const res = toggleOutletStatus(myStoreOutlet.id, 'active');
                    setStoreGovernanceFeedback({
                      type: res.success ? 'success' : 'error',
                      message: res.message,
                    });
                  }}
                  disabled={myStoreOutlet.status === 'active'}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    myStoreOutlet.status === 'active'
                      ? 'bg-emerald-600 text-white border-emerald-600 opacity-60 cursor-default'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                  }`}
                >
                  Active
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const res = toggleOutletStatus(myStoreOutlet.id, 'inactive');
                    setStoreGovernanceFeedback({
                      type: res.success ? 'success' : 'error',
                      message: res.message,
                    });
                  }}
                  disabled={myStoreOutlet.status === 'inactive'}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    myStoreOutlet.status === 'inactive'
                      ? 'bg-amber-600 text-white border-amber-600 opacity-60 cursor-default'
                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                  }`}
                >
                  Inactive
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const res = toggleOutletStatus(myStoreOutlet.id, 'suspended');
                    setStoreGovernanceFeedback({
                      type: res.success ? 'success' : 'error',
                      message: res.message,
                    });
                  }}
                  disabled={myStoreOutlet.status === 'suspended'}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    myStoreOutlet.status === 'suspended'
                      ? 'bg-rose-600 text-white border-rose-600 opacity-60 cursor-default'
                      : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200'
                  }`}
                >
                  Suspend
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const res = deleteOutlet(myStoreOutlet.id);
                    setStoreGovernanceFeedback({
                      type: res.success ? 'success' : 'error',
                      message: res.message,
                    });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-rose-700 text-white text-[11px] font-bold transition cursor-pointer"
                >
                  Delete Store
                </button>
              </div>
            </div>

            {storeGovernanceFeedback && (
              <div
                className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 border ${
                  storeGovernanceFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                <span>{storeGovernanceFeedback.message}</span>
                <button
                  type="button"
                  onClick={() => setStoreGovernanceFeedback(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Instant Search Results Strip (when typing in Search Bar) */}
        {searchNormalized && (quickSearchMatchingProducts.length > 0 || quickSearchMatchingOrders.length > 0) && (
          <div className="p-2.5 bg-white/90 rounded-xl border border-slate-200/80 space-y-2 text-xs shadow-2xs">
            {quickSearchMatchingProducts.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-slate-500 text-[11px] mr-1">
                  Matching Products:
                </span>
                {quickSearchMatchingProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setMenuGroupFilter('catalog');
                      setActiveTab('products');
                    }}
                    className="px-2.5 py-1 bg-slate-50/90 hover:bg-blue-50/80 text-slate-800 border border-slate-200/80 rounded-lg font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span className="truncate max-w-[180px]">{p.name}</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-mono text-blue-600 font-semibold">{formatINR(p.dealPrice || p.regularPrice)}</span>
                  </button>
                ))}
              </div>
            )}
            {quickSearchMatchingOrders.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-slate-500 text-[11px] mr-1">
                  Matching Orders:
                </span>
                {quickSearchMatchingOrders.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      setOrderSearch(o.id);
                      setMenuGroupFilter('operations');
                      setActiveTab('orders');
                    }}
                    className="px-2.5 py-1 bg-slate-50/90 hover:bg-emerald-50/80 text-slate-800 border border-slate-200/80 rounded-lg font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span className="font-mono font-semibold text-slate-900">{o.id}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-500">{formatINR(o.finalTotal)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Row 2: Category-Wise Summary Buttons (Lightweight Premium Cards) */}
        <div
          className={`grid grid-cols-2 sm:grid-cols-3 ${
            isMarketingPortal ? 'lg:grid-cols-3' : isSuperAdmin ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
          } gap-2`}
        >
          {categorySummaries.map((cat) => {
            const catTabs = allMenuTabs.filter((t) => t.group === cat.id);
            const isCatSelected = menuGroupFilter === cat.id;
            const hasActiveTabInside = catTabs.some((t) => t.id === activeTab);

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setMenuGroupFilter(cat.id);
                  if (!catTabs.some((t) => t.id === activeTab) && catTabs[0]) {
                    setActiveTab(catTabs[0].id as any);
                  }
                }}
                className={`group text-left p-2.5 sm:p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                  isCatSelected
                    ? `${cat.activeBg} shadow-sm`
                    : hasActiveTabInside
                    ? 'bg-white border-slate-300 shadow-2xs hover:bg-slate-50'
                    : 'bg-white hover:bg-slate-50 border-slate-200/90 shadow-2xs'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 w-full">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-white border border-slate-200/80 shadow-2xs flex items-center justify-center shrink-0">
                      {cat.icon}
                    </span>
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {cat.label}
                    </span>
                  </div>
                  <span className={`text-[10px] font-mono font-semibold shrink-0 ${cat.badgeColor}`}>
                    {catTabs.length}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 truncate w-full pl-0.5">
                  {cat.summary}
                </p>
              </button>
            );
          })}
        </div>

        {/* Row 3: Category-Scoped Sub-Tabs (or Grouped Category Cards when 'all' or searching) */}
        {menuGroupFilter === 'all' || searchNormalized ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
            {categorySummaries.map((cat) => {
              const catTabs = allMenuTabs.filter(
                (t) =>
                  t.group === cat.id &&
                  (!searchNormalized ||
                    t.label.toLowerCase().includes(searchNormalized) ||
                    t.id.toLowerCase().includes(searchNormalized))
              );
              if (catTabs.length === 0) return null;

              return (
                <div
                  key={cat.id}
                  className="p-3 rounded-xl bg-white/85 border border-slate-200/80 shadow-2xs space-y-2"
                >
                  <div className="flex items-center justify-between text-xs border-b border-slate-100 pb-1.5">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      {cat.icon}
                      <span>{cat.label}</span>
                    </span>
                    <span className="text-[11px] text-slate-400 font-mono">
                      {catTabs.length} tabs
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {catTabs.map((tab) => {
                      const isTabActive = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(tab.id as any);
                            setMenuGroupFilter(cat.id);
                          }}
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                            isTabActive
                              ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                              : 'bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border-slate-200/90 shadow-2xs font-medium'
                          }`}
                        >
                          {tab.icon}
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-slate-100/80 p-1.5 rounded-xl border border-slate-200/90 flex flex-wrap items-center gap-1.5">
            {displayedMenuTabs.map((tab) => {
              const isTabActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer min-h-[34px] border ${
                    isTabActive
                      ? 'bg-slate-900 text-white border-slate-900 shadow-sm font-bold ring-1 ring-slate-900/10'
                      : 'bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border-slate-200/90 shadow-2xs font-medium'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* PENDING RIDER RTO ALERT BANNER FOR ADMIN & STORE MANAGERS */}
      {!isMotherHubRole && pendingRtoOrders.length > 0 && (
        <div className="mb-4 bg-gradient-to-r from-rose-600 via-rose-700 to-red-800 text-white rounded-2xl p-4 shadow-lg border border-rose-400/40 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 animate-in fade-in">
          <div className="flex items-start md:items-center gap-3">
            <div className="p-2.5 bg-white/20 rounded-xl shrink-0 mt-0.5 md:mt-0">
              <RotateCcw className="w-5 h-5 text-white animate-spin" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-bold text-sm sm:text-base tracking-tight">
                  {pendingRtoOrders.length} Rider RTO Return Request{pendingRtoOrders.length > 1 ? 's' : ''} Received
                </h4>
                <span className="text-[10px] bg-rose-200 text-rose-950 font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  Store Action Required
                </span>
              </div>
              <p className="text-rose-100 text-xs mt-0.5 max-w-2xl">
                Rider reported delivery failure for order{pendingRtoOrders.length > 1 ? 's' : ''}{' '}
                <strong className="text-white font-mono">{pendingRtoOrders.map((o) => o.id).join(', ')}</strong>.
                Verify reason, accept returned package to store shelf, or reject to instruct re-delivery.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end md:self-auto flex-wrap">
            <button
              type="button"
              onClick={() => {
                setActiveTab('orders');
                setOrderStatusFilter('rto_pending');
              }}
              className="px-3.5 py-2 bg-white text-rose-700 hover:bg-rose-50 font-bold text-xs rounded-xl shadow-xs cursor-pointer transition-colors"
            >
              Filter in Orders ({pendingRtoOrders.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setReviewingRtoOrder(pendingRtoOrders[0]);
                setRtoReviewDecision('approved');
                setRtoReviewNotes('RTO approved. Package received back into store shelf inventory.');
              }}
              className="px-3.5 py-2 bg-rose-950/70 hover:bg-rose-950 text-white font-bold text-xs rounded-xl border border-rose-400/60 cursor-pointer transition-colors flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5 text-rose-300" />
              <span>Review Now</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: OVERVIEW & ANALYTICS */}
      {activeTab === 'overview' && (
        <div className="space-y-4 sm:space-y-6">
          {/* Executive Admin Dashboard Matrix (DEQ, Adjustments, Putaway, Receiving, Active Stores/Sales, Live Visitors, RTO % Store/Day-wise, Day-wise Order P&L, Admin Commission & 15-Day/Daily Cancelled Purge) */}
          {isSuperAdmin && <AdminDashboardMatrix />}

          {/* Financial Performance Section */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-bold text-slate-800 tracking-tight flex items-center gap-2">
                <span>Financial Performance</span>
                <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                  Real-time
                </span>
              </h3>
              <span className="text-[11px] text-slate-500 font-medium hidden sm:inline">
                {metrics.totalOrdersCount} Total Orders
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
              {/* Gross Sales */}
              <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-colors">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
                    Gross Sales
                  </span>
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <DollarSign className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-lg sm:text-2xl font-bold text-slate-900 font-mono tracking-tight mt-1 tabular-nums truncate">
                  {formatINR(metrics.totalRevenue)}
                </div>
                <div className="text-[10px] sm:text-[11px] text-emerald-600 font-semibold flex items-center gap-1 mt-1 truncate">
                  <TrendingUp className="w-3 h-3 shrink-0" />
                  <span>{metrics.totalOrdersCount} orders placed</span>
                </div>
              </div>

              {/* Collected Payments */}
              <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-colors">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
                    Collected Payments
                  </span>
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <CreditCard className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-lg sm:text-2xl font-bold text-emerald-700 font-mono tracking-tight mt-1 tabular-nums truncate">
                  {formatINR(metrics.cashCollected)}
                </div>
                <div className="text-[10px] sm:text-[11px] text-slate-500 font-medium mt-1 truncate">
                  Pending: <span className="font-mono text-slate-700 font-semibold">{formatINR(metrics.totalRevenue - metrics.cashCollected)}</span>
                </div>
              </div>

              {/* Super Admin: Gross Profit / Store Manager: Avg Order */}
              {isSuperAdmin ? (
                <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-colors">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
                      Gross Profit
                    </span>
                    <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                      <TrendingUp className="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <div className="text-lg sm:text-2xl font-bold text-purple-700 font-mono tracking-tight mt-1 tabular-nums truncate">
                    {formatINR(metrics.grossProfit)}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 font-medium mt-1 truncate">
                    COGS: <span className="font-mono">{formatINR(metrics.cogs)}</span>
                  </div>
                </div>
              ) : (
                <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-colors">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
                      Avg Order Value
                    </span>
                    <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                      <Receipt className="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <div className="text-lg sm:text-2xl font-bold text-slate-900 font-mono tracking-tight mt-1 tabular-nums truncate">
                    {metrics.totalOrdersCount > 0
                      ? formatINR(Math.round(metrics.totalRevenue / metrics.totalOrdersCount))
                      : '₹0'}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 font-medium mt-1 truncate">
                    Per completed order
                  </div>
                </div>
              )}

              {/* Super Admin: Stock Valuation / Store Manager: Total SKUs */}
              {isSuperAdmin ? (
                <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-colors">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
                      Stock Valuation
                    </span>
                    <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                      <Package className="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <div className="text-lg sm:text-2xl font-bold text-indigo-700 font-mono tracking-tight mt-1 tabular-nums truncate">
                    {formatINR(metrics.valuationAtSelling)}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 font-medium mt-1 truncate">
                    Cost: <span className="font-mono">{formatINR(metrics.valuationAtCost)}</span>
                  </div>
                </div>
              ) : (
                <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-colors">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
                      Catalog Products
                    </span>
                    <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                      <Package className="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <div className="text-lg sm:text-2xl font-bold text-slate-900 font-mono tracking-tight mt-1 tabular-nums truncate">
                    {products.length} Items
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 font-medium mt-1 truncate">
                    {metrics.lowStockCount} low stock alerts
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Operational Fulfillment Pipeline Section */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-bold text-slate-800 tracking-tight flex items-center gap-2">
                <span>Order Fulfillment Pipeline</span>
                <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                  Tap to filter
                </span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('orders');
                  setOrderStatusFilter('all');
                }}
                className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer flex items-center gap-0.5"
              >
                <span>View All Orders</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
              {/* Awaiting Confirmation */}
              <div
                onClick={() => {
                  setActiveTab('orders');
                  setOrderStatusFilter('awaiting_whatsapp_confirmation');
                }}
                className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/90 shadow-2xs hover:border-amber-300 hover:shadow-xs transition-all cursor-pointer group"
                title="Filter orders awaiting WhatsApp / admin confirmation"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-600 group-hover:text-amber-800 transition-colors truncate">
                    Awaiting Confirm
                  </span>
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-amber-50 text-amber-600 group-hover:bg-amber-100 flex items-center justify-center shrink-0 transition-colors">
                    <Clock className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-xl sm:text-2xl font-black text-amber-900 font-mono tracking-tight mt-1 tabular-nums">
                  {metrics.pendingConfirmationsCount}
                </div>
                <div className="text-[10px] sm:text-[11px] text-amber-700/80 font-medium mt-1 truncate">
                  WhatsApp & checks
                </div>
              </div>

              {/* Packing & Staging Queue */}
              <div
                onClick={() => {
                  setActiveTab('orders');
                  setOrderStatusFilter('packed');
                }}
                className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/90 shadow-2xs hover:border-blue-300 hover:shadow-xs transition-all cursor-pointer group"
                title="Filter orders ready to pack or dispatch"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-600 group-hover:text-blue-800 transition-colors truncate">
                    Packing Queue
                  </span>
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-blue-50 text-blue-600 group-hover:bg-blue-100 flex items-center justify-center shrink-0 transition-colors">
                    <Package className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-xl sm:text-2xl font-black text-blue-900 font-mono tracking-tight mt-1 tabular-nums">
                  {metrics.packingQueueCount}
                </div>
                <div className="text-[10px] sm:text-[11px] text-blue-700/80 font-medium mt-1 truncate">
                  Ready to dispatch
                </div>
              </div>

              {/* Active Courier Dispatches */}
              <div
                onClick={() => {
                  setActiveTab('orders');
                  setOrderStatusFilter('out_for_delivery');
                }}
                className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/90 shadow-2xs hover:border-purple-300 hover:shadow-xs transition-all cursor-pointer group"
                title="Filter orders currently out for delivery"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-600 group-hover:text-purple-800 transition-colors truncate">
                    Out for Delivery
                  </span>
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-purple-50 text-purple-600 group-hover:bg-purple-100 flex items-center justify-center shrink-0 transition-colors">
                    <Truck className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-xl sm:text-2xl font-black text-purple-900 font-mono tracking-tight mt-1 tabular-nums">
                  {metrics.outForDeliveryCount}
                </div>
                <div className="text-[10px] sm:text-[11px] text-purple-700/80 font-medium mt-1 truncate">
                  Courier / Rider
                </div>
              </div>

              {/* RTO Return Requests */}
              <div
                onClick={() => {
                  setActiveTab('orders');
                  setOrderStatusFilter('rto_pending');
                }}
                className={`p-3 sm:p-4 rounded-xl border shadow-2xs transition-all cursor-pointer group ${
                  pendingRtoOrders.length > 0
                    ? 'bg-rose-50/70 border-rose-300 hover:border-rose-400 hover:bg-rose-50'
                    : 'bg-white border-slate-200/90 hover:border-slate-300'
                }`}
                title="Filter pending RTO and return review requests"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`text-[11px] sm:text-xs font-semibold truncate ${
                    pendingRtoOrders.length > 0 ? 'text-rose-900' : 'text-slate-600 group-hover:text-slate-800'
                  }`}>
                    RTO & Returns
                  </span>
                  <div className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                    pendingRtoOrders.length > 0 ? 'bg-rose-200 text-rose-800' : 'bg-slate-100 text-slate-500'
                  }`}>
                    <RotateCcw className={`w-3.5 h-3.5 ${pendingRtoOrders.length > 0 ? 'animate-spin' : ''}`} />
                  </div>
                </div>
                <div className={`text-xl sm:text-2xl font-black font-mono tracking-tight mt-1 tabular-nums ${
                  pendingRtoOrders.length > 0 ? 'text-rose-700' : 'text-slate-900'
                }`}>
                  {pendingRtoOrders.length}
                </div>
                <div className={`text-[10px] sm:text-[11px] font-medium mt-1 truncate ${
                  pendingRtoOrders.length > 0 ? 'text-rose-600 font-semibold' : 'text-slate-400'
                }`}>
                  {pendingRtoOrders.length > 0 ? 'Action required' : 'No pending returns'}
                </div>
              </div>
            </div>
          </div>

          {/* Low Stock Alerts Box */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Critical Inventory & Low-Stock Alerts
                </h3>
              </div>
              <span className="text-xs text-slate-500">
                {metrics.lowStockCount} items low • {metrics.outOfStockCount} out of stock
              </span>
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              {products
                .filter((p) => p.stock.onHand - p.stock.reserved <= p.stock.minStockLevel)
                .map((p) => {
                  const net = p.stock.onHand - p.stock.reserved;
                  return (
                    <div key={p.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-slate-900">{p.name}</span>
                        <span className="text-[11px] text-slate-400 block font-mono">
                          SKU: {p.sku} | Brand: {p.brand}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span
                          className={`font-mono font-bold px-2 py-0.5 rounded text-[11px] ${
                            net <= 0
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {net <= 0 ? 'OUT OF STOCK' : `Only ${net} Left`}
                        </span>
                        {canAdjustInventory ? (
                          <button
                            onClick={() => handleOpenAdjustStock(p)}
                            className="px-2.5 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded font-semibold text-slate-800 cursor-pointer"
                          >
                            Restock
                          </button>
                        ) : (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-500 rounded border border-slate-200">
                            Store Managed
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ORDERS MANAGEMENT */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {/* PENDING STORE APPROVALS FOR OTP DENIED BY CUSTOMER */}
          {(() => {
            const pendingOtpApprovals = orders.filter((o) => o.otpBypassRequest?.status === 'pending_approval');
            if (pendingOtpApprovals.length === 0) return null;
            return (
              <div className="bg-linear-to-r from-amber-50 to-orange-50 border-2 border-amber-400 rounded-2xl p-4 shadow-sm space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-200 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center font-black text-sm">
                      ⚠️
                    </span>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Pending Delivery Approvals ({pendingOtpApprovals.length}) — Customer Denied OTP
                      </h3>
                      <p className="text-[11px] text-amber-900">
                        Rider captured compulsory Proof of Delivery (POD). Store Manager must inspect POD and approve to mark Delivered.
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 bg-amber-200/80 px-2.5 py-1 rounded-full border border-amber-300 self-start sm:self-auto">
                    Action Required
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {pendingOtpApprovals.map((pOrd) => (
                    <div
                      key={pOrd.id}
                      className="bg-white rounded-xl border border-amber-300 p-3 shadow-xs space-y-2.5 flex flex-col justify-between"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-xs text-slate-900">
                            Order #{pOrd.id}
                          </span>
                          <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            {formatINR(pOrd.finalTotal)}
                          </span>
                        </div>

                        <div className="text-[11px] text-slate-600 space-y-0.5">
                          <p>
                            <strong>Customer:</strong> {cleanCustomerName(pOrd.customer.name)}
                          </p>
                          <p>
                            <strong>Rider:</strong> {pOrd.otpBypassRequest?.riderName} ({pOrd.otpBypassRequest?.riderPhone || 'No phone'})
                          </p>
                          <p className="text-slate-500 text-[10px]">
                            {new Date(pOrd.otpBypassRequest?.requestedAt || pOrd.createdAt).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>

                        {pOrd.otpBypassRequest?.podImageUrl && (
                          <div className="pt-1">
                            <span className="text-[10px] font-bold text-slate-500 block mb-1">
                              Compulsory POD Photo:
                            </span>
                            <div
                              onClick={() => setViewingOrderDetail(pOrd)}
                              className="relative rounded-lg overflow-hidden border border-amber-300 bg-black aspect-video max-h-28 flex items-center justify-center cursor-pointer hover:opacity-90 transition-opacity"
                            >
                              <img
                                src={pOrd.otpBypassRequest.podImageUrl}
                                alt="POD Proof"
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                                Click to Inspect
                              </span>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            const res = approveDeliveryWithoutOtp(
                              pOrd.id,
                              'Approved by Store Manager after inspecting compulsory POD photo.'
                            );
                            setRtoActionFeedback({
                              type: res.success ? 'success' : 'error',
                              message: res.message,
                            });
                            setTimeout(() => setRtoActionFeedback(null), 3500);
                          }}
                          className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs cursor-pointer shadow-xs transition-colors flex items-center justify-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setRejectingPodOrderId(pOrd.id);
                            setRejectingPodReason('Unclear POD photo. Collect OTP from customer.');
                          }}
                          className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-bold text-xs cursor-pointer transition-colors"
                        >
                          Reject
                        </button>

                        <button
                          type="button"
                          onClick={() => setViewingOrderDetail(pOrd)}
                          className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer"
                          title="View Full Order Details"
                          aria-label="View Full Order Details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {rejectingPodOrderId === pOrd.id && (
                        <div className="mt-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                          <label className="block text-[11px] font-bold text-rose-900">
                            Rejection reason for rider
                          </label>
                          <input
                            type="text"
                            value={rejectingPodReason}
                            onChange={(e) => setRejectingPodReason(e.target.value)}
                            placeholder="Enter rejection reason..."
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-rose-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-400"
                          />
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setRejectingPodOrderId(null)}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const trimmed = rejectingPodReason.trim();
                                if (!trimmed) return;
                                const res = rejectDeliveryWithoutOtp(pOrd.id, trimmed);
                                setRejectingPodOrderId(null);
                                setRtoActionFeedback({
                                  type: res.success ? 'success' : 'error',
                                  message: res.message,
                                });
                                setTimeout(() => setRtoActionFeedback(null), 3500);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Confirm Reject
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* ================================================================ */}
          {/* COUNTER-BASED PICKUP & 8-DIGIT CODE TERMINAL (CUSTOMER & RIDER) */}
          {/* ================================================================ */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = verifyCounterPickupCode8Digit(counterCode8Input);
                setVerifiedCounterLookup(res);
                if (!res.found) {
                  setCounterFeedback({ type: 'error', message: res.message });
                } else {
                  setCounterFeedback(null);
                }
              }}
              className="flex items-center gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  maxLength={8}
                  value={counterCode8Input}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 8);
                    setCounterCode8Input(val);
                    if (val.length === 8) {
                      setVerifiedCounterLookup(verifyCounterPickupCode8Digit(val));
                    } else {
                      setVerifiedCounterLookup(null);
                    }
                  }}
                  placeholder="Enter 8-digit code..."
                  className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:border-slate-900"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition shrink-0"
              >
                Enter
              </button>
              {verifiedCounterLookup && (
                <button
                  type="button"
                  onClick={() => {
                    setCounterCode8Input('');
                    setVerifiedCounterLookup(null);
                    setCounterFeedback(null);
                  }}
                  className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition shrink-0"
                >
                  Clear
                </button>
              )}
            </form>

            {counterFeedback && (
              <div
                className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
                  counterFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-rose-50 border-rose-300 text-rose-900'
                }`}
              >
                <span>{counterFeedback.message}</span>
                <button
                  type="button"
                  onClick={() => setCounterFeedback(null)}
                  className="text-xs underline ml-3 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Matched Order Handover Card */}
            {verifiedCounterLookup?.found && verifiedCounterLookup.order && (
              <div className="p-4 rounded-xl bg-slate-50 border-2 border-indigo-300 space-y-3">
                {(() => {
                  const matchedOrd =
                    orders.find((o) => o.id === verifiedCounterLookup.order!.id) ||
                    verifiedCounterLookup.order!;
                  const isCustomerMode = verifiedCounterLookup.mode === 'customer_pickup';
                  return (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                isCustomerMode
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-indigo-600 text-white'
                              }`}
                            >
                              {isCustomerMode
                                ? '🛍️ Customer Store Counter Pickup'
                                : '🛵 Rider Counter Parcel Handover'}
                            </span>
                            <span className="font-mono font-black text-sm text-slate-900">
                              Order #{matchedOrd.id}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-mono text-xs font-extrabold border border-amber-300">
                              {matchedOrd.pickupCounterNumber || 'Counter #1'} —{' '}
                              {matchedOrd.pickupCounterName || 'Pickup Desk'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 mt-1">
                            <strong>Store Address:</strong>{' '}
                            {matchedOrd.pickupStoreCompleteAddress ||
                              'Shop 09, Sai Dham Building, Nalasopara East - 401209'}{' '}
                            • <strong>Contact:</strong>{' '}
                            {matchedOrd.pickupStoreContactPerson || 'Imran Siddiqui'} (
                            {matchedOrd.pickupStoreContactPhone || '+91 98390 11223'})
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="text-xs text-slate-500 block">Order Total</span>
                          <span className="text-base font-mono font-black text-slate-900">
                            {formatINR(matchedOrd.finalTotal)}
                          </span>
                        </div>
                      </div>

                      {/* Packet ID, Bag ID, Carton Box ID & Pack Time Summary */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                          <span className="text-[10px] text-slate-500 block font-sans font-bold">
                            PACKET ID
                          </span>
                          <span className="font-black text-indigo-800">
                            {matchedOrd.packetId || 'PKT-482910'}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                          <span className="text-[10px] text-slate-500 block font-sans font-bold">
                            BAG ID
                          </span>
                          <span className="font-black text-amber-800">
                            {matchedOrd.bagId || 'BAG-7731'}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                          <span className="text-[10px] text-slate-500 block font-sans font-bold">
                            CARTON BOX ID
                          </span>
                          <span className="font-black text-sky-800">
                            {matchedOrd.cartonBoxId || 'CTN-9042'}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                          <span className="text-[10px] text-slate-500 block font-sans font-bold">
                            ORDER PACK TIME
                          </span>
                          <span className="font-bold text-slate-800 text-[11px]">
                            {matchedOrd.packedAt
                              ? new Date(matchedOrd.packedAt).toLocaleTimeString('en-IN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : 'Ready at Counter'}
                          </span>
                        </div>
                      </div>

                      {isCustomerMode ? (
                        <div className="p-3.5 rounded-xl bg-emerald-50/90 border border-emerald-300 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <h4 className="text-xs font-extrabold text-emerald-950 uppercase">
                                Customer Counter Payment &amp; Handover Confirmation
                              </h4>
                              <p className="text-[11px] text-emerald-800">
                                Ask customer for payment ({formatINR(matchedOrd.finalTotal)}), select payment mode received, and mark Customer Picked Order.
                              </p>
                            </div>
                            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-white text-emerald-900 border border-slate-200">
                              Code Verified ✓
                            </span>
                          </div>

                          {matchedOrd.customerPickedAtCounter ||
                          matchedOrd.orderStatus === 'delivered' ? (
                            <div className="p-3 rounded-lg bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-between">
                              <span>
                                ✓ Customer Picked Order at {matchedOrd.pickupCounterNumber} • Payment Confirmed ({matchedOrd.counterPaymentConfirmedMode || 'Paid at Counter'})
                              </span>
                              <span>
                                {matchedOrd.customerPickedAt
                                  ? new Date(matchedOrd.customerPickedAt).toLocaleTimeString('en-IN')
                                  : ''}
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                              <div className="flex-1">
                                <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                                  Select Payment Mode Received at Counter
                                </label>
                                <select
                                  value={counterPaymentMode}
                                  onChange={(e) => setCounterPaymentMode(e.target.value)}
                                  className="w-full px-3 py-2 rounded-lg bg-white border border-emerald-400 text-xs font-bold text-slate-900"
                                >
                                  <option value="Cash at Counter">Cash at Counter</option>
                                  <option value="UPI / QR Scan at Counter">UPI / QR Scan at Counter</option>
                                  <option value="Card / POS Machine">Card / POS Machine</option>
                                  <option value="Already Prepaid Online (Verified)">
                                    Already Prepaid Online (Verified)
                                  </option>
                                </select>
                              </div>

                              <label className="flex items-center gap-2 text-xs font-bold text-emerald-950 pt-4 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={counterPaymentConfirmedCheck}
                                  onChange={(e) => setCounterPaymentConfirmedCheck(e.target.checked)}
                                  className="w-4 h-4 accent-emerald-600 rounded"
                                />
                                <span>Confirm Received {formatINR(matchedOrd.finalTotal)}</span>
                              </label>

                              <button
                                type="button"
                                disabled={!counterPaymentConfirmedCheck}
                                onClick={() => {
                                  const res = completeCustomerCounterPickup({
                                    orderId: matchedOrd.id,
                                    code8Digit:
                                      matchedOrd.customerPickupCode8Digit || counterCode8Input,
                                    paymentMode: counterPaymentMode,
                                    collectedAmount: matchedOrd.finalTotal,
                                    staffName: `${currentUser.name} (${currentRole})`,
                                  });
                                  setCounterFeedback({
                                    type: res.success ? 'success' : 'error',
                                    message: res.message,
                                  });
                                }}
                                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer transition shadow-xs shrink-0 mt-2 sm:mt-4"
                              >
                                ✓ Confirm Payment &amp; Mark Customer Picked Order
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="p-3.5 rounded-xl bg-indigo-50/90 border border-indigo-300 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <h4 className="text-xs font-extrabold text-indigo-950 uppercase">
                                Rider Counter Parcel Handover (8-Digit Code Verified)
                              </h4>
                              <p className="text-[11px] text-indigo-800">
                                Assigned Rider: <strong>{matchedOrd.deliveryStaffName || 'In-House Rider'}</strong> • Hand over Packet <strong>{matchedOrd.packetId || 'PKT-482910'}</strong> (Bag: {matchedOrd.bagId || 'BAG-7731'}, Box: {matchedOrd.cartonBoxId || 'CTN-9042'}). Rider will enter last 4 digits of Packet ID (<strong>{(matchedOrd.packetId || '2910').slice(-4)}</strong>) to start delivery.
                              </p>
                            </div>
                            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-white text-slate-900 border border-slate-200 shrink-0">
                              Code Verified ✓
                            </span>
                          </div>

                          {matchedOrd.counterDispatchedToRiderAt ? (
                            <div className="p-3 rounded-lg bg-indigo-600 text-white text-xs font-extrabold flex items-center justify-between">
                              <span>
                                ✓ Parcel Marked Dispatched from {matchedOrd.pickupCounterNumber || 'Counter #2'}! Rider can now enter last 4 digits ({(matchedOrd.packetId || '2910').slice(-4)}) in Rider Portal.
                              </span>
                              <span>
                                {new Date(matchedOrd.counterDispatchedToRiderAt).toLocaleTimeString(
                                  'en-IN'
                                )}
                              </span>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end">
                              <button
                                type="button"
                                onClick={() => {
                                  const res = dispatchOrderToRiderAtCounter({
                                    orderId: matchedOrd.id,
                                    code8Digit:
                                      matchedOrd.riderPickupCode8Digit || counterCode8Input,
                                    staffName: `${currentUser.name} (${currentRole})`,
                                  });
                                  setCounterFeedback({
                                    type: res.success ? 'success' : 'error',
                                    message: res.message,
                                  });
                                }}
                                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer transition shadow-xs"
                              >
                                ✓ Verify 8-Digit Rider Code &amp; Mark Dispatched from Counter
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
            {/* Filter Bar */}
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search orders by ID, customer name, mobile..."
                  className="w-full text-xs px-3 py-1.5 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {verifyingPaymentOrders.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setOrderStatusFilter(orderStatusFilter === 'payment_verifying' ? 'all' : 'payment_verifying')
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 border transition-all ${
                      orderStatusFilter === 'payment_verifying'
                        ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                        : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Verifying Payment ({verifyingPaymentOrders.length})</span>
                  </button>
                )}

                {pendingRtoOrders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setOrderStatusFilter(orderStatusFilter === 'rto_pending' ? 'all' : 'rto_pending')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer flex items-center gap-1.5 border transition-all ${
                      orderStatusFilter === 'rto_pending'
                        ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                        : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300 animate-pulse'
                    }`}
                    title="Filter and review pending RTO failure return requests"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>⚠️ RTO Requests ({pendingRtoOrders.length})</span>
                  </button>
                )}

                <span className="text-xs text-slate-500">Status:</span>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 cursor-pointer font-medium"
                >
                  <option value="all">All Statuses ({scopedOrders.length})</option>
                  <option value="payment_verifying">Verifying Payment ({verifyingPaymentOrders.length})</option>
                  <option value="in_progress">In Progress</option>
                  <option value="rto_pending">⚠️ RTO Pending Store Approval ({pendingRtoOrders.length})</option>
                  <option value="awaiting_whatsapp_confirmation">Awaiting WhatsApp</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="packed">Packed</option>
                  <option value="assigned_to_delivery">Assigned to Rider</option>
                  <option value="out_for_delivery">Out for Delivery</option>
                  <option value="delivered">Delivered</option>
                  <option value="returned">Returned to Store (RTO Completed)</option>
                  <option value="partially_cancelled">Partially Cancelled (Shortage/Damage)</option>
                  <option value="cancelled">Cancelled</option>
                </select>

                <span className="text-xs text-slate-500">Tier:</span>
                <select
                  value={customerSegmentFilter}
                  onChange={(e) => setCustomerSegmentFilter(e.target.value as any)}
                  className="text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 cursor-pointer font-medium"
                >
                  <option value="all">All Tiers</option>
                  <option value="A">Tier A: Good VIP</option>
                  <option value="B">Tier B: Standard</option>
                  <option value="C">Tier C: Caution</option>
                  <option value="D">Tier D: Fraud (COD Blocked)</option>
                </select>

                <button
                  type="button"
                  onClick={handleExportOrdersCsv}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {/* Orders Table — Customer Name & Product Name hidden on outer list; shown inside Order Detail */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] border-b border-slate-200">
                    <th className="py-3 px-3 whitespace-nowrap">Order ID</th>
                    <th className="py-3 px-3 whitespace-nowrap">Date &amp; Time</th>
                    <th className="py-3 px-3 whitespace-nowrap">Status</th>
                    <th className="py-3 px-3">Delivery Area &amp; Tier</th>
                    <th className="py-3 px-3">Order Items</th>
                    <th className="py-3 px-3 whitespace-nowrap">Amount</th>
                    <th className="py-3 px-3 whitespace-nowrap">Payment</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => setViewingOrderDetail(order)}
                          className="font-mono font-black text-blue-600 hover:text-blue-800 text-xs sm:text-sm hover:underline cursor-pointer block whitespace-nowrap"
                          title="Click to open order and view customer & product details"
                        >
                          {order.id}
                        </button>
                      </td>

                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                        <span className="font-semibold block text-slate-900">
                          {new Date(order.createdAt).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(order.createdAt).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: true,
                          })}
                        </span>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1.5">
                          <span
                            className={`text-[11px] font-bold px-2.5 py-1 rounded-full border uppercase tracking-wider inline-block ${
                              order.orderStatus === 'delivered'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : order.orderStatus === 'out_for_delivery' || order.orderStatus === 'assigned_to_delivery'
                                ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                : order.orderStatus === 'packed' || order.orderStatus === 'confirmed' || order.orderStatus === 'in_progress'
                                ? 'bg-blue-50 text-blue-800 border-blue-200'
                                : order.orderStatus === 'cancelled' || order.orderStatus === 'returned'
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {order.orderStatus === 'payment_verifying'
                              ? 'VERIFYING PAYMENT'
                              : order.orderStatus.replace(/_/g, ' ')}
                          </span>

                          {/* Payment Mode & Quick Automation Action right under Status for Mobile */}
                          {order.paymentMethod === 'cod' && !order.isPartialPrepaidCod ? (
                            <>
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                                COD: Rider Collects at Doorstep
                              </span>
                              {!order.assignedPackerId &&
                                ['pending', 'confirmed'].includes(order.orderStatus) && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingOrderConfirmation({ order, step: 'order' })
                                    }
                                    className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-extrabold shadow-2xs cursor-pointer transition"
                                  >
                                    Confirm Order &amp; Assign Packer
                                  </button>
                                )}
                            </>
                          ) : (
                            <>
                              <span className="text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                                {order.isPartialPrepaidCod
                                  ? 'Partial Prepaid + Partial COD'
                                  : `Full Prepaid (${order.paymentMethod.replace(/_/g, ' ').toUpperCase()})`}
                              </span>
                              {(order.paymentStatus === 'verifying' ||
                                order.orderStatus === 'payment_verifying') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingOrderConfirmation({ order, step: 'payment' })
                                  }
                                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[10px] font-extrabold shadow-2xs cursor-pointer transition"
                                >
                                  1st: Verify Payment Screenshot
                                </button>
                              )}
                              {order.paymentStatus === 'verified_paid' &&
                                !order.assignedPackerId &&
                                ['pending', 'confirmed'].includes(order.orderStatus) && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingOrderConfirmation({ order, step: 'order' })
                                    }
                                    className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-extrabold shadow-2xs cursor-pointer transition"
                                  >
                                    2nd: Confirm Order &amp; Assign Packer
                                  </button>
                                )}
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        {(() => {
                          const cSegment: CustomerSegment =
                            order.customer.segment || getCustomerSegment(order.customer.phone || order.userId);
                          const cConfig = CUSTOMER_SEGMENT_CONFIGS[cSegment] || CUSTOMER_SEGMENT_CONFIGS.A;
                          return (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded-full border ${cConfig.badgeClass}`}
                                title={`${cConfig.name}: ${cConfig.summary}`}
                              >
                                Tier {cSegment}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-700 truncate max-w-[140px]">
                                {order.customer.area || order.customer.pincode}
                              </span>
                            </div>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => setViewingOrderDetail(order)}
                          className="text-[10px] font-bold text-blue-600 hover:underline mt-0.5 block cursor-pointer"
                        >
                          View customer inside order →
                        </button>
                        {(order.assignedPackerName || order.deliveryStaffName) && (
                          <div className="flex items-center gap-1 flex-wrap mt-1">
                            {order.assignedPackerName && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200" title={`Assigned Packer: ${order.assignedPackerName}`}>
                                📦 {order.assignedPackerName}
                              </span>
                            )}
                            {order.deliveryStaffName && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200" title={`Assigned Rider: ${order.deliveryStaffName}`}>
                                🛵 {order.deliveryStaffName}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 max-w-xs">
                        {(() => {
                          const totalUnits = order.items.reduce(
                            (sum, i) => sum + (i.activeQuantity !== undefined ? i.activeQuantity : i.quantity),
                            0
                          );
                          return (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-mono font-bold text-[11px] border border-slate-200">
                                📦 {totalUnits} {totalUnits === 1 ? 'Unit' : 'Units'} ({order.items.length} {order.items.length === 1 ? 'Item' : 'Items'})
                              </span>
                              {order.pickupCounterNumber && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 font-mono font-bold text-[10px] border border-amber-200 ml-1">
                                  🏪 {order.pickupCounterNumber}
                                </span>
                              )}
                              {order.packetId && (
                                <div className="flex flex-wrap gap-1 text-[10px] font-mono mt-0.5">
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold">
                                    {order.packetId}
                                  </span>
                                  {order.bagId && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                      {order.bagId}
                                    </span>
                                  )}
                                  {order.cartonBoxId && (
                                    <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200">
                                      {order.cartonBoxId}
                                    </span>
                                  )}
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() => setViewingOrderDetail(order)}
                                className="text-[10px] font-bold text-blue-600 hover:underline block cursor-pointer"
                              >
                                View product names inside order →
                              </button>
                            </div>
                          );
                        })()}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-mono font-bold text-slate-900 block text-xs sm:text-sm">
                          {formatINR(order.finalTotal)}
                        </span>
                        {order.prepaidDiscount && order.prepaidDiscount > 0 ? (
                          <span className="text-[10px] text-emerald-700 font-semibold block">
                            Prepaid: -{formatINR(order.prepaidDiscount)}
                          </span>
                        ) : null}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="uppercase text-[10px] font-semibold block text-slate-600">
                          {order.paymentMethod.replace(/_/g, ' ')}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded inline-block ${
                            order.paymentStatus === 'verified_paid' || order.paymentStatus === 'paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : order.paymentStatus === 'verifying' || order.orderStatus === 'payment_verifying'
                              ? 'bg-amber-100 text-amber-800 border border-amber-300'
                              : order.paymentStatus === 'failed'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {order.paymentStatus === 'verified_paid' || order.paymentStatus === 'paid'
                            ? 'PAID'
                            : order.paymentStatus === 'verifying' || order.orderStatus === 'payment_verifying'
                            ? 'VERIFYING'
                            : order.paymentStatus === 'failed'
                            ? 'FAILED'
                            : 'PENDING'}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {/* Full Screen View Button */}
                          <button
                            type="button"
                            onClick={() => setViewingOrderDetail(order)}
                            className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold text-xs cursor-pointer flex items-center gap-1 shadow-xs transition-colors"
                            title="View order in full screen"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Details</span>
                          </button>

                          {/* If OTP bypass requested, show immediate Review POD button */}
                          {order.otpBypassRequest?.status === 'pending_approval' ? (
                            <button
                              type="button"
                              onClick={() => setViewingOrderDetail(order)}
                              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg font-black text-xs cursor-pointer flex items-center gap-1 shadow-xs animate-pulse"
                              title="Customer denied OTP! Store review and POD approval required."
                            >
                              <span>⚠️ Review POD</span>
                            </button>
                          ) : order.orderStatus === 'packed' ? (
                            <button
                              type="button"
                              onClick={() => setDispatchingOrder(order)}
                              className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs cursor-pointer flex items-center gap-1 shadow-xs"
                              title="Dispatch order via Express 3P Partner or In-House Rider"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              <span>Dispatch</span>
                            </button>
                          ) : (
                            <span
                              className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200"
                              title="Packing and order status updates are managed strictly via WMS Desk & Rider Handover"
                            >
                              WMS Managed
                            </span>
                          )}

                          {/* Print Invoice */}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOrderForModal(order);
                              setActiveModal('invoice');
                            }}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors"
                            title="Print Invoice"
                          >
                            <Printer className="w-4 h-4" />
                          </button>

                          {/* View in FulfillmentOS Picklist Station (COCO stores & Super Admin only) */}
                          {(isSuperAdmin || isCocoStore) && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedWmsOrderId(order.id);
                                setActiveTab('wms_coco');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold cursor-pointer transition-colors"
                              title="Open in FullfilmentOS"
                            >
                              <Boxes className="w-3.5 h-3.5 text-emerald-600" />
                              <span>FullfilmentOS</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: RETURNS, REFUNDS & EXCHANGES */}
      {activeTab === 'returns_refunds' && (
        <ReturnRefundManager />
      )}

      {/* TAB: FULFILLMENTOS WAREHOUSE MANAGEMENT SYSTEM (STRICTLY COCO STORES + SUPER ADMIN) */}
      {activeTab === 'wms_coco' && (
        isSuperAdmin || isCocoStore ? (
          <WmsStation
            initialOrderId={selectedWmsOrderId}
            onBackToAdmin={() => {
              setSelectedWmsOrderId(null);
              setActiveTab('orders');
            }}
          />
        ) : (
          <div className="bg-white rounded-2xl border border-amber-200 p-6 sm:p-8 shadow-xs max-w-2xl mx-auto text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
              <Boxes className="w-6 h-6" />
            </div>
            <div>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-black uppercase">
                {myStoreOutlet?.ownershipModel || 'Partner'} Store Access Rule
              </span>
              <h3 className="text-lg font-extrabold text-slate-900 mt-2">
                FullfilmentOS is Exclusive to COCO Stores
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                <strong>{myStoreOutlet?.name}</strong> operates under <strong>{myStoreOutlet?.ownershipModel}</strong>. To fulfill and sell inventory through FullfilmentOS, send stock via an <strong>FBA Inbound Request to HubOS</strong> for receiving, Auto-GRN, and pallet putaway.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('supply_chain')}
              className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold cursor-pointer shadow-xs"
            >
              Raise FBA Request to HubOS
            </button>
          </div>
        )
      )}

      {/* TAB 3: INVENTORY & STOCK MOVEMENTS */}
      {activeTab === 'inventory' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Real-Time Inventory & Reservation Matrix
                </h3>
                <p className="text-xs text-slate-500">
                  Available Stock = On-Hand Stock − Reserved Stock (Oversell Protection)
                </p>
              </div>
              {!canAdjustInventory && (
                <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                  🔒 Read-Only: Admin &amp; Catalogue Manager Cannot Adjust Store Inventory
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
                    <th className="py-2.5 px-3">Product Name</th>
                    <th className="py-2.5 px-3">SKU</th>
                    <th className="py-2.5 px-3 text-right">Current Sale Price</th>
                    <th className="py-2.5 px-3 text-right">Comm. &amp; Charges</th>
                    <th className="py-2.5 px-3 text-right">Final Settlement / Unit</th>
                    <th className="py-2.5 px-3 text-center">On-Hand</th>
                    <th className="py-2.5 px-3 text-center">Reserved</th>
                    <th className="py-2.5 px-3 text-center">Available</th>
                    <th className="py-2.5 px-3 text-center">Min Level</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {scopedProducts.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-500 text-xs">
                        No store inventory items found for {myStoreOutlet?.name || 'this store'} yet. Add stock via {isCocoStore ? 'FullfilmentOS Bin Audit / Putaway' : 'HubOS FBA Inbound'} or list products for this store.
                      </td>
                    </tr>
                  ) : (
                    scopedProducts.map((p) => {
                      const storeStock = getStoreStockForProduct(p);
                      const onHandStock = storeStock.onHand;
                      const reservedStock = storeStock.reserved;
                      const available = onHandStock - reservedStock;
                      const isLow = available <= p.stock.minStockLevel;
                      const storeListing = p.sellerListings?.find(
                        (sl) => sl.outletId === (myStoreOutlet?.id || activeOutletId)
                      );
                      const priceInfo = getEffectiveProductSalePrice(p, storeListing);
                      const settlement = calculateUnitSettlement({
                        salePrice: priceInfo.effectivePrice,
                        regularPrice: priceInfo.regularPrice,
                        isPromoOrSalePrice: priceInfo.isPromoOrSalePrice,
                        promoLabel: priceInfo.promoLabel,
                        categoryId: p.categoryId,
                        outletCommissionRate: myStoreOutlet?.commissionRate,
                        chargeSettings: storeChargeSettings,
                      });

                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-3 px-3">
                          <span className="font-semibold text-slate-900">{p.name}</span>
                          <span className="text-[10px] text-slate-400 block">{p.brand}</span>
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-600">{p.sku}</td>
                        <td className="py-3 px-3 text-right">
                          <span className="font-mono font-bold text-slate-900 block">
                            {formatINR(settlement.salePrice)}
                          </span>
                          {settlement.isPromoOrSalePrice && (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[9px] font-extrabold">
                              Promo Sale Price
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span className="font-mono font-bold text-rose-700 block">
                            -{formatINR(settlement.totalDeductions)}
                          </span>
                          <span className="text-[9px] text-slate-500 block font-mono">
                            Comm {settlement.commissionPercent}% ({formatINR(settlement.commissionAmount)}) + Fees {formatINR(settlement.platformCharge + settlement.handlingCharge)}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span className="inline-block px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 font-mono font-black text-emerald-800">
                            {formatINR(settlement.finalSettlementAmount)}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-semibold">{onHandStock}</td>
                        <td className="py-3 px-3 text-center font-mono text-amber-600 font-semibold">
                          {reservedStock}
                        </td>
                        <td className="py-3 px-3 text-center font-mono">
                          <span
                            className={`px-2 py-0.5 rounded font-bold ${
                              available <= 0
                                ? 'bg-rose-100 text-rose-800'
                                : isLow
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {available}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-mono text-slate-500">
                          {p.stock.minStockLevel}
                        </td>
                        <td className="py-3 px-3 text-right">
                          {canAdjustInventory ? (
                            <button
                              onClick={() => handleOpenAdjustStock(p)}
                              className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded text-[11px] font-semibold cursor-pointer"
                            >
                              Adjust Stock
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-500 border border-slate-200 rounded text-[10px] font-bold">
                              🔒 Store Only
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Stock Movements Audit Trail */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="p-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">
                Stock Movements Audit Log (Atomic Ledger)
              </h3>
              <p className="text-xs text-slate-500">
                Tracks every stock receipt, reservation, sale, and adjustment with author details.
              </p>
            </div>

            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200 sticky top-0">
                    <th className="py-2.5 px-3">Timestamp</th>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3 text-center">Qty</th>
                    <th className="py-2.5 px-3 text-center">Before → After</th>
                    <th className="py-2.5 px-3">Reference / Note</th>
                    <th className="py-2.5 px-3">Staff</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedStockMovements.map((sm) => (
                    <tr key={sm.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 text-slate-500 text-[11px] font-mono">
                        {new Date(sm.timestamp).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: '2-digit',
                          month: 'short',
                        })}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{sm.productName}</td>
                      <td className="py-2.5 px-3">
                        <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-800">
                          {sm.type.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold">{sm.quantity}</td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-600">
                        {sm.previousStock} → {sm.newStock}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 text-[11px]">
                        {sm.note} {sm.referenceId && `(${sm.referenceId})`}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 text-[11px]">{sm.staffName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PRODUCTS & MARGINS */}
      {activeTab === 'products' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-900">
                  {isCatalogueManager
                    ? 'Catalogue Manager — Master Product Catalogue & Store Approvals'
                    : isSuperAdmin
                    ? 'Product Catalogue & Multi-Seller Price Comparison'
                    : `${myStoreOutlet?.name || 'Store'} — Product Catalogue & Stock`}
                </h3>
                {pendingApprovalsCount > 0 && isCatalogueOrAdmin && (
                  <span className="text-[10px] font-bold bg-amber-500 text-slate-950 px-2 py-0.5 rounded-full">
                    {pendingApprovalsCount} Store Submission{pendingApprovalsCount > 1 ? 's' : ''} Pending Approval
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {isCatalogueManager
                  ? 'Create and edit products, and approve or reject new products and edits submitted by stores. Inventory adjustment is disabled.'
                  : isSuperAdmin
                  ? 'Master product catalogue and store offers. Store inventory adjustments are restricted for Admin.'
                  : 'Create or edit products for your store — any store creation or edit is sent to the Catalogue Manager for approval.'}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {isCatalogueOrAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => downloadProductsXlsx(products, categories)}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                    title="Download all products as an Excel (.xlsx) file"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download XLSX</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setXlsxModalTab('products')}
                    className="px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-300 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                    title="Upload Products or Categories via Excel (.xlsx) or download formatted templates"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
                    <span>Upload / Bulk XLSX</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowApprovalsModal(true)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                      pendingApprovalsCount > 0
                        ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300'
                        : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                    <span>Approvals Queue ({pendingApprovalsCount})</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setActiveTab('cost_manage_engine')}
                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                title="Open Store-Wise Cost Manage Engine (Purchase Price, Landed Price, Selling/Sale Price & Min/Max Discount Guardrails)"
              >
                <Calculator className="w-3.5 h-3.5 text-emerald-600" />
                <span>Cost Manage Engine (P&amp;L)</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('categories_mgmt')}
                className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                title="Open Category-Based Product Listing Formats to upload by category format or manage templates"
              >
                <FolderTree className="w-3.5 h-3.5 text-indigo-600" />
                <span>📋 Category Formats</span>
              </button>

              <button
                type="button"
                onClick={() => setShowStandaloneVolumetricModal(true)}
                className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                title="Open Volumetric (Dimensional) Weight Calculator for couriers"
              >
                <span>📐 Volumetric Calculator</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setProductForAiEdit(null);
                  setShowAiProductModal(true);
                }}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold shadow-2xs cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Upload / Relist Product</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setProductForAiEdit(null);
                  setShowAiProductModal(true);
                }}
                className="px-3.5 py-1.5 bg-linear-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>✨ Catalogue Manager Upload</span>
              </button>
            </div>
          </div>

          {/* Warranty / Non-Warranty Filter Strip */}
          {(() => {
            const warrantyCount = scopedProducts.filter(
              (prod) => resolveProductWarrantyPolicy(prod).isWarrantyApplicable
            ).length;
            const nonWarrantyCount = scopedProducts.length - warrantyCount;
            return (
              <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between flex-wrap gap-2 text-xs">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-500 mr-1">Filter:</span>
                  {(
                    [
                      { id: 'all', label: `All Products (${scopedProducts.length})` },
                      { id: 'warranty', label: `Warranty (${warrantyCount})` },
                      { id: 'non_warranty', label: `Non-Warranty (${nonWarrantyCount})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setProductWarrantyFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                        productWarrantyFilter === f.id
                          ? f.id === 'warranty'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : f.id === 'non_warranty'
                            ? 'bg-slate-800 text-white border-slate-800'
                            : 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-slate-500">
                  Warranty details &amp; returnability auto-sync into product descriptions during onboarding.
                </span>
              </div>
            );
          })()}

          {/* MOBILE VIEW: High-Clarity Responsive Product Cards */}
          <div className="block md:hidden p-3 space-y-3 bg-slate-100/60">
            {scopedProducts
              .filter((p) => {
                if (productWarrantyFilter === 'all') return true;
                const hasW = resolveProductWarrantyPolicy(p).isWarrantyApplicable;
                return productWarrantyFilter === 'warranty' ? hasW : !hasW;
              })
              .map((p) => {
              const currentPrice = p.dealPrice || p.regularPrice;
              const storeStock = getStoreStockForProduct(p);
              const availableStock = Math.max(0, storeStock.onHand - storeStock.reserved);
              const discountPct = p.mrp > currentPrice ? Math.round(((p.mrp - currentPrice) / p.mrp) * 100) : 0;

              return (
                <div
                  key={p.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
                >
                  {/* Top Row: Thumbnail + Product Name + Stock */}
                  <div className="flex items-start gap-3">
                    <img
                      src={p.images[0] || 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=400&q=80'}
                      alt={p.name}
                      className="w-14 h-14 object-contain rounded-xl bg-slate-50 p-1 border border-slate-200 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {p.brand && (
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                            {p.brand}
                          </span>
                        )}
                        <span className="text-slate-300">•</span>
                        <span className="text-[10px] text-slate-400 capitalize">
                          {p.categoryId.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <h4
                        onClick={() => setEditingProductFullScreen(p)}
                        className="font-bold text-slate-900 text-xs sm:text-sm leading-tight hover:text-blue-600 cursor-pointer transition-colors mt-0.5"
                      >
                        {p.name}
                      </h4>
                      <div className="text-[11px] font-mono text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
                        <span>SKU: {p.sku}</span>
                        {(() => {
                          const eans = getProductEans(p);
                          if (eans.length === 0) {
                            return (
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[10px]">
                                EAN Missing
                              </span>
                            );
                          }
                          return (
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 font-bold text-[10px]">
                              EAN: {eans.join(', ')}
                            </span>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Prominent Stock Badge */}
                    <div className="shrink-0 text-right">
                      <span
                        className={`text-[11px] font-black px-2.5 py-1 rounded-full border inline-block whitespace-nowrap ${
                          availableStock > 5
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : availableStock > 0
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-rose-50 text-rose-800 border-rose-200'
                        }`}
                      >
                        {availableStock > 0 ? `📦 ${availableStock} in stock` : '❌ Out of stock'}
                      </span>
                    </div>
                  </div>

                  {/* Pricing & Badges Bar */}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 flex-wrap gap-2">
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm sm:text-base font-black font-mono text-slate-900">
                        {formatINR(currentPrice)}
                      </span>
                      {p.mrp > currentPrice && (
                        <span className="text-xs font-mono text-slate-400 line-through">
                          {formatINR(p.mrp)}
                        </span>
                      )}
                      {discountPct > 0 && (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                          {discountPct}% OFF
                        </span>
                      )}
                    </div>

                    {/* JE Assured Pill */}
                    {p.isJeAssured ? (
                      <button
                        type="button"
                        onClick={() => setJeAssuredModalProduct(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-2xs cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-slate-950" />
                        <span>JE Assured Active</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setJeAssuredModalProduct(p)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 hover:bg-amber-50 text-slate-600 hover:text-amber-800 border border-slate-200 cursor-pointer"
                      >
                        <ShieldCheck className="w-3 h-3 text-slate-400" />
                        <span>Request JE Assured</span>
                      </button>
                    )}
                  </div>

                  {/* Action Buttons Row */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditingProductFullScreen(p)}
                      className="py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-slate-300" />
                      <span>Edit Info</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setJeAssuredModalProduct(p)}
                      className="py-2 px-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-all"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-slate-950" />
                      <span>JE Assured</span>
                    </button>
                  </div>

                  {/* Secondary actions */}
                  <div className="flex items-center justify-between text-[11px] pt-1 text-slate-500 flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setProductForVariantsEdit(p);
                        setShowVariantsModal(true);
                      }}
                      className="font-medium text-blue-600 hover:underline cursor-pointer"
                    >
                      📐 Variants &amp; Dimensions
                    </button>
                    <button
                      type="button"
                      onClick={() => setMultiSellerModalProduct(p)}
                      className="font-medium text-indigo-600 hover:underline cursor-pointer"
                    >
                      🏬 Multi-Seller Offers
                    </button>
                    {isCatalogueOrAdmin && (
                      deletingProductId === p.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const res = deleteProduct(p.id);
                              setDeletingProductId(null);
                              setRtoActionFeedback({
                                type: res.success ? 'success' : 'error',
                                message: res.message,
                              });
                              setTimeout(() => setRtoActionFeedback(null), 3500);
                            }}
                            className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingProductId(null)}
                            className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDeletingProductId(p.id)}
                          className="font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* DESKTOP VIEW: Clean Table with Whitespace-Nowrap & Proper Padding */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] border-b border-slate-200">
                  <th className="py-3 px-3 whitespace-nowrap">Product</th>
                  <th className="py-3 px-3 whitespace-nowrap">EAN Number(s)</th>
                  <th className="py-3 px-3 whitespace-nowrap">Category</th>
                  <th className="py-3 px-3 whitespace-nowrap">Price &amp; MRP</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Available Stock</th>
                  <th className="py-3 px-3 whitespace-nowrap">JE Assured</th>
                  <th className="py-3 px-3 whitespace-nowrap">Sellers &amp; Offers</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {scopedProducts
                  .filter((p) => {
                    if (productWarrantyFilter === 'all') return true;
                    const hasW = resolveProductWarrantyPolicy(p).isWarrantyApplicable;
                    return productWarrantyFilter === 'warranty' ? hasW : !hasW;
                  })
                  .map((p) => {
                  const currentPrice = p.dealPrice || p.regularPrice;
                  const storeStock = getStoreStockForProduct(p);
                  const availableStock = Math.max(0, storeStock.onHand - storeStock.reserved);
                  const wp = resolveProductWarrantyPolicy(p);

                  const sellers = p.sellerListings && p.sellerListings.length > 0
                    ? p.sellerListings
                    : [
                        {
                          id: 'sl-default',
                          sellerId: 'out_hazratganj',
                          sellerName: 'Hazratganj Flagship Store',
                          sellingPrice: currentPrice,
                          mrp: p.mrp,
                          purchaseCost: p.purchaseCost,
                          stock: p.stock.onHand,
                          isAvailable: true,
                          deliveryPromiseHours: 4,
                          lastUpdated: '',
                        },
                      ];

                  const sellerPrices = sellers.map((s) => s.sellingPrice);
                  const minSellerPrice = Math.min(...sellerPrices);
                  const maxSellerPrice = Math.max(...sellerPrices);

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Product Name, Image & SKU */}
                      <td className="py-3 px-3 min-w-[240px]">
                        <div className="flex items-center gap-3">
                          <img
                            src={p.images[0] || 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=400&q=80'}
                            alt={p.name}
                            className="w-11 h-11 object-contain rounded-xl bg-slate-50 p-1 border border-slate-200 shrink-0"
                          />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setEditingProductFullScreen(p)}
                              className="font-bold text-slate-900 text-xs sm:text-sm hover:text-blue-600 block text-left truncate max-w-[280px] cursor-pointer"
                              title="Click to edit product info in full screen"
                            >
                              {p.name}
                            </button>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 flex-wrap">
                              {p.brand && <span className="font-semibold text-slate-700">{p.brand}</span>}
                              <span>•</span>
                              <span className="font-mono text-slate-400">SKU: {p.sku}</span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase border ${
                                  wp.isWarrantyApplicable
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-slate-100 text-slate-600 border-slate-300'
                                }`}
                              >
                                {wp.isWarrantyApplicable ? `Warranty: ${wp.warrantyTimeFrame}` : 'Non-Warranty'}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase border ${
                                  wp.openBoxDeliveryEnabled
                                    ? 'bg-amber-50 text-amber-900 border-amber-300'
                                    : wp.isReturnable
                                    ? 'bg-blue-50 text-blue-800 border-blue-200'
                                    : 'bg-rose-50 text-rose-800 border-rose-200'
                                }`}
                              >
                                {wp.openBoxDeliveryEnabled
                                  ? 'Open-Box (Brand Only)'
                                  : wp.isReturnable
                                  ? 'Returnable'
                                  : 'Non-Returnable'}
                              </span>
                              {p.approvalStatus === 'pending' && (
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-amber-100 text-amber-900 border border-amber-300">
                                  {p.submittedBy?.actionType === 'edited' ? 'Store Edit Pending' : 'Pending Approval'}
                                </span>
                              )}
                              {p.approvalStatus === 'rejected' && (
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-rose-100 text-rose-900 border border-rose-300">
                                  Rejected
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Dedicated EAN Number(s) Column */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        {(() => {
                          const eans = getProductEans(p);
                          if (eans.length === 0) {
                            return (
                              <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                                Required
                              </span>
                            );
                          }
                          return (
                            <div className="flex flex-col gap-1">
                              {eans.map((ean, idx) => (
                                <span
                                  key={`${p.id}-ean-${idx}`}
                                  className={`font-mono text-[11px] px-2 py-0.5 rounded border inline-block w-fit ${
                                    idx === 0
                                      ? 'font-bold text-blue-900 bg-blue-50 border-blue-200'
                                      : 'font-semibold text-slate-700 bg-slate-50 border-slate-200'
                                  }`}
                                >
                                  {ean}
                                </span>
                              ))}
                            </div>
                          );
                        })()}
                      </td>

                      {/* Category */}
                      <td className="py-3 px-3 text-slate-600 capitalize whitespace-nowrap">
                        {p.categoryId.replace(/_/g, ' ')}
                      </td>

                      {/* Price & MRP */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-mono font-bold text-slate-900 block text-sm">
                          {formatINR(currentPrice)}
                        </span>
                        {p.mrp > currentPrice && (
                          <span className="font-mono text-slate-400 line-through text-[11px] block">
                            MRP: {formatINR(p.mrp)}
                          </span>
                        )}
                      </td>

                      {/* Prominent Available Stock */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-block font-mono font-black text-xs px-3 py-1 rounded-full border ${
                            availableStock > 5
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : availableStock > 0
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {availableStock > 0 ? `${availableStock} in stock` : '0 (Out of stock)'}
                        </span>
                      </td>

                      {/* JE Assured Badge & Request */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        {p.isJeAssured ? (
                          <button
                            type="button"
                            onClick={() => setJeAssuredModalProduct(p)}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-2xs hover:from-amber-500 hover:to-amber-600 cursor-pointer transition-all"
                            title="Click to view full screen JE Assured certification details"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-slate-950" />
                            <span>JE Assured Active</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setJeAssuredModalProduct(p)}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 cursor-pointer transition-colors"
                            title="Request JE Assured certification badge in full screen"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                            <span>Request Badge</span>
                          </button>
                        )}
                      </td>

                      {/* Multi-Seller Breakdown */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setMultiSellerModalProduct(p)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold rounded-lg text-[11px] border border-indigo-200/80 cursor-pointer transition-colors"
                        >
                          <Store className="w-3.5 h-3.5 text-indigo-600" />
                          <span>
                            {sellers.length} {sellers.length === 1 ? 'Seller' : 'Sellers'}
                          </span>
                        </button>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          {isCatalogueOrAdmin && p.approvalStatus === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  const res = approveProduct(p.id);
                                  setRtoActionFeedback({ type: 'success', message: res.message });
                                  setTimeout(() => setRtoActionFeedback(null), 3500);
                                }}
                                className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                                title="Approve store created/edited product"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const res = rejectProduct(p.id, 'Rejected by Catalogue Manager during catalogue audit.');
                                  setRtoActionFeedback({ type: 'error', message: res.message });
                                  setTimeout(() => setRtoActionFeedback(null), 3500);
                                }}
                                className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                                title="Reject store created/edited product"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => setEditingProductFullScreen(p)}
                            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors inline-flex items-center gap-1.5 shadow-2xs"
                            title="Edit product information in full screen"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-slate-300" />
                            <span>Edit Info</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setJeAssuredModalProduct(p)}
                            className="px-2.5 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-black rounded-lg text-xs cursor-pointer transition-all inline-flex items-center gap-1 shadow-2xs"
                            title="Open JE Assured Quality Audit and Badge in full screen"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-slate-950" />
                            <span>JE Assured</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setProductForVariantsEdit(p);
                              setShowVariantsModal(true);
                            }}
                            className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold cursor-pointer transition-colors inline-flex items-center gap-1"
                            title="Edit variants and dimensions"
                          >
                            <span>📐</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setProductForAiEdit(p);
                              setShowAiProductModal(true);
                            }}
                            className="p-1.5 bg-white hover:bg-slate-100 text-indigo-700 border border-indigo-200 rounded-lg cursor-pointer transition-colors inline-flex items-center"
                            title="Modify in Catalogue Manager Studio"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                          </button>

                          {isCatalogueOrAdmin && (
                            deletingProductId === p.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = deleteProduct(p.id);
                                    setDeletingProductId(null);
                                    setRtoActionFeedback({
                                      type: res.success ? 'success' : 'error',
                                      message: res.message,
                                    });
                                    setTimeout(() => setRtoActionFeedback(null), 3500);
                                  }}
                                  className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingProductId(null)}
                                  className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-[11px] font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setDeletingProductId(p.id)}
                                className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg cursor-pointer transition-colors inline-flex items-center"
                                title="Delete Product (Admin & Catalogue Manager)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )
                          )}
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

      {/* TAB 5: DELIVERY BOUNDARIES & COVERAGE (SUPER ADMIN ONLY) */}
      {activeTab === 'delivery' && isSuperAdmin && (
        <DeliveryZoneManager />
      )}

      {/* TAB: COUPONS, CASHBACK & REFER & EARN HUB */}
      {activeTab === 'coupons_referrals' &&
        (isSuperAdmin || (isMarketingPortal && marketingPerms.cashbackAndCoupons)) && (
          <ReferralAndCouponManager />
        )}

      {/* TAB: PROMOTIONS & DEDICATED LANDING PAGES + JE ASSURED SOP */}
      {activeTab === 'promotional_pages' &&
        (!isMarketingPortal || marketingPerms.promotionSaleAndJeAssured) && (
          <PromotionalPagesManager
            preselectedProductId={selectedProductForPromoRequest}
            initialOpenRequestModal={Boolean(selectedProductForPromoRequest)}
            onClearPreselectedProduct={() => setSelectedProductForPromoRequest(null)}
          />
        )}

      {/* TAB: MAHA SALE PARTICIPATION & FLASH DEALS CAMPAIGNS */}
      {activeTab === 'maha_sale_campaigns' &&
        (!isMarketingPortal || marketingPerms.mahaSaleSlotsAndDeals) && (
          <MahaSaleCampaignManager />
        )}

      {/* TAB 6: FESTIVE & SALE CAMPAIGNS */}
      {activeTab === 'campaigns' &&
        (isSuperAdmin || (isMarketingPortal && marketingPerms.saleAndFestiveCampaigns)) && (
          <FestivalCampaignManager />
        )}

      {/* TAB: SEO, GOOGLE CRAWLER, SITEMAPS & MARKETING */}
      {activeTab === 'seo_marketing' &&
        (!isMarketingPortal || marketingPerms.seoAndMarketing) && (
          <SeoMarketingHub />
        )}

      {/* TAB: CHATBOT AI & TRAINING */}
      {activeTab === 'chatbot_ai' &&
        (isSuperAdmin || (isMarketingPortal && marketingPerms.chatbotAndExecutiveChat)) && (
          <ChatbotAiTrainingManager />
        )}

      {/* TAB: WHATSAPP BUSINESS CRM */}
      {activeTab === 'whatsapp_crm' && (
        checkPermission('whatsapp_crm', 'view').allowed ? (
          <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Loading WhatsApp CRM...</div>}>
            <WhatsAppCrmWorkspace />
          </Suspense>
        ) : (
          <AccessDeniedView
            compact
            title="WhatsApp CRM Restricted"
            reason={checkPermission('whatsapp_crm', 'view').reason}
            requiredPermission="whatsapp_crm.view"
            targetResource="WhatsApp Business CRM"
            userName={currentUser.name}
            userRole={currentRole}
            onGoBack={() => setActiveTab('overview')}
          />
        )
      )}

      {/* TAB: STUDIOOS CUSTOMER EXECUTIVE LIVE CHAT */}
      {activeTab === 'studio_live_chat' &&
        (isSuperAdmin || (isMarketingPortal && marketingPerms.chatbotAndExecutiveChat)) && (
          <StudioLiveChatManager />
        )}

      {/* TAB: SERVICE STORE, REQUESTS & SERVICE-MAN STAFF */}
      {activeTab === 'service_store_hub' && (
        <ServiceProviderHub
          scopedOutletName={isServiceProviderStore ? myStoreOutlet?.name : undefined}
          scopedOutletCode={isServiceProviderStore ? myStoreOutlet?.code : undefined}
        />
      )}

      {/* TAB: PLAY STORE APP (PWA & ANDROID TWA PUBLISHER) */}
      {activeTab === 'pwa_twa_app' && isSuperAdmin && (
        <PwaTwaPublisherManager />
      )}

      {/* TAB: FULL WEBSITE BACKUP, RESTORE & DELETE ALL DATA */}
      {activeTab === 'backup_restore' && isSuperAdmin && (
        <WebsiteBackupManager />
      )}

      {/* TAB: CENTRALIZED ROLE & ACCESS MANAGEMENT (RBAC & SECURITY CONTROL) */}
      {activeTab === 'rbac_security' && (
        checkPermission('rbac_security', 'view').allowed ? (
          <RbacSecurityManager />
        ) : (
          <AccessDeniedView
            compact
            title="RBAC & Security Center Restricted"
            reason={checkPermission('rbac_security', 'view').reason}
            requiredPermission="rbac_security.view"
            targetResource="Role & Access Management"
            userName={currentUser.name}
            userRole={currentRole}
            onGoBack={() => setActiveTab('overview')}
          />
        )
      )}

      {/* TAB: FRAUD SHIELD & CUSTOMER RISK MONITOR */}
      {activeTab === 'fraud_shield' && !isServiceProviderStore && (
        <FraudShieldPanel />
      )}

      {/* TAB: ACCESS DENIED FALLBACK IF AN UNAUTHORIZED TAB IS FORCED */}
      {activeTabAccessDecision && !activeTabAccessDecision.allowed && activeTab !== 'rbac_security' && (
        <AccessDeniedView
          compact
          title="Module Access Denied"
          reason={activeTabAccessDecision.reason}
          requiredPermission={`${activeTabAccessDecision.module}.view`}
          targetResource={`Admin Tab: ${activeTab}`}
          userName={currentUser.name}
          userRole={currentRole}
          onGoBack={() => {
            logRbacAudit({
              eventType: 'unauthorized_access',
              action: `admin_tab_blocked.${activeTab}`,
              module: 'routing',
              status: 'denied',
              detail: activeTabAccessDecision.reason,
            });
            setActiveTab((authorizedMenuTabs[0]?.id as any) || 'overview');
          }}
        />
      )}

      {/* TAB 7: SETTINGS (OPERATIONAL SETTINGS + LEGAL COMPLIANCE) */}
      {activeTab === 'settings' && (isSuperAdmin || checkPermission('legal_compliance', 'view').allowed) && (
        <div className="space-y-4">
          {/* Settings Sub-Navigation */}
          <div className="flex flex-wrap items-center gap-2 bg-white rounded-xl border border-slate-200 p-2 shadow-xs">
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setSettingsSubSection('operational')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  settingsSubSection === 'operational'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Store Operational Settings</span>
              </button>
            )}
            {(isSuperAdmin || checkPermission('legal_compliance', 'view').allowed) && (
              <button
                type="button"
                onClick={() => setSettingsSubSection('legal_compliance')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  settingsSubSection === 'legal_compliance' || !isSuperAdmin
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Legal Compliance (Documents &amp; Consent Tracker)</span>
              </button>
            )}
          </div>

          {(settingsSubSection === 'legal_compliance' || !isSuperAdmin) ? (
            <LegalComplianceManager
              currentAdminId={currentUser.id}
              currentAdminName={currentUser.name}
              registeredUsers={accounts.map((acc) => ({
                id: acc.id,
                name: acc.name,
                email: acc.email,
                role: acc.role,
              }))}
              permissions={{
                canCreate: isSuperAdmin || checkPermission('legal_compliance', 'create').allowed,
                canEdit: isSuperAdmin || checkPermission('legal_compliance', 'edit').allowed,
                canPublish: isSuperAdmin || checkPermission('legal_compliance', 'publish').allowed,
                canDelete: isSuperAdmin || checkPermission('legal_compliance', 'delete').allowed,
                canExport: isSuperAdmin || checkPermission('legal_compliance', 'export').allowed,
                canConfigure: isSuperAdmin || checkPermission('legal_compliance', 'configure').allowed,
              }}
            />
          ) : (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs max-w-2xl">
          <h3 className="text-base font-bold text-slate-900 mb-1">Store Operational Settings</h3>
          <p className="text-xs text-slate-500 mb-4">
            Configure WhatsApp click-to-chat contact, official GSTIN, and UPI ID for dynamic QR codes.
          </p>

          <div className="space-y-4 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                WhatsApp Phone Number (International format without +):
              </label>
              <input
                type="text"
                value={whatsappEdit}
                onChange={(e) => setWhatsappEdit(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
              <span className="text-[11px] text-slate-400">Example: 919839012345</span>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Store Helpline Phone:</label>
              <input
                type="text"
                value={phoneEdit}
                onChange={(e) => setPhoneEdit(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Store UPI ID (for Dynamic Payment QR):
              </label>
              <input
                type="text"
                value={upiEdit}
                onChange={(e) => setUpiEdit(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Free Delivery Cart Threshold (₹):
              </label>
              <input
                type="number"
                value={freeShipEdit}
                onChange={(e) => setFreeShipEdit(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>

            {/* Quality Guarantee & Assured Badge Settings (Formerly Value 365) */}
            <div className="pt-3 border-t border-slate-200">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-rose-600" />
                    <span>Store Quality Badge (Renamed from "Value 365" to "JE Assured")</span>
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Displayed on verified genuine products, category filters, and landing pages.
                  </p>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={assuredBadgeEnabledEdit}
                    onChange={(e) => setAssuredBadgeEnabledEdit(e.target.checked)}
                    className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500 border-slate-300"
                  />
                  <span className="text-xs font-semibold text-slate-700">Enable Badge</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Badge Title / Name:</label>
                  <input
                    type="text"
                    value={assuredBadgeNameEdit}
                    onChange={(e) => setAssuredBadgeNameEdit(e.target.value)}
                    placeholder="e.g. JE Assured"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold"
                  />
                  <span className="text-[10px] text-slate-400">Replaced legacy "Value 365"</span>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Assurance Tagline:</label>
                  <input
                    type="text"
                    value={assuredTaglineEdit}
                    onChange={(e) => setAssuredTaglineEdit(e.target.value)}
                    placeholder="e.g. 100% Genuine • Tested Quality & Brand Warranty"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              {/* Badge Preview */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500 font-medium">Customer View Preview:</span>
                <div className="flex items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-black text-white shadow-xs tracking-wide uppercase"
                    style={{ background: assuredBadgeColorEdit }}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>{assuredBadgeNameEdit || 'JE Assured'}</span>
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium hidden sm:inline">
                    {assuredTaglineEdit}
                  </span>
                </div>
              </div>
            </div>

            {/* WMS & Order Fulfillment Automation Engine Card */}
            <div className="pt-4 border-t border-slate-200">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900">
                    WMS & Order Fulfillment Automation Engine
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Automate payment verification, dual confirmation popups, on-duty packer/rider dispatch, and surge throttling.
                  </p>
                </div>
              </div>

              {/* SECTION A: Dual Sequential Popups */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3 mb-3">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 block">
                  1. Order Placement Popups (Admin & Store Panel)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-start gap-2.5 p-2.5 bg-white rounded-lg border border-slate-200 cursor-pointer hover:border-slate-300">
                    <input
                      type="checkbox"
                      checked={autoPopupPaymentConfirmationEdit}
                      onChange={(e) => setAutoPopupPaymentConfirmationEdit(e.target.checked)}
                      className="mt-0.5 rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                    />
                    <div>
                      <span className="font-bold text-slate-900 block text-xs">
                        1st: Payment Confirmation Popup
                      </span>
                      <span className="text-[10px] text-slate-500 leading-tight block">
                        Verify UPI screenshot, UTR, or COD details immediately upon order placement.
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-2.5 bg-white rounded-lg border border-slate-200 cursor-pointer hover:border-slate-300">
                    <input
                      type="checkbox"
                      checked={autoPopupOrderConfirmationEdit}
                      onChange={(e) => setAutoPopupOrderConfirmationEdit(e.target.checked)}
                      className="mt-0.5 rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                    />
                    <div>
                      <span className="font-bold text-slate-900 block text-xs">
                        2nd: Order Confirmation Popup
                      </span>
                      <span className="text-[10px] text-slate-500 leading-tight block">
                        Accept order and trigger automated COCO store warehouse routing.
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              {/* SECTION B: COCO Store Packer Automation & Duty Rules */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3 mb-3">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 block">
                  2. COCO Store Packer Assignment & SLA Rules
                </span>
                <div className="space-y-2.5">
                  <label className="flex items-center justify-between p-2.5 bg-white rounded-lg border border-slate-200 cursor-pointer">
                    <div className="pr-2">
                      <span className="font-bold text-slate-900 block text-xs">
                        Auto-Assign Order to Packer (COCO Store)
                      </span>
                      <span className="text-[10px] text-slate-500">
                        Automatically assign generated picklist and order to an available warehouse packer.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoAssignCocoToPackerEdit}
                      onChange={(e) => setAutoAssignCocoToPackerEdit(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="flex items-center gap-2 p-2.5 bg-white rounded-lg border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={onlyAssignOnDutyPackersEdit}
                        onChange={(e) => setOnlyAssignOnDutyPackersEdit(e.target.checked)}
                        className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                      />
                      <span className="text-xs font-semibold text-slate-800">
                        Only Assign to On-Duty Packers
                      </span>
                    </label>

                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700">Reassign SLA Timeout:</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="1"
                          max="60"
                          value={packerAssignmentTimeoutMinutesEdit}
                          onChange={(e) => setPackerAssignmentTimeoutMinutesEdit(Math.max(1, Number(e.target.value)))}
                          className="w-16 px-2 py-1 border border-slate-300 rounded font-mono text-xs text-right font-bold"
                        />
                        <span className="text-xs text-slate-500">mins</span>
                      </div>
                    </div>

                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold text-slate-700 block">
                          Per-SKU Order Picking Countdown SLA:
                        </span>
                        <span className="text-[10px] text-slate-500">
                          Target countdown seconds per SKU (Default: 15s) configured for your store layout &amp; structure.
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="number"
                          min="5"
                          max="180"
                          value={pickingCountdownSecondsEdit}
                          onChange={(e) => setPickingCountdownSecondsEdit(Math.max(5, Number(e.target.value)))}
                          className="w-16 px-2 py-1 border border-slate-300 rounded font-mono text-xs text-right font-bold"
                        />
                        <span className="text-xs text-slate-500">sec</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION C: Dispatch Automation (Local Rider vs Express Courier) */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3 mb-3">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 block">
                  3. Packing Complete Dispatch Automation
                </span>
                <div className="space-y-2.5">
                  {/* Local Delivery */}
                  <div className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-bold text-slate-900 block text-xs">
                          Local Delivery: Auto-Assign to On-Duty Rider
                        </span>
                        <span className="text-[10px] text-slate-500">
                          When packed, auto-assign immediately to active on-duty delivery rider.
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={autoAssignLocalToRiderEdit}
                        onChange={(e) => setAutoAssignLocalToRiderEdit(e.target.checked)}
                        className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1.5 border-t border-slate-100">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={onlyAssignOnDutyRidersEdit}
                          onChange={(e) => setOnlyAssignOnDutyRidersEdit(e.target.checked)}
                          className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                        />
                        <span className="text-[11px] font-semibold text-slate-800">
                          Strict: Only On-Duty Riders
                        </span>
                      </label>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] text-slate-600 font-medium">Rider SLA Timeout:</span>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min="1"
                            max="60"
                            value={riderAssignmentTimeoutMinutesEdit}
                            onChange={(e) => setRiderAssignmentTimeoutMinutesEdit(Math.max(1, Number(e.target.value)))}
                            className="w-14 px-1.5 py-0.5 border border-slate-300 rounded font-mono text-xs text-right font-bold"
                          />
                          <span className="text-[11px] text-slate-500">mins</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Express Delivery */}
                  <div className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-bold text-slate-900 block text-xs">
                          Express Delivery: Create Shipment & AWB Popup
                        </span>
                        <span className="text-[10px] text-slate-500">
                          Prompt Admin/Store desk to generate AWB and share tracking URL with customer.
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={expressShipmentPopupEnabledEdit}
                        onChange={(e) => setExpressShipmentPopupEnabledEdit(e.target.checked)}
                        className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                      />
                    </div>
                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
                      <span className="text-[11px] text-slate-600 font-medium">Default Express Carrier:</span>
                      <select
                        value={defaultExpressCarrierEdit}
                        onChange={(e) => setDefaultExpressCarrierEdit(e.target.value as ExpressCarrierName)}
                        className="text-xs px-2 py-1 bg-slate-50 border border-slate-300 rounded font-semibold cursor-pointer"
                      >
                        <option value="BlueDart">BlueDart Express</option>
                        <option value="Delhivery">Delhivery</option>
                        <option value="Shiprocket">Shiprocket Multi-Carrier</option>
                        <option value="DTDC">DTDC</option>
                        <option value="SpeedPost">India Post (SpeedPost)</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION D: Unidirectional Status Lock */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2 mb-3">
                <div className="flex items-center justify-between">
                  <div className="pr-2">
                    <span className="text-xs font-bold text-slate-900 block">
                      Strict Unidirectional Order Status Lock
                    </span>
                    <span className="text-[10px] text-slate-500 block">
                      Once an order status advances forward, previous stages are automatically locked and disabled to prevent accidental status rollbacks.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={strictStatusProgressionEdit}
                    onChange={(e) => setStrictStatusProgressionEdit(e.target.checked)}
                    className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                  />
                </div>
              </div>

              {/* SECTION E: Surge Protection (Storefront Throttling) */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-rose-600" />
                      <span>Storefront Surge Protection (High Volume Throttling)</span>
                    </span>
                    <span className="text-[10px] text-slate-500">
                      When pending packing queue exceeds threshold, pause customer ordering with countdown timer.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={surgeThrottlingEnabledEdit}
                    onChange={(e) => setSurgeThrottlingEnabledEdit(e.target.checked)}
                    className="rounded text-rose-600 focus:ring-rose-500 w-4 h-4 cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700">Queue Limit to Pause:</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={surgePendingPackThresholdEdit}
                        onChange={(e) => setSurgePendingPackThresholdEdit(Math.max(1, Number(e.target.value)))}
                        className="w-14 px-2 py-0.5 border border-slate-300 rounded font-mono text-xs text-right font-bold"
                      />
                      <span className="text-[11px] text-slate-500">orders</span>
                    </div>
                  </div>

                  <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700">Cooldown Duration:</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="1"
                        max="120"
                        value={surgeCooldownMinutesEdit}
                        onChange={(e) => setSurgeCooldownMinutesEdit(Math.max(1, Number(e.target.value)))}
                        className="w-14 px-2 py-0.5 border border-slate-300 rounded font-mono text-xs text-right font-bold"
                      />
                      <span className="text-[11px] text-slate-500">mins</span>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                    Storefront Alert Banner Message:
                  </label>
                  <input
                    type="text"
                    value={surgeCustomMessageEdit}
                    onChange={(e) => setSurgeCustomMessageEdit(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                    placeholder="We are facing high order volume please check back in some time"
                  />
                </div>

                {/* Manual Pause / Resume Quick Controls */}
                <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-2.5 h-2.5 rounded-full ${
                        isSurgeThrottleActive ? 'bg-rose-500 animate-ping' : 'bg-emerald-500'
                      }`}
                    />
                    <span className="text-xs font-bold text-slate-800">
                      Surge Status: {isSurgeThrottleActive ? 'Active (Throttled)' : 'Normal Operations'}
                    </span>
                    {isSurgeThrottleActive && surgeRemainingSeconds > 0 && (
                      <span className="font-mono text-xs font-black text-rose-600">
                        ({Math.floor(surgeRemainingSeconds / 60)}m {surgeRemainingSeconds % 60}s left)
                      </span>
                    )}
                  </div>

                  {isSurgeThrottleActive ? (
                    <button
                      type="button"
                      onClick={() => resumeSurgeOrders()}
                      className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors shadow-xs"
                    >
                      Resume Orders Now
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => triggerManualSurgePause(surgeCooldownMinutesEdit)}
                      className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors shadow-xs"
                    >
                      Pause Orders Manually
                    </button>
                  )}
                </div>
              </div>

              {/* SECTION F: Customer Segmentation & COD Fraud Block (Internal Ops) */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                      <span>COD Fraud Defense & Customer Segmentation (Internal Operations)</span>
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Strict internal fraud control. Risk tiers (A, B, C, D) are hidden from customers. Segment D accounts are blocked from 100% Cash on Delivery and can only order via Partial COD or Prepaid.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={blockCodForSegmentDEdit}
                    onChange={(e) => setBlockCodForSegmentDEdit(e.target.checked)}
                    className="rounded text-rose-600 focus:ring-rose-500 w-4 h-4 cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-semibold text-slate-700 block">Max Order Value for 100% COD:</span>
                      <span className="text-[10px] text-slate-500">Orders above this limit require Partial Prepaid</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-xs font-bold text-slate-500">₹</span>
                      <input
                        type="number"
                        min="1000"
                        step="1000"
                        value={codMaxOrderValueEdit}
                        onChange={(e) => setCodMaxOrderValueEdit(Math.max(1000, Number(e.target.value)))}
                        className="w-20 px-2 py-0.5 border border-slate-300 rounded font-mono text-xs text-right font-bold"
                      />
                    </div>
                  </div>

                  <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-semibold text-slate-700 block">Partial COD Minimum Advance:</span>
                      <span className="text-[10px] text-slate-500">Deposit required to book high-value/restricted COD</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="5"
                        max="80"
                        value={partialCodDepositPercentageEdit}
                        onChange={(e) => setPartialCodDepositPercentageEdit(Math.min(80, Math.max(5, Number(e.target.value))))}
                        className="w-14 px-2 py-0.5 border border-slate-300 rounded font-mono text-xs text-right font-bold"
                      />
                      <span className="text-[11px] text-slate-500">%</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between p-2.5 bg-rose-50/70 border border-rose-200 rounded-lg text-xs">
                  <div className="flex items-center gap-2">
                    <Ban className="w-4 h-4 text-rose-600 shrink-0" />
                    <span className="text-rose-900 font-semibold text-[11px]">
                      Manage, block or unblock customer phone numbers directly:
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('payment_gateways')}
                    className="px-2.5 py-1 bg-white hover:bg-rose-100 text-rose-700 border border-rose-300 rounded text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    Open Risk & Gateway Manager →
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                onClick={handleSaveSettings}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Save Store Settings</span>
              </button>
              {settingsSavedMsg && (
                <span className="text-emerald-600 text-xs font-semibold ml-3">
                  Settings saved successfully!
                </span>
              )}
            </div>
          </div>

          {/* Admin Google Authenticator (2FA) Security & Registration Card */}
          <div className="mt-8 pt-6 border-t border-slate-200">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-slate-900">Admin Google Authenticator (2FA) Security</h4>
                  <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-600" />
                    <span>Active & Enforced</span>
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Connect your smartphone with Google Authenticator or Microsoft Authenticator to generate time-based 6-digit verification codes for login.
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 border border-indigo-100">
                <QrCode className="w-5 h-5" />
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Target Account:</span>
                <span className="font-mono font-bold text-slate-900">{currentAdminAccount?.email || 'admin@javed-electronics.in'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">OTP Protocol Standard:</span>
                <span className="font-mono text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200">RFC 6238 TOTP (30s Step)</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">App Compatibility:</span>
                <span className="text-slate-800 font-medium">Google Authenticator, MS Authenticator, 1Password, Authy</span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setAuthenticatorTargetAccount(currentAdminAccount);
                  setShowAuthenticatorQrModal(true);
                }}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs cursor-pointer flex items-center gap-2 shadow-xs transition-colors"
              >
                <QrCode className="w-4 h-4 text-emerald-300" />
                <span>Open Google Authenticator QR Code</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('store_logins')}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs cursor-pointer flex items-center gap-1.5 transition-colors border border-slate-200"
              >
                <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                <span>Manage All Staff 2FA Logins</span>
              </button>
            </div>
          </div>

          {/* Store Delivery Polygon Boundaries & Radius Map inside Settings (SUPER ADMIN ONLY) */}
          {isSuperAdmin && (
            <div className="mt-8 pt-6 border-t border-slate-200">
              <DeliveryRadiusMap />
            </div>
          )}
        </div>
          )}
        </div>
      )}

      {/* TAB: MY STORE PROFILE (STORE MANAGER ONLY - STRICTLY OWN STORE) */}
      {activeTab === 'my_store' && !isSuperAdmin && myStoreOutlet && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Store className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {myStoreOutlet.code}
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 uppercase">
                    {myStoreOutlet.status}
                  </span>
                </div>
                <h2 className="text-lg font-extrabold text-slate-900 mt-1">{myStoreOutlet.name}</h2>
                <p className="text-xs text-slate-500">{myStoreOutlet.address}, {myStoreOutlet.city} - {myStoreOutlet.pincode}</p>
              </div>
            </div>
            <button
              onClick={() => setActiveTab('pos')}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-center"
            >
              <Scan className="w-4 h-4" />
              <span>Open Counter POS</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-slate-900 uppercase text-[11px] tracking-wider">Store Manager & Contact</div>
              <div className="text-slate-700"><strong>Manager:</strong> {myStoreOutlet.managerName}</div>
              <div className="text-slate-700 flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-blue-600" /> {myStoreOutlet.managerPhone}</div>
              <div className="text-slate-700 flex items-center gap-1.5"><Mail className="w-3.5 h-3.5 text-blue-600" /> {myStoreOutlet.ownerEmail}</div>
              <div className="text-slate-700"><strong>Active Staff:</strong> {myStoreOutlet.staffCount} members</div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-slate-900 uppercase text-[11px] tracking-wider">Store Timings & Tax Registration</div>
              <div className="text-slate-700"><strong>Hours:</strong> {myStoreOutlet.operatingHours.open} – {myStoreOutlet.operatingHours.close}</div>
              <div className="text-slate-700"><strong>Days Open:</strong> {myStoreOutlet.operatingHours.daysOpen}</div>
              <div className="text-slate-700 font-mono"><strong>GSTIN:</strong> {myStoreOutlet.gstin}</div>
              <div className="text-slate-700"><strong>Delivery Radius:</strong> {myStoreOutlet.deliveryRadiusKm} km</div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-slate-900 uppercase text-[11px] tracking-wider">Serviceable Pincodes ({myStoreOutlet.serviceablePincodes.length})</div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {myStoreOutlet.serviceablePincodes.map((pin) => (
                  <span key={pin} className="px-2 py-1 rounded bg-white border border-slate-200 font-mono font-bold text-slate-800 text-[11px]">
                    {pin}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Store Minimum Order Value (MOV) for Home Delivery + FBA Encouragement */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-3 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="font-extrabold text-indigo-950 flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-indigo-600" />
                    <span>Minimum Order Value (MOV) for Home Delivery &amp; FBA Fulfillment</span>
                  </h4>
                  <p className="text-[11px] text-indigo-900 mt-0.5">
                    Set a minimum cart value for self-managed Home Delivery. Orders below this MOV are blocked for self-delivery — use <strong>HubOS FBA</strong> to fulfill small-ticket orders with zero store MOV restrictions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('supply_chain')}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs shrink-0 cursor-pointer shadow-xs"
                >
                  Use FBA via HubOS →
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-2">
                  <label className="font-bold text-slate-800">Home Delivery MOV (₹):</label>
                  <input
                    type="number"
                    min={0}
                    value={
                      storeMovInput !== ''
                        ? storeMovInput
                        : String(myStoreOutlet.minHomeDeliveryOrderValue || 0)
                    }
                    onChange={(e) => setStoreMovInput(e.target.value)}
                    placeholder="e.g. 1500"
                    className="w-32 px-3 py-1.5 rounded-lg bg-white border border-indigo-300 font-mono font-bold text-slate-900"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const parsed = Math.max(
                      0,
                      Number(
                        storeMovInput !== ''
                          ? storeMovInput
                          : myStoreOutlet.minHomeDeliveryOrderValue || 0
                      ) || 0
                    );
                    const res = updateOutletMinHomeDeliveryOrderValue(myStoreOutlet.id, parsed);
                    setStoreMovInput('');
                    setStoreMovFeedback(res.message);
                    setTimeout(() => setStoreMovFeedback(null), 4000);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                >
                  Save Home Delivery MOV
                </button>
                <span className="text-[11px] text-slate-600">
                  Active MOV:{' '}
                  <strong className="font-mono text-indigo-900">
                    {myStoreOutlet.minHomeDeliveryOrderValue && myStoreOutlet.minHomeDeliveryOrderValue > 0
                      ? formatINR(myStoreOutlet.minHomeDeliveryOrderValue)
                      : 'No Minimum (₹0)'}
                  </strong>
                </span>
              </div>

              {storeMovFeedback && (
                <p className="text-[11px] font-bold text-emerald-700">{storeMovFeedback}</p>
              )}
            </div>

            {isNoRiderCodModel(myStoreOutlet.ownershipModel) && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-extrabold block">
                    Rider COD Disabled Policy ({myStoreOutlet.ownershipModel} Store)
                  </strong>
                  <p className="text-[11px] mt-0.5">
                    As a <strong>{myStoreOutlet.ownershipModel}</strong> store, Rider Cash on Delivery (COD) is disabled across Checkout, Dispatch, and Rider delivery apps. All Home Delivery orders must be Online Prepaid, or customers can choose Store Pickup.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Delivery Boundary Notice (Managed exclusively by Super Admin) */}
          <div className="pt-4 border-t border-slate-200">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3 text-xs text-slate-600">
              <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-slate-800">
                  Delivery Boundaries Managed by Super Admin
                </div>
                <p className="mt-0.5 text-slate-500">
                  {(myStoreOutlet.deliveryPolygons || []).filter((p) => p.isActive !== false).length > 0 &&
                  myStoreOutlet.deliveryBoundaryMode !== 'radius'
                    ? `Active Polygon Geofence: ${(myStoreOutlet.deliveryPolygons || []).filter((p) => p.isActive !== false).length} zone(s) configured by Super Admin.`
                    : `Active Delivery Radius: ${myStoreOutlet.deliveryRadiusKm} km configured by Super Admin.`}{' '}
                  Only Super Admin can create, edit, or upload delivery map boundaries.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: OUTLETS & MULTI-BRANCH MANAGEMENT (SUPER ADMIN ONLY) */}
      {activeTab === 'outlets' && isSuperAdmin && <OutletsManager />}

      {/* TAB: INTER-OUTLET STOCK TRANSFERS (STORES & SUPER ADMIN ONLY - NOT MOTHER HUB) */}
      {activeTab === 'stock_transfers' && !isMotherHubRole && !isB2bDealerRole && <StockTransfersManager />}

      {/* TAB: MOTHER HUB & B2B SUPPLY CHAIN SUITE */}
      {activeTab === 'supply_chain' && <MotherHubSupplyChainManager />}

      {/* TAB: BARCODES & GTIN LOOKUP (SUPER ADMIN ONLY - STORES DO NOT REQUIRE GTIN BARCODE) */}
      {activeTab === 'barcodes' && isSuperAdmin && <BarcodeCatalogManager />}

      {/* TAB: SEPARATE CATEGORY & SUBCATEGORY MASTER SECTION */}
      {activeTab === 'categories_master' && <CategoryMasterManager />}

      {/* TAB: SERVICE CATEGORIES MASTER (CATALOGUE MANAGER) & CATEGORY ADMIN COMMISSION (SUPER ADMIN) */}
      {activeTab === 'service_categories_master' && (isStrictCatalogueManagerOnly || isSuperAdmin) && (
        <ServiceCategoryManager />
      )}

      {/* TAB: SKU BUNDLES, STORE RELISTING, SMART SUGGESTIONS & BUY TOGETHER COMBOS */}
      {activeTab === 'sku_bundles_suggestions' && (isCatalogueManager || isSuperAdmin) && (
        <CatalogueBundleAndSuggestionsManager />
      )}

      {/* TAB: BUSINESS CATEGORY APPROVALS & CATEGORY LISTING FORMATS (ADMIN & STORE) */}
      {activeTab === 'categories_mgmt' && (
        <CategoryApprovalManager
          onOpenProductStudioWithCategory={() => {
            setProductForAiEdit(null);
            setShowAiProductModal(true);
          }}
        />
      )}

      {/* TAB: PAYOUTS & FINANCIAL SUBLEDGER (SUPER ADMIN = FULL SUITE, STORE = D+7 STORE PAYOUTS) */}
      {activeTab === 'payouts' &&
        (isSuperAdmin ? <PayoutsLedgerManager /> : <StorePayoutSettlementManager />)}

      {/* TAB: FRANCHISE CONTRACTS & COMPLIANCE (SUPER ADMIN) */}
      {activeTab === 'franchise' && isSuperAdmin && <FranchiseAgreementsManager />}

      {/* TAB: OWNERSHIP MODELS (SUPER ADMIN) */}
      {activeTab === 'ownership_models' && isSuperAdmin && <OwnershipModelsManager />}

      {/* TAB: GST & TAXATION COMPLIANCE (SUPER ADMIN) */}
      {activeTab === 'gst_taxation' && isSuperAdmin && <GstTaxationManager />}

      {/* TAB: BULK ORDER DISCOUNTS & RULES ENGINE */}
      {activeTab === 'bulk_discounts' &&
        (isSuperAdmin || (isMarketingPortal && marketingPerms.bulkDiscounts)) && (
          <BulkDiscountManager />
        )}

      {/* TAB: STORE & STAFF LOGINS MANAGER (SUPER ADMIN) */}
      {activeTab === 'store_logins' && isSuperAdmin && <StoreStaffAuthManager />}

      {/* TAB: MARKETING PORTAL STAFF & ACCESS CONTROL */}
      {activeTab === 'marketing_staff' &&
        (isSuperAdmin || isMarketingManager || (isMarketingPortal && currentUser.role === 'super_admin')) && (
          <MarketingStaffManager />
        )}

      {/* TAB: BRANDING, THEME & IDENTITY MANAGER */}
      {activeTab === 'branding' &&
        (isSuperAdmin || (isMarketingPortal && marketingPerms.brandingAndTheme)) && (
          <AdminBrandingManager />
        )}

      {/* TAB: HOMEPAGE BUILDER & 9 SECTIONS CMS */}
      {activeTab === 'homepage_builder' &&
        (isSuperAdmin || (isMarketingPortal && marketingPerms.homepageBuilder)) && (
          <HomepageLayoutManager />
        )}

      {/* FALLBACK WHEN MARKETING STAFF HAS ZERO MODULE PERMISSIONS */}
      {isMarketingPortal && allMenuTabs.length === 0 && (
        <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-2 shadow-xs">
          <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto" />
          <h3 className="text-base font-extrabold text-slate-900">No Active Module Permissions Assigned</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Your MahaSale &amp; Marketing Portal login is active, but all operation permissions are currently turned OFF by the Portal Head. Contact your Marketing Portal Head to enable your modules.
          </p>
        </div>
      )}

      {/* TAB: MULTIPLE PAYMENT GATEWAYS ORCHESTRATION & ACTIVATION (SUPER ADMIN) */}
      {activeTab === 'payment_gateways' && isSuperAdmin && <PaymentGatewaysManager />}

      {/* TAB: STORE POS COUNTER TERMINAL */}
      {activeTab === 'pos' && <POSTerminal onClose={() => setActiveTab('overview')} isFullScreenMode={true} />}

      {/* TAB: SOP & SLA OPERATIONS MATRIX (SUPER ADMIN ONLY) */}
      {activeTab === 'sop_sla' && isSuperAdmin && <SopSlaMatrixSection />}

      {/* TAB: COUNTER MANAGEMENT (OPERATIONS SECTION) */}
      {activeTab === 'counter_management' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Store className="w-4 h-4 text-emerald-600" />
                <span>Counter Management ({pickupCounters.length})</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure store pickup and rider handover counters. Customers and Riders see the assigned Counter Number, Store Address, and Contact Info on their order.
              </p>
            </div>
          </div>

          {counterFeedback && (
            <div
              className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
                counterFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              <span>{counterFeedback.message}</span>
              <button
                type="button"
                onClick={() => setCounterFeedback(null)}
                className="text-xs underline ml-3 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Create / Edit Counter Form */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Counter Number *
              </label>
              <input
                type="text"
                value={editingCounter ? editingCounter.counterNumber : newCounterNumber}
                onChange={(e) =>
                  editingCounter
                    ? setEditingCounter({ ...editingCounter, counterNumber: e.target.value })
                    : setNewCounterNumber(e.target.value)
                }
                placeholder="e.g. Counter #1"
                className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Counter Name *
              </label>
              <input
                type="text"
                value={editingCounter ? editingCounter.counterName : newCounterName}
                onChange={(e) =>
                  editingCounter
                    ? setEditingCounter({ ...editingCounter, counterName: e.target.value })
                    : setNewCounterName(e.target.value)
                }
                placeholder="Customer Store Pickup Desk"
                className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Counter Purpose
              </label>
              <select
                value={editingCounter ? editingCounter.counterType : newCounterType}
                onChange={(e) => {
                  const val = e.target.value as PickupCounterType;
                  if (editingCounter) {
                    setEditingCounter({ ...editingCounter, counterType: val });
                  } else {
                    setNewCounterType(val);
                  }
                }}
                className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 font-bold"
              >
                <option value="customer_pickup">Customer Store Pickup Only</option>
                <option value="rider_pickup">Rider Parcel Dispatch Only</option>
                <option value="both">Both Customer &amp; Rider Pickup</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Complete Store Pickup Address *
              </label>
              <input
                type="text"
                value={editingCounter ? editingCounter.completeAddress : newCounterAddress}
                onChange={(e) =>
                  editingCounter
                    ? setEditingCounter({
                        ...editingCounter,
                        completeAddress: e.target.value,
                      })
                    : setNewCounterAddress(e.target.value)
                }
                className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Counter Contact Person &amp; Phone
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={editingCounter ? editingCounter.contactPerson : newCounterContactPerson}
                  onChange={(e) =>
                    editingCounter
                      ? setEditingCounter({
                          ...editingCounter,
                          contactPerson: e.target.value,
                        })
                      : setNewCounterContactPerson(e.target.value)
                  }
                  placeholder="Person"
                  className="w-1/2 px-2.5 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900"
                />
                <input
                  type="text"
                  value={editingCounter ? editingCounter.contactPhone : newCounterContactPhone}
                  onChange={(e) =>
                    editingCounter
                      ? setEditingCounter({ ...editingCounter, contactPhone: e.target.value })
                      : setNewCounterContactPhone(e.target.value)
                  }
                  placeholder="Phone"
                  className="w-1/2 px-2.5 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 font-mono"
                />
              </div>
            </div>
            <div className="sm:col-span-3 flex items-center justify-end gap-2 pt-1">
              {editingCounter && (
                <button
                  type="button"
                  onClick={() => setEditingCounter(null)}
                  className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (editingCounter) {
                    const res = updatePickupCounter(editingCounter);
                    setCounterFeedback({ type: 'success', message: res.message });
                    setEditingCounter(null);
                  } else {
                    const res = createPickupCounter({
                      counterNumber: newCounterNumber,
                      counterName: newCounterName,
                      counterType: newCounterType,
                      outletId: myStoreId,
                      outletName:
                        myStoreOutlet?.name || activeOutlet?.name || 'Javed Mart — Nalasopara Main Hub',
                      completeAddress: newCounterAddress,
                      contactPerson: newCounterContactPerson,
                      contactPhone: newCounterContactPhone,
                      isActive: true,
                    });
                    setCounterFeedback({
                      type: res.success ? 'success' : 'error',
                      message: res.message,
                    });
                    if (res.success) {
                      setNewCounterNumber(`Counter #${scopedPickupCounters.length + 2}`);
                    }
                  }
                }}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
              >
                {editingCounter ? 'Save Counter Changes' : '+ Create Pickup Counter'}
              </button>
            </div>
          </div>

          {/* Existing Counters Grid */}
          {scopedPickupCounters.length === 0 ? (
            <div className="p-8 rounded-xl bg-white border border-slate-200 text-center text-slate-500 text-xs">
              No pickup counters configured for {myStoreOutlet?.name || 'this store'} yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {scopedPickupCounters.map((ctr) => (
              <div
                key={ctr.id}
                className="p-4 rounded-xl bg-white border border-slate-200 flex flex-col justify-between gap-3 text-xs shadow-2xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-black text-slate-900 text-sm">
                      {ctr.counterNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold uppercase text-slate-700">
                      {ctr.counterType.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="font-bold text-slate-900 mt-1">{ctr.counterName}</p>
                  <p className="text-[11px] text-slate-600 mt-1.5 line-clamp-2">
                    {ctr.completeAddress}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 font-mono">
                    {ctr.contactPerson} • {ctr.contactPhone}
                  </p>
                </div>
                <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingCounter(ctr)}
                    className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-800 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deletePickupCounter(ctr.id)}
                    className="px-3 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[11px] font-bold text-rose-700 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: EXPRESS DELIVERY & SHIPROCKET PARTNER MANAGER (SUPER ADMIN ONLY) */}
      {activeTab === 'express_delivery' && isSuperAdmin && <DeliveryPartnerManager />}

      {/* TAB: CATALOGUE MANAGER & ADD PRODUCT */}
      {activeTab === 'ai_assistant' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-600" />
                <span>Catalogue Manager &amp; Product Uploader Studio</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {canAdjustInventory
                  ? 'Create or edit store products — any store creation or edit will be sent to the Catalogue Manager for approval.'
                  : 'Catalogue Manager Workspace: Create and edit master products and approve/reject store submissions (Store inventory adjustment is disabled).'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isCatalogueOrAdmin && (
                <button
                  type="button"
                  onClick={() => setShowApprovalsModal(true)}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Approvals Queue ({pendingApprovalsCount})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setProductForAiEdit(null);
                  setShowAiProductModal(true);
                }}
                className="px-4 py-2 bg-linear-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Launch Catalogue Manager Studio</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProductForAiEdit(null);
                  setShowAiProductModal(true);
                }}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Upload / Relist Product</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {products
              .filter(
                (p) =>
                  !searchNormalized ||
                  p.name.toLowerCase().includes(searchNormalized) ||
                  p.sku.toLowerCase().includes(searchNormalized) ||
                  p.brand.toLowerCase().includes(searchNormalized) ||
                  getProductEans(p).some((ean) => ean.toLowerCase().includes(searchNormalized))
              )
              .map((p) => {
                const cardEans = getProductEans(p);
                return (
                <div
                  key={p.id}
                  className="p-3.5 rounded-xl border border-slate-200 hover:border-blue-300 bg-slate-50/60 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <img
                      src={p.images[0]}
                      alt={p.name}
                      className="w-12 h-12 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-mono text-slate-500">{p.sku}</span>
                        {p.approvalStatus === 'pending' && (
                          <span className="text-[9px] font-bold uppercase px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-300">
                            {p.submittedBy?.actionType === 'edited' ? 'Store Edit Pending' : 'Pending Approval'}
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 line-clamp-2">{p.name}</h4>
                      <div className="mt-1 flex items-center gap-1 flex-wrap">
                        {cardEans.length > 0 ? (
                          cardEans.map((ean, idx) => (
                            <span
                              key={`${p.id}-card-ean-${idx}`}
                              className="text-[10px] font-mono font-bold text-blue-800 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded"
                            >
                              EAN: {ean}
                            </span>
                          ))
                        ) : (
                          <span className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                            EAN Required
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-mono font-bold text-blue-600 mt-1 block">
                        {formatINR(p.dealPrice || p.regularPrice)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => {
                        setProductForAiEdit(p);
                        setShowAiProductModal(true);
                      }}
                      className="flex-1 py-1.5 px-2.5 bg-white hover:bg-purple-50 text-purple-700 border border-purple-200 rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      ✨ Edit in Studio
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProductForVariantsEdit(p);
                        setShowVariantsModal(true);
                      }}
                      className="flex-1 py-1.5 px-2.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      📐 Variants &amp; Dim
                    </button>
                  </div>
                </div>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB: PRODUCT APPROVALS QUEUE (CATALOGUE MANAGER & SUPER ADMIN) */}
      {activeTab === 'approvals_queue' && isCatalogueOrAdmin && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-600" />
                <span>Catalogue Manager — Store Product Submissions &amp; Edits Queue</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Approve or reject any product created or edited by stores before publishing to the live storefront.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowApprovalsModal(true)}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Open Full Approvals Reviewer ({pendingApprovalsCount} Pending)</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
                  <th className="py-2.5 px-3">Product</th>
                  <th className="py-2.5 px-3">Store Action</th>
                  <th className="py-2.5 px-3">Brand &amp; Category</th>
                  <th className="py-2.5 px-3 font-mono">Price / MRP</th>
                  <th className="py-2.5 px-3">Approval Status</th>
                  <th className="py-2.5 px-3 text-right">Catalogue Manager Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {scopedProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3 font-bold text-slate-900">
                      {p.name}
                      <span className="block text-[10px] font-mono text-slate-400">{p.sku}</span>
                    </td>
                    <td className="py-3 px-3">
                      {p.submittedBy ? (
                        <div>
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border inline-block ${
                              p.submittedBy.actionType === 'edited'
                                ? 'bg-purple-50 text-purple-800 border-purple-200'
                                : 'bg-sky-50 text-sky-800 border-sky-200'
                            }`}
                          >
                            {p.submittedBy.actionType === 'edited' ? 'Edited by Store' : 'Created by Store'}
                          </span>
                          <span className="block text-[10px] text-slate-500 mt-0.5">
                            {p.submittedBy.storeName || p.submittedBy.userName}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Master Catalogue</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {p.brand} • <span className="capitalize">{p.categoryId.replace('_', ' ')}</span>
                    </td>
                    <td className="py-3 px-3 font-mono">
                      <span className="font-bold text-slate-900">{formatINR(p.dealPrice || p.regularPrice)}</span>
                      <span className="text-slate-400 line-through ml-1.5">{formatINR(p.mrp)}</span>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          p.approvalStatus === 'pending'
                            ? 'bg-amber-100 text-amber-800'
                            : p.approvalStatus === 'rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {p.approvalStatus || 'approved'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        {p.approvalStatus === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const res = approveProduct(p.id);
                                setRtoActionFeedback({ type: 'success', message: res.message });
                                setTimeout(() => setRtoActionFeedback(null), 3500);
                              }}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const res = rejectProduct(p.id, 'Rejected by Catalogue Manager.');
                                setRtoActionFeedback({ type: 'error', message: res.message });
                                setTimeout(() => setRtoActionFeedback(null), 3500);
                              }}
                              className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setProductForAiEdit(p);
                            setShowAiProductModal(true);
                          }}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                        >
                          Inspect / Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: COST MANAGE ENGINE (STORE-WISE P&L, PURCHASE/LANDED/SELLING/SALE PRICE & SAFE DISCOUNT GUARDRAILS) */}
      {activeTab === 'cost_manage_engine' && (
        <CostManageEngine
          lockedOutletId={
            !isSuperAdmin && !isCatalogueManager && !isMarketingPortal ? myStoreId : undefined
          }
        />
      )}

      {/* TAB: VOLUMETRIC WEIGHT CALCULATOR & PRODUCT DIMENSIONS */}
      {activeTab === 'volumetric_calc' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-600" />
                <span>Volumetric Weight Calculator &amp; Package Dimensions Matrix</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Courier dimensional weight formula (L × W × H / 5000) vs Dead Weight for accurate Shiprocket &amp; express freight billing.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowStandaloneVolumetricModal(true)}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <span>📐 Open Interactive 3D Volumetric Calculator</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
                  <th className="py-2.5 px-3">Product &amp; Model</th>
                  <th className="py-2.5 px-3 font-mono">Dimensions (L × W × H)</th>
                  <th className="py-2.5 px-3 font-mono">Dead Weight</th>
                  <th className="py-2.5 px-3 font-mono">Volumetric (÷5000)</th>
                  <th className="py-2.5 px-3 font-mono">Billable Weight</th>
                  <th className="py-2.5 px-3">Variants</th>
                  <th className="py-2.5 px-3 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {products.map((p) => {
                  const l = p.lengthCm || 18;
                  const w = p.widthCm || 12;
                  const h = p.heightCm || 6;
                  const dead = p.deadWeightKg || p.weightKg || 0.35;
                  const vol = Number(((l * w * h) / 5000).toFixed(3));
                  const billable = Math.max(dead, vol);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3">
                        <span className="font-bold text-slate-900 block">{p.name}</span>
                        <span className="text-[10px] font-mono text-slate-500">
                          SKU: {p.sku} {p.modelNumber ? `• Model: ${p.modelNumber}` : ''}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-700">
                        {l} × {w} × {h} cm
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-700">{dead} kg</td>
                      <td className="py-3 px-3 font-mono text-blue-700 font-semibold">{vol} kg</td>
                      <td className="py-3 px-3 font-mono">
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            vol > dead
                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                              : 'bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          {billable} kg {vol > dead ? '(Volumetric)' : '(Dead Wt)'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[11px] text-slate-600">
                        {p.colorVariants?.length || 0} Colors • {p.sizeVariants?.length || 0} Sizes
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setProductForVariantsEdit(p);
                            setShowVariantsModal(true);
                          }}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          📐 Edit Dim &amp; Variants
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: GOOGLE AUTHENTICATOR 2FA QR */}
      {activeTab === 'authenticator_qr' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <QrCode className="w-4 h-4 text-emerald-600" />
                <span>Google Authenticator 2FA QR Security Setup</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Scan the TOTP QR code in Google Authenticator or Microsoft Authenticator to enable 6-digit two-factor verification.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAuthenticatorTargetAccount(currentAdminAccount);
                setShowAuthenticatorQrModal(true);
              }}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <QrCode className="w-4 h-4" />
              <span>Open My 2FA Authenticator QR</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(isSuperAdmin ? accounts : [currentAdminAccount]).filter(Boolean).map((acc) => (
              <div
                key={acc.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 block truncate">{acc.name}</span>
                  <span className="text-[11px] text-slate-500 block truncate">{acc.email}</span>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-blue-100 text-blue-800 inline-block mt-1">
                    {acc.role.replace('_', ' ')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAuthenticatorTargetAccount(acc);
                    setShowAuthenticatorQrModal(true);
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold shrink-0 cursor-pointer"
                >
                  Show QR
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustingProduct && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-6 max-w-sm w-full space-y-4 shadow-xl">
            <h3 className="text-sm font-bold text-slate-900">
              Adjust Physical Stock: {adjustingProduct.name}
            </h3>
            <div className="text-xs space-y-2">
              <div>
                <label className="text-slate-600 block mb-1">Current On-Hand Stock:</label>
                <input
                  type="number"
                  value={adjustmentValue}
                  onChange={(e) => setAdjustmentValue(Number(e.target.value))}
                  className="w-full p-2 border border-slate-300 rounded font-mono font-bold"
                />
              </div>
              <div>
                <label className="text-slate-600 block mb-1">Reason for Adjustment:</label>
                <input
                  type="text"
                  value={adjustmentReason}
                  onChange={(e) => setAdjustmentReason(e.target.value)}
                  placeholder="e.g. Physical inventory count reconciliation"
                  className="w-full p-2 border border-slate-300 rounded"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setAdjustingProduct(null)}
                className="px-3 py-1.5 text-xs text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveStockAdjustment}
                className="px-4 py-1.5 bg-blue-600 text-white text-xs font-semibold rounded cursor-pointer"
              >
                Commit Adjustment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Product Modal */}
      {showAddProductModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-6 max-w-lg w-full max-h-[85vh] overflow-y-auto space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b pb-2">
              <h3 className="text-sm font-bold text-slate-900">Add New Product to Store</h3>
              <button onClick={() => setShowAddProductModal(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProductSubmit} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Product Title *</label>
                <input
                  type="text"
                  value={newProdName}
                  onChange={(e) => setNewProdName(e.target.value)}
                  placeholder="e.g. Realme Buds Air 5 Pro"
                  className="w-full p-2 border rounded"
                  required
                />
              </div>

              <EanNumbersInputSection
                eanNumbers={newProdEans}
                onChange={(next) => {
                  setNewProdEans(next);
                  if (newProdEanError && normalizeEanNumbers(next).length > 0) {
                    setNewProdEanError(null);
                  }
                }}
                error={newProdEanError}
                compact
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Brand *</label>
                  <input
                    type="text"
                    value={newProdBrand}
                    onChange={(e) => setNewProdBrand(e.target.value)}
                    placeholder="e.g. Realme"
                    className="w-full p-2 border rounded"
                    required
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700">Category *</label>
                    <button
                      type="button"
                      onClick={() => setShowQuickAddCat((p) => !p)}
                      className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      {showQuickAddCat ? 'Cancel' : '+ Write Custom Category'}
                    </button>
                  </div>
                    <select
                      value={newProdCategory}
                      onChange={(e) => {
                        if (e.target.value === '__add_new__' || e.target.value === 'other') {
                          setShowQuickAddCat(true);
                          setNewProdCategory('other');
                        } else {
                          setNewProdCategory(e.target.value as ProductCategory);
                        }
                      }}
                      className="w-full p-2 border rounded bg-white text-xs font-semibold"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                      <option value="__add_new__">✍️ Other (Write Your Category Name)...</option>
                    </select>

                    {(showQuickAddCat || newProdCategory === 'other') && (
                      <div className="mt-2 p-2.5 bg-indigo-50 border border-indigo-200 rounded-lg space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-indigo-900">
                            ✍️ Enter Custom Category Name:
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowQuickAddCat(false)}
                            className="text-[10px] text-slate-500 hover:text-slate-700"
                          >
                            Hide
                          </button>
                        </div>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={quickNewCatName}
                            onChange={(e) => setQuickNewCatName(e.target.value)}
                            placeholder="e.g. Footwear, Luggage, Sports & Fitness..."
                            className="flex-1 px-2 py-1.5 bg-white border border-indigo-300 rounded text-xs font-medium text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!quickNewCatName.trim()) return;
                              const res = addCategory({
                                name: quickNewCatName.trim(),
                                defaultGstRate: newProdGstRate || 18,
                              });
                              if (res.success && res.category) {
                                setNewProdCategory(res.category.id);
                                setQuickNewCatName('');
                                setShowQuickAddCat(false);
                              }
                            }}
                            className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[11px] font-bold cursor-pointer"
                          >
                            Add &amp; Select
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

              <div className={`grid ${isSuperAdmin ? 'grid-cols-3' : 'grid-cols-2'} gap-3`}>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">MRP (₹) *</label>
                  <input
                    type="number"
                    value={newProdMrp}
                    onChange={(e) => setNewProdMrp(Number(e.target.value))}
                    className="w-full p-2 border rounded font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Selling Price (₹) *</label>
                  <input
                    type="number"
                    value={newProdPrice}
                    onChange={(e) => setNewProdPrice(Number(e.target.value))}
                    className="w-full p-2 border rounded font-mono"
                    required
                  />
                </div>
                {isSuperAdmin && (
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Purchase Cost (₹)</label>
                    <input
                      type="number"
                      value={newProdCost}
                      onChange={(e) => setNewProdCost(Number(e.target.value))}
                      className="w-full p-2 border rounded font-mono"
                    />
                  </div>
                )}
              </div>

              <ProductSettlementPreviewCard
                salePrice={Number(newProdPrice) || 0}
                regularPrice={Number(newProdMrp) || Number(newProdPrice) || 0}
                categoryId={newProdCategory}
                outletCommissionRate={myStoreOutlet?.commissionRate}
                chargeSettings={storeChargeSettings}
                compact
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Opening Stock {canAdjustInventory ? '*' : '(Locked — Store Only)'}
                  </label>
                  <input
                    type="number"
                    value={canAdjustInventory ? newProdStock : 0}
                    onChange={(e) => canAdjustInventory && setNewProdStock(Number(e.target.value))}
                    disabled={!canAdjustInventory}
                    className={`w-full p-2 border rounded font-mono ${
                      !canAdjustInventory ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : ''
                    }`}
                    required={canAdjustInventory}
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">SKU</label>
                  <input
                    type="text"
                    value={newProdSku}
                    onChange={(e) => setNewProdSku(e.target.value)}
                    placeholder="e.g. JE-AU-BUDS-01"
                    className="w-full p-2 border rounded font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">GST Tax Rate *</label>
                  <select
                    value={newProdGstRate}
                    onChange={(e) => setNewProdGstRate(Number(e.target.value))}
                    className="w-full p-2 border rounded bg-white font-mono"
                  >
                    <option value={0}>0% (Exempt / Nil)</option>
                    <option value={5}>5% GST</option>
                    <option value={12}>12% GST</option>
                    <option value={18}>18% GST (Standard)</option>
                    <option value={28}>28% GST (Luxury)</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">HSN / SAC Code</label>
                  <input
                    type="text"
                    value={newProdHsnCode}
                    onChange={(e) => setNewProdHsnCode(e.target.value)}
                    placeholder="e.g. 8517, 8518, 8504"
                    className="w-full p-2 border rounded font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Image URL</label>
                <input
                  type="url"
                  value={newProdImage}
                  onChange={(e) => setNewProdImage(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full p-2 border rounded"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddProductModal(false)}
                  className="px-3 py-1.5 text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-blue-600 text-white rounded font-bold"
                >
                  Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Campaign Modal */}
      {showAddCampaign && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-6 max-w-md w-full space-y-4 shadow-xl text-xs">
            <h3 className="text-sm font-bold text-slate-900">Create Festive Campaign</h3>
            <form onSubmit={handleCreateCampaignSubmit} className="space-y-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Campaign Name *</label>
                <input
                  type="text"
                  value={campName}
                  onChange={(e) => setCampName(e.target.value)}
                  placeholder="e.g. Holi Electronics Mela"
                  className="w-full p-2 border rounded"
                  required
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Banner Headline *</label>
                <input
                  type="text"
                  value={campHeadline}
                  onChange={(e) => setCampHeadline(e.target.value)}
                  placeholder="e.g. Celebrate with up to 50% Off on Smart TVs"
                  className="w-full p-2 border rounded"
                  required
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Coupon Code</label>
                <input
                  type="text"
                  value={campCoupon}
                  onChange={(e) => setCampCoupon(e.target.value.toUpperCase())}
                  placeholder="e.g. HOLI300"
                  className="w-full p-2 border rounded font-mono"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Duration (Days)</label>
                <input
                  type="number"
                  value={campDays}
                  onChange={(e) => setCampDays(Number(e.target.value))}
                  className="w-full p-2 border rounded font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddCampaign(false)}
                  className="px-3 py-1.5 text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-blue-600 text-white rounded font-bold"
                >
                  Publish Campaign
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Store Full / Partial Order Cancellation Modal */}
      {cancellingOrder && (
        <StoreOrderCancellationModal
          order={cancellingOrder}
          onClose={() => setCancellingOrder(null)}
          onSuccess={() => setCancellingOrder(null)}
        />
      )}

      {/* Google Authenticator Registration QR Modal */}
      {showAuthenticatorQrModal && authenticatorTargetAccount && (
        <AdminAuthenticatorQrModal
          account={authenticatorTargetAccount}
          isOpen={showAuthenticatorQrModal}
          onClose={() => setShowAuthenticatorQrModal(false)}
          onUpdateAccount={(accId, updates) => {
            updateStoreStaffAccount(accId, updates);
          }}
        />
      )}

      {/* AI Product Assistant Studio Modal (Upload / Modify / Segregate) */}
      {showAiProductModal && (
        <AIProductAssistantModal
          isOpen={showAiProductModal}
          productToEdit={productForAiEdit}
          onClose={() => {
            setShowAiProductModal(false);
            setProductForAiEdit(null);
          }}
          onSuccess={() => {
            setShowAiProductModal(false);
            setProductForAiEdit(null);
          }}
        />
      )}

      {/* Product Approvals Queue Modal (Super Admin Review) */}
      {showApprovalsModal && (
        <ProductApprovalsQueueModal
          isOpen={showApprovalsModal}
          onClose={() => setShowApprovalsModal(false)}
          onEditProduct={(p) => {
            setProductForAiEdit(p);
            setShowAiProductModal(true);
          }}
        />
      )}

      {/* Multi-Seller Price & Offers Modal */}
      {multiSellerModalProduct && (
        <MultiSellerPriceModal
          product={multiSellerModalProduct}
          isOpen={Boolean(multiSellerModalProduct)}
          onClose={() => setMultiSellerModalProduct(null)}
        />
      )}

      {/* Order Dispatch Modal: Option 1 (In-House Rider) vs Option 2 (Express Shiprocket Carrier) */}
      {dispatchingOrder && (
        <OrderDispatchModal
          order={dispatchingOrder}
          isOpen={Boolean(dispatchingOrder)}
          onClose={() => setDispatchingOrder(null)}
          onSuccess={() => setDispatchingOrder(null)}
        />
      )}

      {/* Doorstep COD Cash / UPI QR Collection Modal */}
      {collectingCodOrder && (
        <CodCollectionModal
          order={collectingCodOrder}
          isOpen={Boolean(collectingCodOrder)}
          onClose={() => setCollectingCodOrder(null)}
          onSuccess={() => setCollectingCodOrder(null)}
        />
      )}

      {/* Product Dimensions, Volumetric Weight & Variations Modal */}
      {showVariantsModal && productForVariantsEdit && (
        <ProductVariantsAndDimensionsModal
          product={productForVariantsEdit}
          isOpen={showVariantsModal}
          onClose={() => {
            setShowVariantsModal(false);
            setProductForVariantsEdit(null);
          }}
          onSuccess={() => {
            setShowVariantsModal(false);
            setProductForVariantsEdit(null);
          }}
        />
      )}

      {/* Standalone Volumetric Weight Calculator Tool */}
      {showStandaloneVolumetricModal && (
        <VolumetricWeightCalculatorModal
          isOpen={showStandaloneVolumetricModal}
          onClose={() => setShowStandaloneVolumetricModal(false)}
        />
      )}

      {/* RTO Review Modal for Store Manager & Admin (Full Screen) */}
      {reviewingRtoOrder && (
        <div
          className="fixed inset-0 z-50 bg-white w-screen h-screen flex flex-col items-center justify-center p-4 sm:p-8 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-sm border border-slate-200 my-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-rose-600" />
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Store Review: RTO Return Request ({reviewingRtoOrder.id})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewingRtoOrder(null)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-rose-950 uppercase text-[11px] tracking-wider">
                    Reported RTO Reason:
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    {reviewingRtoOrder.rtoRequest?.requestedAt
                      ? new Date(reviewingRtoOrder.rtoRequest.requestedAt).toLocaleString()
                      : 'Just now'}
                  </span>
                </div>
                <p className="text-rose-900 font-bold text-xs">
                  {reviewingRtoOrder.rtoRequest?.reasonText || reviewingRtoOrder.rtoRequest?.reason}
                </p>
                {reviewingRtoOrder.rtoRequest?.riderNotes && (
                  <p className="text-slate-700 text-[11px] bg-white p-2.5 rounded-lg border border-rose-100 italic">
                    <strong>Rider Note:</strong> &quot;{reviewingRtoOrder.rtoRequest.riderNotes}&quot;
                  </p>
                )}
                <p className="text-slate-500 text-[11px]">
                  <strong>Assigned Rider:</strong> {reviewingRtoOrder.rtoRequest?.riderName || reviewingRtoOrder.deliveryStaffName || 'In-House Rider'}
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
                <p><strong>Customer:</strong> {reviewingRtoOrder.customer.name} ({reviewingRtoOrder.shippingAddress?.phone || reviewingRtoOrder.customer.phone})</p>
                <p className="text-slate-500"><strong>Address:</strong> {reviewingRtoOrder.shippingAddress?.addressLine || reviewingRtoOrder.customer.address}, {reviewingRtoOrder.shippingAddress?.city || 'Nalasopara'}</p>
                <p><strong>Total:</strong> <span className="font-mono font-bold text-slate-900">{formatINR(reviewingRtoOrder.finalTotal)}</span> ({reviewingRtoOrder.paymentMethod.toUpperCase()})</p>
              </div>

              <div className="space-y-2">
                <label className="font-bold text-slate-800 block">Store Decision:</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRtoReviewDecision('approved');
                      setRtoReviewNotes('RTO approved. Package received back into store shelf inventory.');
                    }}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                      rtoReviewDecision === 'approved'
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-bold shadow-2xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Approve & Restock</span>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1 font-normal leading-relaxed">
                      Accept package return. Automatically restocks product units into store shelf inventory.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRtoReviewDecision('rejected');
                      setRtoReviewNotes('Store contacted customer and customer is reachable. Please re-attempt doorstep delivery immediately!');
                    }}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                      rtoReviewDecision === 'rejected'
                        ? 'bg-rose-50 border-rose-400 text-rose-950 font-bold shadow-2xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-rose-800">
                      <X className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Reject & Re-deliver</span>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1 font-normal leading-relaxed">
                      Decline RTO. Sends an urgent instruction popup to the rider to re-attempt doorstep delivery.
                    </p>
                  </button>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Manager Review Notes / Instruction to Rider:
                </label>
                <textarea
                  rows={2}
                  value={rtoReviewNotes}
                  onChange={(e) => setRtoReviewNotes(e.target.value)}
                  className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setReviewingRtoOrder(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const res = reviewOrderRto(reviewingRtoOrder.id, rtoReviewDecision, rtoReviewNotes);
                    setRtoActionFeedback({
                      type: res.success ? 'success' : 'error',
                      message: res.message,
                    });
                    setReviewingRtoOrder(null);
                    setTimeout(() => setRtoActionFeedback(null), 4000);
                  }}
                  className={`px-5 py-2 text-white rounded-xl font-bold cursor-pointer shadow-sm transition-colors ${
                    rtoReviewDecision === 'approved'
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-rose-600 hover:bg-rose-500'
                  }`}
                >
                  Confirm {rtoReviewDecision === 'approved' ? 'Approval & Restock' : 'Rejection & Re-attempt'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* UPI Payment Manual Bank Verification & Approval Modal (Full Screen) */}
      {reviewingPaymentOrder && (() => {
        const expectedAmt =
          reviewingPaymentOrder.paymentDetails?.expectedAmount ??
          (reviewingPaymentOrder.isPartialPrepaidCod && reviewingPaymentOrder.partialPrepaidAmount
            ? reviewingPaymentOrder.partialPrepaidAmount
            : reviewingPaymentOrder.finalTotal);
        return (
          <div className="fixed inset-0 z-50 bg-white w-screen h-screen flex flex-col items-center justify-center p-4 sm:p-8 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full overflow-hidden shadow-sm animate-in zoom-in-95 duration-200">
              <div className="p-4 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <QrCode className="w-5 h-5 text-emerald-400" />
                  <div>
                    <h3 className="text-sm font-black">Manual Bank Verification — Direct UPI Payment</h3>
                    <p className="text-[11px] text-slate-300 font-mono">
                      {reviewingPaymentOrder.id} • Expected Locked Credit: {formatINR(expectedAmt)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReviewingPaymentOrder(null);
                    setBankVerifiedAmountInput('');
                    setPaymentReviewError(null);
                  }}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-4 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="font-bold text-slate-900">{reviewingPaymentOrder.customer.name}</div>
                    <div className="text-[11px] text-slate-500">{reviewingPaymentOrder.customer.phone}</div>
                    {reviewingPaymentOrder.paymentDetails?.upiAppSelected && (
                      <div className="text-[10px] text-slate-600 mt-1">
                        App Used: <strong>{reviewingPaymentOrder.paymentDetails.upiAppSelected}</strong>
                      </div>
                    )}
                  </div>
                  <div className="sm:text-right space-y-0.5">
                    <div className="text-[10px] uppercase font-bold text-slate-500">
                      Backend-Locked Payable Amount
                    </div>
                    <div className="text-base font-mono font-black text-emerald-700">
                      {formatINR(expectedAmt)}
                    </div>
                    {reviewingPaymentOrder.paymentDetails?.utrNumber && (
                      <div className="text-[11px] font-mono font-bold text-slate-900">
                        UTR: {reviewingPaymentOrder.paymentDetails.utrNumber}
                      </div>
                    )}
                    {reviewingPaymentOrder.paymentDetails?.upiTxnRef && (
                      <div className="text-[10px] font-mono text-slate-500">
                        Ref: {reviewingPaymentOrder.paymentDetails.upiTxnRef}
                      </div>
                    )}
                  </div>
                </div>

                {reviewingPaymentOrder.paymentDetails?.screenshotUrl ? (
                  <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-100">
                    <img
                      src={reviewingPaymentOrder.paymentDetails.screenshotUrl}
                      alt="Payment Screenshot"
                      className="w-full max-h-72 object-contain mx-auto"
                    />
                  </div>
                ) : (
                  <div className="p-4 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-slate-500">
                    No screenshot attached (verify directly against bank statement using the 12-digit UTR above).
                  </div>
                )}

                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                  <label className="text-[11px] font-extrabold text-amber-950 block">
                    Exact Amount Credited in Bank Statement (₹) * — Must equal {formatINR(expectedAmt)}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={bankVerifiedAmountInput}
                    onChange={(e) => {
                      setBankVerifiedAmountInput(e.target.value);
                      if (paymentReviewError) setPaymentReviewError(null);
                    }}
                    placeholder={`Enter exact bank credit (e.g. ${expectedAmt.toFixed(2)})`}
                    className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <p className="text-[10px] text-amber-900">
                    Security Check: Confirm the credited amount in your bank/UPI Merchant statement. Approval is strictly blocked if the credited amount does not match {formatINR(expectedAmt)}.
                  </p>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Verification / Rejection Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={paymentReviewNote}
                    onChange={(e) => setPaymentReviewNote(e.target.value)}
                    placeholder="e.g., Credited in HDFC Current A/c matching UTR..."
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {paymentReviewError && (
                  <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-700 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{paymentReviewError}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
                  {reviewingPaymentOrder.paymentStatus !== 'verified_paid' && (
                    <button
                      type="button"
                      disabled={isVerifyingPaymentApi}
                      onClick={async () => {
                        setIsVerifyingPaymentApi(true);
                        setPaymentReviewError(null);
                        const reason =
                          paymentReviewNote.trim() || 'Payment not received / amount mismatch in bank statement';
                        try {
                          if (reviewingPaymentOrder.paymentDetails?.upiIntentId) {
                            await verifyServerUpiIntent(
                              reviewingPaymentOrder.paymentDetails.upiIntentId,
                              {
                                decision: 'reject',
                                rejectionReason: reason,
                              }
                            );
                          }
                          rejectUpiPayment(reviewingPaymentOrder.id, reason);
                          setRtoActionFeedback({
                            type: 'error',
                            message: `Order ${reviewingPaymentOrder.id} payment rejected.`,
                          });
                          setReviewingPaymentOrder(null);
                          setBankVerifiedAmountInput('');
                          setPaymentReviewNote('');
                          setTimeout(() => setRtoActionFeedback(null), 4000);
                        } finally {
                          setIsVerifyingPaymentApi(false);
                        }
                      }}
                      className="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold cursor-pointer transition-colors disabled:opacity-50"
                    >
                      Reject
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isVerifyingPaymentApi}
                    onClick={async () => {
                      const parsedBankAmt = Number(bankVerifiedAmountInput);
                      if (!Number.isFinite(parsedBankAmt) || parsedBankAmt <= 0) {
                        setPaymentReviewError(
                          `Please enter the exact bank-credited amount (${formatINR(expectedAmt)}) before approving.`
                        );
                        return;
                      }
                      if (Math.abs(parsedBankAmt - expectedAmt) > 0.005) {
                        setPaymentReviewError(
                          `Amount mismatch blocked: Bank credit ${formatINR(parsedBankAmt)} does not match locked order amount ${formatINR(expectedAmt)}. Reject this payment instead.`
                        );
                        return;
                      }

                      setIsVerifyingPaymentApi(true);
                      setPaymentReviewError(null);
                      try {
                        if (reviewingPaymentOrder.paymentDetails?.upiIntentId) {
                          const apiRes = await verifyServerUpiIntent(
                            reviewingPaymentOrder.paymentDetails.upiIntentId,
                            {
                              decision: 'approve',
                              bankVerifiedAmount: parsedBankAmt,
                              adminNote: paymentReviewNote.trim() || undefined,
                            }
                          );
                          // Block only on explicit validation/mismatch errors (not 401 when running without server session)
                          if (!apiRes.ok && apiRes.error && !/sign in|session|unauthorized|forbidden/i.test(apiRes.error)) {
                            setPaymentReviewError(apiRes.error);
                            setIsVerifyingPaymentApi(false);
                            return;
                          }
                        }

                        approveUpiPayment(
                          reviewingPaymentOrder.id,
                          paymentReviewNote.trim() || undefined,
                          undefined,
                          parsedBankAmt
                        );
                        setRtoActionFeedback({
                          type: 'success',
                          message: `Exact credit (${formatINR(parsedBankAmt)}) verified! Order ${reviewingPaymentOrder.id} moved to In Progress.`,
                        });
                        setReviewingPaymentOrder(null);
                        setBankVerifiedAmountInput('');
                        setPaymentReviewNote('');
                        setTimeout(() => setRtoActionFeedback(null), 4000);
                      } finally {
                        setIsVerifyingPaymentApi(false);
                      }
                    }}
                    className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer shadow-xs transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {isVerifyingPaymentApi
                        ? 'Verifying...'
                        : `Approve Exact Credit (${formatINR(expectedAmt)}) & Confirm Order`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* RTO Action Toast Notification */}
      {rtoActionFeedback && (
        <div
          className={`fixed bottom-6 right-6 z-50 p-4 rounded-xl shadow-xl border text-xs font-bold flex items-center gap-2 animate-in slide-in-from-bottom duration-200 ${
            rtoActionFeedback.type === 'success'
              ? 'bg-emerald-900 text-white border-emerald-700'
              : 'bg-rose-900 text-white border-rose-700'
          }`}
        >
          {rtoActionFeedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-400" />
          )}
          <span>{rtoActionFeedback.message}</span>
        </div>
      )}

      {/* Full-Screen Order Detail Modal */}
      {viewingOrderDetail && (
        <OrderDetailFullScreenModal
          order={orders.find((o) => o.id === viewingOrderDetail.id) || viewingOrderDetail}
          isOpen={Boolean(viewingOrderDetail)}
          onClose={() => setViewingOrderDetail(null)}
          onStatusUpdate={(newSt, note) => {
            updateOrderStatus(
              viewingOrderDetail.id,
              newSt,
              note,
              `${currentUser.name} (${currentRole.replace(/_/g, ' ')})`
            );
            setViewingOrderDetail({
              ...viewingOrderDetail,
              orderStatus: newSt,
              statusHistory: [
                ...(viewingOrderDetail.statusHistory || []),
                {
                  status: newSt,
                  timestamp: new Date().toISOString(),
                  note,
                  updatedBy: `${currentUser.name} (${currentRole.replace(/_/g, ' ')})`,
                },
              ],
            });
            setRtoActionFeedback({
              type: 'success',
              message: `Order ${viewingOrderDetail.id} updated to ${newSt.replace(/_/g, ' ')}.`,
            });
            setTimeout(() => setRtoActionFeedback(null), 3000);
          }}
          onOpenInvoice={() => {
            setSelectedOrderForModal(viewingOrderDetail);
            setActiveModal('invoice');
          }}
          onOpenDispatch={() => setDispatchingOrder(viewingOrderDetail)}
          onOpenCodCollect={() => setCollectingCodOrder(viewingOrderDetail)}
        />
      )}

      {/* Full-Screen Product Edit Modal */}
      {editingProductFullScreen && (
        <ProductEditFullScreenModal
          product={editingProductFullScreen}
          isOpen={Boolean(editingProductFullScreen)}
          onClose={() => setEditingProductFullScreen(null)}
          onSave={(updated) => {
            updateProduct(updated);
            setEditingProductFullScreen(null);
            setRtoActionFeedback({
              type: 'success',
              message: `Product "${updated.name}" updated successfully.`,
            });
            setTimeout(() => setRtoActionFeedback(null), 3000);
          }}
          onRequestJeAssured={(p) => setJeAssuredModalProduct(p)}
          isSuperAdmin={isSuperAdmin}
        />
      )}

      {/* Full-Screen JE Assured Certification & Badge Request Modal */}
      {jeAssuredModalProduct && (
        <JeAssuredRequestFullScreenModal
          product={jeAssuredModalProduct}
          isOpen={Boolean(jeAssuredModalProduct)}
          onClose={() => setJeAssuredModalProduct(null)}
          onSaveProduct={(updated) => {
            updateProduct(updated);
            setJeAssuredModalProduct(null);
            setRtoActionFeedback({
              type: 'success',
              message: updated.isJeAssured
                ? `JE Assured badge activated for "${updated.name}".`
                : `JE Assured badge removed from "${updated.name}".`,
            });
            setTimeout(() => setRtoActionFeedback(null), 3000);
          }}
          onOpenEditInfo={(p) => setEditingProductFullScreen(p)}
        />
      )}

      {/* Automated Order Confirmation Popups (Step 1: Payment, Step 2: Order Accept & Packer Assignment) */}
      {pendingOrderConfirmation && (
        <AdminOrderAutomationModal
          order={pendingOrderConfirmation.order}
          isOpen={Boolean(pendingOrderConfirmation)}
          step={pendingOrderConfirmation.step}
          onClose={() => setPendingOrderConfirmation(null)}
          onConfirmPayment={(orderId, utr, note) => confirmOrderPayment(orderId, utr, note)}
          onConfirmOrderAcceptance={(orderId, preferredPackerId) =>
            confirmOrderAcceptance(orderId, preferredPackerId)
          }
          onRejectOrder={(orderId, reason) => {
            rejectUpiPayment(orderId, reason);
            setPendingOrderConfirmation(null);
          }}
          onDutyPackers={onDutyPackers}
        />
      )}

      {/* Express Shipment Creation & AWB Generation Modal (Express Orders) */}
      {pendingExpressShipmentOrder && (
        <ExpressShipmentAwbModal
          order={pendingExpressShipmentOrder}
          isOpen={Boolean(pendingExpressShipmentOrder)}
          onClose={() => setPendingExpressShipmentOrder(null)}
          onConfirmShipment={(params) => createExpressShipmentAndAWB(params)}
          defaultCarrier={settings.defaultExpressCarrier || 'BlueDart'}
        />
      )}

      {/* Bulk Products & Categories XLSX Import / Export Modal */}
      <CatalogueXlsxModal
        isOpen={xlsxModalTab !== null}
        initialTab={xlsxModalTab || 'products'}
        onClose={() => setXlsxModalTab(null)}
        onSuccessToast={(msg) => {
          setRtoActionFeedback({ type: 'success', message: msg });
          setTimeout(() => setRtoActionFeedback(null), 4000);
        }}
      />
    </div>
    </Suspense>
  );
};


