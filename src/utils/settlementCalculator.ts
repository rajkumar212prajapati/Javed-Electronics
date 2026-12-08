import {
  Order,
  Outlet,
  OutletOwnershipModelType,
  Product,
  ProductBarcodeRecord,
  SellerListing,
  StoreChargeSettings,
} from '../types';
import { WarehouseBin, CocoWarehouse } from '../types/wms';
import { getTrustedNowMs } from './fraudGuards';

export const DEFAULT_STORE_CHARGE_SETTINGS: StoreChargeSettings = {
  defaultCommissionPercent: 8,
  platformChargePerOrder: 25,
  platformChargePercent: 1,
  handlingChargePerOrder: 20,
  rtoChargePerOrder: 65,
  payoutHoldingDays: 7,
  weeklyPayoutDay: 'Friday',
  weeklyPayoutEnabled: true,
  categoryCommissionOverrides: {},
  storeWeeklyPayoutOverrides: {},
};

/**
 * FOFO, COFO, and FOCO stores are strictly prohibited from taking Rider COD.
 */
export function isNoRiderCodModel(model?: OutletOwnershipModelType | string): boolean {
  if (!model) return false;
  const normalized = String(model).toUpperCase();
  return normalized === 'FOFO' || normalized === 'COFO' || normalized === 'FOCO';
}

export interface EffectiveProductPriceInfo {
  effectivePrice: number;
  regularPrice: number;
  mrp: number;
  isPromoOrSalePrice: boolean;
  promoLabel?: string;
}

/**
 * Determines the product's active selling price.
 * If the product is in Promotion, Flash Deal, Festive Deal, or Maha Sale,
 * commission is strictly applied on the CURRENT sale/promo price.
 */
export function getEffectiveProductSalePrice(
  product: Product,
  storeListing?: SellerListing | null
): EffectiveProductPriceInfo {
  const regularPrice = storeListing?.sellingPrice ?? product.regularPrice ?? 0;
  const mrp = storeListing?.mrp ?? product.mrp ?? regularPrice;

  // Store-specific sale price override
  if (storeListing?.salePrice && storeListing.salePrice > 0 && storeListing.salePrice < regularPrice) {
    return {
      effectivePrice: storeListing.salePrice,
      regularPrice,
      mrp,
      isPromoOrSalePrice: true,
      promoLabel: 'Store Promo / Sale Price',
    };
  }

  // Active Maha Sale discount
  if (product.isMahaSaleActive) {
    let mahaPrice = product.dealPrice && product.dealPrice > 0 ? product.dealPrice : regularPrice;
    if (!product.dealPrice && product.mahaSaleDiscountValue && product.mahaSaleDiscountValue > 0) {
      mahaPrice =
        product.mahaSaleDiscountType === 'fixed_value'
          ? Math.max(1, regularPrice - product.mahaSaleDiscountValue)
          : Math.max(1, Math.round(regularPrice * (1 - product.mahaSaleDiscountValue / 100)));
    } else if (!product.dealPrice && product.mahaSaleDiscountPct && product.mahaSaleDiscountPct > 0) {
      mahaPrice = Math.max(1, Math.round(regularPrice * (1 - product.mahaSaleDiscountPct / 100)));
    }
    return {
      effectivePrice: mahaPrice,
      regularPrice,
      mrp,
      isPromoOrSalePrice: true,
      promoLabel: 'Maha Sale Promo Price',
    };
  }

  // Active Deal / Promotion / Festive Sale Price
  if (product.dealPrice && product.dealPrice > 0 && product.dealPrice < regularPrice) {
    return {
      effectivePrice: product.dealPrice,
      regularPrice,
      mrp,
      isPromoOrSalePrice: true,
      promoLabel: product.isFestiveDeal ? 'Festive Sale Price' : 'Promotion / Deal Price',
    };
  }

  if (product.isFestiveDeal) {
    return {
      effectivePrice: product.dealPrice && product.dealPrice > 0 ? product.dealPrice : regularPrice,
      regularPrice,
      mrp,
      isPromoOrSalePrice: true,
      promoLabel: 'Festive Promotion Price',
    };
  }

  return {
    effectivePrice: regularPrice,
    regularPrice,
    mrp,
    isPromoOrSalePrice: false,
  };
}

export interface ProductSettlementBreakdown {
  salePrice: number;
  regularPrice: number;
  isPromoOrSalePrice: boolean;
  promoLabel?: string;
  commissionPercent: number;
  commissionAmount: number;
  platformCharge: number;
  handlingCharge: number;
  totalDeductions: number;
  finalSettlementAmount: number;
}

/**
 * Resolves the applicable commission % (category override > store rate > admin global default).
 */
export function resolveCommissionPercent(
  chargeSettings: StoreChargeSettings,
  categoryId?: string,
  outletCommissionRate?: number
): number {
  if (
    categoryId &&
    chargeSettings.categoryCommissionOverrides &&
    typeof chargeSettings.categoryCommissionOverrides[categoryId] === 'number'
  ) {
    return chargeSettings.categoryCommissionOverrides[categoryId];
  }
  if (typeof chargeSettings.defaultCommissionPercent === 'number' && chargeSettings.defaultCommissionPercent >= 0) {
    return chargeSettings.defaultCommissionPercent;
  }
  return typeof outletCommissionRate === 'number' ? outletCommissionRate : 8;
}

/**
 * Calculates exact Commission, Platform Charges, Handling Charges, and Final Settlement Amount
 * for a given selling price (strictly applying commission on current sale/promo price).
 */
export function calculateUnitSettlement(params: {
  salePrice: number;
  regularPrice?: number;
  isPromoOrSalePrice?: boolean;
  promoLabel?: string;
  categoryId?: string;
  outletCommissionRate?: number;
  chargeSettings: StoreChargeSettings;
}): ProductSettlementBreakdown {
  const safeSalePrice = Math.max(0, Number(params.salePrice) || 0);
  const safeRegular = Math.max(safeSalePrice, Number(params.regularPrice) || safeSalePrice);
  const commissionPercent = resolveCommissionPercent(
    params.chargeSettings,
    params.categoryId,
    params.outletCommissionRate
  );

  const commissionAmount = Math.round((safeSalePrice * commissionPercent) / 100);
  const platformFixed = Math.max(0, Number(params.chargeSettings.platformChargePerOrder) || 0);
  const platformPctAmt = Math.round(
    (safeSalePrice * Math.max(0, Number(params.chargeSettings.platformChargePercent) || 0)) / 100
  );
  const platformCharge = safeSalePrice > 0 ? platformFixed + platformPctAmt : 0;
  const handlingCharge =
    safeSalePrice > 0 ? Math.max(0, Number(params.chargeSettings.handlingChargePerOrder) || 0) : 0;

  const totalDeductions = commissionAmount + platformCharge + handlingCharge;
  const finalSettlementAmount = Math.max(0, safeSalePrice - totalDeductions);

  return {
    salePrice: safeSalePrice,
    regularPrice: safeRegular,
    isPromoOrSalePrice: Boolean(params.isPromoOrSalePrice),
    promoLabel: params.promoLabel,
    commissionPercent,
    commissionAmount,
    platformCharge,
    handlingCharge,
    totalDeductions,
    finalSettlementAmount,
  };
}

export interface OrderPayoutEligibility {
  isDelivered: boolean;
  deliveredAt: string | null;
  daysSinceDelivery: number;
  eligibleAt: string | null;
  daysRemaining: number;
  isEligible: boolean;
}

/**
 * Extracts delivery timestamp from order proof, statusHistory, or fallback.
 */
export function getOrderDeliveredAt(order: Order): string | null {
  if (order.orderStatus !== 'delivered') return null;
  if (order.deliveryProof?.timestamp) return order.deliveryProof.timestamp;
  if (order.customerPickedAt) return order.customerPickedAt;
  const deliveredEntry = [...(order.statusHistory || [])]
    .reverse()
    .find((h) => h.status === 'delivered');
  if (deliveredEntry?.timestamp) return deliveredEntry.timestamp;
  return order.createdAt || null;
}

/**
 * Evaluates Delivery + N Days (default 7 days) payout maturity rule.
 */
export function getOrderPayoutEligibility(
  order: Order,
  holdingDays = 7,
  nowMs = getTrustedNowMs()
): OrderPayoutEligibility {
  const deliveredAt = getOrderDeliveredAt(order);
  if (!deliveredAt) {
    return {
      isDelivered: false,
      deliveredAt: null,
      daysSinceDelivery: 0,
      eligibleAt: null,
      daysRemaining: holdingDays,
      isEligible: false,
    };
  }

  const deliveredMs = new Date(deliveredAt).getTime();
  const safeHoldingDays = Math.max(0, holdingDays);
  const msPerDay = 24 * 60 * 60 * 1000;
  const elapsedDays = Math.max(0, Math.floor((nowMs - deliveredMs) / msPerDay));
  const eligibleMs = deliveredMs + safeHoldingDays * msPerDay;
  const remainingDays = Math.max(0, Math.ceil((eligibleMs - nowMs) / msPerDay));

  return {
    isDelivered: true,
    deliveredAt,
    daysSinceDelivery: elapsedDays,
    eligibleAt: new Date(eligibleMs).toISOString(),
    daysRemaining: remainingDays,
    isEligible: elapsedDays >= safeHoldingDays,
  };
}

/**
 * Checks whether an order is an RTO (Return to Origin / delivery failed / approved RTO).
 */
export function isOrderRto(order: Order): boolean {
  return (
    order.orderStatus === 'returned' ||
    order.orderStatus === 'delivery_failed' ||
    order.rtoRequest?.status === 'approved' ||
    order.dispatchDetails?.rtoRequest?.status === 'approved'
  );
}

/**
 * Returns exact stock for a specific store outlet (used by POS and Store Inventory).
 */
export function getProductStockInOutlet(
  product: Product,
  outletId: string,
  wmsWarehouses: CocoWarehouse[],
  wmsBins: WarehouseBin[],
  barcodeRecords: ProductBarcodeRecord[] = []
): { belongsToStore: boolean; onHand: number; reserved: number; available: number } {
  const storeListing = product.sellerListings?.find((sl) => sl.outletId === outletId);
  const storeWarehouse = wmsWarehouses.find((w) => w.outletId === outletId);
  const binUnitsInStore = storeWarehouse
    ? wmsBins
        .filter((b) => b.warehouseId === storeWarehouse.id)
        .reduce(
          (sum, b) =>
            sum +
            b.items
              .filter((it) => it.productId === product.id || it.sku === product.sku)
              .reduce((s, it) => s + it.quantity, 0),
          0
        )
    : 0;

  if (storeListing) {
    const onHand = Math.max(storeListing.stock, binUnitsInStore);
    const reserved = Math.min(onHand, product.stock.reserved);
    return {
      belongsToStore: storeListing.isAvailable !== false,
      onHand,
      reserved,
      available: Math.max(0, onHand - reserved),
    };
  }

  if (binUnitsInStore > 0) {
    return {
      belongsToStore: true,
      onHand: binUnitsInStore,
      reserved: 0,
      available: binUnitsInStore,
    };
  }

  const inStoreBarcode = barcodeRecords.some(
    (b) => b.productId === product.id && b.outletAvailability?.includes(outletId)
  );
  if (inStoreBarcode) {
    const onHand = Math.max(0, product.stock.onHand);
    const reserved = Math.min(onHand, product.stock.reserved);
    return {
      belongsToStore: true,
      onHand,
      reserved,
      available: Math.max(0, onHand - reserved),
    };
  }

  // Flagship fallback ONLY when a product has NO explicit store sellerListings assigned elsewhere
  const hasExplicitStoreListings = Boolean(product.sellerListings && product.sellerListings.length > 0);
  if (!hasExplicitStoreListings && outletId === 'out_hazratganj') {
    const onHand = Math.max(0, product.stock.onHand);
    const reserved = Math.min(onHand, product.stock.reserved);
    return {
      belongsToStore: true,
      onHand,
      reserved,
      available: Math.max(0, onHand - reserved),
    };
  }

  return { belongsToStore: false, onHand: 0, reserved: 0, available: 0 };
}

/**
 * Resolves all active store outlets that hold stock for a given product.
 * Used at Store Pickup checkout to identify multi-store item-wise pickup locations.
 */
export function resolveProductPickupStores(
  product: Product,
  outlets: Outlet[],
  wmsWarehouses: CocoWarehouse[],
  wmsBins: WarehouseBin[],
  barcodeRecords: ProductBarcodeRecord[]
): Outlet[] {
  const activeOutlets = outlets.filter((o) => o.status === 'active');
  const pool = activeOutlets.length > 0 ? activeOutlets : outlets;
  const matchedIds = new Set<string>();

  // 1. Direct sellerListings with positive stock
  (product.sellerListings || []).forEach((sl) => {
    if (sl.outletId && sl.stock > 0 && sl.isAvailable !== false) {
      matchedIds.add(sl.outletId);
    }
  });

  // 2. WMS warehouse bins
  wmsWarehouses.forEach((wh) => {
    if (!wh.outletId) return;
    const hasStock = wmsBins.some(
      (b) =>
        b.warehouseId === wh.id &&
        b.items.some((it) => (it.productId === product.id || it.sku === product.sku) && it.quantity > 0)
    );
    if (hasStock) matchedIds.add(wh.outletId);
  });

  // 3. Barcode outlet availability
  barcodeRecords.forEach((b) => {
    if (b.productId === product.id && b.outletAvailability) {
      b.outletAvailability.forEach((oid) => matchedIds.add(oid));
    }
  });

  const matched = pool.filter((o) => matchedIds.has(o.id));
  if (matched.length > 0) return matched;

  // Deterministic fallback if product has no explicit listing yet
  if (pool.length === 0) return [];
  return [pool[0]];
}
