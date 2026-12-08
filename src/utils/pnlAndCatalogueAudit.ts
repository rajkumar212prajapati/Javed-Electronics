import { CategoryItem, Order, Product, StoreChargeSettings } from '../types';
import { Outlet } from '../types/multiOutlet';
import { WarehouseBin } from '../types/wms';
import { FbaInboundRequest } from '../types/supplyChain';
import { resolveCommissionPercent } from './settlementCalculator';

// ============================================================================
// P&L (FINANCIAL CONTROLLER) & CATALOGUE QUALITY AUDIT ENGINE
// Standards:
//   - Ind AS 115 / GST-Exclusive Net Revenue Recognition (Tax is a liability, not profit)
//   - Ind AS 2 Inventory & DEQ Valuation (Lower of Cost or NRV — never MRP)
//   - CGST Act Section 8(b) Mixed Supply (Highest GST rate among bundle components)
//   - Catalogue Data Integrity (Unique SKU/EAN, Pricing Ladder, HSN accuracy, Bundle Stock)
// ============================================================================

export const ESTIMATED_PG_MDR_PCT = 2.0; // ~2% Payment Gateway MDR on prepaid online orders
export const DEFAULT_LANDED_OVERHEAD_PCT = 6.0;

export interface TrueUnitEconomics {
  grossSellingPrice: number;
  gstRate: number;
  gstComponent: number;
  netRealizableExGst: number;
  purchaseCost: number;
  landedCost: number;
  pgMdrCost: number;
  netContributionProfit: number;
  netContributionMarginPct: number;
  naiveGstInclusiveProfit: number;
  gstProfitOverstatement: number;
  safeTaxInclusiveFloorPrice: number;
}

export function computeTrueUnitEconomics(params: {
  sellingPrice: number;
  purchaseCost: number;
  landedCost?: number;
  gstRate?: number;
  isTaxInclusive?: boolean;
  minSafeMarginPct?: number;
}): TrueUnitEconomics {
  const grossSellingPrice = Math.max(0, Number(params.sellingPrice) || 0);
  const gstRate = Math.max(0, Number(params.gstRate ?? 18));
  const isTaxInclusive = params.isTaxInclusive !== false;
  const netRealizableExGst = isTaxInclusive
    ? Math.round((grossSellingPrice / (1 + gstRate / 100)) * 100) / 100
    : grossSellingPrice;
  const gstComponent = isTaxInclusive
    ? Math.round((grossSellingPrice - netRealizableExGst) * 100) / 100
    : Math.round((grossSellingPrice * (gstRate / 100)) * 100) / 100;

  const purchaseCost = Math.max(0, Number(params.purchaseCost) || 0);
  const landedCost =
    params.landedCost && params.landedCost > 0
      ? params.landedCost
      : Math.round(purchaseCost * (1 + DEFAULT_LANDED_OVERHEAD_PCT / 100));

  const pgMdrCost = Math.round((grossSellingPrice * (ESTIMATED_PG_MDR_PCT / 100)) * 100) / 100;
  const netContributionProfit = Math.round((netRealizableExGst - landedCost - pgMdrCost) * 100) / 100;
  const netContributionMarginPct =
    netRealizableExGst > 0
      ? Number(((netContributionProfit / netRealizableExGst) * 100).toFixed(1))
      : 0;

  const naiveGstInclusiveProfit = Math.round((grossSellingPrice - landedCost) * 100) / 100;
  const gstProfitOverstatement = Math.round((naiveGstInclusiveProfit - netContributionProfit) * 100) / 100;

  const targetMargin = Math.min(60, Math.max(2, params.minSafeMarginPct ?? 10));
  const minExGstPrice = landedCost / Math.max(0.2, 1 - (targetMargin + ESTIMATED_PG_MDR_PCT) / 100);
  const safeTaxInclusiveFloorPrice = Math.ceil(
    isTaxInclusive ? minExGstPrice * (1 + gstRate / 100) : minExGstPrice
  );

  return {
    grossSellingPrice,
    gstRate,
    gstComponent,
    netRealizableExGst,
    purchaseCost,
    landedCost,
    pgMdrCost,
    netContributionProfit,
    netContributionMarginPct,
    naiveGstInclusiveProfit,
    gstProfitOverstatement,
    safeTaxInclusiveFloorPrice,
  };
}

export interface PnlStoreBreakdownRow {
  outletId: string;
  outletName: string;
  ownershipModel: string;
  ordersCount: number;
  rtoCount: number;
  refundedCount: number;
  grossGmv: number;
  netRevenueExGst: number;
  cogs: number;
  opexAndRto: number;
  trueNetProfit: number;
  netMarginPct: number;
}

export interface TruePnlStatement {
  totalOrders: number;
  activeValidOrders: number;
  cancelledOrders: number;
  rtoOrders: number;
  refundedOrders: number;
  grossGmv: number;
  cancelledAndRefundedDeduction: number;
  outputGstLiability: number;
  netRevenueExGst: number;
  cocoNetRevenueExGst: number;
  marketplaceCommissionExGst: number;
  totalCogs: number;
  grossProfit: number;
  grossMarginPct: number;
  pgMdrExpense: number;
  logisticsAndDeliverySubsidy: number;
  rtoReverseLogisticsLoss: number;
  deqWriteOffAtCost: number;
  deqInflatedAtMrpVariance: number;
  totalOperatingExpenses: number;
  trueNetProfit: number;
  trueNetMarginPct: number;
  naiveOverstatedProfit: number;
  profitOverstatementVariance: number;
  storeBreakdown: PnlStoreBreakdownRow[];
}

export function computeTruePnlStatement(params: {
  orders: Order[];
  products: Product[];
  outlets: Outlet[];
  wmsBins: WarehouseBin[];
  fbaInboundRequests: FbaInboundRequest[];
  storeChargeSettings: StoreChargeSettings;
}): TruePnlStatement {
  const productById = new Map<string, Product>();
  params.products.forEach((p) => productById.set(p.id, p));

  const outletById = new Map<string, Outlet>();
  params.outlets.forEach((o) => outletById.set(o.id, o));

  let activeValidOrders = 0;
  let cancelledOrders = 0;
  let rtoOrders = 0;
  let refundedOrders = 0;

  let grossGmv = 0;
  let cancelledAndRefundedDeduction = 0;
  let outputGstLiability = 0;
  let cocoNetRevenueExGst = 0;
  let marketplaceCommissionExGst = 0;
  let totalCogs = 0;
  let pgMdrExpense = 0;
  let logisticsAndDeliverySubsidy = 0;
  let rtoReverseLogisticsLoss = 0;
  let naiveOverstatedProfit = 0;

  const storeAgg = new Map<string, PnlStoreBreakdownRow>();
  params.outlets.forEach((o) => {
    storeAgg.set(o.id, {
      outletId: o.id,
      outletName: o.name,
      ownershipModel: o.ownershipModel || 'COCO',
      ordersCount: 0,
      rtoCount: 0,
      refundedCount: 0,
      grossGmv: 0,
      netRevenueExGst: 0,
      cogs: 0,
      opexAndRto: 0,
      trueNetProfit: 0,
      netMarginPct: 0,
    });
  });

  const getStoreRow = (outletId: string, fallbackName?: string) => {
    let row = storeAgg.get(outletId);
    if (!row) {
      const o = outletById.get(outletId);
      row = {
        outletId,
        outletName: o?.name || fallbackName || outletId,
        ownershipModel: o?.ownershipModel || 'COCO',
        ordersCount: 0,
        rtoCount: 0,
        refundedCount: 0,
        grossGmv: 0,
        netRevenueExGst: 0,
        cogs: 0,
        opexAndRto: 0,
        trueNetProfit: 0,
        netMarginPct: 0,
      };
      storeAgg.set(outletId, row);
    }
    return row;
  };

  for (const order of params.orders) {
    const outletId = order.outletId || order.dispatchDetails?.outletId || params.outlets[0]?.id || 'out_hazratganj';
    const outlet = outletById.get(outletId);
    const isCoco = (outlet?.ownershipModel || 'COCO').toUpperCase() === 'COCO';
    const storeRow = getStoreRow(outletId, order.outletName);
    storeRow.ordersCount += 1;

    const orderGross = order.originalTotal || order.finalTotal || order.subtotal || 0;
    grossGmv += orderGross;
    storeRow.grossGmv += orderGross;

    const isCancelled = order.orderStatus === 'cancelled';
    const isRto =
      order.orderStatus === 'delivery_failed' ||
      order.orderStatus === 'returned' ||
      Boolean(order.rtoRequest);
    const isFullRefund = order.orderStatus === 'refunded';

    if (isCancelled) {
      cancelledOrders += 1;
      cancelledAndRefundedDeduction += orderGross;
      continue;
    }

    if (isRto) {
      rtoOrders += 1;
      storeRow.rtoCount += 1;
      cancelledAndRefundedDeduction += orderGross;
      const rtoBase = params.storeChargeSettings.rtoChargePerOrder || 65;
      const reverseLoss = Math.round(rtoBase * 1.35 + (order.deliveryFee || 40));
      rtoReverseLogisticsLoss += reverseLoss;
      storeRow.opexAndRto += reverseLoss;
      storeRow.trueNetProfit -= reverseLoss;
      continue;
    }

    const refundedAmt = isFullRefund
      ? order.finalTotal || orderGross
      : Math.min(order.finalTotal || orderGross, order.refundedAmount || 0);

    if (isFullRefund) {
      refundedOrders += 1;
      storeRow.refundedCount += 1;
      cancelledAndRefundedDeduction += refundedAmt;
      continue;
    }

    activeValidOrders += 1;
    if (refundedAmt > 0) {
      cancelledAndRefundedDeduction += refundedAmt;
    }

    const effectiveGross = Math.max(0, (order.finalTotal || order.subtotal || 0) - refundedAmt);
    const orderGst =
      order.taxAmount && order.taxAmount > 0
        ? Math.min(effectiveGross, order.taxAmount * (effectiveGross / Math.max(1, order.finalTotal || effectiveGross)))
        : Math.round((effectiveGross - effectiveGross / 1.18) * 100) / 100;

    outputGstLiability += orderGst;
    const orderNetExGst = Math.max(0, effectiveGross - orderGst);

    // Compute COGS strictly on ACTIVE (non-cancelled) quantities
    let orderCogs = 0;
    let activeItemsSaleSum = 0;
    for (const item of order.items) {
      const activeQty = item.activeQuantity !== undefined ? item.activeQuantity : item.quantity;
      if (activeQty <= 0) continue;
      const prod = productById.get(item.productId);
      const unitSale = item.unitPrice || prod?.dealPrice || prod?.regularPrice || 0;
      const unitCost = item.purchaseCost || prod?.purchaseCost || Math.round(unitSale * 0.72);
      orderCogs += unitCost * activeQty;
      activeItemsSaleSum += unitSale * activeQty;
    }

    // Payment Gateway MDR (~2% on prepaid non-COD orders)
    const isPrepaid = order.paymentMethod !== 'cod' && order.paymentMethod !== 'cash';
    const orderPgMdr = isPrepaid ? Math.round((effectiveGross * ESTIMATED_PG_MDR_PCT) / 100) : 0;
    pgMdrExpense += orderPgMdr;

    // Delivery logistics subsidy when free shipping is given on home delivery
    const orderLogisticsSubsidy =
      order.deliveryType !== 'store_pickup' && (order.deliveryFee || 0) === 0 ? 45 : 0;
    logisticsAndDeliverySubsidy += orderLogisticsSubsidy;

    // Naive P&L (what the old dashboard computed: GST-inclusive Revenue - COGS)
    naiveOverstatedProfit += effectiveGross - orderCogs;

    if (isCoco) {
      cocoNetRevenueExGst += orderNetExGst;
      totalCogs += orderCogs;
      const orderNetProfit = orderNetExGst - orderCogs - orderPgMdr - orderLogisticsSubsidy;
      storeRow.netRevenueExGst += orderNetExGst;
      storeRow.cogs += orderCogs;
      storeRow.opexAndRto += orderPgMdr + orderLogisticsSubsidy;
      storeRow.trueNetProfit += orderNetProfit;
    } else {
      // Non-COCO Marketplace / Franchise: Company revenue is Commission + Platform + Handling (Ex-GST), NOT 100% GMV
      const commPct = resolveCommissionPercent(params.storeChargeSettings, undefined, outlet?.commissionRate);
      const grossComm = Math.round((activeItemsSaleSum * commPct) / 100);
      const flatFees =
        Math.max(0, params.storeChargeSettings.handlingChargePerOrder || 0) +
        Math.max(0, params.storeChargeSettings.platformChargePerOrder || 0) +
        Math.round((activeItemsSaleSum * Math.max(0, params.storeChargeSettings.platformChargePercent || 0)) / 100);
      const totalFeesInclGst = grossComm + flatFees;
      const feesExGst = Math.round((totalFeesInclGst / 1.18) * 100) / 100;
      marketplaceCommissionExGst += feesExGst;
      const orderNetProfit = feesExGst - orderPgMdr;
      storeRow.netRevenueExGst += feesExGst;
      storeRow.opexAndRto += orderPgMdr;
      storeRow.trueNetProfit += orderNetProfit;
    }
  }

  // DEQ / Damaged Stock Valuation: Ind AS 2 requires valuation at COST, never MRP
  let deqWriteOffAtCost = 0;
  let deqAtMrp = 0;
  for (const bin of params.wmsBins) {
    const isDeqBin =
      bin.aisleCode?.toUpperCase() === 'DEQ' ||
      bin.binCode?.toUpperCase().includes('DEQ') ||
      bin.binCode?.toUpperCase().includes('BAD-BIN');
    if (!isDeqBin) continue;
    for (const item of bin.items) {
      const prod = productById.get(item.productId);
      const unitCost = prod?.purchaseCost || Math.round((prod?.regularPrice || item.mrp || 0) * 0.72);
      const unitMrp = item.mrp || prod?.mrp || unitCost;
      deqWriteOffAtCost += item.quantity * unitCost;
      deqAtMrp += item.quantity * unitMrp;
    }
  }
  for (const req of params.fbaInboundRequests) {
    for (const item of req.items) {
      const deqQty = item.rejectedDeqQty || 0;
      if (deqQty <= 0) continue;
      const prod = productById.get(item.productId);
      const unitCost = prod?.purchaseCost || Math.round((prod?.regularPrice || 0) * 0.72);
      const unitMrp = prod?.mrp || unitCost;
      deqWriteOffAtCost += deqQty * unitCost;
      deqAtMrp += deqQty * unitMrp;
    }
  }

  const netRevenueExGst = Math.round(cocoNetRevenueExGst + marketplaceCommissionExGst);
  const grossProfit = Math.round(netRevenueExGst - totalCogs);
  const grossMarginPct =
    netRevenueExGst > 0 ? Number(((grossProfit / netRevenueExGst) * 100).toFixed(1)) : 0;

  const totalOperatingExpenses = Math.round(
    pgMdrExpense + logisticsAndDeliverySubsidy + rtoReverseLogisticsLoss + deqWriteOffAtCost
  );
  const trueNetProfit = Math.round(grossProfit - totalOperatingExpenses);
  const trueNetMarginPct =
    netRevenueExGst > 0 ? Number(((trueNetProfit / netRevenueExGst) * 100).toFixed(1)) : 0;

  const storeBreakdown = Array.from(storeAgg.values())
    .map((r) => ({
      ...r,
      grossGmv: Math.round(r.grossGmv),
      netRevenueExGst: Math.round(r.netRevenueExGst),
      cogs: Math.round(r.cogs),
      opexAndRto: Math.round(r.opexAndRto),
      trueNetProfit: Math.round(r.trueNetProfit),
      netMarginPct:
        r.netRevenueExGst > 0
          ? Number(((r.trueNetProfit / r.netRevenueExGst) * 100).toFixed(1))
          : 0,
    }))
    .sort((a, b) => b.grossGmv - a.grossGmv);

  return {
    totalOrders: params.orders.length,
    activeValidOrders,
    cancelledOrders,
    rtoOrders,
    refundedOrders,
    grossGmv: Math.round(grossGmv),
    cancelledAndRefundedDeduction: Math.round(cancelledAndRefundedDeduction),
    outputGstLiability: Math.round(outputGstLiability),
    netRevenueExGst,
    cocoNetRevenueExGst: Math.round(cocoNetRevenueExGst),
    marketplaceCommissionExGst: Math.round(marketplaceCommissionExGst),
    totalCogs: Math.round(totalCogs),
    grossProfit,
    grossMarginPct,
    pgMdrExpense: Math.round(pgMdrExpense),
    logisticsAndDeliverySubsidy: Math.round(logisticsAndDeliverySubsidy),
    rtoReverseLogisticsLoss: Math.round(rtoReverseLogisticsLoss),
    deqWriteOffAtCost: Math.round(deqWriteOffAtCost),
    deqInflatedAtMrpVariance: Math.max(0, Math.round(deqAtMrp - deqWriteOffAtCost)),
    totalOperatingExpenses,
    trueNetProfit,
    trueNetMarginPct,
    naiveOverstatedProfit: Math.round(naiveOverstatedProfit),
    profitOverstatementVariance: Math.round(naiveOverstatedProfit - trueNetProfit),
    storeBreakdown,
  };
}

// ============================================================================
// CATALOGUE QUALITY, SKU, HSN & BUNDLE AUDIT ENGINE
// ============================================================================

export type CatalogueIssueType =
  | 'negative_real_margin'
  | 'pricing_ladder_violation'
  | 'duplicate_sku'
  | 'duplicate_barcode'
  | 'missing_or_wrong_hsn'
  | 'mixed_supply_gst_mismatch'
  | 'phantom_bundle_stock'
  | 'content_incomplete'
  | 'orphaned_category';

export interface CatalogueAuditIssue {
  productId: string;
  sku: string;
  productName: string;
  brand: string;
  categoryId: string;
  isBundle: boolean;
  type: CatalogueIssueType;
  severity: 'critical' | 'warning';
  message: string;
  recommendation: string;
  autoFixable: boolean;
}

export interface CatalogueAuditReport {
  totalSkus: number;
  publishedSkus: number;
  bundleSkus: number;
  healthScore: number; // 0 - 100
  criticalCount: number;
  warningCount: number;
  lossMakingSkusCount: number;
  duplicateSkuCount: number;
  missingOrWrongHsnCount: number;
  mixedSupplyGstIssueCount: number;
  phantomBundleStockCount: number;
  incompleteContentCount: number;
  issues: CatalogueAuditIssue[];
}

export function suggestCorrectHsnForProduct(product: Product): { hsnCode: string; gstRate: number } {
  const text = `${product.name} ${product.subCategoryName || ''} ${product.categoryId}`.toLowerCase();
  if (text.includes('paper') || text.includes('a4') || text.includes('copier')) {
    return { hsnCode: '4802', gstRate: 12 };
  }
  if (text.includes('ink') || text.includes('toner') || text.includes('cartridge')) {
    return { hsnCode: '3215', gstRate: 18 };
  }
  if (text.includes('printer') || text.includes('thermal') || text.includes('scanner')) {
    return { hsnCode: '8443', gstRate: 18 };
  }
  if (text.includes('tv') || text.includes('television') || text.includes('monitor') || text.includes('led display')) {
    return { hsnCode: '8528', gstRate: product.gstRate === 28 ? 28 : 18 };
  }
  if (text.includes('air conditioner') || text.includes('split ac') || text.includes('window ac')) {
    return { hsnCode: '8415', gstRate: 28 };
  }
  if (text.includes('washing machine')) {
    return { hsnCode: '8450', gstRate: 18 };
  }
  if (text.includes('refrigerator') || text.includes('fridge')) {
    return { hsnCode: '8418', gstRate: 18 };
  }
  if (text.includes('earbud') || text.includes('headphone') || text.includes('speaker') || text.includes('audio') || text.includes('soundbar') || product.categoryId === 'audio') {
    return { hsnCode: '8518', gstRate: 18 };
  }
  if (text.includes('charger') || text.includes('adapter') || text.includes('power bank') || text.includes('cable') || product.categoryId === 'chargers_cables') {
    return { hsnCode: '8504', gstRate: 18 };
  }
  if (text.includes('watch') || text.includes('band') || product.categoryId === 'smartwatches') {
    return { hsnCode: '9102', gstRate: 18 };
  }
  if (text.includes('laptop') || text.includes('keyboard') || text.includes('mouse') || text.includes('ssd') || product.categoryId === 'computer_accessories') {
    return { hsnCode: '8471', gstRate: 18 };
  }
  if (text.includes('kettle') || text.includes('iron') || text.includes('heater') || text.includes('mixer') || product.categoryId === 'small_appliances') {
    return { hsnCode: '8516', gstRate: 18 };
  }
  return { hsnCode: '8517', gstRate: product.gstRate || 18 };
}

export function computeBundleMaxBuildableStock(
  bundle: Product,
  productById: Map<string, Product>
): number | null {
  if (!bundle.isBundle || !bundle.bundleItems || bundle.bundleItems.length === 0) return null;
  let minBuildable = Infinity;
  for (const comp of bundle.bundleItems) {
    const src = productById.get(comp.productId);
    if (!src) return 0;
    const avail = Math.max(0, (src.stock?.onHand || 0) - (src.stock?.reserved || 0));
    const reqQty = Math.max(1, comp.qty || 1);
    minBuildable = Math.min(minBuildable, Math.floor(avail / reqQty));
  }
  return Number.isFinite(minBuildable) ? minBuildable : 0;
}

export function computeBundleRequiredMaxGstRate(
  bundle: Product,
  productById: Map<string, Product>
): number | null {
  if (!bundle.isBundle || !bundle.bundleItems || bundle.bundleItems.length === 0) return null;
  let maxRate = 0;
  for (const comp of bundle.bundleItems) {
    const src = productById.get(comp.productId);
    const rate = src?.gstRate ?? 18;
    if (rate > maxRate) maxRate = rate;
  }
  return maxRate > 0 ? maxRate : 18;
}

export function runFullCatalogueAudit(params: {
  products: Product[];
  categories: CategoryItem[];
}): CatalogueAuditReport {
  const issues: CatalogueAuditIssue[] = [];
  const productById = new Map<string, Product>();
  params.products.forEach((p) => productById.set(p.id, p));

  const validCategoryIds = new Set(params.categories.map((c) => c.id));
  const skuCounts = new Map<string, number>();
  const barcodeCounts = new Map<string, number>();

  for (const p of params.products) {
    const normSku = (p.sku || '').trim().toUpperCase();
    if (normSku) skuCounts.set(normSku, (skuCounts.get(normSku) || 0) + 1);
    const normBar = (p.barcode || '').trim();
    if (normBar) barcodeCounts.set(normBar, (barcodeCounts.get(normBar) || 0) + 1);
  }

  const pushIssue = (
    p: Product,
    type: CatalogueIssueType,
    severity: 'critical' | 'warning',
    message: string,
    recommendation: string,
    autoFixable = false
  ) => {
    issues.push({
      productId: p.id,
      sku: p.sku || 'NO-SKU',
      productName: p.name,
      brand: p.brand || 'Unbranded',
      categoryId: p.categoryId,
      isBundle: Boolean(p.isBundle),
      type,
      severity,
      message,
      recommendation,
      autoFixable,
    });
  };

  for (const p of params.products) {
    const effectiveSell = p.dealPrice && p.dealPrice > 0 ? p.dealPrice : p.regularPrice;

    // 1. Pricing Ladder Violation
    if (p.regularPrice > p.mrp || (p.dealPrice && p.dealPrice > p.mrp)) {
      pushIssue(
        p,
        'pricing_ladder_violation',
        'critical',
        `Selling price (₹${effectiveSell}) exceeds MRP (₹${p.mrp}) — Legal Metrology violation.`,
        'Lower selling/deal price to be ≤ MRP immediately.'
      );
    } else if (p.dealPrice && p.dealPrice >= p.regularPrice) {
      pushIssue(
        p,
        'pricing_ladder_violation',
        'warning',
        `Deal price (₹${p.dealPrice}) is not lower than Regular Price (₹${p.regularPrice}).`,
        'Clear deal price or set it strictly below Regular Price.'
      );
    }

    if (!p.purchaseCost || p.purchaseCost <= 0) {
      pushIssue(
        p,
        'pricing_ladder_violation',
        'critical',
        `Missing or zero Purchase Cost (₹${p.purchaseCost || 0}) — breaks P&L COGS accuracy.`,
        'Enter verified supplier purchase cost in Product Editor or Cost Engine.'
      );
    } else {
      // 2. Real Margin Audit (Ex-GST Selling Price vs Landed Cost + PG MDR)
      const econ = computeTrueUnitEconomics({
        sellingPrice: effectiveSell,
        purchaseCost: p.purchaseCost,
        landedCost: p.landedCost,
        gstRate: p.gstRate,
        isTaxInclusive: p.isTaxInclusive,
      });
      if (econ.netContributionProfit < 0) {
        pushIssue(
          p,
          'negative_real_margin',
          'critical',
          `Loss-making after ${econ.gstRate}% GST & MDR: Ex-GST revenue ₹${econ.netRealizableExGst} < Landed+MDR ₹${Math.round(econ.landedCost + econ.pgMdrCost)} (Loss ₹${Math.abs(Math.round(econ.netContributionProfit))}/unit).`,
          `Raise selling price to at least ₹${econ.safeTaxInclusiveFloorPrice} (or renegotiate supplier cost).`
        );
      }
    }

    // 3. Duplicate SKU / Barcode Check
    const normSku = (p.sku || '').trim().toUpperCase();
    if (!normSku) {
      pushIssue(p, 'duplicate_sku', 'critical', 'Missing SKU code.', 'Assign a unique uppercase SKU.');
    } else if ((skuCounts.get(normSku) || 0) > 1) {
      pushIssue(
        p,
        'duplicate_sku',
        'critical',
        `Duplicate SKU "${normSku}" shared by ${skuCounts.get(normSku)} listings — breaks WMS & POS lookup.`,
        'Assign a distinct SKU to each listing or store relisting.'
      );
    }

    const normBar = (p.barcode || '').trim();
    if (normBar && (barcodeCounts.get(normBar) || 0) > 1) {
      pushIssue(
        p,
        'duplicate_barcode',
        'warning',
        `Duplicate Barcode/EAN "${normBar}" shared across ${barcodeCounts.get(normBar)} products.`,
        'Ensure each unique SKU/pack has its own EAN/barcode.'
      );
    }

    // 4. HSN Code Presence & Category Accuracy
    const suggested = suggestCorrectHsnForProduct(p);
    const currentHsn = (p.hsnCode || '').trim();
    if (!currentHsn || !/^\d{4,8}$/.test(currentHsn)) {
      pushIssue(
        p,
        'missing_or_wrong_hsn',
        'critical',
        `Missing/invalid HSN code ("${currentHsn || 'empty'}") — blocks GSTR-1 Table 12 compliance.`,
        `Auto-assign HSN ${suggested.hsnCode} (${suggested.gstRate}% GST).`,
        true
      );
    } else if (currentHsn === '8517' && suggested.hsnCode !== '8517') {
      pushIssue(
        p,
        'missing_or_wrong_hsn',
        'warning',
        `Default Smartphone HSN (8517) assigned to non-smartphone item — should be HSN ${suggested.hsnCode}.`,
        `Update HSN to ${suggested.hsnCode}.`,
        true
      );
    }

    // 5. Bundle-Specific Statutory & Inventory Audits
    if (p.isBundle && p.bundleItems && p.bundleItems.length > 0) {
      const requiredMaxGst = computeBundleRequiredMaxGstRate(p, productById);
      if (requiredMaxGst !== null && (p.gstRate || 0) < requiredMaxGst) {
        pushIssue(
          p,
          'mixed_supply_gst_mismatch',
          'critical',
          `Mixed-Supply GST Violation (CGST Sec 8(b)): Bundle GST is ${p.gstRate}%, but components require highest slab ${requiredMaxGst}%.`,
          `Update bundle GST rate to ${requiredMaxGst}%.`,
          true
        );
      }

      const maxBuildable = computeBundleMaxBuildableStock(p, productById);
      const bundleOnHand = p.stock?.onHand || 0;
      if (maxBuildable !== null && bundleOnHand > maxBuildable) {
        pushIssue(
          p,
          'phantom_bundle_stock',
          'critical',
          `Phantom Bundle Stock: Listed ${bundleOnHand} packs, but component stock can only fulfill ${maxBuildable} pack(s).`,
          `Clamp bundle stock to ${maxBuildable} to prevent overselling.`,
          true
        );
      }
    }

    // 6. Orphaned Category Check
    if (p.categoryId && validCategoryIds.size > 0 && !validCategoryIds.has(p.categoryId)) {
      pushIssue(
        p,
        'orphaned_category',
        'warning',
        `Category ID "${p.categoryId}" is not mapped in active Category Master.`,
        'Re-assign SKU to a valid active category.'
      );
    }

    // 7. Listing Completeness Check
    const missingFields: string[] = [];
    if (!p.images || p.images.filter((img) => img && img.trim()).length === 0) missingFields.push('Image');
    if (!p.description || p.description.trim().length < 25) missingFields.push('Description');
    if (!p.weightKg || p.weightKg <= 0) missingFields.push('Weight');
    if (p.status === 'published' && (p.stock?.onHand || 0) - (p.stock?.reserved || 0) <= 0) {
      missingFields.push('Zero Available Stock (Published)');
    }
    if (missingFields.length > 0) {
      pushIssue(
        p,
        'content_incomplete',
        'warning',
        `Incomplete listing attributes: ${missingFields.join(', ')}.`,
        'Complete product content/stock attributes to improve conversion and shipping accuracy.'
      );
    }
  }

  const criticalCount = issues.filter((i) => i.severity === 'critical').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const totalSkus = params.products.length;
  const penalty =
    totalSkus > 0
      ? Math.min(85, Math.round(((criticalCount * 4 + warningCount * 1.5) / Math.max(5, totalSkus)) * 18))
      : 0;
  const healthScore = Math.max(15, 100 - penalty);

  return {
    totalSkus,
    publishedSkus: params.products.filter((p) => p.status === 'published').length,
    bundleSkus: params.products.filter((p) => p.isBundle).length,
    healthScore,
    criticalCount,
    warningCount,
    lossMakingSkusCount: issues.filter((i) => i.type === 'negative_real_margin').length,
    duplicateSkuCount: issues.filter((i) => i.type === 'duplicate_sku').length,
    missingOrWrongHsnCount: issues.filter((i) => i.type === 'missing_or_wrong_hsn').length,
    mixedSupplyGstIssueCount: issues.filter((i) => i.type === 'mixed_supply_gst_mismatch').length,
    phantomBundleStockCount: issues.filter((i) => i.type === 'phantom_bundle_stock').length,
    incompleteContentCount: issues.filter((i) => i.type === 'content_incomplete').length,
    issues,
  };
}

export function downloadPnlAndCatalogueAuditJson(params: {
  pnl: TruePnlStatement;
  catalogue: CatalogueAuditReport;
}): string {
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `pnl-and-catalogue-audit-report-${stamp}.json`;
  const payload = {
    generatedAt: new Date().toISOString(),
    auditStandards: [
      'Ind AS 115 (GST-Exclusive Net Revenue)',
      'Ind AS 2 (DEQ Valuation at Purchase Cost)',
      'CGST Act Sec 8(b) (Mixed Supply Highest GST Slab)',
      'SKU / Margin / Bundle Stock Hygiene',
    ],
    pnlStatement: params.pnl,
    catalogueAudit: params.catalogue,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}
