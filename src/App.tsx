import React, { Suspense } from 'react';
import { MapPin } from 'lucide-react';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { StoreProvider, useStore } from './context/StoreContext';
import { ActionConfirmationProvider } from './context/ActionConfirmationContext';
import { RealtimeFulfilmentProvider } from './context/RealtimeFulfilmentContext';
import { OperationalAudioAlertOverlay } from './components/common/OperationalAudioAlertOverlay';
import { RoleSwitcherBanner } from './components/common/RoleSwitcherBanner';
import { Header } from './components/common/Header';
import { Footer } from './components/common/Footer';
import { HeroBanner } from './components/storefront/HeroBanner';
import { ProductGrid } from './components/storefront/ProductGrid';
import { CartDrawer } from './components/cart/CartDrawer';
import { OrderConfirmationModal } from './components/orders/OrderConfirmationModal';
import { CustomerDeliveryFeedbackModal } from './components/customer/CustomerDeliveryFeedbackModal';
import { QuickQRModal } from './components/common/QuickQRModal';
import { PWAInstallBanner } from './components/common/PWAInstallBanner';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { MobileBottomNav } from './components/common/MobileBottomNav';
import { MapplsMapsProvider } from './components/common/MapplsMapsProvider';
import { PromotionalHomepageSlot } from './components/storefront/PromotionalHomepageSlots';
import { CategoryPills } from './components/storefront/CategoryPills';
import { BrandBaseSection } from './components/storefront/sections/BrandBaseSection';
import { PriceSaleBaseSection } from './components/storefront/sections/PriceSaleBaseSection';
import { WishlistCarouselSection } from './components/storefront/sections/WishlistCarouselSection';
import { StorefrontSurgeBanner } from './components/common/StorefrontSurgeBanner';
import { LiveNotificationToast } from './components/common/NotificationCenter';
import { AccessDeniedView } from './components/common/AccessDeniedView';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { CookieConsentManager } from './components/common/CookieConsentManager';
import { evaluatePortalRouteAccess } from './utils/rbacEngine';
import { captureStorefrontReferralFromUrl } from './services/affiliateService';
import { DomainRoutingProvider, useDomainRouting } from './context/DomainRoutingContext';
import { evaluateDomainModuleAccess } from './utils/domainRouter';
import { DomainUnknown404Page } from './components/common/DomainUnknown404Page';
import { DomainAuthGate } from './components/common/DomainAuthGate';
import { OPEN_PLAYLIST_EVENT, extractPlaylistSlugFromUrl } from './utils/heroBannerPlaylistStore';
import { subscribeFirebaseAuthState, testConnection } from './firebase';

// Lazy-loaded heavy storefront modals & dialogs (with stale-chunk recovery)
const FullScreenCategoryModal = lazyWithRetry(() =>
  import('./components/storefront/FullScreenCategoryModal').then((m) => ({ default: m.FullScreenCategoryModal })),
  'FullScreenCategoryModal'
);
const ProductDetailModal = lazyWithRetry(() =>
  import('./components/storefront/ProductDetailModal').then((m) => ({ default: m.ProductDetailModal })),
  'ProductDetailModal'
);
const MahaSaleModal = lazyWithRetry(() =>
  import('./components/storefront/MahaSaleModal').then((m) => ({ default: m.MahaSaleModal })),
  'MahaSaleModal'
);
const CheckoutModal = lazyWithRetry(() =>
  import('./components/checkout/CheckoutModal').then((m) => ({ default: m.CheckoutModal })),
  'CheckoutModal'
);
const OrderTrackingModal = lazyWithRetry(() =>
  import('./components/orders/OrderTrackingModal').then((m) => ({ default: m.OrderTrackingModal })),
  'OrderTrackingModal'
);
const PrintableInvoice = lazyWithRetry(() =>
  import('./components/orders/PrintableInvoice').then((m) => ({ default: m.PrintableInvoice })),
  'PrintableInvoice'
);
const CustomerAccountModal = lazyWithRetry(() =>
  import('./components/customer/CustomerAccountModal').then((m) => ({ default: m.CustomerAccountModal })),
  'CustomerAccountModal'
);
const PincodeCheckModal = lazyWithRetry(() =>
  import('./components/common/PincodeCheckModal').then((m) => ({ default: m.PincodeCheckModal })),
  'PincodeCheckModal'
);
const PolicyModal = lazyWithRetry(() =>
  import('./components/common/PolicyModal').then((m) => ({ default: m.PolicyModal })),
  'PolicyModal'
);
const HelpSupportModal = lazyWithRetry(() =>
  import('./components/common/HelpSupportModal').then((m) => ({ default: m.HelpSupportModal })),
  'HelpSupportModal'
);
const AuthModal = lazyWithRetry(() =>
  import('./components/common/AuthModal').then((m) => ({ default: m.AuthModal })),
  'AuthModal'
);
const OperationalAuthPage = lazyWithRetry(() =>
  import('./components/common/OperationalAuthPage').then((m) => ({ default: m.OperationalAuthPage })),
  'OperationalAuthPage'
);
const OperationalMpinGate = lazyWithRetry(() =>
  import('./components/common/OperationalMpinGate').then((m) => ({ default: m.OperationalMpinGate })),
  'OperationalMpinGate'
);
const OperationalProfileModal = lazyWithRetry(() =>
  import('./components/common/OperationalProfileModal').then((m) => ({ default: m.OperationalProfileModal })),
  'OperationalProfileModal'
);
const InternalOperationalRegistrationPage = lazyWithRetry(() =>
  import('./components/hr/InternalOperationalRegistrationPage').then((m) => ({
    default: m.InternalOperationalRegistrationPage,
  })),
  'InternalOperationalRegistrationPage'
);
const PromotionalLandingPageModal = lazyWithRetry(() =>
  import('./components/storefront/PromotionalLandingPageModal').then((m) => ({ default: m.PromotionalLandingPageModal })),
  'PromotionalLandingPageModal'
);
const LegalConsentGateModal = lazyWithRetry(() =>
  import('./components/common/LegalConsentGateModal').then((m) => ({ default: m.LegalConsentGateModal })),
  'LegalConsentGateModal'
);
const CustomerSupportChatbot = lazyWithRetry(() =>
  import('./components/common/CustomerSupportChatbot').then((m) => ({ default: m.CustomerSupportChatbot })),
  'CustomerSupportChatbot'
);

// Lazy-loaded operational portals & alternate views (with stale-chunk recovery)
const AdminDashboard = lazyWithRetry(() =>
  import('./components/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
  'AdminDashboard'
);
const DeliveryStaffPortal = lazyWithRetry(() =>
  import('./components/delivery/DeliveryStaffPortal').then((m) => ({ default: m.DeliveryStaffPortal })),
  'DeliveryStaffPortal'
);
const FestivalHomepage = lazyWithRetry(() =>
  import('./components/storefront/festival/FestivalHomepage').then((m) => ({ default: m.FestivalHomepage })),
  'FestivalHomepage'
);
const POSTerminal = lazyWithRetry(() =>
  import('./components/admin/pos/POSTerminal').then((m) => ({ default: m.POSTerminal })),
  'POSTerminal'
);
const WmsStation = lazyWithRetry(() =>
  import('./components/wms/WmsStation').then((m) => ({ default: m.WmsStation })),
  'WmsStation'
);
const DbSapPartnerPortal = lazyWithRetry(() =>
  import('./components/common/DbSapPartnerPortal').then((m) => ({ default: m.DbSapPartnerPortal })),
  'DbSapPartnerPortal'
);
const ServiceStoreView = lazyWithRetry(() =>
  import('./components/storefront/ServiceStoreView').then((m) => ({ default: m.ServiceStoreView })),
  'ServiceStoreView'
);
const StorePickupStorefront = lazyWithRetry(() =>
  import('./components/storefront/StorePickupStorefront').then((m) => ({ default: m.StorePickupStorefront })),
  'StorePickupStorefront'
);
const ProductPlaylistView = lazyWithRetry(() =>
  import('./components/storefront/ProductPlaylistView').then((m) => ({ default: m.ProductPlaylistView })),
  'ProductPlaylistView'
);
const ServiceProviderHub = lazyWithRetry(() =>
  import('./components/admin/ServiceProviderHub').then((m) => ({ default: m.ServiceProviderHub })),
  'ServiceProviderHub'
);
const DispatchDashboard = lazyWithRetry(() =>
  import('./components/dispatch/DispatchDashboard').then((m) => ({ default: m.DispatchDashboard })),
  'DispatchDashboard'
);
const FinanceDashboard = lazyWithRetry(() =>
  import('./components/finance/FinanceDashboard').then((m) => ({ default: m.FinanceDashboard })),
  'FinanceDashboard'
);
const VendorPortalView = lazyWithRetry(() =>
  import('./components/vendor/VendorPortalView').then((m) => ({ default: m.VendorPortalView })),
  'VendorPortalView'
);
const InfluencerAffiliateHub = lazyWithRetry(() =>
  import('./components/affiliate/InfluencerAffiliateHub').then((m) => ({ default: m.InfluencerAffiliateHub })),
  'InfluencerAffiliateHub'
);

const PortalLoadingFallback: React.FC = () => (
  <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 p-8 text-slate-600">
    <div className="w-8 h-8 rounded-full border-3 border-slate-200 border-t-blue-600 animate-spin" />
    <p className="text-xs font-semibold tracking-wide text-slate-500">Loading workspace module...</p>
  </div>
);

const AppContent: React.FC = () => {
  const {
    currentRole,
    currentUser,
    isAuthenticated,
    isOperationalView,
    isPartnerPortalOpen,
    previewFestivalCampaign,
    setPreviewFestivalCampaign,
    activeModal,
    setActiveModal,
    fullScreenCategory,
    logoutUser,
    searchQuery,
    selectedCategory,
    setSelectedCategory,
    products,
    categories,
    setSelectedProductForDetail,
    activeBudgetFilter,
    activeStoreMode,
    openPolicyModal,
    rbacRoles,
    currentRbacSubject,
    checkPermission,
    logRbacAudit,
    sessionRevocationNotice,
    dismissSessionRevocationNotice,
    customerLocation,
    locationServiceability,
    pickupStoreQrOutletId,
  } = useStore();

  const {
    domainContext,
    mappings: domainMappings,
    primaryRootDomain,
    simulateDomain,
    navigateToDomain,
  } = useDomainRouting();

  const [blockedRouteState, setBlockedRouteState] = React.useState<{
    target: string;
    reason: string;
    requiredPermission: string;
  } | null>(null);

  const [activePlaylistSlug, setActivePlaylistSlug] = React.useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return extractPlaylistSlugFromUrl(`${window.location.pathname}${window.location.hash}`);
  });

  const [gmpQuotaExceeded, setGmpQuotaExceeded] = React.useState(false);

  React.useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  React.useEffect(() => {
    void testConnection();
    const unsub = subscribeFirebaseAuthState(() => {
      // Keeps Firebase Phone Auth session readiness synced
    });
    return () => unsub();
  }, []);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromUrl = () => {
      setActivePlaylistSlug(
        extractPlaylistSlugFromUrl(`${window.location.pathname}${window.location.hash}`)
      );
    };
    const onOpenPlaylist = (event: Event) => {
      const detail = (event as CustomEvent<{ slug?: string }>).detail;
      if (detail?.slug) {
        setActivePlaylistSlug(detail.slug);
      } else {
        syncFromUrl();
      }
    };
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('hashchange', syncFromUrl);
    window.addEventListener(OPEN_PLAYLIST_EVENT, onOpenPlaylist);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('hashchange', syncFromUrl);
      window.removeEventListener(OPEN_PLAYLIST_EVENT, onOpenPlaylist);
    };
  }, []);

  const isHostnameMatched = domainContext.resolutionStatus === 'matched' && Boolean(domainContext.mapping);
  const activeDomainModules = React.useMemo(
    () =>
      isHostnameMatched
        ? domainContext.modules && domainContext.modules.length > 0
          ? domainContext.modules
          : domainContext.module
          ? [domainContext.module]
          : []
        : [],
    [isHostnameMatched, domainContext.modules, domainContext.module]
  );
  const activeDomainModule = isHostnameMatched ? domainContext.module : null;
  const hasStorefrontModule = activeDomainModules.includes('storefront');
  const hasOperationalModules = activeDomainModules.some((m) => m !== 'storefront');
  const isOperationalSubdomain = Boolean(
    isHostnameMatched && hasOperationalModules && !hasStorefrontModule
  );
  const isHybridSubdomain = Boolean(
    isHostnameMatched && hasStorefrontModule && hasOperationalModules
  );

  const domainAccessDecision = React.useMemo(
    () =>
      evaluateDomainModuleAccess({
        domainContext,
        subject: currentRbacSubject,
        isAuthenticated,
        rolesRegistry: rbacRoles,
        mappings: domainMappings,
      }),
    [domainContext, currentRbacSubject, isAuthenticated, rbacRoles, domainMappings]
  );

  // Audit unauthorized cross-subdomain access attempts once per hostname/role pair
  const lastDeniedDomainKeyRef = React.useRef<string>('');
  React.useEffect(() => {
    if (
      isOperationalSubdomain &&
      isAuthenticated &&
      !domainAccessDecision.allowed &&
      !domainAccessDecision.requiresLogin
    ) {
      const key = `${domainContext.effectiveHostname}|${currentUser.id}|${currentRole}`;
      if (lastDeniedDomainKeyRef.current !== key) {
        lastDeniedDomainKeyRef.current = key;
        logRbacAudit({
          eventType: 'unauthorized_access',
          action: `domain.${activeDomainModule}`,
          module: 'routing',
          recordRef: domainContext.effectiveHostname,
          status: 'denied',
          detail: domainAccessDecision.reason,
        });
      }
    }
  }, [
    isOperationalSubdomain,
    isAuthenticated,
    domainAccessDecision.allowed,
    domainAccessDecision.requiresLogin,
    domainAccessDecision.reason,
    domainContext.effectiveHostname,
    activeDomainModule,
    currentUser.id,
    currentRole,
    logRbacAudit,
  ]);

  // On pure storefront domains, render Customer Storefront;
  // on pure operational subdomains, always render the domain-locked operational module once authorized;
  // on hybrid storefront+operational domains, allow public storefront and operational dashboards after login.
  const isDashboardView = isHostnameMatched
    ? isOperationalSubdomain
      ? domainAccessDecision.allowed
      : isHybridSubdomain && isOperationalView && isAuthenticated && currentRole !== 'customer'
    : isOperationalView && isAuthenticated && currentRole !== 'customer';

  const showHeroBanner =
    !searchQuery.trim() && selectedCategory === 'all' && activeBudgetFilter === null;

  // Capture affiliate/influencer ?ref= tracking parameters and open deep-linked product/category on storefront visits
  const deepLinkAppliedRef = React.useRef(false);
  React.useEffect(() => {
    void captureStorefrontReferralFromUrl();
  }, []);

  React.useEffect(() => {
    if (typeof window === 'undefined' || deepLinkAppliedRef.current) return;
    if (products.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const productParam = (
      params.get('product') ||
      params.get('productId') ||
      params.get('sku') ||
      ''
    ).trim();
    const pathMatch = window.location.pathname.match(/\/(?:product|products|item|p)\/([^/?#]+)/i);
    const rawTarget = productParam || (pathMatch ? decodeURIComponent(pathMatch[1]).trim() : '');

    if (rawTarget) {
      const normalized = rawTarget.toLowerCase();
      const matchedProduct = products.find((p) => {
        const slug = p.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
        return (
          p.id.toLowerCase() === normalized ||
          p.sku.toLowerCase() === normalized ||
          slug === normalized ||
          p.name.toLowerCase() === normalized
        );
      });
      if (matchedProduct) {
        deepLinkAppliedRef.current = true;
        setSelectedProductForDetail(matchedProduct);
        return;
      }
    }

    const categoryParam = (params.get('category') || params.get('cat') || '').trim();
    if (categoryParam) {
      const normCat = categoryParam.toLowerCase();
      const matchedCat = categories.find(
        (c) => c.id.toLowerCase() === normCat || c.name.toLowerCase() === normCat
      );
      if (matchedCat) {
        deepLinkAppliedRef.current = true;
        setSelectedCategory(matchedCat.id);
      }
    }
  }, [products, categories, setSelectedProductForDetail, setSelectedCategory]);

  // Handle PWA / TWA Home Screen App Shortcuts, Statutory Policy Deep-Links & Direct URL RBAC Route Protection
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const shortcutAction = params.get('action');
    const policyParam = (params.get('policy') || '').trim().toLowerCase();
    const portalParam = (params.get('portal') || '').trim().toLowerCase();
    const tabParam = (params.get('tab') || '').trim().toLowerCase();

    // Direct URL access guard for restricted portals & admin tabs
    if (portalParam || tabParam) {
      const targetKey = tabParam || portalParam;
      const decision = evaluatePortalRouteAccess(currentRbacSubject, targetKey, rbacRoles);
      if (!decision.allowed) {
        setBlockedRouteState({
          target: portalParam ? `?portal=${portalParam}${tabParam ? `&tab=${tabParam}` : ''}` : `?tab=${tabParam}`,
          reason: decision.reason,
          requiredPermission: `${decision.requiredModule}.view`,
        });
        logRbacAudit({
          eventType: 'unauthorized_access',
          action: 'direct_url_route_blocked',
          module: 'routing',
          recordRef: window.location.search,
          status: 'denied',
          detail: decision.reason,
        });
      } else {
        setBlockedRouteState(null);
      }
    } else {
      setBlockedRouteState(null);
    }

    const validPolicies = ['privacy', 'terms', 'returns', 'grievance', 'shipping', 'warranty', 'about', 'cookie'];
    if (policyParam && validPolicies.includes(policyParam)) {
      openPolicyModal(policyParam);
    } else if (shortcutAction === 'track') {
      if (isAuthenticated) {
        setActiveModal('order_tracking');
      } else {
        setActiveModal('order_tracking'); // StoreContext gate clears cache, sanitizes URL & redirects to Customer Login
      }
    } else if (shortcutAction === 'deals') {
      setActiveModal('maha_sale');
    } else if (shortcutAction === 'support' || shortcutAction === 'help') {
      setActiveModal('help_support');
    }

    const handleOpenSupportForm = () => setActiveModal('help_support');
    window.addEventListener('open-help-support-form', handleOpenSupportForm);
    return () => {
      window.removeEventListener('open-help-support-form', handleOpenSupportForm);
    };
  }, [setActiveModal, openPolicyModal, currentRbacSubject, rbacRoles, isAuthenticated]);

  // 1. Unknown domain -> Dedicated HTTP 404 Unknown Domain Page
  if (domainContext.resolutionStatus === 'unknown_domain') {
    return (
      <DomainUnknown404Page
        hostname={domainContext.effectiveHostname}
        isSimulated={domainContext.isSimulated}
        primaryRootDomain={primaryRootDomain}
        onExitSimulation={domainContext.isSimulated ? () => simulateDomain(null) : undefined}
      />
    );
  }

  // 2. Unauthenticated user on an operational subdomain -> Dedicated Operational Login Gate
  if (isOperationalSubdomain && domainContext.mapping && domainAccessDecision.requiresLogin) {
    return (
      <>
        <DomainAuthGate
          mapping={domainContext.mapping}
          isSimulated={domainContext.isSimulated}
          primaryRootDomain={primaryRootDomain}
          onOpenOperationalLogin={() => setActiveModal('operational_login')}
          onOpenPackerLogin={
            activeDomainModule === 'warehouse'
              ? () => setActiveModal('wms_packer_login')
              : undefined
          }
          onOpenStorefront={() => navigateToDomain(`www.${primaryRootDomain}`)}
          onExitSimulation={domainContext.isSimulated ? () => simulateDomain(null) : undefined}
        />
        {activeModal === 'operational_login' && (
          <Suspense fallback={null}>
            <OperationalAuthPage />
          </Suspense>
        )}
        {activeModal === 'operational_register' && (
          <Suspense fallback={null}>
            <InternalOperationalRegistrationPage />
          </Suspense>
        )}
        {activeModal === 'wms_packer_login' && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-50">
            <Suspense fallback={<PortalLoadingFallback />}>
              <WmsStation
                initialOpenPackerLogin={true}
                onBackToAdmin={() => setActiveModal(null)}
                onBackToStore={() => setActiveModal(null)}
              />
            </Suspense>
          </div>
        )}
      </>
    );
  }

  // 3. Authenticated user without RBAC permission for the current operational subdomain -> Isolated Access Denied
  if (isOperationalSubdomain && !domainAccessDecision.allowed) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        {domainContext.isSimulated && (
          <div className="bg-slate-900 text-white px-4 py-2 text-xs flex items-center justify-between gap-3">
            <span>
              Simulated domain preview: <strong className="font-mono">{domainContext.effectiveHostname}</strong>
            </span>
            <button
              type="button"
              onClick={() => simulateDomain(null)}
              className="underline hover:text-emerald-300 cursor-pointer"
            >
              Exit simulation
            </button>
          </div>
        )}
        <div className="flex-1 flex items-center justify-center p-4">
          <AccessDeniedView
            title={`${domainAccessDecision.requiredModuleLabel} Restricted`}
            reason={domainAccessDecision.reason}
            requiredPermission={`${activeDomainModule || 'domain'}.view`}
            targetResource={domainContext.effectiveHostname}
            userName={currentUser.name}
            userRole={currentRole}
            onGoBack={() => {
              if (domainAccessDecision.recommendedHostname) {
                navigateToDomain(domainAccessDecision.recommendedHostname);
              } else if (domainContext.isSimulated) {
                simulateDomain(null);
              }
            }}
            onLogout={logoutUser}
          />
        </div>
      </div>
    );
  }

  const resolveEffectivePortalModule = () => {
    const opsModules = activeDomainModules.filter((m) => m !== 'storefront');
    if (opsModules.length <= 1) return opsModules[0] || activeDomainModule;
    if (['delivery_staff', 'relay_rider', 'final_delivery_rider'].includes(String(currentRole)) && opsModules.includes('rider')) return 'rider';
    if (
      (currentRole === 'finance_admin' ||
        currentRole === 'finance_manager' ||
        currentRole === 'finance_staff') &&
      opsModules.includes('finance')
    ) {
      return 'finance';
    }
    if (
      (currentRole === 'mother_hub_admin' || currentRole === 'mother_hub_user') &&
      opsModules.includes('warehouse')
    ) {
      return 'warehouse';
    }
    if (
      (currentRole === 'dispatch_manager' || currentRole === 'dispatch_staff') &&
      opsModules.includes('ops')
    ) {
      return 'ops';
    }
    if (
      (currentRole === 'pos_user' ||
        currentRole === 'vendor' ||
        currentRole === 'supplier' ||
        currentRole === 'service_man' ||
        currentRole === 'service_provider') &&
      opsModules.includes('store')
    ) {
      return 'store';
    }
    if (opsModules.includes('admin')) return 'admin';
    return opsModules[0];
  };

  const effectivePortalModule = resolveEffectivePortalModule();

  const renderDomainOperationalModule = () => {
    switch (effectivePortalModule) {
      case 'warehouse':
        return (
          <WmsStation
            onBackToAdmin={() => navigateToDomain(`admin.${primaryRootDomain}`)}
            onBackToStore={() => navigateToDomain(`store.${primaryRootDomain}`)}
          />
        );
      case 'rider':
        return <DeliveryStaffPortal />;
      case 'finance':
        return <FinanceDashboard />;
      case 'ops':
        if (currentRole === 'dispatch_manager' || currentRole === 'dispatch_staff') {
          return <DispatchDashboard />;
        }
        return <AdminDashboard />;
      case 'store':
        if (currentRole === 'pos_user') {
          return <POSTerminal onClose={() => logoutUser()} isFullScreenMode={true} />;
        }
        if (currentRole === 'vendor' || currentRole === 'supplier') {
          return <VendorPortalView />;
        }
        if (currentRole === 'service_man') {
          return <ServiceProviderHub isStandaloneServiceManPortal={true} />;
        }
        if (currentRole === 'service_provider') {
          return (
            <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5">
              <ServiceProviderHub />
            </div>
          );
        }
        return <AdminDashboard />;
      case 'admin':
        if (currentRole === 'influencer') {
          return (
            <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-5">
              <InfluencerAffiliateHub forcedMode="influencer" />
            </div>
          );
        }
        if (currentRole === 'influencer_manager') {
          return (
            <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-5">
              <InfluencerAffiliateHub forcedMode="manager" />
            </div>
          );
        }
        return <AdminDashboard />;
      default:
        return <AdminDashboard />;
    }
  };

  const usesAdminOwnShell =
    isDashboardView &&
    !blockedRouteState &&
    (isOperationalSubdomain || isHybridSubdomain
      ? effectivePortalModule === 'admin' ||
        (effectivePortalModule === 'store' &&
          !['pos_user', 'vendor', 'supplier', 'service_man', 'service_provider'].includes(currentRole)) ||
        (effectivePortalModule === 'ops' &&
          !['dispatch_manager', 'dispatch_staff'].includes(currentRole))
      : !['delivery_staff', 'relay_rider', 'final_delivery_rider'].includes(String(currentRole)) &&
        currentRole !== 'vendor' &&
        currentRole !== 'supplier' &&
        currentRole !== 'service_man' &&
        currentRole !== 'service_provider' &&
        currentRole !== 'pos_user' &&
        currentRole !== 'dispatch_manager' &&
        currentRole !== 'dispatch_staff' &&
        currentRole !== 'finance_admin' &&
        currentRole !== 'finance_manager' &&
        currentRole !== 'finance_staff' &&
        currentRole !== 'influencer' &&
        currentRole !== 'influencer_manager');

  return (
    <div className={`min-h-screen flex flex-col bg-white text-slate-900 font-sans w-full max-w-full overflow-x-clip ${isDashboardView || isPartnerPortalOpen ? 'pb-0' : 'pb-16 md:pb-0'}`}>
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {domainContext.isSimulated && domainContext.mapping && (
        <div className="bg-slate-900 text-white px-4 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2 z-50">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-emerald-300 truncate">{domainContext.effectiveHostname}</span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-200 truncate">{domainContext.mapping.label}</span>
          </div>
          <button
            type="button"
            onClick={() => simulateDomain(null)}
            className="text-xs font-medium text-emerald-300 hover:text-white underline cursor-pointer whitespace-nowrap"
          >
            Exit Domain Preview
          </button>
        </div>
      )}
      {isPartnerPortalOpen && !isDashboardView ? (
        <ErrorBoundary sectionName="Partner Portal">
          <Suspense fallback={<PortalLoadingFallback />}>
            <DbSapPartnerPortal />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <>
          {/* Role Preview Switcher Banner - Strictly for Super Admin in operational mode */}
          {isDashboardView && isAuthenticated && currentUser.role === 'super_admin' && <RoleSwitcherBanner />}

          {/* Install App Banner - Shown only on customer storefront when not already installed or inside Android TWA */}
          {!isDashboardView && <PWAInstallBanner />}

          {/* Main Global Header (Omitted when AdminDashboard or Warehouse full-screen renders its own shell) */}
          {!usesAdminOwnShell && !(isDashboardView && effectivePortalModule === 'warehouse') && <Header />}

          {/* High Volume Surge Protection Storefront Alert Banner */}
          {!isOperationalSubdomain && <StorefrontSurgeBanner />}

          {/* Main View Router based on Hostname Domain Module or Active User Role */}
          <main
            className={`flex-1 w-full max-w-full min-w-0 ${
              isDashboardView ? '' : 'pb-8'
            }`}
          >
            {blockedRouteState ? (
              <AccessDeniedView
                title="Direct Route Access Blocked"
                reason={blockedRouteState.reason}
                requiredPermission={blockedRouteState.requiredPermission}
                targetResource={blockedRouteState.target}
                userName={currentUser.name}
                userRole={currentRole}
                onGoBack={() => {
                  if (typeof window !== 'undefined') {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                  setBlockedRouteState(null);
                }}
                onLogout={isAuthenticated ? logoutUser : undefined}
              />
            ) : isDashboardView ? (
              <ErrorBoundary
                key={`portal-${activeDomainModule || currentRole}`}
                sectionName="Operational Portal"
              >
                <Suspense fallback={<PortalLoadingFallback />}>
                  {isOperationalSubdomain || isHybridSubdomain ? (
                    renderDomainOperationalModule()
                  ) : ['delivery_staff', 'relay_rider', 'final_delivery_rider'].includes(String(currentRole)) ? (
                    <DeliveryStaffPortal />
                  ) : currentRole === 'vendor' || currentRole === 'supplier' ? (
                    <VendorPortalView />
                  ) : currentRole === 'service_man' ? (
                    <ServiceProviderHub isStandaloneServiceManPortal={true} />
                  ) : currentRole === 'service_provider' ? (
                    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5">
                      <ServiceProviderHub />
                    </div>
                  ) : currentRole === 'pos_user' ? (
                    <POSTerminal onClose={() => logoutUser()} isFullScreenMode={true} />
                  ) : currentRole === 'dispatch_manager' || currentRole === 'dispatch_staff' ? (
                    <DispatchDashboard />
                  ) : currentRole === 'finance_admin' ||
                    currentRole === 'finance_manager' ||
                    currentRole === 'finance_staff' ? (
                    <FinanceDashboard />
                  ) : currentRole === 'influencer' ? (
                    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-5">
                      <InfluencerAffiliateHub forcedMode="influencer" />
                    </div>
                  ) : currentRole === 'influencer_manager' ? (
                    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-5">
                      <InfluencerAffiliateHub forcedMode="manager" />
                    </div>
                  ) : (
                    <AdminDashboard />
                  )}
                </Suspense>
              </ErrorBoundary>
            ) : activeStoreMode === 'service' ? (
              <ErrorBoundary sectionName="Service Store">
                <Suspense fallback={<PortalLoadingFallback />}>
                  <ServiceStoreView />
                </Suspense>
              </ErrorBoundary>
            ) : activeStoreMode === 'pickup' && Boolean(pickupStoreQrOutletId) ? (
              <ErrorBoundary sectionName="Store Pickup">
                <Suspense fallback={<PortalLoadingFallback />}>
                  <StorePickupStorefront />
                </Suspense>
              </ErrorBoundary>
            ) : activePlaylistSlug ? (
              <ErrorBoundary sectionName="Product Playlist">
                <Suspense fallback={<PortalLoadingFallback />}>
                  <ProductPlaylistView
                    slug={activePlaylistSlug}
                    onBack={() => {
                      setActivePlaylistSlug(null);
                      if (typeof window !== 'undefined' && window.location.pathname.startsWith('/playlist/')) {
                        window.history.pushState({}, '', '/');
                      }
                    }}
                  />
                </Suspense>
              </ErrorBoundary>
            ) : (
              <>
                {customerLocation && !locationServiceability.isServiceable ? (
                  <div className="max-w-7xl mx-auto px-4 py-16 sm:py-24">
                    <div className="max-w-md mx-auto rounded-2xl bg-white border border-slate-200 shadow-xs p-8 text-center">
                      <div className="w-12 h-12 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto mb-3">
                        <MapPin className="w-6 h-6 text-rose-600" />
                      </div>
                      <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                        We are not available in your area
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveModal('pincode_check')}
                        className="mt-5 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>Change Location</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* TOP HOMEPAGE PROMOTIONAL SPACE (Announcement Bar / Banner / Badge) */}
                    <PromotionalHomepageSlot position="top" />

                    {previewFestivalCampaign ? (
                      <Suspense fallback={<PortalLoadingFallback />}>
                        <FestivalHomepage
                          activeCampaign={previewFestivalCampaign}
                          previewCampaign={previewFestivalCampaign}
                          onExitPreview={() => setPreviewFestivalCampaign(null)}
                        />
                      </Suspense>
                    ) : (
                      showHeroBanner && <HeroBanner />
                    )}

                    {/* STOREFRONT ALL CATEGORIES CAROUSEL SECTION */}
                    <CategoryPills />

                    {/* SHOP BY BRAND CAROUSEL SECTION */}
                    <BrandBaseSection />

                    {/* SHOP BY SALE PRICE (₹99, ₹199, ₹299, ₹399+) CAROUSEL SECTION */}
                    <PriceSaleBaseSection />

                    {/* WISHLIST ITEMS CAROUSEL SECTION */}
                    <WishlistCarouselSection />

                    {/* MIDDLE HOMEPAGE PROMOTIONAL SPACE (Interactive Cards / Deals / Sale Grids) */}
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-2 mb-4">
                      <PromotionalHomepageSlot position="middle" />
                    </div>

                    {/* Clean Product Catalog Grid */}
                    <div id="products-section" className="scroll-mt-4">
                      <ProductGrid />
                    </div>

                    {/* BOTTOM HOMEPAGE PROMOTIONAL SPACE (Showcase / Mega Banner / Festival Teaser) */}
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
                      <PromotionalHomepageSlot position="bottom" />
                    </div>
                  </>
                )}
              </>
            )}
          </main>

          {/* Customer Storefront Footer - Hidden on Admin, Store, Rider & Management Dashboards */}
          {!isDashboardView && <Footer />}

          {/* Mobile Fixed 5-Tab Bottom Navigation Bar (Home, Maha Sale, Categories, Account, Cart) */}
          {!isDashboardView && <MobileBottomNav />}
        </>
      )}

      {/* Modals & Dialogs (Heavy modals lazy-loaded on demand) */}
      {fullScreenCategory && (
        <Suspense fallback={null}>
          <FullScreenCategoryModal />
        </Suspense>
      )}
      {activeModal === 'product_detail' && (
        <Suspense fallback={null}>
          <ProductDetailModal />
        </Suspense>
      )}
      {activeModal === 'maha_sale' && (
        <Suspense fallback={null}>
          <MahaSaleModal />
        </Suspense>
      )}
      <CartDrawer />
      {activeModal === 'checkout' && (
        <Suspense fallback={<PortalLoadingFallback />}>
          <CheckoutModal />
        </Suspense>
      )}
      <OrderConfirmationModal />
      {activeModal === 'order_tracking' && (
        <Suspense fallback={null}>
          <OrderTrackingModal />
        </Suspense>
      )}
      {activeModal === 'invoice' && (
        <Suspense fallback={null}>
          <PrintableInvoice />
        </Suspense>
      )}
      {activeModal === 'customer_account' && (
        <Suspense fallback={null}>
          <CustomerAccountModal />
        </Suspense>
      )}
      {activeModal === 'pincode_check' && (
        <Suspense fallback={null}>
          <PincodeCheckModal />
        </Suspense>
      )}
      <QuickQRModal />
      {activeModal === 'policy' && (
        <Suspense fallback={null}>
          <PolicyModal />
        </Suspense>
      )}
      {activeModal === 'help_support' && (
        <Suspense fallback={null}>
          <HelpSupportModal />
        </Suspense>
      )}
      {activeModal === 'auth' && (
        <Suspense fallback={null}>
          <AuthModal />
        </Suspense>
      )}
      <Suspense fallback={null}>
        <LegalConsentGateModal />
      </Suspense>
      <Suspense fallback={null}>
        <OperationalMpinGate />
      </Suspense>
      <Suspense fallback={null}>
        <OperationalProfileModal />
      </Suspense>
      {activeModal === 'operational_login' && (
        <Suspense fallback={null}>
          <OperationalAuthPage />
        </Suspense>
      )}
      {activeModal === 'operational_register' && (
        <Suspense fallback={null}>
          <InternalOperationalRegistrationPage />
        </Suspense>
      )}
      {activeModal === 'promotional_page' && (
        <Suspense fallback={null}>
          <PromotionalLandingPageModal />
        </Suspense>
      )}
      {!isDashboardView && !isPartnerPortalOpen && <CustomerDeliveryFeedbackModal />}
      {!isDashboardView && !isPartnerPortalOpen && (
        <Suspense fallback={null}>
          <CustomerSupportChatbot />
        </Suspense>
      )}
      <LiveNotificationToast />
      <CookieConsentManager />
      <OfflineIndicator />
      {sessionRevocationNotice && (
        <div className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="space-y-1.5">
              <span className="inline-block px-2.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase tracking-wider">
                Device Session Ended
              </span>
              <h3 className="text-lg font-extrabold text-slate-900">
                You Were Signed Out for Security
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">{sessionRevocationNotice}</p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={dismissSessionRevocationNotice}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => {
                  const isOpNotice =
                    isOperationalSubdomain ||
                    /another device|away longer|session expired/i.test(sessionRevocationNotice || '');
                  dismissSessionRevocationNotice();
                  setActiveModal(isOpNotice ? 'operational_login' : 'auth');
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                Sign In Again
              </button>
            </div>
          </div>
        </div>
      )}
      {activeModal === 'pos_terminal' && !(isDashboardView && currentRole === 'pos_user') && (
        checkPermission('pos', 'view').allowed ? (
          <Suspense fallback={<PortalLoadingFallback />}>
            <POSTerminal onClose={() => setActiveModal(null)} isFullScreenMode={true} />
          </Suspense>
        ) : (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-50">
            <AccessDeniedView
              title="POS Terminal Restricted"
              reason={checkPermission('pos', 'view').reason}
              requiredPermission="pos.view"
              targetResource="POS Terminal"
              userName={currentUser.name}
              userRole={currentRole}
              onGoBack={() => setActiveModal(null)}
            />
          </div>
        )
      )}
      {(activeModal === 'wms_station' || activeModal === 'wms_packer_login') && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-50">
          {activeModal === 'wms_station' && !checkPermission('warehouse_wms', 'view').allowed ? (
            <AccessDeniedView
              title="Warehouse WMS Isolated"
              reason={checkPermission('warehouse_wms', 'view').reason}
              requiredPermission="warehouse_wms.view"
              targetResource="Warehouse Management System (WMS)"
              userName={currentUser.name}
              userRole={currentRole}
              onGoBack={() => setActiveModal(null)}
            />
          ) : (
            <Suspense fallback={<PortalLoadingFallback />}>
              <WmsStation
                initialOpenPackerLogin={activeModal === 'wms_packer_login'}
                onBackToAdmin={() => setActiveModal(null)}
                onBackToStore={() => setActiveModal(null)}
              />
            </Suspense>
          )}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary sectionName="Javed Electronics">
      <DomainRoutingProvider>
        <StoreProvider>
          <ActionConfirmationProvider>
            <RealtimeFulfilmentProvider>
              <MapplsMapsProvider>
                <AppContent />
                <OperationalAudioAlertOverlay />
              </MapplsMapsProvider>
            </RealtimeFulfilmentProvider>
          </ActionConfirmationProvider>
        </StoreProvider>
      </DomainRoutingProvider>
    </ErrorBoundary>
  );
}
