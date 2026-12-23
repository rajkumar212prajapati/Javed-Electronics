import React, { useMemo, useState } from 'react';
import {
  Package,
  Truck,
  IndianRupee,
  LogOut,
  ShieldCheck,
  Building2,
  ClipboardList,
  Search,
  MapPin,
  Plus,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Copy,
  Send,
  X,
  Tag,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { AccessDeniedView } from '../common/AccessDeniedView';
import { OperationalFormConsentGuard } from '../common/OperationalFormConsentGuard';
import { ExpressCarrierName, Order, Product } from '../../types';
import { formatINR } from '../../utils/currency';
import { cleanCustomerName } from '../../utils/cleaners';

type VendorSection = 'overview' | 'catalog' | 'orders' | 'delivery' | 'payouts';
type OrderFilterTab = 'all' | 'pending' | 'accepted' | 'dispatched' | 'requested' | 'delivered';

const CARRIER_OPTIONS: ExpressCarrierName[] = [
  'Shiprocket',
  'Delhivery',
  'Blue Dart',
  'DTDC',
  'Shadowfax',
  'SpeedPost',
  'Porter',
  'Other',
];

function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const VendorPortalView: React.FC = () => {
  const {
    currentUser,
    products,
    orders,
    outlets,
    checkPermission,
    logoutUser,
    mapSellerToExistingProduct,
    updateSellerListingPrice,
    updateOutlet,
    updateOrderStatus,
    assignOrderDelivery,
    updateOrderTrackingDetails,
    requestSellerMarkDelivered,
  } = useStore();

  const [activeSection, setActiveSection] = useState<VendorSection>('overview');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 5500);
  };

  // Resolve this marketplace seller's assigned outlet
  const sellerOutlet = useMemo(() => {
    if (currentUser.storeId) {
      const exact = outlets.find((o) => o.id === currentUser.storeId);
      if (exact) return exact;
    }
    if (currentUser.email) {
      const byEmail = outlets.find(
        (o) => (o.ownerEmail || '').toLowerCase() === currentUser.email.toLowerCase()
      );
      if (byEmail) return byEmail;
    }
    if (currentUser.role === 'super_admin') {
      return outlets.find((o) => o.ownershipModel === 'marketplace_seller') || outlets[0] || null;
    }
    return null;
  }, [outlets, currentUser.storeId, currentUser.email, currentUser.role]);

  const sellerKey = sellerOutlet?.id || currentUser.storeId || currentUser.id;
  const sellerDisplayName = sellerOutlet?.name || currentUser.name;

  // Catalog state
  const [catalogMode, setCatalogMode] = useState<'my_listings' | 'relist'>('my_listings');
  const [searchQuery, setSearchQuery] = useState('');
  const [relistSearch, setRelistSearch] = useState('');

  // Edit listing modal state
  const [editingListing, setEditingListing] = useState<{
    product: Product;
    sellerId: string;
    sellingPrice: string;
    discountPrice: string;
    stock: string;
    isAvailable: boolean;
  } | null>(null);

  // Relist modal state
  const [relistTarget, setRelistTarget] = useState<Product | null>(null);
  const [relistPrice, setRelistPrice] = useState('');
  const [relistDiscountPrice, setRelistDiscountPrice] = useState('');
  const [relistStock, setRelistStock] = useState('10');
  const [relistPromiseHrs, setRelistPromiseHrs] = useState('48');

  // Orders state
  const [orderFilter, setOrderFilter] = useState<OrderFilterTab>('all');
  const [orderSearch, setOrderSearch] = useState('');

  // Dispatch / Tracking modal state
  const [dispatchModal, setDispatchModal] = useState<{
    mode: 'dispatch' | 'update_tracking';
    order: Order;
    carrier: ExpressCarrierName;
    awbNumber: string;
    trackingUrl: string;
  } | null>(null);

  // Request Mark Delivered modal state
  const [deliveryReqModal, setDeliveryReqModal] = useState<{
    order: Order;
    courierName: string;
    awbNumber: string;
    trackingUrl: string;
    receiverName: string;
    deliveredDate: string;
    deliveryNote: string;
  } | null>(null);

  // Serviceability & Delivery Charge state
  const [pincodeInput, setPincodeInput] = useState('');
  const [deliveryChargeInput, setDeliveryChargeInput] = useState<string>(
    String(sellerOutlet?.deliveryCharge ?? 0)
  );
  const [freeDeliveryAboveInput, setFreeDeliveryAboveInput] = useState<string>(
    String(sellerOutlet?.freeDeliveryAbove ?? '')
  );
  const [minOrderValueInput, setMinOrderValueInput] = useState<string>(
    String(sellerOutlet?.minHomeDeliveryOrderValue ?? '')
  );

  // Products currently listed by this seller
  const myListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products
      .map((product) => {
        const listing = (product.sellerListings || []).find(
          (l) =>
            l.sellerId === sellerKey ||
            (sellerOutlet && l.outletId === sellerOutlet.id) ||
            l.sellerId === currentUser.id
        );
        if (!listing) return null;
        return { product, listing };
      })
      .filter((item): item is { product: Product; listing: NonNullable<Product['sellerListings']>[number] } => {
        if (!item) return false;
        if (!q) return true;
        return (
          item.product.name.toLowerCase().includes(q) ||
          item.product.sku.toLowerCase().includes(q) ||
          item.product.brand.toLowerCase().includes(q)
        );
      });
  }, [products, sellerKey, sellerOutlet, currentUser.id, searchQuery]);

  // Master catalog items available to relist (not yet listed by this seller)
  const relistCandidates = useMemo(() => {
    const q = relistSearch.trim().toLowerCase();
    const listedIds = new Set(myListings.map((i) => i.product.id));
    return products
      .filter((p) => {
        if (listedIds.has(p.id)) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [products, myListings, relistSearch]);

  // Orders scoped strictly to this seller's outlet / listings
  const myOrders = useMemo(() => {
    const isSuper = currentUser.role === 'super_admin';
    const scoped = orders.filter((o) => {
      if (o.orderStatus === 'cancelled') return false;
      if (sellerOutlet) {
        if (o.outletId === sellerOutlet.id || o.dispatchDetails?.outletId === sellerOutlet.id) {
          return true;
        }
        return false;
      }
      if (isSuper) return true;
      return false;
    });

    const q = orderSearch.trim().toLowerCase();
    return scoped.filter((o) => {
      if (orderFilter === 'pending' && o.orderStatus !== 'pending') return false;
      if (
        orderFilter === 'accepted' &&
        !['confirmed', 'packed', 'ready_for_pickup', 'assigned_to_delivery'].includes(o.orderStatus)
      ) {
        return false;
      }
      if (orderFilter === 'dispatched' && o.orderStatus !== 'out_for_delivery') return false;
      if (
        orderFilter === 'requested' &&
        o.sellerDeliveryRequest?.status !== 'pending_dispatch_approval'
      ) {
        return false;
      }
      if (orderFilter === 'delivered' && o.orderStatus !== 'delivered') return false;

      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.customer.name.toLowerCase().includes(q) ||
        (o.customer.pincode || '').includes(q) ||
        (o.dispatchDetails?.awbNumber || '').toLowerCase().includes(q)
      );
    });
  }, [orders, sellerOutlet, currentUser.role, orderFilter, orderSearch]);

  const allSellerOrders = useMemo(() => {
    if (!sellerOutlet) return currentUser.role === 'super_admin' ? orders : [];
    return orders.filter(
      (o) =>
        o.orderStatus !== 'cancelled' &&
        (o.outletId === sellerOutlet.id || o.dispatchDetails?.outletId === sellerOutlet.id)
    );
  }, [orders, sellerOutlet, currentUser.role]);

  const kpis = useMemo(() => {
    const pendingAccept = allSellerOrders.filter((o) => o.orderStatus === 'pending').length;
    const readyToDispatch = allSellerOrders.filter((o) =>
      ['confirmed', 'packed', 'ready_for_pickup', 'assigned_to_delivery'].includes(o.orderStatus)
    ).length;
    const inTransit = allSellerOrders.filter((o) => o.orderStatus === 'out_for_delivery').length;
    const awaitingDispatchApproval = allSellerOrders.filter(
      (o) => o.sellerDeliveryRequest?.status === 'pending_dispatch_approval'
    ).length;
    const deliveredRevenue = allSellerOrders
      .filter((o) => o.orderStatus === 'delivered')
      .reduce((sum, o) => sum + o.finalTotal, 0);
    return {
      pendingAccept,
      readyToDispatch,
      inTransit,
      awaitingDispatchApproval,
      deliveredRevenue,
    };
  }, [allSellerOrders]);

  const vendorAccess = checkPermission('vendor_portal', 'view', { department: 'vendor' });
  if (!vendorAccess.allowed) {
    return (
      <AccessDeniedView
        title="Marketplace Seller Portal Restricted"
        reason={vendorAccess.reason}
        requiredPermission="vendor_portal.view"
        targetResource="Marketplace Seller Portal"
        userName={currentUser.name}
        userRole={currentUser.role}
        onLogout={logoutUser}
      />
    );
  }

  // Handlers
  const openRelistModal = (product: Product) => {
    setRelistTarget(product);
    setRelistPrice(String(product.regularPrice || product.mrp));
    setRelistDiscountPrice(
      product.dealPrice && product.dealPrice < product.regularPrice ? String(product.dealPrice) : ''
    );
    setRelistStock('10');
    setRelistPromiseHrs('48');
  };

  const handleConfirmRelist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!relistTarget) return;
    const price = Number(relistPrice);
    const discount = relistDiscountPrice.trim() ? Number(relistDiscountPrice) : undefined;
    const stock = Number(relistStock);
    const hrs = Number(relistPromiseHrs) || 48;

    if (!Number.isFinite(price) || price <= 0) {
      showToast('error', 'Please enter a valid selling price greater than ₹0.');
      return;
    }
    if (discount !== undefined && (!Number.isFinite(discount) || discount <= 0 || discount > price)) {
      showToast('error', 'Discount price must be greater than ₹0 and not exceed the selling price.');
      return;
    }

    const res = mapSellerToExistingProduct(relistTarget.id, {
      sellerId: sellerKey,
      sellerName: sellerDisplayName,
      outletId: sellerOutlet?.id || sellerKey,
      outletName: sellerDisplayName,
      sellingPrice: price,
      salePrice: discount && discount < price ? discount : undefined,
      mrp: relistTarget.mrp,
      stock: Math.max(0, Math.round(stock || 0)),
      isAvailable: true,
      deliveryPromiseHours: Math.max(1, Math.round(hrs)),
    });
    showToast(res.success ? 'success' : 'error', res.message);
    if (res.success) {
      setRelistTarget(null);
      setCatalogMode('my_listings');
    }
  };

  const handleSaveListingEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingListing) return;
    const newPrice = Number(editingListing.sellingPrice);
    const newDiscount = editingListing.discountPrice.trim()
      ? Number(editingListing.discountPrice)
      : null;
    const newStock = Number(editingListing.stock);

    if (!Number.isFinite(newPrice) || newPrice <= 0) {
      showToast('error', 'Enter a valid selling price greater than ₹0.');
      return;
    }
    if (newDiscount !== null && (!Number.isFinite(newDiscount) || newDiscount <= 0 || newDiscount > newPrice)) {
      showToast('error', 'Discount price must be greater than ₹0 and less than or equal to selling price.');
      return;
    }

    const res = updateSellerListingPrice(
      editingListing.product.id,
      editingListing.sellerId,
      newPrice,
      Math.max(0, Math.round(newStock || 0)),
      newDiscount,
      editingListing.isAvailable
    );
    showToast(res.success ? 'success' : 'error', res.message);
    if (res.success) {
      setEditingListing(null);
    }
  };

  const handleAcceptOrder = (order: Order) => {
    updateOrderStatus(
      order.id,
      'confirmed',
      `Order accepted by Marketplace Seller (${sellerDisplayName}). Preparing for dispatch.`,
      `${currentUser.name} (vendor)`
    );
    showToast('success', `Order #${order.id} accepted! You can now mark it dispatched with AWB & tracking URL.`);
  };

  const handleSubmitDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchModal) return;
    const cleanAwb = dispatchModal.awbNumber.trim();
    const cleanUrl = dispatchModal.trackingUrl.trim();
    if (!cleanAwb) {
      showToast('error', 'AWB / Tracking number is required.');
      return;
    }
    if (cleanUrl && !isSafeHttpUrl(cleanUrl)) {
      showToast('error', 'Tracking URL must start with https:// or http://');
      return;
    }

    if (dispatchModal.mode === 'dispatch') {
      const o = dispatchModal.order;
      const isCod = o.paymentMethod === 'cod';
      const res = assignOrderDelivery(o.id, {
        fulfillmentType: 'express_partner',
        carrier: dispatchModal.carrier,
        outletId: o.outletId || sellerOutlet?.id || sellerKey,
        awbNumber: cleanAwb,
        trackingUrl: cleanUrl || undefined,
        isCod,
        codAmountToCollect: isCod ? o.finalTotal : 0,
        codCollectedStatus: isCod ? (o.paymentStatus === 'verified_paid' ? 'collected' : 'pending') : 'collected',
      });
      showToast(res.success ? 'success' : 'error', res.message);
      if (res.success) setDispatchModal(null);
    } else {
      const res = updateOrderTrackingDetails(dispatchModal.order.id, {
        carrier: dispatchModal.carrier,
        awbNumber: cleanAwb,
        trackingUrl: cleanUrl || undefined,
      });
      showToast(res.success ? 'success' : 'error', res.message);
      if (res.success) setDispatchModal(null);
    }
  };

  const handleSubmitDeliveryRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryReqModal) return;
    const res = requestSellerMarkDelivered(deliveryReqModal.order.id, {
      courierName: deliveryReqModal.courierName,
      awbNumber: deliveryReqModal.awbNumber,
      trackingUrl: deliveryReqModal.trackingUrl,
      receiverName: deliveryReqModal.receiverName,
      deliveredDate: deliveryReqModal.deliveredDate,
      deliveryNote: deliveryReqModal.deliveryNote,
    });
    showToast(res.success ? 'success' : 'error', res.message);
    if (res.success) setDeliveryReqModal(null);
  };

  const handleAddPincodes = () => {
    if (!sellerOutlet) {
      showToast('error', 'No seller store is linked to your account yet. Contact Super Admin.');
      return;
    }
    const tokens = pincodeInput
      .split(/[\s,;]+/)
      .map((t) => t.replace(/\D/g, '').trim())
      .filter((t) => t.length > 0);
    if (tokens.length === 0) {
      showToast('error', 'Enter one or more valid 6-digit pincodes.');
      return;
    }
    const invalid = tokens.filter((t) => !/^\d{6}$/.test(t));
    if (invalid.length > 0) {
      showToast('error', `Invalid pincode(s): ${invalid.join(', ')}. Each must be 6 digits.`);
      return;
    }
    const merged = Array.from(new Set([...(sellerOutlet.serviceablePincodes || []), ...tokens]));
    const res = updateOutlet({
      ...sellerOutlet,
      serviceablePincodes: merged,
    });
    showToast(
      res.success ? 'success' : 'error',
      res.success ? `Added ${tokens.length} pincode(s). Total active: ${merged.length}.` : res.message
    );
    if (res.success) setPincodeInput('');
  };

  const handleRemovePincode = (pin: string) => {
    if (!sellerOutlet) return;
    const next = (sellerOutlet.serviceablePincodes || []).filter((p) => p !== pin);
    const res = updateOutlet({
      ...sellerOutlet,
      serviceablePincodes: next,
    });
    showToast(
      res.success ? 'success' : 'error',
      res.success ? `Removed pincode ${pin}.` : res.message
    );
  };

  const handleSaveDeliveryCharges = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellerOutlet) {
      showToast('error', 'No seller store is linked to your account yet.');
      return;
    }
    const charge = Math.max(0, Number(deliveryChargeInput) || 0);
    const freeAbove = freeDeliveryAboveInput.trim() ? Math.max(0, Number(freeDeliveryAboveInput) || 0) : undefined;
    const minVal = minOrderValueInput.trim() ? Math.max(0, Number(minOrderValueInput) || 0) : undefined;

    const res = updateOutlet({
      ...sellerOutlet,
      deliveryCharge: charge,
      freeDeliveryAbove: freeAbove,
      minHomeDeliveryOrderValue: minVal,
    });
    showToast(
      res.success ? 'success' : 'error',
      res.success
        ? `Saved delivery charge (${formatINR(charge)})${freeAbove ? ` · Free above ${formatINR(freeAbove)}` : ''}.`
        : res.message
    );
  };

  const handleCopyText = (text: string, label: string) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).then(() => showToast('success', `${label} copied.`));
    }
  };

  return (
    <OperationalFormConsentGuard module="vendor_management">
      <div className="min-h-screen bg-slate-50">
        <header className="bg-white text-slate-900 border-b border-slate-200 sticky top-0 z-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-[#0F7652]" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-semibold leading-tight text-slate-900 truncate">
                  Marketplace Seller Portal · {sellerDisplayName}
                </h1>
                <p className="text-xs text-slate-500 truncate">
                  {sellerOutlet?.code ? `${sellerOutlet.code} · ` : ''}
                  {currentUser.name} ({currentUser.role})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#0F7652] bg-emerald-50/70 border border-emerald-200/80 px-3 py-1.5 rounded-lg font-medium">
                <ShieldCheck className="w-4 h-4" />
                <span>Seller Isolated</span>
              </div>
              <button
                type="button"
                onClick={logoutUser}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Feedback banner */}
          {feedback && (
            <div
              className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Missing store warning */}
          {!sellerOutlet && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>No Seller Store Linked Yet:</strong> Ask Super Admin to verify your Marketplace Seller outlet in Outlets &amp; Branches before configuring pincodes, delivery charges, or orders.
              </div>
            </div>
          )}

          {/* Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-4 border-b border-slate-200">
            {[
              { id: 'overview', label: 'Overview', icon: ClipboardList },
              { id: 'catalog', label: `Catalog & Relist (${myListings.length})`, icon: Package },
              {
                id: 'orders',
                label: `Orders & Dispatch (${kpis.pendingAccept + kpis.readyToDispatch + kpis.inTransit})`,
                icon: Truck,
              },
              {
                id: 'delivery',
                label: `Pincodes & Delivery (${sellerOutlet?.serviceablePincodes?.length || 0})`,
                icon: MapPin,
              },
              { id: 'payouts', label: 'Settlements', icon: IndianRupee },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(tab.id as VendorSection);
                    if (tab.id === 'delivery' && sellerOutlet) {
                      setDeliveryChargeInput(String(sellerOutlet.deliveryCharge ?? 0));
                      setFreeDeliveryAboveInput(
                        sellerOutlet.freeDeliveryAbove !== undefined ? String(sellerOutlet.freeDeliveryAbove) : ''
                      );
                      setMinOrderValueInput(
                        sellerOutlet.minHomeDeliveryOrderValue !== undefined
                          ? String(sellerOutlet.minHomeDeliveryOrderValue)
                          : ''
                      );
                    }
                  }}
                  className={`inline-flex items-center gap-2 px-1 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors cursor-pointer ${
                    active
                      ? 'border-[#0F7652] text-[#0F7652]'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* 1. OVERVIEW */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                    <span>My Listed Products</span>
                    <Package className="w-4 h-4 text-blue-600" />
                  </div>
                  <p className="text-3xl font-extrabold text-slate-900 mt-2">{myListings.length}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSection('catalog');
                      setCatalogMode('relist');
                    }}
                    className="text-xs font-semibold text-[#0F7652] hover:underline mt-1 cursor-pointer"
                  >
                    + Relist existing product
                  </button>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                    <span>Pending Acceptance</span>
                    <Clock className="w-4 h-4 text-amber-600" />
                  </div>
                  <p className="text-3xl font-extrabold text-amber-700 mt-2">{kpis.pendingAccept}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSection('orders');
                      setOrderFilter('pending');
                    }}
                    className="text-xs font-semibold text-slate-600 hover:underline mt-1 cursor-pointer"
                  >
                    Accept incoming orders →
                  </button>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                    <span>In Transit / Dispatched</span>
                    <Truck className="w-4 h-4 text-indigo-600" />
                  </div>
                  <p className="text-3xl font-extrabold text-slate-900 mt-2">{kpis.inTransit}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {kpis.awaitingDispatchApproval} awaiting Dispatch Manager approval
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                    <span>Delivery Coverage</span>
                    <MapPin className="w-4 h-4 text-emerald-600" />
                  </div>
                  <p className="text-3xl font-extrabold text-slate-900 mt-2">
                    {sellerOutlet?.serviceablePincodes?.length || 0}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Charge: {formatINR(sellerOutlet?.deliveryCharge ?? 0)}
                    {sellerOutlet?.freeDeliveryAbove
                      ? ` · Free > ${formatINR(sellerOutlet.freeDeliveryAbove)}`
                      : ''}
                  </p>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Quick Seller Actions</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Relist catalog items, edit selling/discount prices, manage your delivery pincodes &amp; charges, dispatch with AWB &amp; tracking URL, and request Dispatch Manager delivery confirmation.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSection('catalog');
                      setCatalogMode('relist');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                  >
                    Relist Product
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection('orders')}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Manage Orders
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection('delivery')}
                    className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    Pincodes &amp; Charges
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 2. CATALOG & RELIST */}
          {activeSection === 'catalog' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1">
                  <button
                    type="button"
                    onClick={() => setCatalogMode('my_listings')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      catalogMode === 'my_listings'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    My Listings ({myListings.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatalogMode('relist')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      catalogMode === 'relist'
                        ? 'bg-[#0F7652] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    + Relist Existing Product
                  </button>
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={catalogMode === 'my_listings' ? searchQuery : relistSearch}
                    onChange={(e) =>
                      catalogMode === 'my_listings'
                        ? setSearchQuery(e.target.value)
                        : setRelistSearch(e.target.value)
                    }
                    placeholder={
                      catalogMode === 'my_listings'
                        ? 'Search my SKU or product...'
                        : 'Search master catalog to relist...'
                    }
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              {catalogMode === 'my_listings' ? (
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  {myListings.length === 0 ? (
                    <div className="p-10 text-center space-y-3">
                      <Package className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="text-sm font-semibold text-slate-700">No products listed yet</p>
                      <p className="text-xs text-slate-500">
                        Click &ldquo;+ Relist Existing Product&rdquo; to map your selling price, discount price, and stock onto master catalog items.
                      </p>
                      <button
                        type="button"
                        onClick={() => setCatalogMode('relist')}
                        className="px-4 py-2 rounded-xl bg-[#0F7652] text-white text-xs font-bold cursor-pointer"
                      >
                        Browse Catalog to Relist
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 uppercase text-slate-500 border-b border-slate-200">
                          <tr>
                            <th className="px-4 py-3 font-semibold">SKU / Product</th>
                            <th className="px-4 py-3 font-semibold text-right">MRP</th>
                            <th className="px-4 py-3 font-semibold text-right">Selling Price</th>
                            <th className="px-4 py-3 font-semibold text-right">Discount Price</th>
                            <th className="px-4 py-3 font-semibold text-right">Stock</th>
                            <th className="px-4 py-3 font-semibold">Status</th>
                            <th className="px-4 py-3 font-semibold text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {myListings.map(({ product, listing }) => (
                            <tr key={`${product.id}-${listing.id}`} className="hover:bg-slate-50">
                              <td className="px-4 py-3">
                                <div className="font-semibold text-slate-900">{product.name}</div>
                                <div className="text-[11px] text-slate-500 font-mono">
                                  {product.sku} · {product.brand}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right text-slate-500 line-through">
                                {formatINR(listing.mrp || product.mrp)}
                              </td>
                              <td className="px-4 py-3 text-right font-bold text-slate-900">
                                {formatINR(listing.sellingPrice)}
                              </td>
                              <td className="px-4 py-3 text-right font-bold text-[#0F7652]">
                                {listing.salePrice ? formatINR(listing.salePrice) : '—'}
                              </td>
                              <td className="px-4 py-3 text-right font-semibold">{listing.stock}</td>
                              <td className="px-4 py-3">
                                <span
                                  className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                    listing.isAvailable && listing.stock > 0
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {listing.isAvailable && listing.stock > 0 ? 'Active' : 'Paused / OOS'}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingListing({
                                      product,
                                      sellerId: listing.sellerId,
                                      sellingPrice: String(listing.sellingPrice),
                                      discountPrice: listing.salePrice ? String(listing.salePrice) : '',
                                      stock: String(listing.stock),
                                      isAvailable: listing.isAvailable,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  Edit Price
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-4 border-b border-slate-200 bg-slate-50/70">
                    <h2 className="text-sm font-bold text-slate-900">
                      Master Catalog — Select a Product to Relist Under Your Store
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 uppercase text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-3 font-semibold">SKU / Product</th>
                          <th className="px-4 py-3 font-semibold">Brand</th>
                          <th className="px-4 py-3 font-semibold text-right">MRP</th>
                          <th className="px-4 py-3 font-semibold text-right">Ref Price</th>
                          <th className="px-4 py-3 font-semibold text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {relistCandidates.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">{p.name}</div>
                              <div className="text-[11px] text-slate-500 font-mono">{p.sku}</div>
                            </td>
                            <td className="px-4 py-3 text-slate-600">{p.brand}</td>
                            <td className="px-4 py-3 text-right text-slate-600">{formatINR(p.mrp)}</td>
                            <td className="px-4 py-3 text-right font-semibold text-slate-900">
                              {formatINR(p.dealPrice || p.regularPrice)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => openRelistModal(p)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F7652] hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Relist
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. ORDERS & DISPATCH */}
          {activeSection === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All (${allSellerOrders.length})` },
                      { id: 'pending', label: `New (${kpis.pendingAccept})` },
                      { id: 'accepted', label: `Accepted (${kpis.readyToDispatch})` },
                      { id: 'dispatched', label: `Dispatched (${kpis.inTransit})` },
                      { id: 'requested', label: `Approval Pending (${kpis.awaitingDispatchApproval})` },
                      { id: 'delivered', label: 'Delivered' },
                    ] as Array<{ id: OrderFilterTab; label: string }>
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setOrderFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        orderFilter === f.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search Order ID, pincode, AWB..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              {myOrders.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
                  No orders matching this filter right now.
                </div>
              ) : (
                <div className="space-y-3">
                  {myOrders.map((order) => {
                    const req = order.sellerDeliveryRequest;
                    const trackingUrl = order.dispatchDetails?.trackingUrl;
                    const safeUrl = isSafeHttpUrl(trackingUrl);
                    const awb = order.dispatchDetails?.awbNumber;
                    const isReadyToDispatch = [
                      'confirmed',
                      'packed',
                      'ready_for_pickup',
                      'assigned_to_delivery',
                    ].includes(order.orderStatus);

                    return (
                      <div
                        key={order.id}
                        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-black text-slate-900">
                                #{order.id}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase bg-slate-100 text-slate-800">
                                {order.orderStatus.replace(/_/g, ' ')}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                  order.paymentMethod === 'cod'
                                    ? 'bg-amber-100 text-amber-800'
                                    : order.paymentStatus === 'verified_paid'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {order.paymentMethod === 'cod'
                                  ? 'COD'
                                  : `Prepaid · ${order.paymentStatus.replace(/_/g, ' ')}`}
                              </span>
                            </div>
                            <div className="text-xs text-slate-600 mt-1">
                              {cleanCustomerName(order.customer.name)} · {order.customer.city}{' '}
                              <span className="font-mono">({order.customer.pincode})</span>
                            </div>
                          </div>
                          <div className="text-left sm:text-right">
                            <div className="text-base font-black text-slate-900">
                              {formatINR(order.finalTotal)}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {order.items.length} item(s) ·{' '}
                              {new Date(order.createdAt).toLocaleDateString('en-IN')}
                            </div>
                          </div>
                        </div>

                        {/* Items summary */}
                        <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 text-xs space-y-1">
                          {order.items.map((item, idx) => (
                            <div key={`${item.productId}-${idx}`} className="flex justify-between gap-2">
                              <span className="text-slate-700">
                                {item.quantity}× {item.productName}
                              </span>
                              <span className="font-semibold text-slate-900 shrink-0">
                                {formatINR(item.unitPrice * item.quantity)}
                              </span>
                            </div>
                          ))}
                        </div>

                        {/* Tracking info if dispatched */}
                        {(awb || trackingUrl) && (
                          <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs">
                            <div>
                              <span className="text-blue-700 font-semibold">Courier: </span>
                              <span className="font-bold text-blue-950">
                                {order.dispatchDetails?.carrier || 'Partner'}
                              </span>
                            </div>
                            {awb && (
                              <div className="flex items-center gap-1">
                                <span className="text-blue-700 font-semibold">AWB:</span>
                                <span className="font-mono font-bold text-blue-950">{awb}</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(awb, 'AWB number')}
                                  className="text-blue-700 hover:text-blue-950 cursor-pointer"
                                  title="Copy AWB"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                            {safeUrl && trackingUrl && (
                              <div className="flex items-center gap-2 ml-auto">
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(trackingUrl, 'Tracking URL')}
                                  className="inline-flex items-center gap-1 text-blue-800 hover:underline font-semibold cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" /> Copy Link
                                </button>
                                <a
                                  href={trackingUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700"
                                >
                                  Track <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Dispatch Manager Approval Status Badge */}
                        {req?.status === 'pending_dispatch_approval' && (
                          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>
                              <strong>Waiting for Dispatch Manager Approval</strong> to mark Delivered (requested{' '}
                              {new Date(req.requestedAt).toLocaleString('en-IN')}).
                            </span>
                          </div>
                        )}
                        {req?.status === 'rejected' && (
                          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900">
                            <strong>Delivery Request Rejected:</strong> {req.reviewNote || 'Check tracking and resubmit.'}
                          </div>
                        )}
                        {req?.status === 'approved' && (
                          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>
                              <strong>Approved &amp; Marked Delivered</strong> by Dispatch Manager ({req.reviewedBy}).
                            </span>
                          </div>
                        )}

                        {/* Action buttons */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {order.orderStatus === 'pending' && (
                            <button
                              type="button"
                              onClick={() => handleAcceptOrder(order)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F7652] hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Accept Order
                            </button>
                          )}

                          {isReadyToDispatch && (
                            <button
                              type="button"
                              onClick={() =>
                                setDispatchModal({
                                  mode: 'dispatch',
                                  order,
                                  carrier: order.dispatchDetails?.carrier || 'Delhivery',
                                  awbNumber: order.dispatchDetails?.awbNumber || '',
                                  trackingUrl: order.dispatchDetails?.trackingUrl || '',
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              Mark Dispatched &amp; Add AWB
                            </button>
                          )}

                          {order.orderStatus === 'out_for_delivery' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setDispatchModal({
                                    mode: 'update_tracking',
                                    order,
                                    carrier: order.dispatchDetails?.carrier || 'Delhivery',
                                    awbNumber: order.dispatchDetails?.awbNumber || '',
                                    trackingUrl: order.dispatchDetails?.trackingUrl || '',
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                {awb ? 'Update AWB / Tracking URL' : 'Share AWB & Tracking URL'}
                              </button>

                              {req?.status !== 'pending_dispatch_approval' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeliveryReqModal({
                                      order,
                                      courierName: order.dispatchDetails?.carrier || 'Seller Courier',
                                      awbNumber: order.dispatchDetails?.awbNumber || '',
                                      trackingUrl: order.dispatchDetails?.trackingUrl || '',
                                      receiverName: order.customer.name,
                                      deliveredDate: new Date().toISOString().slice(0, 10),
                                      deliveryNote: '',
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  {req?.status === 'rejected'
                                    ? 'Re-request Mark Delivered'
                                    : 'Request Dispatch Mgr Mark Delivered'}
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 4. SERVICEABILITY PINCODES & DELIVERY CHARGES */}
          {activeSection === 'delivery' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Pincodes card */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#0F7652]" />
                    Availability Pincodes
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Add 6-digit pincodes where your seller store delivers orders.
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={pincodeInput}
                    onChange={(e) => setPincodeInput(e.target.value)}
                    placeholder="e.g. 401209, 400001, 401303"
                    className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleAddPincodes}
                    disabled={!sellerOutlet}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    + Add
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 min-h-[80px] p-3 rounded-xl bg-slate-50 border border-slate-200">
                  {(sellerOutlet?.serviceablePincodes || []).length === 0 ? (
                    <span className="text-xs text-slate-400">
                      No availability pincodes configured yet.
                    </span>
                  ) : (
                    (sellerOutlet?.serviceablePincodes || []).map((pin) => (
                      <span
                        key={pin}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-300 font-mono text-xs font-bold text-slate-800"
                      >
                        {pin}
                        <button
                          type="button"
                          onClick={() => handleRemovePincode(pin)}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          title={`Remove ${pin}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>

              {/* Delivery charges card */}
              <form
                onSubmit={handleSaveDeliveryCharges}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
              >
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Tag className="w-4 h-4 text-[#0F7652]" />
                    Delivery Charge Settings
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Configure your seller store&apos;s delivery fee and free-delivery threshold.
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Standard Delivery Charge (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={deliveryChargeInput}
                      onChange={(e) => setDeliveryChargeInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                      placeholder="0 for free delivery"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Free Delivery Above Order Value (₹, optional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={freeDeliveryAboveInput}
                      onChange={(e) => setFreeDeliveryAboveInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                      placeholder="e.g. 999"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Minimum Order Value for Home Delivery (₹, optional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={minOrderValueInput}
                      onChange={(e) => setMinOrderValueInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                      placeholder="e.g. 299"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!sellerOutlet}
                  className="px-5 py-2.5 rounded-xl bg-[#0F7652] hover:bg-emerald-800 disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer"
                >
                  Save Delivery Settings
                </button>
              </form>
            </div>
          )}

          {/* 5. SETTLEMENTS */}
          {activeSection === 'payouts' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">Seller Settlements Summary</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500 font-semibold">Delivered Order Value</div>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    {formatINR(kpis.deliveredRevenue)}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500 font-semibold">Platform Commission Rate</div>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    {sellerOutlet?.commissionRate ?? 8}%
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500 font-semibold">Payout Cycle</div>
                  <div className="text-lg font-bold text-slate-900 mt-1">
                    Weekly ({sellerOutlet?.weeklyPayoutDay || 'Monday'})
                  </div>
                </div>
              </div>
              <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                Registered Seller Email:{' '}
                <span className="font-semibold text-slate-900">{currentUser.email}</span>
              </div>
            </div>
          )}
        </main>

        {/* MODAL: Edit Listing Price / Discount / Stock */}
        {editingListing && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveListingEdit}
              className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Edit Listing Price &amp; Stock</h3>
                  <p className="text-xs text-slate-500">{editingListing.product.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingListing(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="text-xs bg-slate-50 rounded-lg px-3 py-2 border border-slate-200">
                Official MRP: <strong>{formatINR(editingListing.product.mrp)}</strong>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Selling Price (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={editingListing.sellingPrice}
                    onChange={(e) =>
                      setEditingListing({ ...editingListing, sellingPrice: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Discount / Sale Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Optional"
                    value={editingListing.discountPrice}
                    onChange={(e) =>
                      setEditingListing({ ...editingListing, discountPrice: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Stock Qty</label>
                  <input
                    type="number"
                    min="0"
                    value={editingListing.stock}
                    onChange={(e) => setEditingListing({ ...editingListing, stock: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pb-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingListing.isAvailable}
                    onChange={(e) =>
                      setEditingListing({ ...editingListing, isAvailable: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#0F7652]"
                  />
                  Listing Active
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingListing(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        )}

        {/* MODAL: Relist Existing Product */}
        {relistTarget && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <form
              onSubmit={handleConfirmRelist}
              className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Relist Product on Your Store</h3>
                  <p className="text-xs text-slate-500">{relistTarget.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setRelistTarget(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="text-xs bg-slate-50 rounded-lg px-3 py-2 border border-slate-200">
                SKU: <span className="font-mono font-bold">{relistTarget.sku}</span> · Official MRP:{' '}
                <strong>{formatINR(relistTarget.mrp)}</strong>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Selling Price (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={relistPrice}
                    onChange={(e) => setRelistPrice(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Discount Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Optional"
                    value={relistDiscountPrice}
                    onChange={(e) => setRelistDiscountPrice(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Stock Qty</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={relistStock}
                    onChange={(e) => setRelistStock(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Delivery Promise (Hrs)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={relistPromiseHrs}
                    onChange={(e) => setRelistPromiseHrs(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRelistTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0F7652] hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                >
                  Publish Relisting
                </button>
              </div>
            </form>
          </div>
        )}

        {/* MODAL: Mark Dispatched / Update AWB & Tracking URL */}
        {dispatchModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <form
              onSubmit={handleSubmitDispatch}
              className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {dispatchModal.mode === 'dispatch'
                      ? `Mark Dispatched · #${dispatchModal.order.id}`
                      : `Update Tracking Details · #${dispatchModal.order.id}`}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Share courier AWB number and tracking URL so the customer and Dispatch Manager can track this order.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDispatchModal(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Courier / Carrier *
                  </label>
                  <select
                    value={dispatchModal.carrier}
                    onChange={(e) =>
                      setDispatchModal({
                        ...dispatchModal,
                        carrier: e.target.value as ExpressCarrierName,
                      })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                  >
                    {CARRIER_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    AWB / Tracking Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={dispatchModal.awbNumber}
                    onChange={(e) =>
                      setDispatchModal({ ...dispatchModal, awbNumber: e.target.value })
                    }
                    placeholder="e.g. DEL1234567890"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tracking URL (https://...)
                  </label>
                  <input
                    type="url"
                    value={dispatchModal.trackingUrl}
                    onChange={(e) =>
                      setDispatchModal({ ...dispatchModal, trackingUrl: e.target.value })
                    }
                    placeholder="https://www.delhivery.com/track/package/..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDispatchModal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  {dispatchModal.mode === 'dispatch' ? 'Confirm Dispatch' : 'Save Tracking'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* MODAL: Request Dispatch Manager to Mark Delivered */}
        {deliveryReqModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <form
              onSubmit={handleSubmitDeliveryRequest}
              className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Request Mark Delivered · #{deliveryReqModal.order.id}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Sends a verification request to the Dispatch Manager to mark this order as Delivered.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeliveryReqModal(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Courier</label>
                    <input
                      type="text"
                      value={deliveryReqModal.courierName}
                      onChange={(e) =>
                        setDeliveryReqModal({ ...deliveryReqModal, courierName: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">AWB Number</label>
                    <input
                      type="text"
                      value={deliveryReqModal.awbNumber}
                      onChange={(e) =>
                        setDeliveryReqModal({ ...deliveryReqModal, awbNumber: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tracking URL</label>
                  <input
                    type="url"
                    value={deliveryReqModal.trackingUrl}
                    onChange={(e) =>
                      setDeliveryReqModal({ ...deliveryReqModal, trackingUrl: e.target.value })
                    }
                    placeholder="https://..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Received By
                    </label>
                    <input
                      type="text"
                      value={deliveryReqModal.receiverName}
                      onChange={(e) =>
                        setDeliveryReqModal({ ...deliveryReqModal, receiverName: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Delivered Date
                    </label>
                    <input
                      type="date"
                      value={deliveryReqModal.deliveredDate}
                      onChange={(e) =>
                        setDeliveryReqModal({ ...deliveryReqModal, deliveredDate: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Delivery Note / Proof Reference
                  </label>
                  <textarea
                    rows={2}
                    value={deliveryReqModal.deliveryNote}
                    onChange={(e) =>
                      setDeliveryReqModal({ ...deliveryReqModal, deliveryNote: e.target.value })
                    }
                    placeholder="e.g. Tracking shows Delivered at 4:15 PM, signed by customer."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeliveryReqModal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  Send to Dispatch Manager
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </OperationalFormConsentGuard>
  );
};
