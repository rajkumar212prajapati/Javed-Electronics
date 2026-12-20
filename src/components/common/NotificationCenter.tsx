import React, { useState, useRef, useEffect } from 'react';
import { useStore } from '../../context/StoreContext';
import { StoreNotification, StoreNotificationType } from '../../types';
import { formatINR } from '../../utils/currency';
import {
  Bell,
  Sparkles,
  TrendingDown,
  Flame,
  Layers,
  ShoppingCart,
  CheckCheck,
  Trash2,
  X,
  ArrowRight,
  BellRing,
  Truck,
} from 'lucide-react';
import { doesOrderBelongToCustomer, isActiveOrderStatus } from '../../utils/orderSecurity';

const getNotificationMeta = (type: StoreNotificationType) => {
  switch (type) {
    case 'new_product':
      return {
        label: 'New Arrival',
        badgeCls: 'bg-blue-100 text-blue-800 border-blue-200',
        iconBg: 'bg-blue-600 text-white',
        icon: <Sparkles className="w-3.5 h-3.5" />,
      };
    case 'price_drop':
      return {
        label: 'Price Drop',
        badgeCls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        iconBg: 'bg-emerald-600 text-white',
        icon: <TrendingDown className="w-3.5 h-3.5" />,
      };
    case 'sale_start':
      return {
        label: 'Sale Live',
        badgeCls: 'bg-rose-100 text-rose-800 border-rose-200',
        iconBg: 'bg-rose-600 text-white',
        icon: <Flame className="w-3.5 h-3.5" />,
      };
    case 'new_category':
      return {
        label: 'New Category',
        badgeCls: 'bg-indigo-100 text-indigo-800 border-indigo-200',
        iconBg: 'bg-indigo-600 text-white',
        icon: <Layers className="w-3.5 h-3.5" />,
      };
    case 'abandoned_cart':
      return {
        label: 'Cart Reminder',
        badgeCls: 'bg-amber-100 text-amber-900 border-amber-200',
        iconBg: 'bg-amber-500 text-white',
        icon: <ShoppingCart className="w-3.5 h-3.5" />,
      };
  }
};

const formatRelativeTime = (iso: string): string => {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

interface NotificationCenterProps {
  compact?: boolean;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({ compact = false }) => {
  const {
    storeNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    clearStoreNotifications,
    products,
    setSelectedProductForDetail,
    setSelectedCategory,
    setActiveModal,
    isAuthenticated,
    currentUser,
    orders,
    setSelectedOrderForModal,
  } = useStore();

  const [isOpen, setIsOpen] = useState(false);
  const [filterType, setFilterType] = useState<'all' | StoreNotificationType>('all');
  const [browserPerm, setBrowserPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const containerRef = useRef<HTMLDivElement>(null);

  const activeCustomerOrders = React.useMemo(() => {
    if (!isAuthenticated || !currentUser?.id) return [];
    return orders.filter(
      (o) => doesOrderBelongToCustomer(o, currentUser) && isActiveOrderStatus(o.orderStatus)
    );
  }, [isAuthenticated, currentUser, orders]);

  const unreadStoreCount = storeNotifications.filter((n) => !n.isRead).length;
  const unreadCount = unreadStoreCount + activeCustomerOrders.length;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleExternalOpen = () => {
      if (containerRef.current && containerRef.current.offsetParent !== null) {
        setIsOpen(true);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    window.addEventListener('open-notifications-center', handleExternalOpen);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('open-notifications-center', handleExternalOpen);
    };
  }, [isOpen]);

  const handleRequestBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const res = await Notification.requestPermission();
      setBrowserPerm(res);
    } catch {
      // ignore
    }
  };

  const handleNotificationClick = (notif: StoreNotification) => {
    markNotificationRead(notif.id);
    setIsOpen(false);

    if (notif.type === 'abandoned_cart') {
      setActiveModal('cart');
      return;
    }

    if (notif.productId) {
      const prod = products.find((p) => p.id === notif.productId);
      if (prod) {
        setSelectedProductForDetail(prod);
        return;
      }
    }

    if (notif.categoryId) {
      setSelectedCategory(notif.categoryId);
      const sec = document.getElementById('products-section');
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const sec = document.getElementById('products-section');
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const visibleNotifications = storeNotifications.filter(
    (n) => filterType === 'all' || n.type === filterType
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        title="Notifications (New Products, Price Drops, Sales, Categories & Cart Reminders)"
        aria-label="Notifications"
        className={`relative flex items-center justify-center rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-700 shadow-2xs transition-colors cursor-pointer ${
          compact ? 'p-1.5' : 'p-2'
        }`}
      >
        <Bell className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} ${unreadCount > 0 ? 'text-blue-600' : ''}`} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-rose-600 text-white text-[9px] font-extrabold min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center shadow-xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="fixed right-2 sm:right-6 top-14 sm:top-16 w-[calc(100vw-1rem)] sm:w-[390px] max-w-[400px] bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="px-4 py-3 bg-white border-b border-slate-200 text-slate-900 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <BellRing className="w-4 h-4 text-[#0F7652] shrink-0" />
              <div className="min-w-0">
                <h4 className="text-xs font-semibold tracking-tight text-slate-900 truncate">
                  Store Alerts &amp; Notifications
                </h4>
                <p className="text-[11px] text-slate-500 truncate">
                  New products, price drops, live sales, categories &amp; cart reminders
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="px-2 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                  title="Mark all as read"
                >
                  <CheckCheck className="w-3 h-3 text-[#0F7652]" />
                  <span>Read all</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors"
                aria-label="Close notifications"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Optional Browser Alert Enable Bar */}
          {browserPerm === 'default' && (
            <div className="px-3.5 py-2 bg-blue-50 border-b border-blue-100 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-blue-900 font-semibold">
                Enable instant browser push notifications?
              </span>
              <button
                type="button"
                onClick={handleRequestBrowserAlerts}
                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer shrink-0"
              >
                Enable
              </button>
            </div>
          )}

          {/* Filter Tabs */}
          <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-1 overflow-x-auto scrollbar-none text-[10px]">
            {[
              { id: 'all', label: `All (${storeNotifications.length})` },
              { id: 'price_drop', label: 'Price Drop' },
              { id: 'sale_start', label: 'Sales' },
              { id: 'new_product', label: 'New Products' },
              { id: 'new_category', label: 'Categories' },
              { id: 'abandoned_cart', label: 'Cart' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id as any)}
                className={`px-2 py-1 rounded-lg font-bold whitespace-nowrap cursor-pointer transition ${
                  filterType === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Live Active Order Delivery Updates */}
          {activeCustomerOrders.length > 0 && (
            <div className="bg-emerald-50/70 border-b border-emerald-200 divide-y divide-emerald-100">
              {activeCustomerOrders.slice(0, 2).map((ord) => (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setSelectedOrderForModal(ord);
                    setActiveModal('order_tracking');
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-emerald-100/60 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Truck className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold text-emerald-950 truncate">
                        Order {ord.id} · {ord.orderStatus.replace(/_/g, ' ')}
                      </div>
                      <p className="text-[11px] text-emerald-800 truncate">
                        Tap to view live delivery progress &amp; tracking updates
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                </button>
              ))}
            </div>
          )}

          {/* Notification List */}
          <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100">
            {visibleNotifications.length === 0 && activeCustomerOrders.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 space-y-1.5">
                <Bell className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="font-bold text-slate-700">No notifications yet</p>
                <p className="text-[11px]">
                  You&apos;ll be notified when new products, price drops, sales, categories, or cart reminders arrive.
                </p>
              </div>
            ) : (
              visibleNotifications.map((notif) => {
                const meta = getNotificationMeta(notif.type);
                return (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => handleNotificationClick(notif)}
                    className={`w-full text-left p-3.5 hover:bg-slate-50 transition flex items-start gap-3 cursor-pointer ${
                      !notif.isRead ? 'bg-blue-50/45' : 'bg-white'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${meta.iconBg}`}
                    >
                      {meta.icon}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase border ${meta.badgeCls}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono shrink-0">
                          {formatRelativeTime(notif.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs font-extrabold text-slate-900 leading-snug">
                        {notif.title}
                      </p>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        {notif.message}
                      </p>
                      {typeof notif.oldPrice === 'number' && typeof notif.newPrice === 'number' && (
                        <div className="flex items-center gap-2 text-[11px] font-mono pt-0.5">
                          <span className="line-through text-slate-400">
                            {formatINR(notif.oldPrice)}
                          </span>
                          <span className="font-black text-emerald-700">
                            {formatINR(notif.newPrice)}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold">
                            Save {formatINR(Math.max(0, notif.oldPrice - notif.newPrice))}
                          </span>
                        </div>
                      )}
                      {notif.actionLabel && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 pt-0.5">
                          <span>{notif.actionLabel}</span>
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    {!notif.isRead && (
                      <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1.5" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {storeNotifications.length > 0 && (
            <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px]">
              <span className="text-slate-500 font-medium">
                {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                onClick={clearStoreNotifications}
                className="text-slate-500 hover:text-rose-600 font-bold flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear all</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * Floating real-time toast alert whenever a store notification fires
 */
export const LiveNotificationToast: React.FC = () => {
  const {
    latestNotificationToast,
    dismissLatestNotificationToast,
    markNotificationRead,
    products,
    setSelectedProductForDetail,
    setSelectedCategory,
    setActiveModal,
  } = useStore();

  if (!latestNotificationToast) return null;

  const meta = getNotificationMeta(latestNotificationToast.type);

  const handleOpen = () => {
    markNotificationRead(latestNotificationToast.id);
    dismissLatestNotificationToast();
    if (latestNotificationToast.type === 'abandoned_cart') {
      setActiveModal('cart');
      return;
    }
    if (latestNotificationToast.productId) {
      const prod = products.find((p) => p.id === latestNotificationToast.productId);
      if (prod) {
        setSelectedProductForDetail(prod);
        return;
      }
    }
    if (latestNotificationToast.categoryId) {
      setSelectedCategory(latestNotificationToast.categoryId);
    }
    const sec = document.getElementById('products-section');
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="fixed top-16 sm:top-20 right-3 sm:right-5 z-50 w-[calc(100vw-1.5rem)] max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in slide-in-from-right-4 duration-300 no-print">
      <div className="p-3.5 flex items-start gap-3">
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${meta.iconBg}`}>
          {meta.icon}
        </div>
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase border ${meta.badgeCls}`}>
              {meta.label}
            </span>
            <button
              type="button"
              onClick={dismissLatestNotificationToast}
              className="text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs font-extrabold text-slate-900 leading-snug">
            {latestNotificationToast.title}
          </p>
          <p className="text-[11px] text-slate-600 leading-snug">
            {latestNotificationToast.message}
          </p>
          <button
            type="button"
            onClick={handleOpen}
            className="mt-1 inline-flex items-center gap-1 text-[11px] font-extrabold text-blue-600 hover:text-blue-700 cursor-pointer"
          >
            <span>{latestNotificationToast.actionLabel || 'View Now'}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
};
