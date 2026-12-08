export interface ProductBundleComponent {
  productId: string;
  sku: string;
  name: string;
  brand: string;
  qty: number;
  unitPrice: number;
  mrp: number;
  image?: string;
}

export interface SmartCategorySuggestionRule {
  id: string;
  name: string;
  sourceCategoryId: string;
  sourceSubCategoryId?: string;
  sourceKeywords: string[];
  relatedCategoryIds: string[];
  relatedKeywords: string[];
  includeOtherBrandsInSameCategory: boolean;
  pinnedProductIds: string[];
  isActive: boolean;
  createdBy: string;
  createdByRole: string;
  updatedAt: string;
}

export interface BuyTogetherComboItem {
  productId: string;
  qty: number;
}

export interface BuyTogetherComboRule {
  id: string;
  title: string;
  subtitle?: string;
  anchorProductId?: string; // If set, triggers on this specific product
  anchorCategoryId?: string; // If anchorProductId is not set, triggers on any product in this category
  anchorSubCategoryId?: string; // Optional subcategory filter (e.g., inktank_printers)
  companionItems: BuyTogetherComboItem[];
  discountPercent: number;
  targetOutletId?: string; // Optional store-specific combo
  isActive: boolean;
  createdBy: string;
  createdByRole: string;
  updatedAt: string;
}
