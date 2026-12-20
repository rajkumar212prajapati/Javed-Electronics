import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { Product } from '../../types';
import { formatINR } from '../../utils/currency';
import { isStorefrontVisibleProduct } from '../../utils/productVisibility';
import { getProductStockInOutlet } from '../../utils/settlementCalculator';
import { generateQrDataUrl } from '../../utils/qrcode';
import {
  Store,
  MapPin,
  Phone,
  Clock,
  QrCode,
  Search,
  ShoppingBag,
  Plus,
  Minus,
  CalendarClock,
  CheckCircle2,
  X,
  Download,
  UserCheck,
  ArrowLeft,
  AlertCircle,
} from 'lucide-react';

const TIME_SLOTS = [
  '10:00 AM - 12:00 PM',
  '12:00 PM - 02:00 PM',
  '02:00 PM - 04:00 PM',
  '04:00 PM - 06:00 PM',
  '06:00 PM - 08:00 PM',
];

function getNextDates(count = 4): Array<{ value: string; label: string }> {
  const result: Array<{ value: string; label: string }> = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    const iso = d.toISOString().slice(0, 10);
    const label =
      i === 0
        ? 'Today'
        : i === 1
        ? 'Tomorrow'
        : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    result.push({ value: iso, label });
  }
  return result;
}

export const StorePickupStorefront: React.FC = () => {
  const {
    outlets,
    activeOutletId,
    products,
    cart,
    addToCart,
    updateCartQuantity,
    currentUser,
    isAuthenticated,
    setActiveStoreMode,
    pickupStoreQrOutletId,
    setPickupStoreQrOutletId,
    findCustomerByPhone,
    loginOrRegisterPickupCustomer,
    createOrder,
    setSelectedOrderForModal,
    settings,
    wmsWarehouses,
    wmsBins,
    barcodeRecords,
  } = useStore();

  const activeOutlets = useMemo(
    () => outlets.filter((o) => o.status === 'active'),
    [outlets]
  );

  const [selectedOutletId, setSelectedOutletId] = useState<string>(
    pickupStoreQrOutletId || activeOutletId || activeOutlets[0]?.id || outlets[0]?.id || ''
  );

  useEffect(() => {
    if (pickupStoreQrOutletId && outlets.some((o) => o.id === pickupStoreQrOutletId)) {
      setSelectedOutletId(pickupStoreQrOutletId);
    }
  }, [pickupStoreQrOutletId, outlets]);

  const currentOutlet = useMemo(
    () => outlets.find((o) => o.id === selectedOutletId) || activeOutlets[0] || outlets[0],
    [outlets, activeOutlets, selectedOutletId]
  );

  const [searchTerm, setSearchTerm] = useState('');
  const [pickupDate, setPickupDate] = useState<string>(() => getNextDates(1)[0].value);
  const [pickupSlot, setPickupSlot] = useState<string>(TIME_SLOTS[1]);
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [showAuthModal, setShowAuthModal] = useState<boolean>(
    Boolean(pickupStoreQrOutletId && !isAuthenticated)
  );
  const [phoneInput, setPhoneInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [authStep, setAuthStep] = useState<'phone' | 'register'>('phone');
  const [authMessage, setAuthMessage] = useState<{ type: 'error' | 'success' | 'info'; text: string } | null>(null);
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [placedOrderInfo, setPlacedOrderInfo] = useState<{
    orderId: string;
    pickupCode?: string;
    date: string;
    slot: string;
    storeName: string;
  } | null>(null);

  const dates = useMemo(() => getNextDates(4), []);

  // Auto-open login/register gate when arriving via QR code scan while logged out
  useEffect(() => {
    if (pickupStoreQrOutletId && !isAuthenticated) {
      setShowAuthModal(true);
    }
  }, [pickupStoreQrOutletId, isAuthenticated]);

  // Generate QR code for current store
  const storeQrUrl = useMemo(() => {
    const id = currentOutlet?.id || selectedOutletId;
    if (typeof window === 'undefined') {
      return `https://www.jemart.co.in/?pickupStore=${encodeURIComponent(id)}`;
    }
    return `${window.location.origin}/?pickupStore=${encodeURIComponent(id)}`;
  }, [currentOutlet?.id, selectedOutletId]);

  useEffect(() => {
    if (!showQrModal) return;
    let cancelled = false;
    void generateQrDataUrl(storeQrUrl, { width: 320, margin: 2 }).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [showQrModal, storeQrUrl]);

  // Storefront-eligible products with live inventory for the selected store (POS-listed items strictly hidden)
  const storeProducts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return products
      .filter((p) => {
        if (!isStorefrontVisibleProduct(p)) return false;
        if (!term) return true;
        return (
          p.name.toLowerCase().includes(term) ||
          (p.brand || '').toLowerCase().includes(term) ||
          (p.sku || '').toLowerCase().includes(term)
        );
      })
      .map((p) => {
        const stockInfo = currentOutlet
          ? getProductStockInOutlet(p, currentOutlet.id, wmsWarehouses, wmsBins, barcodeRecords)
          : null;
        const available = stockInfo
          ? stockInfo.available
          : Math.max(0, (p.stock?.onHand || 0) - (p.stock?.reserved || 0));
        return { product: p, available };
      });
  }, [products, searchTerm, currentOutlet, wmsWarehouses, wmsBins, barcodeRecords]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    cart.forEach((item) => map.set(item.product.id, item.quantity));
    return map;
  }, [cart]);

  const cartTotal = useMemo(
    () =>
      cart.reduce((sum, item) => {
        const unit = item.product.dealPrice || item.product.regularPrice;
        return sum + unit * item.quantity;
      }, 0),
    [cart]
  );

  const handlePhoneCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMessage(null);
    const clean10 = phoneInput.replace(/\D/g, '').slice(-10);
    if (clean10.length !== 10) {
      setAuthMessage({ type: 'error', text: 'Please enter a valid 10-digit mobile number.' });
      return;
    }

    if (authStep === 'phone') {
      const lookup = findCustomerByPhone(clean10);
      if (lookup.exists) {
        if (!lookup.isCustomer) {
          setAuthMessage({
            type: 'error',
            text: 'This number belongs to a staff account. Please use a customer mobile number.',
          });
          return;
        }
        setIsAuthBusy(true);
        const res = await loginOrRegisterPickupCustomer({ phone: clean10 });
        setIsAuthBusy(false);
        if (res.success) {
          setAuthMessage({ type: 'success', text: res.message });
          setTimeout(() => setShowAuthModal(false), 500);
        } else {
          setAuthMessage({ type: 'error', text: res.message });
        }
      } else {
        setAuthStep('register');
        setAuthMessage({
          type: 'info',
          text: 'New customer number! Enter your name to register and continue.',
        });
      }
      return;
    }

    if (nameInput.trim().length < 2) {
      setAuthMessage({ type: 'error', text: 'Please enter your full name.' });
      return;
    }
    setIsAuthBusy(true);
    const res = await loginOrRegisterPickupCustomer({ phone: clean10, name: nameInput.trim() });
    setIsAuthBusy(false);
    if (res.success) {
      setAuthMessage({ type: 'success', text: res.message });
      setTimeout(() => setShowAuthModal(false), 500);
    } else {
      setAuthMessage({ type: 'error', text: res.message });
    }
  };

  const handleSchedulePickupOrder = async () => {
    setOrderError(null);
    if (cart.length === 0) {
      setOrderError('Add at least one product from the store inventory to schedule pickup.');
      return;
    }
    if (!isAuthenticated || !currentUser || currentUser.role !== 'customer') {
      setAuthStep('phone');
      setAuthMessage(null);
      setShowAuthModal(true);
      return;
    }
    if (!currentOutlet) {
      setOrderError('Please select a pickup store.');
      return;
    }

    setIsPlacingOrder(true);
    try {
      const created = await createOrder({
        deliveryType: 'store_pickup',
        pickupOutletId: currentOutlet.id,
        pickupDate,
        pickupSlotLabel: pickupSlot,
        deliverySlot: `${pickupDate} • ${pickupSlot}`,
        paymentMethod: 'store_pickup_pay',
        customer: {
          id: currentUser.id,
          name: currentUser.name,
          phone: currentUser.phone || '',
          email: currentUser.email || '',
          address: `Store Pickup: ${currentOutlet.name}, ${currentOutlet.address || ''}`,
          area: currentOutlet.city || settings.city || 'Nalasopara East',
          city: currentOutlet.city || settings.city || 'Nalasopara',
          state: currentOutlet.state || 'Maharashtra',
          pincode: currentOutlet.pincode || settings.pincode || '401209',
        },
      });
      setPlacedOrderInfo({
        orderId: created.id,
        pickupCode: created.customerPickupCode8Digit,
        date: pickupDate,
        slot: pickupSlot,
        storeName: currentOutlet.name,
      });
      setSelectedOrderForModal(created);
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Unable to place scheduled pickup order.');
    } finally {
      setIsPlacingOrder(false);
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `store-pickup-qr-${currentOutlet?.id || 'store'}.png`;
    link.click();
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-6 space-y-5">
      {/* Top Store Pickup Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setPickupStoreQrOutletId(null);
                setActiveStoreMode('sale');
              }}
              className="text-xs font-bold text-slate-500 hover:text-slate-900 flex items-center gap-1 cursor-pointer mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Online Store
            </button>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
              <Store className="w-6 h-6 text-emerald-600" />
              <span>{currentOutlet?.name || 'Store Pickup Store'}</span>
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                {currentOutlet?.address || settings.address}, {currentOutlet?.city || ''}{' '}
                {currentOutlet?.pincode || ''}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                10:00 AM – 09:00 PM
              </span>
              {(currentOutlet?.managerPhone || currentOutlet?.ownerPhone || settings.phone) && (
                <span className="flex items-center gap-1 font-mono">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  {currentOutlet?.managerPhone || currentOutlet?.ownerPhone || settings.phone}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">

            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              Store QR
            </button>

            {isAuthenticated && currentUser?.role === 'customer' ? (
              <div className="min-h-[40px] px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-emerald-600" />
                <span className="max-w-[140px] truncate">{currentUser.name}</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthStep('phone');
                  setAuthMessage(null);
                  setShowAuthModal(true);
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Mobile Login / Register
              </button>
            )}
          </div>
        </div>

        {/* Search Store Inventory */}
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search products in this store inventory..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* Confirmation Banner */}
      {placedOrderInfo && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-black text-emerald-950">
                Pickup Scheduled! Order {placedOrderInfo.orderId}
              </h3>
              <p className="text-xs text-emerald-800">
                {placedOrderInfo.storeName} • {placedOrderInfo.date} ({placedOrderInfo.slot})
                {placedOrderInfo.pickupCode && (
                  <>
                    {' '}
                    • Pickup Code:{' '}
                    <strong className="font-mono">{placedOrderInfo.pickupCode}</strong>
                  </>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPlacedOrderInfo(null)}
            className="text-xs font-bold text-emerald-900 hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* One-Page Layout: Inventory Grid + Inline Scheduled Pickup Checkout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Left: Store Inventory Product List */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base font-black text-slate-900">
              Store Inventory ({storeProducts.length})
            </h2>
            <span className="text-xs text-slate-500">Live counter availability</span>
          </div>

          {storeProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              No storefront products match your search.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {storeProducts.map(({ product, available }) => {
                const price = product.dealPrice || product.regularPrice;
                const inCartQty = cartQtyMap.get(product.id) || 0;
                const outOfStock = available <= 0;

                return (
                  <div
                    key={product.id}
                    className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-col justify-between gap-2.5 shadow-2xs"
                  >
                    <div className="space-y-2">
                      <div className="aspect-square rounded-xl bg-slate-50 overflow-hidden border border-slate-100">
                        <img
                          src={product.images?.[0]}
                          alt={product.name}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      </div>
                      <div>
                        <div className="text-[11px] font-bold text-slate-500 truncate">
                          {product.brand}
                        </div>
                        <h3 className="text-xs font-bold text-slate-900 line-clamp-2 min-h-[2rem]">
                          {product.name}
                        </h3>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-sm font-black text-slate-900">
                          {formatINR(price)}
                        </span>
                        <span
                          className={`text-[10px] font-bold ${
                            outOfStock
                              ? 'text-rose-600'
                              : available <= 5
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {outOfStock ? 'Out of stock' : `${available} in stock`}
                        </span>
                      </div>

                      {inCartQty > 0 ? (
                        <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl p-1">
                          <button
                            type="button"
                            onClick={() => updateCartQuantity(product.id, inCartQty - 1)}
                            className="w-8 h-8 rounded-lg bg-white border border-emerald-200 flex items-center justify-center text-emerald-800 cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-black text-emerald-950 font-mono">
                            {inCartQty}
                          </span>
                          <button
                            type="button"
                            disabled={inCartQty >= available}
                            onClick={() => addToCart(product as Product, 1)}
                            className="w-8 h-8 rounded-lg bg-emerald-600 disabled:opacity-40 flex items-center justify-center text-white cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => addToCart(product as Product, 1)}
                          className="w-full min-h-[38px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>{outOfStock ? 'Unavailable' : 'Add for Pickup'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Sticky Scheduled Pickup Panel */}
        <aside className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4 lg:sticky lg:top-24">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-emerald-600" />
              Schedule Store Pickup
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Zero delivery fee • Pay at store counter
            </p>
          </div>

          {cart.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              Select products from the store inventory to build your pickup order.
            </div>
          ) : (
            <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
              {cart.map((item) => {
                const unit = item.product.dealPrice || item.product.regularPrice;
                return (
                  <div
                    key={item.product.id}
                    className="flex items-center justify-between gap-2 text-xs bg-slate-50 rounded-xl p-2 border border-slate-100"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{item.product.name}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {item.quantity} × {formatINR(unit)}
                      </div>
                    </div>
                    <div className="font-black text-slate-900 font-mono shrink-0">
                      {formatINR(unit * item.quantity)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Date Picker */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">Pickup Date</label>
            <div className="grid grid-cols-2 gap-2">
              {dates.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => setPickupDate(d.value)}
                  className={`min-h-[38px] rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                    pickupDate === d.value
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-600'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Slot Picker */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">Pickup Time Slot</label>
            <select
              value={pickupSlot}
              onChange={(e) => setPickupSlot(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {TIME_SLOTS.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </div>

          <div className="border-t border-slate-100 pt-3 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600">Pay at Counter</span>
            <span className="text-lg font-black text-slate-900 font-mono">
              {formatINR(cartTotal)}
            </span>
          </div>

          {orderError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{orderError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={isPlacingOrder || cart.length === 0}
            onClick={handleSchedulePickupOrder}
            className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-sm font-black cursor-pointer transition-colors"
          >
            {isPlacingOrder
              ? 'Scheduling...'
              : isAuthenticated && currentUser?.role === 'customer'
              ? 'Confirm Scheduled Pickup'
              : 'Login / Register & Schedule'}
          </button>
        </aside>
      </div>

      {/* Store QR Code Modal */}
      {showQrModal && (
        <div className="fixed inset-0 z-[10000] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-sm p-5 text-center space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">Store Pickup QR</h3>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Scan to open <strong>{currentOutlet?.name}</strong> live inventory and schedule pickup.
            </p>
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Pickup QR for ${currentOutlet?.name}`}
                className="w-56 h-56 mx-auto rounded-2xl border border-slate-200 p-2"
              />
            ) : (
              <div className="w-56 h-56 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center text-xs text-slate-500">
                Generating QR...
              </div>
            )}
            <div className="text-[10px] font-mono text-slate-400 break-all">{storeQrUrl}</div>
            <button
              type="button"
              onClick={handleDownloadQr}
              className="w-full min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download QR Image
            </button>
          </div>
        </div>
      )}

      {/* Mobile Number Login / Quick Register Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-[10001] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-sm p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  {authStep === 'phone' ? 'Continue with Mobile Number' : 'Register Your Account'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {authStep === 'phone'
                    ? `Login to ${currentOutlet?.name || 'Store Pickup'} using your mobile number.`
                    : 'No account found. Enter your name to register and schedule pickup.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePhoneCheck} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  10-Digit Mobile Number
                </label>
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 10));
                    if (authStep === 'register') setAuthStep('phone');
                    setAuthMessage(null);
                  }}
                  placeholder="Enter mobile number"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                  autoFocus
                />
              </div>

              {authStep === 'register' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Your Full Name
                  </label>
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>
              )}

              {authMessage && (
                <div
                  className={`p-2.5 rounded-xl border text-xs font-bold ${
                    authMessage.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : authMessage.type === 'info'
                      ? 'bg-blue-50 border-blue-200 text-blue-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {authMessage.text}
                </div>
              )}

              <button
                type="submit"
                disabled={isAuthBusy}
                className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-black cursor-pointer"
              >
                {isAuthBusy
                  ? 'Please wait...'
                  : authStep === 'phone'
                  ? 'Continue'
                  : 'Register & Continue'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
