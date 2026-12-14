import React, { Suspense, lazy } from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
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
import { StorefrontSurgeBanner } from './components/common/StorefrontSurgeBanner';
import { LiveNotificationToast } from './components/common/NotificationCenter';
import { AccessDeniedView } from './components/common/AccessDeniedView';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { CookieConsentManager } from './components/common/CookieConsentManager';
import { evaluatePortalRouteAccess } from './utils/rbacEngine';
import { captureStorefrontReferralFromUrl } from './services/affiliateService';

// Lazy-loaded heavy storefront modals & dialogs (fetched on demand when opened)
const FullScreenCategoryModal = lazy(() =>
  import('./components/storefront/FullScreenCategoryModal').then((m) => ({ default: m.FullScreenCategoryModal }))
);
const ProductDetailModal = lazy(() =>
  import('./components/storefront/ProductDetailModal').then((m) => ({ default: m.ProductDetailModal }))
);
const MahaSaleModal = lazy(() =>
  import('./components/storefront/MahaSaleModal').then((m) => ({ default: m.MahaSaleModal }))
);
const CheckoutModal = lazy(() =>
  import('./components/checkout/CheckoutModal').then((m) => ({ default: m.CheckoutModal }))
);
const OrderTrackingModal = lazy(() =>
  import('./components/orders/OrderTrackingModal').then((m) => ({ default: m.OrderTrackingModal }))
);
const PrintableInvoice = lazy(() =>
  import('./components/orders/PrintableInvoice').then((m) => ({ default: m.PrintableInvoice }))
);
const CustomerAccountModal = lazy(() =>
  import('./components/customer/CustomerAccountModal').then((m) => ({ default: m.CustomerAccountModal }))
);
const PincodeCheckModal = lazy(() =>
  import('./components/common/PincodeCheckModal').then((m) => ({ default: m.PincodeCheckModal }))
);
const PolicyModal = lazy(() =>
  import('./components/common/PolicyModal').then((m) => ({ default: m.PolicyModal }))
);
const AuthModal = lazy(() =>
  import('./components/common/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const OperationalAuthPage = lazy(() =>
  import('./components/common/OperationalAuthPage').then((m) => ({ default: m.OperationalAuthPage }))
);
const PromotionalLandingPageModal = lazy(() =>
  import('./components/storefront/PromotionalLandingPageModal').then((m) => ({ default: m.PromotionalLandingPageModal }))
);
const LegalConsentGateModal = lazy(() =>
  import('./components/common/LegalConsentGateModal').then((m) => ({ default: m.LegalConsentGateModal }))
);
const CustomerSupportChatbot = lazy(() =>
  import('./components/common/CustomerSupportChatbot').then((m) => ({ default: m.CustomerSupportChatbot }))
);

// Lazy-loaded operational portals & alternate views to keep storefront initial bundle fast
const AdminDashboard = lazy(() =>
  import('./components/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const DeliveryStaffPortal = lazy(() =>
  import('./components/delivery/DeliveryStaffPortal').then((m) => ({ default: m.DeliveryStaffPortal }))
);
const FestivalHomepage = lazy(() =>
  import('./components/storefront/festival/FestivalHomepage').then((m) => ({ default: m.FestivalHomepage }))
);
const POSTerminal = lazy(() =>
  import('./components/admin/pos/POSTerminal').then((m) => ({ default: m.POSTerminal }))
);
const WmsStation = lazy(() =>
  import('./components/wms/WmsStation').then((m) => ({ default: m.WmsStation }))
);
const DbSapPartnerPortal = lazy(() =>
  import('./components/common/DbSapPartnerPortal').then((m) => ({ default: m.DbSapPartnerPortal }))
);
const ServiceStoreView = lazy(() =>
  import('./components/storefront/ServiceStoreView').then((m) => ({ default: m.ServiceStoreView }))
);
const ServiceProviderHub = lazy(() =>
  import('./components/admin/ServiceProviderHub').then((m) => ({ default: m.ServiceProviderHub }))
);
const DispatchDashboard = lazy(() =>
  import('./components/dispatch/DispatchDashboard').then((m) => ({ default: m.DispatchDashboard }))
);
const FinanceDashboard = lazy(() =>
  import('./components/finance/FinanceDashboard').then((m) => ({ default: m.FinanceDashboard }))
);
const VendorPortalView = lazy(() =>
  import('./components/vendor/VendorPortalView').then((m) => ({ default: m.VendorPortalView }))
);
const InfluencerAffiliateHub = lazy(() =>
  import('./components/affiliate/InfluencerAffiliateHub').then((m) => ({ default: m.InfluencerAffiliateHub }))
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
    activeBudgetFilter,
    activeStoreMode,
    openPolicyModal,
    rbacRoles,
    currentRbacSubject,
    checkPermission,
    logRbacAudit,
    sessionRevocationNotice,
    dismissSessionRevocationNotice,
  } = useStore();

  const [blockedRouteState, setBlockedRouteState] = React.useState<{
    target: string;
    reason: string;
    requiredPermission: string;
  } | null>(null);

  const isDashboardView = isOperationalView && isAuthenticated && currentRole !== 'customer';
  const showHeroBanner =
    !searchQuery.trim() && selectedCategory === 'all' && activeBudgetFilter === null;

  // Capture affiliate/influencer ?ref= tracking parameters on storefront visits
  React.useEffect(() => {
    void captureStorefrontReferralFromUrl();
  }, []);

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
      setActiveModal('order_tracking');
    } else if (shortcutAction === 'deals') {
      setActiveModal('maha_sale');
    }
  }, [setActiveModal, openPolicyModal, currentRbacSubject, rbacRoles]);

  return (
    <div className={`min-h-screen flex flex-col bg-white text-slate-900 font-sans w-full max-w-full overflow-x-clip ${isDashboardView || isPartnerPortalOpen ? 'pb-0' : 'pb-16 md:pb-0'}`}>
      {isPartnerPortalOpen && !isDashboardView ? (
        <ErrorBoundary sectionName="Partner Portal">
          <Suspense fallback={<PortalLoadingFallback />}>
            <DbSapPartnerPortal />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <>
          {/* Role Preview Switcher Banner - Strictly for Super Admin in operational mode */}
          {isOperationalView && isAuthenticated && currentUser.role === 'super_admin' && <RoleSwitcherBanner />}

          {/* Install App Banner - Shown only on customer storefront when not already installed or inside Android TWA */}
          {!isDashboardView && <PWAInstallBanner />}

          {/* Main Global Header (Omitted when AdminDashboard renders its own full sidebar + topbar shell) */}
          {!(
            isDashboardView &&
            !blockedRouteState &&
            currentRole !== 'delivery_staff' &&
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
            currentRole !== 'influencer_manager'
          ) && <Header />}

          {/* High Volume Surge Protection Storefront Alert Banner */}
          <StorefrontSurgeBanner />

          {/* Main View Router based on Active User Role */}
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
              <ErrorBoundary sectionName="Operational Portal">
                <Suspense fallback={<PortalLoadingFallback />}>
                  {currentRole === 'delivery_staff' ? (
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

                {/* STOREFRONT ALL CATEGORIES SECTION (Click any category to view all items in full screen) */}
                <CategoryPills />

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
      {activeModal === 'auth' && (
        <Suspense fallback={null}>
          <AuthModal />
        </Suspense>
      )}
      <Suspense fallback={null}>
        <LegalConsentGateModal />
      </Suspense>
      {activeModal === 'operational_login' && (
        <Suspense fallback={null}>
          <OperationalAuthPage />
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
                  dismissSessionRevocationNotice();
                  setActiveModal('auth');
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
      <StoreProvider>
        <MapplsMapsProvider>
          <AppContent />
        </MapplsMapsProvider>
      </StoreProvider>
    </ErrorBoundary>
  );
}
