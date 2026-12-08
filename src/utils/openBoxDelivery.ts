import { Order, CartItem, Product, ProductCategory } from '../types';

/**
 * High-value threshold for automatic Open Box Delivery eligibility (INR)
 */
export const OPEN_BOX_HIGH_VALUE_THRESHOLD = 999;

/**
 * Categories specifically designated for Doorstep Open Box Delivery
 * Includes all electronics, appliances, and high-value tech gear
 */
export const OPEN_BOX_CATEGORIES: string[] = [
  'smartphones',
  'audio',
  'chargers_cables',
  'smartwatches',
  'tvs_accessories',
  'computer_accessories',
  'home_electronics',
  'small_appliances',
  'electronics',
];

/**
 * Check if a product or category qualifies for Open Box Delivery
 */
export const isProductEligibleForOpenBox = (product: {
  categoryId?: ProductCategory | string;
  category?: ProductCategory | string;
  regularPrice?: number;
  dealPrice?: number;
  price?: number;
  openBoxDeliveryEnabled?: boolean;
}): boolean => {
  if (product.openBoxDeliveryEnabled === true) return true;
  if (product.openBoxDeliveryEnabled === false) return false;

  const cat = (product.categoryId || product.category || '').toLowerCase();
  const isEligibleCategory = OPEN_BOX_CATEGORIES.some(
    (c) => cat.includes(c) || c.includes(cat)
  );

  const price = product.dealPrice ?? product.regularPrice ?? product.price ?? 0;
  const isHighValue = price >= OPEN_BOX_HIGH_VALUE_THRESHOLD;

  return isEligibleCategory || isHighValue;
};

/**
 * Check if an entire order qualifies for Open Box Delivery
 */
export const isOrderEligibleForOpenBox = (order: Order): boolean => {
  // Open Box Delivery is strictly for Home Delivery orders, never for Store Pickup
  if (order.deliveryType === 'store_pickup') return false;

  if (order.isOpenBoxDelivery === true) return true;
  if (order.finalTotal >= OPEN_BOX_HIGH_VALUE_THRESHOLD) return true;

  if (order.items && order.items.length > 0) {
    return order.items.some((item) => {
      const name = (item.productName || item.sku || '').toLowerCase();
      const isEligibleKeyword = OPEN_BOX_CATEGORIES.some((c) =>
        name.includes(c.replace(/_/g, ' '))
      );
      const itemPrice = item.unitPrice ?? item.mrp ?? item.total ?? 0;
      const isHighValueItem = itemPrice >= OPEN_BOX_HIGH_VALUE_THRESHOLD;
      return isEligibleKeyword || isHighValueItem;
    });
  }

  return false;
};

/**
 * Open Box Delivery 3-step verification instructions and terms & conditions
 * Synced exactly with Zepto / Industry Standard terms
 */
export const OPEN_BOX_TERMS = {
  badgeTitle: 'OPEN BOX VERIFICATION',
  headline: 'Open & Verify Item, at your Doorstep.',
  steps: [
    {
      step: 1,
      title: 'Open Package at Doorstep',
      description: 'Open the package and verify the item at the time of delivery.',
      icon: 'package-open',
    },
    {
      step: 2,
      title: 'Check & Verify',
      description: 'Check for damage, incorrect item or missing parts before accepting your order.',
      icon: 'shield-check',
    },
    {
      step: 3,
      title: 'Share OTP to Accept',
      description: 'Share the OTP ONLY once you have fully verified and accepted the item(s).',
      icon: 'key-round',
    },
  ],
  disclaimers: [
    "Don't share the OTP if there's an issue with the item. Hand it back to the delivery partner for a refund.",
    'Once Open-Box Delivery OTP is shared, Return & Replacement are automatically closed. Post-delivery warranty (if applicable) will be provided strictly by the Brand only.',
  ],
};
