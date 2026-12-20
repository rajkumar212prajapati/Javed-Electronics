import React, { useMemo, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { doesOrderBelongToCustomer, isActiveOrderStatus } from '../../utils/orderSecurity';
import { Home, LayoutGrid, Flame, ShoppingCart, User } from 'lucide-react';

type MobileTabId = 'home' | 'categories' | 'maha_sale' | 'cart' | 'account';

export const MobileBottomNav: React.FC = () => {
  const {
    cart,
    orders,
    storeNotifications,
    currentUser,
    isAuthenticated,
    currentRole,
    setSearchQuery,
    setSelectedCategory,
    setSelectedBrand,
    setActiveStoreMode,
    activeModal,
    setActiveModal,
    setSelectedProductForDetail,
    setActivePromotionalPage,
    fullScreenCategory,
    setFullScreenCategory,
  } = useStore();

  const [activeNav, setActiveNav] = useState<MobileTabId>('home');

  const activeDeliveryOrders = useMemo(() => {
    if (!isAuthenticated || !currentUser?.id) return [];
    return orders.filter(
      (o) => doesOrderBelongToCustomer(o, currentUser) && isActiveOrderStatus(o.orderStatus)
    );
  }, [isAuthenticated, currentUser, orders]);

  const isDashboardView = isAuthenticated && currentRole !== 'customer';
  if (isDashboardView) return null;

  const cartItemCount = cart.reduce((total, item) => total + item.quantity, 0);
  const unreadNotificationCount =
    storeNotifications.filter((n) => !n.isRead).length + activeDeliveryOrders.length;

  const currentActiveTab: MobileTabId =
    activeModal === 'maha_sale'
      ? 'maha_sale'
      : activeModal === 'cart' || activeModal === 'checkout'
      ? 'cart'
      : activeModal === 'customer_account' || activeModal === 'auth'
      ? 'account'
      : fullScreenCategory
      ? 'categories'
      : activeNav;

  return (
    <nav
      aria-label="Customer storefront mobile navigation"
      className="fixed bottom-0 inset-x-0 z-[100] bg-white/95 backdrop-blur-md border-t border-slate-200 px-1.5 py-1.5 grid grid-cols-5 md:hidden shadow-[0_-4px_16px_rgba(0,0,0,0.06)] no-print"
    >
      {/* 1. Home */}
      <button
        type="button"
        onClick={() => {
          setActiveNav('home');
          setActiveModal(null);
          setFullScreenCategory(null);
          setSelectedProductForDetail(null);
          setActivePromotionalPage(null);
          setActiveStoreMode('sale');
          setSelectedCategory('all');
          setSelectedBrand('all');
          setSearchQuery('');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        aria-current={currentActiveTab === 'home' ? 'page' : undefined}
        className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg transition-colors cursor-pointer min-h-[48px] ${
          currentActiveTab === 'home'
            ? 'text-slate-950 font-extrabold'
            : 'text-slate-500 hover:text-slate-900 font-medium'
        }`}
      >
        <Home className={`w-5 h-5 ${currentActiveTab === 'home' ? 'text-rose-600' : ''}`} />
        <span className="text-[11px] leading-tight">Home</span>
      </button>

      {/* 2. Categories */}
      <button
        type="button"
        onClick={() => {
          setActiveNav('categories');
          setActiveModal(null);
          setSelectedProductForDetail(null);
          setActivePromotionalPage(null);
          setFullScreenCategory('all');
        }}
        aria-current={currentActiveTab === 'categories' ? 'page' : undefined}
        className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg transition-colors cursor-pointer min-h-[48px] ${
          currentActiveTab === 'categories'
            ? 'text-slate-950 font-extrabold'
            : 'text-slate-500 hover:text-slate-900 font-medium'
        }`}
      >
        <LayoutGrid
          className={`w-5 h-5 ${currentActiveTab === 'categories' ? 'text-rose-600' : ''}`}
        />
        <span className="text-[11px] leading-tight">Categories</span>
      </button>

      {/* 3. Maha Sale (Side by Categories) */}
      <button
        type="button"
        onClick={() => {
          setActiveNav('maha_sale');
          setFullScreenCategory(null);
          setSelectedProductForDetail(null);
          setActivePromotionalPage(null);
          setActiveModal('maha_sale');
        }}
        aria-current={currentActiveTab === 'maha_sale' ? 'page' : undefined}
        className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg transition-colors cursor-pointer min-h-[48px] ${
          currentActiveTab === 'maha_sale'
            ? 'text-rose-600 font-extrabold'
            : 'text-slate-500 hover:text-rose-600 font-medium'
        }`}
      >
        <Flame
          className={`w-5 h-5 ${
            currentActiveTab === 'maha_sale' ? 'text-rose-600 fill-rose-500' : 'text-rose-500'
          }`}
        />
        <span className="text-[11px] leading-tight">Maha Sale</span>
      </button>

      {/* 4. Cart */}
      <button
        type="button"
        onClick={() => {
          setActiveNav('cart');
          setFullScreenCategory(null);
          setActiveModal('cart');
        }}
        aria-label={`Cart (${cartItemCount} items)`}
        aria-current={currentActiveTab === 'cart' ? 'page' : undefined}
        className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg transition-colors cursor-pointer min-h-[48px] ${
          currentActiveTab === 'cart'
            ? 'text-slate-950 font-extrabold'
            : 'text-slate-500 hover:text-slate-900 font-medium'
        }`}
      >
        <span className="relative">
          <ShoppingCart
            className={`w-5 h-5 ${currentActiveTab === 'cart' ? 'text-rose-600' : ''}`}
          />
          {cartItemCount > 0 && (
            <span className="absolute -top-1.5 -right-2.5 bg-rose-600 text-white text-[9px] font-extrabold min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center tabular-nums">
              {cartItemCount > 99 ? '99+' : cartItemCount}
            </span>
          )}
        </span>
        <span className="text-[11px] leading-tight">Cart</span>
      </button>

      {/* 5. Account (Opens complete 15-item Customer Account Menu Drawer) */}
      <button
        type="button"
        onClick={() => {
          setActiveNav('account');
          window.dispatchEvent(new CustomEvent('open-customer-account-menu'));
        }}
        aria-label="Customer Account Menu"
        aria-current={currentActiveTab === 'account' ? 'page' : undefined}
        className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg transition-colors cursor-pointer min-h-[48px] ${
          currentActiveTab === 'account'
            ? 'text-slate-950 font-extrabold'
            : 'text-slate-500 hover:text-slate-900 font-medium'
        }`}
      >
        <span className="relative">
          <User className={`w-5 h-5 ${currentActiveTab === 'account' ? 'text-rose-600' : ''}`} />
          {unreadNotificationCount > 0 && (
            <span className="absolute -top-1 -right-1.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
          )}
        </span>
        <span className="text-[11px] leading-tight">Account</span>
      </button>
    </nav>
  );
};
