import {
  Product,
  SmartCategorySuggestionRule,
  BuyTogetherComboRule,
} from '../types';

export const DEFAULT_SMART_SUGGESTION_RULES: SmartCategorySuggestionRule[] = [
  {
    id: 'smart_rule_printers',
    name: 'Printer Ecosystem: Other Brands, Thermal Printers, Paper & Ink',
    sourceCategoryId: 'printers_office',
    sourceKeywords: ['printer', 'inktank', 'ink tank', 'ecotank', 'pixma', 'laser', 'thermal'],
    relatedCategoryIds: ['printers_office', 'computer_accessories', 'chargers_cables'],
    relatedKeywords: [
      'paper',
      'a4',
      'ink',
      'toner',
      'cartridge',
      'thermal',
      'printer',
      'usb',
      'cable',
    ],
    includeOtherBrandsInSameCategory: true,
    pinnedProductIds: ['prod-prt-005', 'prod-prt-006', 'prod-prt-004'],
    isActive: true,
    createdBy: 'Catalogue Manager',
    createdByRole: 'catalogue_manager',
    updatedAt: '2026-11-25T07:00:00.000Z',
  },
  {
    id: 'smart_rule_smartphones',
    name: 'Smartphones: Fast Chargers, Earbuds & Power Banks',
    sourceCategoryId: 'smartphones',
    sourceKeywords: ['5g', 'phone', 'smartphone', 'redmi', 'samsung', 'iphone', 'realme'],
    relatedCategoryIds: ['chargers_cables', 'audio', 'smartwatches'],
    relatedKeywords: ['charger', 'gan', 'cable', 'power bank', 'earbuds', 'tws', 'watch'],
    includeOtherBrandsInSameCategory: true,
    pinnedProductIds: [],
    isActive: true,
    createdBy: 'Catalogue Manager',
    createdByRole: 'catalogue_manager',
    updatedAt: '2026-11-25T07:00:00.000Z',
  },
  {
    id: 'smart_rule_computers',
    name: 'Computer Accessories: Printers, Storage & Hubs',
    sourceCategoryId: 'computer_accessories',
    sourceKeywords: ['keyboard', 'mouse', 'router', 'ssd', 'usb', 'hub', 'laptop'],
    relatedCategoryIds: ['printers_office', 'computer_accessories', 'chargers_cables'],
    relatedKeywords: ['printer', 'paper', 'ink', 'thermal', 'mouse', 'keyboard', 'ssd', 'cable'],
    includeOtherBrandsInSameCategory: true,
    pinnedProductIds: [],
    isActive: true,
    createdBy: 'Catalogue Manager',
    createdByRole: 'catalogue_manager',
    updatedAt: '2026-11-25T07:00:00.000Z',
  },
  {
    id: 'smart_rule_tvs',
    name: 'Smart TVs: Soundbars, Stabilizers & Accessories',
    sourceCategoryId: 'tvs_accessories',
    sourceKeywords: ['tv', 'qled', 'led', '4k', 'google tv'],
    relatedCategoryIds: ['audio', 'home_electronics'],
    relatedKeywords: ['soundbar', 'speaker', 'stabilizer', 'inverter', 'plug'],
    includeOtherBrandsInSameCategory: true,
    pinnedProductIds: [],
    isActive: true,
    createdBy: 'Catalogue Manager',
    createdByRole: 'catalogue_manager',
    updatedAt: '2026-11-25T07:00:00.000Z',
  },
];

export const DEFAULT_BUY_TOGETHER_COMBOS: BuyTogetherComboRule[] = [
  {
    id: 'combo_printer_paper_ink',
    title: 'Complete Print Ready Combo: Printer + A4 Paper + 4-Color Ink',
    subtitle: 'Curated by Catalogue Manager · Everything needed to start printing immediately',
    anchorCategoryId: 'printers_office',
    anchorSubCategoryId: 'inktank_printers',
    companionItems: [
      { productId: 'prod-prt-005', qty: 1 }, // JK Copier A4 Paper Ream
      { productId: 'prod-prt-006', qty: 1 }, // Universal 4-Color Ink Bottle Set
    ],
    discountPercent: 8,
    isActive: true,
    createdBy: 'Catalogue Manager',
    createdByRole: 'catalogue_manager',
    updatedAt: '2026-11-25T07:00:00.000Z',
  },
  {
    id: 'combo_thermal_billing_pack',
    title: 'Retail Billing Desk Combo: Thermal Printer + A4 Paper + Ink Backup',
    subtitle: 'Ideal for shops, GST counters & offices',
    anchorProductId: 'prod-prt-004',
    anchorCategoryId: 'printers_office',
    companionItems: [
      { productId: 'prod-prt-005', qty: 2 },
      { productId: 'prod-prt-006', qty: 1 },
    ],
    discountPercent: 6,
    isActive: true,
    createdBy: 'Catalogue Manager',
    createdByRole: 'catalogue_manager',
    updatedAt: '2026-11-25T07:00:00.000Z',
  },
];

export interface ResolvedSmartSuggestionItem {
  product: Product;
  reasonTag: string;
  group: 'other_brand' | 'companion' | 'bundle';
  score: number;
}

export interface ResolvedBuyTogetherCombo {
  rule: BuyTogetherComboRule;
  anchorProduct: Product;
  companions: Array<{ product: Product; qty: number; unitPrice: number }>;
  regularTotal: number;
  comboTotal: number;
  savingsAmount: number;
}

export interface SmartSuggestionsResult {
  otherBrandProducts: ResolvedSmartSuggestionItem[];
  companionProducts: ResolvedSmartSuggestionItem[];
  matchingBundles: Product[];
  buyTogetherCombos: ResolvedBuyTogetherCombo[];
  allSmartProducts: ResolvedSmartSuggestionItem[];
  matchedRuleNames: string[];
}

const getSearchableText = (p: Product): string =>
  `${p.name} ${p.brand} ${p.categoryId} ${p.subCategoryId || ''} ${p.subCategoryName || ''} ${p.description || ''}`.toLowerCase();

export function computeSmartProductSuggestions(
  currentProduct: Product | null,
  allProducts: Product[],
  rules: SmartCategorySuggestionRule[],
  combos: BuyTogetherComboRule[]
): SmartSuggestionsResult {
  if (!currentProduct) {
    return {
      otherBrandProducts: [],
      companionProducts: [],
      matchingBundles: [],
      buyTogetherCombos: [],
      allSmartProducts: [],
      matchedRuleNames: [],
    };
  }

  const publishedOthers = allProducts.filter(
    (p) => p.id !== currentProduct.id && p.status === 'published'
  );
  const currentText = getSearchableText(currentProduct);
  const currentBrandLower = (currentProduct.brand || '').trim().toLowerCase();

  // 1. Identify matching Smart Category Suggestion Rules
  const activeRules = rules.filter((r) => r.isActive);
  const matchedRules = activeRules.filter((rule) => {
    const catMatch = rule.sourceCategoryId === currentProduct.categoryId;
    const subMatch =
      !rule.sourceSubCategoryId || rule.sourceSubCategoryId === currentProduct.subCategoryId;
    const keywordMatch =
      rule.sourceKeywords.length > 0 &&
      rule.sourceKeywords.some((kw) => kw.trim() && currentText.includes(kw.trim().toLowerCase()));
    return (catMatch && subMatch) || keywordMatch;
  });

  // 2. Other Brand & Variant Alternatives in Same Category (e.g., HP Printer -> Epson, Canon, Thermal Printer)
  const otherBrandMap = new Map<string, ResolvedSmartSuggestionItem>();
  publishedOthers.forEach((candidate) => {
    if (candidate.isBundle) return;
    const sameCategory = candidate.categoryId === currentProduct.categoryId;
    const sameSub =
      Boolean(currentProduct.subCategoryId) &&
      candidate.subCategoryId === currentProduct.subCategoryId;
    const isDiffBrand =
      (candidate.brand || '').trim().toLowerCase() !== currentBrandLower;
    const candText = getSearchableText(candidate);

    // Exclude consumables (paper/ink) from "Other Brand Printers" when viewing a printer hardware item
    const currentIsPrinterHardware =
      currentProduct.subCategoryId === 'inktank_printers' ||
      currentProduct.subCategoryId === 'thermal_printers' ||
      (currentText.includes('printer') &&
        !currentText.includes('paper') &&
        !currentText.includes('ink bottle') &&
        !currentText.includes('cartridge'));
    const candidateIsConsumable =
      candidate.subCategoryId === 'printer_paper' ||
      candidate.subCategoryId === 'printer_ink_toner';

    if (currentIsPrinterHardware && candidateIsConsumable) {
      return;
    }

    if (sameSub && isDiffBrand) {
      otherBrandMap.set(candidate.id, {
        product: candidate,
        reasonTag: `Other Brand · ${candidate.brand}`,
        group: 'other_brand',
        score: 100,
      });
    } else if (sameCategory && isDiffBrand) {
      const isThermal = candText.includes('thermal');
      otherBrandMap.set(candidate.id, {
        product: candidate,
        reasonTag: isThermal
          ? `Thermal Alternative · ${candidate.brand}`
          : `Other Brand · ${candidate.brand}`,
        group: 'other_brand',
        score: 85,
      });
    } else if (sameSub) {
      otherBrandMap.set(candidate.id, {
        product: candidate,
        reasonTag: `Similar ${candidate.subCategoryName || 'Model'}`,
        group: 'other_brand',
        score: 70,
      });
    }
  });

  const otherBrandProducts = Array.from(otherBrandMap.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  // 3. Companion Accessories & Related Category Items (e.g., Printer -> Paper, Ink, Thermal Printer)
  const companionMap = new Map<string, ResolvedSmartSuggestionItem>();

  matchedRules.forEach((rule) => {
    // Pinned SKUs from Catalogue Manager get highest score
    rule.pinnedProductIds.forEach((pinnedId) => {
      if (pinnedId === currentProduct.id) return;
      const prod = publishedOthers.find((p) => p.id === pinnedId);
      if (!prod) return;
      companionMap.set(prod.id, {
        product: prod,
        reasonTag: prod.subCategoryName || 'Recommended Essential',
        group: 'companion',
        score: 120,
      });
    });

    // Related Categories & Keywords
    publishedOthers.forEach((candidate) => {
      if (candidate.isBundle) return;
      const candText = getSearchableText(candidate);
      const inRelatedCat = rule.relatedCategoryIds.includes(candidate.categoryId);
      const matchedKw = rule.relatedKeywords.find(
        (kw) => kw.trim() && candText.includes(kw.trim().toLowerCase())
      );

      // Avoid duplicating identical subcategory hardware unless it's a thermal/different sub variant
      const isExactSameSubAndNotSpecial =
        candidate.subCategoryId &&
        candidate.subCategoryId === currentProduct.subCategoryId &&
        !candText.includes('thermal');

      if ((inRelatedCat && matchedKw) || (matchedKw && !isExactSameSubAndNotSpecial)) {
        const existing = companionMap.get(candidate.id);
        const score = (inRelatedCat ? 60 : 35) + (matchedKw ? 35 : 0);
        if (!existing || score > existing.score) {
          companionMap.set(candidate.id, {
            product: candidate,
            reasonTag: candidate.subCategoryName
              ? `Companion · ${candidate.subCategoryName}`
              : `Pairs with ${currentProduct.brand}`,
            group: 'companion',
            score,
          });
        }
      }
    });
  });

  // Fallback companion recommendations if no rules matched
  if (companionMap.size === 0) {
    publishedOthers
      .filter(
        (p) =>
          !p.isBundle &&
          p.categoryId !== currentProduct.categoryId &&
          (p.categoryId === 'chargers_cables' ||
            p.categoryId === 'computer_accessories' ||
            p.categoryId === 'audio')
      )
      .slice(0, 6)
      .forEach((p) => {
        companionMap.set(p.id, {
          product: p,
          reasonTag: p.subCategoryName || 'Popular Add-On',
          group: 'companion',
          score: 40,
        });
      });
  }

  const companionProducts = Array.from(companionMap.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  // 4. Matching Catalogue Manager SKU Bundles / Qty Packs containing this product (or same category)
  const matchingBundles = publishedOthers
    .filter((p) => {
      if (!p.isBundle) return false;
      const containsCurrent = p.bundleItems?.some((bi) => bi.productId === currentProduct.id);
      const sameCat = p.categoryId === currentProduct.categoryId;
      return Boolean(containsCurrent || sameCat);
    })
    .slice(0, 6);

  // 5. Matching "Buy Together" Combos configured by Catalogue Manager & Staff
  const buyTogetherCombos: ResolvedBuyTogetherCombo[] = [];
  const activeCombos = combos.filter((c) => c.isActive);

  for (const rule of activeCombos) {
    const matchesExactAnchor = Boolean(rule.anchorProductId && rule.anchorProductId === currentProduct.id);
    const matchesCatAnchor =
      !rule.anchorProductId &&
      Boolean(rule.anchorCategoryId && rule.anchorCategoryId === currentProduct.categoryId) &&
      (!rule.anchorSubCategoryId || rule.anchorSubCategoryId === currentProduct.subCategoryId);
    const isOneOfCompanions = rule.companionItems.some((ci) => ci.productId === currentProduct.id);

    if (!matchesExactAnchor && !matchesCatAnchor && !isOneOfCompanions) continue;

    // Resolve items (if user is viewing a companion like Paper, also pull the primary printer anchor!)
    const resolvedCompanions: Array<{ product: Product; qty: number; unitPrice: number }> = [];

    if (isOneOfCompanions && !matchesExactAnchor && !matchesCatAnchor) {
      // Find a matching anchor product from catalogue to show alongside the other companions
      const anchorCandidate = rule.anchorProductId
        ? allProducts.find((p) => p.id === rule.anchorProductId && p.status === 'published')
        : allProducts.find(
            (p) =>
              p.id !== currentProduct.id &&
              p.status === 'published' &&
              !p.isBundle &&
              p.categoryId === rule.anchorCategoryId &&
              (!rule.anchorSubCategoryId || p.subCategoryId === rule.anchorSubCategoryId)
          );
      if (anchorCandidate) {
        resolvedCompanions.push({
          product: anchorCandidate,
          qty: 1,
          unitPrice: anchorCandidate.dealPrice || anchorCandidate.regularPrice,
        });
      }
    }

    for (const ci of rule.companionItems) {
      if (ci.productId === currentProduct.id) continue;
      const compProd = allProducts.find(
        (p) => p.id === ci.productId && p.status === 'published'
      );
      if (compProd && !resolvedCompanions.some((x) => x.product.id === compProd.id)) {
        resolvedCompanions.push({
          product: compProd,
          qty: Math.max(1, Number(ci.qty) || 1),
          unitPrice: compProd.dealPrice || compProd.regularPrice,
        });
      }
    }

    if (resolvedCompanions.length === 0) continue;

    const anchorPrice = currentProduct.dealPrice || currentProduct.regularPrice;
    const regularTotal =
      anchorPrice + resolvedCompanions.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
    const discountPct = Math.max(0, Math.min(50, Number(rule.discountPercent) || 0));
    const savingsAmount = Math.round((regularTotal * discountPct) / 100);
    const comboTotal = Math.max(1, regularTotal - savingsAmount);

    buyTogetherCombos.push({
      rule,
      anchorProduct: currentProduct,
      companions: resolvedCompanions,
      regularTotal,
      comboTotal,
      savingsAmount,
    });
  }

  // Combine deduplicated smart products for "All Smart Suggestions"
  const seenAll = new Set<string>();
  const allSmartProducts: ResolvedSmartSuggestionItem[] = [];

  for (const item of [...companionProducts, ...otherBrandProducts]) {
    if (!seenAll.has(item.product.id)) {
      seenAll.add(item.product.id);
      allSmartProducts.push(item);
    }
  }
  for (const b of matchingBundles) {
    if (!seenAll.has(b.id)) {
      seenAll.add(b.id);
      allSmartProducts.push({
        product: b,
        reasonTag: b.bundleType === 'qty_pack' ? 'Value Qty Pack' : 'Combo Bundle SKU',
        group: 'bundle',
        score: 95,
      });
    }
  }

  return {
    otherBrandProducts,
    companionProducts,
    matchingBundles,
    buyTogetherCombos,
    allSmartProducts,
    matchedRuleNames: matchedRules.map((r) => r.name),
  };
}
