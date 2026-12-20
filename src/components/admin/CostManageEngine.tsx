import React, { useState, useMemo, useEffect } from 'react';
import {
  Calculator,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  Store,
  Search,
  Filter,
  Flame,
  Percent,
  RefreshCw,
  Save,
  Sliders,
  ArrowUpRight,
  ArrowDownRight,
  Package,
  Download,
  Sparkles,
  Check,
  Info,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { Product } from '../../types';
import { formatINR } from '../../utils/currency';
import { isPromotionalPageCurrentlyActive } from '../../utils/promotionalEngine';

interface CostManageEngineProps {
  lockedOutletId?: string;
}

interface SkuRowEditState {
  purchasePrice: number;
  landedPrice: number;
  sellingPrice: number;
  activeSalePrice: string; // empty string if no sale price override
  minDiscountPct: number;
  maxDiscountPct: number;
  minSafeMarginPct: number;
}

export const CostManageEngine: React.FC<CostManageEngineProps> = ({ lockedOutletId }) => {
  const {
    products,
    categories,
    outlets,
    activeOutletId,
    currentUser,
    mahaSaleParticipations,
    mahaSaleSlots,
    promotionalPages,
    campaigns,
    storePromotionRequests,
    storeDiscountGuardrails,
    storeCatalogueCostOverrides,
    updateStoreDiscountGuardrail,
    updateSkuCostAndGuardrail,
    autoClampStoreCatalogueToSafeMargin,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  // Determine selected store scope: locked to store if Store Manager, otherwise follows activeOutletId or local selector
  const [selectedOutletId, setSelectedOutletId] = useState<string>(() => {
    if (lockedOutletId) return lockedOutletId;
    if (activeOutletId && activeOutletId !== 'ALL') return activeOutletId;
    return outlets[0]?.id || 'ALL';
  });

  useEffect(() => {
    if (lockedOutletId) {
      setSelectedOutletId(lockedOutletId);
    } else if (activeOutletId && activeOutletId !== 'ALL') {
      setSelectedOutletId(activeOutletId);
    }
  }, [lockedOutletId, activeOutletId]);

  const activeStoreGuardrail = useMemo(() => {
    return (
      storeDiscountGuardrails[selectedOutletId] ||
      storeDiscountGuardrails.ALL || {
        outletId: selectedOutletId,
        minDiscountPct: 5,
        maxDiscountPct: 28,
        minSafeMarginPct: 10,
        defaultLandedOverheadPct: 6,
        updatedAt: new Date().toISOString(),
      }
    );
  }, [storeDiscountGuardrails, selectedOutletId]);

  // Store-level guardrail form state
  const [guardrailForm, setGuardrailForm] = useState({
    minDiscountPct: activeStoreGuardrail.minDiscountPct,
    maxDiscountPct: activeStoreGuardrail.maxDiscountPct,
    minSafeMarginPct: activeStoreGuardrail.minSafeMarginPct,
    defaultLandedOverheadPct: activeStoreGuardrail.defaultLandedOverheadPct,
  });

  useEffect(() => {
    setGuardrailForm({
      minDiscountPct: activeStoreGuardrail.minDiscountPct,
      maxDiscountPct: activeStoreGuardrail.maxDiscountPct,
      minSafeMarginPct: activeStoreGuardrail.minSafeMarginPct,
      defaultLandedOverheadPct: activeStoreGuardrail.defaultLandedOverheadPct,
    });
  }, [activeStoreGuardrail]);

  // Filters & search
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'profit' | 'loss' | 'active_sale' | 'breach'
  >('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'warning';
    message: string;
  } | null>(null);

  // Per-row inline edits keyed by `${selectedOutletId}__${productId}`
  const [rowEdits, setRowEdits] = useState<Record<string, SkuRowEditState>>({});

  const showToast = (type: 'success' | 'warning', message: string) => {
    setFeedbackBanner({ type, message });
    setTimeout(() => {
      setFeedbackBanner((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  const selectedOutletObj = useMemo(
    () => outlets.find((o) => o.id === selectedOutletId) || null,
    [outlets, selectedOutletId]
  );

  // Helper to resolve active sale campaigns for a product in the selected store
  const resolveActiveSaleInfo = (
    product: Product,
    regularSellingPrice: number,
    overrideSalePrice?: number
  ): {
    hasActiveSale: boolean;
    salePrice: number | null;
    saleName: string | null;
    saleBadgeType: 'mahasale' | 'promo' | 'festive' | 'deal' | null;
  } => {
    // 1. Check explicit store/SKU override sale price first
    if (overrideSalePrice !== undefined && overrideSalePrice > 0 && overrideSalePrice < regularSellingPrice) {
      // Check if it's also linked to a live campaign name for context
    }

    // 2. Check Live MahaSale Participation for this product & store
    const liveMahaParticipation = mahaSaleParticipations.find(
      (mp) =>
        mp.productId === product.id &&
        mp.status === 'store_accepted_live' &&
        (selectedOutletId === 'ALL' || !mp.storeId || mp.storeId === selectedOutletId)
    );

    if (liveMahaParticipation) {
      const slot = mahaSaleSlots.find((s) => s.id === liveMahaParticipation.slotId);
      const computedSalePrice =
        overrideSalePrice && overrideSalePrice > 0
          ? overrideSalePrice
          : liveMahaParticipation.finalDealPrice ||
            liveMahaParticipation.proposedDealPrice ||
            Math.round(
              regularSellingPrice *
                (1 -
                  (liveMahaParticipation.finalDiscountPct ||
                    liveMahaParticipation.requestedDiscountPct) /
                    100)
            );
      return {
        hasActiveSale: true,
        salePrice: computedSalePrice,
        saleName: slot ? `MahaSale: ${slot.title}` : 'MahaSale Flash Deal',
        saleBadgeType: 'mahasale',
      };
    }

    if (product.isMahaSaleActive) {
      const pct = product.mahaSaleDiscountPct || 15;
      const computedSalePrice =
        overrideSalePrice && overrideSalePrice > 0
          ? overrideSalePrice
          : product.mahaSaleDiscountType === 'fixed_value' && product.mahaSaleDiscountValue
          ? Math.max(1, regularSellingPrice - product.mahaSaleDiscountValue)
          : Math.round(regularSellingPrice * (1 - pct / 100));
      return {
        hasActiveSale: true,
        salePrice: computedSalePrice,
        saleName: `MahaSale Live (-${pct}%)`,
        saleBadgeType: 'mahasale',
      };
    }

    // 3. Check Store Promotion Requests (Approved Live)
    const liveStorePromo = storePromotionRequests.find(
      (req) =>
        req.productId === product.id &&
        req.status === 'approved_live' &&
        (selectedOutletId === 'ALL' || !req.storeId || req.storeId === selectedOutletId)
    );
    if (liveStorePromo) {
      return {
        hasActiveSale: true,
        salePrice:
          overrideSalePrice && overrideSalePrice > 0 ? overrideSalePrice : liveStorePromo.salePrice,
        saleName: liveStorePromo.campaignHeadline || 'Store Promo Live',
        saleBadgeType: 'promo',
      };
    }

    // 4. Check Active Promotional Pages
    const matchingPromoPage = promotionalPages.find((page) => {
      if (!isPromotionalPageCurrentlyActive(page)) return false;
      if (
        page.filterRule?.outletId &&
        selectedOutletId !== 'ALL' &&
        page.filterRule.outletId !== selectedOutletId
      ) {
        return false;
      }
      if (page.selectedProductIds.includes(product.id)) return true;
      if (page.productSelectionMode !== 'manual' && page.filterRule) {
        if (
          page.filterRule.categoryIds &&
          page.filterRule.categoryIds.length > 0 &&
          !page.filterRule.categoryIds.includes(product.categoryId)
        ) {
          return false;
        }
        if (
          page.filterRule.brands &&
          page.filterRule.brands.length > 0 &&
          !page.filterRule.brands.includes(product.brand)
        ) {
          return false;
        }
        return true;
      }
      return false;
    });

    if (matchingPromoPage) {
      const promoDisc = matchingPromoPage.customDiscountPercentage || 10;
      const computedSalePrice =
        overrideSalePrice && overrideSalePrice > 0
          ? overrideSalePrice
          : product.dealPrice && product.dealPrice < regularSellingPrice
          ? product.dealPrice
          : Math.round(regularSellingPrice * (1 - promoDisc / 100));
      return {
        hasActiveSale: true,
        salePrice: computedSalePrice,
        saleName: `Promo: ${matchingPromoPage.title}`,
        saleBadgeType: 'promo',
      };
    }

    // 5. Check Active Festive Campaigns
    const activeFestive = campaigns.find((c) => c.isActive && (c.discountPercentage ?? 0) > 0);
    if (activeFestive && product.isFestiveDeal) {
      const festivePct = activeFestive.discountPercentage ?? 10;
      const computedSalePrice =
        overrideSalePrice && overrideSalePrice > 0
          ? overrideSalePrice
          : product.dealPrice && product.dealPrice < regularSellingPrice
          ? product.dealPrice
          : Math.round(regularSellingPrice * (1 - festivePct / 100));
      return {
        hasActiveSale: true,
        salePrice: computedSalePrice,
        saleName: `Festive: ${activeFestive.name}`,
        saleBadgeType: 'festive',
      };
    }

    // 6. Check Product Deal Price or Override Sale Price
    if (overrideSalePrice !== undefined && overrideSalePrice > 0 && overrideSalePrice < regularSellingPrice) {
      return {
        hasActiveSale: true,
        salePrice: overrideSalePrice,
        saleName: 'Store Deal Price',
        saleBadgeType: 'deal',
      };
    }

    if (product.dealPrice && product.dealPrice > 0 && product.dealPrice < regularSellingPrice) {
      return {
        hasActiveSale: true,
        salePrice: product.dealPrice,
        saleName: 'Catalogue Deal Price',
        saleBadgeType: 'deal',
      };
    }

    return {
      hasActiveSale: false,
      salePrice: overrideSalePrice && overrideSalePrice > 0 ? overrideSalePrice : null,
      saleName: null,
      saleBadgeType: null,
    };
  };

  // Build analyzed catalogue rows for the selected store
  const analyzedCatalogue = useMemo(() => {
    return products.map((product) => {
      const rowKey = `${selectedOutletId}__${product.id}`;
      const savedOverride = storeCatalogueCostOverrides[rowKey];
      const storeListing =
        selectedOutletId !== 'ALL'
          ? product.sellerListings?.find((sl) => sl.outletId === selectedOutletId)
          : undefined;

      // Base values before unsaved inline edits
      const basePurchasePrice =
        savedOverride?.purchasePrice ?? storeListing?.purchaseCost ?? product.purchaseCost;
      const defaultLanded = Math.round(
        basePurchasePrice * (1 + activeStoreGuardrail.defaultLandedOverheadPct / 100)
      );
      const baseLandedPrice =
        savedOverride?.landedPrice ??
        storeListing?.landedCost ??
        product.landedCost ??
        defaultLanded;
      const baseSellingPrice =
        savedOverride?.sellingPrice ?? storeListing?.sellingPrice ?? product.regularPrice;
      const baseSalePriceOverride =
        savedOverride?.activeSalePrice ?? storeListing?.salePrice;
      const baseMinDiscountPct =
        savedOverride?.minDiscountPct ??
        storeListing?.minDiscountPct ??
        product.minDiscountPct ??
        activeStoreGuardrail.minDiscountPct;
      const baseMaxDiscountPct =
        savedOverride?.maxDiscountPct ??
        storeListing?.maxDiscountPct ??
        product.maxDiscountPct ??
        activeStoreGuardrail.maxDiscountPct;
      const baseMinSafeMarginPct =
        savedOverride?.minSafeMarginPct ??
        storeListing?.minSafeMarginPct ??
        product.minSafeMarginPct ??
        activeStoreGuardrail.minSafeMarginPct;

      // Check if user has unsaved inline edits for this row
      const draft = rowEdits[rowKey];
      const purchasePrice = draft ? draft.purchasePrice : basePurchasePrice;
      const landedPrice = draft ? draft.landedPrice : baseLandedPrice;
      const sellingPrice = draft ? draft.sellingPrice : baseSellingPrice;
      const minDiscountPct = draft ? draft.minDiscountPct : baseMinDiscountPct;
      const maxDiscountPct = draft ? draft.maxDiscountPct : baseMaxDiscountPct;
      const minSafeMarginPct = draft ? draft.minSafeMarginPct : baseMinSafeMarginPct;

      const draftSalePriceNum =
        draft !== undefined
          ? draft.activeSalePrice.trim() !== '' && Number(draft.activeSalePrice) > 0
            ? Number(draft.activeSalePrice)
            : undefined
          : baseSalePriceOverride;

      const saleInfo = resolveActiveSaleInfo(product, sellingPrice, draftSalePriceNum);
      const activeSalePrice = saleInfo.salePrice;
      const hasActiveSale = saleInfo.hasActiveSale && activeSalePrice !== null;

      // Effective price used for active profit/loss verdict
      const effectivePrice = hasActiveSale && activeSalePrice ? activeSalePrice : sellingPrice;

      // Landed Overhead
      const landedOverheadAmt = landedPrice - purchasePrice;
      const landedOverheadPct =
        purchasePrice > 0 ? Number(((landedOverheadAmt / purchasePrice) * 100).toFixed(1)) : 0;

      // Strip Output GST from Tax-Inclusive Retail Prices before comparing against Landed Cost
      // (Prevents 18%-28% GST liability from inflating unit margin on P&L!)
      const gstFactor = product.isTaxInclusive !== false ? 1 + (product.gstRate || 18) / 100 : 1;
      const regularExGst = Math.round((sellingPrice / gstFactor) * 100) / 100;
      const saleExGst =
        activeSalePrice !== null ? Math.round((activeSalePrice / gstFactor) * 100) / 100 : null;
      const effectiveExGst = Math.round((effectivePrice / gstFactor) * 100) / 100;

      // Regular Selling P&L vs Landed Price (Ex-GST Net Basis)
      const regularProfitAmt = Math.round(regularExGst - landedPrice);
      const regularMarginPct =
        regularExGst > 0 ? Number(((regularProfitAmt / regularExGst) * 100).toFixed(1)) : 0;
      const regularDiscountOffMrpPct =
        product.mrp > 0
          ? Number(Math.max(0, ((product.mrp - sellingPrice) / product.mrp) * 100).toFixed(1))
          : 0;

      // Active Sale P&L vs Landed Price (Ex-GST Net Basis)
      const saleProfitAmt =
        saleExGst !== null ? Math.round(saleExGst - landedPrice) : null;
      const saleMarginPct =
        saleExGst && saleExGst > 0 && saleProfitAmt !== null
          ? Number(((saleProfitAmt / saleExGst) * 100).toFixed(1))
          : null;
      const saleDiscountOffMrpPct =
        activeSalePrice && product.mrp > 0
          ? Number(Math.max(0, ((product.mrp - activeSalePrice) / product.mrp) * 100).toFixed(1))
          : null;

      // Effective P&L (Ex-GST Net Basis)
      const effectiveProfitAmt = Math.round(effectiveExGst - landedPrice);
      const effectiveMarginPct =
        effectiveExGst > 0 ? Number(((effectiveProfitAmt / effectiveExGst) * 100).toFixed(1)) : 0;
      const effectiveDiscountPct =
        product.mrp > 0
          ? Number(Math.max(0, ((product.mrp - effectivePrice) / product.mrp) * 100).toFixed(1))
          : 0;

      // Safe Tax-Inclusive Floor Price & Max Allowed Discount before Loss/Margin Breach
      const minTaxInclusiveBreakEven = Math.ceil(landedPrice * gstFactor) + 1;
      const marginFloorPrice = Math.ceil(
        (landedPrice / Math.max(0.15, 1 - minSafeMarginPct / 100)) * gstFactor
      );
      const maxDiscountFloorPrice = Math.ceil(product.mrp * (1 - maxDiscountPct / 100));
      const minDiscountCeilingPrice = Math.floor(product.mrp * (1 - minDiscountPct / 100));
      const safeFloorPrice = Math.min(
        product.mrp,
        Math.max(minTaxInclusiveBreakEven, marginFloorPrice, maxDiscountFloorPrice)
      );
      const maxSafeDiscountOffMrpPct =
        product.mrp > 0
          ? Number(Math.max(0, ((product.mrp - safeFloorPrice) / product.mrp) * 100).toFixed(1))
          : 0;

      // Status classification
      const isRegularLoss = regularProfitAmt < 0;
      const isSaleLoss = hasActiveSale && saleProfitAmt !== null && saleProfitAmt < 0;
      const isLoss = isRegularLoss || isSaleLoss || effectiveProfitAmt < 0;

      const exceedsMaxDiscount = effectiveDiscountPct > maxDiscountPct + 0.1;
      const belowMinDiscount = effectiveDiscountPct < minDiscountPct - 0.1;
      const belowSafeMargin = !isLoss && effectiveMarginPct < minSafeMarginPct;
      const isBreach = !isLoss && (exceedsMaxDiscount || belowMinDiscount || belowSafeMargin);

      const verdict: 'SAFE_PROFIT' | 'LOSS' | 'BREACH' = isLoss
        ? 'LOSS'
        : isBreach
        ? 'BREACH'
        : 'SAFE_PROFIT';

      const isDirty = draft !== undefined;

      return {
        product,
        rowKey,
        purchasePrice,
        landedPrice,
        landedOverheadAmt,
        landedOverheadPct,
        sellingPrice,
        activeSalePrice,
        hasActiveSale,
        saleName: saleInfo.saleName,
        saleBadgeType: saleInfo.saleBadgeType,
        effectivePrice,
        regularProfitAmt,
        regularMarginPct,
        regularDiscountOffMrpPct,
        saleProfitAmt,
        saleMarginPct,
        saleDiscountOffMrpPct,
        effectiveProfitAmt,
        effectiveMarginPct,
        effectiveDiscountPct,
        minDiscountPct,
        maxDiscountPct,
        minSafeMarginPct,
        safeFloorPrice,
        minDiscountCeilingPrice,
        maxSafeDiscountOffMrpPct,
        isRegularLoss,
        isSaleLoss,
        isLoss,
        exceedsMaxDiscount,
        belowMinDiscount,
        belowSafeMargin,
        isBreach,
        verdict,
        isDirty,
      };
    });
  }, [
    products,
    selectedOutletId,
    storeCatalogueCostOverrides,
    activeStoreGuardrail,
    rowEdits,
    mahaSaleParticipations,
    mahaSaleSlots,
    storePromotionRequests,
    promotionalPages,
    campaigns,
  ]);

  // Summary KPIs
  const summaryStats = useMemo(() => {
    const totalSkus = analyzedCatalogue.length;
    const safeProfitSkus = analyzedCatalogue.filter((r) => r.verdict === 'SAFE_PROFIT');
    const lossSkus = analyzedCatalogue.filter((r) => r.verdict === 'LOSS');
    const breachSkus = analyzedCatalogue.filter((r) => r.verdict === 'BREACH');
    const activeSaleSkus = analyzedCatalogue.filter((r) => r.hasActiveSale);
    const activeSaleLossSkus = activeSaleSkus.filter((r) => r.isSaleLoss);

    const totalUnitProfitPool = safeProfitSkus.reduce((acc, r) => acc + r.effectiveProfitAmt, 0);
    const totalUnitLossExposure = lossSkus.reduce(
      (acc, r) => acc + Math.abs(Math.min(0, r.effectiveProfitAmt)),
      0
    );
    const avgEffectiveMargin =
      totalSkus > 0
        ? Number(
            (
              analyzedCatalogue.reduce((acc, r) => acc + r.effectiveMarginPct, 0) / totalSkus
            ).toFixed(1)
          )
        : 0;

    return {
      totalSkus,
      safeProfitCount: safeProfitSkus.length,
      lossCount: lossSkus.length,
      breachCount: breachSkus.length,
      activeSaleCount: activeSaleSkus.length,
      activeSaleLossCount: activeSaleLossSkus.length,
      totalUnitProfitPool,
      totalUnitLossExposure,
      avgEffectiveMargin,
    };
  }, [analyzedCatalogue]);

  // Filtered rows
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return analyzedCatalogue.filter((row) => {
      if (statusFilter === 'profit' && row.verdict !== 'SAFE_PROFIT') return false;
      if (statusFilter === 'loss' && row.verdict !== 'LOSS') return false;
      if (statusFilter === 'active_sale' && !row.hasActiveSale) return false;
      if (statusFilter === 'breach' && row.verdict !== 'BREACH') return false;

      if (categoryFilter !== 'all' && row.product.categoryId !== categoryFilter) return false;

      if (q) {
        const matchName = row.product.name.toLowerCase().includes(q);
        const matchSku = row.product.sku.toLowerCase().includes(q);
        const matchBrand = row.product.brand.toLowerCase().includes(q);
        const matchSale = row.saleName?.toLowerCase().includes(q) || false;
        if (!matchName && !matchSku && !matchBrand && !matchSale) return false;
      }

      return true;
    });
  }, [analyzedCatalogue, statusFilter, categoryFilter, searchQuery]);

  // Handlers for editing a row
  const handleRowFieldChange = (
    row: (typeof analyzedCatalogue)[number],
    field: keyof SkuRowEditState,
    value: string | number
  ) => {
    setRowEdits((prev) => {
      const current: SkuRowEditState = prev[row.rowKey] || {
        purchasePrice: row.purchasePrice,
        landedPrice: row.landedPrice,
        sellingPrice: row.sellingPrice,
        activeSalePrice: row.activeSalePrice !== null ? String(row.activeSalePrice) : '',
        minDiscountPct: row.minDiscountPct,
        maxDiscountPct: row.maxDiscountPct,
        minSafeMarginPct: row.minSafeMarginPct,
      };

      const next: SkuRowEditState = {
        ...current,
        [field]: value,
      };

      // If Purchase Price increases above Landed Price, keep Landed Price >= Purchase Price
      if (field === 'purchasePrice') {
        const numPurchase = Number(value) || 0;
        if (next.landedPrice < numPurchase) {
          next.landedPrice = Math.round(
            numPurchase * (1 + activeStoreGuardrail.defaultLandedOverheadPct / 100)
          );
        }
      }

      return {
        ...prev,
        [row.rowKey]: next,
      };
    });
  };

  const handleSaveRow = (row: (typeof analyzedCatalogue)[number]) => {
    void confirmAction({
      action: `update SKU cost and pricing guardrails for "${row.product.name}"`,
      module: 'pricing_cost_engine',
      targetId: row.product.id,
      onConfirm: () => {
        const res = updateSkuCostAndGuardrail({
          outletId: selectedOutletId,
          productId: row.product.id,
          purchasePrice: row.purchasePrice,
          landedPrice: row.landedPrice,
          sellingPrice: row.sellingPrice,
          activeSalePrice: row.activeSalePrice !== null ? row.activeSalePrice : undefined,
          minDiscountPct: row.minDiscountPct,
          maxDiscountPct: row.maxDiscountPct,
          minSafeMarginPct: row.minSafeMarginPct,
          updatedBy: currentUser?.name || 'Admin',
        });

        setRowEdits((prev) => {
          const copy = { ...prev };
          delete copy[row.rowKey];
          return copy;
        });

        showToast(res.success ? 'success' : 'warning', res.message);
        return res;
      },
    });
  };

  const handleClampSingleRow = (row: (typeof analyzedCatalogue)[number]) => {
    const safeSelling = Math.max(row.sellingPrice, row.safeFloorPrice);
    const clampedSelling = Math.min(
      row.product.mrp,
      Math.min(safeSelling, Math.max(row.safeFloorPrice, row.minDiscountCeilingPrice))
    );
    const clampedSale =
      row.activeSalePrice !== null
        ? Math.min(clampedSelling, Math.max(row.activeSalePrice, row.safeFloorPrice))
        : undefined;

    void confirmAction({
      action: `auto-clamp "${row.product.name}" selling price to safe floor (${formatINR(row.safeFloorPrice)})`,
      module: 'pricing_cost_engine',
      targetId: row.product.id,
      onConfirm: () => {
        const res = updateSkuCostAndGuardrail({
          outletId: selectedOutletId,
          productId: row.product.id,
          purchasePrice: row.purchasePrice,
          landedPrice: row.landedPrice,
          sellingPrice: clampedSelling,
          activeSalePrice: clampedSale,
          minDiscountPct: row.minDiscountPct,
          maxDiscountPct: row.maxDiscountPct,
          minSafeMarginPct: row.minSafeMarginPct,
          updatedBy: currentUser?.name || 'Safe Margin Engine',
        });

        setRowEdits((prev) => {
          const copy = { ...prev };
          delete copy[row.rowKey];
          return copy;
        });

        showToast(
          'success',
          `Clamped "${row.product.name}" to Safe Floor (${formatINR(row.safeFloorPrice)}) — Profit & Margin protected.`
        );
        return res;
      },
    });
  };

  const handleExportCsv = () => {
    const headers = [
      'Store Scope',
      'SKU',
      'Product Name',
      'Category',
      'MRP (INR)',
      'Purchase Price (INR)',
      'Landed Price (INR)',
      'Landed Overhead (INR)',
      'Regular Selling Price (INR)',
      'Regular Discount %',
      'Regular Profit/Loss (INR)',
      'Regular Margin %',
      'Active Sale Campaign',
      'Active Sale Price (INR)',
      'Sale Discount %',
      'Sale Profit/Loss (INR)',
      'Sale Margin %',
      'Store Min Discount %',
      'Store Max Discount %',
      'Min Safe Margin %',
      'Safe Floor Price (INR)',
      'Net Verdict',
    ];

    const storeLabel =
      selectedOutletId === 'ALL'
        ? 'Master Catalogue (All Stores)'
        : selectedOutletObj?.name || selectedOutletId;

    const csvRows = [
      headers.join(','),
      ...filteredRows.map((r) =>
        [
          `"${storeLabel}"`,
          `"${r.product.sku}"`,
          `"${r.product.name.replace(/"/g, '""')}"`,
          `"${r.product.categoryId}"`,
          r.product.mrp,
          r.purchasePrice,
          r.landedPrice,
          r.landedOverheadAmt,
          r.sellingPrice,
          r.regularDiscountOffMrpPct,
          r.regularProfitAmt,
          r.regularMarginPct,
          `"${r.saleName || 'None'}"`,
          r.activeSalePrice ?? '',
          r.saleDiscountOffMrpPct ?? '',
          r.saleProfitAmt ?? '',
          r.saleMarginPct ?? '',
          r.minDiscountPct,
          r.maxDiscountPct,
          r.minSafeMarginPct,
          r.safeFloorPrice,
          `"${r.verdict}"`,
        ].join(',')
      ),
    ];

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Cost_Margin_Report_${selectedOutletId}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Top Header & Store Scope Selector */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Calculator className="w-4 h-4 text-emerald-400" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              Cost &amp; Margin Controls
            </h2>
          </div>

          {/* Store Selector / Locked Store Badge */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {lockedOutletId ? (
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
                <Store className="w-4 h-4 text-emerald-400 shrink-0" />
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 block leading-none">
                    Store Scope (Isolated)
                  </span>
                  <span>{selectedOutletObj?.name || lockedOutletId}</span>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
                <Store className="w-4 h-4 text-indigo-600 shrink-0" />
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block leading-none mb-0.5">
                    Inspect Store Catalogue
                  </label>
                  <select
                    value={selectedOutletId}
                    onChange={(e) => setSelectedOutletId(e.target.value)}
                    className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none cursor-pointer pr-2"
                  >
                    <option value="ALL">Master Catalogue (All Stores Default)</option>
                    {outlets.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({o.code || o.id} · {o.ownershipModel})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export P&amp;L CSV</span>
            </button>
          </div>
        </div>

        {/* Feedback Toast Banner */}
        {feedbackBanner && (
          <div
            className={`mt-4 px-4 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
              feedbackBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedbackBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <span>{feedbackBanner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="text-[11px] underline opacity-75 hover:opacity-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* Store-Wise Discount & Safe Margin Guardrail Policy Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0 mt-0.5">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>
                  Store-Wise Safe Discount &amp; Margin Guardrails —{' '}
                  <span className="text-indigo-700">
                    {selectedOutletId === 'ALL'
                      ? 'Master Catalogue'
                      : selectedOutletObj?.name || selectedOutletId}
                  </span>
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Set the minimum and maximum allowed discount % off MRP and minimum safe margin % above Landed Price for this store.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void confirmAction({
                  action: `save store discount guardrails (${guardrailForm.minDiscountPct}%–${guardrailForm.maxDiscountPct}%, safe margin ${guardrailForm.minSafeMarginPct}%)`,
                  module: 'pricing_cost_engine',
                  targetId: selectedOutletId,
                  onConfirm: () => {
                    const res = updateStoreDiscountGuardrail(selectedOutletId, guardrailForm, false);
                    showToast('success', res.message);
                    return res;
                  },
                });
              }}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Store Guardrail</span>
            </button>

            <button
              type="button"
              onClick={() => {
                void confirmAction({
                  action: `apply min/max discount guardrails to all store SKUs`,
                  module: 'pricing_cost_engine',
                  targetId: selectedOutletId,
                  onConfirm: () => {
                    const res = updateStoreDiscountGuardrail(selectedOutletId, guardrailForm, true);
                    setRowEdits({});
                    showToast('success', res.message);
                    return res;
                  },
                });
              }}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply Min/Max % to All Store SKUs</span>
            </button>

            <button
              type="button"
              onClick={() => {
                void confirmAction({
                  action: `auto-clamp ${summaryStats.lossCount + summaryStats.breachCount} store SKUs to safe margin floors`,
                  module: 'pricing_cost_engine',
                  targetId: selectedOutletId,
                  onConfirm: () => {
                    const res = autoClampStoreCatalogueToSafeMargin(selectedOutletId);
                    setRowEdits({});
                    showToast(res.clampedCount > 0 ? 'success' : 'warning', res.message);
                    return res;
                  },
                });
              }}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                Auto-Protect Safe Margin ({summaryStats.lossCount + summaryStats.breachCount} SKU
                {summaryStats.lossCount + summaryStats.breachCount === 1 ? '' : 's'})
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <label className="text-[11px] font-bold text-slate-700 flex items-center justify-between mb-1">
              <span>Minimum Discount (% off MRP)</span>
              <span className="font-mono text-indigo-700">{guardrailForm.minDiscountPct}%</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={75}
                step={0.5}
                value={guardrailForm.minDiscountPct}
                onChange={(e) =>
                  setGuardrailForm((prev) => ({
                    ...prev,
                    minDiscountPct: Number(e.target.value),
                  }))
                }
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 tabular-nums"
              />
              <span className="text-xs font-mono font-bold text-slate-500">%</span>
            </div>
            <span className="text-[10px] text-slate-500 mt-1 block">
              Ensures competitive store pricing below MRP
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <label className="text-[11px] font-bold text-slate-700 flex items-center justify-between mb-1">
              <span>Maximum Safe Discount (% off MRP)</span>
              <span className="font-mono text-rose-700">{guardrailForm.maxDiscountPct}%</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={guardrailForm.minDiscountPct}
                max={90}
                step={0.5}
                value={guardrailForm.maxDiscountPct}
                onChange={(e) =>
                  setGuardrailForm((prev) => ({
                    ...prev,
                    maxDiscountPct: Number(e.target.value),
                  }))
                }
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 tabular-nums"
              />
              <span className="text-xs font-mono font-bold text-slate-500">%</span>
            </div>
            <span className="text-[10px] text-slate-500 mt-1 block">
              Hard cap on regular &amp; campaign discounts
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <label className="text-[11px] font-bold text-slate-700 flex items-center justify-between mb-1">
              <span>Min Safe Profit Margin (% over Landed)</span>
              <span className="font-mono text-emerald-700">{guardrailForm.minSafeMarginPct}%</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={60}
                step={0.5}
                value={guardrailForm.minSafeMarginPct}
                onChange={(e) =>
                  setGuardrailForm((prev) => ({
                    ...prev,
                    minSafeMarginPct: Number(e.target.value),
                  }))
                }
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 tabular-nums"
              />
              <span className="text-xs font-mono font-bold text-slate-500">%</span>
            </div>
            <span className="text-[10px] text-slate-500 mt-1 block">
              Protects net margin above Landed Cost
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <label className="text-[11px] font-bold text-slate-700 flex items-center justify-between mb-1">
              <span>Default Landed Overhead (% on Purchase)</span>
              <span className="font-mono text-slate-700">
                +{guardrailForm.defaultLandedOverheadPct}%
              </span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={40}
                step={0.5}
                value={guardrailForm.defaultLandedOverheadPct}
                onChange={(e) =>
                  setGuardrailForm((prev) => ({
                    ...prev,
                    defaultLandedOverheadPct: Number(e.target.value),
                  }))
                }
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 tabular-nums"
              />
              <span className="text-xs font-mono font-bold text-slate-500">%</span>
            </div>
            <span className="text-[10px] text-slate-500 mt-1 block">
              Inward freight, packaging &amp; handling overhead
            </span>
          </div>
        </div>
      </div>

      {/* 4-Card KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Total Catalogue SKUs */}
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`text-left p-4 rounded-xl bg-white border transition-all cursor-pointer ${
            statusFilter === 'all'
              ? 'border-slate-900 ring-2 ring-slate-900/10'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Store Catalogue Audited</span>
            <Package className="w-4 h-4 text-slate-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {summaryStats.totalSkus}
            </span>
            <span className="text-xs font-semibold text-slate-500">SKUs</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600">
            <span>Active in Sale: {summaryStats.activeSaleCount} SKUs</span>
            <span className="font-mono font-bold text-indigo-700">
              Avg {summaryStats.avgEffectiveMargin}% Margin
            </span>
          </div>
        </button>

        {/* Card 2: Safe Profit SKUs */}
        <button
          type="button"
          onClick={() => setStatusFilter('profit')}
          className={`text-left p-4 rounded-xl bg-white border transition-all cursor-pointer ${
            statusFilter === 'profit'
              ? 'border-emerald-600 ring-2 ring-emerald-500/15'
              : 'border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-700">
              Profitable Catalogue (Safe)
            </span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
              {summaryStats.safeProfitCount}
            </span>
            <span className="text-xs font-semibold text-emerald-600">
              SKUs ({summaryStats.totalSkus > 0 ? Math.round((summaryStats.safeProfitCount / summaryStats.totalSkus) * 100) : 0}%)
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600">
            <span>Unit Profit Sum:</span>
            <span className="font-mono font-bold text-emerald-700 tabular-nums">
              +{formatINR(summaryStats.totalUnitProfitPool)} / unit
            </span>
          </div>
        </button>

        {/* Card 3: Discount / Margin Breach SKUs */}
        <button
          type="button"
          onClick={() => setStatusFilter('breach')}
          className={`text-left p-4 rounded-xl bg-white border transition-all cursor-pointer ${
            statusFilter === 'breach'
              ? 'border-amber-600 ring-2 ring-amber-500/15'
              : 'border-slate-200 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-700">
              Discount / Margin Guardrail Breach
            </span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-amber-700 font-mono tabular-nums">
              {summaryStats.breachCount}
            </span>
            <span className="text-xs font-semibold text-amber-600">SKUs at Risk</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600">
            <span>Band: {activeStoreGuardrail.minDiscountPct}%–{activeStoreGuardrail.maxDiscountPct}% Disc</span>
            <span className="font-mono font-bold text-amber-700">
              &lt; {activeStoreGuardrail.minSafeMarginPct}% Margin
            </span>
          </div>
        </button>

        {/* Card 4: Loss-Making SKUs */}
        <button
          type="button"
          onClick={() => setStatusFilter('loss')}
          className={`text-left p-4 rounded-xl bg-white border transition-all cursor-pointer ${
            statusFilter === 'loss'
              ? 'border-rose-600 ring-2 ring-rose-500/15'
              : 'border-slate-200 hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-700">
              Loss-Making Catalogue (Below Landed)
            </span>
            <TrendingDown className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-rose-700 font-mono tabular-nums">
              {summaryStats.lossCount}
            </span>
            <span className="text-xs font-semibold text-rose-600">
              SKUs ({summaryStats.activeSaleLossCount} in Active Sale)
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600">
            <span>Unit Loss Exposure:</span>
            <span className="font-mono font-bold text-rose-700 tabular-nums">
              -{formatINR(summaryStats.totalUnitLossExposure)} / unit
            </span>
          </div>
        </button>
      </div>

      {/* Filter & Search Toolbar + Main Cost Matrix Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Status Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: `All Catalogue (${summaryStats.totalSkus})` },
              { id: 'profit', label: `Safe Profit (${summaryStats.safeProfitCount})` },
              { id: 'loss', label: `Loss Making (${summaryStats.lossCount})` },
              { id: 'active_sale', label: `Active Sale (${summaryStats.activeSaleCount})` },
              { id: 'breach', label: `Discount / Margin Breach (${summaryStats.breachCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id as typeof statusFilter)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Category & Search Inputs */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative min-w-[230px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search SKU, catalogue name, sale..."
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:border-slate-400 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* High-Density Financial Cost & Margin Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider">
                <th className="py-3 px-3 min-w-[230px]">Catalogue SKU &amp; Active Sale</th>
                <th className="py-3 px-2.5 text-right font-mono">MRP</th>
                <th className="py-3 px-2.5 text-right font-mono min-w-[115px]">
                  Purchase Price (₹)
                </th>
                <th className="py-3 px-2.5 text-right font-mono min-w-[125px]">
                  Landed Price (₹)
                </th>
                <th className="py-3 px-2.5 text-right font-mono min-w-[150px]">
                  Selling Price &amp; Reg P&amp;L
                </th>
                <th className="py-3 px-2.5 text-right font-mono min-w-[160px]">
                  Active Sale Price &amp; Sale P&amp;L
                </th>
                <th className="py-3 px-2.5 text-center min-w-[165px]">
                  Store Min / Max Discount %
                </th>
                <th className="py-3 px-2.5 text-right min-w-[145px]">
                  Net Profit / Loss Verdict
                </th>
                <th className="py-3 px-3 text-right min-w-[130px]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500">
                    <Calculator className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-bold text-slate-700 text-sm">
                      No catalogue SKUs match the current filter
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Try switching the status tab or clearing your search query.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const rowBg =
                    row.verdict === 'LOSS'
                      ? 'bg-rose-50/40 hover:bg-rose-50/70'
                      : row.verdict === 'BREACH'
                      ? 'bg-amber-50/30 hover:bg-amber-50/60'
                      : 'hover:bg-slate-50/80';

                  return (
                    <tr key={row.rowKey} className={`${rowBg} transition-colors align-top`}>
                      {/* 1. Catalogue SKU & Active Sale */}
                      <td className="py-3 px-3">
                        <div className="flex items-start gap-2.5">
                          <img
                            src={row.product.images[0]}
                            alt={row.product.name}
                            className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                          />
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900 block leading-snug line-clamp-2">
                              {row.product.name}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                {row.product.sku}
                              </span>
                              <span className="text-[10px] text-slate-500 capitalize">
                                {row.product.brand} · {row.product.categoryId.replace(/_/g, ' ')}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400">
                                GST {row.product.gstRate}%
                              </span>
                            </div>

                            {/* Active Sale Campaign Tag */}
                            {row.hasActiveSale && row.saleName && (
                              <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                <Flame className="w-3 h-3 text-rose-600 shrink-0" />
                                <span>{row.saleName}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 2. MRP */}
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                        <span className="font-bold text-slate-700">
                          {formatINR(row.product.mrp)}
                        </span>
                        <span className="block text-[10px] text-slate-400 mt-0.5">Max Retail</span>
                      </td>

                      {/* 3. Purchase Price */}
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                        <div className="inline-flex items-center justify-end">
                          <span className="text-slate-400 mr-1 text-[11px]">₹</span>
                          <input
                            type="number"
                            min={0}
                            value={row.purchasePrice}
                            onChange={(e) =>
                              handleRowFieldChange(row, 'purchasePrice', Number(e.target.value))
                            }
                            className="w-20 px-2 py-1 text-right bg-white border border-slate-300 rounded-lg font-mono font-bold text-slate-900 text-xs tabular-nums focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                        <span className="block text-[10px] text-slate-400 mt-1">
                          Base Procurement
                        </span>
                      </td>

                      {/* 4. Landed Price */}
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                        <div className="inline-flex items-center justify-end">
                          <span className="text-slate-400 mr-1 text-[11px]">₹</span>
                          <input
                            type="number"
                            min={row.purchasePrice}
                            value={row.landedPrice}
                            onChange={(e) =>
                              handleRowFieldChange(row, 'landedPrice', Number(e.target.value))
                            }
                            className="w-20 px-2 py-1 text-right bg-white border border-slate-300 rounded-lg font-mono font-bold text-slate-900 text-xs tabular-nums focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                        <span className="block text-[10px] text-slate-500 mt-1">
                          +{formatINR(row.landedOverheadAmt)} ({row.landedOverheadPct}% overhead)
                        </span>
                      </td>

                      {/* 5. Regular Selling Price & Regular P&L */}
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                        <div className="inline-flex items-center justify-end">
                          <span className="text-slate-400 mr-1 text-[11px]">₹</span>
                          <input
                            type="number"
                            min={1}
                            value={row.sellingPrice}
                            onChange={(e) =>
                              handleRowFieldChange(row, 'sellingPrice', Number(e.target.value))
                            }
                            className={`w-20 px-2 py-1 text-right bg-white border rounded-lg font-mono font-bold text-xs tabular-nums focus:outline-none ${
                              row.isRegularLoss
                                ? 'border-rose-400 text-rose-700 bg-rose-50/50'
                                : 'border-slate-300 text-slate-900 focus:border-indigo-500'
                            }`}
                          />
                        </div>
                        <div className="mt-1 flex items-center justify-end gap-1 text-[10px]">
                          <span className="text-slate-500">
                            -{row.regularDiscountOffMrpPct}% MRP
                          </span>
                          <span>·</span>
                          <span
                            className={`font-bold ${
                              row.regularProfitAmt >= 0 ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {row.regularProfitAmt >= 0 ? '+' : ''}
                            {formatINR(row.regularProfitAmt)} ({row.regularMarginPct}%)
                          </span>
                        </div>
                      </td>

                      {/* 6. Active Sale Price & Sale P&L */}
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                        <div className="inline-flex items-center justify-end">
                          <span className="text-slate-400 mr-1 text-[11px]">₹</span>
                          <input
                            type="number"
                            min={0}
                            placeholder="No Sale"
                            value={
                              rowEdits[row.rowKey] !== undefined
                                ? rowEdits[row.rowKey].activeSalePrice
                                : row.activeSalePrice !== null
                                ? String(row.activeSalePrice)
                                : ''
                            }
                            onChange={(e) =>
                              handleRowFieldChange(row, 'activeSalePrice', e.target.value)
                            }
                            className={`w-20 px-2 py-1 text-right bg-white border rounded-lg font-mono font-bold text-xs tabular-nums focus:outline-none ${
                              row.isSaleLoss
                                ? 'border-rose-400 text-rose-700 bg-rose-50'
                                : row.hasActiveSale
                                ? 'border-indigo-300 text-indigo-900 bg-indigo-50/30'
                                : 'border-slate-200 text-slate-500'
                            }`}
                          />
                        </div>
                        {row.activeSalePrice !== null && row.saleProfitAmt !== null ? (
                          <div className="mt-1 flex items-center justify-end gap-1 text-[10px]">
                            <span className="text-slate-500">
                              -{row.saleDiscountOffMrpPct}% MRP
                            </span>
                            <span>·</span>
                            <span
                              className={`font-bold ${
                                row.saleProfitAmt >= 0 ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {row.saleProfitAmt >= 0 ? '+' : ''}
                              {formatINR(row.saleProfitAmt)} ({row.saleMarginPct}%)
                            </span>
                          </div>
                        ) : (
                          <span className="block text-[10px] text-slate-400 mt-1">
                            No active sale price
                          </span>
                        )}
                      </td>

                      {/* 7. Store Min / Max Discount Guardrail & Safe Floor */}
                      <td className="py-3 px-2.5 text-center">
                        <div className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <div className="text-left">
                            <span className="text-[9px] text-slate-400 block leading-none mb-0.5">
                              Min %
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={80}
                              step={0.5}
                              value={row.minDiscountPct}
                              onChange={(e) =>
                                handleRowFieldChange(
                                  row,
                                  'minDiscountPct',
                                  Number(e.target.value)
                                )
                              }
                              className="w-14 px-1.5 py-1 text-center bg-white border border-slate-300 rounded font-mono font-bold text-xs text-slate-800 tabular-nums"
                            />
                          </div>
                          <span className="text-slate-400 font-bold mt-3">–</span>
                          <div className="text-left">
                            <span className="text-[9px] text-slate-400 block leading-none mb-0.5">
                              Max %
                            </span>
                            <input
                              type="number"
                              min={row.minDiscountPct}
                              max={90}
                              step={0.5}
                              value={row.maxDiscountPct}
                              onChange={(e) =>
                                handleRowFieldChange(
                                  row,
                                  'maxDiscountPct',
                                  Number(e.target.value)
                                )
                              }
                              className="w-14 px-1.5 py-1 text-center bg-white border border-slate-300 rounded font-mono font-bold text-xs text-slate-800 tabular-nums"
                            />
                          </div>
                        </div>

                        <div className="mt-1 text-[10px] font-mono text-slate-600 tabular-nums">
                          Safe Floor:{' '}
                          <strong className="text-slate-900">
                            {formatINR(row.safeFloorPrice)}
                          </strong>{' '}
                          (≤{row.maxSafeDiscountOffMrpPct}%)
                        </div>
                      </td>

                      {/* 8. Net Profit / Loss Verdict */}
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                        {row.verdict === 'LOSS' ? (
                          <div className="inline-flex flex-col items-end">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                              <ArrowDownRight className="w-3 h-3 text-rose-600" />
                              <span>
                                {row.isSaleLoss ? 'SALE LOSS' : 'CATALOGUE LOSS'}
                              </span>
                            </span>
                            <span className="text-xs font-bold text-rose-700 mt-1">
                              {formatINR(row.effectiveProfitAmt)} / unit ({row.effectiveMarginPct}%)
                            </span>
                            <span className="text-[10px] text-rose-600">
                              Below Landed by {formatINR(Math.abs(row.effectiveProfitAmt))}
                            </span>
                          </div>
                        ) : row.verdict === 'BREACH' ? (
                          <div className="inline-flex flex-col items-end">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                              <span>
                                {row.exceedsMaxDiscount
                                  ? `DISC > ${row.maxDiscountPct}% MAX`
                                  : row.belowMinDiscount
                                  ? `DISC < ${row.minDiscountPct}% MIN`
                                  : `LOW MARGIN (<${row.minSafeMarginPct}%)`}
                              </span>
                            </span>
                            <span className="text-xs font-bold text-amber-800 mt-1">
                              +{formatINR(row.effectiveProfitAmt)} / unit ({row.effectiveMarginPct}%)
                            </span>
                            <span className="text-[10px] text-amber-700">
                              Curr Disc: {row.effectiveDiscountPct}% off MRP
                            </span>
                          </div>
                        ) : (
                          <div className="inline-flex flex-col items-end">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <ArrowUpRight className="w-3 h-3 text-emerald-600" />
                              <span>SAFE PROFIT</span>
                            </span>
                            <span className="text-xs font-bold text-emerald-700 mt-1">
                              +{formatINR(row.effectiveProfitAmt)} / unit (+{row.effectiveMarginPct}%)
                            </span>
                            <span className="text-[10px] text-slate-500">
                              Disc {row.effectiveDiscountPct}% within [{row.minDiscountPct}%–{row.maxDiscountPct}%]
                            </span>
                          </div>
                        )}
                      </td>

                      {/* 9. Actions */}
                      <td className="py-3 px-3 text-right">
                        <div className="flex flex-col items-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSaveRow(row)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                              row.isDirty
                                ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-xs'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                          >
                            <Save className="w-3 h-3" />
                            <span>{row.isDirty ? 'Save Changes' : 'Update SKU'}</span>
                          </button>

                          {(row.verdict === 'LOSS' || row.verdict === 'BREACH') && (
                            <button
                              type="button"
                              onClick={() => handleClampSingleRow(row)}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer shadow-xs"
                              title={`Set price to Safe Floor ${formatINR(row.safeFloorPrice)}`}
                            >
                              <ShieldCheck className="w-3 h-3" />
                              <span>Fix to {formatINR(row.safeFloorPrice)}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
