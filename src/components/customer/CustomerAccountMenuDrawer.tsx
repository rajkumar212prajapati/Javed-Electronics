import React, { useEffect, useMemo } from 'react';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/currency';
import { doesOrderBelongToCustomer, isActiveOrderStatus } from '../../utils/orderSecurity';
import {
  X,
  User,
  Package,
  Truck,
  Heart,
  ShoppingCart,
  Wallet,
  Tag,
  MapPin,
  Gift,
  Bell,
  Headphones,
  Info,
  FileText,
  ShieldCheck,
  LogOut,
  LogIn,
  ChevronRight,
  Lock,
} from 'lucide-react';

interface CustomerAccountMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CustomerAccountMenuDrawer: React.FC<CustomerAccountMenuDrawerProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    currentUser,
    isAuthenticated,
    orders,
    wishlist,
    cart,
    cartSubtotal,
    storeNotifications,
    customerLocation,
    brandingSettings,
    setActiveModal,
    setAuthInitialMode,
    setSelectedOrderForModal,
    openPolicyModal,
    logoutUser,
  } = useStore();

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const customerOrders = useMemo(() => {
    if (!isAuthenticated || !currentUser?.id) return [];
    return orders.filter((o) => doesOrderBelongToCustomer(o, currentUser));
  }, [isAuthenticated, currentUser, orders]);

  const activeDeliveryOrders = useMemo(
    () => customerOrders.filter((o) => isActiveOrderStatus(o.orderStatus)),
    [customerOrders]
  );

  const primaryActiveOrder = activeDeliveryOrders[0] || null;
  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const unreadNotificationsCount =
    storeNotifications.filter((n) => !n.isRead).length + activeDeliveryOrders.length;

  const defaultAddr =
    currentUser?.savedAddresses?.find((a) => a.isDefault) || currentUser?.savedAddresses?.[0];
  const locationLabel = customerLocation
    ? `${customerLocation.area || customerLocation.label}${customerLocation.pincode ? `, ${customerLocation.pincode}` : ''}`
    : defaultAddr
      ? `${defaultAddr.area}, ${defaultAddr.pincode}`
      : 'Select location';

  if (!isOpen) return null;

  const requireLoginThen = (onAuthorized: () => void) => {
    onClose();
    if (!isAuthenticated) {
      setAuthInitialMode('customer_login');
      setActiveModal('auth');
      return;
    }
    onAuthorized();
  };

  const openAccountTab = (
    tab: 'orders' | 'jecash' | 'referrals' | 'wishlist' | 'coupons' | 'profile',
    scrollToId?: string
  ) => {
    requireLoginThen(() => {
      setActiveModal('customer_account');
      window.setTimeout(() => {
        window.dispatchEvent(
          new CustomEvent('open-customer-account-tab', {
            detail: { tab, scrollToId },
          })
        );
      }, 60);
    });
  };

  const brandName = brandingSettings.brandName || 'JEmart';
  const jeCashBalance = Number(currentUser?.jeCashBalance || 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Customer Account Menu"
      className="fixed inset-0 z-[110] flex justify-end bg-slate-950/50 backdrop-blur-[2px] animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-sm bg-white h-[100dvh] flex flex-col shadow-2xl border-l border-slate-200 overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Top Customer Identity Header */}
        <div className="px-4 py-4 bg-slate-900 text-white shrink-0 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center text-base font-extrabold shrink-0">
                {isAuthenticated ? (
                  (currentUser.name || 'C').charAt(0).toUpperCase()
                ) : (
                  <User className="w-5 h-5 text-white/90" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold truncate">
                  {isAuthenticated ? currentUser.name : `Welcome to ${brandName}`}
                </h2>
                <p className="text-xs text-slate-300 truncate">
                  {isAuthenticated
                    ? currentUser.phone || currentUser.email || 'Signed-in Customer'
                    : 'Sign in to manage orders, wallet & addresses'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close account menu"
              className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Delivery Location Quick Selector */}
          <button
            type="button"
            onClick={() => {
              onClose();
              setActiveModal('pincode_check');
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-left text-xs transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="text-slate-200 truncate">
                Deliver to: <strong className="text-white">{locationLabel}</strong>
              </span>
            </div>
            <span className="text-[11px] font-bold text-amber-300 shrink-0">Change</span>
          </button>
        </div>

        {/* Active Delivery Tracking Strip (Shown when an order is in active delivery) */}
        {isAuthenticated && primaryActiveOrder && (
          <button
            type="button"
            onClick={() => {
              onClose();
              setSelectedOrderForModal(primaryActiveOrder);
              setActiveModal('order_tracking');
            }}
            className="px-4 py-3 bg-emerald-50 hover:bg-emerald-100/80 border-b border-emerald-200 text-left flex items-center justify-between gap-3 shrink-0 cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-emerald-950 truncate">
                  Active Order · {primaryActiveOrder.orderStatus.replace(/_/g, ' ')}
                </div>
                <div className="text-[11px] text-emerald-800 font-mono truncate">
                  {primaryActiveOrder.id} · Tap to track live
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-emerald-700 shrink-0" />
          </button>
        )}

        {/* Complete 15-Item Customer Account Navigation List */}
        <nav
          aria-label="Customer account navigation items"
          className="flex-1 overflow-y-auto py-2 px-2.5 space-y-4"
        >
          {/* Group 1: Shopping & Orders */}
          <div>
            <div className="px-3 pb-1.5 pt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Account &amp; Orders
            </div>
            <div className="space-y-0.5">
              {/* 1. My Profile */}
              <MenuRow
                icon={<User className="w-4 h-4 text-slate-600" />}
                label="My Profile"
                locked={!isAuthenticated}
                onClick={() => openAccountTab('profile')}
              />

              {/* 2. My Orders */}
              <MenuRow
                icon={<Package className="w-4 h-4 text-slate-600" />}
                label="My Orders"
                meta={
                  isAuthenticated && customerOrders.length > 0
                    ? activeDeliveryOrders.length > 0
                      ? `${activeDeliveryOrders.length} active · ${customerOrders.length}`
                      : String(customerOrders.length)
                    : undefined
                }
                highlightDot={activeDeliveryOrders.length > 0}
                locked={!isAuthenticated}
                onClick={() => openAccountTab('orders')}
              />

              {/* 3. Track Order */}
              <MenuRow
                icon={<Truck className="w-4 h-4 text-emerald-600" />}
                label="Track Order"
                meta={
                  primaryActiveOrder
                    ? primaryActiveOrder.orderStatus.replace(/_/g, ' ')
                    : undefined
                }
                highlightDot={Boolean(primaryActiveOrder)}
                locked={!isAuthenticated}
                onClick={() =>
                  requireLoginThen(() => {
                    if (primaryActiveOrder) {
                      setSelectedOrderForModal(primaryActiveOrder);
                    }
                    setActiveModal('order_tracking');
                  })
                }
              />

              {/* 4. My Wishlist */}
              <MenuRow
                icon={<Heart className="w-4 h-4 text-rose-600" />}
                label="My Wishlist"
                meta={wishlist.length > 0 ? String(wishlist.length) : undefined}
                locked={!isAuthenticated}
                onClick={() => openAccountTab('wishlist')}
              />

              {/* 5. My Cart */}
              <MenuRow
                icon={<ShoppingCart className="w-4 h-4 text-blue-600" />}
                label="My Cart"
                meta={
                  cartItemCount > 0
                    ? `${cartItemCount} · ${formatINR(cartSubtotal)}`
                    : 'Empty'
                }
                onClick={() => {
                  onClose();
                  setActiveModal('cart');
                }}
              />
            </div>
          </div>

          {/* Group 2: Payments, Savings & Addresses */}
          <div className="pt-2 border-t border-slate-100">
            <div className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Rewards, Wallet &amp; Addresses
            </div>
            <div className="space-y-0.5">
              {/* 6. Wallet & Payments */}
              <MenuRow
                icon={<Wallet className="w-4 h-4 text-indigo-600" />}
                label="Wallet & Payments"
                meta={isAuthenticated ? formatINR(jeCashBalance) : undefined}
                locked={!isAuthenticated}
                onClick={() => openAccountTab('jecash')}
              />

              {/* 7. Coupons & Offers */}
              <MenuRow
                icon={<Tag className="w-4 h-4 text-amber-600" />}
                label="Coupons & Offers"
                onClick={() => {
                  if (isAuthenticated) {
                    openAccountTab('coupons');
                  } else {
                    onClose();
                    setActiveModal('maha_sale');
                  }
                }}
              />

              {/* 8. Saved Addresses */}
              <MenuRow
                icon={<MapPin className="w-4 h-4 text-slate-600" />}
                label="Saved Addresses"
                meta={
                  isAuthenticated && currentUser.savedAddresses.length > 0
                    ? String(currentUser.savedAddresses.length)
                    : undefined
                }
                locked={!isAuthenticated}
                onClick={() => openAccountTab('profile', 'saved-addresses-section')}
              />

              {/* 9. Refer & Earn */}
              <MenuRow
                icon={<Gift className="w-4 h-4 text-emerald-600" />}
                label="Refer & Earn"
                locked={!isAuthenticated}
                onClick={() => openAccountTab('referrals')}
              />

              {/* 10. Notifications */}
              <MenuRow
                icon={<Bell className="w-4 h-4 text-blue-600" />}
                label="Notifications"
                meta={unreadNotificationsCount > 0 ? `${unreadNotificationsCount} unread` : undefined}
                highlightDot={unreadNotificationsCount > 0}
                onClick={() => {
                  onClose();
                  window.setTimeout(() => {
                    window.dispatchEvent(new CustomEvent('open-notifications-center'));
                  }, 50);
                }}
              />
            </div>
          </div>

          {/* Group 3: Support & Legal */}
          <div className="pt-2 border-t border-slate-100">
            <div className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Help &amp; Information
            </div>
            <div className="space-y-0.5">
              {/* 11. Help & Support */}
              <MenuRow
                icon={<Headphones className="w-4 h-4 text-rose-600" />}
                label="Help & Support"
                onClick={() => {
                  onClose();
                  setActiveModal('help_support');
                }}
              />

              {/* 12. About Us */}
              <MenuRow
                icon={<Info className="w-4 h-4 text-slate-600" />}
                label="About Us"
                onClick={() => {
                  onClose();
                  openPolicyModal('about');
                }}
              />

              {/* 13. Terms & Conditions */}
              <MenuRow
                icon={<FileText className="w-4 h-4 text-slate-600" />}
                label="Terms & Conditions"
                onClick={() => {
                  onClose();
                  openPolicyModal('terms');
                }}
              />

              {/* 14. Privacy Policy */}
              <MenuRow
                icon={<ShieldCheck className="w-4 h-4 text-slate-600" />}
                label="Privacy and Policy"
                onClick={() => {
                  onClose();
                  openPolicyModal('privacy');
                }}
              />
            </div>
          </div>
        </nav>

        {/* 15. Logout Footer */}
        <div className="p-3 border-t border-slate-200 bg-slate-50 shrink-0">
          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                logoutUser();
              }}
              className="w-full py-2.5 px-4 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                setAuthInitialMode('customer_login');
                setActiveModal('auth');
              }}
              className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>Login/Register</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface MenuRowProps {
  icon: React.ReactNode;
  label: string;
  meta?: string;
  highlightDot?: boolean;
  locked?: boolean;
  onClick: () => void;
}

const MenuRow: React.FC<MenuRowProps> = ({
  icon,
  label,
  meta,
  highlightDot,
  locked,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg hover:bg-slate-100 text-left transition-colors cursor-pointer min-h-[42px]"
  >
    <span className="flex items-center gap-3 min-w-0">
      <span className="relative shrink-0">
        {icon}
        {highlightDot && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white"
          />
        )}
      </span>
      <span className="text-xs sm:text-[13px] font-semibold text-slate-800 truncate">{label}</span>
    </span>
    <span className="flex items-center gap-1.5 shrink-0">
      {meta && (
        <span className="text-[11px] font-semibold text-slate-500 tabular-nums capitalize">
          {meta}
        </span>
      )}
      {locked && <Lock className="w-3 h-3 text-slate-400" aria-label="Sign in required" />}
      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
    </span>
  </button>
);
