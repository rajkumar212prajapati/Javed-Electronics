import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/currency';
import { doesOrderBelongToCustomer, isActiveOrderStatus } from '../../utils/orderSecurity';
import { formatShortLocationLabel } from '../../utils/locationServiceability';
import {
  Search,
  ShoppingCart,
  Heart,
  User,
  MapPin,
  Package,
  Menu,
  X,
  QrCode,
  LogOut,
  KeyRound,
  Boxes,
  Store,
  ShoppingBag,
  Wrench,
  Tag,
  Truck,
  ChevronRight,
  Lock,
} from 'lucide-react';
import { dispatchOperationalProfileAction } from '../../services/employeeOnboardingApi';
import { dispatchOperationalMpinAction } from '../../services/operationalSessionService';
import { PWAInstallButton } from './PWAInstallButton';
import { PredictiveSearchDropdown, saveRecentSearch } from './PredictiveSearchDropdown';
import { NotificationCenter } from './NotificationCenter';
import { DesktopCategoryMenu } from '../storefront/DesktopCategoryMenu';
import { CustomerAccountMenuDrawer } from '../customer/CustomerAccountMenuDrawer';

export const Header: React.FC = () => {
  const {
    cart,
    wishlist,
    orders,
    storeNotifications,
    cartSubtotal,
    searchQuery,
    setSearchQuery,
    setSelectedCategory,
    setSelectedBrand,
    setActiveBudgetFilter,
    activeModal,
    setActiveModal,
    setSelectedOrderForModal,
    openQrModal,
    outlets,
    activeOutlet,
    activeOutletId,
    setActiveOutletId,
    customerLocation,
    locationServiceability,
    brandingSettings,
    currentUser,
    currentRole,
    isAuthenticated,
    isOperationalView,
    setIsOperationalView,
    setAuthInitialMode,
    logoutUser,
    activeStoreMode,
    setActiveStoreMode,
  } = useStore();

  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [dismissedOrderBannerId, setDismissedOrderBannerId] = useState<string | null>(null);
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLogoLoadFailed(false);
  }, [brandingSettings.logoUrl]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchFocused(false);
      }
    };
    const handleOpenAccountMenu = () => {
      setAccountMenuOpen(true);
    };
    const handleFocusSearch = () => {
      setActiveStoreMode('sale');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      window.setTimeout(() => {
        searchInputRef.current?.focus();
        setIsSearchFocused(true);
      }, 120);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('open-customer-account-menu', handleOpenAccountMenu);
    window.addEventListener('focus-storefront-search', handleFocusSearch);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('open-customer-account-menu', handleOpenAccountMenu);
      window.removeEventListener('focus-storefront-search', handleFocusSearch);
    };
  }, [setActiveStoreMode]);

  const activeDeliveryOrders = useMemo(() => {
    if (!isAuthenticated || !currentUser?.id) return [];
    return orders.filter(
      (o) => doesOrderBelongToCustomer(o, currentUser) && isActiveOrderStatus(o.orderStatus)
    );
  }, [isAuthenticated, currentUser, orders]);

  const primaryActiveOrder = activeDeliveryOrders[0] || null;
  const unreadNotificationsCount =
    storeNotifications.filter((n) => !n.isRead).length + activeDeliveryOrders.length;

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (searchQuery.trim()) {
      saveRecentSearch(searchQuery.trim());
    }
    setIsSearchFocused(false);
    const prodSection = document.getElementById('products-section');
    if (prodSection) {
      prodSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectSuggestion = (text: string) => {
    setSearchQuery(text);
    saveRecentSearch(text);
    setIsSearchFocused(false);
    const prodSection = document.getElementById('products-section');
    if (prodSection) {
      prodSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectCategory = (categoryId: string) => {
    setSelectedCategory(categoryId);
    setSearchQuery('');
    setIsSearchFocused(false);
    const prodSection = document.getElementById('products-section');
    if (prodSection) {
      prodSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectBrand = (brand: string) => {
    setSelectedBrand(brand);
    setSearchQuery(brand);
    saveRecentSearch(brand);
    setIsSearchFocused(false);
    const prodSection = document.getElementById('products-section');
    if (prodSection) {
      prodSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const openProtectedAccountTab = (tab: 'wishlist' | 'orders') => {
    if (!isAuthenticated) {
      setAuthInitialMode('customer_login');
      setActiveModal('auth');
      return;
    }
    setActiveModal('customer_account');
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('open-customer-account-tab', { detail: { tab } }));
    }, 60);
  };

  const cartItemCount = cart.reduce((total, item) => total + item.quantity, 0);

  const handleStoreQr = () => {
    openQrModal({
      title: `Scan to Open ${brandingSettings.brandName || 'JEmart'} Store`,
      qrValue: typeof window !== 'undefined' ? window.location.origin : 'https://www.jemart.co.in',
      subtitle: 'Share this QR code with customers or scan on your smartphone camera',
    });
  };

  const brandName = brandingSettings.brandName || 'JEmart';
  const brandInitials =
    brandName
      .split(' ')
      .filter(Boolean)
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'JE';

  const isDashboardView = isOperationalView && isAuthenticated && currentRole !== 'customer';

  const defaultAddr =
    currentUser?.savedAddresses?.find((a) => a.isDefault) || currentUser?.savedAddresses?.[0];
  const shortLocationLabel = customerLocation
    ? formatShortLocationLabel(customerLocation)
    : defaultAddr?.area || 'Set Location';
  const isLocationUnavailable = Boolean(customerLocation) && !locationServiceability.isServiceable;

  // ============================================================================
  // 1. DASHBOARD HEADER (Strictly for Admin, Store Manager & Rider Portals)
  // ============================================================================
  if (isDashboardView) {
    return (
      <header className="sticky top-0 z-40 bg-linear-to-r from-slate-50/95 via-white to-indigo-50/30 backdrop-blur-md border-b border-slate-200/80 shadow-2xs no-print w-full max-w-full overflow-hidden box-border">
        <div className="max-w-7xl mx-auto px-2.5 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 w-full min-w-0 box-border">
          <div className="flex items-center gap-2 flex-1 min-w-0 overflow-hidden">
            <div
              className="w-8 h-8 rounded-lg text-white flex items-center justify-center font-extrabold text-sm shadow-xs shrink-0"
              style={{ backgroundColor: brandingSettings.theme.primaryColor || '#1d4ed8' }}
            >
              {brandInitials}
            </div>
            <div className="min-w-0 flex-1 overflow-hidden">
              <span className="text-xs sm:text-base font-bold tracking-tight text-slate-900 block truncate">
                {brandName.toUpperCase()}
              </span>
              {currentUser.role === 'super_admin' && currentRole === 'super_admin' ? (
                <div className="flex items-center gap-1 min-w-0 overflow-hidden">
                  <span className="text-[10px] text-slate-500 font-semibold tracking-wide uppercase shrink-0 hidden xs:inline">
                    {currentRole.replace('_', ' ').toUpperCase()} •
                  </span>
                  <select
                    aria-label="Switch Active Store"
                    value={activeOutlet?.id || activeOutletId}
                    onChange={(e) => setActiveOutletId(e.target.value)}
                    className="bg-transparent text-[10px] font-bold text-blue-700 uppercase tracking-wide border-none p-0 focus:outline-none cursor-pointer truncate max-w-[135px] sm:max-w-[260px]"
                  >
                    {outlets.map((o) => (
                      <option key={o.id} value={o.id} className="bg-white text-slate-900 normal-case">
                        {o.name} ({o.code})
                      </option>
                    ))}
                  </select>
                </div>
              ) : currentRole === 'marketing_manager' || currentRole === 'marketing_staff' ? (
                <span className="text-[10px] text-rose-600 font-bold tracking-wide uppercase block truncate">
                  {currentRole === 'marketing_manager'
                    ? 'STUDIOOS MAIN PORTAL'
                    : 'STUDIOOS EXECUTIVE & STAFF PORTAL'}
                </span>
              ) : (
                <span className="text-[10px] text-slate-500 font-semibold tracking-wide uppercase block truncate">
                  {currentRole.replace('_', ' ').toUpperCase()} PORTAL •{' '}
                  {activeOutlet?.name || 'All Outlets'}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsOperationalView(false)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-bold shadow-2xs transition active:scale-95 cursor-pointer"
              title="View Customer Storefront Home"
            >
              <Store className="w-3.5 h-3.5 text-blue-600" />
              <span className="hidden sm:inline">Storefront</span>
            </button>

            {(currentRole === 'super_admin' || activeOutlet?.ownershipModel === 'COCO') && (
              <button
                type="button"
                onClick={() => setActiveModal('wms_station')}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-emerald-400 border border-slate-700/80 text-xs font-bold shadow-2xs transition active:scale-95 cursor-pointer"
                title="Open FullfilmentOS"
              >
                <Boxes className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden sm:inline">FullfilmentOS</span>
              </button>
            )}

            <div className="flex items-center gap-1.5 bg-white/90 p-1 pl-1.5 rounded-xl border border-slate-200/90 shadow-2xs text-xs">
              <button
                type="button"
                onClick={() => dispatchOperationalProfileAction('profile')}
                title="My Profile, Photo, Password & M-PIN"
                aria-label="Open My Profile and Security"
                className="flex items-center gap-1.5 pr-1 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                {currentUser.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.name}
                    className="w-6 h-6 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-[#E6EFEA] text-[#0F5A3F] flex items-center justify-center text-[10px] font-black shrink-0">
                    {currentUser.name.charAt(0)}
                  </div>
                )}
                <span className="hidden sm:inline font-bold text-slate-800 truncate max-w-[120px]">
                  {currentUser.name.split(' ')[0]}
                </span>
              </button>
              <button
                type="button"
                onClick={() => dispatchOperationalMpinAction('lock')}
                title="Lock Session (M-PIN)"
                aria-label="Lock Session"
                className="p-1 text-slate-500 hover:text-emerald-700 rounded cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('operational_login')}
                title="Switch Operational Account"
                aria-label="Switch Operational Account"
                className="p-1 text-slate-500 hover:text-blue-700 rounded cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => logoutUser()}
                title="Sign Out"
                aria-label="Sign Out"
                className="p-1 text-slate-500 hover:text-rose-600 rounded cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </header>
    );
  }

  // ============================================================================
  // 2. CUSTOMER STOREFRONT MAIN NAVIGATION (JEmart Quick-Commerce Header)
  // ============================================================================
  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 text-slate-900 no-print w-full max-w-full overflow-visible box-border">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2.5 space-y-2.5 w-full box-border">
          {/* DESKTOP & MOBILE PRIMARY ROW */}
          <div className="flex items-center justify-between gap-2.5">
            {/* Left: JEmart Logo + Delivery Location Selector */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveStoreMode('sale');
                  setActiveBudgetFilter(null);
                  setSelectedCategory('all');
                  setSelectedBrand('all');
                  setSearchQuery('');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                aria-label={`${brandName} Home`}
                className="flex items-center gap-2 text-left cursor-pointer group min-w-0 shrink-0"
              >
                {brandingSettings.logoUrl && !logoLoadFailed ? (
                  <img
                    src={brandingSettings.logoUrl}
                    alt={brandName}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoLoadFailed(true)}
                    className="w-9 h-9 rounded-lg object-contain bg-slate-50 border border-slate-200 p-0.5 shrink-0"
                  />
                ) : (
                  <span
                    className="w-9 h-9 rounded-lg text-white flex items-center justify-center font-black text-xs shrink-0"
                    style={{ backgroundColor: brandingSettings.theme.primaryColor || '#0f172a' }}
                  >
                    {brandInitials}
                  </span>
                )}
                <div className="min-w-0">
                  <span className="font-extrabold text-sm sm:text-base tracking-tight text-slate-950 block leading-tight truncate">
                    {brandName}
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium block leading-tight truncate">
                    {activeStoreMode === 'service'
                      ? 'Doorstep Service'
                      : activeStoreMode === 'pickup'
                      ? 'Store Pickup'
                      : 'JEmart Quick Electronics'}
                  </span>
                </div>
              </button>

              {/* Desktop Delivery Location Icon */}
              <button
                type="button"
                onClick={() => setActiveModal('pincode_check')}
                aria-label={customerLocation ? `Location: ${shortLocationLabel}` : 'Select delivery location'}
                title={customerLocation ? `${shortLocationLabel}${isLocationUnavailable ? ' (Unavailable)' : ''}` : 'Select delivery location'}
                className={`relative hidden lg:flex items-center justify-center w-9 h-9 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                  isLocationUnavailable
                    ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-600'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                <MapPin className={`w-4 h-4 ${isLocationUnavailable ? 'text-rose-600' : 'text-rose-500'}`} />
                {isLocationUnavailable && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-rose-600" />
                )}
              </button>
            </div>

            {/* Center: Desktop Predictive Search Bar (Sale Store) */}
            {activeStoreMode === 'sale' && (
              <div ref={searchContainerRef} className="hidden md:block relative flex-1 min-w-[200px] max-w-xl">
                <form onSubmit={handleSearchSubmit} className="relative w-full">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onFocus={() => setIsSearchFocused(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setIsSearchFocused(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setIsSearchFocused(false);
                    }}
                    placeholder="Search smartphones, earbuds, TVs, chargers..."
                    aria-label="Search JEmart products"
                    className="w-full h-10 pl-9 pr-9 bg-slate-50 focus:bg-white text-slate-900 placeholder:text-slate-400 text-xs sm:text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => {
                        setSearchQuery('');
                        setIsSearchFocused(true);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-1"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </form>

                <PredictiveSearchDropdown
                  query={searchQuery}
                  isOpen={isSearchFocused}
                  onClose={() => setIsSearchFocused(false)}
                  onSelectSuggestion={handleSelectSuggestion}
                  onSelectCategory={handleSelectCategory}
                  onSelectBrand={handleSelectBrand}
                />
              </div>
            )}

            {/* Right: Desktop Customer Utilities (Wishlist, My Orders, Notifications, Cart, Profile) */}
            <div className="hidden md:flex items-center gap-1.5 shrink-0">
              {/* Wishlist with live count */}
              <button
                type="button"
                onClick={() => openProtectedAccountTab('wishlist')}
                aria-label={`Wishlist (${wishlist.length} items)`}
                className="relative h-10 px-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 hover:text-slate-950 flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer"
              >
                <span className="relative">
                  <Heart className="w-4 h-4" />
                  {wishlist.length > 0 && (
                    <span className="absolute -top-1.5 -right-2 bg-rose-600 text-white text-[9px] font-extrabold min-w-[15px] h-[15px] px-1 rounded-full flex items-center justify-center tabular-nums">
                      {wishlist.length}
                    </span>
                  )}
                </span>
                <span className="hidden xl:inline">Wishlist</span>
              </button>

              {/* My Orders with active delivery indicator */}
              <button
                type="button"
                onClick={() => openProtectedAccountTab('orders')}
                aria-label="My Orders"
                className="relative h-10 px-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 hover:text-slate-950 flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer"
              >
                <span className="relative">
                  <Package className="w-4 h-4" />
                  {activeDeliveryOrders.length > 0 && (
                    <span
                      title="Active order in delivery"
                      className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white"
                    />
                  )}
                </span>
                <span className="hidden xl:inline">My Orders</span>
              </button>

              {/* Notifications */}
              <NotificationCenter />

              {/* Cart with live item count + subtotal */}
              <button
                type="button"
                onClick={() => setActiveModal('cart')}
                aria-label={`Cart (${cartItemCount} items)`}
                className="h-10 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span className="relative">
                  <ShoppingCart className="w-4 h-4" />
                  {cartItemCount > 0 && (
                    <span className="absolute -top-2 -right-2 bg-rose-500 text-white text-[9px] font-extrabold min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center tabular-nums">
                      {cartItemCount}
                    </span>
                  )}
                </span>
                <span className="tabular-nums">
                  {cartSubtotal > 0 ? formatINR(cartSubtotal) : 'Cart'}
                </span>
              </button>

              {/* Customer Profile / Account Menu Trigger */}
              <button
                type="button"
                onClick={() => setAccountMenuOpen(true)}
                aria-label="Open Customer Account Menu"
                aria-expanded={accountMenuOpen}
                className={`relative h-10 px-3 rounded-lg border text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                  accountMenuOpen
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white hover:bg-slate-50 text-slate-900 border-slate-200'
                }`}
              >
                <span className="relative flex items-center justify-center w-6 h-6 rounded-md bg-slate-100 text-slate-800 text-[11px] font-extrabold">
                  {isAuthenticated ? (
                    (currentUser.name || 'C').charAt(0).toUpperCase()
                  ) : (
                    <User className="w-3.5 h-3.5" />
                  )}
                  {unreadNotificationsCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-rose-600 ring-2 ring-white" />
                  )}
                </span>
                <span className="max-w-[90px] truncate">
                  {isAuthenticated ? currentUser.name.split(' ')[0] : 'Account'}
                </span>
              </button>
            </div>

            {/* Mobile Compact Right Controls: Location + Notifications + Account Drawer Menu */}
            <div className="flex items-center gap-1.5 shrink-0 md:hidden">
              <button
                type="button"
                onClick={() => setActiveModal('pincode_check')}
                aria-label={customerLocation ? `Location: ${shortLocationLabel}` : 'Select delivery location'}
                title={customerLocation ? `${shortLocationLabel}${isLocationUnavailable ? ' (Unavailable)' : ''}` : 'Select delivery location'}
                className={`relative w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer shrink-0 ${
                  isLocationUnavailable
                    ? 'bg-rose-50 border-rose-200 text-rose-600'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <MapPin className={`w-4 h-4 ${isLocationUnavailable ? 'text-rose-600' : 'text-rose-500'}`} />
                {isLocationUnavailable && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-rose-600" />
                )}
              </button>

              <NotificationCenter compact />

              <button
                type="button"
                onClick={() => setAccountMenuOpen(true)}
                aria-label="Open Customer Account Menu"
                aria-expanded={accountMenuOpen}
                className="relative w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-800 hover:bg-slate-50 flex items-center justify-center cursor-pointer"
              >
                <Menu className="w-4 h-4" />
                {activeDeliveryOrders.length > 0 && (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-500" />
                )}
              </button>
            </div>
          </div>

          {/* DESKTOP ROW 2: Dynamic Categories Menu, Offers, Store Mode Switcher, Store QR */}
          <nav
            aria-label="Main storefront navigation"
            className="hidden md:flex items-center justify-between gap-3 pt-1.5 border-t border-slate-100"
          >
            <div className="flex items-center gap-2">
              {/* Dynamic Categories Mega-Menu */}
              <DesktopCategoryMenu />

              {/* Offers */}
              <button
                type="button"
                onClick={() => setActiveModal('maha_sale')}
                className={`h-9 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  activeModal === 'maha_sale'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
                }`}
              >
                <Tag className="w-3.5 h-3.5 shrink-0" />
                <span>Offers</span>
              </button>

              {/* Sale Store / Service Store Switcher */}
              <div
                role="tablist"
                aria-label="Switch between Sale Store and Service Store"
                className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeStoreMode === 'sale'}
                  onClick={() => {
                    setActiveStoreMode('sale');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`h-8 px-2.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    activeStoreMode === 'sale'
                      ? 'bg-white text-slate-950 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                  <span>Sale Store</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeStoreMode === 'service'}
                  onClick={() => {
                    setActiveStoreMode('service');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`h-8 px-2.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    activeStoreMode === 'service'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-blue-700'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5 shrink-0" />
                  <span>Service Store</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <PWAInstallButton variant="header" />
              <button
                type="button"
                onClick={handleStoreQr}
                title="Scan or Share Store QR"
                aria-label="Scan or Share Store QR"
                className="h-9 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 flex items-center gap-1.5 cursor-pointer transition-colors text-xs font-semibold"
              >
                <QrCode className="w-3.5 h-3.5 text-slate-700" />
                <span>Store QR</span>
              </button>
            </div>
          </nav>

          {/* MOBILE ROW 2: Sale Store / Service Store Switcher (Store Pickup is QR-URL only) */}
          <div className="md:hidden">
            <div
              role="tablist"
              aria-label="Switch Store Mode"
              className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeStoreMode === 'sale'}
                onClick={() => {
                  setActiveStoreMode('sale');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`py-1.5 px-2 rounded-md text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                  activeStoreMode === 'sale' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Sale Store</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeStoreMode === 'service'}
                onClick={() => {
                  setActiveStoreMode('service');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`py-1.5 px-2 rounded-md text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                  activeStoreMode === 'service' ? 'bg-blue-600 text-white' : 'text-slate-600'
                }`}
              >
                <Wrench className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Service Store</span>
              </button>
            </div>
          </div>
        </div>

        {/* Live Active Order Tracking Strip (Shown when an order is in active delivery) */}
        {isAuthenticated &&
          primaryActiveOrder &&
          dismissedOrderBannerId !== primaryActiveOrder.id && (
            <div className="bg-emerald-950 text-white border-t border-emerald-800">
              <div className="max-w-7xl mx-auto px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOrderForModal(primaryActiveOrder);
                    setActiveModal('order_tracking');
                  }}
                  className="flex items-center gap-2 min-w-0 text-left cursor-pointer hover:text-emerald-200 transition-colors"
                >
                  <Truck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">
                    <strong className="font-bold">Order {primaryActiveOrder.id}</strong> ·{' '}
                    <span className="capitalize text-emerald-200">
                      {primaryActiveOrder.orderStatus.replace(/_/g, ' ')}
                    </span>
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-0.5 font-bold text-emerald-300 shrink-0">
                    Track live <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedOrderBannerId(primaryActiveOrder.id)}
                  aria-label="Dismiss active order bar"
                  className="p-1 text-emerald-300 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
      </header>

      {/* Complete 15-Item Customer Account Menu Drawer */}
      <CustomerAccountMenuDrawer
        isOpen={accountMenuOpen}
        onClose={() => setAccountMenuOpen(false)}
      />
    </>
  );
};
