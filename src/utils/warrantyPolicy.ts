import { Order, Product } from '../types';
import { isOrderEligibleForOpenBox, isProductEligibleForOpenBox } from './openBoxDelivery';

export type WarrantyProvidedBy = 'brand' | 'seller' | 'store' | 'third_party';
export type WarrantyClaimType = 'home_service' | 'visit_service_center';

export interface WarrantyPolicyState {
  isWarrantyApplicable: boolean;
  warrantyTimeFrame: string;
  warrantyProvidedBy: WarrantyProvidedBy;
  warrantyProviderName: string;
  warrantyClaimType: WarrantyClaimType;
  serviceCenterAddress: string;
  serviceCenterContact: string;
  isReturnable: boolean;
  returnEligibleDays: number;
  openBoxDeliveryEnabled: boolean;
}

export const WARRANTY_DESCRIPTION_START = '--- Warranty & Return Policy ---';
export const WARRANTY_DESCRIPTION_END = '--- End Warranty & Return Policy ---';

export function formatWarrantyProvidedByLabel(
  providedBy: WarrantyProvidedBy,
  providerName?: string,
  brandFallback?: string
): string {
  const cleanName = (providerName || '').trim();
  switch (providedBy) {
    case 'brand':
      return cleanName
        ? `Brand (${cleanName})`
        : brandFallback
        ? `Brand (${brandFallback})`
        : 'Brand / Manufacturer';
    case 'seller':
      return cleanName ? `Seller (${cleanName})` : 'Seller';
    case 'store':
      return cleanName ? `Store (${cleanName})` : 'Authorized Store';
    case 'third_party':
      return cleanName ? `Third-Party (${cleanName})` : 'Third-Party Service Provider';
    default:
      return 'Brand / Manufacturer';
  }
}

export function formatWarrantyClaimTypeLabel(claimType: WarrantyClaimType): string {
  return claimType === 'home_service'
    ? 'Home Service (On-Site Technician Visit)'
    : 'Visit to Service Center (Carry-In)';
}

export function parseTimeFrameToMonths(timeFrame: string, fallback = 12): number {
  const cleaned = (timeFrame || '').trim().toLowerCase();
  if (!cleaned) return fallback;
  const match = cleaned.match(/(\d+(?:\.\d+)?)/);
  if (!match) return fallback;
  const val = parseFloat(match[1]);
  if (!Number.isFinite(val) || val < 0) return fallback;

  if (cleaned.includes('year') || cleaned.includes('yr')) {
    return Math.max(1, Math.round(val * 12));
  }
  if (cleaned.includes('day')) {
    return Math.max(1, Math.round(val / 30));
  }
  return Math.max(1, Math.round(val));
}

export function formatMonthsToTimeFrame(months?: number): string {
  if (!months || months <= 0) return '';
  if (months % 12 === 0) {
    const yrs = months / 12;
    return `${yrs} ${yrs === 1 ? 'Year' : 'Years'}`;
  }
  return `${months} ${months === 1 ? 'Month' : 'Months'}`;
}

export function resolveProductWarrantyPolicy(product?: Partial<Product> | null): WarrantyPolicyState {
  if (!product) {
    return {
      isWarrantyApplicable: true,
      warrantyTimeFrame: '1 Year',
      warrantyProvidedBy: 'brand',
      warrantyProviderName: '',
      warrantyClaimType: 'visit_service_center',
      serviceCenterAddress: '',
      serviceCenterContact: '',
      isReturnable: true,
      returnEligibleDays: 7,
      openBoxDeliveryEnabled: false,
    };
  }

  const isWarrantyApplicable =
    product.isWarrantyApplicable !== undefined
      ? Boolean(product.isWarrantyApplicable)
      : (product.warrantyMonths ?? 0) > 0;

  const openBoxDeliveryEnabled =
    product.openBoxDeliveryEnabled !== undefined
      ? Boolean(product.openBoxDeliveryEnabled)
      : isProductEligibleForOpenBox(product);

  const warrantyTimeFrame = isWarrantyApplicable
    ? (product.warrantyTimeFrame || '').trim() ||
      formatMonthsToTimeFrame(product.warrantyMonths) ||
      '1 Year'
    : '';

  // Rule: If Open-Box Delivery is enabled, warranty is applicable ONLY by Brand
  const warrantyProvidedBy: WarrantyProvidedBy =
    openBoxDeliveryEnabled && isWarrantyApplicable
      ? 'brand'
      : product.warrantyProvidedBy || 'brand';

  const warrantyProviderName = (product.warrantyProviderName || product.brand || '').trim();

  const warrantyClaimType: WarrantyClaimType =
    product.warrantyClaimType || 'visit_service_center';

  const serviceCenterAddress =
    (product.serviceCenterAddress || '').trim() ||
    (isWarrantyApplicable
      ? `${product.brand || 'Brand'} Authorized Service Center (Pan-India Support)`
      : '');

  const serviceCenterContact =
    (product.serviceCenterContact || '').trim() ||
    (isWarrantyApplicable ? `Official ${product.brand || 'Brand'} Customer Care Helpline` : '');

  const baseReturnable =
    product.isReturnable !== undefined
      ? Boolean(product.isReturnable)
      : (product.returnEligibleDays ?? 7) > 0;

  const isReturnable = openBoxDeliveryEnabled ? false : baseReturnable;
  const returnEligibleDays = isReturnable ? Math.max(1, product.returnEligibleDays || 7) : 0;

  return {
    isWarrantyApplicable,
    warrantyTimeFrame,
    warrantyProvidedBy,
    warrantyProviderName,
    warrantyClaimType,
    serviceCenterAddress,
    serviceCenterContact,
    isReturnable,
    returnEligibleDays,
    openBoxDeliveryEnabled,
  };
}

export function validateWarrantyPolicy(policy: WarrantyPolicyState): string | null {
  if (policy.isWarrantyApplicable) {
    if (!policy.warrantyTimeFrame.trim()) {
      return 'Warranty Time Frame is mandatory when warranty is applicable (e.g., 6 Months, 1 Year, 2 Years).';
    }
    if (!policy.warrantyProvidedBy) {
      return 'Warranty Provided By is mandatory when warranty is applicable.';
    }
    if (!policy.warrantyClaimType) {
      return 'Warranty Claim Type (Home Service or Visit to Service Center) is mandatory.';
    }
    if (!policy.serviceCenterAddress.trim() && !policy.serviceCenterContact.trim()) {
      return 'Service Center Address or Contact Info is required when warranty is applicable.';
    }
  }
  return null;
}

export function buildWarrantyDescriptionBlock(
  policy: WarrantyPolicyState,
  brandName?: string
): string {
  const effectiveProvidedBy: WarrantyProvidedBy =
    policy.openBoxDeliveryEnabled && policy.isWarrantyApplicable
      ? 'brand'
      : policy.warrantyProvidedBy;

  const lines: string[] = [WARRANTY_DESCRIPTION_START];

  if (policy.isWarrantyApplicable) {
    lines.push(`• Warranty Type: Warranty Applicable (${policy.warrantyTimeFrame.trim() || '1 Year'})`);
    lines.push(
      `• Warranty Provided By: ${formatWarrantyProvidedByLabel(
        effectiveProvidedBy,
        policy.warrantyProviderName,
        brandName
      )}${policy.openBoxDeliveryEnabled ? ' (Brand Warranty Only — Open-Box Delivery)' : ''}`
    );
    lines.push(`• Warranty Claim Type: ${formatWarrantyClaimTypeLabel(policy.warrantyClaimType)}`);
    if (policy.serviceCenterAddress.trim()) {
      lines.push(`• Service Center Address: ${policy.serviceCenterAddress.trim()}`);
    }
    if (policy.serviceCenterContact.trim()) {
      lines.push(`• Service Center Contact: ${policy.serviceCenterContact.trim()}`);
    }
  } else {
    lines.push('• Warranty Type: Non-Warranty Product (No Warranty Applicable)');
  }

  if (policy.openBoxDeliveryEnabled) {
    lines.push(
      '• Return & Replacement Policy: Non-Returnable after Open-Box Delivery (Return & Replacement auto-closed upon OTP doorstep verification; warranty applicable only by Brand).'
    );
  } else if (policy.isReturnable) {
    lines.push(
      `• Return & Replacement Policy: Returnable (${policy.returnEligibleDays || 7} Days Return / Replacement Window)`
    );
  } else {
    lines.push('• Return & Replacement Policy: Non-Returnable Product');
  }

  lines.push(WARRANTY_DESCRIPTION_END);
  return lines.join('\n');
}

export function stripWarrantyBlockFromDescription(description: string): string {
  if (!description) return '';
  const startIdx = description.indexOf(WARRANTY_DESCRIPTION_START);
  const endIdx = description.indexOf(WARRANTY_DESCRIPTION_END);
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    const before = description.slice(0, startIdx).trimEnd();
    const after = description.slice(endIdx + WARRANTY_DESCRIPTION_END.length).trimStart();
    return [before, after].filter(Boolean).join('\n\n').trim();
  }
  return description.trim();
}

export function mergeWarrantyIntoDescription(
  description: string,
  policy: WarrantyPolicyState,
  brandName?: string
): string {
  const cleanBase = stripWarrantyBlockFromDescription(description);
  const block = buildWarrantyDescriptionBlock(policy, brandName);
  return cleanBase ? `${cleanBase}\n\n${block}` : block;
}

export function getOrderItemReturnBlockInfo(
  order: Order,
  product?: Partial<Product> | null
): {
  blocked: boolean;
  isOpenBoxAutoClosed: boolean;
  isNonReturnable: boolean;
  warrantyByBrandOnly: boolean;
  headline: string;
  message: string;
} {
  const isSkuOpenBox = Boolean(
    product?.openBoxDeliveryEnabled === true ||
      (product ? isProductEligibleForOpenBox(product) : false)
  );
  const isOpenBox = Boolean(
    order.isOpenBoxDelivery ||
      isSkuOpenBox ||
      (order.deliveryType !== 'store_pickup' && isOrderEligibleForOpenBox(order))
  );

  if (isOpenBox) {
    return {
      blocked: true,
      isOpenBoxAutoClosed: true,
      isNonReturnable: true,
      warrantyByBrandOnly: true,
      headline: 'Open-Box Delivery — Disabled',
      message:
        'Open-Box Delivery SKU. Return, refund, exchange, pickup, and complaints are disabled. Warranty is provided by the Brand only.',
    };
  }

  if (product && (product.isReturnable === false || product.returnEligibleDays === 0)) {
    return {
      blocked: true,
      isOpenBoxAutoClosed: false,
      isNonReturnable: true,
      warrantyByBrandOnly: false,
      headline: 'Non-Returnable Product',
      message:
        'This product is marked as Non-Returnable and is not eligible for return or replacement requests.',
    };
  }

  return {
    blocked: false,
    isOpenBoxAutoClosed: false,
    isNonReturnable: false,
    warrantyByBrandOnly: false,
    headline: 'Eligible for Return / Replacement',
    message: '',
  };
}
