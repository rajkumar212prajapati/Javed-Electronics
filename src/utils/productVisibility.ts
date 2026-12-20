import { Product, ProductSaleUnit } from '../types';

/**
 * Determines whether a product is allowed to appear on customer-facing storefronts
 * (both the main online Sale storefront and the Store Pickup storefront).
 *
 * POS-listed products (`listedViaPos: true`) are strictly hidden from storefronts
 * unless explicitly toggled visible by a Store Manager or Admin (`showOnStorefront === true`).
 */
export function isStorefrontVisibleProduct(p: Product | null | undefined): boolean {
  if (!p) return false;
  if (p.status !== 'published') return false;
  if (p.listedViaPos && p.showOnStorefront !== true) return false;
  if (p.showOnStorefront === false) return false;
  return true;
}

/**
 * Returns true if the product is billed by weight/volume (loose item).
 */
export function isLooseWeightProduct(p: Product | null | undefined): boolean {
  if (!p) return false;
  if (p.isLooseItem) return true;
  return p.saleUnit === 'kg' || p.saleUnit === 'g' || p.saleUnit === 'ltr' || p.saleUnit === 'ml';
}

export const SALE_UNIT_LABELS: Record<ProductSaleUnit, string> = {
  pcs: 'pcs',
  kg: 'kg',
  g: 'g',
  ltr: 'ltr',
  ml: 'ml',
  pack: 'pack',
};

/**
 * Formats a quantity with its sale unit cleanly for POS bills, receipts, and inventory.
 */
export function formatWeightQty(qty: number, unit?: ProductSaleUnit | string): string {
  const safeQty = Number.isFinite(qty) ? qty : 0;
  const u = (unit || 'pcs') as string;
  if (u === 'kg' || u === 'ltr') {
    const formatted = Number.isInteger(safeQty)
      ? String(safeQty)
      : safeQty.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
    return `${formatted} ${u}`;
  }
  if (u === 'g' || u === 'ml') {
    return `${Math.round(safeQty)} ${u}`;
  }
  return `${Number.isInteger(safeQty) ? safeQty : safeQty.toFixed(2)} ${u}`;
}

/**
 * Formats a unit rate label (e.g., "₹80/kg" or "₹120/pcs").
 */
export function formatUnitPrice(price: number, unit?: ProductSaleUnit | string): string {
  const rounded = Math.round((Number(price) || 0) * 100) / 100;
  const formatted = `₹${rounded.toLocaleString('en-IN')}`;
  if (!unit || unit === 'pcs') return formatted;
  return `${formatted}/${unit}`;
}
